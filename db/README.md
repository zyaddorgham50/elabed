# قاعدة البيانات — موبليات العبد

الموقع بيقرأ من Supabase، واللوحة بتكتب فيها. الملفات هنا هي مصدر الحقيقة للسيرفر.

## الملفات
- `schema.sql` — الجداول + الصلاحيات (RLS) + الدوال. تشغيله آمن أكثر من مرة.
- `seed.py` — بيزرع الكتالوج من `content.json` (النسخة القديمة) لو احتجت تعيد الترحيل.
- `traders.sql` — أكواد التجار (نجارين ومهندسين) ودالة التحقق منها. نفس المحتوى موجود في آخر `schema.sql`.
- `backup.sql` — النسخة الاحتياطية اليومية جوه قاعدة البيانات (pg_cron).

## الأمان
- القراءة العامة: القطع المنشورة بس، والأقسام النشطة، ونصوص الموقع.
- الكتابة: صاحب المحل بس (المستخدمين اللي في جدول `public.admins`).
- الطلبات: أي زائر يقدر يبعت طلب، وصاحب المحل بس يقدر يقراها.
- أكواد التجار: جدول `public.traders` مقفول تمامًا على الزائر (مفيش أي صلاحية للـanon). الزائر بياخد
  نتيجة كود واحد بس من الدالة `public.trader_check(code)` — بترجّع الاسم والنسبة للكود الفعّال،
  وأي كود غلط أو موقوف بترجّع `null`. مفيش أي طريقة تسحب بيها قائمة الأكواد.
- الصور: bucket اسمه `media` — قراءة عامة، كتابة لصاحب المحل بس.

## النسخ الاحتياطي
1. **جوه قاعدة البيانات:** كل يوم ٣:١٥ ص (توقيت القاهرة) `public.take_backup()` بتحفظ صورة كاملة
   من الأقسام والقطع والنصوص والطلبات في جدول `public.backups`، وبتشيل اللي أقدم من ١٤ يوم.
2. **برة قاعدة البيانات:** GitHub Actions (`.github/workflows/db-backup.yml`) بياخد dump كل يوم
   ٣:٢٠ ص ويرفعه artifact في الريبو باسم `db-backup-<run id>`، محفوظ ٩٠ يوم.

### إرجاع نسخة
```sql
-- شوف النسخ الموجودة
select id, taken_at from public.backups order by id desc;
-- رجّع نسخة (مثال id = 1) — خد نسخة من الوضع الحالي الأول
select public.take_backup();
begin;
delete from public.products;
insert into public.products select * from jsonb_populate_recordset(null::public.products, (select payload->'products' from public.backups where id = 1));
-- نفس الفكرة مع categories / site_settings / orders
commit;
```

## ملاحظة
`db/catalogue-seed.json` هو نسخة الكتالوج وقت الترحيل، بيستخدمه `seed.py` بس.
الموقع مبقاش بيقرأ من ملفات محلية — كل حاجة من قاعدة البيانات.
