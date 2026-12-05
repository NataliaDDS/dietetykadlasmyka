import { getCliClient } from 'sanity/cli';
import { homepageDefaults } from '../src/data/homepage-defaults';

const client = getCliClient({ apiVersion: '2026-11-05' });
const documents = await client.fetch('*[_type == "homepage"]', {}, { perspective: 'raw' });
for (const document of documents) {
  const sections = (document.sections ?? homepageDefaults.sections).map((section: { key: string }) => ({
    _type: 'object',
    ...homepageDefaults.sections.find(item => item.key === section.key),
    ...section,
  }));
  await client.patch(document._id).ifRevisionId(document._rev).setIfMissing({
    heroEyebrow: homepageDefaults.heroEyebrow,
    heroImageAlt: homepageDefaults.heroImageAlt,
    brandTopics: homepageDefaults.brandTopics,
  }).set({ sections }).commit();
  console.log(`Updated ${document._id}: ${sections.length} sections`);
}
const verification = await client.fetch('*[_type == "homepage"]{_id, "topics":count(brandTopics),sections[]{key,"items":count(items),"cards":count(cards),"photos":count(photos)}}', {}, { perspective: 'raw' });
console.log(JSON.stringify(verification, null, 2));
