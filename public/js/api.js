async function readResponseBody(response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("application/json")) {
    return response.json();
  }
  return response.text();
}

async function request(path, options = {}) {
  const response = await fetch(path, options);
  const data = await readResponseBody(response);

  if (!response.ok) {
    const message =
      typeof data === "string" ? data : data?.error || data?.detail || response.statusText;
    throw new Error(message || `Request failed: ${response.status}`);
  }
  return data;
}

async function streamRequest(path, payload, { signal, onEvent }) {
  const response = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
    signal
  });

  if (!response.ok) {
    const text = await response.text();
    throw new Error(text || `Streaming request failed (${response.status})`);
  }

  if (!response.body) {
    throw new Error("Streaming response body is empty.");
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf8");
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }

    buffer += decoder.decode(value, { stream: true });

    let markerIndex = buffer.indexOf("\n\n");
    while (markerIndex !== -1) {
      const rawEvent = buffer.slice(0, markerIndex).trim();
      buffer = buffer.slice(markerIndex + 2);

      if (rawEvent.startsWith("data:")) {
        const jsonText = rawEvent.slice(5).trim();
        if (jsonText) {
          try {
            const packet = JSON.parse(jsonText);
            if (typeof onEvent === "function") {
              onEvent(packet);
            }
          } catch (_error) {
            // Ignore malformed packet.
          }
        }
      }

      markerIndex = buffer.indexOf("\n\n");
    }
  }
}

export const api = {
  health: () => request("/api/health"),
  status: () => request("/api/status"),
  tools: () => request("/api/tools"),
  listModels: () => request("/api/ollama/models"),
  composePrompt: (payload) =>
    request("/api/ollama/compose", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }),
  chat: (payload) =>
    request("/api/ollama/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    }),
  chatStream: (payload, options) => streamRequest("/api/ollama/chat", payload, options),

  personalities: {
    list: (query = "") => request(`/api/personalities${query ? `?q=${encodeURIComponent(query)}` : ""}`),
    create: (payload) =>
      request("/api/personalities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    update: (id, payload) =>
      request(`/api/personalities/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    remove: (id) =>
      request(`/api/personalities/${encodeURIComponent(id)}`, {
        method: "DELETE"
      }),
    duplicate: (id) =>
      request(`/api/personalities/${encodeURIComponent(id)}/duplicate`, {
        method: "POST"
      }),
    import: (payload) =>
      request("/api/personalities/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    setDefault: (id) =>
      request(`/api/personalities/set-default/${encodeURIComponent(id)}`, {
        method: "POST"
      })
  },

  presets: {
    list: (query = "") =>
      request(`/api/context-presets${query ? `?q=${encodeURIComponent(query)}` : ""}`),
    create: (payload) =>
      request("/api/context-presets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    update: (id, payload) =>
      request(`/api/context-presets/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    remove: (id) =>
      request(`/api/context-presets/${encodeURIComponent(id)}`, {
        method: "DELETE"
      }),
    duplicate: (id) =>
      request(`/api/context-presets/${encodeURIComponent(id)}/duplicate`, {
        method: "POST"
      }),
    import: (payload) =>
      request("/api/context-presets/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
  },

  sessions: {
    list: (query = "") => request(`/api/sessions${query ? `?q=${encodeURIComponent(query)}` : ""}`),
    create: (payload) =>
      request("/api/sessions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    update: (id, payload) =>
      request(`/api/sessions/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    remove: (id) =>
      request(`/api/sessions/${encodeURIComponent(id)}`, {
        method: "DELETE"
      }),
    duplicate: (id) =>
      request(`/api/sessions/${encodeURIComponent(id)}/duplicate`, {
        method: "POST"
      }),
    import: (payload) =>
      request("/api/sessions/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    getOne: (id) => request(`/api/sessions/${encodeURIComponent(id)}`)
  },

  settings: {
    get: () => request("/api/settings"),
    save: (payload) =>
      request("/api/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      }),
    reset: () =>
      request("/api/settings/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: true })
      })
  },

  backup: {
    import: (payload) =>
      request("/api/backup/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      })
  }
};
