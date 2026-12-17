-- Gezinshub · databank-opzet
-- Eén keer uitvoeren in het NIEUWE Supabase-project van de gezinshub
-- (Supabase > SQL Editor > New query > plakken > Run). Niet in het Studio-project.

-- Een gezin, met een code om iemand uit te nodigen
create table if not exists public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text not null unique default upper(substr(md5(gen_random_uuid()::text), 1, 8)),
  created_at timestamptz not null default now()
);

-- Wie bij welk gezin hoort
create table if not exists public.household_members (
  household_id uuid not null references public.households on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  role text not null default 'lid',
  created_at timestamptz not null default now(),
  primary key (household_id, user_id)
);

-- De gegevens van de hub: één rij per onderdeel (weekmenu, boodschappen, agenda, ...)
create table if not exists public.hub_docs (
  household_id uuid not null references public.households on delete cascade,
  key text not null,
  value jsonb,
  updated_by uuid references auth.users on delete set null,
  updated_at timestamptz not null default now(),
  primary key (household_id, key)
);

create or replace function public.touch_updated_at() returns trigger
language plpgsql as $$ begin new.updated_at = now(); return new; end $$;
drop trigger if exists hub_docs_touch on public.hub_docs;
create trigger hub_docs_touch before update on public.hub_docs
  for each row execute function public.touch_updated_at();

-- Hoort de ingelogde persoon bij dit gezin?
create or replace function public.is_member(h uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id = h and user_id = auth.uid())
$$;

alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.hub_docs enable row level security;

drop policy if exists "leden zien hun gezin" on public.households;
create policy "leden zien hun gezin" on public.households
  for select to authenticated using (public.is_member(id));

drop policy if exists "leden zien elkaar" on public.household_members;
create policy "leden zien elkaar" on public.household_members
  for select to authenticated using (public.is_member(household_id));

drop policy if exists "leden lezen" on public.hub_docs;
create policy "leden lezen" on public.hub_docs
  for select to authenticated using (public.is_member(household_id));
drop policy if exists "leden schrijven" on public.hub_docs;
create policy "leden schrijven" on public.hub_docs
  for insert to authenticated with check (public.is_member(household_id) and updated_by = auth.uid());
drop policy if exists "leden wijzigen" on public.hub_docs;
create policy "leden wijzigen" on public.hub_docs
  for update to authenticated using (public.is_member(household_id))
  with check (public.is_member(household_id) and updated_by = auth.uid());
drop policy if exists "leden wissen" on public.hub_docs;
create policy "leden wissen" on public.hub_docs
  for delete to authenticated using (public.is_member(household_id));

-- Een gezin aanmaken (de maker wordt meteen lid)
create or replace function public.create_household(p_name text) returns public.households
language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'Je bent niet ingelogd'; end if;
  insert into households(name) values (coalesce(nullif(trim(p_name), ''), 'Ons gezin')) returning * into h;
  insert into household_members(household_id, user_id, role) values (h.id, auth.uid(), 'eigenaar');
  return h;
end $$;

-- Meedoen met een gezin via de gezinscode
create or replace function public.join_household(p_code text) returns public.households
language plpgsql security definer set search_path = public as $$
declare h households;
begin
  if auth.uid() is null then raise exception 'Je bent niet ingelogd'; end if;
  select * into h from households where invite_code = upper(trim(p_code));
  if not found then raise exception 'Die gezinscode kennen we niet'; end if;
  insert into household_members(household_id, user_id) values (h.id, auth.uid())
    on conflict do nothing;
  return h;
end $$;

revoke all on function public.create_household(text) from public, anon;
revoke all on function public.join_household(text) from public, anon;
revoke all on function public.is_member(uuid) from public, anon;
grant execute on function public.create_household(text) to authenticated;
grant execute on function public.join_household(text) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;

-- Toegang voor ingelogde gebruikers (de regels hierboven bepalen wat ze echt zien)
grant select on public.households, public.household_members to authenticated;
grant select, insert, update, delete on public.hub_docs to authenticated;
revoke all on public.households, public.household_members, public.hub_docs from anon;

-- Live bijwerken: wat Saartje aanpast, zie jij meteen
do $$ begin
  alter publication supabase_realtime add table public.hub_docs;
exception when duplicate_object then null; end $$;

-- Foto's (eigen foto's bij fijne momenten en uitjes): een privé opslag, met één map per gezin.
-- Het pad van elke foto begint met het id van het gezin, bv. <gezin>/<foto>.jpg. Alleen leden van dat gezin kunnen ze zien, toevoegen of weghalen.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.is_member_path(p text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from household_members where household_id::text = split_part(p, '/', 1) and user_id = auth.uid())
$$;
revoke all on function public.is_member_path(text) from public, anon;
grant execute on function public.is_member_path(text) to authenticated;

drop policy if exists "gezin ziet eigen fotos" on storage.objects;
create policy "gezin ziet eigen fotos" on storage.objects
  for select to authenticated using (bucket_id = 'fotos' and public.is_member_path(name));
drop policy if exists "gezin voegt fotos toe" on storage.objects;
create policy "gezin voegt fotos toe" on storage.objects
  for insert to authenticated with check (bucket_id = 'fotos' and public.is_member_path(name));
drop policy if exists "gezin haalt fotos weg" on storage.objects;
create policy "gezin haalt fotos weg" on storage.objects
  for delete to authenticated using (bucket_id = 'fotos' and public.is_member_path(name));
