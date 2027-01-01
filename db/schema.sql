-- ============================================================
--  موبليات العبد — قاعدة البيانات (Supabase)
--  ملف واحد يعيد بناء كل حاجة من الصفر: الجداول، الصلاحيات، الدوال.
--  تشغيله مرة تانية آمن (idempotent).
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- من له حق الكتابة ----------
-- كل من في الجدول ده يعتبر "صاحب المحل" ويقدر يعدّل من اللوحة.
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  note       text,
  created_at timestamptz not null default now()
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (select 1 from public.admins a where a.user_id = auth.uid());
$$;
revoke all on function public.is_owner() from public, anon;
grant execute on function public.is_owner() to authenticated;

-- ---------- الأقسام ----------
create table if not exists public.categories (
  id         text primary key,
  name       text not null,
  img        text,
  note       text,
  sort_order int  not null default 0,
  is_active  boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists categories_active_idx on public.categories (is_active, sort_order);

-- ---------- القطع ----------
create table if not exists public.products (
  id           text primary key,
  name         text not null check (char_length(name) between 1 and 200),
  cat          text references public.categories(id) on update cascade on delete set null,
  material     text,
  w            int,
  h            int,
  d            int,
  price_from   numeric check (price_from is null or price_from >= 0),
  price_to     numeric check (price_to   is null or price_to   >= 0),
  days         text,
  imgs         jsonb not null default '[]'::jsonb,
  colors       jsonb not null default '[]'::jsonb,
  descr        text,
  feats        jsonb not null default '[]'::jsonb,
  is_published boolean not null default true,
  sort_order   int not null default 0,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists products_pub_idx  on public.products (is_published, sort_order, created_at);
create index if not exists products_cat_idx  on public.products (cat);
create index if not exists products_updated_idx on public.products (updated_at desc);

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

drop trigger if exists products_touch on public.products;
create trigger products_touch before update on public.products
  for each row execute function public.touch_updated_at();

-- ---------- نصوص الموقع وبيانات التواصل ----------
create table if not exists public.site_settings (
  key        text primary key,
  value      text,
  updated_at timestamptz not null default now()
);

-- ---------- الطلبات ----------
create table if not exists public.orders (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  kind          text not null default 'rfq',           -- rfq | visit | product | calc
  customer_name text check (char_length(coalesce(customer_name,'')) <= 120),
  phone         text check (char_length(coalesce(phone,'')) <= 30),
  details       jsonb not null default '{}'::jsonb,
  message       text check (char_length(coalesce(message,'')) <= 4000),
  status        text not null default 'new',           -- new | contacted | quoted | approved | production | done | canceled
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index if not exists orders_created_idx on public.orders (created_at desc);
create index if not exists orders_phone_idx   on public.orders (phone);
create index if not exists orders_status_idx  on public.orders (status, created_at desc);

drop trigger if exists orders_touch on public.orders;
create trigger orders_touch before update on public.orders
  for each row execute function public.touch_updated_at();

-- توحيد رقم الموبايل: الأرقام العربية (٠١٢٣) والفارسية (۰۱۲۳) والمسافات والشرطات
-- بتتحول لأرقام إنجليزي قبل الحفظ، عشان زرار واتساب في اللوحة يشتغل دايمًا.
create or replace function public.orders_norm_phone()
returns trigger language plpgsql as $$
begin
  if new.phone is not null then
    new.phone := translate(new.phone, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789');
    new.phone := regexp_replace(new.phone, '[^\d+]', '', 'g');
  end if;
  return new;
end $$;

drop trigger if exists orders_norm on public.orders;
create trigger orders_norm before insert or update on public.orders
  for each row execute function public.orders_norm_phone();

-- تصليح الصفوف القديمة اللي اتسجلت بأرقام عربية (آمن لو اتشغل أكتر من مرة)
update public.orders
   set phone = regexp_replace(translate(phone, '٠١٢٣٤٥٦٧٨٩۰۱۲۳۴۵۶۷۸۹', '01234567890123456789'), '[^\d+]', '', 'g')
 where phone ~ '[٠-٩۰-۹]';

-- حد بسيط ضد السبام: أقصى ٥ طلبات في الساعة من نفس الرقم
create or replace function public.orders_rate_limit()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  if coalesce(new.phone,'') = '' then return new; end if;
  -- قفل على رقم الموبايل نفسه: الطلبات المتزامنة من نفس الرقم بتتنفذ واحدة ورا التانية،
  -- فمحدش بيقدر يعدّي الحد بطلبات متوازية.
  perform pg_advisory_xact_lock(hashtext('elabed-order:' || new.phone));
  select count(*) into n from public.orders
   where phone = new.phone and created_at > now() - interval '1 hour';
  if n >= 5 then
    raise exception 'too many orders from this phone' using errcode = 'check_violation';
  end if;
  return new;
end $$;

drop trigger if exists orders_rate on public.orders;
create trigger orders_rate before insert on public.orders
  for each row execute function public.orders_rate_limit();

-- ---------- الصلاحيات (RLS) ----------
alter table public.categories    enable row level security;
alter table public.products      enable row level security;
alter table public.site_settings enable row level security;
alter table public.orders        enable row level security;

-- قراءة عامة: بس المنشور
drop policy if exists categories_read on public.categories;
create policy categories_read on public.categories
  for select to anon, authenticated using (is_active);

drop policy if exists products_read on public.products;
create policy products_read on public.products
  for select to anon, authenticated using (is_published);

drop policy if exists settings_read on public.site_settings;
create policy settings_read on public.site_settings
  for select to anon, authenticated using (true);

-- كتابة: صاحب المحل بس
drop policy if exists categories_write on public.categories;
create policy categories_write on public.categories
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

drop policy if exists products_write on public.products;
create policy products_write on public.products
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

drop policy if exists settings_write on public.site_settings;
create policy settings_write on public.site_settings
  for all to authenticated using (public.is_owner()) with check (public.is_owner());

-- الطلبات: أي حد يقدر يبعت طلب، وصاحب المحل بس يقدر يقرأ ويعدّل
drop policy if exists orders_insert on public.orders;
create policy orders_insert on public.orders
  for insert to anon, authenticated with check (true);

drop policy if exists orders_owner_read on public.orders;
create policy orders_owner_read on public.orders
  for select to authenticated using (public.is_owner());

drop policy if exists orders_owner_update on public.orders;
create policy orders_owner_update on public.orders
  for update to authenticated using (public.is_owner()) with check (public.is_owner());

drop policy if exists orders_owner_delete on public.orders;
create policy orders_owner_delete on public.orders
  for delete to authenticated using (public.is_owner());

-- ---------- الموقع العام: طلب واحد بيرجّع كل حاجة ----------
create or replace function public.site_catalog()
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from public.site_settings), '{}'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'img', c.img, 'note', c.note) order by c.sort_order, c.id)
      from public.categories c where c.is_active), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'cat', p.cat, 'material', p.material,
        'w', p.w, 'h', p.h, 'd', p.d,
        'price', jsonb_build_array(coalesce(p.price_from,0), coalesce(p.price_to,0)),
        'days', p.days, 'imgs', p.imgs, 'colors', p.colors, 'desc', p.descr,
        'feats', p.feats, 'visible', p.is_published) order by p.sort_order, p.created_at)
      from public.products p where p.is_published), '[]'::jsonb)
  );
