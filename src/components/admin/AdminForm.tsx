"use client";
import { useEffect, useState, useTransition } from "react";

export type FormResult = { error?: string; ok?: string } | void;

/** Envía a una server action sin reiniciar los campos; si hay error lo muestra y conserva lo escrito. */
export function AdminForm({ action, children, className }: { action: (fd: FormData) => Promise<FormResult>; children: React.ReactNode; className?: string }) {
  const [error, setError] = useState<string>();
  const [ok, setOk] = useState<string>();
  const [pending, start] = useTransition();
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = ""; };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  return (
    <form
      className={className}
      onChange={() => setDirty(true)}
      onSubmit={(e) => {
        e.preventDefault();
        const form = e.currentTarget;
        const fd = new FormData(form);
        setError(undefined);
        setOk(undefined);
        start(async () => {
          const r = await action(fd);
          if (r && r.error) { setError(r.error); window.scrollTo({ top: 0, behavior: "smooth" }); return; }
          if (r && r.ok) { setOk(r.ok); window.scrollTo({ top: 0, behavior: "smooth" }); }
          setDirty(false);
          form.querySelectorAll<HTMLInputElement>("input[type=file]").forEach((i) => (i.value = ""));
        });
      }}
    >
      {dirty && !ok && !error && <p className="sr-only" role="status">Hay cambios sin guardar.</p>}
      {ok && <p role="status" className="alert alert-success mb-6 text-sm">✓ {ok}</p>}
      {error && <p role="alert" className="alert alert-error mb-6 text-sm">{error}</p>}
      <fieldset disabled={pending} className={`contents ${pending ? "[&_button]:opacity-60" : ""}`}>{children}</fieldset>
      {pending && <p className="fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-full bg-graphite px-4 py-2 text-sm text-white shadow-lg">Guardando…</p>}
    </form>
  );
}
