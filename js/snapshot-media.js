// The current profile and JSON exports stay self-contained. Only internal snapshots use references.
export async function packSnapshot(data) {
  const links = [],
    assets = new Map(),
    seen = new Map();
  async function visit(obj, path) {
    for (const [k, v] of Object.entries(obj)) {
      if (typeof v === 'string' && v.length >= 1024 && /^data:[^,]{1,120};base64,/.test(v)) {
        let id = seen.get(v);
        if (!id) {
          const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v));
          id = Array.from(new Uint8Array(bytes), (x) => x.toString(16).padStart(2, '0')).join('');
          seen.set(v, id);
          assets.set(id, v);
        }
        links.push({ path: [...path, k], id });
        obj[k] = null;
      } else if (v && typeof v === 'object') await visit(v, [...path, k]);
    }
  }
  await visit(data, []);
  return { data, links, assets };
}
export function unpackSnapshot(row, assets) {
  for (const { path, id } of row.links || []) {
    if (!assets.has(id)) throw Error('В резервной копии отсутствует вложение.');
    let node = row.data;
    for (const k of path.slice(0, -1)) node = node[k];
    node[path.at(-1)] = assets.get(id);
  }
  return row.data;
}
