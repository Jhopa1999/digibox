// Pruebas puras de src/lib/wompi.ts con los vectores PUBLICOS de la documentacion de Wompi (nunca las llaves del comercio).
// Uso: npx tsx scripts/tests/wompi-firma.ts
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { integritySignature, eventChecksum, verifyEvent, mapStatus, wompiBase, wompiApiBase, wompiConfig } from "../../src/lib/wompi";

let n = 0;
const ok = (m: string) => { n++; console.log("OK", m); };

// Vector oficial de integridad (docs.wompi.co, Web Checkout)
const DOC_INTEGRITY = "prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6";
assert.equal(
  integritySignature("sk8-438k4-xmxm392-sn2m", 2490000, "COP", DOC_INTEGRITY),
  "37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5",
);
ok("firma de integridad coincide con el vector oficial");
assert.notEqual(integritySignature("sk8-438k4-xmxm392-sn2m", 2490001, "COP", DOC_INTEGRITY), integritySignature("sk8-438k4-xmxm392-sn2m", 2490000, "COP", DOC_INTEGRITY));
assert.notEqual(integritySignature("sk8-438k4-xmxm392-sn2m", 2490000, "USD", DOC_INTEGRITY), integritySignature("sk8-438k4-xmxm392-sn2m", 2490000, "COP", DOC_INTEGRITY));
ok("la firma cambia con el monto y la moneda");

