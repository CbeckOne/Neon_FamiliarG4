import { formatTime, escapeHtml } from "./utils.js";
import { renderMarkdown } from "./markdown.js";

export function createOptionHtml(value, label, selectedValue = "") {
  const selected = String(value) === String(selectedValue) ? "selected" : "";
  return `<option value="${escapeHtml(value)}" ${selected}>${escapeHtml(label)}</option>`;
}

export function createItemCardHtml({
  id,
  title,
  subtitle = "",
  meta = "",
  active = false
}) {
  return `
    <article class="item-card ${active ? "active" : ""}" data-id="${escapeHtml(id)}">
      <strong>${escapeHtml(title)}</strong>
      <small>${escapeHtml(subtitle)}</small>
      ${meta ? `<small>${escapeHtml(meta)}</small>` : ""}
    </article>
  `;
}

export function createMessageHtml(message, { markdown = true } = {}) {
  const role = message.role === "user" ? "user" : "assistant";
  const roleLabel = role === "user" ? "User" : "Familiar";
  const contentHtml = markdown
    ? renderMarkdown(message.content || "")
    : `<pre>${escapeHtml(message.content || "")}</pre>`;

  return `
    <article class="message ${role}" data-message-id="${escapeHtml(message.id || "")}">
      <header class="message-header">
        <span>${roleLabel}</span>
        <span>${formatTime(message.timestamp)}</span>
      </header>
      <div class="message-content">${contentHtml}</div>
      <div class="message-actions">
        <button class="copy-message-btn" data-copy="${escapeHtml(message.content || "")}">Copy</button>
      </div>
    </article>
  `;
}
