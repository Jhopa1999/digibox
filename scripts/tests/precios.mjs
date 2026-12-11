// Pruebas de precios por volumen (Fase 2, etapa 2): visibilidad solo para clientes aprobados, ficha, caché y panel.
// Requiere servidor en BASE (por defecto http://localhost:3000), BD con seed (npm run db:reset) y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules node scripts/tests/precios.mjs
// Restaura las escalas de precio y borra los clientes que crea.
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
const num = (n) => new Intl.NumberFormat("es-CO").format(n);
const norm = (s) => s.replace(/[\u00a0\u202f]/g, " ").replace(/\s+/g, " ");

// Patrones que el sitio público nunca debe mostrar (mismos de no-guias.mjs)
const forbiddenGuides = [
  { label: "código GU-xxxx", re: /GU-\d{4}/i },
  { label: "guía", re: /gu[ií]a/i },
  { label: "troquel", re: /troquel(?!ad)/i },
  { label: "hasDie", re: /hasDie/ },
  { label: "newDie", re: /newDie/i },
  { label: "EXISTENTE", re: /EXISTENTE/ },
  { label: "POR_FABRICAR", re: /POR_FABRICAR/ },
];

const snapshot = await db.priceTier.findMany();
assert.ok(snapshot.length > 0, "la BD debe tener el seed con precios (npm run db:reset)");
const products = await db.product.findMany({ include: { materials: { include: { material: true } } }, orderBy: { slug: "asc" } });
const bySlug = (s) => products.find((p) => p.slug === s);
const createdEmails = [];
const browser = await chromium.launch();
let failed = false;

const paths = ["/", "/catalogo", ...products.map((p) => `/producto/${p.slug}`)];

/** Texto completo de la respuesta (HTML con payload self.__next_f) y de la respuesta RSC de cada ruta. */
async function bodies(request, p) {
  const html = await request.get(BASE + p);
  const rsc = await request.get(BASE + p, { headers: { RSC: "1" } });
  assert.equal(html.status(), 200, `${p} HTTP`);
  assert.equal(rsc.status(), 200, `${p} RSC HTTP`);
  return [["HTML", norm(await html.text())], ["RSC", norm(await rsc.text())]];
}

/** Falla si aparece cualquier precio de la BD (formateado o crudo), 'IVA incluido' o 'Desde $'. */
function assertNoPrices(label, p, kind, body, tiers) {
  for (const t of tiers) {
    assert.ok(!body.includes(norm(cop(t.unitPrice))), `${label}: ${p} (${kind}) muestra ${cop(t.unitPrice)}`);
    const raw = new RegExp(`(?<=[\\s>"':\\[])${t.unitPrice}(?=[\\s<"'\\],}])`);
    assert.ok(!raw.test(body), `${label}: ${p} (${kind}) contiene el número crudo ${t.unitPrice}`);
  }
  assert.ok(!/IVA incluido/i.test(body), `${label}: ${p} (${kind}) contiene "IVA incluido"`);
  assert.ok(!/Desde \$/.test(body), `${label}: ${p} (${kind}) contiene "Desde $"`);
}

async function assertNoPricesAnywhere(label, request) {
  const tiers = await db.priceTier.findMany();
  for (const p of paths) for (const [kind, body] of await bodies(request, p)) assertNoPrices(label, p, kind, body, tiers);
}

const loaded = (pg) => pg.waitForFunction(() => !document.body.innerText.includes("Cargando"));

async function customerLogin(email) {
  const ctx = await browser.newContext();
  const pg = await ctx.newPage();
  await pg.goto(`${BASE}/cuenta/ingresar`);
  await pg.getByLabel("Correo electrónico *").fill(email);
  await pg.getByLabel("Contraseña *").fill(PASS);
  await pg.getByRole("button", { name: "Ingresar" }).click();
  await pg.waitForURL(`${BASE}/cuenta`);
  return { ctx, pg };
}

