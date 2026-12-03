const project = process.env.PUBLIC_SANITY_PROJECT_ID;
const dataset = process.env.PUBLIC_SANITY_DATASET;
if (!project || project === 'detached-project' || !/^[a-z0-9]+$/.test(project) || !dataset) {
  throw new Error('Valid PUBLIC_SANITY_PROJECT_ID and PUBLIC_SANITY_DATASET are required.');
}
const url = new URL(`https://${project}.api.sanity.io/v2026-11-05/data/query/${encodeURIComponent(dataset)}`);
url.searchParams.set('query', 'count(*[_type == "siteSettings"])');
const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
if (!response.ok) throw new Error(`Sanity ${project}/${dataset}: HTTP ${response.status}. Deployment stopped.`);
const data = await response.json();
if (typeof data.result !== 'number') throw new Error('Unexpected Sanity query response.');
console.log(`Sanity ${project}/${dataset}: public query OK`);
