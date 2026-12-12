import { expect, it, vi } from "vitest";
import { POST } from "./route";

const { from, getClaims } = vi.hoisted(() => ({
  from: vi.fn(),
  getClaims: vi.fn(),
}));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims }, from }),
}));

it("retiene un movimiento offline para su cuenta de origen", async () => {
  getClaims.mockResolvedValue({ data: { claims: { sub: "20000000-0000-4000-8000-000000000002" } }, error: null });
  const response = await POST(new Request("http://localhost/api/transactions", {
    method: "POST",
    body: JSON.stringify({
      id: "20000000-0000-4000-8000-000000000003",
      queuedOwnerId: "20000000-0000-4000-8000-000000000001",
      title: "Gasolina", category: "transport", amountCents: 30_000,
      type: "expense", occurredAt: "2026-12-12T18:00:00.000Z",
    }),
  }));
  expect(response.status).toBe(403);
  expect(await response.json()).toMatchObject({ code: "QUEUED_ACCOUNT_MISMATCH" });
  expect(from).not.toHaveBeenCalled();
});

it("primero valida la cuenta y después acepta movimientos offline nuevos y anteriores", async () => {
  const userId = "20000000-0000-4000-8000-000000000001";
  const itemId = "20000000-0000-4000-8000-000000000003";
  getClaims.mockResolvedValue({ data: { claims: { sub: userId } }, error: null });
  const insert = vi.fn((row: unknown) => ({ select: () => ({ single: async () => ({ data: row, error: null }) }) }));
  from.mockReturnValue({ insert });
  for (const fields of [{}, { budgetItemId: itemId, queuedOwnerId: userId }]) {
    const response = await POST(new Request("http://localhost/api/transactions", {
      method: "POST",
      body: JSON.stringify({
        id: "20000000-0000-4000-8000-000000000004",
        title: "Gasolina", category: "transport", amountCents: 30_000,
        type: "expense", occurredAt: "2026-12-12T18:00:00.000Z", ...fields,
      }),
    }));
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({
      transaction: { owner_id: userId, budget_item_id: fields.budgetItemId ?? null },
    });
  }
});
