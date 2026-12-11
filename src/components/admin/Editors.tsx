"use client";
import { useId, useState } from "react";

const btn = "chip min-h-[44px] min-w-[44px] cursor-pointer justify-center";
const cop = (n: number) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);

/** Campo oculto multilínea: los saltos de línea sobreviven (un input hidden los elimina). */
function Serialized({ name, value }: { name: string; value: string }) {
  return <textarea hidden readOnly name={name} value={value} aria-hidden="true" tabIndex={-1} />;
}

function move<T>(rows: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= rows.length) return rows;
  const next = [...rows];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

/** Etiquetas (chips). Serializa a «a, b, c», el mismo formato que ya recibe el servidor. */
export function TagField({ label, name, defaultValue = [], hint, placeholder, className = "" }: { label: string; name: string; defaultValue?: string[]; hint?: string; placeholder?: string; className?: string }) {
  const id = useId();
  const [tags, setTags] = useState<string[]>(defaultValue);
  const [text, setText] = useState("");
  const add = (raw: string) => {
    const parts = raw.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
    if (!parts.length) return;
    setTags((t) => [...t, ...parts.filter((p, i) => !t.includes(p) && parts.indexOf(p) === i)]);
    setText("");
  };
  return (
    <div className={className}>
      <label className="label" htmlFor={id}>{label}</label>
      <div className="field flex flex-wrap items-center gap-2 !py-2">
        {tags.map((t, i) => (
          <span key={t} className="tag inline-flex items-center gap-1">
            {t}
            <button type="button" aria-label={`Quitar ${t}`} className="inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full hover:bg-white" onClick={() => setTags(tags.filter((_, k) => k !== i))}>×</button>
          </span>
        ))}
        <input
          id={id}
          value={text}
          placeholder={tags.length ? "" : placeholder ?? "Escribe y presiona Enter"}
          aria-describedby={`${id}-h`}
          className="min-h-[32px] min-w-[8rem] flex-1 bg-transparent text-sm outline-none"
          onChange={(e) => (e.target.value.includes(",") ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); add(text); }
            else if (e.key === "Backspace" && !text && tags.length) setTags(tags.slice(0, -1));
          }}
          onBlur={() => add(text)}
        />
      </div>
      <p id={`${id}-h`} className="help">{hint ?? "Presiona Enter o coma para agregar."}</p>
      <Serialized name={name} value={tags.join(", ")} />
    </div>
  );
}

type Row = { a: string; b: string };

