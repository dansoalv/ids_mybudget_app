export const planTimeZone = "America/Mexico_City";
export const planCategories = {
  food: "Alimentos",
  home: "Hogar",
  transport: "Transporte",
  entertainment: "Ocio",
  other: "Otros",
};

export type PaySchedule =
  | { frequency: "monthly" | "semimonthly" }
  | { frequency: "weekly"; weekday: number };

export type PlannedLine = {
  id: string;
  name: string;
  category: string;
  kind: "fixed" | "variable";
  amountCents: number;
  dueDay: number | null;
  tagId?: string | null;
  categoryLabel?: string | null;
};

export type ActualGroup = {
  month: string;
  category: string;
  budgetItemId: string | null;
  spentCents: number;
};

export type LegacyLimit = Pick<PlannedLine, "id" | "category" | "amountCents">;

export function parsePlanMonth(value: unknown): string | null {
  return typeof value === "string" && /^[12]\d{3}-(0[1-9]|1[0-2])$/.test(value) ? `${value}-01` : null;
}

export function parsePlanRubric(value: unknown): string | null {
  if (typeof value !== "string") return null;
  if (value === "unassigned" || Object.keys(planCategories).some((category) => value === `legacy-${category}`)) return value;
  return /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value) ? value.toLowerCase() : null;
}

export function monthOf(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: planTimeZone, year: "numeric", month: "2-digit" }).formatToParts(date);
  const year = parts.find(({ type }) => type === "year")?.value;
  const month = parts.find(({ type }) => type === "month")?.value;
  return `${year}-${month}-01`;
}

export function shiftPlanMonth(month: string, offset: number) {
  const date = new Date(`${month}T12:00:00Z`);
  date.setUTCMonth(date.getUTCMonth() + offset);
  return date.toISOString().slice(0, 10);
}

export function planMonthStart(month: string) {
  const utcMidnight = Date.parse(`${month}T00:00:00Z`);
  const noon = new Date(utcMidnight + 12 * 60 * 60 * 1000);
  const offset = new Intl.DateTimeFormat("en-US", { timeZone: planTimeZone, timeZoneName: "longOffset" })
    .formatToParts(noon).find(({ type }) => type === "timeZoneName")?.value ?? "GMT";
  return new Date(`${month}T00:00:00${offset === "GMT" ? "Z" : offset.slice(3)}`).toISOString();
}

export function legacyAsLine(limit: LegacyLimit): PlannedLine {
  return {
    ...limit,
    name: planCategories[limit.category as keyof typeof planCategories] ?? limit.category,
    kind: "variable",
    dueDay: null,
  };
}

export function getReserveSchedule(month: string, schedule: PaySchedule, lines: readonly PlannedLine[]) {
  const lastDate = new Date(`${shiftPlanMonth(month, 1)}T12:00:00Z`);
  lastDate.setUTCDate(0);
  const lastDay = lastDate.getUTCDate();
  const atDay = (day: number) => `${month.slice(0, 7)}-${String(day).padStart(2, "0")}`;
  let dates: (string | null)[] = [null];
  if (schedule.frequency === "semimonthly") dates = [atDay(15), atDay(lastDay)];
  if (schedule.frequency === "weekly") {
    const firstWeekday = new Date(`${month}T12:00:00Z`).getUTCDay();
    const firstPayday = 1 + (schedule.weekday - firstWeekday + 7) % 7;
    dates = [];
    for (let day = firstPayday; day <= lastDay; day += 7) dates.push(atDay(day));
  }
  const periods = dates.map((date, index) => {
    const shares = lines.map(({ id, name, amountCents }) => ({
      id, name, cents: Math.floor(amountCents / dates.length) + Number(index < amountCents % dates.length),
    }));
    return { date, shares, totalCents: shares.reduce((sum, share) => sum + share.cents, 0) };
  });
  const shortfalls = lines.flatMap(({ id, name, kind, amountCents, dueDay }, index) => {
    if (kind !== "fixed" || dueDay === null || schedule.frequency === "monthly") return [];
    const date = atDay(Math.min(lastDay, dueDay));
    const covered = periods.reduce((sum, period) => period.date && period.date <= date ? sum + (period.shares[index]?.cents ?? 0) : sum, 0);
    return covered < amountCents ? [{ id, name, date, cents: amountCents - covered }] : [];
  });
  return { periods, shortfalls };
}

type Status = "exceeded" | "limit" | "near" | "within" | "unbudgeted";
const statusOrder: Status[] = ["exceeded", "limit", "near", "within", "unbudgeted"];

export function summarizeMonthlyPlan(
  expectedIncomeCents: number | null,
  lines: readonly PlannedLine[],
  actuals: readonly ActualGroup[],
  legacyLimits: readonly LegacyLimit[],
) {
  const byItem = new Map<string, number>();
  const byCategory = new Map<string, number>();
  for (const group of actuals) {
    const totals = group.budgetItemId ? byItem : byCategory;
    const key = group.budgetItemId ?? group.category;
    totals.set(key, (totals.get(key) ?? 0) + group.spentCents);
  }

  function row(id: string, name: string, targetCents: number | null, spentCents: number, filter: string) {
    const ratio = targetCents === null ? null : spentCents / targetCents;
    let status: Status = "unbudgeted";
    if (ratio !== null) {
      status = ratio > 1 ? "exceeded" : ratio === 1 ? "limit" : ratio >= 0.8 ? "near" : "within";
    }
    return {
      id, name, targetCents, spentCents, filter, status,
      remainingCents: targetCents === null ? null : targetCents - spentCents,
      percent: ratio === null ? null : Math.round(ratio * 100),
    };
  }

  const rows = legacyLimits.map((limit) => {
    const line = legacyAsLine(limit);
    const spent = byCategory.get(limit.category) ?? 0;
    byCategory.delete(limit.category);
    return row(line.id, `${line.name} · Límite anterior`, line.amountCents, spent, `legacy-${limit.category}`);
  });
  for (const line of lines) {
    rows.push(row(line.id, line.name, line.amountCents, byItem.get(line.id) ?? 0, line.id));
    byItem.delete(line.id);
  }
  for (const [id, amount] of byItem) rows.push(row(id, "Sin presupuesto", null, amount, id));
  const unassigned = [...byCategory.values()].reduce((sum, amount) => sum + amount, 0);
  if (unassigned > 0) rows.push(row("unassigned", "Sin rubro", null, unassigned, "unassigned"));

  const fixedCents = lines.filter((line) => line.kind === "fixed").reduce((sum, line) => sum + line.amountCents, 0);
  const allocatedCents = [...lines, ...legacyLimits].reduce((sum, line) => sum + line.amountCents, 0);
  return {
    fixedCents, allocatedCents, variableCents: allocatedCents - fixedCents,
    unassignedCents: expectedIncomeCents === null ? null : expectedIncomeCents - allocatedCents,
    spentCents: rows.reduce((sum, item) => sum + item.spentCents, 0),
    rows: rows.sort((a, b) => statusOrder.indexOf(a.status) - statusOrder.indexOf(b.status)),
  };
}
