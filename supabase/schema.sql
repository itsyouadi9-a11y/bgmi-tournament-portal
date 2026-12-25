
-- =====================================================
-- BGMI SHOWDOWN 2027 - DATABASE SCHEMA
-- Corrected leaderboard view
-- =====================================================

-- 1. TEAMS
create table if not exists public.teams (
    id uuid primary key default gen_random_uuid(),
    team_name text not null unique
        check (length(trim(team_name)) between 1 and 80),
    team_code text not null unique
        check (length(trim(team_code)) between 1 and 40),
    mode text not null
        check (mode in ('squad', 'duo')),
    created_at timestamptz not null default now()
);

-- 2. MATCHES
create table if not exists public.matches (
    id uuid primary key default gen_random_uuid(),
    match_number integer not null check (match_number > 0),
    mode text not null check (mode in ('squad', 'duo')),
    played_at timestamptz,
    created_at timestamptz not null default now(),
    unique (match_number, mode)
);

-- 3. SCORING SETTINGS
create table if not exists public.scoring_settings (
    id smallint primary key check (id = 1),
    kill_points integer not null check (kill_points >= 0),
    placement_points jsonb not null
        check (jsonb_typeof(placement_points) = 'object'),
    updated_at timestamptz not null default now()
);

insert into public.scoring_settings
    (id, kill_points, placement_points)
values
    (1, 1, '{"1":15,"2":12,"3":10,"4":8,"5":6,"6":4,"7":2,"8":1}'::jsonb)
on conflict (id) do nothing;

-- 4. MATCH RESULTS
create table if not exists public.match_results (
    id uuid primary key default gen_random_uuid(),
    match_id uuid not null
        references public.matches(id) on delete cascade,
    team_id uuid not null
        references public.teams(id) on delete cascade,
    placement integer not null check (placement > 0),
    kills integer not null default 0 check (kills >= 0),
    is_verified boolean not null default false,
    created_at timestamptz not null default now(),
    unique (match_id, team_id)
);

-- 5. ADMIN USERS
create table if not exists public.admin_users (
    user_id uuid primary key
        references auth.users(id) on delete cascade,
    added_at timestamptz not null default now()
);

