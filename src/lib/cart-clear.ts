import type { Prisma } from "@prisma/client";

type PaidOrder = { customerId: string; items: { productId: string | null; materialId: string | null; gauge: string; quantity: number }[] };

/**
 * Quita del carrito del cliente las líneas de un pedido pagado (webhook, reconciliación y pago fuera de línea).
 * Solo las líneas pagadas: lo que el cliente agregó después de iniciar el pago se conserva.
 */
export async function clearPaidCartLines(tx: Prisma.TransactionClient, order: PaidOrder) {
  for (const it of order.items) {
    if (!it.productId || !it.materialId) continue;
    await tx.cartItem.deleteMany({ where: { cart: { customerId: order.customerId }, productId: it.productId, materialId: it.materialId, gauge: it.gauge, quantity: it.quantity } });
  }
}
