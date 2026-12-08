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
