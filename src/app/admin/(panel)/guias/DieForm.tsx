import { AdminForm } from "@/components/admin/AdminForm";
import { Card, Field } from "@/components/admin/ui";
import { saveDie } from "@/modules/admin/catalog";
import { DIE_STATUSES } from "@/lib/format";
import { Check } from "@/components/admin/ui";
import type { Prisma } from "@prisma/client";

type D = Prisma.DieGetPayload<{ include: { products: true } }>;

export function DieForm({ die, products }: { die?: D; products: { id: string; name: string; code: string }[] }) {
  return (
    <AdminForm action={saveDie.bind(null, die?.id ?? null)} className="space-y-6">
      <Card title="Datos de la guía">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Código de identificación" name="code" defaultValue={die?.code} required placeholder="GU-0100" />
          <Field label="Nombre o descripción" name="name" defaultValue={die?.name} required />
          <Field label="Medidas" name="dimensions" defaultValue={die?.dimensions} />
          <Field label="Costo de fabricación de la guía (COP)" name="cost" type="number" defaultValue={die?.cost ?? 0} hint="Costo único, independiente del costo por unidad." />
          <div><label className="label" htmlFor="status">Estado</label>
            <select id="status" name="status" defaultValue={die?.status ?? "EXISTENTE"} className="field">{DIE_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}</select></div>
          <Field label="Fecha de creación o adquisición" name="acquiredAt" type="date" defaultValue={die?.acquiredAt ? die.acquiredAt.toISOString().slice(0, 10) : ""} />
          <Field label="Características" name="description" defaultValue={die?.description} rows={2} className="sm:col-span-2" />
          <Field label="Observaciones" name="notes" defaultValue={die?.notes} rows={2} className="sm:col-span-2" />
        </div>
      </Card>
      <Card title="Productos asociados" hint="Una guía puede servir para varios productos.">
        <div className="grid gap-2 sm:grid-cols-2">{products.map((p) => <Check key={p.id} name={`prod_${p.id}`} label={`${p.name} (${p.code})`} defaultChecked={die?.products.some((x) => x.productId === p.id)} />)}</div>
      </Card>
      <Card title={die ? "Subir más archivos de referencia" : "Fotografías o archivos de referencia"}>
        <input type="file" name="files" accept="image/*" multiple className="w-full max-w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-graphite file:px-4 file:py-1.5 file:text-white" />
      </Card>
      <div className="sticky bottom-0 -mx-5 border-t border-line bg-paper/95 px-5 py-4 backdrop-blur lg:-mx-10 lg:px-10"><button className="btn btn-primary">Guardar guía</button></div>
    </AdminForm>
  );
}
