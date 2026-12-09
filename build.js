// يجمع engine/*.js في ملف واحد للمتصفح: node build.js
const fs = require("fs");
const mods = ["indicators", "trend", "clean", "data", "perf", "session", "research"];
let out = "// مولّد تلقائياً من engine/*.js عبر build.js، لا تعدّله يدوياً\n(function(){\nconst M={},C={};\nfunction req(n){n=n.replace(/^.*\\//,'');if(C[n])return C[n].exports;const m={exports:{}};C[n]=m;M[n](m,m.exports,req);return m.exports}\n";
for (const m of mods) out += `M["${m}.js"]=function(module,exports,require){\n${fs.readFileSync("engine/" + m + ".js", "utf8")}\n};\n`;
out += `window.Engine={trend:req("trend.js"),ind:req("indicators.js"),clean:req("clean.js"),data:req("data.js"),perf:req("perf.js"),session:req("session.js"),research:req("research.js")};\n})();\n`;
fs.writeFileSync("engine.bundle.js", out);
console.log("built engine.bundle.js", out.length, "bytes");
