export const cop = (n: number) =>
  new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
export const num = (n: number) => new Intl.NumberFormat("es-CO").format(n);
export const dateCO = (d: Date | string) =>
  new Intl.DateTimeFormat("es-CO", { dateStyle: "medium", timeStyle: "short", timeZone: "America/Bogota" }).format(new Date(d));

export function slugify(s: string) {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const QUOTE_STATUSES = [
  { value: "NUEVA", label: "Nueva", tone: "bg-cut/10 text-cut" },
  { value: "EN_REVISION", label: "En revisión", tone: "bg-amber-100 text-amber-800" },
  { value: "COTIZADA", label: "Cotizada", tone: "bg-sky-100 text-sky-800" },
  { value: "EN_NEGOCIACION", label: "En negociación", tone: "bg-violet-100 text-violet-800" },
  { value: "APROBADA", label: "Aprobada", tone: "bg-emerald-100 text-emerald-800" },
  { value: "RECHAZADA", label: "Rechazada", tone: "bg-stone-200 text-stone-700" },
] as const;
export const statusMeta = (v: string) => QUOTE_STATUSES.find((s) => s.value === v) ?? QUOTE_STATUSES[0];

export const DIE_STATUSES = [
  { value: "EXISTENTE", label: "Existente" },
  { value: "POR_FABRICAR", label: "Por fabricar" },
  { value: "INACTIVA", label: "Inactiva" },
] as const;
export const dieLabel = (v: string) => DIE_STATUSES.find((s) => s.value === v)?.label ?? v;

export const MATERIAL_KINDS = ["Cartulina", "Papel especial", "Cartón", "Plástico", "Otro"];
