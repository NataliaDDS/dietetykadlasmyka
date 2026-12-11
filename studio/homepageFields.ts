import { defineField } from 'sanity';
import {ImagePathInput} from './ImagePreviewInput';
const text = (name: string, title: string) => defineField({ name, title, type: 'string',
  ...(['imagePath', 'path'].includes(name) ? {components: {input: ImagePathInput}} : {}),
});
const multiline = (name: string, title: string) => defineField({ name, title, type: 'text', rows: 3 });
const only = (keys: string[]) => ({ parent }: { parent?: { key?: string } }) => !keys.includes(parent?.key || '');
const strings = (name: string, title: string) => defineField({ name, title, type: 'array', of: [{ type: 'string' }] });
export const homepageExtraFields = [
  text('heroEyebrow', 'Hero — etykieta nad nagłówkiem'),
  text('heroImageAlt', 'Hero — opis zdjęcia'),
  strings('brandTopics', 'Pasek tematów pod nagłówkiem'),
];
export const homepageSectionFields = [
  defineField({ name: 'items', title: 'Punkty / pytania i odpowiedzi', type: 'array', hidden: only(['philosophy', 'faq']), of: [{ type: 'object', name: 'sectionItem', fields: [text('title', 'Tytuł / pytanie'), multiline('body', 'Opis / odpowiedź')] }] }),
  defineField({ name: 'cards', title: 'Karty oferty', type: 'array', hidden: only(['categories']), of: [{ type: 'object', name: 'offerCard', fields: [
    text('subtitle', 'Etykieta'), text('title', 'Tytuł'), multiline('body', 'Opis'), defineField({ name: 'dark', title: 'Ciemna karta', type: 'boolean' }),
    defineField({ name: 'offers', title: 'Pozycje i ceny', description: 'Nazwa, opis i cena są używane również w formularzu rezerwacji.', type: 'array', of: [{ type: 'object', name: 'offerRow', fields: [text('title', 'Nazwa'), text('detail', 'Szczegóły'), text('price', 'Cena wyświetlana, np. 300 zł')] }] }),
    text('packageTitle', 'Nazwa pakietu'), text('packagePrice', 'Cena pakietu'), strings('packageItems', 'Co zawiera pakiet'),
    text('linkLabel', 'Tekst dodatkowego linku'), text('linkHref', 'Adres dodatkowego linku'), text('buttonLabel', 'Tekst przycisku rezerwacji'),
  ] }] }),
  { ...strings('benefits', 'Korzyści konsultacji'), hidden: only(['products']) },
  ...[
    ['imagePath', 'Adres zdjęcia (alternatywa dla przesłania pliku)', ['about','products']],
    ['imageAlt', 'Opis zdjęcia', ['about']],
    ['breadLabel', 'Tekst linku do chleba', ['about']],
    ['instagramLabel', 'Tekst linku do Instagrama', ['about']],
    ['linkLabel', 'Tekst linku', ['testimonials','faq']],
    ['linkHref', 'Adres linku', ['testimonials','faq']],
    ['buttonLabel', 'Tekst przycisku', ['products','newsletter']],
    ['screenTitle', 'Ekran tabletu — tytuł', ['products']],
    ['screenSubtitle', 'Ekran tabletu — podtytuł', ['products']],
    ['reminderLabel', 'Telefon — etykieta', ['products']],
    ['reminderTitle', 'Telefon — tytuł', ['products']],
    ['reminderBody', 'Telefon — treść', ['products']],
    ['badgeValue', 'Wyróżniona liczba', ['products']],
    ['badgeLabel', 'Opis pod liczbą', ['products']],
    ['namePlaceholder', 'Pole imienia — podpowiedź', ['newsletter']],
    ['emailPlaceholder', 'Pole e-mail — podpowiedź', ['newsletter']],
    ['consentBefore', 'Zgoda — tekst przed linkiem', ['newsletter']],
    ['privacyLabel', 'Zgoda — tekst linku', ['newsletter']],
    ['privacyHref', 'Zgoda — adres polityki prywatności', ['newsletter']],
    ['consentAfter', 'Zgoda — tekst po linku', ['newsletter']],
  ].map(([name, title, keys]) => ({ ...text(name as string, title as string), hidden: only(keys as string[]) })),
  defineField({ name: 'photos', title: 'Zdjęcia karuzeli', type: 'array', hidden: only(['testimonials']), of: [{ type: 'object', name: 'carouselPhoto', fields: [defineField({ name: 'image', title: 'Zdjęcie', type: 'image', options: { hotspot: true } }), text('path', 'Adres istniejącego zdjęcia (alternatywa)'), text('alt', 'Opis zdjęcia')] }] }),
];
