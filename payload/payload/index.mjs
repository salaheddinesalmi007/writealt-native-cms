import { basename, extname, isAbsolute, resolve } from "node:path";
import sharp from "sharp";
import { compressMedia, describeBytes, digest, errorMessage, preview, readLocal, remoteBytes, revision, serialize } from "../shared/server.mjs";
import { imageMime, job, PAGE_SIZE, query, replaceImage, saveDescription, UserError } from "../shared/workflow.mjs";

const reply = (data, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "no-store" } });

export function writeAlt({ collection, altField = "alt", assetOrigins = [], optimization = false, canUse } = {}) {
  if (!/^[a-z][a-z0-9_-]+$/i.test(collection || "") || !/^[a-z][a-z0-9_]*$/i.test(altField)) throw new Error("Configure WriteAlt with an existing upload collection and top-level alt field.");
  if (!Array.isArray(assetOrigins) || assetOrigins.some((origin) => typeof origin !== "string" || !origin.startsWith("https://") || new URL(origin).origin !== origin)) throw new Error("WriteAlt assetOrigins must be exact HTTPS origins.");
  return (config) => {
    const target = config.collections?.find((entry) => entry.slug === collection);
    const field = target?.fields?.find((entry) => entry.name === altField && ["text", "textarea"].includes(entry.type));
    if (!target?.upload || !field || field.localized || field.admin?.readOnly || field.hidden) throw new Error("WriteAlt needs an editable, non-localized text field in an upload collection.");
    const cap = Boolean(optimization);
    const admin = config.admin || {};
    const components = admin.components || {};
    return {
      ...config,
      admin: { ...admin, components: { ...components,
        beforeNavLinks: [...(components.beforeNavLinks || []), "@writealt/payload-plugin-writealt/admin#WriteAltLink"],
        views: { ...components.views, writealtCms: { path: "/writealt", Component: "@writealt/payload-plugin-writealt/admin#WriteAltPanel" } }
      } },
      endpoints: [...(config.endpoints || []), ...["list", "alt", ...(cap ? ["optimize"] : [])].map((action) => ({
        path: `/writealt-cms/${action}`, method: action === "list" ? "get" : "post",
        handler: (req) => serve(req, action, { collection, field, assetOrigins, cap, canUse })
      }))]
    };
  };
}

async function serve(req, action, { collection, field, assetOrigins, cap, canUse }) {
  const { payload, user } = req;
  try {
    if (!user || user.collection !== payload.config.admin.user || (canUse && !await canUse(req))) return reply({ message: "An authorized admin session is required." }, 403);
    const access = { collection, req, user, overrideAccess: false, depth: 0 };
    const config = payload.collections[collection].config;
    const upload = config.upload;
    const local = !upload.disableLocalStorage && typeof upload.staticDir === "string" ? upload.staticDir : null;
    const codecs = { jpeg: sharp.format.jpeg, png: sharp.format.png, webp: sharp.format.webp, avif: sharp.format.heif };
    const formats = cap && local ? [...["webp", "avif"].filter((name) => codecs[name]?.output?.buffer), "original"] : [];
    const apiKey = process.env.WRITEALT_API_KEY?.trim();

    async function item(doc) {
      if (!doc || !imageMime.has(doc.mimeType) || !doc.filename) return null;
      const url = preview(doc.url);
      if (!url) return null;
      const allowed = await mayUpdate(doc);
      const alt = allowed ? (doc[field.name] ?? "") : "";
      if (allowed && typeof alt !== "string") return null;
      const codec = codecs[doc.mimeType.slice(6)];
      const canOptimize = allowed && formats.length > 0 && Boolean(codec?.input?.buffer && codec?.output?.buffer);
      return { id: String(doc.id), name: doc.filename, url, alt, bytes: doc.filesize, hasAltField: allowed, canOptimize,
        revision: revision(doc.updatedAt, url, alt, doc.filesize) };
    }

    async function mayUpdate(doc) {
      const context = { req, id: doc.id, doc, data: {}, siblingData: doc };
      if (field.access?.read && !await field.access.read(context)) return false;
      if (field.access?.update && !await field.access.update(context)) return false;
      if (!config.access?.update) return true;
      const allowed = await config.access.update(context);
      if (typeof allowed === "boolean") return allowed;
      if (!allowed || typeof allowed !== "object") return false;
      const check = await payload.find({ ...access, where: { and: [{ id: { equals: doc.id } }, allowed] }, select: { id: true }, limit: 1 });
      return check.docs.length === 1;
    }
    async function read(id) { return item(await payload.findByID({ ...access, id, disableErrors: true })); }
    async function getBytes(asset) {
      if (local && /^[^\/\\]+$/.test(asset.name)) return readLocal(isAbsolute(local) ? local : resolve(local), asset.name);
      return remoteBytes(asset.url, assetOrigins);
    }

    if (action === "list") {
      const { page, search } = query(Object.fromEntries(new URL(req.url).searchParams));
      const docs = await payload.find({ ...access, page, limit: PAGE_SIZE, sort: "-createdAt",
        where: { mimeType: { in: [...imageMime] }, ...(search ? { filename: { contains: search } } : {}) } });
      const items = (await Promise.all(docs.docs.map(item))).filter(Boolean);
      return reply({ items, more: docs.hasNextPage, ready: Boolean(apiKey), formats });
    }
    if (!req.headers.get("content-type")?.startsWith("application/json")) return reply({ message: "Send a JSON request." }, 415);
    const origin = req.headers.get("origin");
    if (origin && origin !== new URL(payload.config.serverURL || req.url).origin) return reply({ message: "Request origin was not accepted." }, 403);
    const input = await req.json();
    const { id } = job(input);
    const update = { ...access, id, overrideLock: false };
    return reply(await serialize(`payload:${collection}:${id}`, () => {
      if (action === "alt") return saveDescription({
        input, read, describe: async (asset, prefs) => describeBytes(await getBytes(asset), apiKey, prefs),
        write: (_asset, alt) => payload.update({ ...update, data: { [field.name]: alt } })
      });
      if (!formats.includes(input.format)) throw new UserError("That output format is not available for this collection.");
      return replaceImage({
        input, read, getBytes, encode: compressMedia,
        verify: async (asset, expected) => digest(await getBytes(asset)) === digest(expected),
        replace: (asset, image) => payload.update({ ...update, data: {},
          file: { name: basename(asset.name, extname(asset.name)) + "." + image.ext, data: image.buffer, mimetype: image.mime, size: image.buffer.length } })
      });
    }));
  } catch (error) { return reply({ message: errorMessage(error) }, [401, 403].includes(error?.status) ? error.status : 400); }
}
