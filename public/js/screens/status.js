import { api } from "../api.js";
import { createItemCardHtml } from "../templates.js";
import { byId, formatDateTime } from "../utils.js";

export function initStatusScreen(ctx) {
  const backendEl = byId("status-backend");
  const ollamaEl = byId("status-ollama");
  const selectedModelEl = byId("status-selected-model");
  const personalityCountEl = byId("status-personality-count");
  const presetCountEl = byId("status-preset-count");
  const sessionCountEl = byId("status-session-count");
  const modelListEl = byId("status-model-list");
  const storageListEl = byId("status-storage-list");
  const errorListEl = byId("status-error-list");
  const testOutputEl = byId("status-test-output");

  const refreshBtn = byId("status-refresh-btn");
  const testBtn = byId("status-test-prompt-btn");

  function render() {
    const diagnostics = ctx.state.diagnostics;
    if (!diagnostics) {
      backendEl.textContent = "Unknown";
      ollamaEl.textContent = "Unknown";
      selectedModelEl.textContent = "None";
      personalityCountEl.textContent = "0";
      presetCountEl.textContent = "0";
      sessionCountEl.textContent = "0";
      modelListEl.innerHTML = "";
      storageListEl.innerHTML = "";
      errorListEl.innerHTML = "";
      return;
    }

    backendEl.textContent = diagnostics.backendOnline ? "Online" : "Offline";
    ollamaEl.textContent = diagnostics.ollama?.reachable
      ? `Reachable (${diagnostics.ollama.host})`
      : `Unavailable (${diagnostics.ollama?.error || "unknown error"})`;
    selectedModelEl.textContent = diagnostics.selectedModel || "(none)";

    personalityCountEl.textContent = String(diagnostics.counts?.personalities || 0);
    presetCountEl.textContent = String(diagnostics.counts?.presets || 0);
    sessionCountEl.textContent = String(diagnostics.counts?.sessions || 0);

    modelListEl.innerHTML = (diagnostics.models || []).length
      ? diagnostics.models
          .map((model) =>
            createItemCardHtml({
              id: model.name,
              title: model.name,
              subtitle: model.size ? `${Math.round(model.size / (1024 * 1024))} MB` : "size n/a",
              meta: model.modifiedAt ? formatDateTime(model.modifiedAt) : ""
            })
          )
          .join("")
      : '<p class="muted">No Ollama models detected.</p>';

    storageListEl.innerHTML = (diagnostics.storage || [])
      .map((entry) =>
        createItemCardHtml({
          id: entry.path,
          title: entry.path,
          subtitle: entry.exists ? "OK" : "Missing",
          meta: `${entry.bytes} bytes`
        })
      )
      .join("");

    errorListEl.innerHTML = (diagnostics.recentErrors || []).length
      ? diagnostics.recentErrors
          .map((error, index) =>
            createItemCardHtml({
              id: `${error.timestamp}-${index}`,
              title: error.source || "unknown",
              subtitle: error.message || "No message",
              meta: formatDateTime(error.timestamp)
            })
          )
          .join("")
      : '<p class="muted">No recent errors.</p>';
  }

  async function refreshStatus() {
    await ctx.reloadStatus();
    render();
    ctx.notify("System status refreshed.");
  }

  async function runTestPrompt() {
    const model = ctx.state.settings?.defaultModel || ctx.state.models[0]?.name;
    if (!model) {
      ctx.notify("No model available for test prompt.", "warn");
      return;
    }
    testOutputEl.value = "Running test prompt...";
    const result = await api.chat({
      model,
      stream: false,
      temperature: 0.2,
      systemPromptOverride:
        "You are a diagnostic endpoint. Reply with a short status line only.",
      messages: [
        {
          role: "user",
          content: "Reply exactly with: LOCAL_OLLAMA_ONLINE"
        }
      ]
    });
    testOutputEl.value = result.assistantMessage || "[No output]";
    ctx.notify("Test prompt complete.");
  }

  refreshBtn.addEventListener("click", () => {
    refreshStatus().catch((error) => ctx.notify(`Status refresh failed: ${error.message}`, "error"));
  });
  testBtn.addEventListener("click", () => {
    runTestPrompt().catch((error) => {
      testOutputEl.value = `Test prompt failed: ${error.message}`;
      ctx.notify(`Test prompt failed: ${error.message}`, "error");
    });
  });

  return { render };
}
