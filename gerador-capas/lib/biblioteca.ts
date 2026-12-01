import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import type { Foto } from "./tipos.ts";

export const PASTA_FOTOS = path.join(process.cwd(), "fotos");
export const EXTENSOES = /\.(jpe?g|png|webp)$/i;

/** Lê a pasta fotos/ e junta os dados de fotos/fotos.json, quando existirem. */
export async function listarFotos(): Promise<Foto[]> {
  const nomes = (await readdir(PASTA_FOTOS)).filter((n) => EXTENSOES.test(n)).sort();
  let dados: Record<string, Partial<Foto>> = {};
  try {
    dados = JSON.parse(await readFile(path.join(PASTA_FOTOS, "fotos.json"), "utf8"));
  } catch (erro) {
    if ((erro as NodeJS.ErrnoException).code !== "ENOENT") throw erro;
  }
  return nomes.map((arquivo) => ({
    focoX: 0.5,
    focoY: 0.28,
    tons: [],
    ...dados[arquivo],
    arquivo,
  }));
}

/** Recusa chamadas feitas por outros sites abertos no mesmo navegador. */
export function mesmaOrigem(req: Request): boolean {
  const origem = req.headers.get("origin");
  return !origem || new URL(origem).host === req.headers.get("host");
}
