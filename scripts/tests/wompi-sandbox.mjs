// Prueba contra el sandbox REAL de Wompi (https://sandbox.wompi.co/v1) con el servidor local de la app.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules node --env-file=.env scripts/tests/wompi-sandbox.mjs
// Sin llaves: imprime SKIP y sale con 0; con REQUIRE_WOMPI=1 sale con codigo 2 y un mensaje claro.
// El servidor debe correr SIN WOMPI_TEST_API_BASE: el webhook confirma cada pago con GET /transactions/{id} en el sandbox REAL.
// Requiere WOMPI_ENV=sandbox, WOMPI_PUBLIC_KEY, WOMPI_PRIVATE_KEY, WOMPI_EVENTS_SECRET y WOMPI_INTEGRITY_SECRET en el entorno
// (el servidor debe haberse iniciado con las mismas variables). No guarda ni imprime llaves.
//
// QUE ES REAL y QUE ES SIMULADO (se imprime al final):
//  REAL: consulta del comercio, tokenizacion de tarjetas de prueba, creacion de transacciones con firma de integridad,
//        estado final de la transaccion y consulta por referencia en Wompi.
//  REAL tambien: la confirmacion que hace el webhook con GET /transactions/{id} antes de marcar pagado.
//  SIMULADO: la ENTREGA del evento. Wompi solo envia eventos a una URL publica registrada y localhost no lo es.
//        El script consulta la transaccion real y la reenvia al webhook local como evento firmado con WOMPI_EVENTS_SECRET.
//        Tambien es simulado el paso del navegador en checkout.wompi.co (se intercepta el formulario; no se usa el Web Checkout).
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);

const need = ["WOMPI_PUBLIC_KEY", "WOMPI_PRIVATE_KEY", "WOMPI_EVENTS_SECRET", "WOMPI_INTEGRITY_SECRET"];
const missing = need.filter((n) => !process.env[n]?.trim());
if (missing.length || (process.env.WOMPI_ENV ?? "sandbox") !== "sandbox") {
  const msg = `${missing.length ? `faltan ${missing.join(", ")}` : "WOMPI_ENV no es sandbox"}. Use node --env-file=.env con llaves de sandbox.`;
  // REQUIRE_WOMPI=1 (modo estricto, p. ej. CI): una prueba que no se ejecuta es un fallo, no un exito.
  if (process.env.REQUIRE_WOMPI === "1") { console.error(`WOMPI-SANDBOX NO EJECUTADA (REQUIRE_WOMPI=1): ${msg}`); process.exit(2); }
  console.log(`SKIP SALTADA: ${msg}`);
  process.exit(0);
}
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE ?? "http://localhost:3000";
const API = "https://sandbox.wompi.co/v1";
const PUB = process.env.WOMPI_PUBLIC_KEY.trim();
const PRIV = process.env.WOMPI_PRIVATE_KEY.trim();
const EVENTS = process.env.WOMPI_EVENTS_SECRET.trim();
const INTEG = process.env.WOMPI_INTEGRITY_SECRET.trim();
const sha = (s) => createHash("sha256").update(s).digest("hex");
const db = new PrismaClient();
const run = Date.now().toString().slice(-7);
const PASS = "Cliente2026!!";
const real = [];
const simulated = [];
const ok = (kind, m) => { (kind === "REAL" ? real : simulated).push(m); console.log(`OK [${kind}]`, m); };

