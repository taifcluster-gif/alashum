(function () {
"use strict";
const E = window.Engine, $ = id => document.getElementById(id), sleep = ms => new Promise(r => setTimeout(r, ms));
const LS = k => { try { return JSON.parse(localStorage.getItem("as_" + k)); } catch (e) { return null; } };
const set = LS("settings") || {}; $("px").value = set.proxy || "";
const proxy = () => { const v = $("px").value.trim().replace(/\/$/, ""); return /^https:\/\//.test(v) ? v : null; };
$("px").addEventListener("change", () => { try { const s = LS("settings") || {}; s.proxy = $("px").value.trim(); localStorage.setItem("as_settings", JSON.stringify(s)); } catch (e) {} });
const show = (id, txt, copy) => { const o = $(id); o.style.display = "block"; o.textContent = txt; if (copy) $(copy).style.display = "flex"; };
const copyBtn = (btn, src) => $(btn).addEventListener("click", async () => { const t = $(src).textContent; try { await navigator.clipboard.writeText(t); $(btn).textContent = "تم النسخ"; } catch (e) { const r = document.createRange(); r.selectNodeContents($(src)); const s = getSelection(); s.removeAllRanges(); s.addRange(r); $(btn).textContent = "حدد النص وانسخه يدوياً"; } });
copyBtn("c-intra", "o-intra"); copyBtn("c-study", "o-study"); copyBtn("c-cases", "o-cases");
async function getJson(sym, q, tries = 4) {
  for (let a = 0; a < tries; a++) {
    try {
      const r = await fetch(`${proxy()}/chart/${encodeURIComponent(sym)}?${q}`);
      if (r.ok) return { ok: true, j: await r.json() };
      if (r.status === 404 || (r.status < 500 && r.status !== 429)) return { ok: false, st: r.status };
    } catch (e) { /* شبكة */ }
    if (a < tries - 1) await sleep(1000 * Math.pow(2, a));
  }
  return { ok: false, st: "فشل" };
}
const needProxy = m => { if (proxy()) return false; $(m).textContent = "اكتب رابط الوسيط أولاً."; return true; };

// ───── 1) بيانات داخل اليوم ─────
$("b-intra").addEventListener("click", async () => {
  if (!proxy()) { $("pxm").textContent = "اكتب رابط الوسيط أولاً."; return; }
  $("pxm").textContent = ""; const b = $("b-intra"); b.disabled = true;
  const syms = ["2222.SR", "1120.SR", "2010.SR", "7010.SR", "1211.SR"], tests = [["1m", "5d", "دقيقة"], ["5m", "1mo", "5 دقايق"], ["15m", "1mo", "15 دقيقة"], ["1h", "1y", "ساعة"], ["1h", "2y", "ساعة (سنتين)"]];
  const out = ["اختبار بيانات داخل اليوم (Yahoo عبر الوسيط)", "الوقت الآن: " + new Date().toISOString().slice(0, 16).replace("T", " ") + " UTC", ""]; let k = 0;
  for (const [iv, rg, lab] of tests) {
    out.push(`── ${lab}: interval=${iv} range=${rg}`);
    for (const s of syms) {
      const r = await getJson(s, `range=${rg}&interval=${iv}`, 2), sm = r.ok && E.data.summarizeIntraday(r.j);
      out.push(sm ? `${s.replace(".SR", "")}: ${sm.n} شمعة، فارغة ${sm.nullN}، حجم صفر ${sm.zeroVol}، أيام ${sm.days}، وسيط الشموع باليوم ${sm.medPerDay} (من ${sm.minPerDay} إلى ${sm.maxPerDay})، الجلسة ${sm.startHm}–${sm.endHm}، من ${sm.first} إلى ${sm.last} (عمر آخر شمعة ${sm.lastAgeMin} دقيقة)` : `${s.replace(".SR", "")}: ما رجعت بيانات (${r.ok ? "رد فارغ" : "خطأ " + r.st})`);
      k++; $("g-intra").style.width = Math.round(k / (tests.length * syms.length) * 100) + "%"; await sleep(300);
    }
  }
  out.push("", "ملاحظة: عمر آخر شمعة يعكس تأخير Yahoo. لو الجلسة تنتهي قبل 15:00 أو الشموع ناقصة نعرف حدود المصدر.");
  show("o-intra", out.join("\n"), "c-intra"); b.disabled = false;
});

// ───── 2) دراسة الانفجارات ─────
let SS = null, lastReport = "";
function setProg(p, m) { $("g-study").style.width = p + "%"; $("m-study").textContent = m || ""; }
async function load() {
  const list = await (await fetch("saudi.json")).json(), scan = LS("scan");
  let pool = list.filter(x => E.clean.group(x.s.replace(".SR", ""), x.n, x.g) === "main");
  if (scan && scan.items) { const ok = new Set(scan.items.filter(i => i.grp === "main" && i.guard && i.guard.ok).map(i => i.s)); if (ok.size >= 20) pool = pool.filter(x => ok.has(x.s)); }
  const raw = {}; let done = 0, fail = 0; const now = new Date();
  for (let i = 0; i < pool.length; i += 6) {
    await Promise.all(pool.slice(i, i + 6).map(async x => {
      const r = await getJson(x.s, "range=5y&interval=1d"), p = r.ok && E.data.parseBars(r.j);
      if (p && p.bars.length) raw[x.s] = E.session.dropPartial(p.bars, now).bars; else fail++;
      done++;
    }));
    setProg(Math.round(done / pool.length * 60), `تحميل ${done} من ${pool.length}`); await sleep(400);
  }
  const dead = E.clean.findDeadDays(raw), out = [];
  let k = 0;
  for (const x of pool) {
    const rb = raw[x.s]; if (!rb) continue;
    const bars = E.clean.cleanBars(rb, dead), S = bars.length >= 250 ? E.research.series(bars) : null;
    if (S) out.push({ s: x.s, n: x.n, S });
    if (++k % 10 === 0) { setProg(60 + Math.round(k / pool.length * 30), "تجهيز المؤشرات..."); await sleep(0); }
  }
  E.research.addRelativeStrength(out);
  return { out, fail, total: pool.length };
}
async function study() {
  const b = $("b-study"); b.disabled = true;
  try {
    if (!SS) { const l = await load(); SS = l.out; $("m-study").textContent = `تم تحميل ${SS.length} سهماً (فشل ${l.fail}).`; }
    setProg(92, "حساب الدراسة..."); await sleep(30);
    const st = E.research.runStudy(SS, E.research.allRules(), { H: Number($("hz").value), thr: Number($("thr").value) });
    lastReport = E.research.formatReport(st); show("o-study", lastReport, "c-study"); setProg(100, `انتهت الدراسة. ${SS.length} سهماً.`); b.textContent = "أعد الحساب بالإعدادات الحالية";
  } catch (e) { setProg(0, "تعذر الإكمال: " + e.message); }
  b.disabled = false;
}
$("b-study").addEventListener("click", () => { if (!SS && needProxy("m-study")) return; study(); });

// ───── 3) فحص أمثلة ─────
$("b-cases").addEventListener("click", () => {
  if (!SS) { show("o-cases", "شغّل الدراسة (الخطوة 2) أولاً عشان تتحمل البيانات.", null); return; }
  const f = (x, d = 2) => (x == null || Number.isNaN(x) ? "-" : x.toFixed(d)), out = [];
  const lines = $("cases").value.split(/\n/).map(s => s.trim()).filter(Boolean);
  if (!lines.length) { show("o-cases", "اكتب مثالاً واحداً على الأقل.", null); return; }
  for (const ln of lines) {
    const m = ln.match(/^(\d{4})\s+(\d{4}-\d{2}-\d{2})$/); if (!m) { out.push(`${ln}: صيغة غير صحيحة`, ""); continue; }
    const x = SS.find(y => y.s === m[1] + ".SR"); if (!x) { out.push(`${m[1]}: السهم غير موجود في العينة (سيولة أقل من الحد أو بيانات ناقصة)`, ""); continue; }
    const r = E.research.describeDays(x.S, m[2]); if (!r) { out.push(`${m[1]}: التاريخ بعد آخر بيانات`, ""); continue; }
    out.push(`${m[1]} ${x.n} | تاريخ الإدخال ${m[2]} (أقرب يوم تداول ${r.date})`);
    r.rows.forEach(w => out.push(`${w.d}${w.d === r.date ? " <==" : ""} | إغلاق ${f(w.c)} | ${w.verdict} درجة ${w.score} عائد ${f(w.rr)} | ضغط ${f(w.cmp)} مدى15 ${f(w.rng15 * 100, 1)}% جفاف ${f(w.vdry)} حجم اليوم ${f(w.vtoday)}× بُعد القمة ${f(w.dist52 * 100, 1)}% قوة ${f(w.rs * 100, 0)}% اختراق ${w.brk20 ? "نعم" : "لا"} | بعدها 10 أيام: ${f(w.fwd10 * 100, 1)}%${w.setups.length ? " | استراتيجيات: " + w.setups.join("، ") : ""}`));
    out.push("");
  }
  show("o-cases", out.join("\n"), "c-cases");
});
})();
