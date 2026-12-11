/** Secreto de firma de sesiones (panel y clientes). En producción es obligatorio; se valida al firmar o verificar, no al compilar. */
export function authSecret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s && process.env.NODE_ENV === "production") throw new Error("AUTH_SECRET es obligatorio en producción");
  return new TextEncoder().encode(s ?? "dev-only-secret-change-me-please-32chars");
}
