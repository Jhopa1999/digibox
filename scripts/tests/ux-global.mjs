// UX global: sin desborde horizontal 320-1440 (sitio y panel), orden de encabezados en /catalogo,
// inicio vacío sin marcos vacíos y sección de casos oculta/visible según haya testimonios activos.
// Requiere servidor en BASE, BD con seed y playwright. Restaura los datos que modifica.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const BASE = process.env.BASE ?? "http://localhost:3000";
const db = new PrismaClient();
const ok = (m) => console.log("OK", m);
const browser = await chromium.launch();
const WIDTHS = [320, 390, 768, 1024, 1440];
let failed = false;
const restoreIds = [];
let homeImages = [];
try {
  // 1. Desborde horizontal en rutas públicas
  const publicRoutes = ["/", "/catalogo", "/materiales", "/como-trabajamos", "/contacto", "/cotizar", "/cuenta/registro", "/cuenta/ingresar", "/carrito", "/producto/no-existe"];
  for (const w of WIDTHS) {
    const pg = await browser.newPage({ viewport: { width: w, height: 800 } });
    for (const r of publicRoutes) {
      await pg.goto(BASE + r, { waitUntil: "networkidle" });
      const over = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `desborde de ${over}px en ${r} a ${w}px`);
    }
    await pg.close();
  }
  ok(`sin desborde horizontal en ${publicRoutes.length} rutas públicas a ${WIDTHS.join("/")}px`);

  // 2. Desborde en el panel
  const ctx = await browser.newContext();
  const ad = await ctx.newPage();
  await ad.goto(`${BASE}/admin/login`);
  await ad.getByLabel("Correo").fill("admin@digibox.co");
  await ad.getByLabel("Contraseña").fill("Digibox2026!");
  await ad.getByRole("button", { name: "Ingresar" }).click();
  await ad.waitForURL(/\/admin(?!\/login)/);
  const adminRoutes = ["/admin", "/admin/productos", "/admin/categorias", "/admin/materiales", "/admin/guias", "/admin/cotizaciones", "/admin/clientes", "/admin/pedidos", "/admin/inicio", "/admin/ajustes", "/admin/casos", "/admin/cuenta"];
  for (const w of WIDTHS) {
    await ad.setViewportSize({ width: w, height: 800 });
    for (const r of adminRoutes) {
      await ad.goto(BASE + r, { waitUntil: "networkidle" });
      const over = await ad.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      assert.ok(over <= 0, `desborde de ${over}px en ${r} a ${w}px`);
    }
  }
  ok(`sin desborde horizontal en ${adminRoutes.length} pantallas del panel a ${WIDTHS.join("/")}px`);

  // 3. Orden de encabezados en el catálogo (sin saltos de nivel)
  const pg = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  await pg.goto(`${BASE}/catalogo`, { waitUntil: "networkidle" });
  const levels = await pg.$$eval("main h1, main h2, main h3, main h4", (els) => els.map((e) => Number(e.tagName[1])));
  assert.ok(levels.length > 1 && levels[0] === 1, "el catálogo empieza con h1");
  levels.forEach((l, i) => { if (i) assert.ok(l - levels[i - 1] <= 1, `salto de encabezado ${levels[i - 1]} -> ${l} en /catalogo`); });
  ok("encabezados del catálogo sin saltos de nivel");

  // 4. Casos/testimonios: oculto sin activos, visible con uno activo
  await db.testimonial.updateMany({ data: { active: false } });
  await pg.goto(BASE, { waitUntil: "networkidle" });
  assert.equal(await pg.getByText("Lo que dicen quienes nos compran").count(), 0, "sin testimonios activos la sección no aparece");
  const t = await db.testimonial.create({ data: { quote: "Texto de prueba automatizada", author: "Prueba", company: "Prueba S.A.S.", active: true } });
  restoreIds.push(t.id);
  await pg.goto(BASE, { waitUntil: "networkidle" });
  assert.equal(await pg.getByText("Lo que dicen quienes nos compran").count(), 1, "con un testimonio activo aparece");
  await db.testimonial.delete({ where: { id: t.id } });
  restoreIds.length = 0;
  ok("sección de casos oculta sin activos y visible con uno");

  // 5. Inicio vacío: sin productos activos ni imágenes, no hay cajas vacías ni "0 referencias"
  homeImages = await db.homeImage.findMany();
  const active = await db.product.findMany({ where: { active: true }, select: { id: true } });
  await db.homeImage.deleteMany();
  await db.product.updateMany({ data: { active: false } });
  for (const w of [390, 1440]) {
    await pg.setViewportSize({ width: w, height: 900 });
    await pg.goto(BASE, { waitUntil: "networkidle" });
    assert.equal(await pg.getByText(/\b0 referencias/).count(), 0, "no muestra '0 referencias'");
    assert.equal(await pg.locator("main h1").count(), 1);
    const over = await pg.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok(over <= 0, "sin desborde en inicio vacío");
    const emptyBoxes = await pg.$$eval("main img", (imgs) => imgs.filter((i) => i.complete && i.naturalWidth === 0).length);
    assert.equal(emptyBoxes, 0, "sin imágenes rotas en inicio vacío");
  }
  await db.product.updateMany({ where: { id: { in: active.map((p) => p.id) } }, data: { active: true } });
  for (const h of homeImages) await db.homeImage.create({ data: { slot: h.slot, assetId: h.assetId, alt: h.alt } }).catch(() => {});
  homeImages = [];
  ok("inicio vacío sin '0 referencias', sin imágenes rotas ni desborde");
} catch (e) {
  failed = true;
  console.error("FALLO", e.message);
} finally {
  for (const id of restoreIds) await db.testimonial.delete({ where: { id } }).catch(() => {});
  await browser.close();
  await db.$disconnect();
}
process.exit(failed ? 1 : 0);
