// Editores estructurados del panel (especificaciones, etiquetas, tramos de precio), subida multiple de imagenes,
// confirmacion al eliminar, resumen con pendientes y ausencia de desborde a 390px.
// Requiere servidor en BASE, BD con seed y playwright.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import path from "node:path";
import os from "node:os";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const sharp = require("sharp");
const BASE = process.env.BASE ?? "http://localhost:3000";
const db = new PrismaClient();
const ok = (m) => console.log("OK", m);
const dir = mkdtempSync(path.join(os.tmpdir(), "ed-"));
const pngs = [];
for (const [i, c] of ["#2a7a5a", "#7a2a2a", "#2a2a7a"].entries()) {
  const f = path.join(dir, `foto-${i}.png`);
  writeFileSync(f, await sharp({ create: { width: 640, height: 480, channels: 3, background: c } }).png().toBuffer());
  pngs.push(f);
}
const browser = await chromium.launch();
let failed = false;
try {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 } });
  const pg = await ctx.newPage();
  const noOverflow = async (label) => {
    const w = await pg.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    assert.ok(w[0] <= w[1], `${label}: desborde horizontal ${w}`);
  };
  await pg.goto(`${BASE}/admin/login`);
  await pg.getByLabel("Correo").fill("admin@digibox.co");
  await pg.getByLabel("Contraseña").fill("Digibox2026!");
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(/\/admin(?!\/login)/);
  await pg.getByRole("heading", { name: "Resumen" }).waitFor();
  await noOverflow("resumen");
  ok("resumen sin desborde a 390px");

  const product = await db.product.findFirst({ where: { active: true, materials: { some: {} } }, include: { materials: true }, orderBy: { code: "asc" } });
  assert.ok(product);
  const before = JSON.parse(product.specs);
  const beforeColors = JSON.parse(product.colors);

  // Especificaciones y etiquetas: cargan lo existente, serializan al mismo formato
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  await noOverflow("producto");
  for (let i = 0; i < before.length; i++) {
    assert.equal(await pg.getByLabel(`Especificación ${i + 1}`, { exact: true }).inputValue(), before[i].label);
    assert.equal(await pg.getByLabel(`Valor de la especificación ${i + 1}`, { exact: true }).inputValue(), before[i].value);
  }
  await pg.getByRole("button", { name: "Agregar especificación" }).click();
  const n = before.length + 1;
  await pg.getByLabel(`Especificación ${n}`, { exact: true }).fill("Acabado: prueba");
  await pg.getByLabel(`Valor de la especificación ${n}`, { exact: true }).fill("Mate");
  const colors = pg.getByLabel("Colores disponibles");
  await colors.fill("Verde prueba");
  await colors.press("Enter");
  await colors.fill("Rojo prueba,");
  await pg.getByRole("button", { name: "Quitar Verde prueba" }).waitFor();
  await pg.getByRole("button", { name: "Guardar producto" }).click();
  await pg.getByRole("status").filter({ hasText: /guardad/i }).first().waitFor();
  const after = await db.product.findUnique({ where: { id: product.id } });
  const specs = JSON.parse(after.specs);
  assert.deepEqual(specs.slice(0, before.length), before, "las especificaciones previas no cambian");
  assert.deepEqual(specs[before.length], { label: "Acabado prueba", value: "Mate" }, "los dos puntos de la etiqueta se descartan");
  assert.deepEqual(JSON.parse(after.colors), [...beforeColors, "Verde prueba", "Rojo prueba"]);
  ok("especificaciones y etiquetas: carga, edicion y mismo formato guardado");

  // Quitar fila y etiqueta
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  await pg.getByRole("button", { name: `Quitar fila ${n}` }).click();
  await pg.getByRole("button", { name: "Quitar Verde prueba" }).click();
  await pg.getByRole("button", { name: "Quitar Rojo prueba" }).click();
  await pg.getByRole("button", { name: "Guardar producto" }).click();
  await pg.getByRole("status").filter({ hasText: /guardad/i }).first().waitFor();
  const restored = await db.product.findUnique({ where: { id: product.id } });
  assert.deepEqual(JSON.parse(restored.specs), before);
  assert.deepEqual(JSON.parse(restored.colors), beforeColors);
  ok("quitar filas y etiquetas restaura los datos");

  // Tramos de precio
  const mat = product.materials[0].materialId;
  const tiersBefore = await db.priceTier.findMany({ where: { productId: product.id, materialId: mat, gauge: "" }, orderBy: { fromQty: "asc" } });
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  await pg.getByRole("heading", { name: "Precios por volumen" }).waitFor();
  const first = pg.getByRole("group", { name: "Todos los calibres" }).first();
  for (let i = 0; i < tiersBefore.length; i++) {
    assert.equal(await first.getByLabel(`Desde cantidad, tramo ${i + 1}`).inputValue(), String(tiersBefore[i].fromQty));
    assert.equal(await first.getByLabel(`Precio unitario COP, tramo ${i + 1}`).inputValue(), String(tiersBefore[i].unitPrice));
  }
  await first.getByRole("button", { name: "Agregar tramo" }).click();
  const t = tiersBefore.length + 1;
  const dupQty = tiersBefore.length ? String(tiersBefore[0].fromQty) : "777";
  await first.getByLabel(`Desde cantidad, tramo ${t}`).fill(dupQty);
  await first.getByLabel(`Precio unitario COP, tramo ${t}`).fill("999");
  if (tiersBefore.length) {
    await pg.getByRole("button", { name: "Guardar precios" }).click();
    await first.getByRole("alert").filter({ hasText: "repetida" }).waitFor();
    assert.equal(await db.priceTier.count({ where: { productId: product.id, materialId: mat, gauge: "", unitPrice: 999 } }), 0, "cantidad repetida no se guarda");
    ok("tramos: cantidad repetida se bloquea en cliente");
  }
  const newQty = String(Math.max(0, ...tiersBefore.map((x) => x.fromQty)) + 12345);
  await first.getByLabel(`Desde cantidad, tramo ${t}`).fill(newQty);
  await pg.getByText("$ 999", { exact: false }).first().waitFor();
  await pg.getByRole("button", { name: "Guardar precios" }).click();
  await pg.getByRole("status").filter({ hasText: "Precios guardados" }).waitFor();
  const saved = await db.priceTier.findFirst({ where: { productId: product.id, materialId: mat, gauge: "", fromQty: Number(newQty) } });
  assert.equal(saved?.unitPrice, 999);
  assert.equal(await db.priceTier.count({ where: { productId: product.id, materialId: mat, gauge: "" } }), tiersBefore.length + 1);
  ok("tramos: carga, validacion y guardado con el formato existente");
  // incompleto: el navegador lo bloquea
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  const f2 = pg.getByRole("group", { name: "Todos los calibres" }).first();
  const total = tiersBefore.length + 1;
  await f2.getByLabel(`Precio unitario COP, tramo ${total}`).fill("");
  await pg.getByRole("button", { name: "Guardar precios" }).click();
  assert.equal(await f2.getByLabel(`Precio unitario COP, tramo ${total}`).evaluate((e) => e.validity.valueMissing), true);
  await f2.getByRole("button", { name: `Quitar tramo ${total}` }).click();
  await pg.getByRole("button", { name: "Guardar precios" }).click();
  await pg.getByRole("status").filter({ hasText: "Precios guardados" }).waitFor();
  assert.equal(await db.priceTier.count({ where: { productId: product.id, materialId: mat, gauge: "" } }), tiersBefore.length);
  ok("tramos: incompleto bloquea y quitar tramo lo elimina");

  // Subida multiple (arrastrar y soltar usa el mismo input)
  const initialIds = (await db.productImage.findMany({ where: { productId: product.id } })).map((x) => x.id);
  const imgs0 = initialIds.length;
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  await pg.locator("#dz-files").setInputFiles(pngs);
  assert.equal(await pg.getByRole("list", { name: "Fotografías por subir" }).getByRole("listitem").count(), 3, "vista previa de 3");
  await pg.getByRole("button", { name: "Quitar foto-2.png" }).click();
  await pg.getByRole("button", { name: /Subir fotografías \(2\)/ }).click();
  await pg.waitForFunction(() => !document.body.innerText.includes("Subiendo"), null, { timeout: 30000 });
  await pg.waitForTimeout(500);
  assert.equal(await db.productImage.count({ where: { productId: product.id } }), imgs0 + 2, "se suben 2 imagenes de una vez");
  ok("subida multiple con vista previa y quitar antes de subir");

  // Reordenar, portada y eliminar con confirmacion
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  const order = async () => (await db.productImage.findMany({ where: { productId: product.id }, orderBy: { sortOrder: "asc" } })).map((x) => x.id);
  const o1 = await order();
  const last = o1[o1.length - 1];
  await pg.getByRole("button", { name: "Subir", exact: true }).last().click();
  await pg.waitForTimeout(800);
  const o2 = await order();
  assert.equal(o2[o2.length - 2], last, "subir mueve la ultima imagen una posicion");
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  await pg.getByRole("button", { name: "Hacer principal" }).last().click();
  await pg.waitForTimeout(800);
  assert.equal((await db.productImage.findMany({ where: { productId: product.id, isPrimary: true } })).length, 1);
  await pg.goto(`${BASE}/admin/productos/${product.id}`);
  await pg.waitForLoadState("networkidle");
  let dialogs = 0;
  pg.once("dialog", (d) => { dialogs++; d.dismiss(); });
  await pg.getByRole("button", { name: "Eliminar", exact: true }).last().click();
  await pg.waitForTimeout(600);
  assert.equal(dialogs, 1);
  assert.equal(await db.productImage.count({ where: { productId: product.id } }), imgs0 + 2, "cancelar no elimina");
  pg.once("dialog", (d) => d.accept());
  await pg.getByRole("button", { name: "Eliminar", exact: true }).last().click();
  await pg.waitForTimeout(1000);
  assert.equal(await db.productImage.count({ where: { productId: product.id } }), imgs0 + 1, "aceptar elimina");
  // limpiar las imagenes de prueba
  await db.productImage.deleteMany({ where: { productId: product.id, id: { notIn: initialIds } } });
  if (initialIds.length) await db.productImage.updateMany({ where: { id: initialIds[0] }, data: { isPrimary: true } });
  ok("reordenar, portada y eliminar con confirmacion");

  // Guias siguen siendo internas y con el mismo gestor
  const die = await db.die.findFirst();
  if (die) {
    await pg.goto(`${BASE}/admin/guias/${die.id}`);
    await pg.locator("#dz-files").waitFor({ state: "attached" });
    await noOverflow("guia");
    const anon = await fetch(`${BASE}/admin/guias/${die.id}`, { redirect: "manual" });
    assert.ok(anon.status >= 300 && anon.status < 400, "la guia exige sesion");
    ok("guias: gestor de imagenes presente y ruta protegida");
  }

  // Pagina de materiales y 390px
  const mt = await db.material.findFirst();
  await pg.goto(`${BASE}/admin/materiales/${mt.id}`);
  await noOverflow("material");
  for (const p of ["/admin/productos", "/admin/cotizaciones", "/admin/pedidos", "/admin/clientes", "/admin/categorias", "/admin/inicio"]) {
    await pg.goto(BASE + p);
    await noOverflow(p);
  }
  ok("panel sin desborde horizontal a 390px");
} catch (e) { failed = true; console.error(e); } finally { await browser.close(); await db.$disconnect(); }
process.exit(failed ? 1 : 0);
