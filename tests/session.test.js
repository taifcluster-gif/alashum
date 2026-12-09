const assert = require("assert");
const S = require("../engine/session.js");
// الأربعاء 2026-12-09 الساعة 09:26 بتوقيت الرياض = 06:26 UTC
const at = (d, hh, mm) => new Date(`${d}T${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:00+03:00`);
assert.strictEqual(S.phase(at("2026-12-09", 9, 26)), "pre");
assert.strictEqual(S.phase(at("2026-12-09", 10, 0)), "open");
assert.strictEqual(S.phase(at("2026-12-09", 14, 59)), "open");
assert.strictEqual(S.phase(at("2026-12-09", 15, 5)), "settling");
assert.strictEqual(S.phase(at("2026-12-09", 15, 20)), "closed");
assert.strictEqual(S.phase(at("2026-12-11", 12, 0)), "weekend");   // الجمعة
assert.strictEqual(S.phase(at("2026-12-12", 12, 0)), "weekend");   // السبت
assert.strictEqual(S.phase(at("2026-12-13", 11, 0)), "open");      // الأحد
// حد اليوم: 23:30 UTC يوم الثلاثاء = 02:30 الأربعاء بالرياض
assert.strictEqual(S.riyadh(new Date("2026-12-08T23:30:00Z")).date, "2026-12-09");
const b = d => ({ d, o: 1, h: 1, l: 1, c: 1, v: 1 });
const bars = [b("2026-12-07"), b("2026-12-08"), b("2026-12-09")];
// أثناء الجلسة: تُحذف شمعة اليوم
let r = S.dropPartial(bars, at("2026-12-09", 12, 0)); assert.strictEqual(r.bars.length, 2); assert.strictEqual(r.dropped.d, "2026-12-09");
// قبل الافتتاح لو ظهرت شمعة اليوم تُحذف أيضاً
r = S.dropPartial(bars, at("2026-12-09", 9, 30)); assert.strictEqual(r.bars.length, 2);
// بعد الإغلاق وانتهاء التأخير: تبقى
r = S.dropPartial(bars, at("2026-12-09", 15, 30)); assert.strictEqual(r.bars.length, 3); assert.strictEqual(r.dropped, null);
// آخر شمعة ليست اليوم: لا تُحذف
r = S.dropPartial(bars.slice(0, 2), at("2026-12-09", 12, 0)); assert.strictEqual(r.bars.length, 2);
// نهاية الأسبوع: شمعة الخميس مكتملة
r = S.dropPartial([b("2026-12-10")], at("2026-12-11", 12, 0)); assert.strictEqual(r.bars.length, 1);
console.log("session.test.js: كل الاختبارات نجحت");
