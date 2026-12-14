import Link from "next/link";
import { CalendarDays, ChevronLeft, ChevronRight, ListChecks, WalletCards } from "lucide-react";

import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EditModal } from "@/components/edit-modal";
import { formatMoney } from "@/lib/money";
import {
  getReserveSchedule, legacyAsLine, planCategories, shiftPlanMonth, summarizeMonthlyPlan, type PlannedLine,
} from "@/lib/monthly-plan";
import type { MonthlyPlanData, PlanItem } from "@/lib/read-monthly-plan";
import { groupReserves, lineCategory, reservePeriodKey, type PlanTag } from "@/lib/plan-envelopes";
import {
  archivePlanItem, copyPlanMonth, deleteMonthlyBudget, removePlanLine, saveMonthlyBudget, savePlanLine, savePlanSettings, setReserveCheck,
} from "./actions";
import { PlanSettingsFields } from "./plan-settings-fields";
import { PlanForm } from "./plan-form";
import { CategoryDashboard, PlanCatalog } from "./plan-envelope-content";
import { ReserveCheckButton } from "./reserve-check-button";

const panel = "rounded-[1.75rem] border border-ink/10 bg-white p-5 shadow-sm sm:p-7";
const field = "mt-1.5 min-h-12 w-full rounded-xl border border-ink/15 bg-white px-3 text-base";
const submit = "min-h-12 rounded-xl bg-gold px-4 text-sm font-extrabold text-ink hover:bg-orange";
const monthLabel = new Intl.DateTimeFormat("es-MX", { month: "long", year: "numeric", timeZone: "UTC" });
const dayLabel = new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", timeZone: "UTC" });
const shortMonth = new Intl.DateTimeFormat("es-MX", { month: "short", year: "numeric", timeZone: "UTC" });
const frequencies = { monthly: "Mensual", semimonthly: "Quincenal", weekly: "Semanal" };
const states = { exceeded: "Excedido", limit: "Al límite", near: "Cerca del límite", within: "En rango", unbudgeted: "Sin presupuesto" };
const notices: Record<string, string> = {
  settings: "Configuración del mes guardada.", line: "Rubro guardado.", "line-removed": "Rubro retirado del mes.",
  archived: "Rubro archivado.", copied: "Presupuesto copiado. Revisa el ingreso y los montos de este mes.",
  budget: "Límite anterior actualizado.", "budget-deleted": "Límite anterior eliminado.",
  card: "Tarjeta guardada.", tag: "Tag guardado.",
};

function formatDate(date: string, formatter = monthLabel) {
  return formatter.format(new Date(`${date}T12:00:00Z`));
}

