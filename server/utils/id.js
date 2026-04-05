const crypto = require("crypto");

function createId(prefix = "id") {
  if (typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }

  const randomHex = crypto.randomBytes(12).toString("hex");
  return `${prefix}-${randomHex}`;
}

module.exports = {
  createId
};
