// Pruebas puras de la máquina de estados del pedido (src/lib/order-status.ts).
// Uso: npx tsx scripts/tests/pedidos-estados.ts
import assert from "node:assert/strict";
import { ORDER_STATUSES, canCancel, canTransition, isFinal, nextStatuses } from "../../src/lib/order-status";

let n = 0;
const ok = (m: string) => { n++; console.log("OK", m); };
const paid = { paid: true };
const unpaid = { paid: false };

const VALID: [string, string][] = [["CONFIRMADO", "EN_PRODUCCION"], ["EN_PRODUCCION", "LISTO"], ["LISTO", "DESPACHADO"], ["DESPACHADO", "ENTREGADO"]];
for (const [a, b] of VALID) { assert.equal(canTransition(a, b, paid), true, `${a}->${b}`); }
ok("avance de un paso entre CONFIRMADO y ENTREGADO");

for (const [a, b] of VALID) assert.equal(canTransition(a, b, unpaid), false);
ok("fabricar o despachar exige pedido pagado");

// Todo lo demás, salvo cancelaciones, es inválido
const cancelOk = new Set(["PENDIENTE_PAGO", "CONFIRMADO", "EN_PRODUCCION", "LISTO"]);
for (const a of ORDER_STATUSES) for (const b of ORDER_STATUSES) {
  const expected = VALID.some(([x, y]) => x === a && y === b) || (b === "CANCELADO" && cancelOk.has(a));
  assert.equal(canTransition(a, b, paid), expected, `${a}->${b}`);
}
ok("matriz completa de 49 combinaciones con pedido pagado");

assert.equal(canTransition("PENDIENTE_PAGO", "CONFIRMADO", paid), false);
assert.equal(canTransition("PENDIENTE_PAGO", "CONFIRMADO", unpaid), false);
ok("PENDIENTE_PAGO->CONFIRMADO nunca es manual");

assert.equal(canTransition("LISTO", "CONFIRMADO", paid), false);
assert.equal(canTransition("ENTREGADO", "DESPACHADO", paid), false);
assert.equal(canTransition("CONFIRMADO", "LISTO", paid), false);
assert.equal(canTransition("CONFIRMADO", "ENTREGADO", paid), false);
ok("sin retrocesos ni saltos");

assert.equal(canTransition("CONFIRMADO", "CONFIRMADO", paid), false);
assert.equal(canTransition("CANCELADO", "CANCELADO", paid), false);
ok("mismo estado inválido");

for (const s of ["PENDIENTE_PAGO", "CONFIRMADO", "EN_PRODUCCION", "LISTO"]) { assert.equal(canCancel(s), true); assert.equal(canTransition(s, "CANCELADO", unpaid), true); }
for (const s of ["DESPACHADO", "ENTREGADO", "CANCELADO"]) { assert.equal(canCancel(s), false); assert.equal(canTransition(s, "CANCELADO", paid), false); }
ok("cancelación solo hasta LISTO (con o sin pago)");

for (const s of ["CANCELADO", "ENTREGADO", "PENDIENTE_PAGO"]) assert.deepEqual(nextStatuses(s), []);
assert.deepEqual(nextStatuses("CONFIRMADO"), ["EN_PRODUCCION"]);
assert.deepEqual(nextStatuses("DESPACHADO"), ["ENTREGADO"]);
assert.deepEqual(nextStatuses("CONFIRMADO", unpaid), []);
ok("nextStatuses");

assert.equal(isFinal("ENTREGADO"), true);
assert.equal(isFinal("CANCELADO"), true);
assert.equal(isFinal("LISTO"), false);
for (const bad of ["", "XYZ", "confirmado"]) { assert.equal(canTransition("CONFIRMADO", bad, paid), false); assert.equal(canTransition(bad, "LISTO", paid), false); }
ok("estados finales y valores desconocidos");

console.log(`\n${n} grupos de pruebas OK`);
