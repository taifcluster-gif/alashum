// Cloudflare Worker: وسيط CORS بسيط لبيانات Yahoo (للأسهم فقط، يقبل مسار الشارت فقط)
export default {
  async fetch(req) {
    const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET", "Cache-Control": "public, max-age=60" };
    const u = new URL(req.url);
    const m = u.pathname.match(/^\/chart\/([A-Za-z0-9.\-^=]{1,15})$/);
    if (!m) return new Response("not found", { status: 404, headers: cors });
    const range = (u.searchParams.get("range") || "1y").replace(/[^0-9a-z]/g, "");
    const interval = (u.searchParams.get("interval") || "1d").replace(/[^0-9a-z]/g, "");
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${m[1]}?range=${range}&interval=${interval}&includePrePost=false`;
    const r = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0" } });
    return new Response(r.body, { status: r.status, headers: { ...cors, "Content-Type": "application/json" } });
  }
};
