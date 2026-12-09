const assert = require("assert");
const T = require("../engine/trend.js"), R = require("../engine/research.js"), P = require("../engine/perf.js");
// مولد عشوائي ثابت
let seed = 12345; const rnd = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
function gen(n, start = "2024-01-01", pump = null) {
  const bars = []; let c = 20, d = Date.parse(start);
  for (let i = 0; i < n; i++) {
    const o = c, mv = (rnd() - 0.48) * 0.04 + (pump && i >= pump[0] && i < pump[1] ? 0.03 : 0); c = Math.max(1, c * (1 + mv));
    const h = Math.max(o, c) * (1 + rnd() * 0.012), l = Math.min(o, c) * (1 - rnd() * 0.012), v = Math.round(1e6 * (0.5 + rnd()) * (i % 37 === 0 ? 3 : 1));
    bars.push({ d: new Date(d + i * 864e5).toISOString().slice(0, 10), o, h, l, c, v: i === 150 ? 0 : v });
  }
  return bars;
}
// 1) تطابق السلسلة مع analyzeTrend لكل يوم
for (const n of [260, 420]) {
  const bars = gen(n), S = R.series(bars); let checked = 0;
  for (let i = 59; i < n; i++) {
    const a = T.analyzeTrend(bars.slice(0, i + 1), "x", "x"), dec = a.price >= 10 ? 2 : a.price >= 1 ? 3 : 5, rd = x => require("../engine/indicators.js").pyRound(x, dec);
    assert.strictEqual(R.verdictAt(S, i), a.verdict, `verdict i=${i}`);
    assert.strictEqual(R.scoreAt(S, i), a.score, `score i=${i}`);
    assert.strictEqual(S.rr[i], a.rr, `rr i=${i}`);
    assert.strictEqual(rd(S.sl[i]), a.sl); assert.strictEqual(rd(S.t1[i]), a.t1); assert.strictEqual(rd(S.t2[i]), a.t2);
    checked++;
  }
  assert.ok(checked > 150);
}
// 2) evalFuture يعطي نفس evaluatePick
{
  const bars = gen(120), S = R.series(bars), i = 70, p = { asof: bars[i].d, price: bars[i].c, sl: S.sl[i], t1: S.t1[i] };
  assert.deepStrictEqual(P.evaluatePick(p, bars), P.evalFuture(p.price, p.sl, p.t1, bars.slice(i + 1, i + 16)));
}
// 3) تسمية الانفجار والمجموعات
{
  const S = { n: 8, h: [10, 10, 10, 13, 10, 10, 10, 10], c: [10, 10, 10, 10, 10, 10, 10, 10] };
  const lab = R.labelEvents(S, 3, 0.2);   // 13/10 = +30% خلال 3 أيام للأيام 0..2
  assert.deepStrictEqual(Array.from(lab).slice(0, 5), [1, 1, 1, 0, 0]);
  assert.ok(Number.isNaN(lab[5]));
  assert.deepStrictEqual(R.clusters(lab.subarray(0, 5), 0), [[0, 2]]);
}
// 4) الميزات سببية: تغيير المستقبل ما يغيّر الماضي
{
  const bars = gen(300), S1 = R.series(bars), b2 = bars.map((b, i) => (i > 200 ? { ...b, h: b.h * 2, c: b.c * 1.5, l: b.l, o: b.o } : b)), S2 = R.series(b2);
  for (let i = 59; i <= 200; i++) { for (const k of ["cmp", "rng15", "vdry", "vtoday", "dist52", "ret10", "ret60", "brk20"]) { const a = S1.f[k][i], b = S2.f[k][i]; assert.ok((Number.isNaN(a) && Number.isNaN(b)) || a === b, `${k} i=${i}`); } assert.strictEqual(R.verdictAt(S1, i), R.verdictAt(S2, i)); }
}
// 5) دراسة كاملة على بيانات اصطناعية فيها انفجارات مزروعة
{
  const SS = []; for (let k = 0; k < 40; k++) { const bars = gen(500, "2023-01-01", k % 4 === 0 ? [300 + k, 308 + k] : null); SS.push({ s: "S" + k, S: R.series(bars) }); }
  R.addRelativeStrength(SS);
  const st = R.runStudy(SS, R.allRules(), { H: 10, thr: 0.12 });
  assert.ok(st.N > 10000 && st.base > 0 && st.base < 0.5 && st.clusters >= 5);
  assert.strictEqual(st.rules.length, R.allRules().length);
  const ref = st.rules.find(r => r.name.startsWith("كل الأيام"));
  assert.ok(Math.abs(ref.lift - 1) < 0.35, "مرجع كل الأيام قريب من 1، وجدنا " + ref.lift);   // دخول كل 5 أيام تقريباً عينة عشوائية
  // القاعدة الأكثر تساهلاً (درجة 11) تعطي إشارات أكثر من الأكثر تشدداً (درجة 16)
  const g = n => st.rules.find(r => r.name.includes(n)), lo = g("الدرجة المطلوبة 11"), hi = g("الدرجة المطلوبة 16");
  assert.ok(lo.n >= hi.n && lo.recall >= hi.recall);
  // التقاط الانفجارات بين 0 و1
  st.rules.forEach(r => assert.ok(!(r.recall < 0) && !(r.recall > 1)));
  const txt = R.formatReport(st); assert.ok(txt.includes("[6]") && txt.includes("المرجع"));
  // فحص يوم
  const d = R.describeDays(SS[0].S, SS[0].S.d[320]); assert.ok(d.rows.length >= 5);
}
console.log("research.test.js: كل الاختبارات نجحت");
