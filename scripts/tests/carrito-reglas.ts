// Pruebas puras: validación común de líneas (src/lib/order-rules.ts) y totales del carrito (src/lib/cart-totals.ts).
// Uso: npx tsx scripts/tests/carrito-reglas.ts
import assert from "node:assert/strict";
import { validateLine, CART_OPTIONS, QUOTE_OPTIONS, type RuleProduct } from "../../src/lib/order-rules";
import { computeTotals } from "../../src/lib/cart-totals";

let n = 0;
const ok = (m: string) => { n++; console.log("OK", m); };

const prod = (o: Partial<RuleProduct> = {}): RuleProduct => ({
  name: "Caja", unit: "unidades", active: true, minOrderQty: 500, packSize: 50, gauges: "[]",
  materials: [
    { materialId: "m1", minQtyOverride: null, material: { available: true, gauges: '["14","16"]' } },
    { materialId: "m2", minQtyOverride: 1000, material: { available: false, gauges: "[]" } },
  ],
  ...o,
});
const code = (r: ReturnType<typeof validateLine>) => (r.ok ? "ok" : r.code);

// Carrito
assert.equal(code(validateLine(prod(), { materialId: "m1", gauge: "14", quantity: 500 }, CART_OPTIONS)), "ok"); ok("línea válida");
assert.equal(code(validateLine(prod({ active: false }), { materialId: "m1", gauge: "14", quantity: 500 }, CART_OPTIONS)), "PRODUCTO_INACTIVO"); ok("producto inactivo");
assert.equal(code(validateLine(prod(), { materialId: "zz", gauge: "", quantity: 500 }, CART_OPTIONS)), "MATERIAL_INCOMPATIBLE"); ok("material incompatible");
assert.equal(code(validateLine(prod(), { materialId: null, quantity: 500 }, CART_OPTIONS)), "MATERIAL_REQUERIDO"); ok("material requerido");
assert.equal(code(validateLine(prod(), { materialId: "m2", gauge: "", quantity: 1000 }, CART_OPTIONS)), "MATERIAL_NO_DISPONIBLE"); ok("material no disponible");
assert.equal(code(validateLine(prod(), { materialId: "m1", gauge: "", quantity: 500 }, CART_OPTIONS)), "CALIBRE_INVALIDO"); ok("calibre obligatorio si aplica");
assert.equal(code(validateLine(prod(), { materialId: "m1", gauge: "99", quantity: 500 }, CART_OPTIONS)), "CALIBRE_INVALIDO"); ok("calibre inexistente");
assert.equal(code(validateLine(prod({ gauges: '["18"]' }), { materialId: "m1", gauge: "18", quantity: 500 }, CART_OPTIONS)), "ok"); ok("calibre del producto");
const m2 = prod({ materials: [{ materialId: "m2", minQtyOverride: 1000, material: { available: true, gauges: "[]" } }] });
assert.equal(code(validateLine(m2, { materialId: "m2", gauge: "x", quantity: 1000 }, CART_OPTIONS)), "CALIBRE_INVALIDO"); ok("calibre sobre producto sin calibres");
assert.equal(code(validateLine(m2, { materialId: "m2", gauge: "", quantity: 950 }, CART_OPTIONS)), "BAJO_MINIMO"); ok("minQtyOverride manda sobre minOrderQty");
assert.equal(code(validateLine(prod(), { materialId: "m1", gauge: "14", quantity: 450 }, CART_OPTIONS)), "BAJO_MINIMO"); ok("bajo mínimo");
assert.equal(code(validateLine(prod(), { materialId: "m1", gauge: "14", quantity: 525 }, CART_OPTIONS)), "NO_MULTIPLO"); ok("no múltiplo de packSize");
assert.equal(code(validateLine(prod({ packSize: 1 }), { materialId: "m1", gauge: "14", quantity: 501 }, CART_OPTIONS)), "ok"); ok("packSize 1 acepta cualquier cantidad");

// Cotización conserva su comportamiento anterior
assert.equal(code(validateLine(prod(), { materialId: null, quantity: 500 }, QUOTE_OPTIONS)), "ok"); ok("cotización: material opcional");
assert.equal(code(validateLine(prod(), { materialId: "m2", quantity: 1000 }, QUOTE_OPTIONS)), "ok"); ok("cotización: no exige material disponible");
assert.equal(code(validateLine(prod(), { materialId: "m1", quantity: 525 }, QUOTE_OPTIONS)), "ok"); ok("cotización: no exige múltiplo ni calibre");
assert.equal(code(validateLine(prod(), { materialId: "m1", quantity: 499 }, QUOTE_OPTIONS)), "BAJO_MINIMO"); ok("cotización: mínimo");
assert.equal(code(validateLine(prod(), { materialId: "zz", quantity: 500 }, QUOTE_OPTIONS)), "MATERIAL_INCOMPATIBLE"); ok("cotización: material incompatible");

// Totales
const L = [{ ok: true, lineTotal: 10_000 }, { ok: true, lineTotal: 5_000 }, { ok: false, lineTotal: null }];
assert.deepEqual(computeTotals(L, 12_000), { subtotal: 15_000, shipping: 12_000, shippingPending: false, total: 27_000 }); ok("envío fijo se suma, IVA no");
assert.deepEqual(computeTotals(L, 0), { subtotal: 15_000, shipping: 0, shippingPending: true, total: 15_000 }); ok("envío 0 = por definir, no suma");
assert.deepEqual(computeTotals([{ ok: false, lineTotal: null }], 12_000), { subtotal: 0, shipping: 0, shippingPending: false, total: 0 }); ok("sin líneas válidas no hay envío");
assert.deepEqual(computeTotals([], 12_000).total, 0); ok("carrito vacío");

console.log(`\n${n} pruebas OK`);
