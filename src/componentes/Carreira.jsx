// Modo carreira: a página da carreira (botão "Carreira" na faixa do topo do plano) e os painéis de criar e excluir.
//   Página      técnico e clube, temporada e ano, objetivo da diretoria, confiança, caixa, o próximo passo (montar o
//               elenco, jogar a temporada ou encerrá-la), notícias, sala de troféus, histórico, ídolos e a base.
//   Nova        nome do técnico, clube (qualquer clube do mundo ou um plano seu), objetivo previsto e orçamento.
// Lógica em logica/carreira/ (carreira.js e mundo.js).
import { useState } from "react";
import { D } from "../logica/dados.js";
import { dinheiro } from "../logica/dinheiro.js";
import { short } from "../logica/formato.js";
import { forcaRapida } from "../logica/simulacao/escalar.js";
import { lerSim, totalDatas } from "../logica/simulacao/temporada.js";
import { anoDaTemporada, clubesDe2027, idolos, ligaDe2027, objetivoDaTemporada, orcamentoInicial, salaDeTrofeus } from "../logica/carreira/carreira.js";
import { nomeDoPlano } from "../logica/planos.js";
import { Cabecalho, noComputador } from "./Painel.jsx";
import { Escudo, Foto } from "./Imagens.jsx";
import { Ovr, Pos } from "./Jogador.jsx";
import Pagina from "./Pagina.jsx";

export const IconeCarreira = ({ z = 20 }) => (
  <svg viewBox="0 0 24 24" width={z} height={z} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0z" /><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3" />
  </svg>
);

// Situação da temporada simulada da carreira: "nada" (não começou), "andamento" ou "fim"
export function situacaoDaTemporada(id) {
  const e = lerSim(id);
  if (!e || !e.dataAtual) return { s: "nada", e };
  try { return { s: e.dataAtual >= totalDatas(e) ? "fim" : "andamento", e }; } catch (err) { return { s: "nada", e: null }; }
}

const corConf = (c) => (c >= 70 ? "var(--pos)" : c >= 40 ? "#e0a100" : "var(--neg)");

