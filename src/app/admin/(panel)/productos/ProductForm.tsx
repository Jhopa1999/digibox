import { AdminForm } from "@/components/admin/AdminForm";
import { Card, Check, Field } from "@/components/admin/ui";
import { saveProduct } from "@/modules/admin/catalog";
import { specsToLines, tiersToLines, list } from "@/lib/json";
import type { Prisma } from "@prisma/client";

type P = Prisma.ProductGetPayload<{ include: { materials: true; dies: true } }>;
type Opt = { id: string; code: string; name: string };

export function ProductForm({ product, cats, mats, dies }: { product?: P; cats: { id: string; name: string }[]; mats: Opt[]; dies: (Opt & { status: string })[] }) {
  const pm = (id: string) => product?.materials.find((m) => m.materialId === id);
  return (
    <AdminForm action={saveProduct.bind(null, product?.id ?? null)} className="space-y-6">
      <Card title="Información básica">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" name="name" defaultValue={product?.name} required />
          <Field label="Referencia / código interno" name="code" defaultValue={product?.code} required placeholder="CJ-010" />
          <div>
            <label className="label" htmlFor="categoryId">Categoría *</label>
            <select id="categoryId" name="categoryId" defaultValue={product?.categoryId} className="field" required>
              <option value="">Selecciona…</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <Field label="URL amigable (opcional)" name="slug" defaultValue={product?.slug} hint="Se genera del nombre si lo dejas vacío." />
          <Field label="Descripción corta" name="shortDesc" defaultValue={product?.shortDesc} className="sm:col-span-2" rows={2} />
          <Field label="Descripción completa" name="longDesc" defaultValue={product?.longDesc} className="sm:col-span-2" rows={6} hint="Una línea en blanco separa párrafos." />
        </div>
        <div className="mt-4 flex flex-wrap gap-6"><Check name="active" label="Activo (visible en el sitio)" defaultChecked={product?.active ?? true} /><Check name="featured" label="Producto destacado" defaultChecked={product?.featured} /></div>
      </Card>

      <Card title="Especificaciones técnicas">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Medidas" name="dimensions" defaultValue={product?.dimensions} placeholder="20 x 15 x 8 cm" />
          <Field label="Etiquetas / características destacadas" name="tags" defaultValue={list(product?.tags).join(", ")} hint="Separadas por comas." />
          <Field label="Colores disponibles" name="colors" defaultValue={list(product?.colors).join(", ")} hint="Separados por comas." />
          <Field label="Espesores o calibres" name="gauges" defaultValue={list(product?.gauges).join(", ")} hint="Separados por comas. Ej.: 300 g, 2 mm" />
          <Field label="Especificaciones (una por línea: Etiqueta: valor)" name="specs" defaultValue={specsToLines(product?.specs)} rows={5} className="sm:col-span-2" />
          <Field label="Observaciones de fabricación" name="buildNotes" defaultValue={product?.buildNotes} rows={3} className="sm:col-span-2" />
        </div>
      </Card>

      <Card title="Cantidades mínimas" hint="Datos estructurados: se mostrarán en el catálogo y validarán pedidos en la Fase 2.">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Cantidad mínima de pedido" name="minOrderQty" type="number" defaultValue={product?.minOrderQty ?? 500} required />
          <Field label="Unidad de comercialización" name="unit" defaultValue={product?.unit ?? "unidades"} />
          <Field label="Múltiplo de pedido" name="packSize" type="number" defaultValue={product?.packSize ?? 1} hint="Ej.: 100 = en múltiplos de 100." />
          <Field label="Escalas de cantidad (una por línea: desde: descripción)" name="tiers" defaultValue={tiersToLines(product?.qtyTiers)} rows={3} className="sm:col-span-3" placeholder={"5000: Precio por volumen\n10000: Condiciones especiales"} />
        </div>
      </Card>

      <Card title="Materiales compatibles" hint="Marca solo los materiales con los que se puede fabricar este producto.">
        {mats.length === 0 ? <p className="text-sm text-muted">Aún no hay materiales.</p> : (
          <div className="divide-y divide-line">
            {mats.map((m) => (
              <div key={m.id} className="grid items-center gap-3 py-3 sm:grid-cols-[1fr_9rem_1fr]">
                <Check name={`mat_${m.id}`} label={`${m.name} (${m.code})`} defaultChecked={!!pm(m.id)} />
                <input name={`matmin_${m.id}`} type="number" placeholder="Mínimo propio" defaultValue={pm(m.id)?.minQtyOverride ?? ""} className="field !py-1.5 !text-sm" aria-label={`Mínimo con ${m.name}`} />
                <input name={`matres_${m.id}`} placeholder="Restricción (opcional)" defaultValue={pm(m.id)?.restriction ?? ""} className="field !py-1.5 !text-sm" aria-label={`Restricción con ${m.name}`} />
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card title="Guías / troqueles asociados">
        {dies.length === 0 ? <p className="text-sm text-muted">Aún no hay guías registradas.</p> : (
          <div className="grid gap-2 sm:grid-cols-2">
            {dies.map((d) => <Check key={d.id} name={`die_${d.id}`} label={`${d.code} · ${d.name} (${d.status === "EXISTENTE" ? "existente" : d.status === "POR_FABRICAR" ? "por fabricar" : "inactiva"})`} defaultChecked={product?.dies.some((x) => x.dieId === d.id)} />)}
          </div>
        )}
      </Card>

      {!product && (
        <Card title="Fotografías" hint="La primera será la imagen principal. Podrás reordenarlas después.">
          <input type="file" name="files" accept="image/*" multiple className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-graphite file:px-4 file:py-1.5 file:text-white" />
        </Card>
      )}
      {product && (
        <Card title="Subir más fotografías (opcional)"><input type="file" name="files" accept="image/*" multiple className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-graphite file:px-4 file:py-1.5 file:text-white" /></Card>
      )}

      <Card title="SEO">
        <div className="grid gap-4"><Field label="Título SEO" name="seoTitle" defaultValue={product?.seoTitle} /><Field label="Descripción SEO" name="seoDesc" defaultValue={product?.seoDesc} rows={2} /></div>
      </Card>

      <div className="sticky bottom-0 -mx-5 flex gap-3 border-t border-line bg-paper/95 px-5 py-4 backdrop-blur lg:-mx-10 lg:px-10"><button className="btn btn-primary">Guardar producto</button></div>
    </AdminForm>
  );
}
