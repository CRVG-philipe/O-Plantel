// Fim de temporada da carreira, em passos:
//   1. Balanço        posição, títulos, campanha nas copas, objetivo (cumprido ou não), confiança, destaques e finanças
//   2. Contratos      quem tem contrato acabando: renovar (luvas de 10% do valor) ou deixar sair
//   3. Evolução       quem melhorou e quem caiu, aposentadorias e as 3 promessas da base (promover ou não)
//   4. Propostas      só quando há: clubes maiores (temporada boa) ou menores (demissão: escolher um é obrigatório)
//   5. Próxima        liga da temporada seguinte (acesso/rebaixamento), quem chega e sai da liga e o orçamento
// prepararVirada (logica/carreira/carreira.js) calcula tudo; "Começar temporada" chama app.fecharTemporada.
import { useMemo, useState } from "react";
import { D } from "../logica/dados.js";
import { dinheiro } from "../logica/dinheiro.js";
import { short } from "../logica/formato.js";
import { lerSim } from "../logica/simulacao/temporada.js";
import { anoDaTemporada, prepararVirada } from "../logica/carreira/carreira.js";
import { Escudo, Foto } from "./Imagens.jsx";
import { Avatar, Ovr, Pos } from "./Jogador.jsx";
import Pagina from "./Pagina.jsx";
import { IconeCarreira } from "./Carreira.jsx";

const nomeC = (k) => D.CL[k]?.n || k;
const estrelas = (n) => "★".repeat(n) + "☆".repeat(3 - n);

