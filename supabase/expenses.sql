-- Expense tracker. Paste into Supabase > SQL Editor and press Run, once. Needs schema.sql first.
begin;

create table public.partners (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 1 and 60),
  created_at timestamptz not null default now()
);

create table public.expenses (
  id uuid primary key default gen_random_uuid(),
  amount numeric(12,2) not null check (amount > 0),
  spent_on date not null,
  reason text not null check (length(trim(reason)) between 1 and 300),
  category text not null check (length(category) between 1 and 60),
  paid_by uuid not null references public.partners(id),
  personal_for uuid references public.partners(id), -- empty means it was for the company
  receipt text, -- file name in the private "receipts" bucket
  created_by uuid not null default auth.uid() references auth.users(id),
  created_at timestamptz not null default now()
);
create index expenses_spent_on on public.expenses (spent_on desc, id);

alter table public.partners enable row level security;
alter table public.expenses enable row level security;
revoke all on public.partners, public.expenses from anon, authenticated;
grant select, insert, update, delete on public.partners, public.expenses to authenticated;

create policy "staff only" on public.partners for all to authenticated
  using (exists (select 1 from public.staff)) with check (exists (select 1 from public.staff));
create policy "staff only" on public.expenses for all to authenticated
  using (exists (select 1 from public.staff)) with check (exists (select 1 from public.staff));

-- Payment screenshots: private, pictures only, at most 5 MB each.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('receipts', 'receipts', false, 5242880, array['image/jpeg']);
create policy "staff receipts" on storage.objects for all to authenticated
  using (bucket_id = 'receipts' and exists (select 1 from public.staff))
  with check (bucket_id = 'receipts' and exists (select 1 from public.staff));

commit;