export default function CarreiraPagina({ app, pagina }) {
  const car = app.carreira, plano = app.plano, k = car.club, c = D.CL[k];
  const ano = anoDaTemporada(car.liga, car.temporada);
  const sit = situacaoDaTemporada(car.id);
  const trofeus = salaDeTrofeus(car), lendas = idolos(car), base = (car.base || []).filter((b) => b.club === k && !b.comprado && D.BYID[b.id] && D.BYID[b.id].club === k);
  const caixa = plano ? plano.budget : car.caixa;

  return (
    <Pagina id="carreira" app={app} titulo="Modo carreira" sub={`${car.tecnico} · ${c.n}`} icone={<IconeCarreira />}>
      <div className="car" style={{ "--cc": c.c || "#333" }}>
        <section className="car-hero" id="car-hero">
          <span className="car-hero-escudo"><Escudo k={k} z={72} /></span>
          <div className="car-hero-txt">
            <small>Técnico {car.tecnico}</small>
            <b>{c.n}</b>
            <span>Temporada {car.temporada} · {ano} · {D.LG[car.liga]?.n}</span>
          </div>
        </section>

        {pagina?.nova && car.historico.length > 0 && (
          <div className="card car-boasvindas" id="car-nova-temporada">
            <b>Começou a temporada {ano}!</b>
            <span>Monte o elenco nas abas do plano (o caixa já tem o saldo da temporada passada) e depois jogue a temporada.</span>
          </div>
        )}

        <div className="car-numeros">
          <div className="card car-num"><b className="num">{car.trofeus.length}</b><span>{car.trofeus.length === 1 ? "título" : "títulos"}</span></div>
          <div className="card car-num"><b className="num">{car.historico.length}</b><span>{car.historico.length === 1 ? "temporada jogada" : "temporadas jogadas"}</span></div>
          <div className="card car-num"><b className="num">{dinheiro(caixa || 0)}</b><span>orçamento</span></div>
        </div>

        <section className="sec" id="car-objetivo">
          <h2><span>Diretoria</span><span>temporada {ano}</span></h2>
          <div className="card car-diretoria">
            <div className="car-obj"><span className="car-obj-ic" aria-hidden="true">🎯</span><span><small>Objetivo</small><b>{car.objetivo?.texto}</b>{car.objetivo?.previsto && <em>pela força do elenco, a previsão é {car.objetivo.previsto}º</em>}</span></div>
            <div className="car-conf" id="car-confianca">
              <span>Confiança da diretoria</span>
              <span className="car-conf-barra"><i style={{ width: car.confianca + "%", background: corConf(car.confianca) }}></i></span>
              <b className="num" style={{ color: corConf(car.confianca) }}>{car.confianca}%</b>
            </div>
            <p className="mute car-nota">Abaixo de 15%, a diretoria te demite. Títulos e objetivos cumpridos fazem a confiança subir (e trazem propostas de clubes maiores).</p>
          </div>
        </section>

        <section className="sec" id="car-passo">
          <h2><span>Próximo passo</span></h2>
          <div className="card car-passo">
            {sit.s === "fim" ? (
              <>
                <b>A temporada {ano} acabou</b>
                <span>Veja o balanço, renove contratos, promova jovens da base e comece a próxima temporada.</span>
                <button className="btn pri" id="car-virada" onClick={app.abrirVirada}>Encerrar a temporada {ano}</button>
              </>
            ) : sit.s === "andamento" ? (
              <>
                <b>Temporada {ano} em andamento</b>
                <span>Continue de onde parou no simulador.</span>
                <button className="btn pri" id="car-continuar" onClick={() => { app.fecharPagina(); app.abrirSimulador(); }}>Continuar a temporada</button>
              </>
            ) : (
              <>
                <b>Monte o elenco e jogue a temporada {ano}</b>
                <span>Venda, contrate e escale nas abas do plano. Quando estiver pronto, simule a temporada: no fim dela, a carreira segue para {anoDaTemporada(car.liga, car.temporada + 1)}.</span>
                <div className="acts">
                  <button className="btn" id="car-elenco" onClick={app.fecharPagina}>Montar o elenco</button>
                  <button className="btn pri" id="car-simular" onClick={() => { app.fecharPagina(); app.abrirSimulador(); }}>Jogar a temporada</button>
                </div>
              </>
            )}
          </div>
        </section>

        {car.noticias?.length > 0 && (
          <section className="sec" id="car-noticias">
            <h2><span>Notícias</span></h2>
            <div className="card car-noticias">
              {car.noticias.map((n, i) => <p key={i}>{n}</p>)}
            </div>
          </section>
        )}

        <section className="sec" id="car-trofeus">
          <h2><span>Sala de troféus</span><span>{car.trofeus.length}</span></h2>
          {trofeus.length ? (
            <div className="car-trofeus">
              {trofeus.map((t) => (
                <div className="card car-trofeu" key={t.nome}>
                  <span className="car-taca" aria-hidden="true">🏆</span>
                  <b>{t.nome}</b>
                  <span className="num car-trofeu-n">×{t.n}</span>
                  <small>{t.anos.join(", ")}</small>
                </div>
              ))}
            </div>
          ) : <div className="card empty car-vazio">Nenhum título ainda. A estante está esperando.</div>}
        </section>

        {car.historico.length > 0 && (
          <section className="sec" id="car-historico">
            <h2><span>Histórico</span><span>temporada a temporada</span></h2>
            <div className="card car-hist">
              {[...car.historico].reverse().map((h) => (
                <div className="car-hist-l" key={h.t}>
                  <span className="num car-hist-ano">{h.ano}</span>
                  <Escudo k={h.club} z={24} />
                  <span className="car-hist-txt">
                    <b>{h.pos}º <span className="mute">de {h.n} · {h.ligaNome}</span>{h.subiu ? <span className="sobe"> ↑</span> : h.caiu ? <span className="desce"> ↓</span> : null}</b>
                    <small>{h.titulos.length ? "🏆 " + h.titulos.join(", ") : h.pts != null ? `${h.pts} pts · ${h.v}V ${h.e}E ${h.d}D` : ""}{h.artilheiro ? ` · artilheiro: ${short(h.artilheiro.n)} (${h.artilheiro.g})` : ""}</small>
                  </span>
                  <span className={"car-hist-obj " + (h.cumpriu ? "ok" : "nao")} title={h.objetivo}>{h.cumpriu ? "✓" : "✗"}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {lendas.length > 0 && (
          <section className="sec" id="car-idolos">
            <h2><span>Ídolos da era {car.tecnico}</span><span>J · G · A</span></h2>
            <div className="card car-idolos">
              {lendas.map((x, i) => {
                const p = D.BYID[x.id];
                return (
                  <div className="car-idolo" key={x.id}>
                    <span className="num car-idolo-pos">{i + 1}</span>
                    {p ? <Foto p={p} z={30} /> : <span className="face ini" style={{ width: 30, height: 30 }}>{x.n[0]}</span>}
                    <span className="car-idolo-nome">{x.n}<small>{D.CL[x.club]?.n}</small></span>
                    <span className="num car-idolo-st">{x.j} · <b>{x.g}</b> · {x.a}</span>
                  </div>
                );
              })}
            </div>
          </section>
        )}

        {base.length > 0 && (
          <section className="sec" id="car-base">
            <h2><span>Crias da base</span><span>{base.length}</span></h2>
            <div className="card car-idolos">
              {base.map((b) => { const p = D.BYID[b.id]; return (
                <div className="car-idolo" key={b.id}>
                  <Foto p={p} z={30} />
                  <span className="car-idolo-nome">{p.n}<small><Pos pos={p.pos} /> {p.a} anos</small></span>
                  <Ovr p={p} />
                </div>
              ); })}
            </div>
          </section>
        )}

        <section className="sec">
          <button className="btn danger car-excluir" id="car-excluir" onClick={() => app.abrirPainel("excluirCarreira", { id: car.id })}>Excluir esta carreira</button>
        </section>
      </div>
    </Pagina>
  );
}

// ---------- Nova carreira ----------
export function PainelNovaCarreira({ app, club: club0 = null, planoId = null, tecnico: tec0 = "" }) {
  const [tecnico, setTecnico] = useState(tec0);
  const planoBase = planoId ? app.db.plans[planoId] : null;
  const club = planoBase?.club || club0 || (app.plano && !app.plano.carreira ? app.plano.club : null);
  const usarPlano = planoBase || (!club0 && app.plano && !app.plano.carreira ? app.plano : null);
  const c = club && D.CL[club];
  const lg = c ? (c.criado ? c.lg : ligaDe2027(club)) : null; // a liga real de 2027 (com o acesso/rebaixamento de 2026)
  const clubes = lg ? clubesDe2027(lg) : [];
  if (c && !clubes.includes(club)) clubes.push(club);
  const obj = c ? objetivoDaTemporada(club, lg, clubes) : null;
  const escolher = () => app.abrirPainel("escolherTime", {
    titulo: "Clube da carreira",
    onEscolher: (sel) => setTimeout(() => app.abrirPainel("novaCarreira", sel.tipo === "plano" ? { planoId: sel.id, tecnico } : { club: sel.k, tecnico }), 0),
  });
  return (
    <>
      <Cabecalho icone={<span className="car-painel-ic"><IconeCarreira z={26} /></span>} titulo="Novo modo carreira" sub="Várias temporadas seguidas com o mesmo técnico" onFechar={app.fecharPainel} />
      <label className="field">Seu nome de técnico
        <input id="car-tecnico" type="text" maxLength={30} placeholder="Ex.: Philipe" value={tecnico} onChange={(e) => setTecnico(e.target.value)} autoFocus={noComputador()} />
      </label>
      <span className="field-tit">Clube</span>
      {c ? (
        <div className="card car-escolhido" id="car-clube-escolhido">
          <Escudo k={club} z={44} />
          <span><b>{c.n}</b><small>{D.LG[lg]?.n} · força {forcaRapida(club).toFixed(1).replace(".", ",")}{usarPlano ? ` · começa com o ${nomeDoPlano(planoId || app.planoId, usarPlano)}` : ""}</small></span>
          <button className="btn" id="car-trocar-clube" onClick={escolher}>Trocar</button>
        </div>
      ) : (
        <button className="opt" id="car-escolher-clube" onClick={escolher}><span>Escolher o clube<small>Qualquer clube do mundo, ou um plano seu (começa com o elenco que você montou)</small></span></button>
      )}
      {c && (
        <div className="car-previa">
          <div><small>Objetivo da diretoria</small><b>{obj.texto}</b></div>
          <div><small>Orçamento inicial</small><b>{dinheiro(usarPlano?.budget ?? orcamentoInicial(club))}</b></div>
        </div>
      )}
      <ul className="car-como">
        <li>Cada temporada: monte o elenco e jogue no simulador. No fim, balanço, renovações, evolução e a base.</li>
        <li>Os jogadores envelhecem, evoluem e se aposentam; os clubes da IA contratam e revelam jovens.</li>
        <li>Acesso e rebaixamento valem: se cair, a próxima temporada é na divisão de baixo.</li>
        <li>A diretoria cobra o objetivo. Vá bem e clubes maiores te chamam; vá mal e você é demitido.</li>
      </ul>
      <button className="btn pri" id="comecar-carreira" style={{ width: "100%" }} disabled={!c}
        onClick={() => app.criarCarreira({ club, tecnico, planoBase: usarPlano })}>Começar carreira</button>
    </>
  );
}

export function PainelExcluirCarreira({ app, id }) {
  const car = app.carreiras[id];
  if (!car) return null;
  return (
    <>
      <Cabecalho icone={<Escudo k={car.club} z={44} />} titulo="Excluir carreira?" sub={`${car.tecnico} · ${D.CL[car.club]?.n} · temporada ${car.temporada}`} onFechar={app.fecharPainel} />
      <p className="mute" style={{ lineHeight: 1.5 }}>Isso apaga o histórico, os {car.trofeus.length} {car.trofeus.length === 1 ? "título" : "títulos"} e a temporada em andamento. Não dá para desfazer.</p>
      <div className="acts">
        <button className="btn" onClick={app.fecharPainel}>Cancelar</button>
        <button className="btn perigo" id="confirmar-excluir-carreira" onClick={() => app.excluirCarreira(id)}>Excluir carreira</button>
      </div>
    </>
  );
}
