export type HeroHeadingBlock = {
  _type: 'block';
  _key: string;
  style: 'normal';
  markDefs: never[];
  children: { _type: 'span'; _key: string; text: string; marks: string[] }[];
};
export function legacyHeroHeading(title: string, accent: string): HeroHeadingBlock[] {
  return [
    {
      _type: 'block',
      _key: 'heading',
      style: 'normal',
      markDefs: [],
      children: [
        { _type: 'span', _key: 'title', text: title + (accent ? '\n' : ''), marks: [] },
        { _type: 'span', _key: 'accent', text: accent, marks: ['accent'] },
      ],
    },
  ];
}
