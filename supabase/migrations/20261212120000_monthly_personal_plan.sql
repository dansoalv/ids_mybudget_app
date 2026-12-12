create table public.budget_months (
  user_id uuid not null references auth.users(id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  income_cents bigint not null check (income_cents between 0 and 10000000000),
  frequency text not null check (frequency in ('monthly', 'semimonthly', 'weekly')),
  weekday integer,
  primary key (user_id, month),
  check ((frequency = 'weekly' and weekday is not null and weekday between 1 and 7)
    or (frequency <> 'weekly' and weekday is null))
);

create table public.budget_items (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  category text not null check (category in ('food', 'home', 'transport', 'entertainment', 'other')),
  archived_at timestamptz,
  primary key (user_id, id)
);

create table public.budget_month_lines (
  user_id uuid not null,
  month date not null,
  budget_item_id uuid not null,
  name text not null check (char_length(btrim(name)) between 2 and 120),
  category text not null check (category in ('food', 'home', 'transport', 'entertainment', 'other')),
  kind text not null check (kind in ('fixed', 'variable')),
  amount_cents bigint not null check (amount_cents between 1 and 10000000000),
  due_day integer check (due_day is null or (kind = 'fixed' and due_day between 1 and 31)),
  primary key (user_id, month, budget_item_id),
  foreign key (user_id, month) references public.budget_months on delete cascade,
  foreign key (user_id, budget_item_id) references public.budget_items deferrable initially deferred
);

alter table public.transactions
  add column budget_item_id uuid,
  add constraint personal_expense_budget_item check (
    budget_item_id is null or (group_id is null and owner_id is not null and kind = 'expense')
  ),
  add constraint personal_expense_budget_item_owner foreign key (owner_id, budget_item_id)
    references public.budget_items deferrable initially immediate;

create index transactions_personal_budget_item_idx on public.transactions(owner_id, budget_item_id)
where budget_item_id is not null;
create index budget_month_lines_item_idx on public.budget_month_lines(user_id, budget_item_id);

alter table public.budget_months enable row level security;
alter table public.budget_items enable row level security;
alter table public.budget_month_lines enable row level security;
revoke all on public.budget_months, public.budget_items, public.budget_month_lines from anon, authenticated;
grant select, insert, update on public.budget_months, public.budget_items, public.budget_month_lines to authenticated;
grant delete on public.budget_month_lines to authenticated;

create policy own_budget_months on public.budget_months to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_budget_items on public.budget_items to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_budget_month_lines on public.budget_month_lines to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.save_personal_budget_line(
  p_month date, p_item_id uuid, p_name text, p_category text,
  p_kind text, p_amount_cents bigint, p_due_day integer
) returns uuid
language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  item public.budget_items;
  line_exists boolean;
  newest_month date;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_item_id is null then
    insert into public.budget_items(user_id, name, category)
    values (uid, btrim(p_name), p_category)
    returning * into item;
  else
    select * into item from public.budget_items where user_id = uid and id = p_item_id for update;
    if not found then raise exception 'BUDGET_ITEM_NOT_FOUND'; end if;
    select exists (
      select 1 from public.budget_month_lines
      where user_id = uid and month = p_month and budget_item_id = p_item_id
    ) into line_exists;
    if item.archived_at is not null and not line_exists then
      raise exception 'BUDGET_ITEM_ARCHIVED';
    end if;
    -- Editing an earlier snapshot cannot replace the defaults for new expenses.
    select max(month) into newest_month
    from public.budget_month_lines where user_id = uid and budget_item_id = p_item_id;
    if p_name is not null and item.archived_at is null and (newest_month is null or p_month >= newest_month) then
      update public.budget_items set name = btrim(p_name), category = p_category
      where user_id = uid and id = p_item_id returning * into item;
    end if;
  end if;
  insert into public.budget_month_lines (user_id, month, budget_item_id, name, category, kind, amount_cents, due_day)
  values (uid, p_month, item.id, coalesce(btrim(p_name), item.name), coalesce(p_category, item.category), p_kind, p_amount_cents, p_due_day)
  on conflict (user_id, month, budget_item_id) do update set
    name = coalesce(btrim(p_name), budget_month_lines.name),
    category = coalesce(p_category, budget_month_lines.category),
    kind = excluded.kind, amount_cents = excluded.amount_cents, due_day = excluded.due_day;
  return item.id;
end;
$$;

create function public.get_personal_plan_actuals(p_end_month date, p_month_count integer)
returns jsonb language plpgsql stable security invoker set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  first_month date;
  last_boundary date;
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_end_month is null or extract(day from p_end_month) <> 1
    or p_month_count is null or p_month_count not between 1 and 6 then
    raise exception 'Invalid budget period';
  end if;
  first_month := (p_end_month - make_interval(months => p_month_count - 1))::date;
  last_boundary := (p_end_month + interval '1 month')::date;
  return (
    select coalesce(jsonb_agg(jsonb_build_object(
      'month', local_month, 'category', category,
      'budgetItemId', budget_item_id, 'spentCents', spent_cents
    )), '[]'::jsonb)
    from (
      select date_trunc('month', occurred_at at time zone 'America/Mexico_City')::date as local_month,
        category, budget_item_id, sum(amount_cents) as spent_cents
      from public.transactions
      where owner_id = uid and group_id is null and kind = 'expense' and currency = 'MXN'
        and occurred_at >= first_month::timestamp at time zone 'America/Mexico_City'
        and occurred_at < last_boundary::timestamp at time zone 'America/Mexico_City'
      group by 1, 2, 3
    ) totals
  );
end;
$$;

create function public.get_personal_plan_history(p_first_month date, p_last_month date)
returns table (month date, planned_cents bigint)
language sql stable security invoker set search_path = ''
as $$
  select m.month, sum(m.amount)::bigint
  from (
    select b.month, 0::bigint as amount from public.budget_months b
    where b.user_id = auth.uid() and b.month between p_first_month and p_last_month
    union all
    select b.month, b.amount_cents from public.budget_month_lines b
    where b.user_id = auth.uid() and b.month between p_first_month and p_last_month
    union all
    select b.month, b.limit_cents from public.monthly_budgets b
    where b.user_id = auth.uid() and b.month between p_first_month and p_last_month
  ) m
  group by m.month;
$$;

create function public.copy_personal_budget_month(p_source_month date, p_target_month date)
returns text[] language plpgsql security invoker set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  skipped text[];
begin
  if uid is null then raise exception 'Authentication required'; end if;
  if p_source_month is null or p_target_month is null or p_source_month >= p_target_month
    or extract(day from p_source_month) <> 1 or extract(day from p_target_month) <> 1 then
    raise exception 'Invalid budget period';
  end if;
  if exists (select 1 from public.monthly_budgets where user_id = uid and month = p_target_month) then
    raise exception using errcode = '23505', message = 'BUDGET_MONTH_EXISTS';
  end if;

  insert into public.budget_months(user_id, month, income_cents, frequency, weekday)
  select uid, p_target_month, income_cents, frequency, weekday
  from public.budget_months where user_id = uid and month = p_source_month
  on conflict do nothing;
  if not found then
    if exists (select 1 from public.budget_months where user_id = uid and month = p_target_month) then
      raise exception using errcode = '23505', message = 'BUDGET_MONTH_EXISTS';
    end if;
    raise exception 'BUDGET_SOURCE_NOT_FOUND';
  end if;

  with source as materialized (
    select l.budget_item_id, i.name, i.category, i.archived_at, l.kind, l.amount_cents, l.due_day
    from public.budget_month_lines l join public.budget_items i on (i.user_id, i.id) = (l.user_id, l.budget_item_id)
    where l.user_id = uid and l.month = p_source_month
  ), copied as (
    insert into public.budget_month_lines (user_id, month, budget_item_id, name, category, kind, amount_cents, due_day)
    select uid, p_target_month, budget_item_id, name, category, kind, amount_cents, due_day
    from source where archived_at is null
  )
  select coalesce(array_agg(name order by name) filter (where archived_at is not null), '{}') into skipped
  from source;

  insert into public.monthly_budgets (user_id, month, category, limit_cents)
  select uid, p_target_month, category, limit_cents
  from public.monthly_budgets where user_id = uid and month = p_source_month;
  return skipped;
end;
$$;

revoke all on function public.save_personal_budget_line(date, uuid, text, text, text, bigint, integer),
  public.get_personal_plan_actuals(date, integer), public.get_personal_plan_history(date, date),
  public.copy_personal_budget_month(date, date) from public, anon;
grant execute on function public.save_personal_budget_line(date, uuid, text, text, text, bigint, integer),
  public.get_personal_plan_actuals(date, integer), public.get_personal_plan_history(date, date),
  public.copy_personal_budget_month(date, date) to authenticated;
