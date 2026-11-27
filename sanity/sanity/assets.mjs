const name = /^[a-z][a-z0-9_]*$/i;
const image = /^image-([a-z0-9]+)-([1-9]\d*x[1-9]\d*)-(jpg|jpeg|png|webp|avif|gif)$/i;
export const draftId = /^drafts\.[a-z0-9_.-]{1,200}$/i;

export function mappings(fields) {
  if (!Array.isArray(fields) || !fields.length || fields.length > 12) throw new Error("Configure one to twelve Sanity document types.");
  const types = new Set();
  return fields.map(({ type, field, altField = "alt" }) => {
    if (![type, field, altField].every((value) => typeof value === "string" && name.test(value)) || types.has(type)) throw new Error("Configure one valid image field per Sanity document type.");
    types.add(type);
    return { type, field, altField };
  });
}

export function imageUrl(project, dataset, ref) {
  const match = typeof ref === "string" && image.exec(ref);
  if (!match || !/^[a-z0-9]+$/i.test(project) || !/^[a-z0-9_-]+$/i.test(dataset)) return "";
  const [, hash, dimensions, extension] = match;
  return `https://cdn.sanity.io/images/${project}/${dataset}/${hash}-${dimensions}.${extension}`;
}

export function editorFields(schema, fields) {
  return fields.filter((mapping) => {
    const definition = schema.get(mapping.type)?.fields?.find((entry) => entry.name === mapping.field)?.type;
    const alt = definition?.fields?.find((entry) => entry.name === mapping.altField)?.type;
    let base = definition;
    for (let n = 0; base && base.name !== "image" && n < 8; n++) base = base.type;
    return base?.name === "image" && alt?.jsonType === "string" && !definition.readOnly && !definition.hidden && !alt.readOnly && !alt.hidden;
  });
}
