// Pruebas de clientes (Fase 2). Requiere servidor en BASE (por defecto http://localhost:3000), la BD con seed y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules node scripts/tests/clientes.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const BASE = process.env.BASE ?? "http://localhost:3000";
const db = new PrismaClient();
const run = Date.now().toString().slice(-7);
const A = { email: `a${run}@prueba.example`, pass: "ClavePrueba2026!", nit: `90${run}`.slice(0, 9), company: "Empresa A SAS" };
const B = { email: `b${run}@prueba.example`, pass: "ClavePrueba2026!", nit: `91${run}`.slice(0, 9), company: "Empresa B SAS" };
const ok = (m) => console.log("OK", m);

const browser = await chromium.launch();
const ctx = async () => (await browser.newContext()).newPage();

async function register(pg, c) {
  await pg.goto(`${BASE}/cuenta/registro`);
  await pg.getByLabel("Razón social *").fill(c.company);
  await pg.getByLabel("NIT *").fill(c.nit);
  await pg.getByLabel("Nombre de contacto *").fill("Contacto Prueba");
  await pg.getByLabel(/Teléfono/).fill("3001234567");
  await pg.getByLabel("Correo electrónico *").fill(c.email);
  await pg.getByLabel("Contraseña *").fill(c.pass);
  await pg.getByLabel(/Autorizo el tratamiento/).check();
  await pg.getByRole("button", { name: "Solicitar registro" }).click();
  await pg.getByText("Recibimos tu solicitud de registro").waitFor({ timeout: 10000 });
}
async function login(pg, email, pass) {
  await pg.goto(`${BASE}/cuenta/ingresar`);
  await pg.getByLabel("Correo electrónico *").fill(email);
  await pg.getByLabel("Contraseña *").fill(pass);
  await pg.getByRole("button", { name: "Ingresar" }).click();
}

