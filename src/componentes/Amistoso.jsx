// Página "Amistoso": um jogo entre dois times quaisquer (um plano seu ou qualquer clube do mundo).
//   Montar   os dois times (trocar/inverter), mando (casa de um, campo neutro, casa do outro), "pênaltis se empatar",
//            a chance de cada resultado e as duas escalações; "Jogar ao vivo" ou "Só o resultado".
//   Ao vivo  o mesmo jogo minuto a minuto do simulador (PartidaAoVivo), com lance a lance e animação de gol.
//   Fim      placar, gols, melhor em campo, notas e estatísticas; "Jogar de novo" (outro sorteio) ou "Trocar times".
// Os últimos 12 amistosos ficam em "plantel:amistosos". Lógica em logica/amistoso.js e logica/comparar.js.
import { useMemo, useRef, useState } from "react";
import { D } from "../logica/dados.js";
import { minutoDoGol, short } from "../logica/formato.js";
import { montarLado, previsaoDoJogo, rotuloCurto, titularesPorSetor } from "../logica/comparar.js";
import { guardarNoHistorico, jogarAmistoso, lerHistorico, limparHistorico, melhorEmCampo } from "../logica/amistoso.js";
import { estatisticasAte } from "../logica/simulacao/narracao.js";
import { novaSemente } from "../logica/simulacao/aleatorio.js";
import { Escudo, Foto } from "./Imagens.jsx";
import { Avatar, Ovr, classeNota } from "./Jogador.jsx";
import PartidaAoVivo, { EstatisticasDoJogo, coresDoJogo } from "./PartidaAoVivo.jsx";
import Pagina, { IconeBola } from "./Pagina.jsx";

// Nota do jogador neste jogo (mesmas cores do selo de nota do site)
const NotaJogo = ({ n }) => <span className={`nota ${classeNota(n)}`} title="Nota no jogo">{n.toFixed(1).replace(".", ",")}</span>;
const um = (x) => (x == null ? "—" : x.toFixed(1).replace(".", ","));

