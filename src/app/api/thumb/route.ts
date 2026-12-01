import { scheduleEmailsForCard } from "@/lib/planner";
import { assertChannel, setThumbnail, videoDoCanal } from "@/lib/youtube";

export const maxDuration = 60;

// Troca a thumb de uma live (agendada ou que já passou). Com o card de uma live futura, atualiza também a imagem dos emails.
export async function POST(request: Request) {
  try {
    const f = await request.formData();
    const videoId = String(f.get("videoId") ?? "");
    const cardId = String(f.get("cardId") ?? "");
    const file = f.get("thumb");
    if (!/^[\w-]{11}$/.test(videoId)) return Response.json({ error: "vídeo inválido" }, { status: 400 });
    if (!(file instanceof File) || !file.size) return Response.json({ error: "envie uma imagem" }, { status: 400 });
    await assertChannel();
    await videoDoCanal(videoId); // só vídeos do canal da Ana
    const thumbUrl = await setThumbnail(videoId, await file.arrayBuffer());
    let problems: string[] = [];
    if (/^[0-9a-f]{24}$/i.test(cardId)) {
      try {
        const r = await scheduleEmailsForCard(cardId, new Date(), { thumbUrl, refazerConteudo: true });
        problems = r.videoId === videoId ? r.problems : [];
      } catch (e) {
        if (!/MAILCHIMP_API_KEY/.test((e as Error).message)) problems = [`Emails: ${(e as Error).message}`];
      }
    }
    return Response.json({ ok: true, problems });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
