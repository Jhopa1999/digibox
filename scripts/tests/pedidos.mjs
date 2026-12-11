// Pruebas de estados de pedido, historial, cancelacion y avisos (Fase 2, etapa 5).
// Requiere servidor en BASE iniciado con WOMPI_TEST_API_BASE (igual que pagos.mjs), BD con seed y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules WOMPI_TEST_API_BASE=http://127.0.0.1:4599/v1 BASE=http://localhost:3001 SERVER_LOG=/tmp/s/log2 node --env-file=.env scripts/tests/pedidos.mjs
// Tambien levanta un servidor propio en :3002 con una RESEND_API_KEY falsa para probar que un fallo de correo no rompe nada.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE ?? "http://localhost:3001";
const SERVER_LOG = process.env.SERVER_LOG ?? "/tmp/s/log2";
const EVENTS_SECRET = process.env.WOMPI_EVENTS_SECRET;
const FAKE_BASE = process.env.WOMPI_TEST_API_BASE?.trim();
if (!EVENTS_SECRET || !FAKE_BASE) {
  const msg = "faltan WOMPI_EVENTS_SECRET o WOMPI_TEST_API_BASE (use node --env-file=.env y el servidor con WOMPI_TEST_API_BASE)";
  if (process.env.REQUIRE_WOMPI === "1") { console.error(`PEDIDOS NO EJECUTADA (REQUIRE_WOMPI=1): ${msg}`); process.exit(2); }
  console.log(`SKIP SALTADA: ${msg}`);
  process.exit(0);
}
// API de Wompi simulada: cuenta las llamadas para probar que cancelar nunca llama a Wompi.
const apiTx = new Map();
let apiCalls = 0;
const fakeApi = http.createServer((req, res) => {
  apiCalls++;
  const m = /\/transactions\/([^/?]+)/.exec(req.url ?? "");
  const id = m ? decodeURIComponent(m[1]) : null;
  if (req.method !== "GET" || !id || !apiTx.has(id)) { res.writeHead(404, { "content-type": "application/json" }); res.end("{}"); return; }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ data: apiTx.get(id) }));
});
await new Promise((r, j) => { fakeApi.once("error", j); fakeApi.listen(Number(new URL(FAKE_BASE).port), "127.0.0.1", r); });

const db = new PrismaClient();
const run = Date.now().toString().slice(-7);
const PASS = "Cliente2026!!";
const ok = (m) => console.log("OK", m);
const norm = (s) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readLog = (f = SERVER_LOG) => (fs.existsSync(f) ? fs.readFileSync(f, "utf8") : "");
const logCount = (needle, f) => readLog(f).split(needle).length - 1;

