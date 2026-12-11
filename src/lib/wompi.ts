import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Wompi (Colombia). Módulo puro: sin alias "@/" ni acceso a la BD, para poder probarlo con tsx.
 * Documentación: https://docs.wompi.co/en/docs/colombia/widget-checkout-web/ y /eventos/.
 * Nunca registrar ni devolver al navegador las llaves privada, de eventos ni de integridad.
 */
export type PaymentStatus = "PENDING" | "APPROVED" | "DECLINED" | "VOIDED" | "ERROR";

const sha256 = (s: string) => createHash("sha256").update(s).digest("hex");

/** Firma de integridad del Web Checkout: SHA256(referencia + monto en centavos + moneda + secreto de integridad). */
export function integritySignature(reference: string, amountInCents: number, currency: string, secret: string): string {
  return sha256(`${reference}${amountInCents}${currency}${secret}`);
}

function getPath(obj: unknown, path: string): unknown {
  let cur: unknown = obj;
  for (const part of path.split(".")) {
    if (cur === null || typeof cur !== "object" || !Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = (cur as Record<string, unknown>)[part];
  }
  return cur;
}

type EventBody = { data?: unknown; timestamp?: unknown; signature?: { properties?: unknown; checksum?: unknown } };

/**
 * Checksum del evento: SHA256(valores de signature.properties tomados de body.data, en orden + timestamp + secreto de eventos).
 * Devuelve null si el cuerpo no trae propiedades, o falta alguna, o no hay timestamp (no se puede calcular).
 */
export function eventChecksum(body: unknown, secret: string): string | null {
  const b = body as EventBody | null;
  const props = b?.signature?.properties;
  if (!Array.isArray(props) || props.length === 0 || !props.every((p) => typeof p === "string")) return null;
  if (b?.timestamp === undefined || b.timestamp === null) return null;
  let acc = "";
  for (const p of props as string[]) {
    const v = getPath(b.data, p);
    if (v === undefined || v === null || typeof v === "object") return null;
    acc += String(v);
  }
  return sha256(`${acc}${b.timestamp}${secret}`);
}

function safeEqualHex(a: string, b: string): boolean {
  const x = Buffer.from(a.toLowerCase(), "utf8");
  const y = Buffer.from(b.toLowerCase(), "utf8");
  return x.length === y.length && timingSafeEqual(x, y);
}

/** Propiedades que el emisor debe firmar como mínimo (las que Wompi firma por defecto). Sin ellas el evento se rechaza. */
export const REQUIRED_EVENT_PROPERTIES = ["transaction.id", "transaction.status", "transaction.amount_in_cents"] as const;

/**
 * Verifica un evento. Exige que signature.properties incluya como mínimo id, estado y monto de la transacción,
 * que el checksum calculado coincida con body.signature.checksum y, si llega, con la cabecera X-Event-Checksum.
 * Comparación en tiempo constante.
 */
export function verifyEvent(body: unknown, headerChecksum: string | null | undefined, secret: string): boolean {
  if (!secret) return false;
  const props = (body as EventBody | null)?.signature?.properties;
  if (!Array.isArray(props) || !REQUIRED_EVENT_PROPERTIES.every((r) => props.includes(r))) return false;
  const expected = eventChecksum(body, secret);
  if (!expected) return false;
  const inBody = (body as EventBody).signature?.checksum;
  if (typeof inBody !== "string" || !safeEqualHex(expected, inBody)) return false;
  if (headerChecksum && !safeEqualHex(expected, headerChecksum)) return false;
  return true;
}

/** Estados de Wompi a estados internos. Cualquier valor desconocido se trata como ERROR. */
export function mapStatus(s: unknown): PaymentStatus {
  switch (s) {
    case "APPROVED": return "APPROVED";
    case "DECLINED": return "DECLINED";
    case "VOIDED": return "VOIDED";
    case "PENDING": return "PENDING";
    default: return "ERROR";
  }
}

export function wompiBase(env = process.env.WOMPI_ENV): string {
  return env === "production" ? "https://production.wompi.co/v1" : "https://sandbox.wompi.co/v1";
}

/**
 * URL base de la API de Wompi. SOLO PARA PRUEBAS: fuera de producción, WOMPI_TEST_API_BASE permite apuntar las consultas
 * de transacciones a una API simulada. Con WOMPI_ENV=production se ignora siempre.
 */
export function wompiApiBase(env: NodeJS.ProcessEnv = process.env): string {
  const override = env.WOMPI_TEST_API_BASE?.trim();
  if (override && env.WOMPI_ENV !== "production") return override.replace(/\/$/, "");
  return wompiBase(env.WOMPI_ENV);
}

export const WOMPI_CHECKOUT_URL = "https://checkout.wompi.co/p/";

export type WompiConfig = { publicKey: string; privateKey: string; eventsSecret: string; integritySecret: string; base: string };

/** Lee las variables de entorno. Lanza un error claro (sin valores) si falta alguna. */
export function wompiConfig(env: NodeJS.ProcessEnv = process.env): WompiConfig {
  const names = ["WOMPI_PUBLIC_KEY", "WOMPI_PRIVATE_KEY", "WOMPI_EVENTS_SECRET", "WOMPI_INTEGRITY_SECRET"] as const;
  const missing = names.filter((n) => !env[n]?.trim());
  if (missing.length) throw new Error(`Falta configurar Wompi: ${missing.join(", ")}`);
  return {
    publicKey: env.WOMPI_PUBLIC_KEY!.trim(),
    privateKey: env.WOMPI_PRIVATE_KEY!.trim(),
    eventsSecret: env.WOMPI_EVENTS_SECRET!.trim(),
    integritySecret: env.WOMPI_INTEGRITY_SECRET!.trim(),
    base: wompiApiBase(env),
  };
}
