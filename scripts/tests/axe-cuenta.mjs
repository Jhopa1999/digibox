// axe sobre las pantallas de cliente y de panel nuevas. Requiere servidor, seed (cliente demo) y playwright + axe-core.
// Uso: NODE_PATH=/projects/sandbox/.qa/node_modules AXE_PATH=/projects/sandbox/.qa/node_modules/axe-core/axe.min.js node scripts/tests/axe-cuenta.mjs
import { createRequire } from "node:module";
import fs from "node:fs";
const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const B = process.env.BASE ?? "http://localhost:3000";
const axeSrc = fs.readFileSync(process.env.AXE_PATH ?? "/projects/sandbox/.qa/node_modules/axe-core/axe.min.js", "utf8");
const { PrismaClient } = require("@prisma/client");
const db = new PrismaClient();
const browser = await chromium.launch();
let bad = 0;

// Datos para las pantallas de pago: envio > 0 y un pedido demo con su pago (se borran al terminar).
const shipBefore = await db.setting.findUnique({ where: { key: "shippingFlatCop" } });
await db.setting.upsert({ where: { key: "shippingFlatCop" }, create: { key: "shippingFlatCop", value: "15000" }, update: { value: "15000" } });
const cust = await db.customer.findUnique({ where: { email: "compras@aprobado.example" } });
const demo = await db.order.create({
  data: {
    number: "PED-0000-0001", customerId: cust.id, subtotal: 100000, shipping: 15000, total: 115000, contentHash: "axe-demo",
    status: "LISTO", paymentStatus: "PAGADO", paidAt: new Date(), carrier: "Servientrega", trackingNumber: "TR-12345",
    history: { create: [
      { kind: "ESTADO", fromStatus: "PENDIENTE_PAGO", toStatus: "CONFIRMADO", note: "Pago aprobado", customerVisible: true },
      { kind: "MENSAJE", note: "Tu pedido sale esta semana.", customerVisible: true, userName: "Equipo" },
      { kind: "NOTA", note: "Nota interna de prueba", customerVisible: false, userName: "Equipo" },
    ] },
    billingName: "Empaques Aprobados S.A.S.", billingNit: "900123456", billingDv: "8", billingEmail: "facturas@aprobado.example", billingAddress: "Calle 10 # 20-30", billingCity: "Medellín", billingDept: "Antioquia",
    contactName: "Laura Gómez", contactPhone: "3001112233", shipLabel: "Bodega", shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Antioquia", shipCity: "Medellín", shipLine1: "Calle 1 # 2-3", shipLine2: "", shipNotes: "",
    items: { create: [{ productName: "Caja demo", productCode: "DEMO", materialName: "Cartulina", gauge: "350 g", quantity: 1000, unitPrice: 100, lineTotal: 100000 }] },
    payments: { create: { reference: "PED-0000-0001-axe", amountInCents: 11500000, currency: "COP", status: "DECLINED" } },
  },
});

const demoCancelled = await db.order.create({
  data: {
    number: "PED-0000-0002", customerId: cust.id, subtotal: 100000, shipping: 0, total: 100000, contentHash: "axe-demo-2",
    status: "CANCELADO", paymentStatus: "PAGADO", paidAt: new Date(), cancelledAt: new Date(), cancelReason: "Cliente pidió cambiar el pedido", refundRequired: true,
    billingName: "Empaques Aprobados S.A.S.", billingNit: "900123456", billingDv: "8", billingEmail: "facturas@aprobado.example", billingAddress: "Calle 10 # 20-30", billingCity: "Medellín", billingDept: "Antioquia",
    contactName: "Laura Gómez", contactPhone: "3001112233", shipLabel: "Bodega", shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Antioquia", shipCity: "Medellín", shipLine1: "Calle 1 # 2-3", shipLine2: "", shipNotes: "",
    items: { create: [{ productName: "Caja demo", productCode: "DEMO", materialName: "Cartulina", gauge: "350 g", quantity: 1000, unitPrice: 100, lineTotal: 100000 }] },
    history: { create: [{ kind: "ESTADO", fromStatus: "CONFIRMADO", toStatus: "CANCELADO", note: "Cliente pidió cambiar el pedido", customerVisible: true }] },
  },
});

