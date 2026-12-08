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