/** Filas «etiqueta / valor». Serializa a una línea «a: b» por fila (formato previo del servidor). */
export function PairsEditor({ legend, name, defaultRows, aLabel, bLabel, aPlaceholder, bPlaceholder, aNumeric, addLabel, className = "" }: {
  legend: string; name: string; defaultRows: Row[]; aLabel: string; bLabel: string; aPlaceholder?: string; bPlaceholder?: string; aNumeric?: boolean; addLabel: string; className?: string;
}) {
  const [rows, setRows] = useState<Row[]>(defaultRows);
  const set = (i: number, k: keyof Row, v: string) => setRows(rows.map((r, n) => (n === i ? { ...r, [k]: v } : r)));
  const clean = (s: string) => s.replace(/[\r\n]+/g, " ").trim();
  const value = rows.filter((r) => clean(r.a) || clean(r.b)).map((r) => `${clean(r.a).replace(/:/g, "")}: ${clean(r.b)}`).join("\n");
  return (
    <fieldset className={className}>
      <legend className="label">{legend}</legend>
      {rows.length === 0 && <p className="text-sm text-muted">Sin filas todavía.</p>}
      <ul className="space-y-3">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[1fr_auto] items-start gap-2 rounded-xl border border-line p-3 sm:grid-cols-[1fr_1fr_auto]">
            <input value={r.a} onChange={(e) => set(i, "a", e.target.value)} aria-label={`${aLabel} ${i + 1}`} placeholder={aPlaceholder} inputMode={aNumeric ? "numeric" : undefined} className="field !text-sm" />
            <div className="order-3 col-span-2 sm:order-none sm:col-span-1"><input value={r.b} onChange={(e) => set(i, "b", e.target.value)} aria-label={`${bLabel} ${i + 1}`} placeholder={bPlaceholder} className="field !text-sm" /></div>
            <div className="flex gap-1">
              <button type="button" className={btn} disabled={i === 0} aria-label={`Subir fila ${i + 1}`} onClick={() => setRows(move(rows, i, -1))}>↑</button>
              <button type="button" className={btn} disabled={i === rows.length - 1} aria-label={`Bajar fila ${i + 1}`} onClick={() => setRows(move(rows, i, 1))}>↓</button>
              <button type="button" className={`${btn} !text-danger`} aria-label={`Quitar fila ${i + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}>×</button>
            </div>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={() => setRows([...rows, { a: "", b: "" }])}>+ {addLabel}</button>
      <Serialized name={name} value={value} />
    </fieldset>
  );
}

/** Tabla de tramos «cantidad / precio unitario COP». Serializa a «cantidad: precio». */
export function TiersTable({ name, defaultRows, label }: { name: string; defaultRows: { qty: number; price: number }[]; label: string }) {
  const [rows, setRows] = useState<{ qty: string; price: string }[]>(defaultRows.map((r) => ({ qty: String(r.qty), price: String(r.price) })));
  const set = (i: number, k: "qty" | "price", v: string) => setRows(rows.map((r, n) => (n === i ? { ...r, [k]: v.replace(/\D/g, "") } : r)));
  const qtys = rows.map((r) => r.qty).filter(Boolean);
  const dupe = (i: number) => !!rows[i].qty && qtys.filter((q) => Number(q) === Number(rows[i].qty)).length > 1;
  const value = rows.filter((r) => r.qty || r.price).map((r) => `${r.qty}: ${r.price}`).join("\n");
  const check = (el: HTMLInputElement | null, msg: string) => el?.setCustomValidity(msg);
  return (
    <fieldset>
      <legend className="label">{label}</legend>
      {rows.length === 0 && <p className="text-sm text-muted">Sin precios: se mostrará «Precio a cotizar».</p>}
      <ul className="space-y-2">
        {rows.map((r, i) => (
          <li key={i} className="grid grid-cols-[1fr_1fr_auto] items-start gap-2">
            <div>
              <input
                ref={(el) => check(el, dupe(i) ? "La cantidad está repetida." : "")}
                value={r.qty} onChange={(e) => set(i, "qty", e.target.value)} inputMode="numeric" required={!!r.price} aria-label={`Desde cantidad, tramo ${i + 1}`} placeholder="Cantidad" className="field !text-sm" aria-invalid={dupe(i) || undefined}
              />
              {dupe(i) && <p role="alert" className="mt-1 text-xs text-danger">Cantidad repetida.</p>}
            </div>
            <div>
              <input value={r.price} onChange={(e) => set(i, "price", e.target.value)} inputMode="numeric" required={!!r.qty} aria-label={`Precio unitario COP, tramo ${i + 1}`} placeholder="Precio COP" className="field !text-sm" />
              {r.price && <p className="mt-1 text-xs text-muted">{cop(Number(r.price))} por unidad</p>}
            </div>
            <button type="button" className={`${btn} !text-danger`} aria-label={`Quitar tramo ${i + 1}`} onClick={() => setRows(rows.filter((_, n) => n !== i))}>×</button>
          </li>
        ))}
      </ul>
      <button type="button" className="btn btn-secondary btn-sm mt-3" onClick={() => setRows([...rows, { qty: "", price: "" }])}>+ Agregar tramo</button>
      <Serialized name={name} value={value} />
    </fieldset>
  );
}
