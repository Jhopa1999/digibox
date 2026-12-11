import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/customer-auth";
import { RegisterForm } from "../forms";

export const metadata: Metadata = { title: "Registro de clientes" };

export default async function Registro() {
  if (await getCustomer()) redirect("/cuenta");
  return (
    <>
      <p className="eyebrow">Clientes mayoristas</p>
      <h1 className="mt-3 text-4xl">Crea tu cuenta de empresa</h1>
      <p className="mt-4 text-muted">DIGIBOX revisa y aprueba cada cuenta manualmente antes de mostrar precios y habilitar compras. ¿Ya tienes cuenta? <Link href="/cuenta/ingresar" className="font-semibold text-jade underline">Ingresa</Link>.</p>
      <RegisterForm />
    </>
  );
}
