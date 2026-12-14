import { beforeEach, expect, it, vi } from "vitest";
import { reserveSignature } from "@/lib/plan-envelopes";
import type { MonthlyPlanData } from "@/lib/read-monthly-plan";
import { setReserveCheck } from "./actions";

const { readMonthlyPlan, requireUser, redirect, revalidatePath, upsert } = vi.hoisted(() => ({
  readMonthlyPlan: vi.fn(), requireUser: vi.fn(), redirect: vi.fn(),
  revalidatePath: vi.fn(), upsert: vi.fn(),
}));
vi.mock("@/lib/read-monthly-plan", () => ({ readMonthlyPlan }));
vi.mock("@/lib/auth", () => ({ requireUser }));
vi.mock("next/navigation", () => ({ redirect }));
vi.mock("next/cache", () => ({ revalidatePath }));

const month = "2026-12-01";
const tag = "a0000000-0000-4000-8000-000000000001";
const card = "a0000000-0000-4000-8000-000000000002";
const user = "a0000000-0000-4000-8000-000000000003";
const line = { id: "phone", name: "Teléfono", amountCents: 70_000, kind: "fixed", category: "home", tagId: tag, dueDay: null } as const;
const data: MonthlyPlanData = {
  mode: "live", incomeCents: 1_000_000, schedule: { frequency: "semimonthly" }, tags: [{ id: tag, name: "Suscripciones", card_id: card }],
  lines: [line], history: [], actuals: [], items: [], cards: [], sources: [], legacyLimits: [], checks: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  readMonthlyPlan.mockResolvedValue(data);
  upsert.mockResolvedValue({ error: null });
  requireUser.mockResolvedValue({ user: { id: user }, supabase: { from: () => ({ upsert }) } });
  redirect.mockImplementation((location) => { throw new Error(location); });
});

function submission(signature: string) {
  const form = new FormData();
  for (const [key, value] of Object.entries({ month, period: "semimonthly:2026-12-15", group: tag, signature, checked: "yes" })) {
    form.set(key, value);
  }
  return form;
}

it("guarda únicamente la quincena enviada para el titular autenticado", async () => {
  const signature = reserveSignature(card, [{ id: line.id, name: line.name, cents: 35_000 }]);
  await setReserveCheck(submission(signature));
  expect(upsert).toHaveBeenCalledExactlyOnceWith({
    user_id: user, month, period_key: "semimonthly:2026-12-15", group_key: tag, signature,
  }, { onConflict: "user_id,month,period_key,group_key" });
  expect(revalidatePath).toHaveBeenCalledWith("/plan");
});

it("pide revisar el apartado si el importe cambió antes de confirmar", async () => {
  const stale = reserveSignature(card, [{ id: line.id, name: line.name, cents: 30_000 }]);
  await expect(setReserveCheck(submission(stale))).rejects.toThrow("El+apartado+cambi%C3%B3");
  expect(upsert).not.toHaveBeenCalled();
});
