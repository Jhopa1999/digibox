import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { PageHead, Card, Field, Check, Notice, Badge } from "@/components/admin/ui";
import { deleteTestimonial, saveTestimonial } from "@/modules/admin/testimonials";

export const metadata = { title: "Casos y testimonios" };
export const dynamic = "force-dynamic";

export default async function Casos({ searchParams }: { searchParams: Promise<{ error?: string; ok?: string }> }) {
  await requireUser();
  const sp = await searchParams;
  const rows = await db.testimonial.findMany({ orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
  return (
    <div className="max-w-3xl">
      <PageHead title="Casos y testimonios" />
      <p className="-mt-4 mb-6 text-sm text-muted">
        Escribe solo casos y opiniones reales, con permiso de quien los da. La sección del inicio aparece cuando hay al menos un registro activo.
      </p>
      <Notice error={sp.error} />
      {sp.ok && <p role="status" className="mb-6 alert alert-success text-sm">Cambios guardados.</p>}
      <Card title="Agregar caso o testimonio">
        <form action={saveTestimonial} className="space-y-4">
          <Field label="Texto" name="quote" rows={3} required hint="Máximo 600 caracteres." />
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Nombre (opcional)" name="author" />
            <Field label="Empresa (opcional)" name="company" />
          </div>
          <Field label="Orden (menor primero)" name="sortOrder" type="number" defaultValue={0} className="max-w-[10rem]" />
          <Check name="active" label="Mostrar en el inicio" defaultChecked />
          <button className="btn btn-primary btn-sm">Agregar</button>
        </form>
      </Card>
      {rows.length === 0 ? (
        <p className="empty-state mt-6">Aún no hay casos. Mientras no haya activos, el inicio no muestra esta sección.</p>
      ) : (
        <ul className="mt-6 space-y-5">
          {rows.map((t) => (
            <li key={t.id}>
              <Card title={t.company || t.author || "Sin nombre"}>
                <p className="mb-3"><Badge on={t.active} yes="Visible" no="Oculto" /></p>
                <form action={saveTestimonial} className="space-y-4">
                  <input type="hidden" name="id" value={t.id} />
                  <Field label="Texto" name="quote" id={`quote-${t.id}`} rows={3} required defaultValue={t.quote} />
                  <div className="grid gap-4 sm:grid-cols-2">
                    <Field label="Nombre" name="author" id={`author-${t.id}`} defaultValue={t.author} />
                    <Field label="Empresa" name="company" id={`company-${t.id}`} defaultValue={t.company} />
                  </div>
                  <Field label="Orden" name="sortOrder" id={`sortOrder-${t.id}`} type="number" defaultValue={t.sortOrder} className="max-w-[10rem]" />
                  <Check name="active" label="Mostrar en el inicio" defaultChecked={t.active} />
                  <button className="btn btn-primary btn-sm">Guardar</button>
                </form>
                <form action={deleteTestimonial} className="mt-2">
                  <input type="hidden" name="id" value={t.id} />
                  <button className="min-h-[44px] text-sm font-semibold text-danger underline">Eliminar</button>
                </form>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
