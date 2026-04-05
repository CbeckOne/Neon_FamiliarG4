import { escapeHtml } from "./utils.js";

function renderInlineMarkdown(text) {
  return text
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

export function renderMarkdown(text) {
  const safeSource = escapeHtml(text || "");
  if (!safeSource.trim()) {
    return "";
  }

  const blocks = [];
  let processed = safeSource.replace(/```([\w-]*)\n([\s\S]*?)```/g, (_match, lang, content) => {
    const index = blocks.length;
    blocks.push(
      `<pre><code class="lang-${escapeHtml(lang || "txt")}">${content.trimEnd()}</code></pre>`
    );
    return `@@CODE_BLOCK_${index}@@`;
  });

  processed = processed
    .split("\n")
    .map((line) => {
      if (line.startsWith("### ")) {
        return `<h4>${renderInlineMarkdown(line.slice(4))}</h4>`;
      }
      if (line.startsWith("## ")) {
        return `<h3>${renderInlineMarkdown(line.slice(3))}</h3>`;
      }
      if (line.startsWith("# ")) {
        return `<h2>${renderInlineMarkdown(line.slice(2))}</h2>`;
      }
      if (line.startsWith("- ")) {
        return `<li>${renderInlineMarkdown(line.slice(2))}</li>`;
      }
      if (!line.trim()) {
        return "<br/>";
      }
      return `<p>${renderInlineMarkdown(line)}</p>`;
    })
    .join("");

  processed = processed.replace(/(<li>[\s\S]*?<\/li>)/g, "<ul>$1</ul>");
  processed = processed.replace(/<\/ul>\s*<ul>/g, "");

  return processed.replace(/@@CODE_BLOCK_(\d+)@@/g, (_match, index) => blocks[Number(index)] || "");
}
