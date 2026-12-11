import { createHash } from 'node:crypto';
import { z } from 'zod';
import { env } from './env';
import { createGoogleEvent, getGoogleBusy, GoogleCalendarError } from './google-calendar';
import { HttpError } from './security';
import { readBookingConfiguration } from './booking-config-store';
import { sendBookingConfirmation } from './booking-email';
import { bookingServiceDefaults, bookingGroups, pricedBookingServices } from '../../data/booking-services';

export type BookingServiceConfig = {
  key: string;
  group: keyof typeof bookingGroups;
  label: string;
  title: string;
  detail: string;
  durationMinutes: number;
  price: number;
  active: boolean;
};

export type BookingSettings = {
  timeZone: string;
  start: string;
  end: string;
  durationMinutes: number;
  noticeHours: number;
  horizonDays: number;
  days: number[];
  weeklySlots?: { day: number; start: string; end: string }[];
  blockedDates?: string[];
  introMinutes?: number;
  bufferMinutes?: number;
  services?: BookingServiceConfig[];
};

export const bookingServices = {
  ...pricedBookingServices,
  consultation: { label: 'Konsultacja dietetyczna online', durationMinutes: 60 },
  intro: { label: 'Bezpłatna rozmowa wstępna', durationMinutes: 15 },
} as const;
export type BookingService = keyof typeof bookingServices;

export function configuredBookingServices(settings: BookingSettings) {
  const configured = settings.services?.filter((service) => service.active !== false) ?? [];
  if (!settings.services) return bookingServices;
  return {
    consultation: bookingServices.consultation,
    intro: bookingServices.intro,
    ...Object.fromEntries(
      configured.map((service) => [
        service.key,
        {
          label: service.label,
          title: service.title,
          detail: service.detail,
          durationMinutes: service.durationMinutes,
          price: service.price,
        },
      ]),
    ),
  } as typeof bookingServices;
}

function configuredService(settings: BookingSettings, service: BookingService) {
  return configuredBookingServices(settings)[service];
}

export function bookingDuration(service: BookingService, settings: BookingSettings) {
  if (service === 'intro') return settings.introMinutes ?? 15;
  if (service === 'consultation') return settings.durationMinutes;
  return configuredService(settings, service).durationMinutes;
}

function parseTime(value: string) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value);
  if (!match) throw new Error('Invalid booking time configuration.');
  return Number(match[1]) * 60 + Number(match[2]);
}

const bookingLimits = new Map<string, { count: number; resetAt: number }>();

export function limitBookingRequests(key: string, maximum: number, seconds: number) {
  const now = Date.now();
  let current = bookingLimits.get(key);
  if (!current || current.resetAt <= now) {
    current = { count: 0, resetAt: now + seconds * 1000 };
    bookingLimits.set(key, current);
  }
  current.count++;
  if (bookingLimits.size > 1000) {
    for (const [entry, value] of bookingLimits) {
      if (value.resetAt <= now) bookingLimits.delete(entry);
    }
  }
  if (current.count > maximum) throw new HttpError(429, 'Za dużo prób. Spróbuj za chwilę.');
}

export function bookingSettings(): BookingSettings {
  const timeZone = env('BOOKING_TIMEZONE', 'Europe/Warsaw');
  try {
    new Intl.DateTimeFormat('en', { timeZone });
  } catch {
    throw new Error('Invalid booking time zone configuration.');
  }
  const start = env('BOOKING_START', '09:00');
  const end = env('BOOKING_END', '17:00');
  const durationMinutes = Number(env('BOOKING_DURATION_MINUTES', '60'));
  const noticeHours = Number(env('BOOKING_NOTICE_HOURS', '24'));
  const horizonDays = Number(env('BOOKING_HORIZON_DAYS', '60'));
  const days = env('BOOKING_DAYS', '1,2,3,4,5').split(',').map(Number);
  if (
    parseTime(end) <= parseTime(start) ||
    !Number.isInteger(durationMinutes) ||
    durationMinutes < 15 ||
    durationMinutes > 240 ||
    !Number.isInteger(noticeHours) ||
    noticeHours < 0 ||
    noticeHours > 720 ||
    !Number.isInteger(horizonDays) ||
    horizonDays < 1 ||
    horizonDays > 365 ||
    days.length === 0 ||
    days.some((day) => !Number.isInteger(day) || day < 1 || day > 7)
  ) {
    throw new Error('Invalid booking schedule configuration.');
  }
  return {
    timeZone,
    start,
    end,
    durationMinutes,
    noticeHours,
    horizonDays,
    days: [...new Set(days)],
    services: bookingServiceDefaults.map((service) => ({
      ...service,
      label: `${bookingGroups[service.group as keyof typeof bookingGroups]} — ${service.title}`,
    })),
  };
}

