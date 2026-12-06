import { describe, expect, it } from "vitest";

import { calculateSettlementSuggestions } from "./group-balances";

describe("calculateSettlementSuggestions", () => {
  it("indica exactamente quién paga, a quién y cuánto", () => {
    expect(
      calculateSettlementSuggestions([
        { userId: "daniel", balanceCents: -45_800 },
        { userId: "victor", balanceCents: 45_800 },
      ]),
    ).toEqual([
      { payerId: "daniel", payeeId: "victor", amountCents: 45_800 },
    ]);
  });

  it("distribuye una deuda entre varias personas cuando es necesario", () => {
    expect(
      calculateSettlementSuggestions([
        { userId: "ana", balanceCents: -70_000 },
        { userId: "bruno", balanceCents: -30_000 },
        { userId: "carla", balanceCents: 60_000 },
        { userId: "diego", balanceCents: 40_000 },
      ]),
    ).toEqual([
      { payerId: "ana", payeeId: "carla", amountCents: 60_000 },
      { payerId: "ana", payeeId: "diego", amountCents: 10_000 },
      { payerId: "bruno", payeeId: "diego", amountCents: 30_000 },
    ]);
  });

  it("omite a integrantes que ya están al corriente", () => {
    expect(
      calculateSettlementSuggestions([
        { userId: "ana", balanceCents: 0 },
        { userId: "bruno", balanceCents: 0 },
      ]),
    ).toEqual([]);
  });
});
