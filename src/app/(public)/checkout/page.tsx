import type { Metadata } from "next";
import Link from "next/link";
import { getCheckoutData } from "@/modules/checkout";
import { getViewerPriceState } from "@/modules/pricing";
import { CheckoutClient } from "./CheckoutClient";

export const metadata: Metadata = { title: "Checkout", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CheckoutPage() {
  const data = await getCheckoutData();
  if (!data) {
    const state = await getViewerPriceState();
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 lg:px-8">
        <h1 className="text-4xl">Checkout</h1>
        <div role="note" className="alert alert-warning mt-6 text-sm">
          {state === "PENDIENTE" ? <p>Tu cuenta está en revisión. Podrás pagar en línea cuando la aprobemos.</p>
            : state === "RECHAZADO" ? <p>Tu cuenta no fue aprobada para comprar. <Link href="/contacto" className="font-semibold underline">Escríbenos</Link> para revisarlo.</p>
            : <p>El pago en línea es para clientes aprobados. <Link href="/cuenta/ingresar" className="font-semibold underline">Ingresa</Link> o <Link href="/cuenta/registro" className="font-semibold underline">crea tu cuenta</Link>.</p>}
        </div>
        <Link href="/cotizar" className="btn btn-primary mt-6">Solicitar cotización</Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
      <h1 className="text-4xl">Checkout</h1>
      <div className="mt-8"><CheckoutClient data={data} /></div>
    </div>
  );
}
