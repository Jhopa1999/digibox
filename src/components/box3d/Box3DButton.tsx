"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import type { Box3dData } from "./types";

// El visor (three + r3f) solo se descarga al abrirlo.
const Viewer = dynamic(() => import("./Box3DViewer"), {
  ssr: false,
  loading: () => <div role="status" className="fixed inset-0 z-50 flex items-center justify-center bg-graphite/70 text-sm font-semibold text-white">Cargando vista 3D…</div>,
});

export function Box3DButton({ data }: { data: Box3dData }) {
  const [open, setOpen] = useState(false);
  const btn = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button ref={btn} type="button" className="btn btn-secondary" onClick={() => setOpen(true)} aria-haspopup="dialog" data-testid="box3d-open">Ver en 3D</button>
      {open && <Viewer data={data} onClose={() => { setOpen(false); requestAnimationFrame(() => btn.current?.focus()); }} />}
    </>
  );
}
