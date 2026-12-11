"use server";
import bcrypt from "bcryptjs";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { createCustomerSession, destroyCustomerSession, requireCustomer } from "@/lib/customer-auth";
import { notifySales } from "@/lib/notify";
import { parseNit } from "@/lib/nit";
import { SITE } from "@/lib/site";

export type CState = { ok?: boolean; error?: string; fieldErrors?: Record<string, string>; values?: Record<string, string> };

const str = (fd: FormData, k: string) => String(fd.get(k) ?? "");
const values = (fd: FormData, keys: string[]) => Object.fromEntries(keys.map((k) => [k, str(fd, k)]));
function fail(error: string, fd: FormData, keys: string[], issues?: z.ZodError): CState {
  const fieldErrors: Record<string, string> = {};
  issues?.issues.forEach((i) => { const k = String(i.path[0]); if (!fieldErrors[k]) fieldErrors[k] = i.message; });
  return { ok: false, error, fieldErrors, values: values(fd, keys.filter((k) => !/password/i.test(k))) };
}

// Límite de intentos en memoria (igual que el panel). Cubre el ingreso y el cambio de contraseña.
const attempts = new Map<string, { n: number; t: number }>();
const WINDOW = 15 * 60_000;
const blocked = (k: string) => { const a = attempts.get(k); return !!a && a.n >= 5 && Date.now() - a.t < WINDOW; };
const strike = (k: string) => { const a = attempts.get(k); attempts.set(k, { n: (a && Date.now() - a.t < WINDOW ? a.n : 0) + 1, t: Date.now() }); };

const DUMMY_HASH = bcrypt.hashSync("no-existe", 10);
const passwordRule = z.string().min(10, "Mínimo 10 caracteres").max(100);
const phoneRule = z.string().trim().min(7, "Teléfono inválido").max(30);
const nitRule = z.string().transform((v, ctx) => {
  const n = parseNit(v);
  if (!n) { ctx.addIssue({ code: "custom", message: "NIT inválido. Escríbelo sin puntos; si incluyes el dígito de verificación, debe ser correcto (900123456-8)." }); return z.NEVER; }
  return n;
});

// ───────── Registro e ingreso ─────────
const REG = ["email", "password", "companyName", "tradeName", "nit", "contactName", "phone", "terms"];
const registerSchema = z.object({
  email: z.string().trim().toLowerCase().email("Correo inválido").max(160),
  password: passwordRule,
  companyName: z.string().trim().min(2, "Escribe la razón social").max(160),
  tradeName: z.string().trim().max(160).default(""),
  nit: nitRule,
  contactName: z.string().trim().min(2, "Escribe el nombre de contacto").max(120),
  phone: phoneRule,
  terms: z.literal("on", { error: "Debes aceptar el tratamiento de datos para registrarte" }),
});

export async function registerCustomer(_: CState, fd: FormData): Promise<CState> {
  if (fd.get("website")) return { ok: true }; // honeypot
  const p = registerSchema.safeParse(Object.fromEntries(REG.map((k) => [k, fd.get(k) ?? ""])));
  if (!p.success) return fail("Revisa los datos del formulario.", fd, REG, p.error);
  const d = p.data;
  const dup = await db.customer.findFirst({ where: { OR: [{ email: d.email }, { nit: d.nit }] }, select: { id: true } });
  if (!dup) {
    try {
      const c = await db.customer.create({
        data: {
          email: d.email, passwordHash: await bcrypt.hash(d.password, 10), companyName: d.companyName, tradeName: d.tradeName, nit: d.nit,
          contactName: d.contactName, phone: d.phone, termsAcceptedAt: new Date(),
          billingName: d.companyName, billingNit: d.nit,
        },
      });
      await notifySales(`Nuevo cliente por aprobar: ${d.companyName}`, `${d.contactName} · ${d.phone} · ${d.email}\nNIT ${d.nit}\n\n${SITE.url}/admin/clientes/${c.id}`);
    } catch (e) {
      console.error("registerCustomer", e); // carrera por duplicado: misma respuesta genérica
    }
  }
  // Misma respuesta exista o no la cuenta, para no revelar qué correos o NIT están registrados.
  return { ok: true };
}

export async function loginCustomer(_: CState, fd: FormData): Promise<CState> {
  const email = str(fd, "email").trim().toLowerCase();
  const password = str(fd, "password");
  if (blocked(email)) return { ok: false, values: { email }, error: "Demasiados intentos. Espera 15 minutos." };
  const c = await db.customer.findUnique({ where: { email } });
  const ok = await bcrypt.compare(password, c?.passwordHash ?? DUMMY_HASH); // compara siempre, para no filtrar por tiempo
  if (!c) { strike(email); return { ok: false, values: { email }, error: "Correo o contraseña incorrectos." }; }
  if (!ok) {
    strike(email);
    return { ok: false, values: { email }, error: "Correo o contraseña incorrectos." };
  }
  if (c.status === "SUSPENDIDO") return { ok: false, values: { email }, error: "Tu cuenta está suspendida. Escríbenos desde la página de contacto." };
  attempts.delete(email);
  await db.customer.update({ where: { id: c.id }, data: { lastLoginAt: new Date() } });
  await createCustomerSession(c.id);
  redirect("/cuenta");
}

export async function logoutCustomer() {
  await destroyCustomerSession();
  redirect("/cuenta/ingresar");
}

