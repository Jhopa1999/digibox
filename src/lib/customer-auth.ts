import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

/** Sesión de clientes: cookie, audiencia JWT y tabla distintas a las del panel (src/lib/auth.ts). */
export const CUSTOMER_COOKIE = "digibox_customer";
const AUD = "customer";
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET ?? "dev-only-secret-change-me-please-32chars");

export async function createCustomerSession(customerId: string) {
  const token = await new SignJWT({ cid: customerId })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(AUD)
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

/** Relee la BD en cada llamada: un cliente suspendido pierde acceso de inmediato. */
export async function getCustomer() {
  const token = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret(), { audience: AUD });
    if (typeof payload.cid !== "string") return null;
    return await db.customer.findUnique({ where: { id: payload.cid } });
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

/** Solo clientes APROBADOS pueden ver precios y comprar (etapas siguientes). */
export async function getApprovedCustomer(): Promise<CustomerRow | null> {
  const c = await getCustomer();
  return c && c.status === "APROBADO" ? c : null;
}
