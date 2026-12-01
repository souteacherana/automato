import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { PASTA_FOTOS } from "./biblioteca.ts";
import { mesmoTexto } from "./quebra.ts";
import type { Foto, Sugestao } from "./tipos.ts";

/** Limite de fotos enviadas por chamada, para controlar o custo. */
const MAX_FOTOS = 20;

const Resposta = z.object({
  linhas: z.array(z.string()).describe("O título em maiúsculas, dividido em 2 a 6 linhas"),
  destaque: z.number().int().describe("Índice (começando em 0) da linha em vermelho"),
  foto: z.string().describe("Nome do arquivo da foto escolhida"),
  focoX: z.number().describe("Posição horizontal do centro do rosto na foto escolhida, de 0 a 1"),
  focoY: z.number().describe("Posição vertical do centro do rosto na foto escolhida, de 0 a 1"),
});

const INSTRUCOES = `Você monta thumbnails de YouTube em português do Brasil.
Divida o título em linhas curtas, boas de ler no celular. Não acrescente, remova, troque nem corrija palavras ou pontuação: só escolha onde quebrar e use maiúsculas.
Uma das linhas fica grande e em vermelho: coloque nela o trecho de maior impacto, de preferência com até 16 caracteres.
Escolha a foto cuja expressão e gesto combinem com o tom do título, com a apresentadora nítida e em destaque.`;

export async function sugerirComIA(titulo: string, fotos: Foto[], evitar?: string): Promise<Sugestao> {
  const outras = fotos.filter((f) => f.arquivo !== evitar);
  // Só fotos marcadas (a IA escolhe entre as boas); sem nenhuma marcada, usa o que houver.
  const marcadas = (outras.length ? outras : fotos).filter((f) => f.tons.length > 0);
  const base = marcadas.length ? marcadas : outras.length ? outras : fotos;

  const conteudo: Anthropic.Beta.BetaContentBlockParam[] = [];
  const candidatas: Foto[] = [];
  for (const f of base) {
    if (candidatas.length >= MAX_FOTOS) break;
    let miniatura: Buffer;
    try {
      miniatura = await sharp(path.join(PASTA_FOTOS, f.arquivo))
        .rotate()
        .resize(768, 768, { fit: "inside", withoutEnlargement: true })
        .jpeg({ quality: 75 })
        .toBuffer();
    } catch (erro) {
      console.error(`Foto ilegível ignorada (${f.arquivo}):`, erro);
      continue; // uma foto corrompida não derruba a sugestão inteira
    }
    candidatas.push(f);
    conteudo.push(
      { type: "text", text: `Foto: ${f.arquivo}` },
      { type: "image", source: { type: "base64", media_type: "image/jpeg", data: miniatura.toString("base64") } },
    );
  }
  if (candidatas.length === 0) throw new Error("nenhuma foto legível na biblioteca");
  conteudo.push({ type: "text", text: `Título do vídeo: ${titulo}` });

  const client = new Anthropic();
  const resposta = await client.beta.messages.parse({
    model: "claude-opus-5-5",
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low", format: betaZodOutputFormat(Resposta) },
    system: INSTRUCOES,
    messages: [{ role: "user", content: conteudo }],
  });

  const r = resposta.parsed_output;
  if (resposta.stop_reason !== "end_turn" || !r) {
    throw new Error(`resposta incompleta (${resposta.stop_reason})`);
  }
  // Linhas vazias ocupariam espaço na caixa (e o vermelho podia cair numa delas).
  const linhas = r.linhas.map((l) => l.trim().toLocaleUpperCase("pt-BR"));
  const cheias = linhas.filter(Boolean);
  if (!mesmoTexto(titulo, cheias)) throw new Error("a IA alterou o texto do título");
  if (r.destaque < 0 || r.destaque >= linhas.length || !linhas[r.destaque]) throw new Error("destaque inválido");
  if (!candidatas.some((f) => f.arquivo === r.foto)) throw new Error("foto inexistente");

  const foco = (v: number) => Math.min(1, Math.max(0, v));
  return {
    linhas: cheias,
    destaque: linhas.slice(0, r.destaque).filter(Boolean).length,
    foto: r.foto,
    focoX: foco(r.focoX),
    focoY: foco(r.focoY),
    origem: "ia",
  };
}
