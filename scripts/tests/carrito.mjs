// Pruebas del carrito (Fase 2, etapa 3). Requiere servidor en BASE (por defecto http://localhost:3000), BD con seed y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules node scripts/tests/carrito.mjs
// Crea clientes de prueba y los borra; restaura Setting.shippingFlatCop y Material.available.
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");
const bcrypt = require("bcryptjs");

const BASE = process.env.BASE ?? "http://localhost:3000";
const db = new PrismaClient();
const run = Date.now().toString().slice(-7);
const PASS = "Cliente2026!!";
const ok = (m) => console.log("OK", m);
const cop = (n) => new Intl.NumberFormat("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 }).format(n);
const norm = (s) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");
const forbiddenGuides = [/GU-\d{4}/i, /gu[ií]a/i, /troquel(?!ad)/i, /hasDie/, /newDie/i, /EXISTENTE/, /POR_FABRICAR/];

const tiersSnapshot = await db.priceTier.findMany();
const shippingBefore = await db.setting.findUnique({ where: { key: "shippingFlatCop" } });
const matsBefore = await db.material.findMany({ select: { id: true, available: true } });
const cj = await db.product.findUnique({ where: { slug: "caja-plegadiza-fondo-automatico" }, include: { materials: { include: { material: true } } } });
const ot = await db.product.findUnique({ where: { slug: "estuche-plastico-transparente" } });
const sbs = cj.materials.find((m) => m.material.slug === "cartulina-sbs").material;
const kraft = cj.materials.find((m) => m.material.slug === "kraft").material;
const couche = await db.material.findUnique({ where: { slug: "papel-couche" } });
const tierPrice = async (materialId, gauge, qty) => {
  const rows = await db.priceTier.findMany({ where: { productId: cj.id, materialId } });
  const pool = gauge && rows.some((r) => r.gauge === gauge) ? rows.filter((r) => r.gauge === gauge) : rows.filter((r) => r.gauge === "");
  return pool.filter((r) => r.fromQty <= qty).sort((a, b) => b.fromQty - a.fromQty)[0]?.unitPrice ?? null;
};

const createdEmails = [];
const quoteIds = [];
const browser = await chromium.launch();
let failed = false;

async function makeCustomer(tag, status) {
  const email = `${tag}${run}@prueba.example`;
  createdEmails.push(email);
  await db.customer.create({
    data: { email, passwordHash: await bcrypt.hash(PASS, 10), companyName: `Empresa ${tag}`, nit: `${tag.length}${tag.charCodeAt(0)}${run}`, contactName: "Contacto Prueba", phone: "3001234567", status, termsAcceptedAt: new Date() },
  });
  return email;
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

/** Registra el id de cada server action que dispara la UI (cabecera next-action) para poder repetirlas con datos alterados. */
function captureActions(pg, store) {
  pg.on("request", (r) => {
    const id = r.headers()["next-action"];
    if (r.method() === "POST" && id && r.postData()) {
      const body = r.postData();
      const kind = body.includes("productId") ? "add" : body.includes("quantity") || /^\["[^"]+",\d+\]$/.test(body) ? "update" : body.startsWith('["') ? "remove" : "other";
      store[kind] = { id, url: r.url() };
    }
  });
}
async function callAction(ctx, act, args) {
  const r = await ctx.request.post(act.url, { headers: { "next-action": act.id, "content-type": "text/plain;charset=UTF-8", accept: "text/x-component" }, data: JSON.stringify(args) });
  const text = await r.text();
  return { status: r.status(), text, ok: /"ok":true/.test(text) };
}
const cartRows = (email) => db.cartItem.findMany({ where: { cart: { customer: { email } } } });

async function selectAndAdd(pg, slug, { material, gauge, qty }) {
  await pg.goto(`${BASE}/producto/${slug}`);
  await pg.getByLabel("Material").selectOption({ label: material });
  if (gauge) await pg.getByLabel("Calibre").selectOption(gauge);
  await pg.getByLabel(/^Cantidad/).fill(String(qty));
}

try {
  await db.setting.upsert({ where: { key: "shippingFlatCop" }, create: { key: "shippingFlatCop", value: "0" }, update: { value: "0" } });

  // (1) Aprobado agrega, ve vista previa, totales y cambio de escala
  const email = await makeCustomer("apr", "APROBADO");
  const { ctx, pg } = await login(email);
  const acts = {};
  captureActions(pg, acts);

  await selectAndAdd(pg, cj.slug, { material: sbs.name, gauge: "350 g", qty: 1000 });
  let t = await bodyText(pg);
  const p1000 = await tierPrice(sbs.id, "350 g", 1000), p5000 = await tierPrice(sbs.id, "350 g", 5000);
  assert.ok(p1000 && p5000 && p1000 !== p5000);
  assert.ok(t.includes(`Total de la línea: ${norm(cop(p1000 * 1000))}`), "vista previa 1.000");
  await pg.getByLabel(/^Cantidad/).fill("5000");
  await pg.getByText(`Total de la línea: ${norm(cop(p5000 * 5000))}`).waitFor();
  await pg.getByLabel(/^Cantidad/).fill("1000");
  await pg.getByRole("button", { name: "Agregar al carrito" }).click();
  await pg.getByText("Agregado a tu carrito.").waitFor();
  await pg.getByRole("link", { name: /Carrito, 1 artículo/ }).waitFor();
  assert.equal((await cartRows(email)).length, 1);
  ok("aprobado agrega desde la ficha y ve el indicador del carrito");

  await pg.goto(`${BASE}/carrito`);
  t = await bodyText(pg);
  assert.ok(t.includes(norm(cop(p1000 * 1000))), "total de línea a 1.000");
  assert.ok(t.includes("IVA incluido"));
  assert.ok(t.includes("por definir"), "envío por definir con shippingFlatCop 0");
  assert.ok(t.includes("El envío aún no está definido"), "con envío 0 el pago queda bloqueado con motivo");
  assert.equal(await pg.locator('a[href="/checkout"]').count(), 0, "sin enlace a checkout con envío 0");
  assert.ok(await pg.getByRole("button", { name: "Pagar" }).isDisabled());
  assert.ok(!t.includes("Envío gratis") && !/Envío\s*\$\s*0/.test(t), "no cobra ni muestra $0 como gratis");
  const rowId = (await cartRows(email))[0].id;
  assert.equal(norm(await pg.locator("dd").filter({ hasText: "$" }).last().innerText()), norm(cop(p1000 * 1000)), "total = subtotal con envío por definir");
  ok("carrito muestra totales, 'IVA incluido', envío por definir y pago deshabilitado");

  // Cambio de escala al modificar cantidad
  await pg.getByLabel(/^Cantidad/).fill("5000");
  await pg.getByRole("button", { name: "Actualizar cantidad" }).click();
  await pg.getByText(norm(cop(p5000 * 5000))).first().waitFor();
  assert.equal((await cartRows(email))[0].quantity, 5000);
  assert.ok((await bodyText(pg)).includes(`${norm(cop(p5000))} por unidad`));
  ok(`cambio de escala al subir cantidad: ${cop(p1000)} -> ${cop(p5000)} por unidad`);

  // Captura de ids de acciones restantes con una acción real de cada tipo
  await pg.getByLabel(/^Cantidad/).fill("1000");
  await pg.getByRole("button", { name: "Actualizar cantidad" }).click();
  await pg.getByText(norm(cop(p1000 * 1000))).first().waitFor();
  assert.ok(acts.add && acts.update, "ids de acciones capturados");

  // (2) Rechazos de servidor (acción repetida con datos alterados)
  // combinación que no está en el carrito (agregar suma a la línea existente)
  const base = { productId: cj.id, materialId: sbs.id, gauge: "300 g", quantity: 1000 };
  const before = (await cartRows(email)).length;
  const rej = async (label, args, re) => {
    const r = await callAction(ctx, acts.add, [args]);
    assert.ok(!r.ok && re.test(r.text), `${label}: debe rechazar (${r.text.slice(0, 160)})`);
    assert.equal((await cartRows(email)).length, before, `${label}: no cambia el carrito`);
  };
  await rej("bajo mínimo", { ...base, quantity: 500 }, /mínima/);
  await rej("no múltiplo", { ...base, quantity: 1050 }, /múltiplo/);
  await rej("material incompatible", { ...base, materialId: couche.id }, /compatible/);
  await rej("calibre inválido", { ...base, gauge: "999 g" }, /calibre/);
  await rej("producto inexistente", { ...base, productId: "no-existe" }, /disponible/);
  await rej("cantidad inválida", { ...base, quantity: -5 }, /Revisa/);
  // sin precio: producto OT-002 (sin escalas) con su material y mínimo
  const otMat = await db.productMaterial.findFirst({ where: { productId: ot.id } });
  await rej("sin precio", { productId: ot.id, materialId: otMat.materialId, gauge: "0.3 mm", quantity: 3000 }, /cotizaci/);
  // bajo la primera escala: quitar la escala más baja a CJ-001 kraft general (queda el mínimo 1.000 bajo la primera escala)
  const kraftTiers = await db.priceTier.findMany({ where: { productId: cj.id, materialId: kraft.id } });
  await db.priceTier.deleteMany({ where: { productId: cj.id, materialId: kraft.id, fromQty: 1000 } });
  await rej("bajo la primera escala", { ...base, materialId: kraft.id, gauge: "250 g", quantity: 1000 }, /cotizaci/);
  await db.priceTier.createMany({ data: kraftTiers.filter((x) => x.fromQty === 1000) });
  // material no disponible
  await db.material.update({ where: { id: kraft.id }, data: { available: false } });
  await rej("material no disponible", { ...base, materialId: kraft.id, gauge: "250 g", quantity: 1000 }, /no está disponible/);
  await db.material.update({ where: { id: kraft.id }, data: { available: true } });
  // update con rechazo
  const upd = await callAction(ctx, acts.update, [rowId, 1050]);
  assert.ok(!upd.ok && /múltiplo/.test(upd.text));
  assert.equal((await cartRows(email))[0].quantity, 1000);
  ok("servidor rechaza bajo mínimo, no múltiplo, material incompatible o no disponible, calibre inválido, sin precio y bajo la primera escala");

  // (2b) Propiedad de las líneas: otro cliente aprobado no puede modificar ni borrar líneas ajenas
  const rmPage = await ctx.newPage();
  captureActions(rmPage, acts);
  await db.cartItem.create({ data: { cartId: (await db.cart.findFirst({ where: { customer: { email } } })).id, productId: cj.id, materialId: kraft.id, gauge: "250 g", quantity: 1000 } });
  await rmPage.goto(`${BASE}/carrito`);
  await rmPage.getByRole("button", { name: /^Quitar Caja plegadiza/ }).last().click();
  await rmPage.waitForFunction(() => document.querySelectorAll('ul[aria-label="Líneas del carrito"] > li').length === 1);
  assert.ok(acts.remove, "id de la acción de quitar capturado");
  assert.equal((await cartRows(email)).length, 1);
  await rmPage.close();
  const emailB = await makeCustomer("otr", "APROBADO");
  const cb = await login(emailB);
  const cartB = await db.cart.create({ data: { customer: { connect: { email: emailB } } } });
  const lineB = await db.cartItem.create({ data: { cartId: cartB.id, productId: cj.id, materialId: sbs.id, gauge: "350 g", quantity: 2000 } });
  const ownA = (await cartRows(email))[0];
  for (const [who, c, target, mine] of [["B sobre línea de A", cb.ctx, ownA, ownA], ["A sobre línea de B", ctx, lineB, lineB]]) {
    const u = await callAction(c, acts.update, [target.id, 3000]);
    assert.ok(!u.ok && /ya no está/.test(u.text), `${who}: update debe rechazar (${u.text.slice(0, 120)})`);
    const r = await callAction(c, acts.remove, [target.id]);
    const after = await db.cartItem.findUnique({ where: { id: mine.id } });
    assert.ok(after && after.quantity === mine.quantity, `${who}: la línea ajena no cambia ni se borra (${r.text.slice(0, 120)})`);
  }
  assert.equal((await cartRows(email)).length, 1);
  ok("un cliente aprobado no puede modificar ni borrar líneas de otro");

  // (2c) Tope de 30 líneas
  const emailC = await makeCustomer("tope", "APROBADO");
  const cc = await login(emailC);
  const cartC = await db.cart.create({ data: { customer: { connect: { email: emailC } } } });
  await db.cartItem.createMany({ data: Array.from({ length: 30 }, (_, i) => ({ cartId: cartC.id, productId: cj.id, materialId: sbs.id, gauge: `x${i}`, quantity: 1000 })) });
  const capRes = await callAction(cc.ctx, acts.add, [{ ...base, materialId: kraft.id, gauge: "250 g", quantity: 1000 }]);
  assert.ok(!capRes.ok && /hasta 30/.test(capRes.text), `tope: debe rechazar (${capRes.text.slice(0, 120)})`);
  assert.equal(await db.cartItem.count({ where: { cartId: cartC.id } }), 30);
  ok("el carrito rechaza la línea 31");

  // (3) Precio manipulado desde el cliente ignorado
  const pw = await ctx.newPage();
  await pw.route("**/producto/**", async (route) => {
    const req = route.request();
    if (req.method() === "POST" && req.headers()["next-action"]) {
      const arr = JSON.parse(req.postData());
      arr[0] = { ...arr[0], unitPrice: 1, price: 1, total: 1, lineTotal: 1 };
      return route.continue({ postData: JSON.stringify(arr) });
    }
    return route.continue();
  });
  await selectAndAdd(pw, cj.slug, { material: kraft.name, gauge: "250 g", qty: 1000 });
  await pw.getByRole("button", { name: "Agregar al carrito" }).click();
  await pw.getByText("Agregado a tu carrito.").waitFor();
  const items = await cartRows(email);
  assert.equal(items.length, 2);
  assert.ok(items.every((i) => Object.keys(i).every((k) => !/price|total/i.test(k))), "CartItem no guarda precios");
  await pw.goto(`${BASE}/carrito`);
  const pk = await tierPrice(kraft.id, "250 g", 1000);
  assert.ok((await bodyText(pw)).includes(norm(cop(pk * 1000))), "precio real, no el manipulado");
  assert.ok(!(await bodyText(pw)).includes("$ 1 "));
  ok("precio manipulado desde el navegador se ignora");

  // (4) Totales con envío > 0, material no disponible en el carrito y 'Desde'
  await db.setting.update({ where: { key: "shippingFlatCop" }, data: { value: "15000" } });
  await pw.goto(`${BASE}/carrito`);
  const sub = p1000 * 1000 + pk * 1000;
  await pw.getByText(norm(cop(sub + 15000))).first().waitFor();
  t = await bodyText(pw);
  assert.ok(t.includes(norm(cop(15000))) && !t.includes("por definir"));
  ok("envío > 0 se suma al total");

  const tiersAll = await db.priceTier.findMany({ where: { productId: cj.id } });
  const cheapest = tiersAll.reduce((a, b) => (b.unitPrice < a.unitPrice ? b : a));
  await db.material.update({ where: { id: cheapest.materialId }, data: { available: false } });
  await pw.goto(`${BASE}/carrito`);
  await pw.getByText("no está disponible por ahora").first().waitFor();
  const rest = tiersAll.filter((x) => x.materialId !== cheapest.materialId);
  const expectDesde = Math.min(...rest.map((x) => x.unitPrice));
  await pw.goto(`${BASE}/catalogo`);
  await pw.waitForFunction(() => !document.body.innerText.includes("Cargando"));
  const cat = await bodyText(pw);
  const card = cat.split("Caja plegadiza").pop().slice(0, 400);
  assert.ok(cheapest.unitPrice < expectDesde, "el material más barato debe ser distinto del resto");
  assert.ok(cat.includes(`Desde ${norm(cop(expectDesde))} c/u`), `'Desde' = ${cop(expectDesde)} sin el material no disponible. ${card}`);
  await db.material.update({ where: { id: cheapest.materialId }, data: { available: true } });
  ok("línea con material no disponible avisa y el 'Desde' ignora materiales no disponibles");

  // (5) Convertir carrito en cotización
  await pw.goto(`${BASE}/carrito`);
  await pw.getByRole("button", { name: "Solicitar cotización con este carrito" }).click();
  await pw.getByText(/Creamos la solicitud de cotización #\d+/).waitFor();
  const q = await db.quoteRequest.findFirst({ where: { customer: { email } }, include: { items: true } });
  assert.ok(q && q.items.length === 2);
  quoteIds.push(q.id);
  assert.equal((await cartRows(email)).length, 0);
  ok("el carrito se convierte en cotización vinculada al cliente y queda vacío");

  // (6) Sin guías ni troqueles en ficha y carrito para el aprobado
  await selectAndAdd(pg, cj.slug, { material: sbs.name, gauge: "350 g", qty: 1000 });
  await pg.getByRole("button", { name: "Agregar al carrito" }).click();
  await pg.getByText("Agregado a tu carrito.").waitFor();
  for (const p of ["/carrito", `/producto/${cj.slug}`]) {
    for (const [kind, headers] of [["HTML", {}], ["RSC", { RSC: "1" }]]) {
      const body = await (await ctx.request.get(BASE + p, { headers })).text();
      for (const re of forbiddenGuides) assert.ok(!re.test(body), `aprobado ${p} (${kind}) contiene ${re}`);
    }
  }
  ok("ficha y carrito del aprobado sin guías ni troqueles");
  const cacheCtl = (await ctx.request.get(`${BASE}/carrito`)).headers()["cache-control"] ?? "";
  assert.match(cacheCtl, /no-store|private/);

  // (7) Sin acceso ni precios: visitante, pendiente, rechazado, suspendido (con artículos)
  const allTiers = await db.priceTier.findMany();
  const paths = ["/carrito", `/producto/${cj.slug}`, "/catalogo", "/"];
  async function assertDenied(label, request, withHeader) {
    for (const p of paths) {
      for (const [kind, headers] of [["HTML", {}], ["RSC", { RSC: "1" }]]) {
        const body = norm(await (await request.get(BASE + p, { headers })).text());
        for (const x of allTiers) {
          assert.ok(!body.includes(norm(cop(x.unitPrice))), `${label}: ${p} (${kind}) muestra ${cop(x.unitPrice)}`);
        }
        assert.ok(!/IVA incluido/.test(body) && !/Desde \$/.test(body), `${label}: ${p} (${kind}) con IVA/Desde`);
        assert.ok(!/Agregar al carrito/.test(body) && !/Pago en línea/.test(body), `${label}: ${p} (${kind}) expone el carrito`);
        assert.ok(!/Carrito, \d+ art/.test(body) && !/href\\?"?[:=]\\?"\/carrito\\?"/.test(body.replace(/\s/g, "")), `${label}: ${p} (${kind}) con indicador`);
      }
    }
  }
  const noActions = async (label, c, itemId = rowId) => {
    for (const act of [acts.add, acts.update, acts.remove]) {
      const r = await callAction(c, act, act === acts.add ? [base] : act === acts.update ? [itemId, 1000] : [itemId]);
      assert.ok(!r.ok, `${label}: acción debe rechazar`);
    }
  };
  const vis = await browser.newContext();
  await assertDenied("visitante", vis.request);
  await noActions("visitante", vis);
  const vp = await vis.newPage();
  await vp.goto(`${BASE}/carrito`);
  await vp.getByText("El carrito es para clientes aprobados").waitFor();
  ok("visitante sin acceso ni precios");

  for (const [tag, status] of [["pen", "PENDIENTE"], ["rec", "RECHAZADO"]]) {
    const e = await makeCustomer(tag, status);
    const c = await login(e);
    await assertDenied(status, c.ctx.request);
    await noActions(status, c.ctx);
    assert.equal(await db.cartItem.count({ where: { cart: { customer: { email: e } } } }), 0);
    await c.pg.goto(`${BASE}/carrito`);
    await c.pg.getByRole("heading", { name: "Carrito" }).waitFor();
    ok(`cliente ${status} sin acceso ni precios`);
  }

  // Suspendido con artículos: pierde acceso
  assert.equal((await cartRows(email)).length, 1);
  await pg.goto(`${BASE}/carrito`);
  await pg.locator('button:text-is("Pagar"), a:text-is("Pagar")').first().waitFor();
  await db.customer.update({ where: { email }, data: { status: "SUSPENDIDO" } });
  await assertDenied("suspendido con artículos", ctx.request);
  await noActions("suspendido", ctx, (await cartRows(email))[0].id);
  assert.equal((await cartRows(email)).length, 1, "los artículos siguen guardados");
  await pg.goto(`${BASE}/carrito`);
  await pg.getByText("El carrito es para clientes aprobados").waitFor();
  assert.equal(await pg.getByRole("link", { name: /Carrito, \d+ art/ }).count(), 0);
  ok("suspendido con artículos en el carrito pierde acceso y precios");
  await db.customer.update({ where: { email }, data: { status: "APROBADO" } });
  await pg.goto(`${BASE}/carrito`);
  await pg.locator('button:text-is("Pagar"), a:text-is("Pagar")').first().waitFor();
  ok("al reactivarlo conserva el carrito");

  // (8) Producto sin precio: la ficha ofrece cotizar y no agregar
  await pg.goto(`${BASE}/producto/${ot.slug}`);
  await pg.getByLabel(/^Cantidad/).fill("3000");
  await pg.getByText("No tenemos precio para esta combinación").waitFor();
  assert.equal(await pg.getByRole("button", { name: "Agregar al carrito" }).count(), 0);
  await pg.getByRole("link", { name: "Cotizar", exact: true }).first().waitFor();
  ok("sin precio, la ficha ofrece cotizar en lugar de agregar");
} catch (e) {
  failed = true;
  console.error("FALLO", e);
} finally {
  await db.priceTier.deleteMany();
  await db.priceTier.createMany({ data: tiersSnapshot });
  for (const m of matsBefore) await db.material.update({ where: { id: m.id }, data: { available: m.available } });
  if (shippingBefore) await db.setting.update({ where: { key: "shippingFlatCop" }, data: { value: shippingBefore.value } });
  await db.quoteRequest.deleteMany({ where: { id: { in: quoteIds } } });
  await db.customer.deleteMany({ where: { email: { in: createdEmails } } });
  await browser.close();
  await db.$disconnect();
}
if (failed) process.exit(1);
console.log("carrito.mjs OK");
