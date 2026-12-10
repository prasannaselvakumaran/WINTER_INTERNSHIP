const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function detectSystemTimeZone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export function buildTimeZoneOptions(currentTz, detectedTz) {
  const base = [
    'UTC',
    'America/New_York',
    'America/Chicago',
    'America/Denver',
    'America/Los_Angeles',
    'Europe/London',
    'Europe/Berlin',
    'Asia/Kolkata',
    'Asia/Tokyo',
    'Australia/Sydney'
  ];
  const seen = new Set();
  const options = [];

  if (detectedTz && !seen.has(detectedTz)) {
    seen.add(detectedTz);
    options.push({ value: detectedTz, label: `${detectedTz} (Detected)` });
  }
  if (currentTz && !seen.has(currentTz)) {
    seen.add(currentTz);
    options.push({ value: currentTz, label: currentTz });
  }
  for (const tz of base) {
    if (!seen.has(tz)) {
      seen.add(tz);
      options.push({
        value: tz,
        label: tz === 'UTC' ? 'UTC (Coordinated Universal Time)' : tz
      });
    }
  }
  return options;
}

/**
 * Format a YYYY-MM-DD calendar date (or timestamp) according to the user's selected
 * dateFormat preference ('MMM D, YYYY', 'DD/MM/YYYY', 'YYYY-MM-DD') and optional timezone.
 */
export function formatUserDate(dateInput, { dateFormat = 'MMM D, YYYY', timeZone = 'UTC', includeWeekday = false, longMonth = false } = {}) {
  if (!dateInput) return '';

  let isoDate = '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(String(dateInput))) {
    isoDate = String(dateInput);
  } else {
    const dt = new Date(dateInput);
    if (Number.isNaN(dt.getTime())) return String(dateInput);
    try {
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: timeZone || 'UTC',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).formatToParts(dt);
      const map = {};
      for (const p of parts) {
        if (p.type !== 'literal') map[p.type] = p.value;
      }
      isoDate = `${map.year}-${map.month}-${map.day}`;
    } catch {
      isoDate = dt.toISOString().slice(0, 10);
    }
  }

  const [yStr, mStr, dStr] = isoDate.split('-');
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const utcDt = new Date(Date.UTC(y, m - 1, d));

  const weekdayPrefix = includeWeekday
    ? `${new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(utcDt)}, `
    : '';

  if (dateFormat === 'DD/MM/YYYY') {
    return `${weekdayPrefix}${dStr}/${mStr}/${yStr}`;
  }
  if (dateFormat === 'YYYY-MM-DD') {
    return `${weekdayPrefix}${isoDate}`;
  }

  if (longMonth) {
    const formatted = new Intl.DateTimeFormat('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(utcDt);
    return `${weekdayPrefix}${formatted}`;
  }

  return `${weekdayPrefix}${MONTHS_SHORT[m - 1]} ${d}, ${y}`;
}
