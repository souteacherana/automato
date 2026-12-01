"use client";

import { useState } from "react";
import { EditorCapa, type FontesCapa } from "./editor-capa";
import { fitThumb } from "./thumb-util";

type Video = { id: string; title: string; thumb: string | null };

/** "Live antiga": cola o link de qualquer vídeo do canal, gera (ou escolhe) a thumb e ela vai direto para o YouTube. */
export function ThumbAvulsa({ fontes, ytReady }: { fontes: FontesCapa; ytReady: boolean }) {
  const [link, setLink] = useState("");
  const [video, setVideo] = useState<Video | null>(null);
  const [previa, setPrevia] = useState<string | null>(null);
  const [editando, setEditando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState("");
  const [nota, setNota] = useState("");

  async function buscar(e: React.FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setErro("");
    setNota("");
    setVideo(null);
    setPrevia(null);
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

  async function enviar(file: File) {
    if (!video) return;
    setOcupado(true);
    setErro("");
    setNota("");
    if (previa) URL.revokeObjectURL(previa);
    setPrevia(URL.createObjectURL(file));
    try {
      const fd = new FormData();
      fd.set("videoId", video.id);
      fd.set("thumb", await fitThumb(file), "thumb.jpg");
      const r = await fetch("/api/thumb", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erro ao enviar a thumb");
      setNota("Thumb atualizada no YouTube.");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  const campo = "min-w-0 flex-1 rounded-lg border border-line bg-card px-3 py-2 text-sm text-navy outline-none focus:border-navy";
  const imagem = previa ?? video?.thumb ?? null;

  return (
    <section className="mt-14 border-t border-navy/80 pt-6">
      <h2 className="font-serif text-2xl font-extrabold text-navy">Thumb de uma live antiga</h2>
      <p className="mt-1 text-[14px] text-muted">Cole o link de qualquer live do canal para gerar ou trocar a thumb dela.</p>

      <form onSubmit={buscar} className="mt-4 flex flex-wrap gap-3">
        <input
          className={campo}
          placeholder="https://www.youtube.com/watch?v=…"
          value={link}
          onChange={(e) => setLink(e.target.value)}
          disabled={ocupado || !ytReady}
          aria-label="Link do vídeo no YouTube"
        />
        <button
          disabled={!link.trim() || ocupado || !ytReady}
          className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
        >
          {ocupado && !video ? "Buscando…" : "Buscar vídeo"}
        </button>
      </form>

      {video && (
        <div className="mt-5 grid items-center gap-x-6 gap-y-3 md:grid-cols-[168px_1fr]">
          <div className="aspect-video w-[168px] overflow-hidden rounded-md bg-line">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {imagem && <img src={imagem} alt="" className="size-full object-cover" />}
          </div>
          <div className="min-w-0">
            <p className="text-[16px] font-semibold text-pretty text-navy">{video.title}</p>
            <div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px]">
              <button onClick={() => setEditando(true)} disabled={ocupado} className="font-medium text-navy underline-offset-4 hover:underline disabled:text-muted">
                Gerar thumb com foto da Ana
              </button>
              <label className={`font-medium text-navy underline-offset-4 hover:underline ${ocupado ? "pointer-events-none text-muted" : "cursor-pointer"}`}>
                Escolher imagem
                <input
                  type="file"
                  accept="image/*"
                  className="sr-only"
                  disabled={ocupado}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) enviar(f);
                    e.target.value = "";
                  }}
                />
              </label>
              <a href={`https://youtube.com/watch?v=${video.id}`} target="_blank" rel="noopener" className="text-muted underline-offset-4 hover:text-navy hover:underline">
                Ver vídeo ↗
              </a>
            </div>
            {ocupado && <p className="mt-2 text-[13px] text-muted">Enviando…</p>}
            {nota && <p className="mt-2 text-[13px] text-emerald-800">{nota}</p>}
          </div>
        </div>
      )}
      {erro && <p className="mt-3 text-[13px] text-brand">{erro}</p>}

      {editando && video && (
        <EditorCapa
          titulo={video.title}
          fontes={fontes}
          onFechar={() => setEditando(false)}
          onUsar={(file) => {
            setEditando(false);
            enviar(file);
          }}
        />
      )}
    </section>
  );
}
