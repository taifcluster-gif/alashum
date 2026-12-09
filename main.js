(function () {
"use strict";
const E = window.Engine, $app = document.getElementById("app"), $nav = document.getElementById("nav");
const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const LS = {
  get(k, d) { try { const v = localStorage.getItem("as_" + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem("as_" + k, JSON.stringify(v)); return true; } catch (e) { return false; } }
};
const ICONS = {
  home: ["M4 11l8-7 8 7", "M6 10v10h12V10", "M10 20v-6h4v6"], scan: ["M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14", "M20 20l-4-4"],
  watch: ["M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"], perf: ["M4 4v16", "M4 20h16", "M8 15l3-4 3 2 5-6"],
  settings: ["M4 7h10", "M18 7h2", "M16 5v4", "M4 17h2", "M10 17h10", "M8 15v4"], radar: ["M12 12L19 5", "M12 3a9 9 0 1 0 9 9", "M12 7a5 5 0 1 0 5 5", "M12 12h.01"],
  back: ["M9 6l6 6-6 6"], shield: ["M12 3l8 3v6c0 4.5-3.2 8-8 9-4.8-1-8-4.5-8-9V6z", "M8.5 12l2.5 2.5 4.5-5"], warn: ["M12 4l9 16H3z", "M12 10v4", "M12 17h.01"],
  copy: ["M9 9h10v11H9z", "M5 15V4h10"], ext: ["M14 4h6v6", "M20 4l-9 9", "M18 14v6H4V6h6"], target: ["M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18", "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8", "M12 12h.01"]
};
const ic = (n, s = 22, c = "currentColor", w = 1.9) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="${c}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${(ICONS[n] || ICONS.target).map(d => `<path d="${d}"/>`).join("")}</svg>`;

// ───────── الحالة ─────────
const DEF = { proxy: "", capital: 20000, risk: 1, minLiq: 10, theme: "dark" };
const S = {
  settings: Object.assign({}, DEF, LS.get("settings", {})),
  scan: LS.get("scan", null),      // {at, asofMax, items:[...], stats}
  favs: LS.get("favs", []),
  tbars: LS.get("tbars", {}), refreshing: false, rmsg: "",
  picks: LS.get("picks", []),      // سجل الترشيحات
  bars: {},                         // شموع الجلسة الحالية
  list: null, busy: false, progress: 0, msg: "", tab: "stocks", ptab: "stats", limit: 30
};
const save = () => { LS.set("settings", S.settings); LS.set("favs", S.favs); LS.set("picks", S.picks); };
document.documentElement.dataset.theme = S.settings.theme;

// ───────── مساعدات ─────────
const VL = { BUY: "فرصة", BUY_COND: "فرصة مشروطة", WATCH: "مراقبة", AVOID: "ضعيفة" };
const VC = { BUY: "c-jade", BUY_COND: "c-brass", WATCH: "c-peri", AVOID: "" };
const GR = { low_liquidity: "سيولة أقل من الحد", data_gap: "فجوة في بيانات السهم", stale: "بيانات قديمة", short_history: "تاريخ قصير" };
const CL = {
  t_price_gt_ema20: "فوق EMA20", t_ema20_gt_ema50: "EMA20 فوق EMA50", t_price_gt_long: "فوق المتوسط الطويل", t_macd_gt_signal: "MACD إيجابي",
  t_macd_hist_up: "MACD يتحسن", t_rsi_in_range: "RSI في النطاق", t_rsi_rising: "RSI يصعد", t_adx_strong: "اتجاه قوي (ADX)", t_stoch_ok: "ستوكاستك جيد",
  t_vol_ok: "حجم أعلى من المتوسط", t_adx_rising: "ADX يصعد"
};
const sym4 = s => s.replace(".SR", "");
const fmt = (x, d = 2) => (x == null ? "-" : Number(x).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d }));
const price2 = x => fmt(x, x >= 10 ? 2 : 3);
function marketStatus() {
  const ph = E.session.phase(new Date());
  return { phase: ph, open: ph === "open", t: { open: "تاسي مفتوح", pre: "تاسي لم يفتح بعد", settling: "تاسي أغلق، البيانات تتحدث", closed: "تاسي مغلق", weekend: "عطلة السوق" }[ph] };
}
// قبل اكتمال شمعة اليوم (وبعدها بـ 20 دقيقة لتأخير Yahoo) نعتبرها ناقصة
const dayIncomplete = ph => ph === "pre" || ph === "open" || ph === "settling";
const ago = ts => { if (!ts) return ""; const m = Math.round((Date.now() - ts) / 60000); return m < 1 ? "الآن" : m < 60 ? `قبل ${m} دقيقة` : m < 1440 ? `قبل ${Math.round(m / 60)} ساعة` : `قبل ${Math.round(m / 1440)} يوم`; };

// ───────── المسح ─────────
async function getJson(proxy, sym, tries = 4) {
  for (let a = 0; a < tries; a++) {
    try {
      const r = await fetch(`${proxy.replace(/\/$/, "")}/chart/${encodeURIComponent(sym)}?range=1y&interval=1d`);
      if (r.ok) return await r.json();
      if (r.status === 404) return null;
      if (r.status < 500 && r.status !== 429) return null;
    } catch (e) { /* شبكة */ }
    if (a < tries - 1) await sleep(1000 * Math.pow(2, a));
  }
  return null;
}
async function runScan() {
  if (S.busy) return;
  if (!/^https:\/\//.test(S.settings.proxy)) { location.hash = "#/settings"; return; }
  S.busy = true; S.progress = 0; S.msg = "جاري تحميل الأسعار..."; render();
  try {
    if (!S.list) S.list = await (await fetch("saudi.json")).json();
    const raw = {}; let done = 0, fail = 0, meta = {}, partial = 0; const t0 = new Date(), ph0 = E.session.phase(t0);
    for (let i = 0; i < S.list.length; i += 6) {
      await Promise.all(S.list.slice(i, i + 6).map(async x => {
        const j = await getJson(S.settings.proxy, x.s), p = j && E.data.parseBars(j);
        if (p && p.bars.length) { const f = E.session.dropPartial(p.bars, t0); if (f.dropped) partial++; if (f.bars.length) { raw[x.s] = f.bars; meta[x.s] = p; } else fail++; } else fail++;
        done++;
      }));
      S.progress = Math.round(done / S.list.length * 100); S.msg = `تم ${done} من ${S.list.length}`; setProgress();
      await sleep(400);
    }
    const dead = E.clean.findDeadDays(raw), cfg = Object.assign({}, E.clean.CFG, { minValueM: S.settings.minLiq }), items = [];
    const todayStr = E.session.riyadh(t0).date;
    for (const x of S.list) {
      const rb = raw[x.s]; if (!rb) continue;
      const bars = E.clean.cleanBars(rb, dead), grp = E.clean.group(sym4(x.s), x.n, x.g);
      const g = E.clean.guardData(bars, todayStr, cfg);
      S.bars[x.s] = bars;
      let a = null;
      if (bars.length >= 60) a = E.trend.analyzeTrend(bars, sym4(x.s), x.n);
      items.push({ s: x.s, n: x.n, p: x.p, grp, guard: g, a });
    }
    const asofMax = items.reduce((m, it) => (it.a && it.a.asof > m ? it.a.asof : m), "");
    // سجل الترشيحات: فرص السوق الرئيسي التي اجتازت الحارس، بدون تكرار خلال 3 أيام
    for (const it of items) {
      if (it.grp !== "main" || !it.guard.ok || !it.a || !["BUY", "BUY_COND"].includes(it.a.verdict)) continue;
      const dup = S.picks.some(p => p.s === it.s && Math.abs(Date.parse(p.asof) - Date.parse(it.a.asof)) / 864e5 < 3);
      if (!dup) S.picks.push({ s: it.s, n: it.n, asof: it.a.asof, price: it.a.price, sl: it.a.sl, t1: it.a.t1, t2: it.a.t2, verdict: it.a.verdict, score: it.a.score, rr: it.a.rr, conds: it.a.conds, tier: it.guard.tier, etaDays: it.a.etaDays, auto: true, res: null });
    }
    for (const p of S.picks) { const b = S.bars[p.s]; if (b && !(p.res && ["t1", "stop", "expired"].includes(p.res.status))) p.res = E.perf.evaluatePick(p, b); }
    // نحفظ الشموع للفرص فقط (آخر 90) لعرض الشارت بعد الإغلاق
    const keep = {};
    items.filter(it => it.a && it.guard.ok && it.grp !== "nomu").forEach(it => { keep[it.s] = S.bars[it.s].slice(-90); });
    S.picks.filter(p => p.tracked && S.bars[p.s]).forEach(p => { S.tbars[p.s] = S.bars[p.s].slice(-90); }); LS.set("tbars", S.tbars);
    S.scan = { at: Date.now(), phase: ph0, partial, asofMax, fail, total: S.list.length, deadDays: [...dead], items: items.map(it => Object.assign({}, it, { a: it.a })), keep };
    if (!LS.set("scan", S.scan)) { S.scan.keep = {}; LS.set("scan", S.scan); }
    save(); S.msg = "";
  } catch (e) { S.msg = "تعذر إكمال المسح: " + e.message; }
  S.busy = false; render();
}
function setProgress() { const b = document.getElementById("pgbar"), m = document.getElementById("pgmsg"); if (b) b.style.width = S.progress + "%"; if (m) m.textContent = S.msg; }


// ───────── رادار ─────────
function radarSVG(items, scanning) {
  const C = 173, R = { BUY: [24, 54], BUY_COND: [70, 106], WATCH: [126, 156] }, col = { BUY: "var(--jade)", BUY_COND: "var(--brass)", WATCH: "var(--peri)" };
  const hash = str => { let h = 7; for (const ch of str) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; };
  const pick = [];
  ["BUY", "BUY_COND", "WATCH"].forEach((v, vi) => items.filter(i => i.a.verdict === v).sort((x, y) => y.a.score - x.a.score).slice(0, [7, 7, 6][vi]).forEach((it, k, arr) => {
    const h = hash(it.s), r0 = R[v][0] + (R[v][1] - R[v][0]) * (((h >> 3) % 100) / 100);
    let deg = ((h % 360) + k * 47) % 360, x, y;
    for (let t = 0; t < 14; t++) {   // نبعد النقاط عن بعضها قدر الإمكان
      const ang = deg * Math.PI / 180; x = C + r0 * Math.sin(ang); y = C - r0 * Math.cos(ang);
      if (!pick.some(q => Math.hypot(q.x - x, q.y - y) < 34)) break;
      deg = (deg + 29) % 360;
    }
    pick.push({ it, v, x, y });
  }));
  let s = `<svg viewBox="0 0 346 346" width="100%" style="max-width:346px;display:block;margin:0 auto;direction:ltr" role="img" aria-label="رادار الفرص"><defs><radialGradient id="rg" cx="50%" cy="50%" r="50%"><stop offset="0%" stop-color="var(--brass)" stop-opacity=".22"/><stop offset="100%" stop-color="var(--brass)" stop-opacity="0"/></radialGradient><linearGradient id="sg" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="var(--brass)" stop-opacity="0"/><stop offset="100%" stop-color="var(--brass)" stop-opacity=".34"/></linearGradient></defs>`;
  s += `<circle cx="173" cy="173" r="170" fill="var(--s1)" stroke="var(--line2)"/><circle cx="173" cy="173" r="170" fill="var(--peri)" opacity=".10"/><circle cx="173" cy="173" r="115" fill="var(--brass)" opacity=".13"/><circle cx="173" cy="173" r="60" fill="var(--jade)" opacity=".18"/><circle cx="173" cy="173" r="170" fill="url(#rg)"/><circle cx="173" cy="173" r="115" fill="none" stroke="var(--line2)" stroke-dasharray="2 5"/><circle cx="173" cy="173" r="60" fill="none" stroke="var(--line2)" stroke-dasharray="2 5"/><path d="M173 3V343M3 173H343" stroke="var(--line)"/>`;
  s += `<g class="sw${scanning ? " fast" : ""}"><path d="M173 173L173 3A170 170 0 0 1 293 53Z" fill="url(#sg)"/><path d="M173 173L173 3" stroke="var(--brass)" stroke-width="1.5"/></g>`;
  pick.forEach(p => { const right = p.x < 48 ? true : p.x > 298 ? false : p.x >= C, c = col[p.v]; s += `<a href="#/d/${p.it.s}"><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="14" fill="transparent"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="9" fill="${c}" opacity=".2"/><circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="4.5" fill="${c}"/><text x="${(p.x + (right ? 10 : -10)).toFixed(1)}" y="${(p.y + 4).toFixed(1)}" text-anchor="${right ? "start" : "end"}" fill="var(--tx)" font-size="11.5" font-weight="600">${sym4(p.it.s)}</text></a>`; });
  return s + `<circle cx="173" cy="173" r="6" fill="var(--brass)"/><circle cx="173" cy="173" r="11" fill="none" stroke="var(--brass)" stroke-opacity=".5"/></svg>`;
}
function trackStatus(p) {
  const r = p.res || {}, win = p.etaDays ? p.etaDays[1] : null;
  if (r.status === "t1") { const inW = win == null ? null : r.bars <= win; return { l: "تحقق الهدف", c: "c-jade", m: `وصل الهدف الأول بعد ${r.bars} أيام تداول${inW === null ? "" : inW ? "، وهذا ضمن المدة المتوقعة." : `، لكن بعد المدة المتوقعة (${win} أيام).`}` }; }
  if (r.status === "stop") return { l: "ضرب الوقف", c: "c-coral", m: `انلمس الوقف بعد ${r.bars} أيام تداول، فالتحليل ما نجح في هذي الصفقة.` };
  if (r.status === "expired") return { l: "انتهت المدة", c: "", m: `ما وصل الهدف ولا الوقف خلال ${r.bars} شمعة، وتم الحساب بالإغلاق.` };
  if (r.status === "open") return { l: "جارية", c: "c-peri", m: `مضى ${r.bars} من ${win || 15} أيام تداول${win ? " (المدة المتوقعة)" : ""}.` };
  return { l: "بانتظار التحديث", c: "", m: "اضغط تحديث المتابعة لحساب النتيجة." };
}
function lastClose(s) { const b = S.bars[s] || S.tbars[s] || (S.scan && S.scan.keep && S.scan.keep[s]); return b && b.length ? b[b.length - 1] : null; }
function trackCard(p) {
  const st = trackStatus(p), lc = lastClose(p.s), cur = lc ? lc.c : p.price, r = p.res || {}, chg = (cur / p.price - 1) * 100;
  const win = p.etaDays ? p.etaDays[1] : 15, prog = Math.min(100, Math.round(((r.bars || 0) / win) * 100));
  return `<a class="tick" href="#/d/${p.s}"><div style="display:flex;align-items:center;gap:10px"><div style="flex:1;min-width:0"><div class="hd" style="font-size:16px">${esc(p.n)} <span class="num muted">${sym4(p.s)}</span></div><div class="muted">إشارة ${p.asof} · ${VL[p.verdict]} · درجة <span class="num">${p.score}</span></div></div><span class="chip ${st.c}">${st.l}</span></div>
  <div style="margin-top:10px">${ladder({ sl: p.sl, t1: p.t1, t2: p.t2, lb: p.price * 0.998, price: p.price }, cur)}</div>
  <div class="grid3" style="margin-top:4px">${[["الدخول", price2(p.price)], ["الآن", price2(cur)], ["التغير", `${chg >= 0 ? "+" : ""}${chg.toFixed(2)}%`]].map(([k, v], i) => `<div class="kv" style="padding:8px 10px"><div class="muted" style="font-size:11.5px">${k}</div><div class="num hd" style="font-size:15px;text-align:right;${i === 2 ? "color:" + (chg >= 0 ? "var(--jade)" : "var(--coral)") : ""}">${v}</div></div>`).join("")}</div>
  ${r.status === "open" || !r.status ? `<div class="bar" style="margin-top:10px"><i style="width:${prog}%"></i></div>` : ""}<p class="muted" style="margin:8px 0 0">${st.m}${p.etaDays ? ` المدة المتوقعة <span class="num">${p.etaDays[0]}–${p.etaDays[1]}</span> أيام.` : ""}${r.maxUp != null ? ` أعلى ارتفاع <span class="num">${r.maxUp}%</span>، أعمق نزول <span class="num">${r.maxDown}%</span>.` : ""}</p></a>`;
}
async function refreshTracked() {
  if (S.refreshing) return;
  if (!/^https:\/\//.test(S.settings.proxy)) { location.hash = "#/settings"; return; }
  const open = S.picks.filter(p => p.tracked && !(p.res && ["t1", "stop", "expired"].includes(p.res.status)));
  const syms = [...new Set(open.map(p => p.s))];
  S.refreshing = true; S.rmsg = "جاري التحديث..."; render();
  const dead = new Set((S.scan && S.scan.deadDays) || []);
  for (const sym of syms) {
    const j = await getJson(S.settings.proxy, sym), p = j && E.data.parseBars(j);
    if (p && p.bars.length) { const b = E.clean.cleanBars(E.session.dropPartial(p.bars, new Date()).bars, dead); S.bars[sym] = b; S.tbars[sym] = b.slice(-90); }
    await sleep(300);
  }
  for (const p of S.picks) { const b = S.bars[p.s] || S.tbars[p.s]; if (b && !(p.res && ["t1", "stop", "expired"].includes(p.res.status))) p.res = E.perf.evaluatePick(p, b); }
  LS.set("tbars", S.tbars); save(); S.refreshing = false; S.rmsg = "تم التحديث " + new Date().toLocaleTimeString("en-GB").slice(0, 5); render();
}
function trackPick(sym) {
  const it = S.scan && S.scan.items.find(i => i.s === sym); if (!it || !it.a) return;
  const a = it.a, ex = S.picks.find(p => p.s === sym && p.asof === a.asof);
  if (ex) { if (ex.tracked) { ex.tracked = false; if (!ex.auto) S.picks.splice(S.picks.indexOf(ex), 1); } else ex.tracked = true; }
  else S.picks.push({ s: sym, n: it.n, asof: a.asof, price: a.price, sl: a.sl, t1: a.t1, t2: a.t2, verdict: a.verdict, score: a.score, rr: a.rr, conds: a.conds, tier: it.guard.tier, etaDays: a.etaDays, tracked: true, addedAt: Date.now(), res: null });
  const p = S.picks.find(p => p.s === sym && p.asof === a.asof);
  if (p && p.tracked) { const b = S.bars[sym] || (S.scan.keep && S.scan.keep[sym]); if (b) { S.tbars[sym] = b.slice(-90); p.res = E.perf.evaluatePick(p, b); } LS.set("tbars", S.tbars); }
  save(); render();
}

// ───────── شارت ─────────
function chartSVG(bars, a, W = 358, H = 250) {
  const n = Math.min(70, bars.length), d = bars.slice(-n), cl = bars.map(b => b.c);
  const e20 = E.ind.ema(cl, 20).slice(-n), e50 = E.ind.ema(cl, 50).slice(-n);
  const top = 10, bot = H - 62, vt = H - 52, vb = H - 4;
  const all = d.flatMap(b => [b.h, b.l]).concat([a.sl, a.t2]), mn = Math.min(...all), mx = Math.max(...all);
  const Y = v => top + (1 - (v - mn) / (mx - mn || 1)) * (bot - top), X = i => 4 + i * (W - 50) / Math.max(1, n - 1), cw = Math.max(2, (W - 50) / n * 0.6);
  let s = `<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" aria-label="شارت يومي" style="direction:ltr;font-family:inherit">`;
  s += `<rect x="0" y="${Y(a.price).toFixed(1)}" width="${W - 46}" height="${Math.max(2, Y(a.lb) - Y(a.price)).toFixed(1)}" fill="var(--jade)" opacity=".18"/>`;
  [[a.t2, "هدف 2", "var(--peri)"], [a.t1, "هدف 1", "var(--peri)"], [a.sl, "وقف", "var(--coral)"]].forEach(([v, t, c]) => { s += `<path d="M0 ${Y(v).toFixed(1)}H${W - 46}" stroke="${c}" stroke-width="1.2" stroke-dasharray="5 4"/><text x="4" y="${(Y(v) - 4).toFixed(1)}" fill="${c}" font-size="10.5" font-weight="600">${t} ${v}</text>`; });
  const vmax = Math.max(...d.map(b => b.v), 1);
  d.forEach((b, i) => {
    const up = b.c >= b.o, c = up ? "var(--jade)" : "var(--coral)", x = X(i), yo = Y(b.o), yc = Y(b.c);
    s += `<path d="M${x.toFixed(1)} ${Y(b.h).toFixed(1)}V${Y(b.l).toFixed(1)}" stroke="${c}"/><rect x="${(x - cw / 2).toFixed(1)}" y="${Math.min(yo, yc).toFixed(1)}" width="${cw.toFixed(1)}" height="${Math.max(1.2, Math.abs(yo - yc)).toFixed(1)}" fill="${c}"/>`;
    const vh = b.v / vmax * 44; s += `<rect x="${(x - cw / 2).toFixed(1)}" y="${(vb - vh).toFixed(1)}" width="${cw.toFixed(1)}" height="${vh.toFixed(1)}" fill="${c}" opacity=".35"/>`;
  });
  const line = (arr, c) => `<path d="${arr.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join(" ")}" fill="none" stroke="${c}" stroke-width="1.6"/>`;
  s += line(e50, "var(--peri)") + line(e20, "var(--brass)");
  for (let i = 0; i < 4; i++) { const v = mx - i * (mx - mn) / 3; s += `<text x="${W - 44}" y="${(Y(v) + 3).toFixed(1)}" fill="var(--mu)" font-size="10">${v.toFixed(v >= 100 ? 0 : 2)}</text>`; }
  return s + "</svg>";
}
function ladder(a, mp) {
  if (mp == null) mp = a.price;
  const lo = Math.min(a.sl, mp), hi = Math.max(a.t2, mp), pad = (hi - lo) * 0.05, A = lo - pad, B = hi + pad;
  const pos = v => Math.max(4, Math.min(96, (v - A) / (B - A) * 100));
  const mk = (v, t, c) => `<div style="position:absolute;top:0;left:${pos(v)}%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center"><span style="font-size:11px;font-weight:600;color:${c};white-space:nowrap">${t}</span><span style="width:2px;height:14px;background:${c};margin-top:2px"></span><span class="num" style="margin-top:20px;font-size:11.5px;font-weight:600">${price2(v)}</span></div>`;
  return `<div style="position:relative;height:66px;direction:ltr;margin-bottom:6px"><div style="position:absolute;left:0;right:0;top:29px;height:6px;border-radius:3px;background:linear-gradient(90deg,var(--line2) 0,var(--line2) ${pos(a.sl)}%,var(--coral) ${pos(a.sl)}%,var(--jade) ${pos(a.lb)}%,var(--jade) ${pos(Math.max(a.price, a.lb))}%,var(--peri) ${pos(a.t1)}%,var(--peri) ${pos(a.t2)}%,var(--line2) ${pos(a.t2)}%,var(--line2) 100%)"></div><div style="position:absolute;top:24px;height:16px;border-radius:6px;border:1.5px solid var(--jade);background:var(--jade-d);left:${pos(a.lb)}%;width:${Math.max(2, pos(a.price) - pos(a.lb))}%"></div>${mk(a.sl, "وقف", "var(--coral)")}${mk(a.t1, "هدف 1", "var(--peri)")}${mk(a.t2, "هدف 2", "var(--peri)")}<div style="position:absolute;top:22px;left:${pos(mp)}%;transform:translateX(-50%);width:20px;height:20px;border-radius:50%;background:var(--brass);border:3px solid var(--s1);box-shadow:0 0 0 1.5px var(--brass)"></div></div>`;
}

// ───────── الشاشات ─────────
function header(title, sub, right = "") { return `<header class="pad" style="padding-top:18px;display:flex;align-items:flex-start;justify-content:space-between;gap:10px"><div><h1 class="hd">${title}</h1>${sub ? `<p class="muted" style="margin:2px 0 0">${sub}</p>` : ""}</div>${right}</header>`; }
function trackBtn(sym, asof) {
  const on = S.picks.some(p => p.s === sym && p.asof === asof && p.tracked);
  return `<span role="button" tabindex="0" data-act="track" data-s="${sym}" class="chip ${on ? "c-jade" : ""}" style="cursor:pointer;min-height:36px;padding:0 14px;font-size:13px;${on ? "" : "border-color:var(--brass);color:var(--brass)"}">${ic("target", 15, "currentColor", 2.2)} ${on ? "تتابعه ✓" : "تابع الترشيح"}</span>`;
}
function pickCard(it, extra = "", under = false) {
  const a = it.a, fav = S.favs.includes(it.s);
  return `<a class="tick" href="#/d/${it.s}"><div style="display:flex;align-items:center;gap:12px"><div class="hd" style="width:44px;height:44px;border-radius:50%;border:1.5px solid var(--brass);display:flex;align-items:center;justify-content:center;color:var(--brass);font-size:17px;flex:none">${esc(it.n.charAt(0))}</div><div style="flex:1;min-width:0"><div class="hd" style="font-size:16px">${esc(it.n)}</div><div class="num muted" style="text-align:right">${sym4(it.s)}${fav ? " ★" : ""}</div></div><div style="text-align:left"><div class="num hd">${price2(a.price)}</div><div class="num" style="font-size:12.5px;font-weight:600;color:${a.chg >= 0 ? "var(--jade)" : "var(--coral)"}">${a.chg >= 0 ? "+" : ""}${a.chg}%</div></div></div><div style="margin-top:10px">${ladder(a)}</div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px"><span class="chip ${VC[a.verdict]}">${VL[a.verdict]}</span><span class="chip">درجة <span class="num">${a.score}/20</span></span><span class="chip">عائد/مخاطرة <span class="num">${a.rr}</span></span>${under ? "" : `<span class="chip c-brass">تحت الاختبار</span>`}${trackBtn(it.s, a.asof)}</div>${extra}</a>`;
}
const NMF = { rr: x => `العائد/المخاطرة ${x.have} (المطلوب ${x.need})`, ema20: () => "السعر تحت EMA20" };
function nmItems() {
  if (!S.scan) return [];
  return S.scan.items.filter(i => i.grp === "main" && i.guard.ok && i.a).map(i => ({ it: i, nm: E.trend.nearMiss(i.a) })).filter(x => x.nm)
    .sort((x, y) => (y.nm.oneAway - x.nm.oneAway) || (x.nm.fails.length - y.nm.fails.length) || (y.it.a.score - x.it.a.score));
}
function nearCard({ it, nm }) {
  const a = it.a, why = nm.fails.map(f => f.k === "score" ? `الدرجة ${a.score} من ${E.trend.TREND_CFG.buy_score} المطلوبة` : f.k === "rr" ? NMF.rr({ have: f.have, need: f.need }) : NMF.ema20()).join(" · ");
  const miss = nm.missing.slice(0, 4).map(m => `<span class="chip">${CL[m.k]} <span class="num">+${m.w}</span></span>`).join("");
  const extra = `<div style="margin-top:10px;border-top:1px solid var(--line);padding-top:8px"><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><span class="chip c-brass">${nm.oneAway ? "شرط واحد يكفي" : "قريبة من الفرصة"}</span><span class="muted">${why}</span></div>${miss ? `<p class="muted" style="margin:8px 0 4px">الشروط الناقصة وأوزانها:</p><div style="display:flex;flex-wrap:wrap;gap:6px">${miss}</div>` : ""}</div>`;
  return pickCard(it, extra, true);
}
function viewToday() {
  const st = marketStatus(), sc = S.scan, items = sc ? sc.items.filter(i => i.grp === "main" && i.guard.ok && i.a) : [];
  const buy = items.filter(i => i.a.verdict === "BUY").sort((x, y) => y.a.score - x.a.score), cond = items.filter(i => i.a.verdict === "BUY_COND").sort((x, y) => y.a.score - x.a.score), blocked = sc ? sc.items.filter(i => i.grp === "main" && !i.guard.ok).length : 0;
  const hour = Number(new Intl.DateTimeFormat("en-US", { timeZone: "Asia/Riyadh", hour: "numeric", hour12: false }).format(new Date())) % 24;
  let h = header(`${hour < 12 ? "صباح الخير" : "مساء الخير"} يا جلال`, "");
  h += `<div class="pad" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap"><span class="chip ${st.open ? "c-jade" : ""}">${st.t}</span><span class="chip c-brass">نسخة تجريبية</span></div>`;
  if (dayIncomplete(st.phase)) h += `<div class="card" style="border-color:var(--brass);margin-top:12px"><div class="hd" style="color:var(--brass);font-size:15px">شمعة اليوم ما اكتملت</div><p class="muted" style="margin:4px 0 0">التحليل يعتمد على آخر شمعة مكتملة (قبل اليوم)، لأن حجم اليوم وسعره لسا يتغيرون. المسح الرسمي بعد الساعة 3:20 عصراً. المسح الآن للاطلاع فقط، والترشيحات المسجلة تبقى مبنية على إغلاق مكتمل.</p></div>`;
  const radarItems = sc ? sc.items.filter(i => i.grp === "main" && i.guard.ok && i.a && i.a.verdict !== "AVOID") : [];
  h += `<div class="pad" style="margin-top:20px"><h2 class="hd">رادار اليوم</h2><p class="muted" style="margin:2px 0 8px">${S.busy ? "الرادار يمسح السوق الآن..." : "كلما اقترب السهم من المركز، كان أقرب لفرصة مكتملة."}</p></div><div style="padding:0 12px">${radarSVG(radarItems, S.busy)}</div>${sc ? `<div class="pad" style="margin-top:10px;display:flex;gap:8px;flex-wrap:wrap;justify-content:center"><span class="chip c-jade">القلب: فرصة</span><span class="chip c-brass">الوسط: مشروطة</span><span class="chip c-peri">الحافة: مراقبة</span></div>` : ""}`;
  h += `<div class="card"><div style="display:flex;align-items:center;gap:12px"><div style="flex:1"><div class="hd" style="font-size:18px">${sc ? "آخر مسح " + ago(sc.at) : "ما تم مسح بعد"}</div><div class="muted">${sc ? `${sc.total - sc.fail} سهماً بيانات، آخر شمعة مكتملة ${sc.asofMax}${sc.partial ? " (حذفنا شمعة اليوم الجارية)" : ""}` : "اضغط امسح الآن لتحميل أسعار تاسي."}</div></div></div>${S.busy ? `<div class="bar" style="margin-top:12px"><i id="pgbar" style="width:${S.progress}%"></i></div><div class="muted" id="pgmsg" style="margin-top:6px">${S.msg}</div>` : `<button class="btn" data-act="scan" style="margin-top:12px">${ic("radar", 22, "var(--onb)", 2)} امسح الآن</button>${S.msg ? `<p class="muted" style="color:var(--coral)">${esc(S.msg)}</p>` : ""}`}</div>`;
  if (sc) {
    h += `<div class="pad grid3" style="margin-top:14px">${[["فرص", buy.length, "var(--jade)"], ["مشروطة", cond.length, "var(--brass)"], ["حجبها الحارس", blocked, "var(--coral)"]].map(([t, n, c]) => `<div class="kv"><div class="num hd" style="font-size:26px;color:${c};text-align:right">${n}</div><div class="muted">${t}</div></div>`).join("")}</div>`;
    h += `<div class="pad" style="margin-top:22px"><h2 class="hd">أقوى الفرص</h2></div>`;
    h += buy.concat(cond).slice(0, 5).map(pickCard).join("") || `<div class="card muted">ما في فرص اليوم تجتاز الحارس. هذا طبيعي، الأيام الهادئة تظهر كذا.</div>`;
    const nmL = nmItems();
    if (nmL.length) h += `<div class="pad" style="margin-top:22px"><h2 class="hd">قريبة من الشروط</h2><p class="muted" style="margin:2px 0 0">ما صارت فرصة، لكن ناقصها شرط أو شرطين. للاطلاع، ما تدخل في سجل الأداء.</p></div>${nmL.slice(0, 3).map(nearCard).join("")}<div style="margin:12px 20px 0"><button class="btn g" data-go="near">كل القريبة (${nmL.length})</button></div>`;
  }
  return h + `<p class="muted" style="text-align:center;margin:20px 28px">إشارات فنية للدراسة وليست توصية مالية. التنفيذ يدوي من منصتك.</p>`;
}
function viewScan() {
  const sc = S.scan; let h = header("الرادار", sc ? `${sc.items.length} سهماً في القائمة` : "امسح من شاشة اليوم أولاً");
  if (!sc) return h + `<div class="card muted">ما فيه نتائج بعد.</div>`;
  const tabs = [["stocks", "الأسهم"], ["near", "قريبة"], ["funds", "ريت وصناديق"], ["blocked", "محجوبة"]];
  h += `<div class="pad" style="margin-top:12px;display:flex;gap:8px;flex-wrap:wrap">${tabs.map(([k, t]) => `<button class="fil ${S.tab === k ? "on" : ""}" data-tab="${k}">${t}</button>`).join("")}</div>`;
  const ok = i => i.guard.ok && i.a, ord = { BUY: 0, BUY_COND: 1, WATCH: 2, AVOID: 3 };
  if (S.tab === "stocks") {
    const L = sc.items.filter(i => i.grp === "main" && ok(i) && i.a.verdict !== "AVOID").sort((x, y) => ord[x.a.verdict] - ord[y.a.verdict] || y.a.score - x.a.score);
    h += L.slice(0, S.limit).map(pickCard).join("") || `<div class="card muted">ما في نتائج.</div>`; h += more(L.length);
  } else if (S.tab === "near") {
    const L = nmItems();
    h += `<div class="pad muted" style="margin-top:10px">أسهم السوق الرئيسي اللي فاتها شرط أو شرطين عن حكم "فرصة". ما غيّرنا معايير الفرص، هذي شاشة للاطلاع فقط. "شرط واحد يكفي" يعني لو تحقق الشرط الناقص بتوصل الدرجة المطلوبة.</div>` + (L.slice(0, S.limit).map(nearCard).join("") || `<div class="card muted">ما في أسهم قريبة اليوم.</div>`) + more(L.length);
  } else if (S.tab === "funds") {
    const L = sc.items.filter(i => i.grp === "fund").sort((x, y) => y.guard.liqM - x.guard.liqM);
    h += `<div class="pad muted" style="margin-top:10px">الريت والصناديق منفصلة عن الأسهم، وسيولتها غالباً ضعيفة.</div>` + L.map(i => i.a && i.guard.ok ? pickCard(i) : rowBlocked(i)).join("");
  } else {
    const L = sc.items.filter(i => i.grp !== "fund" && !i.guard.ok && i.grp === "main");
    h += `<div class="pad muted" style="margin-top:10px">أسهم السوق الرئيسي اللي ما اجتازت الحارس، مع السبب. رموز 9xxx (غالباً سوق نمو) ما تُمسح للإشارات.</div>` + L.sort((x, y) => y.guard.liqM - x.guard.liqM).slice(0, S.limit).map(rowBlocked).join("") + more(L.length);
  }
  return h;
}
function more(n) { return n > S.limit ? `<div style="margin:14px 20px 0"><button class="btn g" data-more="1">عرض المزيد (باقي ${n - S.limit})</button></div>` : ""; }
function rowBlocked(i) { return `<div class="tick" style="cursor:default"><div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><div class="hd">${esc(i.n)} <span class="num muted">${sym4(i.s)}</span></div><div style="display:flex;flex-wrap:wrap;gap:6px;margin-top:6px">${i.guard.reasons.map(r => `<span class="chip c-coral">${GR[r] || r}</span>`).join("") || `<span class="chip">سيولة ${i.guard.liqM}م</span>`}</div></div><div class="num muted">${i.guard.liqM}م ر</div></div></div>`; }

function viewDetail(sym) {
  const sc = S.scan, it = sc && sc.items.find(i => i.s === sym);
  if (!it || !it.a) return header("السهم", "") + `<div class="card muted">ما في بيانات لهذا السهم. امسح أولاً.</div>`;
  const a = it.a, bars = S.bars[sym] || (sc.keep && sc.keep[sym]) || [], fav = S.favs.includes(sym);
  const risk$ = S.settings.capital * S.settings.risk / 100, perShare = a.price - a.sl, qty = perShare > 0 ? Math.floor(risk$ / perShare) : 0, maxQty = Math.floor(S.settings.capital / a.price), q = Math.min(qty, maxQty);
  const tv = `https://www.tradingview.com/chart/?symbol=TADAWUL%3A${sym4(sym)}`;
  const good = Object.keys(CL).filter(k => a.conds[k]), bad = Object.keys(CL).filter(k => !a.conds[k]);
  const ticket = `BUY ${sym4(sym)} (TADAWUL)\nLimit: ${price2(a.lb)} – ${price2(a.price)}\nQty: ${q}\nStop: ${price2(a.sl)}\nTP1: ${price2(a.t1)} (sell 50%)\nTP2: ${price2(a.t2)}`;
  const pickStats = E.perf.summarize(S.picks.filter(p => p.verdict === a.verdict).map(p => ({ res: p.res })));
  let h = `<header class="pad" style="padding-top:18px;display:flex;align-items:center;justify-content:space-between"><a class="ibtn" href="#/scan" aria-label="رجوع">${ic("back")}</a><button class="ibtn" data-act="fav" data-s="${sym}" aria-label="مراقبة" style="${fav ? "color:var(--brass)" : ""}">${ic("watch", 22, fav ? "var(--brass)" : "currentColor")}</button></header>`;
  h += `<section class="pad" style="margin-top:8px;display:flex;align-items:center;gap:14px"><div style="flex:1"><h1 class="hd">${esc(it.n)}</h1><div class="num muted" style="text-align:right">${sym4(sym)} · تاسي</div></div><div style="text-align:left"><div class="num hd" style="font-size:26px">${price2(a.price)} <span class="muted" style="font-size:13px">ر.س</span></div><div class="num" style="font-weight:600;color:${a.chg >= 0 ? "var(--jade)" : "var(--coral)"}">${a.chg >= 0 ? "+" : ""}${a.chg}%</div></div></section>`;
  h += `<div class="pad" style="margin-top:8px;display:flex;gap:8px;flex-wrap:wrap"><span class="chip ${VC[a.verdict]}">${VL[a.verdict]}</span><span class="chip">درجة <span class="num">${a.score}/20</span></span><span class="chip">آخر شمعة <span class="num">${a.asof}</span></span>${it.guard.ok ? "" : `<span class="chip c-coral">لم يجتز الحارس</span>`}</div>`;
  h += `<div class="card" style="padding:12px 8px 8px">${bars.length >= 20 ? chartSVG(bars, a) : `<div class="muted" style="padding:20px;text-align:center">الشارت يظهر بعد المسح.</div>`}<div class="muted" style="display:flex;gap:14px;justify-content:center;padding-top:6px"><span style="color:var(--brass)">— EMA20</span><span style="color:var(--peri)">— EMA50</span></div></div>`;
  const tp = S.picks.find(p => p.s === sym && p.asof === a.asof && p.tracked);
  h += `<div style="margin:10px 20px 0"><button class="btn ${tp ? "g" : ""}" data-act="track" data-s="${sym}">${ic("target", 20, tp ? "currentColor" : "var(--onb)", 2)} ${tp ? "تتابعه منذ " + tp.asof + " (اضغط للإلغاء)" : "تابع هذا الترشيح"}</button><p class="muted" style="margin:6px 4px 0">نحفظ الخطة كما هي اليوم، ونقيس لاحقاً: هل وصل الهدف أو ضرب الوقف، وفي كم يوم.</p></div>`;
  h += `<div style="margin:10px 20px 0"><a class="btn g" href="${tv}" target="_blank" rel="noopener">${ic("ext", 20)} افتح الشارت الكامل في TradingView</a></div>`;
  h += `<div class="card"><h2 class="hd" style="margin-bottom:12px">خطة الصفقة</h2><div style="margin-bottom:10px">${ladder(a)}</div><div class="grid2" style="margin-top:8px">${[["منطقة الدخول", `${price2(a.lb)} – ${price2(a.price)}`, "var(--jade)", "الإغلاق الأخير"], ["وقف الخسارة", price2(a.sl), "var(--coral)", `-${a.psl}%`], ["الهدف الأول", price2(a.t1), "var(--peri)", `+${a.ptp}%`], ["الهدف الثاني", price2(a.t2), "var(--peri)", "اختياري"]].map(([k, v, c, s]) => `<div class="kv"><div class="muted">${k}</div><div class="num hd" style="font-size:${v.length>11?16:19}px;color:${c};text-align:right;white-space:nowrap">${v}</div><div class="num muted" style="text-align:right">${s}</div></div>`).join("")}</div><p class="muted" style="margin:10px 0 0">العائد للمخاطرة <b class="num">1 : ${a.rr}</b>. المدة المتوقعة للهدف الأول ${a.etaDays[0]} إلى ${a.etaDays[1]} أيام تداول (تقدير، مو وعد).</p></div>`;
  h += `<div class="card"><h2 class="hd" style="margin-bottom:10px">ليش اختاره الرادار</h2><div style="display:flex;flex-wrap:wrap;gap:7px">${good.map(k => `<span class="chip c-jade">${CL[k]}</span>`).join("")}</div>${bad.length ? `<p class="muted" style="margin:12px 0 6px">شروط غير متحققة:</p><div style="display:flex;flex-wrap:wrap;gap:7px">${bad.map(k => `<span class="chip">${CL[k]}</span>`).join("")}</div>` : ""}${a.flags.length ? `<p class="muted" style="margin:12px 0 0;color:var(--brass)">${a.flags.map(f => ({ near_resistance: "مقاومة قريبة", rsi_high: "RSI مرتفع", low_volume: "حجم ضعيف" }[f])).join(" · ")}</p>` : ""}</div>`;
  h += `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><h2 class="hd">الدليل الإحصائي</h2><span class="chip c-brass">تحت الاختبار</span></div><p class="muted" style="margin:8px 0">مبني على ترشيحاتنا المسجّلة بالتطبيق منذ بدء التتبع، وما نعرض نسبة نجاح كأنها مؤكدة قبل 100 صفقة مغلقة.</p><div class="bar"><i style="width:${Math.min(100, pickStats.closed)}%"></i></div><div class="muted" style="margin-top:6px"><span class="num">${pickStats.closed}</span> من <span class="num">100</span> صفقة مغلقة لهذا الحكم</div>${pickStats.closed ? `<div class="grid2" style="margin-top:10px"><div class="kv"><div class="muted">نسبة النجاح</div><div class="num hd" style="font-size:20px;text-align:right">${pickStats.winRate}%</div></div><div class="kv"><div class="muted">متوسط R</div><div class="num hd" style="font-size:20px;text-align:right">${pickStats.avgR}</div></div></div>` : ""}</div>`;
  const g = it.guard;
  h += `<div class="card"><h2 class="hd" style="margin-bottom:6px">فحص الحارس</h2>${[["السيولة اليومية (وسيط 30 يوماً)", `<bdi>${g.liqM}</bdi> م ر · فئة <bdi>${g.tier}</bdi>`, !g.reasons.includes("low_liquidity")], ["سلامة البيانات", g.reasons.includes("data_gap") ? "فجوة في البيانات" : "سليمة", !g.reasons.includes("data_gap")], ["حداثة البيانات", g.reasons.includes("stale") ? "قديمة" : "حديثة", !g.reasons.includes("stale")]].map(([t, v, ok]) => `<div class="row"><span style="width:24px;height:24px;border-radius:50%;background:${ok ? "var(--jade-d)" : "var(--coral-d)"};display:flex;align-items:center;justify-content:center;flex:none">${ic(ok ? "shield" : "warn", 14, ok ? "var(--jade)" : "var(--coral)", 2.4)}</span><span style="flex:1;font-size:14px">${t}</span><span class="muted" style="text-align:left">${v}</span></div>`).join("")}<p class="muted" style="margin:8px 0 0">لا يفحص الحارس بعد: إعلانات الأرباح والسبريد والفجوات والتركّز.</p></div>`;
  h += `<div class="card"><h2 class="hd" style="margin-bottom:10px">حجم الصفقة</h2><div class="grid2"><div class="kv"><div class="muted">رأس المال</div><div class="num hd" style="text-align:right">${fmt(S.settings.capital, 0)} ر.س</div></div><div class="kv"><div class="muted">المخاطرة</div><div class="num hd" style="text-align:right">${S.settings.risk}% = ${fmt(risk$, 0)}</div></div></div><div style="margin-top:12px;border-radius:16px;background:var(--jade-d);padding:13px 14px;display:flex;justify-content:space-between;align-items:center"><span style="font-weight:600">الكمية المقترحة</span><span class="num hd" style="font-size:24px;color:var(--jade)">${q} سهم</span></div><p class="muted" style="margin:8px 0 0">= ${fmt(risk$, 0)} ÷ (الدخول − الوقف)، ومحدودة برأس المال. غيّرها من الإعدادات.</p></div>`;
  h += `<div class="card"><h2 class="hd" style="margin-bottom:10px">تذكرة الأمر</h2><div class="tkt"><pre id="tkt">${esc(ticket)}</pre></div><button class="btn" data-act="copy" style="margin-top:12px">${ic("copy", 20, "var(--onb)", 2)} <span id="cpl">انسخ التذكرة ونفّذ يدوياً</span></button><p class="muted" style="margin:8px 0 0;text-align:center">التنفيذ دائماً يدوي من منصتك. التطبيق ما يرسل أوامر.</p></div>`;
  return h + `<p class="muted" style="text-align:center;margin:18px 28px">أرقام الدخول مبنية على إغلاق ${a.asof}. تأكد من السعر الحالي قبل التنفيذ.</p>`;
}
function viewWatch() {
  const tr = S.picks.filter(p => p.tracked).sort((a, b) => (a.addedAt || 0) < (b.addedAt || 0) ? 1 : -1);
  let h = header("المراقبة", "ترشيحات تتابعها، ونقيس هل تحققت");
  h += `<div class="pad" style="margin-top:12px"><button class="btn" data-act="refresh" ${S.refreshing ? "disabled" : ""}>${ic("radar", 20, "var(--onb)", 2)} ${S.refreshing ? "جاري التحديث..." : "حدّث المتابعة"}</button><p class="muted" style="margin:6px 0 0">${S.rmsg || "يجيب آخر الأسعار للأسهم اللي تتابعها فقط، بدون مسح السوق."}</p></div>`;
  h += `<div class="pad" style="margin-top:18px"><h2 class="hd">ترشيحات أتابعها</h2></div>`;
  h += tr.length ? tr.map(trackCard).join("") : `<div class="card muted">ما تتابع شي. افتح أي سهم واضغط "تابع هذا الترشيح".</div>`;
  if (tr.length) h += `<p class="muted pad" style="margin-top:14px">صفقة وحدة ما تثبت صحة التحليل ولا خطأه. اللي يحكم هو العينة الكبيرة في شاشة الأداء.</p>`;
  const fv = S.favs.map(s => S.scan && S.scan.items.find(i => i.s === s)).filter(Boolean);
  if (fv.length) h += `<div class="pad" style="margin-top:18px"><h2 class="hd">المفضلة</h2></div>` + fv.map(i => i.a ? pickCard(i) : rowBlocked(i)).join("");
  return h;
}
function viewPerf() {
  const rows = S.picks.slice().sort((a, b) => (a.asof < b.asof ? 1 : -1)), sm = E.perf.summarize(rows);
  let h = header("الأداء", "نقيس كل ترشيح بالأرقام");
  h += `<div class="pad" style="margin-top:12px;display:flex;gap:8px">${[["stats", "الملخص"], ["log", "كل الترشيحات"], ["research", "البحث"]].map(([k, t]) => `<button class="fil ${S.ptab === k ? "on" : ""}" data-ptab="${k}">${t}</button>`).join("")}</div>`;
  if (S.ptab === "stats") {
    h += `<div class="card"><div class="hd" style="font-size:18px">العينة ${sm.closed < 100 ? "ما اكتملت" : "اكتملت"}</div><p class="muted" style="margin:6px 0 10px"><span class="num">${sm.closed}</span> صفقة مغلقة من <span class="num">100</span>. قبل ذلك النتائج للاطلاع فقط.</p><div class="bar"><i style="width:${Math.min(100, sm.closed)}%"></i></div></div>`;
    h += `<div class="pad grid2" style="margin-top:12px">${[["نسبة النجاح", sm.winRate == null ? "-" : sm.winRate + "%"], ["متوسط R", sm.avgR == null ? "-" : sm.avgR], ["وصلت الهدف", sm.t1], ["ضربت الوقف", sm.stop], ["انتهت مدتها", sm.expired], ["مفتوحة", sm.open]].map(([k, v]) => `<div class="kv"><div class="muted">${k}</div><div class="num hd" style="font-size:22px;text-align:right">${v}</div></div>`).join("")}</div>`;
    h += `<p class="muted pad" style="margin-top:14px"><b>الملخص:</b> أرقام إجمالية لكل ترشيحات التطبيق: كم منها وصل الهدف، وكم ضرب الوقف. تصير ذات معنى بعد 100 صفقة مغلقة. شاشة "كل الترشيحات" فيها كل ترشيح لحاله مع نتيجته.</p><p class="muted pad" style="margin-top:8px">الدخول عند إغلاق يوم الإشارة، وأول لمسة للوقف أو الهدف خلال 15 شمعة. إذا لمس الوقف والهدف بنفس الشمعة نحسبها وقف.</p>`;
  } else if (S.ptab === "research") {
    h += `<div class="card"><h2 class="hd">بحث الأسهم</h2><p class="muted" style="margin:6px 0 12px">ندرس تاريخ تاسي (5 سنوات) قبل ما نغيّر أي شرط: كيف يكون السهم قبل الانفجار؟ وهل شروطنا ضيقة فعلاً؟ وفيه اختبار لبيانات داخل اليوم وفحص لأمثلة فاتتك.</p><a class="btn" href="research.html">افتح صفحة البحث</a></div>`;
  } else {
    h += `<p class="muted pad" style="margin-top:12px">كل ترشيح سجّله التطبيق (تلقائياً أو بتتبعك)، مرتب من الأحدث، مع نتيجته.</p>`;
    h += rows.length ? rows.map(p => { const r = p.res || {}, st = { t1: ["وصل الهدف", "c-jade"], stop: ["ضرب الوقف", "c-coral"], expired: ["انتهت مدته", ""], open: ["مفتوحة", "c-peri"], nodata: ["بلا بيانات", ""] }[r.status || "open"]; return `<a class="tick" href="#/d/${p.s}"><div style="display:flex;align-items:center;gap:10px"><div style="flex:1"><div class="hd">${esc(p.n)} <span class="num muted">${sym4(p.s)}</span></div><div class="muted">إشارة ${p.asof} · ${VL[p.verdict]} · درجة ${p.score}</div></div><div style="text-align:left"><span class="chip ${st[1]}">${st[0]}</span>${r.r != null ? `<div class="num hd" style="color:${r.r >= 0 ? "var(--jade)" : "var(--coral)"};text-align:left">${r.r > 0 ? "+" : ""}${r.r}R</div>` : ""}</div></div></a>`; }).join("") : `<div class="card muted">ما في ترشيحات مسجّلة. تتسجل تلقائياً مع كل مسح.</div>`;
  }
  return h;
}
function viewSettings() {
  const s = S.settings;
  const f = (id, label, v, type = "text", ex = "") => `<label for="${id}">${label}</label><input id="${id}" type="${type}" value="${esc(v)}" ${ex} autocomplete="off">`;
  return header("الإعدادات", "") + `<div class="card"><h2 class="hd">مصدر الأسعار</h2>${f("s-proxy", "رابط الوسيط (Cloudflare Worker)", s.proxy, "url", 'inputmode="url" placeholder="https://alashum-proxy.xxx.workers.dev"')}<p class="muted">الأسعار من Yahoo عبر وسيطك، بتأخير نحو 15 دقيقة.</p></div>
  <div class="card"><h2 class="hd">المخاطرة</h2>${f("s-cap", "رأس المال (ر.س)", s.capital, "number", 'inputmode="decimal"')}${f("s-risk", "المخاطرة بالصفقة (%)", s.risk, "number", 'step="0.1" inputmode="decimal"')}${f("s-liq", "أدنى سيولة يومية للسهم (مليون ر.س)", s.minLiq, "number", 'inputmode="decimal"')}<button class="btn" data-act="saveset" style="margin-top:14px">حفظ</button><p class="muted" id="saved"></p></div>
  <div class="card"><h2 class="hd" style="margin-bottom:6px">المظهر</h2><div style="display:flex;gap:8px"><button class="fil ${s.theme === "dark" ? "on" : ""}" data-theme="dark">داكن</button><button class="fil ${s.theme === "light" ? "on" : ""}" data-theme="light">فاتح</button></div></div>
  <div class="card"><h2 class="hd" style="margin-bottom:6px">النسخ الاحتياطي</h2><p class="muted" style="margin:0 0 10px">بياناتك (الترشيحات اللي تتابعها وسجل النتائج والإعدادات) محفوظة داخل متصفح جوالك فقط. لو مسحت بيانات المتصفح أو غيّرت الجوال تضيع. "تصدير" يحفظها في ملف تخزنه عندك، و"استيراد" يرجعها منه.</p><button class="btn g" data-act="export">تصدير نسخة (حفظ ملف)</button><button class="btn g" data-act="pickfile" style="margin-top:10px">استيراد نسخة (اختيار ملف)</button><input id="imp" type="file" accept="application/json" style="display:none"></div>
  <div class="card"><h2 class="hd" style="margin-bottom:6px">عن البيانات</h2><p class="muted" style="margin:0">قائمة الأسهم من منصة سهم، رفعها جلال. التصنيف الشرعي يتغير فحدّث القائمة دورياً. التطبيق إشارات فنية للدراسة وليس توصية مالية.</p></div>`;
}

// ───────── التوجيه والأحداث ─────────
function render() {
  const h = location.hash || "#/today", m = h.match(/^#\/d\/(.+)$/), route = m ? "scan" : h.replace("#/", "");
  let html;
  try { html = m ? viewDetail(decodeURIComponent(m[1])) : ({ today: viewToday, scan: viewScan, watch: viewWatch, perf: viewPerf, settings: viewSettings }[route] || viewToday)(); }
  catch (e) { html = `<div class="card" style="color:var(--coral)">خطأ في العرض: ${esc(e.message)}</div>`; }
  $app.innerHTML = html;
  const tabs = [["today", "اليوم", "home"], ["scan", "الرادار", "scan"], ["watch", "المراقبة", "watch"], ["perf", "الأداء", "perf"], ["settings", "الإعدادات", "settings"]];
  $nav.innerHTML = tabs.map(([k, t, i]) => `<a href="#/${k}" class="${k === route ? "on" : ""}"><span>${ic(i, 22)}</span>${t}</a>`).join("");
  const tc = document.querySelector('meta[name=theme-color]'); if (tc) tc.content = S.settings.theme === "light" ? "#F2F0F8" : "#0B0F23";
}
window.addEventListener("hashchange", () => { render(); window.scrollTo(0, 0); });
document.addEventListener("click", async e => {
  const t = e.target.closest("[data-act],[data-tab],[data-ptab],[data-theme],[data-more],[data-go]"); if (!t) return;
  if (t.dataset.act) e.preventDefault();
  if (t.dataset.go) { S.tab = t.dataset.go; S.limit = 30; location.hash = "#/scan"; return render(); }
  if (t.dataset.tab) { S.tab = t.dataset.tab; S.limit = 30; return render(); }
  if (t.dataset.more) { S.limit += 30; return render(); }
  if (t.dataset.ptab) { S.ptab = t.dataset.ptab; return render(); }
  if (t.dataset.theme) { S.settings.theme = t.dataset.theme; document.documentElement.dataset.theme = S.settings.theme; save(); return render(); }
  const a = t.dataset.act;
  if (a === "scan") runScan();
  else if (a === "theme") { S.settings.theme = S.settings.theme === "dark" ? "light" : "dark"; document.documentElement.dataset.theme = S.settings.theme; save(); render(); }
  else if (a === "track") trackPick(t.dataset.s);
  else if (a === "refresh") refreshTracked();
  else if (a === "pickfile") document.getElementById("imp").click();
  else if (a === "fav") { const s = t.dataset.s, i = S.favs.indexOf(s); i < 0 ? S.favs.push(s) : S.favs.splice(i, 1); save(); render(); }
  else if (a === "copy") { const txt = document.getElementById("tkt").textContent; try { await navigator.clipboard.writeText(txt); document.getElementById("cpl").textContent = "تم النسخ"; } catch (er) { document.getElementById("cpl").textContent = "حدد النص وانسخه يدوياً"; } }
  else if (a === "saveset") {
    const g = id => document.getElementById(id).value.trim(), n = (v, d, lo, hi) => { const x = parseFloat(v); return isFinite(x) && x >= lo && x <= hi ? x : d; };
    S.settings.proxy = g("s-proxy"); S.settings.capital = n(g("s-cap"), DEF.capital, 1, 1e9); S.settings.risk = n(g("s-risk"), DEF.risk, 0.1, 10); S.settings.minLiq = n(g("s-liq"), DEF.minLiq, 0, 1000);
    save(); const el = document.getElementById("saved"); if (el) el.textContent = "تم الحفظ.";
  } else if (a === "export") {
    const blob = new Blob([JSON.stringify({ v: 1, settings: S.settings, favs: S.favs, picks: S.picks }, null, 1)], { type: "application/json" }), u = URL.createObjectURL(blob), l = document.createElement("a");
    l.href = u; l.download = "alashum-backup-" + new Date().toISOString().slice(0, 10) + ".json"; l.click(); setTimeout(() => URL.revokeObjectURL(u), 1000);
  }
});
document.addEventListener("change", e => {
  if (e.target.id !== "imp" || !e.target.files[0]) return;
  const rd = new FileReader();
  rd.onload = () => { try { const d = JSON.parse(rd.result); if (d.v !== 1) throw new Error("ملف غير معروف"); S.settings = Object.assign({}, DEF, d.settings); S.favs = d.favs || []; S.picks = d.picks || []; save(); document.documentElement.dataset.theme = S.settings.theme; render(); } catch (er) { alert("تعذر الاستيراد: " + er.message); } };
  rd.readAsText(e.target.files[0]);
});
if (!location.hash) location.hash = "#/today";
render();
if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
})();