async function makeCustomer(tag, status) {
  const email = `${tag}${run}@prueba.example`;
  createdEmails.push(email);
  await db.customer.create({
    data: { email, passwordHash: await bcrypt.hash(PASS, 10), companyName: `Empresa ${tag}`, nit: `${tag === "rech" ? 81 : 82}${run}`, contactName: "Contacto Prueba", phone: "3001234567", status, termsAcceptedAt: new Date() },
  });
  return email;
}

/** Estructura mostrada en la ficha: [{ material, tables: [{ caption, rows: [[cantidad, precio]] }] , cotizar }] */
async function readPriceCard(pg) {
  return pg.evaluate(() => {
    const card = [...document.querySelectorAll(".card")].find((c) => c.querySelector(".eyebrow")?.textContent === "Precios por volumen");
    if (!card) return null;
    const wrap = card.querySelector(".space-y-5");
    return {
      text: card.textContent.replace(/\s+/g, " "),
      materials: [...wrap.children].map((d) => ({
        material: d.querySelector("h2")?.textContent ?? "",
        cotizar: d.textContent.includes("Precio a cotizar"),
        tables: [...d.querySelectorAll("table")].map((t) => ({
          caption: t.querySelector("caption").textContent,
          rows: [...t.querySelectorAll("tbody tr")].map((r) => [...r.children].map((c) => c.textContent.replace(/\s+/g, " ").trim())),
        })),
      })),
    };
  });
}

/** Lo que debe mostrar la ficha de un producto para un aprobado, según la BD. */
async function expectedCard(product) {
  const tiers = await db.priceTier.findMany({ where: { productId: product.id } });
  return product.materials.filter((m) => m.material.available).map((m) => {
    const mine = tiers.filter((t) => t.materialId === m.materialId);
    const gauges = [...new Set(mine.map((t) => t.gauge))].sort((a, b) => (a === "" ? -1 : b === "" ? 1 : a.localeCompare(b, "es")));
    return {
      material: m.material.name,
      cotizar: gauges.length === 0,
      tables: gauges.map((g) => ({
        caption: g ? `Calibre ${g}` : gauges.length > 1 ? "Otros calibres" : "Todos los calibres",
        rows: mine.filter((t) => t.gauge === g).sort((a, b) => a.fromQty - b.fromQty).map((t) => [num(t.fromQty), norm(`${cop(t.unitPrice)} IVA incluido`)]),
      })),
    };
  });
}
const normCard = (mats) => mats.map((m) => ({ ...m, tables: m.tables.map((t) => ({ ...t, rows: t.rows.map((r) => r.map(norm)) })) }));

async function assertCardMatches(pg, slug, label) {
  await pg.goto(`${BASE}/producto/${slug}`);
  const card = await readPriceCard(pg);
  assert.ok(card, `${label}: ${slug} debe mostrar la tarjeta de precios`);
  assert.deepEqual(normCard(card.materials), normCard(await expectedCard(bySlug(slug))), `${label}: ${slug} no coincide con la BD`);
  return card;
}

