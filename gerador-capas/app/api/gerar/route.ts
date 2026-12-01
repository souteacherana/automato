import { listarFotos, mesmaOrigem } from "@/lib/biblioteca";
import { escolherFoto, ordenarFotos } from "@/lib/escolha";
import { sugerirComIA } from "@/lib/ia";
import { quebrarTitulo } from "@/lib/quebra";
import type { Sugestao } from "@/lib/tipos";

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "origem não permitida" }, { status: 403 });

  const corpo = await req.json().catch(() => null);
  const titulo = typeof corpo?.titulo === "string" ? corpo.titulo.trim() : "";
  if (!titulo || titulo.length > 150) {
    return Response.json({ erro: "Digite um título com até 150 caracteres." }, { status: 400 });
  }
  const variacao = Number.isInteger(corpo.variacao) && corpo.variacao > 0 ? corpo.variacao : 0;
  const atual = typeof corpo.fotoAtual === "string" ? corpo.fotoAtual : undefined;

  const recentes: string[] = Array.isArray(corpo.recentes)
    ? corpo.recentes.filter((n: unknown) => typeof n === "string").slice(0, 12)
    : [];

  const fotos = await listarFotos();
  let aviso: string | undefined;

  if (process.env.ANTHROPIC_API_KEY && fotos.length > 0) {
    try {
      return Response.json(await sugerirComIA(titulo, ordenarFotos(titulo, fotos, recentes), variacao > 0 ? atual : undefined));
    } catch (erro) {
      console.error("Falha na IA:", erro);
      aviso = `A IA falhou (${erro instanceof Error ? erro.message : "erro desconhecido"}). Usei as regras locais.`;
    }
  }

  const foto = escolherFoto(titulo, fotos, variacao, recentes);
  const sugestao: Sugestao = {
    ...quebrarTitulo(titulo),
    foto: foto?.arquivo ?? null,
    focoX: foto?.focoX,
    focoY: foto?.focoY,
    origem: "regras",
    aviso,
  };
  return Response.json(sugestao);
}