$$;
revoke all on function public.site_catalog() from public;
grant execute on function public.site_catalog() to anon, authenticated;

-- ---------- اللوحة: نفس الحاجة + المخفي + الطلبات ----------
create or replace function public.panel_catalog()
returns jsonb
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if not public.is_owner() then
    raise exception 'not allowed' using errcode = 'insufficient_privilege';
  end if;
  return jsonb_build_object(
    'settings', coalesce((select jsonb_object_agg(key, value) from public.site_settings), '{}'::jsonb),
    'categories', coalesce((select jsonb_agg(jsonb_build_object(
        'id', c.id, 'name', c.name, 'img', c.img, 'note', c.note, 'active', c.is_active, 'sort', c.sort_order)
        order by c.sort_order, c.id) from public.categories c), '[]'::jsonb),
    'products', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'cat', p.cat, 'material', p.material,
        'w', p.w, 'h', p.h, 'd', p.d,
        'price', jsonb_build_array(coalesce(p.price_from,0), coalesce(p.price_to,0)),
        'days', p.days, 'imgs', p.imgs, 'colors', p.colors, 'desc', p.descr,
        'feats', p.feats, 'visible', p.is_published, 'sort', p.sort_order) order by p.sort_order, p.created_at)
      from public.products p), '[]'::jsonb),
    'orders', coalesce((select jsonb_agg(jsonb_build_object(
        'code', o.code, 'kind', o.kind, 'name', o.customer_name, 'phone', o.phone,
        'details', o.details, 'message', o.message, 'status', o.status, 'at', o.created_at)
        order by o.created_at desc) from (select * from public.orders order by created_at desc limit 200) o), '[]'::jsonb)
  );
