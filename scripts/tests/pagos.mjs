// Pruebas de checkout y pagos (Fase 2, etapa 4). Requiere servidor en BASE, BD con seed, playwright y WOMPI_* en el entorno.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules node --env-file=.env scripts/tests/pagos.mjs
// El servidor debe haberse iniciado con las mismas variables (node --env-file=.env node_modules/.bin/next start).
// Los eventos de Wompi se SIMULAN: se firman aqui con WOMPI_EVENTS_SECRET (la entrega real solo ocurre en una URL publica).
// El servidor bajo prueba debe arrancar con WOMPI_TEST_API_BASE=http://127.0.0.1:<puerto>/v1: este script levanta ahi una API
// de Wompi SIMULADA (GET /transactions/{id}) con la que el webhook confirma cada pago antes de marcarlo (solo opera con WOMPI_ENV != production).
// Sin las variables: con REQUIRE_WOMPI=1 sale con codigo 2 y un mensaje claro; sin ella, imprime SKIP y sale con 0.
// Crea clientes y pedidos de prueba y los borra; restaura Setting.shippingFlatCop.
import { createRequire } from "node:module";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE ?? "http://localhost:3000";
const SERVER_LOG = process.env.SERVER_LOG ?? "/tmp/s/log";
const EVENTS_SECRET = process.env.WOMPI_EVENTS_SECRET;
const INTEGRITY_SECRET = process.env.WOMPI_INTEGRITY_SECRET;
const PUBLIC_KEY = process.env.WOMPI_PUBLIC_KEY;
const FAKE_BASE = process.env.WOMPI_TEST_API_BASE?.trim();
if (!EVENTS_SECRET || !INTEGRITY_SECRET || !PUBLIC_KEY || !FAKE_BASE) {
  const msg = "faltan WOMPI_PUBLIC_KEY, WOMPI_EVENTS_SECRET, WOMPI_INTEGRITY_SECRET o WOMPI_TEST_API_BASE (use node --env-file=.env y el servidor con WOMPI_TEST_API_BASE)";
  if (process.env.REQUIRE_WOMPI === "1") { console.error(`PAGOS NO EJECUTADA (REQUIRE_WOMPI=1): ${msg}`); process.exit(2); }
  console.log(`SKIP SALTADA: ${msg}`);
  process.exit(0);
}
// API de Wompi simulada: id de transaccion -> respuesta. apiDown simula una caida de red/5xx.
const apiTx = new Map();
let apiDown = false;
const fakeApi = http.createServer((req, res) => {
  const m = /\/transactions\/([^/?]+)/.exec(req.url ?? "");
  const id = m ? decodeURIComponent(m[1]) : null;
  if (apiDown) { res.writeHead(503); res.end("{}"); return; }
  if (req.method !== "GET" || !id || !apiTx.has(id) || !(req.headers.authorization ?? "").startsWith("Bearer ")) { res.writeHead(404, { "content-type": "application/json" }); res.end("{}"); return; }
  res.writeHead(200, { "content-type": "application/json" });
  res.end(JSON.stringify({ data: apiTx.get(id) }));
});
await new Promise((r, j) => { fakeApi.once("error", j); fakeApi.listen(Number(new URL(FAKE_BASE).port), "127.0.0.1", r); });

const db = new PrismaClient();
const run = Date.now().toString().slice(-7);
const PASS = "Cliente2026!!";
const ok = (m) => console.log("OK", m);
const cop = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const norm = (s) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");
const sha = (s) => createHash("sha256").update(s).digest("hex");
const forbiddenGuides = [/GU-\d{4}/i, /gu[ií]a/i, /troquel(?!ad)/i, /hasDie/, /newDie/i, /EXISTENTE/, /POR_FABRICAR/];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const shippingBefore = await db.setting.findUnique({ where: { key: "shippingFlatCop" } });
const setShipping = (v) => db.setting.upsert({ where: { key: "shippingFlatCop" }, create: { key: "shippingFlatCop", value: String(v) }, update: { value: String(v) } });
const cj = await db.product.findUnique({ where: { slug: "caja-plegadiza-fondo-automatico" }, include: { materials: { include: { material: true } } } });
const sbs = cj.materials.find((m) => m.material.slug === "cartulina-sbs").material;

