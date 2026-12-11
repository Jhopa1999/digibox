// Visor 3D de cajas: boton condicional, carga bajo demanda, canvas WebGL sin errores, cambio de material,
// modal accesible, sin desborde 320-1440, sin precios/codigos/guias. SHOTS=1 guarda capturas en docs/cajas-3d/.
// Requiere servidor en BASE, BD con seed y playwright.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const BASE = process.env.BASE ?? "http://localhost:3000";
const SHOTS = process.env.SHOTS === "1";
const OUT = new URL("../../docs/cajas-3d/", import.meta.url).pathname;
if (SHOTS) mkdirSync(OUT, { recursive: true });
const ok = (m) => console.log("OK", m);
const ARGS = ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"];
const PRODUCTS = [
  ["caja-plegadiza-fondo-automatico", "tuck"],
  ["caja-de-envio-ecommerce", "mailer"],
  ["caja-de-regalo-con-tapa", "lid-base"],
  ["bolsa-con-asa-mediana", "briefcase"],
];
const NO3D = ["sobre-carta-con-solapa", "estuche-plastico-transparente"];

const browser = await chromium.launch({ args: ARGS });
let failed = false;
const settle = (pg) => pg.waitForTimeout(700);
try {
  // 1. Boton solo con tipo y medidas
  const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
  const pg = await ctx.newPage();
  for (const [slug] of PRODUCTS) {
    await pg.goto(`${BASE}/producto/${slug}`);
    assert.equal(await pg.getByTestId("box3d-open").count(), 1, `boton en ${slug}`);
  }
  for (const slug of NO3D) {
    await pg.goto(`${BASE}/producto/${slug}`);
    assert.equal(await pg.getByTestId("box3d-open").count(), 0, `sin boton en ${slug}`);
  }
  ok("boton solo en productos con tipo y medidas");

  // 2. Bundle 3D fuera de la carga inicial
  const reqs = [];
  const p2 = await ctx.newPage();
  p2.on("request", (r) => reqs.push(r.url()));
  await p2.goto(`${BASE}/producto/caja-plegadiza-fondo-automatico`, { waitUntil: "networkidle" });
  const before = reqs.length;
  const chunks = async () => (await p2.evaluate(() => performance.getEntriesByType("resource").map((e) => e.name))).filter((u) => u.includes("/_next/static/chunks/"));
  const initial = new Set(await chunks());
  const sizes = {};
  // El chunk 3D contiene el codigo de three (WebGLRenderer); no debe estar entre los iniciales.
  for (const u of initial) {
    const t = await (await fetch(u)).text();
    assert.ok(!/WebGLRenderer/.test(t), `three en carga inicial: ${u}`);
    sizes[u] = t.length;
  }
  await p2.getByTestId("box3d-open").click();
  await p2.getByTestId("box3d-canvas").waitFor();
  const after = new Set(await chunks());
  const added = [...after].filter((u) => !initial.has(u));
  assert.ok(added.length > 0 && reqs.length > before, "al abrir se descargan chunks nuevos");
  let has3d = false;
  for (const u of added) if (/WebGLRenderer/.test(await (await fetch(u)).text())) has3d = true;
  assert.ok(has3d, "el chunk 3D se descarga al abrir");
  await p2.close();
  ok("el bundle 3D solo se descarga al tocar el boton");

  // 3. Visor: canvas WebGL sin errores de consola, material, modal accesible
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning" && /webgl|three/i.test(m.text()) && !/THREE\.Clock: This module has been deprecated/.test(m.text())) errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  for (const [slug, type] of PRODUCTS) {
    await page.goto(`${BASE}/producto/${slug}`);
    const open = page.getByTestId("box3d-open");
    await open.click();
    const dlg = page.getByTestId("box3d-dialog");
    await dlg.waitFor();
    await page.locator('[data-testid="box3d-canvas"][data-ready="true"]').waitFor({ timeout: 20000 });
    assert.equal(await page.locator('[data-testid="box3d-canvas"] canvas').count(), 1, `canvas WebGL ${type}`);
    const px = await page.evaluate(() => { const c = document.querySelector('[data-testid="box3d-canvas"] canvas'); return [c.width, c.height]; });
    assert.ok(px[0] > 100 && px[1] > 100, "canvas con tamano");
    // accesibilidad
    assert.equal(await dlg.getAttribute("role"), "dialog");
    assert.equal(await dlg.getAttribute("aria-modal"), "true");
    const name = await dlg.evaluate((el) => document.getElementById(el.getAttribute("aria-labelledby")).textContent);
    assert.match(name, /Vista 3D/);
    assert.ok(await dlg.evaluate((el) => el.contains(document.activeElement)), "foco dentro del dialogo");
    // el foco queda atrapado
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Tab");
      assert.ok(await dlg.evaluate((el) => el.contains(document.activeElement)), "foco atrapado");
    }
    for (let i = 0; i < 12; i++) {
      await page.keyboard.press("Shift+Tab");
      assert.ok(await dlg.evaluate((el) => el.contains(document.activeElement)), "foco atrapado (inverso)");
    }
    // nada de precios, codigos ni guias
    const text = await dlg.innerText();
    assert.ok(!/\$\s?\d|COP|precio|[A-Z]{2}-\d{3}|GU-\d|gu[ií]a|troquel/i.test(text), `texto del visor sin datos internos: ${text}`);
    // Armado (slider) cambia el progreso
    await page.getByTestId("box3d-slider").fill("0");
    assert.equal((await page.getByTestId("box3d-progress").innerText()).trim(), "0%");
    await settle(page);
    if (SHOTS) await page.screenshot({ path: `${OUT}escritorio-${type}-plano.png` });
    await page.getByTestId("box3d-slider").fill("55");
    await settle(page);
    if (SHOTS) await page.screenshot({ path: `${OUT}escritorio-${type}-parcial.png` });
    await page.getByTestId("box3d-slider").fill("100");
    await settle(page);
    if (SHOTS) await page.screenshot({ path: `${OUT}escritorio-${type}.png` });
    await page.keyboard.press("Escape");
    await dlg.waitFor({ state: "detached" });
    await page.waitForFunction(() => document.activeElement?.getAttribute("data-testid") === "box3d-open", null, { timeout: 3000 }).catch(() => {});
    assert.ok(await open.evaluate((el) => el === document.activeElement), "foco vuelve al boton");
  }
  ok("visor dibuja canvas WebGL, modal accesible (foco, Escape, nombre), sin datos internos");

  // 4. Cambio de material actualiza la vista
  await page.goto(`${BASE}/producto/caja-plegadiza-fondo-automatico`);
  await page.getByTestId("box3d-open").click();
  await page.locator('[data-testid="box3d-canvas"][data-ready="true"]').waitFor({ timeout: 20000 });
  await settle(page);
  const sel = page.getByTestId("box3d-material");
  const opts = await sel.locator("option").evaluateAll((o) => o.map((x) => x.value));
  assert.ok(opts.length >= 2, "al menos dos materiales");
  const snap = async () => page.locator('[data-testid="box3d-canvas"] canvas').evaluate((c) => {
    // frameloop por demanda: se lee el buffer via captura del elemento en la pagina
    return c.toDataURL("image/png").length;
  }).catch(() => 0);
  const shotA = await page.getByTestId("box3d-canvas").screenshot();
  await sel.selectOption(opts[opts.length - 1]);
  await settle(page);
  const shotB = await page.getByTestId("box3d-canvas").screenshot();
  assert.ok(!shotA.equals(shotB), "la vista cambia con el material");
  await sel.selectOption(opts[0]);
  await settle(page);
  ok("cambiar material actualiza la vista");
  void snap;

  // 5. Rotacion con raton cambia la vista
  const box = await page.getByTestId("box3d-canvas").boundingBox();
  const r0 = await page.getByTestId("box3d-canvas").screenshot();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 120, box.y + box.height / 2 - 30, { steps: 8 });
  await page.mouse.up();
  await settle(page);
  assert.ok(!r0.equals(await page.getByTestId("box3d-canvas").screenshot()), "arrastrar gira el modelo");
  ok("arrastrar gira el modelo");
  await page.keyboard.press("Escape");

  assert.deepEqual(errors, [], `errores de consola: ${errors.join(" | ")}`);
  ok("sin errores de consola");

  // 6. Sin desborde 320 a 1440 con el visor abierto
  for (const w of [320, 375, 768, 1024, 1440]) {
    const c = await browser.newContext({ viewport: { width: w, height: w < 500 ? 740 : 900 } });
    const pp = await c.newPage();
    await pp.goto(`${BASE}/producto/bolsa-con-asa-mediana`);
    const over = () => pp.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    assert.ok((await over()) <= 0, `desborde en ficha a ${w}px`);
    await pp.getByTestId("box3d-open").click();
    await pp.locator('[data-testid="box3d-canvas"][data-ready="true"]').waitFor({ timeout: 20000 });
    assert.ok((await over()) <= 0, `desborde con visor a ${w}px`);
    const d = await pp.getByTestId("box3d-dialog").evaluate((el) => el.scrollWidth - el.clientWidth);
    assert.ok(d <= 0, `desborde del dialogo a ${w}px`);
    const bb = await pp.getByTestId("box3d-dialog").boundingBox();
    assert.ok(bb.x >= -0.5 && bb.x + bb.width <= w + 0.5, `dialogo dentro de la pantalla a ${w}px`);
    await c.close();
  }
  ok("sin desborde horizontal de 320 a 1440 px");

  // 7. Movil con tactil: gesto gira el modelo y el scroll fuera del canvas funciona
  const mob = await browser.newContext({ viewport: { width: 375, height: 560 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const m = await mob.newPage();
  await m.goto(`${BASE}/producto/bolsa-con-asa-mediana`);
  await m.getByTestId("box3d-open").tap();
  await m.locator('[data-testid="box3d-canvas"][data-ready="true"]').waitFor({ timeout: 20000 });
  await settle(m);
  const dlg = m.getByTestId("box3d-dialog");
  const cv = m.getByTestId("box3d-canvas");
  assert.equal(await cv.evaluate((el) => getComputedStyle(el).touchAction), "none");
  assert.notEqual(await m.getByTestId("box3d-note").evaluate((el) => getComputedStyle(el).touchAction), "none", "fuera del canvas el toque no se bloquea");
  const scrollable = await dlg.evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight, oy: getComputedStyle(el).overflowY }));
  assert.ok(scrollable.sh > scrollable.ch && /auto|scroll/.test(scrollable.oy), "el dialogo hace scroll en pantalla pequena");
  const t0 = await cv.screenshot();
  const b = await cv.boundingBox();
  const cdp = await mob.newCDPSession(m);
  const touch = (type, x, y) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
  const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
  await touch("touchStart", cx, cy);
  for (let i = 1; i <= 8; i++) await touch("touchMove", cx + i * 14, cy - i * 3);
  await touch("touchEnd");
  await settle(m);
  assert.ok(!t0.equals(await cv.screenshot()), "gesto tactil gira el modelo");
  // Scroll arrastrando desde fuera del canvas (nota inferior)
  const nb = await m.getByTestId("box3d-note").boundingBox();
  const y0 = Math.min(nb.y + nb.height / 2, 540);
  const s0 = await dlg.evaluate((el) => el.scrollTop);
  await touch("touchStart", 200, y0);
  for (let i = 1; i <= 10; i++) await touch("touchMove", 200, y0 - i * 20);
  await touch("touchEnd");
  await settle(m);
  assert.ok((await dlg.evaluate((el) => el.scrollTop)) > s0, "el scroll tactil fuera del canvas funciona");
  ok("tactil: rota el modelo y no atrapa el scroll fuera del canvas");
  if (SHOTS) {
    await dlg.evaluate((el) => (el.scrollTop = 0));
    await m.screenshot({ path: `${OUT}movil-briefcase.png` });
  }
  await mob.close();

  if (SHOTS) {
    for (const [slug, type] of PRODUCTS.filter((x) => x[1] !== "briefcase")) {
      const c = await browser.newContext({ viewport: { width: 375, height: 740 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      const pp = await c.newPage();
      await pp.goto(`${BASE}/producto/${slug}`);
      await pp.getByTestId("box3d-open").tap();
      await pp.locator('[data-testid="box3d-canvas"][data-ready="true"]').waitFor({ timeout: 20000 });
      await pp.waitForTimeout(800);
      await pp.screenshot({ path: `${OUT}movil-${type}.png` });
      await c.close();
    }
  }

  // 8. Sin WebGL: fallback visible
  const nog = await browser.newContext({ viewport: { width: 800, height: 800 } });
  await nog.addInitScript(() => {
    const orig = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (t, ...a) { return /webgl/.test(t) ? null : orig.call(this, t, ...a); };
  });
  const n = await nog.newPage();
  await n.goto(`${BASE}/producto/caja-plegadiza-fondo-automatico`);
  await n.getByTestId("box3d-open").click();
  await n.getByTestId("box3d-fallback").waitFor();
  ok("fallback sin WebGL");
} catch (e) {
  failed = true;
  console.error("FAIL", e);
} finally {
  await browser.close();
}
process.exit(failed ? 1 : 0);
