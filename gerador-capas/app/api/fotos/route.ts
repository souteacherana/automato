import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { EXTENSOES, PASTA_FOTOS, imagemValida, listarFotos, mesmaOrigem } from "@/lib/biblioteca";

export const dynamic = "force-dynamic";

const proibido = () => Response.json({ erro: "origem não permitida" }, { status: 403 });

export async function GET(req: Request) {
  if (!mesmaOrigem(req)) return proibido();
  return Response.json(await listarFotos());
}

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return proibido();

  const form = await req.formData().catch(() => null);
  if (!form) return Response.json({ erro: "envio inválido" }, { status: 400 });
  const arquivos = form.getAll("fotos").filter((v): v is File => v instanceof File);
  const salvos: string[] = [];
  const recusados: string[] = [];
  await mkdir(PASTA_FOTOS, { recursive: true });

  // Cada foto é tratada sozinha: um erro numa delas não esconde as que já foram salvas.
  for (const arquivo of arquivos) {
    const nome = path.basename(arquivo.name).replace(/[^\p{L}\p{N}._ -]/gu, "_");
    if (!EXTENSOES.test(nome) || arquivo.size > 25 * 1024 * 1024) {
      recusados.push(`${arquivo.name} (só JPG, PNG ou WEBP até 25 MB)`);
      continue;
    }
    try {
      const bytes = Buffer.from(await arquivo.arrayBuffer());
      if (!(await imagemValida(bytes))) {
        recusados.push(`${arquivo.name} (não é uma imagem válida; foto do iPhone em HEIC precisa virar JPG)`);
        continue;
      }
      // "wx" nunca sobrescreve uma foto que já está na biblioteca.
      await writeFile(path.join(PASTA_FOTOS, nome), bytes, { flag: "wx" });
      salvos.push(nome);
    } catch (erro) {
      const codigo = (erro as NodeJS.ErrnoException).code;
      recusados.push(`${arquivo.name} (${codigo === "EEXIST" ? "já existe" : "não consegui salvar"})`);
      if (codigo !== "EEXIST") console.error("Falha ao salvar foto:", erro);
    }
  }
  return Response.json({ salvos, recusados });
}
