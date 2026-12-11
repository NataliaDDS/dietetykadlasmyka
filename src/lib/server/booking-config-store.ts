import {bookingServiceDefaults} from '../../data/booking-services';
import {bookingGroupForCard, bookingKeyForOffer, bookingKeyForPackage} from '../booking-service-key';

type HomepageOffer = {title?: string; detail?: string; price?: string};
type HomepageCard = {
  title?: string;
  offers?: HomepageOffer[];
  packageTitle?: string;
  packagePrice?: string;
};

function parseHomepagePrice(value: string | undefined) {
  const match = String(value || '')
    .replace(/\s/g, '')
    .replace(',', '.')
    .match(/\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

function servicesFromHomepage(cards: HomepageCard[] | undefined, legacyServices: unknown) {
  if (!cards?.length) return Array.isArray(legacyServices) && legacyServices.length ? legacyServices : bookingServiceDefaults;
  const defaults = new Map(bookingServiceDefaults.map((service) => [service.key, service]));
  const legacy = new Map(
    (Array.isArray(legacyServices) ? legacyServices : []).flatMap((service) => {
      const value = service as {key?: string};
      return value.key ? [[value.key, service] as const] : [];
    }),
  );
  const services: unknown[] = [];
  const addService = (key: string, title: string | undefined, detail: string | undefined, priceText: string | undefined, group: string) => {
    const price = parseHomepagePrice(priceText);
    if (!title?.trim() || price === undefined) return;
    const fallback = (legacy.get(key) || defaults.get(key) || {}) as Record<string, unknown>;
    services.push({
      ...fallback,
      key,
      group,
      title: title.trim(),
      detail: detail?.trim() || '',
      price,
      active: fallback.active !== false,
    });
  };
  cards.forEach((card, cardIndex) => {
    const group = bookingGroupForCard(cardIndex, card.title || '');
    card.offers?.forEach((offer, offerIndex) =>
      addService(bookingKeyForOffer(group, offerIndex), offer.title, offer.detail, offer.price, group),
    );
    if (card.packageTitle) {
      addService(bookingKeyForPackage(group), card.packageTitle, undefined, card.packagePrice, group);
    }
  });
  return services.length ? services : bookingServiceDefaults;
}

export async function readBookingConfiguration(): Promise<unknown> {
  const { getSanityClient } = await import('../sanity');
  const result = await getSanityClient(true).fetch<{
    settings: Record<string, unknown> | null;
    cards?: HomepageCard[];
  }>(`{
    "settings": *[_id == "bookingSettings"][0]{noticeHours,horizonDays,consultationMinutes,introMinutes,bufferMinutes,blockedDates,weeklySlots,services},
    "cards": *[_id == "homepage"][0].sections[key == "categories"][0].cards[]{title,offers[]{title,detail,price},packageTitle,packagePrice}
  }`);
  if (!result?.settings) return null;
  return {
    ...result.settings,
    services: servicesFromHomepage(result.cards, result.settings.services),
  };
}
