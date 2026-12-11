import type { Metadata } from "next";
import Link from "next/link";
import { db } from "@/lib/db";
import { getApprovedCustomer } from "@/lib/customer-auth";
import { getViewerPriceState } from "@/modules/pricing";
import { mapStatus, wompiConfig, type PaymentStatus } from "@/lib/wompi";
import { cop } from "@/lib/format";

export const metadata: Metadata = { title: "Resultado del pago", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

/** Solo para MOSTRAR: consulta la transacción a Wompi. Nunca cambia el pedido ni el carrito (eso lo hace el webhook). */
async function lookupWompi(id: string): Promise<{ reference: string; status: PaymentStatus } | null> {
  try {
    const cfg = wompiConfig();
    const res = await fetch(`${cfg.base}/transactions/${encodeURIComponent(id)}`, { headers: { Authorization: `Bearer ${cfg.privateKey}` }, cache: "no-store", signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;
    const t = (await res.json())?.data;
    if (!t || typeof t.reference !== "string") return null;
    return { reference: t.reference, status: mapStatus(t.status) };
  } catch {
    return null;
  }
}

export default async function Resultado({ searchParams }: { searchParams: Promise<{ id?: string; ref?: string }> }) {
  const customer = await getApprovedCustomer();
  if (!customer) {
    const state = await getViewerPriceState();
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 lg:px-8">
        <h1 className="text-4xl">Resultado del pago</h1>
        <div role="note" className="alert alert-warning mt-6 text-sm">
          {state === "VISITANTE" ? <p><Link href="/cuenta/ingresar" className="font-semibold underline">Ingresa</Link> con la cuenta que hizo el pedido para ver su estado.</p> : <p>Esta página es para clientes aprobados.</p>}
        </div>
      </div>
    );
  }
  const sp = await searchParams;
  const id = typeof sp.id === "string" ? sp.id.slice(0, 80) : "";
  const refParam = typeof sp.ref === "string" ? sp.ref.slice(0, 120) : "";

  let payment = id ? await db.payment.findFirst({ where: { providerTransactionId: id, order: { customerId: customer.id } }, include: { order: true } }) : null;
  let lookup: { reference: string; status: PaymentStatus } | null = null;
  if (!payment) {
    let reference = refParam;
    if (id) {
      lookup = await lookupWompi(id);
      if (lookup) reference = lookup.reference;
    }
    if (reference) payment = await db.payment.findFirst({ where: { reference, order: { customerId: customer.id } }, include: { order: true } });
  }

  if (!payment) {
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 lg:px-8">
        <h1 className="text-4xl">Resultado del pago</h1>
        <p role="alert" className="alert alert-warning mt-6 text-sm">No encontramos un pago tuyo con esos datos. Revisa tus pedidos en <Link href="/cuenta/pedidos" className="font-semibold underline">Mis pedidos</Link>.</p>
      </div>
    );
  }

  const o = payment.order;
  // Si la base aún dice PENDING, la consulta a Wompi solo sirve para el mensaje.
  // Solo se usa el estado de una transacción cuya referencia sea la de este pago (un id ajeno no puede mostrarse como propio).
  if (payment.status === "PENDING" && id && !lookup) lookup = await lookupWompi(id);
  const wompiStatus: PaymentStatus | null = lookup && lookup.reference === payment.reference ? lookup.status : null;
  const shown: PaymentStatus = o.paymentStatus === "PAGADO" || payment.status === "APPROVED" ? "APPROVED" : payment.status !== "PENDING" ? mapStatus(payment.status) : wompiStatus ?? "PENDING";
  const confirmed = o.paymentStatus === "PAGADO";

  const view = shown === "APPROVED"
    ? { tone: "alert-success", title: confirmed ? "Pago aprobado" : "Pago aprobado, estamos confirmando tu pedido", body: confirmed ? `Recibimos tu pago de ${cop(o.total)}. Pronto te contactaremos para coordinar la fabricación y el envío.` : "Wompi nos informó que el pago fue aprobado. En unos segundos verás el pedido confirmado en Mis pedidos." }
    : shown === "PENDING" ? { tone: "alert-warning", title: "Procesando tu pago", body: "Todavía no tenemos la respuesta final del banco. Esta página no cobra ni confirma nada; revisa Mis pedidos en unos minutos." }
    : { tone: "alert-error", title: shown === "DECLINED" ? "Pago rechazado" : shown === "VOIDED" ? "Pago anulado" : "No pudimos procesar el pago", body: "No se cobró nada a tu pedido. Puedes intentarlo de nuevo con el mismo carrito." };

  return (
    <div className="mx-auto max-w-3xl px-5 py-12 lg:px-8">
      <h1 className="text-4xl">Resultado del pago</h1>
      <div role={shown === "APPROVED" || shown === "PENDING" ? "status" : "alert"} className={`alert ${view.tone} mt-6`}>
        <h2 className="font-sans text-xl">{view.title}</h2>
        <p className="mt-2 text-sm">{view.body}</p>
        <p className="mt-2 text-sm">Pedido <strong>{o.number}</strong> · Total {cop(o.total)} (IVA incluido)</p>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        {(shown === "DECLINED" || shown === "VOIDED" || shown === "ERROR") && <Link href="/checkout" className="btn btn-primary">Reintentar pago</Link>}
        <Link href={`/cuenta/pedidos/${o.number}`} className="btn btn-secondary">Ver mi pedido</Link>
        <Link href="/catalogo" className="btn btn-secondary">Seguir viendo el catálogo</Link>
      </div>
    </div>
  );
}
