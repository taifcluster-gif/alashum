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
// أوزان الشروط (مجموعها 20) تطابق حساب الدرجة في analyzeTrend
const COND_W = { t_price_gt_ema20: 2, t_ema20_gt_ema50: 2, t_price_gt_long: 2, t_macd_gt_signal: 2, t_macd_hist_up: 1, t_rsi_in_range: 2, t_rsi_rising: 1, t_adx_strong: 3, t_stoch_ok: 2, t_vol_ok: 2, t_adx_rising: 1 };
// قريبة من الشروط: ما وصلت لحكم "فرصة" لكن ناقصها شرط أو شرطين فقط. لا تغيّر معايير الفرص، تعرض فقط.
function nearMiss(a, cfg = TREND_CFG) {
  if (!a || a.verdict === "BUY" || a.verdict === "BUY_COND") return null;
  const fails = [], gap = cfg.buy_score - a.score;
  if (gap > 0) fails.push({ k: "score", gap });
  if (a.rr < cfg.buy_rr) fails.push({ k: "rr", have: a.rr, need: cfg.buy_rr });
  if (!a.conds.t_price_gt_ema20) fails.push({ k: "ema20" });
  const missing = Object.keys(COND_W).filter(k => !a.conds[k]).map(k => ({ k, w: COND_W[k] })).sort((x, y) => y.w - x.w);
  const near = a.score >= cfg.buy_score - 4 && a.rr >= cfg.buy_rr - 0.4 && fails.length <= 2 && fails.length > 0;
  // لو تحقق شرط واحد ناقص يكفي لسد الفجوة وباقي الشروط سليمة
  const oneAway = fails.length === 1 && fails[0].k === "score" && missing.some(m => m.w >= gap);
  return near ? { near, fails, missing, gap: Math.max(0, gap), oneAway } : null;
}
module.exports = { analyzeTrend, prepare, TREND_CFG, COND_W, nearMiss };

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
// ملخص جودة بيانات داخل اليوم لسهم: عدد الشموع، الفراغات، الجلسات، وقت أول وآخر شمعة بتوقيت السوق
function summarizeIntraday(j) {
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res || !res.timestamp || !res.indicators || !res.indicators.quote) return null;
  const off = (res.meta && res.meta.gmtoffset) || 10800, q = res.indicators.quote[0], per = {};
  let ok = 0, nul = 0, zero = 0, first = null, last = null;
  res.timestamp.forEach((t, i) => {
    if (q.close[i] == null) { nul++; return; }
    ok++; if (!q.volume[i]) zero++;
    const dt = new Date((t + off) * 1000).toISOString(), d = dt.slice(0, 10), hm = dt.slice(11, 16);
    (per[d] = per[d] || []).push(hm);
    if (first == null || t < first.t) first = { t, d, hm };
    if (last == null || t > last.t) last = { t, d, hm };
  });
  const cnt = Object.values(per).map(a => a.length).sort((a, b) => a - b), days = cnt.length, med = days ? cnt[days >> 1] : 0;
  const starts = Object.values(per).map(a => a.slice().sort()[0]).sort(), ends = Object.values(per).map(a => a.slice().sort().pop()).sort();
  return { n: ok, nullN: nul, zeroVol: zero, days, medPerDay: med, minPerDay: cnt[0] || 0, maxPerDay: cnt[days - 1] || 0, first: first && `${first.d} ${first.hm}`, last: last && `${last.d} ${last.hm}`, lastAgeMin: last ? Math.round((Date.now() / 1000 - last.t) / 60) : null, startHm: starts[days >> 1] || null, endHm: ends[days >> 1] || null };
}
module.exports = { parseBars, summarizeIntraday };

};
M["perf.js"]=function(module,exports,require){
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

};
M["session.js"]=function(module,exports,require){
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

};
M["research.js"]=function(module,exports,require){
// محرك البحث: سلاسل يومية لكل سهم (نفس منطق analyzeTrend لكل يوم) + ميزات ما قبل الانفجار + دراسة الانفجارات.
const I = require("./indicators.js");
const T = require("./trend.js");
const P = require("./perf.js");
const { isN, pyRound } = I;

function slide(a, w, isMax) {
  const n = a.length, out = new Float64Array(n), q = []; let head = 0;
  for (let i = 0; i < n; i++) {
    while (q.length > head && (isMax ? a[q[q.length - 1]] <= a[i] : a[q[q.length - 1]] >= a[i])) q.pop();
    q.push(i); if (q[head] <= i - w) head++;
    out[i] = a[q[head]];
  }
  return out;
}
const gt = (a, b) => isN(a) && isN(b) && a > b;

// نسبة الحجم عند اليوم i بنفس منطق I.volRatio على البادئة [0..i]
function volRatioAt(v, i, n = 20) {
  let len = i + 1;
  for (let k = 0; k < 3; k++) if (len > n + 2 && v[len - 1] === 0) len--;
  if (len < n + 2) return 1.0;
  const r = k => { const e = len - k; let t = 0; for (let j = e - n; j <= e - 1; j++) t += v[j]; const base = t / n; return base > 0 ? v[e] / base : 1.0; };
  return Math.max(r(1), r(2));
}

// سلسلة كل يوم من اليوم 59 فصاعداً. لكل يوم: مكوّنات الدرجة والخطة (وقف/هدف/عائد) والميزات.
function series(bars) {
  const d = T.prepare(bars);
  if (!d || d.length < 60) return null;
  const n = d.length, cl = d.map(b => b.c), hh = d.map(b => b.h), ll = d.map(b => b.l), vv = d.map(b => b.v);
  const e20 = I.ema(cl, 20), e50 = I.ema(cl, 50), e100 = I.ema(cl, 100), e200 = I.ema(cl, 200);
  const rv = I.rsi(cl), { ml, sg, mh } = I.macd(cl), adv = I.adx(hh, ll, cl), st = I.stoch(hh, ll, cl), av = I.atr(hh, ll, cl);
  const F64 = () => new Float64Array(n).fill(NaN), U8 = () => new Uint8Array(n);
  const S = { n, d: d.map(b => b.d), o: Float64Array.from(d, b => b.o), h: Float64Array.from(hh), l: Float64Array.from(ll), c: Float64Array.from(cl), v: Float64Array.from(vv),
    b1: U8(), b2: U8(), b3: U8(), b4: U8(), b5: U8(), b7: U8(), b9: U8(), b11: U8(), rsi: F64(), adx: F64(), vr: F64(), sl: F64(), t1: F64(), t2: F64(), rr: F64(), atr: F64(), rs: new Float32Array(n).fill(NaN) };
  for (let i = 59; i < n; i++) {
    const price = cl[i], eL = i + 1 >= 200 ? e200[i] : i + 1 >= 100 ? e100[i] : e50[i];
    S.b1[i] = gt(price, e20[i]); S.b2[i] = gt(e20[i], e50[i]); S.b3[i] = gt(price, eL); S.b4[i] = gt(ml[i], sg[i]); S.b5[i] = gt(mh[i], mh[i - 1]);
    S.rsi[i] = isN(rv[i]) ? rv[i] : NaN; S.b7[i] = gt(rv[i], rv[i - 1]);
    S.adx[i] = isN(adv[i]) ? adv[i] : NaN; S.b11[i] = gt(adv[i], adv[i - 1]);
    S.b9[i] = isN(st.k[i]) && isN(st.d[i]) && st.k[i] > 20 && st.k[i] > st.d[i];
    S.vr[i] = volRatioAt(vv, i);
    const a0 = av[i], at = isN(a0) && a0 !== 0 ? a0 : price * 0.02;
    let sw = Infinity; for (let j = i - 6; j <= i; j++) if (ll[j] < sw) sw = ll[j];
    let sl = Math.min(price - 1.0 * at, sw - 0.1 * at); sl = Math.max(sl, price - 2.5 * at); if (sl <= 0) sl = price * 0.9;
    let res = -Infinity; for (let j = i - 20; j <= i - 1; j++) if (hh[j] > res) res = hh[j];
    let t1 = (res - price) >= 0.75 * at ? res : price + 2.0 * at; t1 = Math.min(t1, price + 4.0 * at);
    S.sl[i] = sl; S.t1[i] = t1; S.t2[i] = t1 + 1.5 * at; S.atr[i] = at;
    S.rr[i] = pyRound((t1 - price) / Math.max(price - sl, price * 0.001), 2);
  }
  // ميزات ما قبل الانفجار (سببية: تعتمد على بيانات حتى اليوم i فقط)
  const f = S.f = {}; for (const k of ["cmp", "rng15", "vdry", "vtoday", "dist52", "ret10", "ret60", "brk20"]) f[k] = new Float32Array(n).fill(NaN);
  const hi15 = slide(S.h, 15, true), lo15 = slide(S.l, 15, false), hi20 = slide(S.h, 20, true), hi252 = slide(S.h, 252, true);
  const pv = new Float64Array(n + 1), pa = new Float64Array(n + 1), pc = new Int32Array(n + 1);
  for (let i = 0; i < n; i++) { pv[i + 1] = pv[i] + S.v[i]; const ap = isN(av[i]) ? av[i] / S.c[i] : NaN; pa[i + 1] = pa[i] + (isN(ap) ? ap : 0); pc[i + 1] = pc[i] + (isN(ap) ? 1 : 0); }
  for (let i = 0; i < n; i++) {
    if (i >= 99) { const cnt = pc[i + 1] - pc[i - 99]; if (cnt >= 60 && isN(av[i])) f.cmp[i] = (av[i] / S.c[i]) / ((pa[i + 1] - pa[i - 99]) / cnt); }
    if (i >= 14) f.rng15[i] = (hi15[i] - lo15[i]) / S.c[i];
    if (i >= 49) { const m50 = (pv[i + 1] - pv[i - 49]) / 50; if (m50 > 0) f.vdry[i] = ((pv[i + 1] - pv[i - 4]) / 5) / m50; }
    if (i >= 20) { const m20 = (pv[i] - pv[i - 20]) / 20; if (m20 > 0) f.vtoday[i] = S.v[i] / m20; f.brk20[i] = S.c[i] > hi20[i - 1] ? 1 : 0; }
    f.dist52[i] = S.c[i] / hi252[i] - 1;
    if (i >= 10) f.ret10[i] = S.c[i] / S.c[i - 10] - 1;
    if (i >= 60) f.ret60[i] = S.c[i] / S.c[i - 60] - 1;
  }
  return S;
}

// الدرجة والحكم عند اليوم i بإعدادات cfg (لاختبار حساسية الشروط)
function scoreAt(S, i, cfg = T.TREND_CFG) {
  const rsi = S.rsi[i], adx = S.adx[i];
  const c6 = isN(rsi) && cfg.rsi_lo <= rsi && rsi <= cfg.rsi_hi, c8 = isN(adx) && adx > cfg.adx_min, c10 = S.vr[i] > cfg.vr_min;
  return Math.trunc(2 * S.b1[i] + 2 * S.b2[i] + 2 * S.b3[i] + 2 * S.b4[i] + 1 * S.b5[i] + 2 * c6 + 1 * S.b7[i] + 3 * c8 + 2 * S.b9[i] + 2 * c10 + 1 * S.b11[i]);
}
function verdictAt(S, i, cfg = T.TREND_CFG) {
  const score = scoreAt(S, i, cfg), rr = S.rr[i], above20 = !!S.b1[i];
  if (score >= cfg.buy_score && rr >= cfg.buy_rr && above20) return "BUY";
  if (score >= cfg.cond_score && rr >= cfg.cond_rr && above20) return "BUY_COND";
  if (score >= cfg.watch_score) return "WATCH";
  return "AVOID";
}

// القوة النسبية: ترتيب عائد 60 يوماً بين الأسهم في نفس التاريخ (0 إلى 1)
function addRelativeStrength(SS) {
  const by = new Map();
  for (const x of SS) for (let i = 60; i < x.S.n; i++) { const r = x.S.f.ret60[i]; if (isN(r)) { let a = by.get(x.S.d[i]); if (!a) by.set(x.S.d[i], a = []); a.push(r); } }
  for (const a of by.values()) a.sort((p, q) => p - q);
  for (const x of SS) for (let i = 60; i < x.S.n; i++) {
    const r = x.S.f.ret60[i], a = by.get(x.S.d[i]);
    if (!isN(r) || !a || a.length < 30) continue;
    let lo = 0, hi = a.length; while (lo < hi) { const m = (lo + hi) >> 1; if (a[m] < r) lo = m + 1; else hi = m; }
    x.S.rs[i] = lo / (a.length - 1);
  }
}

// تسمية الأيام: 1 لو أعلى سعر خلال H شمعة قادمة ≥ +thr من إغلاق اليوم. NaN لو ما اكتملت النافذة.
function labelEvents(S, H, thr) {
  const out = new Float32Array(S.n).fill(NaN);
  for (let i = 0; i + H < S.n; i++) { let m = -Infinity; for (let j = i + 1; j <= i + H; j++) if (S.h[j] > m) m = S.h[j]; out[i] = (m / S.c[i] - 1) >= thr ? 1 : 0; }
  return out;
}
// مجموعات أيام متتالية موسومة بـ 1 = انفجار واحد. ترجع [[بداية، نهاية]]
function clusters(lab, from) {
  const out = []; let s = -1;
  for (let i = from; i < lab.length; i++) {
    const on = lab[i] === 1;
    if (on && s < 0) s = i; else if (!on && s >= 0) { out.push([s, i - 1]); s = -1; }
  }
  if (s >= 0) out.push([s, lab.length - 1]);
  return out;
}

const bucketizer = (edges, labels) => v => { if (!isN(v)) return null; let k = 0; while (k < edges.length && v >= edges[k]) k++; return labels[k]; };
const FEATURES = [
  { k: "cmp", t: "ضغط التذبذب (ATR اليوم ÷ متوسطه 100 يوم)", b: bucketizer([0.7, 0.9, 1.1, 1.4], ["أقل من 0.7 (ضغط شديد)", "0.7–0.9", "0.9–1.1", "1.1–1.4", "فوق 1.4 (تذبذب عالٍ)"]) },
  { k: "rng15", t: "مدى آخر 15 يوماً (أعلى − أدنى ÷ الإغلاق)", b: bucketizer([0.06, 0.09, 0.13, 0.20], ["أقل من 6% (ضيق جداً)", "6–9%", "9–13%", "13–20%", "فوق 20%"]) },
  { k: "vdry", t: "جفاف الحجم (متوسط 5 أيام ÷ متوسط 50)", b: bucketizer([0.6, 0.8, 1.0, 1.3], ["أقل من 0.6 (جاف)", "0.6–0.8", "0.8–1.0", "1.0–1.3", "فوق 1.3 (نشاط)"]) },
  { k: "vtoday", t: "حجم اليوم ÷ متوسط 20 يوماً", b: bucketizer([0.7, 1.2, 2, 3], ["أقل من 0.7×", "0.7–1.2×", "1.2–2×", "2–3×", "فوق 3×"]) },
  { k: "dist52", t: "البعد عن قمة 52 أسبوعاً", b: bucketizer([-0.30, -0.15, -0.08, -0.03], ["أبعد من −30%", "−30 إلى −15%", "−15 إلى −8%", "−8 إلى −3%", "قرب القمة (فوق −3%)"]) },
  { k: "rs", t: "القوة النسبية (ترتيب عائد 60 يوماً بين الأسهم)", b: bucketizer([0.25, 0.5, 0.75, 0.9], ["أضعف 25%", "25–50%", "50–75%", "75–90%", "أقوى 10%"]) },
  { k: "ret10", t: "العائد في آخر 10 أيام (هل ركب الموجة قبلي؟)", b: bucketizer([-0.08, -0.02, 0.03, 0.10], ["نزل فوق 8%", "−8 إلى −2%", "−2 إلى +3%", "+3 إلى +10%", "صعد فوق 10%"]) },
  { k: "brk20", t: "اختراق أعلى 20 يوماً عند الإغلاق", b: v => (isN(v) ? (v ? "اخترق" : "ما اخترق") : null) }
];
const fv = (S, k, i) => (k === "rs" ? S.rs[i] : S.f[k][i]);

// قواعد الاستراتيجيات (تُقيّم من بيانات حتى اليوم i فقط)
function setups() {
  const f = (S, k, i) => S.f[k][i];
  return [
    { name: "قاعدة ضيقة قرب القمة (حجم جاف، بدون اختراق)", fn: (S, i) => f(S, "dist52", i) >= -0.10 && f(S, "rng15", i) <= 0.12 && f(S, "vdry", i) <= 0.85 },
    { name: "اختراق أعلى 20 يوماً بحجم ضعفين", fn: (S, i) => f(S, "brk20", i) === 1 && f(S, "vtoday", i) >= 2 },
    { name: "قائد قوة نسبية ينضغط قرب القمة", fn: (S, i) => S.rs[i] >= 0.8 && f(S, "dist52", i) >= -0.10 && f(S, "cmp", i) <= 1 },
    { name: "اختراق خارج قاعدة ضيقة (أمس ضيق، اليوم اختراق بحجم 1.5×)", fn: (S, i) => i > 0 && f(S, "rng15", i - 1) <= 0.12 && f(S, "dist52", i - 1) >= -0.10 && f(S, "brk20", i) === 1 && f(S, "vtoday", i) >= 1.5 }
  ];
}
function currentRules() {
  const B = T.TREND_CFG;
  return [["BUY", "الحالي: فرصة"], ["BUY_COND", "الحالي: فرصة مشروطة"], ["WATCH", "الحالي: مراقبة"]].map(([v, name]) => ({ name, fn: (S, i) => verdictAt(S, i, B) === v }));
}
function variants() {
  const B = T.TREND_CFG, out = [{ name: "الحالي (درجة 14، عائد 1.2، ADX 18، حجم 1.1، RSI حتى 72)", cfg: B }];
  const add = (label, o) => out.push({ name: label, cfg: Object.assign({}, B, o) });
  [11, 12, 13, 15, 16].forEach(x => add(`الدرجة المطلوبة ${x}`, { buy_score: x }));
  [0.8, 1.0, 1.5].forEach(x => add(`العائد/المخاطرة ${x}`, { buy_rr: x }));
  [15, 22, 25].forEach(x => add(`ADX أعلى من ${x}`, { adx_min: x }));
  [0.8, 1.0, 1.5, 2.0].forEach(x => add(`الحجم فوق ${x}× المتوسط`, { vr_min: x }));
  [70, 75, 80].forEach(x => add(`RSI حتى ${x}`, { rsi_hi: x }));
  add("مخفف: درجة 12 + عائد 1.0", { buy_score: 12, buy_rr: 1.0 });
  return out.map(v => ({ name: v.name, fn: (S, i) => verdictAt(S, i, v.cfg) === "BUY" }));
}

function allRules() {
  const tag = (g, a) => a.map(r => Object.assign({ group: g }, r));
  return [].concat(
    tag("[3] القواعد الحالية في التطبيق", currentRules()),
    tag("[4] استراتيجيات ما قبل الانفجار (تجريبية، نفس خطة الوقف والهدف)", setups()),
    tag("[5] مرجع: دخول أي سهم أي يوم (بنفس الخطة)", [{ name: "كل الأيام (كل 5 أيام لكل سهم)", fn: () => true }]),
    tag("[6] حساسية الشروط الحالية (تغيير شرط واحد كل مرة، حكم فرصة)", variants()));
}
const median = a => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

// SS: [{s, n, S}] بعد addRelativeStrength. rules: [{name, fn}]
function runStudy(SS, rules, opts = {}) {
  const H = opts.H || 10, thr = opts.thr == null ? 0.12 : opts.thr, warm = opts.warm || 130, cool = opts.cool || 5;
  const dates = new Set(); let N = 0, POS = 0, nCl = 0;
  const labs = SS.map(x => labelEvents(x.S, H, thr));
  SS.forEach((x, k) => { for (let i = warm; i + H < x.S.n; i++) dates.add(x.S.d[i]); });
  const sorted = [...dates].sort(), cut = sorted[sorted.length >> 1];
  const feat = FEATURES.map(() => new Map()), startVals = FEATURES.map(() => []), baseVals = FEATURES.map(() => []);
  const R = rules.map(r => ({ name: r.name, group: r.group, n: 0, pos: 0, n1: 0, p1: 0, n2: 0, p2: 0, cl: 0, tr: { n: 0, t1: 0, stop: 0, exp: 0, sumR: 0 } }));
  SS.forEach((x, k) => {
    const S = x.S, lab = labs[k], last = S.n - 1 - H;
    if (last < warm) return;
    const cls = clusters(lab.subarray(0, last + 1), warm); nCl += cls.length;
    for (let i = warm; i <= last; i++) {
      N++; if (lab[i] === 1) POS++;
      FEATURES.forEach((F, q) => { const b = F.b(fv(S, F.k, i)); if (b == null) return; let e = feat[q].get(b); if (!e) feat[q].set(b, e = [0, 0]); e[0]++; if (lab[i] === 1) e[1]++; });
      if (i % 5 === 0) FEATURES.forEach((F, q) => { const v = fv(S, F.k, i); if (isN(v)) baseVals[q].push(v); });
    }
    cls.forEach(([s]) => FEATURES.forEach((F, q) => { const v = fv(S, F.k, s); if (isN(v)) startVals[q].push(v); }));
    rules.forEach((r, ri) => {
      const o = R[ri], flag = new Uint8Array(S.n); let lastAcc = -1e9;
      for (let i = warm; i <= last; i++) {
        if (!r.fn(S, i)) continue;
        flag[i] = 1;
        if (i - lastAcc < cool) continue;
        lastAcc = i;
        const p = lab[i] === 1 ? 1 : 0; o.n++; o.pos += p;
        if (S.d[i] <= cut) { o.n1++; o.p1 += p; } else { o.n2++; o.p2 += p; }
        if (i + P.TIME_STOP < S.n) {
          const fut = []; for (let j = i + 1; j <= i + P.TIME_STOP; j++) fut.push({ o: S.o[j], h: S.h[j], l: S.l[j], c: S.c[j] });
          const e = P.evalFuture(S.c[i], S.sl[i], S.t1[i], fut);
          if (e.status !== "open") { o.tr.n++; o.tr.sumR += e.r; if (e.status === "t1") o.tr.t1++; else if (e.status === "stop") o.tr.stop++; else o.tr.exp++; }
        }
      }
      cls.forEach(([s, e]) => { for (let i = s; i <= e; i++) if (flag[i]) { o.cl++; break; } });
    });
  });
  const base = N ? POS / N : NaN;
  return {
    H, thr, warm, cool, cut, N, POS, base, clusters: nCl, stocks: SS.length, from: sorted[0], to: sorted[sorted.length - 1],
    feat: FEATURES.map((F, q) => ({ k: F.k, t: F.t, rows: F.b === undefined ? [] : [...feat[q].entries()].map(([b, [n, p]]) => ({ b, n, p, prob: n ? p / n : NaN, lift: n && base ? (p / n) / base : NaN })) })),
    profile: FEATURES.map((F, q) => ({ k: F.k, t: F.t, atStart: median(startVals[q]), baseline: median(baseVals[q]) })),
    rules: R.map(o => ({ name: o.name, group: o.group, n: o.n, prec: o.n ? o.pos / o.n : NaN, lift: o.n && base ? (o.pos / o.n) / base : NaN, p1: o.n1 ? o.p1 / o.n1 : NaN, n1: o.n1, p2: o.n2 ? o.p2 / o.n2 : NaN, n2: o.n2, recall: nCl ? o.cl / nCl : NaN, cl: o.cl,
      tr: { n: o.tr.n, t1: o.tr.n ? o.tr.t1 / o.tr.n : NaN, stop: o.tr.n ? o.tr.stop / o.tr.n : NaN, exp: o.tr.n ? o.tr.exp / o.tr.n : NaN, avgR: o.tr.n ? o.tr.sumR / o.tr.n : NaN } }))
  };
}

const pc = (x, d = 1) => (isN(x) ? (x * 100).toFixed(d) + "%" : "-");
const nf = x => Number(x).toLocaleString("en-US");
const pf = (x, d = 2) => (isN(x) ? x.toFixed(d) : "-");
function formatReport(st) {
  const L = [];
  L.push("تقرير بحث الأسهم (تاسي)");
  L.push(`الأسهم: ${st.stocks} | أيام التحليل: ${nf(st.N)} | الفترة: ${st.from} إلى ${st.to}`);
  L.push(`تعريف الانفجار: أعلى سعر خلال ${st.H} أيام تداول بعد إغلاق اليوم لا يقل عن +${(st.thr * 100).toFixed(0)}%`);
  L.push(`نسبة الأيام اللي بعدها انفجار (المرجع): ${pc(st.base)} | عدد الانفجارات المنفصلة: ${nf(st.clusters)}`);
  L.push("");
  L.push("[1] شكل السهم قبل الانفجار (الوسيط) مقابل أي يوم عادي");
  st.profile.forEach(p => L.push(`- ${p.t}: عند بداية الانفجار ${pf(p.atStart, 3)} | أي يوم ${pf(p.baseline, 3)}`));
  L.push("");
  L.push("[2] احتمال الانفجار لكل فئة (الرفع = الاحتمال ÷ المرجع، * = عينة أقل من 300 يوم)");
  st.feat.forEach(f => { L.push(f.t); f.rows.forEach(r => L.push(`   ${r.b}: ${nf(r.n)} يوم | ${pc(r.prob)} | رفع ${pf(r.lift)}${r.n < 300 ? " *" : ""}`)); });
  let g = null;
  st.rules.forEach(r => {
    if (r.group !== g) { g = r.group; L.push(""); L.push(g); }
    L.push(`${r.name}`);
    L.push(`   إشارات ${nf(r.n)}${r.n < 30 ? " (عينة صغيرة)" : ""} | أصابت الانفجار ${pc(r.prec)} (رفع ${pf(r.lift)}) | النصف الأول ${pc(r.p1)} (${r.n1}) والثاني ${pc(r.p2)} (${r.n2})`);
    L.push(`   التقاط الانفجارات المنفصلة: ${pc(r.recall)} (${nf(r.cl)} من ${nf(st.clusters)})`);
    L.push(`   تنفيذ الخطة (${r.tr.n} صفقة مغلقة): هدف ${pc(r.tr.t1, 0)} | وقف ${pc(r.tr.stop, 0)} | انتهت ${pc(r.tr.exp, 0)} | متوسط R ${pf(r.tr.avgR)}`);
  });
  L.push("");
  L.push("تنبيهات: الأيام المتجاورة مترابطة فالدلالة أضعف مما تبدو. القائمة أسهم اليوم فقط (الأسهم اللي اختفت غير موجودة، وهذا يرفع النتائج قليلاً). الدخول المفترض عند إغلاق الإشارة وقد لا يتحقق فعلياً بعد فجوة صعود. لا تختار القاعدة الأفضل رقماً فقط، انظر إن كان النصفان متقاربين.");
  return L.join("\n");
}

// فحص أمثلة: وصف الأيام قبل تاريخ معين لسهم
function describeDays(S, date, before = 7, after = 3, cfg = T.TREND_CFG) {
  let k = S.d.indexOf(date); if (k < 0) { k = S.d.findIndex(d => d >= date); if (k < 0) return null; }
  const rows = [], rl = setups(), cur = currentRules();
  for (let i = Math.max(59, k - before); i <= Math.min(S.n - 1, k + after); i++) {
    let mx = -Infinity; for (let j = i + 1; j <= Math.min(S.n - 1, i + 10); j++) if (S.h[j] > mx) mx = S.h[j];
    rows.push({ d: S.d[i], c: S.c[i], verdict: verdictAt(S, i, cfg), score: scoreAt(S, i, cfg), rr: S.rr[i], cmp: S.f.cmp[i], rng15: S.f.rng15[i], vdry: S.f.vdry[i], vtoday: S.f.vtoday[i], dist52: S.f.dist52[i], rs: S.rs[i], brk20: S.f.brk20[i],
      fwd10: isFinite(mx) ? mx / S.c[i] - 1 : NaN, setups: rl.filter(r => r.fn(S, i)).map(r => r.name) });
  }
  return { date: S.d[k], rows };
}

module.exports = { series, scoreAt, verdictAt, volRatioAt, addRelativeStrength, labelEvents, clusters, runStudy, setups, currentRules, variants, allRules, formatReport, describeDays, FEATURES };

};
window.Engine={trend:req("trend.js"),ind:req("indicators.js"),clean:req("clean.js"),data:req("data.js"),perf:req("perf.js"),session:req("session.js"),research:req("research.js")};
})();
