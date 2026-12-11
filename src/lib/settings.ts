import { db } from "./db";

export async function getSetting(key: string): Promise<string | null> {
  return (await db.setting.findUnique({ where: { key } }))?.value ?? null;
}

export async function setSetting(key: string, value: string) {
  await db.setting.upsert({ where: { key }, create: { key, value }, update: { value } });
}

/** Valor de envío fijo en COP, IVA incluido. 0 = por definir. Aún no se usa en checkout. */
export async function getShippingFlat(): Promise<number> {
  const n = parseInt((await getSetting("shippingFlatCop")) ?? "0", 10);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
