-- BGMI Showdown public leaderboard foundation.
-- Run this file once in Supabase Dashboard > SQL Editor > New query.
-- Starter scoring values below are examples; decide and configure final scoring before matches.

create table if not exists public.teams (
    id uuid primary key default gen_random_uuid(),
    team_name text not null unique check (length(trim(team_name)) between 1 and 80),
    team_code text not null unique check (length(trim(team_code)) between 1 and 40),
    mode text not null check (mode in ('squad', 'duo')),
    created_at timestamptz not null default now()
);

create table if not exists public.matches (
    id uuid primary key default gen_random_uuid(),
    match_number integer not null check (match_number > 0),
    mode text not null check (mode in ('squad', 'duo')),
    played_at timestamptz,
    created_at timestamptz not null default now(),
    unique (match_number, mode)
);

create table if not exists public.scoring_settings (
    id smallint primary key check (id = 1),
    kill_points integer not null check (kill_points >= 0),
    placement_points jsonb not null check (jsonb_typeof(placement_points) = 'object'),
    updated_at timestamptz not null default now()
);

insert into public.scoring_settings (id, kill_points, placement_points)
values (1, 1, '{"1":15,"2":12,"3":10,"4":8,"5":6,"6":4,"7":2,"8":1}'::jsonb)
on conflict (id) do nothing;

create table if not exists public.match_results (
    id uuid primary key default gen_random_uuid(),
    match_id uuid not null references public.matches(id) on delete cascade,
    team_id uuid not null references public.teams(id) on delete cascade,
    placement integer not null check (placement > 0),
    kills integer not null default 0 check (kills >= 0),
    is_verified boolean not null default false,
    created_at timestamptz not null default now(),
    unique (match_id, team_id)
);

alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.scoring_settings enable row level security;
alter table public.match_results enable row level security;

drop policy if exists "Public can read teams" on public.teams;
create policy "Public can read teams" on public.teams
    for select to anon, authenticated using (true);

drop policy if exists "Public can read matches" on public.matches;
create policy "Public can read matches" on public.matches
    for select to anon, authenticated using (true);

drop policy if exists "Public can read scoring settings" on public.scoring_settings;
create policy "Public can read scoring settings" on public.scoring_settings
    for select to anon, authenticated using (true);

drop policy if exists "Public can read verified results only" on public.match_results;
create policy "Public can read verified results only" on public.match_results
    for select to anon, authenticated using (is_verified = true);

revoke all on public.teams, public.matches, public.scoring_settings, public.match_results from anon, authenticated;
grant select on public.teams, public.matches, public.scoring_settings, public.match_results to anon, authenticated;
revoke insert, update, delete on public.teams, public.matches, public.scoring_settings, public.match_results from anon, authenticated;

create or replace view public.leaderboard
with (security_invoker = true)
as
select
    t.id as team_id,
    t.team_name,
    t.team_code,
    t.mode,
    count(r.id)::integer as matches_played,
    coalesce(sum(coalesce((s.placement_points ->> r.placement::text)::integer, 0)), 0)::integer as placement_points,
    coalesce(sum(r.kills * s.kill_points), 0)::integer as kill_points,
    (
        coalesce(sum(coalesce((s.placement_points ->> r.placement::text)::integer, 0)), 0)
        + coalesce(sum(r.kills * s.kill_points), 0)
    )::integer as total_points
from public.teams as t
cross join public.scoring_settings as s
left join public.match_results as r on r.team_id = t.id and r.is_verified = true
group by t.id, t.team_name, t.team_code, t.mode, s.kill_points, s.placement_points
having count(r.id) > 0;

grant select on public.leaderboard to anon, authenticated;
