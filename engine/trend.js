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
