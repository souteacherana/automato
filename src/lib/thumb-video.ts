// Thumb dos vídeos de sexta e domingo (1280×720): fundo do estúdio, a expert recortada (PNG) de um lado e o
// texto em caixa alta do outro, com uma linha em destaque numa caixa colorida (modelo "podcast"), com a
// moldura dourada e as cores das thumbs da Teacher Ana.

export const LARGURA = 1280;
export const ALTURA = 720;

export const FUNDOS = [
  { id: "azul", nome: "Azul" },
  { id: "vermelho", nome: "Vermelho" },
  { id: "amarelo", nome: "Amarelo" },
  { id: "verde", nome: "Verde" },
  { id: "roxo", nome: "Roxo" },
] as const;
export type FundoId = (typeof FUNDOS)[number]["id"];

export const DESTAQUES = {
  vermelho: { nome: "Vermelho", caixa: "#C8102E", texto: "#FFFFFF" },
  navy: { nome: "Navy", caixa: "#163A52", texto: "#FFFFFF" },
  dourado: { nome: "Dourado", caixa: "#E9D6A8", texto: "#163A52" },
} as const;
export type DestaqueId = keyof typeof DESTAQUES;

/** Fonte do texto: família (do next/font), peso e altura de linha (fontes altas pedem mais espaço entre linhas). */
export type FonteTexto = { familia: string; peso: number; linha: number };

export type OpcoesVideo = {
  fundo: HTMLImageElement | null;
  expert: HTMLImageElement | null;
  /** Lado da expert; o texto fica do outro lado. */
  lado: "esquerda" | "direita";
  /** Ajustes da foto da expert: 1 = altura da thumb; deslocamentos em px. */
  zoom: number;
  deslocX: number;
  deslocY: number;
  linhas: string[];
  destaque: number;
  corDestaque: DestaqueId;
  fonte: FonteTexto;
  fonteArroba: string;
  arroba: string;
};

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

function cobrir(ctx: CanvasRenderingContext2D, img: HTMLImageElement) {
  const escala = Math.max(LARGURA / img.naturalWidth, ALTURA / img.naturalHeight);
  const w = img.naturalWidth * escala;
  const h = img.naturalHeight * escala;
  ctx.drawImage(img, (LARGURA - w) / 2, (ALTURA - h) / 2, w, h);
}

function desenharExpert(ctx: CanvasRenderingContext2D, o: OpcoesVideo) {
  const img = o.expert;
  if (!img || !img.naturalWidth) return;
  // A expert ocupa a altura toda (encostada embaixo), centrada no terço do lado dela.
  const h = ALTURA * 1.02 * o.zoom;
  const w = (img.naturalWidth / img.naturalHeight) * h;
  const centro = o.lado === "esquerda" ? LARGURA * 0.27 : LARGURA * 0.73;
  const x = centro - w / 2 + o.deslocX;
  const y = ALTURA - h + 6 + o.deslocY;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.35)";
  ctx.shadowBlur = 40;
  ctx.shadowOffsetX = o.lado === "esquerda" ? 12 : -12;
  ctx.drawImage(img, x, y, w, h);
  ctx.restore();
}