export default function Amistoso({ app, pagina }) {
  const db = app.db;
  const A = useMemo(() => montarLado(pagina.A, db, [pagina.B]), [pagina.A, pagina.B, db]);
  const B = useMemo(() => montarLado(pagina.B, db, [pagina.A]), [pagina.A, pagina.B, db]);
  const [mando, setMando] = useState("a");
  const [penaltis, setPenaltis] = useState(false);
  const [partida, setPartida] = useState(null); // resultado do jogo (jogarAmistoso)
  const [vendo, setVendo] = useState(null);     // "aoVivo" | "fim" | null (montando)
  const [historico, setHistorico] = useState(lerHistorico);
  const guardado = useRef(null);
  const [nomeA, nomeB] = [rotuloCurto(A, B), rotuloCurto(B, A)];
  const prev = useMemo(() => (A && B ? previsaoDoJogo(A, B, mando) : null), [A, B, mando]);
  const [ca, cb] = A && B ? coresDoJogo(A.k, B.k) : ["#2f7ff0", "#f2994a"];

  const escolher = (lado) => app.abrirPainel("escolherTime", { titulo: lado === "A" ? "Seu time" : "Adversário", onEscolher: (sel) => { app.mudarPagina((p) => ({ ...p, [lado]: sel })); setPartida(null); setVendo(null); } });
  const inverter = () => { app.mudarPagina((p) => ({ ...p, A: p.B, B: p.A })); setMando((m) => (m === "a" ? "b" : m === "b" ? "a" : m)); };
  // Guarda no histórico uma vez por jogo (ao acabar o ao vivo ou ao ver só o resultado)
  const guardar = (pt) => { if (guardado.current === pt) return; guardado.current = pt; setHistorico(guardarNoHistorico(A, B, pt, mando)); };
  const jogar = (aoVivo) => {
    const pt = jogarAmistoso(A, B, { mando, penaltis, semente: novaSemente() });
    setPartida(pt);
    setVendo(aoVivo ? "aoVivo" : "fim");
    if (!aoVivo) guardar(pt);
    window.scrollTo(0, 0);
  };
  const voltarMontar = () => { setVendo(null); setPartida(null); window.scrollTo(0, 0); };

  // ---------- jogo ao vivo ----------
  if (partida && vendo === "aoVivo") {
    return (
      <Pagina id="amistoso" app={app} titulo="Amistoso" icone={<IconeBola />} sub={`${partida.nomes[0]} × ${partida.nomes[1]} · ao vivo`}>
        <PartidaAoVivo key={partida.semente} clubes={partida.clubes} nomes={partida.nomes} jogo={partida.jogo} narr={partida.narr} jogador={partida.jogador}
          ladoMeu={A?.plano ? partida.ladoA : -1} rotulo={`Amistoso · ${mando === "neutro" ? "campo neutro" : "casa do " + partida.nomes[0]}`}
          onFim={() => guardar(partida)}
          botoesFim={<>
            <button className="btn" id="amistoso-de-novo" onClick={() => jogar(true)}>Jogar de novo</button>
            <button className="btn pri" id="amistoso-resumo" onClick={() => { setVendo("fim"); window.scrollTo(0, 0); }}>Resumo do jogo</button>
          </>} />
      </Pagina>
    );
  }

  // ---------- fim do jogo ----------
  if (partida && vendo === "fim") {
    return (
      <Pagina id="amistoso" app={app} titulo="Amistoso" icone={<IconeBola />} sub="Fim de jogo"
        acoes={<>
          <button className="btn" id="amistoso-trocar" onClick={voltarMontar}>Trocar times</button>
          <button className="btn" id="amistoso-rever" onClick={() => setVendo("aoVivo")}>Ver ao vivo</button>
          <button className="btn pri" id="amistoso-de-novo" onClick={() => jogar(false)}>Jogar de novo</button>
        </>}>
        <FimDoJogo partida={partida} />
      </Pagina>
    );
  }

  // ---------- montar o jogo ----------
  return (
    <Pagina id="amistoso" app={app} titulo="Amistoso" icone={<IconeBola />} sub="Contra qualquer time do mundo"
      acoes={A && B ? <>
        <button className="btn" id="amistoso-rapido" onClick={() => jogar(false)}>Só o resultado</button>
        <button className="btn pri" id="amistoso-aovivo" onClick={() => jogar(true)}>
          <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="currentColor"><path d="M8 5.2v13.6c0 .8.9 1.3 1.6.8l10.2-6.8a1 1 0 0 0 0-1.6L9.6 4.4C8.9 3.9 8 4.4 8 5.2z" /></svg>
          Jogar ao vivo
        </button>
      </> : null}>
      <div className="cmp ami" style={{ "--ca": ca, "--cb": cb }}>
        <div className="cmp-lados ami-lados">
          <LadoAmistoso L={A} rotulo="Seu time" id="a" cor={ca} onTrocar={() => escolher("A")} />
          <button className="cmp-inverter" id="ami-inverter" aria-label="Inverter os times" title="Inverter" onClick={inverter} disabled={!A && !B}>
            <b>×</b>
          </button>
          <LadoAmistoso L={B} rotulo="Adversário" id="b" cor={cb} onTrocar={() => escolher("B")} />
        </div>

        {!(A && B) ? (
          <div className="card cmp-dica">
            <b>Escolha os dois times</b>
            <p className="mute">Seu plano contra qualquer clube das {D.LEAGUES.length} ligas do site, contra o elenco atual do seu clube ou contra outro plano seu.</p>
          </div>
        ) : (
          <>
            <section className="sec">
              <h2><span>Onde</span></h2>
              <div className="seg ami-mando" role="group" aria-label="Mando de campo">
                <button id="ami-mando-a" aria-pressed={mando === "a"} onClick={() => setMando("a")}>Casa do {nomeA}</button>
                <button id="ami-mando-neutro" aria-pressed={mando === "neutro"} onClick={() => setMando("neutro")}>Neutro</button>
                <button id="ami-mando-b" aria-pressed={mando === "b"} onClick={() => setMando("b")}>Casa do {nomeB}</button>
              </div>
              <label className="ami-pen">
                <input type="checkbox" id="ami-penaltis" checked={penaltis} onChange={(e) => setPenaltis(e.target.checked)} />
                <span>Se empatar, decidir nos pênaltis</span>
              </label>
            </section>

            <section className="sec" id="ami-previsao">
              <h2><span>Chances</span><span>4.000 jogos simulados</span></h2>
              <div className="card cmp-card cmp-prev">
                <div className="cmp-prev-barra" aria-hidden="true">
                  <i className="a" style={{ width: prev.a + "%" }}></i><i className="e" style={{ width: prev.e + "%" }}></i><i className="b" style={{ width: prev.b + "%" }}></i>
                </div>
                <div className="cmp-prev-n">
                  <span><b className="num">{Math.round(prev.a)}%</b>{nomeA} vence</span>
                  <span><b className="num">{Math.round(prev.e)}%</b>empate</span>
                  <span><b className="num">{Math.round(prev.b)}%</b>{nomeB} vence</span>
                </div>
                <p className="mute cmp-nota">Força no simulador: {um(A.time.forca)} × {um(B.time.forca)} · média de gols {um(prev.golsA)} × {um(prev.golsB)}</p>
              </div>
            </section>

            <section className="sec">
              <h2><span>Escalações</span><span>{A.time.form} · {B.time.form}</span></h2>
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
              <p className="mute cmp-nota">{A.plano ? "Seu plano joga com a escalação e os reservas da aba Time. " : ""}Os clubes jogam com o elenco atual{A.plano ? " (sem quem o seu plano contratou)" : ""}.</p>
            </section>
          </>
        )}

        {historico.length > 0 && (
          <section className="sec" id="ami-historico">
            <h2><span>Últimos amistosos</span><button className="ami-limpar" onClick={() => { limparHistorico(); setHistorico([]); }}>Limpar</button></h2>
            <div className="card">
              {historico.map((h) => (
                <div className="sim-jogo" key={h.quando}>
                  <div className="sim-jogo-linha">
                    <span className="c"><span className="sim-nome">{h.a.nome}</span><Escudo k={h.a.k} z={20} /></span>
                    <b className="num sim-placar-n">{h.gols[0]} × {h.gols[1]}{h.pen ? <small className="ami-pen-h"> ({h.pen[0]}–{h.pen[1]} pên.)</small> : ""}</b>
                    <span className="f"><Escudo k={h.b.k} z={20} /><span className="sim-nome">{h.b.nome}</span></span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </Pagina>
  );
}

function LadoAmistoso({ L, rotulo, id, cor, onTrocar }) {
  if (!L) return (
    <button className="cmp-lado cmp-vazio" id={"ami-escolher-" + id} onClick={onTrocar}>
      <span className="cmp-mais" aria-hidden="true">+</span>
      <b>{rotulo}</b>
      <small>{id === "a" ? "um plano seu ou um clube" : "qualquer clube do mundo"}</small>
    </button>
  );
  return (
    <div className="cmp-lado" style={{ "--cor": cor }} id={"ami-lado-" + id}>
      <span className="cmp-rotulo">{rotulo}</span>
      <span className="cmp-escudo"><Escudo k={L.k} z={52} /></span>
      <b className="cmp-nome">{L.nome}</b>
      <small className="cmp-sub">{L.sub}</small>
      <button className="cmp-trocar" id={"ami-trocar-" + id} onClick={onTrocar}>Trocar</button>
    </div>
  );
}

function FimDoJogo({ partida }) {
  const { jogo, nomes, clubes, pen, jogador } = partida;
  const melhor = melhorEmCampo(partida);
  const stats = estatisticasAte(partida.narr);
  const nome = (id) => { const p = id && jogador(id); return p ? short(p.n) : "—"; };
  const [ca, cb] = coresDoJogo(clubes[0], clubes[1]);
  const notasDo = (lado) => partida.notas.filter((x) => x[1] === lado).sort((a, b) => b[4] - a[4]).slice(0, 5);
  const venceu = partida.vencedor;
  return (
    <div className="ami-fim" style={{ "--ea": ca, "--eb": cb }}>
      <div className="av-placar ami-placar" id="ami-placar" style={{ "--ca": D.CL[clubes[0]]?.c || "#444", "--cb": D.CL[clubes[1]]?.c || "#444" }}>
        <span className="av-rot">Fim de jogo{pen ? " · pênaltis" : ""}</span>
        <div className="av-times">
          <span className={"av-time" + (venceu === 1 ? " ami-perdeu" : "")}><Escudo k={clubes[0]} z={56} /><b>{nomes[0]}</b></span>
          <span className="av-gols num" id="ami-resultado">{jogo[2]}<i>–</i>{jogo[3]}</span>
          <span className={"av-time" + (venceu === 0 ? " ami-perdeu" : "")}><Escudo k={clubes[1]} z={56} /><b>{nomes[1]}</b></span>
        </div>
        {pen && <span className="av-pen num" id="ami-pen">Pênaltis {pen.placar[0]} – {pen.placar[1]} · {nomes[pen.vence]} vence</span>}
        <div className="ami-gols">
          <ul>{jogo[4].filter((e) => e[1] === 0).map((e, n) => <li key={n}><span className="num mute">{minutoDoGol(e)}</span> {nome(e[2])}{e[3] && <span className="mute"> ({nome(e[3])})</span>}</li>)}</ul>
          <ul className="b">{jogo[4].filter((e) => e[1] === 1).map((e, n) => <li key={n}>{nome(e[2])}{e[3] && <span className="mute"> ({nome(e[3])})</span>} <span className="num mute">{minutoDoGol(e)}</span></li>)}</ul>
        </div>
        {(jogo[6] || []).some((c) => c[3] >= 2) && (
          <div className="ami-gols ami-expulsos" id="ami-expulsos">
            {[0, 1].map((lado) => (
              <ul key={lado} className={lado ? "b" : ""}>
                {jogo[6].filter((c) => c[1] === lado && c[3] >= 2).map((c) => <li key={c[2]}><i className="av-cartao-vermelho" aria-label="expulso"></i> {nome(c[2])} <span className="num mute">{c[0]}'{c[3] === 2 ? " (2º amarelo)" : ""}</span></li>)}
              </ul>
            ))}
          </div>
        )}
      </div>

      {melhor && melhor.p && (
        <section className="sec">
          <h2><span>Melhor em campo</span></h2>
          <div className="card ami-melhor" id="ami-melhor">
            <Avatar p={melhor.p} z={52} clube={clubes[melhor.lado]} />
            <span><b>{melhor.p.n}</b><small>{nomes[melhor.lado]}{melhor.g ? ` · ${melhor.g} gol${melhor.g > 1 ? "s" : ""}` : ""}{melhor.a ? ` · ${melhor.a} assist.` : ""}</small></span>
            <NotaJogo n={melhor.nota} />
          </div>
        </section>
      )}

      <section className="sec">
        <h2><span>Estatísticas</span></h2>
        <EstatisticasDoJogo s={stats} />
      </section>

      <section className="sec">
        <h2><span>Melhores notas</span></h2>
        <div className="card cmp-card cmp-xi">
          <div className="cmp-xi-cols">
            <ul>{notasDo(0).map(([id, , , , n]) => { const p = jogador(id); return p && <li key={id}><Foto p={p} z={26} /><span>{short(p.n)}</span><NotaJogo n={n} /></li>; })}</ul>
            <ul className="b">{notasDo(1).map(([id, , , , n]) => { const p = jogador(id); return p && <li key={id}><NotaJogo n={n} /><span>{short(p.n)}</span><Foto p={p} z={26} /></li>; })}</ul>
          </div>
        </div>
      </section>
    </div>
  );
}
