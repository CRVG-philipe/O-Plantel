// Painéis de escolha usados por Comparar e Amistoso:
//   PainelEscolherTime     um dos seus planos ou qualquer clube do mundo (por liga ou pelo nome)
//   PainelEscolherJogador  qualquer jogador da base (nome, clube ou apelido) ou do seu elenco
//   BotaoComparar          "Comparar com outro jogador", nos painéis de jogador (abre a página Comparar)
import { useMemo, useState } from "react";
import { D } from "../../logica/dados.js";
import { elencoAtual } from "../../logica/elenco.js";
import { forcaDoTime } from "../../logica/escalacao.js";
import { norm } from "../../logica/formato.js";
import { nomeDoPlano, numeroDoId } from "../../logica/planos.js";
import { forcaRapida } from "../../logica/simulacao/escalar.js";
import { ovrDe } from "../../logica/simulacao/motor.js";
import { buscarParaComparar } from "../../logica/comparar.js";
import { Cabecalho, noComputador } from "../Painel.jsx";
import { Escudo } from "../Imagens.jsx";
import { Avatar, Ovr, Pos } from "../Jogador.jsx";

const forcaTxt = (x) => (x == null ? "—" : x.toFixed(1).replace(".", ","));

export function PainelEscolherTime({ app, titulo = "Escolher time", onEscolher }) {
  const db = app.db;
  // Seus planos: o último aberto primeiro, depois por clube
  const planos = Object.entries(db.plans || {}).filter(([, p]) => p && D.CL[p.club] && !p.carreira)
    .sort(([ia, a], [ib, b]) => (ib === db.last) - (ia === db.last) || D.CL[a.club].n.localeCompare(D.CL[b.club].n) || numeroDoId(ia) - numeroDoId(ib));
  const [aba, setAba] = useState(planos.length ? "planos" : "clubes");
  const ligaInicial = app.plano ? D.CL[app.plano.club].lg : "BRA";
  const [liga, setLiga] = useState(D.LG[ligaInicial] && !D.CL[app.plano?.club]?.criado ? ligaInicial : "BRA");
  const [q, setQ] = useState("");
  const t = norm(q.trim());
  const clubes = useMemo(() => {
    const l = t.length >= 2 ? D.CLUBS.filter((c) => norm(c.n).includes(t)) : D.CLUBS.filter((c) => c.lg === liga);
    return l.sort((a, b) => forcaRapida(b.k) - forcaRapida(a.k)).slice(0, 60);
  }, [t, liga]);
  const escolher = (sel) => { app.fecharPainel(); onEscolher(sel); };

  return (
    <>
      <Cabecalho titulo={titulo} sub="Um dos seus planos ou qualquer clube do mundo" onFechar={app.fecharPainel} />
      <div className="seg" role="group" aria-label="De onde">
        <button id="esc-aba-planos" aria-pressed={aba === "planos"} onClick={() => setAba("planos")}>Meus planos</button>
        <button id="esc-aba-clubes" aria-pressed={aba === "clubes"} onClick={() => setAba("clubes")}>Clubes do mundo</button>
      </div>
      {aba === "planos" ? (
        planos.length ? (
          <div className="pk-lista" id="esc-planos">
            {planos.map(([id, p]) => {
              const c = D.CL[p.club], f = forcaDoTime(p);
              return (
                <button className="opt pk-item" key={id} id={"esc-plano-" + id} onClick={() => escolher({ tipo: "plano", id })}>
                  <Escudo k={p.club} z={34} />
                  <span>{c.n}<small>{nomeDoPlano(id, p)} · {D.LG[c.lg]?.n}</small></span>
                  <b className="num pk-forca" title="Força (média de overall dos titulares)">{forcaTxt(f?.media)}</b>
                </button>
              );
            })}
          </div>
        ) : <p className="empty">Você ainda não tem planos. Escolha um clube do mundo.</p>
      ) : (
        <>
          <div className="pk-filtros">
            <input type="search" id="esc-busca-time" placeholder="Buscar clube pelo nome" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={noComputador()} aria-label="Buscar clube" />
            {t.length < 2 && (
              <select id="esc-liga" value={liga} onChange={(e) => setLiga(e.target.value)} aria-label="Liga">
                {D.LEAGUES.map((L) => <option key={L.k} value={L.k}>{L.n}</option>)}
              </select>
            )}
          </div>
          <div className="pk-lista" id="esc-clubes">
            {clubes.map((c) => (
              <button className="opt pk-item" key={c.k} id={"esc-time-" + c.k} onClick={() => escolher({ tipo: "clube", k: c.k })}>
                <Escudo k={c.k} z={34} />
                <span>{c.n}<small>{D.LG[c.lg]?.n} · elenco atual</small></span>
                <b className="num pk-forca" title="Força (média dos 11 maiores overalls)">{forcaTxt(forcaRapida(c.k))}</b>
              </button>
            ))}
            {!clubes.length && <p className="empty">Nenhum clube com esse nome.</p>}
          </div>
        </>
      )}
    </>
  );
}

export function PainelEscolherJogador({ app, onEscolher, ja = [] }) {
  const [q, setQ] = useState("");
  const extras = app.plano?.custom || [];
  const jaTem = new Set(ja);
  const achados = useMemo(() => buscarParaComparar(q, extras).filter((p) => !jaTem.has(p.id)), [q]); // eslint-disable-line
  // Sem busca: o elenco do plano aberto, do maior overall para o menor
  const sugestoes = useMemo(() => (app.plano ? elencoAtual(app.plano).filter((p) => p && !jaTem.has(p.id)).sort((a, b) => ovrDe(b) - ovrDe(a)).slice(0, 30) : []), [app.plano]); // eslint-disable-line
  const lista = q.trim().length >= 2 ? achados : sugestoes;
  const escolher = (p) => { app.fecharPainel(); onEscolher(p.id); };
  return (
    <>
      <Cabecalho titulo="Escolher jogador" sub="Qualquer jogador da base: nome, clube ou apelido" onFechar={app.fecharPainel} />
      <input type="search" className="pk-busca" id="esc-busca-jog" placeholder="Ex.: Vini Jr., Haaland, Arrascaeta" value={q} onChange={(e) => setQ(e.target.value)} autoFocus={noComputador()} aria-label="Buscar jogador" />
      {q.trim().length < 2 && sugestoes.length > 0 && <span className="field-tit">Do seu elenco</span>}
      <div className="pk-lista" id="esc-jogadores">
        {lista.map((p) => (
          <button className="opt pk-item" key={p.id} id={"esc-jog-" + p.id} onClick={() => escolher(p)}>
            <Avatar p={p} z={36} />
            <span>{p.n}<small><Pos pos={p.pos} /> {D.CL[p.club]?.n || "Criado por você"}{p.a ? ` · ${p.a} anos` : ""}</small></span>
            <Ovr p={p} />
          </button>
        ))}
        {q.trim().length >= 2 && !lista.length && <p className="empty">Ninguém encontrado.</p>}
        {q.trim().length < 2 && !sugestoes.length && <p className="empty">Digite pelo menos 2 letras.</p>}
      </div>
    </>
  );
}

// Botão dos painéis de jogador: abre a página Comparar com este jogador no 1º lugar
export function BotaoComparar({ app, p }) {
  if (!p || p.avulso) return null;
  return (
    <button className="btn btn-comparar" id="comparar-jogador" onClick={() => { app.fecharPainel(); app.abrirComparar({ modo: "jogadores", jogadores: [p.id] }); }}>
      <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 4v16M16 4v16M4 8h8M12 16h8" /></svg>
      Comparar com outro jogador
    </button>
  );
}
