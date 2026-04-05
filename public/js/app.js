import { api } from "./api.js";
import { state } from "./state.js";
import { byId, readJsonFileFromInput } from "./utils.js";
import { initChatScreen } from "./screens/chat.js";
import { initPersonalitiesScreen } from "./screens/personalities.js";
import { initPresetsScreen } from "./screens/presets.js";
import { initSessionsScreen } from "./screens/sessions.js";
import { initToolsScreen } from "./screens/tools.js";
import { initSettingsScreen } from "./screens/settings.js";
import { initStatusScreen } from "./screens/status.js";

const dom = {
  body: document.body,
  sidebarLinks: Array.from(document.querySelectorAll(".side-link")),
  screens: {
    chat: byId("screen-chat"),
    personalities: byId("screen-personalities"),
    presets: byId("screen-presets"),
    sessions: byId("screen-sessions"),
    tools: byId("screen-tools"),
    settings: byId("screen-settings"),
    status: byId("screen-status")
  },
  importInput: byId("import-file-input"),
  toastContainer: byId("toast-container"),
  globalStatusText: byId("global-status-text"),
  statusStripText: byId("status-strip-text"),
  statusStripTime: byId("status-strip-time"),
  activeModelDisplay: byId("active-model-display"),
  backendLight: byId("backend-light"),
  ollamaLight: byId("ollama-light"),
  sidebarBackendLight: byId("sidebar-backend-light"),
  sidebarOllamaLight: byId("sidebar-ollama-light"),
  toggleInspectorBtn: byId("toggle-inspector-btn"),
  inspectorPanel: byId("inspector-panel")
};

const ctx = {
  state,
  chat: null,
  personalities: null,
  presets: null,
  sessions: null,
  tools: null,
  settingsScreen: null,
  statusScreen: null,
  notify,
  setStatus,
  openScreen,
  applyThemeFromSettings,
  updateActiveModelChip,
  setChatPersonality,
  setChatPreset,
  pickJsonFile,
  refreshGlobalSelectors,
  reloadPersonalities,
  reloadPresets,
  reloadSessions,
  reloadModels,
  reloadStatus,
  loadAllData
};

function setLightState(element, stateName) {
  element.classList.remove("online", "offline", "warn");
  if (stateName) {
    element.classList.add(stateName);
  }
}

function notify(message, level = "info") {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;

  if (level === "error") {
    toast.style.borderColor = "rgba(255, 125, 102, 0.5)";
  } else if (level === "warn") {
    toast.style.borderColor = "rgba(255, 209, 102, 0.5)";
  }

  dom.toastContainer.appendChild(toast);
  setTimeout(() => {
    toast.remove();
  }, 3400);
}

function setStatus(text) {
  dom.globalStatusText.textContent = text;
  dom.statusStripText.textContent = text;
}

function updateClock() {
  const now = new Date();
  dom.statusStripTime.textContent = now.toLocaleTimeString();
}

function updateConnectionLights() {
  const diagnostics = state.diagnostics;
  const backendOnline = Boolean(diagnostics?.backendOnline);
  const ollamaReachable = Boolean(diagnostics?.ollama?.reachable);

  setLightState(dom.backendLight, backendOnline ? "online" : "offline");
  setLightState(dom.sidebarBackendLight, backendOnline ? "online" : "offline");
  setLightState(dom.ollamaLight, ollamaReachable ? "online" : "offline");
  setLightState(dom.sidebarOllamaLight, ollamaReachable ? "online" : "offline");
}

function applyThemeFromSettings() {
  const settings = state.settings || {};
  dom.body.dataset.accent = settings.accentTheme || "cyan";
  dom.body.dataset.anim = settings.animationIntensity || "medium";
}

function updateActiveModelChip(modelName = "") {
  const fallback =
    modelName || state.settings?.defaultModel || state.models[0]?.name || "None";
  dom.activeModelDisplay.textContent = fallback || "None";
}

function renderCurrentScreen() {
  switch (state.activeScreen) {
    case "chat":
      ctx.chat.renderMessages();
      break;
    case "personalities":
      ctx.personalities.render();
      break;
    case "presets":
      ctx.presets.render();
      break;
    case "sessions":
      ctx.sessions.render();
      break;
    case "tools":
      ctx.tools.render();
      break;
    case "settings":
      ctx.settingsScreen.render();
      break;
    case "status":
      ctx.statusScreen.render();
      break;
    default:
      break;
  }
}

function openScreen(screenName) {
  state.activeScreen = screenName;
  Object.entries(dom.screens).forEach(([name, element]) => {
    if (name === screenName) {
      element.classList.add("active");
    } else {
      element.classList.remove("active");
    }
  });

  dom.sidebarLinks.forEach((link) => {
    if (link.dataset.screen === screenName) {
      link.classList.add("active");
    } else {
      link.classList.remove("active");
    }
  });

  renderCurrentScreen();
}

