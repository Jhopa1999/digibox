"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { setFlash } from "@/lib/flash";
import { parseUses } from "@/lib/uses";
import { slugify } from "@/lib/format";
import { list, parseSpecLines, parseTierLines, splitCsv } from "@/lib/json";
import { validateTierLines } from "@/lib/pricing";
import { validateBox3d } from "@/lib/box3d";
import { isImageFile, saveImage } from "@/lib/media";
import { gcAsset, saveUploads } from "./images";

const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();
const n = (fd: FormData, k: string, d = 0) => {
  const v = parseInt(String(fd.get(k) ?? ""), 10);
  return Number.isFinite(v) ? v : d;
};
const J = (v: unknown) => JSON.stringify(v);
const bust = () => revalidatePath("/", "layout");

async function uniqueSlug(model: "product" | "category" | "material", base: string, selfId?: string) {
  let slug = slugify(base) || "item", i = 2;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const m = db[model] as any;
  while (await m.findFirst({ where: { slug, ...(selfId ? { NOT: { id: selfId } } : {}) } })) slug = `${slugify(base)}-${i++}`;
  return slug;
}

type Result = { error?: string };
function fail(e: unknown): Result {
  if (e instanceof Error && /Unique constraint/.test(e.message)) return { error: "Ya existe un registro con ese código o referencia. Usa uno diferente." };
  console.error(e);
  return { error: "No se pudo guardar. Revisa los datos." };
}

/* ───── Productos ───── */
export async function saveProduct(id: string | null, fd: FormData): Promise<Result> {
  await requireUser();
  const name = s(fd, "name"), code = s(fd, "code"), categoryId = s(fd, "categoryId");
  if (!name || !code || !categoryId) return { error: "Nombre, referencia y categoría son obligatorios." };
  const materialIds = [...fd.keys()].filter((k) => k.startsWith("mat_")).map((k) => k.slice(4));
  const dieIds = [...fd.keys()].filter((k) => k.startsWith("die_")).map((k) => k.slice(4));
  const box = validateBox3d({ type: s(fd, "box3dType"), length: s(fd, "boxLength"), width: s(fd, "boxWidth"), height: s(fd, "boxHeight") });
  if ("error" in box) return { error: box.error };
  const data = {
    ...box.data,
    code, name, categoryId,
    slug: await uniqueSlug("product", s(fd, "slug") || name, id ?? undefined),
    shortDesc: s(fd, "shortDesc"), longDesc: s(fd, "longDesc"), dimensions: s(fd, "dimensions"),
    specs: J(parseSpecLines(s(fd, "specs"))), colors: J(splitCsv(s(fd, "colors"))), gauges: J(splitCsv(s(fd, "gauges"))), tags: J(splitCsv(s(fd, "tags"))),
    buildNotes: s(fd, "buildNotes"),
    minOrderQty: Math.max(1, n(fd, "minOrderQty", 1)), unit: s(fd, "unit") || "unidades", packSize: Math.max(1, n(fd, "packSize", 1)),
    qtyTiers: J(parseTierLines(s(fd, "tiers"))),
    featured: fd.has("featured"), active: fd.has("active"),
    seoTitle: s(fd, "seoTitle"), seoDesc: s(fd, "seoDesc"),
  };
  let pid = id;
  try {
    if (id) await db.product.update({ where: { id }, data });
    else pid = (await db.product.create({ data })).id;
    await db.productMaterial.deleteMany({ where: { productId: pid! } });
    await db.productDie.deleteMany({ where: { productId: pid! } });
    await db.productMaterial.createMany({
      data: materialIds.map((m) => ({ productId: pid!, materialId: m, minQtyOverride: n(fd, `matmin_${m}`, 0) || null, restriction: s(fd, `matres_${m}`) })),
    });
    await db.productDie.createMany({ data: dieIds.map((d) => ({ productId: pid!, dieId: d })) });
    await saveUploads("product", pid!, fd.getAll("files"));
  } catch (e) { return fail(e); }
  bust();
  const slug = (await db.product.findUnique({ where: { id: pid! }, select: { slug: true } }))?.slug;
  await setFlash({ kind: "ok", text: "Cambios guardados.", ...(slug ? { href: `/producto/${slug}`, linkLabel: "Ver en el sitio" } : {}) });
  redirect(`/admin/productos/${pid}`);
}

