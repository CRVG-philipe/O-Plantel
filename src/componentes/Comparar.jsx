// Página "Comparar" (botões no Resumo, no menu do clube, na tela inicial e "Comparar com outro jogador" nos painéis
// de jogador). Duas abas:
//   Times e planos  dois lados lado a lado: um plano seu contra outro plano, contra o elenco atual do clube ("antes e
//                   depois") ou contra qualquer clube do mundo. Força, elenco, setores, profundidade, titulares,
//                   destaques e a chance de cada resultado num jogo entre os dois (com atalho para o amistoso).
//   Jogadores       até 3 jogadores: radar dos atributos sobrepostos, barras de cada atributo e os números
//                   (overall, idade, valor, jogos, gols, assistências, nota, gols por jogo...). O melhor de cada linha
//                   fica destacado.
// Lógica em logica/comparar.js. Os lados e os jogadores escolhidos ficam no estado "pagina" do Plantel.
import { useMemo } from "react";
import { D } from "../logica/dados.js";
import { dinheiro } from "../logica/dinheiro.js";
import { short } from "../logica/formato.js";
import { GRUPOS_SETOR, linhasJogadores, rotuloCurto, montarLado, numerosDoLado, previsaoDoJogo, titularesPorSetor } from "../logica/comparar.js";
import { ctrTxt } from "../logica/formato.js";
import { NOMES_ATRIBUTOS } from "./paineis/comum.jsx";
import { Escudo, Foto } from "./Imagens.jsx";
import { Avatar, Bandeiras, Ovr, Pos } from "./Jogador.jsx";
import { coresDoJogo } from "./PartidaAoVivo.jsx";
import Pagina, { IconeComparar } from "./Pagina.jsx";

const um = (x) => (x == null ? "—" : x.toFixed(1).replace(".", ","));
const CORES_JOGADORES = ["#2f7ff0", "#f2994a", "#20b07a"];

export default function Comparar({ app, pagina }) {
  const modo = pagina.modo || "times";
  return (
    <Pagina id="comparar" app={app} titulo="Comparar" icone={<IconeComparar />} sub={modo === "times" ? "Planos e times lado a lado" : "Jogadores lado a lado"}
      abas={[["times", "Times e planos"], ["jogadores", "Jogadores"]]} aba={modo} onAba={(m) => app.mudarPagina((p) => ({ ...p, modo: m }))}>
      {modo === "times" ? <CompararTimes app={app} pagina={pagina} /> : <CompararJogadores app={app} pagina={pagina} />}
    </Pagina>
  );
}

// ---------- Times e planos ----------
function CartaoLado({ L, lado, cor, app }) {
  const trocar = () => app.abrirPainel("escolherTime", { titulo: lado === "A" ? "Primeiro time" : "Segundo time", onEscolher: (sel) => app.mudarPagina((p) => ({ ...p, [lado]: sel })) });
  if (!L) return (
    <button className="cmp-lado cmp-vazio" id={"cmp-escolher-" + lado.toLowerCase()} onClick={trocar}>
      <span className="cmp-mais" aria-hidden="true">+</span>
      <b>Escolher time</b>
      <small>um plano seu ou qualquer clube</small>
    </button>
  );
  return (
    <div className="cmp-lado" style={{ "--cor": cor }} id={"cmp-lado-" + lado.toLowerCase()}>
      <span className="cmp-escudo"><Escudo k={L.k} z={52} /></span>
      <b className="cmp-nome">{L.nome}</b>
      <small className="cmp-sub">{L.sub}{L.plano ? "" : ` · ${D.LG[L.lg]?.n || ""}`}</small>
      <button className="cmp-trocar" id={"cmp-trocar-" + lado.toLowerCase()} onClick={trocar}>Trocar</button>
    </div>
  );
}

// Uma linha "valor A · nome · valor B" com a barra dividida nas cores dos times; o melhor fica destacado.
// maior: true = maior é melhor; false = menor é melhor; null = sem destaque
function LinhaVs({ nome, a, b, fmt = um, maior = true, id }) {
  const temos = a != null && b != null;
  const melhor = !temos || maior === null || a === b ? -1 : (maior ? a > b : a < b) ? 0 : 1;
  // A barra exagera a diferença (81,5 × 79,9 já aparece): 50% ± tanh(diferença relativa × 5)
  const base = temos ? (Math.abs(a) + Math.abs(b)) / 2 : 0;
  const parte = base ? 50 + 50 * Math.tanh(((a - b) / base) * 5) : 50;
  return (
    <div className="cmp-linha" id={id}>
      <div className="cmp-linha-n">
        <b className={"num" + (melhor === 0 ? " cmp-melhor" : "")}>{a == null ? "—" : fmt(a)}</b>
        <span>{nome}</span>
        <b className={"num" + (melhor === 1 ? " cmp-melhor b" : "")}>{b == null ? "—" : fmt(b)}</b>
      </div>
      {temos && maior !== null && <span className="cmp-barra" aria-hidden="true"><i style={{ width: parte + "%" }}></i></span>}
    </div>
  );
}

