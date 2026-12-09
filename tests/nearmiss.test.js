const assert = require("assert");
const T = require("../engine/trend.js");
const conds = o => Object.assign(Object.fromEntries(Object.keys(T.COND_W).map(k => [k, true])), o);
const mk = (verdict, score, rr, c) => ({ verdict, score, rr, conds: conds(c) });
// أوزان الشروط مجموعها 20
assert.strictEqual(Object.values(T.COND_W).reduce((a, b) => a + b, 0), 20);
// فرصة ومشروطة: لا تدخل
assert.strictEqual(T.nearMiss(mk("BUY", 16, 1.5)), null);
assert.strictEqual(T.nearMiss(mk("BUY_COND", 12, 1.1, { t_vol_ok: false })), null);
// مراقبة ناقصها شرط الحجم (2 نقطة) فقط: درجة 12 من 14 المطلوبة
let r = T.nearMiss(mk("WATCH", 12, 1.3, { t_vol_ok: false, t_adx_rising: false }));
assert.ok(r && r.near && r.gap === 2 && r.oneAway && r.missing[0].k === "t_vol_ok");
// درجة عالية لكن مقاومة قريبة (rr ضعيف) = قريبة بسبب rr
r = T.nearMiss(mk("WATCH", 15, 0.9, {}));
assert.ok(r && r.fails.length === 1 && r.fails[0].k === "rr" && !r.oneAway);
// بعيدة: درجة 8
assert.strictEqual(T.nearMiss(mk("WATCH", 8, 1.5, { t_adx_strong: false, t_vol_ok: false, t_stoch_ok: false })), null);
// ثلاثة أسباب مجتمعة: بعيدة
assert.strictEqual(T.nearMiss(mk("AVOID", 11, 0.9, { t_price_gt_ema20: false })), null);
console.log("nearmiss.test.js: كل الاختبارات نجحت");
