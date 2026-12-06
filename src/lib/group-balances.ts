export type GroupMemberBalance = {
  userId: string;
  balanceCents: number;
};

export type SettlementSuggestion = {
  payerId: string;
  payeeId: string;
  amountCents: number;
};

type PendingBalance = {
  userId: string;
  remainingCents: number;
};

export function calculateSettlementSuggestions(
  balances: GroupMemberBalance[],
): SettlementSuggestion[] {
  const debtors = balances
    .filter((balance) => balance.balanceCents < 0)
    .map((balance) => ({
      userId: balance.userId,
      remainingCents: Math.abs(Math.trunc(balance.balanceCents)),
    }))
    .sort(comparePendingBalances);
  const creditors = balances
    .filter((balance) => balance.balanceCents > 0)
    .map((balance) => ({
      userId: balance.userId,
      remainingCents: Math.trunc(balance.balanceCents),
    }))
    .sort(comparePendingBalances);

  const suggestions: SettlementSuggestion[] = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    if (!debtor || !creditor) break;

    const amountCents = Math.min(
      debtor.remainingCents,
      creditor.remainingCents,
    );

    if (amountCents > 0) {
      suggestions.push({
        payerId: debtor.userId,
        payeeId: creditor.userId,
        amountCents,
      });
    }

    debtor.remainingCents -= amountCents;
    creditor.remainingCents -= amountCents;

    if (debtor.remainingCents === 0) debtorIndex += 1;
    if (creditor.remainingCents === 0) creditorIndex += 1;
  }

  return suggestions;
}

function comparePendingBalances(a: PendingBalance, b: PendingBalance) {
  return (
    b.remainingCents - a.remainingCents || a.userId.localeCompare(b.userId)
  );
}
