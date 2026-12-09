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
