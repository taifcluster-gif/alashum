// مولّد تلقائياً من engine/*.js عبر build.js، لا تعدّله يدوياً
(function(){
const M={},C={};
function req(n){n=n.replace(/^.*\//,'');if(C[n])return C[n].exports;const m={exports:{}};C[n]=m;M[n](m,m.exports,req);return m.exports}
M["indicators.js"]=function(module,exports,require){
// مؤشرات مطابقة لسلوك pandas في جلال العام (ewm adjust=false، rolling يحتاج نافذة كاملة، NaN ينتشر)
const NaNv = NaN;
const isN = x => typeof x === "number" && !Number.isNaN(x);

function ema(s, p) {
  const a = 2 / (p + 1), out = new Array(s.length).fill(NaNv);
  let prev = NaNv;
  for (let i = 0; i < s.length; i++) {
    if (!isN(s[i])) { out[i] = NaNv; continue; }
    prev = isN(prev) ? a * s[i] + (1 - a) * prev : s[i];
    out[i] = prev;
  }
  return out;
}
function rolling(s, p, fn) {
  const out = new Array(s.length).fill(NaNv);
  for (let i = p - 1; i < s.length; i++) {
    let ok = true;
    for (let j = i - p + 1; j <= i; j++) if (!isN(s[j])) { ok = false; break; }
    if (ok) out[i] = fn(s, i - p + 1, i);
  }
  return out;
}
const mean = (s, a, b) => { let t = 0; for (let i = a; i <= b; i++) t += s[i]; return t / (b - a + 1); };
const min_ = (s, a, b) => { let m = Infinity; for (let i = a; i <= b; i++) if (s[i] < m) m = s[i]; return m; };
const max_ = (s, a, b) => { let m = -Infinity; for (let i = a; i <= b; i++) if (s[i] > m) m = s[i]; return m; };
const sma = (s, p) => rolling(s, p, mean);
const diff = s => s.map((x, i) => (i && isN(x) && isN(s[i - 1]) ? x - s[i - 1] : NaNv));

function rsi(s, p = 14) {
  const d = diff(s);
  const g = sma(d.map(x => (isN(x) ? Math.max(x, 0) : NaNv)), p);
  const l = sma(d.map(x => (isN(x) ? -Math.min(x, 0) : NaNv)), p);
  return g.map((gv, i) => {
    const lv = l[i];
    if (!isN(gv) || !isN(lv)) return NaNv;
    if (lv === 0 && gv > 0) return 100;
    if (lv === 0 && gv === 0) return 50;
    return 100 - 100 / (1 + gv / lv);
  });
}
function macd(s) {
  const e12 = ema(s, 12), e26 = ema(s, 26);
  const ml = e12.map((x, i) => x - e26[i]);
  const sg = ema(ml, 9);
  return { ml, sg, mh: ml.map((x, i) => x - sg[i]) };
}
function trueRange(h, l, c) {
  return h.map((_, i) => {
    const a = h[i] - l[i];
    if (!i) return a;
    return Math.max(a, Math.abs(h[i] - c[i - 1]), Math.abs(l[i] - c[i - 1]));
  });
}
const atr = (h, l, c, p = 14) => sma(trueRange(h, l, c), p);
function adx(h, l, c, p = 14) {
  const at = atr(h, l, c, p);
  const up = diff(h), dn = diff(l).map(x => (isN(x) ? -x : NaNv));
  const dpRaw = up.map((u, i) => (u > dn[i] && u > 0 ? u : 0));
  const dmRaw = up.map((u, i) => (dn[i] > u && dn[i] > 0 ? dn[i] : 0));
  const dp = sma(dpRaw, p), dm = sma(dmRaw, p);
  const dx = at.map((a, i) => {
    const dip = 100 * dp[i] / a, dim = 100 * dm[i] / a, sum = dip + dim;
    if (!isN(dip) || !isN(dim) || sum === 0) return NaNv;
    return 100 * Math.abs(dip - dim) / sum;
  });
  return sma(dx, p);
}
function stoch(h, l, c, k = 14, d = 3) {
  const lo = rolling(l, k, min_), hi = rolling(h, k, max_);
  const kv = c.map((x, i) => {
    const den = hi[i] - lo[i];
    if (!isN(den) || den === 0) return NaNv;
    return 100 * (x - lo[i]) / den;
  });
  return { k: kv, d: sma(kv, d) };
}
// بنفس منطق vol_ratio: نتجاهل شموع أخيرة حجمها صفر، ونأخذ الأعلى بين آخر شمعتين
function volRatio(vol, n = 20) {
  let v = vol.map(x => (isN(x) ? x : 0));
  for (let k = 0; k < 3; k++) if (v.length > n + 2 && v[v.length - 1] === 0) v = v.slice(0, -1);
  if (v.length < n + 2) return 1.0;
  const r = i => {
    const e = v.length - i, base = mean(v, e - n, e - 1);
    return base > 0 ? v[e] / base : 1.0;
  };
  return Math.max(r(1), r(2));
}
// round مثل بايثون (نصف لأقرب زوجي)
function pyRound(x, nd = 0) {
  const m = Math.pow(10, nd), y = x * m, f = Math.floor(y), d = y - f;
  const r = Math.abs(d - 0.5) < 1e-9 ? (f % 2 === 0 ? f : f + 1) : Math.round(y);
  return r / m;
}
module.exports = { ema, sma, rsi, macd, atr, adx, stoch, volRatio, pyRound, isN };

};
M["trend.js"]=function(module,exports,require){
// منطق التحليل الاتجاهي (JRF) منقول من جلال العام analyze_trend_df. الأوزان مجموعها 20.
const I = require("./indicators.js");
const { isN, pyRound } = I;

const TREND_CFG = { buy_score: 14, cond_score: 11, watch_score: 8, buy_rr: 1.2, cond_rr: 1.0, rsi_lo: 42, rsi_hi: 72, adx_min: 18, vr_min: 1.1 };

// تنظيف الشموع: [{d,o,h,l,c,v}] ترجع null لو غير صالحة
function prepare(bars) {
  if (!bars || !bars.length) return null;
  const d = bars.filter(b => [b.c, b.h, b.l].every(isN) && b.c > 0)
    .map(b => ({ d: b.d, o: b.o, h: b.h, l: b.l, c: b.c, v: isN(b.v) ? b.v : 0 }));
  return d.length ? d : null;
}
const nd = p => (p >= 10 ? 2 : p >= 1 ? 3 : 5);
const gt = (a, b) => isN(a) && isN(b) && a > b;
const val = (s, k = -1) => { const x = s[s.length + k]; return isN(x) ? x : null; };

function analyzeTrend(bars, code, name, opts = {}) {
  const d = prepare(bars);
  if (!d || d.length < 60) return null;
  const cfg = TREND_CFG, n = d.length;
  const c = d.map(b => b.c), h = d.map(b => b.h), l = d.map(b => b.l), v = d.map(b => b.v);
  const lastClose = c[n - 1], prevClose = c[n - 2];
  const price = opts.livePrice > 0 ? opts.livePrice : lastClose;

  const e20 = I.ema(c, 20), e50 = I.ema(c, 50), eLong = I.ema(c, n >= 200 ? 200 : n >= 100 ? 100 : 50);
  const rv = I.rsi(c), { ml, sg, mh } = I.macd(c);
  const adv = I.adx(h, l, c), st = I.stoch(h, l, c), av = I.atr(h, l, c);

  const rsi = val(rv), adx = val(adv), stk = val(st.k), std = val(st.d), vr = I.volRatio(v);
  const c1 = gt(price, val(e20)), c2 = gt(val(e20), val(e50)), c3 = gt(price, val(eLong));
  const c4 = gt(val(ml), val(sg)), c5 = gt(val(mh), val(mh, -2));
  const c6 = rsi !== null && cfg.rsi_lo <= rsi && rsi <= cfg.rsi_hi;
  const c7 = gt(rsi, val(rv, -2));
  const c8 = adx !== null && adx > cfg.adx_min;
  const c9 = stk !== null && std !== null && stk > 20 && stk > std;
  const c10 = vr > cfg.vr_min, c11 = gt(adx, val(adv, -2));
  const score = Math.trunc(2 * c1 + 2 * c2 + 2 * c3 + 2 * c4 + 1 * c5 + 2 * c6 + 1 * c7 + 3 * c8 + 2 * c9 + 2 * c10 + 1 * c11);

  const atr = val(av) || price * 0.02;
  const swingLow = Math.min(...l.slice(-7));
  let sl = Math.min(price - 1.0 * atr, swingLow - 0.1 * atr);
  sl = Math.max(sl, price - 2.5 * atr);
  if (sl <= 0) sl = price * 0.9;
  const resistance = Math.max(...h.slice(-21, -1));
  let t1 = (resistance - price) >= 0.75 * atr ? resistance : price + 2.0 * atr;
  t1 = Math.min(t1, price + 4.0 * atr);
  const t2 = t1 + 1.5 * atr;
  const risk = Math.max(price - sl, price * 0.001);
  const rr = pyRound((t1 - price) / risk, 2);
  const dec = nd(price), R = x => pyRound(x, dec);
  const ptp = pyRound((t1 - price) / price * 100, 2), psl = pyRound((price - sl) / price * 100, 2);

  const above20 = !!c1, e100 = val(I.ema(c, 100)), above100 = e100 !== null && price > e100;
  let trend;
  if (score >= cfg.buy_score && above20 && above100) trend = "invest";
  else if (score >= cfg.cond_score && above20) trend = "swing";
  else if (above20) trend = "spec";
  else trend = "weak";

  let verdict;
  if (score >= cfg.buy_score && rr >= cfg.buy_rr && above20) verdict = "BUY";
  else if (score >= cfg.cond_score && rr >= cfg.cond_rr && above20) verdict = "BUY_COND";
  else if (score >= cfg.watch_score) verdict = "WATCH";
  else verdict = "AVOID";
  const confidence = Math.trunc(Math.min(100, pyRound(score / 20 * 80 + Math.min(Math.max(rr, 0), 3) / 3 * 20)));

  const flags = [];
  if ((resistance - price) < 0.75 * atr && resistance > price) flags.push("near_resistance");
  if (rsi !== null && rsi > 75) flags.push("rsi_high");
  if (vr < 0.8) flags.push("low_volume");

  const dailyMove = atr > 0 ? atr : price * 0.015;
  const rawDays = Math.max(1, pyRound((t1 - price) / dailyMove));
  const factor = (adx || 0) >= 30 ? 0.8 : (adx || 0) >= 20 ? 1.0 : 1.5;
  const est = Math.max(1, pyRound(rawDays * factor));
  const etaDays = [est, est <= 3 ? est + 2 : est <= 10 ? est + 4 : est + 7];

  const e50v = val(e50), eLv = val(eLong);
  const nearRes = (resistance - price) < 0.75 * atr && resistance > price;
  return {
    asof: d[n - 1].d,
    conds: {
      t_price_gt_ema20: !!c1, t_ema20_gt_ema50: !!c2, t_price_gt_long: !!c3, t_macd_gt_signal: !!c4,
      t_macd_hist_up: !!c5, t_rsi_in_range: !!c6, t_rsi_rising: !!c7, t_adx_strong: !!c8, t_stoch_ok: !!c9,
      t_vol_ok: !!c10, t_adx_rising: !!c11, x_above_ema50: !!gt(price, e50v), x_near_resistance: !!nearRes,
      x_rsi_ge_65: rsi !== null && rsi >= 65
    },
    ctx: {
      atr_pct: price ? pyRound(atr / price * 100, 2) : null,
      dist_ema50_pct: e50v ? pyRound((price / e50v - 1) * 100, 2) : null,
      dist_long_pct: eLv ? pyRound((price / eLv - 1) * 100, 2) : null
    },
    code, name, price: R(price), score, verdict, trend, confidence,
    lb: R(price * 0.998), t1: R(t1), t2: R(t2), sl: R(sl), rr, ptp, psl,
    rsi: rsi !== null ? pyRound(rsi, 1) : null, adx: adx !== null ? pyRound(adx, 1) : 0, vr: pyRound(vr, 1),
    chg: prevClose ? pyRound((price - prevClose) / prevClose * 100, 2) : 0,
    etaDays, flags
  };
}
module.exports = { analyzeTrend, prepare, TREND_CFG };

};
M["clean.js"]=function(module,exports,require){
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

};
M["data.js"]=function(module,exports,require){
// تحويل رد Yahoo chart إلى شموع. التاريخ بتوقيت السوق (gmtoffset). الشموع بدون إغلاق (اليوم الجاري) تُتجاهل.
function parseBars(j) {
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res || !res.timestamp || !res.indicators || !res.indicators.quote) return null;
  const off = (res.meta && res.meta.gmtoffset) || 10800, q = res.indicators.quote[0], bars = [];
  res.timestamp.forEach((t, i) => {
    if (q.close[i] == null || q.high[i] == null || q.low[i] == null) return;
    bars.push({ d: new Date((t + off) * 1000).toISOString().slice(0, 10), o: q.open[i] == null ? q.close[i] : q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i] || 0 });
  });
  const m = res.meta || {};
  return { bars, price: m.regularMarketPrice || null, time: m.regularMarketTime || null };
}
module.exports = { parseBars };

};
M["perf.js"]=function(module,exports,require){
// تقييم الترشيحات لاحقاً: دخول عند سعر الإشارة (إغلاق يوم asof)، ثم أول لمسة للوقف أو الهدف.
// تحفظ: لو لمست الوقف والهدف بنفس الشمعة نحسبها وقف (الأسوأ). الفجوة ضد الصفقة تُنفّذ بسعر الافتتاح.
const TIME_STOP = 15;
function evaluatePick(p, bars) {
  const i0 = bars.findIndex(b => b.d === p.asof);
  if (i0 < 0) return { status: "nodata" };
  const entry = p.price, risk = Math.max(entry - p.sl, entry * 0.001);
  const fut = bars.slice(i0 + 1, i0 + 1 + TIME_STOP);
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
module.exports = { evaluatePick, summarize, TIME_STOP };

};
window.Engine={trend:req("trend.js"),ind:req("indicators.js"),clean:req("clean.js"),data:req("data.js"),perf:req("perf.js")};
})();
