import { problemasTitulo, proximoEpisodio } from "@/lib/titulo-video";
import { PLAYLIST_VIDEOS, assertChannel, atualizarTitulo, colocarNaPlaylist, titulosRecentes, videoDoCanal } from "@/lib/youtube";

export const dynamic = "force-dynamic";

// Próximo episódio da série "Passos de Crescimento", pelos últimos vídeos do canal.
export async function GET() {
  try {
    await assertChannel();
    return Response.json({ proximo: proximoEpisodio(await titulosRecentes()) });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 });
  }
}

// Troca o título de um vídeo do canal (descrição, tags e categoria ficam como estão) e põe o vídeo na playlist
// "Passos de Crescimento", se ainda não estiver nela.
export async function POST(request: Request) {
  const b = await request.json().catch(() => null);
  const videoId = typeof b?.videoId === "string" ? b.videoId : "";
  const titulo = typeof b?.titulo === "string" ? b.titulo.trim() : "";
  if (!/^[\w-]{11}$/.test(videoId)) return Response.json({ error: "vídeo inválido" }, { status: 400 });
  if (!titulo) return Response.json({ error: "Falta o título." }, { status: 400 });
  const problemas = problemasTitulo(titulo);
  if (problemas.length) return Response.json({ error: `Título ${problemas.join("; ")}.` }, { status: 400 });
  try {
    await assertChannel();
    await videoDoCanal(videoId); // só vídeos do canal da Ana
    await atualizarTitulo(videoId, titulo);
    const aviso = await colocarNaPlaylist(PLAYLIST_VIDEOS, videoId);
    return Response.json({ ok: true, titulo, aviso });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
