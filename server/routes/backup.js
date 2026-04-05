const express = require("express");
const { nowIso } = require("../utils/time");

function createBackupRoutes({ stores }) {
  const router = express.Router();

  router.get("/export", async (_req, res, next) => {
    try {
      const [personalities, presets, sessions, settings] = await Promise.all([
        stores.personalities.get(),
        stores.presets.get(),
        stores.sessions.get(),
        stores.settings.get()
      ]);

      const payload = {
        exportedAt: nowIso(),
        personalities,
        contextPresets: presets,
        sessions,
        settings
      };

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="neon-familiar-backup-${Date.now()}.json"`
      );
      res.json(payload);
    } catch (error) {
      next(error);
    }
  });

  router.post("/import", async (req, res, next) => {
    try {
      const body = req.body || {};

      if (Array.isArray(body.personalities)) {
        await stores.personalities.set(body.personalities);
      }
      if (Array.isArray(body.contextPresets)) {
        await stores.presets.set(body.contextPresets);
      }
      if (Array.isArray(body.sessions)) {
        await stores.sessions.set(body.sessions);
      }
      if (body.settings && typeof body.settings === "object") {
        await stores.settings.set(body.settings);
      }

      const [personalities, presets, sessions, settings] = await Promise.all([
        stores.personalities.get(),
        stores.presets.get(),
        stores.sessions.get(),
        stores.settings.get()
      ]);

      res.json({
        importedAt: nowIso(),
        counts: {
          personalities: personalities.length,
          presets: presets.length,
          sessions: sessions.length
        },
        settings
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = createBackupRoutes;
