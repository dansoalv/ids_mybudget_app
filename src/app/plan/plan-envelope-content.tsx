import { CreditCard, Tag } from "lucide-react";

import { EditModal } from "@/components/edit-modal";
import { formatMoney } from "@/lib/money";
import type { ActualGroup, PlannedLine } from "@/lib/monthly-plan";
import { categoryBreakdown, type PlanCard, type PlanTag } from "@/lib/plan-envelopes";

import { saveBudgetCard, saveBudgetTag } from "./actions";
import { PlanForm } from "./plan-form";

const field = "mt-1.5 min-h-12 w-full rounded-xl border border-ink/15 bg-white px-3 text-base";
const submit = "min-h-12 rounded-xl bg-gold px-4 text-sm font-extrabold text-ink hover:bg-orange";
const percent = new Intl.NumberFormat("es-MX", { maximumFractionDigits: 1, style: "percent" });

export function PlanCatalog({ month, cards, tags }: { month: string; cards: PlanCard[]; tags: PlanTag[] }) {
  const cardNames = new Map(cards.map(({ id, name }) => [id, name]));
  return (
    <details className="rounded-[1.75rem] border border-ink/10 bg-white p-5 shadow-sm sm:p-7">
      <summary className="cursor-pointer text-lg font-extrabold">Tags y tarjetas</summary>
      <p className="mt-3 text-sm text-ink/70">Un tag agrupa conceptos que apartas juntos. Puedes darle una tarjeta o cuenta de destino.</p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <section aria-label="Tarjetas registradas">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-extrabold"><CreditCard size={18} aria-hidden="true" /> Tarjetas</h3>
            <EditModal key={cards.length} title="Registrar tarjeta" triggerLabel="Agregar tarjeta">
              <CatalogForm month={month} type="card" />
            </EditModal>
          </div>
          <ul className="mt-3 divide-y divide-ink/10">
            {cards.map((card) => (
              <li key={card.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="break-words font-semibold">{card.name}</span>
                <EditModal key={card.name} title={`Editar ${card.name}`} triggerLabel="Editar">
                  <CatalogForm month={month} type="card" entry={card} />
                </EditModal>
              </li>
            ))}
          </ul>
        </section>
        <section aria-label="Tags registrados">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-extrabold"><Tag size={18} aria-hidden="true" /> Tags</h3>
            <EditModal key={tags.length} title="Crear tag" triggerLabel="Agregar tag">
              <CatalogForm month={month} type="tag" cards={cards} />
            </EditModal>
          </div>
          <ul className="mt-3 divide-y divide-ink/10">
            {tags.map((tag) => (
              <li key={tag.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <div><p className="break-words font-semibold">{tag.name}</p><p className="text-sm text-ink/65">{cardNames.get(tag.card_id ?? "") ?? "Sin tarjeta"}</p></div>
                <EditModal key={`${tag.name}:${tag.card_id}`} title={`Editar ${tag.name}`} triggerLabel="Editar">
                  <CatalogForm month={month} type="tag" entry={tag} cards={cards} />
                </EditModal>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </details>
  );
}

function CatalogForm({ month, type, entry, cards = [] }: { month: string; type: "card" | "tag"; entry?: PlanCard | PlanTag; cards?: PlanCard[] }) {
  return <PlanForm action={type === "card" ? saveBudgetCard : saveBudgetTag} label={type === "card" ? "Guardar tarjeta" : "Guardar tag"} buttonClassName={submit}>
    <input type="hidden" name="month" value={month} />
    <input type="hidden" name="id" value={entry?.id ?? ""} />
    <label className="text-sm font-bold">{type === "card" ? "Alias de la tarjeta" : "Nombre del tag"}
      <input className={field} name="name" minLength={2} maxLength={60} required defaultValue={entry?.name} placeholder={type === "card" ? "Ej. Tarjeta de débito" : "Ej. Suscripciones"} />
    </label>
    {type === "card" ? <p className="text-sm text-ink/65">Usa un nombre que reconozcas. Evita escribir el número de tarjeta.</p> : (
      <label className="text-sm font-bold">Tarjeta de destino (opcional)
        <select className={field} name="cardId" defaultValue={entry && "card_id" in entry ? entry.card_id ?? "" : ""}>
          <option value="">Sin tarjeta</option>
          {cards.map((card) => <option key={card.id} value={card.id}>{card.name}</option>)}
        </select>
      </label>
    )}
  </PlanForm>;
}

export function CategoryDashboard({ lines, actuals, income }: { lines: PlannedLine[]; actuals: ActualGroup[]; income: number | null }) {
  const planned = categoryBreakdown(lines);
  const spent = categoryBreakdown(lines, actuals);
  const categories = new Map<string, { label: string; planned: number; spent: number }>();
  for (const { label, cents } of planned) categories.set(label.toLocaleLowerCase("es-MX"), { label, planned: cents, spent: 0 });
  for (const { label, cents } of spent) {
    const key = label.toLocaleLowerCase("es-MX");
    const row = categories.get(key) ?? { label, planned: 0, spent: 0 };
    categories.set(key, { ...row, spent: cents });
  }
  const rows = [...categories.values()].sort((a, b) => b.planned - a.planned || b.spent - a.spent);
  const scale = rows.reduce((max, row) => Math.max(max, row.planned, row.spent), 1);

  return (
    <section aria-labelledby="category-dashboard" className="rounded-[1.75rem] border border-ink/10 bg-white p-5 shadow-sm sm:p-7">
      <h3 id="category-dashboard" className="text-xl font-extrabold">Distribución por categoría</h3>
      {rows.length ? (
        <ul className="mt-4 divide-y divide-ink/10">
          {rows.map((row) => (
            <li key={row.label} className="grid gap-2 py-4 first:pt-1 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <p className="break-words font-extrabold">{row.label}</p>
                {income !== null && income > 0 ? <p className="text-sm font-semibold text-ink/65">{percent.format(row.planned / income)} del ingreso asignado · {percent.format(row.spent / income)} gastado</p> : null}
              </div>
              <div className="grid gap-1">
                <p className="text-sm">Planeado <strong>{formatMoney(row.planned)}</strong></p>
                <div aria-hidden="true" className="h-2 rounded-full bg-gold" style={{ width: `${100 * row.planned / scale}%` }} />
                <p className="mt-1 text-sm">Gastado <strong>{formatMoney(row.spent)}</strong></p>
                <div aria-hidden="true" className="h-2 rounded-full bg-brand" style={{ width: `${100 * row.spent / scale}%` }} />
              </div>
            </li>
          ))}
        </ul>
      ) : <p className="mt-3 text-sm text-ink/65">Agrega conceptos o registra gastos para ver su distribución.</p>}
    </section>
  );
}
