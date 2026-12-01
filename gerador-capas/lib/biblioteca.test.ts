// Testes com as tags reais da biblioteca.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { enquadrar } from "./enquadro.ts";
import { escolherFoto, tomDoTitulo } from "./escolha.ts";
import type { Foto } from "./tipos.ts";

const tags = JSON.parse(readFileSync(new URL("../fotos/fotos.json", import.meta.url), "utf8")) as Record<string, Foto>;
const fotos: Foto[] = Object.entries(tags).map(([arquivo, f]) => ({ ...f, arquivo }));
const TITULOS = [
  "As vendas caíram. O que você NÃO deve fazer agora",
  "Como lotar suas turmas de inglês sem gastar com anúncio",
  "Você espera o aluno chegar ou cria oportunidades?",
  "O segredo para dobrar o faturamento da sua escola",
  "Precificação na prática",
  "3 erros que fazem seu aluno cancelar a matrícula",
];

test("a foto escolhida combina com o tom do título", () => {
  for (const t of TITULOS) {
    const f = escolherFoto(t, fotos)!;
    assert.ok(f.tons.includes(tomDoTitulo(t)), `${t} -> ${f.arquivo}`);
    assert.notEqual(f.gesto, "placa");
  }
});

test("fotos já usadas não se repetem em sequência", () => {
  const recentes: string[] = [];
  for (let i = 0; i < 6; i++) {
    const f = escolherFoto(TITULOS[0], fotos, 0, recentes)!;
    assert.ok(!recentes.includes(f.arquivo), `repetiu ${f.arquivo}`);
    recentes.unshift(f.arquivo);
  }
});

test("tema de premiação usa foto com a placa", () => {
  assert.equal(escolherFoto("A placa de 10K: como chegamos lá", fotos)?.gesto, "placa");
});

test("nenhum enquadramento deixa buraco na foto", () => {
  const parado = { zoom: 1, deslocX: 0, deslocY: 0 };
  for (const f of fotos) {
    for (const [lw, lh] of [[4096, 3072], [3072, 4096], [4608, 3072]]) {
      const q = enquadrar(lw, lh, f, parado);
      assert.ok(q.x <= 0.1 && q.y <= 0.1 && q.y + q.h >= 719.9 && q.x + q.w >= 699.9, f.arquivo);
    }
  }
});

test("placa não aparece em 'desmarcou', 'premium' ou 'premissa'", () => {
  for (const t of ["Aluno desmarcou a aula: o que fazer", "Plano premium para alunos avançados", "A premissa errada sobre preço"]) {
    assert.notEqual(escolherFoto(t, fotos)?.gesto, "placa", t);
  }
});

test("premiação no plural ou como verbo ainda usa a placa", () => {
  for (const t of ["Premiações da escola em 2026", "Premiamos nossos alunos", "Reconhecida pelo MEC"]) {
    assert.equal(escolherFoto(t, fotos)?.gesto, "placa", t);
  }
});
