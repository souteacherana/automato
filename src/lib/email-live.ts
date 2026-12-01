// Modelo dos 2 emails de cada live (o mesmo do antigo "Email Builder", preset "Live · Clube do Meio Dia").
// Funções puras: usadas pelo servidor e pelos testes.

export type DadosEmail = { tema: string; dateKey: string; videoId: string; thumbUrl: string };
export type NumeroEmail = 1 | 2;

/**
 * Quando cada email sai, em Campo Grande (UTC-4): 07h15 (aviso) e 11h15 (na hora da live).
 * Para quem lê, o email fala sempre no horário de Brasília (a live é às 12h15 de Brasília).
 */
export const HORARIO: Record<NumeroEmail, { hora: number; minuto: number; rotulo: string }> = {
  1: { hora: 7, minuto: 15, rotulo: "07h15" },
  2: { hora: 11, minuto: 15, rotulo: "11h15" },
};
export const LIVE_BRASILIA = "12h15";

/**
 * Versão do texto do email. Mudou o texto? Suba a versão: as campanhas já agendadas passam a aparecer como
 * "com link ou lista antiga" e são refeitas no próximo "Corrigir emails", ao salvar a lista ou pelo cron.
 */
export const VERSAO_MODELO = 2;

export function horarioIso(dateKey: string, n: NumeroEmail): string {
  const [y, m, d] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, HORARIO[n].hora + 4, HORARIO[n].minuto)).toISOString();
}

/** Nome interno da campanha no Mailchimp: é por ele que o painel sabe o que já agendou. */
export const prefixoCampanha = (dateKey: string, n: NumeroEmail) => `Live ${dateKey} · E${n}`;
export const tituloCampanha = (d: Pick<DadosEmail, "dateKey" | "videoId">, n: NumeroEmail) =>
  `${prefixoCampanha(d.dateKey, n)} · ${d.videoId} · v${VERSAO_MODELO}`;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const TEXTO: Record<NumeroEmail, { prefixo: string; titulo: string; corpo: (tema: string) => string[]; cta: string }> = {
  1: {
    prefixo: "🔴 LIVE HOJE 🔴",
    titulo: "Hoje tem live no Clube do Meio Dia",
    corpo: (tema) => [
      "Oi, Teacher!",
      `Hoje a gente se encontra no Clube do Meio Dia. Às ${LIVE_BRASILIA} (horário de Brasília) a Ana entra ao vivo no YouTube.`,
      `Tema de hoje: ${tema}`,
      "Salva no calendário e não esquece! 👇",
    ],
    cta: "Ativar lembrete no YouTube →",
  },
  2: {
    prefixo: "🔴 ESTAMOS AO VIVO 🔴",
    titulo: "A live começou — entra agora!",
    corpo: (tema) => ["Oi, Teacher!", "Estamos ao vivo agora no YouTube!", `Tema de hoje: ${tema}`, "Entra agora antes de perder! 🎥"],
    cta: "▶  Entrar ao vivo agora",
  },
};

const MESES = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];
const DIAS = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];

export function assunto(d: Pick<DadosEmail, "tema" | "dateKey">, n: NumeroEmail): string {
  const [, m, dia] = d.dateKey.split("-");
  return `${TEXTO[n].prefixo} - ${d.tema} - ${dia}/${m}`;
}

export function htmlDoEmail(d: DadosEmail, n: NumeroEmail): string {
  const t = TEXTO[n];
  const [y, m, dia] = d.dateKey.split("-").map(Number);
  const semana = DIAS[new Date(Date.UTC(y, m - 1, dia)).getUTCDay()];
  const data = `${semana}, ${dia} de ${MESES[m - 1]} de ${y}`;
  const link = `https://www.youtube.com/watch?v=${encodeURIComponent(d.videoId)}`;

  const cor = { destaque: "#EDB31E", botao: "#EDB31E", textoBotao: "#111111", topo: "#111111", fundo: "#F4EFE6", card: "#FFFFFF", titulo: "#111111", texto: "#444444" };
  const corpo = t
    .corpo(d.tema)
    .map((l) => `<p style="margin:0 0 14px 0;font-family:Arial,sans-serif;font-size:15px;line-height:1.7;color:${cor.texto};">${esc(l)}</p>`)
    .join("");

  return `<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(assunto(d, n))}</title></head>
<body style="margin:0;padding:0;background-color:${cor.fundo};">
<!-- Teacher Ana · Email ${n} · modelo v${VERSAO_MODELO} · gerado pelo painel de lives -->
<table width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${cor.fundo};">
<tr><td align="center" style="padding:24px 16px;">
<table width="600" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;width:100%;">
<tr><td style="background-color:${cor.topo};padding:20px 32px;border-radius:8px 8px 0 0;text-align:center;"><span style="font-family:Georgia,serif;font-size:20px;font-weight:700;color:#FFFFFF;">Teacher Ana</span></td></tr>
<tr><td style="background-color:${cor.destaque};padding:8px 32px;text-align:center;"><span style="font-family:Arial,sans-serif;font-size:11px;font-weight:700;letter-spacing:.12em;color:${cor.textoBotao};text-transform:uppercase;">AO VIVO · HOJE</span></td></tr>
<tr><td style="line-height:0;font-size:0;background:${cor.card};"><a href="${link}" target="_blank"><img src="${esc(d.thumbUrl)}" alt="${esc(d.tema)}" width="600" style="display:block;width:100%;max-width:600px;height:auto;border:0;"></a></td></tr>
<tr><td style="background-color:${cor.card};padding:32px 40px 24px;"><p style="margin:0 0 6px 0;font-family:Arial,sans-serif;font-size:12px;color:#999;text-transform:uppercase;letter-spacing:.08em;">${data}</p><h1 style="margin:0 0 8px 0;font-family:'Playfair Display',Georgia,serif;font-size:30px;font-weight:700;line-height:1.25;color:${cor.titulo};">${esc(t.titulo)}</h1><p style="margin:8px 0 20px 0;font-family:Arial,sans-serif;font-size:15px;color:${cor.texto};line-height:1.5;">Segunda a quinta · Ao vivo às ${LIVE_BRASILIA} (horário de Brasília)</p><hr style="border:none;border-top:1px solid #e8e8e8;margin:20px 0;">${corpo}</td></tr>
<tr><td style="background-color:${cor.card};padding:0 40px 40px;text-align:center;"><table cellpadding="0" cellspacing="0" border="0" style="margin:0 auto;"><tr><td style="background-color:${cor.botao};border-radius:6px;"><a href="${link}" target="_blank" style="display:inline-block;padding:14px 36px;font-family:Arial,sans-serif;font-size:15px;font-weight:700;color:${cor.textoBotao};text-decoration:none;">${esc(t.cta)}</a></td></tr></table></td></tr>
<tr><td style="height:1px;background:#ddd;"></td></tr>
<tr><td style="background-color:${cor.fundo};padding:24px 40px;text-align:center;">
<p style="margin:0 0 12px 0;font-family:Arial,sans-serif;font-size:12px;color:#999;letter-spacing:.06em;text-transform:uppercase;">Instagram · YouTube · WhatsApp</p>
<p style="margin:0;font-family:Arial,sans-serif;font-size:11px;color:#AAA;line-height:1.6;">Você está recebendo este email porque se cadastrou na lista da Teacher Ana. Para cancelar a inscrição, clique em "Unsubscribe" abaixo.</p>
<p style="margin:12px 0 0;font-family:Arial,sans-serif;font-size:10px;color:#CCC;">*|UNSUB|*</p>
</td></tr>
</table></td></tr></table>
</body></html>`;
}
