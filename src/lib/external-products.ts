export const externalProductLinks: Record<string, string> = {
  'chleb-zytni-pytlowy-100-na-zakwasie-900-g':
    'https://edietella.pl/produkt/chleb-zytni-pytlowy-100-na-zakwasie-1-kg/',
  'chleb-zytni-pytlowy-100-na-zakwasie-1-kg-z-ziarnami':
    'https://edietella.pl/produkt/chleb-zytni-pytlowy-100-na-zakwasie-11-kg-z-ziarnami/',
};

export function externalProductUrl(slug: string) {
  return externalProductLinks[slug];
}
