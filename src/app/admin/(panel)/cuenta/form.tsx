"use client";
import { useActionState } from "react";
import { changePassword } from "@/modules/admin/auth";

export function PasswordForm() {
  const [s, action, pending] = useActionState(changePassword, {} as { error?: string; ok?: boolean });
  return (
    <form action={action} className="max-w-md space-y-4">
      <div><label className="label" htmlFor="current">Contraseña actual</label><input id="current" name="current" type="password" className="field" required autoComplete="current-password" /></div>
      <div><label className="label" htmlFor="next">Nueva contraseña</label><input id="next" name="next" type="password" className="field" required minLength={10} autoComplete="new-password" aria-describedby="next-help" /><p id="next-help" className="help">Mínimo 10 caracteres y distinta de la actual. Se cierran las demás sesiones abiertas.</p></div>
      <div><label className="label" htmlFor="confirm">Confirmar nueva contraseña</label><input id="confirm" name="confirm" type="password" className="field" required autoComplete="new-password" /></div>
      {s.error && <p role="alert" className="alert alert-error text-sm">{s.error}</p>}
      {s.ok && <p role="status" className="alert alert-success text-sm">Contraseña actualizada.</p>}
      <button className="btn btn-primary btn-sm" disabled={pending}>{pending ? "Guardando…" : "Cambiar contraseña"}</button>
    </form>
  );
}
