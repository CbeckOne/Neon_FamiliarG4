const express = require("express");
const { createId } = require("../utils/id");
const {
  normalizeTags,
  toNumberOrDefault,
  toStringOrEmpty,
  toBooleanOrDefault
} = require("../utils/validators");
const { nowIso } = require("../utils/time");

function sanitizePersonality(input, existing = null) {
  const now = nowIso();

  return {
    id: toStringOrEmpty(input.id) || existing?.id || createId("persona"),
    name: toStringOrEmpty(input.name),
    description: toStringOrEmpty(input.description),
    systemPrompt: toStringOrEmpty(input.systemPrompt),
    tone: toStringOrEmpty(input.tone),
    styleTags: normalizeTags(input.styleTags),
    defaultModel: toStringOrEmpty(input.defaultModel),
    defaultTemperature: Math.max(
      0,
      Math.min(2, toNumberOrDefault(input.defaultTemperature, existing?.defaultTemperature ?? 0.7))
    ),
    avatarLabel: toStringOrEmpty(input.avatarLabel),
    colorAccent: toStringOrEmpty(input.colorAccent) || "cyan",
    isDefault: toBooleanOrDefault(input.isDefault, existing?.isDefault ?? false),
    createdAt: existing?.createdAt || input.createdAt || now,
    updatedAt: now
  };
}

function filterList(list, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    return list;
  }

  return list.filter((item) => {
    const haystack = [
      item.name,
      item.description,
      item.tone,
      ...(Array.isArray(item.styleTags) ? item.styleTags : [])
    ]
      .join(" ")
      .toLowerCase();
    return haystack.includes(q);
  });
}