export default function Virada({ app }) {
  const car = app.carreira, plano = app.plano;
  const estado = useMemo(() => lerSim(car.id), [car.id]);
  const previa = useMemo(() => (estado ? prepararVirada(car, estado, plano) : null), [estado]); // eslint-disable-line
  const [passo, setPasso] = useState(0);
  const [renovar, setRenovar] = useState(() => new Set((previa?.contratos || []).filter((c) => c.padrao).map((c) => c.p.id)));
  const [promover, setPromover] = useState(() => new Set((previa?.base || []).filter((b) => b.estrelas >= 2).map((b) => b.id)));
  const [novoClube, setNovoClube] = useState(null);
  if (!previa) return <Pagina id="virada" app={app} titulo="Fim da temporada"><p className="empty">A temporada ainda não foi jogada.</p></Pagina>;

  const temPropostas = previa.ofertas.length > 0 || previa.avaliacao.demitido;
  const passos = [["balanco", "Balanço"], ["contratos", "Contratos"], ["evolucao", "Evolução e base"], ...(temPropostas ? [["propostas", "Propostas"]] : []), ["proxima", "Próxima temporada"]];
  const atual = passos[passo][0];
  const ultimo = passo === passos.length - 1;
  const precisaClube = previa.avaliacao.demitido && !novoClube;
  const luvas = previa.contratos.filter((c) => renovar.has(c.p.id)).reduce((s, c) => s + c.custo, 0);
  const alternar = (set, setFn, id) => { const n = new Set(set); if (n.has(id)) n.delete(id); else n.add(id); setFn(n); };
  const ir = (i) => { setPasso(i); window.scrollTo(0, 0); };
  const concluir = () => app.fecharTemporada(previa, { renovar, promover, novoClube });
  const clubeSeguinte = novoClube || car.club;
  const proxAno = anoDaTemporada(novoClube ? D.CL[novoClube].lg : previa.proximaLiga, car.temporada + 1);

  return (
    <Pagina id="virada" app={app} titulo={`Fim da temporada ${previa.ano}`} sub={`${car.tecnico} · ${nomeC(car.club)}`} icone={<IconeCarreira />}
      acoes={<>
        {passo > 0 && <button className="btn" id="virada-voltar" onClick={() => ir(passo - 1)}>Voltar</button>}
        {!ultimo ? (
          <button className="btn pri" id="virada-seguir" disabled={atual === "propostas" && precisaClube} onClick={() => ir(passo + 1)}>
            {atual === "propostas" && precisaClube ? "Escolha um clube" : `Seguir: ${passos[passo + 1][1]}`}
          </button>
        ) : (
          <button className="btn pri" id="virada-concluir" disabled={precisaClube} onClick={concluir}><span className="so-largo">Começar a temporada {proxAno}</span><span className="so-celular">Começar {proxAno}</span></button>
        )}
      </>}>
      <div className="vir">
        <ol className="vir-passos" aria-label="Passos">
          {passos.map(([id, nome], i) => (
            <li key={id} className={i === passo ? "on" : i < passo ? "feito" : ""}><button onClick={() => i <= passo && ir(i)} disabled={i > passo}><span className="num">{i + 1}</span><span className="vir-passo-n">{nome}</span></button></li>
          ))}
        </ol>

        {atual === "balanco" && <Balanco car={car} previa={previa} />}

        {atual === "contratos" && (
          <section className="sec" id="vir-contratos">
            <h2><span>Contratos que acabam</span><span>{previa.contratos.length}</span></h2>
            {previa.contratos.length ? (
              <>
                <p className="mute vir-nota">Estes contratos acabam agora. Renovar custa luvas de 10% do valor do jogador; quem não renovar sai de graça para outro clube.</p>
                <div className="card vir-lista">
                  {previa.contratos.map((c) => {
                    const sim = renovar.has(c.p.id);
                    return (
                      <div className={"vir-ctr" + (sim ? " sim" : "")} key={c.p.id} id={"vir-ctr-" + c.p.id}>
                        <Avatar p={c.p} z={36} />
                        <span className="vir-nome">{c.p.n}<small><Pos pos={c.p.pos} /> {c.idade} anos · overall {c.ovr} · renova por {c.anos} {c.anos > 1 ? "anos" : "ano"}</small></span>
                        <div className="seg vir-seg" role="group" aria-label={"Contrato de " + c.p.n}>
                          <button aria-pressed={sim} onClick={() => !sim && alternar(renovar, setRenovar, c.p.id)}>Renovar · {dinheiro(c.custo)}</button>
                          <button aria-pressed={!sim} onClick={() => sim && alternar(renovar, setRenovar, c.p.id)}>Sair</button>
                        </div>
                      </div>
                    );
                  })}
                </div>
                <p className="vir-total" id="vir-luvas">Luvas: <b>{dinheiro(luvas)}</b> · renovam {renovar.size} de {previa.contratos.length}</p>
              </>
            ) : <div className="card empty">Nenhum contrato acaba nesta virada.</div>}
          </section>
        )}

        {atual === "evolucao" && <Evolucao previa={previa} promover={promover} alternar={(id) => alternar(promover, setPromover, id)} />}

        {atual === "propostas" && (
          <section className="sec" id="vir-propostas">
            <h2><span>{previa.avaliacao.demitido ? "Você foi demitido" : "Propostas de emprego"}</span></h2>
            <p className="mute vir-nota">{previa.avaliacao.demitido ? "A diretoria encerrou o seu trabalho. Escolha um destes clubes para seguir a carreira." : "O seu trabalho chamou a atenção. Você pode aceitar uma proposta ou continuar no clube."}</p>
            <div className="vir-ofertas">
              {!previa.avaliacao.demitido && (
                <button className={"card vir-oferta" + (!novoClube ? " on" : "")} id="vir-ficar" onClick={() => setNovoClube(null)}>
                  <Escudo k={car.club} z={44} /><b>Ficar no {nomeC(car.club)}</b><small>Confiança da diretoria: {previa.avaliacao.conf}%</small>
                </button>
              )}
              {previa.ofertas.map((o) => (
                <button className={"card vir-oferta" + (novoClube === o.k ? " on" : "")} key={o.k} id={"vir-oferta-" + o.k} onClick={() => setNovoClube(o.k)}>
                  <Escudo k={o.k} z={44} /><b>{nomeC(o.k)}</b><small>{D.LG[o.lg]?.n} · força {String(o.forca).replace(".", ",")}</small>
                </button>
              ))}
            </div>
          </section>
        )}

        {atual === "proxima" && (
          <section className="sec" id="vir-proxima">
            <div className="card vir-prox">
              <Escudo k={clubeSeguinte} z={56} />
              <span>
                <small>Temporada {proxAno}</small>
                <b>{nomeC(clubeSeguinte)}</b>
                <span>{novoClube ? D.LG[D.CL[novoClube].lg]?.n : D.LG[previa.proximaLiga]?.n}{!novoClube && previa.subiu ? " · acesso conquistado ⬆️" : !novoClube && previa.caiu ? " · rebaixado ⬇️" : ""}</span>
              </span>
            </div>
            {!novoClube && (previa.entraram[previa.proximaLiga]?.length > 0 || previa.sairam[previa.proximaLiga]?.length > 0) && (
              <div className="vir-mov">
                <div className="card"><h3>Chegam à liga</h3>{(previa.entraram[previa.proximaLiga] || []).map((x) => <p key={x.k}><Escudo k={x.k} z={20} /> {nomeC(x.k)} <span className={x.tipo === "acesso" ? "sobe" : "desce"}>{x.tipo === "acesso" ? "subiu" : "caiu"}</span></p>)}</div>
                <div className="card"><h3>Saem da liga</h3>{(previa.sairam[previa.proximaLiga] || []).map((x) => <p key={x.k}><Escudo k={x.k} z={20} /> {nomeC(x.k)} <span className={x.tipo === "acesso" ? "sobe" : "desce"}>{x.tipo === "acesso" ? "subiu" : "caiu"}</span></p>)}</div>
              </div>
            )}
            <div className="card cmp-card">
              <div className="kv"><span>Caixa ao fim da temporada</span><span className="num">{dinheiro(previa.caixaFinal)}</span></div>
              <div className="kv"><span>Saldo da temporada (receitas − folha)</span><span className="num" style={{ color: previa.fin.saldo >= 0 ? "var(--pos)" : "var(--neg)" }}>{previa.fin.saldo >= 0 ? "+" : "−"}{dinheiro(Math.abs(previa.fin.saldo))}</span></div>
              <div className="kv"><span>Luvas das renovações</span><span className="num">−{dinheiro(luvas)}</span></div>
              <div className="kv tot"><span>Orçamento da próxima temporada</span><span className="num" id="vir-orcamento">{novoClube ? "definido pelo novo clube" : dinheiro(Math.max(0, previa.orcamentoProximo - luvas))}</span></div>
            </div>
            <p className="mute vir-nota">Ao começar, os jogadores do mundo todo ficam um ano mais velhos e evoluem, os aposentados saem e os clubes da IA revelam jovens. O objetivo da diretoria aparece na página da carreira.</p>
          </section>
        )}
      </div>
    </Pagina>
  );
}

