const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTH_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function toIsoDate(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

export function isValidTimeZone(tz) {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function getZonedDateAndMinutes(date = new Date(), timeZone = 'UTC') {
  const safeTz = isValidTimeZone(timeZone) ? timeZone : 'UTC';
  if (safeTz === 'UTC') {
    return {
      isoDate: toIsoDate(date),
      hour: date.getUTCHours(),
      minutes: date.getUTCHours() * 60 + date.getUTCMinutes()
    };
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  });
  const parts = formatter.formatToParts(date);
  const map = {};
  for (const p of parts) {
    if (p.type !== 'literal') map[p.type] = p.value;
  }
  const hour = Number(map.hour) % 24;
  const minute = Number(map.minute);
  return {
    isoDate: `${map.year}-${map.month}-${map.day}`,
    hour,
    minutes: hour * 60 + minute
  };
}

export function addDaysIso(isoDate, deltaDays) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + deltaDays));
  return toIsoDate(dt);
}

export function getWeekdayShort(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return WEEKDAY_SHORT[dt.getUTCDay()];
}

export function getMondayOfWeek(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const day = dt.getUTCDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDaysIso(isoDate, diffToMonday);
}

export function formatShortDate(isoDate) {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const wd = WEEKDAY_SHORT[dt.getUTCDay()];
  const mon = MONTH_SHORT[dt.getUTCMonth()];
  return `${wd}, ${mon} ${d}`;
}

export function formatMonthDay(isoDate) {
  const [, m, d] = isoDate.split('-').map(Number);
  return `${MONTH_SHORT[m - 1]} ${d}`;
}

export function parseTimeMinutes(timeStr) {
  if (!timeStr || timeStr.toLowerCase() === 'flexible' || timeStr.toLowerCase() === 'anytime') {
    return null;
  }
  const match = String(timeStr).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2]);
  const meridiem = match[3].toUpperCase();
  if (meridiem === 'PM' && hours !== 12) hours += 12;
  if (meridiem === 'AM' && hours === 12) hours = 0;
  return hours * 60 + minutes;
}

export function diffDaysIso(fromIso, toIso) {
  const [y1, m1, d1] = fromIso.split('-').map(Number);
  const [y2, m2, d2] = toIso.split('-').map(Number);
  const t1 = Date.UTC(y1, m1 - 1, d1);
  const t2 = Date.UTC(y2, m2 - 1, d2);
  return Math.round((t2 - t1) / (24 * 60 * 60 * 1000));
}

export function buildRescheduleSlots(todayIso) {
  const slots = [
    { offset: 1, time: '7:30 AM' },
    { offset: 2, time: '12:30 PM' },
    { offset: 3, time: '5:30 PM' },
    { offset: 4, time: '9:00 AM' }
  ];
  return slots.map((s) => {
    const date = addDaysIso(todayIso, s.offset);
    return {
      date,
      time: s.time,
      label: `${formatShortDate(date)} · ${s.time}`
    };
  });
}
