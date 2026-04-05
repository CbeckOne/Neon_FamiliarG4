import { byId } from "../utils.js";

export function initToolsScreen(ctx) {
  const toolsGrid = byId("tools-grid");

  function render() {
    toolsGrid.innerHTML = ctx.state.tools
      .map(
        (tool) => `
          <article class="tool-card">
            <h4>${tool.name}</h4>
            <p>${tool.description || ""}</p>
            <button data-tool-id="${tool.id}">Use Template</button>
          </article>
        `
      )
      .join("");
  }

  toolsGrid.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-tool-id]");
    if (!button) {
      return;
    }
    const tool = ctx.state.tools.find((entry) => entry.id === button.dataset.toolId);
    if (!tool) {
      return;
    }
    ctx.openScreen("chat");
    ctx.chat.applyToolTemplate(tool.template || "");
    ctx.notify(`Loaded tool: ${tool.name}`);
  });

  return { render };
}
