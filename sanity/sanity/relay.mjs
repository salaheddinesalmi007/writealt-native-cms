import { describeBytes, errorMessage, remoteBytes, serialize } from "../shared/server.mjs";
import { settings, UserError } from "../shared/workflow.mjs";
import { imageUrl } from "./assets.mjs";

const response = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function createWriteAltStudioRelay({ origin, projectId, dataset, verifyRequest }) {
  if (typeof verifyRequest !== "function" || typeof origin !== "string" || !origin.startsWith("https://") || new URL(origin).origin !== origin) throw new Error("The WriteAlt relay requires an explicit HTTPS origin and an authenticated editor permission check.");
  if (!imageUrl(projectId, dataset, "image-test-1x1-jpg")) throw new Error("Set the permitted Sanity project and dataset.");
  return async function POST(request) {
    if (request.method !== "POST") return response({ message: "Method not allowed." }, 405);
    if (request.headers.get("origin") !== origin || !await verifyRequest(request)) return response({ message: "An authorized editor session is required." }, 403);
    if (!request.headers.get("content-type")?.startsWith("application/json")) return response({ message: "Send JSON." }, 415);
    try {
      const reader = request.body?.getReader();
      if (!reader) throw new UserError("Request body required.");
      let length = 0;
      const chunks = [];
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if ((length += value.length) > 4096) { await reader.cancel(); throw new UserError("Request too large."); }
        chunks.push(value);
      }
      const input = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      const url = imageUrl(projectId, dataset, input.ref);
      if (!url) throw new UserError("Select a valid asset from this Sanity dataset.");
      const prefs = settings(input);
      const key = process.env.WRITEALT_API_KEY?.trim();
      if (!key) throw new UserError("The site administrator must configure a WriteAlt API key.");
      const alt = await serialize(`sanity:${input.ref}`, async () => describeBytes(await remoteBytes(url, ["https://cdn.sanity.io"]), key, prefs));
      return response({ alt });
    } catch (error) { return response({ message: errorMessage(error) }, 400); }
  };
}
