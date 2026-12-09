import { AdminForm } from "@/components/admin/AdminForm";
import { Card, Check, Field } from "@/components/admin/ui";
import { saveMaterial } from "@/modules/admin/catalog";
import { list, specsToLines } from "@/lib/json";
import { MATERIAL_KINDS } from "@/lib/format";
import type { Prisma } from "@prisma/client";

type M = Prisma.MaterialGetPayload<{ include: { products: true } }>;

export function MaterialForm({ material, products }: { material?: M; products: { id: string; name: string; code: string }[] }) {
  return (
    <AdminForm action={saveMaterial.bind(null, material?.id ?? null)} className="space-y-6">
      <Card title="Datos del material">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Nombre" name="name" defaultValue={material?.name} required />
          <Field label="Código interno" name="code" defaultValue={material?.code} required placeholder="MAT-010" />
          <div><label className="label" htmlFor="kind">Tipo</label>
            <select id="kind" name="kind" defaultValue={material?.kind ?? "Cartulina"} className="field">{MATERIAL_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
          <Field label="URL amigable (opcional)" name="slug" defaultValue={material?.slug} />
          <Field label="Descripción" name="description" defaultValue={material?.description} rows={3} className="sm:col-span-2" />
          <Field label="Espesores o calibres" name="gauges" defaultValue={list(material?.gauges).join(", ")} hint="Separados por comas." />
          <Field label="Colores disponibles" name="colors" defaultValue={list(material?.colors).join(", ")} hint="Separados por comas." />
          <Field label="Características técnicas (Etiqueta: valor, una por línea)" name="specs" defaultValue={specsToLines(material?.specs)} rows={4} className="sm:col-span-2" />
          <Field label="Observaciones" name="notes" defaultValue={material?.notes} rows={2} className="sm:col-span-2" />
        </div>
        <div className="mt-4"><Check name="available" label="Disponible" defaultChecked={material?.available ?? true} /></div>
      </Card>
      <Card title="Productos compatibles" hint="Selecciona los productos que pueden fabricarse con este material.">
        <div className="grid gap-2 sm:grid-cols-2">
          {products.map((p) => <Check key={p.id} name={`prod_${p.id}`} label={`${p.name} (${p.code})`} defaultChecked={material?.products.some((x) => x.productId === p.id)} />)}
        </div>
      </Card>
      <Card title={material ? "Subir más fotografías o texturas" : "Fotografías o texturas"}>
        <input type="file" name="files" accept="image/*" multiple className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-graphite file:px-4 file:py-1.5 file:text-white" />
      </Card>
      <div className="sticky bottom-0 -mx-5 border-t border-line bg-paper/95 px-5 py-4 backdrop-blur lg:-mx-10 lg:px-10"><button className="btn btn-primary">Guardar material</button></div>
    </AdminForm>
  );
}
