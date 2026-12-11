/** Totales del carrito (puro). COP entero, IVA 19 % incluido en los precios: nunca se suma IVA. */
export type TotalLine = { ok: boolean; lineTotal: number | null };

export type CartTotals = {
  subtotal: number;
  /** Valor de envío que se suma al total. 0 cuando está por definir o no hay líneas válidas. */
  shipping: number;
  /** true si el envío fijo es 0 (por definir): no se cobra como gratis, se informa aparte. */
  shippingPending: boolean;
  total: number;
};

export function computeTotals(lines: TotalLine[], shippingFlat: number): CartTotals {
  const valid = lines.filter((l) => l.ok && l.lineTotal != null);
  const subtotal = valid.reduce((s, l) => s + (l.lineTotal as number), 0);
  const pending = !(shippingFlat > 0);
  const shipping = valid.length > 0 && !pending ? shippingFlat : 0;
  return { subtotal, shipping, shippingPending: pending, total: subtotal + shipping };
}
