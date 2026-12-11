import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/customer-auth";
import { cop, dateCO } from "@/lib/format";
import { orderStatusLabel, orderStatusTone, paymentStatusMeta } from "@/lib/order-labels";
import { AccountNav } from "../nav";

export const metadata: Metadata = { title: "Mis pedidos" };

export default async function Pedidos() {
  const c = await requireCustomer();
  const orders = await db.order.findMany({ where: { customerId: c.id }, include: { _count: { select: { items: true } } }, orderBy: { createdAt: "desc" }, take: 100 });
  return (
    <>
      <AccountNav current="/cuenta/pedidos" />
      <h1 className="text-4xl">Mis pedidos</h1>
      <div className="mt-8">
        {orders.length === 0 ? (
          <p className="text-sm text-muted">Aún no tienes pedidos. <Link href="/catalogo" className="font-semibold text-jade underline">Ver catálogo</Link></p>
        ) : (
          <ul className="divide-y divide-line card" aria-label="Historial de pedidos">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/cuenta/pedidos/${o.number}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-mint">
                  <div>
                    <p className="font-semibold">{o.number}</p>
                    <p className="text-sm text-muted">{dateCO(o.createdAt)} · {o._count.items} línea(s) · {cop(o.total)} (IVA incluido)</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <span className={`tag ${paymentStatusMeta(o.paymentStatus).tone}`}>{paymentStatusMeta(o.paymentStatus).label}</span>
                    <span className={`tag ${orderStatusTone(o.status)}`}>{orderStatusLabel(o.status)}</span>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
