"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Canvas, useThree } from "@react-three/fiber";
import { MeshStandardMaterial, TextureLoader, SRGBColorSpace, RepeatWrapping, DoubleSide, type Texture } from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { BoxModel, type Dims } from "./geometry";
import { finishFor, proceduralTexture } from "./textures";
import type { Box3dData } from "./types";

const TYPE_LABEL: Record<Box3dData["type"], string> = { tuck: "Caja plegadiza", "lid-base": "Caja tapa y base", mailer: "Caja de envío", briefcase: "Caja maletín con asa" };

function hasWebGL(): boolean {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch { return false; }
}

function Controls({ target, reduced }: { target: [number, number, number]; reduced: boolean }) {
  const { camera, gl, invalidate } = useThree();
  useEffect(() => {
    const c = new OrbitControls(camera, gl.domElement);
    c.target.set(...target);
    c.enableDamping = !reduced;
    c.minDistance = 4;
    c.maxDistance = 30;
    c.update();
    const on = () => invalidate();
    c.addEventListener("change", on);
    return () => { c.removeEventListener("change", on); c.dispose(); };
  }, [camera, gl, invalidate, target, reduced]);
  return null;
}

function Scene({ data, p, matId, reduced }: { data: Box3dData; p: number; matId: string; reduced: boolean }) {
  const { invalidate } = useThree();
  const selected = data.materials.find((m) => m.id === matId);
  const finish = useMemo(() => finishFor(selected?.name ?? "", selected?.kind ?? ""), [selected]);
  const [img, setImg] = useState<{ url: string; tex: Texture } | null>(null);

  useEffect(() => {
    const url = selected?.imageUrl;
    if (!url) return;
    let alive = true;
    new TextureLoader().load(url, (tex) => {
      if (!alive) { tex.dispose(); return; }
      tex.colorSpace = SRGBColorSpace;
      tex.wrapS = tex.wrapT = RepeatWrapping;
      setImg({ url, tex });
    }, undefined, () => { /* sin imagen: queda la textura procedural */ });
    return () => { alive = false; };
  }, [selected]);

  const mat = useMemo(() => {
    const map = (selected?.imageUrl && img?.url === selected.imageUrl ? img.tex : null) ?? proceduralTexture(finish);
    const m = new MeshStandardMaterial({ map, color: map ? "#ffffff" : finish.color, roughness: finish.roughness, side: DoubleSide, transparent: finish.opacity < 1, opacity: finish.opacity });
    return m;
  }, [finish, img, selected]);

  useEffect(() => { invalidate(); return () => { mat.map?.dispose(); mat.dispose(); }; }, [mat, invalidate]);
  useEffect(() => () => { img?.tex.dispose(); }, [img]);

  const d = useMemo<Dims>(() => {
    const s = 3.6 / Math.max(data.length, data.width, data.height);
    const L = data.length * s, W = data.width * s, H = data.height * s;
    return { L, W, H, t: Math.max(0.03, 0.009 * Math.max(L, W, H)) };
  }, [data]);

  return (
    <>
      <color attach="background" args={["#F7F9F7"]} />
      <hemisphereLight args={["#ffffff", "#9fb3ab", 0.9]} />
      <directionalLight position={[5, 8, 6]} intensity={1.6} />
      <directionalLight position={[-6, 3, -4]} intensity={0.5} />
      <Controls target={[0, d.H * 0.4, 0]} reduced={reduced} />
      <group position={[0, d.t / 2, 0]}><BoxModel type={data.type} d={d} p={p} mat={mat} /></group>
      <gridHelper args={[16, 16, "#CCD8D3", "#E2EAE6"]} position={[0, -0.001, 0]} />
    </>
  );
}

const FOCUSABLE = 'button:not([disabled]), select, input, [href], [tabindex]:not([tabindex="-1"])';

