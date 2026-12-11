// Envia una cotizacion desde el formulario publico y confirma el exito. Requiere playwright (NODE_PATH o instalacion).
import { chromium } from "playwright";
const BASE = process.env.BASE ?? "http://localhost:3000";
const b = await chromium.launch();
const pg = await b.newPage();
await pg.goto(`${BASE}/cotizar?producto=caja-plegadiza-fondo-automatico`);
await pg.fill('input[name="name"]', "Cliente Prueba");
await pg.fill('input[name="phone"]', "3001234567");
await pg.fill('input[name="email"]', "prueba@example.com");
await pg.getByLabel(/Medidas especiales/).fill("22 x 16 x 9 cm");
await pg.getByRole("button", { name: "Enviar solicitud" }).click();
await pg.getByText("Solicitud recibida").waitFor({ timeout: 10000 });
console.log("OK cotizacion creada");
await b.close();
