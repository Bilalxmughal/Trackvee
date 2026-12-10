export interface AlertScheduleWindow {
  from?: string;
  to?: string;
  days?: string[];
  timeFrom?: string;
  timeTo?: string;
}

export function isScheduleActive(schedule: AlertScheduleWindow | null | undefined, now = new Date()): boolean {
  if (!schedule) return true;
  if (schedule.from && now < new Date(schedule.from)) return false;
  if (schedule.to && now > new Date(schedule.to)) return false;
  if (schedule.days?.length) {
    const dayNames = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    if (!schedule.days.includes(dayNames[now.getDay()]!)) return false;
  }
  if (schedule.timeFrom || schedule.timeTo) {
    const current = now.getHours() * 60 + now.getMinutes();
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
