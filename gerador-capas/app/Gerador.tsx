"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ALTURA, LARGURA, desenharCapa } from "@/lib/desenho";
import type { Ajuste } from "@/lib/enquadro";
import type { Foto, Sugestao } from "@/lib/tipos";

const SEM_AJUSTE: Ajuste = { zoom: 1, deslocX: 0, deslocY: 0 };
const urlFoto = (nome: string) => `/api/fotos/${encodeURIComponent(nome)}`;
const CHAVE_RECENTES = "automato-recentes";

/** Fotos das últimas capas baixadas, da mais recente para a mais antiga. */
function lerRecentes(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(CHAVE_RECENTES) ?? "[]");
    return Array.isArray(v) ? v : [];
  } catch {
    return [];
  }
}

function guardarRecente(foto: string) {
  try {
    const lista = [foto, ...lerRecentes().filter((f) => f !== foto)].slice(0, 12);
    localStorage.setItem(CHAVE_RECENTES, JSON.stringify(lista));
  } catch {
    // Sem armazenamento no navegador, o app só não lembra das fotos usadas.
  }
}

export default function Gerador({ fonteTitulo, fonteArroba }: { fonteTitulo: string; fonteArroba: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [titulo, setTitulo] = useState("");
  const [arroba, setArroba] = useState("@souteacherana");
  const [fotos, setFotos] = useState<Foto[]>([]);
  const [capa, setCapa] = useState<Sugestao | null>(null);
  const [texto, setTexto] = useState("");
  const [imagem, setImagem] = useState<{ nome: string; img: HTMLImageElement | null } | null>(null);
  const [ajuste, setAjuste] = useState(SEM_AJUSTE);
  const [variacao, setVariacao] = useState(0);
  const [ocupado, setOcupado] = useState(false);
  const [mensagem, setMensagem] = useState("");

  const carregarFotos = useCallback(async () => {
    const r = await fetch("/api/fotos");
    if (r.ok) setFotos(await r.json());
    else setMensagem("Não consegui ler a pasta de fotos.");
  }, []);

  useEffect(() => {
    carregarFotos();
  }, [carregarFotos]);

  useEffect(() => {
    if (!capa?.foto) return;
    let ativo = true;
    const nome = capa.foto;
    const img = new Image();
    img.onload = () => ativo && setImagem({ nome, img });
    img.onerror = () => {
      if (!ativo) return;
      // Marca a falha para a prévia seguir (sem foto) acompanhando o texto e os ajustes.
      setImagem({ nome, img: null });
      setMensagem("Não consegui abrir essa foto. Escolha outra na biblioteca.");
    };
    img.src = urlFoto(nome);
    return () => {
      ativo = false;
    };
  }, [capa?.foto]);

  const dados = fotos.find((f) => f.arquivo === capa?.foto);
  // Foto marcada no fotos.json: vale a tag. Foto sem tag: vale o rosto que a IA apontou (se houver).
  const marcada = Boolean(dados && dados.tons.length > 0);
  // Enquanto a foto nova carrega, a prévia continua com a anterior (sem piscar com o enquadramento errado).
  const fotoPronta = capa?.foto ? (imagem?.nome === capa.foto ? imagem.img : undefined) : null;

  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || fotoPronta === undefined) return;
    let ativo = true;
    const pintar = () =>
      ativo &&
      desenharCapa(ctx, {
        linhas: capa?.linhas ?? [],
        destaque: capa?.destaque ?? 0,
        foto: fotoPronta,
        focoX: (marcada ? dados?.focoX : capa?.focoX) ?? dados?.focoX ?? 0.5,
        focoY: (marcada ? dados?.focoY : capa?.focoY) ?? dados?.focoY ?? 0.28,
        rostoAltura: dados?.rostoAltura,
        ...ajuste,
        arroba,
        fonteTitulo,
        fonteArroba,
      });
    // O canvas só usa a fonte certa depois que ela termina de carregar.
    const amostra = [...(capa?.linhas ?? []), arroba].join(" ");
    Promise.all([
      document.fonts.load(`700 100px ${fonteTitulo}`, amostra),
      document.fonts.load(`900 100px ${fonteTitulo}`, amostra),
      document.fonts.load(`400 28px ${fonteArroba}`, amostra),
    ]).then(pintar, pintar);
    return () => {
      ativo = false;
    };
  }, [capa, dados, marcada, fotoPronta, ajuste, arroba, fonteTitulo, fonteArroba]);

  async function gerar(novaVariacao: number) {
    setOcupado(true);
    setMensagem("");
    try {
      const r = await fetch("/api/gerar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ titulo, variacao: novaVariacao, fotoAtual: capa?.foto, recentes: lerRecentes() }),
      });
      const dados = await r.json();
      if (!r.ok) throw new Error(dados.erro);
      setCapa(dados);
      setTexto(dados.linhas.join("\n"));
      setVariacao(novaVariacao);
      setAjuste(SEM_AJUSTE);
      setMensagem(dados.aviso ?? "");
    } catch (erro) {
      setMensagem(erro instanceof Error && erro.message ? erro.message : "Não consegui gerar a capa.");
    } finally {
      setOcupado(false);
    }
  }

  function editarTexto(valor: string) {
    setTexto(valor);
    const linhas = valor.split("\n").map((l) => l.trim().toLocaleUpperCase("pt-BR")).filter(Boolean);
    setCapa((c) => {
      if (!c) return c;
      // O vermelho acompanha a linha que já estava em vermelho, mesmo se linhas entram ou saem acima dela.
      const antes = c.linhas[c.destaque];
      const mesma = antes ? linhas.indexOf(antes) : -1;
      const destaque = mesma >= 0 ? mesma : Math.min(c.destaque, Math.max(0, linhas.length - 1));
      return { ...c, linhas, destaque };
    });
  }

  function trocarFoto(f: Foto) {
    setCapa((c) => c && { ...c, foto: f.arquivo, focoX: f.focoX, focoY: f.focoY });
    setAjuste(SEM_AJUSTE);
  }

  async function enviarFotos(lista: FileList | null) {
    if (!lista?.length) return;
    const form = new FormData();
    for (const f of lista) form.append("fotos", f);
    const r = await fetch("/api/fotos", { method: "POST", body: form });
    if (!r.ok) return setMensagem("Não consegui salvar as fotos.");
    const { salvos, recusados } = await r.json();
    setMensagem(
      `${salvos.length} foto(s) adicionada(s).` + (recusados.length ? ` Não entraram: ${recusados.join(", ")}.` : ""),
    );
    await carregarFotos();
  }

  function baixar(tipo: "image/png" | "image/jpeg") {
    canvas.current?.toBlob(
      (blob) => {
        if (!blob) return setMensagem("Não consegui exportar a imagem.");
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        const nome = titulo.normalize("NFD").replace(/\p{M}/gu, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();
        a.download = `capa-${nome.slice(0, 50) || "youtube"}.${tipo === "image/png" ? "png" : "jpg"}`;
        a.click();
        if (capa?.foto) guardarRecente(capa.foto);
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
        setMensagem(
          blob.size > 2 * 1024 * 1024
            ? "O arquivo passou de 2 MB, o limite comum de thumbnail do YouTube. Baixe em JPG."
            : "",
        );
      },
      tipo,
      0.92,
    );
  }

  const pronta = Boolean(capa?.linhas.length && (!capa.foto || (imagem?.nome === capa.foto && imagem.img)));

  return (
    <main>
      <h1>AUTOMATO</h1>
      <p className="sub">Digite o título do vídeo. O texto é quebrado e a foto é escolhida para você.</p>

      <form
        className="topo"
        onSubmit={(e) => {
          e.preventDefault();
          gerar(0);
        }}
      >
        <input
          aria-label="Título do vídeo"
          placeholder="Ex.: As vendas caíram. O que você NÃO deve fazer agora"
          value={titulo}
          maxLength={150}
          onChange={(e) => setTitulo(e.target.value)}
        />
        <button disabled={ocupado || !titulo.trim()}>{ocupado ? "Gerando…" : "Gerar capa"}</button>
      </form>

      {mensagem && <p className="aviso" role="status">{mensagem}</p>}

      <canvas ref={canvas} width={LARGURA} height={ALTURA} aria-label="Prévia da capa" />

      {capa && (
        <>
          <div className="acoes">
            <button onClick={() => baixar("image/jpeg")} disabled={!pronta || ocupado}>Baixar JPG</button>
            <button onClick={() => baixar("image/png")} disabled={!pronta || ocupado}>Baixar PNG</button>
            <button className="secundario" onClick={() => gerar(variacao + 1)} disabled={ocupado || !titulo.trim()}>
              Outra sugestão
            </button>
            <span>{capa.origem === "ia" ? "Sugestão da IA" : "Sugestão por regras (sem IA)"}</span>
          </div>

          <section className="ajustes">
            <label>
              Linhas do título (uma por linha)
              <textarea rows={Math.max(4, capa.linhas.length)} value={texto} disabled={ocupado} onChange={(e) => editarTexto(e.target.value)} />
            </label>
            <label>
              Linha em vermelho
              <select value={capa.destaque} disabled={ocupado} onChange={(e) => { const d = Number(e.target.value); setCapa((c) => c && { ...c, destaque: d }); }}>
                {capa.linhas.map((l, i) => (
                  <option key={i} value={i}>{l}</option>
                ))}
              </select>
              Assinatura
              <input value={arroba} maxLength={40} onChange={(e) => setArroba(e.target.value)} />
            </label>
            <div>
              {(
                [
                  ["zoom", "Zoom da foto", 1, 2, 0.01],
                  ["deslocX", "Foto para os lados", -400, 400, 1],
                  ["deslocY", "Foto para cima e baixo", -400, 400, 1],
                ] as const
              ).map(([chave, rotulo, min, max, passo]) => (
                <label key={chave}>
                  {rotulo}
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={passo}
                    value={ajuste[chave]}
                    disabled={ocupado}
                    onChange={(e) => setAjuste({ ...ajuste, [chave]: Number(e.target.value) })}
                  />
                </label>
              ))}
            </div>
          </section>
        </>
      )}

      <section>
        <h2>Biblioteca de fotos ({fotos.length})</h2>
        <label className="enviar">
          Adicionar fotos
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            onChange={(e) => {
              enviarFotos(e.target.files);
              e.target.value = "";
            }}
          />
        </label>
        <div className="galeria">
          {fotos.map((f) => (
            <button
              key={f.arquivo}
              className={capa?.foto === f.arquivo ? "foto ativa" : "foto"}
              onClick={() => trocarFoto(f)}
              disabled={!capa || ocupado}
              title={f.arquivo}
            >
              <img src={`${urlFoto(f.arquivo)}?mini`} alt={f.arquivo} loading="lazy" />
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}
