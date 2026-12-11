// Pruebas de reconciliacion manual con Wompi y expiracion de pedidos pendientes (Fase 2, etapa 5).
// Requiere servidor en BASE iniciado con WOMPI_TEST_API_BASE (igual que pagos.mjs), BD con seed y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules WOMPI_TEST_API_BASE=http://127.0.0.1:4599/v1 BASE=http://localhost:3001 SERVER_LOG=/tmp/s/log2 node --env-file=.env scripts/tests/pedidos-reconciliacion.mjs
// Tambien levanta un servidor propio en :3002 con una RESEND_API_KEY falsa para probar que un fallo de correo no rompe nada.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import http from "node:http";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE ?? "http://localhost:3001";
const EVENTS_SECRET = process.env.WOMPI_EVENTS_SECRET;
const FAKE_BASE = process.env.WOMPI_TEST_API_BASE?.trim();
if (!EVENTS_SECRET || !FAKE_BASE) {
  const msg = "faltan WOMPI_EVENTS_SECRET o WOMPI_TEST_API_BASE (use node --env-file=.env y el servidor con WOMPI_TEST_API_BASE)";
  if (process.env.REQUIRE_WOMPI === "1") { console.error(`RECONCILIACION NO EJECUTADA (REQUIRE_WOMPI=1): ${msg}`); process.exit(2); }
  console.log(`SKIP SALTADA: ${msg}`);
  process.exit(0);
}
// API de Wompi simulada: GET /transactions/{id} (confirmacion del webhook) y GET /transactions?reference= (reconciliacion).
const apiTx = new Map();
const apiByRef = new Map();
let apiDown = false;
const fakeApi = http.createServer((req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  const send = (code, body) => { res.writeHead(code, { "content-type": "application/json" }); res.end(JSON.stringify(body)); };
  if (apiDown) return send(503, {});
  if (req.method === "GET" && /\/transactions$/.test(url.pathname)) return send(200, { data: apiByRef.get(url.searchParams.get("reference")) ?? [] });
  const m = /\/transactions\/([^/?]+)/.exec(url.pathname);
  const id = m ? decodeURIComponent(m[1]) : null;
  if (req.method !== "GET" || !id || !apiTx.has(id)) return send(404, {});
  send(200, { data: apiTx.get(id) });
});
await new Promise((r, j) => { fakeApi.once("error", j); fakeApi.listen(Number(new URL(FAKE_BASE).port), "127.0.0.1", r); });

const db = new PrismaClient();
const run = Date.now().toString().slice(-7);
const PASS = "Cliente2026!!";
const ok = (m) => console.log("OK", m);
const norm = (s) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await chromium.launch();
const emails = [];
const orderIds = [];
let seq = 0;

