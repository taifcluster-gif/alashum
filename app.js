const TICKERS = {"2222.SR":"أرامكو","1120.SR":"الراجحي","1180.SR":"الأهلي","7010.SR":"إس تي سي","2010.SR":"سابك","1211.SR":"معادن","2280.SR":"المراعي","4002.SR":"المواساة","4013.SR":"سليمان الحبيب","4190.SR":"جرير","1150.SR":"الإنماء","2082.SR":"أكوا","5110.SR":"كهرباء السعودية","4300.SR":"دار الأركان","2020.SR":"سافكو","4001.SR":"أسواق العثيم","7203.SR":"علم","2381.SR":"الحفر العربية","4061.SR":"أنعام","3030.SR":"أسمنت السعودية"};

function analyzeDaily(j, nowMs) {
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res || !res.timestamp) return { status: "لا توجد بيانات" };
  const off = (res.meta && res.meta.gmtoffset) || 10800;
  const q = res.indicators.quote[0];
  const bars = [];
  res.timestamp.forEach((t, i) => {
    if (q.close[i] == null) return;
    const d = new Date((t + off) * 1000).toISOString().slice(0, 10);
    bars.push({ d, o: q.open[i], h: q.high[i], l: q.low[i], c: q.close[i], v: q.volume[i] || 0 });
  });
  if (!bars.length) return { status: "لا توجد بيانات" };
  const have = new Set(bars.map(b => b.d));
  let missing = 0;
  for (let t = Date.parse(bars[0].d); t <= Date.parse(bars[bars.length - 1].d); t += 864e5) {
    const wd = new Date(t).getUTCDay();            // الأحد=0 .. الخميس=4
    if (wd <= 4 && !have.has(new Date(t).toISOString().slice(0, 10))) missing++;
  }
  let jumps = 0, ohlc = 0, zero = 0; const zdates = [];
  bars.forEach((b, i) => {
    if (i && Math.abs(b.c / bars[i - 1].c - 1) > 0.15) jumps++;
    if (b.h < b.l || b.c > b.h * 1.001 || b.c < b.l * 0.999) ohlc++;
    if (b.v === 0) { zero++; zdates.push(b.d); }
  });
  const last30 = bars.slice(-30);
  const val = last30.reduce((s, b) => s + b.c * b.v, 0) / last30.length / 1e6;
  const stale = Math.floor((nowMs - Date.parse(bars[bars.length - 1].d)) / 864e5);
  return { status: "ok", bars: bars.length, last: bars[bars.length - 1].d, stale, missing, zero, zdates, jumps, ohlc, val: Math.round(val * 10) / 10 };
}
function analyzeIntraday(j, nowMs) {
  const res = j && j.chart && j.chart.result && j.chart.result[0];
  if (!res || !res.timestamp) return null;
  const q = res.indicators.quote[0];
  let k = res.timestamp.length - 1;
  while (k >= 0 && q.close[k] == null) k--;
  if (k < 0) return null;
  return Math.round((nowMs - res.timestamp[k] * 1000) / 60000);
}
if (typeof module !== "undefined") module.exports = { analyzeDaily, analyzeIntraday };

async function getJson(proxy, sym, range, interval) {
  const r = await fetch(`${proxy.replace(/\/$/, "")}/chart/${encodeURIComponent(sym)}?range=${range}&interval=${interval}`);
  if (!r.ok) throw new Error("HTTP " + r.status);
  return r.json();
}
function esc(s) { return String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c])); }

if (typeof document !== "undefined" && document.body.dataset.page === "check") {
  const $ = id => document.getElementById(id);
  const proxyEl = $("proxy");
  try { proxyEl.value = localStorage.getItem("proxy") || ""; } catch (e) {}
  let report = "";
  $("run").addEventListener("click", async () => {
    const proxy = proxyEl.value.trim();
    if (!/^https:\/\//.test(proxy)) { $("msg").textContent = "اكتب رابط الوسيط أولاً (يبدأ بـ https)."; return; }
    try { localStorage.setItem("proxy", proxy); } catch (e) {}
    $("run").disabled = true; $("msg").textContent = "جاري الفحص..."; $("rows").innerHTML = ""; $("sum").hidden = true;
    const out = [], now = Date.now();
    const syms = Object.keys(TICKERS); let done = 0;
    async function one(sym) {
      const r = { sym, name: TICKERS[sym] };
      try { Object.assign(r, analyzeDaily(await getJson(proxy, sym, "1y", "1d"), now)); } catch (e) { r.status = "خطأ: " + e.message; }
      try { r.age = analyzeIntraday(await getJson(proxy, sym, "5d", "5m"), now); } catch (e) { r.age = null; }
      out.push(r); done++; $("msg").textContent = `جاري الفحص... ${done} من ${syms.length}`;
      const bad = r.status !== "ok" || r.ohlc || r.zero > 5 || r.jumps;
      $("rows").insertAdjacentHTML("beforeend", `<tr class="${bad ? "bad" : ""}"><td>${esc(r.name)}<br><small dir="ltr">${r.sym}</small></td><td dir="ltr">${r.bars ?? "-"}</td><td dir="ltr">${r.missing ?? "-"}</td><td dir="ltr">${r.zero ?? "-"}</td><td dir="ltr">${r.val ?? "-"}</td><td dir="ltr">${r.age ?? "-"}</td></tr>`);
    }
    const queue = syms.slice();
    await Promise.all([0, 1, 2, 3].map(async () => { while (queue.length) await one(queue.shift()); }));
    const ok = out.filter(r => r.status === "ok");
    const ages = ok.map(r => r.age).filter(a => a != null);
    const lines = [`نجح ${ok.length} من ${out.length} سهماً`];
    if (ok.length) {
      lines.push(`متوسط الأيام الناقصة: ${(ok.reduce((s, r) => s + r.missing, 0) / ok.length).toFixed(1)} (المتوقع 10 إلى 14 مع الإجازات)`);
      lines.push(`أسهم فيها أيام حجم صفر: ${ok.filter(r => r.zero).length}`);
      lines.push(`أسهم فيها قفزة فوق 15%: ${ok.filter(r => r.jumps).map(r => r.sym).join(" ") || "لا يوجد"}`);
      lines.push(`أسهم فيها أخطاء أسعار: ${ok.filter(r => r.ohlc).length}`);
      lines.push(ages.length ? `عمر آخر شمعة 5 دقائق: من ${Math.min(...ages)} إلى ${Math.max(...ages)} دقيقة` : "ما توفرت شموع 5 دقائق");
    }
    report = lines.join("\n") + "\n\n" + out.map(r => `${r.sym} ${r.name} | شموع ${r.bars} | ناقص ${r.missing} | حجم صفر ${r.zero} | قفزات ${r.jumps} | أخطاء ${r.ohlc} | سيولة ${r.val}م | عمر5د ${r.age} | ${r.status}`).join("\n");
    $("sumtxt").textContent = lines.join("\n"); $("sum").hidden = false;
    $("msg").textContent = "انتهى الفحص."; $("run").disabled = false;
  });
  $("copy").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(report); $("copy").textContent = "تم النسخ"; } catch (e) { $("copy").textContent = "ما اننسخ، حدد النص يدوياً"; }
  });
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
}
