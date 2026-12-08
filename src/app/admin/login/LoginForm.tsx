"use client";
import { useActionState } from "react";
import { login } from "@/modules/admin/auth";

export function LoginForm() {
  const [s, action, pending] = useActionState(login, {} as { error?: string; email?: string });
  return (
    <form action={action} className="mt-5 space-y-4">
      <div><label className="label" htmlFor="email">Correo</label><input id="email" name="email" defaultValue={s.email} type="email" className="field" required autoComplete="username" /></div>
      <div><label className="label" htmlFor="pw">Contraseña</label><input id="pw" name="password" type="password" className="field" required autoComplete="current-password" /></div>
      {s.error && <p role="alert" className="text-sm text-cut">{s.error}</p>}
      <button className="btn btn-dark w-full" disabled={pending}>{pending ? "Ingresando…" : "Ingresar"}</button>
    </form>
  );
}
