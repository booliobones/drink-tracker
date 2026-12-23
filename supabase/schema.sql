-- Run once in the Supabase SQL Editor.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade default auth.uid(),
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now()
);

create table public.drinks (
  user_id uuid not null references auth.users on delete cascade default auth.uid(),
  client_id bigint not null,
  type text not null,
  description text,
  timestamp timestamptz not null,
  effective_date date not null,
  tz_offset smallint check (tz_offset between -840 and 720), -- minutes behind UTC when logged; null = New York
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  primary key (user_id, client_id)
);

-- Newer projects don't auto-grant table access to the API roles; RLS below then narrows it per row.
grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.drinks to authenticated;

alter table public.profiles enable row level security;
alter table public.drinks enable row level security;

create policy "own profile read" on public.profiles for select using (id = auth.uid());
create policy "own profile insert" on public.profiles for insert with check (id = auth.uid());
create policy "own profile update" on public.profiles for update using (id = auth.uid());
create policy "own profile delete" on public.profiles for delete using (id = auth.uid());

create policy "own drinks read" on public.drinks for select using (user_id = auth.uid());
create policy "own drinks insert" on public.drinks for insert with check (user_id = auth.uid());
create policy "own drinks update" on public.drinks for update using (user_id = auth.uid());
create policy "own drinks delete" on public.drinks for delete using (user_id = auth.uid());

-- Everyone signed in shares one board. Only aggregate totals leave this function; raw drinks stay private.
create function public.get_leaderboard(p_start date, p_end date)
returns table (user_id uuid, display_name text, total bigint)
language sql security definer set search_path = public stable as $$
  select p.id, p.display_name, count(d.client_id)
  from profiles p
  left join drinks d
    on d.user_id = p.id
   and d.deleted_at is null
   and d.effective_date between p_start and p_end
  where auth.uid() is not null
  group by p.id, p.display_name
  order by 3 desc, p.display_name;
$$;

revoke execute on function public.get_leaderboard(date, date) from public, anon;
grant execute on function public.get_leaderboard(date, date) to authenticated;

-- Weeks (Monday start) in the range where each person had the most drinks; ties all get the win.
create function public.get_weeks_won(p_start date, p_end date)
returns table (user_id uuid, display_name text, weeks_won bigint)
language sql security definer set search_path = public stable as $$
  with weekly as (
    select d.user_id, date_trunc('week', d.effective_date::timestamp)::date as week, count(*) as n
    from drinks d
    where d.deleted_at is null
      and d.effective_date between p_start and p_end
    group by 1, 2
  ),
  winners as (
    select w.user_id, w.week
    from weekly w
    where w.n = (select max(x.n) from weekly x where x.week = w.week)
  )
  select p.id, p.display_name, count(wi.week)
  from profiles p
  left join winners wi on wi.user_id = p.id
  where auth.uid() is not null
  group by p.id, p.display_name
  order by 3 desc, p.display_name;
$$;

revoke execute on function public.get_weeks_won(date, date) from public, anon;
grant execute on function public.get_weeks_won(date, date) to authenticated;

-- Hall of fame: one all-time holder per record. Ties go to whoever set it first.
-- Dry streaks only count gaps between two drinking days, so an account that stops logging can't win it.
create function public.get_hall_of_fame()
returns table (record text, user_id uuid, display_name text, value int, start_date date, end_date date)
language sql security definer set search_path = public stable as $$
  with live as (
    select d.user_id, d.type, d.effective_date
    from drinks d join profiles p on p.id = d.user_id
    where d.deleted_at is null
  ),
  days as (
    select user_id, effective_date as day, count(*) as n, count(*) filter (where type = 'shot') as shots
    from live group by 1, 2
  ),
  weeks as (
    select user_id, date_trunc('week', effective_date::timestamp)::date as wk, count(*) as n
    from live group by 1, 2
  ),
  islands as (
    select user_id, day, day - (row_number() over (partition by user_id order by day))::int as grp from days
  ),
  streaks as (
    select user_id, min(day) as s, max(day) as e, count(*) as n from islands group by user_id, grp
  ),
  gaps as (
    select user_id, day + 1 as s, lead(day) over (partition by user_id order by day) - 1 as e from days
  ),
  candidates as (
    select 'day' as record, user_id, n::int as value, day as s, day as e from days
    union all select 'week', user_id, n::int, wk, wk + 6 from weeks
    union all select 'drink_streak', user_id, n::int, s, e from streaks
    union all select 'dry_streak', user_id, (e - s + 1)::int, s, e from gaps where e >= s
    union all select 'shots', user_id, shots::int, day, day from days where shots > 0
  ),
  ranked as (
    select c.*, row_number() over (partition by c.record order by c.value desc, c.s, c.user_id) as rn from candidates c
  )
  select r.record, r.user_id, p.display_name, r.value, r.s, r.e
  from ranked r join profiles p on p.id = r.user_id
  where r.rn = 1 and auth.uid() is not null;
$$;

revoke execute on function public.get_hall_of_fame() from public, anon;
grant execute on function public.get_hall_of_fame() to authenticated;

-- Weekly board extras: each person's current drinking streak (consecutive days ending today or
-- yesterday, so it stays alive until a day is actually missed) and whether they won last week.
-- p_today is the caller's local "effective" day (2am rule), since the server doesn't know time zones.
create function public.get_board_extras(p_today date)
returns table (user_id uuid, streak int, last_week_champ boolean)
language sql security definer set search_path = public stable as $$
  with days as (
    select distinct d.user_id, d.effective_date as day
    from drinks d
    where d.deleted_at is null and d.effective_date <= p_today
  ),
  islands as (
    select user_id, day, day - (row_number() over (partition by user_id order by day))::int as grp from days
  ),
  streaks as (
    select user_id, count(*)::int as n from islands
    group by user_id, grp
    having max(day) >= p_today - 1
  ),
  last_week as (
    select d.user_id, count(*) as n
    from drinks d
    where d.deleted_at is null
      and d.effective_date between date_trunc('week', p_today::timestamp)::date - 7
                               and date_trunc('week', p_today::timestamp)::date - 1
    group by d.user_id
  )
  select p.id,
         coalesce(s.n, 0),
         coalesce(lw.n = (select max(n) from last_week), false)
  from profiles p
  left join streaks s on s.user_id = p.id
  left join last_week lw on lw.user_id = p.id
  where auth.uid() is not null;
$$;

revoke execute on function public.get_board_extras(date) from public, anon;
grant execute on function public.get_board_extras(date) to authenticated;

-- Badges: the Mondays of finished weeks the caller won outright or tied for (most drinks, at least one).
-- Only ever returns the caller's own wins.
create function public.get_my_weeks_won(p_end date)
returns table (week date)
language sql security definer set search_path = public stable as $$
  with weekly as (
    select d.user_id, date_trunc('week', d.effective_date::timestamp)::date as week, count(*) as n
    from drinks d
    where d.deleted_at is null and d.effective_date <= p_end
    group by 1, 2
  )
  select w.week
  from weekly w
  where w.user_id = auth.uid()
    and w.week + 6 <= p_end
    and w.n = (select max(x.n) from weekly x where x.week = w.week)
  order by 1;
$$;

revoke execute on function public.get_my_weeks_won(date) from public, anon;
grant execute on function public.get_my_weeks_won(date) to authenticated;

-- Added Dec 2026: the time-zone offset each drink was logged in (null for older drinks = New York).
alter table public.drinks add column if not exists tz_offset smallint
  check (tz_offset between -840 and 720);
