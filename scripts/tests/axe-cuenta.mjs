// axe sobre las pantallas de cliente y de panel nuevas. Requiere servidor, seed (cliente demo) y playwright + axe-core.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules AXE_PATH=/projects/sandbox/.qa/node_modules/axe-core/axe.min.js node scripts/tests/axe-cuenta.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const B = process.env.BASE ?? "http://localhost:3000";
const axeSrc = fs.readFileSync(process.env.AXE_PATH ?? "/projects/sandbox/.qa/node_modules/axe-core/axe.min.js", "utf8");
const browser = await chromium.launch();
let bad = 0;

async function scan(page, u) {
  await page.goto(B + u, { waitUntil: "networkidle" });
  await page.evaluate(axeSrc);
  const r = await page.evaluate(() => axe.run(document, { runOnly: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "best-practice"] }));
  bad += r.violations.length;
  console.log(page.viewportSize().width, u, "violaciones:", r.violations.length);
  for (const v of r.violations) console.log("  -", v.impact, v.id, v.nodes.slice(0, 3).map((n) => n.target.join(" ")).join(" | "));
  const ov = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (ov > 0) { console.log("  OVERFLOW", ov); bad++; }
}

for (const w of [1440, 375]) {
  const pg = await browser.newPage({ viewport: { width: w, height: 900 } });
  for (const u of ["/cuenta/registro", "/cuenta/ingresar"]) await scan(pg, u);
  await pg.goto(B + "/cuenta/ingresar");
  await pg.getByLabel("Correo electrónico *").fill("compras@aprobado.example");
  await pg.getByLabel("Contraseña *").fill("Cliente2026!!");
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(B + "/cuenta");
  for (const u of ["/cuenta", "/cuenta/perfil", "/cuenta/facturacion", "/cuenta/direcciones", "/cuenta/seguridad"]) await scan(pg, u);
  // Carrito y ficha con selector de compra (con una línea en el carrito; se quita al terminar)
  await scan(pg, "/producto/caja-plegadiza-fondo-automatico");
  await pg.getByRole("button", { name: "Agregar al carrito" }).click();
  await pg.getByText("Agregado a tu carrito.").waitFor();
  await scan(pg, "/carrito");
  await pg.getByRole("button", { name: /^Quitar/ }).first().click();
  await pg.getByText("Tu carrito está vacío.").waitFor();
  await scan(pg, "/carrito");
  const ad = await browser.newPage({ viewport: { width: w, height: 900 } });
  await ad.goto(B + "/admin/login");
  await ad.getByLabel(/Correo/).fill("admin@digibox.co");
  await ad.getByLabel(/Contraseña/).fill("Digibox2026!");
  await ad.getByRole("button", { name: /Entrar|Ingresar/ }).click();
  await ad.waitForURL(B + "/admin");
  for (const u of ["/admin", "/admin/clientes", "/admin/ajustes"]) await scan(ad, u);
  await ad.goto(B + "/admin/clientes");
  await ad.getByRole("link", { name: /Cajas Pendientes/ }).click();
  await ad.waitForURL(/\/admin\/clientes\/.+/);
  await scan(ad, new URL(ad.url()).pathname);
}
await browser.close();
console.log(bad ? "FAIL" : "AXE OK");
process.exit(bad ? 1 : 0);
