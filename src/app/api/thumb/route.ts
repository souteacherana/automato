import { assertChannel, setThumbnail } from "@/lib/youtube";

// Troca a thumb de uma live já agendada (a thumb costuma chegar depois).
export async function POST(request: Request) {
  try {
    const f = await request.formData();
    const videoId = String(f.get("videoId") ?? "");
    const file = f.get("thumb");
    if (!/^[\w-]{11}$/.test(videoId)) return Response.json({ error: "vídeo inválido" }, { status: 400 });
    if (!(file instanceof File) || !file.size) return Response.json({ error: "envie uma imagem" }, { status: 400 });
    await assertChannel();
    await setThumbnail(videoId, await file.arrayBuffer());
    return Response.json({ ok: true });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
