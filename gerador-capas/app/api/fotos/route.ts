import { writeFile } from "node:fs/promises";
import path from "node:path";
import { EXTENSOES, PASTA_FOTOS, listarFotos, mesmaOrigem } from "@/lib/biblioteca";

export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json(await listarFotos());
}

export async function POST(req: Request) {
  if (!mesmaOrigem(req)) return Response.json({ erro: "origem não permitida" }, { status: 403 });

  const arquivos = (await req.formData()).getAll("fotos").filter((v): v is File => v instanceof File);
  const salvos: string[] = [];
  const recusados: string[] = [];

  for (const arquivo of arquivos) {
    const nome = path.basename(arquivo.name).replace(/[^\p{L}\p{N}._ -]/gu, "_");
    if (!EXTENSOES.test(nome) || arquivo.size > 25 * 1024 * 1024) {
      recusados.push(arquivo.name);
      continue;
    }
    try {
      // "wx" nunca sobrescreve uma foto que já está na biblioteca.
      await writeFile(path.join(PASTA_FOTOS, nome), Buffer.from(await arquivo.arrayBuffer()), { flag: "wx" });
      salvos.push(nome);
    } catch (erro) {
      if ((erro as NodeJS.ErrnoException).code !== "EEXIST") throw erro;
      recusados.push(`${arquivo.name} (já existe)`);
    }
  }
  return Response.json({ salvos, recusados });
}
