# الأسهم

تطبيق ويب (PWA) لمسح الفرص وعرضها. النسخة الحالية: فحص جودة بيانات تاسي.

- `index.html`, `app.js`: التطبيق
- `worker/worker.js`: وسيط Cloudflare Worker لتجاوز قيد CORS مع Yahoo
- لا توجد مفاتيح أو توكنات في هذا المستودع، ولا تضع فيه أي مفتاح.

## المحرك (engine/)
- `engine/indicators.js`: EMA/RSI/MACD/ADX/ATR/Stoch بنفس سلوك pandas في جلال العام.
- `engine/trend.js`: التحليل الاتجاهي (JRF) منقول من `analyze_trend_df`.
- `engine/clean.js`: تنظيف شموع تاسي، تصنيف السيولة، وحارس البيانات.
- الاختبارات: `npm test`. اختبار التطابق يقارن JS بمخرجات بايثون على 60 سلسلة (الملف `tests/fixtures.json`، ويتولّد بـ `tests/gen_fixtures.py`).
