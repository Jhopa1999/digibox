"use client";
import { useState, useTransition } from "react";

export type FormResult = { error?: string } | void;

/** Envía a una server action sin reiniciar los campos; si hay error lo muestra y conserva lo escrito. */
export function AdminForm({ action, children, className }: { action: (fd: FormData) => Promise<FormResult>; children: React.ReactNode; className?: string }) {
  const [error, setError] = useState<string>();
  const [pending, start] = useTransition();
  return (
    <form
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        setError(undefined);
        start(async () => {
          const r = await action(fd);
          if (r && r.error) { setError(r.error); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
          form.querySelectorAll<HTMLInputElement>("input[type=file]").forEach((i) => (i.value = ""));
        });
      }}
    >
      {error && <p role="alert" className="mb-6 rounded-xl bg-cut/10 p-4 text-sm text-cut-dark">{error}</p>}
      <fieldset disabled={pending} className={`contents ${pending ? "[&_button]:opacity-60" : ""}`}>{children}</fieldset>
      {pending && <p className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-ink px-4 py-2 text-sm text-paper shadow-lg">Guardando…</p>}
    </form>
  );
}
