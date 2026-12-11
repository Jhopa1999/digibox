// Panel: tipo y medidas (mm) del visor 3D. Guarda, valida limites y rechaza negativos/vacios; la sugerencia desde
// "Medidas" no escribe sola; un producto sin datos 3D sigue funcionando. Requiere servidor en BASE, BD con seed y playwright.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const BASE = process.env.BASE ?? "http://localhost:3000";
const db = new PrismaClient();
const ok = (m) => console.log("OK", m);
const browser = await chromium.launch();
let failed = false, original = null;
try {
  const pg = await (await browser.newContext({ viewport: { width: 1000, height: 900 } })).newPage();
  await pg.goto(`${BASE}/admin/login`);
  await pg.getByLabel("Correo").fill("admin@digibox.co");
  await pg.getByLabel("Contraseña").fill("Digibox2026!");
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(/\/admin(?!\/login)/);

  const product = await db.product.findFirst({ where: { code: "CJ-001" } });
  assert.ok(product);
  original = { box3dType: product.box3dType, boxLength: product.boxLength, boxWidth: product.boxWidth, boxHeight: product.boxHeight };
  assert.equal(original.box3dType, "tuck");
  assert.deepEqual([original.boxLength, original.boxWidth, original.boxHeight], [200, 150, 80]);
  ok("seed trae tipo y medidas");

  const url = `${BASE}/admin/productos/${product.id}`;
  const fill = async (type, l, w, h) => {
    await pg.getByLabel("Tipo de caja").selectOption(type);
    await pg.getByLabel("Largo (mm)").fill(l);
    await pg.getByLabel("Ancho (mm)").fill(w);
    await pg.getByLabel("Alto (mm)").fill(h);
  };
  const save = async () => { await pg.getByRole("button", { name: "Guardar producto" }).click(); };
  const rejects = async (type, l, w, h, re) => {
    await pg.goto(url);
    await fill(type, l, w, h);
    await save();
    await pg.getByRole("alert").filter({ hasText: re }).waitFor();
    const now = await db.product.findUnique({ where: { id: product.id } });
    assert.deepEqual([now.box3dType, now.boxLength, now.boxWidth, now.boxHeight], [original.box3dType, original.boxLength, original.boxWidth, original.boxHeight], "no debe guardar datos invalidos");
  };

  await pg.goto(url);
  assert.equal(await pg.getByLabel("Tipo de caja").inputValue(), "tuck");
  assert.equal(await pg.getByLabel("Largo (mm)").inputValue(), "200");
  ok("el formulario carga lo guardado");

  await rejects("tuck", "-5", "150", "80", /Largo 3D/);
  await rejects("tuck", "9", "150", "80", /Largo 3D/);
  await rejects("tuck", "200", "1501", "80", /Ancho 3D/);
  await rejects("tuck", "200", "150", "abc", /Alto 3D/);
  await rejects("tuck", "200", "", "80", /Ancho 3D.*obligatorio/);
  ok("rechaza negativos, fuera de limites, texto y medidas faltantes");

  await pg.goto(url);
  await fill("mailer", "320,5", "240", "110");
  await save();
  await pg.getByText("Cambios guardados.").first().waitFor();
  let now = await db.product.findUnique({ where: { id: product.id } });
  assert.deepEqual([now.box3dType, now.boxLength, now.boxWidth, now.boxHeight], ["mailer", 320.5, 240, 110]);
  ok("guarda tipo y medidas validas (coma decimal)");

  // Sugerencia: no escribe sola
  await pg.goto(url);
  await fill("tuck", "", "", "");
  await pg.getByLabel("Medidas", { exact: true }).fill("12 x 8 x 4 cm");
  await pg.getByRole("button", { name: /Sugerir desde/ }).click();
  await pg.getByText("Sugerencia: 120 x 80 x 40 mm").waitFor();
  assert.equal(await pg.getByLabel("Largo (mm)").inputValue(), "");
  await pg.getByRole("button", { name: "Usar sugerencia" }).click();
  assert.equal(await pg.getByLabel("Largo (mm)").inputValue(), "120");
  assert.equal(await pg.getByLabel("Alto (mm)").inputValue(), "40");
  ok("la sugerencia solo se aplica al pedirlo");

  // Sin 3D: se guardan sin medidas y la ficha publica sigue funcionando
  await pg.goto(url);
  await fill("", "", "", "");
  await save();
  await pg.getByText("Cambios guardados.").first().waitFor();
  now = await db.product.findUnique({ where: { id: product.id } });
  assert.deepEqual([now.box3dType, now.boxLength, now.boxWidth, now.boxHeight], ["", null, null, null]);
  const r = await pg.goto(`${BASE}/producto/${product.slug}`);
  assert.equal(r.status(), 200);
  ok("producto sin datos 3D guarda y la ficha publica responde");
} catch (e) { failed = true; console.error(e); } finally {
  if (original) await db.product.updateMany({ where: { code: "CJ-001" }, data: original });
  await browser.close(); await db.$disconnect();
}
process.exit(failed ? 1 : 0);
