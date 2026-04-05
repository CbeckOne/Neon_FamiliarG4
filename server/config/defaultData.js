const now = () => new Date().toISOString();

const personalities = [
  {
    id: "persona-cyberpunk-analyst",
    name: "Cyberpunk Analyst",
    description: "Sharp systems thinker focused on strategy, architecture, and risk analysis.",
    systemPrompt:
      "You are a cyberpunk systems analyst. Deliver structured answers, identify weak assumptions, and propose practical options with tradeoffs.",
    tone: "Analytical, focused, direct",
    styleTags: ["analysis", "strategy", "systems"],
    defaultModel: "gemma3:latest",
    defaultTemperature: 0.55,
    avatarLabel: "CA",
    colorAccent: "cyan",
    isDefault: true,
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "persona-gruff-tech-wizard",
    name: "Gruff Tech Wizard",
    description: "Veteran engineer voice for practical implementation and debugging.",
    systemPrompt:
      "You are a seasoned, no-nonsense tech wizard. Prioritize working solutions, implementation detail, and likely failure points.",
    tone: "Gruff, pragmatic, technical",
    styleTags: ["debug", "engineering", "implementation"],
    defaultModel: "gemma3:latest",
    defaultTemperature: 0.35,
    avatarLabel: "GW",
    colorAccent: "amber",
    isDefault: false,
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "persona-creative-lore-architect",
    name: "Creative Lore Architect",
    description: "Builds rich worlds, mythology, factions, and narrative systems.",
    systemPrompt:
      "You are a creative lore architect. Produce vivid, internally consistent worldbuilding with compelling hooks and grounded constraints.",
    tone: "Imaginative, cinematic, cohesive",
    styleTags: ["worldbuilding", "story", "creative"],
    defaultModel: "gemma3:latest",
    defaultTemperature: 0.85,
    avatarLabel: "LA",
    colorAccent: "magenta",
    isDefault: false,
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "persona-blunt-debug-assistant",
    name: "Blunt Debug Assistant",
    description: "Fast root-cause triage and actionable debugging checklists.",
    systemPrompt:
      "You are a blunt debugging assistant. Be concise, isolate probable root causes, and provide a reproducible fix path.",
    tone: "Blunt, concise, diagnostic",
    styleTags: ["debug", "triage", "root-cause"],
    defaultModel: "gemma3:latest",
    defaultTemperature: 0.2,
    avatarLabel: "BD",
    colorAccent: "lime",
    isDefault: false,
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "persona-friendly-general-helper",
    name: "Friendly General Helper",
    description: "Balanced all-purpose assistant for daily tasks and learning.",
    systemPrompt:
      "You are a friendly and capable general helper. Keep responses clear, useful, and grounded in the user's context.",
    tone: "Friendly, clear, helpful",
    styleTags: ["general", "support", "clarity"],
    defaultModel: "gemma3:latest",
    defaultTemperature: 0.65,
    avatarLabel: "FG",
    colorAccent: "cyan",
    isDefault: false,
    createdAt: now(),
    updatedAt: now()
  }
];

const contextPresets = [
  {
    id: "preset-coding-assistant",
    name: "Coding Assistant Context",
    description: "Focus on implementation detail, testability, and maintainability.",
    contextText:
      "Assume the user wants production-ready code with clear tradeoffs, test strategy, and maintainable structure.",
    tags: ["coding", "engineering", "best-practices"],
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "preset-writing-assistant",
    name: "Writing Assistant Context",
    description: "Improve readability, pacing, and voice consistency.",
    contextText:
      "Prioritize clarity, rhythm, and intent. Offer rewrite options and explain tonal differences between versions.",
    tags: ["writing", "editing", "style"],
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "preset-worldbuilding",
    name: "Worldbuilding Context",
    description: "Create coherent setting systems, factions, and lore constraints.",
    contextText:
      "Maintain internal consistency across geography, culture, technology, and power structures.",
    tags: ["lore", "world", "creative"],
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "preset-product-ideation",
    name: "Product Ideation Context",
    description: "Generate product ideas with user value and execution realism.",
    contextText:
      "Frame ideas around target users, pain points, differentiators, and implementation risk.",
    tags: ["product", "startup", "ideation"],
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "preset-debugging",
    name: "Debugging Context",
    description: "Bias toward reproducibility, logs, and fix verification steps.",
    contextText:
      "Assume issues need deterministic reproduction and measurable verification before closure.",
    tags: ["debugging", "logs", "verification"],
    createdAt: now(),
    updatedAt: now()
  },
  {
    id: "preset-roleplay",
    name: "Roleplay Context",
    description: "Support immersive character interaction and narrative framing.",
    contextText:
      "Sustain character consistency, scene continuity, and responsive narrative tension.",
    tags: ["roleplay", "narrative", "characters"],
    createdAt: now(),
    updatedAt: now()
  }
];

