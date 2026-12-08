(function () {
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let list = [], results = {}, tab = "e", report = "", stopFlag = false;
  try { $("proxy").value = localStorage.getItem("proxy") || ""; } catch (e) {}
  const esc = s => String(s).replace(/[&<>]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]));

  function render() {
    $("rows").innerHTML = list.filter(x => x.g === tab && results[x.s]).map(x => {
      const r = results[x.s], bad = r.status !== "ok" || r.ohlc || r.jumps;
      return `<tr class="${bad ? "bad" : ""}"><td>${esc(x.n)}<br><small dir="ltr">${x.s}</small></td><td dir="ltr">${r.bars ?? "-"}</td><td dir="ltr">${r.missing ?? "-"}</td><td dir="ltr">${r.zero ?? "-"}</td><td dir="ltr">${r.val ?? "-"}</td><td dir="ltr">${x.p}%</td></tr>`;
    }).join("");
  }
  $("t-e").onclick = () => { tab = "e"; $("t-e").className = "on"; $("t-f").className = ""; render(); };
  $("t-f").onclick = () => { tab = "f"; $("t-f").className = "on"; $("t-e").className = ""; render(); };
  $("stop").onclick = () => { stopFlag = true; };

  async function fetchRetry(proxy, sym, stats) {
    for (let a = 0; a < 4; a++) {
      stats.requests++;
      try {
        const r = await fetch(`${proxy.replace(/\/$/, "")}/chart/${encodeURIComponent(sym)}?range=1y&interval=1d`);
        stats.codes[r.status] = (stats.codes[r.status] || 0) + 1;
        if (r.ok) return await r.json();
        if (r.status === 404) throw new Error("HTTP 404");
        if (r.status !== 429 && r.status < 500) throw new Error("HTTP " + r.status);
      } catch (e) {
        if (/HTTP 4(04|0\d)/.test(e.message) && !/429/.test(e.message)) throw e;
        stats.codes.net = (stats.codes.net || 0) + (/HTTP/.test(e.message) ? 0 : 1);
      }
      if (a < 3) { stats.retries++; await sleep(1000 * Math.pow(2, a)); }
    }
    throw new Error("فشل بعد 4 محاولات");
  }

  $("run").onclick = async () => {
    const proxy = $("proxy").value.trim();
    if (!/^https:\/\//.test(proxy)) { $("msg").textContent = "اكتب رابط الوسيط أولاً."; return; }
    try { localStorage.setItem("proxy", proxy); } catch (e) {}
    const bs = Math.max(1, Math.min(20, +$("bs").value || 6)), dl = Math.max(0, +$("dl").value || 0);
    $("run").disabled = true; $("stop").disabled = false; stopFlag = false; results = {}; $("sum").hidden = true;
    if (!list.length) { try { list = await (await fetch("saudi.json")).json(); } catch (e) { $("msg").textContent = "تعذر تحميل القائمة."; $("run").disabled = false; return; } }
    const stats = { requests: 0, retries: 0, codes: {}, failed: [] }, t0 = Date.now(), now = Date.now();
    let done = 0;
    for (let i = 0; i < list.length && !stopFlag; i += bs) {
      await Promise.all(list.slice(i, i + bs).map(async x => {
        try { results[x.s] = analyzeDaily(await fetchRetry(proxy, x.s, stats), now); }
        catch (e) { results[x.s] = { status: "خطأ: " + e.message }; stats.failed.push(x.s); }
        done++;
      }));
      $("pg").style.width = Math.round(done / list.length * 100) + "%";
      $("msg").textContent = `تم ${done} من ${list.length}`;
      render();
      if (dl) await sleep(dl);
    }
    const sec = (Date.now() - t0) / 1000;
    const ok = list.filter(x => results[x.s] && results[x.s].status === "ok");
    const zc = {}; ok.forEach(x => (results[x.s].zdates || []).forEach(d => zc[d] = (zc[d] || 0) + 1));
    const zl = Object.entries(zc).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([d, n]) => `${d} (${n} رمزاً)`).join("، ") || "لا يوجد";
    const miss = ok.length ? (ok.reduce((s, x) => s + results[x.s].missing, 0) / ok.length).toFixed(1) : "-";
    const lines = [
      stopFlag ? "تم الإيقاف يدوياً" : "انتهى المسح",
      `الرموز: ${done} من ${list.length}، نجح ${ok.length}، فشل ${stats.failed.length}`,
      `الطلبات: ${stats.requests}، إعادة محاولة: ${stats.retries}، المدة: ${sec.toFixed(0)} ثانية`,
      `أكواد الاستجابة: ${JSON.stringify(stats.codes)}`,
      `حجم الدفعة ${bs}، الفاصل ${dl} مللي ثانية`,
      `متوسط الأيام الناقصة: ${miss}`,
      `تواريخ الحجم الصفر الأكثر تكراراً: ${zl}`,
      `فشلت: ${stats.failed.join(" ") || "لا يوجد"}`
    ];
    report = lines.join("\n") + "\n\n" + list.filter(x => results[x.s]).map(x => { const r = results[x.s]; return `${x.s} ${x.n} [${x.g === "f" ? "ريت/صندوق" : "سهم"}] شموع ${r.bars} ناقص ${r.missing} حجم صفر ${r.zero} سيولة ${r.val}م ${r.status}`; }).join("\n");
    $("sumtxt").textContent = lines.join("\n"); $("sum").hidden = false;
    $("run").disabled = false; $("stop").disabled = true; render();
  };
  $("copy").onclick = async () => { try { await navigator.clipboard.writeText(report); $("copy").textContent = "تم النسخ"; } catch (e) { $("copy").textContent = "ما اننسخ، حدد النص يدوياً"; } };
})();
