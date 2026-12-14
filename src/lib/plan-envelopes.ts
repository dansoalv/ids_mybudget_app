import { createHash } from "node:crypto";
import { planCategories, type ActualGroup, type PlannedLine } from "./monthly-plan";

export type PlanCard = { id: string; name: string };
export type PlanTag = { id: string; name: string; card_id: string | null };
export type ReserveShare = { id: string; name: string; cents: number };
export type ReserveCheck = { period_key: string; group_key: string; signature: string };

export function reserveSignature(cardId: string | null, shares: readonly ReserveShare[]) {
  const amounts = [...shares].sort((a, b) => a.id.localeCompare(b.id)).map(({ id, cents }) => [id, cents]);
  return createHash("sha256").update(JSON.stringify([cardId, amounts])).digest("hex");
}

export function groupReserves(shares: readonly ReserveShare[], lines: readonly PlannedLine[], tags: readonly PlanTag[]) {
  const byLine = new Map(lines.map((line) => [line.id, line.tagId]));
  const byTag = new Map(tags.map((tag) => [tag.id, tag]));
  const groups = new Map<string, { key: string; name: string; cardId: string | null; cents: number; shares: ReserveShare[] }>();
  for (const share of shares) {
    // A concept can be split into a zero-cent share in one of the periods.
    const tag = byTag.get(byLine.get(share.id) ?? "");
    const key = tag?.id ?? "unassigned";
    const group = groups.get(key) ?? { key, name: tag?.name ?? "Sin tag", cardId: tag?.card_id ?? null, cents: 0, shares: [] };
    group.cents += share.cents;
    group.shares.push(share);
    groups.set(key, group);
  }
  return [...groups.values()].map((group) => ({ ...group, signature: reserveSignature(group.cardId, group.shares) }));
}

export function reservePeriodKey(frequency: string, date: string | null, month: string) {
  return `${frequency}:${date ?? month}`;
}

export function lineCategory(category: string, label?: string | null) {
  return label?.trim() || planCategories[category as keyof typeof planCategories] || category;
}

export function categoryBreakdown(lines: readonly PlannedLine[], actuals?: readonly ActualGroup[]) {
  const groups = new Map<string, { label: string; cents: number }>();
  const linesById = new Map(lines.map((line) => [line.id, line]));
  function add(label: string, cents: number) {
    const key = label.toLocaleLowerCase("es-MX");
    const entry = groups.get(key) ?? { label, cents: 0 };
    entry.cents += cents;
    groups.set(key, entry);
  }
  if (actuals) {
    for (const actual of actuals) {
      const line = actual.budgetItemId ? linesById.get(actual.budgetItemId) : undefined;
      add(lineCategory(line?.category ?? actual.category, line?.categoryLabel), actual.spentCents);
    }
  } else {
    for (const line of lines) add(lineCategory(line.category, line.categoryLabel), line.amountCents);
  }
  return [...groups.values()].sort((a, b) => b.cents - a.cents || a.label.localeCompare(b.label, "es-MX"));
}
