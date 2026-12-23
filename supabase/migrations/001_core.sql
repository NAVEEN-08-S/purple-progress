create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  email text not null,
  role text not null default 'client' check (role in ('client','admin')),
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  theme text not null default 'purple' check (theme in ('purple','black','green','pink','blue')),
  created_at timestamptz not null default now()
);
create function public.new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles(id,email,full_name) values (new.id,new.email,coalesce(new.raw_user_meta_data->>'full_name',''));
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function public.new_user();

create function public.is_admin() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and role='admin' and status='approved') $$;
create function public.is_approved() returns boolean language sql stable security definer set search_path = public as
$$ select exists(select 1 from profiles where id = auth.uid() and status='approved') $$;

alter table profiles enable row level security;
create policy read_profile on profiles for select using (id = auth.uid() or is_admin());
create policy edit_profile on profiles for update using (id = auth.uid()) with check (id = auth.uid());
revoke insert, update, delete on profiles from anon, authenticated;
grant update (full_name, theme) on profiles to authenticated;

create function public.set_status(target uuid, new_status text) returns void language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  update profiles set status = new_status where id = target and role = 'client';
end $$;
revoke execute on function public.set_status from public, anon;
grant execute on function public.set_status to authenticated;

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references profiles on delete cascade,
  parent_id uuid,
  title text not null check (length(trim(title)) between 1 and 200),
  date date not null,
  start_time time not null,
  end_time time not null,
  kind text not null default 'optional' check (kind in ('compulsory','optional','routine')),
  done boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, owner_id),
  foreign key (parent_id, owner_id) references tasks(id, owner_id) on delete cascade,
  check (end_time > start_time)
);
create index on tasks(owner_id, date);
alter table tasks enable row level security;
create policy own_tasks on tasks for all using (owner_id = auth.uid() and is_approved())
  with check (owner_id = auth.uid() and is_approved());

-- Parent and subtask completion stay in step, in one transaction.
create function public.set_done(task uuid, value boolean) returns void language plpgsql security invoker as $$
declare p uuid;
begin
  update tasks set done = value where id = task or parent_id = task;
  select parent_id into p from tasks where id = task;
  if p is not null then
    update tasks set done = not exists(select 1 from tasks where parent_id = p and not done) where id = p;
  end if;
end $$;
