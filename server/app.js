const express = require("express");
const path = require("path");

const defaultData = require("./config/defaultData");
const JsonStore = require("./services/dataStore");
const { createErrorAppender } = require("./services/errorLogService");

const createHealthRoutes = require("./routes/health");
const createOllamaRoutes = require("./routes/ollama");
const createPersonalitiesRoutes = require("./routes/personalities");
const createPresetsRoutes = require("./routes/presets");
const createSessionsRoutes = require("./routes/sessions");
const createSettingsRoutes = require("./routes/settings");
const createToolsRoutes = require("./routes/tools");
const createStatusRoutes = require("./routes/status");
const createBackupRoutes = require("./routes/backup");

async function createStores(rootDir) {
  const dataDir = path.join(rootDir, "data");
  const stores = {
    personalities: new JsonStore(path.join(dataDir, "personalities.json"), defaultData.personalities),
    presets: new JsonStore(path.join(dataDir, "context-presets.json"), defaultData.contextPresets),
    sessions: new JsonStore(path.join(dataDir, "sessions.json"), defaultData.sessions),
    settings: new JsonStore(path.join(dataDir, "settings.json"), defaultData.settings)
  };

  await Promise.all(Object.values(stores).map((store) => store.init()));
  return stores;
}

async function createApp() {
  const rootDir = path.join(__dirname, "..");
  const publicDir = path.join(rootDir, "public");

  const stores = await createStores(rootDir);
  const appendRecentError = createErrorAppender(stores.settings);

  // If OLLAMA_HOST is provided via environment, prefer it over stored settings.
  if (process.env.OLLAMA_HOST) {
    try {
      const currentSettings = await stores.settings.get();
      if (currentSettings.ollamaHost !== process.env.OLLAMA_HOST) {
        await stores.settings.set({ ...currentSettings, ollamaHost: process.env.OLLAMA_HOST });
      }
    } catch (_err) {
      // Non-fatal: if settings can't be updated, continue with existing settings.
    }
  }

  const app = express();
  app.disable("x-powered-by");

  app.use(
    express.json({
      limit: "8mb"
    })
  );

  app.use("/api/health", createHealthRoutes());
  app.use("/api/ollama", createOllamaRoutes({ stores, appendRecentError }));
  app.use("/api/personalities", createPersonalitiesRoutes({ stores }));
  app.use("/api/context-presets", createPresetsRoutes({ stores }));
  app.use("/api/sessions", createSessionsRoutes({ stores }));
  app.use("/api/settings", createSettingsRoutes({ stores, defaults: defaultData }));
  app.use("/api/tools", createToolsRoutes({ defaults: defaultData }));
  app.use("/api/status", createStatusRoutes({ stores }));
  app.use("/api/backup", createBackupRoutes({ stores }));

  app.use(express.static(publicDir));

  app.get("*", (req, res) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "API route not found." });
    }
    res.sendFile(path.join(publicDir, "index.html"));
  });

  app.use(async (error, req, res, _next) => {
    await appendRecentError(`unhandled:${req.path}`, error);
    const status = Number(error.statusCode) || 500;
    const message = status >= 500 ? "Server error" : error.message;
    res.status(status).json({
      error: message,
      detail: error.message
    });
  });

  return app;
}

module.exports = {
  createApp
};
