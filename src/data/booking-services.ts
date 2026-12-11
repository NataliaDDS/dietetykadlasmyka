export const bookingGroups = {
  pregnancy: 'Kobiety w ciąży',
  parents: 'Dzieci i rodzice',
  adults: 'Osoby dorosłe',
  intro: 'Bezpłatna rozmowa wstępna',
} as const;

export const pricedBookingServices = {
  pregnancy: {
    group: 'pregnancy',
    label: 'Kobiety w ciąży — jednorazowa konsultacja',
    title: 'Jednorazowa konsultacja',
    detail: 'Bez jadłospisu',
    durationMinutes: 60,
    price: 300,
  },
  pregnancy_meal: {
    group: 'pregnancy',
    label: 'Kobiety w ciąży — konsultacja z jadłospisem',
    title: 'Konsultacja z jadłospisem',
    detail: 'Dostęp do paczki z przepisami na 7 dni',
    durationMinutes: 60,
    price: 469,
  },
  pregnancy_package: {
    group: 'pregnancy',
    label: 'Kobiety w ciąży — pakiet 2-miesięczny, pierwsze spotkanie',
    title: 'Pakiet 2-miesięczny',
    detail:
      '2 videokonsultacje, wsparcie między spotkaniami i przepisy na 14 dni. Rezerwujesz pierwsze spotkanie; termin drugiego ustalimy wspólnie.',
    durationMinutes: 60,
    price: 890,
  },
  parents: {
    group: 'parents',
    label: 'Dla rodziców — jednorazowa konsultacja',
    title: 'Jednorazowa konsultacja',
    detail: 'Rozszerzanie diety, bilansowanie posiłków i wsparcie przy braku apetytu',
    durationMinutes: 45,
    price: 200,
  },
  parents_meal: {
    group: 'parents',
    label: 'Dla rodziców — konsultacja z jadłospisem',
    title: 'Konsultacja z jadłospisem',
    detail: 'Dostęp do paczki z przepisami i aplikacji z przepisami',
    durationMinutes: 45,
    price: 379,
  },
  adults: {
    group: 'adults',
    label: 'Osoby dorosłe — jednorazowa konsultacja',
    title: 'Jednorazowa konsultacja',
    detail: 'Bez jadłospisu',
    durationMinutes: 60,
    price: 270,
  },
  adults_meal: {
    group: 'adults',
    label: 'Osoby dorosłe — konsultacja z jadłospisem',
    title: 'Konsultacja z jadłospisem',
    detail: 'Dostęp do paczki i aplikacji z przepisami na 7 dni',
    durationMinutes: 60,
    price: 449,
  },
  adults_package: {
    group: 'adults',
    label: 'Osoby dorosłe — pakiet 2-miesięczny, pierwsze spotkanie',
    title: 'Pakiet 2-miesięczny',
    detail:
      '2 videokonsultacje, wsparcie między spotkaniami i przepisy na 14 dni. Rezerwujesz pierwsze spotkanie; termin drugiego ustalimy wspólnie.',
    durationMinutes: 60,
    price: 860,
  },
} as const;

export const bookingServiceDefaults = Object.entries(pricedBookingServices).map(([key, service]) => ({
  key,
  ...service,
  active: true,
}))
