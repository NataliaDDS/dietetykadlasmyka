import {createDataAttribute} from '@sanity/visual-editing/create-data-attribute';
export function homepageField(enabled: boolean, id: string | undefined, path: string) {
  return enabled ? createDataAttribute({
    projectId: import.meta.env.PUBLIC_SANITY_PROJECT_ID || 'fip0o8g2',
    dataset: import.meta.env.PUBLIC_SANITY_DATASET || 'production',
    id: (id || 'homepage').replace(/^drafts\./, ''), type: 'homepage', path,
  }).toString() : undefined;
}
