const express = require("express");
const { toBooleanOrDefault, toNumberOrDefault, toStringOrEmpty } = require("../utils/validators");

function sanitizeSettingsPatch(input, current) {
  return {
    accentTheme: toStringOrEmpty(input.accentTheme) || current.accentTheme,
    animationIntensity: toStringOrEmpty(input.animationIntensity) || current.animationIntensity,
    defaultModel: toStringOrEmpty(input.defaultModel),
    defaultTemperature: Math.max(
      0,
      Math.min(2, toNumberOrDefault(input.defaultTemperature, current.defaultTemperature))
    ),
    defaultPersonalityId:
      toStringOrEmpty(input.defaultPersonalityId) || current.defaultPersonalityId || "",
    defaultContextPresetId:
      toStringOrEmpty(input.defaultContextPresetId) || current.defaultContextPresetId || "",
    autoSaveChats: toBooleanOrDefault(input.autoSaveChats, current.autoSaveChats),
    markdownRendering: toBooleanOrDefault(input.markdownRendering, current.markdownRendering),
    streaming: toBooleanOrDefault(input.streaming, current.streaming),
    thinking: toBooleanOrDefault(input.thinking, current.thinking ?? true),
    ollamaHost: toStringOrEmpty(input.ollamaHost) || current.ollamaHost,
    recentErrors: Array.isArray(current.recentErrors) ? current.recentErrors : []
  };
}

function createSettingsRoutes({ stores, defaults }) {
  const router = express.Router();

  router.get("/", async (_req, res, next) => {
    try {
      const settings = await stores.settings.get();
      res.json({
        ...defaults.settings,
        ...settings,
        recentErrors: Array.isArray(settings.recentErrors) ? settings.recentErrors : []
      });
    } catch (error) {
      next(error);
    }
  });

  router.put("/", async (req, res, next) => {
    try {
      const nextSettings = await stores.settings.update((current) => {
        return sanitizeSettingsPatch(req.body || {}, current);
      });
      res.json(nextSettings);
    } catch (error) {
      next(error);
    }
  });

  router.post("/reset", async (req, res, next) => {
    try {
      const confirmed = req.body?.confirm === true;
      if (!confirmed) {
        return res.status(400).json({
          error: "Reset confirmation missing. Send {\"confirm\": true}."
        });
      }

      await Promise.all([
        stores.personalities.set(defaults.personalities),
        stores.presets.set(defaults.contextPresets),
        stores.sessions.set(defaults.sessions),
        stores.settings.set(defaults.settings)
      ]);

      const settings = await stores.settings.get();
      res.json({
        reset: true,
        settings
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = createSettingsRoutes;
