import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { Photo } from "@/components/Photo";
import { PageHead, Card } from "@/components/admin/ui";
import { removeHomeImage, saveHomeImage } from "@/modules/admin/home";

export const metadata = { title: "Imágenes del inicio" };
export const dynamic = "force-dynamic";

const SLOTS = [
  { slot: 0, title: "Principal (vertical, grande)" },
  { slot: 1, title: "Secundaria superior" },
  { slot: 2, title: "Secundaria inferior" },
];

export default async function Inicio() {
  await requireUser();
  const rows = await db.homeImage.findMany({ include: { asset: true } });
  return (
    <div className="max-w-5xl">
      <PageHead title="Imágenes del inicio" />
      <p className="-mt-4 mb-6 max-w-2xl text-sm text-muted">
        Tres fotos del encabezado del inicio. Si un espacio queda vacío, se usa la foto de un producto destacado.
      </p>
      <ul className="grid gap-5 md:grid-cols-3">
        {SLOTS.map(({ slot, title }) => {
          const h = rows.find((r) => r.slot === slot);
          return (
            <li key={slot}>
              <Card title={title}>
                <div className="aspect-[4/3] overflow-hidden rounded-[var(--db-radius-md)] bg-mint">
                  <Photo asset={h?.asset} alt={h ? h.alt || h.asset.alt : ""} sizes="320px" className="h-full w-full" />
                </div>
                <form action={saveHomeImage} className="mt-4 space-y-3">
                  <input type="hidden" name="slot" value={slot} />
                  <div>
                    <label className="label" htmlFor={`file-${slot}`}>{h ? "Cambiar imagen" : "Subir imagen"}</label>
                    <input id={`file-${slot}`} name="file" type="file" accept="image/*" className="field" />
                    <p className="help">JPG, PNG o WebP, hasta 15 MB.</p>
                  </div>
                  <div>
                    <label className="label" htmlFor={`alt-${slot}`}>Texto alternativo</label>
                    <input id={`alt-${slot}`} name="alt" defaultValue={h?.alt ?? ""} maxLength={200} className="field" />
                  </div>
                  <button className="btn btn-primary btn-sm">Guardar</button>
                </form>
                {h && (
                  <form action={removeHomeImage} className="mt-2">
                    <input type="hidden" name="slot" value={slot} />
                    <button className="min-h-[44px] text-sm font-semibold text-danger underline">Quitar imagen</button>
                  </form>
                )}
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
