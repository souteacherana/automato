import "server-only";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { get, list } from "@vercel/blob";
import type { Foto } from "@capa/tipos.ts";

/**
 * Fotos da Ana para as thumbs. Ficam no Vercel Blob PRIVADO (enviadas pelo script
 * gerador-capas/scripts/enviar-fotos.ts) e só saem daqui pelas rotas /api/fotos, que exigem login.
 *
 *   fotos/fotos.json        tags (tom, gesto, foco do rosto…)
 *   fotos/grande/<nome>     até 2400 px, para desenhar a capa
 *   fotos/mini/<nome>       miniatura da galeria
 */
export class FotosIndisponiveis extends Error {}

const NOME = /^[\p{L}\p{N}._ -]+\.(jpe?g|png|webp)$/iu;
export const nomeValido = (nome: string) => NOME.test(nome) && !nome.startsWith(".");

/** Só para testar sem o Blob, na máquina de desenvolvimento: pastas com os originais, separadas por ";". */
const pastasLocais = () =>
  process.env.NODE_ENV !== "production" && process.env.FOTOS_LOCAIS ? process.env.FOTOS_LOCAIS.split(";").filter(Boolean) : null;

const comPadroes = (tags: Record<string, Partial<Foto>>, nomes: string[]): Foto[] =>
  nomes
    .filter((arquivo) => tags[arquivo])
    .sort()
    .map((arquivo) => ({ focoX: 0.5, focoY: 0.28, tons: [], ...tags[arquivo], arquivo }));

let cache: { quando: number; fotos: Foto[] } | null = null;

/** Fotos com tag e com arquivo no Blob (as duas coisas). Guarda por 1 minuto. */
export async function listarFotos(): Promise<Foto[]> {
  if (cache && Date.now() - cache.quando < 60_000) return cache.fotos;

  const locais = pastasLocais();
  if (locais) {
    const tags = JSON.parse(await readFile(path.join(process.cwd(), "gerador-capas", "fotos", "fotos.json"), "utf8"));
    const nomes = (await Promise.all(locais.map((p) => readdir(p)))).flat();
    return comPadroes(tags, nomes);
  }

  try {
    const json = await get("fotos/fotos.json", { access: "private", useCache: false });
    if (!json || json.statusCode !== 200) throw new FotosIndisponiveis("As fotos ainda não foram enviadas ao Blob.");
    const tags = JSON.parse(await new Response(json.stream).text());

    const nomes: string[] = [];
    let cursor: string | undefined;
    do {
      const pagina = await list({ prefix: "fotos/grande/", cursor });
      nomes.push(...pagina.blobs.map((b) => b.pathname.slice("fotos/grande/".length)));
      cursor = pagina.hasMore ? pagina.cursor : undefined;
    } while (cursor);

    cache = { quando: Date.now(), fotos: comPadroes(tags, nomes) };
    return cache.fotos;
  } catch (e) {
    if (e instanceof FotosIndisponiveis) throw e;
    console.error("Blob das fotos:", e);
    throw new FotosIndisponiveis("Não consegui ler as fotos no Blob. Confira se o Blob está conectado ao projeto na Vercel.");
  }
}

type FotoAberta =
  | { naoMudou: true; etag: string }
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

  const r = await get(`fotos/${mini ? "mini" : "grande"}/${nome}`, { access: "private", ifNoneMatch: etagDoNavegador });
  if (!r) return null;
  if (r.statusCode === 304) return { naoMudou: true, etag: r.blob.etag };
  return { corpo: r.stream, tipo: r.blob.contentType || "image/jpeg", etag: r.blob.etag };
}
