import { describe, expect, it } from "vitest";

import { buildGroupHistoryHref, getPageRange, getTotalPages, parsePage } from "./pagination";

describe("group history pagination", () => {
  it("lee sólo páginas enteras y positivas", () => {
    expect(parsePage("3")).toBe(3);
    expect(parsePage("0")).toBe(1);
    expect(parsePage("-2")).toBe(1);
    expect(parsePage("1.5")).toBe(1);
    expect(parsePage("texto")).toBe(1);
    expect(parsePage(undefined)).toBe(1);
  });

  it("genera rangos inclusivos de diez registros", () => {
    expect(getPageRange(1)).toEqual({ from: 0, to: 9 });
    expect(getPageRange(2)).toEqual({ from: 10, to: 19 });
    expect(getPageRange(5)).toEqual({ from: 40, to: 49 });
  });

  it("calcula las páginas necesarias para todo el historial", () => {
    expect(getTotalPages(0)).toBe(1);
    expect(getTotalPages(10)).toBe(1);
    expect(getTotalPages(11)).toBe(2);
    expect(getTotalPages(30)).toBe(3);
  });

  it("conserva la página de la otra lista al navegar", () => {
    expect(buildGroupHistoryHref({
      groupId: "group-id",
      pageParam: "expensesPage",
      targetPage: 3,
      otherPageParam: "settlementsPage",
      otherPage: 2,
      anchor: "group-expenses",
    })).toBe("/groups/group-id?expensesPage=3&settlementsPage=2#group-expenses");
  });

  it("omite parámetros de la primera página", () => {
    expect(buildGroupHistoryHref({
      groupId: "group-id",
      pageParam: "settlementsPage",
      targetPage: 1,
      otherPageParam: "expensesPage",
      otherPage: 1,
      anchor: "group-settlements",
    })).toBe("/groups/group-id#group-settlements");
  });
});
