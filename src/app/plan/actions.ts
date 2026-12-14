"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { readBillingAccess } from "@/lib/billing/entitlements";
import { getReserveSchedule, legacyAsLine, parsePlanMonth, planCategories } from "@/lib/monthly-plan";
import { groupReserves, reservePeriodKey } from "@/lib/plan-envelopes";
import { readMonthlyPlan } from "@/lib/read-monthly-plan";
import type { PlanFormState } from "./plan-form";

const budgetSchema = z.object({
  month: z.string().regex(/^\d{4}-\d{2}-01$/),
  category: z.enum(["food", "home", "transport", "entertainment", "other"]),
  amount: z.coerce.number().positive().max(100_000_000),
});

const monthSchema = z.iso.date().refine((value) => parsePlanMonth(value.slice(0, 7)) === value);
const moneySchema = z.string().regex(/^\d+(\.\d{1,2})?$/).transform((value) => Math.round(Number(value) * 100))
  .pipe(z.int().min(0).max(10_000_000_000));
const categorySchema = budgetSchema.shape.category;
const emptyToNull = (value: unknown) => value === "" ? null : value;
const settingsSchema = z.object({
  month: monthSchema,
  income: moneySchema,
  frequency: z.enum(["monthly", "semimonthly", "weekly"]),
  weekday: z.coerce.number().int().min(1).max(7).optional(),
}).refine(({ frequency, weekday }) => frequency !== "weekly" || weekday !== undefined);
const lineSchema = z.object({
  month: monthSchema,
  itemId: z.preprocess(emptyToNull, z.uuid().nullable()),
  name: z.preprocess(emptyToNull, z.string().trim().min(2).max(120).nullable()),
  category: z.preprocess(emptyToNull, categorySchema.nullable()),
  categoryLabel: z.string().trim().max(60).refine((value) => !value || value.length >= 2).default(""),
  tagId: z.preprocess(emptyToNull, z.uuid().nullable()).optional(),
  kind: z.enum(["fixed", "variable"]),
  amount: moneySchema.pipe(z.number().positive()),
  dueDay: z.preprocess(emptyToNull, z.coerce.number().int().min(1).max(31).nullable()),
}).refine(({ itemId, name, category }) => itemId !== null || (name !== null && category !== null));

function planResult(month: unknown, status: string, value: string, extras?: Record<string, string>): never {
  const date = monthSchema.safeParse(month);
  const query = new URLSearchParams({ [status]: value, ...extras });
  if (date.success) query.set("month", date.data.slice(0, 7));
  redirect(`/plan?${query}`);
}

function invalidFields(error: z.ZodError, messages: Record<string, string>): PlanFormState {
  return { fields: Object.fromEntries(error.issues.map(({ path }) => {
    const field = String(path[0] ?? "form");
    return [field, messages[field] ?? messages.form ?? "Revisa los datos del formulario."];
  })) };
}

export async function savePlanSettings(_state: PlanFormState, formData: FormData): Promise<PlanFormState> {
  const result = settingsSchema.safeParse(Object.fromEntries(formData));
  if (!result.success) return invalidFields(result.error, {
    income: "Ingreso neto mensual: captura un importe válido de hasta dos decimales.",
    frequency: "Frecuencia de cobro: elige una opción.",
    weekday: "Día de pago: elige un día de la semana.",
    form: "Revisa el mes y el día de pago.",
  });
  const { month, income, frequency, weekday } = result.data;
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("budget_months").upsert({
    user_id: user.id, month, income_cents: income, frequency, weekday: frequency === "weekly" ? weekday : null,
  }, { onConflict: "user_id,month" });
  if (error) return { error: "No pudimos guardar la configuración." };
  planResult(month, "success", "settings");
}

export async function savePlanLine(_state: PlanFormState, formData: FormData): Promise<PlanFormState> {
  const result = lineSchema.safeParse(Object.fromEntries(formData));
  if (!result.success) return invalidFields(result.error, {
    name: "Nombre: usa entre 2 y 120 caracteres.", category: "Categoría: elige una opción.",
    amount: "Monto mensual: captura un importe mayor a cero de hasta dos decimales.",
    categoryLabel: "Categoría: usa entre 2 y 60 caracteres.", tagId: "Elige un tag válido.",
    dueDay: "Vencimiento: usa un día entre 1 y 31.",
    form: "Revisa los datos del rubro.",
  });
  const { month, itemId, name, category, categoryLabel, tagId, kind, amount, dueDay } = result.data;
  const normalized = categoryLabel.toLocaleLowerCase("es-MX");
  const baseCategory = Object.entries(planCategories).find(([, label]) => label.toLocaleLowerCase("es-MX") === normalized)?.[0];
  const { supabase } = await requireUser();
  const { error } = await supabase.rpc("save_budget_envelope_line", {
    p_month: month, p_item_id: itemId, p_name: name, p_category: baseCategory ?? category,
    p_kind: kind, p_amount_cents: amount, p_due_day: kind === "fixed" ? dueDay : null,
    p_tag_id: tagId ?? null, p_category_label: baseCategory ? null : categoryLabel || null,
  });
  if (error) return { error: error.message === "BUDGET_ITEM_ARCHIVED" ? "El rubro está archivado." : "No pudimos guardar el rubro." };
  planResult(month, "success", "line");
}

