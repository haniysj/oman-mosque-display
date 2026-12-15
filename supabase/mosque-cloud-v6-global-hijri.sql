-- v6: one Hijri date setting for ALL mosques, set by the general administrator.
create table if not exists mosque_private.settings (
  key text primary key,
  value jsonb not null,
  version int not null default 1,
  updated_at timestamptz not null default now()
);
alter table mosque_private.settings enable row level security;
-- the settings table already exists (v3: default_mosque): add a version for change detection
alter table mosque_private.settings add column if not exists version int not null default 1;

create or replace function public.mosque_hijri_get()
returns jsonb language sql stable security definer set search_path to 'mosque_private' as $$
  select jsonb_build_object('value', s.value, 'version', s.version, 'updated_at', s.updated_at)
  from mosque_private.settings s where s.key = 'hijri'
$$;

create or replace function public.mosque_admin_set_hijri(p_password text, p_hijri jsonb)
returns jsonb language plpgsql security definer set search_path to 'mosque_private', 'extensions' as $$
declare v int;
begin
  perform mosque_private.assert_admin(p_password);
  if p_hijri is null or jsonb_typeof(p_hijri) <> 'object' then raise exception 'BAD_HIJRI'; end if;
  insert into mosque_private.settings (key, value) values ('hijri', p_hijri)
  on conflict (key) do update set value = excluded.value, version = mosque_private.settings.version + 1, updated_at = now()
  returning version into v;
  return jsonb_build_object('version', v);
end $$;

-- devices learn of a new Hijri setting with their usual 5-minute check
create or replace function public.mosque_versions(p_code text)
returns jsonb language sql security definer set search_path to 'mosque_private' as $$
  select jsonb_build_object('mosque_version', m.version, 'wilayat_id', m.wilayat_id, 'timetable_version', t.version,
                            'hijri_version', (select s.version from mosque_private.settings s where s.key = 'hijri'))
  from mosque_private.mosques m left join mosque_private.timetables t on t.wilayat_id = m.wilayat_id
  where m.code = p_code
$$;

create or replace function public.mosque_bundle(p_code text)
returns jsonb language sql security definer set search_path to 'mosque_private' as $$
  select jsonb_build_object(
    'mosque', jsonb_build_object('code', m.code, 'name_ar', m.name_ar, 'governorate_id', m.governorate_id, 'wilayat_id', m.wilayat_id,
                                 'config', m.config, 'adhkar', m.adhkar, 'version', m.version, 'updated_at', m.updated_at),
    'timetable', case when t.wilayat_id is null then null else jsonb_build_object(
      'wilayat_id', t.wilayat_id, 'governorate_id', t.governorate_id, 'schedule', t.schedule,
      'calibration', t.calibration, 'version', t.version, 'updated_at', t.updated_at) end,
    'hijri', (select jsonb_build_object('value', s.value, 'version', s.version) from mosque_private.settings s where s.key = 'hijri'))
  from mosque_private.mosques m left join mosque_private.timetables t on t.wilayat_id = m.wilayat_id
  where m.code = p_code
$$;

grant execute on function public.mosque_hijri_get(), public.mosque_admin_set_hijri(text, jsonb) to anon, authenticated;

-- start from the value all mosques already use (changes nothing on screen)
insert into mosque_private.settings (key, value)
values ('hijri', '{"adjustment": -1, "maxAdjustment": 3, "changeAtMaghrib": false, "monthStarts": {}}'::jsonb)
on conflict (key) do nothing;