const clockTime = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/);
export const bookingConfigurationSchema = z.object({
  noticeHours: z.number().int().min(0).max(720),
  horizonDays: z.number().int().min(1).max(365),
  consultationMinutes: z.number().int().min(15).max(240),
  introMinutes: z.number().int().min(5).max(120),
  bufferMinutes: z.number().int().min(0).max(120),
  blockedDates: z
    .array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(validDateKey))
    .max(365)
    .nullish()
    .transform((dates) => dates ?? []),
  weeklySlots: z
    .array(
      z
        .object({
          day: z.number().int().min(1).max(7),
          start: clockTime,
          end: clockTime,
        })
        .refine((window) => window.end > window.start),
    )
    .max(35),
  services: z
    .array(
      z.object({
        key: z.string().min(1),
        group: z.enum(['pregnancy', 'parents', 'adults']),
        title: z.string().min(1),
        detail: z.string().optional().default(''),
        durationMinutes: z.number().int().min(5).max(240),
        price: z.number().min(0),
        active: z.boolean().optional().default(true),
      }),
    )
    .max(20)
    .nullish(),
});

export async function loadBookingSettings(): Promise<BookingSettings> {
  const document = await readBookingConfiguration();
  if (!document) return bookingSettings();
  const config = bookingConfigurationSchema.parse(document);
  const starts = config.weeklySlots.map((window) => window.start).sort();
  const ends = config.weeklySlots.map((window) => window.end).sort();
  return {
    timeZone: 'Europe/Warsaw',
    start: starts[0] || '00:00',
    end: ends.at(-1) || '00:00',
    days: [...new Set(config.weeklySlots.map((window) => window.day))].sort(),
    durationMinutes: config.consultationMinutes,
    introMinutes: config.introMinutes,
    noticeHours: config.noticeHours,
    horizonDays: config.horizonDays,
    bufferMinutes: config.bufferMinutes,
    blockedDates: config.blockedDates,
    weeklySlots: config.weeklySlots,
    services: (config.services?.length ? config.services : bookingServiceDefaults).map((service) => ({
      ...service,
      active: service.active !== false,
      label: `${bookingGroups[service.group as keyof typeof bookingGroups]} — ${service.title}`,
    })),
  };
}

function dateKeyInZone(date: Date, timeZone: string) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  return `${value('year')}-${value('month')}-${value('day')}`;
}

