import {defineField, defineType} from 'sanity'
import {bookingDefaults} from '../src/data/booking-defaults'

const numberField = (name: string, title: string, min: number, max: number, description?: string) =>
  defineField({
    name,
    title,
    description,
    type: 'number',
    validation: (rule) => rule.required().integer().min(min).max(max),
  })
export const bookingSettingsType = defineType({
  name: 'bookingSettings',
  title: 'Kalendarz rezerwacji',
  type: 'document',
  initialValue: bookingDefaults,
  fields: [
    defineField({name: 'title', title: 'Nazwa', type: 'string', hidden: true}),
    numberField(
      'noticeHours',
      'Minimalne wyprzedzenie rezerwacji (godziny)',
      0,
      720,
      'Wpisz liczbę godzin, np. 120 = 5 dni, 240 = 10 dni. Dotyczy wszystkich rezerwacji.',
    ),
    numberField(
      'bufferMinutes',
      'Przerwa między spotkaniami (minuty)',
      0,
      120,
      'Minimalny odstęp od zajętych terminów Google. 0 oznacza brak dodatkowej przerwy.',
    ),
    numberField('horizonDays', 'Ile dni naprzód można rezerwować', 1, 365),
    numberField('consultationMinutes', 'Długość konsultacji (minuty)', 15, 240),
    numberField('introMinutes', 'Długość bezpłatnej rozmowy (minuty)', 5, 120),
    defineField({
      name: 'weeklySlots',
      title: 'Dostępne dni i godziny',
      type: 'array',
      description:
        'Godziny w strefie Europe/Warsaw. Możesz dodać kilka przedziałów dla jednego dnia, np. 09:00–12:00 i 14:00–17:00. Pusta lista zamyka zapisy. Zajęte terminy Google są wykluczane automatycznie.',
      validation: (rule) => rule.required().max(35),
      of: [
        {
          name: 'availabilityWindow',
          type: 'object',
          fields: [
            defineField({
              name: 'day',
              title: 'Dzień tygodnia',
              type: 'number',
              options: {
                list: [
                  'Poniedziałek',
                  'Wtorek',
                  'Środa',
                  'Czwartek',
                  'Piątek',
                  'Sobota',
                  'Niedziela',
                ].map((title, index) => ({title, value: index + 1})),
              },
              validation: (rule) => rule.required(),
            }),
            ...['start', 'end'].map((name) =>
              defineField({
                name,
                title: name === 'start' ? 'Od (HH:MM)' : 'Do (HH:MM)',
                type: 'string',
                validation: (rule) => rule.required().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
              }),
            ),
          ],
          validation: (rule) =>
            rule.custom((value) => {
              const window = value as {start?: string; end?: string} | undefined
              return (
                !window?.start ||
                !window.end ||
                window.end > window.start ||
                'Koniec musi być później niż początek.'
              )
            }),
          preview: {
            select: {day: 'day', start: 'start', end: 'end'},
            prepare: ({day, start, end}) => ({
              title: `${['Poniedziałek', 'Wtorek', 'Środa', 'Czwartek', 'Piątek', 'Sobota', 'Niedziela'][day - 1]}: ${start}–${end}`,
            }),
          },
        },
      ],
    }),
    defineField({
      name: 'blockedDates',
      title: 'Dni wyłączone',
      description: 'Zaznacz konkretne daty, w które nie przyjmujesz rezerwacji.',
      type: 'array',
      of: [{type: 'date'}],
      options: {dateFormat: 'DD-MM-YYYY'},
      validation: (rule) => rule.unique().max(365),
    }),
  ],
})
