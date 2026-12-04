"use client";

import { useEffect, useState } from "react";
import { EditorCapa, type FontesCapa } from "../editor-capa";
import { fitThumb } from "../thumb-util";

type Live = { id: string; title: string; quando: string; thumb: string | null };
type Estado = { ocupado?: boolean; feito?: boolean; erro?: string; previa?: string };

const data = (iso: string) => (iso ? new Date(Date.parse(iso) - 4 * 3600e3).toISOString().slice(0, 10).split("-").reverse().join("/") : "");

/** Lives já transmitidas que ainda estão com a thumb automática do YouTube, para pôr a thumb em cada uma. */
export function LivesSemThumb({ fontes, ytReady }: { fontes: FontesCapa; ytReady: boolean }) {
  const [lives, setLives] = useState<Live[] | null>(null);
  const [truncado, setTruncado] = useState(false);
  const [erro, setErro] = useState("");
  const [estado, setEstado] = useState<Record<string, Estado>>({});
  const [editando, setEditando] = useState<Live | null>(null);
  const patch = (id: string, p: Estado) => setEstado((e) => ({ ...e, [id]: { ...e[id], ...p } }));

  useEffect(() => {
    if (!ytReady) return;
    let ativo = true;
    fetch("/api/lives-sem-thumb")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error ?? "Não consegui ler as lives do canal.");
        if (!ativo) return;
        setLives(j.lives);
        setTruncado(!!j.truncado);
      })
      .catch((e) => ativo && setErro((e as Error).message));
    return () => {
      ativo = false;
    };
  }, [ytReady]);

  async function enviar(live: Live, file: File) {
    const previa = URL.createObjectURL(file);
    const antiga = estado[live.id]?.previa;
    if (antiga) URL.revokeObjectURL(antiga);
    patch(live.id, { ocupado: true, erro: undefined, previa });
    try {
      const fd = new FormData();
      fd.set("videoId", live.id);
      fd.set("thumb", await fitThumb(file), "thumb.jpg");
      const r = await fetch("/api/thumb", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erro ao enviar a thumb");
      patch(live.id, { feito: true });
    } catch (e) {
      // Não deixa a imagem nova no lugar da thumb atual: ela não foi aplicada.
      URL.revokeObjectURL(previa);
      patch(live.id, { erro: (e as Error).message, previa: undefined });
    } finally {
      patch(live.id, { ocupado: false });
    }
  }

  if (!ytReady) return null;
  const faltam = lives?.filter((l) => !estado[l.id]?.feito).length ?? 0;

  return (
    <section className="mb-14">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-serif text-2xl font-extrabold text-navy">Lives sem thumb</h2>
        <p className="text-[13px] text-muted">
          {lives === null && !erro
            ? "Procurando no canal…"
            : lives &&
              (faltam
                ? `${faltam} ainda com a thumb automática do YouTube${truncado ? " (entre as 1000 lives mais recentes)" : ""}`
                : truncado
                  ? "Nenhuma sem thumb entre as 1000 lives mais recentes"
                  : "Todas as lives já têm thumb 🎉")}
        </p>
      </div>
      {erro && <p className="text-[13px] text-brand">{erro}</p>}

      {lives && lives.length > 0 && (
        <ol className="border-t border-navy/80">
          {lives.map((l) => {
            const st = estado[l.id] ?? {};
            const imagem = st.previa ?? l.thumb;
            return (
              <li key={l.id} className={`grid grid-cols-[120px_1fr] items-center gap-x-5 gap-y-2 border-b border-line py-4 md:grid-cols-[168px_1fr_auto] ${st.feito ? "opacity-60" : ""}`}>
                <div className="aspect-video w-full overflow-hidden rounded-md bg-line">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {imagem && <img src={imagem} alt="" loading="lazy" className="size-full object-cover" />}
                </div>
                <div className="min-w-0">
                  <p className="text-[15px] font-semibold text-pretty text-navy">{l.title}</p>
                  <p className="mt-1 text-[13px] text-muted">
                    {data(l.quando)} ·{" "}
                    <a href={`https://youtube.com/watch?v=${l.id}`} target="_blank" rel="noopener" className="underline-offset-4 hover:text-navy hover:underline">
                      ver vídeo ↗
                    </a>
                  </p>
                  {st.erro && <p className="mt-1 text-[13px] text-brand">{st.erro}</p>}
                  {st.feito && <p className="mt-1 text-[13px] text-emerald-800">Thumb enviada ✓</p>}
                </div>
                <div className="col-start-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] md:col-start-auto md:flex-col md:items-end">
                  <button onClick={() => setEditando(l)} disabled={st.ocupado} className="font-medium text-navy underline-offset-4 hover:underline disabled:text-muted">
                    {st.ocupado ? "Enviando…" : "Gerar thumb com foto da Ana"}
                  </button>
                  <label className={`font-medium text-navy underline-offset-4 hover:underline ${st.ocupado ? "pointer-events-none text-muted" : "cursor-pointer"}`}>
                    Escolher imagem
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={st.ocupado}
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) enviar(l, f);
                        e.target.value = "";
                      }}
                    />
                  </label>
                </div>
              </li>
            );
          })}
        </ol>
      )}

      {editando && (
        <EditorCapa
          titulo={editando.title}
          fontes={fontes}
          onFechar={() => setEditando(null)}
          onUsar={(file) => {
            const l = editando;
            setEditando(null);
            enviar(l, file);
          }}
        />
      )}
    </section>
  );
}
