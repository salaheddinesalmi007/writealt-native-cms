import https from "node:https";
import { BlockList, isIPv4, isIP } from "node:net";
import { lookup } from "node:dns/promises";
import sharp from "sharp";

// Shared download and image bounds for native asset integrations.

const MAX_BYTES = 15 * 1024 * 1024;
const forbidden = new BlockList();
for (const [address, prefix] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24], ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24], ["203.0.113.0", 24], ["224.0.0.0", 3]]) forbidden.addSubnet(address, prefix, "ipv4");

export const publicAddress = (address) => isIPv4(address) && !forbidden.check(address, "ipv4");

export async function resolveImageUrl(raw, resolve = lookup) {
  const url = new URL(raw);
  if (url.protocol !== "https:" || url.username || url.password || url.port || isIP(url.hostname.replace(/^\[|\]$/g, ""))) {
    throw new Error("Use an image hosted on a public HTTPS domain.");
  }
  const addresses = await resolve(url.hostname, { all: true, family: 4 }).catch(() => []);
  if (!addresses.length || addresses.some(({ address }) => !publicAddress(address))) throw new Error("The image host is not publicly accessible.");
  return { url, address: addresses[0].address };
}

export async function downloadMedia(raw, hops = 0, signal = AbortSignal.timeout(15000)) {
  const { url, address } = await resolveImageUrl(raw);
  return new Promise((resolve, reject) => {
    // Connect to the validated address while keeping the original TLS hostname.
    const request = https.get(url, {
      family: 4, lookup: (_name, _options, done) => done(null, address, 4),
      autoSelectFamily: false, agent: false, signal,
      headers: { Accept: "image/*", "User-Agent": "WriteAlt Asset Integration" }
    }, (response) => {
      if ([301, 302, 303, 307, 308].includes(response.statusCode) && response.headers.location) {
        response.resume();
        if (hops >= 3) { reject(new Error("The image redirected too many times.")); return; }
        let next;
        try { next = new URL(response.headers.location, url).href; }
        catch { reject(new Error("The image host returned an invalid redirect.")); return; }
        resolve(downloadMedia(next, hops + 1, signal));
        return;
      }
      if (response.statusCode !== 200) { response.resume(); reject(new Error(`Image download failed (HTTP ${response.statusCode}).`)); return; }
      if (Number(response.headers["content-length"]) > MAX_BYTES) { response.destroy(); reject(new Error("This image exceeds the 15 MB input limit.")); return; }
      const chunks = [];
      let length = 0;
      response.on("data", (chunk) => {
        length += chunk.length;
        if (length > MAX_BYTES) { reject(new Error("This image exceeds the 15 MB input limit.")); response.destroy(); }
        else chunks.push(chunk);
      });
      response.on("end", () => resolve(Buffer.concat(chunks)));
      response.on("error", () => reject(new Error("The image download was interrupted.")));
    });
    request.on("error", () => reject(new Error("The image host could not be reached.")));
  });
}

const FORMAT = { jpeg: { ext: "jpg", mime: "image/jpeg" }, png: { ext: "png", mime: "image/png" }, webp: { ext: "webp", mime: "image/webp" }, avif: { ext: "avif", mime: "image/avif" } };
const READABLE = new Set(["jpeg", "png", "webp", "gif", "tiff", "heif"]);

async function openMedia(buffer) {
  if (buffer.length > MAX_BYTES) throw new Error("This image exceeds the 15 MB input limit.");
  const image = sharp(buffer, { limitInputPixels: 25_000_000, failOn: "error" });
  const metadata = await image.metadata().catch(() => { throw new Error("The image could not be decoded or exceeds the pixel limit."); });
  if (!READABLE.has(metadata.format)) throw new Error("This image format is not supported.");
  return { image, metadata };
}

export async function prepareForGeneration(buffer) {
  const { image } = await openMedia(buffer);
  return image.rotate().resize({ width: 1800, height: 1800, fit: "inside", withoutEnlargement: true })
    .flatten({ background: "#ffffff" }).jpeg({ quality: 88 }).toBuffer();
}

export async function compressMedia(buffer, { quality = 82, format = "original" } = {}) {
  const { image, metadata } = await openMedia(buffer);
  const source = metadata.format === "heif" && metadata.compression === "av1" ? "avif" : metadata.format;
  if (!Object.hasOwn(FORMAT, source) || (metadata.pages || 1) > 1) throw new Error("Only static JPG, PNG, WebP, and AVIF images can be optimized.");
  const target = format === "original" ? source : format;
  image.rotate();
  if (target === "jpeg") image.jpeg({ quality, mozjpeg: true });
  else if (target === "png") image.png({ compressionLevel: 9 });
  else if (target === "avif") image.avif({ quality, effort: 5 });
  else image.webp({ quality, effort: 5 });
  const output = await image.toBuffer();
  return { before: buffer.length, after: Math.min(output.length, buffer.length), ...FORMAT[target], buffer: output.length < buffer.length ? output : null };
}
