// Verifica que el sitio publico no revele guias/troqueles (HTML ni payload RSC).
// Uso: BASE=http://localhost:3000 node scripts/tests/no-guias.mjs
import { readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const seed = readFileSync(new URL("../../prisma/seed.ts", import.meta.url), "utf8");
const dieCodes = [...new Set(seed.match(/GU-\d{4}/g) ?? [])];
if (!dieCodes.length) throw new Error("No se encontraron codigos de guia en prisma/seed.ts");

const forbidden = [
  ...dieCodes.map((c) => ({ label: `codigo ${c}`, re: new RegExp(c, "i") })),
  { label: "guía", re: /gu[ií]a/i },
  { label: "troquel (guia)", re: /troquel(?!ad)/i },
  { label: "hasDie", re: /hasDie/ },
  { label: "needsNewDie/newDie", re: /newDie/i },
  { label: "EXISTENTE", re: /EXISTENTE/ },
  { label: "POR_FABRICAR", re: /POR_FABRICAR/ },
];

const get = async (p) => {
  const r = await fetch(BASE + p);
  return { status: r.status, body: await r.text() };
};

const sitemap = (await get("/sitemap.xml")).body;
const slugs = [...sitemap.matchAll(/\/producto\/([a-z0-9-]+)/g)].map((m) => m[1]);
if (!slugs.length) throw new Error("El sitemap no lista productos");
const paths = ["/", "/catalogo", "/materiales", "/como-trabajamos", "/cotizar", "/contacto", "/carrito", ...slugs.map((s) => `/producto/${s}`)];

let fails = 0;
for (const p of paths) {
  const { status, body } = await get(p);
  if (status !== 200) { console.error(`FALLA ${p}: HTTP ${status}`); fails++; continue; }
  // Incluye el payload RSC (self.__next_f), que viaja en el mismo HTML.
  for (const f of forbidden) {
    const m = body.match(f.re);
    if (m) { console.error(`FALLA ${p}: contiene ${f.label} ("${body.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, " ")}")`); fails++; }
  }
}

// Paginas de pago y pedidos: como visitante y como cliente aprobado (cliente demo del seed, con una linea en el carrito).
for (const p of ["/checkout", "/pago/resultado", "/cuenta/pedidos"]) {
  const { body } = await get(p);
  for (const f of forbidden) if (f.re.test(body)) { console.error(`FALLA ${p} (visitante): contiene ${f.label}`); fails++; }
}
// "Guía de transporte" (transportadora) es dato del cliente, no una guía de troquel: solo se tolera en el detalle del pedido.
const ORDER_DETAIL = /^\/cuenta\/pedidos\/[^/]+$/;
const scrub = (p, html) => (ORDER_DETAIL.test(p) ? html.replace(/Gu[ií]a de transporte/g, "") : html);
let authPaths = 0;
try {
  const { createRequire } = await import("node:module");
  const { chromium } = createRequire(import.meta.url)("playwright");
  const { PrismaClient } = createRequire(import.meta.url)("@prisma/client");
  const db = new PrismaClient();
  const cust = await db.customer.findUnique({ where: { email: "compras@aprobado.example" }, include: { addresses: true } });
  const prod = await db.product.findFirst({ where: { active: true }, include: { materials: true } });
  const cart = await db.cart.upsert({ where: { customerId: cust.id }, create: { customerId: cust.id }, update: {} });
  const hadItems = await db.cartItem.count({ where: { cartId: cart.id } });
  if (!hadItems) await db.cartItem.create({ data: { cartId: cart.id, productId: prod.id, materialId: prod.materials[0].materialId, gauge: "", quantity: prod.minOrderQty } });
  // Pedido demo despachado, con historial interno: su detalle tampoco puede revelar guias ni notas internas.
  const demo = await db.order.create({
    data: {
      number: "PED-0000-0077", customerId: cust.id, status: "DESPACHADO", paymentStatus: "PAGADO", paidAt: new Date(), shippedAt: new Date(), carrier: "Servientrega", trackingNumber: "TR-777",
      subtotal: 100000, shipping: 0, total: 100000, contentHash: "no-guias-demo",
      billingName: "Empaques Aprobados S.A.S.", billingNit: "900123456", billingEmail: "facturas@aprobado.example",
      contactName: "Laura", contactPhone: "3001112233", shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Antioquia", shipCity: "Medellín", shipLine1: "Calle 1 # 2-3",
      items: { create: [{ productName: "Caja demo", materialName: "Cartulina", quantity: 1000, unitPrice: 100, lineTotal: 100000, notes: "Medidas 10 x 10 x 5 cm" }] },
      history: { create: [{ kind: "ESTADO", fromStatus: "LISTO", toStatus: "DESPACHADO", customerVisible: true }, { kind: "NOTA", note: "NOTA-INTERNA-SECRETA troquel GU-0001", customerVisible: false, userId: "u-secreto", userName: "Interno" }] },
    },
  });
  // Pedido nacido de una cotizacion con guia asignada y "guia nueva": el cliente no debe ver nada de eso (pendiente de pago, con boton de pago).
  const die = await db.die.findFirst({ orderBy: { code: "asc" } });
  const quote = await db.quoteRequest.create({
    data: {
      number: 9_999_001, status: "APROBADA", name: "Laura", phone: "3001112233", email: "compras@aprobado.example", customerId: cust.id,
      items: { create: [{ productId: prod.id, productName: "Caja de cotizacion", materialId: prod.materials[0].materialId, quantity: 1000, customSize: "Medidas 9 x 9 x 4 cm", dieId: die.id, needsNewDie: true }] },
    },
  });
  const demoQ = await db.order.create({
    data: {
      number: "PED-0000-0078", customerId: cust.id, source: "COTIZACION", quoteId: quote.id, status: "PENDIENTE_PAGO", subtotal: 150000, shipping: 10000, total: 160000, contentHash: "no-guias-cot",
      billingName: "Empaques Aprobados S.A.S.", billingNit: "900123456", billingEmail: "facturas@aprobado.example",
      contactName: "Laura", contactPhone: "3001112233", shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Antioquia", shipCity: "Medellín", shipLine1: "Calle 1 # 2-3",
      items: { create: [{ productName: "Caja de cotizacion", productCode: prod.code, materialName: "Cartulina", quantity: 1000, unitPrice: 150, lineTotal: 150000, notes: "Medidas 9 x 9 x 4 cm" }] },
      history: { create: [{ kind: "ESTADO", toStatus: "PENDIENTE_PAGO", note: "Pedido creado desde la cotización #9999001", customerVisible: true, userName: "Interno" }] },
    },
  });
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  await pg.goto(BASE + "/cuenta/ingresar");
  await pg.getByLabel("Correo electrónico *").fill("compras@aprobado.example");
  await pg.getByLabel("Contraseña *").fill("Cliente2026!!");
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(BASE + "/cuenta");
  for (const p of ["/checkout", "/pago/resultado", "/cuenta/pedidos", "/carrito", `/cuenta/pedidos/${demo.number}`, `/cuenta/pedidos/${demoQ.number}`]) {
    await pg.goto(BASE + p, { waitUntil: "networkidle" });
    const html = scrub(p, await pg.content());
    authPaths++;
    for (const f of forbidden) if (f.re.test(html)) { console.error(`FALLA ${p} (cliente): contiene ${f.label}`); fails++; }
    if (p.includes(demoQ.number)) {
      const rsc = scrub(p, await (await pg.context().request.get(BASE + p, { headers: { RSC: "1" } })).text());
      for (const re of [new RegExp(die.code, "i"), new RegExp(die.name.slice(0, 12), "i"), /Interno/, /dieId/, /needsNewDie/]) if (re.test(html) || re.test(rsc)) { console.error(`FALLA pedido de cotizacion: filtra ${re}`); fails++; }
      if (!html.includes("Pagar con Wompi") || !html.includes("Medidas 9 x 9 x 4 cm")) { console.error("FALLA pedido de cotizacion: falta boton de pago o medidas"); fails++; }
    }
    if (p.includes(demo.number)) {
      if (!html.includes("TR-777")) { console.error("FALLA detalle: no muestra la guia de transporte"); fails++; }
      // El payload RSC tambien: se pide la ruta con la cabecera RSC desde el contexto autenticado.
      const rsc = scrub(p, await (await pg.context().request.get(BASE + p, { headers: { RSC: "1" } })).text());
      for (const bad of ["NOTA-INTERNA-SECRETA", "u-secreto", "Interno", ...forbidden.map((f) => f.re)]) {
        if (typeof bad === "string" ? (html.includes(bad) || rsc.includes(bad)) : (bad.test(rsc) || bad.test(html))) { console.error(`FALLA detalle: filtra ${String(bad)}`); fails++; }
      }
    }
  }
  for (const o of [demo, demoQ]) await db.order.delete({ where: { id: o.id } });
  await db.quoteRequest.delete({ where: { id: quote.id } });
  if (!hadItems) await db.cartItem.deleteMany({ where: { cartId: cart.id } });
  await browser.close();
  await db.$disconnect();
} catch (e) {
  console.error("FALLA revision autenticada:", e?.message ?? e);
  fails++;
}
console.log(`${paths.length + 3 + authPaths} paginas revisadas, ${fails} fallas`);
process.exit(fails ? 1 : 0);
