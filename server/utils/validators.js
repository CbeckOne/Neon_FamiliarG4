function toStringOrEmpty(value) {
  if (value === undefined || value === null) {
    return "";
  }
  return String(value).trim();
}

function toNumberOrDefault(value, fallback) {
  const parsed = Number(value);
  if (Number.isFinite(parsed)) {
    return parsed;
  }
  return fallback;
}

function toBooleanOrDefault(value, fallback) {
  if (typeof value === "boolean") {
    return value;
  }
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    if (lower === "true") {
      return true;
    }
    if (lower === "false") {
      return false;
    }
  }
  return fallback;
}

function normalizeTags(value) {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }
  if (typeof value === "string") {
    return value
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  }
  return [];
}

function ensureMessageArray(value) {
  if (!Array.isArray(value)) {
    return [];
  }

  return value
    .filter((message) => message && typeof message === "object")
    .map((message) => {
      const role = ["user", "assistant", "system"].includes(message.role)
        ? message.role
        : "user";
      return {
        role,
        content: toStringOrEmpty(message.content),
        timestamp: toStringOrEmpty(message.timestamp) || new Date().toISOString()
      };
    })
    .filter((message) => Boolean(message.content));
}

module.exports = {
  toStringOrEmpty,
  toNumberOrDefault,
  toBooleanOrDefault,
  normalizeTags,
  ensureMessageArray
};
