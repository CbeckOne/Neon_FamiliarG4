import { api } from "../api.js";
import { createItemCardHtml, createOptionHtml } from "../templates.js";
import { byId, debounce, downloadJsonFile } from "../utils.js";

export function initSessionsScreen(ctx) {
  const searchInput = byId("session-search-input");
  const listEl = byId("session-list");

  const fields = {
    id: byId("session-id"),
    title: byId("session-title"),
    model: byId("session-model"),
    personalityId: byId("session-personality-select"),
    contextPresetId: byId("session-preset-select"),
    sessionInstructions: byId("session-instructions-field"),
    messageCount: byId("session-message-count")
  };

  const newBtn = byId("session-new-btn");
  const importBtn = byId("session-import-btn");
  const saveBtn = byId("session-save-btn");
  const openBtn = byId("session-open-btn");
  const duplicateBtn = byId("session-duplicate-btn");
  const deleteBtn = byId("session-delete-btn");
  const exportBtn = byId("session-export-btn");

  let selectedId = "";

  function renderLinkedSelectors() {
    fields.personalityId.innerHTML = [
      createOptionHtml("", "-- None --", fields.personalityId.value),
      ...ctx.state.personalities.map((personality) =>
        createOptionHtml(personality.id, personality.name, fields.personalityId.value)
      )
    ].join("");

    fields.contextPresetId.innerHTML = [
      createOptionHtml("", "-- None --", fields.contextPresetId.value),
      ...ctx.state.presets.map((preset) =>
        createOptionHtml(preset.id, preset.name, fields.contextPresetId.value)
      )
    ].join("");
  }

  function setFormData(session = null) {
    fields.id.value = session?.id || "";
    fields.title.value = session?.title || "";
    fields.model.value = session?.model || "";
    fields.personalityId.value = session?.personalityId || "";
    fields.contextPresetId.value = session?.contextPresetId || "";
    fields.sessionInstructions.value = session?.sessionInstructions || "";
    fields.messageCount.value = String(session?.messages?.length || 0);
    renderLinkedSelectors();
  }

  function getSelectedSession() {
    return ctx.state.sessions.find((session) => session.id === selectedId) || null;
  }

  function renderList(queryText = "") {
    const query = queryText.trim().toLowerCase();
    const filtered = ctx.state.sessions.filter((session) => {
      if (!query) {
        return true;
      }
      const haystack = [session.title, session.model, session.sessionInstructions]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    listEl.innerHTML = filtered
      .map((session) =>
        createItemCardHtml({
          id: session.id,
          title: session.title || "Untitled Session",
          subtitle: session.model || "No model",
          meta: `${session.messages?.length || 0} messages`,
          active: session.id === selectedId
        })
      )
      .join("");
  }

  function selectById(id) {
    selectedId = id;
    setFormData(getSelectedSession());
    renderList(searchInput.value);
  }

  function clearForm() {
    selectedId = "";
    setFormData(null);
    renderList(searchInput.value);
  }

  async function saveCurrent() {
    const existing = getSelectedSession();
    const payload = {
      title: fields.title.value.trim() || "Untitled Session",
      model: fields.model.value.trim(),
      personalityId: fields.personalityId.value.trim(),
      contextPresetId: fields.contextPresetId.value.trim(),
      sessionInstructions: fields.sessionInstructions.value.trim(),
      messages: existing?.messages || []
    };

    if (selectedId) {
      await api.sessions.update(selectedId, payload);
      ctx.notify("Session updated.");
    } else {
      const created = await api.sessions.create(payload);
      selectedId = created.id;
      ctx.notify("Session created.");
    }

    await ctx.reloadSessions();
    selectById(selectedId || ctx.state.sessions[0]?.id || "");
    ctx.refreshGlobalSelectors();
  }

  async function openCurrent() {
    if (!selectedId) {
      ctx.notify("Select a session to open.", "warn");
      return;
    }
    await ctx.chat.loadSessionById(selectedId);
    ctx.openScreen("chat");
    ctx.notify("Session opened in chat.");
  }

  async function duplicateCurrent() {
    if (!selectedId) {
      ctx.notify("Select a session to duplicate.", "warn");
      return;
    }
    const copy = await api.sessions.duplicate(selectedId);
    await ctx.reloadSessions();
    selectById(copy.id);
    ctx.refreshGlobalSelectors();
    ctx.notify("Session duplicated.");
  }

  async function deleteCurrent() {
    if (!selectedId) {
      ctx.notify("Select a session to delete.", "warn");
      return;
    }
    if (!window.confirm("Delete this session?")) {
      return;
    }
    await api.sessions.remove(selectedId);
    await ctx.reloadSessions();
    if (ctx.state.activeSessionId === selectedId) {
      ctx.state.activeSessionId = "";
      ctx.chat.clearChat({ resetSession: true });
    }
    selectedId = ctx.state.sessions[0]?.id || "";
    setFormData(getSelectedSession());
    renderList(searchInput.value);
    ctx.refreshGlobalSelectors();
    ctx.notify("Session deleted.");
  }

  async function importJson() {
    const parsed = await ctx.pickJsonFile();
    if (!parsed) {
      return;
    }
    await api.sessions.import(parsed);
    await ctx.reloadSessions();
    renderList(searchInput.value);
    ctx.refreshGlobalSelectors();
    ctx.notify("Sessions imported.");
  }

  function exportCurrent() {
    const session = getSelectedSession();
    if (!session) {
      ctx.notify("Select a session to export.", "warn");
      return;
    }
    const filename = `${session.title.replace(/\s+/g, "-").toLowerCase()}.session.json`;
    downloadJsonFile(filename, session);
    ctx.notify("Session exported.");
  }

  function bindEvents() {
    listEl.addEventListener("click", (event) => {
      const card = event.target.closest(".item-card");
      if (!card) {
        return;
      }
      selectById(card.dataset.id);
    });

    newBtn.addEventListener("click", clearForm);
    saveBtn.addEventListener("click", () => {
      saveCurrent().catch((error) => ctx.notify(`Save failed: ${error.message}`, "error"));
    });
    openBtn.addEventListener("click", () => {
      openCurrent().catch((error) => ctx.notify(`Open failed: ${error.message}`, "error"));
    });
    duplicateBtn.addEventListener("click", () => {
      duplicateCurrent().catch((error) => ctx.notify(`Duplicate failed: ${error.message}`, "error"));
    });
    deleteBtn.addEventListener("click", () => {
      deleteCurrent().catch((error) => ctx.notify(`Delete failed: ${error.message}`, "error"));
    });
    importBtn.addEventListener("click", () => {
      importJson().catch((error) => ctx.notify(`Import failed: ${error.message}`, "error"));
    });
    exportBtn.addEventListener("click", exportCurrent);

    searchInput.addEventListener(
      "input",
      debounce(() => {
        renderList(searchInput.value);
      }, 130)
    );
  }

  bindEvents();

  return {
    render() {
      if (!selectedId && ctx.state.sessions.length) {
        selectedId = ctx.state.sessions[0].id;
      }
      setFormData(getSelectedSession());
      renderLinkedSelectors();
      renderList(searchInput.value);
    }
  };
}