export default function Box3DViewer({ data, onClose }: { data: Box3dData; onClose: () => void }) {
  const titleId = useId(), descId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [webgl, setWebgl] = useState<boolean | null>(null);
  const [ready, setReady] = useState(false);
  const [reduced, setReduced] = useState(false);
  const [p, setP] = useState(1);
  const [playing, setPlaying] = useState(false);
  const [matId, setMatId] = useState(data.materials[0]?.id ?? "");
  const raf = useRef(0);

  useEffect(() => {
    setWebgl(hasWebGL());
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  }, []);

  // Bloquea el scroll del fondo mientras el diálogo está abierto y enfoca el diálogo.
  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.focus();
    return () => { document.body.style.overflow = prev; cancelAnimationFrame(raf.current); };
  }, []);

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Escape") { e.stopPropagation(); onClose(); return; }
    if (e.key !== "Tab") return;
    const items = Array.from(dialogRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []).filter((el) => el.offsetParent !== null);
    if (!items.length) { e.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1], active = document.activeElement;
    if (e.shiftKey && (active === first || active === dialogRef.current)) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && active === last) { e.preventDefault(); first.focus(); }
  }

  function play() {
    cancelAnimationFrame(raf.current);
    setPlaying(true);
    setP(0);
    const t0 = performance.now(), dur = 3200;
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      setP(k * k * (3 - 2 * k));
      if (k < 1) raf.current = requestAnimationFrame(step); else setPlaying(false);
    };
    raf.current = requestAnimationFrame(step);
  }

  const dimsText = `${data.length} × ${data.width} × ${data.height} mm`;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-graphite/70 sm:items-center sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div
        ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId} aria-describedby={descId} tabIndex={-1}
        data-testid="box3d-dialog" onKeyDown={onKeyDown}
        className="flex max-h-[100dvh] w-full max-w-3xl flex-col overflow-y-auto overscroll-contain bg-white shadow-xl sm:rounded-[var(--db-radius-lg)]"
      >
        <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4">
          <div>
            <h2 id={titleId} className="font-sans text-xl font-semibold">Vista 3D: {data.productName}</h2>
            <p id={descId} className="mt-1 text-sm text-muted">{TYPE_LABEL[data.type]} · {dimsText}. Arrastra para girar, pellizca o usa la rueda para acercar.</p>
          </div>
          <button type="button" className="btn btn-secondary btn-sm shrink-0" onClick={onClose} data-testid="box3d-close">Cerrar</button>
        </div>

        <div
          data-testid="box3d-canvas" data-ready={ready ? "true" : "false"}
          className="relative h-[min(55dvh,460px)] min-h-[260px] shrink-0 bg-paper"
          style={{ touchAction: "none" }}
          role="img" aria-label={`Modelo 3D interactivo de ${TYPE_LABEL[data.type].toLowerCase()}`}
        >
          {webgl === false ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm text-muted" data-testid="box3d-fallback">
              Tu navegador o dispositivo no permite mostrar el visor 3D. Puedes ver las fotos de la ficha o pedirnos más detalles por cotización.
            </div>
          ) : webgl ? (
            <Canvas frameloop="demand" dpr={[1, 2]} camera={{ position: [6.5, 5, 8], fov: 38 }} onCreated={() => setReady(true)}>
              <Scene data={data} p={p} matId={matId} reduced={reduced} />
            </Canvas>
          ) : null}
        </div>

        <div className="space-y-4 px-5 py-4">
          {webgl && (
            <div className="grid gap-4 sm:grid-cols-2">
              {data.materials.length > 0 && (
                <div>
                  <label htmlFor={`${titleId}-mat`} className="text-sm font-semibold">Material</label>
                  <select id={`${titleId}-mat`} className="field mt-1" value={matId} onChange={(e) => setMatId(e.target.value)} data-testid="box3d-material">
                    {data.materials.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                  </select>
                </div>
              )}
              <div>
                <label htmlFor={`${titleId}-p`} className="text-sm font-semibold">Armado: <span data-testid="box3d-progress">{Math.round(p * 100)}%</span></label>
                <input id={`${titleId}-p`} type="range" min={0} max={100} value={Math.round(p * 100)} className="mt-3 w-full accent-[var(--db-jade)]"
                  onChange={(e) => { cancelAnimationFrame(raf.current); setPlaying(false); setP(Number(e.target.value) / 100); }} data-testid="box3d-slider" />
              </div>
            </div>
          )}
          {webgl && !reduced && (
            <button type="button" className="btn btn-secondary btn-sm" onClick={play} disabled={playing} data-testid="box3d-play">Ver animación de armado</button>
          )}
          <p className="text-xs text-muted" data-testid="box3d-note">
            Ilustración aproximada del armado a partir de las medidas del producto. No es el plano del troquel ni una muestra física; el color y la textura pueden variar del material real.
            {reduced ? " La animación está desactivada por tu preferencia de movimiento reducido; usa el control de armado." : ""}
          </p>
        </div>
      </div>
    </div>
  );
}
