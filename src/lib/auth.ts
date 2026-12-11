import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db } from "./db";

const COOKIE = "digibox_session";
const secret = () => new TextEncoder().encode(process.env.AUTH_SECRET ?? "dev-only-secret-change-me-please-32chars");

export type Session = { id: string; role: string; name: string; email: string };

export async function createSession(u: Session) {
  const token = await new SignJWT({ ...u })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function destroySession() {
  (await cookies()).delete(COOKIE);
}

export async function getSession(): Promise<Session | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (payload.aud) return null; // tokens con audiencia (p. ej. clientes) nunca abren el panel
    const user = await db.user.findUnique({ where: { id: String(payload.id) } });
    if (!user || !user.active) return null;
    // contraseña cambiada después de emitir este token (o token sin fecha de emisión)
    if (user.passwordChangedAt && (typeof payload.iat !== "number" || payload.iat < Math.floor(user.passwordChangedAt.getTime() / 1000))) return null;
    return { id: user.id, role: user.role, name: user.name, email: user.email };
  } catch {
    return null;
  }
}

/** Para páginas y acciones del panel. */
export async function requireUser(roles?: string[]): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/admin/login");
  if (roles && !roles.includes(s.role)) redirect("/admin");
  return s;
}
