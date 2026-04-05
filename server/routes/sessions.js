const express = require("express");
const { createId } = require("../utils/id");
const { ensureMessageArray, toStringOrEmpty } = require("../utils/validators");
const { nowIso } = require("../utils/time");

function deriveTitle(inputTitle, messages) {
  const explicit = toStringOrEmpty(inputTitle);
  if (explicit) {
    return explicit;
  }

  const firstUserMessage = (messages || []).find((message) => message.role === "user");
  if (!firstUserMessage) {
    return "Untitled Session";
  }
  const content = firstUserMessage.content.trim();
  if (!content) {
    return "Untitled Session";
  }
  if (content.length <= 60) {
    return content;
  }
  return `${content.slice(0, 57)}...`;
}

function sanitizeSession(input, existing = null) {
  const messages = ensureMessageArray(input.messages);
  return {
    id: toStringOrEmpty(input.id) || existing?.id || createId("session"),
    title: deriveTitle(input.title, messages.length ? messages : existing?.messages || []),
    personalityId: toStringOrEmpty(input.personalityId),
    contextPresetId: toStringOrEmpty(input.contextPresetId),
    model: toStringOrEmpty(input.model),
    sessionInstructions: toStringOrEmpty(input.sessionInstructions),
    messages: messages.length ? messages : existing?.messages || [],
    createdAt: existing?.createdAt || input.createdAt || nowIso(),
    updatedAt: nowIso()
  };
}

function filterSessions(items, query) {
  const q = String(query || "").trim().toLowerCase();
  if (!q) {
    return items;
  }
  return items.filter((item) => {
    const haystack = [item.title, item.model, item.sessionInstructions].join(" ").toLowerCase();
    return haystack.includes(q);
  });
}

function sortSessions(items) {
  return [...items].sort((a, b) => {
    const one = Date.parse(a.updatedAt || a.createdAt || 0);
    const two = Date.parse(b.updatedAt || b.createdAt || 0);
    return two - one;
  });
}

function createSessionsRoutes({ stores }) {
  const router = express.Router();

  router.get("/", async (req, res, next) => {
    try {
      const list = await stores.sessions.get();
      const filtered = filterSessions(list, req.query.q);
      res.json(sortSessions(filtered));
    } catch (error) {
      next(error);
    }
  });

  router.get("/export/:id", async (req, res, next) => {
    try {
      const list = await stores.sessions.get();
      const item = list.find((session) => session.id === req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Session not found." });
      }

      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${item.title.replace(/\s+/g, "-").toLowerCase()}.session.json"`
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
        : Array.isArray(req.body.sessions)
          ? req.body.sessions
          : [req.body];
      const incoming = source.map((entry) => sanitizeSession(entry)).filter((entry) => entry.title);

      if (!incoming.length) {
        return res.status(400).json({ error: "No valid sessions found in payload." });
      }

      const updated = await stores.sessions.update((current) => {
        const seen = new Set(current.map((item) => item.id));
        const merged = [...current];
        for (const item of incoming) {
          let id = item.id;
          while (seen.has(id)) {
            id = createId("session");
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
      const list = await stores.sessions.get();
      const source = list.find((item) => item.id === req.params.id);
      if (!source) {
        return res.status(404).json({ error: "Session not found." });
      }

      const duplicate = {
        ...source,
        id: createId("session"),
        title: `${source.title} (Copy)`,
        messages: [...source.messages],
        createdAt: nowIso(),
        updatedAt: nowIso()
      };

      await stores.sessions.set([duplicate, ...list]);
      res.status(201).json(duplicate);
    } catch (error) {
      next(error);
    }
  });

  router.get("/:id", async (req, res, next) => {
    try {
      const list = await stores.sessions.get();
      const item = list.find((session) => session.id === req.params.id);
      if (!item) {
        return res.status(404).json({ error: "Session not found." });
      }
      res.json(item);
    } catch (error) {
      next(error);
    }
  });

  router.post("/", async (req, res, next) => {
    try {
      const nextItem = sanitizeSession(req.body);
      await stores.sessions.update((list) => [nextItem, ...list]);
      res.status(201).json(nextItem);
    } catch (error) {
      next(error);
    }
  });

  router.put("/:id", async (req, res, next) => {
    try {
      const targetId = req.params.id;
      let updatedItem = null;

      await stores.sessions.update((list) => {
        let found = false;
        const nextList = list.map((item) => {
          if (item.id !== targetId) {
            return item;
          }
          found = true;
          updatedItem = sanitizeSession({ ...item, ...req.body, id: item.id }, item);
          return updatedItem;
        });

        if (!found) {
          throw new Error("Session not found.");
        }
        return nextList;
      });

      res.json(updatedItem);
    } catch (error) {
      if (error.message === "Session not found.") {
        return res.status(404).json({ error: error.message });
      }
      next(error);
    }
  });

  router.delete("/:id", async (req, res, next) => {
    try {
      const targetId = req.params.id;
      let deleted = false;
      const nextList = await stores.sessions.update((list) => {
        const filtered = list.filter((item) => item.id !== targetId);
        deleted = filtered.length !== list.length;
        return filtered;
      });

      if (!deleted) {
        return res.status(404).json({ error: "Session not found." });
      }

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

module.exports = createSessionsRoutes;
