"""يولّد شموعاً اصطناعية متنوعة + نتائج جلال العام (المرجع) لمقارنتها مع محرك JS.
التشغيل: python3 tests/gen_fixtures.py /path/to/jalal_scanner_public1.py
"""
import sys, json, importlib.util, random
import numpy as np, pandas as pd

spec = importlib.util.spec_from_file_location("jsp", sys.argv[1])
jsp = importlib.util.module_from_spec(spec); spec.loader.exec_module(jsp)

def series(seed):
    rnd = random.Random(seed); np.random.seed(seed)
    n = rnd.choice([60, 61, 75, 99, 100, 130, 199, 200, 250, 400])
    base = rnd.choice([0.4, 3.0, 12.0, 45.0, 180.0, 900.0])
    drift = rnd.choice([-0.004, -0.001, 0.0, 0.001, 0.003])
    vol = rnd.choice([0.004, 0.012, 0.025, 0.05])
    p = base; rows = []
    flat = rnd.random() < 0.15
    for i in range(n):
        o = p
        ret = 0.0 if (flat and 20 < i < 45) else rnd.gauss(drift, vol)
        c = max(o * (1 + ret), 0.01)
        hi = max(o, c) * (1 + abs(rnd.gauss(0, vol / 2))); lo = min(o, c) * (1 - abs(rnd.gauss(0, vol / 2)))
        if flat and 20 < i < 45: hi = lo = o = c = p
        v = int(abs(rnd.gauss(1e6, 4e5))) if rnd.random() > 0.04 else 0
        if i > n - 3 and rnd.random() < 0.2: v = 0     # شمعة أخيرة ناقصة
        rows.append((o, hi, lo, c, v)); p = c
    idx = pd.bdate_range(end="2026-12-03", periods=n)
    df = pd.DataFrame(rows, columns=["Open", "High", "Low", "Close", "Volume"], index=idx)
    return df

out = []
for seed in range(60):
    df = series(seed)
    r = jsp.analyze_trend_df(df, f"T{seed}", f"T{seed}", kind="us")
    bars = [{"d": str(i.date()), "o": float(x.Open), "h": float(x.High), "l": float(x.Low), "c": float(x.Close), "v": float(x.Volume)} for i, x in df.iterrows()]
    out.append({"seed": seed, "bars": bars, "expected": jsp.sanitize_nan(r)})
json.dump(out, open("tests/fixtures.json", "w"), ensure_ascii=False)
print("fixtures:", len(out), "analyzed:", sum(1 for o in out if o["expected"]))