function refreshGlobalSelectors() {
  ctx.chat.refreshSelectors();
  ctx.sessions.render();
  ctx.settingsScreen.render();
  updateActiveModelChip();
}

function setChatPersonality(personalityId) {
  const select = byId("chat-personality-select");
  select.value = personalityId || "";
}

function setChatPreset(presetId) {
  const select = byId("chat-preset-select");
  select.value = presetId || "";
}

async function pickJsonFile() {
  return new Promise((resolve, reject) => {
    const onChange = async () => {
      dom.importInput.removeEventListener("change", onChange);
      try {
        const parsed = await readJsonFileFromInput(dom.importInput);
        resolve(parsed);
      } catch (error) {
        reject(error);
      }
    };
    dom.importInput.addEventListener("change", onChange, { once: true });
    dom.importInput.click();
  });
}

async function reloadPersonalities() {
  try {
    state.personalities = await api.personalities.list();
  } catch (error) {
    state.personalities = [];
    notify(`Personality load failed: ${error.message}`, "warn");
  }
}

async function reloadPresets() {
  try {
    state.presets = await api.presets.list();
  } catch (error) {
    state.presets = [];
    notify(`Preset load failed: ${error.message}`, "warn");
  }
}

async function reloadSessions() {
  try {
    state.sessions = await api.sessions.list();
  } catch (error) {
    state.sessions = [];
    notify(`Session load failed: ${error.message}`, "warn");
  }
}

async function reloadModels() {
  try {
    state.models = await api.listModels();
  } catch (error) {
    state.models = [];
    notify(`Ollama model list unavailable: ${error.message}`, "warn");
  }
}

async function reloadStatus() {
  try {
    state.diagnostics = await api.status();
  } catch (error) {
    state.diagnostics = {
      backendOnline: false,
      ollama: {
        reachable: false,
        host: state.settings?.ollamaHost || "http://localhost:11434",
        error: error.message
      }
    };
    notify(`Status endpoint unavailable: ${error.message}`, "warn");
  }

  if (!state.models.length && Array.isArray(state.diagnostics?.models)) {
    state.models = state.diagnostics.models;
  }
  updateConnectionLights();
  ctx.statusScreen?.render();
  ctx.settingsScreen?.render();
}

async function loadAllData() {
  setStatus("Initializing local systems...");

  const healthPromise = api.health();

  try {
    state.settings = await api.settings.get();
  } catch (error) {
    state.settings = {
      accentTheme: "cyan",
      animationIntensity: "medium",
      defaultModel: "",
      defaultTemperature: 0.7,
      defaultPersonalityId: "",
      defaultContextPresetId: "",
      autoSaveChats: true,
      markdownRendering: true,
      streaming: true,
      thinking: true,
      ollamaHost: "http://localhost:11434",
      recentErrors: []
    };
    notify(`Settings load failed, using fallback defaults: ${error.message}`, "warn");
  }

  try {
    state.tools = await api.tools();
  } catch (error) {
    state.tools = [];
    notify(`Tool templates unavailable: ${error.message}`, "warn");
  }

  await Promise.all([reloadPersonalities(), reloadPresets(), reloadSessions(), reloadModels()]);
  await reloadStatus();

  if (!state.settings.defaultModel && state.models[0]?.name) {
    state.settings.defaultModel = state.models[0].name;
  }

  applyThemeFromSettings();
  refreshGlobalSelectors();

  ctx.personalities.render();
  ctx.presets.render();
  ctx.sessions.render();
  ctx.tools.render();
  ctx.settingsScreen.render();
  ctx.statusScreen.render();
  ctx.chat.renderMessages();
  await ctx.chat.refreshPromptPreview();

  updateActiveModelChip();
  setStatus("Neon Familiar Console ready.");

  await healthPromise.catch(() => {
    // Health failure is covered by status checks.
  });
}

function bindNavigation() {
  dom.sidebarLinks.forEach((link) => {
    link.addEventListener("click", () => openScreen(link.dataset.screen));
  });
}

function bindGlobalUi() {
  dom.toggleInspectorBtn.addEventListener("click", () => {
    dom.inspectorPanel.classList.toggle("hidden");
  });

  window.addEventListener("error", (event) => {
    notify(`UI error: ${event.message}`, "error");
  });
}

async function bootstrap() {
  bindNavigation();
  bindGlobalUi();

  ctx.chat = initChatScreen(ctx);
  ctx.personalities = initPersonalitiesScreen(ctx);
  ctx.presets = initPresetsScreen(ctx);
  ctx.sessions = initSessionsScreen(ctx);
  ctx.tools = initToolsScreen(ctx);
  ctx.settingsScreen = initSettingsScreen(ctx);
  ctx.statusScreen = initStatusScreen(ctx);

  setInterval(updateClock, 1000);
  updateClock();

  await loadAllData();
  openScreen("chat");
}

bootstrap().catch((error) => {
  notify(`Failed to boot app: ${error.message}`, "error");
  setStatus("Boot failed. Check backend logs.");
  console.error(error);
});
