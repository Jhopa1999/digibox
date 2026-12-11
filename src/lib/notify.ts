/** Aviso al equipo comercial. Usa Resend si hay RESEND_API_KEY y QUOTE_NOTIFY_EMAIL; si no, solo registra en consola. */
export async function notifySales(subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  const to = process.env.QUOTE_NOTIFY_EMAIL?.trim();
  if (!key || !to) {
    console.log(`[notificación] ${subject}\n${text}`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM ?? `DIGIBOX <no-reply@${new URL(process.env.SITE_URL ?? "http://localhost:3000").hostname}>`, to: [to], subject, text }),
    });
  } catch (e) {
    console.error("No se pudo enviar el correo", e);
  }
}

/** Aviso a un cliente. Misma política que notifySales: sin Resend solo se registra en consola. */
export async function notifyCustomer(to: string, subject: string, text: string) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.log(`[notificación a cliente] ${subject}`);
    return;
  }
  try {
    await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: process.env.MAIL_FROM ?? `DIGIBOX <no-reply@${new URL(process.env.SITE_URL ?? "http://localhost:3000").hostname}>`, to: [to], subject, text }),
    });
  } catch (e) {
    console.error("No se pudo enviar el correo", e);
  }
}
