import sharp from "sharp";
import { mkdir, writeFile, readFile, unlink } from "node:fs/promises";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { db } from "./db";

/**
 * Almacenamiento local (storage/uploads). Para producción se reemplaza `putFile`/`getFile`/`removeFile`
 * por un adaptador S3/R2 manteniendo la misma firma. Las URLs públicas siguen siendo /uploads/<key>-<ancho>.webp
 */
export const STORAGE_ROOT = process.env.STORAGE_DIR || path.join(process.cwd(), "storage");
import { WIDTHS as W } from "./media-shared";
export const WIDTHS = W;
export const MAX_UPLOAD = 15 * 1024 * 1024;

export async function putFile(rel: string, data: Buffer) {
  const full = path.join(STORAGE_ROOT, rel);
  await mkdir(path.dirname(full), { recursive: true });
  await writeFile(full, data);
}
export const getFile = (rel: string) => readFile(path.join(STORAGE_ROOT, rel));
export const removeFile = (rel: string) => unlink(path.join(STORAGE_ROOT, rel)).catch(() => {});

/** Optimiza una imagen (WebP en 3 tamaños + miniatura de placeholder) y registra el MediaAsset. */
export async function saveImage(input: Buffer, alt = "") {
  const base = sharp(input, { failOn: "none" }).rotate();
  const meta = await base.metadata();
  if (!meta.width || !meta.height) throw new Error("Imagen no válida");
  const now = new Date();
  const key = `${now.getFullYear()}/${String(now.getMonth() + 1).padStart(2, "0")}/${randomBytes(6).toString("hex")}`;

  for (const w of WIDTHS) {
    const out = await base
      .clone()
      .resize({ width: Math.min(w, meta.width), withoutEnlargement: true })
      .webp({ quality: 82 })
      .toBuffer();
    await putFile(`uploads/${key}-${w}.webp`, out);
  }
  const blur = await base.clone().resize(16).webp({ quality: 40 }).toBuffer();
  return db.mediaAsset.create({
    data: {
      key,
      width: meta.width,
      height: meta.height,
      alt,
      blurData: `data:image/webp;base64,${blur.toString("base64")}`,
    },
  });
}

export async function deleteAssetFiles(key: string) {
  await Promise.all(WIDTHS.map((w) => removeFile(`uploads/${key}-${w}.webp`)));
}

export const isImageFile = (f: File) => f.size > 0 && f.type.startsWith("image/") && f.size <= MAX_UPLOAD;
