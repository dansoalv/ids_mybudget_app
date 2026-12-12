import "server-only";

import { personalTransactions } from "@/features/dashboard/demo-data";
import { requireUser } from "@/lib/auth";
import { monthOf, planMonthStart, shiftPlanMonth } from "@/lib/monthly-plan";
import { getPageRange } from "@/lib/pagination";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { toTransaction } from "@/lib/transactions";
import type { Transaction } from "@/types/finance";

export type PersonalTransactionData = {
  transactions: Transaction[];
  mode: "demo" | "live";
};

export async function readPersonalTransactions(): Promise<PersonalTransactionData> {
  if (!isSupabaseConfigured()) {
    return { transactions: personalTransactions, mode: "demo" };
  }

  const { supabase, user } = await requireUser();
  await supabase.rpc("materialize_due_recurring_transactions");
  const transactionResult = await supabase
    .from("transactions")
    .select("*")
    .eq("owner_id", user.id)
    .is("group_id", null)
    .order("occurred_at", { ascending: false })
    .limit(200);

  if (transactionResult.error) {
    throw new Error("No se pudieron consultar los movimientos");
  }

  const transactions = (transactionResult.data ?? []).map((row) =>
    toTransaction(row),
  );

  return { transactions, mode: "live" };
}

export type PlanHistoryFilter = { month: string; rubric: string | null; page: number };
export const planHistoryPageSize = 10;

export async function readPlanTransactions(filter: PlanHistoryFilter): Promise<PersonalTransactionData & { count: number; page: number }> {
  const { month, rubric, page } = filter;
  const { from, to } = getPageRange(page, planHistoryPageSize);
  if (!isSupabaseConfigured()) {
    const matching = personalTransactions.filter((tx) =>
      tx.type === "expense" && monthOf(new Date(tx.occurredAt)) === month &&
      (!rubric || rubric === "unassigned"),
    );
    return { mode: "demo", transactions: matching.slice(from, to + 1), count: matching.length, page };
  }

  const { supabase, user } = await requireUser();
  await supabase.rpc("materialize_due_recurring_transactions");
  let query = supabase.from("transactions").select("*", { count: "exact" })
    .eq("owner_id", user.id).is("group_id", null).eq("kind", "expense").eq("currency", "MXN")
    .gte("occurred_at", planMonthStart(month)).lt("occurred_at", planMonthStart(shiftPlanMonth(month, 1)));

  if (rubric === "unassigned") {
    const limits = await supabase.from("monthly_budgets").select("category").eq("user_id", user.id).eq("month", month);
    if (limits.error) throw new Error("No se pudieron consultar los límites anteriores");
    query = query.is("budget_item_id", null);
    for (const category of limits.data) query = query.neq("category", category.category);
  } else if (rubric?.startsWith("legacy-")) {
    const category = rubric.slice(7);
    const limit = await supabase.from("monthly_budgets").select("id")
      .eq("user_id", user.id).eq("month", month).eq("category", category).maybeSingle();
    if (limit.error) throw new Error("No se pudo consultar el límite anterior");
    if (!limit.data) return { mode: "live", transactions: [], count: 0, page: 1 };
    query = query.is("budget_item_id", null).eq("category", category);
  } else if (rubric) {
    query = query.eq("budget_item_id", rubric);
  }

  const result = await query.order("occurred_at", { ascending: false }).order("id", { ascending: false }).range(from, to);
  if (result.error) {
    // PostgREST signals an out-of-range offset after deleting the final row.
    if (result.error.code === "PGRST103" && page > 1) return readPlanTransactions({ ...filter, page: 1 });
    throw new Error("No se pudo consultar el historial del presupuesto");
  }
  return { mode: "live", transactions: (result.data ?? []).map((row) => toTransaction(row)), count: result.count ?? 0, page };
}
