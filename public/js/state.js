export const state = {
  models: [],
  personalities: [],
  presets: [],
  sessions: [],
  tools: [],
  settings: null,
  activeScreen: "chat",
  activeSessionId: "",
  chatMessages: [],
  generating: false,
  lastUserPrompt: "",
  diagnostics: null
};

const listeners = new Map();

export function on(eventName, callback) {
  if (!listeners.has(eventName)) {
    listeners.set(eventName, new Set());
  }
  listeners.get(eventName).add(callback);
}

export function off(eventName, callback) {
  listeners.get(eventName)?.delete(callback);
}

export function emit(eventName, payload) {
  const group = listeners.get(eventName);
  if (!group) {
    return;
  }
  for (const callback of group) {
    callback(payload);
  }
}
