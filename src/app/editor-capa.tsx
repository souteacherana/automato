"use client";

import { useEffect, useRef, useState } from "react";
import { ALTURA, LARGURA, desenharCapa } from "@capa/desenho.ts";
import type { Ajuste } from "@capa/enquadro.ts";
import { escolherFoto } from "@capa/escolha.ts";
import { quebrarTitulo } from "@capa/quebra.ts";
import type { Foto, Quebra } from "@capa/tipos.ts";

export type FontesCapa = { titulo: string; arroba: string };

type Capa = Quebra & { foto: string | null };

const SEM_AJUSTE: Ajuste = { zoom: 1, deslocX: 0, deslocY: 0 };
const ARROBA = "@souteacherana";
const MAX_THUMB = 2 * 1024 * 1024;
const CHAVE_RECENTES = "painel-capas-recentes";
const urlFoto = (nome: string, mini = false) =>
  `/api/fotos/${encodeURIComponent(nome)}${mini ? "?mini" : ""}`;

/** "05/12" (horário de Campo Grande). */
const dataCurta = (iso: string) => new Date(Date.parse(iso) - 4 * 3600e3).toISOString().slice(5, 10).split("-").reverse().join("/");

/** Fotos das últimas thumbs usadas, da mais recente para a mais antiga (para não repetir). */
function lerRecentes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function guardarRecente(foto: string) {
  try {
    localStorage.setItem(
      CHAVE_RECENTES,
      JSON.stringify(
        [foto, ...lerRecentes().filter((f) => f !== foto)].slice(0, 12),
      ),
    );
  } catch {}
}

