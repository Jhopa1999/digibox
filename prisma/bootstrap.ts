// Crea las categorías base y el usuario administrador la primera vez. No borra ni modifica datos existentes.
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const db = new PrismaClient();

async function main() {
  const email = (process.env.ADMIN_EMAIL ?? "").trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD ?? "";
  if ((await db.user.count()) === 0) {
    if (!email || password.length < 10) {
      console.warn("⚠ No hay usuarios. Define ADMIN_EMAIL y ADMIN_PASSWORD (mínimo 10 caracteres) para crear el administrador.");
    } else {
      await db.user.create({ data: { email, name: "Administrador DIGIBOX", role: "ADMIN", passwordHash: await bcrypt.hash(password, 10) } });
      console.log(`Administrador creado: ${email}`);
    }
  }
  if ((await db.category.count()) === 0) {
    const base = [
      ["cajas", "Cajas"], ["sobres", "Sobres"], ["bolsas", "Bolsas"], ["otros-productos", "Otros productos"],
    ];
    await db.category.createMany({ data: base.map(([slug, name], i) => ({ slug, name, sortOrder: i })) });
    console.log("Categorías base creadas");
  }
}

main().finally(() => db.$disconnect());
