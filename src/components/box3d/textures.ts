import { CanvasTexture, RepeatWrapping, SRGBColorSpace } from "three";

export type Finish = { id: string; color: string; roughness: number; opacity: number; draw: (g: CanvasRenderingContext2D, s: number) => void };

function noise(g: CanvasRenderingContext2D, s: number, alpha: number, n: number, dark = true) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(${dark ? "60,40,20" : "255,255,255"},${Math.random() * alpha})`;
    g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 2, 1 + Math.random() * 6);
  }
}

const fill = (color: string) => (g: CanvasRenderingContext2D, s: number) => { g.fillStyle = color; g.fillRect(0, 0, s, s); };

export const FINISHES: Record<string, Finish> = {
  kraft: { id: "kraft", color: "#C6A581", roughness: 0.95, opacity: 1, draw: (g, s) => { fill("#C6A581")(g, s); noise(g, s, 0.25, 1400); } },
  sbs: { id: "sbs", color: "#F4F4EF", roughness: 0.55, opacity: 1, draw: (g, s) => { fill("#F4F4EF")(g, s); noise(g, s, 0.05, 600); } },
  corrugado: {
    id: "corrugado", color: "#B58E62", roughness: 0.95, opacity: 1,
    draw: (g, s) => { fill("#B58E62")(g, s); for (let y = 0; y < s; y += 8) { g.fillStyle = "rgba(90,60,30,.22)"; g.fillRect(0, y, s, 3); } noise(g, s, 0.12, 500); },
  },
  negro: { id: "negro", color: "#22292E", roughness: 0.7, opacity: 1, draw: (g, s) => { fill("#22292E")(g, s); noise(g, s, 0.12, 700, false); } },
  plastico: { id: "plastico", color: "#D6E7EE", roughness: 0.15, opacity: 0.55, draw: fill("#D6E7EE") },
  especial: { id: "especial", color: "#E9E2D3", roughness: 0.8, opacity: 1, draw: (g, s) => { fill("#E9E2D3")(g, s); noise(g, s, 0.1, 900); } },
};

/** Elige un acabado procedural según nombre y tipo del material. */
export function finishFor(name: string, kind: string): Finish {
  const t = `${name} ${kind}`.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
  if (/kraft/.test(t)) return FINISHES.kraft;
  if (/corrug|flauta/.test(t)) return FINISHES.corrugado;
  if (/plastic|acetato|pet|pvc|transparent/.test(t)) return FINISHES.plastico;
  if (/negr|black/.test(t)) return FINISHES.negro;
  if (/sbs|blanc|cartulina|couche|duplex|folding/.test(t)) return FINISHES.sbs;
  if (/especial|texturad|perlad|metaliz/.test(t)) return FINISHES.especial;
  return FINISHES.sbs;
}

export function proceduralTexture(f: Finish): CanvasTexture | null {
  const s = 256;
  const c = document.createElement("canvas");
  c.width = c.height = s;
  const g = c.getContext("2d");
  if (!g) return null;
  f.draw(g, s);
  const tex = new CanvasTexture(c);
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.colorSpace = SRGBColorSpace;
  return tex;
}
