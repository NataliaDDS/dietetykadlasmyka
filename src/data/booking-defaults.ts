import { bookingServiceDefaults } from './booking-services';

export const bookingDefaults = {
  title: 'Kalendarz rezerwacji',
  noticeHours: 120,
  horizonDays: 60,
  consultationMinutes: 60,
  introMinutes: 15,
  bufferMinutes: 0,
  blockedDates: [],
  services: bookingServiceDefaults,
  weeklySlots: [1, 2, 3, 4, 5].map((day) => ({
    _key: `day-${day}`,
    _type: 'availabilityWindow',
    day,
    start: '09:00',
    end: '17:00',
  })),
};
