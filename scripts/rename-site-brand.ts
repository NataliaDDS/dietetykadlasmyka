import { getCliClient } from 'sanity/cli';

const client = getCliClient({ apiVersion: '2026-11-05' }).withConfig({ useCdn: false });
const docs = await client.fetch('*[_type in ["homepage", "siteSettings", "contentPage", "page", "product", "blogPost", "category"]]');
const oldName = /Twoja Dietetyczka/gi;
for (const doc of docs) {
  const changes: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(doc)) {
    if (key.startsWith('_')) continue;
    const serialized = JSON.stringify(value);
    const replaced = serialized.replace(oldName, 'Dietetyka dla Smyka');
    if (replaced !== serialized) changes[key] = JSON.parse(replaced);
  }
  if (!Object.keys(changes).length) continue;
  console.log(JSON.stringify({ id: doc._id, fields: Object.keys(changes) }));
  if (process.env.APPLY_BRAND_RENAME === '1') {
    await client.patch(doc._id).ifRevisionId(doc._rev).set(changes).commit();
  }
}
