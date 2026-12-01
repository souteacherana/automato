"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { LiveItem } from "@/lib/planner";
import { EditorCapa, type FontesCapa } from "./editor-capa";
import { fitThumb } from "./thumb-util";

const WD = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function dateParts(dateKey: string | null) {
  if (!dateKey) return { day: "—", sub: "sem data" };
  const [y, m, d] = dateKey.split("-").map(Number);
  const wd = WD[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
  return { day: String(d).padStart(2, "0"), sub: `${wd} · ${MONTHS[m - 1]}` };
}

type RowState = { busy?: boolean; error?: string; note?: string; videoId?: string; thumb?: File | null; thumbUrl?: string };

export function LivesBoard({
  items,
  ytReady,
  fontes,
  emailsAtivos = false,
}: {
  items: LiveItem[];
  ytReady: boolean;
  fontes: FontesCapa;
  emailsAtivos?: boolean;
}) {
  const router = useRouter();
  const [rows, setRows] = useState<Record<string, RowState>>({});
  // titulo: o que vai na thumb. Live que já passou usa o título REAL do vídeo (o card pode ter sido reaproveitado com outro tema).
  const [editando, setEditando] = useState<{ it: LiveItem; titulo: string } | null>(null);
  // Sempre o estado atual (o "Criar as prontas" roda em sequência e precisa ver o que mudou no meio).
  const rowsRef = useRef(rows);
  useEffect(() => {
    rowsRef.current = rows;
  }, [rows]);
  const [bulk, setBulk] = useState(false);
  const patch = (id: string, p: Partial<RowState>) => setRows((r) => ({ ...r, [id]: { ...r[id], ...p } }));

  async function create(it: LiveItem): Promise<boolean> {
    patch(it.cardId, { busy: true, error: undefined, note: undefined });
    try {
      const fd = new FormData();
      fd.set("cardId", it.cardId);
      const file = rowsRef.current[it.cardId]?.thumb;
      if (file) fd.set("thumb", await fitThumb(file), file.name);
      const r = await fetch("/api/schedule", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erro ao criar");
      patch(it.cardId, { videoId: j.videoId, note: j.problems?.length ? `Criada, com avisos: ${j.problems.join("; ")}` : undefined });
      return true;
    } catch (e) {
      patch(it.cardId, { error: (e as Error).message });
      return false;
    } finally {
      patch(it.cardId, { busy: false });
    }
  }

  /** Troca a thumb no YouTube. `comEmails`: live futura, atualiza também a imagem dos emails agendados. */
  async function replaceThumb(it: LiveItem, videoId: string, file: File, comEmails: boolean) {
    patch(it.cardId, { busy: true, error: undefined, note: undefined, thumb: file, thumbUrl: URL.createObjectURL(file) });
    try {
      const fd = new FormData();
      fd.set("videoId", videoId);
      if (comEmails) fd.set("cardId", it.cardId);
      fd.set("thumb", await fitThumb(file), file.name);
      const r = await fetch("/api/thumb", { method: "POST", body: fd });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erro ao enviar a thumb");
      patch(it.cardId, { note: j.problems?.length ? `Thumb atualizada. Emails: ${j.problems.join("; ")}` : "Thumb atualizada no YouTube." });
    } catch (e) {
      patch(it.cardId, { error: (e as Error).message });
    } finally {
      patch(it.cardId, { busy: false });
    }
  }

  /** Live agendada ou que já passou: troca a thumb no YouTube na hora. Pendente: guarda para enviar ao criar. */
  function aplicarThumb(it: LiveItem, videoId: string | null | undefined, file: File) {
    if (videoId) return replaceThumb(it, videoId, file, effective(it) === "agendada");
    const antiga = rows[it.cardId]?.thumbUrl;
    if (antiga) URL.revokeObjectURL(antiga);
    patch(it.cardId, { thumb: file, thumbUrl: URL.createObjectURL(file), note: "Thumb pronta: vai junto ao criar a live." });
  }

  /** Abre o editor de thumb. Para o vídeo de uma live que já passou, busca o título dele no YouTube. */
  async function abrirEditor(it: LiveItem, videoDaLivePassada: string | null | undefined) {
    if (!videoDaLivePassada) return setEditando({ it, titulo: it.title });
    patch(it.cardId, { busy: true, error: undefined, note: undefined });
    try {
      const r = await fetch(`/api/video?link=${encodeURIComponent(videoDaLivePassada)}`);
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Não consegui ler o vídeo no YouTube.");
      setEditando({ it, titulo: j.title });
    } catch (e) {
      patch(it.cardId, { error: (e as Error).message });
    } finally {
      patch(it.cardId, { busy: false });
    }
  }

  /** Agenda (ou corrige) só os emails de uma live já criada. */
  async function scheduleEmails(it: LiveItem) {
    patch(it.cardId, { busy: true, error: undefined, note: undefined });
    try {
      const r = await fetch("/api/emails", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cardId: it.cardId }) });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Erro ao agendar os emails");
      patch(it.cardId, { note: j.problems?.length ? `Emails: ${j.problems.join("; ")}` : "Emails agendados no Mailchimp." });
      router.refresh();
    } catch (e) {
      patch(it.cardId, { error: (e as Error).message });
    } finally {
      patch(it.cardId, { busy: false });
    }
  }

  const effective = (it: LiveItem) => (rows[it.cardId]?.videoId ? "agendada" : it.status);
  const ready = items.filter((i) => effective(i) === "pendente");
  const done = items.filter((i) => effective(i) === "agendada").length;

  async function createAll() {
    setBulk(true);
    for (const it of ready) await create(it);
    setBulk(false);
    router.refresh();
  }

  if (!items.length) {
    return <p className="border-y border-line py-16 text-center text-muted">Nenhum card de live nas listas de segunda a quinta.</p>;
  }

  return (
    <section>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <p className="text-sm text-muted">
          <span className="font-semibold text-navy">{done}</span> de {items.length} criadas no YouTube
        </p>
        <div className="flex items-center gap-5">
          <button onClick={() => router.refresh()} className="text-sm text-muted underline-offset-4 hover:text-navy hover:underline">
            Atualizar do Trello
          </button>
          <button
            disabled={!ytReady || !ready.length || bulk}
            onClick={createAll}
            className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[color-mix(in_oklch,var(--red)_85%,black)] disabled:cursor-default disabled:bg-line disabled:text-muted"
          >
            {bulk ? "Criando…" : ready.length ? `Criar ${ready.length === 1 ? "a live pronta" : `as ${ready.length} prontas`}` : "Nada para criar"}
          </button>
        </div>
      </div>

      <ol className="border-t border-navy/80">
        {items.map((it) => {
          const st = rows[it.cardId] ?? {};
          const status = effective(it);
          const videoId = st.videoId ?? it.videoId;
          const { day, sub } = dateParts(it.dateKey);
          const muted = status === "passou";
          return (
            <li
              key={it.cardId}
              className={`grid grid-cols-[64px_1fr] items-center gap-x-6 gap-y-4 border-b border-line py-6 md:grid-cols-[72px_1fr_168px_150px] ${muted ? "opacity-55" : ""}`}
            >
              <div className="text-center">
                <div className="font-serif text-[44px] leading-none font-extrabold text-navy lining-nums tabular-nums">{day}</div>
                <div className="mt-1.5 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">{sub}</div>
              </div>

              <div className="min-w-0">
                <h2 className="text-[17px] leading-snug font-semibold text-pretty text-navy">
                  {it.title || <span className="font-normal text-muted italic">Título não encontrado no card</span>}
                </h2>
                <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
                  <Status status={status} />
                  <span>11h15 · 12h15 Brasília</span>
                  <a href={it.cardUrl} target="_blank" rel="noopener" className="underline-offset-4 hover:text-navy hover:underline">
                    {it.cardName} ↗
                  </a>
                </p>
                {status === "revisar" && (
                  <p className="mt-2 text-[13px] text-amber-800">Arrume no Trello: {it.problems.join("; ")}.</p>
                )}
                {it.problems.some((p) => p.includes("apagada")) && status !== "revisar" && (
                  <p className="mt-2 text-[13px] text-amber-800">A live anterior foi apagada do YouTube; dá para criar de novo.</p>
                )}
                {emailsAtivos && status === "agendada" && it.emails && it.startIso && (
                  <Emails
                    emails={it.emails}
                    disabled={st.busy || bulk}
                    onAgendar={() => scheduleEmails(it)}
                  />
                )}
                {st.error && <p className="mt-2 text-[13px] text-brand">{st.error}</p>}
                {st.note && <p className="mt-2 text-[13px] text-emerald-800">{st.note}</p>}
              </div>

              {muted && !videoId ? (
                <div className="hidden md:block" />
              ) : (
                // Live que já passou (e tem vídeo): dá para pôr/trocar a thumb do vídeo que ficou no canal.
                <div className={`col-start-2 flex flex-col items-start gap-1.5 md:col-start-auto`}>
                  <Thumb
                    videoId={status === "agendada" || muted ? videoId : null}
                    localUrl={st.thumbUrl}
                    fromCard={!!it.thumb}
                    disabled={st.busy || bulk || !ytReady}
                    onPick={(file) => aplicarThumb(it, status === "agendada" || muted ? videoId : null, file)}
                  />
                  <button
                    onClick={() => abrirEditor(it, muted ? videoId : null)}
                    disabled={st.busy || bulk}
                    className="text-[12px] font-medium text-navy underline-offset-4 hover:underline disabled:text-muted disabled:no-underline"
                  >
                    Gerar thumb com foto da Ana
                  </button>
                </div>
              )}

              <div className="col-start-2 md:col-start-auto md:text-right">
                {status === "agendada" && videoId ? (
                  <div className="flex flex-col items-start gap-1 text-sm md:items-end">
                    <a href={`https://youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener" className="font-semibold text-navy underline-offset-4 hover:underline">
                      Ver no YouTube ↗
                    </a>
                    <a href={`https://studio.youtube.com/video/${videoId}/livestreaming`} target="_blank" rel="noopener" className="text-muted underline-offset-4 hover:underline">
                      Studio
                    </a>
                  </div>
                ) : muted && videoId ? (
                  <a href={`https://youtube.com/watch?v=${videoId}`} target="_blank" rel="noopener" className="text-sm text-muted underline-offset-4 hover:text-navy hover:underline">
                    Ver vídeo ↗
                  </a>
                ) : status === "pendente" ? (
                  <button
                    disabled={!ytReady || st.busy || bulk}
                    onClick={async () => (await create(it)) && router.refresh()}
                    className="w-full rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[color-mix(in_oklch,var(--navy)_80%,black)] disabled:cursor-default disabled:opacity-40 md:w-auto"
                  >
                    {st.busy ? "Criando…" : "Criar live"}
                  </button>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>

      {editando && (
        <EditorCapa
          titulo={editando.titulo}
          fontes={fontes}
          onFechar={() => setEditando(null)}
          onUsar={(file) => {
            const { it } = editando;
            setEditando(null);
            const videoId = rows[it.cardId]?.videoId ?? it.videoId;
            const st = effective(it);
            aplicarThumb(it, st === "agendada" || st === "passou" ? videoId : null, file);
          }}
        />
      )}
    </section>
  );
}

/** "Emails · 07h15 agendado · 11h15 —" e, se faltar algum que ainda dá tempo, o botão para agendar. */
function Emails(props: { emails: NonNullable<LiveItem["emails"]>; disabled: boolean; onAgendar: () => void }) {
  const rotulo = { agendado: "agendado", enviado: "enviado", desatualizado: "com link ou lista antiga", rascunho: "não agendado", nenhum: "—" } as const;
  const hora = { 1: "07h15", 2: "11h15" } as const;
  return (
    <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-muted">
      <span>
        Emails ·{" "}
        {([1, 2] as const).map((n, i) => (
          <span key={n}>
            {i > 0 && " · "}
            {hora[n]}{" "}
            <span className={props.emails[n] === "agendado" || props.emails[n] === "enviado" ? "text-emerald-800" : props.emails[n] === "desatualizado" ? "text-brand" : ""}>{rotulo[props.emails[n]]}</span>
          </span>
        ))}
      </span>
      {props.emails.falta && (
        <button onClick={props.onAgendar} disabled={props.disabled} className="font-medium text-navy underline-offset-4 hover:underline disabled:text-muted">
          {props.emails[1] === "desatualizado" || props.emails[2] === "desatualizado" ? "Corrigir emails" : "Agendar emails"}
        </button>
      )}
    </p>
  );
}

function Status({ status }: { status: LiveItem["status"] }) {
  const map = {
    pendente: ["bg-navy", "Pronta para criar"],
    agendada: ["bg-brand", "Agendada"],
    revisar: ["bg-amber-500", "Precisa de ajuste"],
    passou: ["bg-stone-400", "Já passou"],
  } as const;
  const [dot, label] = map[status];
  return (
    <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
      <span className={`size-1.5 rounded-full ${dot}`} />
      {label}
    </span>
  );
}

function Thumb(props: {
  className?: string;
  videoId: string | null;
  localUrl?: string;
  fromCard: boolean;
  disabled?: boolean;
  onPick: (f: File) => void;
}) {
  const src = props.localUrl ?? (props.videoId ? `https://i.ytimg.com/vi/${props.videoId}/mqdefault.jpg` : null);
  return (
    <label
      className={`group relative block aspect-video w-[168px] overflow-hidden rounded-md ${props.className ?? ""} ${
        src ? "bg-line" : "border border-dashed border-line bg-card"
      } ${props.disabled ? "pointer-events-none" : "cursor-pointer"}`}
      title={src ? "Trocar thumb" : "Escolher thumb"}
    >
      {src ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="size-full object-cover" />
      ) : (
        <span className="flex size-full flex-col items-center justify-center text-center text-[12px] leading-tight text-muted">
          {props.fromCard ? "Thumb do card" : "Sem thumb"}
          <span className="mt-1 text-navy group-hover:underline">escolher imagem</span>
        </span>
      )}
      {src && (
        <span className="absolute inset-0 flex items-center justify-center bg-navy/60 text-[12px] font-semibold text-white opacity-0 transition group-hover:opacity-100">
          Trocar thumb
        </span>
      )}
      <input
        type="file"
        accept="image/*"
        className="sr-only"
        disabled={props.disabled}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) props.onPick(f);
          e.target.value = "";
        }}
      />
    </label>
  );
}
