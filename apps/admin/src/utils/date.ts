const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];

export function fmtDate(value: string | Date | null | undefined, timeZone?: string): string {
  if (!value) return '—';
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : typeof value === 'string' ? new Date(value) : value;
  if (isNaN(d.getTime())) return '—';
  if (timeZone) {
    const parts = new Intl.DateTimeFormat('en', { timeZone, day: '2-digit', month: 'short', year: 'numeric' }).formatToParts(d);
    const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
    return `${part('day')}-${part('month')}-${part('year')}`;
  }
  return `${String(d.getDate()).padStart(2,'0')}-${MONTHS[d.getMonth()]}-${d.getFullYear()}`;
}

export function fmtDateTime(value: string | Date | null | undefined, timeZone?: string): string {
  if (!value) return '—';
  const d = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
    : typeof value === 'string' ? new Date(value) : value;
  if (isNaN(d.getTime())) return '—';
  if (timeZone) {
    const parts = new Intl.DateTimeFormat('en', { timeZone, day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: true }).formatToParts(d);
    const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
    return `${part('day')}-${part('month')}-${part('year')} ${part('hour')}:${part('minute')} ${part('dayPeriod')}`;
  }
  const hh = d.getHours(), ampm = hh >= 12 ? 'PM' : 'AM';
  const h12 = String(hh % 12 || 12).padStart(2, '0');
  return `${String(d.getDate()).padStart(2,'0')}-${MONTHS[d.getMonth()]}-${d.getFullYear()} ${h12}:${String(d.getMinutes()).padStart(2,'0')} ${ampm}`;
}
