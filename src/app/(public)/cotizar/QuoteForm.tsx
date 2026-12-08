"use client";
import { startTransition, useActionState, useState } from "react";
import { submitQuote, type QuoteState } from "@/modules/quotes";
import { waLink } from "@/lib/site";

type P = { id: string; slug: string; name: string; code: string; min: number; unit: string; packSize: number; hasDie: boolean; materials: { id: string; name: string; gauges: string[]; min: number }[] };
type Item = { productId: string; materialId: string; quantity: string; customSize: string; newDie: "NO" | "SI" | "NOSE" };
const init: QuoteState = { ok: false };

export function QuoteForm({ products, initialSlug }: { products: P[]; initialSlug?: string }) {
  const first = products.find((p) => p.slug === initialSlug);
  const blank = (p?: P): Item => ({ productId: p?.id ?? "", materialId: "", quantity: p ? String(p.min) : "", customSize: "", newDie: "NOSE" });
  const [items, setItems] = useState<Item[]>([blank(first)]);
  const [s, action, pending] = useActionState(submitQuote, init);

  const upd = (i: number, patch: Partial<Item>) => setItems((a) => a.map((it, n) => (n === i ? { ...it, ...patch } : it)));
  const pick = (i: number, id: string) => { const p = products.find((x) => x.id === id); upd(i, { productId: id, materialId: "", quantity: p ? String(p.min) : "" }); };

  if (s.ok) {
    return (
      <div className="mt-10 rounded-3xl border border-emerald-200 bg-emerald-50 p-8">
        <h2 className="text-3xl font-semibold text-emerald-900">¡Solicitud recibida!</h2>
        <p className="mt-3 text-emerald-900/80">{s.number ? <>Tu número de solicitud es <strong>#{s.number}</strong>. </> : null}Nuestro equipo comercial revisará la información, verificará si ya existe la guía y te contactará con la cotización.</p>
        <a href={waLink(`Hola DIGIBOX, acabo de enviar la solicitud #${s.number}.`)} target="_blank" rel="noopener" className="btn btn-dark mt-6">Agilizar por WhatsApp</a>
      </div>
    );
  }
  const err = (k: string) => s.fieldErrors?.[k] && <p className="mt-1 text-xs text-cut">{s.fieldErrors[k]}</p>;

  return (
    <form onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }} className="mt-10 space-y-10">
      <input type="text" name="website" tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
      <input type="hidden" name="items" value={JSON.stringify(items.map((it) => ({ ...it, materialId: it.materialId || null })))} />

      <section>
        <h2 className="text-2xl font-semibold">1. Productos</h2>
        <div className="mt-4 space-y-4">
          {items.map((it, i) => {
            const p = products.find((x) => x.id === it.productId);
            const mat = p?.materials.find((m) => m.id === it.materialId);
            const min = mat?.min ?? p?.min ?? 0;
            const qty = parseInt(it.quantity || "0", 10);
            return (
              <div key={i} className="rounded-2xl border border-line bg-white p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="sm:col-span-2">
                    <label className="label">Producto *</label>
                    <select className="field" value={it.productId} onChange={(e) => pick(i, e.target.value)} required>
                      <option value="">Selecciona…</option>
                      {products.map((x) => <option key={x.id} value={x.id}>{x.name} · {x.code}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Material deseado</label>
                    <select className="field" value={it.materialId} onChange={(e) => upd(i, { materialId: e.target.value })} disabled={!p}>
                      <option value="">Aún no lo sé / asesorarme</option>
                      {p?.materials.map((m) => <option key={m.id} value={m.id}>{m.name}{m.gauges.length ? ` (${m.gauges.join(", ")})` : ""}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="label">Cantidad requerida * {p && <span className="font-normal">(mínimo {min.toLocaleString("es-CO")} {p.unit})</span>}</label>
                    <input className="field" type="number" min={min || 1} step={p?.packSize || 1} value={it.quantity} onChange={(e) => upd(i, { quantity: e.target.value })} required />
                    {p && qty > 0 && qty < min && <p className="mt-1 text-xs text-cut">Está por debajo de la cantidad mínima de fabricación.</p>}
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">Medidas o modificaciones especiales</label>
                    <textarea className="field" rows={2} value={it.customSize} onChange={(e) => upd(i, { customSize: e.target.value })} placeholder="Ej.: 20 x 15 x 8 cm, con ventana, asa troquelada…" />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="label">¿Necesitas una guía (troquel) nueva?</label>
                    <div className="flex flex-wrap gap-2">
                      {([["NOSE", "No estoy seguro"], ["NO", "No, usar guía existente"], ["SI", "Sí, medida nueva"]] as const).map(([v, l]) => (
                        <button type="button" key={v} onClick={() => upd(i, { newDie: v })} className={`chip cursor-pointer !px-4 !py-2 ${it.newDie === v ? "!border-ink !bg-ink !text-paper" : ""}`}>{l}</button>
                      ))}
                    </div>
                    {p?.hasDie && it.newDie !== "SI" && <p className="mt-2 text-xs text-emerald-700">Esta referencia ya tiene guía en inventario: sin costo de troquel.</p>}
                  </div>
                </div>
                {items.length > 1 && <button type="button" onClick={() => setItems((a) => a.filter((_, n) => n !== i))} className="mt-4 text-xs font-semibold text-graphite underline hover:text-cut">Quitar producto</button>}
              </div>
            );
          })}
        </div>
        <button type="button" onClick={() => setItems((a) => [...a, blank()])} className="btn btn-ghost btn-sm mt-4">+ Agregar otro producto</button>
      </section>

      <section>
        <h2 className="text-2xl font-semibold">2. Tus datos</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-2">
          <div><label className="label" htmlFor="q-name">Nombre *</label><input id="q-name" name="name" defaultValue={s.values?.name} className="field" required autoComplete="name" />{err("name")}</div>
          <div><label className="label" htmlFor="q-company">Empresa</label><input id="q-company" name="company" defaultValue={s.values?.company} className="field" autoComplete="organization" /></div>
          <div><label className="label" htmlFor="q-phone">Teléfono / WhatsApp *</label><input id="q-phone" name="phone" defaultValue={s.values?.phone} type="tel" className="field" required autoComplete="tel" />{err("phone")}</div>
          <div><label className="label" htmlFor="q-email">Correo electrónico *</label><input id="q-email" name="email" defaultValue={s.values?.email} type="email" className="field" required autoComplete="email" />{err("email")}</div>
          <div className="sm:col-span-2"><label className="label" htmlFor="q-com">Comentarios adicionales</label><textarea id="q-com" name="comments" defaultValue={s.values?.comments} rows={3} className="field" /></div>
          <div className="sm:col-span-2">
            <label className="label" htmlFor="q-files">Archivos o imágenes de referencia (hasta 5, 10 MB c/u)</label>
            <input id="q-files" name="files" type="file" multiple accept=".jpg,.jpeg,.png,.webp,.gif,.pdf,.ai,.eps,.dxf,.zip" className="field file:mr-4 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-1.5 file:text-sm file:text-paper" />
          </div>
        </div>
      </section>

      {s.error && <p role="alert" className="rounded-xl bg-cut/10 p-4 text-sm text-cut-dark">{s.error}</p>}
      <div className="flex flex-wrap items-center gap-4">
        <button className="btn btn-primary" disabled={pending}>{pending ? "Enviando…" : "Enviar solicitud"}</button>
        <a href={waLink()} target="_blank" rel="noopener" className="text-sm font-semibold underline-offset-4 hover:underline">o escríbenos por WhatsApp</a>
      </div>
    </form>
  );
}