/** Monta a thumb com o título da live e uma foto da Ana; "Usar" devolve um JPG pronto para o YouTube. */
export function EditorCapa(props: {
  titulo: string;
  fontes: FontesCapa;
  onUsar: (f: File) => void;
  onFechar: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [titulo, setTitulo] = useState(props.titulo);
  const [fotos, setFotos] = useState<Foto[] | null>(null);
  const [erroFotos, setErroFotos] = useState("");
  const [capa, setCapa] = useState<Capa | null>(null);
  const [texto, setTexto] = useState("");
  const [variacao, setVariacao] = useState(0);
  const [ajuste, setAjuste] = useState(SEM_AJUSTE);
  const [imagem, setImagem] = useState<{
    nome: string;
    img: HTMLImageElement | null;
  } | null>(null);
  const [aviso, setAviso] = useState("");
  const [salvando, setSalvando] = useState(false);
  const [tentativa, setTentativa] = useState(0);
  // Fotos já usadas em thumb neste mês (nome -> quando): ganham o X vermelho e saem da sugestão automática.
  const [usadas, setUsadas] = useState<Record<string, string>>({});

  /** Sugestão automática: prefere fotos que ainda não foram usadas no mês (se todas foram, usa qualquer uma). */
  function sugerir(t: string, lista: Foto[], v: number, jaUsadas = usadas) {
    const livres = lista.filter((f) => !jaUsadas[f.arquivo]);
    const recentes = [
      ...Object.entries(jaUsadas).sort((a, b) => b[1].localeCompare(a[1])).map(([nome]) => nome),
      ...lerRecentes(),
    ];
    return escolherFoto(t, livres.length ? livres : lista, v, recentes);
  }

  function gerar(lista: Foto[], v: number, t = titulo, jaUsadas = usadas) {
    const q = quebrarTitulo(t);
    const foto = sugerir(t, lista, v, jaUsadas);
    setCapa({ ...q, foto: foto?.arquivo ?? null });
    setTexto(q.linhas.join("\n"));
    setVariacao(v);
    setAjuste(SEM_AJUSTE);
    setAviso("");
  }

  // Carrega a biblioteca e já monta a primeira sugestão.
  useEffect(() => {
    let ativo = true;
    // Sem a lista de usadas (falha no servidor), o editor segue normal, só sem os X.
    const usadasDoMes = fetch("/api/fotos/usadas")
      .then((r) => (r.ok ? r.json() : { fotos: {} }))
      .then((j: { fotos?: Record<string, string> }) => j.fotos ?? {})
      .catch(() => ({}) as Record<string, string>);
    fetch("/api/fotos")
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok)
          throw new Error(j.error ?? "Não consegui carregar as fotos.");
        return j as Foto[];
      })
      .then(async (lista) => {
        const jaUsadas = await usadasDoMes;
        if (!ativo) return;
        setUsadas(jaUsadas);
        setFotos(lista);
        if (!lista.length) setErroFotos("Nenhuma foto no Blob ainda.");
        gerar(lista, 0, props.titulo, jaUsadas);
      })
      .catch((e) => {
        if (!ativo) return;
        setFotos([]);
        setErroFotos((e as Error).message);
        gerar([], 0, props.titulo);
      });
    return () => {
      ativo = false;
    };
    // Só na abertura; o título editado depois é gerado pelo botão.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Esc fecha.
  const { onFechar } = props;
  useEffect(() => {
    const k = (e: KeyboardEvent) =>
      e.key === "Escape" && !salvando && onFechar();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onFechar, salvando]);

  useEffect(() => {
    if (!capa?.foto) return;
    let ativo = true;
    const nome = capa.foto;
    const img = new Image();
    img.onload = () => ativo && setImagem({ nome, img });
    img.onerror = () => {
      if (!ativo) return;
      setImagem({ nome, img: null });
      setAviso("Não consegui abrir essa foto. Escolha outra.");
    };
    img.src = urlFoto(nome);
    return () => {
      ativo = false;
    };
    // "tentativa": clicar de novo numa foto que falhou tenta carregar outra vez.
  }, [capa?.foto, tentativa]);

  function trocarFoto(nome: string | null) {
    setCapa((c) => c && { ...c, foto: nome });
    setAjuste(SEM_AJUSTE);
    setAviso("");
    if (imagem?.nome === nome && !imagem.img) setTentativa((t) => t + 1);
  }

  const dados = fotos?.find((f) => f.arquivo === capa?.foto);
  // Enquanto a foto nova carrega, a prévia fica com a anterior (sem piscar).
  const fotoPronta = capa?.foto
    ? imagem?.nome === capa.foto
      ? imagem.img
      : undefined
    : null;
  const { titulo: fonteTitulo, arroba: fonteArroba } = props.fontes;
  const pronta = Boolean(
    capa?.linhas.length &&
    (!capa.foto || (imagem?.nome === capa.foto && imagem.img)),
  );

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !capa || fotoPronta === undefined) return;
    let ativo = true;
    const fontes = { titulo: fonteTitulo, arroba: fonteArroba };
    const pintar = () =>
      ativo &&
      desenharCapa(ctx, {
        linhas: capa.linhas,
        destaque: capa.destaque,
        foto: fotoPronta,
        focoX: dados?.focoX ?? 0.5,
        focoY: dados?.focoY ?? 0.28,
        rostoAltura: dados?.rostoAltura,
        ...ajuste,
        arroba: ARROBA,
        fonteTitulo: fontes.titulo,
        fonteArroba: fontes.arroba,
      });
    // O canvas só usa a fonte certa depois que ela carrega.
    const amostra = [...capa.linhas, ARROBA].join(" ");
    Promise.all([
      document.fonts.load(`700 100px ${fontes.titulo}`, amostra),
      document.fonts.load(`900 100px ${fontes.titulo}`, amostra),
      document.fonts.load(`400 28px ${fontes.arroba}`, amostra),
    ]).then(pintar, pintar);
    return () => {
      ativo = false;
    };
  }, [capa, dados, fotoPronta, ajuste, fonteTitulo, fonteArroba]);

  function editarTexto(valor: string) {
    setTexto(valor);
    const linhas = valor
      .split("\n")
      .map((l) => l.trim().toLocaleUpperCase("pt-BR"))
      .filter(Boolean);
    setCapa((c) => {
      if (!c) return c;
      const antes = c.linhas[c.destaque];
      const mesma = antes ? linhas.indexOf(antes) : -1;
      return {
        ...c,
        linhas,
        destaque:
          mesma >= 0
            ? mesma
            : Math.min(c.destaque, Math.max(0, linhas.length - 1)),
      };
    });
  }

  async function usar() {
    const c = canvas.current;
    if (!c || !capa) return;
    setSalvando(true);
    try {
      let blob: Blob | null = null;
      for (const q of [0.92, 0.85, 0.75]) {
        blob = await new Promise<Blob | null>((r) =>
          c.toBlob(r, "image/jpeg", q),
        );
        if (blob && blob.size <= MAX_THUMB) break;
      }
      if (!blob || blob.size > MAX_THUMB)
        throw new Error("Não consegui gerar a imagem abaixo de 2 MB.");
      if (capa.foto) {
        guardarRecente(capa.foto);
        // Marca a foto como usada no mês (o X vermelho). Se falhar, a thumb segue normal.
        await fetch("/api/fotos/usadas", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ foto: capa.foto }),
        }).catch(() => {});
      }
      props.onUsar(new File([blob], "thumb.jpg", { type: "image/jpeg" }));
    } catch (e) {
      setAviso((e as Error).message);
      setSalvando(false);
    }
  }

  const campo =
    "w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-navy outline-none focus:border-navy";

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Gerar thumb"
      className="fixed inset-0 z-50 overflow-y-auto bg-navy/45 backdrop-blur-[2px]"
    >
      {/* min-h-full + items-center: centraliza quando cabe e rola quando não cabe (sem cortar o topo). */}
      <div
        className="flex min-h-full items-center justify-center p-4"
        onMouseDown={(e) =>
          e.target === e.currentTarget && !salvando && props.onFechar()
        }
      >
        <div className="w-full max-w-[1100px] rounded-2xl bg-background p-5 shadow-2xl md:p-7">
          <div className="mb-4 flex items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-brand">
                Thumb da live
              </p>
              <h2 className="mt-1 font-serif text-2xl font-extrabold text-navy">
                Gerar com foto da Ana
              </h2>
            </div>
            <button
              onClick={props.onFechar}
              disabled={salvando}
              className="text-sm text-muted underline-offset-4 hover:text-navy hover:underline"
            >
              Fechar
            </button>
          </div>

          <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0">
              <canvas
                ref={canvas}
                width={LARGURA}
                height={ALTURA}
                className="block aspect-video w-full rounded-lg bg-navy"
                aria-label="Prévia da thumb"
              />
              {(aviso || erroFotos) && (
                <p className="mt-3 text-[13px] text-amber-800">
                  {aviso || erroFotos}
                </p>
              )}

              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  onClick={usar}
                  disabled={!pronta || salvando}
                  className="rounded-full bg-brand px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[color-mix(in_oklch,var(--red)_85%,black)] disabled:cursor-default disabled:bg-line disabled:text-muted"
                >
                  {salvando ? "Preparando…" : "Usar esta thumb"}
                </button>
                <button
                  onClick={() => {
                    // Só troca a foto: linhas, vermelho e título editados ficam como estão.
                    if (!fotos) return;
                    setVariacao(variacao + 1);
                    trocarFoto(sugerir(titulo, fotos, variacao + 1)?.arquivo ?? null);
                  }}
                  disabled={!fotos?.length || salvando}
                  className="rounded-full border border-navy/30 px-5 py-2.5 text-sm font-semibold text-navy transition hover:border-navy disabled:opacity-40"
                >
                  Outra foto
                </button>
              </div>

              <p className="mt-6 mb-2 text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
                Fotos da Ana {fotos ? `(${fotos.length})` : "…"}
                {Object.keys(usadas).length > 0 && (
                  <span className="ml-2 font-normal normal-case tracking-normal">
                    · <span className="font-bold text-brand">✕</span> já usada neste mês ({Object.keys(usadas).length}). Os X somem no dia 1º.
                  </span>
                )}
              </p>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(76px,1fr))] gap-2">
                {fotos?.map((f) => (
                  <button
                    key={f.arquivo}
                    title={usadas[f.arquivo] ? `${f.arquivo} · usada em ${dataCurta(usadas[f.arquivo])}` : f.arquivo}
                    aria-label={usadas[f.arquivo] ? `${f.arquivo} (já usada neste mês)` : f.arquivo}
                    disabled={!capa || salvando}
                    onClick={() => trocarFoto(f.arquivo)}
                    className={`relative aspect-square overflow-hidden rounded-md border-2 transition ${
                      capa?.foto === f.arquivo
                        ? "border-brand"
                        : "border-transparent hover:border-navy/40"
                    }`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={urlFoto(f.arquivo, true)}
                      alt=""
                      loading="lazy"
                      className={`size-full object-cover ${usadas[f.arquivo] ? "opacity-70" : ""}`}
                    />
                    {usadas[f.arquivo] && (
                      <svg viewBox="0 0 100 100" aria-hidden className="pointer-events-none absolute inset-0 size-full">
                        <path d="M18 18 L82 82 M82 18 L18 82" stroke="#c8102e" strokeWidth="11" strokeLinecap="round" />
                      </svg>
                    )}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-4 text-sm">
              <label className="flex flex-col gap-1.5 font-medium text-navy">
                Título
                <textarea
                  rows={3}
                  value={titulo}
                  disabled={salvando}
                  onChange={(e) => setTitulo(e.target.value)}
                  className={campo}
                />
                <button
                  onClick={() => fotos && gerar(fotos, 0)}
                  disabled={!titulo.trim() || !fotos || salvando}
                  className="self-start text-[13px] text-navy underline underline-offset-4 disabled:text-muted disabled:no-underline"
                >
                  Refazer com este título
                </button>
              </label>

              {capa && (
                <>
                  <label className="flex flex-col gap-1.5 font-medium text-navy">
                    Linhas (uma por linha)
                    <textarea
                      rows={Math.max(4, capa.linhas.length)}
                      value={texto}
                      disabled={salvando}
                      onChange={(e) => editarTexto(e.target.value)}
                      className={`${campo} font-mono text-[13px] uppercase`}
                    />
                  </label>
                  <label className="flex flex-col gap-1.5 font-medium text-navy">
                    Linha em vermelho
                    <select
                      value={capa.destaque}
                      disabled={salvando}
                      onChange={(e) => {
                        const d = Number(e.target.value);
                        setCapa((c) => c && { ...c, destaque: d });
                      }}
                      className={campo}
                    >
                      {capa.linhas.map((l, i) => (
                        <option key={i} value={i}>
                          {l}
                        </option>
                      ))}
                    </select>
                  </label>
                  {(
                    [
                      ["zoom", "Zoom da foto", 1, 2, 0.01],
                      ["deslocX", "Foto para os lados", -400, 400, 1],
                      ["deslocY", "Foto para cima e baixo", -400, 400, 1],
                    ] as const
                  ).map(([chave, rotulo, min, max, passo]) => (
                    <label
                      key={chave}
                      className="flex flex-col gap-1.5 font-medium text-navy"
                    >
                      {rotulo}
                      <input
                        type="range"
                        min={min}
                        max={max}
                        step={passo}
                        value={ajuste[chave]}
                        disabled={salvando || !capa.foto}
                        onChange={(e) =>
                          setAjuste((a) => ({
                            ...a,
                            [chave]: Number(e.target.value),
                          }))
                        }
                        className="accent-brand"
                      />
                    </label>
                  ))}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
