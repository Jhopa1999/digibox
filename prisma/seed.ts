import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import { placeholder, swatch } from "./placeholders";
import { saveImage } from "../src/lib/media";

const db = new PrismaClient();
const J = (v: unknown) => JSON.stringify(v);
type Sh = "box" | "envelope" | "bag" | "tag" | "tray";

async function img(shape: Sh, color: string, variant = 0, alt = "") {
  return saveImage(await placeholder(shape, color, variant), alt);
}

async function main() {
  if ((await db.product.count()) > 0 && process.env.SEED_FORCE !== "1" && (process.env.DATABASE_URL ?? "").startsWith("postgres")) {
    console.error("La base ya tiene datos. El seed BORRA todo. Para continuar define SEED_FORCE=1.");
    process.exit(1);
  }
  console.log("Limpiando…");
  await db.quoteStatusLog.deleteMany(); await db.quoteNote.deleteMany(); await db.quoteAttachment.deleteMany();
  await db.quoteItem.deleteMany(); await db.quoteRequest.deleteMany();
  await db.payment.deleteMany(); await db.orderItem.deleteMany(); await db.order.deleteMany();
  await db.address.deleteMany(); await db.customer.deleteMany(); await db.setting.deleteMany();
  await db.priceTier.deleteMany();
  await db.productDie.deleteMany(); await db.productMaterial.deleteMany();
  await db.productImage.deleteMany(); await db.materialImage.deleteMany(); await db.dieImage.deleteMany();
  await db.product.deleteMany(); await db.die.deleteMany(); await db.material.deleteMany();
  await db.category.deleteMany(); await db.mediaAsset.deleteMany(); await db.user.deleteMany();

  await db.user.createMany({
    data: [
      { email: "admin@digibox.co", name: "Administrador DIGIBOX", role: "ADMIN", passwordHash: await bcrypt.hash("Digibox2026!", 10) },
      { email: "ventas@digibox.co", name: "Equipo Comercial", role: "COMERCIAL", passwordHash: await bcrypt.hash("Ventas2026!", 10) },
    ],
  });

  // Ajustes y clientes demo (solo seed local; bootstrap.ts de producción no crea clientes)
  await db.setting.create({ data: { key: "shippingFlatCop", value: "0" } }); // 0 = por definir
  // Clientes demo con contraseña publicada en el repositorio: nunca en producción salvo SEED_DEMO_CUSTOMERS=1.
  if (process.env.NODE_ENV !== "production" || process.env.SEED_DEMO_CUSTOMERS === "1") {
    const demoHash = await bcrypt.hash("Cliente2026!!", 10);
    const demo = await db.customer.create({
      data: {
        email: "compras@aprobado.example", passwordHash: demoHash, companyName: "Empaques Aprobados S.A.S.", nit: "900123456", contactName: "Laura Gómez", phone: "3001112233",
        status: "APROBADO", approvedAt: new Date(), termsAcceptedAt: new Date(),
        billingName: "Empaques Aprobados S.A.S.", billingNit: "900123456", billingDv: "8", billingEmail: "facturas@aprobado.example", billingAddress: "Calle 10 # 20-30", billingCity: "Medellín", billingDept: "Antioquia",
      },
    });
    await db.address.create({ data: { customerId: demo.id, label: "Bodega principal", contactName: "Laura Gómez", phone: "3001112233", department: "Antioquia", city: "Medellín", line1: "Carrera 50 # 12-34", isDefault: true } });
    await db.customer.create({
      data: { email: "compras@pendiente.example", passwordHash: demoHash, companyName: "Cajas Pendientes Ltda.", nit: "800765432", contactName: "Carlos Ruiz", phone: "3109998877", termsAcceptedAt: new Date() },
    });
  }

  // Categorías
  const catDefs = [
    { slug: "cajas", name: "Cajas", description: "Cajas troqueladas en cartulina y cartón: plegadizas, autoarmables, de regalo y de envío.", shape: "box" as Sh, color: "#c19a6b" },
    { slug: "sobres", name: "Sobres", description: "Sobres troquelados para documentos, tarjetas, invitaciones y material comercial.", shape: "envelope" as Sh, color: "#d9c7a3" },
    { slug: "bolsas", name: "Bolsas", description: "Bolsas de papel y cartulina con asa para comercio y regalo.", shape: "bag" as Sh, color: "#e2461f" },
    { slug: "otros-productos", name: "Otros productos", description: "Etiquetas, exhibidores, bandejas y empaques troquelados especiales.", shape: "tray" as Sh, color: "#2f4a3d" },
  ];
  const cats: Record<string, string> = {};
  let order = 0;
  for (const c of catDefs) {
    const a = await img(c.shape, c.color, 0, c.name);
    const row = await db.category.create({ data: { slug: c.slug, name: c.name, description: c.description, imageId: a.id, sortOrder: order++ } });
    cats[c.slug] = row.id;
  }

  // Materiales
  const matDefs = [
    { code: "MAT-001", slug: "cartulina-sbs", name: "Cartulina SBS", kind: "Cartulina", color: "#f1ece1", pattern: "plain" as const,
      description: "Cartulina blanca de una sola cara con excelente superficie de impresión. Ideal para cajas de presentación y cosmética.",
      gauges: ["250 g", "300 g", "350 g"], colors: ["Blanco"], specs: [{ label: "Superficie", value: "Estucada brillante" }, { label: "Uso recomendado", value: "Cajas plegadizas, sobres, estuches" }] },
    { code: "MAT-002", slug: "kraft", name: "Cartulina Kraft", kind: "Cartulina", color: "#b88a5a", pattern: "grain" as const,
      description: "Cartulina natural de fibra larga, resistente y con aspecto artesanal. Excelente para marcas con enfoque sostenible.",
      gauges: ["250 g", "300 g"], colors: ["Natural"], specs: [{ label: "Superficie", value: "Mate rugosa" }, { label: "Reciclable", value: "Sí" }] },
    { code: "MAT-003", slug: "carton-corrugado", name: "Cartón corrugado microcanal", kind: "Cartón", color: "#a9814f", pattern: "lines" as const,
      description: "Cartón corrugado de pared sencilla (flauta E/F), liviano y resistente. Pensado para cajas de envío y estuches reforzados.",
      gauges: ["1.5 mm", "2 mm", "3 mm"], colors: ["Kraft", "Blanco"], specs: [{ label: "Resistencia", value: "Alta al apilamiento" }, { label: "Uso recomendado", value: "Cajas de envío, e-commerce" }] },
    { code: "MAT-004", slug: "papel-couche", name: "Papel couché", kind: "Papel especial", color: "#e8e4da", pattern: "plain" as const,
      description: "Papel estucado de alto gramaje para bolsas y sobres con impresión a todo color y acabado profesional.",
      gauges: ["150 g", "200 g"], colors: ["Blanco"], specs: [{ label: "Acabados", value: "Brillante o mate" }] },
    { code: "MAT-005", slug: "polipropileno", name: "Polipropileno (PP) translúcido", kind: "Plástico", color: "#9fc3cf", pattern: "dots" as const,
      description: "Lámina plástica rígida y transparente para cajas con visibilidad del producto y estuches resistentes a la humedad.",
      gauges: ["0.3 mm", "0.4 mm", "0.5 mm"], colors: ["Transparente", "Translúcido", "Blanco"], specs: [{ label: "Resistencia a humedad", value: "Alta" }, { label: "Uso recomendado", value: "Estuches, cajas con visibilidad" }] },
  ];
  const mats: Record<string, string> = {};
  for (const m of matDefs) {
    const a1 = await saveImage(await swatch(m.color, m.pattern), m.name);
    const a2 = await saveImage(await swatch(m.color, "grain"), `${m.name} textura`);
    const row = await db.material.create({
      data: {
        code: m.code, slug: m.slug, name: m.name, kind: m.kind, description: m.description, gauges: J(m.gauges), colors: J(m.colors), specs: J(m.specs),
        notes: "Disponibilidad sujeta a inventario del proveedor. Consulta por otros calibres.",
        images: { create: [{ assetId: a1.id, isPrimary: true, sortOrder: 0 }, { assetId: a2.id, sortOrder: 1 }] },
      },
    });
    mats[m.slug] = row.id;
  }

  // Guías
  const dieDefs = [
    { code: "GU-0012", name: "Caja plegadiza fondo automático 20x15x8", dimensions: "20 x 15 x 8 cm", cost: 650000, status: "EXISTENTE", notes: "Guía propia, buen estado. Usada en 6 pedidos." },
    { code: "GU-0027", name: "Caja de envío tipo E-commerce 30x22x10", dimensions: "30 x 22 x 10 cm", cost: 820000, status: "EXISTENTE", notes: "Troquel en madera con cuchilla nueva." },
    { code: "GU-0033", name: "Sobre carta con solapa 24x32", dimensions: "24 x 32 cm", cost: 380000, status: "EXISTENTE", notes: "" },
    { code: "GU-0041", name: "Bolsa con asa mediana 25x30x10", dimensions: "25 x 30 x 10 cm", cost: 540000, status: "EXISTENTE", notes: "" },
    { code: "GU-0058", name: "Caja de regalo con tapa 18x18x6", dimensions: "18 x 18 x 6 cm", cost: 720000, status: "POR_FABRICAR", notes: "Cotizada con proveedor, en espera de aprobación." },
    { code: "GU-0019", name: "Bandeja exhibidor 28x20x6", dimensions: "28 x 20 x 6 cm", cost: 610000, status: "EXISTENTE", notes: "" },
  ];
  const dies: Record<string, string> = {};
  for (const d of dieDefs) {
    const a = await img("tray", "#c9bba0", 0, d.name);
    const row = await db.die.create({ data: { ...d, description: d.name, acquiredAt: new Date("2025-06-15"), images: { create: [{ assetId: a.id }] } } });
    dies[d.code] = row.id;
  }

  // Productos
  type Box3dT = "tuck" | "lid-base" | "mailer" | "briefcase";
  type PD = {
    code: string; slug: string; name: string; cat: string; shape: Sh; colors: string[]; short: string; long: string; dims: string;
    specs: { label: string; value: string }[]; productColors: string[]; gauges: string[]; tags: string[]; min: number; unit: string; pack?: number;
    box?: [Box3dT, number, number, number]; tiers?: { from: number; label: string }[]; notes: string; mats: string[]; dies: string[]; featured?: boolean; matMin?: Record<string, number>;
  };
  const P: PD[] = [
    { code: "CJ-001", slug: "caja-plegadiza-fondo-automatico", name: "Caja plegadiza fondo automático", cat: "cajas", shape: "box", colors: ["#c19a6b", "#f1ece1", "#2f4a3d"], featured: true,
      short: "Caja plegadiza de armado rápido con fondo automático, ideal para productos livianos de retail.",
      long: "Caja troquelada en una sola pieza con fondo automático que se arma en segundos y soporta carga media.\nPuede imprimirse a todo color y recibir acabados como laminado mate, UV sectorizado o estampado.",
      dims: "20 x 15 x 8 cm", box: ["tuck", 200, 150, 80], specs: [{ label: "Tipo de cierre", value: "Lengüeta de seguridad" }, { label: "Impresión", value: "Offset 4 colores + Pantone" }, { label: "Acabados", value: "Laminado, UV, hot stamping" }],
      productColors: ["Blanco", "Natural", "Personalizado"], gauges: ["300 g", "350 g"], tags: ["Más vendido", "Retail"], min: 1000, unit: "unidades", pack: 100,
      tiers: [{ from: 1000, label: "Pedido mínimo" }, { from: 5000, label: "Precio por volumen" }, { from: 10000, label: "Condiciones especiales" }],
      notes: "Tiempo de producción estimado: 10 a 15 días hábiles, según acabados.", mats: ["cartulina-sbs", "kraft"], dies: ["GU-0012"] },
    { code: "CJ-002", slug: "caja-de-envio-ecommerce", name: "Caja de envío e-commerce", cat: "cajas", shape: "box", colors: ["#a9814f", "#e8e0d0"], featured: true,
      short: "Caja de cartón microcorrugado autoarmable para envíos, resistente y liviana.",
      long: "Caja de envío en microcorrugado con cierre de solapas y tira de rasgado opcional. Protege el producto durante el transporte y permite impresión en el exterior.",
      dims: "30 x 22 x 10 cm", box: ["mailer", 300, 220, 100], specs: [{ label: "Tipo", value: "Autoarmable, cierre con solapas" }, { label: "Flauta", value: "E / F" }, { label: "Impresión", value: "Flexografía 1 a 2 tintas" }],
      productColors: ["Kraft", "Blanco"], gauges: ["1.5 mm", "2 mm", "3 mm"], tags: ["E-commerce", "Resistente"], min: 500, unit: "unidades", pack: 50,
      tiers: [{ from: 500, label: "Pedido mínimo" }, { from: 2000, label: "Precio por volumen" }],
      notes: "Se puede añadir cinta de rasgado o sello de seguridad.", mats: ["carton-corrugado"], dies: ["GU-0027"], matMin: {} },
    { code: "CJ-003", slug: "caja-de-regalo-con-tapa", name: "Caja de regalo con tapa", cat: "cajas", shape: "box", colors: ["#2f4a3d", "#e2461f"], featured: true,
      short: "Caja rígida con tapa independiente para presentaciones premium.",
      long: "Caja con tapa y base para regalo corporativo, cosmética y joyería. Admite forros especiales y acabados de lujo.",
      dims: "18 x 18 x 6 cm", box: ["lid-base", 180, 180, 60], specs: [{ label: "Cierre", value: "Tapa independiente" }, { label: "Acabados", value: "Laminado soft-touch, relieve" }],
      productColors: ["Blanco", "Natural"], gauges: ["350 g"], tags: ["Premium", "Regalo"], min: 1000, unit: "unidades", pack: 100,
      notes: "Fabricación sujeta a confirmación de medidas en la cotización.", mats: ["cartulina-sbs"], dies: ["GU-0058"] },
    { code: "SB-001", slug: "sobre-carta-con-solapa", name: "Sobre carta con solapa", cat: "sobres", shape: "envelope", colors: ["#d9c7a3", "#f1ece1"], featured: true,
      short: "Sobre troquelado para documentos tamaño carta, con solapa y franja adhesiva.",
      long: "Sobre para documentos y papelería corporativa. Impresión personalizada de logo y datos de la empresa.",
      dims: "24 x 32 cm", specs: [{ label: "Cierre", value: "Franja autoadhesiva" }, { label: "Formato", value: "Carta" }],
      productColors: ["Blanco", "Kraft"], gauges: ["150 g", "200 g", "250 g"], tags: ["Corporativo"], min: 1000, unit: "unidades", pack: 100,
      tiers: [{ from: 1000, label: "Pedido mínimo" }, { from: 10000, label: "Precio por volumen" }],
      notes: "Impresión a 1 o 2 tintas.", mats: ["cartulina-sbs", "kraft", "papel-couche"], dies: ["GU-0033"] },
    { code: "SB-002", slug: "sobre-para-tarjetas", name: "Sobre para tarjetas e invitaciones", cat: "sobres", shape: "envelope", colors: ["#f1ece1", "#c19a6b"],
      short: "Sobre pequeño en papel especial para invitaciones, tarjetas y bonos de regalo.",
      long: "Sobre de acabado fino, con solapa triangular. Perfecto para eventos y papelería de marca.",
      dims: "13 x 18 cm", specs: [{ label: "Solapa", value: "Triangular" }],
      productColors: ["Blanco", "Natural"], gauges: ["150 g", "200 g"], tags: ["Eventos"], min: 500, unit: "unidades", pack: 50,
      notes: "Disponible con forro interior impreso.", mats: ["papel-couche", "cartulina-sbs"], dies: [] },
    { code: "BL-001", slug: "bolsa-con-asa-mediana", name: "Bolsa con asa mediana", cat: "bolsas", shape: "bag", colors: ["#e2461f", "#1b1a17", "#f1ece1"], featured: true,
      short: "Bolsa de papel con asa para retail, resistente y personalizable.",
      long: "Bolsa con fuelle y base reforzada, asa de cuerda o cinta. Ideal para tiendas, boutiques y eventos.",
      dims: "25 x 30 x 10 cm", box: ["briefcase", 250, 300, 100], specs: [{ label: "Asa", value: "Cuerda o cinta" }, { label: "Refuerzo", value: "Base y boca" }, { label: "Impresión", value: "Offset a todo color" }],
      productColors: ["Blanco", "Negro", "Kraft", "Personalizado"], gauges: ["150 g", "200 g"], tags: ["Retail", "Más vendido"], min: 1000, unit: "unidades", pack: 100,
      tiers: [{ from: 1000, label: "Pedido mínimo" }, { from: 5000, label: "Precio por volumen" }],
      notes: "Peso máximo recomendado: 3 kg.", mats: ["papel-couche", "kraft"], dies: ["GU-0041"] },
    { code: "OT-001", slug: "bandeja-exhibidor", name: "Bandeja exhibidor de mostrador", cat: "otros-productos", shape: "tray", colors: ["#2f4a3d", "#c19a6b"],
      short: "Exhibidor troquelado para mostrador, con frente inclinado para destacar productos.",
      long: "Bandeja autoarmable pensada para punto de venta: dulces, cosmética, accesorios. Se despacha plana para ahorrar espacio.",
      dims: "28 x 20 x 6 cm", specs: [{ label: "Despacho", value: "Plano, autoarmable" }],
      productColors: ["Kraft", "Blanco"], gauges: ["2 mm", "3 mm"], tags: ["Punto de venta"], min: 500, unit: "unidades", pack: 50,
      notes: "Se puede imprimir con el diseño de la marca.", mats: ["carton-corrugado", "cartulina-sbs"], dies: ["GU-0019"] },
    { code: "OT-002", slug: "estuche-plastico-transparente", name: "Estuche plástico transparente", cat: "otros-productos", shape: "tag", colors: ["#9fc3cf", "#e8f1f4"],
      short: "Estuche en polipropileno translúcido para mostrar el producto, resistente a la humedad.",
      long: "Estuche troquelado en lámina de polipropileno con cierre de pestañas. Permite ver el contenido sin abrirlo.",
      dims: "12 x 8 x 4 cm", specs: [{ label: "Cierre", value: "Pestañas de encaje" }],
      productColors: ["Transparente", "Translúcido"], gauges: ["0.3 mm", "0.4 mm"], tags: ["Visibilidad"], min: 2000, unit: "unidades", pack: 100,
      notes: "Cantidad mínima mayor por el tipo de material.", mats: ["polipropileno"], dies: [], matMin: { polipropileno: 3000 } },
  ];

  for (const p of P) {
    const imgs = [];
    for (let v = 0; v < Math.min(3, p.colors.length + 1); v++) imgs.push(await img(p.shape, p.colors[v % p.colors.length], v, `${p.name} - foto ${v + 1}`));
    await db.product.create({
      data: {
        code: p.code, slug: p.slug, name: p.name, categoryId: cats[p.cat], shortDesc: p.short, longDesc: p.long, dimensions: p.dims,
        ...(p.box ? { box3dType: p.box[0], boxLength: p.box[1], boxWidth: p.box[2], boxHeight: p.box[3] } : {}),
        specs: J(p.specs), colors: J(p.productColors), gauges: J(p.gauges), tags: J(p.tags),
        minOrderQty: p.min, unit: p.unit, packSize: p.pack ?? 1, qtyTiers: J(p.tiers ?? []), buildNotes: p.notes, featured: !!p.featured,
        images: { create: imgs.map((a, i) => ({ assetId: a.id, isPrimary: i === 0, sortOrder: i })) },
        materials: { create: p.mats.map((m) => ({ materialId: mats[m], minQtyOverride: p.matMin?.[m] ?? null, restriction: m === "polipropileno" ? "Solo en calibres 0.3 y 0.4 mm" : "" })) },
        dies: { create: p.dies.map((d) => ({ dieId: dies[d] })) },
      },
    });
  }

  // Precios demo: COP enteros, IVA 19 % incluido, decrecientes con la cantidad. La primera escala es el mínimo
  // del producto (o del material). Sin precio a propósito: OT-002 (producto completo), SB-001 con papel couché y BL-001 con kraft.
  const priced: { slug: string; mat: string; gauge?: string; base: number }[] = [
    { slug: "caja-plegadiza-fondo-automatico", mat: "cartulina-sbs", base: 1850 },
    { slug: "caja-plegadiza-fondo-automatico", mat: "cartulina-sbs", gauge: "350 g", base: 2100 },
    { slug: "caja-plegadiza-fondo-automatico", mat: "kraft", base: 1650 },
    { slug: "caja-de-envio-ecommerce", mat: "carton-corrugado", base: 2900 },
    { slug: "caja-de-regalo-con-tapa", mat: "cartulina-sbs", base: 3400 },
    { slug: "sobre-carta-con-solapa", mat: "cartulina-sbs", base: 780 },
    { slug: "sobre-carta-con-solapa", mat: "kraft", base: 690 },
    { slug: "sobre-para-tarjetas", mat: "papel-couche", base: 950 },
    { slug: "sobre-para-tarjetas", mat: "cartulina-sbs", base: 1100 },
    { slug: "bolsa-con-asa-mediana", mat: "papel-couche", base: 2300 },
    { slug: "bandeja-exhibidor", mat: "carton-corrugado", base: 1900 },
    { slug: "bandeja-exhibidor", mat: "cartulina-sbs", base: 1700 },
  ];
  for (const d of priced) {
    const def = P.find((x) => x.slug === d.slug)!;
    const first = def.matMin?.[d.mat] ?? def.min;
    const steps: [number, number][] = [[1, 1], [5, 0.93], [10, 0.86]];
    const productId = (await db.product.findUniqueOrThrow({ where: { slug: d.slug } })).id;
    await db.priceTier.createMany({
      data: steps.map(([k, f]) => ({
        productId, materialId: mats[d.mat], gauge: d.gauge ?? "",
        fromQty: first * k, unitPrice: Math.round((d.base * f) / 10) * 10,
      })),
    });
  }

  // Cotizaciones de ejemplo
  const prod = await db.product.findMany();
  const bySlug = (s: string) => prod.find((p) => p.slug === s)!;
  const q1 = await db.quoteRequest.create({
    data: { number: 1001, status: "NUEVA", name: "Laura Martínez", company: "Cosméticos Aurora S.A.S.", phone: "3105550101", email: "laura@aurora.example", comments: "Necesitamos las cajas con laminado mate.",
      items: { create: [{ productId: bySlug("caja-plegadiza-fondo-automatico").id, productName: "Caja plegadiza fondo automático (CJ-001)", materialId: mats["cartulina-sbs"], quantity: 5000, customSize: "22 x 16 x 9 cm", needsNewDie: true }] },
      history: { create: { status: "NUEVA" } } },
  });
  await db.quoteRequest.create({
    data: { number: 1002, status: "COTIZADA", name: "Carlos Rojas", company: "Tienda Verde", phone: "3205550202", email: "carlos@tiendaverde.example",
      items: { create: [{ productId: bySlug("bolsa-con-asa-mediana").id, productName: "Bolsa con asa mediana (BL-001)", materialId: mats["kraft"], quantity: 3000, dieId: dies["GU-0041"] }] },
      history: { create: [{ status: "NUEVA" }, { status: "EN_REVISION" }, { status: "COTIZADA" }] },
      notes: { create: { body: "Guía existente GU-0041. Cotización enviada por correo." } } },
  });
  void q1;
  console.log("Seed listo. Admin: admin@digibox.co / Digibox2026!");
}

main().then(() => db.$disconnect()).catch(async (e) => { console.error(e); await db.$disconnect(); process.exit(1); });
