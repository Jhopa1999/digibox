import type { Metadata } from "next";
import { requireCustomer } from "@/lib/customer-auth";
import { AccountNav } from "../nav";
import { BillingForm } from "../forms";

export const metadata: Metadata = { title: "Datos de facturación" };

export default async function Facturacion() {
  const c = await requireCustomer();
  return (
    <>
      <AccountNav current="/cuenta/facturacion" />
      <h1 className="text-4xl">Datos de facturación</h1>
      <BillingForm c={c} />
    </>
  );
}
