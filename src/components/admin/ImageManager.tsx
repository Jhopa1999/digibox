import { Photo } from "@/components/Photo";
import { addImages, moveImage, removeImage, replaceImage, setPrimaryImage, updateAlt, type ImgKind } from "@/modules/admin/images";

type L = { id: string; isPrimary?: boolean; asset: { id: string; key: string; width: number; height: number; alt: string; blurData: string } };

export function ImageManager({ kind, ownerId, images }: { kind: ImgKind; ownerId: string; images: L[] }) {
  return (
    <div className="space-y-4">
      {images.length === 0 && <p className="text-sm text-graphite">Aún no hay fotografías.</p>}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {images.map((im, i) => (
          <div key={im.id} className="rounded-2xl border border-line bg-white p-3">
            <div className="relative aspect-square overflow-hidden rounded-xl bg-paper-2">
              <Photo asset={im.asset} sizes="300px" className="h-full w-full" />
              {kind !== "die" && im.isPrimary && <span className="absolute left-2 top-2 rounded-full bg-cut px-2.5 py-0.5 text-[11px] font-semibold text-white">Principal</span>}
            </div>
            <form action={updateAlt.bind(null, im.asset.id)} className="mt-2 flex gap-2">
              <input name="alt" defaultValue={im.asset.alt} placeholder="Texto alternativo" className="field !py-1.5 !text-xs" />
              <button className="btn btn-ghost btn-sm !px-3">OK</button>
            </form>
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              <form action={moveImage.bind(null, kind, im.id, "up")}><button className="chip cursor-pointer hover:border-ink" disabled={i === 0} aria-label="Subir">↑</button></form>
              <form action={moveImage.bind(null, kind, im.id, "down")}><button className="chip cursor-pointer hover:border-ink" disabled={i === images.length - 1} aria-label="Bajar">↓</button></form>
              {kind !== "die" && !im.isPrimary && <form action={setPrimaryImage.bind(null, kind, im.id)}><button className="chip cursor-pointer hover:border-ink">Hacer principal</button></form>}
              <form action={removeImage.bind(null, kind, im.id)}><button className="chip cursor-pointer text-cut hover:border-cut">Eliminar</button></form>
            </div>
            <form action={replaceImage.bind(null, kind, im.id)} className="mt-2 flex items-center gap-2">
              <input type="file" name="file" accept="image/*" required className="w-full text-xs file:mr-2 file:rounded-full file:border-0 file:bg-paper-2 file:px-3 file:py-1" />
              <button className="chip cursor-pointer hover:border-ink">Reemplazar</button>
            </form>
          </div>
        ))}
      </div>
      <form action={addImages.bind(null, kind, ownerId)} className="flex flex-wrap items-center gap-3 rounded-2xl border border-dashed border-kraft p-4">
        <input type="file" name="files" accept="image/*" multiple required className="text-sm file:mr-3 file:rounded-full file:border-0 file:bg-ink file:px-4 file:py-1.5 file:text-paper" />
        <button className="btn btn-dark btn-sm">Subir fotografías</button>
        <span className="text-xs text-graphite">Se optimizan automáticamente a WebP en varios tamaños.</span>
      </form>
    </div>
  );
}
