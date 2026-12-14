// Antes de entrar num plano: tela inicial e escolha em etapas.
//   inicio  → título, os três cartões do menu (Escolher clube, Criar time do zero, Lista de jogadores),
//             números da base, "Seus planos" e "Meus times"
//   pais    → grade de países (tocar avança)
//   divisao → só se o país tiver mais de uma liga (hoje, só o Brasil)
//   clube   → escudo grande, vizinhos, valor e jogadores, "Planejar 2027"/"Planejar 27/28"
// Todas têm fundo colorido com linhas de campo sutis; o conteúdo fica num bloco de até 480px.
import { useRef, useState } from "react";
import { D } from "../logica/dados.js";
import { CONTINENTES, PAISES } from "../logica/constantes.js";
import { corDeFundo, norm } from "../logica/formato.js";
import { dinheiro, calcularDinheiro } from "../logica/dinheiro.js";
import { elencoAtual, saidas } from "../logica/elenco.js";
import { nomeDoPlano, numeroDoId, planosDoClube } from "../logica/planos.js";
import { forcaRapida } from "../logica/simulacao/escalar.js";
import { Escudo, LogoLiga } from "./Imagens.jsx";
import SeletorMoeda from "./SeletorMoeda.jsx";
import Rodape from "./Rodape.jsx";

export const COR_INICIO = "#0f3d2b";   // verde-escuro da tela inicial
const COR_PAISES = "#1f2a24";          // fundo da grade de países

export default function EscolhaClube({ app }) {
  const { tela, pais, clubes, indice } = app;
  const temDivisao = PAISES[pais].ligas.length > 1;
  // "X de Y": no país ainda não sabemos o país, então contamos o caminho mais longo (3)
  const passo = { pais: [1, 3], divisao: [2, 3], clube: [temDivisao ? 3 : 2, temDivisao ? 3 : 2] }[tela];
  const cor = { inicio: COR_INICIO, pais: COR_PAISES, divisao: PAISES[pais].cor, clube: corDeFundo(clubes[indice]) }[tela];

  return (
    <Moldura cor={cor} app={app} passo={passo}>
      {tela === "inicio" && <TelaInicio app={app} cor={cor} />}
      {tela === "pais" && <EtapaPais app={app} />}
      {tela === "divisao" && <EtapaDivisao app={app} />}
      {tela === "clube" && <EtapaClube app={app} cor={cor} />}
    </Moldura>
  );
}

// Linhas de campo no fundo (branco a 8%): borda, meio, círculo central e as duas áreas
function LinhasDeCampo() {
  return (
    <svg className="campo" viewBox="0 0 300 520" preserveAspectRatio="none" aria-hidden="true">
      <g fill="none" stroke="rgba(255,255,255,.08)" strokeWidth="1.5" vectorEffect="non-scaling-stroke">
        <rect x="16" y="16" width="268" height="488" rx="4" />
        <line x1="16" y1="260" x2="284" y2="260" />
        <circle cx="150" cy="260" r="46" />
        <rect x="80" y="16" width="140" height="72" />
        <rect x="80" y="432" width="140" height="72" />
      </g>
    </svg>
  );
}

// Fundo colorido + topo (logo e moeda) + linha "voltar · X de Y" (nas etapas) + rodapé
export function Moldura({ cor, app, passo, cotacao, children }) {
  return (
    <div className="esc" style={{ backgroundColor: cor }}>
      <LinhasDeCampo />
      <div className="esc-wrap">
        <div className="esc-top">
          <span className="esc-logo"><i></i>Plantel</span>
          <span className="esc-top-dir">
            {app && app.tela !== "inicio" && (
              <button className="esc-menu" id="menu" aria-label="Voltar ao menu" onClick={app.irMenu}>
                <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 11 12 4l9 7M5 10v9h5v-5h4v5h5v-9" /></svg>
                Menu
              </button>
            )}
            {app && <SeletorMoeda app={app} corAtiva={cor} />}
          </span>
        </div>
        {passo && (
          <div className="esc-passo">
            <button className="esc-round esc-voltar" aria-label="Voltar" onClick={app.voltar}>←</button>
            <span>{passo[0]} de {passo[1]}</span>
          </div>
        )}
        <main className="esc-corpo">{children}</main>
        <Rodape cotacao={app ? app.cotacao : cotacao} />
      </div>
    </div>
  );
}

