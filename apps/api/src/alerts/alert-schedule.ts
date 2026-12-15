export interface AlertScheduleWindow {
  from?: string;
  to?: string;
  days?: string[];
  timeFrom?: string;
  timeTo?: string;
}

export function isScheduleActive(schedule: AlertScheduleWindow | null | undefined, now = new Date()): boolean {
  if (!schedule) return true;
  // Alert schedules are entered in the Trackvee operating timezone. Keep the
  // evaluation independent of the server's timezone (Hetzner runs in UTC).
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit',
    weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(now);
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)?.value ?? '';
  const localDate = `${part('year')}-${part('month')}-${part('day')}`;
  if (schedule.from && localDate < schedule.from) return false;
  if (schedule.to && localDate > schedule.to) return false;
  if (schedule.days?.length) {
    const weekdayNames: Record<string, string> = { Sun: 'sun', Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat' };
    if (!schedule.days.includes(weekdayNames[part('weekday')] ?? '')) return false;
  }
  if (schedule.timeFrom || schedule.timeTo) {
    const current = Number(part('hour')) * 60 + Number(part('minute'));
    const parse = (value: string) => {
      const [hour, minute] = value.split(':').map(Number);
      return Number.isFinite(hour) && Number.isFinite(minute) ? hour * 60 + minute : null;
    };
    const from = schedule.timeFrom ? parse(schedule.timeFrom) : null;
    const to = schedule.timeTo ? parse(schedule.timeTo) : null;
    if (from != null && to != null && from > to) {
      if (current < from && current > to) return false;
    } else if ((from != null && current < from) || (to != null && current > to)) return false;
  }
  return true;
}
