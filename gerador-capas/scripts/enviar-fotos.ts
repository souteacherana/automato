// Envia as fotos da Ana (as listadas em fotos/fotos.json) para o Vercel Blob do painel.
//
//   npm run enviar-fotos -- "C:\pasta\Dia 1" "C:\pasta\Dia 2"
//
// Sem pastas, usa fotos/. Precisa de BLOB_READ_WRITE_TOKEN no .env.local (veja o LEIA-ME da raiz).
//
// O Blob é PÚBLICO, então nada tem endereço adivinhável: cada arquivo ganha um sufixo aleatório
// (fotos/grande/DSC00005-k3J9….jpg). Os endereços ficam num índice (fotos/indice-….json, também com
// sufixo aleatório), que só se acha listando o Blob com o token. O painel lê esse índice no servidor e
// entrega as fotos só para quem fez login: os endereços nunca chegam ao navegador.
//
// Fotos que já estão no índice são puladas; --forcar reenvia todas. Os arquivos substituídos e os
// índices antigos são apagados só depois que o índice novo é gravado.
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { BlobAccessError, BlobStoreNotFoundError, BlobStoreSuspendedError, del, list, put } from "@vercel/blob";
import sharp from "sharp";

type Indice = { versao: 1; tags: Record<string, unknown>; fotos: Record<string, { grande: string; mini: string }> };

const raiz = path.join(import.meta.dirname, "..");
if (existsSync(path.join(raiz, ".env.local"))) process.loadEnvFile(path.join(raiz, ".env.local"));

const args = process.argv.slice(2);
const forcar = args.includes("--forcar");
const pastas = args.filter((a) => !a.startsWith("--"));
if (pastas.length === 0) pastas.push(path.join(raiz, "fotos"));

if (!process.env.BLOB_READ_WRITE_TOKEN) {
  console.error("Falta BLOB_READ_WRITE_TOKEN no gerador-capas/.env.local (copie da Vercel: Storage > o Blob > .env.local).");
  process.exit(1);
}

const tags: Record<string, unknown> = JSON.parse(await readFile(path.join(raiz, "fotos", "fotos.json"), "utf8"));
const nomes = Object.keys(tags);

// Onde está cada foto listada (a primeira pasta que tiver o arquivo vence).
const origem = new Map<string, string>();
for (const pasta of pastas) {
  for (const arquivo of await readdir(pasta)) {
    if (nomes.includes(arquivo) && !origem.has(arquivo)) origem.set(arquivo, path.join(pasta, arquivo));
  }
}
const faltando = nomes.filter((n) => !origem.has(n));
if (faltando.length) console.warn(`Não achei ${faltando.length} foto(s) nas pastas: ${faltando.join(", ")}`);

// Índice atual (o mais recente), para pular o que já foi enviado.
const indices: { url: string; uploadedAt: Date }[] = [];
let cursor: string | undefined;
do {
  const pagina = await list({ prefix: "fotos/indice", cursor });
  indices.push(...pagina.blobs);
  cursor = pagina.hasMore ? pagina.cursor : undefined;
} while (cursor);
indices.sort((a, b) => +new Date(b.uploadedAt) - +new Date(a.uploadedAt));
let anterior: Indice | null = null;
if (indices[0]) {
  const r = await fetch(indices[0].url, { cache: "no-store" });
  if (!r.ok) throw new Error(`Não consegui ler o índice atual (HTTP ${r.status}).`);
  anterior = (await r.json()) as Indice;
}

const opcoes = { access: "public", addRandomSuffix: true, contentType: "image/jpeg" } as const;
const novo: Indice = { versao: 1, tags, fotos: {} };
const apagar: string[] = [];
let enviadas = 0;
let puladas = 0;
const falhas: string[] = [];
const enviadosAgora: string[] = []; // para limpar o que subiu e não entrou no índice
let fatal: unknown = null;
const fila = [...origem.entries()];

async function trabalhador() {
  for (let item = fila.shift(); item && !fatal; item = fila.shift()) {
    const [nome, arquivo] = item;
    const antes = anterior?.fotos[nome];
    if (antes && !forcar) {
      novo.fotos[nome] = antes;
      puladas++;
      continue;
    }
    try {
      const foto = sharp(arquivo).rotate();
      const grande = await foto.clone().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      const mini = await foto.clone().resize(360, 360, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
      const g = await put(`fotos/grande/${nome}`, grande, opcoes);
      enviadosAgora.push(g.url);
      const m = await put(`fotos/mini/${nome}`, mini, opcoes);
      enviadosAgora.push(m.url);
      novo.fotos[nome] = { grande: g.url, mini: m.url };
      if (antes) apagar.push(antes.grande, antes.mini);
      enviadas++;
      console.log(`ok     ${nome}  (${(grande.length / 1024).toFixed(0)} KB)`);
    } catch (erro) {
      // Erro de configuração (token, Blob apagado/suspenso): não adianta tentar as outras.
      if (erro instanceof BlobAccessError || erro instanceof BlobStoreNotFoundError || erro instanceof BlobStoreSuspendedError) {
        fatal = erro;
        return;
      }
      if (antes) novo.fotos[nome] = antes; // continua usando a versão que já estava lá
      falhas.push(nome);
      console.error(`ERRO   ${nome}: ${erro instanceof Error ? erro.message : erro}`);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, trabalhador));

/** Apaga o que subiu nesta execução e não ficou no índice gravado (envio pela metade, ou parada por erro). */
async function limparSobras(indiceGravado: boolean) {
  const usadas = new Set(indiceGravado ? Object.values(novo.fotos).flatMap((f) => [f.grande, f.mini]) : []);
  const sobras = enviadosAgora.filter((u) => !usadas.has(u));
  if (sobras.length) await del(sobras).catch((e) => console.warn(`Não consegui apagar ${sobras.length} arquivo(s) que sobraram: ${e}`));
}

if (fatal) {
  console.error(`\nParei: ${fatal instanceof Error ? fatal.message : fatal}\nNada foi alterado no índice.`);
  await limparSobras(false); // o índice não foi gravado: tudo que subiu agora sobra
  process.exitCode = 1; // sem process.exit(): no Windows ele derruba o Node com conexões ainda abertas
} else {
  // Fotos do fotos.json que não estavam nas pastas desta vez (ex.: rodou só com "Dia 1") continuam como estavam.
  let mantidas = 0;
  for (const [nome, antes] of Object.entries(anterior?.fotos ?? {})) {
    if (nome in tags && !novo.fotos[nome]) {
      novo.fotos[nome] = antes;
      mantidas++;
    }
    // Fotos tiradas do fotos.json saem do índice (e do Blob).
    if (!(nome in tags)) apagar.push(antes.grande, antes.mini);
  }

  // Grava o índice novo e só então apaga o que ficou para trás (o painel relê o índice se achar um arquivo apagado).
  await put("fotos/indice.json", JSON.stringify(novo), { ...opcoes, contentType: "application/json" });
  apagar.push(...indices.map((i) => i.url));
  if (apagar.length) await del(apagar);
  await limparSobras(true);

  const nunca = faltando.filter((n) => !novo.fotos[n]);
  console.log(
    `\nPronto: ${enviadas} enviada(s), ${puladas + mantidas} já estavam lá, ${falhas.length} com erro.` +
      ` ${Object.keys(novo.fotos).length} foto(s) no índice.` +
      (nunca.length ? ` Nunca enviadas (não achei nas pastas): ${nunca.join(", ")}.` : ""),
  );
  if (falhas.length) {
    console.error(`Com erro (rode de novo para tentar só essas): ${falhas.join(", ")}`);
    process.exitCode = 1;
  }
}
