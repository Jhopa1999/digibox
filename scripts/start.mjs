// Arranque en producción: sincroniza el esquema, crea el administrador inicial si no existe e inicia Next.
import { execSync } from "node:child_process";
const run = (c) => execSync(c, { stdio: "inherit" });
run("node scripts/prepare-schema.mjs");
run("npx prisma db push --skip-generate --schema prisma/schema.active.prisma");
run("npx tsx prisma/bootstrap.ts");
run(`npx next start -p ${process.env.PORT || 3000}`);
