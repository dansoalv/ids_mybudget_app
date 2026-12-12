import { NextResponse } from "next/server";

import { persistedTransactionSchema } from "@/features/transactions/schemas";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  const supabase = await createClient();
  const { data: claimsData, error: authError } = await supabase.auth.getClaims();
  const userId = claimsData?.claims?.sub;

  if (authError || !userId) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const parsed = persistedTransactionSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Movimiento inválido", issues: parsed.error.flatten() },
      { status: 400 },
    );
  }

  const transaction = parsed.data;
  if (transaction.queuedOwnerId && transaction.queuedOwnerId !== userId) {
    return NextResponse.json({ code: "QUEUED_ACCOUNT_MISMATCH" }, { status: 403 });
  }
  const { data, error } = await supabase
    .from("transactions")
    .insert({
      id: transaction.id,
      owner_id: userId,
      created_by: userId,
      kind: transaction.type,
      title: transaction.title,
      category: transaction.category,
      amount_cents: transaction.amountCents,
      currency: "MXN",
      occurred_at: transaction.occurredAt,
      budget_item_id: transaction.type === "expense" ? transaction.budgetItemId ?? null : null,
    })
    .select()
    .single();

  if (error) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "El movimiento ya existe" }, { status: 409 });
    }

    return NextResponse.json({ error: "No se pudo guardar el movimiento" }, { status: 500 });
  }

  return NextResponse.json({ transaction: data }, { status: 201 });
}
