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

test("destaque para na pontuação e leva o número junto", () => {
  const vermelho = (t: string) => {
    const q = quebrarTitulo(t);
    assert.ok(mesmoTexto(t, q.linhas), t);
    return q.linhas[q.destaque];
  };
  assert.equal(vermelho("Nunca mais: o que fazer quando o aluno some"), "NUNCA MAIS:");
  assert.equal(vermelho("Sem mais. O que fazer quando a turma esvazia"), "SEM MAIS.");
  assert.equal(vermelho("Não, você não precisa de anúncio"), "NÃO PRECISA");
  assert.equal(vermelho("5 passos para lotar sua escola"), "5 PASSOS");
});

test("tom só casa palavra inteira ou começo de palavra", () => {
  for (const t of ["Como vender através do Instagram", "Prepare sua escola para 2027", "Resumindo: o método", "O terror do professor"]) {
    assert.equal(tomDoTitulo(t), "explicativo", t);
  }
  for (const t of ["Faturamento despencou", "Evasão de alunos: o que fazer", "Prejuízo na escola", "Turmas vazias"]) {
    assert.equal(tomDoTitulo(t), "alerta", t);
  }
  assert.equal(tomDoTitulo("Como dobrar o faturamento"), "positivo");
  assert.equal(tomDoTitulo("Resultado da turma de março"), "explicativo");
});

test("foto sem tag nunca passa na frente de uma marcada", () => {
  const fotos = [
    { arquivo: "a.jpg", focoX: 0.5, focoY: 0.3, tons: ["alerta" as const], grupo: "g" },
    { arquivo: "b.jpg", focoX: 0.5, focoY: 0.3, tons: ["alerta" as const], grupo: "g" },
    { arquivo: "sem-tag.jpg", focoX: 0.5, focoY: 0.3, tons: [] },
  ];
  const ordem = [0, 1, 2].map((v) => escolherFoto("As vendas caíram", fotos, v)?.arquivo);
  assert.equal(ordem[2], "sem-tag.jpg");
  assert.deepEqual(ordem.slice(0, 2).sort(), ["a.jpg", "b.jpg"]);
});

test("regressões apontadas na revisão", () => {
  const vermelho = (t: string) => {
    const q = quebrarTitulo(t);
    assert.ok(mesmoTexto(t, q.linhas), t);
    return q.linhas[q.destaque];
  };
  assert.equal(vermelho("Parte 1. Vocabulário essencial"), "VOCABULÁRIO");
  assert.equal(vermelho("Aula 3, pronúncia do TH"), "PRONÚNCIA");
  assert.notEqual(vermelho("Nunca — jamais faça isso"), "NUNCA —");
  for (const t of ["Seu inglês está travando?", "Alunos que travam na conversação", "Os 5 piores hábitos", "Sumiço dos alunos"]) {
    assert.equal(tomDoTitulo(t), "alerta", t);
  }
  for (const t of ["Lotaram as turmas", "Lotam turmas em março"]) assert.equal(tomDoTitulo(t), "positivo", t);
});
