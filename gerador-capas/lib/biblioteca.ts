import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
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

/** O app só atende pelo próprio computador. Barra DNS rebinding (um site que aponta o domínio dele para 127.0.0.1). */
const HOST_LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/i;

/** Recusa chamadas que não vêm do próprio app aberto neste computador (outros sites no mesmo navegador). */
export function mesmaOrigem(req: Request): boolean {
  const host = req.headers.get("host") ?? "";
  if (!HOST_LOCAL.test(host)) return false;
  const origem = req.headers.get("origin");
  if (!origem) return true;
  try {
    return new URL(origem).host === host;
  } catch {
    return false; // "Origin: null" (iframe com sandbox, arquivo local) também é outra origem.
  }
}

/** Confere se o arquivo é mesmo uma imagem que o sharp abre (um HEIC renomeado para .jpg, por exemplo, não é). */
export async function imagemValida(bytes: Buffer): Promise<boolean> {
  try {
    const { width, height, format } = await sharp(bytes).metadata();
    if (!width || !height || width * height > 120_000_000) return false;
    if (format !== "jpeg" && format !== "png" && format !== "webp") return false;
    // O cabeçalho pode enganar (HEIC lê o tamanho, mas não decodifica): decodifica de verdade.
    await sharp(bytes).resize(8, 8, { fit: "inside" }).toBuffer();
    return true;
  } catch {
    return false;
  }
}