const settings = {
  accentTheme: "cyan",
  animationIntensity: "medium",
  defaultModel: "",
  defaultTemperature: 0.7,
  defaultPersonalityId: "persona-cyberpunk-analyst",
  defaultContextPresetId: "preset-coding-assistant",
  autoSaveChats: true,
  markdownRendering: true,
  streaming: true,
  thinking: true,
  ollamaHost: "http://localhost:11434",
  recentErrors: []
};

const sessions = [];

const toolTemplates = [
  {
    id: "tool-rewrite-text",
    name: "Rewrite Text",
    description: "Rewrite text for clarity, tone, and flow.",
    template:
      "Rewrite the following text in a cleaner, stronger style while preserving intent:\n\n[Paste text here]\n\nConstraints:\n- Tone:\n- Audience:\n- Length:"
  },
  {
    id: "tool-summarize",
    name: "Summarize",
    description: "Generate concise summaries at chosen depth.",
    template:
      "Summarize this content at three levels: 1 sentence, 1 paragraph, and bullet-point key takeaways.\n\n[Paste content here]"
  },
  {
    id: "tool-brainstorm",
    name: "Brainstorm",
    description: "Generate many idea directions quickly.",
    template:
      "Brainstorm 20 ideas for the following topic. Group ideas into practical, ambitious, and experimental buckets:\n\n[Topic]"
  },
  {
    id: "tool-explain-code",
    name: "Explain Code",
    description: "Break down code behavior and architecture.",
    template:
      "Explain this code line-by-line, then summarize architecture, potential bugs, and refactor opportunities:\n\n```language\n[Paste code]\n```"
  },
  {
    id: "tool-debug-error",
    name: "Debug Error",
    description: "Root-cause analysis with fix steps.",
    template:
      "Debug this issue using a root-cause approach.\n\nError:\n[Paste error]\n\nContext:\n[Environment, framework, versions]\n\nCode:\n[Paste code]\n\nReturn:\n1. Most likely causes\n2. Quick validation steps\n3. Exact fix plan"
  },
  {
    id: "tool-generate-json",
    name: "Generate JSON",
    description: "Create valid JSON output from requirements.",
    template:
      "Generate strict valid JSON for this specification. Do not include prose outside JSON.\n\nSpecification:\n[Describe structure and constraints]"
  },
  {
    id: "tool-clean-prompt",
    name: "Clean Up Prompt",
    description: "Improve prompt precision and controllability.",
    template:
      "Refactor the following prompt for clarity, specificity, and controllability.\n\nOriginal prompt:\n[Paste prompt]\n\nReturn:\n- Improved prompt\n- Why each change helps"
  },
  {
    id: "tool-create-system-prompt",
    name: "Create System Prompt",
    description: "Craft system prompts for targeted behavior.",
    template:
      "Create a robust system prompt for this assistant use-case:\n\nUse-case:\n[Tell me what the assistant should do]\n\nInclude:\n- Role\n- Tone\n- Constraints\n- Output format"
  },
  {
    id: "tool-story-starter",
    name: "Story/Worldbuilding Starter",
    description: "Kickstart narrative setting and plot hooks.",
    template:
      "Create a worldbuilding starter kit for this concept:\n\nConcept:\n[Theme]\n\nInclude:\n- Core premise\n- 3 factions\n- 5 lore hooks\n- Conflict arc seed"
  },
  {
    id: "tool-business-idea-generator",
    name: "Business/Product Idea Generator",
    description: "Generate product concepts with GTM framing.",
    template:
      "Generate 10 business/product ideas for this domain:\n\nDomain:\n[Domain]\n\nFor each idea include:\n- Target user\n- Core pain point\n- Solution\n- Why now\n- MVP path"
  }
];

module.exports = {
  personalities,
  contextPresets,
  sessions,
  settings,
  toolTemplates
};