function Balanco({ car, previa }) {
  const { avaliacao: av, fin, destaques: d } = previa;
  const titulos = [...previa.titLiga, ...previa.titCopas];
  return (
    <>
      <div className={"card vir-hero" + (titulos.length ? " campeao" : "")} id="vir-hero">
        {titulos.length > 0 && <span className="vir-taca" aria-hidden="true">🏆</span>}
        <Escudo k={car.club} z={64} />
        <b className="vir-pos"><span className="num">{previa.pos}º</span> lugar</b>
        <span>{D.LG[previa.lg]?.n} {previa.ano} · {previa.linha?.pts ?? "—"} pontos{previa.linha ? ` · ${previa.linha.v}V ${previa.linha.e}E ${previa.linha.d}D` : ""}</span>
        {titulos.length > 0 && <span className="vir-titulos" id="vir-titulos">{titulos.map((t) => <i key={t}>🏆 {t}</i>)}</span>}
        {previa.subiu && <span className="vir-selo sobe">⬆️ Acesso: {D.LG[previa.proximaLiga].n}</span>}
        {previa.caiu && <span className="vir-selo desce">⬇️ Rebaixado: {D.LG[previa.proximaLiga].n}</span>}
      </div>

      {previa.campanhas.length > 0 && (
        <section className="sec">
          <h2><span>Copas</span></h2>
          <div className="card cmp-card">
            {previa.campanhas.map((c) => <div className="kv" key={c.id}><span>{c.nome}</span><span className={c.titulo ? "sobe" : "mute"}>{c.titulo ? "🏆 Campeão" : c.txt}</span></div>)}
          </div>
        </section>
      )}

      <section className="sec" id="vir-diretoria">
        <h2><span>Diretoria</span></h2>
        <div className={"card vir-veredito " + (av.demitido ? "demitido" : av.cumpriu ? "ok" : "nao")}>
          <span className="vir-obj"><small>Objetivo</small><b>{car.objetivo?.texto}</b><em>{av.cumpriu ? "✓ cumprido" : "✗ não cumprido"}</em></span>
          <span className="vir-conf"><small>Confiança</small><b className="num">{car.confianca}% → {av.conf}%</b><em className={av.delta >= 0 ? "sobe" : "desce"}>{av.delta >= 0 ? "+" : ""}{av.delta}</em></span>
          <p>{av.veredito}</p>
        </div>
      </section>

      <section className="sec">
        <h2><span>Destaques do elenco</span></h2>
        <div className="vir-destaques">
          {[["Artilheiro", d.artilheiro, (x) => `${x.g} gols`], ["Garçom", d.garcom, (x) => `${x.a} assistências`], ["Melhor nota", d.melhor, (x) => x.nota.toFixed(2).replace(".", ",")]].map(([t, x, f]) => x && (
            <div className="card vir-dest" key={t}><small>{t}</small><Avatar p={x.p} z={48} /><b>{short(x.p.n)}</b><span className="num">{f(x)}</span></div>
          ))}
        </div>
      </section>

      <section className="sec" id="vir-financas">
        <h2><span>Finanças da temporada</span></h2>
        <div className="card cmp-card">
          <div className="kv"><span>TV, patrocínio e bilheteria</span><span className="num sobe">+{dinheiro(fin.tv)}</span></div>
          <div className="kv"><span>Premiação da liga ({previa.pos}º)</span><span className="num sobe">+{dinheiro(fin.premio)}</span></div>
          {fin.copas > 0 && <div className="kv"><span>Premiação das copas</span><span className="num sobe">+{dinheiro(fin.copas)}</span></div>}
          <div className="kv"><span>Folha salarial</span><span className="num desce">−{dinheiro(fin.folha)}</span></div>
          <div className="kv tot"><span>Saldo</span><span className="num" style={{ color: fin.saldo >= 0 ? "var(--pos)" : "var(--neg)" }}>{fin.saldo >= 0 ? "+" : "−"}{dinheiro(Math.abs(fin.saldo))}</span></div>
        </div>
      </section>
    </>
  );
}

