import { idDoVideo } from "@/lib/video-link";
import { assertChannel, videoDoCanal } from "@/lib/youtube";

export const dynamic = "force-dynamic";

// Título e thumb atual de um vídeo do canal, a partir do link colado (para pôr thumb em live antiga).
export async function GET(request: Request) {
  const id = idDoVideo(new URL(request.url).searchParams.get("link") ?? "");
  if (!id) return Response.json({ error: "Cole o link de um vídeo do YouTube." }, { status: 400 });
  try {
    await assertChannel();
    return Response.json(await videoDoCanal(id));
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
