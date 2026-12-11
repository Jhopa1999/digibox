import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/customer-auth";
import { cop, dateCO, num } from "@/lib/format";
import { orderStatusLabel, paymentStatusMeta } from "@/lib/order-labels";
import { AccountNav } from "../../nav";

export const metadata: Metadata = { title: "Pedido" };

export default async function PedidoDetalle({ params }: { params: Promise<{ number: string }> }) {
  const c = await requireCustomer();
  const { number } = await params;
  const o = await db.order.findFirst({ where: { number, customerId: c.id }, include: { items: true } });
  if (!o) notFound();
  const pay = paymentStatusMeta(o.paymentStatus);
  return (
    <>
      <AccountNav current="/cuenta/pedidos" />
      <Link href="/cuenta/pedidos" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-jade hover:underline">‹ Mis pedidos</Link>
      <h1 className="mt-2 text-4xl">Pedido {o.number}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        {dateCO(o.createdAt)}
        <span className={`tag ${pay.tone}`}>{pay.label}</span>
        <span className="tag bg-paper text-muted ring-1 ring-line">{orderStatusLabel(o.status)}</span>
        {o.paidAt && <span>Pagado el {dateCO(o.paidAt)}</span>}
      </p>
      {o.paymentStatus === "PENDIENTE" && <p className="mt-4"><Link href="/checkout" className="btn btn-primary btn-sm">Ir a pagar</Link></p>}

      <h2 className="mt-8 text-2xl">Productos</h2>
      <ul className="mt-4 divide-y divide-line card" aria-label="Líneas del pedido">
        {o.items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
            <div>
              <p className="font-semibold">{i.productName}</p>
              <p className="text-muted">{i.productCode ? `Ref. ${i.productCode} · ` : ""}{i.materialName}{i.gauge ? ` · ${i.gauge}` : ""}</p>
              <p className="text-muted">{num(i.quantity)} × {cop(i.unitPrice)}</p>
            </div>
            <p className="font-semibold">{cop(i.lineTotal)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-medium">{cop(o.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Envío</dt><dd className="font-medium">{cop(o.shipping)}</dd></div>
        <div className="flex justify-between border-t border-line pt-2 text-base"><dt className="font-semibold">Total</dt><dd className="font-semibold">{cop(o.total)}</dd></div>
      </dl>
      <p className="mt-1 text-xs text-muted">IVA incluido (19 %).</p>

      <div className="mt-8 grid gap-4 sm:grid-cols-2">
        <section className="card p-4 text-sm" aria-labelledby="h-ent">
          <h2 id="h-ent" className="font-sans text-base">Entrega</h2>
          <p className="mt-2">{o.shipContactName} · {o.shipPhone}</p>
          <p className="text-muted">{o.shipLine1}{o.shipLine2 ? `, ${o.shipLine2}` : ""}, {o.shipCity}, {o.shipDepartment}</p>
          {o.shipNotes && <p className="text-muted">{o.shipNotes}</p>}
        </section>
        <section className="card p-4 text-sm" aria-labelledby="h-fac">
          <h2 id="h-fac" className="font-sans text-base">Facturación</h2>
          <p className="mt-2">{o.billingName}</p>
          <p className="text-muted">NIT {o.billingNit}{o.billingDv ? `-${o.billingDv}` : ""} · {o.billingEmail}</p>
          <p className="text-muted">{o.billingAddress}, {o.billingCity}, {o.billingDept}</p>
        </section>
      </div>
    </>
  );
}
