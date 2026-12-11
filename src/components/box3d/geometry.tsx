"use client";

import type { ReactNode } from "react";
import type { Material } from "three";

/**
 * Geometría paramétrica por tipo. Cada pieza es una lámina con bisagras (grupos): con `p` = 0 todo está
 * extendido en plano y con `p` = 1 la caja está armada. Es una ilustración, no el plano del troquel.
 * Ejes: x = largo, z = ancho, y = alto. Unidades de escena (ya escaladas).
 */
export type Dims = { L: number; W: number; H: number; t: number };
const HALF = Math.PI / 2;

function Slab({ size, pos, mat }: { size: [number, number, number]; pos: [number, number, number]; mat: Material }) {
  return <mesh position={pos} material={mat}><boxGeometry args={size} /></mesh>;
}

/** Base con cuatro paredes. dir = 1 pared hacia arriba, -1 hacia abajo (tapa). `onBack` cuelga piezas de la pared trasera. */
function Tray({ L, W, Hh, t, p, dir, mat, onBack }: { L: number; W: number; Hh: number; t: number; p: number; dir: 1 | -1; mat: Material; onBack?: ReactNode }) {
  const a = p * HALF * dir;
  return (
    <group>
      <Slab size={[L, t, W]} pos={[0, 0, 0]} mat={mat} />
      <group position={[0, 0, W / 2]} rotation={[-a, 0, 0]}><Slab size={[L, t, Hh]} pos={[0, 0, Hh / 2]} mat={mat} /></group>
      <group position={[0, 0, -W / 2]} rotation={[a, 0, 0]}>
        <Slab size={[L, t, Hh]} pos={[0, 0, -Hh / 2]} mat={mat} />
        {onBack}
      </group>
      <group position={[L / 2, 0, 0]} rotation={[0, 0, a]}><Slab size={[Hh, t, W]} pos={[Hh / 2, 0, 0]} mat={mat} /></group>
      <group position={[-L / 2, 0, 0]} rotation={[0, 0, -a]}><Slab size={[Hh, t, W]} pos={[-Hh / 2, 0, 0]} mat={mat} /></group>
    </group>
  );
}

/** Tapa abisagrada a la pared trasera, con lengüeta frontal y, opcionalmente, solapas laterales y asa. */
function HingedLid({ d, p, mat, tab, sideFlaps, handle }: { d: Dims; p: number; mat: Material; tab: number; sideFlaps?: boolean; handle?: boolean }) {
  const { L, W, H, t } = d;
  const lidW = W - 1.5 * t;
  const a = p * HALF;
  return (
    <group position={[0, 0, -H]} rotation={[a, 0, 0]}>
      <Slab size={[L, t, lidW]} pos={[0, 0, -lidW / 2]} mat={mat} />
      <group position={[0, 0, -lidW]} rotation={[a, 0, 0]}><Slab size={[L - 2 * t, t, tab]} pos={[0, 0, -tab / 2]} mat={mat} /></group>
      {sideFlaps && (
        <>
          <group position={[L / 2 - 1.5 * t, 0, -lidW / 2]} rotation={[0, 0, a]}><Slab size={[tab, t, lidW * 0.8]} pos={[tab / 2, 0, 0]} mat={mat} /></group>
          <group position={[-L / 2 + 1.5 * t, 0, -lidW / 2]} rotation={[0, 0, -a]}><Slab size={[tab, t, lidW * 0.8]} pos={[-tab / 2, 0, 0]} mat={mat} /></group>
        </>
      )}
      {handle && <Handle L={L} W={lidW} t={t} p={p} mat={mat} />}
    </group>
  );
}

/** Asa semicircular sobre la tapa. Crece con el armado para no atravesar la lámina plana. */
function Handle({ L, W, t, p, mat }: { L: number; W: number; t: number; p: number; mat: Material }) {
  const r = Math.min(L * 0.22, W * 0.45);
  const s = Math.max(p, 0.001);
  return (
    <group position={[0, -t / 2, -W / 2]} scale={[1, s, 1]} rotation={[0, 0, Math.PI]}>
      <mesh material={mat}><torusGeometry args={[r, t * 1.6, 10, 40, Math.PI]} /></mesh>
    </group>
  );
}

export function BoxModel({ type, d, p, mat }: { type: string; d: Dims; p: number; mat: Material }) {
  const { L, W, H, t } = d;
  if (type === "lid-base") {
    const Hb = H * 0.78, Hl = H * 0.3;
    const L2 = L + 3 * t, W2 = W + 3 * t;
    const flatZ = -(W / 2 + Hb + 0.3 + Hl + W2 / 2);
    // La tapa baja desde su posición plana hasta quedar sobre la base.
    const lidY = p * H, lidZ = (1 - p) * flatZ;
    return (
      <group>
        <Tray L={L} W={W} Hh={Hb} t={t} p={p} dir={1} mat={mat} />
        <group position={[0, lidY, lidZ]}>
          <Tray L={L2} W={W2} Hh={Hl} t={t} p={p} dir={-1} mat={mat} />
        </group>
      </group>
    );
  }
  const tab = type === "tuck" ? Math.min(H * 0.3, W * 0.25) : type === "mailer" ? H * 0.45 : H * 0.25;
  return (
    <Tray L={L} W={W} Hh={H} t={t} p={p} dir={1} mat={mat}
      onBack={<HingedLid d={d} p={p} mat={mat} tab={tab} sideFlaps={type === "mailer"} handle={type === "briefcase"} />} />
  );
}
