import "server-only";
import { parseCard } from "./parse";
import type { LiveItem } from "./planner";

// Só para ver o painel localmente sem credenciais (DEMO_MODE=1, nunca em produção).
const CARDS = [
  { list: "SEGUNDA-FEIRA", name: "LIVE - 30/11", desc: "# Hey, teacher! 🥇\n\nHoje é o último dia da Black.\n\n📌 **Hoje, às 12h15, no YouTube:**\n\n**Último dia da Black: o que ainda dá tempo de fazer para vender mais?**" },
  {
    list: "TERÇA-FEIRA",
    name: "LIVE - 01/12",
    desc: "# Hey, teacher! 🥇\n\nDezembro chegou e, com ele, aquela velha crença de que ninguém mais quer contratar aulas de idiomas neste período.\n\nMas será que as pessoas realmente deixam de comprar ou são os professores que deixam de vender?\n\n📌 **Hoje, às 12h15, no YouTube:**\n\n**Dezembro é realmente um mês ruim para captar alunos?**\n\nVou mostrar como aproveitar o comportamento do consumidor neste período.\n\n**Te espero às 12h15!** 🚀",
  },
  {
    list: "QUARTA-FEIRA",
    name: "LIVE - 02/12",
    desc: "# Hey, teacher! 🥇\n\nVocê trabalhou o ano inteiro, está cansado e merece alguns dias de descanso.\n\n📌 **Hoje, às 12h15, no YouTube:**\n\n**Quanto dinheiro você precisa ter em caixa para tirar férias tranquilamente?**\n\nPegue papel, caneta e calculadora.\n\n**Te espero às 12h15!** 🚀",
  },
  { list: "QUINTA-FEIRA", name: "LIVE 03/12", desc: "## Hey, teacher! 🥇\n\nVocê quer faturar mais em 2027?\n\nTe espero às 12h15!" },
];

export function demoItems(now = new Date()): LiveItem[] {
  return CARDS.map((c, i) => {
    const p = parseCard(c, now);
    const passou = p.startIso ? Date.parse(p.startIso) < now.getTime() : false;
    return {
      cardId: `demo${i}`.padEnd(24, "0"),
      cardUrl: "https://trello.com",
      list: c.list,
      cardName: c.name,
      completed: i === 0,
      dateKey: p.dateKey,
      startIso: p.startIso,
      title: p.title,
      description: p.description,
      problems: p.problems,
      thumb: i === 2 ? { name: "0212.png", url: "" } : null,
      status: i === 1 ? "agendada" : passou ? "passou" : p.problems.length ? "revisar" : "pendente",
      videoId: i === 1 ? "5N90rhSzfvE" : i === 0 ? "5N90rhSzfvE" : null,
      // Live agendada: email 07h15 agendado e o das 11h15 faltando (para ver o botão "Agendar emails").
      emails: i === 1 ? { 1: "agendado", 2: "nenhum", falta: true } : null,
    };
  });
}
