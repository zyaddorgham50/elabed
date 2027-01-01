-- ============================================================
--  نسخة احتياطية يومية داخل قاعدة البيانات (pg_cron)
--  كل يوم الساعة ١:١٥ صباحًا UTC (٣:١٥ بتوقيت القاهرة) بناخد صورة كاملة
--  من الجداول، وبنمسح اللي أقدم من ١٤ يوم.
--  مكانها: جدول public.backups (payload جاهز للاسترجاع).
-- ============================================================
create table if not exists public.backups (
  id       bigserial primary key,
  taken_at timestamptz not null default now(),
  kind     text not null default 'daily',
  payload  jsonb not null
);
create index if not exists backups_taken_idx on public.backups (taken_at desc);
alter table public.backups enable row level security;
revoke all on public.backups from anon, authenticated;

create or replace function public.take_backup()
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare bid bigint;
begin
  insert into public.backups (kind, payload)
  values ('daily', jsonb_build_object(
    'taken_at', now(),
    'categories', (select coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) from public.categories c),
    'products',   (select coalesce(jsonb_agg(to_jsonb(p)), '[]'::jsonb) from public.products p),
    'settings',   (select coalesce(jsonb_agg(to_jsonb(s)), '[]'::jsonb) from public.site_settings s),
    'orders',     (select coalesce(jsonb_agg(to_jsonb(o)), '[]'::jsonb) from public.orders o),
    'traders',    (select coalesce(jsonb_agg(to_jsonb(t)), '[]'::jsonb) from public.traders t)
  )) returning id into bid;

  delete from public.backups where taken_at < now() - interval '14 days';
  return bid;
end $$;
revoke all on function public.take_backup() from public, anon, authenticated;

select cron.unschedule('elabed-daily-backup') where exists (select 1 from cron.job where jobname = 'elabed-daily-backup');
select cron.schedule('elabed-daily-backup', '15 1 * * *', $$select public.take_backup()$$);
