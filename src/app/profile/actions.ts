"use server";

import { redirect } from "next/navigation";
import { z } from "zod";

import { requireUser } from "@/lib/auth";
import { isValidClabe, normalizeClabe } from "@/lib/clabe";

const transferAccountSchema = z.object({
  accountHolderName: z.string().trim().min(2).max(120),
  bankName: z.string().trim().min(2).max(80),
  clabe: z.string().transform(normalizeClabe).refine(isValidClabe),
});

export async function saveTransferAccount(formData: FormData) {
  const parsed = transferAccountSchema.safeParse({
    accountHolderName: formData.get("accountHolderName"),
    bankName: formData.get("bankName"),
    clabe: formData.get("clabe"),
  });

  if (!parsed.success) {
    redirect("/profile?transfer=invalid#transfer-account");
  }

  const { supabase, user } = await requireUser();
  const { error } = await supabase.from("transfer_accounts").upsert({
    user_id: user.id,
    account_holder_name: parsed.data.accountHolderName,
    bank_name: parsed.data.bankName,
    clabe: parsed.data.clabe,
  }, { onConflict: "user_id" });

  if (error) redirect("/profile?transfer=error#transfer-account");
  redirect("/profile?transfer=saved#transfer-account");
}

export async function deleteTransferAccount() {
  const { supabase, user } = await requireUser();
  const { error } = await supabase
    .from("transfer_accounts")
    .delete()
    .eq("user_id", user.id);

  if (error) redirect("/profile?transfer=error#transfer-account");
  redirect("/profile?transfer=deleted#transfer-account");
}
