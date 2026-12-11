import type { Metadata } from "next";
import { requireCustomer } from "@/lib/customer-auth";
import { AccountNav } from "../nav";
import { ProfileForm } from "../forms";

export const metadata: Metadata = { title: "Perfil de la empresa" };

export default async function Perfil() {
  const c = await requireCustomer();
  return (
    <>
      <AccountNav current="/cuenta/perfil" />
      <h1 className="text-4xl">Perfil de la empresa</h1>
      <p className="mt-3 text-sm text-muted">NIT {c.nit} y correo {c.email}: para cambiarlos, escríbenos desde la página de contacto.</p>
      <ProfileForm c={c} />
    </>
  );
}