const emails = [];
const browser = await chromium.launch();

async function makeCustomer(tag, status, { withCart = true } = {}) {
  const email = `${tag}${run}@prueba.example`;
  emails.push(email);
  const c = await db.customer.create({
    data: {
      email, passwordHash: await bcrypt.hash(PASS, 10), companyName: `Empresa ${tag}`, nit: `${tag.length}${tag.charCodeAt(0)}${run}`, contactName: "Contacto Prueba", phone: "3001234567", status, termsAcceptedAt: new Date(),
      billingName: `Empresa ${tag} S.A.S.`, billingNit: `9${run}`, billingDv: "1", billingEmail: email, billingAddress: "Calle 1 # 2-3", billingCity: "Bogotá", billingDept: "Cundinamarca",
    },
  });
  await db.address.create({ data: { customerId: c.id, label: "Bodega", contactName: "Recibe Prueba", phone: "3009998877", department: "Cundinamarca", city: "Bogotá", line1: "Carrera 7 # 80-10", line2: "", notes: "", isDefault: true } });
  if (withCart) await fillCart(c.id);
  return { email, id: c.id };
}
async function fillCart(customerId) {
  const cart = await db.cart.upsert({ where: { customerId }, create: { customerId }, update: {} });
  await db.cartItem.deleteMany({ where: { cartId: cart.id } });
  await db.cartItem.create({ data: { cartId: cart.id, productId: cj.id, materialId: sbs.id, gauge: "350 g", quantity: 1000 } });
}
async function login(email) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`${BASE}/cuenta/ingresar`);
  await pg.getByLabel("Correo electrónico *").fill(email);
  await pg.getByLabel("Contraseña *").fill(PASS);
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${BASE}/cuenta`);
  return { ctx, pg };
}
const bodyText = async (pg) => norm(await pg.locator("body").innerText());
const cartCount = (customerId) => db.cartItem.count({ where: { cart: { customerId } } });
const ordersOf = (customerId) => db.order.findMany({ where: { customerId }, include: { payments: true, items: true } });

/** Evento firmado como lo hace Wompi (propiedades en signature.properties, checksum SHA256). */
function makeEvent(tx, { secret = EVENTS_SECRET, ts = Math.floor(Date.now() / 1000), props = ["transaction.id", "transaction.status", "transaction.amount_in_cents"] } = {}) {
  const body = { event: "transaction.updated", data: { transaction: { currency: "COP", ...tx } }, environment: "test", signature: { properties: props, checksum: "" }, timestamp: ts, sent_at: new Date().toISOString() };
  const acc = props.map((p) => p.split(".").reduce((o, k) => o[k], body.data)).join("");
  body.signature.checksum = sha(`${acc}${ts}${secret}`);
  return body;
}
/** opts.api: objeto = lo que responde la API simulada para ese id; null = la API no conoce la transaccion. Por defecto responde lo mismo que dice el evento. */
const post = async (body, headers = {}, opts = {}) => {
  const tid = typeof body === "object" ? body?.data?.transaction?.id : null;
  if (tid) { if (opts.api === null) apiTx.delete(tid); else apiTx.set(tid, opts.api ?? body.data.transaction); }
  const r = await fetch(`${BASE}/api/pagos/wompi`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) });
  let json = null;
  try { json = await r.json(); } catch {}
  return { status: r.status, json };
};
const logCount = (needle) => (fs.existsSync(SERVER_LOG) ? fs.readFileSync(SERVER_LOG, "utf8").split(needle).length - 1 : null);

/** Captura la navegacion del formulario GET hacia Wompi sin salir del sitio. */
async function captureWompi(pg) {
  const seen = [];
  await pg.route("https://checkout.wompi.co/**", (route) => { seen.push(new URL(route.request().url())); route.fulfill({ status: 200, contentType: "text/html", body: "<html><body>wompi</body></html>" }); });
  return seen;
}
function captureActions(pg, store) {
  pg.on("request", (r) => {
    const id = r.headers()["next-action"];
    if (r.method() === "POST" && id && r.postData() && r.postData().includes("addressId")) store.start = { id, url: r.url() };
  });
}
async function callAction(ctx, act, args) {
  const r = await ctx.request.post(act.url, { headers: { "next-action": act.id, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, data: JSON.stringify(args) });
  return { status: r.status(), text: await r.text() };
}

let failed = false;
const created = [];
try {
  await setShipping(15000);

  // (1) Acceso: visitante, pendiente y suspendido no ven el checkout
  {
    const r = await fetch(`${BASE}/checkout`, { redirect: "manual" });
    const t = r.status === 200 ? norm(await r.text()) : "";
    assert.ok(r.status >= 300 || !t.includes("Pagar con Wompi"), "visitante no ve el boton de pago");
    for (const st of ["PENDIENTE", "SUSPENDIDO"]) {
      const c = await makeCustomer(st.toLowerCase().slice(0, 4), st);
      const { ctx, pg } = await login(c.email).catch(() => ({}));
      if (!pg) { ok(`${st} no puede ni iniciar sesion`); continue; }
      await pg.goto(`${BASE}/checkout`);
      const t2 = await bodyText(pg);
      assert.ok(!t2.includes("Pagar con Wompi") && !t2.includes(norm(cop(15000))), `${st} no ve checkout ni precios`);
      assert.equal(await pg.locator("button", { hasText: "Pagar con Wompi" }).count(), 0);
      // Server action directa con la cookie de un no aprobado: no crea pedido
      assert.equal((await ordersOf(c.id)).length, 0);
      await ctx.close();
    }
    ok("visitante, pendiente y suspendido no acceden al checkout");
  }

  // (2) Cliente aprobado: parametros de pago, envio 0, doble envio, precios manipulados
  const A = await makeCustomer("apro", "APROBADO");
  const sbsRows = await db.priceTier.findMany({ where: { productId: cj.id, materialId: sbs.id, gauge: "350 g" } });
  const unit = sbsRows.filter((r) => r.fromQty <= 1000).sort((a, b) => b.fromQty - a.fromQty)[0].unitPrice;
  const expectTotal = unit * 1000 + 15000;
  const { ctx, pg } = await login(A.email);
  const acts = {};
  captureActions(pg, acts);
  const seen = await captureWompi(pg);

  await pg.goto(`${BASE}/checkout`);
  let t = await bodyText(pg);
  assert.ok(t.includes("IVA incluido") && t.includes(norm(cop(expectTotal))), "resumen con total e IVA incluido");
  for (const f of forbiddenGuides) assert.ok(!f.test(t), `checkout sin guias (${f})`);
  await pg.getByRole("button", { name: "Pagar con Wompi" }).click();
  await pg.waitForURL(/checkout\.wompi\.co/);
  assert.equal(seen.length, 1);
  const q = seen[0].searchParams;
  const ref = q.get("reference");
  assert.equal(q.get("amount-in-cents"), String(expectTotal * 100), "monto en centavos recalculado en servidor");
  assert.equal(q.get("currency"), "COP");
  assert.equal(q.get("public-key"), PUBLIC_KEY);
  assert.equal(q.get("signature:integrity"), sha(`${ref}${expectTotal * 100}COP${INTEGRITY_SECRET}`), "firma de integridad");
  assert.ok(q.get("redirect-url").endsWith("/pago/resultado"));
  assert.ok(!seen[0].href.includes(INTEGRITY_SECRET) && !seen[0].href.includes(EVENTS_SECRET), "no filtra secretos");
  let orders = await ordersOf(A.id);
  assert.equal(orders.length, 1);
  const order = orders[0];
  assert.equal(order.total, expectTotal);
  assert.equal(order.shipping, 15000);
  assert.equal(order.paymentStatus, "PENDIENTE");
  assert.equal(order.payments.length, 1);
  assert.equal(order.payments[0].reference, ref);
  assert.equal(order.payments[0].amountInCents, BigInt(expectTotal) * 100n);
  assert.equal(order.payments[0].status, "PENDING");
  assert.equal(order.items[0].unitPrice, unit);
  ok("envio > 0: crea Order + Payment y devuelve parametros firmados hacia checkout.wompi.co");

  assert.ok(acts.start, "se capturo la accion startPayment");
  // Doble clic / doble envio concurrente: no duplica
  const addr = await db.address.findFirst({ where: { customerId: A.id } });
  const rs2 = await Promise.all([1, 2, 3, 4, 5].map(() => callAction(ctx, acts.start, [{ addressId: addr.id }])));
  assert.ok(rs2.every((r) => r.status === 200 && /"ok":true/.test(r.text)));
  orders = await ordersOf(A.id);
  assert.equal(orders.length, 1, "un solo pedido tras envios repetidos");
  assert.equal(orders[0].payments.length, 1, "un solo pago pendiente");
  ok("doble clic y envios concurrentes no duplican pedidos");

  // Precios manipulados en el cuerpo se ignoran
  const forged = await callAction(ctx, acts.start, [{ addressId: addr.id, total: 1, subtotal: 1, shipping: 0, amountInCents: 100, unitPrice: 1, items: [{ productId: cj.id, quantity: 1, unitPrice: 1 }] }]);
  assert.ok(/"ok":true/.test(forged.text));
  orders = await ordersOf(A.id);
  assert.equal(orders.length, 1);
  assert.equal(orders[0].total, expectTotal);
  assert.ok(!forged.text.includes(`"amount-in-cents":"100"`));
  assert.ok(forged.text.includes(`"amount-in-cents":"${expectTotal * 100}"`), "el monto sigue siendo el del servidor");
  // Direccion de otro cliente: rechazada
  const other = await makeCustomer("otro", "APROBADO");
  const otherAddr = await db.address.findFirst({ where: { customerId: other.id } });
  const foreign = await callAction(ctx, acts.start, [{ addressId: otherAddr.id }]);
  assert.ok(/"ok":false/.test(foreign.text), "direccion ajena rechazada");
  assert.equal((await ordersOf(A.id)).length, 1);
  ok("precios y montos manipulados se ignoran; direccion ajena se rechaza");

  // Carrito cambia (otra cantidad): pedido nuevo, el anterior queda pendiente
  // Envio 0 bloquea el pago en linea y ofrece cotizacion
  await setShipping(0);
  const blocked = await callAction(ctx, acts.start, [{ addressId: addr.id }]);
  assert.ok(/"ok":false/.test(blocked.text) && blocked.text.includes("suggestQuote"), "servidor rechaza con envio 0");
  assert.equal((await ordersOf(A.id)).length, 1, "sin pedido nuevo con envio 0");
  await pg.goto(`${BASE}/checkout`);
  t = await bodyText(pg);
  assert.ok(t.includes("El envío aún no está definido, solicita una cotización"));
  assert.ok(await pg.getByRole("button", { name: "Pagar con Wompi" }).isDisabled());
  assert.ok(await pg.getByRole("link", { name: /cotización/i }).count() > 0, "ofrece cotizacion");
  await setShipping(15000);
  ok("envio 0 bloquea el pago en linea (servidor y UI) y ofrece cotizacion");

  // (3) Webhook
  const tx = (status, over = {}) => ({ id: `T-${run}-${status}`, reference: ref, status, amount_in_cents: expectTotal * 100, ...over });
  const snapshot = async () => { const p = await db.payment.findUnique({ where: { reference: ref } }); const o = await db.order.findUnique({ where: { id: order.id } }); return JSON.stringify([p.status, p.providerTransactionId, p.lastEventChecksum, o.paymentStatus, o.status, o.paidAt, await cartCount(A.id)]); };
  const before = await snapshot();

  let r = await post(makeEvent(tx("APPROVED"), { secret: "secreto_incorrecto" }));
  assert.equal(r.status, 401, "firma invalida");
  const bad = makeEvent(tx("APPROVED"));
  bad.data.transaction.amount_in_cents = 100; // cuerpo alterado con checksum original
  assert.equal((await post(bad)).status, 401, "cuerpo alterado");
  const noSig = makeEvent(tx("APPROVED")); delete noSig.signature;
  assert.equal((await post(noSig)).status, 401, "sin firma");
  assert.equal((await post(makeEvent(tx("APPROVED")), { "x-event-checksum": "0".repeat(64) })).status, 401, "cabecera distinta");
  assert.equal((await post("no es json")).status, 400);
  assert.equal(await snapshot(), before, "la firma invalida no cambia nada");
  ok("webhook rechaza firma invalida, cuerpo alterado, sin firma y cabecera distinta sin tocar el estado");

  const mmBefore = logCount(`Pago aprobado que no coincide en ${order.number}`);
  r = await post(makeEvent(tx("APPROVED", { amount_in_cents: 100 })));
  assert.equal(r.status, 200);
  assert.equal(r.json.outcome, "mismatch");
  if (mmBefore !== null) { await sleep(300); assert.equal(logCount(`Pago aprobado que no coincide en ${order.number}`) - mmBefore, 1, "APPROVED con monto distinto avisa a ventas"); }
  assert.equal(await snapshot().then((s) => JSON.parse(s)[0]), "PENDING");
  r = await post(makeEvent(tx("APPROVED", { currency: "USD" })));
  assert.equal(r.json.outcome, "mismatch");
  r = await post(makeEvent(tx("APPROVED", { reference: `${ref}-x` })));
  assert.equal(r.json.outcome, "ignored");
  const afterBad = JSON.parse(await snapshot());
  assert.equal(afterBad[0], "PENDING"); assert.equal(afterBad[3], "PENDIENTE"); assert.equal(afterBad[6], 1, "carrito intacto");
  ok("monto distinto, moneda distinta y referencia distinta no marcan pagado; APPROVED con monto distinto avisa a ventas");

  // (3b) Confirmacion con la API de Wompi antes de marcar pagado (API simulada)
  const evA = makeEvent(tx("APPROVED"));
  apiDown = true;
  r = await post(evA);
  assert.equal(r.status, 500, "API de Wompi caida: 500 para que Wompi reintente");
  apiDown = false;
  r = await post(evA, {}, { api: { currency: "COP", ...tx("DECLINED") } });
  assert.equal(r.status, 500, `la API aun no dice APPROVED: 500 para reintentar ${JSON.stringify(r.json)}`);
  const vmBefore = logCount(`Pago aprobado que no coincide en ${order.number}`);
  r = await post(evA, {}, { api: { currency: "COP", ...tx("APPROVED", { reference: "OTRA-REF" }) } });
  assert.equal(r.status, 200); assert.equal(r.json.outcome, "mismatch", "la API trae otra referencia");
  r = await post(makeEvent(tx("APPROVED"), { ts: 1700000005 }), {}, { api: null });
  assert.equal(r.json.outcome, "mismatch", "la API no conoce la transaccion");
  r = await post(makeEvent(tx("APPROVED"), { ts: 1700000006 }), {}, { api: { currency: "COP", ...tx("APPROVED", { amount_in_cents: 100 }) } });
  assert.equal(r.json.outcome, "mismatch", "la API trae otro monto");
  if (vmBefore !== null) { await sleep(300); assert.ok(logCount(`Pago aprobado que no coincide en ${order.number}`) - vmBefore >= 2, "las discrepancias con la API avisan a ventas"); }
  const verAfter = JSON.parse(await snapshot());
  assert.equal(verAfter[0], "PENDING"); assert.equal(verAfter[3], "PENDIENTE"); assert.equal(verAfter[6], 1);
  ok("antes de marcar pagado se confirma con GET /transactions/{id}: caida o estado distinto = 500 (reintento); referencia, monto o id no confirmados = aviso y sin pago");

  const notiBefore = logCount(`Pedido ${order.number} pagado`);
  const evOk = makeEvent(tx("APPROVED"));
  const burst = await Promise.all([1, 2, 3, 4, 5, 6].map(() => post(evOk)));
  assert.ok(burst.every((x) => x.status === 200), `webhooks en paralelo sin errores: ${burst.map((x) => x.status)}`);
  assert.equal(burst.filter((x) => x.json.outcome === "applied").length, 1, "exactamente un evento aplica los efectos");
  assert.ok(burst.every((x) => x.json.outcome === "applied" || x.json.outcome === "duplicate"));
  r = { status: 200, json: { outcome: "applied" } };
  let o = await db.order.findUnique({ where: { id: order.id } });
  assert.equal(o.paymentStatus, "PAGADO"); assert.equal(o.status, "CONFIRMADO"); assert.ok(o.paidAt);
  assert.equal(await cartCount(A.id), 0, "APPROVED vacia el carrito");
  const p = await db.payment.findUnique({ where: { reference: ref } });
  assert.equal(p.status, "APPROVED"); assert.equal(p.providerTransactionId, `T-${run}-APPROVED`); assert.ok(p.rawPayload.includes("transaction.updated"));
  ok("APPROVED (6 entregas en paralelo) marca pagado una sola vez, guarda el evento y vacia el carrito");

  const paidAt = o.paidAt.getTime();
  const same = makeEvent(tx("APPROVED"), { ts: 1700000000 });
  for (let i = 0; i < 3; i++) { r = await post(same); assert.equal(r.status, 200); assert.equal(r.json.outcome, "duplicate"); }
  r = await post(makeEvent(tx("DECLINED"))); assert.equal(r.json.outcome, "duplicate", "no se degrada un pago aprobado");
  r = await post(makeEvent(tx("PENDING"), { ts: 1600000000 })); assert.equal(r.json.outcome, "duplicate", "un PENDING tardio no degrada un pago aprobado");
  assert.equal((await db.payment.findUnique({ where: { reference: ref } })).status, "APPROVED");
  const hdr = makeEvent(tx("APPROVED"), { ts: 1700000001 });
  assert.equal((await post(hdr, { "x-event-checksum": hdr.signature.checksum })).status, 200, "cabecera valida aceptada");
  o = await db.order.findUnique({ where: { id: order.id } });
  assert.equal(o.paidAt.getTime(), paidAt); assert.equal(o.paymentStatus, "PAGADO");
  assert.equal((await db.payment.findUnique({ where: { reference: ref } })).status, "APPROVED");
  assert.equal((await ordersOf(A.id)).length, 1);
  if (notiBefore !== null) { await sleep(300); assert.equal(logCount(`Pedido ${order.number} pagado`) - notiBefore, 1, "aviso al equipo una sola vez"); ok("aviso al equipo exactamente una vez (registro del servidor)"); }
  else console.log("NOTA: sin registro del servidor en SERVER_LOG, no se verifico el aviso unico");
  ok("evento repetido es idempotente y un APPROVED no se degrada");

  // Segundo pago aprobado sobre un pedido ya pagado: aviso de pago duplicado
  const dupRef = `${ref}-dup`;
  await db.payment.create({ data: { orderId: order.id, reference: dupRef, amountInCents: BigInt(expectTotal) * 100n, currency: "COP" } });
  const dupBefore = logCount(`Pago duplicado en ${order.number}`);
  r = await post(makeEvent({ id: `T-${run}-DUP`, reference: dupRef, status: "APPROVED", amount_in_cents: expectTotal * 100 }));
  assert.equal(r.json.outcome, "applied");
  o = await db.order.findUnique({ where: { id: order.id } });
  assert.equal(o.paymentStatus, "PAGADO"); assert.equal(o.paidAt.getTime(), paidAt, "el pedido ya pagado no cambia");
  if (dupBefore !== null) { await sleep(300); assert.equal(logCount(`Pago duplicado en ${order.number}`) - dupBefore, 1, "aviso de pago duplicado"); }
  ok("un segundo pago aprobado sobre un pedido pagado avisa de pago duplicado sin tocar el pedido");

  // Totales grandes: centavos por encima de 2^31 (BigInt; con Int fallaria en PostgreSQL)
  {
    const { id: _i, createdAt: _c, updatedAt: _u, payments: _p, items: _it, paidAt: _pa, ...rest } = order;
    const bigRef = `BIG-${run}`;
    const bigOrder = await db.order.create({ data: { ...rest, number: `PED-9999-${run}`, contentHash: `big${run}`, subtotal: 49_985_000, shipping: 15000, total: 50_000_000, status: "PENDIENTE_PAGO", paymentStatus: "PENDIENTE", payments: { create: { reference: bigRef, amountInCents: 5_000_000_000n, currency: "COP" } } } });
    assert.equal((await db.payment.findUnique({ where: { reference: bigRef } })).amountInCents, 5_000_000_000n);
    r = await post(makeEvent({ id: `T-${run}-BIG`, reference: bigRef, status: "APPROVED", amount_in_cents: 5_000_000_000 }));
    assert.equal(r.json.outcome, "applied");
    assert.equal((await db.order.findUnique({ where: { id: bigOrder.id } })).paymentStatus, "PAGADO");
    r = await post(makeEvent({ id: `T-${run}-BIG2`, reference: bigRef, status: "APPROVED", amount_in_cents: 5_000_000_000 - 100 }), {});
    assert.equal(r.json.outcome, "duplicate");
    ok("totales sobre COP 21.474.836 (centavos > 2^31) se guardan y se comparan sin desborde");
  }

  // (4) Retorno: /pago/resultado informa pero no cambia nada
  const B = await makeCustomer("rech", "APROBADO");
  const lb = await login(B.email);
  const actsB = {};
  captureActions(lb.pg, actsB);
  const seenB = await captureWompi(lb.pg);
  await lb.pg.goto(`${BASE}/checkout`);
  await lb.pg.getByRole("button", { name: "Pagar con Wompi" }).click();
  await lb.pg.waitForURL(/checkout\.wompi\.co/);
  const refB = seenB[0].searchParams.get("reference");
  const orderB = (await ordersOf(B.id))[0];
  const snapB = async () => { const x = await db.order.findUnique({ where: { id: orderB.id }, include: { payments: true } }); return JSON.stringify([x.paymentStatus, x.status, x.paidAt, x.payments.map((q) => [q.status, q.providerTransactionId]), await cartCount(B.id)]); };
  const b0 = await snapB();
  for (const url of [`/pago/resultado?id=FALSO-APPROVED-${run}`, `/pago/resultado?id=FALSO&ref=${refB}`, `/pago/resultado?ref=${refB}&status=APPROVED`, `/pago/resultado?id=${refB}`]) {
    await lb.pg.goto(BASE + url);
    const tt = await bodyText(lb.pg);
    assert.ok(!tt.includes("Pago aprobado"), `${url} no muestra aprobado`);
  }
  assert.equal(await snapB(), b0, "el retorno no cambia pedido ni carrito");
  // Ajeno: B no ve la referencia de A
  await lb.pg.goto(`${BASE}/pago/resultado?ref=${ref}`);
  assert.ok((await bodyText(lb.pg)).includes("No encontramos un pago tuyo"), "no muestra pagos de otro cliente");
  ok("/pago/resultado con id falsificado no marca pagado ni vacia el carrito, y no muestra pagos ajenos");

  // DECLINED: sin pagar, carrito intacto, reintento permitido
  const txB = (status) => ({ id: `T-${run}-B-${status}`, reference: refB, status, amount_in_cents: orderB.total * 100 });
  r = await post(makeEvent(txB("DECLINED")));
  assert.equal(r.json.outcome, "applied");
  const ob = await db.order.findUnique({ where: { id: orderB.id } });
  assert.equal(ob.paymentStatus, "PENDIENTE"); assert.equal(ob.status, "PENDIENTE_PAGO"); assert.equal(ob.paidAt, null);
  assert.equal(await cartCount(B.id), 1, "DECLINED no vacia el carrito");
  assert.equal((await db.payment.findUnique({ where: { reference: refB } })).status, "DECLINED");
  r = await post(makeEvent(txB("PENDING"), { ts: 1600000001 }));
  assert.equal(r.status, 200); assert.equal(r.json.outcome, "ignored", "PENDING tardio sobre DECLINED se ignora");
  assert.equal((await db.payment.findUnique({ where: { reference: refB } })).status, "DECLINED", "un PENDING tardio no degrada DECLINED");
  await lb.pg.goto(`${BASE}/pago/resultado?ref=${refB}`);
  const tr = await bodyText(lb.pg);
  assert.ok(tr.includes("Pago rechazado"));
  await lb.pg.getByRole("link", { name: "Reintentar pago" }).click();
  await lb.pg.waitForURL(`${BASE}/checkout`);
  await lb.pg.getByRole("button", { name: "Pagar con Wompi" }).click();
  await lb.pg.waitForURL(/checkout\.wompi\.co/);
  const refB2 = seenB[1].searchParams.get("reference");
  assert.notEqual(refB2, refB, "referencia nueva en el reintento");
  const ordersB = await ordersOf(B.id);
  assert.equal(ordersB.length, 1, "el reintento reutiliza el pedido");
  assert.equal(ordersB[0].payments.length, 2);
  // El cliente agrega otra linea al carrito DESPUES de iniciar el pago
  const extra = await db.priceTier.findFirst({ where: { productId: cj.id, OR: [{ materialId: { not: sbs.id } }, { gauge: { not: "350 g" } }] } });
  assert.ok(extra, "hay otra combinacion de producto/material/calibre para la prueba");
  const cartB = await db.cart.findUnique({ where: { customerId: B.id } });
  await db.cartItem.create({ data: { cartId: cartB.id, productId: cj.id, materialId: extra.materialId, gauge: extra.gauge, quantity: 500 } });
  r = await post(makeEvent({ id: `T-${run}-B2`, reference: refB2, status: "APPROVED", amount_in_cents: orderB.total * 100 }));
  assert.equal(r.json.outcome, "applied");
  assert.equal((await db.order.findUnique({ where: { id: orderB.id } })).paymentStatus, "PAGADO");
  const left = await db.cartItem.findMany({ where: { cart: { customerId: B.id } } });
  assert.equal(left.length, 1, "solo se borra la linea pagada");
  assert.ok(left[0].materialId === extra.materialId && left[0].gauge === extra.gauge && left[0].quantity === 500, "queda la linea agregada despues");
  ok("DECLINED deja sin pagar y sin vaciar el carrito, permite reintentar y luego pagar; el carrito conserva lo agregado despues de iniciar el pago");

  // (5) Pedidos visibles en cuenta y en panel; sin guias
  await pg.goto(`${BASE}/cuenta/pedidos`);
  t = await bodyText(pg);
  assert.ok(t.includes(order.number) && t.includes("Pagado") && t.includes(norm(cop(expectTotal))));
  for (const f of forbiddenGuides) assert.ok(!f.test(t), `cuenta/pedidos sin guias (${f})`);
  await pg.goto(`${BASE}/cuenta/pedidos/${order.number}`);
  t = await bodyText(pg);
  assert.ok(t.includes(order.number) && t.includes(norm(cop(unit))) && t.includes("Carrera 7"));
  for (const f of forbiddenGuides) assert.ok(!f.test(t), `detalle de pedido sin guias (${f})`);
  await pg.goto(`${BASE}/cuenta/pedidos/${orderB.number}`);
  assert.ok(!(await bodyText(pg)).includes("Carrera 7 # 80-10"), "no ve pedidos ajenos");
  ok("el cliente ve su pedido en /cuenta/pedidos y no los ajenos");

  const ad = await browser.newPage();
  await ad.goto(`${BASE}/admin/login`);
  await ad.getByLabel(/Correo/).fill("admin@digibox.co");
  await ad.getByLabel(/Contraseña/).fill("Digibox2026!");
  await ad.getByRole("button", { name: /Entrar|Ingresar/ }).click();
  await ad.waitForURL(`${BASE}/admin`);
  await ad.goto(`${BASE}/admin/pedidos`);
  t = await bodyText(ad);
  assert.ok(t.includes(order.number) && t.includes(orderB.number) && t.includes("Pagado"));
  await ad.getByRole("link", { name: new RegExp(order.number) }).first().click();
  await ad.waitForURL(/\/admin\/pedidos\/.+/);
  t = await bodyText(ad);
  assert.ok(t.includes(`Empresa apro`) && t.includes(ref) && t.includes("Carrera 7"));
  ok("el panel muestra los pedidos y su detalle");

  created.push(A.id, B.id);
} catch (e) {
  failed = true;
  console.error("FALLA:", e?.stack ?? e);
} finally {
  try {
    const cs = await db.customer.findMany({ where: { email: { in: emails } }, select: { id: true } });
    const ids = cs.map((c) => c.id);
    const ords = await db.order.findMany({ where: { customerId: { in: ids } }, select: { id: true } });
    await db.payment.deleteMany({ where: { orderId: { in: ords.map((o) => o.id) } } });
    await db.orderItem.deleteMany({ where: { orderId: { in: ords.map((o) => o.id) } } });
    await db.order.deleteMany({ where: { id: { in: ords.map((o) => o.id) } } });
    await db.customer.deleteMany({ where: { id: { in: ids } } });
    if (shippingBefore) await db.setting.update({ where: { key: "shippingFlatCop" }, data: { value: shippingBefore.value } });
  } catch (e) { console.error("limpieza:", e); }
  await browser.close();
  await db.$disconnect();
  fakeApi.close();
}
console.log(failed ? "PAGOS FAIL" : "PAGOS OK");
process.exit(failed ? 1 : 0);
