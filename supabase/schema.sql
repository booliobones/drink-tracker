-- Run once in the Supabase SQL Editor.

create table public.profiles (
  id uuid primary key references auth.users on delete cascade default auth.uid(),
  display_name text not null check (char_length(display_name) between 1 and 30),
  created_at timestamptz not null default now(),
  last_seen timestamptz, -- last time the app was opened; only ever exposed as active or not
  weekly_limit smallint check (weekly_limit between 1 and 1000) -- each phone's limit; only ever exposed as over or not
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

-- Hall of Fame v2: the top 3 performances for every record (one person can hold several spots).
-- Ties go to whoever set it first (earliest end date). p_today is the caller's effective day (6am rule).
-- extra: for 'jump', the previous week's total. Crowns count finished weeks only, ties included.
create function public.get_hall_of_fame_v2(p_today date)
returns table (record text, rank int, user_id uuid, display_name text, value int, start_date date, end_date date, extra int)
language sql security definer set search_path = public stable as $$
  with live as (
    select d.user_id, d.type, d.effective_date
    from drinks d join profiles p on p.id = d.user_id
    where d.deleted_at is null
  ),
  days as (
    select user_id, effective_date as day, count(*) as n,
           count(*) filter (where type = 'beer') as beer,
           count(*) filter (where type = 'wine') as wine,
           count(*) filter (where type = 'cocktail') as cocktail,
           count(*) filter (where type = 'shot') as shots
    from live group by 1, 2
  ),
  weeks as (
    select user_id, date_trunc('week', effective_date::timestamp)::date as wk, count(*) as n
    from live group by 1, 2
  ),
  months as (
    select user_id, date_trunc('month', effective_date::timestamp)::date as mo, count(*) as n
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
  first_week as (
    select user_id, min(wk) as fw from weeks group by 1
  ),
  jumps as (
    select w.user_id, w.wk, w.n, coalesce(pw.n, 0) as prev
    from weeks w
    join first_week f on f.user_id = w.user_id
    left join weeks pw on pw.user_id = w.user_id and pw.wk = w.wk - 7
    where w.wk > f.fw
  ),
  crowns as (
    select w.user_id, w.wk from weeks w
    where w.wk + 6 < p_today and w.n = (select max(x.n) from weeks x where x.wk = w.wk)
  ),
  candidates as (
    select 'week' as record, user_id, n::int as value, wk as s, wk + 6 as e, null::int as extra from weeks
    union all select 'day', user_id, n::int, day, day, null from days
    union all select 'month', user_id, n::int, mo, (mo + interval '1 month' - interval '1 day')::date, null from months
    union all select 'crowns', user_id, count(*)::int, min(wk), max(wk) + 6, null from crowns group by user_id
    union all select 'jump', user_id, (n - prev)::int, wk, wk + 6, prev::int from jumps where n > prev
    union all select 'beer', user_id, beer::int, day, day, null from days where beer > 0
    union all select 'wine', user_id, wine::int, day, day, null from days where wine > 0
    union all select 'cocktail', user_id, cocktail::int, day, day, null from days where cocktail > 0
    union all select 'shots', user_id, shots::int, day, day, null from days where shots > 0
    union all select 'drink_streak', user_id, n::int, s, e, null from streaks
    union all select 'dry_streak', user_id, (e - s + 1)::int, s, e, null from gaps where e >= s
  ),
  ranked as (
    select c.*, row_number() over (partition by c.record order by c.value desc, c.e, c.user_id) as rn from candidates c
  )
  select r.record, r.rn::int, r.user_id, p.display_name, r.value, r.s, r.e, r.extra
  from ranked r join profiles p on p.id = r.user_id
  where r.rn <= 3 and auth.uid() is not null
  order by r.record, r.rn;
$$;

revoke execute on function public.get_hall_of_fame_v2(date) from public, anon;
grant execute on function public.get_hall_of_fame_v2(date) to authenticated;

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

-- Week board: each person's drinks tonight, counted by type. Counts only: no times, no notes.
-- p_today is the caller's local "effective" day (6am rule), since the server doesn't know time zones.
create function public.get_board_tonight(p_today date)
returns table (user_id uuid, type text, n int)
language sql security definer set search_path = public stable as $$
  select d.user_id, d.type, count(*)::int
  from drinks d
  join profiles p on p.id = d.user_id
  where auth.uid() is not null
    and d.deleted_at is null
    and d.effective_date = p_today
  group by d.user_id, d.type;
$$;

revoke execute on function public.get_board_tonight(date) from public, anon;
grant execute on function public.get_board_tonight(date) to authenticated;

-- When each person last opened the app (set by the server's clock, own row only). Never shown to
-- anyone: other people only ever see "active or not".
create function public.mark_seen()
returns void
language sql security definer set search_path = public volatile as $$
  update profiles set last_seen = now() where id = auth.uid();
$$;

revoke execute on function public.mark_seen() from public, anon;
grant execute on function public.mark_seen() to authenticated;

-- Each phone saves its own weekly limit here (own row only; bad values are ignored).
create function public.set_weekly_limit(p_limit int)
returns void
language sql security definer set search_path = public volatile as $$
  update profiles set weekly_limit = p_limit
  where id = auth.uid() and p_limit between 1 and 1000;
$$;

revoke execute on function public.set_weekly_limit(int) from public, anon;
grant execute on function public.set_weekly_limit(int) to authenticated;

-- Board extras v2. Per person: drinking streak, last week's champ, dry_days (full dry days ending
-- yesterday), active (opened the app or logged in the last 30 days), and over_limit: this week's drinks (Monday through today) above their saved limit.
-- No saved limit yet (phone not updated) = false.
create function public.get_board_extras_v2(p_today date)
returns table (user_id uuid, streak int, last_week_champ boolean, dry_days int, active boolean, over_limit boolean)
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
  last_day as (
    select user_id, max(day) as day from days group by user_id
  ),
  last_week as (
    select d.user_id, count(*) as n
    from drinks d
    where d.deleted_at is null
      and d.effective_date between date_trunc('week', p_today::timestamp)::date - 7
                               and date_trunc('week', p_today::timestamp)::date - 1
    group by d.user_id
  ),
  this_week as (
    select d.user_id, count(*) as n
    from drinks d
    where d.deleted_at is null
      and d.effective_date between date_trunc('week', p_today::timestamp)::date and p_today
    group by d.user_id
  )
  select p.id,
         coalesce(s.n, 0),
         coalesce(lw.n = (select max(n) from last_week), false),
         case when ld.day is null or ld.day = p_today then 0 else p_today - ld.day - 1 end,
         coalesce(greatest((p.last_seen at time zone 'America/New_York')::date, ld.day) >= p_today - 29, false),
         coalesce(tw.n > p.weekly_limit, false)
  from profiles p
  left join streaks s on s.user_id = p.id
  left join last_day ld on ld.user_id = p.id
  left join last_week lw on lw.user_id = p.id
  left join this_week tw on tw.user_id = p.id
  where auth.uid() is not null;
$$;

revoke execute on function public.get_board_extras_v2(date) from public, anon;
grant execute on function public.get_board_extras_v2(date) to authenticated;

-- Sober weeks: finished Mon–Sun weeks in the range with 0 drinks. Only weeks that start after the
-- person's first logged drink and end by the last time they were around (opened the app or logged),
-- so new members don't get credit for before they joined and quiet accounts stop collecting.
create function public.get_sober_weeks(p_start date, p_end date)
returns table (user_id uuid, display_name text, weeks bigint)
language sql security definer set search_path = public stable as $$
  with span as (
    select p.id, p.display_name,
           min(d.effective_date) as first_day,
           greatest((p.last_seen at time zone 'America/New_York')::date, max(d.effective_date)) as seen_until
    from profiles p
    left join drinks d on d.user_id = p.id and d.deleted_at is null
    group by p.id, p.display_name, p.last_seen
  ),
  weeks as (
    select w::date as week
    from generate_series(date_trunc('week', p_start::timestamp), p_end::timestamp, interval '1 week') w
    where w::date + 6 <= p_end
  )
  select s.id, s.display_name,
         count(wk.week) filter (where wk.week > s.first_day and wk.week + 6 <= s.seen_until
           and not exists (select 1 from drinks d where d.user_id = s.id and d.deleted_at is null
                             and d.effective_date between wk.week and wk.week + 6))
  from span s
  cross join weeks wk
  where auth.uid() is not null
  group by s.id, s.display_name
  order by 3 desc, s.display_name;
$$;

revoke execute on function public.get_sober_weeks(date, date) from public, anon;
grant execute on function public.get_sober_weeks(date, date) to authenticated;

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

-- Who is an admin. Row-level security with no policies, and no table grants: the app can never
-- read or change this list. Only the SQL Editor can.
create table public.admins (
  user_id uuid primary key references auth.users on delete cascade
);
alter table public.admins enable row level security;
revoke all on public.admins from anon, authenticated;

create function public.is_admin()
returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from admins where user_id = auth.uid());
$$;

revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- Everyone's drinks for the year (with times and notes), plus each person's saved limit for the
-- badge math. Returns nothing at all unless the caller is an admin.
create function public.admin_drinks(p_since date)
returns table (user_id uuid, display_name text, weekly_limit smallint, last_seen timestamptz,
               client_id bigint, type text, description text, "timestamp" timestamptz, tz_offset smallint)
language sql security definer set search_path = public stable as $$
  select p.id, p.display_name, p.weekly_limit, p.last_seen,
         d.client_id, d.type, d.description, d.timestamp, d.tz_offset
  from profiles p
  left join drinks d on d.user_id = p.id and d.deleted_at is null and d.effective_date >= p_since
  where exists (select 1 from admins where admins.user_id = auth.uid())
  order by p.display_name, d.timestamp;
$$;

revoke execute on function public.admin_drinks(date) from public, anon;
grant execute on function public.admin_drinks(date) to authenticated;

-- To make someone admin, run in the SQL Editor:
--   insert into public.admins (user_id) select id from auth.users where email = '...';
