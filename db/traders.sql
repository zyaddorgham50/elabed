-- ============================================================
--  أكواد التجار (نجارين ومهندسين) — في الداتابيز بدل ما تكون في صفحة الموقع
--  الجدول مقفول: صاحب المحل بس يقرأ ويكتب. الزائر بياخد النتيجة من دالة
--  واحدة بترجّع كود واحد بس (اسم + نسبة الخصم)، ومش بتقدر تعرض القائمة.
--  الملف آمن لو اتشغل أكتر من مرة.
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