/** Escalas de precio por material y calibre. Campos: `tiers|<materialId>|<calibre codificado, vacío = todos>`. */
export async function savePrices(productId: string, fd: FormData): Promise<Result & { ok?: string }> {
  await requireUser();
  const product = await db.product.findUnique({ where: { id: productId }, include: { materials: { include: { material: true } } } });
  if (!product) return { error: "El producto no existe." };
  const scopes: { materialId: string; gauge: string; tiers: { fromQty: number; unitPrice: number }[] }[] = [];
  const seen = new Set<string>();
  for (const [key, value] of fd.entries()) {
    if (!key.startsWith("tiers|") || typeof value !== "string") continue;
    const [, materialId, enc = ""] = key.split("|");
    let gauge: string;
    try { gauge = decodeURIComponent(enc); } catch { return { error: "Calibre no válido." }; }
    const pm = product.materials.find((m) => m.materialId === materialId);
    if (!pm) return { error: "Uno de los materiales no es compatible con este producto." };
    const label = gauge ? `${pm.material.name}, calibre ${gauge}` : `${pm.material.name}, todos los calibres`;
    if (gauge && !list(product.gauges).includes(gauge) && !list(pm.material.gauges).includes(gauge)) return { error: `${label}: el calibre no existe en el producto ni en el material.` };
    const scopeKey = `${materialId}|${gauge}`;
    if (seen.has(scopeKey)) return { error: `${label}: aparece repetido en el formulario.` };
    seen.add(scopeKey);
    const parsed = validateTierLines(value, label);
    if (parsed.error) return { error: parsed.error };
    scopes.push({ materialId, gauge, tiers: parsed.tiers });
  }
  try {
    await db.$transaction(async (tx) => {
      for (const sc of scopes) await tx.priceTier.deleteMany({ where: { productId, materialId: sc.materialId, gauge: sc.gauge } });
      const data = scopes.flatMap((sc) => sc.tiers.map((t) => ({ productId, materialId: sc.materialId, gauge: sc.gauge, ...t })));
      if (data.length) await tx.priceTier.createMany({ data });
    });
  } catch (e) { return fail(e); }
  bust(); revalidatePath("/admin/productos");
  return { ok: "Precios guardados." };
}

export async function toggleProduct(id: string) {
  await requireUser();
  const p = await db.product.findUnique({ where: { id } });
  if (p) await db.product.update({ where: { id }, data: { active: !p.active } });
  bust(); revalidatePath("/admin/productos");
}

export async function deleteProduct(id: string) {
  await requireUser(["ADMIN"]);
  const imgs = await db.productImage.findMany({ where: { productId: id } });
  await db.product.delete({ where: { id } });
  for (const i of imgs) await gcAsset(i.assetId);
  bust();
  redirect("/admin/productos");
}

/* ───── Categorías ───── */
export async function saveCategory(id: string | null, fd: FormData) {
  await requireUser();
  const name = s(fd, "name");
  if (!name) {
    await setFlash({ kind: "error", text: "El nombre es obligatorio." });
    redirect("/admin/categorias");
  }
  const data = {
    name, slug: await uniqueSlug("category", s(fd, "slug") || name, id ?? undefined),
    description: s(fd, "description"), sortOrder: n(fd, "sortOrder"), active: fd.has("active"),
    seoTitle: s(fd, "seoTitle"), seoDesc: s(fd, "seoDesc"),
    useCase: parseUses(s(fd, "useCase")).map((u) => u.label).join(", "),
  };
  const cat = id ? await db.category.update({ where: { id }, data }) : await db.category.create({ data });
  const f = fd.get("file");
  if (f instanceof File && isImageFile(f)) {
    const asset = await saveImage(Buffer.from(await f.arrayBuffer()), name);
    const old = cat.imageId;
    await db.category.update({ where: { id: cat.id }, data: { imageId: asset.id } });
    if (old) await gcAsset(old);
  }
  bust();
  redirect("/admin/categorias");
}

