import "server-only";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { list } from "@vercel/blob";
import type { Foto } from "@capa/tipos.ts";

/**
 * Fotos da Ana para as thumbs, enviadas ao Vercel Blob pelo script gerador-capas/scripts/enviar-fotos.ts.
 *
 * O Blob é público, mas nenhum endereço é adivinhável: cada arquivo tem um sufixo aleatório, e os
 * endereços ficam no índice fotos/indice-<aleatório>.json, que só se acha listando o Blob com o token
 * (o que só o servidor faz). As fotos saem daqui apenas pelas rotas /api/fotos, que exigem login,
 * então os endereços reais nunca chegam ao navegador.
 *
 *   índice = { tags: { nome: {tom, gesto, foco…} }, fotos: { nome: { grande: url, mini: url } } }
 */
export class FotosIndisponiveis extends Error {}

type Indice = { tags: Record<string, Partial<Foto>>; fotos: Record<string, { grande: string; mini: string }> };

const NOME = /^[\p{L}\p{N}._ -]+\.(jpe?g|png|webp)$/iu;
export const nomeValido = (nome: string) => NOME.test(nome) && !nome.startsWith(".");

/** Só busca endereços do próprio Vercel Blob (o índice não pode mandar o servidor buscar outra coisa). */
const urlDoBlob = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
};

/** Só para testar sem o Blob, na máquina de desenvolvimento: pastas com os originais, separadas por ";". */
const pastasLocais = () =>
  process.env.NODE_ENV !== "production" && process.env.FOTOS_LOCAIS ? process.env.FOTOS_LOCAIS.split(";").filter(Boolean) : null;

const comPadroes = (tags: Record<string, Partial<Foto>>, nomes: string[]): Foto[] =>
  nomes
    .filter((arquivo) => tags[arquivo])
    .sort()
    .map((arquivo) => ({ focoX: 0.5, focoY: 0.28, tons: [], ...tags[arquivo], arquivo }));

const TEMPO = 15_000;
let cache: { quando: number; indice: Indice } | null = null;
let lendo: Promise<Indice> | null = null;

/** Lê o índice mais recente. Guarda por 1 minuto; vários pedidos ao mesmo tempo dividem a mesma leitura. */
function lerIndice(): Promise<Indice> {
  if (cache && Date.now() - cache.quando < 60_000) return Promise.resolve(cache.indice);
  lendo ??= buscarIndice().finally(() => {
    lendo = null;
  });
  return lendo;
}

async function buscarIndice(): Promise<Indice> {
  try {
    const blobs: { url: string; uploadedAt: Date }[] = [];
    let cursor: string | undefined;
    do {
      const pagina = await list({ prefix: "fotos/indice", cursor });
      blobs.push(...pagina.blobs);
      cursor = pagina.hasMore ? pagina.cursor : undefined;
    } while (cursor);
    const atual = blobs.sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt))[0];
    if (!atual) throw new FotosIndisponiveis("As fotos ainda não foram enviadas ao Blob.");
    if (!urlDoBlob(atual.url)) throw new Error(`endereço inesperado do índice: ${atual.url}`);

    const r = await fetch(atual.url, { cache: "no-store", signal: AbortSignal.timeout(TEMPO) });
    if (!r.ok) {
      await r.body?.cancel();
      throw new Error(`índice HTTP ${r.status}`);
    }
    const indice = (await r.json()) as Indice;
    if (!indice?.tags || !indice?.fotos) throw new Error("índice em formato inesperado");
    cache = { quando: Date.now(), indice };
    return indice;
  } catch (e) {
    if (e instanceof FotosIndisponiveis) throw e;
    console.error("Blob das fotos:", e);
    throw new FotosIndisponiveis("Não consegui ler as fotos no Blob. Confira se o Blob está conectado ao projeto na Vercel.");
  }
}

/** Fotos que têm tag e arquivo no Blob. */
export async function listarFotos(): Promise<Foto[]> {
  const locais = pastasLocais();
  if (locais) {
    const tags = JSON.parse(await readFile(path.join(process.cwd(), "gerador-capas", "fotos", "fotos.json"), "utf8"));
    const nomes = (await Promise.all(locais.map((p) => readdir(p)))).flat();
    return comPadroes(tags, nomes);
  }
  const indice = await lerIndice();
  return comPadroes(indice.tags, Object.keys(indice.fotos));
}

type FotoAberta =
  | { naoMudou: true; etag?: string }
  | { naoMudou?: false; corpo: ReadableStream<Uint8Array> | Uint8Array<ArrayBuffer>; tipo: string; etag?: string };

/** Abre uma foto (grande ou miniatura). Devolve null se não existir; "naoMudou" se o navegador já tem a versão atual. */
export async function abrirFoto(nome: string, mini: boolean, etagDoNavegador?: string): Promise<FotoAberta | null> {
  if (!nomeValido(nome)) return null;

  const locais = pastasLocais();
  if (locais) {
    for (const pasta of locais) {
      try {
        return { corpo: new Uint8Array(await readFile(path.join(pasta, nome))), tipo: "image/jpeg" };
      } catch {}
    }
    return null;
  }

  // Se o arquivo sumiu (o script acabou de trocar a foto e o índice guardado está velho), relê o índice e tenta de novo.
  for (let tentativa = 0; tentativa < 2; tentativa++) {
    const url = (await lerIndice()).fotos[nome]?.[mini ? "mini" : "grande"];
    if (!url || !urlDoBlob(url)) return null;

    const r = await fetch(url, {
      cache: "no-store",
      headers: etagDoNavegador ? { "If-None-Match": etagDoNavegador } : {},
      signal: AbortSignal.timeout(TEMPO),
    });
    const etag = r.headers.get("etag") ?? undefined;
    if (r.status === 304) {
      await r.body?.cancel();
      return { naoMudou: true, etag };
    }
    if (r.status === 404) {
      await r.body?.cancel();
      cache = null;
      continue;
    }
    if (!r.ok || !r.body) {
      await r.body?.cancel();
      throw new Error(`foto HTTP ${r.status}`);
    }
    return { corpo: r.body, tipo: r.headers.get("content-type") ?? "image/jpeg", etag };
  }
  return null;
}
