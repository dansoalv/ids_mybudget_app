import { expect, it } from "vitest";
import { categoryBreakdown, groupReserves, reserveSignature } from "./plan-envelopes";
import { getReserveSchedule, type PlannedLine } from "./monthly-plan";

const lines: PlannedLine[] = [
  { id: "tel", name: "Teléfono", category: "home", categoryLabel: "Personal", tagId: "subscriptions", kind: "fixed", amountCents: 70_001, dueDay: null },
  { id: "internet", name: "Internet", category: "home", categoryLabel: "Personal", tagId: "subscriptions", kind: "fixed", amountCents: 130_000, dueDay: null },
  { id: "fuel", name: "Gasolina", category: "transport", kind: "variable", amountCents: 400_000, dueDay: null },
];
const tags = [{ id: "subscriptions", name: "Suscripciones", card_id: "banamex" }];

it("agrupa los centavos exactos de cada cobro y conserva los conceptos sin tag", () => {
  const { periods } = getReserveSchedule("2026-12-01", { frequency: "semimonthly" }, lines);
  const totals = periods.map((period) => groupReserves(period.shares, lines, tags).map(({ key, cents }) => [key, cents]));
  expect(totals).toEqual([
    [["subscriptions", 100_001], ["unassigned", 200_000]],
    [["subscriptions", 100_000], ["unassigned", 200_000]],
  ]);
});

it("vuelve pendiente un apartado si cambia el destino o cambia qué conceptos se apartan", () => {
  const shares = [{ id: "tel", name: "Teléfono", cents: 35_000 }];
  expect(reserveSignature("banamex", shares)).not.toBe(reserveSignature("bbva", shares));
  expect(reserveSignature("banamex", shares)).not.toBe(reserveSignature("banamex", [{ ...shares[0]!, id: "internet" }]));
  expect(reserveSignature("banamex", shares)).not.toBe(reserveSignature("banamex", [{ ...shares[0]!, cents: 35_001 }]));
});

it("suma lo planeado por categoría, independientemente del tag y de mayúsculas", () => {
  expect(categoryBreakdown([...lines, { ...lines[0]!, id: "gym", categoryLabel: "personal", amountCents: 10_000 }]))
    .toEqual([{ label: "Transporte", cents: 400_000 }, { label: "Personal", cents: 210_001 }]);
});

it("separa los gastos reales del presupuesto y usa la categoría del concepto asignado", () => {
  expect(categoryBreakdown(lines, [])).toEqual([]);
  expect(categoryBreakdown(lines, [
    { month: "2026-12-01", category: "home", budgetItemId: "tel", spentCents: 30_000 },
    { month: "2026-12-01", category: "food", budgetItemId: null, spentCents: 20_000 },
  ])).toEqual([{ label: "Personal", cents: 30_000 }, { label: "Alimentos", cents: 20_000 }]);
});
