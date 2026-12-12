import { describe, expect, it } from "vitest";
import { getReserveSchedule, monthOf, summarizeMonthlyPlan } from "./monthly-plan";

const phone = { id: "phone", name: "Teléfono", category: "home", kind: "fixed", amountCents: 70_000, dueDay: 20 } as const;
const fuel = { id: "fuel", name: "Gasolina", category: "transport", kind: "variable", amountCents: 360_000, dueDay: null } as const;
const lines = [
  phone, fuel,
  { ...fuel, id: "groceries", name: "Súper", category: "food", amountCents: 400_000 },
  { ...fuel, id: "personal", name: "Gastos personales", category: "other", amountCents: 400_000 },
] as const;

describe("apartados mensuales", () => {
  it("cuadra los apartados quincenales y detecta el faltante antes de vencer", () => {
    const reserve = getReserveSchedule("2026-11-01", { frequency: "semimonthly" }, lines);
    expect(reserve.periods.map(({ date, totalCents }) => [date, totalCents])).toEqual([
      ["2026-11-15", 615_000], ["2026-11-30", 615_000],
    ]);
    expect(reserve.shortfalls).toEqual([{ id: "phone", name: "Teléfono", date: "2026-11-20", cents: 35_000 }]);
  });

  it.each([["2026-11-01", 4, 307_500], ["2026-10-01", 5, 246_000]] as const)(
    "reparte el presupuesto de %s entre los cobros reales del mes",
    (month, count, cents) => {
      const { periods } = getReserveSchedule(month, { frequency: "weekly", weekday: 5 }, lines);
      expect(periods.map((period) => period.totalCents)).toEqual(Array(count).fill(cents));
    },
  );

  it("cuadra el centavo sobrante y ajusta un vencimiento del día 31 a febrero", () => {
    const { periods, shortfalls } = getReserveSchedule("2027-02-01", { frequency: "weekly", weekday: 5 }, [
      { ...phone, amountCents: 70_001, dueDay: 31 },
    ]);
    expect(periods.map((period) => period.totalCents)).toEqual([17_501, 17_500, 17_500, 17_500]);
    expect(shortfalls).toEqual([]);
    expect(getReserveSchedule("2027-02-01", { frequency: "semimonthly" }, [
      { ...phone, amountCents: 70_001, dueDay: 31 },
    ]).periods.map((period) => period.totalCents)).toEqual([35_001, 35_000]);
  });

  it("usa el mes de Ciudad de México a medianoche UTC", () => {
    expect(monthOf(new Date("2026-12-01T05:59:59Z"))).toBe("2026-11-01");
    expect(monthOf(new Date("2026-12-01T06:00:00Z"))).toBe("2026-12-01");
  });
});

describe("comparación del plan", () => {
  it("muestra importe sin asignar y gasto disponible por rubro", () => {
    const plan = summarizeMonthlyPlan(2_000_000, lines, [
      { month: "2026-11-01", budgetItemId: "fuel", category: "transport", spentCents: 300_000 },
    ], []);
    expect(plan).toMatchObject({ allocatedCents: 1_230_000, unassignedCents: 770_000, spentCents: 300_000 });
    expect(plan.rows.find((row) => row.id === "fuel")).toMatchObject({
      spentCents: 300_000, remainingCents: 60_000, percent: 83, status: "near",
    });
  });

  it("atribuye cada gasto una sola vez y distingue ingreso cero de ingreso sin configurar", () => {
    const actuals = [
      { month: "2026-11-01", budgetItemId: "fuel", category: "transport", spentCents: 361_000 },
      { month: "2026-11-01", budgetItemId: null, category: "transport", spentCents: 20_000 },
      { month: "2026-11-01", budgetItemId: null, category: "other", spentCents: 1_000 },
    ];
    const legacy = [{ id: "old", category: "transport", amountCents: 10_000 }];
    const plan = summarizeMonthlyPlan(0, [fuel], actuals, legacy);
    expect(plan).toMatchObject({ unassignedCents: -370_000, spentCents: 382_000 });
    expect(plan.rows.map((row) => [row.id, row.spentCents, row.status])).toEqual([
      ["old", 20_000, "exceeded"], ["fuel", 361_000, "exceeded"], ["unassigned", 1_000, "unbudgeted"],
    ]);
    expect(summarizeMonthlyPlan(null, [fuel], actuals, legacy).unassignedCents).toBeNull();
  });
});
