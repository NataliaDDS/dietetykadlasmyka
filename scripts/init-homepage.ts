import { getCliClient } from 'sanity/cli';
import { homepageDefaults } from '../src/data/homepage-defaults';

const client = getCliClient({ apiVersion: '2026-11-05' });
const existing = await client.fetch<Array<{ _id: string }>>(
  '*[_type == "homepage"]{_id}',
  {},
  { perspective: 'raw' },
);
if (existing.length) {
  console.log('Homepage already exists; no content changed.');
} else {
  const document = await client.createIfNotExists({
    ...homepageDefaults,
    _id: 'drafts.homepage',
    _type: 'homepage',
    sections: homepageDefaults.sections.map((section) => ({ ...section, _type: 'object' })),
  });
  console.log(`Created homepage draft: ${document._id}`);
}
