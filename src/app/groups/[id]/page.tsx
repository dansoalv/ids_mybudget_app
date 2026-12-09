import Link from "next/link";
import { notFound } from "next/navigation";
import { Copy, Crown, HandCoins, ReceiptText, UserPlus, Users } from "lucide-react";

import { AppHeader } from "@/components/app-header";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EditModal } from "@/components/edit-modal";
import { ExpenseParticipantSelector } from "@/components/expense-participant-selector";
import { MobileNavigation } from "@/components/mobile-navigation";
import { createInvitation, createSettlement, createSharedExpense, deleteGroup, deleteSettlement, deleteSharedExpense, updateGroup, updateSettlement, updateSharedExpense } from "@/app/groups/actions";
import { getAppUrl } from "@/lib/app-url";
import { requireUser } from "@/lib/auth";
import { readBillingAccess } from "@/lib/billing/entitlements";
import { calculateSettlementSuggestions } from "@/lib/group-balances";
import { formatMoney } from "@/lib/money";
import { buildGroupHistoryHref, getPageRange, getTotalPages, groupHistoryPageSize, parsePage, type GroupHistoryAnchor, type GroupHistoryPageParam } from "@/lib/pagination";

export default async function GroupDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ invite?: string; error?: string; success?: string; expensesPage?: string; settlementsPage?: string }>;
}) {
  const { id } = await params;
  const query = await searchParams;
  const expensesPage = parsePage(query.expensesPage);
  const settlementsPage = parsePage(query.settlementsPage);
  const expensesRange = getPageRange(expensesPage);
  const settlementsRange = getPageRange(settlementsPage);
  const { supabase, user } = await requireUser();
  const [groupResult, membersResult, transactionsResult, balancesResult, settlementsResult, spendingResult, billingAccess] = await Promise.all([
    supabase.from("groups").select("id,name,kind,currency,owner_id").eq("id", id).single(),
    supabase.from("group_members").select("user_id,role,joined_at").eq("group_id", id).order("joined_at"),
    supabase.from("transactions").select("id,title,amount_cents,category,occurred_at,paid_by,created_by", { count: "exact" }).eq("group_id", id).order("occurred_at", { ascending: false }).range(expensesRange.from, expensesRange.to),
    supabase.from("group_member_balances").select("user_id,balance_cents").eq("group_id", id),
    supabase.from("settlements").select("id,payer_id,payee_id,amount_cents,note,settled_at,created_by", { count: "exact" }).eq("group_id", id).order("settled_at", { ascending: false }).range(settlementsRange.from, settlementsRange.to),
    supabase.from("group_spending_totals").select("total_expense_cents,expense_count").eq("group_id", id).maybeSingle(),
    readBillingAccess(supabase, user.id),
  ]);

  if (groupResult.error || !groupResult.data) notFound();
  const group = groupResult.data;
  const members = membersResult.data ?? [];
  const memberIds = members.map((member) => member.user_id);
  const profilesResult = memberIds.length
    ? await supabase.from("profiles").select("id,display_name").in("id", memberIds)
    : { data: [] };
  const names = new Map((profilesResult.data ?? []).map((profile) => [profile.id, profile.display_name]));
  const transactions = transactionsResult.data ?? [];
  const transactionIds = transactions.map((transaction) => transaction.id);
  const splitsResult = transactionIds.length
    ? await supabase.from("expense_splits").select("transaction_id,user_id").in("transaction_id", transactionIds)
    : { data: [] };
  const participantIdsByTransaction = new Map<string, string[]>();
  for (const split of splitsResult.data ?? []) {
    participantIdsByTransaction.set(split.transaction_id, [
      ...(participantIdsByTransaction.get(split.transaction_id) ?? []),
      split.user_id,
    ]);
  }
  const participantOptions = members.map((member) => ({
    id: member.user_id,
    name: names.get(member.user_id) ?? "Integrante",
  }));
  const currentRole = members.find((member) => member.user_id === user.id)?.role;
  const canInvite = currentRole === "owner" || currentRole === "admin";
  const canEditGroup = billingAccess.hasPlus && canInvite;
  const canDeleteGroup = billingAccess.hasPlus && currentRole === "owner";
  const invitationUrl = query.invite ? `${getAppUrl()}/invite/${query.invite}` : null;
  const totalExpenseCents = spendingResult.data?.total_expense_cents ?? 0;
  const expenseCount = spendingResult.data?.expense_count ?? 0;
  const balances = (balancesResult.data ?? []).flatMap((balance) =>
    balance.user_id
      ? [{ userId: balance.user_id, balanceCents: balance.balance_cents ?? 0 }]
      : [],
  );
  const settlementSuggestions = calculateSettlementSuggestions(balances);
  const transfersByMember = new Map<string, MemberTransfer[]>();
  for (const suggestion of settlementSuggestions) {
    appendMemberTransfer(transfersByMember, suggestion.payerId, {
      counterpartyId: suggestion.payeeId,
      amountCents: suggestion.amountCents,
      direction: "pay",
    });
    appendMemberTransfer(transfersByMember, suggestion.payeeId, {
      counterpartyId: suggestion.payerId,
      amountCents: suggestion.amountCents,
      direction: "receive",
    });
  }

  return (
    <div className="min-h-dvh bg-surface pb-[calc(6.5rem+env(safe-area-inset-bottom))] text-ink lg:pb-12">
      <AppHeader title={group.name} backHref="/groups" />
      <main className="mx-auto max-w-6xl px-5 py-8 sm:px-8">
        {(query.error || query.success) ? (
          <div className={`mb-6 rounded-2xl px-5 py-4 text-sm font-bold ${query.error ? "bg-accent/15 text-ink" : "bg-aqua/35 text-ink"}`}>
            {query.error ?? successMessage(query.success)}
          </div>
        ) : null}

        {canInvite ? <div className="mb-6 flex justify-end">{canEditGroup ? <EditModal title="Administrar grupo" description="Cambia la información del grupo o elimínalo si eres el propietario." triggerLabel="Administrar grupo" triggerClassName="bg-white shadow-sm" icon="settings"><form action={updateGroup} className="grid gap-4"><input type="hidden" name="groupId" value={id} /><label className="block"><span className="text-sm font-bold">Nombre</span><input name="name" defaultValue={group.name} required minLength={2} maxLength={80} className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 px-4" /></label><label className="block"><span className="text-sm font-bold">Tipo</span><select name="kind" defaultValue={group.kind} className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-4"><option value="household">Hogar o pareja</option><option value="trip">Viaje</option><option value="friends">Amigos</option><option value="other">Otro</option></select></label><button className="min-h-12 rounded-xl bg-gold px-4 font-extrabold text-ink">Guardar grupo</button></form>{canDeleteGroup ? <form action={deleteGroup} className="mt-4 border-t border-slate-200 pt-4"><input type="hidden" name="groupId" value={id} /><ConfirmDeleteButton message={`¿Eliminar el grupo “${group.name}”? Se eliminarán permanentemente sus gastos, divisiones y liquidaciones.`} label="Eliminar grupo" className="w-full" /></form> : null}</EditModal> : <Link href="/profile#subscription" className="flex min-h-11 items-center gap-2 rounded-xl bg-cream px-4 text-sm font-extrabold text-ink"><Crown className="size-4" />Edición y eliminación con Plus</Link>}</div> : null}

        <section className="grid gap-5 lg:grid-cols-[240px_minmax(0,2fr)_minmax(220px,1fr)]">
          <article className="rounded-[2rem] bg-navy p-6 text-white">
            <span className="grid size-11 place-items-center rounded-2xl bg-white/12 text-gold"><ReceiptText className="size-5" /></span>
            <p className="mt-5 text-sm font-bold text-white/65">Total gastado</p>
            <p className="mt-2 text-3xl font-extrabold tracking-tight">{formatMoney(totalExpenseCents)}</p>
            <p className="mt-2 text-sm font-semibold text-white/55">{expenseCount} {expenseCount === 1 ? "gasto registrado" : "gastos registrados"}</p>
            <p className="mt-5 border-t border-white/10 pt-4 text-xs font-semibold leading-5 text-white/45">Acumulado histórico de este grupo.</p>
          </article>
          <article className="rounded-[2rem] bg-gold p-6 text-ink">
            <p className="text-sm font-bold text-ink/55">Balance del grupo</p>
            <h2 className="mt-1 text-xl font-extrabold">Quién paga a quién</h2>
            <p className="mt-1 text-sm leading-6 text-ink/60">Pagos sugeridos para que todos queden al corriente.</p>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              {balances.map((balance) => {
                const amount = balance.balanceCents;
                const memberTransfers = transfersByMember.get(balance.userId) ?? [];
                return (
                  <div key={balance.userId} className="rounded-2xl bg-white/45 p-4">
                    <p className="text-sm font-bold">{names.get(balance.userId) ?? "Integrante"}{balance.userId === user.id ? " (Tú)" : ""}</p>
                    <p className="mt-1 text-xl font-extrabold text-ink">{amount >= 0 ? "+" : "−"}{formatMoney(Math.abs(amount))}</p>
                    <p className="mt-1 text-xs text-ink/50">{amount > 0 ? "Debe recibir" : amount < 0 ? "Debe pagar" : "Al corriente"}</p>
                    {memberTransfers.length > 0 ? (
                      <div className="mt-3 space-y-2 border-t border-ink/10 pt-3">
                        {memberTransfers.map((transfer) => (
                          <div key={`${transfer.direction}-${transfer.counterpartyId}`} className="flex items-center justify-between gap-3 rounded-xl bg-white/65 px-3 py-2.5">
                            <p className="min-w-0 truncate text-xs font-bold text-ink/65">
                              {transfer.direction === "pay" ? "Pagar a" : "Recibir de"} {names.get(transfer.counterpartyId) ?? "Integrante"}
                            </p>
                            <p className="shrink-0 text-sm font-extrabold">{formatMoney(transfer.amountCents)}</p>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {settlementSuggestions.length > 0 ? <p className="mt-4 text-xs font-semibold leading-5 text-ink/50">Las sugerencias usan los gastos y liquidaciones registrados hasta ahora.</p> : null}
          </article>
          <article className="rounded-[2rem] bg-white p-6 shadow-sm">
            <span className="grid size-11 place-items-center rounded-2xl bg-cream text-accent"><Users className="size-5" /></span>
            <h2 className="mt-4 font-extrabold">{members.length} integrantes</h2>
            <div className="mt-4 space-y-3">
              {members.map((member) => <div key={member.user_id} className="flex items-center gap-3"><span className="grid size-9 place-items-center rounded-full bg-aqua/30 text-xs font-extrabold text-ink">{(names.get(member.user_id) ?? "U").slice(0, 1)}</span><div><p className="text-sm font-bold">{names.get(member.user_id) ?? "Usuario"}</p><p className="text-xs capitalize text-slate-400">{member.role}</p></div></div>)}
            </div>
          </article>
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-2">
          <ActionCard icon={<ReceiptText className="size-5" />} title="Nuevo gasto compartido" subtitle="Elige quiénes participan en este gasto.">
            <form action={createSharedExpense} className="mt-5 grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="groupId" value={id} />
              <Field label="Concepto" name="title" placeholder="Supermercado" />
              <Field label="Cantidad" name="amount" type="number" placeholder="0.00" />
              <label className="block"><span className="text-sm font-bold">Categoría</span><select name="category" className="mt-2 min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4"><option value="food">Alimentos</option><option value="home">Hogar</option><option value="transport">Transporte</option><option value="entertainment">Ocio</option><option value="other">Otros</option></select></label>
              <label className="block"><span className="text-sm font-bold">Pagó</span><select name="paidBy" defaultValue={user.id} className="mt-2 min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4">{members.map((member) => <option key={member.user_id} value={member.user_id}>{names.get(member.user_id)}</option>)}</select></label>
              <ExpenseParticipantSelector participants={participantOptions} className="sm:col-span-2" />
              <button className="min-h-12 rounded-2xl bg-accent px-5 font-extrabold text-ink sm:col-span-2">Guardar gasto</button>
            </form>
          </ActionCard>

          <ActionCard icon={<HandCoins className="size-5" />} title="Registrar liquidación" subtitle="Anota un pago realizado entre integrantes.">
            <form action={createSettlement} className="mt-5 grid gap-4 sm:grid-cols-2">
              <input type="hidden" name="groupId" value={id} />
              <MemberSelect label="Pagó" name="payerId" members={members} names={names} currentUserId={user.id} />
              <MemberSelect label="Recibió" name="payeeId" members={members} names={names} />
              <Field label="Cantidad" name="amount" type="number" placeholder="0.00" />
              <Field label="Nota" name="note" placeholder="Transferencia" required={false} />
              <button className="min-h-12 rounded-2xl bg-gold px-5 font-extrabold text-ink sm:col-span-2">Registrar pago</button>
            </form>
          </ActionCard>
        </section>

        {canInvite ? (
          <section className="mt-6 rounded-[2rem] bg-cream p-6">
            <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-white text-accent"><UserPlus className="size-5" /></span><div><h2 className="font-extrabold">Invitar integrante</h2><p className="text-sm text-slate-500">Cada enlace sirve para una persona y vence en 7 días.</p></div></div>
            <form action={createInvitation} className="mt-5 flex flex-col gap-3 sm:flex-row"><input type="hidden" name="groupId" value={id} /><input name="email" type="email" placeholder="Correo específico (opcional)" className="min-h-12 min-w-0 flex-1 rounded-2xl border border-white bg-white px-4" /><button className="min-h-12 rounded-2xl bg-accent px-5 font-extrabold text-ink">Crear enlace</button></form>
            {invitationUrl ? <div className="mt-4 flex items-center gap-3 rounded-2xl bg-white p-4"><Copy className="size-5 shrink-0 text-teal" /><p className="min-w-0 flex-1 break-all text-sm font-semibold">{invitationUrl}</p></div> : null}
          </section>
        ) : null}

        <section id="group-expenses" className="scroll-mt-6 mt-6 rounded-[2rem] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-lg font-extrabold">Gastos registrados</h2><p className="mt-1 text-sm text-slate-500">Historial completo del grupo, ordenado del más reciente.</p></div>
            <span className="rounded-full bg-aqua/25 px-3 py-1.5 text-xs font-extrabold text-ink">{transactionsResult.count ?? 0} en total</span>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {transactions.map((transaction) => {
              const isCreator = transaction.created_by === user.id;
              const isGroupAdmin = currentRole === "owner" || currentRole === "admin";
              const canEdit = billingAccess.hasPlus && (isCreator || isGroupAdmin);
              const canDelete = isCreator || (billingAccess.hasPlus && isGroupAdmin);
              const transactionParticipantIds = participantIdsByTransaction.get(transaction.id) ?? [];
              return (
                <div key={transaction.id} className="py-4">
                  <div className="flex items-center gap-4"><span className="grid size-10 place-items-center rounded-2xl bg-aqua/20 text-brand"><ReceiptText className="size-5" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{transaction.title}</p><p className="text-xs text-slate-500">Pagó {names.get(transaction.paid_by ?? "") ?? "Integrante"} · {transactionParticipantIds.length} {transactionParticipantIds.length === 1 ? "participante" : "participantes"} · {formatHistoryDate(transaction.occurred_at)}</p></div><p className="font-extrabold">{formatMoney(transaction.amount_cents)}</p></div>
                  {canEdit ? (
                    <div className="mt-3">
                      <EditModal title="Editar gasto compartido" description="Actualiza los datos y elige nuevamente quiénes participan." triggerLabel="Editar gasto" triggerClassName="w-full">
                        <form action={updateSharedExpense} className="grid gap-3 sm:grid-cols-2">
                          <input type="hidden" name="groupId" value={id} />
                          <input type="hidden" name="transactionId" value={transaction.id} />
                          <label className="block sm:col-span-2"><span className="text-sm font-bold">Concepto</span><input name="title" defaultValue={transaction.title} required minLength={2} className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3" /></label>
                          <label className="block"><span className="text-sm font-bold">Importe</span><input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={(transaction.amount_cents / 100).toFixed(2)} required className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3" /></label>
                          <label className="block"><span className="text-sm font-bold">Categoría</span><select name="category" defaultValue={transaction.category} className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3"><option value="food">Alimentos</option><option value="home">Hogar</option><option value="transport">Transporte</option><option value="entertainment">Ocio</option><option value="other">Otros</option></select></label>
                          <MemberSelect label="Pagó" name="paidBy" members={members} names={names} currentUserId={transaction.paid_by ?? undefined} />
                          <label className="block"><span className="text-sm font-bold">Fecha</span><input name="occurredOn" type="date" defaultValue={transaction.occurred_at.slice(0, 10)} required className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3" /></label>
                          <ExpenseParticipantSelector participants={participantOptions} defaultSelectedIds={transactionParticipantIds} className="sm:col-span-2" />
                          <button className="min-h-12 rounded-xl bg-gold px-4 font-extrabold text-ink sm:col-span-2">Guardar cambios</button>
                        </form>
                        {canDelete ? <DeleteSharedExpenseForm groupId={id} transactionId={transaction.id} title={transaction.title} className="mt-4 border-t border-slate-200 pt-4" /> : null}
                      </EditModal>
                    </div>
                  ) : canDelete ? <DeleteSharedExpenseForm groupId={id} transactionId={transaction.id} title={transaction.title} className="mt-3" /> : null}
                </div>
              );
            })}
            {transactions.length === 0 ? <p className="py-8 text-center text-sm font-semibold text-slate-400">No hay gastos en esta página.</p> : null}
          </div>
          <GroupHistoryPagination groupId={id} page={expensesPage} totalCount={transactionsResult.count ?? 0} pageParam="expensesPage" otherPageParam="settlementsPage" otherPage={settlementsPage} anchor="group-expenses" label="Paginación de gastos" />
        </section>

        <section id="group-settlements" className="scroll-mt-6 mt-6 rounded-[2rem] bg-white p-6 shadow-sm">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div><h2 className="text-lg font-extrabold">Pagos y liquidaciones</h2><p className="mt-1 text-sm text-slate-500">Historial completo de pagos entre integrantes.</p></div>
            <span className="rounded-full bg-cream px-3 py-1.5 text-xs font-extrabold text-ink">{settlementsResult.count ?? 0} en total</span>
          </div>
          <div className="mt-4 divide-y divide-slate-100">
            {(settlementsResult.data ?? []).map((settlement) => {
              const canManage = billingAccess.hasPlus && (settlement.created_by === user.id || currentRole === "owner" || currentRole === "admin");
              const payer = names.get(settlement.payer_id) ?? "Integrante";
              const payee = names.get(settlement.payee_id) ?? "Integrante";
              return (
                <div key={settlement.id} className="py-4">
                  <div className="flex items-center gap-4"><span className="grid size-10 place-items-center rounded-2xl bg-cream text-brand"><HandCoins className="size-5" /></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{payer} pagó a {payee}</p><p className="truncate text-xs text-slate-500">{settlement.note || "Sin nota"} · {formatHistoryDate(settlement.settled_at)}</p></div><p className="font-extrabold">{formatMoney(settlement.amount_cents)}</p></div>
                  {canManage ? <div className="mt-3"><EditModal title="Editar liquidación" description={`${payer} pagó a ${payee}. Puedes corregir el importe, la fecha o la nota.`} triggerLabel="Editar liquidación" triggerClassName="w-full"><form action={updateSettlement} className="grid gap-3 sm:grid-cols-2"><input type="hidden" name="groupId" value={id} /><input type="hidden" name="settlementId" value={settlement.id} /><label className="block"><span className="text-sm font-bold">Importe</span><input name="amount" type="number" inputMode="decimal" min="0.01" step="0.01" defaultValue={(settlement.amount_cents / 100).toFixed(2)} required className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3" /></label><label className="block"><span className="text-sm font-bold">Fecha</span><input name="settledOn" type="date" defaultValue={settlement.settled_at.slice(0, 10)} required className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3" /></label><label className="block sm:col-span-2"><span className="text-sm font-bold">Nota</span><input name="note" defaultValue={settlement.note ?? ""} maxLength={300} className="mt-2 min-h-12 w-full rounded-xl border border-slate-200 bg-white px-3" /></label><button className="min-h-12 rounded-xl bg-gold px-4 font-extrabold text-ink sm:col-span-2">Guardar cambios</button></form><form action={deleteSettlement} className="mt-4 border-t border-slate-200 pt-4"><input type="hidden" name="groupId" value={id} /><input type="hidden" name="settlementId" value={settlement.id} /><ConfirmDeleteButton message={`¿Eliminar la liquidación de ${payer} a ${payee}? Los balances se recalcularán.`} label="Eliminar liquidación" className="w-full" /></form></EditModal></div> : null}
                </div>
              );
            })}
            {(settlementsResult.data ?? []).length === 0 ? <p className="py-8 text-center text-sm font-semibold text-slate-400">No hay pagos en esta página.</p> : null}
          </div>
          <GroupHistoryPagination groupId={id} page={settlementsPage} totalCount={settlementsResult.count ?? 0} pageParam="settlementsPage" otherPageParam="expensesPage" otherPage={expensesPage} anchor="group-settlements" label="Paginación de pagos y liquidaciones" />
        </section>
      </main>
      <MobileNavigation active="groups" />
    </div>
  );
}

function successMessage(value?: string) {
  if (value === "group-updated") return "Grupo actualizado.";
  if (value === "expense") return "Gasto compartido registrado.";
  if (value === "expense-updated") return "Gasto compartido actualizado.";
  if (value === "expense-deleted") return "Gasto compartido eliminado y saldos recalculados.";
  if (value === "settlement") return "Liquidación registrada.";
  if (value === "settlement-updated") return "Liquidación actualizada y balances recalculados.";
  if (value === "settlement-deleted") return "Liquidación eliminada y balances recalculados.";
  if (value === "joined") return "Te uniste al grupo.";
  return "Cambios guardados.";
}

function ActionCard({ icon, title, subtitle, children }: { icon: React.ReactNode; title: string; subtitle: string; children: React.ReactNode }) {
  return <article className="rounded-[2rem] bg-white p-6 shadow-sm"><div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-2xl bg-aqua/25 text-brand">{icon}</span><div><h2 className="font-extrabold">{title}</h2><p className="text-sm text-slate-500">{subtitle}</p></div></div>{children}</article>;
}

function Field({ label, name, type = "text", placeholder, required = true }: { label: string; name: string; type?: string; placeholder: string; required?: boolean }) {
  return <label className="block"><span className="text-sm font-bold">{label}</span><input name={name} type={type} required={required} min={type === "number" ? "0.01" : undefined} step={type === "number" ? "0.01" : undefined} placeholder={placeholder} className="mt-2 min-h-12 w-full rounded-2xl border border-slate-200 px-4 outline-none focus:border-teal" /></label>;
}

function MemberSelect({ label, name, members, names, currentUserId }: { label: string; name: string; members: { user_id: string }[]; names: Map<string, string>; currentUserId?: string }) {
  return <label className="block"><span className="text-sm font-bold">{label}</span><select name={name} defaultValue={currentUserId} className="mt-2 min-h-12 w-full rounded-2xl border border-slate-200 bg-white px-4">{members.map((member) => <option key={member.user_id} value={member.user_id}>{names.get(member.user_id)}</option>)}</select></label>;
}

function DeleteSharedExpenseForm({ groupId, transactionId, title, className }: { groupId: string; transactionId: string; title: string; className?: string }) {
  return <form action={deleteSharedExpense} className={className}><input type="hidden" name="groupId" value={groupId} /><input type="hidden" name="transactionId" value={transactionId} /><ConfirmDeleteButton message={`¿Eliminar “${title}” del grupo? También se recalcularán los saldos.`} label="Eliminar gasto" className="w-full" /></form>;
}

function GroupHistoryPagination({
  groupId,
  page,
  totalCount,
  pageParam,
  otherPageParam,
  otherPage,
  anchor,
  label,
}: {
  groupId: string;
  page: number;
  totalCount: number;
  pageParam: GroupHistoryPageParam;
  otherPageParam: GroupHistoryPageParam;
  otherPage: number;
  anchor: GroupHistoryAnchor;
  label: string;
}) {
  const totalPages = getTotalPages(totalCount);
  if (totalPages <= 1) return null;

  const buildHref = (targetPage: number) => buildGroupHistoryHref({
    groupId,
    pageParam,
    targetPage,
    otherPageParam,
    otherPage,
    anchor,
  });

  return (
    <nav className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-5" aria-label={label}>
      <p className="text-sm font-bold text-slate-500">Página {page} de {totalPages} · {groupHistoryPageSize} por página</p>
      <div className="flex gap-2">
        {page > 1 ? <Link href={buildHref(page - 1)} className="flex min-h-11 items-center rounded-xl border border-slate-200 bg-white px-4 text-sm font-extrabold text-ink">Anterior</Link> : <span className="flex min-h-11 items-center rounded-xl bg-slate-100 px-4 text-sm font-extrabold text-slate-300">Anterior</span>}
        {page < totalPages ? <Link href={buildHref(page + 1)} className="flex min-h-11 items-center rounded-xl bg-gold px-4 text-sm font-extrabold text-ink">Siguiente</Link> : <span className="flex min-h-11 items-center rounded-xl bg-slate-100 px-4 text-sm font-extrabold text-slate-300">Siguiente</span>}
      </div>
    </nav>
  );
}

function formatHistoryDate(value: string) {
  return new Intl.DateTimeFormat("es-MX", { day: "numeric", month: "short", year: "numeric" }).format(new Date(value));
}

type MemberTransfer = {
  counterpartyId: string;
  amountCents: number;
  direction: "pay" | "receive";
};

function appendMemberTransfer(
  transfersByMember: Map<string, MemberTransfer[]>,
  memberId: string,
  transfer: MemberTransfer,
) {
  transfersByMember.set(memberId, [
    ...(transfersByMember.get(memberId) ?? []),
    transfer,
  ]);
}
