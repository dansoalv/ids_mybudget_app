create table public.budget_cards (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  primary key (user_id, id)
);
create unique index budget_cards_name_key on public.budget_cards(user_id, lower(btrim(name)));

create table public.budget_tags (
  user_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 2 and 60),
  card_id uuid,
  primary key (user_id, id),
  foreign key (user_id, card_id) references public.budget_cards
);
create unique index budget_tags_name_key on public.budget_tags(user_id, lower(btrim(name)));

alter table public.budget_month_lines
  add column tag_id uuid,
  add column category_label text check (category_label is null or char_length(btrim(category_label)) between 2 and 60),
  add foreign key (user_id, tag_id) references public.budget_tags deferrable initially deferred;

-- A check represents one group, one particular pay period and one allocation snapshot.
create table public.budget_reserve_checks (
  user_id uuid not null,
  month date not null,
  period_key text not null check (period_key ~ '^(monthly|semimonthly|weekly):[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  group_key text not null check (group_key = 'unassigned' or group_key ~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$'),
  signature text not null check (signature ~ '^[0-9a-f]{64}$'),
  primary key (user_id, month, period_key, group_key),
  foreign key (user_id, month) references public.budget_months on delete cascade
);

alter table public.budget_cards enable row level security;
alter table public.budget_tags enable row level security;
alter table public.budget_reserve_checks enable row level security;
revoke all on public.budget_cards, public.budget_tags, public.budget_reserve_checks from anon, authenticated;
grant select, insert, update on public.budget_cards, public.budget_tags, public.budget_reserve_checks to authenticated;
grant delete on public.budget_reserve_checks to authenticated;

create policy own_budget_cards on public.budget_cards to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_budget_tags on public.budget_tags to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_budget_reserve_checks on public.budget_reserve_checks to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.save_budget_envelope_line(
  p_month date, p_item_id uuid, p_name text, p_category text,
  p_kind text, p_amount_cents bigint, p_due_day integer, p_tag_id uuid, p_category_label text
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  item_id uuid;
begin
  if p_tag_id is not null and not exists (
    select 1 from public.budget_tags where user_id = uid and id = p_tag_id
  ) then
    raise exception 'BUDGET_TAG_NOT_FOUND';
  end if;
  item_id := public.save_personal_budget_line(p_month, p_item_id, p_name, p_category, p_kind, p_amount_cents, p_due_day);
  update public.budget_month_lines
  set tag_id = p_tag_id, category_label = nullif(btrim(p_category_label), '')
  where user_id = uid and month = p_month and budget_item_id = item_id;
  return item_id;
end;
$$;

create function public.copy_budget_month_with_tags(p_source_month date, p_target_month date)
returns text[] language plpgsql security invoker set search_path = ''
as $$
declare
  skipped text[];
begin
  skipped := public.copy_personal_budget_month(p_source_month, p_target_month);
  update public.budget_month_lines target
  set tag_id = source.tag_id, category = source.category, category_label = source.category_label
  from public.budget_month_lines source
  where target.user_id = auth.uid() and target.month = p_target_month
    and source.user_id = target.user_id and source.month = p_source_month
    and source.budget_item_id = target.budget_item_id;
  return skipped;
end;
$$;

revoke all on function public.save_budget_envelope_line(date, uuid, text, text, text, bigint, integer, uuid, text),
  public.copy_budget_month_with_tags(date, date) from public, anon;
grant execute on function public.save_budget_envelope_line(date, uuid, text, text, text, bigint, integer, uuid, text),
  public.copy_budget_month_with_tags(date, date) to authenticated;
