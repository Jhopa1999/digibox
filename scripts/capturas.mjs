// Capturas de pantalla del sitio y del panel (escritorio 1440 y móvil 390).
// Requiere servidor en BASE, BD con seed y playwright.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules node --env-file=.env scripts/capturas.mjs <carpeta-salida> [--vacio] [--viewport=escritorio|movil]
//   --vacio  solo captura el inicio con el catálogo y las imágenes vacíos (desactiva productos y borra imágenes del inicio en la BD;
//            ejecutar `npm run db:reset` después para restaurar los datos demo).
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const { PrismaClient } = require("@prisma/client");

const args = process.argv.slice(2);
const out = args.find((a) => !a.startsWith("--"));
if (!out) { console.error("Falta la carpeta de salida"); process.exit(2); }
const vacio = args.includes("--vacio");
const only = args.find((a) => a.startsWith("--viewport="))?.split("=")[1];
const BASE = process.env.BASE ?? "http://localhost:3000";
const VIEWPORTS = { escritorio: { width: 1440, height: 900 }, movil: { width: 390, height: 844 } };
const sizes = Object.keys(VIEWPORTS).filter((k) => !only || k === only);
const db = new PrismaClient();
const browser = await chromium.launch();

async function shot(page, dir, name, url) {
  await page.goto(BASE + url, { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(dir, `${name}.png`), fullPage: true });
  console.log("OK", path.relative(process.cwd(), path.join(dir, `${name}.png`)));
}

if (vacio) {
  await db.homeImage.deleteMany();
  await db.product.updateMany({ data: { active: false } });
  for (const s of sizes) {
    const dir = path.join(out, s);
    fs.mkdirSync(dir, { recursive: true });
    const pg = await browser.newPage({ viewport: VIEWPORTS[s] });
    await shot(pg, dir, "inicio-vacio", "/");
  }
  await browser.close();
  await db.$disconnect();
  process.exit(0);
}

// Pedido demo para las pantallas de cuenta, pago y panel (se borra al terminar).
const cust = await db.customer.findUnique({ where: { email: "compras@aprobado.example" } });
const shipBefore = await db.setting.findUnique({ where: { key: "shippingFlatCop" } });
await db.setting.upsert({ where: { key: "shippingFlatCop" }, create: { key: "shippingFlatCop", value: "15000" }, update: { value: "15000" } });
const order = await db.order.create({
  data: {
    number: "PED-0000-0001", customerId: cust.id, subtotal: 100000, shipping: 15000, total: 115000, contentHash: "capturas-demo",
    status: "EN_PRODUCCION", paymentStatus: "PAGADO", paidAt: new Date(),
    history: { create: [
      { kind: "ESTADO", fromStatus: "PENDIENTE_PAGO", toStatus: "CONFIRMADO", note: "Pago aprobado", customerVisible: true },
      { kind: "MENSAJE", note: "Tu pedido entra a producción esta semana.", customerVisible: true, userName: "Equipo" },
    ] },
    billingName: "Empaques Aprobados S.A.S.", billingNit: "900123456", billingDv: "8", billingEmail: "facturas@aprobado.example", billingAddress: "Calle 10 # 20-30", billingCity: "Medellín", billingDept: "Antioquia",
    contactName: "Laura Gómez", contactPhone: "3001112233", shipLabel: "Bodega", shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Antioquia", shipCity: "Medellín", shipLine1: "Calle 1 # 2-3", shipLine2: "", shipNotes: "",
    items: { create: [{ productName: "Caja demo", productCode: "DEMO", materialName: "Cartulina", gauge: "350 g", quantity: 1000, unitPrice: 100, lineTotal: 100000 }] },
    payments: { create: { reference: "PED-0000-0001-cap", amountInCents: 11500000, currency: "COP", status: "APPROVED" } },
  },
});
const quote = await db.quoteRequest.findFirst({ orderBy: { number: "asc" } });
const [product, material, guide] = await Promise.all([
  db.product.findFirst({ where: { active: true }, orderBy: { name: "asc" } }),
  db.material.findFirst({ where: { available: true } }),
  db.die.findFirst(),
]);

