"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { notifyCustomer } from "@/lib/notify";
import { setSetting } from "@/lib/settings";
import { SITE } from "@/lib/site";

const NEXT: Record<string, string> = { aprobar: "APROBADO", rechazar: "RECHAZADO", suspender: "SUSPENDIDO" };

/** ADMIN y COMERCIAL pueden aprobar, rechazar o suspender. */
export async function setCustomerStatus(id: string, fd: FormData) {
  const u = await requireUser(["ADMIN", "COMERCIAL"]);
  const status = NEXT[String(fd.get("accion"))];
  if (!status) return;
  const note = String(fd.get("note") ?? "").trim().slice(0, 500);
  const c = await db.customer.findUnique({ where: { id } });
  if (!c || c.status === status) return;
  await db.customer.update({
    where: { id },
    data: { status, statusNote: note, ...(status === "APROBADO" ? { approvedAt: new Date(), approvedById: u.id } : {}) },
  });
  if (status === "APROBADO") {
    await notifyCustomer(c.email, "Tu cuenta DIGIBOX fue aprobada", `Hola ${c.contactName},\n\nTu cuenta de ${c.companyName} ya está aprobada. Ingresa para ver precios y completar tus datos:\n${SITE.url}/cuenta`);
  }
  revalidatePath(`/admin/clientes/${id}`);
  revalidatePath("/admin/clientes");
  revalidatePath("/admin");
}

/** Valor de envío fijo en COP (IVA incluido). Solo ADMIN. */
export async function saveSettings(_: { ok?: boolean; error?: string }, fd: FormData) {
  await requireUser(["ADMIN"]);
  const raw = String(fd.get("shippingFlatCop") ?? "").replace(/[.\s$]/g, "");
  if (!/^\d{1,9}$/.test(raw)) return { ok: false, error: "Escribe un valor entero en pesos, por ejemplo 15000. Usa 0 si aún no está definido." };
  await setSetting("shippingFlatCop", String(parseInt(raw, 10)));
  revalidatePath("/admin/ajustes");
  return { ok: true };
}
