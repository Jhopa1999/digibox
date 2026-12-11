import { AdminForm } from "@/components/admin/AdminForm";
import { Card } from "@/components/admin/ui";
import { savePrices } from "@/modules/admin/catalog";
import { list } from "@/lib/json";
import { num } from "@/lib/format";
import { tiersToText } from "@/lib/pricing";

type Props = {
  product: { id: string; minOrderQty: number; unit: string; gauges: string };
  materials: { id: string; name: string; gauges: string; minQtyOverride: number | null }[];
  tiers: { materialId: string; gauge: string; fromQty: number; unitPrice: number }[];
};

export function PriceForm({ product, materials, tiers }: Props) {
  return (
    <Card title="Precios por volumen" hint="Los ven solo los clientes aprobados. Precio por unidad en COP, entero, IVA 19 % incluido.">
      {materials.length === 0 ? (
        <p className="alert alert-warning text-sm">Asigna primero materiales compatibles a este producto (en el formulario de arriba) para poder cargar precios.</p>
      ) : (
        <AdminForm action={savePrices.bind(null, product.id)} className="space-y-6">
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
            <li>Una escala por línea con el formato <code>cantidad: precio</code>, por ejemplo <code>500: 1200</code>.</li>
            <li>La primera escala debe coincidir con el mínimo del producto: {num(product.minOrderQty)} {product.unit}.</li>
            <li>Si un campo queda vacío, ese material o calibre muestra «Precio a cotizar». Si hay escalas de un calibre, esas reemplazan a las de «Todos los calibres» para ese calibre.</li>
          </ul>
          {materials.map((m) => {
            const gauges = [...new Set([...list(product.gauges), ...list(m.gauges)])];
            const scopes = [{ gauge: "", label: "Todos los calibres" }, ...gauges.map((g) => ({ gauge: g, label: `Calibre ${g}` }))];
            return (
              <fieldset key={m.id} className="rounded-xl border border-line p-4">
                <legend className="px-2 font-sans text-base font-semibold">{m.name}</legend>
                {m.minQtyOverride ? <p className="mb-3 text-sm text-muted">Mínimo propio de este material: {num(m.minQtyOverride)} {product.unit}.</p> : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  {scopes.map((sc) => {
                    const name = `tiers|${m.id}|${encodeURIComponent(sc.gauge)}`;
                    const id = `t-${m.id}-${sc.gauge ? gauges.indexOf(sc.gauge) : "all"}`;
                    const value = tiersToText(tiers.filter((t) => t.materialId === m.id && t.gauge === sc.gauge));
                    return (
                      <div key={name}>
                        <label className="label" htmlFor={id}>{sc.label}</label>
                        <textarea id={id} name={name} rows={4} defaultValue={value} placeholder={"500: 1200\n1000: 1050"} className="field font-mono" />
                      </div>
                    );
                  })}
                </div>
              </fieldset>
            );
          })}
          <button className="btn btn-primary">Guardar precios</button>
        </AdminForm>
      )}
    </Card>
  );
}
