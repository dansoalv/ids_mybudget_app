"use client";

import { Check, Square } from "lucide-react";
import { useFormStatus } from "react-dom";

export function ReserveCheckButton({ saved, label }: { saved: boolean; label: string }) {
  const { pending } = useFormStatus();
  const Icon = saved ? Check : Square;
  return (
    <button type="submit" role="checkbox" aria-checked={saved} aria-label={label} disabled={pending}
      className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-ink/15 bg-white px-3 text-sm font-bold hover:bg-cream disabled:opacity-50">
      <Icon size={17} aria-hidden="true" />
      {pending ? "Guardando…" : saved ? "Guardado" : "Marcar guardado"}
    </button>
  );
}
