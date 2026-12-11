"use client";
import { useEffect, useRef, useState } from "react";
import { useFormStatus } from "react-dom";

const MAX_MB = 15;

/** Zona de arrastrar y soltar con selección múltiple y vista previa. Envía los archivos como `files`. */
export function ImageDropzone({ required, submitLabel, hint }: { required?: boolean; submitLabel?: string; hint?: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [over, setOver] = useState(false);
  const [msg, setMsg] = useState("");
  const [urls, setUrls] = useState<string[]>([]);

  useEffect(() => {
    const u = files.map((f) => URL.createObjectURL(f));
    setUrls(u);
    return () => u.forEach((x) => URL.revokeObjectURL(x));
  }, [files]);

  const apply = (list: File[]) => {
    const ok = list.filter((f) => f.type.startsWith("image/") && f.size <= MAX_MB * 1024 * 1024);
    setMsg(ok.length < list.length ? `Se omitieron ${list.length - ok.length} archivo(s): solo imágenes de hasta ${MAX_MB} MB.` : "");
    const dt = new DataTransfer();
    ok.forEach((f) => dt.items.add(f));
    if (input.current) input.current.files = dt.files;
    setFiles(ok);
  };
  const removeAt = (i: number) => apply(files.filter((_, k) => k !== i));

  return (
    <div>
      <div
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); apply([...files, ...Array.from(e.dataTransfer.files)]); }}
        className={`rounded-[var(--db-radius-lg)] border-2 border-dashed p-5 text-center ${over ? "border-jade bg-mint" : "border-kraft bg-white"}`}
      >
        <p className="text-sm font-semibold">Arrastra las fotografías aquí</p>
        <p className="help">o elige varias a la vez. {hint ?? "Se optimizan automáticamente a WebP en varios tamaños."}</p>
        <input ref={input} id="dz-files" name="files" type="file" accept="image/*" multiple required={required} className="sr-only" onChange={(e) => apply([...files, ...(e.target.files ? Array.from(e.target.files) : [])])} />
        <label htmlFor="dz-files" className="btn btn-secondary btn-sm mt-3 cursor-pointer">Elegir fotografías</label>
      </div>
      {msg && <p role="status" className="alert alert-warning mt-3 text-sm">{msg}</p>}
      {files.length > 0 && (
        <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4" aria-label="Fotografías por subir">
          {files.map((f, i) => (
            <li key={`${f.name}-${i}`} className="relative">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              {urls[i] && <img src={urls[i]} alt={`Vista previa de ${f.name}`} className="aspect-square w-full rounded-[var(--db-radius-md)] object-cover" />}
              <button type="button" aria-label={`Quitar ${f.name}`} onClick={() => removeAt(i)} className="absolute right-1 top-1 inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-graphite/80 text-white">×</button>
              <p className="mt-1 truncate text-xs text-muted">{i === 0 ? "Principal · " : ""}{f.name}</p>
            </li>
          ))}
        </ul>
      )}
      {submitLabel && <SubmitUpload label={submitLabel} count={files.length} />}
    </div>
  );
}

function SubmitUpload({ label, count }: { label: string; count: number }) {
  const { pending } = useFormStatus();
  return (
    <div className="mt-3">
      <button className="btn btn-dark btn-sm" disabled={pending || count === 0}>{pending ? "Subiendo…" : count > 1 ? `${label} (${count})` : label}</button>
      {pending && <div role="progressbar" aria-label="Subiendo fotografías" className="mt-3 h-2 overflow-hidden rounded-full bg-mint"><div className="h-full w-1/2 animate-pulse rounded-full bg-jade" /></div>}
    </div>
  );
}
