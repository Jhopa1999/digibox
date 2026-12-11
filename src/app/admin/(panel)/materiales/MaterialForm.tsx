import { AdminForm } from "@/components/admin/AdminForm";
import { Card, Check, Field, SaveBar } from "@/components/admin/ui";
import { PairsEditor, TagField } from "@/components/admin/Editors";
import { ImageDropzone } from "@/components/admin/ImageDropzone";
import { saveMaterial } from "@/modules/admin/catalog";
import { list, specs } from "@/lib/json";
import { MATERIAL_KINDS } from "@/lib/format";
import type { Prisma } from "@prisma/client";

type M = Prisma.MaterialGetPayload<{ include: { products: true } }>;

export function MaterialForm({ material, products }: { material?: M; products: { id: string; name: string; code: string }[] }) {
  return (
    <AdminForm action={saveMaterial.bind(null, material?.id ?? null)} className="space-y-6">
      <Card title="Datos del material">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nombre" name="name" defaultValue={material?.name} required />
          <Field label="Código interno" name="code" defaultValue={material?.code} required placeholder="MAT-010" />
          <div><label className="label" htmlFor="kind">Tipo</label>
            <select id="kind" name="kind" defaultValue={material?.kind ?? "Cartulina"} className="field">{MATERIAL_KINDS.map((k) => <option key={k}>{k}</option>)}</select></div>
          <Field label="URL amigable (opcional)" name="slug" defaultValue={material?.slug} />
          <Field label="Descripción" name="description" defaultValue={material?.description} rows={3} className="sm:col-span-2" />
          <TagField label="Espesores o calibres" name="gauges" defaultValue={list(material?.gauges)} />
          <TagField label="Colores disponibles" name="colors" defaultValue={list(material?.colors)} />
          <PairsEditor className="sm:col-span-2" legend="Características técnicas" name="specs" aLabel="Característica" bLabel="Valor de la característica" aPlaceholder="Ej.: Gramaje" bPlaceholder="Ej.: 300 g" addLabel="Agregar característica" defaultRows={specs(material?.specs).map((x) => ({ a: x.label, b: x.value }))} />
          <Field label="Observaciones" name="notes" defaultValue={material?.notes} rows={2} className="sm:col-span-2" />
        </div>
        <div className="mt-4"><Check name="available" label="Disponible" defaultChecked={material?.available ?? true} /></div>
      </Card>
      <Card title="Productos compatibles" hint="Selecciona los productos que pueden fabricarse con este material.">
        <div className="grid gap-2 sm:grid-cols-2">
          {products.map((p) => <Check key={p.id} name={`prod_${p.id}`} label={`${p.name} (${p.code})`} defaultChecked={material?.products.some((x) => x.productId === p.id)} />)}
        </div>
      </Card>
      {!material && <Card title="Fotografías o texturas" hint="La primera será la principal."><ImageDropzone /></Card>}
      <SaveBar><button className="btn btn-primary">Guardar material</button></SaveBar>
    </AdminForm>
  );
}
