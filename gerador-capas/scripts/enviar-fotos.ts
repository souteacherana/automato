// Envia as fotos da Ana (as listadas em fotos/fotos.json) para o Vercel Blob PRIVADO do painel.
//
//   npm run enviar-fotos -- "C:\pasta\Dia 1" "C:\pasta\Dia 2"
//
// Sem pastas, usa fotos/. Precisa de BLOB_READ_WRITE_TOKEN no .env.local (veja o README).
// Cada foto vira duas: fotos/grande/<nome> (até 2400 px, para a capa) e fotos/mini/<nome> (galeria).
// Fotos que já estão no Blob são puladas; use --forcar para reenviar todas.
import { existsSync } from "node:fs";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import { list, put } from "@vercel/blob";
import sharp from "sharp";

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

const noBlob = new Set<string>();
let cursor: string | undefined;
do {
  const pagina = await list({ prefix: "fotos/", cursor });
  for (const b of pagina.blobs) noBlob.add(b.pathname);
  cursor = pagina.hasMore ? pagina.cursor : undefined;
} while (cursor);

// Cache curto no Blob: uma foto reenviada com --forcar não fica presa na versão antiga.
const opcoes = { access: "private", addRandomSuffix: false, allowOverwrite: true, contentType: "image/jpeg", cacheControlMaxAge: 300 } as const;
let enviadas = 0;
let puladas = 0;
const falhas: string[] = [];
const fila = [...origem.entries()];

async function trabalhador() {
  for (let item = fila.shift(); item; item = fila.shift()) {
    const [nome, arquivo] = item;
    if (!forcar && noBlob.has(`fotos/grande/${nome}`) && noBlob.has(`fotos/mini/${nome}`)) {
      puladas++;
      continue;
    }
    try {
      const foto = sharp(arquivo).rotate();
      const grande = await foto.clone().resize(2400, 2400, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
      const mini = await foto.clone().resize(360, 360, { fit: "inside", withoutEnlargement: true }).jpeg({ quality: 72 }).toBuffer();
      // A miniatura vai antes: é a grande que faz a foto aparecer no painel.
      await put(`fotos/mini/${nome}`, mini, opcoes);
      await put(`fotos/grande/${nome}`, grande, opcoes);
      enviadas++;
      console.log(`ok     ${nome}  (${(grande.length / 1024).toFixed(0)} KB)`);
    } catch (erro) {
      falhas.push(nome);
      console.error(`ERRO   ${nome}: ${erro instanceof Error ? erro.message : erro}`);
    }
  }
}
await Promise.all(Array.from({ length: 4 }, trabalhador));

// As tags vão por último (mesmo com falhas): o painel só lista fotos que estão no fotos.json E no Blob.
await put("fotos/fotos.json", JSON.stringify(tags, null, 2), { ...opcoes, contentType: "application/json" });
console.log(`\nPronto: ${enviadas} enviada(s), ${puladas} já estavam lá, ${faltando.length} faltando, ${falhas.length} com erro. Tags atualizadas.`);
if (falhas.length) {
  console.error(`Com erro (rode de novo para tentar só essas): ${falhas.join(", ")}`);
  process.exitCode = 1;
}
