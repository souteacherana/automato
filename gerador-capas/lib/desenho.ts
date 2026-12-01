import { ALTURA, LARGURA, enquadrar, type Ajuste } from "./enquadro.ts";
import type { Quebra } from "./tipos.ts";

export { ALTURA, LARGURA };

// Medidas e cores do quadro "Proposta D8 - Mais cenário" do Figma.
const CREME = "#F8EFD8";
const VERMELHO = "#F0525A";
const CAIXA = { x: 652, y: 117, w: 588, h: 486, r: 64 };
const CENTRO = CAIXA.x + CAIXA.w / 2;

export type OpcoesCapa = Quebra &
  Ajuste & {
    foto: HTMLImageElement | null;
    focoX: number;
    focoY: number;
    rostoAltura?: number;
    arroba: string;
    fonteTitulo: string;
    fonteArroba: string;
  };

type Paradas = [number, string][];

function degrade(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, paradas: Paradas) {
  const g = ctx.createLinearGradient(x0, y0, x1, y1);
  for (const [p, cor] of paradas) g.addColorStop(p, cor);
  return g;
}

function desenharFundo(ctx: CanvasRenderingContext2D, o: OpcoesCapa) {
  ctx.fillStyle = degrade(ctx, 0, 0, LARGURA, ALTURA, [[0, "#35687A"], [0.5, "#163A49"], [1, "#091D27"]]);
  ctx.fillRect(0, 0, LARGURA, ALTURA);

  const img = o.foto;
  if (!img) return;
  const { x, y, w, h } = enquadrar(img.naturalWidth, img.naturalHeight, o, o);
  const direita = x + w;

  if (direita >= LARGURA) {
    ctx.drawImage(img, x, y, w, h);
    return;
  }

  // Completa o lado direito com a faixa da borda da própria foto, desfocada.
  const faixa = img.naturalWidth * 0.1;
  ctx.save();
  ctx.globalAlpha = 0.55;
  ctx.filter = "blur(22px)";
  ctx.drawImage(
    img,
    img.naturalWidth - faixa, 0, faixa, img.naturalHeight,
    direita - 220, y - 30, LARGURA - direita + 280, h + 60,
  );
  ctx.restore();

  // A borda direita da foto some aos poucos, sem criar uma divisão.
  const camada = document.createElement("canvas");
  camada.width = LARGURA;
  camada.height = ALTURA;
  const c = camada.getContext("2d")!;
  c.drawImage(img, x, y, w, h);
  c.globalCompositeOperation = "destination-in";
  const emenda = Math.min(180, w * 0.2);
  c.fillStyle = degrade(c, direita - emenda, 0, direita, 0, [
    [0, "rgba(0,0,0,1)"],
    [0.5, "rgba(0,0,0,0.6)"],
    [1, "rgba(0,0,0,0)"],
  ]);
  c.fillRect(0, 0, LARGURA, ALTURA);
  ctx.drawImage(camada, 0, 0);
}

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Brilho médio (0 a 255) do que está atrás da caixa. */
function claridade(ctx: CanvasRenderingContext2D) {
  const { data } = ctx.getImageData(CAIXA.x, CAIXA.y, CAIXA.w, CAIXA.h);
  let soma = 0;
  let n = 0;
  for (let i = 0; i < data.length; i += 4 * 97) {
    soma += 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    n++;
  }
  return soma / n;
}

