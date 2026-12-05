import { getCliClient } from 'sanity/cli';
import { bookingDefaults } from '../src/data/booking-defaults';
const client = getCliClient({ apiVersion: '2026-11-05' });
await client.createIfNotExists({ ...bookingDefaults, _id: 'bookingSettings', _type: 'bookingSettings' });
const document = await client.getDocument('bookingSettings');
console.log(JSON.stringify({ id: document?._id, noticeHours: document?.noticeHours, windows: document?.weeklySlots?.length }));
