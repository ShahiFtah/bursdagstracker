-- Lås databasen: bare innloggede brukere med e-post i «allowed_emails» kan se og endre listen.
-- Kjør dette i Supabase → SQL Editor ETTER at innloggingen er deployet og du har testet at du kommer inn.
-- E-postjobben kl. 08:00 bruker secret-nøkkelen og påvirkes ikke.

-- 1. Hvem som får tilgang
create table if not exists public.allowed_emails (
  email text primary key
);
alter table public.allowed_emails enable row level security; -- ingen regler: bare serveren kan lese den

insert into public.allowed_emails (email) values
  ('shahi55@outlook.com')
  -- , ('noen.annen@eksempel.no')   -- legg til familien her senere
on conflict do nothing;

-- 2. Hjelpefunksjon som sjekker e-posten til den som er innlogget
create or replace function public.is_allowed()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.allowed_emails
    where lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.is_allowed() from public, anon;
grant execute on function public.is_allowed() to authenticated;

-- 3. Lås tabellen med bursdager
alter table public.people enable row level security;

drop policy if exists "godkjente kan lese"       on public.people;
drop policy if exists "godkjente kan legge til"  on public.people;
drop policy if exists "godkjente kan endre"      on public.people;
drop policy if exists "godkjente kan slette"     on public.people;

create policy "godkjente kan lese"      on public.people for select to authenticated using (public.is_allowed());
create policy "godkjente kan legge til" on public.people for insert to authenticated with check (public.is_allowed());
create policy "godkjente kan endre"     on public.people for update to authenticated using (public.is_allowed()) with check (public.is_allowed());
create policy "godkjente kan slette"    on public.people for delete to authenticated using (public.is_allowed());

-- Sjekk: denne skal vise «true» for people og allowed_emails
select relname as tabell, relrowsecurity as laast
from pg_class where relname in ('people', 'allowed_emails');