const browser = await chromium.launch();
const emails = [];
const orderIds = [];
let seq = 0;
let extraServer = null;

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
async function loginCustomer(email) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`${BASE}/cuenta/ingresar`);
  await pg.getByLabel("Correo electrónico *").fill(email);
  await pg.getByLabel("Contraseña *").fill(PASS);
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${BASE}/cuenta`);
  return { ctx, pg };
}
async function loginAdmin(base = BASE) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`${base}/admin/login`);
  await pg.getByLabel("Correo").fill("admin@digibox.co");
  await pg.getByLabel("Contraseña").fill("Digibox2026!");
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
let failed = false;
try {
  const A = await makeCustomer("cla", "APROBADO");
  const B = await makeCustomer("clb", "APROBADO");

  // (1) El panel avanza un pedido pagado de CONFIRMADO a ENTREGADO, con historial, autor y fechas
  const admin = await loginAdmin();
  const o1 = await makeOrder(A, { status: "CONFIRMADO", paid: true });
  const adminUrl = (o) => `${BASE}/admin/pedidos/${o.id}`;
  await admin.pg.goto(adminUrl(o1));
  assert.ok((await bodyText(admin.pg)).includes("Estado de fabricación"));
  for (const [btn, expected] of [["En producción", "EN_PRODUCCION"], ["Listo", "LISTO"]]) {
    await admin.pg.getByRole("button", { name: `Pasar a ${btn}` }).click();
    await admin.pg.getByText("Estado actualizado.").waitFor();
    assert.equal((await fresh(o1.id)).status, expected);
    await admin.pg.goto(adminUrl(o1));
  }
  await admin.pg.getByLabel("Transportadora (opcional)").fill("Servientrega");
  await admin.pg.getByLabel("Guía de transporte (opcional)").fill("TR-98765");
  await admin.pg.getByLabel("Mensaje visible para el cliente (opcional)").fill("Sale hoy en la tarde.");
  await admin.pg.getByRole("button", { name: "Pasar a Despachado" }).click();
  await admin.pg.getByText("Estado actualizado.").waitFor();
  let cur = await fresh(o1.id);
  assert.equal(cur.status, "DESPACHADO");
  assert.equal(cur.carrier, "Servientrega");
  assert.equal(cur.trackingNumber, "TR-98765");
  assert.ok(cur.shippedAt && !cur.deliveredAt);
  await admin.pg.goto(adminUrl(o1));
  await admin.pg.getByRole("button", { name: "Pasar a Entregado" }).click();
  await waitOrder(o1.id, (o) => o.status === "ENTREGADO"); // el formulario desaparece al no haber mas pasos
  cur = await fresh(o1.id);
  assert.equal(cur.status, "ENTREGADO");
  assert.ok(cur.deliveredAt);
  const states = cur.history.filter((h) => h.kind === "ESTADO");
  assert.deepEqual(states.map((h) => h.toStatus), ["EN_PRODUCCION", "LISTO", "DESPACHADO", "ENTREGADO"]);
  assert.ok(states.every((h) => h.userId && h.userName && h.customerVisible && h.createdAt), "cada cambio con autor y fecha");
  await admin.pg.goto(adminUrl(o1));
  const t1 = await bodyText(admin.pg);
  assert.ok(t1.includes("Historial") && t1.includes("Servientrega") && t1.includes("Entregado") && t1.includes("No hay más cambios"));
  assert.equal(await admin.pg.getByRole("button", { name: "Cancelar pedido" }).count(), 0, "un pedido entregado no se cancela");
  ok("el panel avanza CONFIRMADO a ENTREGADO con historial, autor y fechas");

  // (2) Transicion invalida forzada con un POST alterado: el servidor la rechaza
  const o2 = await makeOrder(A, { status: "CONFIRMADO", paid: true });
  await admin.pg.goto(adminUrl(o2));
  await admin.pg.route(adminUrl(o2), (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"] && (req.postData() ?? "").includes("EN_PRODUCCION")) return route.continue({ postData: req.postData().replace("EN_PRODUCCION", "ENTREGADO") });
    return route.continue();
  });
  await admin.pg.getByRole("button", { name: "Pasar a En producción" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "No se puede pasar" }).waitFor();
  assert.equal((await fresh(o2.id)).status, "CONFIRMADO", "el estado no cambio");
  assert.equal((await fresh(o2.id)).history.length, 0, "sin historial por un intento rechazado");
  await admin.pg.unroute(adminUrl(o2));
  // Un pedido sin pagar tampoco avanza ni siquiera con el estado manipulado a CONFIRMADO
  const o2b = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  await admin.pg.goto(adminUrl(o2b));
  assert.equal(await admin.pg.getByRole("button", { name: /^Pasar a/ }).count(), 0, "pendiente de pago sin boton de avance");
  ok("transicion invalida rechazada en el servidor aunque el navegador la fuerce");

  // (3) Notas internas y mensajes visibles
  const o3 = await makeOrder(A, { status: "CONFIRMADO", paid: true });
  await admin.pg.goto(adminUrl(o3));
  await admin.pg.getByLabel("Nota o mensaje").fill("NOTA-INTERNA-XYZ cliente exigente");
  await admin.pg.getByRole("button", { name: "Agregar" }).click();
  await admin.pg.getByText("Guardado.").waitFor();
  await admin.pg.goto(adminUrl(o3));
  await admin.pg.getByLabel("Nota o mensaje").fill("MENSAJE-VISIBLE-ABC llega el viernes");
  await admin.pg.getByRole("checkbox", { name: "Visible para el cliente" }).check();
  await admin.pg.getByRole("button", { name: "Agregar" }).click();
  await admin.pg.getByText("Guardado.").waitFor();
  cur = await fresh(o3.id);
  assert.deepEqual(cur.history.map((h) => [h.kind, h.customerVisible]), [["NOTA", false], ["MENSAJE", true]]);
  await admin.pg.goto(adminUrl(o3));
  const t3 = await bodyText(admin.pg);
  assert.ok(t3.includes("NOTA-INTERNA-XYZ") && t3.includes("Interna"), "el panel marca la nota como interna");
  const cA = await loginCustomer(A.email);
  const url3 = `${BASE}/cuenta/pedidos/${o3.number}`;
  await cA.pg.goto(url3);
  const ct3 = await bodyText(cA.pg);
  assert.ok(ct3.includes("MENSAJE-VISIBLE-ABC"), "el cliente ve el mensaje visible");
  const html3 = await cA.pg.content();
  const rsc3 = await (await cA.ctx.request.get(url3, { headers: { RSC: "1" } })).text();
  for (const s of ["NOTA-INTERNA-XYZ", cur.history[0].userId]) { assert.ok(!html3.includes(s) && !rsc3.includes(s), `el cliente no recibe ${s}`); }
  ok("la nota interna no llega al cliente y el mensaje visible si");

  // (4) Linea de tiempo, pagos y datos que ve el cliente
  await cA.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
  const ct1 = await bodyText(cA.pg);
  assert.ok(ct1.includes("Entregado") && ct1.includes("Servientrega") && ct1.includes("TR-98765") && ct1.includes("IVA incluido") && ct1.includes("Sale hoy en la tarde."));
  assert.equal(await cA.pg.locator('[aria-current="step"]').count(), 1);
  assert.ok(((await cA.pg.locator('[aria-current="step"]').innerText()) ?? "").includes("Entregado"));
  await cA.pg.goto(`${BASE}/cuenta/pedidos`);
  assert.ok((await bodyText(cA.pg)).includes(o1.number));
  ok("linea de tiempo con paso actual, transportadora, guia de transporte e IVA incluido");

  // (5) Aislamiento entre clientes y acceso
  const cB = await loginCustomer(B.email);
  const resB = await cB.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
  assert.equal(resB.status(), 404, "el cliente B no ve pedidos de A");
  assert.ok(!(await bodyText(cB.pg)).includes("Servientrega"));
  await cB.pg.goto(`${BASE}/cuenta/pedidos`);
  assert.ok(!(await bodyText(cB.pg)).includes(o1.number));
  const anon = await fetch(`${BASE}/cuenta/pedidos/${o1.number}`, { redirect: "manual" });
  const anonTxt = anon.status === 200 ? await anon.text() : "";
  assert.ok(anon.status !== 200 || !anonTxt.includes("Servientrega"), "el visitante no ve el pedido");
  assert.notEqual(anon.status, 200);
  for (const st of ["PENDIENTE", "SUSPENDIDO"]) {
    const c = await makeCustomer(st.toLowerCase().slice(0, 4), st);
    const oo = await makeOrder(c, { status: "CONFIRMADO", paid: true });
    const l = await loginCustomer(c.email).catch(() => null);
    if (!l) { ok(`${st} no inicia sesion`); continue; }
    // Ninguno ve pedidos ajenos; el suspendido tampoco ve los propios (un pendiente aun no puede comprar, asi que nunca tiene pedidos reales).
    const ra = await l.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
    assert.ok(ra.status() === 404 || !(await bodyText(l.pg)).includes("Servientrega"), `${st} no ve pedidos ajenos`);
    if (st === "SUSPENDIDO") {
      await l.pg.goto(`${BASE}/cuenta/pedidos/${oo.number}`);
      assert.ok(!(await bodyText(l.pg)).includes("Caja de prueba"), "SUSPENDIDO no ve el detalle propio");
      await l.pg.goto(`${BASE}/cuenta/pedidos`);
      assert.ok(!(await bodyText(l.pg)).includes(oo.number), "SUSPENDIDO no ve el listado");
    }
    await l.ctx.close();
  }
  // Un usuario del panel sin sesion no usa las acciones: el panel redirige al login
  const anonAdmin = await fetch(`${BASE}/admin/pedidos/${o1.id}`, { redirect: "manual" });
  assert.notEqual(anonAdmin.status, 200);
  ok("cliente A no ve pedidos de B (404); visitante, pendiente y suspendido no acceden");

  // (6) Cancelacion de un pedido sin pagar
  const o6 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  const calls0 = apiCalls;
  await admin.pg.goto(adminUrl(o6));
  await admin.pg.getByLabel("Motivo de la cancelación *").fill("El cliente no confirmó");
  await admin.pg.getByRole("button", { name: "Cancelar pedido" }).click();
  await waitOrder(o6.id, (o) => o.status === "CANCELADO");
  cur = await fresh(o6.id);
  assert.equal(cur.status, "CANCELADO");
  assert.equal(cur.refundRequired, false);
  assert.equal(cur.cancelReason, "El cliente no confirmó");
  assert.ok(cur.cancelledAt);
  assert.equal(cur.history.at(-1).toStatus, "CANCELADO");
  assert.ok(cur.history.at(-1).userName);
  await cA.pg.goto(`${BASE}/cuenta/pedidos/${o6.number}`);
  const ct6 = await bodyText(cA.pg);
  assert.ok(ct6.includes("Pedido cancelado") && ct6.includes("El cliente no confirmó"));
  assert.equal(await cA.pg.locator('[aria-current="step"]').count(), 0);
  // Cancelar sin motivo se rechaza
  const o6b = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  await admin.pg.goto(adminUrl(o6b));
  await admin.pg.getByLabel("Motivo de la cancelación *").evaluate((el) => el.removeAttribute("required"));
  await admin.pg.getByRole("button", { name: "Cancelar pedido" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "motivo" }).waitFor();
  assert.equal((await fresh(o6b.id)).status, "PENDIENTE_PAGO");
  ok("cancelacion de un pedido sin pagar (motivo obligatorio)");

  // (7) Cancelacion de un pedido pagado: reembolso manual, sin llamar a Wompi
  const o7 = await makeOrder(A, { status: "CONFIRMADO", paid: true });
  await admin.pg.goto(adminUrl(o7));
  await admin.pg.getByLabel("Motivo de la cancelación *").fill("Cambio de proveedor");
  await admin.pg.getByRole("button", { name: "Cancelar pedido" }).click();
  await waitOrder(o7.id, (o) => o.status === "CANCELADO");
  cur = await fresh(o7.id);
  assert.equal(cur.status, "CANCELADO");
  assert.equal(cur.paymentStatus, "PAGADO");
  assert.equal(cur.refundRequired, true);
  assert.equal(apiCalls, calls0, "cancelar no llama a Wompi");
  await admin.pg.goto(adminUrl(o7));
  assert.ok((await bodyText(admin.pg)).includes("Requiere reembolso manual en Wompi"));
  await admin.pg.goto(`${BASE}/admin/pedidos?estado=CANCELADO`);
  const list = await bodyText(admin.pg);
  assert.ok(list.includes(o7.number) && list.includes("Reembolso manual") && !list.includes(o1.number), "filtro por estado");
  ok("cancelar un pedido pagado marca reembolso manual sin llamar a Wompi");

  // (8) Pago aprobado: PENDIENTE_PAGO pasa a CONFIRMADO con historial del sistema y aviso al cliente
  const o8 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  const mailsBefore = logCount("[notificación a cliente]");
  const r8 = await approve(o8);
  assert.equal(r8.status, 200);
  cur = await fresh(o8.id);
  assert.equal(cur.status, "CONFIRMADO");
  assert.equal(cur.paymentStatus, "PAGADO");
  assert.equal(cur.paymentMethod, "WOMPI");
  assert.equal(cur.history.length, 1);
  assert.equal(cur.history[0].userId, null, "autor sistema");
  await sleep(300);
  assert.equal(logCount("[notificación a cliente]") - mailsBefore, 1, "aviso de pago aprobado generado");
  assert.ok(readLog().includes(`Recibimos tu pago del pedido ${o8.number}`));
  assert.ok(!readLog().includes(A.email), "el registro no incluye el correo completo");
  // Aviso por cambio de estado desde el panel
  const before = logCount("[notificación a cliente]");
  await admin.pg.goto(adminUrl(o8));
  await admin.pg.getByRole("button", { name: "Pasar a En producción" }).click();
  await admin.pg.getByText("Estado actualizado.").waitFor();
  assert.equal(logCount("[notificación a cliente]") - before, 1, "aviso de EN_PRODUCCION");
  await admin.pg.goto(adminUrl(o8));
  await admin.pg.getByRole("button", { name: "Pasar a Listo" }).click();
  await admin.pg.getByText("Estado actualizado.").waitFor();
  assert.equal(logCount("[notificación a cliente]") - before, 1, "LISTO sin mensaje no envia correo");
  ok("el pago aprobado confirma el pedido y los avisos se generan");

  // (9) Evento APPROVED sobre un pedido CANCELADO
  const o9 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  await admin.pg.goto(adminUrl(o9));
  await admin.pg.getByLabel("Motivo de la cancelación *").fill("Prueba");
  await admin.pg.getByRole("button", { name: "Cancelar pedido" }).click();
  await waitOrder(o9.id, (o) => o.status === "CANCELADO");
  const salesBefore = logCount("Pago aprobado sobre pedido cancelado");
  const r9 = await approve(o9);
  assert.equal(r9.status, 200);
  cur = await fresh(o9.id);
  assert.equal(cur.status, "CANCELADO", "el estado no cambia");
  assert.equal(cur.paymentStatus, "PAGADO");
  assert.equal(cur.refundRequired, true);
  await sleep(300);
  assert.equal(logCount("Pago aprobado sobre pedido cancelado") - salesBefore, 1, "aviso al equipo");
  ok("APPROVED sobre un pedido cancelado deja refundRequired y avisa");

  // (10) Un fallo de correo no rompe el cambio de estado ni el webhook (servidor propio con RESEND_API_KEY falsa)
  const log3 = "/tmp/s/log3";
  fs.mkdirSync("/tmp/s", { recursive: true });
  const out = fs.openSync(log3, "w");
  extraServer = spawn(process.execPath, ["--env-file=.env", "node_modules/.bin/next", "start", "-p", "3002"], {
    env: { ...process.env, RESEND_API_KEY: "re_clave_falsa_para_pruebas", QUOTE_NOTIFY_EMAIL: "equipo@prueba.example", WOMPI_TEST_API_BASE: FAKE_BASE },
    stdio: ["ignore", out, out],
  });
  const B3 = "http://localhost:3002";
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${B3}/`)).status) break; } catch {} await sleep(500); }
  const a3 = await loginAdmin(B3);
  const o10 = await makeOrder(A, { status: "CONFIRMADO", paid: true });
  await a3.pg.goto(`${B3}/admin/pedidos/${o10.id}`);
  await a3.pg.getByRole("button", { name: "Pasar a En producción" }).click();
  await a3.pg.getByText("Estado actualizado.").waitFor({ timeout: 30000 });
  assert.equal((await fresh(o10.id)).status, "EN_PRODUCCION", "el estado cambio aunque el correo fallo");
  const o11 = await makeOrder(A, { status: "PENDIENTE_PAGO", paid: false });
  const r11 = await approve(o11, B3);
  assert.equal(r11.status, 200, "el webhook responde 200 aunque el correo falle");
  assert.equal((await fresh(o11.id)).status, "CONFIRMADO");
  await a3.pg.goto(`${B3}/admin/pedidos/${o10.id}`);
  await a3.pg.getByLabel("Motivo de la cancelación *").fill("Prueba de fallo de correo");
  await a3.pg.getByRole("button", { name: "Cancelar pedido" }).click();
  await waitOrder(o10.id, (o) => o.status === "CANCELADO");
  assert.equal((await fresh(o10.id)).status, "CANCELADO");
  await sleep(500);
  const l3 = readLog(log3);
  assert.ok(l3.includes("No se pudo enviar el correo"), "el fallo de envio se registra");
  assert.ok(!l3.includes("re_clave_falsa"), "la clave no se imprime");
  ok("un fallo de correo no rompe el cambio de estado, la cancelacion ni el webhook");

  await cA.ctx.close(); await cB.ctx.close(); await admin.ctx.close(); await a3.ctx.close();
} catch (e) {
  failed = true;
  console.error("FALLA:", e?.stack ?? e);
} finally {
  try {
    const cs = await db.customer.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = cs.map((c) => c.id);
    const ords = await db.order.findMany({ where: { customerId: { in: ids } }, select: { id: true } });
    await db.order.deleteMany({ where: { id: { in: ords.map((o) => o.id) } } }); // cascada: lineas, pagos e historial
    await db.customer.deleteMany({ where: { id: { in: ids } } });
  } catch (e) { console.error("limpieza:", e); }
  if (extraServer) extraServer.kill();
  await browser.close();
  await db.$disconnect();
  fakeApi.close();
}
console.log(failed ? "PEDIDOS FAIL" : "PEDIDOS OK");
process.exit(failed ? 1 : 0);