export async function removePlanLine(formData: FormData) {
  const month = monthSchema.safeParse(formData.get("month"));
  const id = z.uuid().safeParse(formData.get("itemId"));
  if (!month.success || !id.success) planResult(formData.get("month"), "error", "Rubro inválido.");
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("budget_month_lines").delete()
    .eq("user_id", user.id).eq("month", month.data).eq("budget_item_id", id.data);
  if (error) planResult(month.data, "error", "No pudimos quitar el rubro del mes.");
  planResult(month.data, "success", "line-removed");
}

export async function archivePlanItem(formData: FormData) {
  const month = formData.get("month");
  const id = z.uuid().safeParse(formData.get("itemId"));
  if (!id.success) planResult(month, "error", "Rubro inválido.");
  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("budget_items").update({ archived_at: new Date().toISOString() })
    .eq("user_id", user.id).eq("id", id.data).is("archived_at", null);
  if (error) planResult(month, "error", "No pudimos archivar el rubro.");
  planResult(month, "success", "archived");
}

export async function copyPlanMonth(_state: PlanFormState, formData: FormData): Promise<PlanFormState> {
  const month = monthSchema.safeParse(formData.get("month"));
  const source = monthSchema.safeParse(formData.get("source"));
  if (!month.success || !source.success || source.data >= month.data) {
    return { fields: { source: "Mes de origen: elige un mes anterior para copiar." } };
  }
  const { supabase } = await requireUser();
  const { data, error } = await supabase.rpc("copy_budget_month_with_tags", { p_source_month: source.data, p_target_month: month.data });
  if (error) return { error: error.code === "23505" ? "El mes ya tiene un presupuesto." : "No pudimos copiar el presupuesto." };
  const skipped = data?.filter(Boolean).join(", ").slice(0, 400);
  planResult(month.data, "success", "copied", skipped ? { skipped } : undefined);
}

const catalogSchema = z.object({
  month: monthSchema,
  id: z.preprocess(emptyToNull, z.uuid().nullable()),
  name: z.string().trim().min(2).max(60),
});

export async function saveBudgetCard(_state: PlanFormState, formData: FormData): Promise<PlanFormState> {
  const parsed = catalogSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Escribe un alias de 2 a 60 caracteres." };
  const { month, id, name } = parsed.data;
  const { supabase, user } = await requireUser();
  const result = id
    ? await supabase.from("budget_cards").update({ name }).eq("user_id", user.id).eq("id", id).select("id").maybeSingle()
    : await supabase.from("budget_cards").insert({ user_id: user.id, name }).select("id").single();
  if (result.error?.code === "23505") return { error: "Ya tienes una tarjeta con este alias." };
  if (result.error || !result.data) return { error: "No pudimos guardar la tarjeta." };
  planResult(month, "success", "card");
}

export async function saveBudgetTag(_state: PlanFormState, formData: FormData): Promise<PlanFormState> {
  const parsed = catalogSchema.extend({ cardId: z.preprocess(emptyToNull, z.uuid().nullable()) }).safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: "Revisa el nombre del tag y la tarjeta." };
  const { month, id, name, cardId } = parsed.data;
  const { supabase, user } = await requireUser();
  const result = id
    ? await supabase.from("budget_tags").update({ name, card_id: cardId }).eq("user_id", user.id).eq("id", id).select("id").maybeSingle()
    : await supabase.from("budget_tags").insert({ user_id: user.id, name, card_id: cardId }).select("id").single();
  if (result.error?.code === "23505") return { error: "Ya tienes un tag con este nombre." };
  if (result.error || !result.data) return { error: "No pudimos guardar el tag." };
  planResult(month, "success", "tag");
}

const checkSchema = z.object({
  month: monthSchema,
  period: z.string().max(24),
  group: z.union([z.literal("unassigned"), z.uuid()]),
  signature: z.string().regex(/^[a-f0-9]{64}$/),
  checked: z.enum(["yes", "no"]),
});

