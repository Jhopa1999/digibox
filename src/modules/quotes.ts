"use server";
import { z } from "zod";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { db } from "@/lib/db";
import { putFile } from "@/lib/media";
import { notifySales } from "@/lib/notify";
import { SITE } from "@/lib/site";
import { getCustomer } from "@/lib/customer-auth";

export type QuoteState = { ok: boolean; number?: number; error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const keep = (fd: FormData) => Object.fromEntries(["name", "company", "phone", "email", "comments"].map((k) => [k, String(fd.get(k) ?? "")]));

const itemSchema = z.object({
  productId: z.string().min(1, "Elige un producto"),
  materialId: z.string().optional().nullable(),
  quantity: z.coerce.number().int().positive("Cantidad inválida"),
  customSize: z.string().max(500).default(""),
});

const contactSchema = z.object({
  name: z.string().trim().min(2, "Escribe tu nombre").max(120),
  company: z.string().trim().max(160).default(""),
  phone: z.string().trim().min(7, "Teléfono inválido").max(30),
  email: z.string().trim().email("Correo inválido").max(160),
  comments: z.string().trim().max(3000).default(""),
});

const ALLOWED_EXT: Record<string, string> = {
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif",
  pdf: "application/pdf", ai: "application/octet-stream", eps: "application/octet-stream",
  dxf: "application/octet-stream", zip: "application/zip",
};
const MAX_FILES = 5;
const MAX_FILE = 10 * 1024 * 1024;

async function nextNumber() {
  const last = await db.quoteRequest.aggregate({ _max: { number: true } });
  return (last._max.number ?? 1000) + 1;
}

export async function submitQuote(_: QuoteState, fd: FormData): Promise<QuoteState> {
  if (fd.get("website")) return { ok: true, number: 0 }; // honeypot

  const contact = contactSchema.safeParse(Object.fromEntries(["name", "company", "phone", "email", "comments"].map((k) => [k, fd.get(k) ?? ""])));
  if (!contact.success) {
    const fieldErrors: Record<string, string> = {};
    contact.error.issues.forEach((i) => (fieldErrors[String(i.path[0])] = i.message));
    return { ok: false, values: keep(fd), error: "Revisa los datos de contacto.", fieldErrors };
  }

  let rawItems: unknown = [];
  try { rawItems = JSON.parse(String(fd.get("items") ?? "[]")); } catch { /* vacío */ }
  const parsed = z.array(itemSchema).min(1, "Agrega al menos un producto").max(10).safeParse(rawItems);
  if (!parsed.success) return { ok: false, values: keep(fd), error: parsed.error.issues[0]?.message ?? "Revisa los productos solicitados." };

  // Validar cantidades mínimas contra datos estructurados del producto
  const products = await db.product.findMany({
    where: { id: { in: parsed.data.map((i) => i.productId) }, active: true },
    include: { materials: true, dies: { include: { die: true } } },
  });
  const itemsData = [];
  for (const it of parsed.data) {
    const p = products.find((x) => x.id === it.productId);
    if (!p) return { ok: false, values: keep(fd), error: "Uno de los productos ya no está disponible." };
    const pm = it.materialId ? p.materials.find((m) => m.materialId === it.materialId) : null;
    if (it.materialId && !pm) return { ok: false, values: keep(fd), error: `El material elegido no es compatible con ${p.name}.` };
    const min = pm?.minQtyOverride ?? p.minOrderQty;
    if (it.quantity < min) return { ok: false, values: keep(fd), error: `${p.name}: la cantidad mínima de fabricación es ${min.toLocaleString("es-CO")} ${p.unit}.` };
    const existing = p.dies.find((d) => d.die.status === "EXISTENTE");
    itemsData.push({
      productId: p.id,
      productName: `${p.name} (${p.code})`,
      materialId: it.materialId || null,
      quantity: it.quantity,
      customSize: it.customSize,
      needsNewDie: false,
      dieId: existing ? existing.dieId : null,
    });
  }

  // Archivos
  const files = fd.getAll("files").filter((f): f is File => f instanceof File && f.size > 0).slice(0, MAX_FILES);
  const saved: { fileName: string; path: string; mime: string; size: number }[] = [];
  for (const f of files) {
    const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
    if (!ALLOWED_EXT[ext]) return { ok: false, values: keep(fd), error: `Tipo de archivo no permitido: ${f.name}` };
    if (f.size > MAX_FILE) return { ok: false, values: keep(fd), error: `${f.name} supera 10 MB.` };
    const rel = `${randomBytes(8).toString("hex")}.${ext}`;
    await putFile(path.posix.join("quotes", rel), Buffer.from(await f.arrayBuffer()));
    saved.push({ fileName: f.name.slice(0, 150), path: rel, mime: ALLOWED_EXT[ext], size: f.size });
  }

  const customer = await getCustomer(); // cliente con sesión: la cotización queda vinculada a su cuenta
  const number = await nextNumber();
  await db.quoteRequest.create({
    data: {
      number,
      customerId: customer?.id ?? null,
      ...contact.data,
      items: { create: itemsData },
      attachments: { create: saved },
      history: { create: { status: "NUEVA" } },
    },
  });
  await notifySales(`Nueva cotización #${number}`, `${contact.data.name} (${contact.data.company || "sin empresa"})\n${contact.data.phone} · ${contact.data.email}\n\n${itemsData.map((i) => `- ${i.productName}: ${i.quantity}`).join("\n")}\n\n${SITE.url}/admin/cotizaciones`);
  return { ok: true, number };
}

export async function submitContact(_: QuoteState, fd: FormData): Promise<QuoteState> {
  if (fd.get("website")) return { ok: true, number: 0 };
  const c = contactSchema.extend({ comments: z.string().trim().min(5, "Escribe tu mensaje").max(3000) }).safeParse(
    Object.fromEntries(["name", "company", "phone", "email", "comments"].map((k) => [k, fd.get(k) ?? ""])),
  );
  if (!c.success) {
    const fieldErrors: Record<string, string> = {};
    c.error.issues.forEach((i) => (fieldErrors[String(i.path[0])] = i.message));
    return { ok: false, values: keep(fd), error: "Revisa los datos.", fieldErrors };
  }
  const customer = await getCustomer();
  const number = await nextNumber();
  await db.quoteRequest.create({
    data: { number, customerId: customer?.id ?? null, ...c.data, comments: `[Consulta de contacto]\n${c.data.comments}`, history: { create: { status: "NUEVA" } } },
  });
  await notifySales(`Nueva consulta #${number}`, `${c.data.name} · ${c.data.phone} · ${c.data.email}\n\n${c.data.comments}`);
  return { ok: true, number };
}
