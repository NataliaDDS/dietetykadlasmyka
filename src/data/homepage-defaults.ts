import { legacyHeroHeading } from '../lib/hero-heading';
import details from './homepage-details.json';
import type { Section } from '../lib/types';
// Shared initial values for Studio and frontend fallbacks.
const baseHomepageDefaults = {
  heroHeading: legacyHeroHeading('Pomagam\nzaprzyjaźnić się', 'z jedzeniem'),
  title: 'Strona główna',
  heroTitle: 'Pomagam\nzaprzyjaźnić się',
  heroAccent: 'z jedzeniem',
  heroDescription:
    'Pomagam mamom odnaleźć balans w rozszerzaniu diety ich maluchom. Prowadzę także kobiety w ciąży, wspierając zdrowie dziecka w okresie prenatalnym oraz osoby dorosłe, które chcą lepiej zrozumieć swój organizm i poukładać codzienne jedzenie bez wywracania życia do góry nogami.',
  primaryLabel: 'Umów konsultację',
  primaryHref: '/kontakt',
  secondaryLabel: 'Poznaj mnie',
  secondaryHref: '/o-nas',
  sections: [
    {
      _key: 'philosophy',
      key: 'philosophy',
    },
    {
      _key: 'about',
      key: 'about',
      title: 'Kim jestem',
      subtitle: 'Poznaj mnie',
      body: 'Nazywam się Natalia. Jestem dyplomowanym dietetykiem, mamą 3-letniej dziewczynki i ogromną miłośniczką wszystkiego, co związane z dobrym jedzeniem.\n\nDietetyka towarzyszy mi od lat. Ukończyłam SGGW w Warszawie, a przez 6 lat pracowałam w cateringu dietetycznym, gdzie zajmowałam się układaniem zbilansowanych posiłków. Stale poszukuję pomysłów na jedzenie, które jest nie tylko wartościowe, ale przede wszystkim smaczne.\n\nW swojej pracy zajmuję się również dietoterapią osób dorosłych i kobiet w ciąży. Pomagam poukładać kwestie związane z odżywianiem, lepiej zrozumieć potrzeby swojego organizmu i znaleźć sposób żywienia, który będzie wspierał zdrowie, a jednocześnie nie wywróci codzienności do góry nogami.\n\nA kiedy nie zajmuję się dietetyką, najczęściej można mnie znaleźć przy... pieczeniu chleba :) Piekę naturalne chleby żytnie na zakwasie, z prostym składem i z myślą o najmłodszych.\n\nChciałabym, żeby każdy, kto do mnie trafia, czuł, że nie musi być idealny. Nie ma jednej diety dobrej dla wszystkich, tak samo jak nie ma dwóch identycznych rodzin, czy takich samych potrzeb. Możemy za to wspólnie znaleźć rozwiązania, dzięki którym jedzenie będzie przyjemnością, a dbanie o zdrowie stanie się czymś naturalnym.',
      breadHref: 'https://edietella.pl/produkt/chleb-zytni-pytlowy-100-na-zakwasie-1-kg/',
      instagramHref: 'https://www.instagram.com/dietetyka_dla_smyka/',
    },
    {
      _key: 'categories',
      key: 'categories',
    },
    {
      _key: 'products',
      key: 'products',
    },
    {
      _key: 'testimonials',
      key: 'testimonials',
    },
    {
      _key: 'faq',
      key: 'faq',
    },
    {
      _key: 'newsletter',
      key: 'newsletter',
    },
  ],
};
export const homepageDefaults = {
  ...details,
  ...baseHomepageDefaults,
  sections: baseHomepageDefaults.sections.map((section): Section & { _key: string } => ({
    ...details.sections[section.key as keyof typeof details.sections],
    ...section,
  })),
};
