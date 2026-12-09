// جلسة تاسي: الأحد إلى الخميس، التداول 10:00 إلى 15:00 بتوقيت الرياض (UTC+3 بدون توقيت صيفي).
// بيانات Yahoo متأخرة نحو 15 دقيقة، فنعتبر شمعة اليوم مكتملة بعد 15:20.
const OPEN = 600, CLOSE = 900, SETTLE = 920;

function riyadh(now) {
  const t = now instanceof Date ? now.getTime() : Number(now), r = new Date(t + 3 * 3600e3);
  return { date: r.toISOString().slice(0, 10), wd: r.getUTCDay(), min: r.getUTCHours() * 60 + r.getUTCMinutes() };
}
// phase: weekend | pre | open | settling | closed
function phase(now) {
  const r = riyadh(now);
  if (r.wd === 5 || r.wd === 6) return "weekend";
  if (r.min < OPEN) return "pre";
  if (r.min < CLOSE) return "open";
  if (r.min < SETTLE) return "settling";
  return "closed";
}
// شمعة اليوم الجارية تُحذف قبل التحليل: حجمها ناقص وسعرها يتغير. نبقي آخر شمعة مكتملة فقط.
function dropPartial(bars, now) {
  if (!bars || !bars.length) return { bars: bars || [], dropped: null };
  const r = riyadh(now), ph = phase(now), last = bars[bars.length - 1];
  if (last.d === r.date && (ph === "pre" || ph === "open" || ph === "settling")) return { bars: bars.slice(0, -1), dropped: last };
  return { bars, dropped: null };
}
module.exports = { riyadh, phase, dropPartial, OPEN, CLOSE, SETTLE };
