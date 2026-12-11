import Link from "next/link";
import { readFlash } from "@/lib/flash";
import { FlashAlert } from "@/components/FlashAlert";

export function PageHead({ title, action, back }: { title: string; action?: { href: string; label: string }; back?: { href: string; label: string } }) {
  return (
    <div className="mb-8">
      {back && <Link href={back.href} className="inline-flex min-h-[44px] items-center text-sm font-semibold text-jade hover:underline">‹ {back.label}</Link>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        {action && <Link href={action.href} className="btn btn-primary btn-sm">{action.label}</Link>}
      </div>
    </div>
  );
}

export function Card({ title, children, hint }: { title?: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-5 sm:p-6">
      {title && <h2 className="font-sans text-lg">{title}</h2>}
      {hint && <p className="mt-1 text-sm text-muted">{hint}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

export function Field({ label, name, defaultValue, type = "text", required, hint, rows, placeholder, className = "", id }: {
  label: string; name: string; defaultValue?: string | number | null; type?: string; required?: boolean; hint?: string; rows?: number; placeholder?: string; className?: string; id?: string;
}) {
  const fid = id ?? name;
  return (
    <div className={className}>
      <label className="label" htmlFor={fid}>{label}{required && " *"}</label>
      {rows ? (
        <textarea id={fid} name={name} rows={rows} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} className="field" aria-describedby={hint ? `${fid}-hint` : undefined} />
      ) : (
        <input id={fid} name={name} type={type} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} className="field" aria-describedby={hint ? `${fid}-hint` : undefined} />
      )}
      {hint && <p id={`${fid}-hint`} className="help">{hint}</p>}
    </div>
  );
}

export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-5 w-5 accent-jade" /> {label}
    </label>
  );
}

/** Aviso de un solo uso (cookie flash). Sin parámetros en la URL. */
export async function Notice() {
  const flash = await readFlash();
  return flash ? <FlashAlert flash={flash} /> : null;
}

export function Badge({ on, yes = "Activo", no = "Inactivo" }: { on: boolean; yes?: string; no?: string }) {
  return <span className={`tag ${on ? "tag-success" : "ring-1 ring-line"}`}>{on ? yes : no}</span>;
}

/** Barra de guardado fija al pie (útil en formularios largos en móvil). */
export function SaveBar({ children }: { children: React.ReactNode }) {
  return <div className="sticky bottom-0 z-10 -mx-5 flex gap-3 border-t border-line bg-paper/95 px-5 py-4 backdrop-blur lg:-mx-10 lg:px-10">{children}</div>;
}
