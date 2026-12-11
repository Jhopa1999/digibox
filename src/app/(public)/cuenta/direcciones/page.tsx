import type { Metadata } from "next";
import { db } from "@/lib/db";
import { requireCustomer } from "@/lib/customer-auth";
import { deleteAddress, makeDefaultAddress } from "@/modules/customers";
import { AccountNav } from "../nav";
import { AddressForm } from "../forms";

export const metadata: Metadata = { title: "Direcciones de entrega" };

export default async function Direcciones() {
  const c = await requireCustomer();
  const list = await db.address.findMany({ where: { customerId: c.id }, orderBy: [{ isDefault: "desc" }, { createdAt: "asc" }] });
  return (
    <>
      <AccountNav current="/cuenta/direcciones" />
      <h1 className="text-4xl">Direcciones de entrega</h1>
      <div className="mt-8 space-y-4">
        {list.length === 0 && <p className="text-sm text-muted">Aún no tienes direcciones guardadas.</p>}
        {list.map((a) => (
          <details key={a.id} className="card p-5">
            <summary className="flex min-h-[44px] cursor-pointer flex-wrap items-center justify-between gap-2 font-semibold">
              <span>{a.label}{a.isDefault && <span className="tag tag-success ml-2">Principal</span>}</span>
              <span className="text-sm font-normal text-muted">{a.line1}, {a.city}</span>
            </summary>
            <div className="mt-4 border-t border-line pt-4">
              <AddressForm a={a} />
              <div className="mt-4 flex flex-wrap gap-2">
                {!a.isDefault && <form action={makeDefaultAddress}><input type="hidden" name="id" value={a.id} /><button className="btn btn-secondary btn-sm">Hacer principal</button></form>}
                <form action={deleteAddress}><input type="hidden" name="id" value={a.id} /><button className="btn btn-danger btn-sm">Eliminar</button></form>
              </div>
            </div>
          </details>
        ))}
      </div>
      <h2 className="mt-10 text-2xl">Agregar dirección</h2>
      <div className="mt-4"><AddressForm /></div>
    </>
  );
}
