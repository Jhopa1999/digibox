// Verifica que el sitio publico no revele guias/troqueles (HTML ni payload RSC).
// Uso: BASE=http://localhost:3000 node scripts/tests/no-guias.mjs
import { readFileSync } from "node:fs";

const BASE = process.env.BASE ?? "http://localhost:3000";
const seed = readFileSync(new URL("../../prisma/seed.ts", import.meta.url), "utf8");
const dieCodes = [...new Set(seed.match(/GU-\d{4}/g) ?? [])];
if (!dieCodes.length) throw new Error("No se encontraron codigos de guia en prisma/seed.ts");

const forbidden = [
  ...dieCodes.map((c) => ({ label: `codigo ${c}`, re: new RegExp(c, "i") })),
  { label: "guía", re: /gu[ií]a/i },
  { label: "troquel (guia)", re: /troquel(?!ad)/i },
  { label: "hasDie", re: /hasDie/ },
  { label: "needsNewDie/newDie", re: /newDie/i },
  { label: "EXISTENTE", re: /EXISTENTE/ },
  { label: "POR_FABRICAR", re: /POR_FABRICAR/ },
];

const get = async (p) => {
  const r = await fetch(BASE + p);
  return { status: r.status, body: await r.text() };
};

const sitemap = (await get("/sitemap.xml")).body;
const slugs = [...sitemap.matchAll(/\/producto\/([a-z0-9-]+)/g)].map((m) => m[1]);
if (!slugs.length) throw new Error("El sitemap no lista productos");
const paths = ["/", "/catalogo", "/materiales", "/como-trabajamos", "/cotizar", "/contacto", "/carrito", ...slugs.map((s) => `/producto/${s}`)];

let fails = 0;
for (const p of paths) {
  const { status, body } = await get(p);
  if (status !== 200) { console.error(`FALLA ${p}: HTTP ${status}`); fails++; continue; }
  // Incluye el payload RSC (self.__next_f), que viaja en el mismo HTML.
  for (const f of forbidden) {
    const m = body.match(f.re);
    if (m) { console.error(`FALLA ${p}: contiene ${f.label} ("${body.slice(Math.max(0, m.index - 40), m.index + 60).replace(/\s+/g, " ")}")`); fails++; }
  }
}
console.log(`${paths.length} paginas revisadas, ${fails} fallas`);
process.exit(fails ? 1 : 0);
