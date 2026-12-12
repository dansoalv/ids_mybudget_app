"use client";

import { startTransition, useActionState, type ReactNode } from "react";

export type PlanFormState = { error?: string; fields?: Record<string, string> };

export function PlanForm({ action, label, children, buttonClassName }: {
  action: (state: PlanFormState, formData: FormData) => Promise<PlanFormState>;
  label: string;
  children: ReactNode;
  buttonClassName: string;
}) {
  const [state, formAction, pending] = useActionState(action, {});
  return <form action={formAction} onSubmit={(event) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => formAction(formData));
  }} className="grid gap-4">
    {children}
    {state.error ? <p role="alert" className="rounded-xl bg-accent/15 p-3 text-sm font-semibold">{state.error}</p> : null}
    {state.fields ? <ul role="alert" className="list-inside list-disc rounded-xl bg-accent/15 p-3 text-sm font-semibold">
      {Object.entries(state.fields).map(([name, message]) => <li key={name}>{message}</li>)}
    </ul> : null}
    <button className={buttonClassName} disabled={pending}>{pending ? "Guardando…" : label}</button>
  </form>;
}