function desenharCaixa(ctx: CanvasRenderingContext2D) {
  const { x, y, w, h, r } = CAIXA;
  const contorno = () => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
  };

  // Sobre fundo claro a caixa fica mais opaca, para o texto manter o contraste.
  const reforco = limitar((claridade(ctx) - 70) / 90, 0, 1) * 0.27;
  const cor = (rgb: string, alfa: number) => `rgba(${rgb},${alfa + reforco})`;

  ctx.save();
  contorno();
  ctx.shadowColor = "rgba(0,0,0,0.3)";
  ctx.shadowBlur = 70;
  ctx.shadowOffsetY = 24;
  ctx.fillStyle = degrade(ctx, x, y, x + w, y + h, [
    [0, cor("36,96,122", 0.62)],
    [0.5, cor("18,57,74", 0.62)],
    [1, cor("8,31,45", 0.66)],
  ]);
  ctx.fill();
  ctx.restore();

  const brilho = ctx.createRadialGradient(x + w * 0.35, y + h * 0.3, 0, x + w * 0.35, y + h * 0.3, w * 0.62);
  brilho.addColorStop(0, "rgba(75,143,168,0.28)");
  brilho.addColorStop(1, "rgba(75,143,168,0)");
  contorno();
  ctx.fillStyle = brilho;
  ctx.fill();

  ctx.lineWidth = 1.5;
  ctx.strokeStyle = degrade(ctx, x, y, x + w, y + h, [
    [0, "rgba(241,226,188,0.55)"],
    [0.5, "rgba(241,226,188,0.06)"],
    [1, "rgba(241,226,188,0.35)"],
  ]);
  ctx.stroke();
}

function desenharTitulo(ctx: CanvasRenderingContext2D, o: OpcoesCapa) {
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  const linhas = o.linhas.map((texto, i) => {
    const destaque = i === o.destaque;
    const peso = destaque ? 900 : 700;
    ctx.font = `${peso} 100px ${o.fonteTitulo}`;
    const largura100 = ctx.measureText(texto).width || 1;
    const alvo = destaque ? 525 : texto.length <= 10 ? 370 : 508;
    const tamanho = Math.min((alvo / largura100) * 100, destaque ? 118 : 72);
    return { texto, destaque, peso, tamanho };
  });

  const altura = (l: { tamanho: number; destaque: boolean }) => l.tamanho * 1.12 + (l.destaque ? 14 : 0);
  const total = () => linhas.reduce((s, l) => s + altura(l), 0);
  // Reduz tudo na mesma proporção quando o título é longo.
  const fator = Math.min(1, 340 / total());
  linhas.forEach((l) => (l.tamanho *= fator));

  let y = 330 - total() / 2;
  ctx.save();
  ctx.shadowColor = "rgba(0,13,20,0.35)";
  ctx.shadowBlur = 12;
  ctx.shadowOffsetY = 3;
  for (const l of linhas) {
    ctx.font = `${l.peso} ${l.tamanho}px ${o.fonteTitulo}`;
    ctx.fillStyle = l.destaque ? VERMELHO : CREME;
    ctx.fillText(l.texto, CENTRO, y + altura(l) / 2);
    y += altura(l);
  }
  ctx.restore();
}

function desenharBorda(ctx: CanvasRenderingContext2D) {
  ctx.lineWidth = 9;
  ctx.strokeStyle = degrade(ctx, 0, 0, LARGURA, ALTURA, [
    [0, "rgba(233,214,168,1)"],
    [0.28, "rgba(217,191,134,0.6)"],
    [0.5, "rgba(201,173,116,0.18)"],
    [0.72, "rgba(217,191,134,0.6)"],
    [1, "rgba(233,214,168,1)"],
  ]);
  ctx.strokeRect(4.5, 4.5, LARGURA - 9, ALTURA - 9);
}

export function desenharCapa(ctx: CanvasRenderingContext2D, o: OpcoesCapa) {
  ctx.clearRect(0, 0, LARGURA, ALTURA);
  desenharFundo(ctx, o);

  if (o.linhas.length > 0) {
    desenharCaixa(ctx);
    desenharTitulo(ctx, o);

    ctx.fillStyle = "rgba(233,214,168,0.6)";
    ctx.fillRect(CENTRO - 45, 518, 90, 2);

    ctx.save();
    ctx.font = `400 24px ${o.fonteArroba}`;
    ctx.letterSpacing = "1.4px";
    // Assinatura longa encolhe para caber na caixa (com margem dos cantos arredondados).
    const assinatura = o.arroba.toLocaleUpperCase("pt-BR");
    const largura = ctx.measureText(assinatura).width;
    const maxima = CAIXA.w - 2 * CAIXA.r;
    if (largura > maxima) ctx.font = `400 ${Math.max(12, (24 * maxima) / largura)}px ${o.fonteArroba}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "rgba(248,239,216,0.75)";
    ctx.fillText(assinatura, CENTRO, 555, maxima);
    ctx.restore();
  }

  desenharBorda(ctx);
}
