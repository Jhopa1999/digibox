// Pruebas de roles (ADMIN vs COMERCIAL), expiracion automatica de pedidos sin pago y vaciado del carrito al pagar fuera de linea (Fase 2, etapa 5).
// Requiere servidor en BASE (3001, con WOMPI_TEST_API_BASE), BD con seed y playwright. Uso igual que pedidos.mjs.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE ?? "http://localhost:3001";
const db = new PrismaClient();
const run = Date.now().toString().slice(-7);
const PASS = "Cliente2026!!";
const ok = (m) => console.log("OK", m);
const norm = (s) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch();
const emails = [];
const orderIds = [];
let seq = 0;
const LAST_RUN = "orderExpiryLastRun";
const DAY = 86_400_000;

async function makeCustomer(tag) {
  const email = `${tag}${run}@prueba.example`;
  emails.push(email);
  const c = await db.customer.create({
    data: {
      email, passwordHash: await bcrypt.hash(PASS, 10), companyName: `Empresa ${tag}`, nit: `${tag}${run}`, contactName: "Contacto Prueba", phone: "3001234567", status: "APROBADO", termsAcceptedAt: new Date(),
      billingName: `Empresa ${tag} S.A.S.`, billingNit: `9${run}`, billingDv: "1", billingEmail: email, billingAddress: "Calle 1 # 2-3", billingCity: "Bogotá", billingDept: "Cundinamarca",
    },
  });
  return { email, id: c.id };
}
/** Pedido directo en BD, sin pagos Wompi (la expiracion no necesita consultar nada). */
async function makeOrder(c, { status = "PENDIENTE_PAGO", paid = false, ageDays = 0, items } = {}) {
  seq++;
  const number = `PED-R${run}-${seq}`;
  const o = await db.order.create({
    data: {
      number, customerId: c.id, status, paymentStatus: paid ? "PAGADO" : "PENDIENTE", paidAt: paid ? new Date() : null, subtotal: 100000, shipping: 15000, total: 115000, contentHash: `r-${run}-${seq}`,
      createdAt: new Date(Date.now() - ageDays * DAY),
      billingName: "Empresa S.A.S.", billingNit: "900", billingEmail: c.email, contactName: "Contacto Prueba", contactPhone: "3001234567",
      shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Cundinamarca", shipCity: "Bogotá", shipLine1: "Carrera 7 # 80-10",
      items: { create: items ?? [{ productName: "Caja de prueba", materialName: "Cartulina", quantity: 1000, unitPrice: 100, lineTotal: 100000 }] },
      payments: paid ? { create: { reference: `${number}-ref`, amountInCents: 11500000, currency: "COP", status: "APPROVED" } } : undefined,
    },
  });
  orderIds.push(o.id);
  return o;
}
async function login(email, pass) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`${BASE}/admin/login`);
  await pg.getByLabel("Correo").fill(email);
  await pg.getByLabel("Contraseña").fill(pass);
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${BASE}/admin`);
  return { ctx, pg };
}
const bodyText = async (pg) => norm(await pg.locator("body").innerText());
const fresh = (id) => db.order.findUnique({ where: { id } });
async function until(fn, ms = 20000) {
  for (let t = 0; t < ms; t += 250) { if (await fn()) return true; await sleep(250); }
  return false;
}
/** Captura (sin ejecutar) la peticion de la accion de servidor que dispara `click` en la pagina del administrador. */
async function capture(pg, url, click) {
  let req = null;
  const handler = (route) => {
    const r = route.request();
    if (r.method() === "POST" && r.headers()["next-action"] && !req) { req = { headers: r.headers(), data: r.postDataBuffer() }; return route.abort(); }
    return route.continue();
  };
  await pg.route(url, handler);
  await click();
  await until(async () => req);
  await pg.unroute(url, handler);
  assert.ok(req, "no se capturo la accion");
  return req;
}
async function replay(ctx, url, req) {
  const headers = { "next-action": req.headers["next-action"], "content-type": req.headers["content-type"], accept: req.headers.accept ?? "text/x-component" };
  if (req.headers["next-router-state-tree"]) headers["next-router-state-tree"] = req.headers["next-router-state-tree"];
  return ctx.request.post(url, { headers, data: req.data, maxRedirects: 0 });
}

let failed = false;
try {
  const A = await makeCustomer("rol");
  const admin = await login("admin@digibox.co", "Digibox2026!");
  const com = await login("ventas@digibox.co", "Ventas2026!");
  const url = (o) => `${BASE}/admin/pedidos/${o.id}`;

  // (1) COMERCIAL: sin boton de pago fuera de linea, el servidor lo rechaza aunque repita la peticion del administrador
  const unpaid = await makeOrder(A);
  await com.pg.goto(url(unpaid));
  let t = await bodyText(com.pg);
  assert.ok(!t.includes("Registrar pago fuera de línea") && t.includes("Cancelar pedido"), "COMERCIAL no ve el pago fuera de linea");
  await admin.pg.goto(url(unpaid));
  const offlineReq = await capture(admin.pg, url(unpaid), async () => {
    await admin.pg.locator("#offline-ref").fill("TRF-ROL-1");
    await admin.pg.getByRole("button", { name: "Marcar como pagado" }).click();
  });
  await replay(com.ctx, url(unpaid), offlineReq);
  await sleep(1000);
  let cur = await fresh(unpaid.id);
  assert.equal(cur.status, "PENDIENTE_PAGO");
  assert.equal(cur.paymentStatus, "PENDIENTE");
  assert.equal(await db.payment.count({ where: { orderId: unpaid.id } }), 0, "sin pago registrado por COMERCIAL");
  // el mismo cuerpo, repetido por el administrador, si funciona (la captura es valida)
  await replay(admin.ctx, url(unpaid), offlineReq);
  assert.ok(await until(async () => (await fresh(unpaid.id)).status === "CONFIRMADO"), "ADMIN si registra el pago");
  ok("COMERCIAL no ve ni puede registrar un pago fuera de linea; ADMIN si");

  // (2) COMERCIAL: no cancela un pedido pagado (sin formulario y rechazado en el servidor); si cancela uno sin pagar
  const paid = await makeOrder(A, { status: "CONFIRMADO", paid: true });
  await com.pg.goto(url(paid));
  t = await bodyText(com.pg);
  assert.ok(t.includes("Solo un administrador puede cancelarlo"), "mensaje para COMERCIAL");
  assert.equal(await com.pg.getByRole("button", { name: "Cancelar pedido" }).count(), 0);
  await admin.pg.goto(url(paid));
  await admin.pg.getByLabel("Motivo de la cancelación *").fill("Prueba de rol");
  const cancelReq = await capture(admin.pg, url(paid), () => admin.pg.getByRole("button", { name: "Cancelar pedido" }).click());
  await replay(com.ctx, url(paid), cancelReq);
  await sleep(1000);
  cur = await fresh(paid.id);
  assert.equal(cur.status, "CONFIRMADO");
  assert.equal(cur.refundRequired, false);
  const cancellable = await makeOrder(A);
  await com.pg.goto(url(cancellable));
  await com.pg.getByLabel("Motivo de la cancelación *").fill("Cliente desistió");
  await com.pg.getByRole("button", { name: "Cancelar pedido" }).click();
  assert.ok(await until(async () => (await fresh(cancellable.id)).status === "CANCELADO"), "COMERCIAL cancela un pedido sin pagar");
  // ADMIN si cancela el pagado, con reembolso manual
  await replay(admin.ctx, url(paid), cancelReq);
  assert.ok(await until(async () => (await fresh(paid.id)).status === "CANCELADO"), "ADMIN cancela el pedido pagado");
  assert.equal((await fresh(paid.id)).refundRequired, true);
  ok("COMERCIAL no cancela pedidos pagados pero si los no pagados; ADMIN cancela ambos");

  // (3) El pago fuera de linea vacia solo las lineas pagadas del carrito
  const [p1, p2] = await db.product.findMany({ take: 2, orderBy: { id: "asc" } });
  const mat = await db.material.findFirst();
  const cart = await db.cart.create({ data: { customerId: A.id, items: { create: [
    { productId: p1.id, materialId: mat.id, gauge: "", quantity: 1000 },
    { productId: p2.id, materialId: mat.id, gauge: "", quantity: 500 },
  ] } } });
  const withCart = await makeOrder(A, { items: [{ productId: p1.id, materialId: mat.id, gauge: "", productName: p1.name, materialName: mat.name, quantity: 1000, unitPrice: 100, lineTotal: 100000 }] });
  await admin.pg.goto(url(withCart));
  await admin.pg.locator("#offline-ref").fill("TRF-CARRITO");
  await admin.pg.getByRole("button", { name: "Marcar como pagado" }).click();
  assert.ok(await until(async () => (await fresh(withCart.id)).status === "CONFIRMADO"));
  const left = await db.cartItem.findMany({ where: { cartId: cart.id } });
  assert.deepEqual(left.map((i) => [i.productId, i.quantity]), [[p2.id, 500]], "queda solo la linea no pagada");
  ok("el pago fuera de linea vacia del carrito las lineas pagadas y conserva el resto");

  // (4) Expiracion automatica: plazo de 7 dias, lote de 20 y maximo una vez por hora
  await db.setting.deleteMany({ where: { key: LAST_RUN } });
  const old = [];
  for (let i = 0; i < 22; i++) old.push(await makeOrder(A, { ageDays: 80 }));
  const eight = await makeOrder(A, { ageDays: 8 });
  const six = await makeOrder(A, { ageDays: 6 });
  const expired = async () => (await db.order.findMany({ where: { id: { in: old.map((o) => o.id) }, status: "CANCELADO" }, select: { id: true } })).length;
  await com.pg.goto(`${BASE}/admin/pedidos`); // cualquier usuario del panel dispara la revision
  assert.ok(await until(async () => (await expired()) === 20), "primer disparo: lote de 20");
  await sleep(1500);
  assert.equal(await expired(), 20, "el lote no pasa de 20");
  const first = await db.order.findFirst({ where: { id: old[0].id }, include: { history: true } });
  assert.equal(first.cancelReason, "Expirado por falta de pago");
  assert.ok(first.history.some((h) => h.toStatus === "CANCELADO" && h.userId === null && h.userName === "Sistema"));
  assert.ok(await db.setting.findUnique({ where: { key: LAST_RUN } }), "guarda la ultima ejecucion");
  // segundo disparo dentro de la hora: no hace nada
  await com.pg.goto(`${BASE}/admin/pedidos`);
  await admin.pg.goto(`${BASE}/admin/pedidos`);
  await sleep(3000);
  assert.equal(await expired(), 20, "limite de frecuencia: no corre de nuevo dentro de la hora");
  assert.equal((await fresh(eight.id)).status, "PENDIENTE_PAGO");
  // pasada la hora, corre otra vez y termina los pendientes con mas de 7 dias, sin tocar el de 6
  await db.setting.update({ where: { key: LAST_RUN }, data: { value: String(Date.now() - 2 * 3_600_000) } });
  await admin.pg.goto(`${BASE}/admin/pedidos`);
  assert.ok(await until(async () => (await expired()) === 22 && (await fresh(eight.id)).status === "CANCELADO"), "segundo ciclo termina el resto");
  await sleep(1000);
  assert.equal((await fresh(six.id)).status, "PENDIENTE_PAGO", "6 dias no expira");
  assert.equal((await db.order.findUnique({ where: { id: paid.id } })).cancelReason, "Prueba de rol", "no toca pedidos ajenos al plazo");
  ok("la expiracion automatica respeta 7 dias, lote de 20 y una ejecucion por hora");
} catch (e) {
  failed = true;
  console.error("FALLO:", e);
} finally {
  try {
    await db.setting.deleteMany({ where: { key: LAST_RUN } });
    const cs = await db.customer.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = cs.map((c) => c.id);
    await db.order.deleteMany({ where: { customerId: { in: ids } } });
    await db.customer.deleteMany({ where: { id: { in: ids } } }); // el carrito cae en cascada
  } catch (e) { console.error("limpieza:", e); }
  await browser.close();
  await db.$disconnect();
}
console.log(failed ? "ROLES-EXPIRACION FAIL" : "ROLES-EXPIRACION OK");
process.exit(failed ? 1 : 0);
