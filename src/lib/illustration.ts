/** Ilustración de marca para una categoría o producto sin foto. */
export function illustrationFor(...parts: string[]) {
  const k = parts.join(" ").toLowerCase();
  return k.includes("caja") ? "cajas" : k.includes("sobre") ? "sobres" : k.includes("bolsa") ? "bolsas" : "materiales";
}
