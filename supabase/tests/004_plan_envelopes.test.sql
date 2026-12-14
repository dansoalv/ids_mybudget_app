begin;
select plan(9);

insert into auth.users (id, email) values
  ('40000000-0000-4000-8000-000000000001', 'envelope-a@example.test'),
  ('40000000-0000-4000-8000-000000000002', 'envelope-b@example.test');
set local role authenticated;
set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000001';

insert into public.budget_months (user_id, month, income_cents, frequency)
values (auth.uid(), '2026-12-01', 2000000, 'semimonthly');
insert into public.budget_cards (user_id, id, name)
values (auth.uid(), '40000000-0000-4000-8000-000000000010', 'Tarjeta A');
insert into public.budget_tags (user_id, id, name, card_id)
values (auth.uid(), '40000000-0000-4000-8000-000000000020', 'Suscripciones', '40000000-0000-4000-8000-000000000010');

select lives_ok($$
  select public.save_budget_envelope_line('2026-12-01', null, 'Internet', 'home', 'fixed', 130000, null,
    '40000000-0000-4000-8000-000000000020', 'Personal')
$$, 'a user saves a concept with a tag and a display category');

insert into public.budget_reserve_checks (user_id, month, period_key, group_key, signature)
values (auth.uid(), '2026-12-01', 'semimonthly:2026-12-15', '40000000-0000-4000-8000-000000000020', repeat('1', 64));
select is((select count(*) from public.budget_reserve_checks where period_key = 'semimonthly:2026-12-31'),
  0::bigint, 'saving one quincena leaves the other pending');
select lives_ok($$select public.copy_budget_month_with_tags('2026-12-01', '2027-01-01')$$, 'copy includes budget tags');
select is((select category_label from public.budget_month_lines where month = '2027-01-01'),
  'Personal', 'copy keeps the original category label');
select is((select count(*) from public.budget_month_lines where month = '2027-01-01' and tag_id is not null),
  1::bigint, 'copy keeps the tag');
select is((select count(*) from public.budget_reserve_checks where month = '2027-01-01'),
  0::bigint, 'copy starts with pending reserve checks');

set local request.jwt.claim.sub = '40000000-0000-4000-8000-000000000002';
select is((select (select count(*) from public.budget_cards) + (select count(*) from public.budget_tags)
  + (select count(*) from public.budget_reserve_checks)), 0::bigint, 'another user cannot see private catalog or check rows');
select throws_ok($$
  insert into public.budget_tags(user_id, name, card_id)
  values (auth.uid(), 'Destino ajeno', '40000000-0000-4000-8000-000000000010')
$$, '23503', null, 'a tag cannot use another user’s card');
select throws_ok($$
  select public.save_budget_envelope_line('2026-12-01', null, 'Internet', 'home', 'fixed', 130000, null,
    '40000000-0000-4000-8000-000000000020', 'Personal')
$$, 'P0001', 'BUDGET_TAG_NOT_FOUND', 'a concept cannot use another user’s tag');
select * from finish();
rollback;