function addDays(dateKey: string, days: number) {
  const date = new Date(`${dateKey}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function zonedDateTime(dateKey: string, time: string, timeZone: string) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const [hour, minute] = time.split(':').map(Number);
  const desired = Date.UTC(year!, month! - 1, day!, hour!, minute!);
  let timestamp = desired;
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  });
  for (let attempt = 0; attempt < 4; attempt++) {
    const values = formatter.formatToParts(new Date(timestamp));
    const part = (type: Intl.DateTimeFormatPartTypes) =>
      Number(values.find((value) => value.type === type)?.value);
    const represented = Date.UTC(
      part('year'),
      part('month') - 1,
      part('day'),
      part('hour'),
      part('minute'),
      part('second'),
    );
    const difference = desired - represented;
    if (difference === 0) return new Date(timestamp);
    timestamp += difference;
  }
  throw new Error('The selected time does not exist in the booking time zone.');
}

function dateRange(dateKey: string, settings: BookingSettings) {
  const start = zonedDateTime(dateKey, '00:00', settings.timeZone);
  const end = zonedDateTime(addDays(dateKey, 1), '00:00', settings.timeZone);
  return { start, end };
}

function validDateKey(dateKey: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) return false;
  const date = new Date(`${dateKey}T00:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === dateKey;
}

export function candidateSlots(
  dateKey: string,
  settings: BookingSettings,
  durationMinutes = settings.durationMinutes,
) {
  if (!validDateKey(dateKey)) return [];
  const date = new Date(`${dateKey}T00:00:00Z`);
  const day = date.getUTCDay() || 7;
  const today = dateKeyInZone(new Date(), settings.timeZone);
  if (
    settings.blockedDates?.includes(dateKey) ||
    !settings.days.includes(day) ||
    dateKey < today ||
    dateKey > addDays(today, settings.horizonDays)
  ) {
    return [];
  }

  const windows = settings.weeklySlots?.filter((window) => window.day === day) ?? [
    { start: settings.start, end: settings.end },
  ];
  const minimumStart = Date.now() + settings.noticeHours * 60 * 60_000;
  const slots: Array<{ time: string; start: Date; end: Date }> = [];
  for (const window of windows) {
    const start = parseTime(window.start);
    const end = parseTime(window.end);
    for (
      let minute = start;
      minute + durationMinutes <= end;
      minute += durationMinutes + (settings.bufferMinutes || 0)
    ) {
      const time = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
      const slotStart = zonedDateTime(dateKey, time, settings.timeZone);
      const slotEnd = new Date(slotStart.getTime() + durationMinutes * 60_000);
      if (slotStart.getTime() >= minimumStart) slots.push({ time, start: slotStart, end: slotEnd });
    }
  }
  return [...new Map(slots.map((slot) => [slot.time, slot])).values()].sort((a, b) =>
    a.time.localeCompare(b.time),
  );
}

export async function availableBookingTimes(
  dateKey: string,
  serviceKey: BookingService = 'consultation',
) {
  const settings = await loadBookingSettings();
  const duration = bookingDuration(serviceKey, settings);
  const slots = candidateSlots(dateKey, settings, duration);
  if (!slots.length) return { date: dateKey, times: [] as string[] };

  const { start, end } = dateRange(dateKey, settings);
  const buffer = (settings.bufferMinutes || 0) * 60_000;
  const busy = await getGoogleBusy(
    new Date(start.getTime() - buffer),
    new Date(end.getTime() + buffer),
  );
  if (env('BOOKING_PAYMENTS_ENABLED') === 'true') {
    const { bookingPaymentBusy } = await import('./booking-payments');
    busy.push(...await bookingPaymentBusy());
  }
  return {
    date: dateKey,
    times: slots
      .filter(
        (slot) =>
          !busy.some(
            (interval) =>
              slot.start.getTime() < interval.end + buffer &&
              slot.end.getTime() + buffer > interval.start,
          ),
      )
      .map((slot) => slot.time),
  };
}

export const bookingDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(validDateKey);

export const bookingInputSchema = z.object({
  date: bookingDateSchema,
  time: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  name: z.string().trim().min(1).max(80),
  email: z
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  privacyAccepted: z.literal(true),
  service: z
    .enum(Object.keys(bookingServices) as [BookingService, ...BookingService[]])
    .default('consultation'),
});

export async function createBooking(input: z.infer<typeof bookingInputSchema>) {
  const settings = await loadBookingSettings();
  const service = configuredBookingServices(settings)[input.service];
  if (!service) throw new HttpError(400, 'Wybrana usługa nie jest już dostępna.');
  const duration = bookingDuration(input.service, settings);
  const slot = candidateSlots(input.date, settings, duration).find(
    (candidate) => candidate.time === input.time,
  );
  if (!slot) throw new HttpError(400, 'Wybrany termin nie jest dostępny.');
  const { start, end } = dateRange(input.date, settings);
  const buffer = (settings.bufferMinutes || 0) * 60_000;
  const busy = await getGoogleBusy(
    new Date(start.getTime() - buffer),
    new Date(end.getTime() + buffer),
  );
  if (
    busy.some(
      (interval) =>
        slot.start.getTime() < interval.end + buffer &&
        slot.end.getTime() + buffer > interval.start,
    )
  ) {
    throw new HttpError(409, 'Ten termin nie jest już dostępny. Wybierz inną godzinę.');
  }

  const eventId = createHash('sha256')
    .update(`${input.date}:${input.time}:${settings.timeZone}`)
    .digest('hex');
  try {
    await createGoogleEvent({
      id: eventId,
      name: input.name,
      email: input.email,
      start: `${input.date}T${input.time}:00`,
      end: `${input.date}T${String(Math.floor((parseTime(input.time) + duration) / 60)).padStart(
        2,
        '0',
      )}:${String((parseTime(input.time) + duration) % 60).padStart(2, '0')}:00`,
      timeZone: settings.timeZone,
      summary: service.label,
    });
  } catch (error) {
    if (error instanceof GoogleCalendarError && error.status === 409) {
      throw new HttpError(409, 'Ten termin został właśnie zarezerwowany. Wybierz inną godzinę.');
    }
    throw error;
  }
  let confirmationEmailSent = false;
  try {
    await sendBookingConfirmation({
      id: eventId,
      name: input.name,
      email: input.email,
      date: input.date,
      time: input.time,
      timeZone: settings.timeZone,
      service: service.label,
      durationMinutes: duration,
    });
    confirmationEmailSent = true;
  } catch {
    // The calendar reservation remains valid even when SMTP fails.
    console.error('Booking confirmation email failed', { bookingId: eventId });
  }
  return { id: eventId, date: input.date, time: input.time, confirmationEmailSent };
}
