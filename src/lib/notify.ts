import { SITE } from "./site";

/** Aviso al equipo comercial. Usa Resend si hay RESEND_API_KEY; si no, solo registra en consola. */
export async function notifySales(subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key || !SITE.email) {
    console.log(`[notificación] ${subject}\n${text}`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM ?? `DIGIBOX <no-reply@${new URL(SITE.url).hostname}>`, to: [SITE.email], subject, text }),
    });
  } catch (e) {
    console.error("No se pudo enviar el correo", e);
  }
}
