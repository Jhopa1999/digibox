export const SITE = {
  name: "DIGIBOX",
  tagline: "Fabricantes mayoristas de empaques troquelados",
  url: process.env.SITE_URL ?? "http://localhost:3000",
  // Datos simulados: reemplazar por los reales
  email: "ventas@digibox.example",
  phone: "+57 300 123 4567",
  whatsapp: process.env.WHATSAPP_NUMBER ?? "573001234567",
  address: "Calle 12 # 34-56, Bodega 7, Bogotá, Colombia",
  hours: "Lunes a viernes 7:30 a. m. a 5:30 p. m.",
};
export const waLink = (text = "Hola DIGIBOX, quiero información para cotizar.") =>
  `https://wa.me/${SITE.whatsapp}?text=${encodeURIComponent(text)}`;