export async function setReserveCheck(formData: FormData) {
  const result = checkSchema.safeParse(Object.fromEntries(formData));
  if (!result.success) planResult(formData.get("month"), "error", "Revisa el apartado seleccionado.");
  const { month, period, group, signature, checked } = result.data;
  const { supabase, user } = await requireUser();
  const budget = await readMonthlyPlan(month);
  const lines = [...budget.lines, ...budget.legacyLimits.map(legacyAsLine)];
  const payPeriod = getReserveSchedule(month, budget.schedule, lines).periods
    .find(({ date }) => reservePeriodKey(budget.schedule.frequency, date, month) === period);
  const current = payPeriod && groupReserves(payPeriod.shares, lines, budget.tags).find(({ key }) => key === group);
  if (budget.incomeCents === null || !current || current.signature !== signature || current.cents <= 0) {
    planResult(month, "error", "El apartado cambió. Revisa el importe o destino actualizado.");
  }
  const resultWrite = checked === "yes"
    ? await supabase.from("budget_reserve_checks").upsert({
      user_id: user.id, month, period_key: period, group_key: group, signature,
    }, { onConflict: "user_id,month,period_key,group_key" })
    : await supabase.from("budget_reserve_checks").delete().eq("user_id", user.id)
      .eq("month", month).eq("period_key", period).eq("group_key", group).eq("signature", signature);
  if (resultWrite.error) planResult(month, "error", "No pudimos actualizar el apartado.");
  revalidatePath("/plan");
}

const recurringSchema = z.object({
  title: z.string().trim().min(2).max(120),
  amount: z.coerce.number().positive().max(100_000_000),
  kind: z.enum(["income", "expense"]),
  category: z.enum(["food", "home", "transport", "entertainment", "salary", "other"]),
  frequency: z.enum(["weekly", "monthly"]),
  nextRunOn: z.iso.date(),
  reminderDaysBefore: z.coerce.number().int().min(0).max(30),
}).refine((value) => value.kind === "income" || value.category !== "salary", {
  message: "La categoría Ingresos sólo se usa para entradas",
});

async function requirePlus(month: unknown) {
  const context = await requireUser();
  const access = await readBillingAccess(context.supabase, context.user.id);
  if (!access.hasPlus) planResult(month, "error", "Esta herramienta necesita el plan Plus.");
  return context;
}

export async function saveMonthlyBudget(formData: FormData) {
  const parsed = budgetSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) planResult(formData.get("month"), "error", "Revisa la categoría y el importe del presupuesto.");

  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("monthly_budgets").upsert({
    user_id: user.id,
    month: parsed.data.month,
    category: parsed.data.category,
    limit_cents: Math.round(parsed.data.amount * 100),
  }, { onConflict: "user_id,month,category" });

  if (error) planResult(parsed.data.month, "error", "No pudimos guardar el presupuesto.");
  planResult(parsed.data.month, "success", "budget");
}

export async function deleteMonthlyBudget(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  const month = formData.get("month");
  if (!id.success) planResult(month, "error", "Presupuesto inválido.");

  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("monthly_budgets")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id)
    .select("id")
    .maybeSingle();

  if (error || !data) planResult(month, "error", "No pudimos eliminar el límite.");
  planResult(month, "success", "budget-deleted");
}

export async function createRecurringTransaction(formData: FormData) {
  const month = formData.get("month");
  const parsed = recurringSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) planResult(month, "error", "Revisa los datos del movimiento recurrente.");

  const { supabase, user } = await requirePlus(month);
  const { error } = await supabase.from("recurring_transactions").insert({
    user_id: user.id,
    title: parsed.data.title,
    amount_cents: Math.round(parsed.data.amount * 100),
    kind: parsed.data.kind,
    category: parsed.data.kind === "income" ? "salary" : parsed.data.category,
    frequency: parsed.data.frequency,
    day_of_month: parsed.data.frequency === "monthly" ? Number(parsed.data.nextRunOn.slice(8, 10)) : null,
    next_run_on: parsed.data.nextRunOn,
    reminder_days_before: parsed.data.reminderDaysBefore,
  });

  if (error) planResult(month, "error", "No pudimos crear el movimiento recurrente.");
  await supabase.rpc("materialize_due_recurring_transactions");
  planResult(month, "success", "recurring");
}

export async function deleteRecurringTransaction(formData: FormData) {
  const month = formData.get("month");
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) planResult(month, "error", "Movimiento recurrente inválido.");

  const { supabase, user } = await requirePlus(month);
  const { error } = await supabase
    .from("recurring_transactions")
    .delete()
    .eq("id", id.data)
    .eq("user_id", user.id);

  if (error) planResult(month, "error", "No pudimos eliminar el movimiento recurrente.");
  planResult(month, "success", "deleted");
}