function createPersonalitiesRoutes({ stores }) {
  const router = express.Router();

  router.get("/", async (req, res, next) => {
    try {
      const list = await stores.personalities.get();
      res.json(filterList(list, req.query.q));
    } catch (error) {
      next(error);
    }
  });

  router.get("/export/:id", async (req, res, next) => {
    try {
      const list = await stores.personalities.get();
      const item = list.find((personality) => personality.id === req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Personality not found." });
      }

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${item.name.replace(/\s+/g, "-").toLowerCase()}.personality.json"`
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
        : Array.isArray(req.body.personalities)
          ? req.body.personalities
          : [req.body];

      const incoming = source
        .map((entry) => sanitizePersonality(entry))
        .filter((entry) => Boolean(entry.name));

      if (!incoming.length) {
        return res.status(400).json({ error: "No valid personalities found in import payload." });
      }

      const updated = await stores.personalities.update((current) => {
        const seen = new Set(current.map((item) => item.id));
        const merged = [...current];
        for (const item of incoming) {
          let id = item.id;
          while (seen.has(id)) {
            id = createId("persona");
          }
          seen.add(id);
          merged.push({ ...item, id, createdAt: nowIso(), updatedAt: nowIso() });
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

  router.post("/set-default/:id", async (req, res, next) => {
    try {
      const targetId = req.params.id;
      const personalities = await stores.personalities.update((list) => {
        let found = false;
        const nextList = list.map((item) => {
          if (item.id === targetId) {
            found = true;
            return { ...item, isDefault: true, updatedAt: nowIso() };
          }
          if (!item.isDefault) {
            return item;
          }
          return { ...item, isDefault: false, updatedAt: nowIso() };
        });
        if (!found) {
          throw new Error("Personality not found.");
        }
        return nextList;
      });

      await stores.settings.update((settings) => ({
        ...settings,
        defaultPersonalityId: targetId
      }));

      const selected = personalities.find((item) => item.id === targetId);
      res.json(selected);
    } catch (error) {
      if (error.message === "Personality not found.") {
        return res.status(404).json({ error: error.message });
      }
      next(error);
    }
  });

  router.post("/:id/duplicate", async (req, res, next) => {
    try {
      const list = await stores.personalities.get();
      const source = list.find((item) => item.id === req.params.id);
      if (!source) {
        return res.status(404).json({ error: "Personality not found." });
      }

      const duplicate = {
        ...source,
        id: createId("persona"),
        name: `${source.name} (Copy)`,
        isDefault: false,
        createdAt: nowIso(),
        updatedAt: nowIso()
      };

      await stores.personalities.set([duplicate, ...list]);
      res.status(201).json(duplicate);
    } catch (error) {
      next(error);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const list = await stores.personalities.get();
      const item = list.find((personality) => personality.id === req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Personality not found." });
      }
      res.json(item);
    } catch (error) {
      next(error);
    }
  });

  router.post("/", async (req, res, next) => {
    try {
      const nextItem = sanitizePersonality(req.body);
      if (!nextItem.name) {
        return res.status(400).json({ error: "Personality name is required." });
      }

      await stores.personalities.update((list) => {
        let updatedList = list;
        if (nextItem.isDefault) {
          updatedList = updatedList.map((item) => ({ ...item, isDefault: false }));
        }
        return [nextItem, ...updatedList];
      });

      if (nextItem.isDefault) {
        await stores.settings.update((settings) => ({
          ...settings,
          defaultPersonalityId: nextItem.id
        }));
      }

      res.status(201).json(nextItem);
    } catch (error) {
      next(error);
    }
  });

  router.put("/:id", async (req, res, next) => {
    try {
      const targetId = req.params.id;
      let updatedItem = null;

      const updatedList = await stores.personalities.update((list) => {
        let found = false;
        let candidate = null;

        const nextList = list.map((item) => {
          if (item.id !== targetId) {
            return item;
          }
          found = true;
          candidate = sanitizePersonality({ ...item, ...req.body, id: item.id }, item);
          return candidate;
        });

        if (!found) {
          throw new Error("Personality not found.");
        }
        if (!candidate.name) {
          throw new Error("Personality name is required.");
        }

        if (candidate.isDefault) {
          const withSingleDefault = nextList.map((item) =>
            item.id === candidate.id ? item : { ...item, isDefault: false }
          );
          updatedItem = candidate;
          return withSingleDefault;
        }

        updatedItem = candidate;
        return nextList;
      });

      if (!updatedItem) {
        return res.status(500).json({ error: "Failed to update personality." });
      }

      if (updatedItem.isDefault) {
        await stores.settings.update((settings) => ({
          ...settings,
          defaultPersonalityId: updatedItem.id
        }));
      } else {
        const hasDefault = updatedList.some((item) => item.isDefault);
        if (!hasDefault && updatedList.length) {
          const fallbackId = updatedList[0].id;
          await stores.personalities.set(
            updatedList.map((item) =>
              item.id === fallbackId ? { ...item, isDefault: true, updatedAt: nowIso() } : item
            )
          );
          await stores.settings.update((settings) => ({
            ...settings,
            defaultPersonalityId: fallbackId
          }));
        }
      }

      res.json(updatedItem);
    } catch (error) {
      if (error.message === "Personality not found.") {
        return res.status(404).json({ error: error.message });
      }
      if (error.message === "Personality name is required.") {
        return res.status(400).json({ error: error.message });
      }
      next(error);
    }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      const targetId = req.params.id;
      let removed = null;
      let nextDefaultId = null;

      const nextList = await stores.personalities.update((list) => {
        removed = list.find((item) => item.id === targetId) || null;
        if (!removed) {
          throw new Error("Personality not found.");
        }
        const filtered = list.filter((item) => item.id !== targetId);
        if (removed.isDefault && filtered.length) {
          filtered[0].isDefault = true;
          filtered[0].updatedAt = nowIso();
          nextDefaultId = filtered[0].id;
        }
        return filtered;
      });

      if (removed?.isDefault) {
        await stores.settings.update((settings) => ({
          ...settings,
          defaultPersonalityId: nextDefaultId || ""
        }));
      }

      res.json({
        deleted: true,
        remaining: nextList.length
      });
    } catch (error) {
      if (error.message === "Personality not found.") {
        return res.status(404).json({ error: error.message });
      }
      next(error);
    }
  });

  return router;
}

module.exports = createPersonalitiesRoutes;
