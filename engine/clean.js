// تنظيف شموع تاسي + تصنيف السيولة + حارس البيانات
const CFG = { deadDayShare: 0.7, minValueM: 10, tiers: [[20, "A"], [10, "B"], [5, "C"]], gapStreak: 10, staleDays: 5, lookback: 30 };
const median = a => { const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length ? (s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2) : 0; };

// أيام يكون حجمها صفر عند أغلبية السوق = شموع وهمية من Yahoo
function findDeadDays(all, cfg = CFG) {
  const zero = {}, tot = {};
  for (const bars of Object.values(all)) for (const b of bars) { tot[b.d] = (tot[b.d] || 0) + 1; if (!b.v) zero[b.d] = (zero[b.d] || 0) + 1; }
  return new Set(Object.keys(tot).filter(d => tot[d] >= 20 && zero[d] / tot[d] >= cfg.deadDayShare));
}
const cleanBars = (bars, dead) => bars.filter(b => !dead.has(b.d));

function liquidityM(bars, cfg = CFG) {
  const v = bars.slice(-cfg.lookback).filter(b => b.v > 0).map(b => b.c * b.v / 1e6);
  return v.length < 10 ? 0 : median(v);   // وسيط آخر 30 يوم تداول فعلي
}
function tier(liqM, cfg = CFG) { for (const [m, t] of cfg.tiers) if (liqM >= m) return t; return "D"; }
function maxZeroStreak(bars, n = 120) {
  let best = 0, cur = 0;
  for (const b of bars.slice(-n)) { cur = b.v === 0 ? cur + 1 : 0; if (cur > best) best = cur; }
  return best;
}
// المجموعة: fund (ريت/صندوق) | nomu (رموز 9xxx غالباً سوق نمو، تخمين من الرمز) | main
function group(code, name, listGroup) {
  if (listGroup === "f") return "fund";
  return String(code).startsWith("9") ? "nomu" : "main";
}
// ترجع {ok, reasons} والأسباب مفاتيح تترجمها الواجهة
function guardData(bars, today, cfg = CFG) {
  const reasons = [], liq = liquidityM(bars, cfg);
  if (bars.length < 60) reasons.push("short_history");
  if (liq < cfg.minValueM) reasons.push("low_liquidity");
  if (maxZeroStreak(bars) >= cfg.gapStreak) reasons.push("data_gap");
  if (bars.length) {
    const age = (Date.parse(today) - Date.parse(bars[bars.length - 1].d)) / 864e5;
    if (age > cfg.staleDays) reasons.push("stale");
  }
  return { ok: reasons.length === 0, reasons, liqM: Math.round(liq * 10) / 10, tier: tier(liq, cfg) };
}
module.exports = { CFG, findDeadDays, cleanBars, liquidityM, tier, maxZeroStreak, group, guardData };
