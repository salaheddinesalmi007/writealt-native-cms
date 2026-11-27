export const styles = [[1, "Professional"], [2, "Recommended"], [3, "Shorter"], [4, "Comprehensive"], [5, "Briefest"]];
export const imageMime = new Set(["image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"]);
export const PAGE_SIZE = 24;

export class UserError extends Error {}

export function settings(input) {
  if (!/^[a-z]{2,3}(?:-[a-z]{2,4})?$/i.test(input?.language || "") || !styles.some(([n]) => n === input.style) || typeof input.keywords !== "string" || input.keywords.length > 180) {
    throw new UserError("Choose one language, a writing style, and up to 180 characters of keywords.");
  }
  return { language: input.language, style: input.style, keywords: input.keywords.trim() };
}

export function query(input) {
  const page = Number(input.page ?? 1);
  if (!Number.isInteger(page) || page < 1 || page > 1000) throw new UserError("Invalid page.");
  return { page, search: typeof input.search === "string" ? input.search.trim().slice(0, 100) : "" };
}

export function job(input) {
  if (!input || typeof input.id !== "string" || input.id.length < 1 || input.id.length > 512 || typeof input.revision !== "string" || input.revision.length > 256) {
    throw new UserError("Refresh and select the image again.");
  }
  return { id: input.id, revision: input.revision, replaceExisting: input.replaceExisting === true };
}

const same = (a, b) => !!a && !!b && a.id === b.id && a.revision === b.revision && a.url === b.url && a.alt === b.alt;

export async function saveDescription({ input, read, describe, write }) {
  const selected = job(input);
  const prefs = settings(input);
  const before = await read(selected.id);
  if (!before || before.revision !== selected.revision || !before.hasAltField) return { status: "skipped", message: "No writable alt field, or image changed. Nothing modified." };
  if (before.alt.trim() && !selected.replaceExisting) return { status: "skipped", message: "Existing description kept." };
  const alt = await describe(before, prefs);
  if (typeof alt !== "string" || !alt.trim() || alt.length > 255) return { status: "skipped", message: "No usable description within 255 characters. Nothing modified." };
  const fresh = await read(before.id);
  if (!same(before, fresh) || !fresh.hasAltField) return { status: "skipped", message: "Another edit changed the image or alt text. Nothing modified." };
  await write(fresh, alt.trim());
  const saved = await read(before.id);
  if (!saved || saved.url !== before.url || saved.alt !== alt.trim()) throw new UserError("Save could not be confirmed. Refresh before retrying.");
  return { status: "saved", asset: saved, message: before.alt.trim() ? "Alt text regenerated." : "Alt text saved." };
}

export async function replaceImage({ input, read, getBytes, encode, replace, verify }) {
  const selected = job(input);
  const { format, quality } = input;
  if (!["original", "webp", "avif"].includes(format) || !Number.isInteger(quality) || quality < 45 || quality > 95) throw new UserError("Choose a valid format and a quality from 45 to 95.");
  const before = await read(selected.id);
  if (!before || before.revision !== selected.revision || !before.canOptimize || !before.hasAltField) return { status: "skipped", message: "Replacement unavailable or image changed. Original kept." };
  const original = await getBytes(before);
  const candidate = await encode(original, { format, quality });
  if (!candidate?.buffer || candidate.buffer.length >= original.length) return { status: "skipped", message: "No smaller file produced. Original kept." };
  const fresh = await read(selected.id);
  if (!same(before, fresh) || !fresh.canOptimize || !await verify(fresh, original)) return { status: "skipped", message: "The file changed. Original kept." };
  try {
    await replace(fresh, candidate);
    const saved = await read(selected.id);
    if (!saved || saved.alt !== before.alt || !await verify(saved, candidate.buffer)) throw new Error();
    return { status: "saved", asset: saved, message: `${candidate.ext.toUpperCase()} saved; ${Math.round((1 - candidate.buffer.length / original.length) * 100)}% smaller.` };
  } catch {
    return { status: "check", message: "Replacement could not be confirmed. Check the asset before retrying." };
  }
}
