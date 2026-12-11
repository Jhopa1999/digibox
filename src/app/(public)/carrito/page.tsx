import type { Metadata } from "next";
import Link from "next/link";
import { getCartForViewer } from "@/modules/cart";
import { getViewerPriceState } from "@/modules/pricing";
import { CartClient } from "./CartClient";

export const metadata: Metadata = { title: "Carrito", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

export default async function CarritoPage() {
  const cart = await getCartForViewer();
  if (!cart) {
    const state = await getViewerPriceState();
    return (
      <div className="mx-auto max-w-3xl px-5 py-12 lg:px-8">
        <h1 className="text-4xl">Carrito</h1>
        <div role="note" className="alert alert-warning mt-6 text-sm">
          {state === "PENDIENTE" ? <p>Tu cuenta está en revisión. Podrás usar el carrito cuando la aprobemos.</p>
            : state === "RECHAZADO" ? <p>Tu cuenta no fue aprobada para comprar. <Link href="/contacto" className="font-semibold underline">Escríbenos</Link> para revisarlo.</p>
            : <p>El carrito es para clientes aprobados. <Link href="/cuenta/ingresar" className="font-semibold underline">Ingresa</Link> o <Link href="/cuenta/registro" className="font-semibold underline">crea tu cuenta</Link>.</p>}
        </div>
        <Link href="/cotizar" className="btn btn-primary mt-6">Solicitar cotización</Link>
      </div>
    );
  }
  return (
    <div className="mx-auto max-w-7xl px-5 py-12 lg:px-8">
      <h1 className="text-4xl">Carrito</h1>
      <div className="mt-8"><CartClient cart={cart} /></div>
    </div>
  );
}
