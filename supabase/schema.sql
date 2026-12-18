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

-- Meldingen (web push): per gsm één rij met het adres waar de melding naartoe moet.
-- Iedereen beheert alleen zijn eigen rijen. Versturen gaat via api/push.js met de login van wie de melding stuurt:
-- push_targets geeft de adressen van de andere leden van het eigen gezin, push_forget ruimt een adres op dat niet meer werkt.
create table if not exists public.push_subs (
  endpoint text primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  household_id uuid not null references public.households(id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
alter table public.push_subs enable row level security;
revoke all on public.push_subs from anon;
grant select, insert, update, delete on public.push_subs to authenticated;
drop policy if exists "eigen meldingen lezen" on public.push_subs;
create policy "eigen meldingen lezen" on public.push_subs for select to authenticated using (user_id = auth.uid());
drop policy if exists "eigen meldingen toevoegen" on public.push_subs;
create policy "eigen meldingen toevoegen" on public.push_subs for insert to authenticated with check (user_id = auth.uid() and public.is_member(household_id));
drop policy if exists "eigen meldingen aanpassen" on public.push_subs;
create policy "eigen meldingen aanpassen" on public.push_subs for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid() and public.is_member(household_id));
drop policy if exists "eigen meldingen weghalen" on public.push_subs;
create policy "eigen meldingen weghalen" on public.push_subs for delete to authenticated using (user_id = auth.uid());

create or replace function public.push_targets(hh uuid)
returns table (endpoint text, p256dh text, auth text, user_id uuid)
language sql stable security definer set search_path = public as $$
  select s.endpoint, s.p256dh, s.auth, s.user_id from push_subs s
  where s.household_id = hh and s.user_id <> auth.uid() and public.is_member(hh)
$$;
revoke all on function public.push_targets(uuid) from public, anon;
grant execute on function public.push_targets(uuid) to authenticated;

create or replace function public.push_forget(ep text)
returns void language sql security definer set search_path = public as $$
  delete from push_subs where endpoint = ep and public.is_member(household_id)
$$;
revoke all on function public.push_forget(text) from public, anon;
grant execute on function public.push_forget(text) to authenticated;

-- Geplande meldingen (18 december 2026): elke avond kijkt api/afvalmelding.js (Vercel Cron) of er morgen afval opgehaald wordt.
-- Die functie heeft geen login van een gezinslid. Ze bewijst zich met een geheim dat enkel hier en in Vercel (CRON_SECRET) staat.
-- Niemand kan dit geheim lezen via de app (geen rechten voor anon of authenticated); enkel jij ziet het in de SQL Editor.
create table if not exists public.hub_secrets (name text primary key, value text not null);
alter table public.hub_secrets enable row level security;
revoke all on public.hub_secrets from public, anon, authenticated;
insert into public.hub_secrets (name, value)
  values ('cron', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
  on conflict (name) do nothing;

create or replace function public.cron_ok(p_secret text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from hub_secrets where name = 'cron' and length(coalesce(p_secret, '')) >= 32 and value = p_secret)
$$;
revoke all on function public.cron_ok(text) from public, anon, authenticated;

-- Per gezin: het afvaladres (hub_docs 'afval') en de gsm's met meldingen aan.
create or replace function public.afval_targets(p_secret text)
returns table (household_id uuid, afval jsonb, endpoint text, p256dh text, auth text)
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.cron_ok(p_secret) then raise exception 'geen toegang'; end if;
  return query
    select d.household_id, d.value, s.endpoint, s.p256dh, s.auth
    from hub_docs d join push_subs s on s.household_id = d.household_id
    where d.key = 'afval';
end $$;
revoke all on function public.afval_targets(text) from public, authenticated;
grant execute on function public.afval_targets(text) to anon;

-- Een adres dat niet meer werkt (gsm vervangen, app verwijderd) opruimen.
create or replace function public.cron_forget(p_secret text, ep text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.cron_ok(p_secret) then raise exception 'geen toegang'; end if;
  delete from push_subs where endpoint = ep;
end $$;
revoke all on function public.cron_forget(text, text) from public, authenticated;
grant execute on function public.cron_forget(text, text) to anon;

-- Dit geheim plak je één keer in Vercel als omgevingsvariabele CRON_SECRET:
select value as cron_secret from public.hub_secrets where name = 'cron';
