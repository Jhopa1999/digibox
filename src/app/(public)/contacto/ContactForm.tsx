"use client";
import { startTransition, useActionState } from "react";
import { submitContact, type QuoteState } from "@/modules/quotes";

const init: QuoteState = { ok: false };

export function ContactForm() {
  const [s, action, pending] = useActionState(submitContact, init);
  if (s.ok) return <p role="status" className="alert alert-success mt-6">¡Gracias! Recibimos tu mensaje y te responderemos pronto.</p>;
  const bad = (k: string) => (s.fieldErrors?.[k] ? { "aria-invalid": true as const, "aria-describedby": `c-${k}-err` } : {});
  const err = (k: string) => s.fieldErrors?.[k] && <p id={`c-${k}-err`} className="error-text">{s.fieldErrors[k]}</p>;
  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} className="mt-6 space-y-4">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div><label className="label" htmlFor="c-name">Nombre *</label><input id="c-name" name="name" defaultValue={s.values?.name} className="field" required autoComplete="name" {...bad("name")} />{err("name")}</div>
        <div><label className="label" htmlFor="c-company">Empresa</label><input id="c-company" name="company" defaultValue={s.values?.company} className="field" autoComplete="organization" /></div>
        <div><label className="label" htmlFor="c-phone">Teléfono *</label><input id="c-phone" name="phone" defaultValue={s.values?.phone} type="tel" className="field" required autoComplete="tel" {...bad("phone")} />{err("phone")}</div>
        <div><label className="label" htmlFor="c-email">Correo *</label><input id="c-email" name="email" defaultValue={s.values?.email} type="email" className="field" required autoComplete="email" {...bad("email")} />{err("email")}</div>
      </div>
      <div><label className="label" htmlFor="c-msg">Mensaje *</label><textarea id="c-msg" name="comments" defaultValue={s.values?.comments} rows={5} className="field" required aria-invalid={s.fieldErrors?.comments ? true : undefined} aria-describedby={s.fieldErrors?.comments ? "c-comments-err" : undefined} />{err("comments")}</div>
      {s.error && !s.fieldErrors && <p role="alert" className="error-text">{s.error}</p>}
      <button className="btn btn-primary w-full" disabled={pending}>{pending ? "Enviando…" : "Enviar mensaje"}</button>
    </form>
  );
}