// Deslizar o dedo para os lados: chama fn(1) (próximo) ou fn(-1) (anterior)
function useDeslizar(fn) {
  const x0 = useRef(null);
  return {
    onTouchStart: (e) => { x0.current = e.touches[0].clientX; },
    onTouchEnd: (e) => {
      if (x0.current === null) return;
      const dx = e.changedTouches[0].clientX - x0.current;
      x0.current = null;
      if (Math.abs(dx) > 40) fn(dx < 0 ? 1 : -1);
    },
  };
}

// ---------- Tela inicial ----------
function TelaInicio({ app, cor }) {
  const { db } = app;
  const comValor = D.ALL.filter((p) => p.v > 0 && !p.vEst).length; // só valores reais (sem os estimados)
  // Planos salvos de clubes reais (os times criados ficam em "Meus times"): o último aberto primeiro, depois em ordem
  // alfabética e, no mesmo clube, Plano 1, Plano 2... ([id, plano]; ver logica/planos.js)
  const planos = Object.entries(db.plans).filter(([, p]) => p && D.CL[p.club] && !D.CL[p.club].criado && !p.carreira)
    .sort(([ia, a], [ib, b]) => (ib === db.last) - (ia === db.last) || D.CL[a.club].n.localeCompare(D.CL[b.club].n) || numeroDoId(ia) - numeroDoId(ib));
  const nDoClube = (k) => planos.filter(([, p]) => p.club === k).length;
  return (
    <>
      <h1 className="ini-titulo">Monte o elenco<br />do seu time<br />para 2027</h1>
      <p className="ini-frase">Venda, contrate, escale e veja onde o elenco ainda tem buracos.</p>
      <div className="ini-menu" role="group" aria-label="Menu">
        <button className="esc-card ini-opcao" onClick={app.planejarClube}>
          <span className="ini-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3 4 6v6c0 4.5 3.4 8 8 9 4.6-1 8-4.5 8-9V6z" /></svg>
          </span>
          <b>Escolher clube</b><span>Planeje um dos {D.CLUBS.length.toLocaleString("pt-BR")} clubes</span>
        </button>
        <button className="esc-card ini-opcao" onClick={() => app.abrirPainel("time")}>
          <span className="ini-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
          </span>
          <b>Criar time do zero</b><span>Nome, cores, escudo e liga</span>
        </button>
        <button className="esc-card ini-opcao" onClick={app.abrirLista}>
          <span className="ini-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" /></svg>
          </span>
          <b>Lista de jogadores</b><span>Busque e filtre todos</span>
        </button>
        <button className="esc-card ini-opcao" id="ini-comparar" onClick={() => app.abrirComparar()}>
          <span className="ini-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 4v16M16 4v16M4 8h8M12 16h8" /></svg>
          </span>
          <b>Comparar</b><span>Times, planos e jogadores</span>
        </button>
        <button className="esc-card ini-opcao" id="ini-amistoso" onClick={() => app.abrirAmistoso()}>
          <span className="ini-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7.5l4 2.9-1.5 4.6h-5L8 10.4z" /></svg>
          </span>
          <b>Amistoso</b><span>Qualquer time do mundo, ao vivo</span>
        </button>
        <button className="esc-card ini-opcao ini-carreira" id="ini-carreira" onClick={() => app.abrirPainel("novaCarreira", {})}>
          <span className="ini-ic" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0z" /><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" /></svg>
          </span>
          <b>Modo carreira</b><span>Temporada após temporada</span>
        </button>
      </div>
      <div className="ini-numeros">
        <div className="esc-card"><b>{D.CLUBS.length}</b><span>clubes em {D.LEAGUES.length} ligas</span></div>
        <div className="esc-card"><b>{comValor.toLocaleString("pt-BR")}</b><span>jogadores com valor</span></div>
      </div>
      {planos.length > 0 && (
        <>
          <p className="ini-rotulo">Seus planos</p>
          <div className="ini-planos">
            {planos.map(([id, p]) => {
              const c = D.CL[p.club], comNome = nDoClube(p.club) > 1 || !!p.nome;
              return (
                // Cartão (abre o plano) e, ao lado, a lixeira (pede confirmação antes de excluir)
                <div key={id} className="ini-plano-linha">
                  <button className="esc-card ini-plano" id={"plano-" + id} onClick={() => app.abrirPlano(id)}>
                    <span className="ini-badge"><Escudo k={p.club} z={28} /></span>
                    <span className="ini-plano-txt">
                      <b>{c.n} {D.LG[c.lg].plan}{comNome && <span className="ini-plano-nome"> · {nomeDoPlano(id, p)}</span>}</b>
                      <span>+{p.ins.length} chegam · −{saidas(p).length} saem · <span className="sem-quebra">caixa {dinheiro(calcularDinheiro(p).caixa)}</span></span>
                    </span>
                    <span aria-hidden="true">›</span>
                  </button>
                  <button className="esc-round ini-excluir" aria-label={`Excluir ${comNome ? nomeDoPlano(id, p) : "plano"} do ${c.n}`} title="Excluir plano"
                    onClick={() => app.abrirPainel("excluirPlano", { k: id })}>
                    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                    </svg>
                  </button>
                </div>
              );
            })}
          </div>
        </>
      )}
      <MinhasCarreiras app={app} />
      <MeusTimes app={app} />
    </>
  );
}

