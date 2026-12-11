// Pruebas de cotizacion a pedido, pago en linea de pedidos existentes y pago fuera de linea (Fase 2, etapa 5).
// Requiere servidor en BASE iniciado con WOMPI_TEST_API_BASE (igual que pagos.mjs), BD con seed y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules WOMPI_TEST_API_BASE=http://127.0.0.1:4599/v1 BASE=http://localhost:3001 SERVER_LOG=/tmp/s/log2 node --env-file=.env scripts/tests/pedidos-cotizacion.mjs
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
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
const INTEGRITY_SECRET = process.env.WOMPI_INTEGRITY_SECRET;
const FAKE_BASE = process.env.WOMPI_TEST_API_BASE?.trim();
if (!EVENTS_SECRET || !INTEGRITY_SECRET || !FAKE_BASE) {
  const msg = "faltan WOMPI_EVENTS_SECRET, WOMPI_INTEGRITY_SECRET o WOMPI_TEST_API_BASE (use node --env-file=.env y el servidor con WOMPI_TEST_API_BASE)";
  if (process.env.REQUIRE_WOMPI === "1") { console.error(`PEDIDOS-COTIZACION NO EJECUTADA (REQUIRE_WOMPI=1): ${msg}`); process.exit(2); }
  console.log(`SKIP SALTADA: ${msg}`);
  process.exit(0);
}
const apiTx = new Map();
const fakeApi = http.createServer((req, res) => {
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
const logCount = (needle) => (fs.existsSync(SERVER_LOG) ? fs.readFileSync(SERVER_LOG, "utf8").split(needle).length - 1 : null);
const forbidden = [/GU-\d{4}/i, /gu[ií]a/i, /troquel(?!ad)/i, /hasDie/, /newDie/i, /dieId/, /EXISTENTE/, /POR_FABRICAR/];

const browser = await chromium.launch();
const emails = [];
const quoteIds = [];
let qSeq = 0;
const cj = await db.product.findUnique({ where: { slug: "caja-plegadiza-fondo-automatico" }, include: { materials: { include: { material: true } } } });
const sbs = cj.materials.find((m) => m.material.slug === "cartulina-sbs").material;
const die = await db.die.findFirst({ orderBy: { code: "asc" } });

async function makeCustomer(tag, status, { address = true } = {}) {
  const email = `${tag}${run}@prueba.example`;
  emails.push(email);
  const c = await db.customer.create({
    data: {
      email, passwordHash: await bcrypt.hash(PASS, 10), companyName: `Empresa ${tag} ${run}`, nit: `${tag}${run}`, contactName: "Contacto Prueba", phone: "3001234567", status, termsAcceptedAt: new Date(),
      billingName: `Empresa ${tag} S.A.S.`, billingNit: `9${run}`, billingDv: "1", billingEmail: email, billingAddress: "Calle 1 # 2-3", billingCity: "Bogotá", billingDept: "Cundinamarca",
    },
  });
  if (address) await db.address.create({ data: { customerId: c.id, label: "Bodega", contactName: "Recibe Prueba", phone: "3009998877", department: "Cundinamarca", city: "Bogotá", line1: "Carrera 7 # 80-10", line2: "", notes: "", isDefault: true } });
  return { email, id: c.id, name: c.companyName };
}
/** Cotizacion con dos lineas, una con guia asignada y otra con "guia nueva" (datos internos que el cliente nunca debe ver). */
async function makeQuote({ status = "APROBADA", customerId = null } = {}) {
  qSeq++;
  const q = await db.quoteRequest.create({
    data: {
      number: 9_000_000 + Number(run) % 1000 * 1000 + qSeq, status, name: "Solicitante", company: "Empresa X", phone: "3001234567", email: "sol@prueba.example", customerId,
      items: { create: [
        { productId: cj.id, productName: `Caja prueba ${run}-${qSeq}`, materialId: sbs.id, quantity: 1000, customSize: "Medidas 12 x 8 x 5 cm", dieId: die.id, needsNewDie: false },
        { productId: cj.id, productName: `Caja dos ${run}-${qSeq}`, materialId: sbs.id, quantity: 500, customSize: "", needsNewDie: true },
      ] },
    },
    include: { items: true },
  });
  quoteIds.push(q.id);
  return q;
}
async function login(url, fill) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(url);
  await fill(pg);
  return { ctx, pg };
}
const loginAdmin = () => login(`${BASE}/admin/login`, async (pg) => {
  await pg.getByLabel("Correo").fill("admin@digibox.co");
  await pg.getByLabel("Contraseña").fill("Digibox2026!");
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${BASE}/admin`);
});
const loginCustomer = (email) => login(`${BASE}/cuenta/ingresar`, async (pg) => {
  await pg.getByLabel("Correo electrónico *").fill(email);
  await pg.getByLabel("Contraseña *").fill(PASS);
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${BASE}/cuenta`);
});
const bodyText = async (pg) => norm(await pg.locator("body").innerText());
const quoteUrl = (q) => `${BASE}/admin/cotizaciones/${q.id}`;
const fillPrices = async (pg, q, [p1, p2], ship = "20000") => {
  await pg.getByLabel(`Precio unitario de ${q.items[0].productName}`).fill(p1);
  await pg.getByLabel(`Precio unitario de ${q.items[1].productName}`).fill(p2);
  await pg.getByLabel("Envío (COP)").fill(ship);
};
const ordersOfQuote = (q) => db.order.findMany({ where: { quoteId: q.id }, include: { items: true, history: true, payments: true } });
async function convert(admin, q) {
  await admin.pg.goto(quoteUrl(q));
  await fillPrices(admin.pg, q, ["1500", "2200"]);
  await admin.pg.getByRole("button", { name: "Crear pedido" }).click();
  await admin.pg.getByText("ya generó el pedido").waitFor();
  const [o] = await ordersOfQuote(q);
  return o;
}
const makeEvent = (tx) => {
  const ts = Math.floor(Date.now() / 1000);
  const props = ["transaction.id", "transaction.status", "transaction.amount_in_cents"];
  const body = { event: "transaction.updated", data: { transaction: { currency: "COP", ...tx } }, environment: "test", signature: { properties: props, checksum: "" }, timestamp: ts, sent_at: new Date().toISOString() };
  const acc = props.map((p) => p.split(".").reduce((o, k) => o[k], body.data)).join("");
  body.signature.checksum = sha(`${acc}${ts}${EVENTS_SECRET}`);
  return body;
};
async function approve(reference, amountInCents, id) {
  const tx = { id, reference, status: "APPROVED", amount_in_cents: amountInCents, currency: "COP" };
  apiTx.set(tx.id, tx);
  const ev = makeEvent(tx);
  const r = await fetch(`${BASE}/api/pagos/wompi`, { method: "POST", headers: { "content-type": "application/json", "x-event-checksum": ev.signature.checksum }, body: JSON.stringify(ev) });
  return r.status;
}
/** Cambia el argumento de la accion de servidor payOrder en el POST (simula un navegador manipulado). */
async function tamperPay(pg, from, to) {
  await pg.route("**/cuenta/pedidos/**", (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) return route.continue({ postData: (req.postData() ?? "").replace(from, to) });
    return route.continue();
  });
}

