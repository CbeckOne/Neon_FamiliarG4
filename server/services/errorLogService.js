const { nowIso } = require("../utils/time");

function createErrorAppender(settingsStore) {
  return async function appendRecentError(source, error) {
    const message = error?.message || String(error || "Unknown error");
    const record = {
      source,
      message,
      timestamp: nowIso()
    };

    await settingsStore.update((settings) => {
      const current = Array.isArray(settings.recentErrors) ? settings.recentErrors : [];
      return {
        ...settings,
        recentErrors: [record, ...current].slice(0, 20)
      };
    });
  };
}

module.exports = {
  createErrorAppender
};