function CompararTimes({ app, pagina }) {
  const db = app.db;
  const A = useMemo(() => montarLado(pagina.A, db, [pagina.B]), [pagina.A, pagina.B, db]);
  const B = useMemo(() => montarLado(pagina.B, db, [pagina.A]), [pagina.A, pagina.B, db]);
  const [ca, cb] = A && B ? coresDoJogo(A.k, B.k) : [A ? coresDoJogo(A.k, "")[0] : "#2f7ff0", B ? coresDoJogo(B.k, "")[0] : "#f2994a"];
  const na = A && numerosDoLado(A), nb = B && numerosDoLado(B);
  const prev = useMemo(() => (A && B ? previsaoDoJogo(A, B, "neutro") : null), [A, B]);
  const [nomeA, nomeB] = [rotuloCurto(A, B), rotuloCurto(B, A)];
  const inverter = () => app.mudarPagina((p) => ({ ...p, A: p.B, B: p.A }));

  return (
    <div className="cmp" style={{ "--ca": ca, "--cb": cb }}>
      <div className="cmp-lados">
        <CartaoLado L={A} lado="A" cor={ca} app={app} />
        <button className="cmp-inverter" id="cmp-inverter" aria-label="Inverter os lados" title="Inverter" onClick={inverter} disabled={!A && !B}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" /></svg>
        </button>
        <CartaoLado L={B} lado="B" cor={cb} app={app} />
      </div>

      {!(A && B) ? (
        <div className="card cmp-dica">
          <b>Compare dois times</b>
          <p className="mute">Um plano seu contra outro plano, contra o elenco atual do clube (antes e depois) ou contra qualquer clube do mundo. Toque em "Escolher time".</p>
          {app.plano && !A && (
            <button className="btn pri" id="cmp-usar-plano" onClick={() => app.mudarPagina((p) => ({ ...p, A: { tipo: "plano", id: app.planoId } }))}>Usar o plano aberto</button>
          )}
        </div>
      ) : (
        <>
          <section className="sec" id="cmp-forca">
            <h2><span>Força</span><span>média de overall</span></h2>
            <div className="card cmp-card">
              <LinhaVs id="cmp-titulares" nome="Titulares" a={na.titulares} b={nb.titulares} />
              <LinhaVs nome="11 melhores do elenco" a={na.top11} b={nb.top11} />
              <LinhaVs nome="Força no simulador" a={na.motor} b={nb.motor} />
            </div>
          </section>

          <section className="sec" id="cmp-jogo">
            <h2><span>Se jogassem hoje</span><span>campo neutro</span></h2>
            <div className="card cmp-card cmp-prev">
              <div className="cmp-prev-barra" aria-hidden="true">
                <i className="a" style={{ width: prev.a + "%" }}></i><i className="e" style={{ width: prev.e + "%" }}></i><i className="b" style={{ width: prev.b + "%" }}></i>
              </div>
              <div className="cmp-prev-n">
                <span><b className="num">{Math.round(prev.a)}%</b>{nomeA} vence</span>
                <span><b className="num">{Math.round(prev.e)}%</b>empate</span>
                <span><b className="num">{Math.round(prev.b)}%</b>{nomeB} vence</span>
              </div>
              <p className="mute cmp-nota">Média de gols: {um(prev.golsA)} × {um(prev.golsB)} · 4.000 jogos com o motor do simulador.</p>
              <button className="btn pri cmp-amistoso" id="cmp-amistoso" onClick={() => app.abrirAmistoso({ A: pagina.A, B: pagina.B })}>Jogar um amistoso entre os dois</button>
            </div>
          </section>

          <section className="sec" id="cmp-elenco">
            <h2><span>Elenco</span></h2>
            <div className="card cmp-card">
              <LinhaVs nome="Valor de mercado" a={na.valor} b={nb.valor} fmt={dinheiro} />
              <LinhaVs nome="Jogadores" a={na.jogadores} b={nb.jogadores} fmt={String} maior={null} />
              <LinhaVs nome="Idade média" a={na.idade} b={nb.idade} maior={null} />
              <LinhaVs nome="Estrangeiros" a={na.estrangeiros} b={nb.estrangeiros} fmt={String} maior={null} />
              {(na.caixa != null || nb.caixa != null) && <LinhaVs nome="Caixa" a={na.caixa} b={nb.caixa} fmt={dinheiro} />}
            </div>
          </section>

          <section className="sec" id="cmp-setores">
            <h2><span>Titulares por setor</span><span>{na.formacao} · {nb.formacao}</span></h2>
            <div className="card cmp-card">
              {GRUPOS_SETOR.map(([s, nome]) => <LinhaVs key={s} nome={nome} a={na.setores[s]} b={nb.setores[s]} />)}
            </div>
          </section>

          <section className="sec">
            <h2><span>Titulares</span></h2>
            <div className="card cmp-card cmp-xi">
              {titularesPorSetor(A).map((g, n) => {
                const gb = titularesPorSetor(B)[n];
                return (
                  <div className="cmp-xi-setor" key={g.s}>
                    <span className="cmp-xi-tit">{g.nome}</span>
                    <div className="cmp-xi-cols">
                      <ul>{g.l.map((x) => <li key={x.p.id}><Foto p={x.p} z={26} /><span>{short(x.p.n)}</span><Ovr p={x.p} /></li>)}</ul>
                      <ul className="b">{gb.l.map((x) => <li key={x.p.id}><Ovr p={x.p} /><span>{short(x.p.n)}</span><Foto p={x.p} z={26} /></li>)}</ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="sec">
            <h2><span>Profundidade</span><span>jogadores por posição</span></h2>
            <div className="card cmp-card">
              {na.profundidade.map((x, i) => <LinhaVs key={x.nome} nome={`${x.nome} (mín. ${x.min})`} a={x.n} b={nb.profundidade[i].n} fmt={String} />)}
            </div>
          </section>

          <section className="sec">
            <h2><span>Destaques</span><span>maiores overalls</span></h2>
            <div className="card cmp-card cmp-xi">
              <div className="cmp-xi-cols">
                <ul>{na.destaques.map((p) => <li key={p.id}><Foto p={p} z={26} /><span>{short(p.n)}</span><Ovr p={p} /></li>)}</ul>
                <ul className="b">{nb.destaques.map((p) => <li key={p.id}><Ovr p={p} /><span>{short(p.n)}</span><Foto p={p} z={26} /></li>)}</ul>
              </div>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

// ---------- Jogadores ----------
// Radar com os atributos de vários jogadores sobrepostos (cada um na sua cor)
function RadarMulti({ ps, nomes }) {
  const R = 40, C = 50;
  const ponto = (i, raio) => { const ang = -Math.PI / 2 + (i * 2 * Math.PI) / 5; return [C + raio * Math.cos(ang), C + raio * Math.sin(ang)]; };
  const forma = (raio) => [0, 1, 2, 3, 4].map((i) => ponto(i, raio).map((x) => x.toFixed(1)).join(",")).join(" ");
  return (
    <svg className="cmp-radar" viewBox="-34 -8 168 116" role="img" aria-label="Radar dos atributos">
      {[1, 0.66, 0.33].map((f) => <polygon key={f} points={forma(R * f)} className="radar-grade" />)}
      {[0, 1, 2, 3, 4].map((i) => { const [x, y] = ponto(i, R); return <line key={i} x1={C} y1={C} x2={x} y2={y} className="radar-grade" />; })}
      {ps.map(({ p, cor }) => (
        <polygon key={p.id} points={p.atr.v.map((v, i) => ponto(i, (R * Math.max(0, Math.min(100, v))) / 100).map((n) => n.toFixed(1)).join(",")).join(" ")}
          style={{ fill: cor, fillOpacity: 0.18, stroke: cor, strokeWidth: 1.6 }} />
      ))}
      {nomes.map((n, i) => { const [x, y] = ponto(i, R + 9); return <text key={n} x={x} y={y + 2} className="cmp-radar-rot" textAnchor={x < C - 5 ? "end" : x > C + 5 ? "start" : "middle"}>{n}</text>; })}
    </svg>
  );
}

function CompararJogadores({ app, pagina }) {
  const extras = app.plano?.custom || [];
  const ids = (pagina.jogadores || []).slice(0, 3);
  const ps = ids.map((id) => D.BYID[id] || extras.find((p) => p.id === id)).filter(Boolean);
  const adicionar = () => app.abrirPainel("escolherJogador", { ja: ids, onEscolher: (id) => app.mudarPagina((p) => ({ ...p, jogadores: [...(p.jogadores || []), id].slice(0, 3) })) });
  const tirar = (id) => app.mudarPagina((p) => ({ ...p, jogadores: (p.jogadores || []).filter((x) => x !== id) }));
  const linhas = ps.length >= 2 ? linhasJogadores(ps) : [];
  // Atributos: só dá para comparar jogadores do mesmo tipo (linha com linha, goleiro com goleiro)
  const tipo = ps.find((p) => p.atr)?.atr.tipo;
  const comAtr = ps.map((p, i) => ({ p, cor: CORES_JOGADORES[i] })).filter((x) => x.p.atr && x.p.atr.tipo === tipo);
  const nomesAtr = tipo ? NOMES_ATRIBUTOS[tipo] : null;
  const semAtr = ps.filter((p) => !p.atr || p.atr.tipo !== tipo);

  return (
    <div className="cmp cmp-jog">
      <div className="cmp-jogs" style={{ "--n": Math.min(3, ps.length + (ps.length < 3 ? 1 : 0)) }}>
        {ps.map((p, i) => (
          <div className="cmp-jog-cartao" key={p.id} style={{ "--cor": CORES_JOGADORES[i] }} id={"cmp-jog-" + i}>
            <button className="cmp-tirar" aria-label={"Tirar " + p.n} onClick={() => tirar(p.id)}>✕</button>
            <Avatar p={p} z={56} clube={p.club} />
            <b className="cmp-nome">{p.n}</b>
            <small className="cmp-sub"><Pos pos={p.pos} /> {D.CL[p.club]?.n || "Criado por você"}</small>
            <span className="cmp-jog-ovr"><Ovr p={p} grande /><Bandeiras p={p} /></span>
          </div>
        ))}
        {ps.length < 3 && (
          <button className="cmp-lado cmp-vazio" id="cmp-add-jog" onClick={adicionar}>
            <span className="cmp-mais" aria-hidden="true">+</span>
            <b>{ps.length ? "Adicionar jogador" : "Escolher jogador"}</b>
            <small>{ps.length ? `até 3 (${ps.length}/3)` : "qualquer jogador da base"}</small>
          </button>
        )}
      </div>

      {ps.length < 2 ? (
        <div className="card cmp-dica">
          <b>Compare até 3 jogadores</b>
          <p className="mute">Atributos no radar, números da temporada e valor de mercado lado a lado. O melhor de cada linha fica destacado.</p>
        </div>
      ) : (
        <>
          {nomesAtr && comAtr.length >= 1 && (
            <section className="sec" id="cmp-atributos">
              <h2><span>Atributos</span><span>{tipo === "G" ? "goleiros" : "jogadores de linha"}</span></h2>
              <div className="card cmp-card cmp-atr">
                <RadarMulti ps={comAtr} nomes={nomesAtr} />
                <div className="cmp-atr-barras">
                  {nomesAtr.map((nome, a) => {
                    const max = Math.max(...comAtr.map((x) => x.p.atr.v[a]));
                    return (
                      <div className="cmp-atr-l" key={nome}>
                        <span className="cmp-atr-nome">{nome}</span>
                        {comAtr.map((x) => (
                          <span className="cmp-atr-trilho" key={x.p.id} style={{ "--cor": x.cor }}>
                            <i style={{ width: x.p.atr.v[a] + "%" }}></i>
                            <b className={"num" + (x.p.atr.v[a] === max && comAtr.filter((y) => y.p.atr.v[a] === max).length === 1 ? " cmp-melhor" : "")}>{x.p.atr.v[a]}</b>
                          </span>
                        ))}
                      </div>
                    );
                  })}
                </div>
                {semAtr.length > 0 && <p className="mute cmp-nota">{semAtr.map((p) => short(p.n)).join(", ")}: {semAtr.some((p) => p.atr) ? "atributos de outro tipo (goleiro × linha)" : "sem atributos na base"}.</p>}
              </div>
            </section>
          )}

          <section className="sec" id="cmp-numeros">
            <h2><span>Números</span><span>temporada atual</span></h2>
            <div className="card cmp-card cmp-tab" style={{ "--n": ps.length }}>
              <div className="cmp-tab-l cmp-tab-cab">
                <span></span>
                {ps.map((p, i) => <b key={p.id} style={{ color: CORES_JOGADORES[i] }}>{short(p.n)}</b>)}
              </div>
              {linhas.map((l) => (
                <div className="cmp-tab-l" key={l.nome}>
                  <span>{l.nome}</span>
                  {l.texto.map((t, i) => (
                    <b key={i} className={"num" + (l.melhor === i ? " cmp-melhor" : "")} style={l.melhor === i ? { "--cor": CORES_JOGADORES[i] } : undefined}>
                      {l.nome === "Valor de mercado" ? (l.valores[i] ? dinheiro(l.valores[i]) : "—") : t}
                    </b>
                  ))}
                </div>
              ))}
              <div className="cmp-tab-l">
                <span>Contrato até</span>
                {ps.map((p) => <b key={p.id} className="num">{p.ctr ? ctrTxt(p.ctr) : "—"}</b>)}
              </div>
              <div className="cmp-tab-l">
                <span>Posição</span>
                {ps.map((p) => <b key={p.id}><Pos pos={p.pos} /></b>)}
              </div>
            </div>
            <p className="mute cmp-nota">Estatísticas da temporada atual (clubes, todas as competições). Destaque = o melhor da linha.</p>
          </section>
        </>
      )}
    </div>
  );
}
