"use client";
import { useState } from "react";
import { BOX3D_TYPES, BOX_MAX_MM, BOX_MIN_MM, suggestMmFromDimensions } from "@/lib/box3d";

type Init = { type: string; length: number | null; width: number | null; height: number | null };
const str = (n: number | null) => (n == null ? "" : String(n));

/** Tipo y medidas (mm) del visor 3D. Sugiere medidas desde el campo «Medidas» pero solo las aplica si la persona lo pide. */
export function Box3dEditor({ defaultValue, dimensionsId = "dimensions", className = "" }: { defaultValue: Init; dimensionsId?: string; className?: string }) {
  const [length, setLength] = useState(str(defaultValue.length));
  const [width, setWidth] = useState(str(defaultValue.width));
  const [height, setHeight] = useState(str(defaultValue.height));
  const [sug, setSug] = useState<[number, number, number] | null>(null);
  const [msg, setMsg] = useState("");
  const look = () => {
    const text = (document.getElementById(dimensionsId) as HTMLInputElement | null)?.value ?? "";
    const s = suggestMmFromDimensions(text);
    setSug(s);
    setMsg(s ? "" : "No se pudieron leer tres medidas en el campo «Medidas». Escríbelas a mano.");
  };
  const apply = () => { if (sug) { setLength(String(sug[0])); setWidth(String(sug[1])); setHeight(String(sug[2])); setSug(null); } };
  const num = (label: string, name: string, v: string, set: (s: string) => void) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <input id={name} name={name} type="text" inputMode="decimal" value={v} onChange={(e) => set(e.target.value)} className="field" placeholder="Ej.: 200" aria-describedby="box3d-hint" />
    </div>
  );
  return (
    <fieldset className={className}>
      <legend className="label">Visor 3D de la caja</legend>
      <div className="grid gap-4 sm:grid-cols-4">
        <div>
          <label className="label" htmlFor="box3dType">Tipo de caja</label>
          <select id="box3dType" name="box3dType" defaultValue={defaultValue.type} className="field">
            {BOX3D_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        {num("Largo (mm)", "boxLength", length, setLength)}
        {num("Ancho (mm)", "boxWidth", width, setWidth)}
        {num("Alto (mm)", "boxHeight", height, setHeight)}
      </div>
      <p id="box3d-hint" className="help">Medidas internas en milímetros, entre {BOX_MIN_MM} y {BOX_MAX_MM}. Con un tipo elegido las tres son obligatorias. «Sin visor 3D» oculta el visor en la ficha.</p>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button type="button" onClick={look} className="chip min-h-[44px] cursor-pointer">Sugerir desde «Medidas»</button>
        {sug && (
          <>
            <span role="status" className="text-sm">Sugerencia: {sug.join(" x ")} mm</span>
            <button type="button" onClick={apply} className="chip min-h-[44px] cursor-pointer">Usar sugerencia</button>
          </>
        )}
        {msg && <span role="status" className="text-sm text-muted">{msg}</span>}
      </div>
    </fieldset>
  );
}
