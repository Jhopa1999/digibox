import { db } from "./db";

type Reader = Pick<typeof db, "order">;

/** Siguiente número de pedido del año: PED-AAAA-NNNN. Si dos pedidos chocan (P2002) quien llama reintenta. */
export async function nextOrderNumber(client: Reader = db, now = new Date()) {
  const prefix = `PED-${now.getFullYear()}-`;
  const last = await client.order.findFirst({ where: { number: { startsWith: prefix } }, orderBy: { number: "desc" }, select: { number: true } });
  const n = last ? parseInt(last.number.slice(prefix.length), 10) || 0 : 0;
  return `${prefix}${String(n + 1).padStart(4, "0")}`;
}
