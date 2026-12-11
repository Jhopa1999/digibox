// Pruebas de la lógica pura de precios (src/lib/pricing.ts). No requiere servidor ni BD.
// Uso: npx tsx scripts/tests/precios-calculo.ts
import assert from "node:assert/strict";
import { pickUnitPrice, lowestUnitPrice, validateTierLines, tiersToText, type Tier } from "../../src/lib/pricing";

let n = 0;
const ok = (m: string) => { n++; console.log("OK", m); };

const general: Tier[] = [
  { gauge: "", fromQty: 500, unitPrice: 1000 },
  { gauge: "", fromQty: 1000, unitPrice: 900 },
  { gauge: "", fromQty: 5000, unitPrice: 800 },
];

// Límites exactos de cada escala
assert.equal(pickUnitPrice(general, 500), 1000);
assert.equal(pickUnitPrice(general, 999), 1000);
assert.equal(pickUnitPrice(general, 1000), 900);
assert.equal(pickUnitPrice(general, 4999), 900);
assert.equal(pickUnitPrice(general, 5000), 800);
assert.equal(pickUnitPrice(general, 1_000_000), 800);
ok("pickUnitPrice respeta los límites exactos de cada escala");

// El orden de entrada no importa
assert.equal(pickUnitPrice([...general].reverse(), 1000), 900);
ok("pickUnitPrice no depende del orden");

// Por debajo de la primera escala y sin escalas
assert.equal(pickUnitPrice(general, 499), null);
assert.equal(pickUnitPrice(general, 0), null);
assert.equal(pickUnitPrice([], 1000), null);
assert.equal(pickUnitPrice([], 1000, "350 g"), null);
ok("por debajo de la primera escala o sin escalas devuelve null");

// Calibre específico vs general
const mixed: Tier[] = [
  ...general,
  { gauge: "350 g", fromQty: 500, unitPrice: 1200 },
  { gauge: "350 g", fromQty: 2000, unitPrice: 1100 },
];
assert.equal(pickUnitPrice(mixed, 1000, "350 g"), 1200);
assert.equal(pickUnitPrice(mixed, 2000, "350 g"), 1100);
assert.equal(pickUnitPrice(mixed, 1000, "300 g"), 900, "calibre sin escalas propias usa las generales");
assert.equal(pickUnitPrice(mixed, 1000), 900, "sin calibre usa las generales");
assert.equal(pickUnitPrice(mixed, 499, "350 g"), null, "con escalas del calibre no se mezcla con las generales");
ok("calibre específico reemplaza a las escalas generales");

const onlySpecific: Tier[] = [{ gauge: "350 g", fromQty: 500, unitPrice: 1200 }];
assert.equal(pickUnitPrice(onlySpecific, 1000), null);
assert.equal(pickUnitPrice(onlySpecific, 1000, "350 g"), 1200);
ok("solo escalas de un calibre no aplican a otros ni al caso sin calibre");

// lowestUnitPrice
assert.equal(lowestUnitPrice(general), 800);
assert.equal(lowestUnitPrice(mixed), 800);
assert.equal(lowestUnitPrice([{ gauge: "", fromQty: 1, unitPrice: 7 }]), 7);
assert.equal(lowestUnitPrice([]), null);
ok("lowestUnitPrice");

// Validación
const v = (t: string) => validateTierLines(t, "Cartulina, calibre 14");
const good = v("500: 1200\n1000: 1050");
assert.equal(good.error, undefined);
assert.deepEqual(good.tiers, [{ fromQty: 500, unitPrice: 1200 }, { fromQty: 1000, unitPrice: 1050 }]);
assert.deepEqual(v("1000: 900\n500: 1000").tiers.map((t) => t.fromQty), [500, 1000], "ordena por cantidad");
assert.deepEqual(v("").tiers, []);
assert.equal(v("  \n \n").error, undefined);
assert.deepEqual(v("500: $1.200").tiers, [{ fromQty: 500, unitPrice: 1200 }]);
ok("validateTierLines acepta líneas correctas, vacías y con $");

// Separadores de miles
assert.deepEqual(v("1.000: 1.500").tiers, [{ fromQty: 1000, unitPrice: 1500 }]);
assert.deepEqual(v("1 000: 1 500").tiers, [{ fromQty: 1000, unitPrice: 1500 }]);
assert.deepEqual(v("1.000.000: 2.500").tiers, [{ fromQty: 1_000_000, unitPrice: 2500 }]);
assert.deepEqual(v("500:1200").tiers, [{ fromQty: 500, unitPrice: 1200 }]);
ok("separadores de miles con punto y espacio");

// Rechazos, siempre con el nombre del ámbito y la línea
const bad = ["500: 12,5", "500: 1.5", "500: 2500.50", "1.50: 1000", "0: 1000", "500: 0", "-500: 1000", "500: -10", "abc: 1000", "500: abc",
  "500", "500:", ": 1000", "500: 1.2.3", "500: 1e3", "100000001: 1000", "500: 100000001", "1,000: 1000", "500: 1.50"];
for (const t of bad) {
  const r = v(t);
  assert.ok(r.error, `debe rechazar «${t}»`);
  assert.deepEqual(r.tiers, [], `sin escalas parciales para «${t}»`);
  assert.match(r.error!, /Cartulina, calibre 14, línea 1/);
}
assert.equal(v("500: 100000000").error, undefined, "el máximo exacto es válido");
ok("rechaza decimales, cero, negativos, texto, formato incompleto y valores sobre el máximo");

assert.match(v("500: 1000\n1000: 900\n500: 800").error ?? "", /línea 3.*repetida/);
assert.match(v("1.000: 900\n1000: 800").error ?? "", /repetida/, "1.000 y 1000 son la misma cantidad");
assert.match(v("500: 1000\nxx: 5").error ?? "", /línea 2/);
ok("detecta cantidades duplicadas y reporta la línea correcta");

// Ida y vuelta
const text = tiersToText([{ fromQty: 1000, unitPrice: 900 }, { fromQty: 500, unitPrice: 1000 }]);
assert.equal(text, "500: 1000\n1000: 900");
assert.deepEqual(v(text).tiers, [{ fromQty: 500, unitPrice: 1000 }, { fromQty: 1000, unitPrice: 900 }]);
ok("tiersToText y validateTierLines son inversos");

console.log(`${n} grupos de pruebas pasaron`);
