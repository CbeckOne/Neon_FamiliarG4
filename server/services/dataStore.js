const fs = require("fs/promises");
const path = require("path");

const writeQueues = new Map();

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

async function ensureDirectory(filePath) {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
}

async function readFileSafe(filePath, fallback) {
  await ensureDirectory(filePath);

  try {
    const raw = await fs.readFile(filePath, "utf8");
    return JSON.parse(raw);
  } catch (error) {
    if (error.code !== "ENOENT") {
      try {
        await fs.writeFile(filePath, JSON.stringify(clone(fallback), null, 2), "utf8");
      } catch (_writeError) {
        // Ignore nested write failures here, the caller will surface failures when it tries again.
      }
    } else {
      await fs.writeFile(filePath, JSON.stringify(clone(fallback), null, 2), "utf8");
    }
    return clone(fallback);
  }
}

function queueWrite(filePath, task) {
  const previous = writeQueues.get(filePath) || Promise.resolve();
  const next = previous.then(task, task);
  writeQueues.set(filePath, next.catch(() => {}));
  return next;
}

class JsonStore {
  constructor(filePath, fallbackValue) {
    this.filePath = filePath;
    this.fallbackValue = clone(fallbackValue);
  }

  async init() {
    await readFileSafe(this.filePath, this.fallbackValue);
  }

  async get() {
    const value = await readFileSafe(this.filePath, this.fallbackValue);
    return clone(value);
  }

  async set(nextValue) {
    return queueWrite(this.filePath, async () => {
      await ensureDirectory(this.filePath);
      await fs.writeFile(this.filePath, JSON.stringify(clone(nextValue), null, 2), "utf8");
      return clone(nextValue);
    });
  }

  async update(mutator) {
    return queueWrite(this.filePath, async () => {
      const current = await readFileSafe(this.filePath, this.fallbackValue);
      const next = await mutator(clone(current));
      await fs.writeFile(this.filePath, JSON.stringify(clone(next), null, 2), "utf8");
      return clone(next);
    });
  }

  async reset() {
    return this.set(this.fallbackValue);
  }

  async stats() {
    try {
      const stat = await fs.stat(this.filePath);
      return {
        filePath: this.filePath,
        exists: true,
        bytes: stat.size,
        modifiedAt: stat.mtime.toISOString()
      };
    } catch (error) {
      if (error.code === "ENOENT") {
        return {
          filePath: this.filePath,
          exists: false,
          bytes: 0,
          modifiedAt: null
        };
      }
      throw error;
    }
  }
}

module.exports = JsonStore;
