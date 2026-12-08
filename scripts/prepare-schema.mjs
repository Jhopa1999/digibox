// Si DATABASE_URL apunta a PostgreSQL, genera prisma/schema.postgres.prisma con ese proveedor.
// Así el mismo esquema sirve para SQLite (desarrollo) y PostgreSQL (producción).
import { readFileSync, writeFileSync } from "node:fs";
const url = process.env.DATABASE_URL ?? "";
const pg = url.startsWith("postgres");
const src = readFileSync("prisma/schema.prisma", "utf8");
const out = pg ? src.replace('provider = "sqlite"', 'provider = "postgresql"') : src;
writeFileSync("prisma/schema.active.prisma", out);
console.log(`Esquema activo: ${pg ? "PostgreSQL" : "SQLite"}`);
