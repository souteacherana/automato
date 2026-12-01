"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Config = { listId: string; listName: string; segmentId?: number; segmentName?: string };
type Opcao = { id: string | number; nome: string; membros: number };

/** Faixa "Emails do Mailchimp": mostra para quem vão os emails das lives e deixa escolher a lista. */
export function EmailsConfig(props: {
  ativo: boolean;
  config: Config | null;
  erro: string | null;
  fixo: boolean;
  orfas: { id: string; titulo: string; motivo: "apagada" | "fora" }[];
}) {
  const router = useRouter();
  const [editando, setEditando] = useState(false);
  const [publicos, setPublicos] = useState<Opcao[] | null>(null);
  const [segmentos, setSegmentos] = useState<Opcao[] | null>(null);
  const [lista, setLista] = useState(props.config?.listId ?? "");
  const [segmento, setSegmento] = useState(props.config?.segmentId ? String(props.config.segmentId) : "");
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [cancelando, setCancelando] = useState(false);

  async function buscar<T>(url: string): Promise<T> {
    const r = await fetch(url);
    const j = await r.json();
    if (!r.ok) throw new Error(j.error ?? "Erro no Mailchimp");
    return j as T;
  }

  async function carregarSegmentos(id: string) {
    setSegmentos(null);
    if (!id) return;
    try {
      setSegmentos(await buscar<Opcao[]>(`/api/mailchimp/segmentos?lista=${encodeURIComponent(id)}`));
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function abrir() {
    // Sempre parte do que está salvo (uma escolha cancelada antes não fica no formulário).
    const atual = props.config?.listId ?? "";
    setLista(atual);
    setSegmento(props.config?.segmentId ? String(props.config.segmentId) : "");
    setSegmentos(null);
    setEditando(true);
    setErro("");
    try {
      setPublicos(await buscar<Opcao[]>("/api/mailchimp/publicos"));
      if (atual) await carregarSegmentos(atual);
    } catch (e) {
      setErro((e as Error).message);
    }
  }

  async function salvar() {
    setSalvando(true);
    setErro("");
    try {
      const r = await fetch("/api/mailchimp/config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ listId: lista, segmentId: segmento ? Number(segmento) : undefined }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Não consegui salvar.");
      if (j.avisos?.length) setErro(`Lista salva. Avisos ao corrigir os emails: ${j.avisos.join("; ")}`);
      setEditando(false);
      router.refresh();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  async function cancelarOrfas() {
    setCancelando(true);
    setErro("");
    try {
      const r = await fetch("/api/emails/orfas", { method: "POST" });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error ?? "Não consegui cancelar.");
      if (j.erros?.length) setErro(j.erros.join("; "));
      router.refresh();
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCancelando(false);
    }
  }

  const campo = "rounded-lg border border-line bg-card px-3 py-2 text-sm text-navy outline-none focus:border-navy";
  const destino = props.config ? `${props.config.listName}${props.config.segmentName ? ` · ${props.config.segmentName}` : ""}` : null;

  return (
    <section className="mb-10 border-y border-line py-4 text-[14px]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-muted">
          <span className="mr-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-navy">Emails</span>
          {!props.ativo ? (
            <>Para mandar os emails das lives pelo Mailchimp, cadastre <code className="font-mono text-[13px]">MAILCHIMP_API_KEY</code> na Vercel.</>
          ) : props.erro ? (
            <span className="text-brand">{props.erro}</span>
          ) : destino ? (
            <>
              Junto com cada live: 07h15 (aviso) e 11h15 (ao vivo) para <span className="font-semibold text-navy">{destino}</span>.
            </>
          ) : (
            <span className="text-amber-800">Escolha para quem vão os emails das lives.</span>
          )}
        </p>
        {props.ativo && !props.fixo && !editando && (
          <button onClick={abrir} className="text-sm font-medium text-navy underline-offset-4 hover:underline">
            {destino ? "Trocar lista" : "Escolher lista"}
          </button>
        )}
      </div>

      {editando && (
        <div className="mt-4 flex flex-wrap items-end gap-3">
          <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-[13px] font-medium text-navy">
            Público
            <select
              className={campo}
              value={lista}
              disabled={!publicos || salvando}
              onChange={(e) => {
                setLista(e.target.value);
                setSegmento("");
                carregarSegmentos(e.target.value);
              }}
            >
              <option value="">{publicos ? "— escolha —" : "carregando…"}</option>
              {publicos?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome} ({p.membros})
                </option>
              ))}
            </select>
          </label>
          <label className="flex min-w-[220px] flex-1 flex-col gap-1.5 text-[13px] font-medium text-navy">
            Segmento ou tag (opcional)
            <select className={campo} value={segmento} disabled={!lista || !segmentos || salvando} onChange={(e) => setSegmento(e.target.value)}>
              <option value="">Todo o público</option>
              {segmentos?.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome} ({s.membros})
                </option>
              ))}
            </select>
          </label>
          <div className="flex gap-3">
            <button
              onClick={salvar}
              disabled={!lista || salvando}
              className="rounded-full bg-navy px-5 py-2.5 text-sm font-semibold text-white disabled:opacity-40"
            >
              {salvando ? "Salvando…" : "Salvar"}
            </button>
            <button onClick={() => setEditando(false)} disabled={salvando} className="text-sm text-muted hover:text-navy">
              Cancelar
            </button>
          </div>
        </div>
      )}
      {props.orfas.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-l-2 border-brand bg-card px-4 py-3">
          <p className="text-[13px] text-foreground">
            <span className="font-semibold text-brand">
              {props.orfas.length === 1 ? "1 email agendado" : `${props.orfas.length} emails agendados`} fora das lives do painel.
            </span>{" "}
            {props.orfas.map((o) => (
              <span key={o.id} className="mr-2 inline-block text-muted">
                {o.titulo.match(/^Live \S+ · E\d/)?.[0] ?? o.titulo} (
                {o.motivo === "apagada" ? "live apagada: sairia com link morto" : "a live existe, mas o card mudou de data ou saiu das listas"})
              </span>
            ))}
          </p>
          <button
            onClick={cancelarOrfas}
            disabled={cancelando}
            className="rounded-full bg-brand px-4 py-2 text-[13px] font-semibold text-white disabled:opacity-40"
          >
            {cancelando ? "Cancelando…" : "Cancelar esses emails"}
          </button>
        </div>
      )}
      {erro && <p className="mt-3 text-[13px] text-brand">{erro}</p>}
    </section>
  );
}
