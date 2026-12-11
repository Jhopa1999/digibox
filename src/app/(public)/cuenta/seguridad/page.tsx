import type { Metadata } from "next";
import { requireCustomer } from "@/lib/customer-auth";
import { AccountNav } from "../nav";
import { PasswordForm } from "../forms";

export const metadata: Metadata = { title: "Seguridad" };

export default async function Seguridad() {
  await requireCustomer();
  return (
    <>
      <AccountNav current="/cuenta/seguridad" />
      <h1 className="text-4xl">Cambiar contraseña</h1>
      <PasswordForm />
    </>
  );
}
