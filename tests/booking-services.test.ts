import { describe, expect, it, vi } from 'vitest';
vi.mock('../src/lib/server/booking-config-store', () => ({
  readBookingConfiguration: async () => null,
}));
vi.mock('../src/lib/server/google-calendar', () => ({
  getGoogleBusy: vi.fn(async () => []),
  createGoogleEvent: vi.fn(async () => ({})),
}));
vi.mock('../src/lib/server/booking-email', () => ({ sendBookingConfirmation: vi.fn() }));
import { createGoogleEvent } from '../src/lib/server/google-calendar';
import { bookingDuration, bookingInputSchema, createBooking } from '../src/lib/server/bookings';
import { pricedBookingServices } from '../src/data/booking-services';

describe('usługi zgodne z cennikiem', () => {
  const settings = {
    timeZone: 'Europe/Warsaw',
    start: '09:00',
    end: '10:00',
    durationMinutes: 60,
    noticeHours: 0,
    horizonDays: 60,
    days: [1, 2, 3, 4, 5, 6, 7],
  };
  it('akceptuje każdy wariant, odrzuca nieznane usługi', () => {
    const input = {
      date: '2030-01-10',
      time: '09:00',
      name: 'Anna',
      email: 'anna@example.com',
      privacyAccepted: true,
    };
    for (const service of Object.keys(pricedBookingServices)) {
      expect(bookingInputSchema.parse({ ...input, service }).service).toBe(service);
    }
    expect(bookingInputSchema.safeParse({ ...input, service: 'unknown' }).success).toBe(false);
  });
  it('rezerwuje 45 minut dla rodziców i 60 dla pozostałych grup', async () => {
    expect(bookingDuration('parents', settings)).toBe(45);
    expect(bookingDuration('parents_meal', settings)).toBe(45);
    expect(bookingDuration('pregnancy_package', settings)).toBe(60);
    expect(bookingDuration('adults_meal', settings)).toBe(60);
    const date = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);
    vi.stubEnv('BOOKING_DAYS', '1,2,3,4,5,6,7');
    vi.stubEnv('BOOKING_START', '09:00');
    vi.stubEnv('BOOKING_END', '17:00');
    await createBooking(
      bookingInputSchema.parse({
        date,
        time: '09:00',
        name: 'Anna',
        email: 'anna@example.com',
        privacyAccepted: true,
        service: 'parents_meal',
      }),
    );
    expect(createGoogleEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        start: `${date}T09:00:00`,
        end: `${date}T09:45:00`,
        summary: 'Dla rodziców — konsultacja z jadłospisem',
      }),
    );
    vi.unstubAllEnvs();
  });
});
