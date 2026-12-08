export type Spec = { label: string; value: string };
export type Tier = { from: number; label: string };

export function parseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
export const list = (raw?: string | null) => parseJson<string[]>(raw, []);
export const specs = (raw?: string | null) => parseJson<Spec[]>(raw, []);
export const tiers = (raw?: string | null) => parseJson<Tier[]>(raw, []);

/** "a, b, c" -> ["a","b","c"] */
export function splitCsv(s: string): string[] {
  return s.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
}
/** "Etiqueta: valor" por línea -> Spec[] */
export function parseSpecLines(s: string): Spec[] {
  return s
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(":");
      return i === -1 ? { label: l, value: "" } : { label: l.slice(0, i).trim(), value: l.slice(i + 1).trim() };
    });
}
export const specsToLines = (raw?: string | null) => specs(raw).map((s) => `${s.label}: ${s.value}`).join("\n");
/** "1000: precio base" por línea -> Tier[] */
export function parseTierLines(s: string): Tier[] {
  return parseSpecLines(s)
    .map((x) => ({ from: parseInt(x.label.replace(/\D/g, ""), 10), label: x.value }))
    .filter((t) => Number.isFinite(t.from));
}
export const tiersToLines = (raw?: string | null) => tiers(raw).map((t) => `${t.from}: ${t.label}`).join("\n");
