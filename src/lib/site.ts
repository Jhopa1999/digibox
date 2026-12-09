/** Datos públicos del sitio. Los datos de contacto son opcionales: si la variable de entorno no existe, la línea no se muestra. */
const env = (k: string) => process.env[k]?.trim() || undefined;

export const SITE = {
  name: "DIGIBOX",
  tagline: "Fabricantes mayoristas de empaques troquelados",
  url: process.env.SITE_URL ?? "http://localhost:3000",
  email: env("SITE_EMAIL"),
  phone: env("SITE_PHONE"),
  whatsapp: env("WHATSAPP_NUMBER")?.replace(/\D/g, "") || undefined,
  address: env("SITE_ADDRESS"),
  hours: env("SITE_HOURS"),
};

/** Enlace de WhatsApp, o null si no hay número configurado (ocultar el botón). */
export const waLink = (text = "Hola DIGIBOX, quiero información para cotizar.") =>
  SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}` : null;
