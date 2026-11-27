import { createHash } from "node:crypto";
import { open, realpath } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { downloadMedia, prepareForGeneration, compressMedia } from "./safe-media.mjs";
import { generateAlt } from "./alt-generation.mjs";
import { UserError } from "./workflow.mjs";

export { compressMedia };
const MAX = 15 * 1024 * 1024;
const active = new Set();
export const digest = (bytes) => createHash("sha256").update(bytes).digest("hex");
export const revision = (...values) => digest(JSON.stringify(values));

export async function serialize(key, fn) {
  if (active.has(key) || active.size >= 3) throw new UserError("Another image is processing. Retry shortly.");
  active.add(key);
  try { return await fn(); } finally { active.delete(key); }
}

export function preview(value) {
  if (typeof value !== "string") return "";
  if (/^\/(?!\/)[^\\]*$/.test(value)) return value;
  try {
    const url = new URL(value);
    if (url.protocol === "https:" && !url.username && !url.password) return url.href;
  } catch {}
  return "";
}

function inside(root, path) {
  const diff = relative(root, path);
  return diff && diff !== ".." && !diff.startsWith(".." + (process.platform === "win32" ? "\\" : "/")) && !isAbsolute(diff);
}

export async function readLocal(root, filename) {
  if (!root || typeof filename !== "string" || filename.includes("\0")) throw new UserError("No eligible local image file.");
  const base = await realpath(root);
  const path = resolve(base, filename);
  if (!inside(base, path)) throw new UserError("The image is outside the configured uploads folder.");
  const real = await realpath(path);
  if (!inside(base, real)) throw new UserError("The image resolves outside the configured uploads folder.");
  const file = await open(real, "r");
  try {
    const stat = await file.stat();
    if (!stat.isFile() || stat.size < 1 || stat.size > MAX) throw new UserError("This image is not a supported file under 15 MB.");
    const buffer = Buffer.alloc(stat.size);
    let offset = 0;
    while (offset < buffer.length) {
      const { bytesRead } = await file.read(buffer, offset, buffer.length - offset, offset);
      if (!bytesRead) throw new UserError("The file changed while being read.");
      offset += bytesRead;
    }
    return buffer;
  } finally { await file.close(); }
}

export async function remoteBytes(url, origins = []) {
  if (!url.startsWith("https:") || !origins.includes(new URL(url).origin)) throw new UserError("The image host is not configured for WriteAlt.");
  return downloadMedia(url);
}

export async function describeBytes(buffer, key, prefs) {
  if (!key) throw new UserError("The site administrator must configure a WriteAlt API key.");
  try { return await generateAlt(await prepareForGeneration(buffer), key, prefs); }
  catch (error) {
    const allowed = /^(?:WriteAlt |The image |This image )/;
    throw new UserError(allowed.test(error?.message || "") ? error.message : "WriteAlt could not generate a description for this file.");
  }
}

export function errorMessage(error) {
  return error instanceof UserError ? error.message : "The CMS could not complete this request. Refresh before retrying.";
}
