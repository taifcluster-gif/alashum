const assert = require("assert");
const { evaluatePick, summarize } = require("../engine/perf.js");
const B = (d, o, h, l, c) => ({ d, o, h, l, c, v: 1 });
const p = { asof: "d0", price: 100, sl: 95, t1: 110 };
// الهدف يتحقق
let r = evaluatePick(p, [B("d0", 100, 100, 100, 100), B("d1", 101, 104, 100, 103), B("d2", 103, 111, 102, 110)]);
assert.strictEqual(r.status, "t1"); assert.strictEqual(r.r, 2);
// الوقف
r = evaluatePick(p, [B("d0", 100, 100, 100, 100), B("d1", 99, 101, 94, 96)]);
assert.strictEqual(r.status, "stop"); assert.strictEqual(r.r, -1);
// فجوة تحت الوقف تُنفذ بالافتتاح
r = evaluatePick(p, [B("d0", 100, 100, 100, 100), B("d1", 90, 92, 88, 91)]);
assert.strictEqual(r.status, "stop"); assert.strictEqual(r.r, -2);
// لمس الاثنين بنفس الشمعة = وقف
r = evaluatePick(p, [B("d0", 100, 100, 100, 100), B("d1", 100, 112, 94, 100)]);
assert.strictEqual(r.status, "stop");
// مفتوحة
r = evaluatePick(p, [B("d0", 100, 100, 100, 100), B("d1", 100, 103, 99, 102)]);
assert.strictEqual(r.status, "open");
// انتهاء المدة بعد 15 شمعة
const flat = [B("d0", 100, 100, 100, 100)]; for (let i = 1; i <= 15; i++) flat.push(B("d" + i, 100, 103, 99, 101));
r = evaluatePick(p, flat); assert.strictEqual(r.status, "expired"); assert.strictEqual(r.r, 0.2);
assert.strictEqual(evaluatePick(p, [B("x", 1, 1, 1, 1)]).status, "nodata");
const s = summarize([{ res: { status: "t1", r: 2 } }, { res: { status: "stop", r: -1 } }, { res: { status: "open", r: 0.3 } }]);
assert.strictEqual(s.closed, 2); assert.strictEqual(s.winRate, 50); assert.strictEqual(s.avgR, 0.5);
console.log("perf.test.js: كل الاختبارات نجحت");
