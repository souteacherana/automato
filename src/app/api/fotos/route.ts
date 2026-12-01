import { FotosIndisponiveis, listarFotos } from "@/lib/fotos";

export const dynamic = "force-dynamic";

// Lista das fotos da Ana com as tags (o proxy já exige login).
export async function GET() {
  try {
    return Response.json(await listarFotos(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    const status = e instanceof FotosIndisponiveis ? 503 : 500;
    return Response.json({ error: (e as Error).message }, { status });
  }
}