try {
  // 1. Registro crea cliente PENDIENTE y notifica
  const a = await ctx();
  await register(a, A);
  const rowA = await db.customer.findUnique({ where: { email: A.email } });
  assert.equal(rowA.status, "PENDIENTE"); assert.equal(rowA.nit, A.nit); assert.ok(rowA.termsAcceptedAt);
  assert.notEqual(rowA.passwordHash, A.pass);
  ok("registro crea cliente PENDIENTE");

  // 2. Correo duplicado: misma respuesta y sin segunda cuenta
  const dup = await ctx();
  await register(dup, { ...A, nit: B.nit });
  assert.equal(await db.customer.count({ where: { email: A.email } }), 1);
  assert.equal(await db.customer.count({ where: { nit: B.nit } }), 0);
  ok("correo duplicado no revela existencia ni crea cuenta");

  // 3. Login y banner de revision; no hay acceso a precios
  await login(a, A.email, A.pass);
  await a.waitForURL(`${BASE}/cuenta`);
  await a.getByText("Tu cuenta está en revisión").waitFor();
  assert.notEqual((await db.customer.findUnique({ where: { email: A.email } })).status, "APROBADO"); // getApprovedCustomer() devuelve null
  ok("cliente PENDIENTE ve banner de revision y no cuenta como aprobado");

  // 4. Cookie de cliente no abre el panel
  const cookies = await a.context().cookies();
  const cust = cookies.find((c) => c.name === "digibox_customer");
  assert.ok(cust, "cookie digibox_customer");
  assert.ok(!cookies.some((c) => c.name === "digibox_session"));
  await a.goto(`${BASE}/admin`);
  assert.match(a.url(), /\/admin\/login/);
  // ni siquiera copiada a la cookie del panel
  await a.context().addCookies([{ name: "digibox_session", value: cust.value, url: BASE }]);
  await a.goto(`${BASE}/admin`);
  assert.match(a.url(), /\/admin\/login/);
  ok("cookie digibox_customer no da acceso a /admin");

  // 5. Cookie del panel no abre /cuenta
  const adm = await ctx();
  await adm.goto(`${BASE}/admin/login`);
  await adm.getByLabel(/Correo/).fill("admin@digibox.co");
  await adm.getByLabel(/Contraseña/).fill("Digibox2026!");
  await adm.getByRole("button", { name: /Entrar|Ingresar/ }).click();
  await adm.waitForURL(`${BASE}/admin`);
  const staff = (await adm.context().cookies()).find((c) => c.name === "digibox_session");
  assert.ok(staff);
  const x = await ctx();
  await x.context().addCookies([{ name: "digibox_session", value: staff.value, url: BASE }, { name: "digibox_customer", value: staff.value, url: BASE }]);
  await x.goto(`${BASE}/cuenta`);
  assert.match(x.url(), /\/cuenta\/ingresar/);
  ok("cookie digibox_session no da acceso a /cuenta (ni copiada como digibox_customer)");

  // 6. Panel: aprobar y el cliente ve el cambio
  await adm.goto(`${BASE}/admin/clientes?estado=PENDIENTE&q=${encodeURIComponent(A.nit)}`);
  await adm.getByRole("link", { name: new RegExp(A.company) }).click();
  await adm.getByLabel(/Nota/).fill("Verificado en RUES");
  await adm.getByRole("button", { name: "Aprobar" }).click();
  await adm.getByText("Aprobado", { exact: true }).first().waitFor();
  const appr = await db.customer.findUnique({ where: { email: A.email } });
  assert.equal(appr.status, "APROBADO"); assert.ok(appr.approvedAt); assert.ok(appr.approvedById);
  await a.goto(`${BASE}/cuenta`);
  await a.getByText("Tu cuenta está aprobada").waitFor();
  ok("admin aprueba y el cliente ve el nuevo estado");

  // 7. Perfil, facturacion y direccion
  await a.goto(`${BASE}/cuenta/facturacion`);
  await a.getByLabel("Razón social de facturación *").fill(A.company);
  await a.getByLabel("NIT *").fill(A.nit);
  await a.getByLabel("Correo para facturación electrónica *").fill("fact@prueba.example");
  await a.getByLabel("Dirección fiscal *").fill("Calle 1 # 2-3");
  await a.getByLabel("Ciudad *").fill("Bogotá");
  await a.getByLabel("Departamento *").fill("Cundinamarca");
  await a.getByRole("button", { name: "Guardar facturación" }).click();
  await a.getByText("Datos de facturación guardados.").waitFor();
  assert.equal((await db.customer.findUnique({ where: { email: A.email } })).billingCity, "Bogotá");
  await a.goto(`${BASE}/cuenta/direcciones`);
  const addr = async (pg, label) => {
    await pg.getByLabel("Nombre de la dirección *").last().fill(label);
    await pg.getByLabel("Quién recibe *").last().fill("Recibe Uno");
    await pg.getByLabel("Teléfono *").last().fill("3000000000");
    await pg.getByLabel("Departamento *").last().fill("Antioquia");
    await pg.getByLabel("Ciudad *").last().fill("Medellín");
    await pg.getByLabel("Dirección *", { exact: true }).last().fill("Carrera 1 # 2-3");
    await pg.getByRole("button", { name: "Agregar dirección" }).click();
    await pg.getByText("Dirección guardada.").waitFor();
  };
  await addr(a, "Bodega A");
  const aAddr = await db.address.findFirst({ where: { customerId: appr.id } });
  assert.equal(aAddr.label, "Bodega A"); assert.equal(aAddr.isDefault, true);
  ok("perfil/facturacion/direcciones se guardan");

  // 8. IDOR: B no puede editar ni borrar la direccion de A
  const b = await ctx();
  await register(b, B);
  await login(b, B.email, B.pass);
  await b.waitForURL(`${BASE}/cuenta`);
  await b.goto(`${BASE}/cuenta/direcciones`);
  await b.getByLabel("Nombre de la dirección *").fill("Mia B");
  await b.getByLabel("Quién recibe *").fill("Recibe B");
  await b.getByLabel("Teléfono *").fill("3000000001");
  await b.getByLabel("Departamento *").fill("Valle");
  await b.getByLabel("Ciudad *").fill("Cali");
  await b.getByLabel("Dirección *", { exact: true }).fill("Avenida 5 # 6-7");
  // inyecta el id de la direccion de A en el formulario de B
  await b.evaluate((id) => { const i = document.createElement("input"); i.type = "hidden"; i.name = "id"; i.value = id; document.querySelector('form[novalidate]').appendChild(i); }, aAddr.id);
  await b.getByRole("button", { name: "Agregar dirección" }).click();
  await b.getByText("No encontramos esa dirección.").waitFor({ timeout: 8000 }).catch(async (e) => { console.log((await b.locator("main").innerText()).slice(0, 1500)); throw e; });
  assert.equal((await db.address.findUnique({ where: { id: aAddr.id } })).label, "Bodega A");
  // borrado: B crea una direccion propia y cambia el id del formulario de eliminar
  await b.goto(`${BASE}/cuenta/direcciones`);
  await b.getByLabel("Nombre de la dirección *").fill("Mia B");
  await b.getByLabel("Quién recibe *").fill("Recibe B");
  await b.getByLabel("Teléfono *").fill("3000000001");
  await b.getByLabel("Departamento *").fill("Valle");
  await b.getByLabel("Ciudad *").fill("Cali");
  await b.getByLabel("Dirección *", { exact: true }).fill("Avenida 5 # 6-7");
  await b.getByRole("button", { name: "Agregar dirección" }).click();
  await b.getByText("Dirección guardada.").waitFor();
  await b.reload();
  await b.locator("summary").first().click();
  await b.evaluate((id) => { [...document.querySelectorAll("form")].find((f) => f.textContent.includes("Eliminar")).querySelector('input[name="id"]').value = id; }, aAddr.id);
  await b.getByRole("button", { name: "Eliminar" }).click();
  await b.waitForLoadState("networkidle");
  assert.ok(await db.address.findUnique({ where: { id: aAddr.id } }), "la direccion de A sigue existiendo");
  ok("IDOR: direccion de otro cliente no editable ni eliminable");

  // 9. Contrasena actual incorrecta
  await a.goto(`${BASE}/cuenta/seguridad`);
  await a.getByLabel("Contraseña actual *").fill("incorrecta-123");
  await a.getByLabel("Contraseña nueva *", { exact: true }).fill("OtraClave2026!!");
  await a.getByLabel("Confirma la contraseña nueva *").fill("OtraClave2026!!");
  await a.getByRole("button", { name: "Cambiar contraseña" }).click();
  await a.getByText("La contraseña actual es incorrecta").waitFor();
  const still = await db.customer.findUnique({ where: { email: A.email } });
  assert.equal(still.passwordHash, appr.passwordHash);
  ok("contrasena actual incorrecta rechazada");

  // 10. Rate limit de ingreso
  const r = await ctx();
  for (let i = 0; i < 5; i++) {
    await login(r, A.email.replace("a", "z"), "mala-clave-1");
    await r.getByText("Correo o contraseña incorrectos.").waitFor();
  }
  await login(r, A.email.replace("a", "z"), "mala-clave-1");
  await r.getByText("Demasiados intentos").waitFor();
  ok("rate limit tras 5 intentos");

  // 10b. Cambiar la contraseña revoca las demás sesiones del cliente (y conserva la actual)
  const a2 = await ctx();
  await login(a2, A.email, A.pass);
  await a2.waitForURL(`${BASE}/cuenta`);
  const NEWPASS = "OtraClave2026!!";
  await a2.waitForTimeout(1100); // iat tiene resolución de segundos: el cambio debe ser posterior al ingreso de a2
  await a.goto(`${BASE}/cuenta/seguridad`);
  await a.getByLabel("Contraseña actual *").fill(A.pass);
  await a.getByLabel("Contraseña nueva *", { exact: true }).fill(NEWPASS);
  await a.getByLabel("Confirma la contraseña nueva *").fill(NEWPASS);
  await a.getByRole("button", { name: "Cambiar contraseña" }).click();
  await a.waitForFunction(() => !document.querySelector("button[disabled]"));
  assert.ok((await db.customer.findUnique({ where: { email: A.email } })).passwordChangedAt, "passwordChangedAt");
  await a2.goto(`${BASE}/cuenta`);
  assert.match(a2.url(), /\/cuenta\/ingresar/);
  await a.goto(`${BASE}/cuenta`);
  assert.equal(a.url(), `${BASE}/cuenta`);
  // token viejo sin iat nunca vale tras un cambio de contraseña
  ok("cambio de contraseña revoca otras sesiones y mantiene la actual");

  // 11. Suspendido con sesión activa pierde el acceso al instante
  await db.customer.update({ where: { email: A.email }, data: { status: "SUSPENDIDO" } });
  await a.goto(`${BASE}/cuenta`);
  assert.match(a.url(), /\/cuenta\/ingresar/);
  await a.goto(`${BASE}/cuenta/direcciones`);
  assert.match(a.url(), /\/cuenta\/ingresar/);
  await login(a2, A.email, NEWPASS);
  await a2.getByText("Tu cuenta está suspendida").waitFor();
  ok("suspendido con sesion activa pierde acceso a /cuenta y no puede reingresar");

  // 12. Ajuste de envio fijo desde el panel (getShippingFlat lee la clave shippingFlatCop)
  await adm.goto(`${BASE}/admin/ajustes`);
  await adm.getByLabel(/Valor de envío fijo/).fill("15000");
  await adm.getByRole("button", { name: "Guardar" }).click();
  await adm.getByText("Ajustes guardados.").waitFor();
  assert.equal((await db.setting.findUnique({ where: { key: "shippingFlatCop" } })).value, "15000");
  await adm.getByLabel(/Valor de envío fijo/).fill("abc");
  await adm.getByRole("button", { name: "Guardar" }).click();
  await adm.getByRole("alert").waitFor();
  await db.setting.update({ where: { key: "shippingFlatCop" }, data: { value: "0" } });
  ok("envio fijo se guarda y valida");

  // 13. Límite de registro por IP (10 por hora; ya se usaron 3 arriba)
  for (let i = 0; i < 7; i++) {
    await register(await ctx(), { email: `rl${i}${run}@prueba.example`, pass: "ClavePrueba2026!", nit: `7${i}${run}`.slice(0, 9), company: "Limite SAS" });
  }
  const lim = await ctx();
  await lim.goto(`${BASE}/cuenta/registro`);
  await lim.getByLabel("Razón social *").fill("Limite SAS");
  await lim.getByLabel("NIT *").fill(`79${run}`.slice(0, 9));
  await lim.getByLabel("Nombre de contacto *").fill("Contacto");
  await lim.getByLabel(/Teléfono/).fill("3001234567");
  await lim.getByLabel("Correo electrónico *").fill(`rl9${run}@prueba.example`);
  await lim.getByLabel("Contraseña *").fill("ClavePrueba2026!");
  await lim.getByLabel(/Autorizo el tratamiento/).check();
  await lim.getByRole("button", { name: "Solicitar registro" }).click();
  await lim.getByText("Demasiadas solicitudes").waitFor({ timeout: 10000 });
  assert.equal(await db.customer.count({ where: { email: `rl9${run}@prueba.example` } }), 0);
  ok("registro limitado por IP");
} finally {
  await db.customer.deleteMany({ where: { email: { startsWith: "rl", endsWith: `${run}@prueba.example` } } });
  await db.address.deleteMany({ where: { customer: { email: { in: [A.email, B.email] } } } });
  await db.customer.deleteMany({ where: { email: { in: [A.email, B.email] } } });
  await db.$disconnect();
  await browser.close();
}
console.log("Todas las pruebas de clientes pasaron");
