const assert = require("assert");
const C = require("../engine/clean.js");
const mk = (d, v, c = 10) => ({ d, o: c, h: c, l: c, c, v });
// 25 رمزاً، يومان ميتان في السوق كله
const all = {};
for (let s = 0; s < 25; s++) all["S" + s] = ["2026-05-04", "2026-05-05", "2026-05-06", "2026-08-16"].map(d => mk(d, d === "2026-05-04" || d === "2026-08-16" ? 0 : 1000));
const dead = C.findDeadDays(all);
assert.deepStrictEqual([...dead].sort(), ["2026-05-04", "2026-08-16"]);
assert.strictEqual(C.cleanBars(all.S0, dead).length, 2);
// سيولة: 40 يوماً بقيمة 12 مليون
const bars = Array.from({ length: 80 }, (_, i) => mk(new Date(Date.UTC(2026, 8, 1 + i)).toISOString().slice(0, 10), 1.2e6, 10));
assert.strictEqual(C.liquidityM(bars), 12);
assert.strictEqual(C.tier(12), "B"); assert.strictEqual(C.tier(25), "A"); assert.strictEqual(C.tier(6), "C"); assert.strictEqual(C.tier(2), "D");
const last = bars[bars.length - 1].d;
assert.ok(C.guardData(bars, last).ok);
// فجوة 12 يوم صفر
const gap = bars.map((b, i) => (i >= 60 && i < 72 ? { ...b, v: 0 } : b));
assert.ok(C.guardData(gap, last).reasons.includes("data_gap"));
// سيولة ضعيفة + بيانات قديمة
const thin = bars.map(b => ({ ...b, v: 1e5 }));
const g = C.guardData(thin, "2027-01-30");
assert.deepStrictEqual(g.reasons.sort(), ["low_liquidity", "stale"]);
// التصنيف
assert.strictEqual(C.group("4001", "x", "e"), "main"); assert.strictEqual(C.group("9560", "x", "e"), "nomu"); assert.strictEqual(C.group("4340", "x", "f"), "fund");
console.log("clean.test.js: كل الاختبارات نجحت");
// ملخص بيانات داخل اليوم
{
  const D = require("../engine/data.js");
  const ts = [], cl = [], vo = [];
  for (const day of [1, 2]) for (let m = 0; m < 60; m++) { ts.push(Date.UTC(2026, 11, day, 7, 0) / 1000 + m * 300); cl.push(10); vo.push(m === 5 ? 0 : 100); }
  ts.push(ts[ts.length - 1] + 300); cl.push(null); vo.push(null);
  const r = D.summarizeIntraday({ chart: { result: [{ meta: { gmtoffset: 10800 }, timestamp: ts, indicators: { quote: [{ close: cl, volume: vo, open: cl, high: cl, low: cl }] } }] } });
  assert.strictEqual(r.n, 120); assert.strictEqual(r.nullN, 1); assert.strictEqual(r.zeroVol, 2); assert.strictEqual(r.days, 2); assert.strictEqual(r.medPerDay, 60); assert.strictEqual(r.startHm, "10:00");
}
console.log("data.intraday: نجح");
