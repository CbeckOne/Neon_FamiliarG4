import { api } from "../api.js";
import { createItemCardHtml } from "../templates.js";
import { byId, debounce, downloadJsonFile, toTagArray } from "../utils.js";

export function initPresetsScreen(ctx) {
  const searchInput = byId("preset-search-input");
  const listEl = byId("preset-list");
  const previewOutput = byId("preset-preview-output");

  const fields = {
    id: byId("preset-id"),
    name: byId("preset-name"),
    description: byId("preset-description"),
    contextText: byId("preset-context-text"),
    tags: byId("preset-tags")
  };

  const newBtn = byId("preset-new-btn");
  const importBtn = byId("preset-import-btn");
  const saveBtn = byId("preset-save-btn");
  const duplicateBtn = byId("preset-duplicate-btn");
  const deleteBtn = byId("preset-delete-btn");
  const exportBtn = byId("preset-export-btn");
  const applyBtn = byId("preset-apply-btn");
  const previewBtn = byId("preset-preview-btn");

  let selectedId = "";

  function toPayload() {
    return {
      id: fields.id.value.trim(),
      name: fields.name.value.trim(),
      description: fields.description.value.trim(),
      contextText: fields.contextText.value.trim(),
      tags: toTagArray(fields.tags.value)
    };
  }

  function setFormData(preset = null) {
    fields.id.value = preset?.id || "";
    fields.name.value = preset?.name || "";
    fields.description.value = preset?.description || "";
    fields.contextText.value = preset?.contextText || "";
    fields.tags.value = (preset?.tags || []).join(", ");
    previewOutput.value = preset?.contextText || "";
  }

  function renderList(filterQuery = "") {
    const query = filterQuery.trim().toLowerCase();
    const filtered = ctx.state.presets.filter((item) => {
      if (!query) {
        return true;
      }
      const haystack = [item.name, item.description, item.contextText, ...(item.tags || [])]
        .join(" ")
        .toLowerCase();
      return haystack.includes(query);
    });

    listEl.innerHTML = filtered
      .map((item) =>
        createItemCardHtml({
          id: item.id,
          title: item.name,
          subtitle: item.description || "No description",
          meta: (item.tags || []).slice(0, 4).join(", "),
          active: item.id === selectedId
        })
      )
      .join("");
  }

  function selectById(id) {
    selectedId = id;
    const preset = ctx.state.presets.find((item) => item.id === id) || null;
    setFormData(preset);
    renderList(searchInput.value);
  }

  async function saveCurrent() {
    const payload = toPayload();
    if (!payload.name) {
      ctx.notify("Preset name is required.", "warn");
      return;
    }
    if (payload.id) {
      await api.presets.update(payload.id, payload);
      selectedId = payload.id;
      ctx.notify("Preset updated.");
    } else {
      const created = await api.presets.create(payload);
      selectedId = created.id;
      ctx.notify("Preset created.");
    }

    await ctx.reloadPresets();
    ctx.refreshGlobalSelectors();
    selectById(selectedId);
  }

  async function duplicateCurrent() {
    if (!selectedId) {
      ctx.notify("Select a preset to duplicate.", "warn");
      return;
    }
    const duplicate = await api.presets.duplicate(selectedId);
    await ctx.reloadPresets();
    ctx.refreshGlobalSelectors();
    selectById(duplicate.id);
    ctx.notify("Preset duplicated.");
  }

  async function deleteCurrent() {
    if (!selectedId) {
      ctx.notify("Select a preset to delete.", "warn");
      return;
    }
    if (!window.confirm("Delete this context preset?")) {
      return;
    }
    await api.presets.remove(selectedId);
    await ctx.reloadPresets();
    ctx.refreshGlobalSelectors();
    selectedId = ctx.state.presets[0]?.id || "";
    setFormData(ctx.state.presets[0] || null);
    renderList(searchInput.value);
    ctx.notify("Preset deleted.");
  }

  async function importJson() {
    const parsed = await ctx.pickJsonFile();
    if (!parsed) {
      return;
    }
    await api.presets.import(parsed);
    await ctx.reloadPresets();
    ctx.refreshGlobalSelectors();
    renderList(searchInput.value);
    ctx.notify("Presets imported.");
  }

  function exportCurrent() {
    if (!selectedId) {
      ctx.notify("Select a preset to export.", "warn");
      return;
    }
    const preset = ctx.state.presets.find((item) => item.id === selectedId);
    if (!preset) {
      return;
    }
    const filename = `${preset.name.replace(/\s+/g, "-").toLowerCase()}.preset.json`;
    downloadJsonFile(filename, preset);
    ctx.notify("Preset exported.");
  }

  async function applyCurrent() {
    if (!selectedId) {
      ctx.notify("Select a preset first.", "warn");
      return;
    }
    ctx.setChatPreset(selectedId);
    ctx.openScreen("chat");
    await ctx.chat.refreshPromptPreview();
    ctx.notify("Applied preset to chat.");
  }

  function bindEvents() {
    listEl.addEventListener("click", (event) => {
      const card = event.target.closest(".item-card");
      if (!card) {
        return;
      }
      selectById(card.dataset.id);
    });

    newBtn.addEventListener("click", () => {
      selectedId = "";
      setFormData(null);
      renderList(searchInput.value);
    });

    saveBtn.addEventListener("click", () => {
      saveCurrent().catch((error) => ctx.notify(`Save failed: ${error.message}`, "error"));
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
    applyBtn.addEventListener("click", () => {
      applyCurrent().catch((error) => ctx.notify(`Apply failed: ${error.message}`, "error"));
    });
    previewBtn.addEventListener("click", () => {
      previewOutput.value = fields.contextText.value.trim();
    });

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
      const fallback = selectedId || ctx.state.settings?.defaultContextPresetId || ctx.state.presets[0]?.id;
      selectedId = fallback || "";
      setFormData(ctx.state.presets.find((item) => item.id === selectedId) || null);
      renderList(searchInput.value);
    }
  };
}
