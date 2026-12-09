create table public.transfer_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  account_holder_name text not null check (char_length(trim(account_holder_name)) between 2 and 120),
  bank_name text not null check (char_length(trim(bank_name)) between 2 and 80),
  clabe text not null check (clabe ~ '^[0-9]{18}$'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger transfer_accounts_set_updated_at
before update on public.transfer_accounts
for each row execute function private.set_updated_at();

alter table public.transfer_accounts enable row level security;

revoke all on table public.transfer_accounts from anon, authenticated;
grant select, insert, update, delete on table public.transfer_accounts to authenticated;

create policy "Users read their own transfer account"
on public.transfer_accounts for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Users create their own transfer account"
on public.transfer_accounts for insert
to authenticated
with check (user_id = (select auth.uid()));

create policy "Users update their own transfer account"
on public.transfer_accounts for update
to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

create policy "Users delete their own transfer account"
on public.transfer_accounts for delete
to authenticated
using (user_id = (select auth.uid()));
