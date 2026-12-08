// مقارنة محرك JS بمخرجات جلال العام (بايثون) على نفس الشموع
const fs = require("fs");
const { analyzeTrend } = require("../engine/trend.js");
const fx = JSON.parse(fs.readFileSync(__dirname + "/fixtures.json", "utf8"));
let fail = 0, checked = 0, nullMismatch = 0;
const verdictMap = {}, flagMap = { "🧱 مقاومة قريبة": "near_resistance", "⚠️ RSI مرتفع": "rsi_high", "حجم ضعيف": "low_volume" };
const trendMap = { "استثمار": "invest", "سوينج": "swing", "مضاربة": "spec", "ضعيف": "weak" };
const tick = x => { const s = String(x); const i = s.indexOf("."); return i < 0 ? 1 : Math.pow(10, -(s.length - i - 1)); };
function bad(seed, what, a, b) { fail++; console.log(`seed ${seed}: ${what} js=${JSON.stringify(a)} py=${JSON.stringify(b)}`); }

for (const f of fx) {
  const js = analyzeTrend(f.bars, "x", "x"), py = f.expected;
  if (!py || !js) { if (!!py !== !!js) { nullMismatch++; bad(f.seed, "null mismatch", !!js, !!py); } continue; }
  checked++;
  for (const k of ["score", "verdict", "confidence"]) if (js[k] !== py[k]) bad(f.seed, k, js[k], py[k]);
  if (js.trend !== trendMap[py.trend]) bad(f.seed, "trend", js.trend, py.trend);
  if (js.asof !== py.asof) bad(f.seed, "asof", js.asof, py.asof);
  for (const k of Object.keys(py.conds)) if (js.conds[k] !== py.conds[k]) bad(f.seed, "cond " + k, js.conds[k], py.conds[k]);
  const pf = py.flags.map(x => flagMap[x]).sort().join(","), jf = js.flags.slice().sort().join(",");
  if (pf !== jf) bad(f.seed, "flags", jf, pf);
  for (const k of ["price", "lb", "t1", "t2", "sl", "rr", "ptp", "psl", "rsi", "adx", "vr", "chg"]) {
    const a = js[k], b = py[k];
    if (a === null || b === null) { if (a !== b) bad(f.seed, k, a, b); continue; }
    if (Math.abs(a - b) > tick(b) * 1.01) bad(f.seed, k, a, b);
  }
  for (const k of ["atr_pct", "dist_ema50_pct", "dist_long_pct"]) {
    const a = js.ctx[k], b = py.ctx[k];
    if (a === null || b === null) { if (a !== b) bad(f.seed, "ctx " + k, a, b); continue; }
    if (Math.abs(a - b) > 0.0101) bad(f.seed, "ctx " + k, a, b);
  }
  const m = py.eta.match(/(\d+)-(\d+)/); if (!m || js.etaDays[0] !== +m[1] || js.etaDays[1] !== +m[2]) bad(f.seed, "eta", js.etaDays, py.eta);
}
console.log(`قورنت ${checked} سلسلة، الاختلافات: ${fail}`);
process.exit(fail ? 1 : 0);
