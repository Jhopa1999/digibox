import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";
import { authSecret } from "./secret";

/** Sesión de clientes: cookie, audiencia JWT y tabla distintas a las del panel (src/lib/auth.ts). */
export const CUSTOMER_COOKIE = "digibox_customer";
const AUD = "customer";
const secret = authSecret;

export async function createCustomerSession(customerId: string) {
  const token = await new SignJWT({ cid: customerId })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUD)
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  (await cookies()).set(CUSTOMER_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroyCustomerSession() {
  (await cookies()).delete(CUSTOMER_COOKIE);
}

/**
 * Relee la BD en cada llamada. Devuelve null (sin sesión) si el cliente está SUSPENDIDO o si cambió la contraseña
 * después de emitir el token (o el token no trae fecha de emisión).
 */
export async function getCustomer() {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: AUD });
    if (typeof payload.cid !== "string") return null;
    const c = await db.customer.findUnique({ where: { id: payload.cid } });
    if (!c || c.status === "SUSPENDIDO") return null;
    if (c.passwordChangedAt && (typeof payload.iat !== "number" || payload.iat < Math.floor(c.passwordChangedAt.getTime() / 1000))) return null;
    return c;
  } catch {
    return null;
  }
}

export type CustomerRow = NonNullable<Awaited<ReturnType<typeof getCustomer>>>;

/** Para páginas y acciones de /cuenta. */
export async function requireCustomer(): Promise<CustomerRow> {
  const c = await getCustomer();
  if (!c) redirect("/cuenta/ingresar");
  return c;
}

/** Para acciones que escriben datos: un cliente RECHAZADO conserva solo lectura. */
export async function requireWritableCustomer(): Promise<CustomerRow> {
  const c = await requireCustomer();
  if (c.status === "RECHAZADO") redirect("/cuenta");
  return c;
}

/** Solo clientes APROBADOS pueden ver precios y comprar (etapas siguientes). */
export async function getApprovedCustomer(): Promise<CustomerRow | null> {
  const c = await getCustomer();
  return c && c.status === "APROBADO" ? c : null;
}
