import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getCustomer } from "@/lib/customer-auth";
import { LoginForm } from "../forms";

export const metadata: Metadata = { title: "Ingresar" };

export default async function Ingresar() {
  if (await getCustomer()) redirect("/cuenta");
  return (
    <div className="max-w-md">
      <p className="eyebrow">Mi cuenta</p>
      <h1 className="mt-3 text-4xl">Ingresar</h1>
      <LoginForm />
      <p className="mt-6 text-sm text-muted">¿Aún no tienes cuenta? <Link href="/cuenta/registro" className="font-semibold text-jade underline">Regístrate</Link>.</p>
    </div>
  );
}
