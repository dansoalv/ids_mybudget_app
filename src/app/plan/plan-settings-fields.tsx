"use client";

import { useState } from "react";
import type { PaySchedule } from "@/lib/monthly-plan";

const field = "mt-1.5 min-h-12 w-full rounded-xl border border-ink/15 bg-white px-3 text-base";
const weekdays = ["Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado", "Domingo"];

export function PlanSettingsFields({ incomeCents, schedule }: { incomeCents: number | null; schedule: PaySchedule }) {
  const [frequency, setFrequency] = useState(schedule.frequency);
  return <>
    <label className="text-sm font-bold">Ingreso neto mensual (MXN)
      <input className={field} name="income" type="number" min="0" max="100000000" step="0.01" inputMode="decimal" required defaultValue={incomeCents === null ? undefined : incomeCents / 100} />
    </label>
    <label className="text-sm font-bold">Frecuencia de cobro
      <select className={field} name="frequency" value={frequency} onChange={(event) => setFrequency(event.target.value as PaySchedule["frequency"])}>
        <option value="monthly">Mensual</option><option value="semimonthly">Quincenal</option><option value="weekly">Semanal</option>
      </select>
    </label>
    {frequency === "weekly" ? <label className="text-sm font-bold">Día habitual de pago
      <select className={field} name="weekday" defaultValue={schedule.frequency === "weekly" ? schedule.weekday : 5}>
        {weekdays.map((day, index) => <option key={day} value={index + 1}>{day}</option>)}
      </select>
    </label> : null}
    {frequency === "semimonthly" ? <p className="text-sm text-ink/65">Fechas de referencia: el día 15 y el último día del mes.</p> : null}
  </>;
}
