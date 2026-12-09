"use client";
import { useState } from "react";
import { Photo, type PhotoAsset } from "@/components/Photo";

export function Gallery({ images, name }: { images: PhotoAsset[]; name: string }) {
  const [i, setI] = useState(0);
  const cur = images[i];
  return (
    <div>
      <div className="relative aspect-square overflow-hidden rounded-[var(--db-radius-xl)] bg-mint">
        <Photo asset={cur} alt={`${name} - foto ${i + 1}`} priority sizes="(min-width:1024px) 50vw, 100vw" className="h-full w-full" />
      </div>
      {images.length > 1 && (
        <div className="mt-3 grid grid-cols-5 gap-3">
          {images.map((im, n) => (
            <button key={im.key} type="button" onClick={() => setI(n)} aria-label={`Ver foto ${n + 1}`} aria-pressed={n === i}
              className={`aspect-square overflow-hidden rounded-[var(--db-radius-md)] border-2 transition ${n === i ? "border-graphite" : "border-transparent opacity-70 hover:opacity-100"}`}>
              <Photo asset={im} alt="" sizes="120px" className="h-full w-full" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
