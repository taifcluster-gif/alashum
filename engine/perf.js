// تقييم الترشيحات لاحقاً: دخول عند سعر الإشارة (إغلاق يوم asof)، ثم أول لمسة للوقف أو الهدف.
// تحفظ: لو لمست الوقف والهدف بنفس الشمعة نحسبها وقف (الأسوأ). الفجوة ضد الصفقة تُنفّذ بسعر الافتتاح.
const TIME_STOP = 15;
// منطق الفحص على الشموع اللاحقة (fut) لخطة محددة، يُستخدم من evaluatePick ومن صفحة البحث
function evalFuture(entry, sl, t1, fut) {
  const risk = Math.max(entry - sl, entry * 0.001), p = { sl, t1 };
  let maxH = entry, minL = entry;
  for (let k = 0; k < fut.length; k++) {
    const b = fut[k];
    maxH = Math.max(maxH, b.h); minL = Math.min(minL, b.l);
    if (b.o <= p.sl) return done("stop", b.o, k + 1);
    if (b.l <= p.sl) return done("stop", p.sl, k + 1);
    if (b.h >= p.t1) return done("t1", Math.max(p.t1, Math.min(b.o, b.h)) >= p.t1 && b.o > p.t1 ? b.o : p.t1, k + 1);
  }
  if (fut.length >= TIME_STOP) return done("expired", fut[fut.length - 1].c, fut.length);
  const last = fut.length ? fut[fut.length - 1].c : entry;
  return { status: "open", r: round2((last - entry) / risk), bars: fut.length, maxUp: pct(maxH), maxDown: pct(minL) };
  function done(status, exit, n) { return { status, exit, r: round2((exit - entry) / risk), bars: n, maxUp: pct(maxH), maxDown: pct(minL) }; }
  function pct(x) { return round2((x / entry - 1) * 100); }
}
function evaluatePick(p, bars) {
  const i0 = bars.findIndex(b => b.d === p.asof);
  if (i0 < 0) return { status: "nodata" };
  return evalFuture(p.price, p.sl, p.t1, bars.slice(i0 + 1, i0 + 1 + TIME_STOP));
}
const round2 = x => Math.round(x * 100) / 100;
function summarize(rows) {
  const closed = rows.filter(r => r.res && ["t1", "stop", "expired"].includes(r.res.status));
  const wins = closed.filter(r => r.res.r > 0);
  return {
    total: rows.length, closed: closed.length, open: rows.filter(r => r.res && r.res.status === "open").length,
    winRate: closed.length ? round2(wins.length / closed.length * 100) : null,
    avgR: closed.length ? round2(closed.reduce((s, r) => s + r.res.r, 0) / closed.length) : null,
    t1: closed.filter(r => r.res.status === "t1").length, stop: closed.filter(r => r.res.status === "stop").length, expired: closed.filter(r => r.res.status === "expired").length
  };
}
module.exports = { evaluatePick, evalFuture, summarize, TIME_STOP };
