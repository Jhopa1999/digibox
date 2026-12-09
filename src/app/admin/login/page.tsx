import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { LoginForm } from "./LoginForm";
import { Logo } from "@/components/site/Logo";

export const metadata = { title: "Ingreso", robots: { index: false } };

export default async function LoginPage() {
  if (await getSession()) redirect("/admin");
  return (
    <main id="main" className="flex min-h-screen items-center justify-center bg-mint/60 px-5">
      <div className="card w-full max-w-sm p-8 shadow-[var(--db-shadow)]">
        <Logo />
        <h1 className="mt-6 text-2xl">Panel administrativo</h1>
        <LoginForm />
      </div>
    </main>
  );
}
