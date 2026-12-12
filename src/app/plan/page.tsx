import type { Metadata } from "next";

import { AppHeader } from "@/components/app-header";
import { MobileNavigation } from "@/components/mobile-navigation";
import { requireUser } from "@/lib/auth";
import { readBillingAccess } from "@/lib/billing/entitlements";
import { monthOf, parsePlanMonth } from "@/lib/monthly-plan";
import { formatMoney } from "@/lib/money";
import { readMonthlyPlan } from "@/lib/read-monthly-plan";

import { MonthlyPlanContent } from "./monthly-plan-content";
import { PlusPlanTools } from "./plus-plan-tools";

export const metadata: Metadata = { title: "Plan mensual" };
export const dynamic = "force-dynamic";

export default async function PlanPage({ searchParams }: {
  searchParams: Promise<{ month?: string; success?: string; error?: string; skipped?: string }>;
}) {
  const { month: requested, success, error, skipped } = await searchParams;
  const month = parsePlanMonth(requested) ?? monthOf(new Date());
  const data = await readMonthlyPlan(month);
  const automation = data.mode === "live" ? await readAutomation() : { hasPlus: false, recurringTransactions: [] };
  const isRecurringNotice = success === "recurring" || success === "deleted";

  return (
    <div className="min-h-dvh bg-surface pb-[calc(6.5rem+env(safe-area-inset-bottom))] text-ink lg:pb-12">
      <AppHeader title="Plan" />
      <main className="mx-auto max-w-6xl px-5 py-7 sm:px-8 lg:py-10">
        <MonthlyPlanContent key={month} month={month} data={data} success={success} error={error} skipped={skipped} />
        <details className="mt-7 rounded-[1.75rem] border border-ink/10 bg-white p-5 shadow-sm sm:p-7">
          <summary className="cursor-pointer text-lg font-extrabold">Guía 50/30/20</summary>
          <h3 className="mt-4 text-lg font-extrabold">Distribución 50/30/20</h3>
          <p className="mt-2 text-sm leading-6 text-ink/70">Referencia opcional basada en el ingreso planeado del mes.</p>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {([["Necesidades", 50], ["Estilo de vida", 30], ["Ahorro y metas", 20]] as const).map(([label, percent]) => (
              <div key={label} className="rounded-xl bg-cream p-4">
                <p className="font-bold">{label} · {percent}%</p>
                <p className="mt-1 text-sm">{data.incomeCents === null ? "Configura tu ingreso para ver el monto" : formatMoney(Math.round(data.incomeCents * percent / 100))}</p>
              </div>
            ))}
          </div>
        </details>
        <details id="plus-tools" open={isRecurringNotice || undefined} className="mt-7 rounded-[1.75rem] border border-ink/10 bg-white p-5 shadow-sm sm:p-7">
          <summary className="cursor-pointer text-lg font-extrabold">Movimientos recurrentes</summary>
          <PlusPlanTools {...automation} month={month} notice={isRecurringNotice ? success : undefined} />
        </details>
      </main>
      <MobileNavigation active="plan" />
    </div>
  );
}

async function readAutomation() {
  const { supabase, user } = await requireUser();
  const access = await readBillingAccess(supabase, user.id);
  if (!access.hasPlus) return { hasPlus: false, recurringTransactions: [] };
  const result = await supabase.from("recurring_transactions").select("*")
    .eq("user_id", user.id).eq("active", true).order("next_run_on");
  if (result.error) throw new Error("No se pudieron consultar las automatizaciones");
  return { hasPlus: true, recurringTransactions: result.data ?? [] };
}
