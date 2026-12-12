"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { parsePlanMonth, parsePlanRubric } from "@/lib/monthly-plan";
import { budgetItemIdSchema } from "@/features/transactions/schemas";

const personalTransactionSchema = z
  .object({
    id: z.uuid(),
    title: z.string().trim().min(2).max(120),
    amount: z.coerce.number().positive().max(100_000_000),
    kind: z.enum(["income", "expense"]),
    category: z.enum(["food", "home", "transport", "entertainment", "salary", "other"]),
    occurredOn: z.iso.date(),
    budgetItemId: z.preprocess((value) => value === "" ? null : value, budgetItemIdSchema),
  })
  .refine((value) => value.kind === "income" || value.category !== "salary", {
    message: "La categoría Ingresos sólo se usa para entradas",
  });

function finish(formData: FormData, status: "error" | "success", message: string): never {
  const month = parsePlanMonth(formData.get("month"));
  const params = new URLSearchParams();
  if (month) {
    params.set("month", month.slice(0, 7));
    const rubric = parsePlanRubric(formData.get("rubro"));
    if (rubric) params.set("rubro", rubric);
    const page = formData.get("page");
    if (typeof page === "string" && /^[1-9]\d{0,7}$/.test(page)) params.set("page", page);
  }
  params.set(status, message);
  redirect(`/transactions?${params}${month ? "#history" : ""}`);
}

export async function updatePersonalTransaction(formData: FormData) {
  const parsed = personalTransactionSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) finish(formData, "error", "Revisa los datos del movimiento");

  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("transactions")
    .update({
      title: parsed.data.title,
      amount_cents: Math.round(parsed.data.amount * 100),
      kind: parsed.data.kind,
      category: parsed.data.kind === "income" ? "salary" : parsed.data.category,
      occurred_at: `${parsed.data.occurredOn}T12:00:00.000Z`,
      budget_item_id: parsed.data.kind === "income" ? null : parsed.data.budgetItemId,
    })
    .eq("id", parsed.data.id)
    .eq("owner_id", user.id)
    .is("group_id", null)
    .select("id")
    .maybeSingle();

  if (error || !data) finish(formData, "error", "No pudimos actualizar el movimiento");
  finish(formData, "success", "updated");
}

export async function deletePersonalTransaction(formData: FormData) {
  const id = z.uuid().safeParse(formData.get("id"));
  if (!id.success) finish(formData, "error", "Movimiento inválido");

  const { supabase, user } = await requireUser();
  const { data, error } = await supabase
    .from("transactions")
    .delete()
    .eq("id", id.data)
    .eq("owner_id", user.id)
    .is("group_id", null)
    .select("id")
    .maybeSingle();

  if (error || !data) finish(formData, "error", "No pudimos eliminar el movimiento");
  finish(formData, "success", "deleted");
}
