import Link from "next/link";
import { after } from "next/server";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHead } from "@/components/admin/ui";
import { cop, dateCO } from "@/lib/format";
import { maybeAutoExpire } from "@/lib/order-expiry";
import { ExpireCard } from "./expire-card";
import { ORDER_STATUS_OPTIONS, PAYMENT_STATUS_LABELS, orderStatusLabel, orderStatusTone, paymentStatusMeta } from "@/lib/order-labels";

export const metadata = { title: "Pedidos" };
export const dynamic = "force-dynamic";

export default async function Pedidos({ searchParams }: { searchParams: Promise<{ pago?: string; estado?: string }> }) {
  const user = await requireUser(["ADMIN", "COMERCIAL"]);
  // Expiración automática de pedidos sin pago: tras responder, como máximo una vez por hora (ver docs/FASE-2.md).
  after(() => maybeAutoExpire());
  const { pago, estado } = await searchParams;
  const filter = PAYMENT_STATUS_LABELS.find((s) => s.value === pago)?.value;
  const stFilter = ORDER_STATUS_OPTIONS.find((s) => s.value === estado)?.value;
  const href = (p?: string, e?: string) => { const q = new URLSearchParams(); if (p) q.set("pago", p); if (e) q.set("estado", e); const qs = q.toString(); return `/admin/pedidos${qs ? `?${qs}` : ""}`; };
  const orders = await db.order.findMany({ where: { ...(filter ? { paymentStatus: filter } : {}), ...(stFilter ? { status: stFilter } : {}) }, include: { customer: true }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <div className="max-w-5xl">
      <PageHead title="Pedidos" />
      {user.role === "ADMIN" && <ExpireCard />}
      <nav aria-label="Filtrar por pago" className="mb-3 flex flex-wrap gap-2">
        <Link href={href(undefined, stFilter)} className="chip" aria-current={!filter ? "true" : undefined}>Todos los pagos</Link>
        {PAYMENT_STATUS_LABELS.map((s) => <Link key={s.value} href={href(s.value, stFilter)} className="chip" aria-current={filter === s.value ? "true" : undefined}>{s.label}</Link>)}
      </nav>
      <nav aria-label="Filtrar por estado" className="mb-4 flex flex-wrap gap-2">
        <Link href={href(filter)} className="chip" aria-current={!stFilter ? "true" : undefined}>Todos los estados</Link>
        {ORDER_STATUS_OPTIONS.map((s) => <Link key={s.value} href={href(filter, s.value)} className="chip" aria-current={stFilter === s.value ? "true" : undefined}>{s.label}</Link>)}
      </nav>
      <div className="divide-y divide-line card">
        {orders.length === 0 && <p className="p-6 text-sm text-muted">No hay pedidos.</p>}
        {orders.map((o) => (
          <Link key={o.id} href={`/admin/pedidos/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-mint">
            <div className="min-w-0">
              <p className="font-medium">{o.number} · {o.customer.companyName}</p>
              <p className="truncate text-xs text-muted">{dateCO(o.createdAt)} · {cop(o.total)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {o.refundRequired && <span className="tag tag-error">Reembolso manual</span>}
              <span className={`tag ${orderStatusTone(o.status)}`}>{orderStatusLabel(o.status)}</span>
              <span className={`tag ${paymentStatusMeta(o.paymentStatus).tone}`}>{paymentStatusMeta(o.paymentStatus).label}</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
