import { notFound } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { Card, PageHead } from "@/components/admin/ui";
import { cop, dateCO, num } from "@/lib/format";
import { orderStatusLabel, paymentAttemptLabel, paymentStatusMeta } from "@/lib/order-labels";

export const metadata = { title: "Pedido" };
export const dynamic = "force-dynamic";

/** Resumen del evento de Wompi sin datos sensibles: solo estado, monto, método y fechas. */
function summarize(raw: string) {
  try {
    const t = JSON.parse(raw)?.data?.transaction;
    if (!t) return "";
    return [t.status, t.amount_in_cents != null ? `${t.amount_in_cents} centavos` : "", t.currency, t.payment_method_type, t.status_message].filter(Boolean).join(" · ");
  } catch { return ""; }
}

export default async function PedidoAdmin({ params }: { params: Promise<{ id: string }> }) {
  await requireUser(["ADMIN", "COMERCIAL"]);
  const { id } = await params;
  const o = await db.order.findUnique({ where: { id }, include: { customer: true, items: true, payments: { orderBy: { createdAt: "desc" } } } });
  if (!o) notFound();
  const pay = paymentStatusMeta(o.paymentStatus);
  return (
    <div className="max-w-4xl space-y-6">
      <PageHead title={`Pedido ${o.number}`} back={{ href: "/admin/pedidos", label: "Pedidos" }} />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`tag ${pay.tone}`}>{pay.label}</span>
        <span className="tag bg-paper text-muted ring-1 ring-line">{orderStatusLabel(o.status)}</span>
        <span className="text-muted">Creado {dateCO(o.createdAt)}{o.paidAt ? ` · Pagado ${dateCO(o.paidAt)}` : ""}</span>
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title="Líneas">
            <ul className="divide-y divide-line text-sm">
              {o.items.map((i) => (
                <li key={i.id} className="flex flex-wrap justify-between gap-3 py-3">
                  <div><p className="font-medium">{i.productName}</p><p className="text-muted">{i.productCode ? `Ref. ${i.productCode} · ` : ""}{i.materialName}{i.gauge ? ` · ${i.gauge}` : ""} · {num(i.quantity)} × {cop(i.unitPrice)}</p></div>
                  <p className="font-medium">{cop(i.lineTotal)}</p>
                </li>
              ))}
            </ul>
            <dl className="mt-3 space-y-1 border-t border-line pt-3 text-sm">
              <div className="flex justify-between"><dt>Subtotal</dt><dd>{cop(o.subtotal)}</dd></div>
              <div className="flex justify-between"><dt>Envío</dt><dd>{cop(o.shipping)}</dd></div>
              <div className="flex justify-between font-semibold"><dt>Total (IVA incluido)</dt><dd>{cop(o.total)}</dd></div>
            </dl>
          </Card>
          <Card title="Pagos">
            <ul className="space-y-3 text-sm">
              {o.payments.map((p) => (
                <li key={p.id} className="rounded-xl bg-paper p-3">
                  <p className="font-medium">{paymentAttemptLabel(p.status)} · {cop(Number(p.amountInCents) / 100)}</p>
                  <p className="break-all text-xs text-muted">Referencia {p.reference}{p.providerTransactionId ? ` · Transacción ${p.providerTransactionId}` : ""} · {dateCO(p.updatedAt)}</p>
                  {p.rawPayload && <p className="mt-1 text-xs text-muted">Último evento: {summarize(p.rawPayload) || "recibido"}</p>}
                </li>
              ))}
            </ul>
          </Card>
        </div>
        <div className="space-y-6">
          <Card title="Cliente">
            <p className="text-sm font-medium">{o.customer.companyName}</p>
            <p className="text-sm text-muted">{o.contactName} · {o.contactPhone}</p>
            <p className="text-sm text-muted">{o.customer.email}</p>
          </Card>
          <Card title="Entrega">
            <p className="text-sm">{o.shipContactName} · {o.shipPhone}</p>
            <p className="text-sm text-muted">{o.shipLine1}{o.shipLine2 ? `, ${o.shipLine2}` : ""}, {o.shipCity}, {o.shipDepartment}</p>
            {o.shipNotes && <p className="text-sm text-muted">{o.shipNotes}</p>}
          </Card>
          <Card title="Facturación">
            <p className="text-sm">{o.billingName}</p>
            <p className="text-sm text-muted">NIT {o.billingNit}{o.billingDv ? `-${o.billingDv}` : ""} · {o.billingEmail}</p>
            <p className="text-sm text-muted">{o.billingAddress}, {o.billingCity}, {o.billingDept}</p>
          </Card>
        </div>
      </div>
    </div>
  );
}
