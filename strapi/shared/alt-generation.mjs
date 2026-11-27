import { FALLBACK_LANGUAGES } from "./languages.mjs";

const languages = new Set(FALLBACK_LANGUAGES.map(({ code }) => code));
export const styles = [[1, "Professional"], [2, "Recommended"], [3, "Shorter"], [4, "Comprehensive"], [5, "Briefest"]];

export function generationSettings(body = {}) {
  const { language = "en", style = 2, keywords = "" } = body;
  if (!languages.has(language) || !styles.some(([id]) => id === style) || typeof keywords !== "string" || keywords.length > 180) throw new Error("Choose one supported language and a valid writing style (keywords: 180 characters max).");
  return { language, style, keywords: keywords.trim() };
}

export function extractAlt(payload, language) {
  for (const data of [payload?.data, payload]) {
    for (const key of ["alt_texts", "altTexts", "alt_text", "altText", "description", "generated_text"]) {
      const raw = typeof data?.[key] === "string" ? data[key] : data?.[key]?.[language];
      if (typeof raw !== "string") continue;
      const alt = raw.replace(/\b(?:https?:\/\/|www\.)\S+/gi, "").replace(/\s+/g, " ").replace(/\s+([,.;:!?])/g, "$1").trim();
      if (alt) return Array.from(alt).slice(0, 1000).join("");
    }
  }
  throw new Error("WriteAlt did not return a usable description in the selected language.");
}

export async function generateAlt(buffer, key, options, fetcher = fetch) {
  const form = new FormData();
  form.append("image", new Blob([buffer], { type: "image/jpeg" }), "writealt-image.jpg");
  form.append("languages", options.language);
  form.append("style_id", String(options.style));
  if (options.keywords) form.append("keywords", options.keywords);
  const response = await fetcher("https://writealt.com/api/v1/generate.php", {
    method: "POST", headers: { "X-API-Key": key, Accept: "application/json" }, body: form,
    redirect: "error", signal: AbortSignal.timeout(90000)
  }).catch(() => { throw new Error("WriteAlt could not be reached. Check your account before retrying."); });
  if ([401, 403].includes(response.status)) throw new Error("WriteAlt did not accept your API key.");
  if (response.status === 402) throw new Error("Your WriteAlt account has insufficient credits.");
  if (!response.ok) throw new Error(`WriteAlt returned HTTP ${response.status}. Check your account and credits.`);
  const payload = await response.json().catch(() => null);
  if (payload?.success === false || payload?.ok === false) throw new Error("WriteAlt could not generate a description. Check your account and credits.");
  return extractAlt(payload, options.language);
}
