"use server";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireUser } from "@/lib/auth";
import { isImageFile, saveImage } from "@/lib/media";
import { gcAsset } from "./images";

const SLOTS = [0, 1, 2];
const slotOf = (fd: FormData) => {
  const n = Number(fd.get("slot"));
  return SLOTS.includes(n) ? n : null;
};
const bust = () => {
  revalidatePath("/");
  revalidatePath("/admin/inicio");
};

/** Sube o cambia la imagen de un espacio y/o actualiza su texto alternativo. */
export async function saveHomeImage(fd: FormData) {
  await requireUser();
  const slot = slotOf(fd);
  if (slot === null) return;
  const alt = String(fd.get("alt") ?? "").trim().slice(0, 200);
  const f = fd.get("file");
  const current = await db.homeImage.findUnique({ where: { slot } });
  if (f instanceof File && isImageFile(f)) {
    const asset = await saveImage(Buffer.from(await f.arrayBuffer()), alt || f.name.replace(/\.[^.]+$/, ""));
    await db.homeImage.upsert({ where: { slot }, create: { slot, assetId: asset.id, alt }, update: { assetId: asset.id, alt } });
    if (current) await gcAsset(current.assetId);
  } else if (current) {
    await db.homeImage.update({ where: { slot }, data: { alt } });
  }
  bust();
}

export async function removeHomeImage(fd: FormData) {
  await requireUser();
  const slot = slotOf(fd);
  if (slot === null) return;
  const current = await db.homeImage.findUnique({ where: { slot } });
  if (!current) return;
  await db.homeImage.delete({ where: { slot } });
  await gcAsset(current.assetId);
  bust();
}
