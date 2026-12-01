import "server-only";
import { del, list, put } from "@vercel/blob";
import { type RegistroUsadas, marcar, mesDe, usadasNoMes } from "./mes";

/**
 * Fotos da Ana já usadas em thumb no mês (o "X vermelho" do editor). Fica no Blob, então vale para qualquer
 * computador. Cada marcação é um arquivo próprio em usadas/<mês>/<foto>.txt: duas pessoas marcando ao mesmo
 * tempo nunca apagam a marcação uma da outra. No dia 1º (horário de Campo Grande) o mês vira, a pasta nova
 * começa vazia e as dos meses anteriores são apagadas.
 */
const PASTA = "usadas/";

/** Sem Blob na máquina de desenvolvimento (modo demonstração): guarda em memória, nunca no Blob de produção. */
const semBlob = () =>
  process.env.NODE_ENV !== "production" && !process.env.BLOB_READ_WRITE_TOKEN && !process.env.BLOB_STORE_ID;
let memoria: RegistroUsadas | null = null;

async function listar(prefixo: string) {
  const blobs: { url: string; pathname: string; uploadedAt: Date }[] = [];
  let cursor: string | undefined;
  do {
    const pagina = await list({ prefix: prefixo, cursor });
    blobs.push(...pagina.blobs);
    cursor = pagina.hasMore ? pagina.cursor : undefined;
  } while (cursor);
  return blobs;
}

export async function fotosUsadas(agora = new Date()): Promise<{ mes: string; fotos: Record<string, string> }> {
  const mes = mesDe(agora);
  if (semBlob()) return { mes, fotos: usadasNoMes(memoria, agora) };
  const fotos: Record<string, string> = {};
  for (const b of await listar(`${PASTA}${mes}/`)) {
    const nome = b.pathname.slice(`${PASTA}${mes}/`.length).replace(/\.txt$/, "");
    const quando = new Date(b.uploadedAt).toISOString();
    if (!fotos[nome] || quando > fotos[nome]) fotos[nome] = quando;
  }
  return { mes, fotos };
}

export async function marcarUsada(foto: string, agora = new Date()): Promise<void> {
  if (semBlob()) {
    memoria = marcar(memoria, foto, agora);
    return;
  }
  const mes = mesDe(agora);
  await put(`${PASTA}${mes}/${foto}.txt`, agora.toISOString(), {
    access: "public",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "text/plain",
  });
  // Limpeza dos meses anteriores (se falhar, não atrapalha: o GET só olha o mês atual).
  try {
    const antigos = (await listar(PASTA)).filter((b) => !b.pathname.startsWith(`${PASTA}${mes}/`));
    if (antigos.length) await del(antigos.map((b) => b.url));
  } catch (e) {
    console.error("Limpeza das fotos usadas de meses anteriores:", e);
  }
}
