// Avisos flash con URL limpia (panel) y "Compra por uso" (categorias con usos opcionales).
// Requiere servidor en BASE, BD con seed y playwright.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const BASE = process.env.BASE ?? "http://localhost:3000";
const db = new PrismaClient();
const ok = (m) => console.log("OK", m);
const browser = await chromium.launch();
let failed = false;
try {
  const pg = await (await browser.newContext()).newPage();
  await pg.goto(`${BASE}/admin/login`);
  await pg.getByLabel("Correo").fill("admin@digibox.co");
  await pg.getByLabel("Contraseña").fill("Digibox2026!");
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(/\/admin(?!\/login)/);

  // error: URL limpia, aviso visible una sola vez
  await pg.goto(`${BASE}/admin/casos`);
  await pg.locator("#quote").evaluate((el) => { el.removeAttribute("required"); el.value = ""; });
  await pg.getByRole("button", { name: /Agregar|Guardar/ }).first().click();
  await pg.getByRole("alert").filter({ hasText: "Escribe el texto" }).waitFor();
  assert.ok(!pg.url().includes("?"), `URL sin parametros: ${pg.url()}`);
  await pg.waitForTimeout(500);
  await pg.reload();
  assert.equal(await pg.getByText("Escribe el texto del caso").count(), 0, "el aviso no reaparece al recargar");
  ok("aviso de error en /admin/casos con URL limpia y de un solo uso");

  // compra por uso: oculta sin datos, visible al definir uso, filtra el catalogo
  const cat = await db.category.findFirst({ where: { active: true, products: { some: { active: true } } } });
  await db.category.updateMany({ data: { useCase: "" } });
  const home0 = await (await fetch(BASE + "/")).text();
  assert.ok(!home0.includes("Compra por uso"), "sin usos no hay seccion");
  await pg.goto(`${BASE}/admin/categorias`);
  await pg.locator("summary", { hasText: cat.name }).first().click();
  await pg.locator(`details:has(summary:has-text("${cat.name}")) input[name=useCase]`).first().fill("Repostería, Regalos y eventos");
  await pg.locator(`details:has(summary:has-text("${cat.name}")) button:has-text("Guardar")`).first().click();
  await pg.waitForFunction(async () => true);
  for (let i = 0; i < 40 && !(await db.category.count({ where: { useCase: { not: "" } } })); i++) await new Promise((r) => setTimeout(r, 250));
  const home1 = await (await fetch(BASE + "/")).text();
  assert.ok(home1.includes("Compra por uso") && home1.includes("uso=reposteria"), "inicio muestra el uso");
  await pg.goto(`${BASE}/catalogo?uso=reposteria`);
  await pg.getByRole("list", { name: "Filtros activos" }).waitFor();
  { const t = await pg.locator("body").innerText(); assert.ok(t.includes("Uso: Repostería"), "chip de uso activo: " + t.slice(0, 400)); }
  await pg.getByRole("status").filter({ hasText: /producto/ }).waitFor();
  const n = await pg.locator('a[href^="/producto/"]').count();
  assert.ok(n > 0, "el uso lista productos de su categoria");
  await pg.goto(`${BASE}/catalogo?uso=no-existe`);
  await pg.getByRole("status").filter({ hasText: /producto/ }).waitFor();
  assert.ok((await pg.locator('a[href^="/producto/"]').count()) > 0, "uso desconocido se ignora");
  ok("compra por uso: oculta sin datos, administrable y filtra el catalogo");
  await db.category.updateMany({ data: { useCase: "" } });
} catch (e) { failed = true; console.error(e); } finally { await browser.close(); await db.$disconnect(); }
process.exit(failed ? 1 : 0);
