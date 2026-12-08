import Link from "next/link";

export function PageHead({ title, action, back }: { title: string; action?: { href: string; label: string }; back?: { href: string; label: string } }) {
  return (
    <div className="mb-8">
      {back && <Link href={back.href} className="text-sm text-graphite hover:text-ink">‹ {back.label}</Link>}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-4">
        <h1 className="text-4xl font-semibold">{title}</h1>
        {action && <Link href={action.href} className="btn btn-primary btn-sm">{action.label}</Link>}
      </div>
    </div>
  );
}

export function Card({ title, children, hint }: { title?: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-line bg-white p-5 sm:p-6">
      {title && <h2 className="font-sans text-lg font-semibold">{title}</h2>}
      {hint && <p className="mt-1 text-sm text-graphite">{hint}</p>}
      <div className={title ? "mt-4" : ""}>{children}</div>
    </section>
  );
}

export function Field({ label, name, defaultValue, type = "text", required, hint, rows, placeholder, className = "" }: {
  label: string; name: string; defaultValue?: string | number | null; type?: string; required?: boolean; hint?: string; rows?: number; placeholder?: string; className?: string;
}) {
  return (
    <div className={className}>
      <label className="label" htmlFor={name}>{label}{required && " *"}</label>
      {rows ? (
        <textarea id={name} name={name} rows={rows} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} className="field" />
      ) : (
        <input id={name} name={name} type={type} defaultValue={defaultValue ?? ""} required={required} placeholder={placeholder} className="field" />
      )}
      {hint && <p className="mt-1 text-xs text-graphite">{hint}</p>}
    </div>
  );
}

export function Check({ name, label, defaultChecked }: { name: string; label: string; defaultChecked?: boolean }) {
  return (
    <label className="flex cursor-pointer items-center gap-2.5 text-sm">
      <input type="checkbox" name={name} defaultChecked={defaultChecked} className="h-4 w-4 accent-[#e2461f]" /> {label}
    </label>
  );
}

export function Notice({ error }: { error?: string }) {
  return error ? <p role="alert" className="mb-6 rounded-xl bg-cut/10 p-4 text-sm text-cut-dark">{error}</p> : null;
}

export function Badge({ on, yes = "Activo", no = "Inactivo" }: { on: boolean; yes?: string; no?: string }) {
  return <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${on ? "bg-emerald-100 text-emerald-800" : "bg-stone-200 text-stone-600"}`}>{on ? yes : no}</span>;
}
