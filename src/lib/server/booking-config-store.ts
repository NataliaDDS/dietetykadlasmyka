export async function readBookingConfiguration(): Promise<unknown> {
  const { getSanityClient } = await import('../sanity');
  return getSanityClient(true).fetch(
    '*[_id == "bookingSettings"][0]{noticeHours,horizonDays,consultationMinutes,introMinutes,bufferMinutes,blockedDates,weeklySlots,services}',
  );
}
