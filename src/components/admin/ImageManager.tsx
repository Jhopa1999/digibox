import { Photo } from "@/components/Photo";
import { addImages, moveImage, removeImage, replaceImage, setPrimaryImage, updateAlt, type ImgKind } from "@/modules/admin/images";

type L = { id: string; isPrimary?: boolean; asset: { id: string; key: string; width: number; height: number; alt: string; blurData: string } };

export function ImageManager({ kind, ownerId, images }: { kind: ImgKind; ownerId: string; images: L[] }) {
  return (
    <div className="space-y-4">
      {images.length === 0 && <p className="text-sm text-muted">Aún no hay fotografías.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((im, i) => (
          <div key={im.id} className="card p-3">
            <div className="relative aspect-square overflow-hidden rounded-[var(--db-radius-md)] bg-mint">
              <Photo asset={im.asset} sizes="300px" className="h-full w-full" />
              {kind !== "die" && im.isPrimary && <span className="absolute left-2 top-2 tag !bg-jade !text-white">Principal</span>}
            </div>
            <form action={updateAlt.bind(null, im.asset.id)} className="mt-2 flex gap-2">
              <input name="alt" defaultValue={im.asset.alt} placeholder="Texto alternativo" aria-label="Texto alternativo de la imagen" className="field !text-sm" />
              <button className="btn btn-secondary btn-sm !px-3">OK</button>
            </form>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <form action={moveImage.bind(null, kind, im.id, "up")}><button className="chip min-h-[44px] cursor-pointer" disabled={i === 0} aria-label="Subir">↑</button></form>
              <form action={moveImage.bind(null, kind, im.id, "down")}><button className="chip min-h-[44px] cursor-pointer" disabled={i === images.length - 1} aria-label="Bajar">↓</button></form>
              {kind !== "die" && !im.isPrimary && <form action={setPrimaryImage.bind(null, kind, im.id)}><button className="chip min-h-[44px] cursor-pointer">Hacer principal</button></form>}
              <form action={removeImage.bind(null, kind, im.id)}><button className="chip min-h-[44px] cursor-pointer !text-danger hover:!border-danger">Eliminar</button></form>
            </div>
            <form action={replaceImage.bind(null, kind, im.id)} className="mt-2 flex items-center gap-2">
              <input type="file" name="file" accept="image/*" required aria-label="Archivo de reemplazo" className="w-full text-xs file:mr-2 file:rounded-md file:border-0 file:bg-mint file:px-3 file:py-1" />
              <button className="chip min-h-[44px] cursor-pointer">Reemplazar</button>
            </form>
          </div>
        ))}
      </div>
      <form action={addImages.bind(null, kind, ownerId)} className="flex flex-wrap items-center gap-3 rounded-[var(--db-radius-lg)] border border-dashed border-kraft bg-white p-4">
        <input type="file" name="files" accept="image/*" multiple required className="text-sm file:mr-3 file:rounded-md file:border-0 file:bg-graphite file:px-4 file:py-1.5 file:text-white" />
        <button className="btn btn-dark btn-sm">Subir fotografías</button>
        <span className="help">Se optimizan automáticamente a WebP en varios tamaños.</span>
      </form>
    </div>
  );
}
