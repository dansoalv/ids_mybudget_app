create or replace view public.group_spending_totals
with (security_invoker = true)
as
select
  g.id as group_id,
  g.currency,
  count(t.id)::bigint as expense_count,
  coalesce(sum(t.amount_cents), 0)::bigint as total_expense_cents
from public.groups g
left join public.transactions t
  on t.group_id = g.id
  and t.kind = 'expense'
group by g.id, g.currency;

revoke all on table public.group_spending_totals from anon, authenticated;
grant select on table public.group_spending_totals to authenticated;
