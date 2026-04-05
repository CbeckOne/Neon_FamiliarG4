function appendSection(sections, title, content) {
  const text = typeof content === "string" ? content.trim() : "";
  if (!text) {
    return;
  }
  sections.push(`## ${title}\n${text}`);
}

function assembleSystemPrompt({
  personality,
  contextPreset,
  sessionInstructions,
  adHocSystemPrompt
}) {
  const sections = [];

  appendSection(sections, "Personality", personality?.systemPrompt);
  appendSection(sections, "Context Preset", contextPreset?.contextText);
  appendSection(sections, "Session Instructions", sessionInstructions);
  appendSection(sections, "Ad Hoc Instructions", adHocSystemPrompt);

  if (!sections.length) {
    return "You are a helpful local AI assistant. Provide clear, actionable, and concise responses.";
  }

  return sections.join("\n\n");
}

module.exports = {
  assembleSystemPrompt
};
