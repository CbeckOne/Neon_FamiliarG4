import { api } from "../api.js";
import { createItemCardHtml } from "../templates.js";
import { byId, debounce, downloadJsonFile, toTagArray } from "../utils.js";

export function initPersonalitiesScreen(ctx) {
  const searchInput = byId("personality-search-input");
  const listEl = byId("personality-list");
  const previewOutput = byId("personality-preview-output");

  const fields = {
    id: byId("personality-id"),
    name: byId("personality-name"),
    description: byId("personality-description"),
    systemPrompt: byId("personality-system-prompt"),
    tone: byId("personality-tone"),
    styleTags: byId("personality-style-tags"),
    defaultModel: byId("personality-default-model"),
    defaultTemperature: byId("personality-default-temperature"),
    avatarLabel: byId("personality-avatar-label"),
    colorAccent: byId("personality-color-accent"),
    isDefault: byId("personality-is-default")
  };

  const newBtn = byId("personality-new-btn");
  const importBtn = byId("personality-import-btn");
  const saveBtn = byId("personality-save-btn");
  const duplicateBtn = byId("personality-duplicate-btn");
  const deleteBtn = byId("personality-delete-btn");
  const exportBtn = byId("personality-export-btn");
  const applyBtn = byId("personality-apply-btn");
  const previewBtn = byId("personality-preview-btn");

  let selectedId = "";

  function toFormData() {
    return {
      id: fields.id.value.trim(),
      name: fields.name.value.trim(),
      description: fields.description.value.trim(),
      systemPrompt: fields.systemPrompt.value.trim(),
      tone: fields.tone.value.trim(),
      styleTags: toTagArray(fields.styleTags.value),
      defaultModel: fields.defaultModel.value.trim(),
      defaultTemperature: Number(fields.defaultTemperature.value || 0.7),
      avatarLabel: fields.avatarLabel.value.trim(),
      colorAccent: fields.colorAccent.value.trim(),
      isDefault: fields.isDefault.checked
    };
  }

  function setFormData(personality = null) {
    fields.id.value = personality?.id || "";
    fields.name.value = personality?.name || "";
    fields.description.value = personality?.description || "";
    fields.systemPrompt.value = personality?.systemPrompt || "";
    fields.tone.value = personality?.tone || "";
    fields.styleTags.value = (personality?.styleTags || []).join(", ");
    fields.defaultModel.value = personality?.defaultModel || ctx.state.settings?.defaultModel || "";
    fields.defaultTemperature.value = String(personality?.defaultTemperature ?? 0.7);
    fields.avatarLabel.value = personality?.avatarLabel || "";
    fields.colorAccent.value = personality?.colorAccent || "cyan";
    fields.isDefault.checked = Boolean(personality?.isDefault);
    previewOutput.value = personality?.systemPrompt || "";
  }

  function renderList(filterQuery = "") {
    const query = filterQuery.trim().toLowerCase();
    const filtered = ctx.state.personalities.filter((item) => {
      if (!query) {
        return true;
      }
      const haystack = [item.name, item.description, item.tone, ...(item.styleTags || [])]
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
          meta: `${item.avatarLabel || "--"} | temp ${Number(item.defaultTemperature || 0.7).toFixed(2)}${
            item.isDefault ? " | DEFAULT" : ""
          }`,
          active: item.id === selectedId
        })
      )
      .join("");
  }

  function selectById(id) {
    selectedId = id;
    const personality = ctx.state.personalities.find((item) => item.id === id) || null;
    setFormData(personality);
    renderList(searchInput.value);
  }

  async function saveCurrent() {
    const payload = toFormData();
    if (!payload.name) {
      ctx.notify("Personality name is required.", "warn");
      return;
    }

    if (payload.id) {
      await api.personalities.update(payload.id, payload);
      ctx.notify("Personality updated.");
      selectedId = payload.id;
    } else {
      const created = await api.personalities.create(payload);
      ctx.notify("Personality created.");
      selectedId = created.id;
    }

    await ctx.reloadPersonalities();
    ctx.refreshGlobalSelectors();
    selectById(selectedId);
  }

  async function duplicateCurrent() {
    if (!selectedId) {
      ctx.notify("Select a personality to duplicate.", "warn");
      return;
    }
    const duplicate = await api.personalities.duplicate(selectedId);
    await ctx.reloadPersonalities();
    ctx.refreshGlobalSelectors();
    selectById(duplicate.id);
    ctx.notify("Personality duplicated.");
  }

  async function deleteCurrent() {
    if (!selectedId) {
      ctx.notify("Select a personality to delete.", "warn");
      return;
    }
    const confirmed = window.confirm("Delete this personality?");
    if (!confirmed) {
      return;
    }
    await api.personalities.remove(selectedId);
    await ctx.reloadPersonalities();
    ctx.refreshGlobalSelectors();
    selectedId = ctx.state.personalities[0]?.id || "";
    setFormData(ctx.state.personalities[0] || null);
    renderList(searchInput.value);
    ctx.notify("Personality deleted.");
  }

  async function importJson() {
    const parsed = await ctx.pickJsonFile();
    if (!parsed) {
      return;
    }
    await api.personalities.import(parsed);
    await ctx.reloadPersonalities();
    ctx.refreshGlobalSelectors();
    renderList(searchInput.value);
    ctx.notify("Personalities imported.");
  }

  function exportCurrent() {
    if (!selectedId) {
      ctx.notify("Select a personality to export.", "warn");
      return;
    }
    const personality = ctx.state.personalities.find((item) => item.id === selectedId);
    if (!personality) {
      return;
    }
    const filename = `${personality.name.replace(/\s+/g, "-").toLowerCase()}.personality.json`;
    downloadJsonFile(filename, personality);
    ctx.notify("Personality exported.");
  }

  async function applyCurrent() {
    if (!selectedId) {
      ctx.notify("Select a personality first.", "warn");
      return;
    }
    ctx.setChatPersonality(selectedId);
    ctx.openScreen("chat");
    await ctx.chat.refreshPromptPreview();
    ctx.notify("Applied personality to chat.");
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
      previewOutput.value = fields.systemPrompt.value.trim();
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
      const defaultId =
        selectedId ||
        ctx.state.settings?.defaultPersonalityId ||
        ctx.state.personalities[0]?.id ||
        "";
      selectedId = defaultId;
      setFormData(ctx.state.personalities.find((item) => item.id === selectedId) || null);
      renderList(searchInput.value);
    }
  };
}
