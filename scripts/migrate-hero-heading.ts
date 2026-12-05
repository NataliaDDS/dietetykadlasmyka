import { getCliClient } from 'sanity/cli';
import { legacyHeroHeading } from '../src/lib/hero-heading';
import { homepageDefaults } from '../src/data/homepage-defaults';
const client = getCliClient({ apiVersion: '2026-11-05' });
const documents = await client.fetch('*[_type == "homepage"]{_id,_rev,heroTitle,heroAccent,heroHeading}', {}, { perspective: 'raw' });
for (const document of documents) {
  if (document.heroHeading) continue;
  await client.patch(document._id).ifRevisionId(document._rev).setIfMissing({
    heroHeading: legacyHeroHeading(document.heroTitle ?? homepageDefaults.heroTitle, document.heroAccent ?? homepageDefaults.heroAccent),
  }).commit();
  console.log(`Migrated ${document._id}`);
}