// ───────── Perfil, facturación, contraseña ─────────
const PROF = ["companyName", "tradeName", "contactName", "phone"];
export async function updateProfile(_: CState, fd: FormData): Promise<CState> {
  const c = await requireCustomer();
  const p = z.object({
    companyName: z.string().trim().min(2, "Escribe la razón social").max(160),
    tradeName: z.string().trim().max(160).default(""),
    contactName: z.string().trim().min(2, "Escribe el nombre de contacto").max(120),
    phone: phoneRule,
  }).safeParse(values(fd, PROF));
  if (!p.success) return fail("Revisa los datos.", fd, PROF, p.error);
  await db.customer.update({ where: { id: c.id }, data: p.data });
  revalidatePath("/cuenta");
  return { ok: true };
}

const BILL = ["billingName", "billingNit", "billingDv", "billingEmail", "billingAddress", "billingCity", "billingDept", "taxResponsibility"];
export async function updateBilling(_: CState, fd: FormData): Promise<CState> {
  const c = await requireCustomer();
  const p = z.object({
    billingName: z.string().trim().min(2, "Escribe la razón social de facturación").max(160),
    billingNit: nitRule,
    billingDv: z.string().trim().regex(/^\d?$/, "Un solo dígito").default(""),
    billingEmail: z.string().trim().toLowerCase().email("Correo inválido").max(160),
    billingAddress: z.string().trim().min(5, "Escribe la dirección fiscal").max(200),
    billingCity: z.string().trim().min(2, "Escribe la ciudad").max(80),
    billingDept: z.string().trim().min(2, "Escribe el departamento").max(80),
    taxResponsibility: z.string().trim().max(120).default(""),
  }).safeParse(values(fd, BILL));
  if (!p.success) return fail("Revisa los datos.", fd, BILL, p.error);
  await db.customer.update({ where: { id: c.id }, data: p.data });
  revalidatePath("/cuenta");
  return { ok: true };
}

export async function changeCustomerPassword(_: CState, fd: FormData): Promise<CState> {
  const c = await requireCustomer();
  const key = `pw:${c.id}`;
  if (blocked(key)) return { ok: false, error: "Demasiados intentos. Espera 15 minutos." };
  const next = passwordRule.safeParse(str(fd, "newPassword"));
  if (!next.success) return { ok: false, error: "Revisa los datos.", fieldErrors: { newPassword: next.error.issues[0].message } };
  if (str(fd, "newPassword") !== str(fd, "confirmPassword")) return { ok: false, error: "Revisa los datos.", fieldErrors: { confirmPassword: "No coincide con la nueva contraseña" } };
  if (!(await bcrypt.compare(str(fd, "currentPassword"), c.passwordHash))) {
    strike(key);
    return { ok: false, error: "Revisa los datos.", fieldErrors: { currentPassword: "La contraseña actual es incorrecta" } };
  }
  attempts.delete(key);
  await db.customer.update({ where: { id: c.id }, data: { passwordHash: await bcrypt.hash(next.data, 10) } });
  return { ok: true };
}

// ───────── Direcciones (siempre acotadas al cliente de la sesión) ─────────
const ADDR = ["id", "label", "contactName", "phone", "department", "city", "line1", "line2", "notes", "isDefault"];
export async function saveAddress(_: CState, fd: FormData): Promise<CState> {
  const c = await requireCustomer();
  const p = z.object({
    label: z.string().trim().min(2, "Ponle un nombre a la dirección").max(60),
    contactName: z.string().trim().min(2, "Escribe quién recibe").max(120),
    phone: phoneRule,
    department: z.string().trim().min(2, "Escribe el departamento").max(80),
    city: z.string().trim().min(2, "Escribe la ciudad").max(80),
    line1: z.string().trim().min(5, "Escribe la dirección").max(200),
    line2: z.string().trim().max(200).default(""),
    notes: z.string().trim().max(500).default(""),
  }).safeParse(values(fd, ADDR));
  if (!p.success) return fail("Revisa los datos.", fd, ADDR, p.error);
  const id = str(fd, "id");
  const makeDefault = fd.get("isDefault") === "on";
  if (id) {
    const r = await db.address.updateMany({ where: { id, customerId: c.id }, data: p.data });
    if (r.count === 0) return { ok: false, error: "No encontramos esa dirección." };
  }
  const total = await db.address.count({ where: { customerId: c.id } });
  if (!id && total >= 20) return { ok: false, error: "Alcanzaste el máximo de 20 direcciones." };
  const saved = id ? { id } : await db.address.create({ data: { ...p.data, customerId: c.id, isDefault: total === 0 } });
  if (makeDefault) await setDefault(c.id, saved.id);
  revalidatePath("/cuenta/direcciones");
  return { ok: true };
}

async function setDefault(customerId: string, id: string) {
  await db.$transaction([
    db.address.updateMany({ where: { customerId }, data: { isDefault: false } }),
    db.address.updateMany({ where: { id, customerId }, data: { isDefault: true } }),
  ]);
}

export async function makeDefaultAddress(fd: FormData) {
  const c = await requireCustomer();
  await setDefault(c.id, str(fd, "id"));
  revalidatePath("/cuenta/direcciones");
}

export async function deleteAddress(fd: FormData) {
  const c = await requireCustomer();
  const id = str(fd, "id");
  const a = await db.address.findFirst({ where: { id, customerId: c.id } });
  if (!a) return;
  await db.address.delete({ where: { id } });
  if (a.isDefault) {
    const first = await db.address.findFirst({ where: { customerId: c.id }, orderBy: { createdAt: "asc" } });
    if (first) await setDefault(c.id, first.id);
  }
  revalidatePath("/cuenta/direcciones");
}
