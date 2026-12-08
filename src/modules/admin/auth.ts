"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { createSession, destroySession } from "@/lib/auth";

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
