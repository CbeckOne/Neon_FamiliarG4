const express = require("express");
const { listModels } = require("../services/ollamaService");

function createStatusRoutes({ stores }) {
  const router = express.Router();

  router.get("/", async (_req, res, next) => {
    try {
      const [settings, personalities, presets, sessions] = await Promise.all([
        stores.settings.get(),
        stores.personalities.get(),
        stores.presets.get(),
        stores.sessions.get()
      ]);

      const storageStats = await Promise.all([
        stores.settings.stats(),
        stores.personalities.stats(),
        stores.presets.stats(),
        stores.sessions.stats()
      ]);

      const storage = storageStats.map((entry) => ({
        path: entry.filePath,
        exists: entry.exists,
        bytes: entry.bytes,
        modifiedAt: entry.modifiedAt
      }));

      let models = [];
      let ollama = {
        reachable: false,
        host: settings.ollamaHost,
        error: null
      };

      try {
        models = await listModels(settings.ollamaHost);
        ollama = {
          reachable: true,
          host: settings.ollamaHost,
          error: null
        };
      } catch (error) {
        ollama = {
          reachable: false,
          host: settings.ollamaHost,
          error: error.message
        };
      }

      res.json({
        backendOnline: true,
        timestamp: new Date().toISOString(),
        ollama,
        selectedModel: settings.defaultModel || null,
        models,
        counts: {
          personalities: personalities.length,
          presets: presets.length,
          sessions: sessions.length
        },
        storage,
        recentErrors: Array.isArray(settings.recentErrors) ? settings.recentErrors : []
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = createStatusRoutes;
