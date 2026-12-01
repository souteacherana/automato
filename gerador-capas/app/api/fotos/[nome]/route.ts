import path from "node:path";
import sharp from "sharp";
import { PASTA_FOTOS, listarFotos, mesmaOrigem } from "@/lib/biblioteca";

export async function GET(req: Request, { params }: { params: Promise<{ nome: string }> }) {
  if (!mesmaOrigem(req)) return new Response("origem não permitida", { status: 403 });
  const { nome } = await params;
  // Só entrega arquivos que estão na lista da biblioteca.
  const foto = (await listarFotos()).find((f) => f.arquivo === nome);
  if (!foto) return new Response("não encontrada", { status: 404 });

  // Os originais são grandes: a galeria recebe miniaturas e a capa, até 2400 px.
  const lado = new URL(req.url).searchParams.has("mini") ? 260 : 2400;
  try {
    const bytes = await sharp(path.join(PASTA_FOTOS, foto.arquivo))
      .rotate()
      .resize(lado, lado, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: lado > 1000 ? 92 : 70 })
      .toBuffer();
    return new Response(new Uint8Array(bytes), {
      headers: { "content-type": "image/jpeg", "cache-control": "private, max-age=3600" },
    });
  } catch (erro) {
    console.error(`Foto ilegível (${foto.arquivo}):`, erro);
    return new Response("foto ilegível", { status: 422 });
  }
}
