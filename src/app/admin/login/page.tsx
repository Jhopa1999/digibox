import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/site/Logo";

export const metadata = { title: "Ingreso", robots: { index: false } };

export default async function LoginPage() {
  if (await getSession()) redirect("/admin");
  return (
    <div className="dots flex min-h-screen items-center justify-center px-5">
      <div className="w-full max-w-sm rounded-3xl border border-line bg-white p-8 shadow-xl">
        <Logo />
        <h1 className="mt-6 text-2xl font-semibold">Panel administrativo</h1>
        <LoginForm />
      </div>
    </div>
  );
}
