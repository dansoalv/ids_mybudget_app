begin;
select plan(18);

insert into auth.users (id, email) values
  ('20000000-0000-4000-8000-000000000001', 'plan-a@example.test'),
  ('20000000-0000-4000-8000-000000000002', 'plan-b@example.test');

set local role authenticated;
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000001';

insert into public.budget_months (user_id, month, income_cents, frequency)
values (auth.uid(), '2026-11-01', 2000000, 'semimonthly');

select lives_ok(
  $$select public.save_personal_budget_line('2026-11-01', null, 'Teléfono', 'home', 'fixed', 70000, 20)$$,
  'a basic user creates a budget item and its first line'
);
select is((select count(*) from public.budget_month_lines), 1::bigint, 'the saved line is visible');

insert into public.monthly_budgets (user_id, month, category, limit_cents)
values (auth.uid(), '2026-11-01', 'food', 400000);
insert into public.transactions (owner_id, created_by, kind, title, category, amount_cents, occurred_at, budget_item_id)
select auth.uid(), auth.uid(), 'expense', 'Café', 'home', 100, '2026-12-01 05:59:59+00', (select id from public.budget_items)
from generate_series(1, 201);
insert into public.transactions (owner_id, created_by, kind, title, category, amount_cents, currency, occurred_at)
values
  (auth.uid(), auth.uid(), 'expense', 'Diciembre', 'home', 200, 'MXN', '2026-12-01 06:00:00+00'),
  (auth.uid(), auth.uid(), 'income', 'Nómina', 'salary', 500, 'MXN', '2026-11-15 12:00:00+00'),
  (auth.uid(), auth.uid(), 'expense', 'Otra moneda', 'home', 200, 'USD', '2026-11-15 12:00:00+00');

insert into public.groups (id, owner_id, kind, name)
values ('30000000-0000-4000-8000-000000000001', auth.uid(), 'friends', 'Viaje de prueba');
select public.create_shared_expense(
  '30000000-0000-4000-8000-000000000001', 'Hotel', 'other', 300, auth.uid(),
  jsonb_build_array(jsonb_build_object('user_id', auth.uid(), 'amount_cents', 300)),
  '2026-11-15 12:00:00+00'
);

select is((public.get_personal_plan_actuals('2026-11-01', 1)->0->>'spentCents')::bigint, 20100::bigint,
  'includes all 201 local November expenses and excludes groups, income and other currencies');
select is((public.get_personal_plan_actuals('2026-12-01', 1)->0->>'spentCents')::bigint, 200::bigint,
  'starts December at local midnight');
select lives_ok($$select public.copy_personal_budget_month('2026-11-01', '2026-12-01')$$, 'the next month can be copied');
select throws_ok($$select public.copy_personal_budget_month('2026-11-01', '2026-12-01')$$,
  '23505', 'BUDGET_MONTH_EXISTS', 'retries cannot overwrite a copied month');
select is((select count(*) from public.budget_month_lines), 2::bigint, 'copy preserves both months');
select is((select count(*) from public.transactions), 205::bigint, 'copy preserves existing transactions');
select is((select planned_cents from public.get_personal_plan_history('2026-11-01', '2026-12-01') where month = '2026-12-01'), 470000::bigint,
  'copy includes existing legacy category limits in planned totals');
select public.save_personal_budget_line('2026-12-01', (select id from public.budget_items), 'Celular', 'home', 'fixed', 70000, 20);
select public.save_personal_budget_line('2026-11-01', (select id from public.budget_items), 'Teléfono', 'home', 'fixed', 72000, 20);
select is((select name from public.budget_items), 'Celular', 'editing historical amounts preserves the current item name');
select is((select name from public.budget_month_lines where month = '2026-11-01'), 'Teléfono', 'a newer rename preserves historical labels');
update public.budget_items set archived_at = now();
select is(public.copy_personal_budget_month('2026-11-01', '2027-01-01'), array['Celular'],
  'copy reports the archived items that it excludes');
select is((select count(*) from public.budget_month_lines where month = '2027-01-01'), 0::bigint,
  'a copied month excludes archived items');
select is((select count(*) from public.transactions where budget_item_id is not null), 201::bigint,
  'archiving preserves transactions linked to the item');
select lives_ok($$
  insert into public.transactions (owner_id, created_by, kind, title, category, amount_cents, budget_item_id)
  select auth.uid(), auth.uid(), 'expense', 'En cola', 'home', 123, id from public.budget_items
$$, 'an already queued expense can still use its archived item');

select set_config('mybudget.test_item', (select id::text from public.budget_items), true);
set local request.jwt.claim.sub = '20000000-0000-4000-8000-000000000002';
select is((select count(*) from public.budget_months), 0::bigint, 'other users cannot see a plan');
select is(public.get_personal_plan_actuals('2026-11-01', 1), '[]'::jsonb, 'other users cannot read the actual totals');
select throws_ok($$
  insert into public.transactions (owner_id, created_by, kind, title, category, amount_cents, budget_item_id)
  values (auth.uid(), auth.uid(), 'expense', 'Ajeno', 'home', 500, current_setting('mybudget.test_item')::uuid)
$$, '23503', null, 'a transaction cannot point to someone else’s budget item');

select * from finish();
rollback;
