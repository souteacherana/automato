import { fotosUsadas, marcarUsada } from "@/lib/fotos-usadas";
import { listarFotos, nomeValido } from "@/lib/fotos";

export const dynamic = "force-dynamic";

// Fotos já usadas em thumb neste mês (o proxy exige login).
export async function GET() {
  try {
    return Response.json(await fotosUsadas(), { headers: { "Cache-Control": "private, no-store" } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

// Marca uma foto como usada (chamado ao clicar "Usar esta thumb").
export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  const foto = typeof b?.foto === "string" ? b.foto : "";
  if (!nomeValido(foto)) return Response.json({ error: "foto inválida" }, { status: 400 });
  try {
    if (!(await listarFotos()).some((f) => f.arquivo === foto)) return Response.json({ error: "foto não está na biblioteca" }, { status: 404 });
    await marcarUsada(foto);
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}