function Evolucao({ previa, promover, alternar }) {
  const ord = [...previa.evolucao].sort((a, b) => b.para - b.de - (a.para - a.de));
  const sobem = ord.filter((x) => x.para > x.de).slice(0, 6), caem = ord.filter((x) => x.para < x.de).reverse().slice(0, 6);
  const Linha = ({ x }) => (
    <div className="vir-evo" key={x.p.id}>
      <Foto p={x.p} z={30} />
      <span className="vir-nome">{short(x.p.n)}<small><Pos pos={x.p.pos} /> {x.a} anos</small></span>
      <span className="num vir-evo-n">{x.de} → <b className={x.para > x.de ? "sobe" : "desce"}>{x.para}</b></span>
    </div>
  );
  return (
    <>
      <div className="vir-evos">
        <section className="sec"><h2><span>Evoluíram</span></h2><div className="card vir-lista" id="vir-sobem">{sobem.length ? sobem.map((x) => <Linha x={x} key={x.p.id} />) : <p className="empty">Ninguém.</p>}</div></section>
        <section className="sec"><h2><span>Caíram</span></h2><div className="card vir-lista" id="vir-caem">{caem.length ? caem.map((x) => <Linha x={x} key={x.p.id} />) : <p className="empty">Ninguém.</p>}</div></section>
      </div>
      {previa.aposentadorias.length > 0 && (
        <section className="sec" id="vir-aposentadorias">
          <h2><span>Aposentadorias</span><span>{previa.aposentadorias.length}</span></h2>
          <div className="card vir-lista">{previa.aposentadorias.map((x) => <div className="vir-evo" key={x.p.id}><Foto p={x.p} z={30} /><span className="vir-nome">{x.p.n}<small>pendura as chuteiras aos {x.idade} anos</small></span><span className="vir-adeus" aria-hidden="true">👋</span></div>)}</div>
        </section>
      )}
      <section className="sec" id="vir-base">
        <h2><span>Promessas da base</span><span>promova as que quiser</span></h2>
        <div className="vir-base">
          {previa.base.map((b) => {
            const on = promover.has(b.id);
            return (
              <button className={"card vir-joia" + (on ? " on" : "")} key={b.id} id={"vir-base-" + b.id} aria-pressed={on} onClick={() => alternar(b.id)}>
                <span className="face ini vir-joia-ini">{b.n.split(" ").map((w) => w[0]).slice(0, 2).join("")}</span>
                <b>{b.n}</b>
                <small><Pos pos={b.pos} /> {b.a} anos · {b.nat}</small>
                <span className="vir-joia-n"><Ovr p={{ ovr: b.ovr }} /><span className="vir-estrelas" title="Potencial">{estrelas(b.estrelas)}</span></span>
                <span className="vir-joia-acao">{on ? "✓ Promovido" : "Promover"}</span>
              </button>
            );
          })}
        </div>
        <p className="mute vir-nota">★★★ = joia: tende a evoluir rápido. Promovidos entram no elenco com contrato de 3 anos.</p>
      </section>
      {previa.saemDaBase?.length > 0 && (
        <section className="sec" id="vir-sai-base">
          <h2><span>Saem da base (sub-20)</span><span>{previa.saemDaBase.length}</span></h2>
          <div className="card vir-lista">
            {previa.saemDaBase.map((x) => (
              <div className="vir-evo" key={x.id}>
                {D.BYID[x.id] ? <Foto p={D.BYID[x.id]} z={30} /> : null}
                <span className="vir-nome">{x.n}<small><Pos pos={x.pos} /> completa {x.a} anos sem subir ao profissional</small></span>
                <Ovr p={{ ovr: x.ovr }} />
              </div>
            ))}
          </div>
          <p className="mute vir-nota">Quem não sobe até os 21 anos deixa a base no começo da próxima temporada. Para ficar com algum, suba-o na aba Base do Elenco antes de encerrar a temporada.</p>
        </section>
      )}
    </>
  );
}