-- 6. ANNOUNCEMENTS
create table if not exists public.announcements (
    id uuid primary key default gen_random_uuid(),
    title text not null
        check (length(trim(title)) between 1 and 120),
    category text not null
        check (category in (
            'match update',
            'schedule change',
            'result',
            'notice'
        )),
    body text not null
        check (length(trim(body)) between 1 and 4000),
    is_published boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 7. SCHEDULE
create table if not exists public.schedule_items (
    id uuid primary key default gen_random_uuid(),
    title text not null
        check (length(trim(title)) between 1 and 120),
    details text not null default '',
    starts_at timestamptz not null,
    sort_order integer not null default 0,
    is_published boolean not null default false,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

-- 8. TOURNAMENT SETTINGS
create table if not exists public.tournament_settings (
    id smallint primary key check (id = 1),
    starts_at timestamptz not null,
    ends_at timestamptz not null
        check (ends_at > starts_at),
    updated_at timestamptz not null default now()
);

insert into public.tournament_settings
    (id, starts_at, ends_at)
values
    (1, '2027-01-10 14:00:00+05:30',
        '2027-01-10 18:00:00+05:30')
on conflict (id) do nothing;

-- 9. ADMIN CHECK FUNCTION
create or replace function public.is_tournament_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
    select exists (
        select 1
        from public.admin_users
        where user_id = (select auth.uid())
    );
$$;

revoke all on function public.is_tournament_admin() from public;
grant execute on function public.is_tournament_admin()
    to authenticated;

-- 10. ENABLE ROW LEVEL SECURITY
alter table public.teams enable row level security;
alter table public.matches enable row level security;
alter table public.scoring_settings enable row level security;
alter table public.match_results enable row level security;
alter table public.admin_users enable row level security;
alter table public.announcements enable row level security;
alter table public.schedule_items enable row level security;
alter table public.tournament_settings enable row level security;

-- 11. TEAMS POLICIES
drop policy if exists "Public can read teams" on public.teams;
create policy "Public can read teams"
on public.teams for select to anon, authenticated
using (true);

drop policy if exists "Admins manage teams" on public.teams;
create policy "Admins manage teams"
on public.teams for all to authenticated
using (public.is_tournament_admin())
with check (public.is_tournament_admin());

-- 12. MATCHES POLICIES
drop policy if exists "Public can read matches" on public.matches;
create policy "Public can read matches"
on public.matches for select to anon, authenticated
using (true);

drop policy if exists "Admins manage matches" on public.matches;
create policy "Admins manage matches"
on public.matches for all to authenticated
using (public.is_tournament_admin())
with check (public.is_tournament_admin());

-- 13. SCORING POLICIES
drop policy if exists "Public can read scoring settings"
on public.scoring_settings;
create policy "Public can read scoring settings"
on public.scoring_settings for select to anon, authenticated
using (true);

drop policy if exists "Admins manage scoring settings"
on public.scoring_settings;
create policy "Admins manage scoring settings"
on public.scoring_settings for all to authenticated
using (public.is_tournament_admin())
with check (public.is_tournament_admin());

-- 14. MATCH RESULTS POLICIES
drop policy if exists "Public can read verified results only"
on public.match_results;
create policy "Public can read verified results only"
on public.match_results for select to anon, authenticated
using (is_verified = true);

drop policy if exists "Admins manage match results"
on public.match_results;
create policy "Admins manage match results"
on public.match_results for all to authenticated
using (public.is_tournament_admin())
with check (public.is_tournament_admin());

-- 15. ADMIN USERS POLICIES
drop policy if exists "Admins can read their own allowlist row"
on public.admin_users;
create policy "Admins can read their own allowlist row"
on public.admin_users for select to authenticated
using (user_id = (select auth.uid()));

-- 16. ANNOUNCEMENT POLICIES
drop policy if exists "Public can read published announcements"
on public.announcements;
create policy "Public can read published announcements"
on public.announcements for select to anon, authenticated
using (is_published = true);

drop policy if exists "Admins manage announcements"
on public.announcements;
create policy "Admins manage announcements"
on public.announcements for all to authenticated
using (public.is_tournament_admin())
with check (public.is_tournament_admin());

-- 17. SCHEDULE POLICIES
drop policy if exists "Public can read published schedule"
on public.schedule_items;
create policy "Public can read published schedule"
on public.schedule_items for select to anon, authenticated
using (is_published = true);

drop policy if exists "Admins manage schedule"
on public.schedule_items;
create policy "Admins manage schedule"
on public.schedule_items for all to authenticated
using (public.is_tournament_admin())
with check (public.is_tournament_admin());

-- 18. TOURNAMENT SETTINGS POLICIES
drop policy if exists "Public can read tournament settings"
on public.tournament_settings;
create policy "Public can read tournament settings"
on public.tournament_settings for select to anon, authenticated
using (true);

drop policy if exists "Admins manage tournament settings"
on public.tournament_settings;
create policy "Admins manage tournament settings"
on public.tournament_settings for all to authenticated
using (public.is_tournament_admin())
with check (public.is_tournament_admin());

-- 19. TABLE PERMISSIONS
revoke all on public.teams, public.matches,
public.scoring_settings, public.match_results,
public.admin_users, public.announcements,
public.schedule_items, public.tournament_settings
from anon, authenticated;

grant select on public.teams, public.matches,
public.scoring_settings, public.match_results,
public.announcements, public.schedule_items,
public.tournament_settings
to anon, authenticated;

grant insert, update, delete on public.teams,
public.matches, public.scoring_settings,
public.match_results, public.announcements,
public.schedule_items, public.tournament_settings
to authenticated;

revoke insert, update, delete on public.teams,
public.matches, public.scoring_settings,
public.match_results, public.admin_users,
public.announcements, public.schedule_items,
public.tournament_settings
from anon;

grant select on public.admin_users to authenticated;

-- 20. LEADERBOARD VIEW
-- IMPORTANT: count() returns BIGINT.
-- Do not cast matches_played to INTEGER.
create or replace view public.leaderboard
with (security_invoker = true)
as
select
    t.id as team_id,
    t.team_name,
    t.team_code,
    t.mode,
    count(r.id) as matches_played,

    coalesce(
        sum(
            coalesce(
                (s.placement_points ->> r.placement::text)::integer,
                0
            )
        ), 0
    )::integer as placement_points,

    coalesce(
        sum(r.kills * s.kill_points), 0
    )::integer as kill_points,

    (
        coalesce(
            sum(
                coalesce(
                    (s.placement_points ->> r.placement::text)::integer,
                    0
                )
            ), 0
        )
        +
        coalesce(sum(r.kills * s.kill_points), 0)
    )::integer as total_points

from public.teams as t
cross join public.scoring_settings as s

left join public.match_results as r
    on r.team_id = t.id
    and r.is_verified = true

group by
    t.id,
    t.team_name,
    t.team_code,
    t.mode,
    s.kill_points,
    s.placement_points

having count(r.id) > 0;

grant select on public.leaderboard to anon, authenticated;

-- =====================================================
-- END OF SCHEMA
-- =====================================================
