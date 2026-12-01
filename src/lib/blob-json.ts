import "server-only";
import { del, list, put } from "@vercel/blob";

// Pequenos JSONs de configuração no Vercel Blob (que é público): cada gravação ganha um nome com sufixo
// aleatório, achado só listando com o token (no servidor). Vale a versão mais recente.

const urlDoBlob = (u: string) => {
  try {
    const url = new URL(u);
    return url.protocol === "https:" && url.hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
};

async function versoes(prefixo: string) {
  const blobs: { url: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  do {
    const pagina = await list({ prefix: prefixo, cursor });
    blobs.push(...pagina.blobs);
    cursor = pagina.hasMore ? pagina.cursor : undefined;
  } while (cursor);
  return blobs.sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt));
}

/** Lê a versão mais recente de `prefixo` (ex.: "config/mailchimp"). Null se nunca foi gravado. */
export async function lerJson<T>(prefixo: string): Promise<T | null> {
  const atual = (await versoes(prefixo))[0];
  if (!atual) return null;
  if (!urlDoBlob(atual.url)) throw new Error("endereço inesperado no Blob");
  const r = await fetch(atual.url, { cache: "no-store", signal: AbortSignal.timeout(15_000) });
  if (!r.ok) throw new Error(`Blob HTTP ${r.status}`);
  return (await r.json()) as T;
}

/** Grava uma versão nova de `prefixo` e apaga as anteriores. */
export async function gravarJson(prefixo: string, dados: unknown): Promise<void> {
  const antigas = await versoes(prefixo);
  await put(`${prefixo}.json`, JSON.stringify(dados), { access: "public", addRandomSuffix: true, contentType: "application/json" });
  if (antigas.length) await del(antigas.map((b) => b.url));
}