async function wompi(path, { method = "GET", key = null, body } = {}) {
  const r = await fetch(API + path, { method, headers: { "content-type": "application/json", ...(key ? { authorization: `Bearer ${key}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json = null;
  try { json = JSON.parse(text); } catch {}
  return { status: r.status, json, text };
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const shippingBefore = await db.setting.findUnique({ where: { key: "shippingFlatCop" } });
const cj = await db.product.findUnique({ where: { slug: "caja-plegadiza-fondo-automatico" }, include: { materials: { include: { material: true } } } });
const sbs = cj.materials.find((m) => m.material.slug === "cartulina-sbs").material;
const browser = await chromium.launch();
const email = `sandbox${run}@prueba.example`;
let failed = false;
const report = [];

/** Crea un pedido con la app real (UI) y devuelve los parametros que enviaria al Web Checkout. */
async function createOrderViaApp(tag) {
  const e = `${tag}${run}@prueba.example`;
  const c = await db.customer.create({
    data: {
      email: e, passwordHash: await bcrypt.hash(PASS, 10), companyName: `Empresa ${tag}`, nit: `7${run}${tag.charCodeAt(3)}${tag.charCodeAt(4)}`, contactName: "Contacto Sandbox", phone: "3001234567", status: "APROBADO", termsAcceptedAt: new Date(),
      billingName: "Empresa Sandbox S.A.S.", billingNit: `9${run}`, billingDv: "1", billingEmail: e, billingAddress: "Calle 1 # 2-3", billingCity: "Bogotá", billingDept: "Cundinamarca",
    },
  });
  await db.address.create({ data: { customerId: c.id, label: "Bodega", contactName: "Recibe", phone: "3009998877", department: "Cundinamarca", city: "Bogotá", line1: "Carrera 7 # 80-10", line2: "", notes: "", isDefault: true } });
  const cart = await db.cart.create({ data: { customerId: c.id } });
  await db.cartItem.create({ data: { cartId: cart.id, productId: cj.id, materialId: sbs.id, gauge: "350 g", quantity: 1000 } });
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  const seen = [];
  await pg.route("https://checkout.wompi.co/**", (route) => { seen.push(new URL(route.request().url())); route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>wompi</body></html>" }); });
  await pg.goto(`${BASE}/cuenta/ingresar`);
  await pg.getByLabel("Correo electrónico *").fill(e);
  await pg.getByLabel("Contraseña *").fill(PASS);
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${BASE}/cuenta`);
  await pg.goto(`${BASE}/checkout`);
  await pg.getByRole("button", { name: "Pagar con Wompi" }).click();
  await pg.waitForURL(/checkout\.wompi\.co/);
  await ctx.close();
  const q = seen[0].searchParams;
  const order = await db.order.findFirst({ where: { customerId: c.id }, include: { payments: true } });
  return { customerId: c.id, order, params: Object.fromEntries(q.entries()) };
}

async function freshAcceptance() {
  const m = await wompi(`/merchants/${PUB}`);
  assert.equal(m.status, 200, `merchants HTTP ${m.status}`);
  return m.json.data.presigned_acceptance.acceptance_token;
}

/** Transaccion de punta a punta con tarjeta de prueba, sobre los parametros que genero la app. */
async function payWithCard(params, card) {
  const acceptance = await freshAcceptance(); // el token de aceptacion es de un solo uso
  const tok = await wompi("/tokens/cards", { method: "POST", key: PUB, body: { number: card, cvc: "123", exp_month: "12", exp_year: "39", card_holder: "Prueba Digibox" } });
  assert.equal(tok.status, 201, `tokenizacion HTTP ${tok.status}`);
  const token = tok.json.data.id;
  const amount = Number(params["amount-in-cents"]);
  const tx = await wompi("/transactions", {
    method: "POST", key: PUB,
    body: { acceptance_token: acceptance, amount_in_cents: amount, currency: params.currency, signature: params["signature:integrity"], customer_email: email, reference: params.reference, payment_method: { type: "CARD", token, installments: 1 } },
  });
  assert.equal(tx.status, 201, `transaccion HTTP ${tx.status} ${tx.text.slice(0, 300)}`);
  const id = tx.json.data.id;
  let cur = tx.json.data;
  for (let i = 0; i < 20 && cur.status === "PENDING"; i++) {
    await sleep(1500);
    const g = await wompi(`/transactions/${id}`);
    cur = g.json.data;
  }
  return cur;
}

/** Reenvia al webhook local la transaccion consultada en Wompi, como evento firmado (entrega SIMULADA). */
async function forwardEvent(tx, { secret = EVENTS } = {}) {
  const ts = Math.floor(Date.now() / 1000);
  const body = {
    event: "transaction.updated", data: { transaction: tx }, environment: "test",
    signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum: "" },
    timestamp: ts, sent_at: new Date().toISOString(),
  };
  body.signature.checksum = sha(`${tx.id}${tx.status}${tx.amount_in_cents}${ts}${secret}`);
  const r = await fetch(`${BASE}/api/pagos/wompi`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return { status: r.status, json: await r.json().catch(() => null) };
}

try {
  await db.setting.upsert({ where: { key: "shippingFlatCop" }, create: { key: "shippingFlatCop", value: "15000" }, update: { value: "15000" } });

  // (1) Comercio y token de aceptacion
  const m = await wompi(`/merchants/${PUB}`);
  assert.equal(m.status, 200, `merchants HTTP ${m.status}`);
  const acceptance = m.json.data.presigned_acceptance.acceptance_token;
  assert.ok(acceptance);
  report.push(`comercio: ${m.json.data.name ?? "(sin nombre)"}; metodos: ${(m.json.data.accepted_payment_methods ?? []).join(",")}; monedas: ${(m.json.data.accepted_currencies ?? []).join(",")}`);
  ok("REAL", "GET /merchants/<llave publica>: comercio y acceptance_token");

  // (2) APPROVED
  const A = await createOrderViaApp("sbxok");
  assert.equal(A.params["signature:integrity"], sha(`${A.params.reference}${A.params["amount-in-cents"]}COP${INTEG}`));
  ok("REAL", `pedido ${A.order.number} creado con la app (checkout real, parametros firmados); el salto a checkout.wompi.co se intercepta`);
  const txA = await payWithCard(A.params, "4242424242424242");
  assert.equal(txA.status, "APPROVED", `esperaba APPROVED, llego ${txA.status} ${txA.status_message ?? ""}`);
  assert.equal(txA.reference, A.params.reference);
  assert.equal(txA.amount_in_cents, Number(A.params["amount-in-cents"]));
  report.push(`APPROVED: transaccion ${txA.id}, estado ${txA.status}, ${txA.amount_in_cents} centavos ${txA.currency}`);
  ok("REAL", "tarjeta 4242 4242 4242 4242: tokenizacion + transaccion con firma de integridad de la app -> APPROVED");
  const byRef = await wompi(`/transactions?reference=${encodeURIComponent(A.params.reference)}`, { key: PRIV });
  assert.equal(byRef.status, 200);
  const found = (byRef.json.data ?? []).find((t) => t.id === txA.id);
  assert.ok(found && found.status === "APPROVED", "GET /transactions?reference= devuelve la transaccion aprobada");
  ok("REAL", "GET /transactions?reference=<referencia del pedido> devuelve la transaccion aprobada");

  // Retorno al sitio: la pagina de resultado informa pero no marca pagado
  const before = await db.order.findUnique({ where: { id: A.order.id } });
  assert.equal(before.paymentStatus, "PENDIENTE");
  // Evento con firma incorrecta: rechazado
  assert.equal((await forwardEvent(txA, { secret: "secreto_incorrecto" })).status, 401);
  assert.equal((await db.order.findUnique({ where: { id: A.order.id } })).paymentStatus, "PENDIENTE");
  const ev = await forwardEvent(txA);
  assert.equal(ev.status, 200);
  assert.equal(ev.json.outcome, "applied");
  const afterA = await db.order.findUnique({ where: { id: A.order.id } });
  assert.equal(afterA.paymentStatus, "PAGADO");
  assert.equal(await db.cartItem.count({ where: { cart: { customerId: A.customerId } } }), 0);
  const pay = await db.payment.findUnique({ where: { reference: A.params.reference } });
  assert.equal(pay.status, "APPROVED"); assert.equal(pay.providerTransactionId, txA.id);
  assert.equal((await forwardEvent(txA)).json.outcome, "duplicate");
  ok("SIMULADO", "entrega del evento: la transaccion real consultada se reenvia firmada al webhook local -> pedido PAGADO, carrito vacio, repetido = duplicate");

  // (3) DECLINED
  const D = await createOrderViaApp("sbxno");
  const txD = await payWithCard(D.params, "4111111111111111");
  assert.equal(txD.status, "DECLINED", `esperaba DECLINED, llego ${txD.status}`);
  report.push(`DECLINED: transaccion ${txD.id}, estado ${txD.status}`);
  ok("REAL", "tarjeta 4111 1111 1111 1111: transaccion real -> DECLINED");
  const evD = await forwardEvent(txD);
  assert.equal(evD.json.outcome, "applied");
  const oD = await db.order.findUnique({ where: { id: D.order.id } });
  assert.equal(oD.paymentStatus, "PENDIENTE");
  assert.equal(await db.cartItem.count({ where: { cart: { customerId: D.customerId } } }), 1);
  assert.equal((await db.payment.findUnique({ where: { reference: D.params.reference } })).status, "DECLINED");
  ok("SIMULADO", "entrega del evento DECLINED: pedido sin pagar y carrito intacto");

  // (4) La firma de integridad de la app la acepta Wompi; una alterada se rechaza (REAL)
  const E = await createOrderViaApp("sbxbad");
  const badTx = await wompi("/transactions", {
    method: "POST", key: PUB,
    body: { acceptance_token: await freshAcceptance(), amount_in_cents: Number(E.params["amount-in-cents"]), currency: "COP", signature: "0".repeat(64), customer_email: email, reference: E.params.reference, payment_method: { type: "CARD", token: (await wompi("/tokens/cards", { method: "POST", key: PUB, body: { number: "4242424242424242", cvc: "123", exp_month: "12", exp_year: "39", card_holder: "Prueba" } })).json.data.id, installments: 1 } },
  });
  assert.ok(badTx.status >= 400 && badTx.status < 500, `firma alterada deberia rechazarse, HTTP ${badTx.status}`);
  ok("REAL", `Wompi rechaza una firma de integridad alterada (HTTP ${badTx.status})`);
} catch (e) {
  failed = true;
  console.error("FALLA:", e?.stack ?? e);
} finally {
  try {
    const cs = await db.customer.findMany({ where: { email: { startsWith: "sbx", endsWith: `${run}@prueba.example` } }, select: { id: true } });
    const ids = cs.map((c) => c.id);
    const ords = (await db.order.findMany({ where: { customerId: { in: ids } }, select: { id: true } })).map((o) => o.id);
    await db.payment.deleteMany({ where: { orderId: { in: ords } } });
    await db.orderItem.deleteMany({ where: { orderId: { in: ords } } });
    await db.order.deleteMany({ where: { id: { in: ords } } });
    await db.customer.deleteMany({ where: { id: { in: ids } } });
    if (shippingBefore) await db.setting.update({ where: { key: "shippingFlatCop" }, data: { value: shippingBefore.value } });
  } catch (e) { console.error("limpieza:", e); }
  await browser.close();
  await db.$disconnect();
}
console.log("\n=== Resultados ===");
for (const r of report) console.log(" ", r);
console.log("REAL contra sandbox.wompi.co:");
for (const r of real) console.log("  -", r);
console.log("SIMULADO:");
for (const r of simulated) console.log("  -", r);
console.log(failed ? "WOMPI-SANDBOX FAIL" : "WOMPI-SANDBOX OK");
process.exit(failed ? 1 : 0);