export function MonthlyPlanContent({ month, data, success, error, skipped }: {
  month: string; data: MonthlyPlanData; success?: string; error?: string; skipped?: string;
}) {
  const summary = summarizeMonthlyPlan(data.incomeCents, data.lines, data.actuals, data.legacyLimits);
  const reserveLines = [...data.lines, ...data.legacyLimits.map(legacyAsLine)];
  const reserve = getReserveSchedule(month, data.schedule, reserveLines);
  const live = data.mode === "live";
  const configured = data.incomeCents !== null;
  const monthParam = month.slice(0, 7);
  const canCopy = live && !configured && data.legacyLimits.length === 0 && data.sources.length > 0;
  const editable = live && configured;
  const completion = new Map(data.checks.map((check) => [`${check.period_key}/${check.group_key}`, check.signature]));

  return (
    <div className="grid gap-6 sm:gap-8">
      <header className="flex flex-wrap items-end justify-between gap-5">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">Presupuesto mensual</h2>
          <p className="mt-2 text-sm font-semibold text-ink/65">Organiza tus apartados y sigue el gasto de tu cuenta personal.</p>
        </div>
        <nav aria-label="Navegación por mes" className="flex items-center gap-1 rounded-2xl border border-ink/10 bg-white p-1">
          <Link aria-label="Mes anterior" href={`/plan?month=${shiftPlanMonth(month, -1).slice(0, 7)}`} className="grid size-11 place-items-center rounded-xl hover:bg-cream"><ChevronLeft size={18} aria-hidden="true" /></Link>
          <form action="/plan" className="flex items-center gap-1">
            <input aria-label="Mes del presupuesto" type="month" name="month" defaultValue={monthParam} key={monthParam} required className="min-h-11 min-w-0 rounded-lg px-1 text-sm font-bold" />
            <button type="submit" className="min-h-11 rounded-lg px-2 text-sm font-bold hover:bg-cream">Ir</button>
          </form>
          <Link aria-label="Mes siguiente" href={`/plan?month=${shiftPlanMonth(month, 1).slice(0, 7)}`} className="grid size-11 place-items-center rounded-xl hover:bg-cream"><ChevronRight size={18} aria-hidden="true" /></Link>
        </nav>
      </header>

      {error ? <p role="alert" className="rounded-2xl bg-accent/15 p-4 font-semibold">{error}</p> : null}
      {success && notices[success] ? <p role="status" className="rounded-2xl bg-cream p-4 font-semibold">{notices[success]}{skipped ? ` Rubros archivados omitidos: ${skipped}.` : ""}</p> : null}
      {live ? null : <p className="rounded-2xl bg-cream p-4 text-sm font-semibold">Demostración · Los importes son de ejemplo.</p>}

      <section aria-label="Resumen del presupuesto" className={`${panel} bg-gold/25`}>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold capitalize text-ink/65"><CalendarDays size={17} aria-hidden="true" />{formatDate(month)}</p>
            <h3 className="mt-2 text-2xl font-extrabold">Tu mes en cifras</h3>
          </div>
          {live ? (
            <EditModal key={JSON.stringify([month, success, data.incomeCents, data.schedule])} title="Configurar mes" triggerLabel={configured ? "Editar configuración" : "Configurar mes"} icon="settings" defaultOpen={success === "copied"}>
              <PlanForm action={savePlanSettings} label="Guardar configuración" buttonClassName={submit}>
                <input type="hidden" name="month" value={month} />
                <PlanSettingsFields incomeCents={data.incomeCents} schedule={data.schedule} />
              </PlanForm>
            </EditModal>
          ) : null}
        </div>
        <dl className="mt-5 grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-3">
          <Metric label="Ingreso planeado" cents={data.incomeCents} empty="Configura tu ingreso" />
          <Metric label="Total a apartar" cents={summary.allocatedCents} />
          <Metric label={(summary.unassignedCents ?? 0) < 0 ? "Déficit planeado" : "Por asignar"} cents={summary.unassignedCents === null ? null : Math.abs(summary.unassignedCents)} empty="Pendiente" />
          <Metric label="Gastos fijos" cents={summary.fixedCents} />
          <Metric label="Topes variables" cents={summary.variableCents} />
          <Metric label="Gasto registrado" cents={summary.spentCents} />
        </dl>
        {canCopy ? (
          <div className="mt-5">
            <EditModal title="Copiar presupuesto de otro mes" triggerLabel="Copiar de un mes anterior" description="Se copiarán la configuración y los montos planeados de los rubros activos.">
              <PlanForm action={copyPlanMonth} label="Copiar presupuesto" buttonClassName={submit}>
                <input type="hidden" name="month" value={month} />
                <label className="text-sm font-semibold">Mes de origen<select className={field} name="source">{data.sources.map((source) => <option key={source} value={source}>{formatDate(source)}</option>)}</select></label>
              </PlanForm>
            </EditModal>
          </div>
        ) : null}
      </section>

      <section aria-labelledby="plan-reserves" className={panel}>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 id="plan-reserves" className="flex items-center gap-2 text-xl font-extrabold"><WalletCards size={21} aria-hidden="true" />Apartados por cobro</h3>
          {configured ? <span className="text-sm font-bold text-ink/65">{frequencies[data.schedule.frequency]}</span> : null}
        </div>
        {configured ? (
          <>
            <div className={`mt-4 grid gap-3 sm:grid-cols-2 ${data.schedule.frequency === "weekly" ? "lg:grid-cols-3" : ""}`}>
              {reserve.periods.map(({ date, shares, totalCents }, index) => {
                const period = reservePeriodKey(data.schedule.frequency, date, month);
                const groups = groupReserves(shares, reserveLines, data.tags);
                const isSaved = (group: (typeof groups)[number]) => completion.get(`${period}/${group.key}`) === group.signature;
                const savedCents = groups.reduce((total, group) => total + (isSaved(group) ? group.cents : 0), 0);
                const title = data.schedule.frequency === "semimonthly"
                  ? `${index === 0 ? "Primera" : "Segunda"} quincena`
                  : date ? "Apartado semanal" : "Apartado mensual";
                return <section key={period} aria-label={date ? `${title}, ${formatDate(date, dayLabel)}` : title} className="min-w-0 rounded-2xl bg-cream/55 p-4">
                  <h4 className="text-sm font-extrabold">{title}{date ? ` · ${formatDate(date, dayLabel)}` : ""}</h4>
                  <p className="mt-1 text-xl font-extrabold">{formatMoney(totalCents)}</p>
                  {live && totalCents > 0 ? <p className="mt-1 text-sm text-ink/70">{formatMoney(savedCents)} guardados · {formatMoney(totalCents - savedCents)} pendientes</p> : null}
                  {groups.length ? (
                    <ul className="mt-3 grid gap-2">
                      {groups.map((group) => {
                        const saved = isSaved(group);
                        const card = data.cards.find(({ id }) => id === group.cardId);
                        return <li key={group.key} className="min-w-0 rounded-xl border border-ink/10 bg-white px-3 py-2">
                          <details>
                            <summary className="cursor-pointer font-bold">
                              <span className="break-words">{group.name}</span>
                              <span className="ml-2 inline-block">{formatMoney(group.cents)}</span>
                            </summary>
                            <ul className="mt-2 grid gap-2 border-t border-ink/10 pt-2 text-sm">
                              {group.shares.map(({ id, name, cents }) => <li key={id} className="flex justify-between gap-2"><span className="min-w-0 break-words">{name}</span><strong className="shrink-0">{formatMoney(cents)}</strong></li>)}
                            </ul>
                          </details>
                          <p className="mt-1 break-words text-sm text-ink/70">{card ? `Destino: ${card.name}` : "Sin tarjeta de destino"}</p>
                          {live && group.cents > 0 ? <form action={setReserveCheck} className="mt-2">
                            <input type="hidden" name="month" value={month} /><input type="hidden" name="period" value={period} />
                            <input type="hidden" name="group" value={group.key} /><input type="hidden" name="signature" value={group.signature} />
                            <input type="hidden" name="checked" value={saved ? "no" : "yes"} />
                            <ReserveCheckButton saved={saved} label={`Guardado: ${group.name}, ${title.toLocaleLowerCase("es-MX")}${date ? `, ${formatDate(date, dayLabel)}` : ""}`} />
                          </form> : null}
                        </li>;
                      })}
                    </ul>
                  ) : <p className="mt-3 text-sm">Agrega un concepto para calcular el apartado.</p>}
                </section>;
              })}
            </div>
            {reserve.shortfalls.length ? (
              <ul className="mt-4 grid gap-2 rounded-2xl bg-orange/20 p-4 text-sm">
                {reserve.shortfalls.map(({ id, name, date, cents }) => <li key={id}><strong>{name}:</strong> aparta {formatMoney(cents)} por adelantado para el {formatDate(date, dayLabel)}.</li>)}
              </ul>
            ) : null}
          </>
        ) : <p className="mt-3 text-sm text-ink/70">Configura el ingreso y la frecuencia de cobro para calcular los apartados.</p>}
      </section>

      {live ? <PlanCatalog month={month} cards={data.cards} tags={data.tags} /> : null}

      <div className="grid gap-5 lg:grid-cols-2">
        {(["fixed", "variable"] as const).map((kind) => (
          <PlanLines key={kind} kind={kind} month={month} data={data} editable={editable} />
        ))}
      </div>

      {data.legacyLimits.length > 0 ? <section className={panel}>
        <h3 className="text-xl font-extrabold">Límites anteriores</h3>
        <p className="mt-2 text-sm text-ink/70">Estos importes se suman a lo planeado, incluso cuando tienes rubros nuevos en la misma categoría.</p>
        <ul className="mt-4 grid gap-3">
          {data.legacyLimits.map((limit) => <li key={limit.id} className="flex flex-wrap items-center justify-between gap-3 border-t border-ink/10 pt-3">
            <span className="font-semibold">{legacyAsLine(limit).name} · {formatMoney(limit.amountCents)}</span>
            {live ? <EditModal key={`${limit.id}-${limit.amountCents}`} title={`Editar límite de ${legacyAsLine(limit).name}`} triggerLabel="Editar límite">
              <form action={saveMonthlyBudget} className="grid gap-3">
                <input type="hidden" name="month" value={month} /><input type="hidden" name="category" value={limit.category} />
                <label className="text-sm font-bold">Límite mensual<input className={field} name="amount" type="number" step="0.01" min="0.01" defaultValue={limit.amountCents / 100} required /></label>
                <button className={submit}>Guardar límite</button>
              </form>
              <form action={deleteMonthlyBudget} className="mt-4">
                <input type="hidden" name="month" value={month} /><input type="hidden" name="id" value={limit.id} />
                <ConfirmDeleteButton label="Quitar límite" message="¿Quitar el límite de este mes? Se conservarán los movimientos." />
              </form>
            </EditModal> : null}
          </li>)}
        </ul>
      </section> : null}

      <CategoryDashboard lines={reserveLines} actuals={data.actuals} income={data.incomeCents} />

      <section aria-labelledby="plan-progress" className={panel}>
        <h3 id="plan-progress" className="flex items-center gap-2 text-xl font-extrabold"><ListChecks size={21} aria-hidden="true" />Gasto vs. presupuesto</h3>
        {summary.rows.length === 0 ? <p className="mt-3 text-sm text-ink/70">Aún no hay rubros planeados ni gastos registrados en este mes.</p> : (
          <ul className="mt-5 divide-y divide-ink/10">
            {summary.rows.map((row) => {
              const name = row.targetCents === null && row.id !== "unassigned" ? data.items.find(({ id }) => id === row.id)?.name ?? row.name : row.name;
              return <li key={row.id} className="grid gap-2 py-4 first:pt-0 last:pb-0">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-extrabold">{name}</p>
                  <span className="text-sm font-bold">{row.percent === null ? states[row.status] : `${row.percent}% · ${states[row.status]}`}</span>
                </div>
                {row.percent === null ? null : <div aria-hidden="true" className="h-2.5 overflow-hidden rounded-full bg-ink/10"><div className={`h-full rounded-full ${row.status === "exceeded" ? "bg-accent" : row.status === "near" || row.status === "limit" ? "bg-orange" : "bg-brand"}`} style={{ width: `${Math.min(100, row.percent)}%` }} /></div>}
                <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span>{formatMoney(row.spentCents)} gastados{row.targetCents === null ? "" : ` de ${formatMoney(row.targetCents)}`}</span>
                  {row.remainingCents === null ? null : <span className="font-bold">{formatMoney(Math.abs(row.remainingCents))} {row.remainingCents < 0 ? "de exceso" : "disponibles"}</span>}
                  {live && row.spentCents > 0 ? <Link className="font-bold text-brand underline underline-offset-4" href={`/transactions?month=${monthParam}&rubro=${row.filter}#history`} aria-label={`Ver movimientos de ${name}`}>Ver movimientos</Link> : null}
                </div>
              </li>;
            })}
          </ul>
        )}
      </section>

      <History data={data.history} />
    </div>
  );
}

