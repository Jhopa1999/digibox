/**
 * Datos públicos del sitio. Cada variable de entorno reemplaza al valor por defecto.
 * Por defecto: el único dato real es el celular/WhatsApp 310 813 4881; correo, dirección y horario son ejemplos inventados, a reemplazar por los reales.
 */
const env = (k: string, fallback?: string) => process.env[k]?.trim() || fallback;

export const SITE = {
  name: "DIGIBOX",
  tagline: "Fabricantes mayoristas de empaques troquelados",
  url: process.env.SITE_URL ?? "http://localhost:3000",
  email: env("SITE_EMAIL", "ventas@digibox.co"),
  phone: env("SITE_PHONE", "+57 310 813 4881"),
  whatsapp: env("WHATSAPP_NUMBER", "573108134881")?.replace(/\D/g, "") || undefined,
  address: env("SITE_ADDRESS", "Carrera 68 # 13-40, Zona Industrial Puente Aranda, Bogotá, Colombia"),
  hours: env("SITE_HOURS", "Lunes a viernes, 7:30 a. m. a 5:30 p. m. · Sábados, 8:00 a. m. a 12:00 m."),
};

/** Enlace de WhatsApp, o null si no hay número configurado (ocultar el botón). */
export const waLink = (text = "Hola DIGIBOX, quiero información para cotizar.") =>
  SITE.whatsapp ? `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}` : null;
