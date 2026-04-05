import { api } from "../api.js";
import { createMessageHtml, createOptionHtml } from "../templates.js";
import { byId, nowIso } from "../utils.js";

function createLocalId(prefix = "local") {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 100000)}`;
}

function deriveTitle(messages) {
  const firstUser = messages.find((message) => message.role === "user");
  if (!firstUser || !firstUser.content) {
    return "Untitled Session";
  }
  const text = firstUser.content.trim();
  if (text.length <= 60) {
    return text;
  }
  return `${text.slice(0, 57)}...`;
}

export function initChatScreen(ctx) {
  const modelSelect = byId("chat-model-select");
  const personalitySelect = byId("chat-personality-select");
  const presetSelect = byId("chat-preset-select");
  const loadSessionSelect = byId("chat-load-select");
  const temperatureInput = byId("chat-temperature");
  const temperatureValue = byId("chat-temperature-value");
  const streamToggle = byId("chat-stream-toggle");
  const thinkToggle = byId("chat-think-toggle");
  const messagesEl = byId("chat-messages");
  const inputEl = byId("chat-input");
  const sessionLabelEl = byId("chat-current-session-label");
  const responseMetaEl = byId("chat-response-meta");
  const promptPreviewEl = byId("assembled-prompt-preview");
  const sessionInstructionsEl = byId("session-instructions-input");
  const adHocSystemEl = byId("adhoc-system-input");
  const tokenInfoEl = byId("token-info");

  const sendBtn = byId("chat-send-btn");
  const stopBtn = byId("chat-stop-btn");
  const clearBtn = byId("chat-clear-btn");
  const newBtn = byId("chat-new-btn");
  const saveBtn = byId("chat-save-btn");
  const loadBtn = byId("chat-load-btn");
  const regenBtn = byId("chat-regenerate-btn");
  const refreshPromptBtn = byId("refresh-prompt-preview-btn");

  let abortController = null;
  let assistantPlaceholderId = "";
  let streamOverride = null;
  let thinkOverride = null;
  let temperatureOverride = null;

  function getCurrentSettings() {
    return ctx.state.settings || {};
  }

  function getSelectedModel() {
    return modelSelect.value || getCurrentSettings().defaultModel || "";
  }

  function getSelectedPersonalityId() {
    return personalitySelect.value || getCurrentSettings().defaultPersonalityId || "";
  }

  function getSelectedPresetId() {
    return presetSelect.value || getCurrentSettings().defaultContextPresetId || "";
  }

  function getTemperatureValue() {
    const parsed = Number(temperatureInput.value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
    return Number(getCurrentSettings().defaultTemperature || 0.7);
  }

  function getSessionInstructions() {
    return sessionInstructionsEl.value.trim();
  }

  function getAdHocSystemText() {
    return adHocSystemEl.value.trim();
  }

  function setGenerating(isGenerating) {
    ctx.state.generating = Boolean(isGenerating);
    sendBtn.disabled = ctx.state.generating;
    stopBtn.disabled = !ctx.state.generating;
    responseMetaEl.textContent = ctx.state.generating ? "Generating..." : "Idle";
  }

  function setSessionLabel() {
    const activeSession = ctx.state.sessions.find((session) => session.id === ctx.state.activeSessionId);
    sessionLabelEl.textContent = activeSession
      ? `Session: ${activeSession.title}`
      : "Session: Unsaved";
  }

  function refreshSelectors() {
    modelSelect.innerHTML = [
      createOptionHtml("", "-- Select model --", ""),
      ...ctx.state.models.map((model) => createOptionHtml(model.name, model.name, getSelectedModel()))
    ].join("");

    const defaultPersonalityId = getSelectedPersonalityId();
    personalitySelect.innerHTML = [
      createOptionHtml("", "-- None --", defaultPersonalityId),
      ...ctx.state.personalities.map((item) =>
        createOptionHtml(item.id, item.name, defaultPersonalityId)
      )
    ].join("");

    const defaultPresetId = getSelectedPresetId();
    presetSelect.innerHTML = [
      createOptionHtml("", "-- None --", defaultPresetId),
      ...ctx.state.presets.map((item) => createOptionHtml(item.id, item.name, defaultPresetId))
    ].join("");

    const selectedSessionId = ctx.state.activeSessionId || "";
    loadSessionSelect.innerHTML = [
      createOptionHtml("", "-- Select session --", selectedSessionId),
      ...ctx.state.sessions.map((session) =>
        createOptionHtml(session.id, session.title, selectedSessionId)
      )
    ].join("");

    if (streamOverride !== null) {
      streamToggle.checked = streamOverride;
    } else if (getCurrentSettings().streaming !== undefined) {
      streamToggle.checked = Boolean(getCurrentSettings().streaming);
    }

    if (thinkOverride !== null) {
      thinkToggle.checked = thinkOverride;
    } else if (getCurrentSettings().thinking !== undefined) {
      thinkToggle.checked = Boolean(getCurrentSettings().thinking);
    }

    if (temperatureOverride !== null) {
      temperatureInput.value = String(temperatureOverride);
    } else if (getCurrentSettings().defaultTemperature !== undefined) {
      temperatureInput.value = String(getCurrentSettings().defaultTemperature);
    }
    temperatureValue.textContent = Number(temperatureInput.value).toFixed(2);

    setSessionLabel();
  }

  function renderMessages() {
    const markdownEnabled = Boolean(getCurrentSettings().markdownRendering);
    messagesEl.innerHTML = ctx.state.chatMessages
      .map((message) => createMessageHtml(message, { markdown: markdownEnabled }))
      .join("");
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  async function refreshPromptPreview() {
    try {
      const result = await api.composePrompt({
        personalityId: getSelectedPersonalityId(),
        contextPresetId: getSelectedPresetId(),
        sessionInstructions: getSessionInstructions(),
        adHocSystemPrompt: getAdHocSystemText()
      });
      promptPreviewEl.value = result.prompt || "";
      return result.prompt || "";
    } catch (error) {
      promptPreviewEl.value = "";
      ctx.notify(`Prompt preview failed: ${error.message}`, "warn");
      return "";
    }
  }

  function findOrCreateAssistantPlaceholder() {
    assistantPlaceholderId = createLocalId("assistant");
    const placeholder = {
      id: assistantPlaceholderId,
      role: "assistant",
      content: "",
      timestamp: nowIso()
    };
    ctx.state.chatMessages.push(placeholder);
    renderMessages();
    return placeholder;
  }

  function updateAssistantPlaceholder(content, { done = false } = {}) {
    const target = ctx.state.chatMessages.find((message) => message.id === assistantPlaceholderId);
    if (!target) {
      return;
    }
    target.content = content;
    if (done) {
      target.timestamp = nowIso();
      assistantPlaceholderId = "";
    }
    renderMessages();
  }

  function pruneLastAssistantMessage() {
    const tail = ctx.state.chatMessages[ctx.state.chatMessages.length - 1];
    if (tail && tail.role === "assistant") {
      ctx.state.chatMessages.pop();
      return true;
    }
    return false;
  }

  async function persistChatSession() {
    const payload = {
      title: deriveTitle(ctx.state.chatMessages),
      personalityId: getSelectedPersonalityId(),
      contextPresetId: getSelectedPresetId(),
      model: getSelectedModel(),
      sessionInstructions: getSessionInstructions(),
      messages: ctx.state.chatMessages
    };

    if (ctx.state.activeSessionId) {
      await api.sessions.update(ctx.state.activeSessionId, payload);
    } else {
      const created = await api.sessions.create(payload);
      ctx.state.activeSessionId = created.id;
    }

    await ctx.reloadSessions();
    refreshSelectors();
  }

  async function sendMessage({ regenerate = false } = {}) {
    if (ctx.state.generating) {
      return;
    }

    try {
      const text = inputEl.value.trim();
      if (!regenerate && !text) {
        return;
      }
      if (!getSelectedModel()) {
        ctx.notify("Select a model before sending.", "warn");
        return;
      }

      if (regenerate) {
        const removed = pruneLastAssistantMessage();
        if (!removed) {
          ctx.notify("No assistant message available to regenerate.", "warn");
          return;
        }
      } else {
        ctx.state.chatMessages.push({
          id: createLocalId("user"),
          role: "user",
          content: text,
          timestamp: nowIso()
        });
        ctx.state.lastUserPrompt = text;
        inputEl.value = "";
      }

      const prompt = await refreshPromptPreview();
      ctx.setStatus("Routing request through local Ollama...");

      const history = ctx.state.chatMessages
        .filter((message) => ["user", "assistant"].includes(message.role))
        .map((message) => ({
          role: message.role,
          content: message.content,
          timestamp: message.timestamp
        }));

      const placeholder = findOrCreateAssistantPlaceholder();
      const shouldStream = streamToggle.checked;
      let latestMessage = "";

      setGenerating(true);
      abortController = new AbortController();

      const chatPayload = {
        model: getSelectedModel(),
        personalityId: getSelectedPersonalityId(),
        contextPresetId: getSelectedPresetId(),
        sessionInstructions: getSessionInstructions(),
        adHocSystemPrompt: getAdHocSystemText(),
        temperature: getTemperatureValue(),
        stream: shouldStream,
        think: thinkToggle.checked,
        messages: history
      };

      if (shouldStream) {
        await api.chatStream(chatPayload, {
          signal: abortController.signal,
          onEvent: (packet) => {
            if (packet.type === "chunk") {
              latestMessage += packet.content || "";
              updateAssistantPlaceholder(latestMessage);
            } else if (packet.type === "done") {
              latestMessage = packet.assistantMessage || latestMessage;
              updateAssistantPlaceholder(latestMessage, { done: true });
              tokenInfoEl.textContent = `Eval tokens: ${packet?.stats?.evalCount ?? "n/a"} | Duration: ${packet?.stats?.totalDuration ?? "n/a"}`;
            } else if (packet.type === "error") {
              throw new Error(packet.message || "Streaming error");
            } else if (packet.type === "meta" && packet.systemPrompt) {
              promptPreviewEl.value = packet.systemPrompt;
            }
          }
        });
      } else {
        const result = await api.chat(chatPayload);
        latestMessage = result.assistantMessage || "";
        updateAssistantPlaceholder(latestMessage, { done: true });
        tokenInfoEl.textContent = `Eval tokens: ${result?.stats?.evalCount ?? "n/a"} | Duration: ${result?.stats?.totalDuration ?? "n/a"}`;
      }

      if (!latestMessage && placeholder) {
        updateAssistantPlaceholder("[No response content returned.]", { done: true });
      }

      if (getCurrentSettings().autoSaveChats) {
        await persistChatSession();
      } else {
        await ctx.reloadSessions();
        refreshSelectors();
      }

      ctx.setStatus("Response completed.");
    } catch (error) {
      if (error.name === "AbortError") {
        ctx.notify("Generation stopped.", "warn");
        ctx.setStatus("Generation interrupted.");
      } else {
        ctx.notify(`Chat failed: ${error.message}`, "error");
        ctx.setStatus("Chat failed.");
      }
      if (assistantPlaceholderId) {
        updateAssistantPlaceholder("[Generation interrupted.]", { done: true });
      }
    } finally {
      setGenerating(false);
      abortController = null;
      renderMessages();
      setSessionLabel();
    }
  }

  async function loadSessionById(sessionId) {
    const selected = ctx.state.sessions.find((session) => session.id === sessionId);
    if (!selected) {
      return;
    }

    ctx.state.activeSessionId = selected.id;
    ctx.state.chatMessages = Array.isArray(selected.messages) ? [...selected.messages] : [];
    if (selected.model) {
      modelSelect.value = selected.model;
    }
    if (selected.personalityId) {
      personalitySelect.value = selected.personalityId;
    }
    if (selected.contextPresetId) {
      presetSelect.value = selected.contextPresetId;
    }
    sessionInstructionsEl.value = selected.sessionInstructions || "";
    renderMessages();
    refreshSelectors();
    await refreshPromptPreview();
    ctx.setStatus(`Loaded session: ${selected.title}`);
  }

  function clearChat({ resetSession = false } = {}) {
    ctx.state.chatMessages = [];
    if (resetSession) {
      ctx.state.activeSessionId = "";
      sessionInstructionsEl.value = "";
      adHocSystemEl.value = "";
    }
    renderMessages();
    refreshSelectors();
    refreshPromptPreview();
  }

  function bindEvents() {
    temperatureInput.addEventListener("input", () => {
      temperatureOverride = Number(temperatureInput.value);
      temperatureValue.textContent = Number(temperatureInput.value).toFixed(2);
    });

    streamToggle.addEventListener("change", () => {
      streamOverride = streamToggle.checked;
    });

    thinkToggle.addEventListener("change", () => {
      thinkOverride = thinkToggle.checked;
    });

    [modelSelect, personalitySelect, presetSelect].forEach((element) => {
      element.addEventListener("change", async () => {
        await refreshPromptPreview();
        ctx.updateActiveModelChip(getSelectedModel());
      });
    });

    [sessionInstructionsEl, adHocSystemEl].forEach((element) => {
      element.addEventListener("input", () => {
        refreshPromptPreview();
      });
    });

    refreshPromptBtn.addEventListener("click", refreshPromptPreview);

    sendBtn.addEventListener("click", () => sendMessage());
    stopBtn.addEventListener("click", () => abortController?.abort());
    clearBtn.addEventListener("click", () => clearChat());
    newBtn.addEventListener("click", () => clearChat({ resetSession: true }));
    saveBtn.addEventListener("click", async () => {
      try {
        await persistChatSession();
        ctx.notify("Session saved.");
      } catch (error) {
        ctx.notify(`Save failed: ${error.message}`, "error");
      }
    });
    loadBtn.addEventListener("click", async () => {
      if (!loadSessionSelect.value) {
        return;
      }
      await loadSessionById(loadSessionSelect.value);
    });
    regenBtn.addEventListener("click", () => sendMessage({ regenerate: true }));

    inputEl.addEventListener("keydown", (event) => {
      if (event.key === "Enter" && !event.shiftKey) {
        event.preventDefault();
        sendMessage();
      }
    });

    messagesEl.addEventListener("click", async (event) => {
      const target = event.target.closest(".copy-message-btn");
      if (!target) {
        return;
      }
      const text = target.dataset.copy || "";
      await navigator.clipboard.writeText(text);
      ctx.notify("Message copied.");
    });
  }

  bindEvents();

  return {
    refreshSelectors,
    renderMessages,
    refreshPromptPreview,
    loadSessionById,
    clearChat,
    focusInput: () => inputEl.focus(),
    applyToolTemplate: (template) => {
      inputEl.value = template || "";
      inputEl.focus();
    },
    getActiveSessionMeta: () => ({
      model: getSelectedModel(),
      personalityId: getSelectedPersonalityId(),
      contextPresetId: getSelectedPresetId(),
      sessionInstructions: getSessionInstructions()
    })
  };
}
