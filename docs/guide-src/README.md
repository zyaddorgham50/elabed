# مصدر صفحة "أكواد التجار" في دليل اللوحة

الدليل الأصلي (١٢ صفحة) اتعمل قبل كده، والصفحة دي اتضافت بعديه كصفحة ١٢.
الملفات هنا هي مصدر الصفحة عشان لو احتجت تعدّلها أو تضيف صفحة زيها.

- `page-traders.html` — صفحة A4 (595.9×842.9 نقطة) بنفس ألوان وخطوط الدليل (IBM Plex Sans Arabic).
- `pair.png` — صور اللوحة (تاب أكواد التجار) — بيانات وهمية، مش بيانات المحل.
- `fonts/` — خطوط IBM Plex Sans Arabic (رخصة OFL) من Fontsource.

## إزاي تطلع الصفحة وتحطها في الدليل
```bash
# 1) صفحة PDF من الـHTML (Playwright/Chromium)
python3 - <<'PY'
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':795,'height':1124})
    pg.goto('file:///.../page-traders.html', wait_until='load'); pg.wait_for_timeout(1000)
    pg.pdf(path='page-traders.pdf', width='8.2764in', height='11.7069in',
           print_background=True, margin={'top':'0','bottom':'0','left':'0','right':'0'})
    b.close()
PY
# 2) تركيبها في الدليل عند الصفحة اللي بعدها (start_at=11 يعني تبقى صفحة ١٢)
python3 - <<'PY'
import pymupdf
d=pymupdf.open('docs/abed-panel-guide-2027.pdf')
d.insert_pdf(pymupdf.open('page-traders.pdf'), start_at=11)
d.save('docs/abed-panel-guide-2027.pdf', garbage=3, deflate=True)
PY
```
أرقام الصفحات في الفوتر جزء من الصفحة، فلو ضفت صفحة في النص لازم تعدّل أرقام اللي بعدها
(تغطية الرقم القديم بمستطيل بلون الخلفية `#F6F1E9` ورسم الرقم الجديد بخط `IBMPlexSansArabic-Regular` مقاس ٩).

## دليل صاحب المحل (docs/abed-backend-guide.pdf)

`backend-guide.html` هو مصدر دليل العميل (٨ صفحات A4): إيه الجديد، الدخول والكود، الطلبات والحالات،
أكواد التجار، الصور وتلات أحجام، النسخ الاحتياطي، وأسئلة سريعة. نفس الخلفية والخطوط والألوان بتاعة
دليل اللوحة (بيستخدم نفس مجلد `fonts/`).

```bash
python3 - <<'PY'
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':795,'height':1124})
    pg.goto('file:///.../docs/guide-src/backend-guide.html', wait_until='load'); pg.wait_for_timeout(1000)
    pg.pdf(path='docs/abed-backend-guide.pdf', width='8.2764in', height='11.7069in',
           print_background=True, margin={'top':'0','bottom':'0','left':'0','right':'0'})
    b.close()
PY
```
الصفحات كلها في ملف HTML واحد (كل `<div class="page">` = صفحة). أرقام الصفحات مكتوبة في الفوتر جوه كل صفحة،
فلو ضفت صفحة في النص عدّل أرقام اللي بعدها.
