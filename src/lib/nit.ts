/** Dígito de verificación del NIT colombiano (algoritmo DIAN, módulo 11). */
export function nitDv(nit: string): number {
  const w = [3, 7, 13, 17, 19, 23, 29, 37, 41, 43, 47, 53, 59, 67, 71];
  const d = nit.split("").reverse();
  const sum = d.reduce((a, c, i) => a + Number(c) * w[i], 0);
  const r = sum % 11;
  return r > 1 ? 11 - r : r;
}

/** Acepta "900.123.456-8", "900123456" o "900123456 8". Devuelve el NIT sin DV, o null si es inválido. */
export function parseNit(raw: string): string | null {
  const s = raw.trim();
  const m = s.match(/^([\d.\s]+?)\s*(?:[-–]\s*(\d))?$/);
  if (!m) return null;
  const nit = m[1].replace(/[.\s]/g, "");
  if (!/^\d{6,10}$/.test(nit)) return null;
  if (m[2] !== undefined && Number(m[2]) !== nitDv(nit)) return null;
  return nit;
}
