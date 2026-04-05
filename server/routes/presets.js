const express = require("express");
const { createId } = require("../utils/id");
const { normalizeTags, toStringOrEmpty } = require("../utils/validators");
const { nowIso } = require("../utils/time");

function sanitizePreset(input, existing = null) {
  return {
    id: toStringOrEmpty(input.id) || existing?.id || createId("preset"),
    name: toStringOrEmpty(input.name),
    description: toStringOrEmpty(input.description),
    contextText: toStringOrEmpty(input.contextText),
    tags: normalizeTags(input.tags),
    createdAt: existing?.createdAt || input.createdAt || nowIso(),
    updatedAt: nowIso()
  };
}

function filterPresets(items, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    return items;
  }
  return items.filter((item) => {
    const haystack = [item.name, item.description, item.contextText, ...(item.tags || [])]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

function createPresetsRoutes({ stores }) {
  const router = express.Router();

  router.get("/", async (req, res, next) => {
    try {
      const list = await stores.presets.get();
      res.json(filterPresets(list, req.query.q));
    } catch (error) {
      next(error);
    }
  });

  router.get("/export/:id", async (req, res, next) => {
    try {
      const list = await stores.presets.get();
      const item = list.find((preset) => preset.id === req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Context preset not found." });
      }
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${item.name.replace(/\s+/g, "-").toLowerCase()}.preset.json"`
      );
      res.json(item);
    } catch (error) {
      next(error);
    }
  });

  router.post("/import", async (req, res, next) => {
    try {
      const source = Array.isArray(req.body)
        ? req.body
        : Array.isArray(req.body.presets)
          ? req.body.presets
          : [req.body];
      const incoming = source.map((entry) => sanitizePreset(entry)).filter((entry) => entry.name);

      if (!incoming.length) {
        return res.status(400).json({ error: "No valid context presets found in payload." });
      }

      const updated = await stores.presets.update((current) => {
        const seen = new Set(current.map((item) => item.id));
        const merged = [...current];

        for (const item of incoming) {
          let id = item.id;
          while (seen.has(id)) {
            id = createId("preset");
          }
          seen.add(id);
          merged.push({
            ...item,
            id,
            createdAt: nowIso(),
            updatedAt: nowIso()
          });
        }

        return merged;
      });

      res.status(201).json({
        imported: incoming.length,
        total: updated.length
      });
    } catch (error) {
      next(error);
    }
  });

  router.post("/:id/duplicate", async (req, res, next) => {
    try {
      const list = await stores.presets.get();
      const source = list.find((item) => item.id === req.params.id);
      if (!source) {
        return res.status(404).json({ error: "Context preset not found." });
      }

      const duplicate = {
        ...source,
        id: createId("preset"),
        name: `${source.name} (Copy)`,
        createdAt: nowIso(),
        updatedAt: nowIso()
      };

      await stores.presets.set([duplicate, ...list]);
      res.status(201).json(duplicate);
    } catch (error) {
      next(error);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const list = await stores.presets.get();
      const item = list.find((preset) => preset.id === req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Context preset not found." });
      }
      res.json(item);
    } catch (error) {
      next(error);
    }
  });

  router.post("/", async (req, res, next) => {
    try {
      const nextItem = sanitizePreset(req.body);
      if (!nextItem.name) {
        return res.status(400).json({ error: "Context preset name is required." });
      }

      await stores.presets.update((list) => [nextItem, ...list]);
      res.status(201).json(nextItem);
    } catch (error) {
      next(error);
    }
  });

  router.put("/:id", async (req, res, next) => {
    try {
      let updated = null;
      const targetId = req.params.id;

      await stores.presets.update((list) => {
        let found = false;
        const nextList = list.map((item) => {
          if (item.id !== targetId) {
            return item;
          }
          found = true;
          updated = sanitizePreset({ ...item, ...req.body, id: item.id }, item);
          return updated;
        });

        if (!found) {
          throw new Error("Context preset not found.");
        }
        if (!updated.name) {
          throw new Error("Context preset name is required.");
        }

        return nextList;
      });

      res.json(updated);
    } catch (error) {
      if (error.message === "Context preset not found.") {
        return res.status(404).json({ error: error.message });
      }
      if (error.message === "Context preset name is required.") {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      const targetId = req.params.id;
      let deleted = false;

      const nextList = await stores.presets.update((list) => {
        const filtered = list.filter((item) => item.id !== targetId);
        deleted = filtered.length !== list.length;
        return filtered;
      });

      if (!deleted) {
        return res.status(404).json({ error: "Context preset not found." });
      }

      await stores.settings.update((settings) => ({
        ...settings,
        defaultContextPresetId:
          settings.defaultContextPresetId === targetId
            ? nextList[0]?.id || ""
            : settings.defaultContextPresetId
      }));

      res.json({
        deleted: true,
        remaining: nextList.length
      });
    } catch (error) {
      next(error);
    }
  });

  return router;
}

module.exports = createPresetsRoutes;
