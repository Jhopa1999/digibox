// Pruebas del panel: imagenes del inicio y cambio de contrasena interna.
// Requiere servidor en BASE, BD con seed y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules node scripts/tests/panel.mjs
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { writeFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const sharp = require("sharp");

const BASE = process.env.BASE ?? "http://localhost:3000";
const db = new PrismaClient();
const EMAIL = "admin@digibox.co";
const PASS = "Digibox2026!";
const NEW = "NuevaClave2026!!";
const ok = (m) => console.log("OK", m);

const dir = mkdtempSync(path.join(tmpdir(), "digibox-"));
const png = path.join(dir, "hero.png");
writeFileSync(png, await sharp({ create: { width: 800, height: 600, channels: 3, background: "#2a7a5a" } }).png().toBuffer());

const browser = await chromium.launch();
const original = await db.user.findUnique({ where: { email: EMAIL } });
let failed = false;

async function login(pg, pass) {
  await pg.goto(`${BASE}/admin/login`);
  await pg.getByLabel("Correo").fill(EMAIL);
  await pg.getByLabel("Contraseña").fill(pass);
  await pg.getByRole("button", { name: "Ingresar" }).click();
}
async function changePw(pg, cur, next, confirm = next) {
  await pg.goto(`${BASE}/admin/cuenta`);
  await pg.getByLabel("Contraseña actual").fill(cur);
  await pg.getByLabel("Nueva contraseña", { exact: true }).fill(next);
  await pg.getByLabel("Confirmar nueva contraseña").fill(confirm);
  await pg.getByRole("button", { name: "Cambiar contraseña" }).click();
}
const homeHtml = async () => (await fetch(`${BASE}/`)).text();

try {
  const pg = await (await browser.newContext()).newPage();
  await login(pg, PASS);
  await pg.waitForURL(`${BASE}/admin`);
  ok("login admin demo");

  // Cambio de contrasena
  await changePw(pg, "incorrecta-123", NEW);
  await pg.getByText("La contraseña actual no es correcta.").waitFor();
  assert.equal((await db.user.findUnique({ where: { email: EMAIL } })).passwordHash, original.passwordHash);
  ok("actual incorrecta falla y no cambia el hash");

  await changePw(pg, PASS, "corta");
  await pg.waitForTimeout(300);
  assert.equal((await db.user.findUnique({ where: { email: EMAIL } })).passwordHash, original.passwordHash);
  ok("nueva demasiado corta se rechaza");

  await changePw(pg, PASS, PASS);
  await pg.getByText("distinta de la actual").waitFor();
  await changePw(pg, PASS, NEW, NEW + "x");
  await pg.getByText("no coincide").waitFor();
  ok("igual a la actual y confirmacion distinta se rechazan");

  // segunda sesion que debe invalidarse
  const other = await (await browser.newContext()).newPage();
  await login(other, PASS);
  await other.waitForURL(`${BASE}/admin`);

  await pg.waitForTimeout(1200); // iat del JWT tiene resolucion de segundos
  await changePw(pg, PASS, NEW);
  await pg.getByText("Contraseña actualizada.").waitFor();
  await pg.goto(`${BASE}/admin`);
  assert.equal(new URL(pg.url()).pathname, "/admin", "la sesion actual sigue valida");
  ok("cambio con la actual correcta funciona y mantiene la sesion");

  await other.goto(`${BASE}/admin`);
  assert.match(other.url(), /\/admin\/login/);
  ok("otras sesiones se invalidan");

  const fresh = await (await browser.newContext()).newPage();
  await login(fresh, PASS);
  await fresh.getByText("Correo o contraseña incorrectos.").waitFor();
  await login(fresh, NEW);
  await fresh.waitForURL(`${BASE}/admin`);
  ok("login con la nueva funciona y con la anterior no");

  // Imagenes del inicio
  assert.equal(await db.homeImage.count(), 0);
  const featuredKey = (await db.productImage.findFirst({ where: { product: { featured: true } }, orderBy: { sortOrder: "asc" }, include: { asset: true } }))?.asset.key;
  assert.ok(featuredKey);
  assert.ok((await homeHtml()).includes(featuredKey), "sin imagenes del panel el inicio usa destacados");
  ok("sin imagenes del panel el inicio usa destacados");

  await pg.goto(`${BASE}/admin/inicio`);
  await pg.locator("#file-0").setInputFiles(png);
  await pg.locator("#alt-0").fill("Foto principal de prueba");
  await pg.getByRole("button", { name: "Guardar" }).first().click();
  await pg.getByRole("button", { name: "Quitar imagen" }).waitFor();
  const h0 = await db.homeImage.findUnique({ where: { slot: 0 }, include: { asset: true } });
  assert.ok(h0);
  let html = await homeHtml();
  assert.ok(html.includes(h0.asset.key), "el inicio referencia la imagen subida");
  assert.ok(html.includes("Foto principal de prueba"));
  ok("imagen subida al slot 0 aparece en el inicio con su alt");

  // cambiar
  await pg.locator("#file-0").setInputFiles(png);
  await pg.getByRole("button", { name: "Guardar" }).first().click();
  for (let i = 0; i < 40 && (await db.homeImage.findUnique({ where: { slot: 0 } })).assetId === h0.assetId; i++) await pg.waitForTimeout(250);
  const h0b = await db.homeImage.findUnique({ where: { slot: 0 }, include: { asset: true } });
  assert.notEqual(h0b.asset.key, h0.asset.key);
  assert.equal(await db.mediaAsset.count({ where: { id: h0.assetId } }), 0, "el archivo anterior se elimina");
  assert.ok((await homeHtml()).includes(h0b.asset.key));
  ok("cambiar la imagen reemplaza y limpia la anterior");

  // quitar
  await pg.getByRole("button", { name: "Quitar imagen" }).click();
  await pg.waitForFunction(() => !document.body.innerText.includes("Quitar imagen"));
  assert.equal(await db.homeImage.count(), 0);
  assert.equal(await db.mediaAsset.count({ where: { id: h0b.assetId } }), 0);
  html = await homeHtml();
  assert.ok(!html.includes(h0b.asset.key));
  assert.ok(html.includes(featuredKey));
  ok("quitar la imagen vuelve a destacados");
} catch (e) {
  failed = true;
  console.error("FALLO", e);
} finally {
  // restaurar admin de prueba
  await db.user.update({ where: { email: EMAIL }, data: { passwordHash: original.passwordHash, passwordChangedAt: original.passwordChangedAt } });
  await db.homeImage.deleteMany();
  await browser.close();
  await db.$disconnect();
}
if (failed) process.exit(1);
console.log("panel.mjs OK");
