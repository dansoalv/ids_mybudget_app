"use client";

import { useState } from "react";
import { planCategories } from "@/lib/monthly-plan";
import type { PlanItem } from "@/lib/read-monthly-plan";
import type { Transaction } from "@/types/finance";

const field = "mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3 text-base";

export function TransactionRubricFields({ transaction, items }: { transaction: Transaction; items: PlanItem[] }) {
  const [kind, setKind] = useState(transaction.type);
  const [category, setCategory] = useState<string>(transaction.type === "expense" ? transaction.category : "other");
  const [originalCategory, setOriginalCategory] = useState(category);
  const [itemId, setItemId] = useState(transaction.budgetItemId ?? "");
  const options = items.filter((item) => !item.archived_at || item.id === transaction.budgetItemId);
  return <>
    <label className="block text-sm font-bold">Tipo
      <select className={field} name="kind" value={kind} onChange={(event) => {
        const value = event.target.value === "income" ? "income" : "expense";
        if (value === "income") setItemId("");
        setKind(value);
      }}>
        <option value="expense">Gasto</option><option value="income">Ingreso</option>
      </select>
    </label>
    <label className="block text-sm font-bold">Categoría
      <select className={field} name="category" value={kind === "income" ? "salary" : category} onChange={(event) => {
        setCategory(event.target.value);
        if (itemId === (transaction.budgetItemId ?? "")) setOriginalCategory(event.target.value);
      }}>
        {kind === "income" ? <option value="salary">Ingresos</option> : Object.entries(planCategories).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
    </label>
    {kind === "expense" && (options.length > 0 || itemId) ? <label className="block text-sm font-bold sm:col-span-2">Rubro del plan (opcional)
      <select className={field} name="budgetItemId" value={itemId} onChange={(event) => {
        const id = event.target.value;
        setItemId(id);
        const item = options.find((option) => option.id === id);
        if (id === (transaction.budgetItemId ?? "")) setCategory(originalCategory);
        else if (item) setCategory(item.category);
      }}>
        <option value="">Sin rubro</option>
        {itemId && !options.some((item) => item.id === itemId) ? <option value={itemId}>Rubro actual</option> : null}
        {options.map((item) => <option key={item.id} value={item.id}>{item.name}{item.archived_at ? " (archivado)" : ""}</option>)}
      </select>
    </label> : <input type="hidden" name="budgetItemId" value="" />}
  </>;
}
