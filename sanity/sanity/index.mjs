import React, { useEffect, useMemo, useRef } from "react";
import { definePlugin, useClient, useSchema } from "sanity";
import { mountLibrary } from "../shared/library.mjs";
import { PAGE_SIZE, query, saveDescription, UserError } from "../shared/workflow.mjs";
import { draftId, editorFields, imageUrl, mappings } from "./assets.mjs";
import "../shared/library.css";

function validPath(value) { return typeof value === "string" && /^\/(?!\/)[a-z0-9/_-]+$/i.test(value); }

export const writeAlt = definePlugin((options) => {
  const fields = mappings(options.fields);
  const relay = options.relayPath;
  if (relay && !validPath(relay)) throw new Error("WriteAlt relayPath must be a same-origin API path.");

  function Panel() {
    const root = useRef(null);
    const base = useClient({ apiVersion: "2025-02-19" });
    const schema = useSchema();
    const client = useMemo(() => base.withConfig({ useCdn: false, perspective: "raw" }), [base]);
    const configured = useMemo(() => editorFields(schema, fields), [schema]);
    useEffect(() => mountLibrary(root.current, {
      platform: "Sanity Studio",
      request: (action, input) => studioRequest(client, configured, relay, action, input)
    }), [client, configured]);
    return React.createElement("div", { ref: root });
  }
  return { name: "writealt-cms", tools: [{ name: "writealt", title: "WriteAlt", component: Panel }] };
});

async function studioRequest(client, fields, relay, action, input) {
  if (!fields.length) throw new UserError("Configure an existing editable image alt field in the Studio schema.");
  const byType = new Map(fields.map((item) => [item.type, item]));
  const { projectId, dataset } = client.config();
  function item(doc) {
    const mapping = byType.get(doc?._type);
    if (!mapping || !draftId.test(doc._id || "") || typeof doc._rev !== "string") return null;
    const value = doc[mapping.field];
    const ref = value?.asset?._ref;
    const url = imageUrl(projectId, dataset, ref);
    const alt = value?.[mapping.altField] ?? "";
    if (!url || typeof alt !== "string") return null;
    const label = typeof doc.title === "string" && doc.title.trim() ? doc.title.trim().slice(0, 180) : doc._id.slice(7);
    return { id: doc._id, type: doc._type, revision: doc._rev, name: mapping.field, context: `${label} · Draft`,
      ref, alt, url, hasAltField: true, canOptimize: false };
  }

  if (action === "list") {
    const { page, search } = query(input);
    const condition = fields.map(({type, field}) => `(_type == "${type}" && defined(${field}.asset._ref))`).join(" || ");
    const columns = [...new Set(fields.map(({field}) => field))].filter((field) => field !== "title").join(",");
    const start = (page - 1) * PAGE_SIZE;
    const end = start + PAGE_SIZE + 1;
    const docs = await client.fetch(`*[_id in path("drafts.**") && (${condition}) && ($match == "" || title match $match)] | order(_updatedAt desc,_id asc)[${start}...${end}]{_id,_type,_rev,title${columns ? "," + columns : ""}}`, { match: search ? `*${search.replace(/[?*]/g, "")}*` : "" });
    return { items: docs.slice(0, PAGE_SIZE).map(item).filter(Boolean), more: docs.length > PAGE_SIZE, ready: Boolean(relay) };
  }
  if (action !== "alt" || !relay || !draftId.test(input.id || "")) throw new UserError("A configured relay and an existing draft are required.");
  return saveDescription({
    input, read: async (id) => item(await client.getDocument(id)),
    async describe(asset, prefs) {
      const res = await fetch(relay, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ref: asset.ref, ...prefs }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new UserError(data.message || "Studio could not reach the authenticated WriteAlt relay.");
      return data.alt;
    },
    async write(asset, alt) {
      const { field, altField } = byType.get(asset.type);
      try { await client.patch(asset.id).ifRevisionId(asset.revision).set({ [`${field}.${altField}`]: alt }).commit(); }
      catch { throw new UserError("Sanity rejected the update. Refresh the draft and check your permissions."); }
    }
  });
}