try {
  // (a) Sin precios para visitante, PENDIENTE, RECHAZADO y SUSPENDIDO
  const visitor = await browser.newContext();
  await assertNoPricesAnywhere("visitante", visitor.request);
  const v = await (await visitor.newPage()).goto(`${BASE}/producto/${products[0].slug}`);
  assert.ok(v.ok());
  ok(`visitante sin sesión no recibe precios en ${paths.length} rutas (HTML y RSC)`);

  const pend = await customerLogin("compras@pendiente.example");
  await assertNoPricesAnywhere("pendiente", pend.ctx.request);
  assert.ok((await pend.pg.goto(`${BASE}/producto/${products[0].slug}`)) && (await pend.pg.getByText("Tu cuenta está en revisión; verás los precios cuando la aprobemos").isVisible()));
  ok("cliente PENDIENTE no recibe precios y ve el aviso de revisión");

  const rech = await customerLogin(await makeCustomer("rech", "RECHAZADO"));
  await assertNoPricesAnywhere("rechazado", rech.ctx.request);
  await rech.pg.goto(`${BASE}/producto/${products[0].slug}`);
  await rech.pg.getByText("Tu cuenta no fue aprobada para ver precios").waitFor();
  ok("cliente RECHAZADO no recibe precios y ve el aviso");

  // Suspendido: entra aprobado y luego se suspende con la sesión abierta; getCustomer() debe devolver null
  const susEmail = await makeCustomer("susp", "APROBADO");
  const sus = await customerLogin(susEmail);
  await sus.pg.goto(`${BASE}/producto/${products[0].slug}`);
  assert.ok(await readPriceCard(sus.pg), "antes de suspender el cliente aprobado ve precios");
  await db.customer.update({ where: { email: susEmail }, data: { status: "SUSPENDIDO" } });
  await assertNoPricesAnywhere("suspendido", sus.ctx.request);
  await sus.pg.goto(`${BASE}/producto/${products[0].slug}`);
  assert.equal(await readPriceCard(sus.pg), null);
  ok("cliente SUSPENDIDO con sesión abierta deja de recibir precios");

  // (b) Aprobado ve precios correctos por escala
  const appr = await customerLogin("compras@aprobado.example");
  let withPrices = 0;
  for (const p of products) {
    const card = await assertCardMatches(appr.pg, p.slug, "aprobado");
    assert.ok(card.text.includes("IVA incluido") || card.materials.every((m) => m.cotizar), `${p.slug}: falta 'IVA incluido'`);
    if (card.materials.some((m) => m.tables.length)) withPrices++;
  }
  assert.ok(withPrices >= 5);
  const cj = bySlug("caja-plegadiza-fondo-automatico");
  await appr.pg.goto(`${BASE}/producto/${cj.slug}`);
  const cjRead = await readPriceCard(appr.pg);
  const sbs = cjRead.materials.find((m) => m.tables.some((t) => t.caption === "Calibre 350 g"));
  assert.ok(sbs, "CJ-001 muestra la escala del calibre 350 g");
  assert.ok(sbs.tables.some((t) => t.caption === "Otros calibres"), "y las generales como 'Otros calibres'");
  ok(`aprobado ve en las ${products.length} fichas las escalas de la BD con 'IVA incluido' (${withPrices} con precio)`);

  // Tarjetas de catálogo e inicio
  for (const p of ["/catalogo", "/"]) {
    await appr.pg.goto(BASE + p);
    await loaded(appr.pg);
    const txt = norm(await appr.pg.locator("body").innerText());
    assert.ok(/Desde \$ ?[\d.]+ c\/u/.test(txt), `${p}: el aprobado ve 'Desde $ ... c/u'`);
  }
  await appr.pg.goto(`${BASE}/catalogo`);
  await loaded(appr.pg);
  const cat = norm(await appr.pg.locator("body").innerText());
  for (const p of products) {
    const t = await db.priceTier.findMany({ where: { productId: p.id } });
    if (t.length) assert.ok(cat.includes(`Desde ${norm(cop(Math.min(...t.map((x) => x.unitPrice))))} c/u`), `catálogo: 'Desde' de ${p.slug}`);
  }
  ok("aprobado ve 'Desde' correcto en tarjetas del catálogo e inicio");

  // (c) Producto sin precio
  const otProduct = await db.product.findFirst({ where: { code: "OT-002" } });
  assert.ok(otProduct, "producto OT-002 en el seed");
  assert.equal(await db.priceTier.count({ where: { productId: otProduct.id } }), 0);
  await appr.pg.goto(`${BASE}/producto/${otProduct.slug}`);
  const otCard = await readPriceCard(appr.pg);
  assert.ok(otCard.text.includes("Precio a cotizar"));
  assert.equal(otCard.materials.flatMap((m) => m.tables).length, 0);
  await appr.pg.getByRole("link", { name: "Solicitar cotización" }).first().waitFor();
  await appr.pg.goto(`${BASE}/catalogo`);
  await loaded(appr.pg);
  assert.ok(norm(await appr.pg.locator("body").innerText()).includes("Precio a cotizar"));
  ok("producto sin precio (OT-002) muestra 'Precio a cotizar' al aprobado");

  // (d) Cabeceras de caché
  for (const p of ["/catalogo", "/", `/producto/${cj.slug}`]) {
    for (const ctx of [visitor, appr.ctx]) {
      const r = await ctx.request.get(BASE + p);
      const cc = r.headers()["cache-control"] ?? "";
      assert.match(cc, /no-store|private/, `${p}: Cache-Control='${cc}'`);
    }
  }
  ok("Cache-Control no cacheable en inicio, catálogo y ficha");

  // (e) Visitante tras la visita de un aprobado
  await appr.pg.goto(`${BASE}/producto/${cj.slug}`);
  await appr.pg.goto(`${BASE}/catalogo`);
  await assertNoPricesAnywhere("visitante tras aprobado", (await browser.newContext()).request);
  await assertNoPricesAnywhere("visitante (mismo contexto) tras aprobado", visitor.request);
  ok("un visitante tras la visita de un aprobado sigue sin ver precios");

  // (h) Páginas públicas como aprobado sin patrones de guías
  const sitemap = await (await appr.ctx.request.get(`${BASE}/sitemap.xml`)).text();
  const extra = ["/materiales", "/como-trabajamos", "/cotizar", "/contacto", "/cuenta"];
  const sitemapPaths = [...sitemap.matchAll(/\/producto\/([a-z0-9-]+)/g)].map((m) => `/producto/${m[1]}`);
  let checked = 0;
  for (const p of [...new Set([...paths, ...extra, ...sitemapPaths])]) {
    for (const [kind, body] of await bodies(appr.ctx.request, p)) {
      for (const f of forbiddenGuides) assert.ok(!f.re.test(body), `aprobado: ${p} (${kind}) contiene ${f.label}`);
    }
    checked++;
  }
  ok(`${checked} páginas como aprobado sin guías ni troqueles`);

  // (f) y (g) Panel
  const target = bySlug("caja-de-regalo-con-tapa");
  const mat = (await db.productMaterial.findMany({ where: { productId: target.id }, include: { material: true } })).find((m) => m.material.slug === "cartulina-sbs");
  assert.ok(mat, "caja de regalo con cartulina SBS");
  const scope = (matId, gauge = "") => ({ productId: target.id, materialId: matId, gauge });
  const generalName = `tiers|${mat.materialId}|`;
  const NEW_PRICE = 4321;

  for (const [email, pass] of [["admin@digibox.co", "Digibox2026!"], ["ventas@digibox.co", "Ventas2026!"]]) {
    const ctx = await browser.newContext();
    const pg = await ctx.newPage();
    await pg.goto(`${BASE}/admin/login`);
    await pg.getByLabel("Correo").fill(email);
    await pg.getByLabel("Contraseña").fill(pass);
    await pg.getByRole("button", { name: "Ingresar" }).click();
    await pg.waitForURL(`${BASE}/admin`);
    // El editor del panel serializa a texto «cantidad: precio» en un textarea oculto. Aquí se escribe ese texto crudo
    // (incluidos formatos que la interfaz no permite) para seguir verificando la validación del servidor.
    const field = () => pg.locator(`textarea[name="${generalName}"]`);
    const setRaw = (loc, text) => loc.evaluate((el, v) => { el.value = v; }, text);
    const save = async (text, expect) => {
      await pg.goto(`${BASE}/admin/productos/${target.id}`);
      await setRaw(field(), text);
      await pg.getByRole("button", { name: "Guardar precios" }).click();
      await pg.locator(expect === "ok" ? "p[role=status]" : "p[role=alert]").waitFor({ timeout: 10000 });
    };
    const rows = () => db.priceTier.findMany({ where: scope(mat.materialId), orderBy: { fromQty: "asc" } });

    // crear
    await save(`500: ${NEW_PRICE}\n1.000: 4000`, "ok");
    assert.deepEqual((await rows()).map((r) => [r.fromQty, r.unitPrice]), [[500, NEW_PRICE], [1000, 4000]]);
    // (g) aprobado ve el nuevo valor; visitante no
    await assertCardMatches(appr.pg, target.slug, `aprobado tras crear (${email})`);
    assert.ok(norm(await appr.pg.locator("body").innerText()).includes(norm(cop(NEW_PRICE))));
    await assertNoPricesAnywhere(`visitante tras cambio (${email})`, visitor.request);
    assert.ok(!(await (await visitor.request.get(`${BASE}/producto/${target.slug}`)).text()).includes(String(NEW_PRICE)));
    // editar
    await save("500: 4500", "ok");
    assert.deepEqual((await rows()).map((r) => [r.fromQty, r.unitPrice]), [[500, 4500]]);
    await assertCardMatches(appr.pg, target.slug, `aprobado tras editar (${email})`);
    ok(`${email}: crear y editar escalas, y el aprobado ve el nuevo valor`);

    // Errores: no guardan y conservan lo escrito
    for (const bad of ["500: 12,5", "500: 1.5", "500: 0", "500: -5", "-500: 100", "500: abc", "abc: 100", "500: 100\n500: 200", "500"]) {
      await save(bad, "error");
      assert.equal(await field().inputValue(), bad, `conserva lo escrito: ${bad}`);
      assert.deepEqual((await rows()).map((r) => [r.fromQty, r.unitPrice]), [[500, 4500]], `no cambió la BD con «${bad}»`);
    }
    ok(`${email}: rechaza decimales, 0, negativos, texto y fromQty duplicado, y conserva lo escrito`);

    // Calibre específico: no toca las escalas generales
    const cjMat = (await db.productMaterial.findMany({ where: { productId: cj.id }, include: { material: true } })).find((m) => m.material.slug === "cartulina-sbs");
    const gaugeField = `tiers|${cjMat.materialId}|${encodeURIComponent("350 g")}`;
    const generalBefore = await db.priceTier.findMany({ where: { productId: cj.id, materialId: cjMat.materialId, gauge: "" }, orderBy: { fromQty: "asc" } });
    await pg.goto(`${BASE}/admin/productos/${cj.id}`);
    await setRaw(pg.locator(`textarea[name="${gaugeField}"]`), "500: 2222");
    await pg.getByRole("button", { name: "Guardar precios" }).click();
    await pg.locator("p[role=status]").waitFor({ timeout: 10000 });
    assert.deepEqual((await db.priceTier.findMany({ where: { productId: cj.id, materialId: cjMat.materialId, gauge: "350 g" } })).map((r) => [r.fromQty, r.unitPrice]), [[500, 2222]]);
    const generalAfter = await db.priceTier.findMany({ where: { productId: cj.id, materialId: cjMat.materialId, gauge: "" }, orderBy: { fromQty: "asc" } });
    assert.ok(generalBefore.length > 0);
    assert.deepEqual(generalAfter.map((r) => [r.fromQty, r.unitPrice]), generalBefore.map((r) => [r.fromQty, r.unitPrice]));
    ok(`${email}: editar un calibre no altera las escalas generales`);

    // Borrar: campo vacío vuelve a 'a cotizar'
    await save("", "ok");
    assert.equal((await rows()).length, 0);
    const card = await assertCardMatches(appr.pg, target.slug, `aprobado tras borrar (${email})`);
    assert.ok(card.materials.find((m) => m.material === mat.material.name).cotizar);
    await assertNoPricesAnywhere(`visitante tras borrar (${email})`, visitor.request);
    ok(`${email}: campo vacío borra las escalas y el producto vuelve a 'Precio a cotizar'`);
    await ctx.close();
  }
} catch (e) {
  failed = true;
  console.error("FALLO", e);
} finally {
  // Restaurar escalas y borrar clientes de prueba
  await db.priceTier.deleteMany();
  await db.priceTier.createMany({ data: snapshot });
  await db.customer.deleteMany({ where: { email: { in: createdEmails } } });
  await browser.close();
  await db.$disconnect();
}
if (failed) process.exit(1);
console.log("precios.mjs OK");
