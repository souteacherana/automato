import assert from "node:assert/strict";
import test from "node:test";
import { escolherFoto, tomDoTitulo } from "./escolha.ts";
import { mesmoTexto, quebrarTitulo } from "./quebra.ts";

test("título da live aprovada", () => {
  assert.deepEqual(quebrarTitulo("As vendas caíram. O que você NÃO deve fazer agora"), {
    linhas: ["AS VENDAS CAÍRAM.", "O QUE VOCÊ", "NÃO DEVE", "FAZER AGORA"],
    destaque: 2,
  });
});

test("pergunta destaca a última palavra", () => {
  const q = quebrarTitulo("Você espera o aluno chegar ou cria oportunidades?");
  assert.equal(q.linhas[q.destaque], "OPORTUNIDADES?");
});

test("nenhuma palavra é perdida ou trocada", () => {
  for (const t of [
    "Como lotar turmas de inglês sem gastar com anúncio",
    "3 erros que fazem seu aluno cancelar a matrícula",
    "Precificação",
    "Pare de dar desconto: faça isso no lugar",
    "Não.",
  ]) {
    const q = quebrarTitulo(t);
    assert.ok(mesmoTexto(t, q.linhas), `${t} -> ${q.linhas.join(" | ")}`);
    assert.ok(q.destaque >= 0 && q.destaque < q.linhas.length);
  }
});

test("título vazio não quebra o app", () => {
  assert.deepEqual(quebrarTitulo("   "), { linhas: [], destaque: 0 });
});

test("foto segue o tom do título e a variação troca a foto", () => {
  const fotos = [
    { arquivo: "sorrindo.jpg", focoX: 0.5, focoY: 0.3, tons: ["positivo" as const] },
    { arquivo: "seria.jpg", focoX: 0.5, focoY: 0.3, tons: ["alerta" as const] },
  ];
  assert.equal(tomDoTitulo("As vendas caíram"), "alerta");
  assert.equal(escolherFoto("As vendas caíram", fotos)?.arquivo, "seria.jpg");
  assert.equal(escolherFoto("As vendas caíram", fotos, 1)?.arquivo, "sorrindo.jpg");
  assert.equal(escolherFoto("x", []), null);
  assert.equal(tomDoTitulo("Como organizar o caixa da escola"), "explicativo");
});
