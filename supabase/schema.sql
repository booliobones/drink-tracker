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
