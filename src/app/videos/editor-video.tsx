"use client";

import { useEffect, useRef, useState } from "react";
import { ALTURA, DESTAQUES, type DestaqueId, FUNDOS, type FundoId, type FonteTexto, LARGURA, desenharThumbVideo } from "@/lib/thumb-video";

export type OpcaoFonte = FonteTexto & { id: string; nome: string };

type Video = { id: string; title: string; thumb: string | null };
const MAX_THUMB = 2 * 1024 * 1024;

function carregar(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, erro) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => erro(new Error("Não consegui abrir a imagem."));
    img.src = src;
  });
}

/** Thumb dos vídeos de sexta e domingo: fundo + PNG da expert + texto, e envio direto para o vídeo no YouTube. */
export function EditorVideo({ fontes, fonteArroba, ytReady }: { fontes: OpcaoFonte[]; fonteArroba: string; ytReady: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [fundoId, setFundoId] = useState<FundoId>("azul");
  const [fundo, setFundo] = useState<HTMLImageElement | null>(null);
  const [expert, setExpert] = useState<HTMLImageElement | null>(null);
  const [nomeExpert, setNomeExpert] = useState("");
  const [lado, setLado] = useState<"esquerda" | "direita">("esquerda");
  const [ajuste, setAjuste] = useState({ zoom: 1, deslocX: 0, deslocY: 0 });
  const [texto, setTexto] = useState("CARRO\nHÍBRIDO OU\nELÉTRICO?");
  const [destaque, setDestaque] = useState(1);
  const [corDestaque, setCorDestaque] = useState<DestaqueId>("vermelho");
  const [arroba, setArroba] = useState("@souteacherana");
  const [fonteId, setFonteId] = useState(fontes[0].id);
  const fonte = fontes.find((f) => f.id === fonteId) ?? fontes[0];
  const [aviso, setAviso] = useState("");

  const [link, setLink] = useState("");
  const [video, setVideo] = useState<Video | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [nota, setNota] = useState("");

  const linhas = texto.split("\n").map((l) => l.trim().toLocaleUpperCase("pt-BR")).filter(Boolean);
  const destaqueValido = Math.min(destaque, Math.max(0, linhas.length - 1));

  // Fundo escolhido.
  useEffect(() => {
    let ativo = true;
    carregar(`/fundos/${fundoId}.jpg`).then(
      (img) => ativo && setFundo(img),
      () => ativo && setAviso("Não consegui abrir o fundo."),
    );
    return () => {
      ativo = false;
    };
  }, [fundoId]);

  // Desenha (depois que as fontes carregam).
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    let ativo = true;
    const pintar = () =>
      ativo &&
      desenharThumbVideo(ctx, {
        fundo,
        expert,
        lado,
        ...ajuste,
        linhas,
        destaque: destaqueValido,
        corDestaque,
        fonte,
        fonteArroba,
        arroba,
      });
    const amostra = [...linhas, arroba].join(" ");
    Promise.all([
      document.fonts.load(`${fonte.peso} 100px ${fonte.familia}`, amostra),
      document.fonts.load(`400 22px ${fonteArroba}`, amostra),
    ]).then(pintar, pintar);
    return () => {
      ativo = false;
    };
    // linhas é derivado de texto
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fundo, expert, lado, ajuste, texto, destaqueValido, corDestaque, fonte, fonteArroba, arroba]);

  async function escolherExpert(file: File) {
    setAviso("");
    if (!/^image\/(png|webp)$/.test(file.type)) setAviso("Use o PNG recortado (com fundo transparente). Outros formatos ficam com fundo.");
    const url = URL.createObjectURL(file);
    try {
      setExpert(await carregar(url));
      setNomeExpert(file.name);
      setAjuste({ zoom: 1, deslocX: 0, deslocY: 0 });
    } catch (e) {
      setAviso((e as Error).message);
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro("");
    setNota("");
    setVideo(null);
    try {
      const r = await fetch(`/api/video?link=${encodeURIComponent(link)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Não achei o vídeo.");
      setVideo(j);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function enviar() {
    const c = canvas.current;
    if (!c || !video) return;
    setOcupado(true);
    setErro("");
    setNota("");
    try {
      let blob: Blob | null = null;
      for (const q of [0.92, 0.85, 0.75]) {
        blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", q));
        if (blob && blob.size <= MAX_THUMB) break;
      }
      if (!blob || blob.size > MAX_THUMB) throw new Error("Não consegui gerar a imagem abaixo de 2 MB.");
      const fd = new FormData();
      fd.set("videoId", video.id);
      fd.set("thumb", blob, "thumb.jpg");
      const r = await fetch("/api/thumb", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erro ao enviar a thumb");
      setNota("Thumb enviada para o vídeo no YouTube.");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const campo = "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-navy outline-none focus:border-navy";
  const rotulo = "flex flex-col gap-1.5 text-sm font-medium text-navy";
  const pronto = !!expert && linhas.length > 0;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0">
        <canvas ref={canvas} width={LARGURA} height={ALTURA} className="block aspect-video w-full rounded-lg bg-navy shadow-sm" aria-label="Prévia da thumb do vídeo" />
        {!expert && (
          <p className="mt-3 text-[13px] text-muted">Insira o PNG recortado da expert para completar a thumb.</p>
        )}
        {aviso && <p className="mt-3 text-[13px] text-amber-800">{aviso}</p>}

        <section className="mt-8 border-t border-navy/80 pt-5">
          <h2 className="font-serif text-xl font-extrabold text-navy">Enviar para o vídeo</h2>
          <p className="mt-1 text-[13px] text-muted">Cole o link do vídeo no YouTube (pode estar privado ou agendado).</p>
          <form onSubmit={buscar} className="mt-3 flex flex-wrap gap-3">
            <input
              className={`${campo} min-w-0 flex-1`}
              placeholder="https://www.youtube.com/watch?v=… ou link do Studio"
              value={link}
              onChange={(e) => setLink(e.target.value)}
              disabled={ocupado || !ytReady}
              aria-label="Link do vídeo no YouTube"
            />
            <button disabled={!link.trim() || ocupado || !ytReady} className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40">
              {ocupado && !video ? "Buscando…" : "Buscar vídeo"}
            </button>
          </form>
          {video && (
            <div className="mt-4 flex flex-wrap items-center gap-4">
              <div className="aspect-video w-[168px] overflow-hidden rounded-md bg-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {video.thumb && <img src={video.thumb} alt="" className="size-full object-cover" />}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[15px] font-semibold text-pretty text-navy">{video.title}</p>
                <button
                  onClick={enviar}
                  disabled={!pronto || ocupado}
                  className="mt-2 rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white disabled:cursor-default disabled:bg-line disabled:text-muted"
                >
                  {ocupado ? "Enviando…" : "Enviar esta thumb para o vídeo"}
                </button>
              </div>
            </div>
          )}
          {nota && <p className="mt-3 text-[13px] text-emerald-800">{nota}</p>}
          {erro && <p className="mt-3 text-[13px] text-brand">{erro}</p>}
        </section>
      </div>

      <div className="flex flex-col gap-5">
        <div className={rotulo} role="group" aria-label="Fundo">
          Fundo
          <div className="flex flex-wrap gap-2">
            {FUNDOS.map((f) => (
              <button
                key={f.id}
                onClick={() => setFundoId(f.id)}
                title={f.nome}
                aria-label={`Fundo ${f.nome}`}
                aria-pressed={fundoId === f.id}
                className={`h-11 w-16 overflow-hidden rounded-md border-2 transition ${fundoId === f.id ? "border-brand" : "border-transparent hover:border-navy/40"}`}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/fundos/${f.id}.jpg`} alt="" className="size-full object-cover" />
              </button>
            ))}
          </div>
        </div>

        <label className={rotulo}>
          Foto da expert (PNG recortado)
          <span className={`${campo} cursor-pointer text-center focus-within:border-navy focus-within:ring-2 focus-within:ring-navy/30 ${expert ? "" : "border-dashed"}`}>
            {nomeExpert || "Escolher PNG…"}
            <input
              type="file"
              accept="image/png,image/webp,image/*"
              className="sr-only"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) escolherExpert(f);
                e.target.value = "";
              }}
            />
          </span>
        </label>

        <div className={rotulo} role="group" aria-label="Expert do lado">
          Expert do lado
          <div className="flex gap-2">
            {(["esquerda", "direita"] as const).map((l) => (
              <button
                key={l}
                onClick={() => setLado(l)}
                aria-pressed={lado === l}
                className={`flex-1 rounded-lg border px-3 py-2 text-sm capitalize ${lado === l ? "border-navy bg-navy text-white" : "border-line bg-card text-navy"}`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <label className={rotulo}>
          Texto (uma linha por linha)
          <textarea rows={4} value={texto} onChange={(e) => setTexto(e.target.value)} className={`${campo} font-mono text-[13px] uppercase`} />
        </label>

        <div className={rotulo} role="group" aria-label="Fonte do texto">
          Fonte do texto
          <div className="grid grid-cols-2 gap-2">
            {fontes.map((f) => (
              <button
                key={f.id}
                onClick={() => setFonteId(f.id)}
                aria-pressed={fonteId === f.id}
                className={`truncate rounded-lg border px-2 py-2 text-[15px] uppercase ${fonteId === f.id ? "border-navy bg-navy text-white" : "border-line bg-card text-navy"}`}
                style={{ fontFamily: f.familia, fontWeight: f.peso }}
              >
                {f.nome}
              </button>
            ))}
          </div>
        </div>

        <label className={rotulo}>
          Linha em destaque
          <select value={destaqueValido} onChange={(e) => setDestaque(Number(e.target.value))} className={campo}>
            {linhas.map((l, i) => (
              <option key={i} value={i}>
                {l}
              </option>
            ))}
          </select>
        </label>

        <div className={rotulo} role="group" aria-label="Cor do destaque">
          Cor do destaque
          <div className="flex gap-2">
            {(Object.keys(DESTAQUES) as DestaqueId[]).map((id) => (
              <button
                key={id}
                onClick={() => setCorDestaque(id)}
                aria-pressed={corDestaque === id}
                className={`flex flex-1 items-center justify-center gap-2 rounded-lg border px-2 py-2 text-[13px] ${corDestaque === id ? "border-navy" : "border-line"} bg-card text-navy`}
              >
                <span className="size-3.5 rounded-sm" style={{ background: DESTAQUES[id].caixa }} />
                {DESTAQUES[id].nome}
              </button>
            ))}
          </div>
        </div>

        {(
          [
            ["zoom", "Tamanho da expert", 0.6, 1.6, 0.01],
            ["deslocX", "Expert para os lados", -400, 400, 1],
            ["deslocY", "Expert para cima e baixo", -300, 300, 1],
          ] as const
        ).map(([chave, nome, min, max, passo]) => (
          <label key={chave} className={rotulo}>
            {nome}
            <input
              type="range"
              min={min}
              max={max}
              step={passo}
              value={ajuste[chave]}
              disabled={!expert}
              onChange={(e) => setAjuste((a) => ({ ...a, [chave]: Number(e.target.value) }))}
              className="accent-brand"
            />
          </label>
        ))}

        <label className={rotulo}>
          Assinatura
          <input value={arroba} maxLength={40} onChange={(e) => setArroba(e.target.value)} className={campo} />
        </label>
      </div>
    </div>
  );
}
