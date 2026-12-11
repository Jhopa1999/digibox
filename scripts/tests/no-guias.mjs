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
  const browser = await chromium.launch();
  const pg = await browser.newPage();
  await pg.goto(BASE + "/cuenta/ingresar");
  await pg.getByLabel("Correo electrónico *").fill("compras@aprobado.example");
  await pg.getByLabel("Contraseña *").fill("Cliente2026!!");
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(BASE + "/cuenta");
  for (const p of ["/checkout", "/pago/resultado", "/cuenta/pedidos", "/carrito"]) {
    await pg.goto(BASE + p, { waitUntil: "networkidle" });
    const html = await pg.content();
    authPaths++;
    for (const f of forbidden) if (f.re.test(html)) { console.error(`FALLA ${p} (cliente): contiene ${f.label}`); fails++; }
  }
  if (!hadItems) await db.cartItem.deleteMany({ where: { cartId: cart.id } });
  await browser.close();
  await db.$disconnect();
} catch (e) {
  console.error("FALLA revision autenticada:", e?.message ?? e);
  fails++;
}
console.log(`${paths.length + 3 + authPaths} paginas revisadas, ${fails} fallas`);
process.exit(fails ? 1 : 0);
