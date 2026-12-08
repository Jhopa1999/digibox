/** Filtro "contiene" sin distinguir mayúsculas. SQLite ya lo hace; PostgreSQL necesita mode: insensitive. */
const pg = (process.env.DATABASE_URL ?? "").startsWith("postgres");
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const ilike = (q: string): any => (pg ? { contains: q, mode: "insensitive" } : { contains: q });
