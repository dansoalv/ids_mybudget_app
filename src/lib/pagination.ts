export const groupHistoryPageSize = 10;

export type GroupHistoryPageParam = "expensesPage" | "settlementsPage";
export type GroupHistoryAnchor = "group-expenses" | "group-settlements";

export function parsePage(value: string | undefined) {
  const page = Number(value);
  return Number.isSafeInteger(page) && page > 0 ? Math.min(page, 10_000) : 1;
}

export function getPageRange(page: number, pageSize = groupHistoryPageSize) {
  const from = (page - 1) * pageSize;
  return { from, to: from + pageSize - 1 };
}

export function getTotalPages(totalCount: number, pageSize = groupHistoryPageSize) {
  return Math.max(1, Math.ceil(totalCount / pageSize));
}

export function buildGroupHistoryHref({
  groupId,
  pageParam,
  targetPage,
  otherPageParam,
  otherPage,
  anchor,
}: {
  groupId: string;
  pageParam: GroupHistoryPageParam;
  targetPage: number;
  otherPageParam: GroupHistoryPageParam;
  otherPage: number;
  anchor: GroupHistoryAnchor;
}) {
  const params = new URLSearchParams();
  if (targetPage > 1) params.set(pageParam, String(targetPage));
  if (otherPage > 1) params.set(otherPageParam, String(otherPage));
  const query = params.toString();
  return `/groups/${groupId}${query ? `?${query}` : ""}#${anchor}`;
}
