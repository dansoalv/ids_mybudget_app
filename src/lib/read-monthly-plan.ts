import "server-only";

import { z } from "zod";
import { requireUser } from "@/lib/auth";
import {
  monthOf, shiftPlanMonth, type ActualGroup, type LegacyLimit, type PaySchedule, type PlannedLine,
} from "@/lib/monthly-plan";
import { isSupabaseConfigured } from "@/lib/supabase/config";
import { readAllPages } from "@/lib/read-all-pages";

export type PlanItem = { id: string; name: string; category: string; archived_at: string | null };
export type MonthlyPlanData = {
  mode: "demo" | "live";
  incomeCents: number | null;
  schedule: PaySchedule;
  items: PlanItem[];
  lines: PlannedLine[];
  legacyLimits: LegacyLimit[];
  actuals: ActualGroup[];
  history: { month: string; plannedCents: number | null; spentCents: number }[];
  sources: string[];
};

const actualGroupsSchema = z.array(z.object({
  month: z.iso.date(),
  category: z.string(),
  budgetItemId: z.uuid().nullable(),
  spentCents: z.int().nonnegative(),
}));

const demoFuelId = "10000000-0000-4000-8000-000000000002";
const demoLines: PlannedLine[] = [
  { id: "10000000-0000-4000-8000-000000000001", name: "Teléfono", category: "home", kind: "fixed", amountCents: 70_000, dueDay: 20 },
  { id: demoFuelId, name: "Gasolina", category: "transport", kind: "variable", amountCents: 360_000, dueDay: null },
  { id: "10000000-0000-4000-8000-000000000003", name: "Súper", category: "food", kind: "variable", amountCents: 400_000, dueDay: null },
  { id: "10000000-0000-4000-8000-000000000004", name: "Gastos personales", category: "other", kind: "variable", amountCents: 400_000, dueDay: null },
];

export async function readMonthlyPlan(month: string): Promise<MonthlyPlanData> {
  const firstMonth = shiftPlanMonth(month, -5);
  const months = Array.from({ length: 6 }, (_, index) => shiftPlanMonth(firstMonth, index));

  if (!isSupabaseConfigured()) {
    const demoMonth = monthOf(new Date());
    const configured = month === demoMonth;
    return {
      mode: "demo",
      incomeCents: configured ? 2_000_000 : null,
      schedule: { frequency: "semimonthly" },
      items: demoLines.map(({ id, name, category }) => ({ id, name, category, archived_at: null })),
      lines: configured ? demoLines : [],
      legacyLimits: [],
      actuals: configured ? [{ month, category: "transport", budgetItemId: demoFuelId, spentCents: 300_000 }] : [],
      history: months.map((entry) => ({
        month: entry,
        plannedCents: entry === demoMonth ? 1_230_000 : null,
        spentCents: entry === demoMonth ? 300_000 : 0,
      })),
      sources: [],
    };
  }

  const { supabase, user } = await requireUser();
  const recurringResult = await supabase.rpc("materialize_due_recurring_transactions");
  if (recurringResult.error) throw new Error("No se pudieron actualizar los movimientos recurrentes");

  const [configuration, items, lines, legacy, actualsResult, totals, sources] = await Promise.all([
    supabase.from("budget_months").select("income_cents,frequency,weekday").eq("user_id", user.id).eq("month", month).maybeSingle(),
    readAllPages((from, to) => supabase.from("budget_items").select("id,name,category,archived_at").eq("user_id", user.id).order("id").range(from, to)),
    readAllPages((from, to) => supabase.from("budget_month_lines").select("budget_item_id,name,category,kind,amount_cents,due_day").eq("user_id", user.id).eq("month", month).order("budget_item_id").range(from, to)),
    supabase.from("monthly_budgets").select("id,category,limit_cents").eq("user_id", user.id).eq("month", month).order("category"),
    supabase.rpc("get_personal_plan_actuals", { p_end_month: month, p_month_count: months.length }),
    supabase.rpc("get_personal_plan_history", { p_first_month: firstMonth, p_last_month: month }),
    readAllPages((from, to) => supabase.from("budget_months").select("month").eq("user_id", user.id).lt("month", month).order("month", { ascending: false }).range(from, to)),
  ]);
  if ([configuration, legacy, actualsResult, totals].some(({ error }) => error)) {
    throw new Error("No se pudo consultar el presupuesto mensual");
  }

  const config = configuration.data;
  const actuals = actualGroupsSchema.parse(actualsResult.data);
  const plannedByMonth = new Map(totals.data?.map(({ month, planned_cents }) => [month, planned_cents]));
  const spentByMonth = new Map<string, number>();
  for (const group of actuals) spentByMonth.set(group.month, (spentByMonth.get(group.month) ?? 0) + group.spentCents);

  return {
    mode: "live",
    incomeCents: config?.income_cents ?? null,
    schedule: config?.frequency === "weekly"
      ? { frequency: "weekly", weekday: config.weekday ?? 5 }
      : { frequency: config?.frequency ?? "semimonthly" },
    items: items.sort((a, b) => a.name.localeCompare(b.name, "es-MX")),
    lines: lines.sort((a, b) => a.name.localeCompare(b.name, "es-MX")).map((line) => ({
      id: line.budget_item_id, name: line.name, category: line.category,
      kind: line.kind, amountCents: line.amount_cents, dueDay: line.due_day,
    })),
    legacyLimits: (legacy.data ?? []).map(({ id, category, limit_cents }) => ({ id, category, amountCents: limit_cents })),
    actuals: actuals.filter((group) => group.month === month),
    history: months.map((entry) => ({ month: entry, plannedCents: plannedByMonth.get(entry) ?? null, spentCents: spentByMonth.get(entry) ?? 0 })),
    sources: sources.map((source) => source.month),
  };
}
