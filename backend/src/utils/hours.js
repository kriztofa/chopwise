// Opening-hours logic in the restaurant's local time (Africa/Lagos, UTC+1, no DST).
const TZ = 'Africa/Lagos';

function lagosNow(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date).map((p) => [p.type, p.value]),
  );
  const day = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].indexOf(parts.weekday);
  return { day, minutes: Number(parts.hour) * 60 + Number(parts.minute) };
}

const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };

/**
 * True if a restaurant is open now. Handles hours that cross midnight
 * (e.g. 18:00–02:00) by also checking the previous day's late window.
 */
function isOpenNow(hours, date = new Date()) {
  if (!hours?.length) return false;
  const { day, minutes } = lagosNow(date);
  const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]));
  const today = byDay.get(day);
  if (today && !today.isClosed) {
    const o = toMin(today.opensAt); const c = toMin(today.closesAt);
    if (c > o ? minutes >= o && minutes < c : minutes >= o) return true;
  }
  const yesterday = byDay.get((day + 6) % 7);
  if (yesterday && !yesterday.isClosed) {
    const o = toMin(yesterday.opensAt); const c = toMin(yesterday.closesAt);
    if (c <= o && minutes < c) return true;
  }
  return false;
}

/** Human label for the next opening, e.g. "Opens 09:00" or "Opens Mon 12:00". */
function nextOpening(hours, date = new Date()) {
  if (!hours?.length) return null;
  const { day, minutes } = lagosNow(date);
  const byDay = new Map(hours.map((h) => [h.dayOfWeek, h]));
  for (let i = 0; i < 8; i++) {
    const h = byDay.get((day + i) % 7);
    if (!h || h.isClosed) continue;
    if (i === 0 && toMin(h.opensAt) <= minutes) continue;
    return i === 0 ? `Opens ${h.opensAt}` : i === 1 ? `Opens tomorrow ${h.opensAt}` : `Opens ${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][(day + i) % 7]} ${h.opensAt}`;
  }
  return null;
}

module.exports = { isOpenNow, nextOpening, lagosNow };