try {
  for (const s of sizes) {
    const dir = path.join(out, s);
    fs.mkdirSync(dir, { recursive: true });
    const ctx = await browser.newContext({ viewport: VIEWPORTS[s] });
    const pg = await ctx.newPage();

    // Público sin sesión
    await shot(pg, dir, "inicio", "/");
    await shot(pg, dir, "catalogo", "/catalogo");
    if (product) await shot(pg, dir, "ficha", `/producto/${product.slug}`);
    await shot(pg, dir, "materiales", "/materiales");
    await shot(pg, dir, "como-trabajamos", "/como-trabajamos");
    await shot(pg, dir, "contacto", "/contacto");
    await shot(pg, dir, "cotizar", "/cotizar");
    await shot(pg, dir, "registro", "/cuenta/registro");
    await shot(pg, dir, "ingreso", "/cuenta/ingresar");
    await shot(pg, dir, "carrito-vacio", "/carrito");

    // Cliente aprobado
    await pg.goto(BASE + "/cuenta/ingresar");
    await pg.getByLabel("Correo electrónico *").fill("compras@aprobado.example");
    await pg.getByLabel("Contraseña *").fill("Cliente2026!!");
    await pg.getByRole("button", { name: "Ingresar" }).click();
    await pg.waitForURL(BASE + "/cuenta");
    await shot(pg, dir, "cuenta", "/cuenta");
    if (product) {
      await pg.goto(BASE + `/producto/${product.slug}`);
      await pg.getByRole("button", { name: "Agregar al carrito" }).click();
      await pg.getByText("Agregado a tu carrito.").waitFor();
      await shot(pg, dir, "ficha-cliente", `/producto/${product.slug}`);
    }
    await shot(pg, dir, "carrito", "/carrito");
    await shot(pg, dir, "checkout", "/checkout");
    await shot(pg, dir, "pago-resultado", "/pago/resultado?ref=PED-0000-0001-cap");
    await shot(pg, dir, "pedidos", "/cuenta/pedidos");
    await shot(pg, dir, "pedido-detalle", "/cuenta/pedidos/PED-0000-0001");
    await pg.goto(BASE + "/carrito");
    while (await pg.getByRole("button", { name: /^Quitar/ }).count()) {
      await pg.getByRole("button", { name: /^Quitar/ }).first().click();
      await pg.waitForLoadState("networkidle");
    }

    // Panel
    const ad = await (await browser.newContext({ viewport: VIEWPORTS[s] })).newPage();
    await ad.goto(BASE + "/admin/login");
    await shot(ad, dir, "admin-login", "/admin/login");
    await ad.getByLabel(/Correo/).fill("admin@digibox.co");
    await ad.getByLabel(/Contraseña/).fill("Digibox2026!");
    await ad.getByRole("button", { name: /Entrar|Ingresar/ }).click();
    await ad.waitForURL(BASE + "/admin");
    const panel = [["admin-resumen", "/admin"], ["admin-productos", "/admin/productos"], ["admin-categorias", "/admin/categorias"], ["admin-materiales", "/admin/materiales"], ["admin-guias", "/admin/guias"], ["admin-cotizaciones", "/admin/cotizaciones"], ["admin-clientes", "/admin/clientes"], ["admin-pedidos", "/admin/pedidos"], ["admin-inicio", "/admin/inicio"], ["admin-ajustes", "/admin/ajustes"], ["admin-cuenta", "/admin/cuenta"]];
    if (product) panel.push(["admin-producto-editar", `/admin/productos/${product.id}`]);
    if (material) panel.push(["admin-material-editar", `/admin/materiales/${material.id}`]);
    if (guide) panel.push(["admin-guia-editar", `/admin/guias/${guide.id}`]);
    if (quote) panel.push(["admin-cotizacion-detalle", `/admin/cotizaciones/${quote.id}`]);
    panel.push(["admin-pedido-detalle", `/admin/pedidos/${order.id}`]);
    for (const [n, u] of panel) await shot(ad, dir, n, u);
    await ctx.close();
  }
} finally {
  await db.order.delete({ where: { id: order.id } }).catch(() => {});
  if (shipBefore) await db.setting.update({ where: { key: "shippingFlatCop" }, data: { value: shipBefore.value } });
  else await db.setting.delete({ where: { key: "shippingFlatCop" } }).catch(() => {});
  await db.$disconnect();
  await browser.close();
}
