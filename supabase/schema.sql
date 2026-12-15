-- Already applied to the project. Re-run only on a fresh Supabase project.
begin;

create schema if not exists private;

-- Only people listed here can use the app. The first confirmed account becomes the owner.
-- Add a colleague: they sign up, then: insert into staff select id from auth.users where email = '...';
create table public.staff (
  user_id uuid primary key references auth.users(id) on delete cascade
);

create table public.custom_roles (
  id uuid primary key default gen_random_uuid(),
  department text not null check (length(department) between 1 and 80),
  sub text not null check (length(sub) between 1 and 80),
  title text not null unique check (length(title) between 1 and 100),
  description text not null check (length(description) between 20 and 2000),
  created_at timestamptz not null default now()
);

create table public.letters (
  id uuid primary key default gen_random_uuid(),
  student_name text not null check (length(student_name) between 1 and 100),
  email text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  department text not null,
  role_title text not null check (length(role_title) between 1 and 100),
  description text not null check (length(description) between 20 and 2000),
  issue_date date not null,
  start_date date not null,
  end_date date not null,
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now(),
  check (end_date > start_date)
);
create index letters_created_at on public.letters (created_at desc);

alter table public.staff enable row level security;
alter table public.custom_roles enable row level security;
alter table public.letters enable row level security;

revoke all on public.staff, public.custom_roles, public.letters from anon, authenticated;
grant select on public.staff to authenticated;
grant select, insert, update, delete on public.custom_roles, public.letters to authenticated;

create policy "see own membership" on public.staff for select to authenticated
  using (user_id = (select auth.uid()));
create policy "staff only" on public.custom_roles for all to authenticated
  using (exists (select 1 from public.staff)) with check (exists (select 1 from public.staff));
create policy "staff only" on public.letters for all to authenticated
  using (exists (select 1 from public.staff)) with check (exists (select 1 from public.staff));
-- "exists (select 1 from staff)" is itself limited by the staff policy, so it means "I am staff".

create function private.claim_owner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.email_confirmed_at is not null then
    lock table public.staff in exclusive mode;
    if not exists (select 1 from public.staff) then
      insert into public.staff values (new.id);
    end if;
  end if;
  return new;
end $$;
create trigger claim_owner after insert or update of email_confirmed_at on auth.users
  for each row execute function private.claim_owner();

-- Lets the sign-in page show "create owner account" only until an owner exists.
create function public.needs_owner() returns boolean
language sql stable security definer set search_path = '' as
$$ select not exists (select 1 from public.staff) $$;
revoke all on function public.needs_owner() from public;
grant execute on function public.needs_owner() to anon, authenticated;

commit;
