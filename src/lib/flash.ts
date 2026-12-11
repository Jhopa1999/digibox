import "server-only";
import { cookies } from "next/headers";

/** Aviso de un solo uso entre una acción y la página siguiente. Va en una cookie httpOnly para que la URL quede limpia. */
export const FLASH_COOKIE = "digibox_flash";
export type Flash = { kind: "ok" | "error"; text: string; href?: string; linkLabel?: string };

export async function setFlash(f: Flash) {
  const value = Buffer.from(JSON.stringify(f), "utf8").toString("base64url");
  (await cookies()).set(FLASH_COOKIE, value, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 60, secure: process.env.NODE_ENV === "production" });
}

/** Lee el aviso. La cookie se borra desde el cliente (DELETE /api/flash) porque un componente de servidor no puede borrarla. */
export async function readFlash(): Promise<Flash | null> {
  const raw = (await cookies()).get(FLASH_COOKIE)?.value;
  if (!raw) return null;
  try {
    const f = JSON.parse(Buffer.from(raw, "base64url").toString("utf8")) as Flash;
    if ((f.kind !== "ok" && f.kind !== "error") || typeof f.text !== "string") return null;
    const safeHref = typeof f.href === "string" && /^\/(?!\/)/.test(f.href) ? f.href : undefined;
    return { kind: f.kind, text: f.text.slice(0, 400), href: safeHref, linkLabel: safeHref ? String(f.linkLabel ?? "").slice(0, 60) : undefined };
  } catch {
    return null;
  }
}
