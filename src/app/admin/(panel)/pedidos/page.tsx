import Link from "next/link";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { PageHead } from "@/components/admin/ui";
import { cop, dateCO } from "@/lib/format";
import { PAYMENT_STATUS_LABELS, orderStatusLabel, paymentStatusMeta } from "@/lib/order-labels";

export const metadata = { title: "Pedidos" };
export const dynamic = "force-dynamic";

export default async function Pedidos({ searchParams }: { searchParams: Promise<{ pago?: string }> }) {
  await requireUser(["ADMIN", "COMERCIAL"]);
  const { pago } = await searchParams;
  const filter = PAYMENT_STATUS_LABELS.find((s) => s.value === pago)?.value;
  const orders = await db.order.findMany({ where: filter ? { paymentStatus: filter } : {}, include: { customer: true }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <div className="max-w-5xl">
      <PageHead title="Pedidos" />
      <div className="mb-4 flex flex-wrap gap-2">
        <Link href="/admin/pedidos" className="chip" aria-current={!filter ? "true" : undefined}>Todos</Link>
        {PAYMENT_STATUS_LABELS.map((s) => <Link key={s.value} href={`/admin/pedidos?pago=${s.value}`} className="chip" aria-current={filter === s.value ? "true" : undefined}>{s.label}</Link>)}
      </div>
      <div className="divide-y divide-line card">
        {orders.length === 0 && <p className="p-6 text-sm text-muted">No hay pedidos.</p>}
        {orders.map((o) => (
          <Link key={o.id} href={`/admin/pedidos/${o.id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-mint">
            <div className="min-w-0">
              <p className="font-medium">{o.number} · {o.customer.companyName}</p>
              <p className="truncate text-xs text-muted">{dateCO(o.createdAt)} · {cop(o.total)} · {orderStatusLabel(o.status)}</p>
            </div>
            <span className={`tag ${paymentStatusMeta(o.paymentStatus).tone}`}>{paymentStatusMeta(o.paymentStatus).label}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