end $$;
revoke all on function public.panel_catalog() from public, anon;
grant execute on function public.panel_catalog() to authenticated;

-- ---------- تتبع الطلب بكوده (بدون ما يبان غيره) ----------
create or replace function public.track_order(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
    'code', o.code, 'kind', o.kind, 'status', o.status,
    'piece', coalesce(o.details->>'piece', o.details->>'service', ''),
    'at', o.updated_at,          -- آخر تحديث للحالة (كان created_at)
    'created', o.created_at)
  from public.orders o
  where upper(o.code) = upper(trim(p_code))
  limit 1;
$$;
revoke all on function public.track_order(text) from public;
grant execute on function public.track_order(text) to anon, authenticated;

-- ---------- التخزين (صور) ----------
insert into storage.buckets (id, name, public)
values ('media', 'media', true)
on conflict (id) do update set public = true;

drop policy if exists media_read on storage.objects;
create policy media_read on storage.objects
  for select to anon, authenticated using (bucket_id = 'media');

drop policy if exists media_write on storage.objects;
create policy media_write on storage.objects
  for insert to authenticated with check (bucket_id = 'media' and public.is_owner());

drop policy if exists media_update on storage.objects;
create policy media_update on storage.objects
  for update to authenticated using (bucket_id = 'media' and public.is_owner());

drop policy if exists media_delete on storage.objects;
create policy media_delete on storage.objects
  for delete to authenticated using (bucket_id = 'media' and public.is_owner());

-- ============================================================
--  أكواد التجار — نفس محتوى db/traders.sql (متكرر عشان إعادة البناء تشملها)
-- ============================================================

create table if not exists public.traders (
  id         uuid primary key default gen_random_uuid(),
  code       text not null unique check (char_length(btrim(code)) between 3 and 40),
  name       text not null check (char_length(btrim(name)) between 1 and 120),
  kind       text not null default 'نجار',          -- نجار | مهندس | تاجر
  discount   int  not null default 0 check (discount between 0 and 90),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists traders_active_idx on public.traders (active, code);

drop trigger if exists traders_touch on public.traders;
create trigger traders_touch before update on public.traders
  for each row execute function public.touch_updated_at();

-- ---------- الصلاحيات ----------
alter table public.traders enable row level security;
-- مفيش أي سياسة للزائر: الجدول ده مش بيتقري بالـanon key خالص
revoke all on public.traders from anon;

drop policy if exists traders_owner_all on public.traders;
create policy traders_owner_all on public.traders
  for all to authenticated
  using (public.is_owner())
  with check (public.is_owner());

-- ---------- التحقق من كود واحد ----------
-- بترجّع الاسم والنوع والخصم للكود الفعّال بس. كود غلط أو موقوف = null.
create or replace function public.trader_check(p_code text)
returns jsonb
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select jsonb_build_object(
           'name',     t.name,
           'kind',     coalesce(t.kind, ''),
           'discount', t.discount)
  from public.traders t
  where t.active
    and upper(t.code) = upper(btrim(coalesce(p_code, '')))
  limit 1;
$$;
revoke all on function public.trader_check(text) from public;
grant execute on function public.trader_check(text) to anon, authenticated;

-- ---------- الأكواد اللي المصنع شغال بيها ----------
-- do nothing: لو صاحب المحل عدّل النسبة بعدين، تشغيل الملف تاني مش بيرجّعها.
insert into public.traders (code, name, kind, discount, active) values
  ('NAJJAR-01', 'ورشة النور', 'نجار',  12, true),
  ('ENG-01',    'م. أحمد',   'مهندس', 10, true)
on conflict (code) do nothing;
