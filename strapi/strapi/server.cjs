"use strict";

const path = require("node:path");

const policies = [
  "admin::isAuthenticatedAdmin",
  { name: "admin::hasPermissions", config: { actions: ["plugin::upload.read"] } },
  { name: "admin::hasPermissions", config: { actions: ["plugin::upload.assets.update"] } }
];
const files = "plugin::upload.file";
const attributes = ["id", "name", "url", "updatedAt", "alternativeText", "size", "provider", "mime"];

module.exports = () => ({
  config: { default: { origins: [] }, validator(value) {
    if (!Array.isArray(value.origins) || value.origins.some((item) => typeof item !== "string" || !item.startsWith("https://") || new URL(item).origin !== item)) throw new Error("WriteAlt origins must be exact HTTPS origins.");
  } },
  routes: {
    admin: { type: "admin", routes: [
      { method: "GET", path: "/list", handler: "media.list", config: { policies } },
      { method: "POST", path: "/alt", handler: "media.alt", config: { policies } }
    ] }
  },
  controllers: {
    media: ({ strapi }) => {
      function key() { return process.env.WRITEALT_API_KEY?.trim(); }
      function db() { return strapi.db.query(files); }

      async function adapter() {
        const common = await import("../shared/server.mjs");
        const workflow = await import("../shared/workflow.mjs");
        function item(file) {
          if (!file || !workflow.imageMime.has(file.mime)) return null;
          const url = common.preview(file.url);
          if (!url) return null;
          const alt = file.alternativeText ?? "";
          return { id: String(file.id), name: file.name, url, alt, hasAltField: true, canOptimize: false,
            revision: common.revision(file.updatedAt, url, alt), bytes: Math.round(Number(file.size || 0) * 1000) };
        }
        async function read(id) {
          if (!/^[1-9]\d{0,14}$/.test(id)) return null;
          return item(await db().findOne({ select: attributes, where: { id: Number(id) } }));
        }
        return { common, workflow, item, read };
      }

      return {
        async list(ctx) {
          const { common, workflow, item } = await adapter();
          try {
            const { page, search } = workflow.query(ctx.query);
            const where = { mime: { $in: [...workflow.imageMime] }, ...(search ? { name: { $containsi: search } } : {}) };
            const rows = await db().findMany({ select: attributes, where, orderBy: { id: "desc" }, offset: (page - 1) * workflow.PAGE_SIZE, limit: workflow.PAGE_SIZE + 1 });
            ctx.body = { items: rows.slice(0, workflow.PAGE_SIZE).map(item).filter(Boolean), ready: Boolean(key()), more: rows.length > workflow.PAGE_SIZE };
          } catch (error) { ctx.status = 400; ctx.body = { message: common.errorMessage(error) }; }
        },
        async alt(ctx) {
          const { common, workflow, read } = await adapter();
          const input = ctx.request.body;
          try {
            const { id } = workflow.job(input);
            ctx.body = await common.serialize(`strapi:${id}`, () => workflow.saveDescription({
              input, read,
              async describe(asset, prefs) {
                const file = await db().findOne({ select: attributes, where: { id: Number(asset.id) } });
                if (!file || common.revision(file.updatedAt, common.preview(file.url), file.alternativeText ?? "") !== asset.revision) throw new workflow.UserError("The selected image changed.");
                const options = strapi.config.get("plugin::writealt-cms") || {};
                const bytes = file.provider === "local" && /^\/uploads\/[a-z\d._-]+$/i.test(asset.url)
                  ? await common.readLocal(path.join(strapi.dirs.static.public, "uploads"), asset.url.slice(9))
                  : await common.remoteBytes(asset.url, options.origins);
                return common.describeBytes(bytes, key(), prefs);
              },
              write: (asset, alt) => strapi.plugin("upload").service("upload").updateFileInfo(Number(asset.id), { alternativeText: alt }, { user: ctx.state.user })
            }));
          } catch (error) { ctx.status = 400; ctx.body = { message: common.errorMessage(error) }; }
        }
      };
    }
  }
});
