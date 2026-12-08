import { getFile } from "@/lib/media";

export async function GET(_: Request, { params }: { params: Promise<{ path: string[] }> }) {
  const { path } = await params;
  const rel = path.join("/");
  if (!/^[\w/-]+-\d+\.webp$/.test(rel) || rel.includes("..")) return new Response("No encontrado", { status: 404 });
  try {
    const data = await getFile(`uploads/${rel}`);
    return new Response(new Uint8Array(data), {
      headers: { "Content-Type": "image/webp", "Cache-Control": "public, max-age=31536000, immutable" },
    });
  } catch {
    return new Response("No encontrado", { status: 404 });
  }
}
