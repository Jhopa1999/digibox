// Copia los activos del kit de marca (brand/) a public/ y src/styles/.
// Fuente única: brand/digibox-brand-v1. No editar las copias a mano.
import { cpSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const kit = join(root, "brand", "digibox-brand-v1");
const copy = (from, to) => {
  mkdirSync(dirname(to), { recursive: true });
  cpSync(from, to);
};

for (const f of readdirSync(join(kit, "logos", "svg"))) {
  if (f.endsWith(".svg")) copy(join(kit, "logos", "svg", f), join(root, "public", "brand", "logos", f));
}
for (const f of ["favicon.ico", "icon-192.png", "icon-512.png", "apple-touch-icon.png", "og-digibox.png"]) {
  copy(join(kit, "web", f), join(root, "public", f));
}
for (const f of ["cajas", "sobres", "bolsas", "materiales"]) {
  copy(join(kit, "web", `${f}.svg`), join(root, "public", "brand", "illustrations", `${f}.svg`));
}

// El manifest del kit usa rutas relativas; en la app deben ser absolutas.
const manifest = JSON.parse(readFileSync(join(kit, "web", "site.webmanifest"), "utf8"));
manifest.start_url = "/";
// Sin raya larga en el nombre.
manifest.name = manifest.name.replace(" \u2014 ", ", ");
manifest.icons = manifest.icons.map((i) => ({ ...i, src: "/" + i.src.replace(/^\.?\//, "") }));
writeFileSync(join(root, "public", "site.webmanifest"), JSON.stringify(manifest, null, 2) + "\n");

copy(join(kit, "web", "digibox.tokens.css"), join(root, "src", "styles", "digibox.tokens.css"));
console.log("Marca sincronizada: public/ y src/styles/");
