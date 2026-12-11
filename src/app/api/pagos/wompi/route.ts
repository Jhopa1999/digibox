import { NextResponse } from "next/server";
import { applyTransactionEvent } from "@/lib/payment-events";
import { verifyEvent } from "@/lib/wompi";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_BODY = 200_000;

/**
 * Eventos de Wompi. Configurar en el panel de Wompi (Desarrolladores > Seguimiento de transacciones):
 * URL de eventos = {SITE_URL}/api/pagos/wompi
 * 401 firma inválida; 400 cuerpo inválido; 200 en cualquier otro caso (evento aplicado, repetido, ignorado o con monto distinto),
 * para que Wompi no reintente. Un error interno responde 500 y Wompi reintenta; también si, antes de marcar pagado, no se puede confirmar la transacción con GET /transactions/{id}.
 */
export async function POST(req: Request) {
  const raw = await req.text();
  if (raw.length > MAX_BODY) return NextResponse.json({ error: "Cuerpo demasiado grande" }, { status: 413 });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return NextResponse.json({ error: "JSON inválido" }, { status: 400 }); }

  const secret = process.env.WOMPI_EVENTS_SECRET?.trim() ?? "";
  if (!verifyEvent(body, req.headers.get("x-event-checksum"), secret)) {
    console.warn("[wompi] evento con firma inválida");
    return NextResponse.json({ error: "Firma inválida" }, { status: 401 });
  }
  const b = body as { event?: unknown; signature: { checksum: string } };
  if (b.event !== "transaction.updated") return NextResponse.json({ ok: true, ignored: "evento no manejado" });

  try {
    const r = await applyTransactionEvent(body as Parameters<typeof applyTransactionEvent>[0], raw, b.signature.checksum);
    if (r.outcome === "ignored" || r.outcome === "mismatch") console.warn(`[wompi] evento ${r.outcome}: ${r.detail}`);
    return NextResponse.json({ ok: true, outcome: r.outcome });
  } catch (e) {
    console.error("[wompi] error al procesar el evento", e);
    return NextResponse.json({ error: "Error interno" }, { status: 500 });
  }
}
