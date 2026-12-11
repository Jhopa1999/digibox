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
  { value: "NUEVA", label: "Nueva", tone: "bg-mint text-jade-dark" },
  { value: "EN_REVISION", label: "En revisión", tone: "bg-warning-bg text-warning" },
  { value: "COTIZADA", label: "Cotizada", tone: "bg-mint text-jade-dark" },
  { value: "EN_NEGOCIACION", label: "En negociación", tone: "bg-ai-bg text-ai" },
  { value: "APROBADA", label: "Aprobada", tone: "bg-success-bg text-success" },
  { value: "RECHAZADA", label: "Rechazada", tone: "bg-paper text-muted ring-1 ring-line" },
] as const;
export const statusMeta = (v: string) => QUOTE_STATUSES.find((s) => s.value === v) ?? QUOTE_STATUSES[0];

export const DIE_STATUSES = [
  { value: "EXISTENTE", label: "Existente" },
  { value: "POR_FABRICAR", label: "Por fabricar" },
  { value: "INACTIVA", label: "Inactiva" },
] as const;
export const dieLabel = (v: string) => DIE_STATUSES.find((s) => s.value === v)?.label ?? v;

export const MATERIAL_KINDS = ["Cartulina", "Papel especial", "Cartón", "Plástico", "Otro"];

export const CUSTOMER_STATUSES = [
  { value: "PENDIENTE", label: "Pendiente", tone: "bg-warning-bg text-warning" },
  { value: "APROBADO", label: "Aprobado", tone: "bg-success-bg text-success" },
  { value: "RECHAZADO", label: "Rechazado", tone: "bg-danger-bg text-danger" },
  { value: "SUSPENDIDO", label: "Suspendido", tone: "bg-paper text-muted ring-1 ring-line" },
] as const;
export const customerStatusMeta = (v: string) => CUSTOMER_STATUSES.find((s) => s.value === v) ?? CUSTOMER_STATUSES[0];
