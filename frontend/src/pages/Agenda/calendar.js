const locale = 'es-CL';
const dateOptions = new Intl.DateTimeFormat(locale, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: 'America/Santiago' });
const dayFormat = new Intl.DateTimeFormat(locale, { weekday: 'long', timeZone: 'UTC' });
const rangeFormat = new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const asDate = (date) => new Date(date + 'T00:00:00Z');

export const todayInChile = () => {
  const parts = Object.fromEntries(dateOptions.formatToParts().map(({ type, value }) => [type, value]));
  return [parts.year, parts.month, parts.day].join('-');
};

export const addDays = (date, days) => {
  const result = asDate(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
};

export const mondayOf = (date) => addDays(date, -((asDate(date).getUTCDay() + 6) % 7));
export const weekDays = (monday) => Array.from({ length: 6 }, (_, index) => addDays(monday, index));
export const weekday = (date) => dayFormat.format(asDate(date));
export const dateRangeLabel = (start, end) => rangeFormat.formatRange(asDate(start), asDate(end));
export const weekLabel = (days) => dateRangeLabel(days[0], days[5]);

export const toMinutes = (time) => {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return NaN;
  const [hours, minutes] = time.split(':').map(Number);
  return hours * 60 + minutes;
};

export const endTime = (start, blocks) => {
  const end = toMinutes(start) + Number(blocks) * 45;
  if (!Number.isInteger(Number(blocks)) || Number(blocks) < 1 || !Number.isFinite(end) || end >= 1440) return '';
  return String(Math.floor(end / 60)).padStart(2, '0') + ':' + String(end % 60).padStart(2, '0');
};

export const slotTimes = {
  morning: ['08:15', '10:00', '11:45'],
  afternoon: ['14:00', '15:45', '17:15', '19:00'],
};

export const blockLabel = (blocks) => blocks + (Number(blocks) === 1 ? ' bloque' : ' bloques');
