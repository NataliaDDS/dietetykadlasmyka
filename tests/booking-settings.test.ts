import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { availableBookingTimes, createBooking, loadBookingSettings } from '../src/lib/server/bookings';
import { bookingDefaults } from '../src/data/booking-defaults';

const mocks = vi.hoisted(() => ({ read: vi.fn(), busy: vi.fn(), create: vi.fn() }));
vi.mock('../src/lib/server/booking-config-store', () => ({ readBookingConfiguration: mocks.read }));
vi.mock('../src/lib/server/google-calendar', () => ({ getGoogleBusy: mocks.busy, createGoogleEvent: mocks.create, GoogleCalendarError: class extends Error {} }));
beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2030-01-07T07:00:00Z')); // Monday, 08:00 Warsaw
  mocks.read.mockResolvedValue({ ...bookingDefaults, noticeHours: 0, weeklySlots: [
    { day: 1, start: '09:00', end: '11:00' },
    { day: 1, start: '14:00', end: '16:00' },
  ] });
  mocks.busy.mockResolvedValue([]);
  mocks.create.mockResolvedValue(undefined);
});
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });
it('uses multiple published windows and service duration', async () => {
  expect((await availableBookingTimes('2030-01-07')).times).toEqual(['09:00','10:00','14:00','15:00']);
  expect((await availableBookingTimes('2030-01-07', 'intro')).times).toHaveLength(16);
  expect((await availableBookingTimes('2030-01-08')).times).toEqual([]);
});
it('applies minimum notice and treats an empty schedule as closed', async () => {
  mocks.read.mockResolvedValue({ ...bookingDefaults, noticeHours: 120 });
  expect((await availableBookingTimes('2030-01-08')).times).toEqual([]);
  mocks.read.mockResolvedValue({ ...bookingDefaults, weeklySlots: [] });
  expect((await availableBookingTimes('2030-01-14')).times).toEqual([]);
});
it('treats a specifically blocked date as closed', async () => {
  mocks.read.mockResolvedValue({
    ...bookingDefaults,
    noticeHours: 0,
    blockedDates: ['2030-01-07'],
  });
  expect((await availableBookingTimes('2030-01-07')).times).toEqual([]);
});
it('leaves a buffer around Google events and rechecks it on submission', async () => {
  mocks.read.mockResolvedValue({ ...bookingDefaults, noticeHours: 0, bufferMinutes: 15, weeklySlots: [{day: 1, start: '09:00', end: '12:00'}] });
  mocks.busy.mockResolvedValue([{start: Date.parse('2030-01-07T07:00:00Z'), end: Date.parse('2030-01-07T08:00:00Z')}]);
  expect((await availableBookingTimes('2030-01-07')).times).toEqual(['10:15']);
  await expect(createBooking({ date: '2030-01-07', time: '09:00', name: 'Anna', email: 'anna@example.com', privacyAccepted: true, service: 'consultation' })).rejects.toMatchObject({ status: 409 });
  expect(mocks.create).not.toHaveBeenCalled();
});
it('does not use old availability when Sanity fails or configuration is invalid', async () => {
  mocks.read.mockRejectedValue(new Error('offline'));
  await expect(loadBookingSettings()).rejects.toThrow('offline');
  mocks.read.mockResolvedValue({ ...bookingDefaults, consultationMinutes: 0 });
  await expect(loadBookingSettings()).rejects.toThrow();
});
it('uses changed durations when writing the event', async () => {
  mocks.read.mockResolvedValue({ ...bookingDefaults, noticeHours: 0, consultationMinutes: 45 });
  await createBooking({ date: '2030-01-07', time: '09:00', name: 'Anna', email: 'anna@example.com', privacyAccepted: true, service: 'consultation' });
  expect(mocks.create).toHaveBeenCalledWith(expect.objectContaining({ start: '2030-01-07T09:00:00', end: '2030-01-07T09:45:00' }));
});
