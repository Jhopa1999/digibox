import { getFile } from "@/lib/media";
import { getSession } from "@/lib/auth";
import { db } from "@/lib/db";

// Adjuntos de cotizaciones: solo usuarios autenticados.
export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  if (!(await getSession())) return new Response("No autorizado", { status: 401 });
  const { path } = await params;
  const rel = path.join("/");
  if (rel.includes("..")) return new Response("No encontrado", { status: 404 });
  const att = await db.quoteAttachment.findFirst({ where: { path: rel } });
  if (!att) return new Response("No encontrado", { status: 404 });
  const inline = /^(image\/(jpeg|png|webp|gif)|application\/pdf)$/.test(att.mime);
  try {
    const data = await getFile(`quotes/${rel}`);
    return new Response(new Uint8Array(data), {
      headers: {
        "Content-Type": att.mime || "application/octet-stream",
        "Content-Disposition": `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(att.fileName)}`,
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
