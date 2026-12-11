import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/customer-auth";
import { cop, dateCO, num } from "@/lib/format";
import { orderStatusLabel, orderStatusTone, paymentMethodLabel, paymentStatusMeta } from "@/lib/order-labels";
import { TIMELINE_STEPS } from "@/lib/order-status";
import { AccountNav } from "../../nav";
import { PayOrderButton } from "./PayOrderButton";

export const metadata: Metadata = { title: "Pedido" };

export default async function PedidoDetalle({ params }: { params: Promise<{ number: string }> }) {
  const c = await requireCustomer();
  const { number } = await params;
  const o = await db.order.findFirst({
    where: { number, customerId: c.id },
    select: {
      number: true, status: true, paymentStatus: true, paymentMethod: true, createdAt: true, paidAt: true, shippedAt: true, deliveredAt: true, cancelledAt: true, cancelReason: true,
      carrier: true, trackingNumber: true, subtotal: true, shipping: true, total: true,
      shipContactName: true, shipPhone: true, shipLine1: true, shipLine2: true, shipCity: true, shipDepartment: true, shipNotes: true,
      billingName: true, billingNit: true, billingDv: true, billingEmail: true, billingAddress: true, billingCity: true, billingDept: true,
      items: { select: { id: true, productName: true, productCode: true, materialName: true, gauge: true, quantity: true, unitPrice: true, lineTotal: true, notes: true } },
      history: { where: { customerVisible: true }, orderBy: { createdAt: "desc" }, select: { id: true, kind: true, toStatus: true, note: true, createdAt: true } },
    },
  });
  if (!o) notFound();
  const pay = paymentStatusMeta(o.paymentStatus);
  const cancelled = o.status === "CANCELADO";
  const idx = TIMELINE_STEPS.findIndex((x) => x === o.status);
  return (
    <>
      <AccountNav current="/cuenta/pedidos" />
      <Link href="/cuenta/pedidos" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-jade hover:underline">‹ Mis pedidos</Link>
      <h1 className="mt-2 text-4xl">Pedido {o.number}</h1>
      <p className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted">
        {dateCO(o.createdAt)}
        <span className={`tag ${pay.tone}`}>{pay.label}</span>
        <span className={`tag ${orderStatusTone(o.status)}`}>{orderStatusLabel(o.status)}</span>
        {o.paidAt && <span>Pagado el {dateCO(o.paidAt)}{o.paymentMethod ? ` con ${paymentMethodLabel(o.paymentMethod)}` : ""}</span>}
      </p>
      {o.paymentStatus === "PENDIENTE" && o.status === "PENDIENTE_PAGO" && <PayOrderButton number={o.number} />}

      <section className="mt-8" aria-labelledby="h-est">
        <h2 id="h-est" className="text-2xl">Estado del pedido</h2>
        {cancelled ? (
          <p className="mt-4 alert alert-error text-sm"><strong>Pedido cancelado</strong>{o.cancelledAt ? ` el ${dateCO(o.cancelledAt)}` : ""}.{o.cancelReason ? ` Motivo: ${o.cancelReason}` : ""}</p>
        ) : o.status === "PENDIENTE_PAGO" ? (
          <p className="mt-4 text-sm text-muted">Pendiente de pago. Tu pedido empieza a fabricarse cuando recibamos el pago.</p>
        ) : (
          <ol className="mt-4 grid gap-2 sm:grid-cols-5" aria-label="Línea de tiempo del pedido">
            {TIMELINE_STEPS.map((st, i) => {
              const state = i < idx ? "Completado" : i === idx ? "Estado actual" : "Pendiente";
              return (
                <li key={st} aria-current={i === idx ? "step" : undefined} className={`rounded-xl p-3 text-sm ${i === idx ? "bg-jade font-semibold text-white" : i < idx ? "bg-mint text-jade-dark" : "bg-paper text-muted ring-1 ring-line"}`}>
                  <span className="block">{orderStatusLabel(st)}</span>
                  <span className="block text-xs">{state}</span>
                </li>
              );
            })}
          </ol>
        )}
        {(o.carrier || o.trackingNumber) && (
          <p className="mt-4 text-sm">
            {o.carrier && <>Transportadora: <strong>{o.carrier}</strong>. </>}
            {o.trackingNumber && <>Guía de transporte: <strong>{o.trackingNumber}</strong></>}
          </p>
        )}
        {o.history.length > 0 && (
          <ol className="mt-4 space-y-2 text-sm" aria-label="Historial del pedido">
            {o.history.map((h) => (
              <li key={h.id} className="card p-3">
                <p className="font-semibold">{h.kind === "ESTADO" ? orderStatusLabel(h.toStatus ?? "") : "Mensaje de DIGIBOX"}</p>
                {h.note && <p className="whitespace-pre-line text-muted">{h.note}</p>}
                <p className="text-xs text-muted">{dateCO(h.createdAt)}</p>
              </li>
            ))}
          </ol>
        )}
      </section>

      <h2 className="mt-8 text-2xl">Productos</h2>
      <ul className="mt-4 divide-y divide-line card" aria-label="Líneas del pedido">
        {o.items.map((i) => (
          <li key={i.id} className="flex flex-wrap items-start justify-between gap-3 p-4 text-sm">
            <div>
              <p className="font-semibold">{i.productName}</p>
              <p className="text-muted">{i.productCode ? `Ref. ${i.productCode} · ` : ""}{i.materialName}{i.gauge ? ` · ${i.gauge}` : ""}</p>
              <p className="text-muted">{num(i.quantity)} × {cop(i.unitPrice)}</p>
              {i.notes && <p className="text-muted">{i.notes}</p>}
            </div>
            <p className="font-semibold">{cop(i.lineTotal)}</p>
          </li>
        ))}
      </ul>
      <dl className="mt-4 space-y-2 text-sm">
        <div className="flex justify-between"><dt>Subtotal</dt><dd className="font-medium">{cop(o.subtotal)}</dd></div>
        <div className="flex justify-between"><dt>Envío</dt><dd className="font-medium">{o.shipping > 0 ? cop(o.shipping) : "Sin costo"}</dd></div>
        <div className="flex justify-between border-t border-line pt-2 text-base"><dt className="font-semibold">Total (IVA incluido)</dt><dd className="font-semibold">{cop(o.total)}</dd></div>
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