export async function deleteCategory(id: string) {
  await requireUser(["ADMIN"]);
  const count = await db.product.count({ where: { categoryId: id } });
  if (count > 0) {
    await setFlash({ kind: "error", text: `No se puede eliminar: tiene ${count} producto(s). Muévelos o desactiva la categoría.` });
    redirect("/admin/categorias");
  }
  const c = await db.category.delete({ where: { id } });
  if (c.imageId) await gcAsset(c.imageId);
  bust();
  redirect("/admin/categorias");
}

/* ───── Materiales ───── */
export async function saveMaterial(id: string | null, fd: FormData): Promise<Result> {
  await requireUser();
  const name = s(fd, "name"), code = s(fd, "code");
  if (!name || !code) return { error: "Nombre y código son obligatorios." };
  const data = {
    code, name, slug: await uniqueSlug("material", s(fd, "slug") || name, id ?? undefined), kind: s(fd, "kind") || "Otro",
    description: s(fd, "description"), gauges: J(splitCsv(s(fd, "gauges"))), colors: J(splitCsv(s(fd, "colors"))),
    specs: J(parseSpecLines(s(fd, "specs"))), notes: s(fd, "notes"), available: fd.has("available"),
  };
  let mid = id;
  try {
    if (id) await db.material.update({ where: { id }, data });
    else mid = (await db.material.create({ data })).id;
    // asociación con productos
    const productIds = [...fd.keys()].filter((k) => k.startsWith("prod_")).map((k) => k.slice(5));
    const current = await db.productMaterial.findMany({ where: { materialId: mid! } });
    await db.productMaterial.deleteMany({ where: { materialId: mid!, productId: { notIn: productIds } } });
    await db.productMaterial.createMany({ data: productIds.filter((p) => !current.some((c) => c.productId === p)).map((p) => ({ productId: p, materialId: mid! })) });
    await saveUploads("material", mid!, fd.getAll("files"));
  } catch (e) { return fail(e); }
  bust();
  await setFlash({ kind: "ok", text: "Cambios guardados." });
  redirect(`/admin/materiales/${mid}`);
}

export async function deleteMaterial(id: string) {
  await requireUser(["ADMIN"]);
  const imgs = await db.materialImage.findMany({ where: { materialId: id } });
  await db.material.delete({ where: { id } });
  for (const i of imgs) await gcAsset(i.assetId);
  bust();
  redirect("/admin/materiales");
}

/* ───── Guías ───── */
export async function saveDie(id: string | null, fd: FormData): Promise<Result> {
  await requireUser();
  const name = s(fd, "name"), code = s(fd, "code");
  if (!name || !code) return { error: "Código y nombre son obligatorios." };
  const acq = s(fd, "acquiredAt");
  const data = {
    code, name, description: s(fd, "description"), dimensions: s(fd, "dimensions"), cost: Math.max(0, n(fd, "cost")),
    status: ["EXISTENTE", "POR_FABRICAR", "INACTIVA"].includes(s(fd, "status")) ? s(fd, "status") : "EXISTENTE",
    acquiredAt: acq ? new Date(acq) : null, notes: s(fd, "notes"),
  };
  let did = id;
  try {
    if (id) await db.die.update({ where: { id }, data });
    else did = (await db.die.create({ data })).id;
    const productIds = [...fd.keys()].filter((k) => k.startsWith("prod_")).map((k) => k.slice(5));
    await db.productDie.deleteMany({ where: { dieId: did! } });
    await db.productDie.createMany({ data: productIds.map((p) => ({ productId: p, dieId: did! })) });
    await saveUploads("die", did!, fd.getAll("files"));
  } catch (e) { return fail(e); }
  bust();
  await setFlash({ kind: "ok", text: "Cambios guardados." });
  redirect(`/admin/guias/${did}`);
}

export async function deleteDie(id: string) {
  await requireUser(["ADMIN"]);
  const imgs = await db.dieImage.findMany({ where: { dieId: id } });
  await db.die.delete({ where: { id } });
  for (const i of imgs) await gcAsset(i.assetId);
  bust();
  redirect("/admin/guias");
}