function Metric({ label, cents, empty = "—" }: { label: string; cents: number | null; empty?: string }) {
  return <div className="min-w-0 rounded-2xl bg-white/85 p-3 sm:p-4"><dt className="text-sm font-bold text-ink/65">{label}</dt><dd className="mt-1 break-words text-lg font-extrabold sm:text-2xl">{cents === null ? empty : formatMoney(cents)}</dd></div>;
}

function PlanLines({ kind, month, data, editable }: { kind: PlannedLine["kind"]; month: string; data: MonthlyPlanData; editable: boolean }) {
  const lines = data.lines.filter((line) => line.kind === kind);
  const available = data.items.filter((item) => !item.archived_at && !data.lines.some((line) => item.id === line.id));
  const categories = [...new Set([...Object.values(planCategories), ...data.lines.map((line) => lineCategory(line.category, line.categoryLabel))])];
  return <section className={panel}>
    <div className="flex flex-wrap items-start justify-between gap-3">
      <h3 className="text-xl font-extrabold">{kind === "fixed" ? "Gastos fijos" : "Presupuestos variables"}</h3>
      {editable ? <EditModal key={lines.map(({ id }) => id).join(",")} title={kind === "fixed" ? "Agregar gasto fijo" : "Agregar presupuesto variable"} triggerLabel={kind === "fixed" ? "Agregar fijo" : "Agregar variable"}><LineForm month={month} kind={kind} tags={data.tags} categories={categories} /></EditModal> : null}
    </div>
    {editable && available.length > 0 ? <div className="mt-3">
      <EditModal key={available.map(({ id }) => id).join(",")} title="Añadir rubro existente" triggerLabel="Usar rubro existente">
        <LineForm month={month} kind={kind} available={available} tags={data.tags} categories={categories} />
      </EditModal>
    </div> : null}
    {lines.length === 0 ? <p className="mt-4 text-sm text-ink/65">{kind === "fixed" ? "Ej. teléfono, internet o gimnasio." : "Ej. gasolina, súper o gastos personales."}</p> : (
      <ul className="mt-4 divide-y divide-ink/10">
        {lines.map((line) => {
          const archived = Boolean(data.items.find(({ id }) => id === line.id)?.archived_at);
          const tag = data.tags.find(({ id }) => id === line.tagId);
          return <li key={line.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="break-words font-bold">{line.name} <span className="whitespace-nowrap">{formatMoney(line.amountCents)}</span></p>
              <p className="mt-1 text-sm text-ink/65">{lineCategory(line.category, line.categoryLabel)}{tag ? ` · ${tag.name}` : ""}{line.dueDay ? ` · Vence el día ${line.dueDay}` : ""}{archived ? " · Archivado" : ""}</p>
            </div>
            {editable ? <EditModal key={JSON.stringify(line) + archived} title={`Editar ${line.name}`} triggerLabel="Editar">
              <LineForm month={month} kind={kind} line={line} tags={data.tags} categories={categories} />
              <div className="mt-4 grid gap-3 border-t border-ink/10 pt-4">
                <form action={removePlanLine}>
                  <input type="hidden" name="month" value={month} /><input type="hidden" name="itemId" value={line.id} />
                  <ConfirmDeleteButton label="Quitar del mes" message="¿Quitar este rubro del presupuesto del mes? Se conservarán los movimientos." />
                </form>
                {!archived ? <form action={archivePlanItem}>
                  <input type="hidden" name="month" value={month} /><input type="hidden" name="itemId" value={line.id} />
                  <ConfirmDeleteButton label="Archivar rubro" message="¿Archivar el rubro? Se conservarán los movimientos y presupuestos existentes." />
                </form> : null}
              </div>
            </EditModal> : null}
          </li>;
        })}
      </ul>
    )}
  </section>;
}

function LineForm({ month, kind, line, available, tags, categories }: {
  month: string; kind: PlannedLine["kind"]; line?: PlannedLine; available?: PlanItem[]; tags: PlanTag[]; categories: string[];
}) {
  const categoriesId = `plan-categories-${kind}-${line?.id ?? (available ? "reuse" : "new")}`;
  return <PlanForm action={savePlanLine} label="Guardar rubro" buttonClassName={submit}>
    <input type="hidden" name="month" value={month} />
    {available ? <>
      <label className="text-sm font-bold">Rubro<select className={field} name="itemId">{available.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
      <input type="hidden" name="name" value="" /><input type="hidden" name="category" value="" />
    </> : <>
      <input type="hidden" name="itemId" value={line?.id ?? ""} />
      <label className="text-sm font-bold">Concepto<input className={field} name="name" defaultValue={line?.name} required minLength={2} maxLength={120} placeholder="Ej. Teléfono" /></label>
      <input type="hidden" name="category" value={line?.category ?? "other"} />
    </>}
    <label className="text-sm font-bold">Categoría
      <input className={field} name="categoryLabel" list={categoriesId} maxLength={60} required={!available} minLength={2}
        defaultValue={line ? lineCategory(line.category, line.categoryLabel) : undefined} placeholder="Ej. Personal, Casa o Ahorro" />
      <datalist id={categoriesId}>{categories.map((category) => <option key={category} value={category} />)}</datalist>
    </label>
    <label className="text-sm font-bold">Tag (opcional)
      <select className={field} name="tagId" defaultValue={line?.tagId ?? ""}>
        <option value="">Sin tag</option>
        {tags.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
      </select>
    </label>
    {line ? <PlanLineKind initialKind={kind} dueDay={line.dueDay} /> : <>
      <input type="hidden" name="kind" value={kind} />
      {kind === "fixed" ? <DueDayInput /> : <input type="hidden" name="dueDay" value="" />}
    </>}
    <label className="text-sm font-bold">Monto mensual<input className={field} name="amount" required type="number" step="0.01" min="0.01" max="100000000" inputMode="decimal" defaultValue={line ? line.amountCents / 100 : undefined} /></label>
  </PlanForm>;
}

function PlanLineKind({ initialKind, dueDay }: { initialKind: PlannedLine["kind"]; dueDay: number | null }) {
  return <>
    <label className="text-sm font-bold">Tipo<select className={field} name="kind" defaultValue={initialKind}><option value="fixed">Fijo</option><option value="variable">Variable</option></select></label>
    <DueDayInput dueDay={dueDay} />
  </>;
}

function DueDayInput({ dueDay }: { dueDay?: number | null }) {
  return <label className="text-sm font-bold">Día de vencimiento <span className="font-normal">(opcional, gastos fijos)</span><input className={field} name="dueDay" type="number" min="1" max="31" inputMode="numeric" defaultValue={dueDay ?? undefined} /></label>;
}

function History({ data }: { data: MonthlyPlanData["history"] }) {
  const scale = Math.max(1, ...data.flatMap(({ plannedCents, spentCents }) => [plannedCents ?? 0, spentCents]));
  return <section className={panel}>
    <h3 className="text-xl font-extrabold">Historial de seis meses</h3>
    <table aria-label="Historial de seis meses" className="mt-4 w-full text-left text-sm">
      <thead><tr className="border-b border-ink/10 text-ink/65"><th scope="col" className="py-2 pr-2">Mes</th><th scope="col" className="px-1 py-2">Planeado</th><th scope="col" className="px-1 py-2">Gastado</th></tr></thead>
      <tbody>{data.map(({ month, plannedCents, spentCents }) => <tr key={month} className="border-b border-ink/10 last:border-0">
        <th scope="row" className="py-3 pr-2 font-bold capitalize">{formatDate(month, shortMonth)}</th>
        <td className="px-1 py-3">{plannedCents === null ? "Sin plan" : formatMoney(plannedCents)}<div aria-hidden="true" className="mt-1.5 h-1.5 rounded-full bg-gold" style={{ width: `${100 * (plannedCents ?? 0) / scale}%` }} /></td>
        <td className="px-1 py-3">{formatMoney(spentCents)}<div aria-hidden="true" className="mt-1.5 h-1.5 rounded-full bg-brand" style={{ width: `${100 * spentCents / scale}%` }} /></td>
      </tr>)}</tbody>
    </table>
  </section>;
}
