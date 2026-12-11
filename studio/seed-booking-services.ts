import {getCliClient} from 'sanity/cli'
import {bookingServiceDefaults} from '../src/data/booking-services'

const client = getCliClient({apiVersion: '2026-12-11'})
const existing = await client.fetch<{services?: unknown[]} | null>(
  '*[_id == "bookingSettings"][0]{services}',
)

if (existing?.services?.length) {
  console.log('Usługi w Kalendarzu rezerwacji już istnieją — bez zmian.')
} else {
  await client
    .patch('bookingSettings')
    .set({
      services: bookingServiceDefaults.map((service) => ({
        _key: `service-${service.key}`,
        _type: 'bookingService',
        ...service,
      })),
    })
    .commit()
  console.log('Dodano usługi, ceny i czasy trwania do Kalendarza rezerwacji.')
}
