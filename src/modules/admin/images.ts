"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { deleteAssetFiles, isImageFile, saveImage } from "@/lib/media";

export type ImgKind = "product" | "material" | "die";

/* eslint-disable @typescript-eslint/no-explicit-any */
const links = (k: ImgKind): any => (k === "product" ? db.productImage : k === "material" ? db.materialImage : db.dieImage);
const ownerField = (k: ImgKind) => (k === "product" ? "productId" : k === "material" ? "materialId" : "dieId");
const path = (k: ImgKind, id: string) => `/admin/${k === "product" ? "productos" : k === "material" ? "materiales" : "guias"}/${id}`;

function refresh(k: ImgKind, id: string) {
  revalidatePath("/", "layout");
  revalidatePath(path(k, id));
}

/** Elimina el MediaAsset y sus archivos si ya nadie lo usa. */
export async function gcAsset(assetId: string) {
  const a = await db.mediaAsset.findUnique({
    where: { id: assetId },
    include: { _count: { select: { productImages: true, materialImages: true, dieImages: true, categories: true, homeImages: true } } },
  });
  if (!a) return;
  const n = a._count;
  if (n.productImages + n.materialImages + n.dieImages + n.categories + n.homeImages === 0) {
    await db.mediaAsset.delete({ where: { id: assetId } });
    await deleteAssetFiles(a.key);
  }
}

export async function addImages(kind: ImgKind, ownerId: string, fd: FormData) {
  await requireUser();
  await saveUploads(kind, ownerId, fd.getAll("files"));
  refresh(kind, ownerId);
}

export async function saveUploads(kind: ImgKind, ownerId: string, files: FormDataEntryValue[]) {
  const valid = files.filter((f): f is File => f instanceof File && isImageFile(f));
  if (!valid.length) return;
  const existing = await links(kind).findMany({ where: { [ownerField(kind)]: ownerId }, orderBy: { sortOrder: "desc" }, take: 1 });
  let order = (existing[0]?.sortOrder ?? -1) + 1;
  const hasAny = existing.length > 0;
  for (const f of valid) {
    const asset = await saveImage(Buffer.from(await f.arrayBuffer()), f.name.replace(/\.[^.]+$/, ""));
    const data: Record<string, unknown> = { [ownerField(kind)]: ownerId, assetId: asset.id, sortOrder: order++ };
    if (kind !== "die") data.isPrimary = !hasAny && order === 1;
    await links(kind).create({ data });
  }
}

async function ownerOf(kind: ImgKind, linkId: string) {
  const l = await links(kind).findUnique({ where: { id: linkId } });
  return l as { id: string; assetId: string; sortOrder: number } & Record<string, string>;
}

export async function removeImage(kind: ImgKind, linkId: string) {
  await requireUser();
  const l = await ownerOf(kind, linkId);
  if (!l) return;
  const owner = l[ownerField(kind)];
  await links(kind).delete({ where: { id: linkId } });
  await gcAsset(l.assetId);
  if (kind !== "die") {
    const rest = await links(kind).findMany({ where: { [ownerField(kind)]: owner }, orderBy: { sortOrder: "asc" } });
    if (rest.length && !rest.some((r: any) => r.isPrimary)) await links(kind).update({ where: { id: rest[0].id }, data: { isPrimary: true } });
  }
  refresh(kind, owner);
}

export async function setPrimaryImage(kind: ImgKind, linkId: string) {
  await requireUser();
  const l = await ownerOf(kind, linkId);
  if (!l || kind === "die") return;
  const owner = l[ownerField(kind)];
  await links(kind).updateMany({ where: { [ownerField(kind)]: owner }, data: { isPrimary: false } });
  await links(kind).update({ where: { id: linkId }, data: { isPrimary: true } });
  refresh(kind, owner);
}

export async function moveImage(kind: ImgKind, linkId: string, dir: "up" | "down") {
  await requireUser();
  const l = await ownerOf(kind, linkId);
  if (!l) return;
  const owner = l[ownerField(kind)];
  const all = await links(kind).findMany({ where: { [ownerField(kind)]: owner }, orderBy: [{ sortOrder: "asc" }, { id: "asc" }] });
  const i = all.findIndex((x: any) => x.id === linkId);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= all.length) return;
  [all[i], all[j]] = [all[j], all[i]];
  await Promise.all(all.map((x: any, n: number) => links(kind).update({ where: { id: x.id }, data: { sortOrder: n } })));
  refresh(kind, owner);
}

export async function replaceImage(kind: ImgKind, linkId: string, fd: FormData) {
  await requireUser();
  const f = fd.get("file");
  const l = await ownerOf(kind, linkId);
  if (!l || !(f instanceof File) || !isImageFile(f)) return;
  const asset = await saveImage(Buffer.from(await f.arrayBuffer()), f.name.replace(/\.[^.]+$/, ""));
  await links(kind).update({ where: { id: linkId }, data: { assetId: asset.id } });
  await gcAsset(l.assetId);
  refresh(kind, l[ownerField(kind)]);
}

export async function updateAlt(assetId: string, fd: FormData) {
  await requireUser();
  await db.mediaAsset.update({ where: { id: assetId }, data: { alt: String(fd.get("alt") ?? "").slice(0, 200) } });
  revalidatePath("/", "layout");
}