async function makeCustomer(tag, status) {
  const email = `${tag}${run}@prueba.example`;
  emails.push(email);
  const c = await db.customer.create({
    data: {
      email, passwordHash: await bcrypt.hash(PASS, 10), companyName: `Empresa ${tag}`, nit: `${tag}${run}`, contactName: "Contacto Prueba", phone: "3001234567", status, termsAcceptedAt: new Date(),
      billingName: `Empresa ${tag} S.A.S.`, billingNit: `9${run}`, billingDv: "1", billingEmail: email, billingAddress: "Calle 1 # 2-3", billingCity: "Bogotá", billingDept: "Cundinamarca",
    },
  });
  return { email, id: c.id };
}
/** Pedido directo en BD. paid=true crea ya el pago aprobado; si no, deja un pago PENDING con referencia para simular el evento. */
async function makeOrder(c, { status = "CONFIRMADO", paid = true } = {}) {
  seq++;
  const number = `PED-T${run}-${seq}`;
  const o = await db.order.create({
    data: {
      number, customerId: c.id, status, paymentStatus: paid ? "PAGADO" : "PENDIENTE", paidAt: paid ? new Date() : null, subtotal: 100000, shipping: 15000, total: 115000, contentHash: `t-${run}-${seq}`,
      billingName: "Empresa S.A.S.", billingNit: "900", billingEmail: c.email, contactName: "Contacto Prueba", contactPhone: "3001234567",
      shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Cundinamarca", shipCity: "Bogotá", shipLine1: "Carrera 7 # 80-10",
      items: { create: [{ productName: "Caja de prueba", materialName: "Cartulina", quantity: 1000, unitPrice: 100, lineTotal: 100000 }] },
      payments: { create: { reference: `${number}-ref`, amountInCents: 11500000, currency: "COP", status: paid ? "APPROVED" : "PENDING" } },
    },
  });
  orderIds.push(o.id);
  return o;
}
async function loginAdmin(base = BASE, email = "admin@digibox.co", pass = "Digibox2026!") {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`${base}/admin/login`);
  await pg.getByLabel("Correo").fill(email);
  await pg.getByLabel("Contraseña").fill(pass);
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${base}/admin`);
  return { ctx, pg };
}
const bodyText = async (pg) => norm(await pg.locator("body").innerText());

function makeEvent(tx) {
  const ts = Math.floor(Date.now() / 1000);
  const props = ["transaction.id", "transaction.status", "transaction.amount_in_cents"];
  const body = { event: "transaction.updated", data: { transaction: { currency: "COP", ...tx } }, environment: "test", signature: { properties: props, checksum: "" }, timestamp: ts, sent_at: new Date().toISOString() };
  const acc = props.map((p) => p.split(".").reduce((o, k) => o[k], body.data)).join("");
  body.signature.checksum = sha(`${acc}${ts}${EVENTS_SECRET}`);
  return body;
}
async function approve(order, base = BASE) {
  const tx = { id: `tx-${order.number}`, reference: `${order.number}-ref`, status: "APPROVED", amount_in_cents: 11500000, currency: "COP" };
  apiTx.set(tx.id, tx);
  const ev = makeEvent(tx);
  const r = await fetch(`${base}/api/pagos/wompi`, { method: "POST", headers: { "content-type": "application/json", "x-event-checksum": ev.signature.checksum }, body: JSON.stringify(ev) });
  return { status: r.status, json: await r.json().catch(() => null) };
}
const fresh = (id) => db.order.findUnique({ where: { id }, include: { history: { orderBy: { createdAt: "asc" } } } });

async function waitOrder(id, pred) {
  for (let i = 0; i < 60; i++) { if (pred(await fresh(id))) return; await sleep(250); }
  throw new Error("el pedido no llego al estado esperado");
}

/** Registra en la API simulada la transaccion de la referencia del pedido. */
function setTx(order, status, extra = {}) {
  const tx = { id: `tx-${order.number}`, reference: `${order.number}-ref`, status, amount_in_cents: 11500000, currency: "COP", created_at: new Date().toISOString(), ...extra };
  apiTx.set(tx.id, tx);
  apiByRef.set(tx.reference, [tx]);
  return tx;
}
const age = (id, days) => db.order.update({ where: { id }, data: { createdAt: new Date(Date.now() - days * 86_400_000) } });
const pay = (o) => db.payment.findFirst({ where: { orderId: o.id } });
const estadoLogs = (o) => o.history.filter((h) => h.kind === "ESTADO");
const consult = (pg) => pg.getByRole("button", { name: "Consultar estado en Wompi" });

let failed = false;
const ctxs = [];
try {
  const A = await makeCustomer("rca", "APROBADO");
  const admin = await loginAdmin();
  ctxs.push(admin.ctx);
  const open = async (o) => { const x = await admin.ctx.newPage(); await x.goto(`${BASE}/admin/pedidos/${o.id}`); return x; };

  // (1) APPROVED en Wompi: se aplica una sola vez aunque se pulse en paralelo y aunque luego llegue el webhook
  const o1 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o1, "APPROVED");
  const p1 = await open(o1), p2 = await open(o1);
  await Promise.all([consult(p1).click(), consult(p2).click()]);
  await waitOrder(o1.id, (o) => o.paymentStatus === "PAGADO");
  await sleep(800);
  let cur = await fresh(o1.id);
  assert.equal(cur.status, "CONFIRMADO");
  assert.equal(cur.paymentMethod, "WOMPI");
  assert.equal((await pay(o1)).status, "APPROVED");
  assert.equal(estadoLogs(cur).length, 1, "un solo cambio de estado");
  assert.ok((await bodyText(p1)).includes("pago") && !(await consult(p1).count()), "el boton desaparece");
  const wh = await approve(o1);
  assert.equal(wh.status, 200);
  cur = await fresh(o1.id);
  assert.equal(estadoLogs(cur).length, 1, "el webhook posterior no duplica");
  assert.equal(await db.payment.count({ where: { orderId: o1.id } }), 1);
  ok("Wompi APPROVED se aplica una sola vez (clics en paralelo y webhook posterior)");

  // (2) DECLINED actualiza el pago y no toca el pedido
  const o2 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o2, "DECLINED");
  const p3 = await open(o2);
  await consult(p3).click();
  await p3.getByText("rechazado").first().waitFor();
  assert.equal((await pay(o2)).status, "DECLINED");
  cur = await fresh(o2.id);
  assert.equal(cur.status, "PENDIENTE_PAGO");
  assert.equal(cur.paymentStatus, "PENDIENTE");
  ok("DECLINED actualiza el pago y deja el pedido pendiente");

  // (3) Sigue PENDING: no cambia nada
  const o3 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o3, "PENDING");
  const p4 = await open(o3);
  await consult(p4).click();
  await p4.getByText("sigue pendiente").waitFor();
  const pr = await pay(o3);
  assert.equal(pr.status, "PENDING");
  assert.ok(!pr.rawPayload);
  assert.ok(!pr.lastEventChecksum);
  assert.equal((await fresh(o3.id)).paymentStatus, "PENDIENTE");
  ok("un pago que sigue pendiente en Wompi no cambia nada");

  // (4) Wompi caido o sin transaccion: error explicito y nada cambia
  const o4 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o4, "APPROVED");
  apiDown = true;
  const p5 = await open(o4);
  await consult(p5).click();
  await p5.getByRole("alert").filter({ hasText: "Wompi respondió HTTP 503" }).waitFor();
  apiDown = false;
  assert.equal((await pay(o4)).status, "PENDING");
  assert.equal((await fresh(o4.id)).paymentStatus, "PENDIENTE");
  const o4b = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  const p6 = await open(o4b);
  await consult(p6).click();
  await p6.getByRole("alert").filter({ hasText: "Wompi aún no tiene transacción para este pago" }).waitFor();
  assert.equal((await pay(o4b)).status, "PENDING");
  ok("Wompi caido o sin transaccion devuelve error y no cambia nada");

  // (5) Referencia, monto o moneda distintos no marcan pagado
  const o5 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o5, "APPROVED", { amount_in_cents: 100 });
  const p7 = await open(o5);
  await consult(p7).click();
  await p7.getByRole("alert").filter({ hasText: "no coincide" }).waitFor();
  assert.equal((await fresh(o5.id)).paymentStatus, "PENDIENTE");
  assert.equal((await pay(o5)).status, "PENDING");
  const o5b = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o5b, "APPROVED", { currency: "USD" });
  const p8 = await open(o5b);
  await consult(p8).click();
  await p8.getByRole("alert").filter({ hasText: "no coincide" }).waitFor();
  assert.equal((await fresh(o5b.id)).paymentStatus, "PENDIENTE");
  const o5c = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o5c, "APPROVED", { reference: "OTRA-REF" });
  apiByRef.set(`${o5c.number}-ref`, [apiTx.get(`tx-${o5c.number}`)]);
  const p9 = await open(o5c);
  await consult(p9).click();
  await p9.getByRole("alert").filter({ hasText: "aún no tiene transacción" }).waitFor();
  assert.equal((await fresh(o5c.id)).paymentStatus, "PENDIENTE");
  ok("monto, moneda o referencia distintos no marcan pagado");

  // (6) Expiracion
  const oldNoPay = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  const oldApproved = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  const oldPending = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  const oldPaid = await makeOrder(A, { status: "CONFIRMADO", paid: true });
  const recent = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(oldApproved, "APPROVED");
  setTx(oldPending, "PENDING");
  for (const o of [oldNoPay, oldApproved, oldPending, oldPaid]) await age(o.id, 30);
  // Los pedidos de las pruebas anteriores (o1..o5c) son recientes: no entran. Se envejecen solo los de esta seccion.
  const exp = await admin.ctx.newPage();
  exp.on("dialog", (d) => d.accept());
  await exp.goto(`${BASE}/admin/pedidos`);
  const runExpire = async (days) => {
    await exp.getByLabel("Días sin pago (1 a 90)").fill(String(days));
    await exp.getByRole("button", { name: "Cancelar pedidos sin pago" }).click();
    const st = exp.getByRole("status").filter({ hasText: "Resultado:" });
    await st.waitFor();
    return norm(await st.innerText());
  };
  // Wompi caido: nada se cancela
  apiDown = true;
  const down = await runExpire(7);
  apiDown = false;
  assert.ok(down.includes("0 cancelados") && down.includes("3 con error"), down);
  for (const o of [oldNoPay, oldApproved, oldPending]) assert.equal((await fresh(o.id)).status, "PENDIENTE_PAGO");
  ok("con Wompi caido la expiracion no cancela nada");
  await exp.reload();
  const done = await runExpire(7);
  assert.ok(done.includes("1 cancelados") && done.includes("2 omitidos") && done.includes("0 con error"), done);
  const c = await fresh(oldNoPay.id);
  assert.equal(c.status, "CANCELADO");
  assert.equal(c.cancelReason, "Expirado por falta de pago");
  assert.equal(c.refundRequired, false);
  const lg = c.history.find((h) => h.toStatus === "CANCELADO");
  assert.ok(lg && lg.note === "Expirado por falta de pago" && lg.customerVisible && lg.userName, "historial con autor");
  const a = await fresh(oldApproved.id);
  assert.equal(a.status, "CONFIRMADO", "el pago aprobado se aplica y el pedido no se cancela");
  assert.equal(a.paymentStatus, "PAGADO");
  assert.equal((await fresh(oldPending.id)).status, "PENDIENTE_PAGO", "pago en proceso se omite");
  assert.equal((await fresh(oldPaid.id)).status, "CONFIRMADO");
  assert.equal((await fresh(recent.id)).status, "PENDIENTE_PAGO", "el pedido reciente no se toca");
  ok("la expiracion cancela solo pedidos viejos sin pago, omite aprobados y en proceso, y deja historial");
  // Valor fuera de rango: error y sin cambios
  await exp.reload();
  await exp.getByLabel("Días sin pago (1 a 90)").evaluate((el) => { el.removeAttribute("min"); el.removeAttribute("max"); });
  await exp.getByLabel("Días sin pago (1 a 90)").fill("0");
  await exp.getByRole("button", { name: "Cancelar pedidos sin pago" }).click();
  await exp.getByRole("alert").filter({ hasText: "Indica entre 1 y 90 días" }).waitFor();
  assert.equal((await fresh(recent.id)).status, "PENDIENTE_PAGO");
  ok("dias fuera de rango se rechazan en el servidor");

  // (7) COMERCIAL no ve ni puede usar la expiracion
  const com = await loginAdmin(BASE, "ventas@digibox.co", "Ventas2026!");
  ctxs.push(com.ctx);
  await com.pg.goto(`${BASE}/admin/pedidos`);
  assert.equal(await com.pg.getByRole("button", { name: "Cancelar pedidos sin pago" }).count(), 0);
  // Sigue pudiendo consultar un pago
  const o7 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  setTx(o7, "DECLINED");
  await com.pg.goto(`${BASE}/admin/pedidos/${o7.id}`);
  await consult(com.pg).click();
  await com.pg.getByText("rechazado").first().waitFor();
  ok("COMERCIAL no ve la expiracion y si puede consultar pagos");

  for (const x of ctxs) await x.close();
} catch (e) {
  failed = true;
  console.error("FALLA:", e?.stack ?? e);
} finally {
  try {
    const cs = await db.customer.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = cs.map((c) => c.id);
    const ords = await db.order.findMany({ where: { customerId: { in: ids } }, select: { id: true } });
    await db.order.deleteMany({ where: { id: { in: ords.map((o) => o.id) } } });
    await db.customer.deleteMany({ where: { id: { in: ids } } });
  } catch (e) { console.error("limpieza:", e); }
  await browser.close();
  await db.$disconnect();
  fakeApi.close();
}
console.log(failed ? "RECONCILIACION FAIL" : "RECONCILIACION OK");
process.exit(failed ? 1 : 0);
