/** Visor 3D de cajas. Las medidas se guardan en milímetros (mm). Sin precios ni datos de guías. */
export const BOX3D_TYPES = [
  { value: "", label: "Sin visor 3D" },
  { value: "tuck", label: "Plegadiza" },
  { value: "lid-base", label: "Tapa y base" },
  { value: "mailer", label: "Envío" },
  { value: "briefcase", label: "Maletín con asa" },
] as const;
export type Box3dType = (typeof BOX3D_TYPES)[number]["value"];
export const BOX_MIN_MM = 10;
export const BOX_MAX_MM = 1500;

export const isBox3dType = (v: string): v is Box3dType => BOX3D_TYPES.some((t) => t.value === v);

/** Lee un número en mm; admite coma decimal. Vacío = null; texto no numérico = NaN. */
function mm(raw: string): number | null {
  const t = raw.trim().replace(",", ".");
  if (!t) return null;
  return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN;
}

export type Box3dInput = { type: string; length: string; width: string; height: string };
export type Box3dResult = { error: string } | { data: { box3dType: Box3dType; boxLength: number | null; boxWidth: number | null; boxHeight: number | null } };

/** Con tipo 3D se exigen las tres medidas. Sin tipo, las medidas son opcionales pero deben ser válidas. */
export function validateBox3d(i: Box3dInput): Box3dResult {
  if (!isBox3dType(i.type)) return { error: "Tipo de caja 3D no válido." };
  const vals = [["Largo", i.length], ["Ancho", i.width], ["Alto", i.height]] as const;
  const out: (number | null)[] = [];
  for (const [label, raw] of vals) {
    const v = mm(raw);
    if (v !== null && (!Number.isFinite(v) || v < BOX_MIN_MM || v > BOX_MAX_MM)) return { error: `${label} 3D: debe ser un número en mm entre ${BOX_MIN_MM} y ${BOX_MAX_MM}.` };
    if (v === null && i.type) return { error: `${label} 3D: es obligatorio cuando se elige un tipo de caja 3D.` };
    out.push(v);
  }
  return { data: { box3dType: i.type, boxLength: out[0], boxWidth: out[1], boxHeight: out[2] } };
}

/** Sugerencia a partir del texto libre «20 x 15 x 8 cm». Solo ayuda: nunca se guarda sola. Devuelve mm o null. */
export function suggestMmFromDimensions(text: string): [number, number, number] | null {
  const m = text.toLowerCase().replace(/,/g, ".").match(/(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*[x×]\s*(\d+(?:\.\d+)?)\s*(mm|cm|m)?/);
  if (!m) return null;
  const k = m[4] === "mm" ? 1 : m[4] === "m" ? 1000 : 10; // sin unidad se asume cm
  const v = [m[1], m[2], m[3]].map((x) => Math.round(Number(x) * k * 10) / 10) as [number, number, number];
  return v.every((x) => x >= BOX_MIN_MM && x <= BOX_MAX_MM) ? v : null;
}
