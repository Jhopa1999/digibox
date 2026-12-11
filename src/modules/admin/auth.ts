"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, destroySession, requireUser } from "@/lib/auth";

const attempts = new Map<string, { n: number; t: number }>();

export async function login(_: { error?: string; email?: string }, fd: FormData): Promise<{ error?: string; email?: string }> {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  const a = attempts.get(email);
  if (a && a.n >= 5 && Date.now() - a.t < 15 * 60_000) return { email, error: "Demasiados intentos. Espera 15 minutos." };
  const user = await db.user.findUnique({ where: { email } });
  const ok = user?.active && (await bcrypt.compare(password, user.passwordHash));
  if (!user || !ok) {
    attempts.set(email, { n: (a && Date.now() - a.t < 15 * 60_000 ? a.n : 0) + 1, t: Date.now() });
    return { email, error: "Correo o contraseña incorrectos." };
  }
  attempts.delete(email);
  await createSession({ id: user.id, role: user.role, name: user.name, email: user.email });
  redirect("/admin");
}

export async function logout() {
  await destroySession();
  redirect("/admin/login");
}

const pwAttempts = new Map<string, { n: number; t: number }>();

export async function changePassword(_: { error?: string; ok?: boolean }, fd: FormData): Promise<{ error?: string; ok?: boolean }> {
  const s = await requireUser();
  const current = String(fd.get("current") ?? "");
  const next = String(fd.get("next") ?? "");
  const confirm = String(fd.get("confirm") ?? "");
  const a = pwAttempts.get(s.id);
  const fresh = a && Date.now() - a.t < 15 * 60_000;
  if (fresh && a.n >= 5) return { error: "Demasiados intentos. Espera 15 minutos." };
  const user = await db.user.findUnique({ where: { id: s.id } });
  if (!user || !(await bcrypt.compare(current, user.passwordHash))) {
    pwAttempts.set(s.id, { n: (fresh ? a.n : 0) + 1, t: Date.now() });
    return { error: "La contraseña actual no es correcta." };
  }
  if (next.length < 10) return { error: "La nueva contraseña debe tener al menos 10 caracteres." };
  if (next === current) return { error: "La nueva contraseña debe ser distinta de la actual." };
  if (next !== confirm) return { error: "La confirmación no coincide con la nueva contraseña." };
  pwAttempts.delete(s.id);
  await db.user.update({ where: { id: s.id }, data: { passwordHash: await bcrypt.hash(next, 10), passwordChangedAt: new Date() } });
  await createSession({ id: user.id, role: user.role, name: user.name, email: user.email }); // sesión actual sigue; las demás se invalidan
  return { ok: true };
}
