# فهرست هوشمند خرید

فهرست خرید خانگی هوشمندی که یاد می‌گیرد چه چیزی کی تمام می‌شود.

این پروژه را یک چرخهٔ چندایجنتیِ خودبهبوددهنده می‌سازد.

## اجرا
- نسخهٔ منتشرشده: https://sma12125-it.github.io/smart-shopping-list/
- محلی: `python3 -m http.server` در ریشهٔ مخزن و باز کردن `http://localhost:8000/`
- تست: `node --test`

ساختار: Pages مستقیم از ریشهٔ شاخهٔ main منتشر می‌شود (`src/suggest.js` قاعدهٔ پیشنهاد، `src/store.js` داده روی دستگاه، `src/catalog.js` کاتالوگ، محل‌ها و تجزیهٔ ورودی، `src/motion.js` فنرها و linear()، `src/app.js` رابط). فونت Vazirmatn با مجوز OFL در `fonts/`. با هر انتشار، `VERSION` در `sw.js` را بالا ببر تا کش گوشی‌ها تازه شود.
