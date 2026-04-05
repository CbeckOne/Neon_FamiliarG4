async function parseJsonResponse(response) {
  let payload;
  try {
    payload = await response.json();
  } catch (_error) {
    payload = null;
  }

  if (!response.ok) {
    const detail = payload?.error || response.statusText || "Unknown Ollama error";
    const error = new Error(`Ollama request failed (${response.status}): ${detail}`);
    error.statusCode = response.status;
    throw error;
  }

  return payload;
}

function buildOptions(temperature) {
  const value = Number(temperature);
  if (!Number.isFinite(value)) {
    return undefined;
  }
  return { temperature: value };
}

async function listModels(ollamaHost, signal) {
  const response = await fetch(`${ollamaHost}/api/tags`, {
    method: "GET",
    signal
  });
  const body = await parseJsonResponse(response);
  const models = Array.isArray(body.models) ? body.models : [];

  return models.map((model) => ({
    name: model.name,
    size: model.size,
    modifiedAt: model.modified_at || null
  }));
}

async function chat(ollamaHost, payload, signal) {
  const response = await fetch(`${ollamaHost}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      stream: false
    }),
    signal
  });

  return parseJsonResponse(response);
}

async function streamChat(ollamaHost, payload, signal, onPacket) {
  const response = await fetch(`${ollamaHost}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      ...payload,
      stream: true
    }),
    signal
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(`Ollama stream failed (${response.status}): ${text}`);
  }

  if (!response.body) {
    throw new Error("Ollama returned an empty stream body.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf8");
  let buffer = "";
  let donePacket = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        continue;
      }

      let packet;
      try {
        packet = JSON.parse(line);
      } catch (_error) {
        continue;
      }

      if (typeof onPacket === "function") {
        onPacket(packet);
      }

      if (packet.done) {
        donePacket = packet;
      }
    }
  }

  const finalLine = buffer.trim();
  if (finalLine) {
    try {
      const packet = JSON.parse(finalLine);
      if (typeof onPacket === "function") {
        onPacket(packet);
      }
      if (packet.done) {
        donePacket = packet;
      }
    } catch (_error) {
      // Ignore final parse failures.
    }
  }

  return donePacket || {};
}

module.exports = {
  buildOptions,
  listModels,
  chat,
  streamChat
};