// "Minhas carreiras": clube atual, técnico, temporada e ano, títulos; tocar continua a carreira
function MinhasCarreiras({ app }) {
  const lista = Object.values(app.carreiras || {}).filter((c) => D.CL[c.club] && app.db.plans[c.id]).sort((a, b) => b.criadaEm - a.criadaEm);
  if (!lista.length) return null;
  return (
    <>
      <p className="ini-rotulo">Minhas carreiras</p>
      <div className="ini-planos" id="minhas-carreiras">
        {lista.map((car) => {
          const c = D.CL[car.club], a = 2026 + car.temporada;
          return (
            <div key={car.id} className="ini-plano-linha">
              <button className="esc-card ini-plano" id={"carreira-" + car.id} onClick={() => app.abrirCarreira(car.id)}>
                <span className="ini-badge"><Escudo k={car.club} z={28} /></span>
                <span className="ini-plano-txt">
                  <b>{c.n} <span className="ini-plano-nome">· {car.tecnico}</span></b>
                  <span>Temporada {car.temporada} ({a}) · {car.trofeus.length ? `🏆 ${car.trofeus.length}` : "sem títulos"} · confiança {car.confianca}%</span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
              <button className="esc-round ini-excluir" aria-label={`Excluir a carreira no ${c.n}`} title="Excluir carreira" onClick={() => app.abrirPainel("excluirCarreira", { id: car.id })}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

// "Meus times": os times criados do zero, com escudo, liga, nº de jogadores e overall médio do elenco planejado.
// Tocar abre o plano; o lápis edita; a lixeira pede confirmação antes de excluir (time e plano).
function MeusTimes({ app }) {
  const ks = Object.keys(app.times).filter((k) => D.CL[k]).sort((a, b) => D.CL[a].n.localeCompare(D.CL[b].n));
  if (!ks.length) return null;
  return (
    <>
      <p className="ini-rotulo">Meus times</p>
      <div className="ini-planos" id="meus-times">
        {ks.map((k) => {
          const c = D.CL[k], p = app.db.plans[k];
          const sq = p ? elencoAtual(p).filter(Boolean) : [];
          const ovrs = sq.map((x) => x.ovr).filter((o) => o != null);
          const media = ovrs.length ? (ovrs.reduce((s, o) => s + o, 0) / ovrs.length).toFixed(1).replace(".", ",") : "–";
          return (
            <div key={k} className="ini-plano-linha">
              <button className="esc-card ini-plano" onClick={() => app.abrirClube(k)}>
                <span className="ini-badge"><Escudo k={k} z={30} /></span>
                <span className="ini-plano-txt">
                  <b>{c.n}</b>
                  <span>{D.LG[c.lg].n} · {sq.length} jogadores · <span className="sem-quebra">overall médio {media}</span></span>
                </span>
                <span aria-hidden="true">›</span>
              </button>
              <button className="esc-round ini-excluir" aria-label={`Editar ${c.n}`} title="Editar time" onClick={() => app.abrirPainel("time", { k })}>
                <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16zM14 6l4 4" /></svg>
              </button>
              <button className="esc-round ini-excluir" aria-label={`Excluir ${c.n}`} title="Excluir time" onClick={() => app.abrirPainel("excluirTime", { k })}>
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
                </svg>
              </button>
            </div>
          );
        })}
      </div>
    </>
  );
}

// ---------- Etapa: país (grade de cartões) ----------
// Ligas do país em ordem de divisão (1ª, 2ª)
const ligasEmOrdem = (P) => [...P.ligas].sort((a, b) => D.LG[a].div - D.LG[b].div);
// "Brasileirão Série A · Brasileirão Série B" fica "Série A · Série B" no cartão
const ligasDoPais = (P) => ligasEmOrdem(P).map((k) => (P.ligas.length > 1 ? D.LG[k].n.replace(/^Brasileirão /, "") : D.LG[k].n)).join(" · ");

// Grade de países agrupada por continente, com busca por país ou liga no topo
function EtapaPais({ app }) {
  const [busca, setBusca] = useState("");
  const q = norm(busca.trim());
  const visiveis = PAISES.map((P, i) => ({ P, i }))
    .filter(({ P }) => !q || norm(P.n).includes(q) || P.ligas.some((k) => norm(D.LG[k].n).includes(q)));
  return (
    <>
      <h1 className="esc-titulo">Escolha o país</h1>
      <label className="esc-busca">
        <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
        <input type="search" placeholder="Buscar país ou liga" aria-label="Buscar país" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </label>
      {CONTINENTES.map((ct) => {
        const doContinente = visiveis.filter(({ P }) => P.continente === ct);
        if (!doContinente.length) return null;
        return (
          <section key={ct} className="esc-grupo" aria-label={ct}>
            <h2 className="esc-continente">{ct}</h2>
            <div className="esc-paises">
              {doContinente.map(({ P, i }) => (
                <button key={P.sigla} className="esc-pais" onClick={() => app.escolherPais(i)}>
                  <span className="esc-flag" style={{ backgroundColor: P.cor }}><img src={`img/flags/${P.bandeira}`} alt="" loading="lazy" /></span>
                  <span className="esc-pais-nome">{P.n}</span>
                  <span className="esc-pais-ligas">{ligasDoPais(P)}</span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
      {!visiveis.length && <p className="esc-rotulo">Nenhum país ou liga encontrado.</p>}
    </>
  );
}

// ---------- Etapa: divisão ----------
function EtapaDivisao({ app }) {
  const P = PAISES[app.pais];
  return (
    <>
      <p className="esc-rotulo">{P.n} · escolha a divisão</p>
      <div className="esc-divisoes">
        {ligasEmOrdem(P).map((k) => (
          <button key={k} className="esc-divisao" onClick={() => app.escolherDivisao(k)}>
            <LogoLiga k={k} />
            <span><b>{D.LG[k].n}</b><small>{D.CLUBS.filter((c) => c.lg === k).length} clubes</small></span>
            <span aria-hidden="true">›</span>
          </button>
        ))}
      </div>
    </>
  );
}

// ---------- Etapa: clube ----------
function EtapaClube({ app, cor }) {
  const { clubes, indice, db } = app;
  const n = clubes.length;
  const c = clubes[indice], anterior = clubes[(indice - 1 + n) % n], proximo = clubes[(indice + 1) % n];
  const L = D.LG[c.lg];
  const valorTotal = D.ALL.reduce((s, p) => s + (p.club === c.k ? p.v : 0), 0); // com os valores estimados
  const forca = forcaRapida(c.k), posForca = 1 + clubes.filter((x) => forcaRapida(x.k) > forca).length;
  const nPlanos = planosDoClube(db, c.k).length; // quantos planos deste clube já existem
  const deslizar = useDeslizar(app.passo);
  // Animação da troca: lembra o clube anterior e para que lado foi (1 = próximo, -1 = anterior, 0 = acabou de abrir).
  // O escudo novo entra por esse lado, o antigo sai pelo outro, e o texto vem logo atrás.
  const mov = useRef({ i: indice, dir: 0, antes: null });
  if (mov.current.i !== indice) {
    const d = (indice - mov.current.i + n) % n;
    mov.current = { i: indice, dir: d === n - 1 ? -1 : 1, antes: clubes[mov.current.i] };
  }
  const { dir, antes } = mov.current;
  return (
    <div className="esc-etapa-clube" style={{ "--dir": dir, "--dy": dir ? "0px" : "10px" }}>
      <p className="esc-rotulo">{L.n}</p>
      <div className="esc-clubes" {...deslizar}>
        <span className="esc-vizinho" aria-hidden="true"><span key={anterior.k}><Escudo k={anterior.k} z={30} /></span></span>
        {/* key: a cada clube o círculo é desenhado de novo, e as animações recomeçam */}
        <div className="esc-escudo" key={c.k}>
          {antes && <span className="esc-escudo-sai" aria-hidden="true"><Escudo k={antes.k} z={92} /></span>}
          <span className="esc-escudo-entra"><Escudo k={c.k} z={92} /></span>
        </div>
        <span className="esc-vizinho" aria-hidden="true"><span key={proximo.k}><Escudo k={proximo.k} z={30} /></span></span>
      </div>
      <div className="esc-info" key={c.k}>
        <h1 className="esc-nome">{c.n}</h1>
        <p className="esc-sub">Técnico: {c.coach || "–"}</p>
        <div className="esc-cartoes">
          <div className="esc-cartao"><b>{dinheiro(valorTotal)}</b><span>valor do elenco</span></div>
          <div className="esc-cartao"><b>{c.p.length}</b><span>jogadores</span></div>
          {/* Força média: a média dos 11 maiores overalls do elenco (a mesma "força rápida" do simulador) e a posição na liga */}
          <div className="esc-cartao" id="esc-forca" title="Média dos 11 maiores overalls do elenco">
            <b>{forca.toFixed(1).replace(".", ",")}</b><span>força média</span><small title={`${posForca}º de ${clubes.length} na liga`}>{posForca}º na liga</small>
          </div>
        </div>
      </div>
      <div className="esc-acao esc-acoes">
        <button className="esc-round" aria-label="Clube anterior" onClick={() => app.passo(-1)}>‹</button>
        <button className="esc-cta" style={{ color: cor }} onClick={() => app.abrirClube(c.k)}>
          {nPlanos ? "Continuar meu plano" : "Planejar " + L.plan}
        </button>
        <button className="esc-round" aria-label="Próximo clube" onClick={() => app.passo(1)}>›</button>
      </div>
      {nPlanos > 0 && (
        <button className="esc-novo-plano" id="novo-plano-clube" onClick={() => app.novoPlanoDoClube(false, c.k)}>
          + Novo plano do {c.n}{nPlanos > 1 ? ` (você tem ${nPlanos})` : ""}
        </button>
      )}
    </div>
  );
}