/** Escurece o lado do texto para o branco ler bem em qualquer fundo. */
function desenharVeu(ctx: CanvasRenderingContext2D, o: OpcoesVideo) {
  const daDireita = o.lado === "esquerda";
  const g = ctx.createLinearGradient(daDireita ? LARGURA * 0.4 : LARGURA * 0.6, 0, daDireita ? LARGURA : 0, 0);
  g.addColorStop(0, "rgba(8,20,30,0)");
  g.addColorStop(1, "rgba(8,20,30,0.55)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LARGURA, ALTURA);
}

function desenharTexto(ctx: CanvasRenderingContext2D, o: OpcoesVideo) {
  const linhas = o.linhas.filter((l) => l.trim());
  if (!linhas.length) return;
  const destaque = limitar(o.destaque, 0, linhas.length - 1);
  const area = { x: o.lado === "esquerda" ? 590 : 60, w: 630 };
  const pad = { x: 22, y: 8 };

  const fonte = (px: number) => `${o.fonte.peso} ${px}px ${o.fonte.familia}`;
  // Mesmo tamanho para todas as linhas (como no modelo): o maior que faz a linha mais larga caber.
  ctx.font = fonte(100);
  // O espaço interno da caixa é fixo (não cresce com a fonte): a linha destacada tem menos largura para o texto.
  let tamanho = Math.min(
    150,
    ...linhas.map((l, i) => ((area.w - (i === destaque ? pad.x * 2 : 0)) / Math.max(ctx.measureText(l).width, 1)) * 100),
  );
  const alturaLinha = () => tamanho * o.fonte.linha;
  const total = () => linhas.length * alturaLinha() + 2 * pad.y;
  if (total() > 560) tamanho *= 560 / total();

  let y = ALTURA / 2 - total() / 2 + pad.y;
  ctx.textBaseline = "middle";
  ctx.textAlign = o.lado === "esquerda" ? "left" : "left";
  const cor = DESTAQUES[o.corDestaque];
  linhas.forEach((texto, i) => {
    ctx.font = fonte(tamanho);
    const w = ctx.measureText(texto).width;
    const meio = y + alturaLinha() / 2;
    // Alinha o bloco do lado de dentro (encostado no centro da thumb), como no modelo.
    const x0 = o.lado === "esquerda" ? area.x : area.x + area.w - w - (i === destaque ? pad.x * 2 : 0);
    if (i === destaque) {
      ctx.fillStyle = cor.caixa;
      ctx.fillRect(x0, meio - alturaLinha() / 2 - pad.y + 4, w + pad.x * 2, alturaLinha() + pad.y * 2 - 8);
      ctx.fillStyle = cor.texto;
      ctx.fillText(texto, x0 + pad.x, meio + tamanho * 0.04);
      y += pad.y * 2;
    } else {
      ctx.save();
      ctx.shadowColor = "rgba(0,0,0,0.45)";
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = "#FFFFFF";
      ctx.fillText(texto, x0, meio + tamanho * 0.04);
      ctx.restore();
    }
    y += alturaLinha();
  });
}

function desenharArroba(ctx: CanvasRenderingContext2D, o: OpcoesVideo) {
  if (!o.arroba.trim()) return;
  ctx.save();
  ctx.font = `400 22px ${o.fonteArroba}`;
  ctx.letterSpacing = "2px";
  ctx.textBaseline = "top";
  ctx.textAlign = o.lado === "esquerda" ? "right" : "left";
  ctx.fillStyle = "rgba(248,239,216,0.9)";
  ctx.shadowColor = "rgba(0,0,0,0.5)";
  ctx.shadowBlur = 8;
  ctx.fillText(o.arroba.toLocaleUpperCase("pt-BR"), o.lado === "esquerda" ? LARGURA - 36 : 36, 32);
  ctx.restore();
}

/**
 * Moldura dourada no estilo das thumbs das lives (brilho mais forte nos cantos), mas firme em qualquer fundo:
 * nos fundos claros dos vídeos a moldura das lives some no meio dos lados. Aqui o dourado é metálico e sólido,
 * com um fio escuro por fora e um fio claro por dentro para destacar do fundo.
 */
function desenharBorda(ctx: CanvasRenderingContext2D) {
  const E = 12; // espessura do dourado
  const ouro = ctx.createLinearGradient(0, 0, LARGURA, ALTURA);
  for (const [p, cor] of [
    [0, "#F4E6C2"],
    [0.18, "#D9BF86"],
    [0.36, "#B8955A"],
    [0.5, "#C9A86C"],
    [0.64, "#B8955A"],
    [0.82, "#D9BF86"],
    [1, "#F4E6C2"],
  ] as const)
    ouro.addColorStop(p, cor);

  ctx.save();
  // Sombra para dentro: separa a moldura da imagem.
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = 14;
  ctx.lineWidth = E;
  ctx.strokeStyle = ouro;
  ctx.strokeRect(E / 2, E / 2, LARGURA - E, ALTURA - E);
  ctx.restore();

  // Fio escuro na borda de fora e fio claro na borda de dentro (efeito de moldura metálica).
  ctx.lineWidth = 2;
  ctx.strokeStyle = "rgba(60,40,10,0.55)";
  ctx.strokeRect(1, 1, LARGURA - 2, ALTURA - 2);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = "rgba(255,246,222,0.85)";
  ctx.strokeRect(E + 0.75, E + 0.75, LARGURA - 2 * E - 1.5, ALTURA - 2 * E - 1.5);
}

export function desenharThumbVideo(ctx: CanvasRenderingContext2D, o: OpcoesVideo) {
  ctx.clearRect(0, 0, LARGURA, ALTURA);
  ctx.fillStyle = "#163A52";
  ctx.fillRect(0, 0, LARGURA, ALTURA);
  if (o.fundo) cobrir(ctx, o.fundo);
  desenharVeu(ctx, o);
  desenharExpert(ctx, o);
  desenharTexto(ctx, o);
  desenharArroba(ctx, o);
  desenharBorda(ctx);
}
