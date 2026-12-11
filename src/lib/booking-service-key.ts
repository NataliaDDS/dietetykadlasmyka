export const bookingGroupsByCard = ['pregnancy', 'parents', 'adults'] as const;

export type BookingGroup = (typeof bookingGroupsByCard)[number];

function normalized(value: string) {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export function bookingGroupForCard(index: number, title = ''): BookingGroup {
  const value = normalized(title);
  if (value.includes('ciazy') || value.includes('kobiet')) return 'pregnancy';
  if (value.includes('rodzic') || value.includes('dzieci')) return 'parents';
  if (value.includes('doros')) return 'adults';
  return bookingGroupsByCard[index] || 'adults';
}

export function bookingKeyForOffer(group: BookingGroup, index: number) {
  return index === 1 ? `${group}_meal` : group;
}

export function bookingKeyForPackage(group: BookingGroup) {
  return `${group}_package`;
}
