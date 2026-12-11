import { list } from "./json";

/** Validación común de líneas de pedido (cotización y carrito). Pura: sin Next ni acceso a BD. */
export type RuleProduct = {
  name: string;
  unit: string;
  active: boolean;
  minOrderQty: number;
  packSize: number;
  gauges: string;
  materials: { materialId: string; minQtyOverride: number | null; material?: { available: boolean; gauges: string } | null }[];
};

export type LineInput = { materialId?: string | null; gauge?: string; quantity: number };

export type LineOptions = {
  /** El carrito siempre exige material; la cotización lo deja opcional. */
  requireMaterial: boolean;
  /** El carrito rechaza materiales no disponibles; la cotización conserva su comportamiento. */
  requireAvailable: boolean;
  /** Exige calibre válido (carrito). */
  checkGauge: boolean;
  /** Exige múltiplo de packSize (carrito). */
  checkPack: boolean;
};

export const CART_OPTIONS: LineOptions = { requireMaterial: true, requireAvailable: true, checkGauge: true, checkPack: true };
export const QUOTE_OPTIONS: LineOptions = { requireMaterial: false, requireAvailable: false, checkGauge: false, checkPack: false };

export type LineCode =
  | "PRODUCTO_INACTIVO"
  | "MATERIAL_REQUERIDO"
  | "MATERIAL_INCOMPATIBLE"
  | "MATERIAL_NO_DISPONIBLE"
  | "CALIBRE_INVALIDO"
  | "BAJO_MINIMO"
  | "NO_MULTIPLO";

export type LineCheck = { ok: true; min: number } | { ok: false; code: LineCode; message: string; min?: number };

export const minQtyFor = (p: Pick<RuleProduct, "minOrderQty">, minQtyOverride: number | null | undefined) => minQtyOverride ?? p.minOrderQty;

export function validateLine(p: RuleProduct, line: LineInput, opts: LineOptions): LineCheck {
  if (!p.active) return { ok: false, code: "PRODUCTO_INACTIVO", message: `${p.name} ya no está disponible.` };
  const pm = line.materialId ? p.materials.find((m) => m.materialId === line.materialId) : undefined;
  if (!line.materialId && opts.requireMaterial) return { ok: false, code: "MATERIAL_REQUERIDO", message: `${p.name}: elige un material.` };
  if (line.materialId && !pm) return { ok: false, code: "MATERIAL_INCOMPATIBLE", message: `El material elegido no es compatible con ${p.name}.` };
  if (pm && opts.requireAvailable && !pm.material?.available) return { ok: false, code: "MATERIAL_NO_DISPONIBLE", message: `${p.name}: el material elegido no está disponible por ahora.` };

  if (opts.checkGauge) {
    const options = [...new Set([...list(p.gauges), ...list(pm?.material?.gauges)])];
    const g = line.gauge ?? "";
    if (options.length > 0 && !options.includes(g)) return { ok: false, code: "CALIBRE_INVALIDO", message: `${p.name}: elige un calibre válido.` };
    if (options.length === 0 && g) return { ok: false, code: "CALIBRE_INVALIDO", message: `${p.name}: el calibre elegido no existe.` };
  }

  const min = minQtyFor(p, pm?.minQtyOverride);
  if (line.quantity < min) return { ok: false, code: "BAJO_MINIMO", min, message: `${p.name}: la cantidad mínima de fabricación es ${min.toLocaleString("es-CO")} ${p.unit}.` };
  if (opts.checkPack && p.packSize > 1 && line.quantity % p.packSize !== 0) {
    return { ok: false, code: "NO_MULTIPLO", min, message: `${p.name}: la cantidad debe ser múltiplo de ${p.packSize.toLocaleString("es-CO")} ${p.unit}.` };
  }
  return { ok: true, min };
}