let failed = false;
try {
  const A = await makeCustomer("qa", "APROBADO");
  const P = await makeCustomer("qp", "PENDIENTE");
  const B = await makeCustomer("qb", "APROBADO");
  const admin = await loginAdmin();

  // (1) Sin cliente vinculado no convierte; permite vincular solo clientes aprobados
  const q1 = await makeQuote();
  await admin.pg.goto(quoteUrl(q1));
  let t = await bodyText(admin.pg);
  assert.ok(t.includes("Convertir en pedido") && t.includes("vincula primero un cliente aprobado"));
  assert.equal(await admin.pg.getByRole("button", { name: "Crear pedido" }).count(), 0, "sin cliente no hay boton de crear pedido");
  const opts = await admin.pg.locator("#link-customer option").allInnerTexts();
  assert.ok(opts.some((o) => o.includes(A.email)) && !opts.some((o) => o.includes(P.email)), "solo clientes aprobados en el selector");
  // select manipulado con un cliente no aprobado: rechazado en el servidor
  await admin.pg.locator("#link-customer").evaluate((el, id) => { el.add(new Option("x", id)); el.value = id; }, P.id);
  await admin.pg.getByRole("button", { name: "Vincular cliente" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "Solo se puede vincular un cliente aprobado" }).waitFor();
  assert.equal((await db.quoteRequest.findUnique({ where: { id: q1.id } })).customerId, null);
  await admin.pg.locator("#link-customer").selectOption({ label: `${A.name} (${A.email})` });
  await admin.pg.getByRole("button", { name: "Vincular cliente" }).click();
  await admin.pg.getByRole("button", { name: "Crear pedido" }).waitFor();
  assert.equal((await db.quoteRequest.findUnique({ where: { id: q1.id } })).customerId, A.id);
  ok("sin cliente no convierte; vincular solo acepta clientes aprobados");

  // (2) Cotizacion no aprobada y cliente no aprobado: rechazadas aunque la pantalla estuviera abierta
  await fillPrices(admin.pg, q1, ["1500", "2200"]);
  await db.quoteRequest.update({ where: { id: q1.id }, data: { status: "COTIZADA" } });
  await admin.pg.getByRole("button", { name: "Crear pedido" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "Solo se puede convertir una cotización en estado Aprobada" }).waitFor();
  assert.equal((await ordersOfQuote(q1)).length, 0);
  await admin.pg.goto(quoteUrl(q1));
  assert.ok(!(await bodyText(admin.pg)).includes("Convertir en pedido"), "la tarjeta solo aparece con estado Aprobada");
  await db.quoteRequest.update({ where: { id: q1.id }, data: { status: "APROBADA" } });
  await admin.pg.goto(quoteUrl(q1));
  await fillPrices(admin.pg, q1, ["1500", "2200"]);
  await db.customer.update({ where: { id: A.id }, data: { status: "PENDIENTE" } });
  await admin.pg.getByRole("button", { name: "Crear pedido" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "cliente vinculado no está aprobado" }).waitFor();
  assert.equal((await ordersOfQuote(q1)).length, 0);
  await db.customer.update({ where: { id: A.id }, data: { status: "APROBADO" } });
  ok("cotizacion no aprobada y cliente no aprobado rechazados");

  // (3) Precios invalidos rechazados y formulario conservado
  await admin.pg.goto(quoteUrl(q1));
  for (const bad of ["0", "-5", "1.5", "1,5", "abc", "", "100000001", "1e3"]) {
    await fillPrices(admin.pg, q1, [bad, "2200"]);
    await admin.pg.getByRole("button", { name: "Crear pedido" }).click();
    await admin.pg.getByRole("alert").filter({ hasText: "precio unitario" }).waitFor();
    assert.equal(await admin.pg.getByLabel(`Precio unitario de ${q1.items[0].productName}`).inputValue(), bad, `formulario conservado (${bad})`);
    assert.equal(await admin.pg.getByLabel(`Precio unitario de ${q1.items[1].productName}`).inputValue(), "2200");
    assert.equal((await ordersOfQuote(q1)).length, 0, `sin pedido con precio "${bad}"`);
  }
  for (const badShip of ["-1", "1.5", "x", "100000001"]) {
    await fillPrices(admin.pg, q1, ["1500", "2200"], badShip);
    await admin.pg.getByRole("button", { name: "Crear pedido" }).click();
    await admin.pg.getByRole("alert").filter({ hasText: "El envío" }).waitFor();
    assert.equal((await ordersOfQuote(q1)).length, 0);
  }
  // direccion de otro cliente (select manipulado)
  const addrB = await db.address.create({ data: { customerId: B.id, label: "Ajena", contactName: "X", phone: "3000000000", department: "Cundinamarca", city: "Bogotá", line1: "Calle falsa 123", line2: "", notes: "", isDefault: true } });
  await fillPrices(admin.pg, q1, ["1500", "2200"]);
  await admin.pg.locator("#conv-address").evaluate((el, id) => { el.add(new Option("x", id)); el.value = id; }, addrB.id);
  await admin.pg.getByRole("button", { name: "Crear pedido" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "dirección de entrega del cliente" }).waitFor();
  assert.equal((await ordersOfQuote(q1)).length, 0);
  ok("precios, envio y direccion invalidos rechazados con el formulario conservado");

  // (4) Conversion correcta: totales calculados en servidor, aunque el navegador mande otros montos
  await admin.pg.goto(quoteUrl(q1));
  await fillPrices(admin.pg, q1, ["1500", "2200"], "20000");
  await admin.pg.locator("form").filter({ has: admin.pg.locator("#conv-shipping") }).evaluate((f) => {
    for (const [n, v] of [["total", "1"], ["subtotal", "1"], ["unitPrice", "1"]]) { const i = document.createElement("input"); i.type = "hidden"; i.name = n; i.value = v; f.appendChild(i); }
  });
  await admin.pg.getByRole("button", { name: "Crear pedido" }).click();
  await admin.pg.getByText("ya generó el pedido").waitFor();
  let os = await ordersOfQuote(q1);
  assert.equal(os.length, 1);
  const o1 = os[0];
  const expSub = 1000 * 1500 + 500 * 2200;
  assert.equal(o1.subtotal, expSub);
  assert.equal(o1.shipping, 20000);
  assert.equal(o1.total, expSub + 20000);
  assert.equal(o1.status, "PENDIENTE_PAGO");
  assert.equal(o1.paymentStatus, "PENDIENTE");
  assert.equal(o1.source, "COTIZACION");
  assert.equal(o1.customerId, A.id);
  assert.equal(o1.quoteId, q1.id);
  assert.match(o1.number, /^PED-\d{4}-\d{4}$/);
  assert.deepEqual(o1.items.map((i) => [i.quantity, i.unitPrice, i.lineTotal]).sort(), [[500, 2200, 1100000], [1000, 1500, 1500000]].sort());
  assert.ok(o1.items.some((i) => i.notes === "Medidas 12 x 8 x 5 cm"));
  assert.ok(o1.items.every((i) => i.productCode === cj.code && i.materialName === sbs.name));
  assert.equal(o1.history.length, 1);
  assert.equal(o1.history[0].toStatus, "PENDIENTE_PAGO");
  assert.ok(o1.history[0].userId);
  assert.equal(o1.shipLine1, "Carrera 7 # 80-10");
  assert.equal(o1.billingName, "Empresa qa S.A.S.");
  assert.equal((await db.quoteRequest.findUnique({ where: { id: q1.id } })).status, "APROBADA");
  await admin.pg.goto(quoteUrl(q1));
  t = await bodyText(admin.pg);
  assert.ok(t.includes(`ya generó el pedido ${o1.number}`));
  assert.equal(await admin.pg.getByRole("button", { name: "Crear pedido" }).count(), 0);
  ok("conversion correcta: totales del servidor, vinculado a cliente y cotizacion");

  // (5) Segunda conversion no duplica (pantalla vieja y dos envios paralelos)
  const stale = await admin.ctx.newPage();
  const q2 = await makeQuote({ customerId: A.id });
  await stale.goto(quoteUrl(q2));
  await fillPrices(stale, q2, ["1000", "1000"], "0");
  const stale2 = await admin.ctx.newPage();
  await stale2.goto(quoteUrl(q2));
  await fillPrices(stale2, q2, ["1000", "1000"], "0");
  await Promise.all([stale.getByRole("button", { name: "Crear pedido" }).click(), stale2.getByRole("button", { name: "Crear pedido" }).click()]);
  await stale.getByText("ya generó el pedido").waitFor();
  await stale2.getByText("ya generó el pedido").waitFor();
  os = await ordersOfQuote(q2);
  assert.equal(os.length, 1, "dos envios paralelos crean un solo pedido");
  assert.equal(os[0].shipping, 0);
  assert.equal(os[0].total, 1500 * 1000);
  // una pantalla abierta antes de convertir devuelve el pedido existente, sin duplicar
  const stale3 = await admin.ctx.newPage();
  const q2b = await makeQuote({ customerId: A.id });
  await stale3.goto(quoteUrl(q2b));
  await fillPrices(stale3, q2b, ["1000", "1000"], "0");
  await db.order.create({ data: { number: `PED-T${run}-Q`, customerId: A.id, quoteId: q2b.id, source: "COTIZACION", subtotal: 1, shipping: 0, total: 1, billingName: "x", billingNit: "1", billingEmail: A.email, contactName: "x", contactPhone: "1", shipContactName: "x", shipPhone: "1", shipDepartment: "x", shipCity: "x", shipLine1: "x" } });
  await stale3.getByRole("button", { name: "Crear pedido" }).click();
  await stale3.getByText("ya generó el pedido").waitFor();
  assert.equal((await ordersOfQuote(q2b)).length, 1);
  await stale.close(); await stale2.close(); await stale3.close();
  ok("una cotizacion genera un solo pedido (incluye envios paralelos)");

  // (6) El cliente ve el pedido sin guias ni troqueles
  const cA = await loginCustomer(A.email);
  const rscCheck = async (pg, path) => {
    await pg.goto(`${BASE}${path}`, { waitUntil: "networkidle" });
    const html = await pg.content();
    const rsc = await (await pg.context().request.get(`${BASE}${path}`, { headers: { RSC: "1" } })).text();
    for (const f of forbidden) { assert.ok(!f.test(html), `HTML sin ${f}`); assert.ok(!f.test(rsc), `RSC sin ${f}`); }
    assert.ok(!html.includes(die.code) && !html.includes(die.name) && !rsc.includes(die.code), "sin codigo ni nombre de la guia");
  };
  await cA.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
  t = await bodyText(cA.pg);
  assert.ok(t.includes(q1.items[0].productName) && t.includes("Medidas 12 x 8 x 5 cm") && t.includes("Pendiente de pago") && t.includes(norm("$ 1.500")));
  await rscCheck(cA.pg, `/cuenta/pedidos/${o1.number}`);
  await rscCheck(cA.pg, "/cuenta/pedidos");
  ok("el cliente ve el pedido de cotizacion sin dieId, needsNewDie, guia ni troquel");

  // (7) payOrder: monto desde el Order, pedido propio, pendiente
  const seen = [];
  await cA.pg.route("https://checkout.wompi.co/**", (route) => { seen.push(new URL(route.request().url())); route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>wompi</body></html>" }); });
  await cA.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
  await cA.pg.getByRole("button", { name: "Pagar con Wompi" }).click();
  await cA.pg.waitForURL(/checkout\.wompi\.co/);
  const qs = seen[0].searchParams;
  const ref = qs.get("reference");
  assert.equal(qs.get("amount-in-cents"), String(o1.total * 100));
  assert.equal(qs.get("signature:integrity"), sha(`${ref}${o1.total * 100}COP${INTEGRITY_SECRET}`));
  assert.ok(qs.get("redirect-url").endsWith("/pago/resultado"));
  let pays = await db.payment.findMany({ where: { orderId: o1.id } });
  assert.equal(pays.length, 1);
  assert.equal(Number(pays[0].amountInCents), o1.total * 100);
  // un segundo clic reutiliza el pago pendiente
  await cA.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
  await cA.pg.getByRole("button", { name: "Pagar con Wompi" }).click();
  await cA.pg.waitForURL(/checkout\.wompi\.co/);
  assert.equal(await db.payment.count({ where: { orderId: o1.id } }), 1, "reutiliza el pago pendiente");
  // el pedido de otro cliente se rechaza
  const oB = await db.order.create({ data: { number: `PED-T${run}-B`, customerId: B.id, subtotal: 5000, shipping: 0, total: 5000, billingName: "x", billingNit: "1", billingEmail: B.email, contactName: "x", contactPhone: "1", shipContactName: "x", shipPhone: "1", shipDepartment: "x", shipCity: "x", shipLine1: "x" } });
  const oPaid = await db.order.create({ data: { number: `PED-T${run}-P`, customerId: A.id, status: "CONFIRMADO", paymentStatus: "PAGADO", paidAt: new Date(), subtotal: 5000, shipping: 0, total: 5000, billingName: "x", billingNit: "1", billingEmail: A.email, contactName: "x", contactPhone: "1", shipContactName: "x", shipPhone: "1", shipDepartment: "x", shipCity: "x", shipLine1: "x" } });
  const oCanc = await db.order.create({ data: { number: `PED-T${run}-C`, customerId: A.id, status: "CANCELADO", cancelledAt: new Date(), subtotal: 5000, shipping: 0, total: 5000, billingName: "x", billingNit: "1", billingEmail: A.email, contactName: "x", contactPhone: "1", shipContactName: "x", shipPhone: "1", shipDepartment: "x", shipCity: "x", shipLine1: "x" } });
  for (const [target, msg] of [[oB, "No encontramos el pedido"], [oPaid, "ya no está pendiente"], [oCanc, "ya no está pendiente"]]) {
    await cA.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
    await tamperPay(cA.pg, o1.number, target.number);
    const before = seen.length;
    await cA.pg.getByRole("button", { name: "Pagar con Wompi" }).click();
    await cA.pg.getByRole("alert").filter({ hasText: msg }).waitFor();
    assert.equal(seen.length, before, "no se abrio Wompi");
    assert.equal(await db.payment.count({ where: { orderId: target.id } }), 0, "sin pago creado para el pedido ajeno, pagado o cancelado");
    await cA.pg.unroute("**/cuenta/pedidos/**");
  }
  // pedido pagado o cancelado: la pagina no ofrece pagar
  for (const o of [oPaid, oCanc]) { await cA.pg.goto(`${BASE}/cuenta/pedidos/${o.number}`); assert.equal(await cA.pg.getByRole("button", { name: "Pagar con Wompi" }).count(), 0); }
  ok("payOrder firma el monto desde el pedido y rechaza pedidos ajenos, pagados o cancelados");

  // (8) Webhook APPROVED con la API simulada deja el pedido CONFIRMADO
  assert.equal(await approve(ref, o1.total * 100, `tx-${o1.number}`), 200);
  const fresh = (id) => db.order.findUnique({ where: { id }, include: { history: { orderBy: { createdAt: "asc" } }, payments: true } });
  let cur = await fresh(o1.id);
  assert.equal(cur.status, "CONFIRMADO");
  assert.equal(cur.paymentStatus, "PAGADO");
  assert.equal(cur.paymentMethod, "WOMPI");
  await cA.pg.goto(`${BASE}/cuenta/pedidos/${o1.number}`);
  t = await bodyText(cA.pg);
  assert.ok(t.includes("Confirmado") && t.includes("con Wompi") && !t.includes("Pagar con Wompi"));
  ok("el pago aprobado por Wompi deja el pedido de cotizacion CONFIRMADO");

  // (9) Pago fuera de linea
  const q3 = await makeQuote({ customerId: A.id });
  const o3 = await convert(admin, q3);
  // el cliente intento pagar antes: queda un pago Wompi PENDING
  const pendingRef = `${o3.number}-wpend`;
  await db.payment.create({ data: { orderId: o3.id, reference: pendingRef, amountInCents: BigInt(o3.total) * 100n, currency: "COP" } });
  const adminOrder = `${BASE}/admin/pedidos/${o3.id}`;
  await admin.pg.goto(adminOrder);
  t = await bodyText(admin.pg);
  assert.ok(t.includes("Registrar pago fuera de línea") && t.includes("Desde cotización"));
  const other = await admin.ctx.newPage();
  await other.goto(adminOrder);
  // referencia vacia (se quita required para forzar el servidor)
  await admin.pg.locator("#offline-ref").evaluate((el) => el.removeAttribute("required"));
  await admin.pg.getByRole("button", { name: "Marcar como pagado" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "referencia o comprobante" }).waitFor();
  assert.equal((await fresh(o3.id)).status, "PENDIENTE_PAGO");
  await admin.pg.locator("#offline-ref").evaluate((el) => el.removeAttribute("maxlength"));
  await admin.pg.locator("#offline-ref").fill("x".repeat(81));
  await admin.pg.getByRole("button", { name: "Marcar como pagado" }).click();
  await admin.pg.getByRole("alert").filter({ hasText: "Máximo 80" }).waitFor();
  await admin.pg.locator("#offline-ref").fill("TRF-998877");
  await admin.pg.locator("#offline-note").fill("Consignación Bancolombia");
  await admin.pg.getByRole("button", { name: "Marcar como pagado" }).click();
  for (let i = 0; i < 60 && (await fresh(o3.id)).status !== "CONFIRMADO"; i++) await sleep(250); // el formulario desaparece al confirmarse
  cur = await fresh(o3.id);
  assert.equal(cur.status, "CONFIRMADO");
  assert.equal(cur.paymentStatus, "PAGADO");
  assert.equal(cur.paymentMethod, "TRANSFERENCIA");
  assert.ok(cur.paidAt);
  const manual = cur.payments.filter((p) => p.provider === "MANUAL");
  assert.equal(manual.length, 1);
  assert.equal(manual[0].status, "APPROVED");
  assert.match(manual[0].reference, new RegExp(`^MANUAL-${o3.number}-[0-9a-f]{8}$`));
  assert.equal(Number(manual[0].amountInCents), o3.total * 100);
  const logE = cur.history.find((h) => h.kind === "ESTADO" && h.toStatus === "CONFIRMADO");
  assert.ok(logE && logE.userId && logE.userName && logE.customerVisible, "historial con autor");
  const logN = cur.history.find((h) => h.kind === "NOTA");
  assert.ok(logN && !logN.customerVisible && logN.note.includes("TRF-998877"));
  // segunda marcacion rechazada (pantalla vieja) y el formulario ya no aparece
  await other.locator("#offline-ref").fill("TRF-OTRA");
  await other.getByRole("button", { name: "Marcar como pagado" }).click();
  await other.getByRole("alert").filter({ hasText: "Solo se puede registrar el pago" }).waitFor();
  assert.equal((await fresh(o3.id)).payments.filter((p) => p.provider === "MANUAL").length, 1);
  await other.goto(adminOrder);
  t = await bodyText(other);
  assert.ok(!t.includes("Registrar pago fuera de línea") && t.includes("Pago: Transferencia") && t.includes("Transferencia · Aprobado"));
  // el cliente ve el metodo y el estado, sin la nota interna
  await cA.pg.goto(`${BASE}/cuenta/pedidos/${o3.number}`);
  t = await bodyText(cA.pg);
  assert.ok(t.includes("con Transferencia") && t.includes("Confirmado") && !t.includes("TRF-998877") && !t.includes("Bancolombia"));
  await rscCheck(cA.pg, `/cuenta/pedidos/${o3.number}`);
  // Wompi aprueba despues el pago pendiente: aviso de pago duplicado y el pedido no cambia
  const dupBefore = logCount(`Pago duplicado en ${o3.number}`);
  assert.equal(await approve(pendingRef, o3.total * 100, `tx-${o3.number}`), 200);
  cur = await fresh(o3.id);
  assert.equal(cur.paymentMethod, "TRANSFERENCIA");
  assert.equal(cur.status, "CONFIRMADO");
  if (dupBefore !== null) { await sleep(300); assert.equal(logCount(`Pago duplicado en ${o3.number}`) - dupBefore, 1, "aviso de pago duplicado"); }
  // un pedido ya pagado tampoco acepta pago fuera de linea desde el panel (sin formulario)
  await admin.pg.goto(`${BASE}/admin/pedidos/${oPaid.id}`);
  assert.equal(await admin.pg.getByRole("button", { name: "Marcar como pagado" }).count(), 0);
  ok("pago fuera de linea: CONFIRMADO con historial y autor, sin duplicar, Wompi posterior avisa Pago duplicado");

  // (10) Aviso de pedido listo para pago al convertir
  const mail = logCount(`Tu pedido ${o3.number} está listo para pago`);
  if (mail !== null) assert.ok(mail >= 1, "aviso de pedido listo para pago registrado");
  ok("aviso de pedido listo para pago al crear el pedido");

  await cA.ctx.close(); await admin.ctx.close();
} catch (e) {
  failed = true;
  console.error("FALLA:", e?.stack ?? e);
} finally {
  try {
    const cs = await db.customer.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = cs.map((c) => c.id);
    await db.order.deleteMany({ where: { customerId: { in: ids } } }); // cascada: lineas, pagos e historial
    await db.quoteRequest.deleteMany({ where: { id: { in: quoteIds } } });
    await db.address.deleteMany({ where: { customerId: { in: ids } } });
    await db.customer.deleteMany({ where: { id: { in: ids } } });
  } catch (e) { console.error("limpieza:", e); }
  await browser.close();
  await db.$disconnect();
  fakeApi.close();
}
console.log(failed ? "PEDIDOS-COTIZACION FAIL" : "PEDIDOS-COTIZACION OK");
process.exit(failed ? 1 : 0);
