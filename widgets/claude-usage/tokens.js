// Adds up token usage from Claude Code's transcripts (JSON lines, one folder per project).
const { createReadStream } = require("node:fs");
const { readdir, stat } = require("node:fs/promises");
const { join } = require("node:path");
const NEWLINE = 10;
async function listTranscripts(root) {
  try {
    return (await readdir(root, { recursive: true })).filter((f) => f.endsWith(".jsonl")).map((f) => join(root, f));
  } catch (e) {
    if (e.code === "ENOENT") return [];
    throw e;
  }
}
function parseUsage(line) {
  if (!line.includes('"usage"')) return undefined;
  try {
    const { type, timestamp, message } = JSON.parse(line);
    if (type !== "assistant" || !message?.id || !message.usage) return undefined;
    const u = message.usage;
    return {
      id: message.id,
      at: Date.parse(timestamp),
      input: u.input_tokens || 0,
      output: u.output_tokens || 0,
      cacheRead: u.cache_read_input_tokens || 0,
      cacheWrite: u.cache_creation_input_tokens || 0,
    };
  } catch {
    return undefined; // one bad line should not hide the rest
  }
}
/** Calls onLine for each complete line from `offset`; returns where the next read should start. */
async function readLines(file, offset, onLine) {
  let pending = [];
  for await (const chunk of createReadStream(file, { start: offset, highWaterMark: 1 << 20 })) {
    const end = chunk.lastIndexOf(NEWLINE) + 1;
    if (end === 0) {
      pending.push(chunk);
      continue;
    }
    const complete = Buffer.concat([...pending, chunk.subarray(0, end)]);
    pending = [chunk.subarray(end)];
    offset += complete.length;
    complete.toString("utf8").split("\n").forEach(onLine);
  }
  return offset;
}
function sum(messages) {
  const total = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const m of messages) for (const k of Object.keys(total)) total[k] += m[k];
  return total;
}
/** The counter remembers how far it has read, so after the first run only new lines are parsed. */
function createTokenCounter() {
  let root;
  let offsets = new Map();
  let messages = new Map(); // by message id: a message is logged once per content block
  return async function count(dir, now) {
    if (dir !== root) {
      root = dir;
      offsets = new Map();
      messages = new Map();
    }
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const weekStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6).getTime();
    for (const file of await listTranscripts(dir)) {
      const info = await stat(file).catch(() => undefined); // may have just been cleaned up
      if (!info || info.mtimeMs < weekStart) continue;
      const known = offsets.get(file) ?? 0;
      const offset = known > info.size ? 0 : known;
      if (offset === info.size) continue;
      offsets.set(file, await readLines(file, offset, (line) => {
        const usage = parseUsage(line);
        if (usage && usage.at >= weekStart) messages.set(usage.id, usage);
      }));
    }
    for (const [id, m] of messages) if (m.at < weekStart) messages.delete(id);
    const week = [...messages.values()];
    return { today: sum(week.filter((m) => m.at >= today)), week: sum(week) };
  };
}
module.exports = { createTokenCounter };