// Vector oficial de eventos (docs.wompi.co, Eventos): 1234 + 1610641025 + APPROVED + 4490000 + 1530291411 + secreto
const DOC_EVENTS = "prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z";
// La documentacion publica como resultado 3476DDA5...8BD0, pero SHA256 de la cadena documentada
// ("1234-1610641025-49201APPROVED44900001530291411" + secreto) da otro valor (verificado con sha256sum y openssl).
// Es un error del ejemplo de la documentacion. Se prueba contra el SHA256 independiente de esa misma cadena.
const DOC_PUBLISHED_SUM = "3476DDA50F64CD7CBD160689640506FEBEA93239BC524FC0469B2C68A3CC8BD0";
const DOC_SUM = "5A18EC5E8FDB7DF463E9F94774CBA8F583BA21BD04A09CEFF2EA68A4BC0AEFBE";
const docEvent = (checksum: string) => ({
  event: "transaction.updated",
  data: { transaction: { id: "1234-1610641025-49201", status: "APPROVED", amount_in_cents: 4490000 } },
  environment: "prod",
  signature: { properties: ["transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum },
  timestamp: 1530291411,
  sent_at: "2018-07-20T16:45:05.000Z",
});
assert.equal(eventChecksum(docEvent(DOC_SUM), DOC_EVENTS)!.toLowerCase(), DOC_SUM.toLowerCase());
assert.equal(createHash("sha256").update("1234-1610641025-49201APPROVED44900001530291411" + DOC_EVENTS).digest("hex"), DOC_SUM.toLowerCase());
assert.notEqual(DOC_PUBLISHED_SUM, DOC_SUM, "documenta la discrepancia del ejemplo oficial");
ok("checksum de evento: cadena del ejemplo oficial y SHA256 independiente (minusculas)");
assert.equal(verifyEvent(docEvent(DOC_SUM), null, DOC_EVENTS), true);
assert.equal(verifyEvent(docEvent(DOC_SUM.toLowerCase()), DOC_SUM, DOC_EVENTS), true, "mayusculas/minusculas en cuerpo y cabecera");
ok("verifyEvent acepta el vector oficial, con o sin cabecera");

// Rechazos
assert.equal(verifyEvent(docEvent(DOC_SUM.slice(0, -1) + "1"), null, DOC_EVENTS), false);
assert.equal(verifyEvent(docEvent(DOC_SUM), null, "otro_secreto"), false);
assert.equal(verifyEvent(docEvent(DOC_SUM), null, ""), false);
assert.equal(verifyEvent(docEvent(DOC_SUM), "0".repeat(64), DOC_EVENTS), false, "cabecera distinta");
assert.equal(verifyEvent(docEvent(DOC_SUM), "corto", DOC_EVENTS), false, "cabecera de otra longitud");
assert.equal(verifyEvent(docEvent(""), null, DOC_EVENTS), false);
assert.equal(verifyEvent(null, null, DOC_EVENTS), false);
assert.equal(verifyEvent({}, null, DOC_EVENTS), false);
ok("rechaza checksum alterado, secreto distinto, cabecera distinta y cuerpos vacios");

// Datos alterados con el checksum original
const tampered = docEvent(DOC_SUM);
tampered.data.transaction.amount_in_cents = 100;
assert.equal(verifyEvent(tampered, null, DOC_EVENTS), false);
const tampered2 = docEvent(DOC_SUM);
tampered2.data.transaction.status = "DECLINED";
assert.equal(verifyEvent(tampered2, null, DOC_EVENTS), false);
const tampered3 = docEvent(DOC_SUM);
tampered3.timestamp = 1;
assert.equal(verifyEvent(tampered3, null, DOC_EVENTS), false);
ok("rechaza evento con monto, estado o timestamp alterados");

// Propiedades variables en signature.properties
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const varBody = {
  event: "transaction.updated",
  data: { transaction: { id: "T1", status: "DECLINED", reference: "REF-9", amount_in_cents: 5000, currency: "COP" } },
  signature: { properties: ["transaction.reference", "transaction.currency", "transaction.id", "transaction.status", "transaction.amount_in_cents"], checksum: "" },
  timestamp: 42,
};
const expectVar = sha("REF-9" + "COP" + "T1" + "DECLINED" + "5000" + "42" + "sec");
assert.equal(eventChecksum(varBody, "sec"), expectVar);
varBody.signature.checksum = expectVar;
assert.equal(verifyEvent(varBody, null, "sec"), true);
ok("respeta las propiedades y el orden declarados en signature.properties");
const noProps = { ...varBody, signature: { checksum: expectVar } };
assert.equal(verifyEvent(noProps, null, "sec"), false);
const missing = { ...varBody, signature: { properties: ["transaction.nope"], checksum: expectVar } };
assert.equal(verifyEvent(missing, null, "sec"), false);
const proto = { ...varBody, signature: { properties: ["transaction.__proto__"], checksum: expectVar } };
assert.equal(verifyEvent(proto, null, "sec"), false);
ok("sin propiedades, con propiedad inexistente o de prototipo no verifica");

// Propiedades minimas: id, estado y monto deben estar firmados (el emisor decide signature.properties)
for (const drop of ["transaction.id", "transaction.status", "transaction.amount_in_cents"]) {
  const props = ["transaction.reference", "transaction.currency", "transaction.id", "transaction.status", "transaction.amount_in_cents"].filter((p) => p !== drop);
  const b = { ...varBody, signature: { properties: props, checksum: "" } };
  b.signature.checksum = eventChecksum(b, "sec")!;
  assert.ok(b.signature.checksum, "el checksum se calcula");
  assert.equal(verifyEvent(b, null, "sec"), false, `sin ${drop} firmado se rechaza aunque el checksum sea correcto`);
}
const onlyRef = { ...varBody, signature: { properties: ["transaction.reference", "transaction.currency"], checksum: "" } };
onlyRef.signature.checksum = eventChecksum(onlyRef, "sec")!;
assert.equal(verifyEvent(onlyRef, null, "sec"), false, "firmar solo referencia y moneda no basta");
ok("exige id, estado y monto entre las propiedades firmadas");

// Estados, base y configuracion
assert.deepEqual(["APPROVED", "DECLINED", "VOIDED", "PENDING", "ERROR", "x", undefined].map(mapStatus), ["APPROVED", "DECLINED", "VOIDED", "PENDING", "ERROR", "ERROR", "ERROR"]);
assert.equal(wompiBase("production"), "https://production.wompi.co/v1");
assert.equal(wompiBase("sandbox"), "https://sandbox.wompi.co/v1");
assert.equal(wompiBase(undefined), "https://sandbox.wompi.co/v1");
assert.throws(() => wompiConfig({} as NodeJS.ProcessEnv), /WOMPI_PUBLIC_KEY/);
const cfg = wompiConfig({ WOMPI_PUBLIC_KEY: "a", WOMPI_PRIVATE_KEY: "b", WOMPI_EVENTS_SECRET: "c", WOMPI_INTEGRITY_SECRET: "d", WOMPI_ENV: "production" } as unknown as NodeJS.ProcessEnv);
assert.equal(cfg.base, "https://production.wompi.co/v1");
try { wompiConfig({ WOMPI_PUBLIC_KEY: "valor-secreto-x" } as unknown as NodeJS.ProcessEnv); } catch (e) { assert.ok(!String((e as Error).message).includes("valor-secreto-x")); }
// Base de la API: el override de pruebas solo opera fuera de produccion
assert.equal(wompiApiBase({ WOMPI_ENV: "sandbox", WOMPI_TEST_API_BASE: "http://127.0.0.1:4599/v1/" } as unknown as NodeJS.ProcessEnv), "http://127.0.0.1:4599/v1");
assert.equal(wompiApiBase({ WOMPI_ENV: "production", WOMPI_TEST_API_BASE: "http://127.0.0.1:4599/v1" } as unknown as NodeJS.ProcessEnv), "https://production.wompi.co/v1");
assert.equal(wompiApiBase({ WOMPI_ENV: "sandbox" } as unknown as NodeJS.ProcessEnv), "https://sandbox.wompi.co/v1");
ok("WOMPI_TEST_API_BASE se ignora con WOMPI_ENV=production");
ok("estados, base por entorno y configuracion (error sin valores)");

console.log(`${n} pruebas OK`);
