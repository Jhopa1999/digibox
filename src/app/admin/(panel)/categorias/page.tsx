import { ConfirmButton } from "@/components/admin/ConfirmButton";
import { db } from "@/lib/db";
import { Badge, Card, Check, Field, Notice, PageHead } from "@/components/admin/ui";
import { Photo } from "@/components/Photo";
import { deleteCategory, saveCategory } from "@/modules/admin/catalog";

export const metadata = { title: "Categorías" };
export const dynamic = "force-dynamic";

export default async function Categorias() {
  const cats = await db.category.findMany({ include: { image: true, _count: { select: { products: true } } }, orderBy: { sortOrder: "asc" } });
  return (
    <div className="max-w-4xl">
      <PageHead title="Categorías" />
      <Notice />
      <div className="space-y-4">
        {cats.map((c) => (
          <details key={c.id} className="group card">
            <summary className="flex cursor-pointer list-none items-center gap-4 p-4">
              <div className="h-14 w-14 overflow-hidden rounded-xl bg-mint"><Photo asset={c.image} sizes="56px" className="h-full w-full" /></div>
              <div className="flex-1"><p className="font-medium">{c.name}</p><p className="text-xs text-muted">/{c.slug} · orden {c.sortOrder} · {c._count.products} producto(s)</p></div>
              <Badge on={c.active} /><span className="text-sm text-muted group-open:hidden">Editar</span>
            </summary>
            <div className="border-t border-line p-5">
              <form action={saveCategory.bind(null, c.id)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Field label="Nombre" name="name" defaultValue={c.name} required />
                <Field label="URL amigable" name="slug" defaultValue={c.slug} />
                <Field label="Descripción" name="description" defaultValue={c.description} rows={2} className="sm:col-span-2" />
                <Field label="Orden" name="sortOrder" type="number" defaultValue={c.sortOrder} />
                <Field label="Compra por uso (opcional)" name="useCase" defaultValue={c.useCase} placeholder="Repostería, Domicilios" hint="Separa los usos con coma. Si ninguna categoría tiene usos, la sección «Compra por uso» no se muestra." />
                <div><label className="label">Imagen (reemplaza la actual)</label><input type="file" name="file" accept="image/*" className="w-full max-w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-graphite file:px-4 file:py-1.5 file:text-white" /></div>
                <Field label="Título SEO" name="seoTitle" defaultValue={c.seoTitle} /><Field label="Descripción SEO" name="seoDesc" defaultValue={c.seoDesc} />
                <div className="sm:col-span-2"><Check name="active" label="Activa" defaultChecked={c.active} /></div>
                <div className="flex gap-3 sm:col-span-2"><button className="btn btn-dark btn-sm">Guardar</button></div>
              </form>
              <form action={deleteCategory.bind(null, c.id)} className="mt-3"><ConfirmButton message="¿Eliminar esta categoría?" className="inline-flex min-h-[44px] items-center text-sm font-semibold text-danger underline">Eliminar categoría</ConfirmButton></form>
            </div>
          </details>
        ))}
      </div>
      <div className="mt-8"><Card title="Nueva categoría">
        <form action={saveCategory.bind(null, null)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Field label="Nombre" name="name" required /><Field label="Orden" name="sortOrder" type="number" defaultValue={cats.length} />
          <Field label="Descripción" name="description" rows={2} className="sm:col-span-2" />
          <Field label="Compra por uso (opcional)" name="useCase" placeholder="Repostería, Domicilios" hint="Separa los usos con coma." className="sm:col-span-2" />
          <div><label className="label">Imagen</label><input type="file" name="file" accept="image/*" className="w-full max-w-full text-sm file:mr-3 file:rounded-md file:border-0 file:bg-graphite file:px-4 file:py-1.5 file:text-white" /></div>
          <div className="self-end"><Check name="active" label="Activa" defaultChecked /></div>
          <div className="sm:col-span-2"><button className="btn btn-primary btn-sm">Crear categoría</button></div>
        </form>
      </Card></div>
    </div>
  );
}
