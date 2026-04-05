const express = require("express");
const { buildOptions, chat, listModels, streamChat } = require("../services/ollamaService");
const { assembleSystemPrompt } = require("../services/promptAssembler");
const { toStringOrEmpty, toNumberOrDefault, ensureMessageArray } = require("../utils/validators");

function writeSse(res, data) {
  res.write(`data: ${JSON.stringify(data)}\n\n`);
}

function normalizeHistory(messages) {
  return ensureMessageArray(messages).filter((message) =>
    ["user", "assistant"].includes(message.role)
  );
}

async function resolvePromptContext(stores, payload) {
  const settings = await stores.settings.get();
  const personalities = await stores.personalities.get();
  const presets = await stores.presets.get();

  const personalityId = toStringOrEmpty(payload.personalityId) || settings.defaultPersonalityId;
  const presetId = toStringOrEmpty(payload.contextPresetId) || settings.defaultContextPresetId;

  const personality = personalities.find((item) => item.id === personalityId) || null;
  const contextPreset = presets.find((item) => item.id === presetId) || null;

  const systemPromptOverride = toStringOrEmpty(payload.systemPromptOverride);
  const assembledPrompt = systemPromptOverride
    ? systemPromptOverride
    : assembleSystemPrompt({
        personality,
        contextPreset,
        sessionInstructions: payload.sessionInstructions,
        adHocSystemPrompt: payload.adHocSystemPrompt
      });

  return {
    settings,
    personality,
    contextPreset,
    assembledPrompt
  };
}

function createOllamaRoutes({ stores, appendRecentError }) {
  const router = express.Router();

  router.get("/models", async (_req, res, next) => {
    try {
      const settings = await stores.settings.get();
      const models = await listModels(settings.ollamaHost);
      res.json(models);
    } catch (error) {
      await appendRecentError("api/ollama/models", error);
      next(error);
    }
  });

  router.post("/compose", async (req, res, next) => {
    try {
      const context = await resolvePromptContext(stores, req.body || {});
      res.json({
        prompt: context.assembledPrompt,
        personality: context.personality,
        contextPreset: context.contextPreset
      });
    } catch (error) {
      await appendRecentError("api/ollama/compose", error);
      next(error);
    }
  });

  router.post("/chat", async (req, res, next) => {
    const controller = new AbortController();

    try {
      const payload = req.body || {};
      const context = await resolvePromptContext(stores, payload);
      const model = toStringOrEmpty(payload.model) || context.settings.defaultModel;

      if (!model) {
        return res.status(400).json({
          error: "No model selected. Select a model from Ollama before sending a message."
        });
      }

      const history = normalizeHistory(payload.messages);
      const userMessage = toStringOrEmpty(payload.userMessage);
      const messages = [
        { role: "system", content: context.assembledPrompt },
        ...history
      ];

      if (userMessage) {
        messages.push({ role: "user", content: userMessage });
      }

      const temperature = toNumberOrDefault(
        payload.temperature,
        toNumberOrDefault(context.settings.defaultTemperature, 0.7)
      );
      const options = buildOptions(temperature);

      const shouldStream =
        typeof payload.stream === "boolean" ? payload.stream : context.settings.streaming;
      const shouldThink =
        typeof payload.think === "boolean" ? payload.think : context.settings.thinking ?? true;

      if (!shouldStream) {
        const result = await chat(
          context.settings.ollamaHost,
          {
            model,
            messages,
            options,
            think: shouldThink
          },
          controller.signal
        );

        return res.json({
          model,
          systemPrompt: context.assembledPrompt,
          assistantMessage: result?.message?.content || "",
          done: result?.done ?? true,
          stats: {
            totalDuration: result?.total_duration || null,
            evalCount: result?.eval_count || null,
            evalDuration: result?.eval_duration || null
          }
        });
      }

      res.setHeader("Content-Type", "text/event-stream");
      res.setHeader("Cache-Control", "no-cache, no-transform");
      res.setHeader("Connection", "keep-alive");
      res.flushHeaders?.();

      req.on("aborted", () => controller.abort());
      res.on("close", () => {
        if (!res.writableEnded) {
          controller.abort();
        }
      });

      writeSse(res, {
        type: "meta",
        model,
        systemPrompt: context.assembledPrompt
      });

      let fullMessage = "";

      const donePacket = await streamChat(
        context.settings.ollamaHost,
        {
          model,
          messages,
          options,
          think: shouldThink
        },
        controller.signal,
        (packet) => {
          const content = packet?.message?.content || "";
          if (content) {
            fullMessage += content;
            writeSse(res, { type: "chunk", content });
          }
        }
      );

      writeSse(res, {
        type: "done",
        assistantMessage: fullMessage,
        stats: {
          totalDuration: donePacket?.total_duration || null,
          evalCount: donePacket?.eval_count || null,
          evalDuration: donePacket?.eval_duration || null,
          promptEvalCount: donePacket?.prompt_eval_count || null
        }
      });
      res.end();
    } catch (error) {
      if (controller.signal.aborted) {
        if (!res.writableEnded) {
          res.end();
        }
        return;
      }

      await appendRecentError("api/ollama/chat", error);

      if (res.headersSent) {
        try {
          writeSse(res, {
            type: "error",
            message: error.message
          });
          res.end();
        } catch (_error) {
          // Ignore failed stream writes during hard disconnects.
        }
      } else {
        next(error);
      }
    }
  });

  return router;
}

module.exports = createOllamaRoutes;