// Pedido pendiente de pago nacido de una cotizacion (cuenta: boton de pago; panel: pago fuera de linea) y cotizacion aprobada (tarjeta de conversion).
const prodQ = await db.product.findFirst({ where: { active: true }, include: { materials: true } });
const addrQ = await db.address.findFirst({ where: { customerId: cust.id } }) ?? await db.address.create({ data: { customerId: cust.id, label: "Axe", contactName: "Recibe", phone: "3000000000", department: "Antioquia", city: "Medellín", line1: "Calle 1 # 2-3", line2: "", notes: "", isDefault: false } });
const quoteLinked = await db.quoteRequest.create({
  data: { number: 9_999_002, status: "APROBADA", name: "Laura", phone: "3001112233", email: "compras@aprobado.example", customerId: cust.id, items: { create: [{ productId: prodQ.id, productName: prodQ.name, materialId: prodQ.materials[0].materialId, quantity: 1000, customSize: "Medidas 9 x 9 x 4 cm" }] } },
});
const quoteFree = await db.quoteRequest.create({ data: { number: 9_999_003, status: "APROBADA", name: "Sin cliente", phone: "3001112233", email: "sin@cliente.example" } });
const demoQ = await db.order.create({
  data: {
    number: "PED-0000-0003", customerId: cust.id, source: "COTIZACION", subtotal: 150000, shipping: 10000, total: 160000, contentHash: "axe-demo-3", status: "PENDIENTE_PAGO",
    billingName: "Empaques Aprobados S.A.S.", billingNit: "900123456", billingDv: "8", billingEmail: "facturas@aprobado.example", billingAddress: "Calle 10 # 20-30", billingCity: "Medellín", billingDept: "Antioquia",
    contactName: "Laura Gómez", contactPhone: "3001112233", shipLabel: "Bodega", shipContactName: "Recibe", shipPhone: "3000000000", shipDepartment: "Antioquia", shipCity: "Medellín", shipLine1: "Calle 1 # 2-3", shipLine2: "", shipNotes: "",
    items: { create: [{ productName: "Caja de cotización", productCode: "DEMO", materialName: "Cartulina", quantity: 1000, unitPrice: 150, lineTotal: 150000, notes: "Medidas 9 x 9 x 4 cm" }] },
    history: { create: [{ kind: "ESTADO", toStatus: "PENDIENTE_PAGO", note: "Pedido creado desde la cotización", customerVisible: true, userName: "Equipo" }] },
  },
});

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
  for (const u of ["/", "/catalogo", "/materiales", "/como-trabajamos", "/contacto", "/cotizar", "/cuenta/registro", "/cuenta/ingresar"]) await scan(pg, u);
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
  await scan(pg, "/checkout");
  await scan(pg, "/cuenta/pedidos");
  await scan(pg, "/cuenta/pedidos/PED-0000-0001");
  await scan(pg, "/cuenta/pedidos/PED-0000-0002");
  await scan(pg, "/cuenta/pedidos/PED-0000-0003");
  await scan(pg, "/pago/resultado?ref=PED-0000-0001-axe");
  await pg.goto(B + "/carrito");
  await pg.getByRole("button", { name: /^Quitar/ }).first().click();
  await pg.getByText("Tu carrito está vacío.").waitFor();
  await scan(pg, "/carrito");
  await scan(pg, "/checkout");
  const ad = await browser.newPage({ viewport: { width: w, height: 900 } });
  await ad.goto(B + "/admin/login");
  await ad.getByLabel(/Correo/).fill("admin@digibox.co");
  await ad.getByLabel(/Contraseña/).fill("Digibox2026!");
  await ad.getByRole("button", { name: /Entrar|Ingresar/ }).click();
  await ad.waitForURL(B + "/admin");
  for (const u of ["/admin", "/admin/clientes", "/admin/ajustes", "/admin/pedidos"]) await scan(ad, u);
  const prodAx = await db.product.findFirst({ where: { materials: { some: {} } } });
  const matAx = await db.material.findFirst();
  for (const u of ["/admin/productos", `/admin/productos/${prodAx.id}`, "/admin/productos/nuevo", `/admin/materiales/${matAx.id}`]) await scan(ad, u);
  await ad.goto(B + "/admin/clientes");
  await ad.getByRole("link", { name: /Cajas Pendientes/ }).click();
  await ad.waitForURL(/\/admin\/clientes\/.+/);
  await scan(ad, new URL(ad.url()).pathname);
  await scan(ad, `/admin/pedidos/${demo.id}`);
  await scan(ad, `/admin/pedidos/${demoCancelled.id}`);
  await scan(ad, `/admin/pedidos/${demoQ.id}`);
  await scan(ad, `/admin/cotizaciones/${quoteLinked.id}`);
  await scan(ad, `/admin/cotizaciones/${quoteFree.id}`);
  await scan(ad, "/admin/pedidos?estado=LISTO&pago=PAGADO");
}
await db.order.deleteMany({ where: { id: { in: [demo.id, demoCancelled.id, demoQ.id] } } });
await db.quoteRequest.deleteMany({ where: { id: { in: [quoteLinked.id, quoteFree.id] } } });
if (shipBefore) await db.setting.update({ where: { key: "shippingFlatCop" }, data: { value: shipBefore.value } });
await db.$disconnect();
await browser.close();
console.log(bad ? "FAIL" : "AXE OK");
process.exit(bad ? 1 : 0);
