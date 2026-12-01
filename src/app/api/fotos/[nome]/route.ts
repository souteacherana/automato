import { abrirFoto } from "@/lib/fotos";

// Entrega uma foto do Blob privado para quem está logado (o proxy confere a sessão).
export async function GET(request: Request, ctx: RouteContext<"/api/fotos/[nome]">) {
  const { nome } = await ctx.params;
  const mini = new URL(request.url).searchParams.has("mini");
  try {
    const foto = await abrirFoto(nome, mini, request.headers.get("if-none-match") ?? undefined);
    if (!foto) return new Response("não encontrada", { status: 404 });
    // "private": só o navegador guarda (nenhum CDN). "no-cache" + ETag: ele confere a cada uso, então uma foto
    // reenviada com --forcar aparece na hora, e a que não mudou volta como 304, sem baixar de novo.
    const headers: Record<string, string> = { "Cache-Control": "private, no-cache", "X-Content-Type-Options": "nosniff" };
    if (foto.etag) headers.ETag = foto.etag;
    if (foto.naoMudou) return new Response(null, { status: 304, headers });
    return new Response(foto.corpo, { headers: { ...headers, "Content-Type": foto.tipo } });
  } catch (e) {
    console.error("Foto:", e);
    return new Response("não consegui abrir a foto", { status: 502 });
  }
}
