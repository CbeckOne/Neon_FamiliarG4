import { api } from "../api.js";
import { createOptionHtml } from "../templates.js";
import { byId, downloadJsonFile } from "../utils.js";

export function initSettingsScreen(ctx) {
  const fields = {
    accentTheme: byId("settings-accent-theme"),
    animationIntensity: byId("settings-animation-intensity"),
    defaultModel: byId("settings-default-model"),
    defaultTemperature: byId("settings-default-temperature"),
    defaultTemperatureValue: byId("settings-default-temperature-value"),
    defaultPersonalityId: byId("settings-default-personality"),
    defaultContextPresetId: byId("settings-default-preset"),
    autoSaveChats: byId("settings-auto-save"),
    markdownRendering: byId("settings-markdown"),
    streaming: byId("settings-streaming"),
    thinking: byId("settings-thinking"),
    ollamaHost: byId("settings-ollama-host"),
    dataStatus: byId("settings-data-status")
  };

  const saveBtn = byId("settings-save-btn");
  const resetBtn = byId("settings-reset-btn");
  const exportBackupBtn = byId("settings-export-backup-btn");
  const importBackupBtn = byId("settings-import-backup-btn");

  function renderModelAndLinkSelectors() {
    const selectedModel = fields.defaultModel.value || ctx.state.settings?.defaultModel || "";
    fields.defaultModel.innerHTML = [
      createOptionHtml("", "-- None --", selectedModel),
      ...ctx.state.models.map((model) => createOptionHtml(model.name, model.name, selectedModel))
    ].join("");

    const selectedPersona =
      fields.defaultPersonalityId.value || ctx.state.settings?.defaultPersonalityId || "";
    fields.defaultPersonalityId.innerHTML = [
      createOptionHtml("", "-- None --", selectedPersona),
      ...ctx.state.personalities.map((personality) =>
        createOptionHtml(personality.id, personality.name, selectedPersona)
      )
    ].join("");

    const selectedPreset =
      fields.defaultContextPresetId.value || ctx.state.settings?.defaultContextPresetId || "";
    fields.defaultContextPresetId.innerHTML = [
      createOptionHtml("", "-- None --", selectedPreset),
      ...ctx.state.presets.map((preset) => createOptionHtml(preset.id, preset.name, selectedPreset))
    ].join("");
  }

  function renderDataStatus() {
    const diagnostics = ctx.state.diagnostics;
    if (!diagnostics) {
      fields.dataStatus.value = "Diagnostics not loaded yet.";
      return;
    }

    const lines = [];
    lines.push(`Backend: ${diagnostics.backendOnline ? "online" : "offline"}`);
    lines.push(
      `Ollama: ${diagnostics.ollama?.reachable ? "reachable" : "unreachable"} (${diagnostics.ollama?.host || "-"})`
    );
    lines.push(`Models: ${diagnostics.models?.length || 0}`);
    lines.push(`Personalities: ${diagnostics.counts?.personalities || 0}`);
    lines.push(`Context Presets: ${diagnostics.counts?.presets || 0}`);
    lines.push(`Sessions: ${diagnostics.counts?.sessions || 0}`);
    lines.push("");
    lines.push("Storage:");

    (diagnostics.storage || []).forEach((entry) => {
      lines.push(`- ${entry.path} :: ${entry.exists ? "ok" : "missing"} :: ${entry.bytes} bytes`);
    });

    fields.dataStatus.value = lines.join("\n");
  }

  function toPayload() {
    return {
      accentTheme: fields.accentTheme.value,
      animationIntensity: fields.animationIntensity.value,
      defaultModel: fields.defaultModel.value,
      defaultTemperature: Number(fields.defaultTemperature.value || 0.7),
      defaultPersonalityId: fields.defaultPersonalityId.value,
      defaultContextPresetId: fields.defaultContextPresetId.value,
      autoSaveChats: fields.autoSaveChats.checked,
      markdownRendering: fields.markdownRendering.checked,
      streaming: fields.streaming.checked,
      thinking: fields.thinking.checked,
      ollamaHost: fields.ollamaHost.value.trim() || "http://localhost:11434"
    };
  }

  async function saveSettings() {
    const payload = toPayload();
    const updated = await api.settings.save(payload);
    ctx.state.settings = updated;
    ctx.applyThemeFromSettings();
    ctx.refreshGlobalSelectors();
    ctx.updateActiveModelChip(updated.defaultModel || "");
    await ctx.reloadStatus();
    render();
    ctx.notify("Settings saved.");
  }

  async function resetAppData() {
    const confirmed = window.confirm(
      "This will reset personalities, presets, sessions, and settings to defaults. Continue?"
    );
    if (!confirmed) {
      return;
    }
    await api.settings.reset();
    await ctx.loadAllData();
    ctx.chat.clearChat({ resetSession: true });
    ctx.notify("App data reset to defaults.");
  }

  async function exportBackup() {
    const [personalities, presets, sessions, settings] = await Promise.all([
      api.personalities.list(),
      api.presets.list(),
      api.sessions.list(),
      api.settings.get()
    ]);

    downloadJsonFile(`neon-familiar-backup-${Date.now()}.json`, {
      exportedAt: new Date().toISOString(),
      personalities,
      contextPresets: presets,
      sessions,
      settings
    });
    ctx.notify("Backup pack exported.");
  }

  async function importBackup() {
    const parsed = await ctx.pickJsonFile();
    if (!parsed) {
      return;
    }
    await api.backup.import(parsed);
    await ctx.loadAllData();
    ctx.notify("Backup pack imported.");
  }

  function bindEvents() {
    fields.defaultTemperature.addEventListener("input", () => {
      fields.defaultTemperatureValue.textContent = Number(fields.defaultTemperature.value).toFixed(2);
    });

    saveBtn.addEventListener("click", () => {
      saveSettings().catch((error) => ctx.notify(`Settings save failed: ${error.message}`, "error"));
    });

    resetBtn.addEventListener("click", () => {
      resetAppData().catch((error) => ctx.notify(`Reset failed: ${error.message}`, "error"));
    });

    exportBackupBtn.addEventListener("click", () => {
      exportBackup().catch((error) => ctx.notify(`Backup export failed: ${error.message}`, "error"));
    });

    importBackupBtn.addEventListener("click", () => {
      importBackup().catch((error) => ctx.notify(`Backup import failed: ${error.message}`, "error"));
    });
  }

  function render() {
    const settings = ctx.state.settings || {};
    fields.accentTheme.value = settings.accentTheme || "cyan";
    fields.animationIntensity.value = settings.animationIntensity || "medium";
    fields.defaultTemperature.value = String(settings.defaultTemperature ?? 0.7);
    fields.defaultTemperatureValue.textContent = Number(fields.defaultTemperature.value).toFixed(2);
    fields.autoSaveChats.checked = Boolean(settings.autoSaveChats);
    fields.markdownRendering.checked = Boolean(settings.markdownRendering);
    fields.streaming.checked = Boolean(settings.streaming);
    fields.thinking.checked = settings.thinking !== false;
    fields.ollamaHost.value = settings.ollamaHost || "http://localhost:11434";

    renderModelAndLinkSelectors();
    fields.defaultModel.value = settings.defaultModel || "";
    fields.defaultPersonalityId.value = settings.defaultPersonalityId || "";
    fields.defaultContextPresetId.value = settings.defaultContextPresetId || "";
    renderDataStatus();
  }

  bindEvents();

  return {
    render
  };
}
