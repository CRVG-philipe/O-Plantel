// Aba Elenco: o elenco do clube por setor, com quem chega no topo de cada seção,
// e no fim os jogadores emprestados a outros clubes (que não contam no elenco).
// No topo, a chave "Profissional | Base (sub-20)": a base mostra os jogadores sub-20 do clube (public/base-sub20.json,
// carregado ao abrir), do maior overall para o menor, com filtro por posição. Tocar num deles abre o painel com
// "Subir para o profissional"; quem subiu aparece no setor dele, com o selo "Sobe da base".
// Mesmo visual do Mercado: anel e selo na cor do setor, bandeira e selo da nota.
import { useEffect, useState } from "react";
import { D } from "../logica/dados.js";
import { CHIPS, SECT, ORDER, corDoSetor } from "../logica/constantes.js";
import { baseDoClube, contratoNoProfissional, numeroNoProfissional, promovidos, temBase } from "../logica/base.js";
import { ctrTxt } from "../logica/formato.js";
import { dinheiro } from "../logica/dinheiro.js";
import { elencoAtual, elencoOriginal, emprestadosFora, jogador, recebido, situacao, situacaoEmp, voltam } from "../logica/elenco.js";
import { Avatar, Ovr, Bandeiras, MiniStats, Nota, Pos, Valor } from "./Jogador.jsx";
import { Rolavel } from "./Mercado.jsx";
import { EstrangeirosNoElenco } from "./Estrangeiros.jsx";

export default function Elenco({ app }) {
  const [modo, setModo] = useState("pro"); // "pro" (profissional) ou "base" (sub-20)
  const criado = !!D.CL[app.plano.club].criado;
  useEffect(() => { if (modo === "base") app.pedirBase(); }, [modo]); // eslint-disable-line
  const nBase = D.BASE ? baseDoClube(app.plano.club, app.plano).length : null;
  return (
    <section className="panel on" id="p-elenco">
      {!criado && (
        <div className="elenco-modo" role="group" aria-label="Profissional ou base">
          <button id="elenco-pro" aria-pressed={modo === "pro"} onClick={() => setModo("pro")}>Profissional</button>
          <button id="elenco-base" aria-pressed={modo === "base"} onClick={() => setModo("base")}>Base (sub-20){nBase ? <small>{nBase}</small> : null}</button>
        </div>
      )}
      {modo === "base" && !criado ? <Base app={app} /> : <Profissional app={app} />}
    </section>
  );
}

function Profissional({ app }) {
  const { plano } = app;
  // Saiu do elenco: vendido, emprestado, liberado ou (recebido por empréstimo) devolvido
  const saiu = (id) => situacao(plano, id).s !== "fica" || situacaoEmp(plano, id).s === "devolver";
  const proprios = elencoOriginal(plano);
  const voltando = voltam(plano);
  const fora = emprestadosFora(plano).filter((o) => situacaoEmp(plano, o.id).s !== "voltar");
  const sobem = promovidos(plano);
  return (
    <>
      <p className="hint">Toque em um jogador para decidir se ele fica, é vendido, emprestado ou liberado.</p>
      <div className="card est-card"><EstrangeirosNoElenco plano={plano} /></div>
      {D.CL[plano.club].criado && !proprios.length && !plano.ins.length && (
        <div className="card vazio-criado" id="time-vazio">
          <p>Seu time começa vazio. Contrate jogadores pelo Mercado; o caixa é o limite.</p>
          <button className="btn pri" onClick={() => app.irPara("mercado")}>Ir ao Mercado</button>
        </div>
      )}
      {SECT.map(([titulo, ps]) => {
        // Quem fica primeiro, depois quem sai; dentro disso, por posição e valor
        const o = proprios.filter((p) => ps.includes(p.pos)).sort((a, b) => saiu(a.id) - saiu(b.id) || ORDER.indexOf(a.pos) - ORDER.indexOf(b.pos) || b.v - a.v);
        const chegam = plano.ins.filter((m) => ps.includes(jogador(plano, m.id).pos));
        const voltamAqui = voltando.filter((m) => ps.includes(m.p.pos));
        const sobemAqui = sobem.filter((p) => ps.includes(p.pos));
        const total = o.filter((p) => !saiu(p.id)).length + chegam.length + voltamAqui.length + sobemAqui.length;
        return (
          <div className="sec" key={titulo}>
            <h2><span><i className="ponto" style={{ background: corDoSetor(ps[0]) }}></i>{titulo}</span><span>{total}</span></h2>
            <div className="card">
              {chegam.map((m) => <LinhaChegada key={m.id} app={app} m={m} />)}
              {sobemAqui.map((p) => <LinhaPromovido key={p.id} app={app} p={p} />)}
              {voltamAqui.map((m) => <LinhaEmprestado key={m.p.id} app={app} item={emprestadosFora(plano).find((x) => x.id === m.p.id)} />)}
              {o.map((p) => <LinhaPropria key={p.id} app={app} p={p} />)}
            </div>
          </div>
        );
      })}
      {fora.length > 0 && (
        <div className="sec" id="emprestados">
          <h2><span>Emprestados a outros clubes ({fora.length})</span><span className="mute">não contam no elenco</span></h2>
          <div className="card">
            {fora.map((item) => <LinhaEmprestado key={item.id} app={app} item={item} />)}
          </div>
        </div>
      )}
    </>
  );
}

// Aba Base (sub-20): os jogadores da base do clube, com filtro por posição
function Base({ app }) {
  const { plano } = app;
  const [chip, setChip] = useState(0);
  if (app.baseOk === "erro") return <div className="card base-vazia" id="base-erro">Não foi possível carregar a base. Verifique a conexão e abra esta aba de novo.</div>;
  if (!D.BASE) return <div className="card base-vazia" id="base-carregando">Carregando a base…</div>;
  if (!temBase(plano.club)) return <div className="card base-vazia" id="base-indisponivel">Base não disponível para este clube.</div>;
  const todos = baseDoClube(plano.club, plano);
  const ps = CHIPS[chip][1];
  const lista = todos.filter((p) => !ps || ps.includes(p.pos));
  const sobem = promovidos(plano);
  return (
    <div id="p-base">
      <p className="hint">Jogadores sub-20 do {D.CL[plano.club].n}. Toque em um para subir para o profissional: ele entra no elenco sem custo e conta em tudo (elenco, estrangeiros, escalação e simulador).</p>
      <Rolavel id="base-pos">
        {CHIPS.map(([nome], i) => <button key={nome} aria-pressed={chip === i} onClick={() => setChip(i)}>{nome}</button>)}
      </Rolavel>
      {sobem.length > 0 && <p className="mute" id="base-subiram" style={{ fontSize: 13 }}>{sobem.length === 1 ? "1 jogador subiu" : sobem.length + " jogadores subiram"} para o profissional neste plano (aparecem no Profissional, com o selo "Sobe da base").</p>}
      <div className="sec">
        <h2><span>Base (sub-20)</span><span>{lista.length}</span></h2>
        {lista.length ? (
          <div className="card" id="base-lista">{lista.map((p) => <LinhaBase key={p.id} app={app} p={p} />)}</div>
        ) : <div className="card base-vazia">{todos.length ? "Ninguém nesta posição." : "Ninguém na base."}</div>}
      </div>
    </div>
  );
}

function LinhaBase({ app, p }) {
  return (
    <button className="row" id={"base-" + p.id} onClick={() => app.abrirPainel("base", { id: p.id })}>
      <Avatar p={p} z={42} /><Ovr p={p} />
      <div className="mid">
        <div className="nm">{p.n}<Bandeiras p={p} /></div>
        <div className="sub meta"><Pos pos={p.pos} />{p.num ? "#" + p.num + " · " : ""}{p.a} anos</div>
        <MiniStats p={p} />
      </div>
      <div className="rt"><div className="v num"><Valor p={p} /></div><span className="pill base">Subir</span></div>
    </button>
  );
}

// Jogador que subiu da base neste plano (no setor dele, com o número no profissional)
function LinhaPromovido({ app, p }) {
  const num = numeroNoProfissional(app.plano, p, elencoAtual(app.plano));
  return (
    <button className="row" id={"sobe-" + p.id} onClick={() => app.abrirPainel("base", { id: p.id })}>
      <Avatar p={p} z={42} /><Ovr p={p} />
      <div className="mid">
        <div className="nm">{p.n}<Bandeiras p={p} /></div>
        <div className="sub meta"><Pos pos={p.pos} />{num ? "#" + num + " · " : ""}{p.a} anos<span className="pt"></span>contrato até {ctrTxt(contratoNoProfissional(p, D.LG[D.CL[app.plano.club].lg]))}</div>
      </div>
      <Nota st={p.st} className="so-largo" />
      <div className="rt"><div className="v num"><Valor p={p} /></div><span className="pill base">Sobe da base</span></div>
    </button>
  );
}

// Jogador do elenco original (com etiqueta se foi vendido/emprestado/liberado).
// Se veio emprestado de outro clube: linha "Emprestado · <dono> até <mês/ano>" e etiqueta se foi devolvido ou comprado.
function LinhaPropria({ app, p }) {
  const st = situacao(app.plano, p.id);
  const emp = recebido(app.plano, p) ? situacaoEmp(app.plano, p.id) : null;
  const pill = st.s === "vende" ? <span className="pill out">Vendido {dinheiro(+st.fee || 0)}</span>
    : st.s === "empresta" ? <span className="pill loan">Emprestado</span>
    : st.s === "libera" ? <span className="pill loan">Liberado</span>
    : emp?.s === "devolver" ? <span className="pill loan">Devolvido</span>
    : emp?.s === "comprar" ? <span className="pill in">Comprado {dinheiro(+emp.fee || 0)}</span> : null;
  const saiu = st.s !== "fica" || emp?.s === "devolver";
  return (
    <button className={"row" + (saiu ? " gone" : "")} onClick={() => app.abrirJogador(p.id)}>
      <Avatar p={p} z={42} /><Ovr p={p} />
      <div className="mid">
        <div className="nm">{p.n}<Bandeiras p={p} /></div>
        <div className="sub meta">
          <Pos pos={p.pos} />{p.num ? "#" + p.num + " · " : ""}{p.a} anos
          {p.end26 && !emp && <><span className="pt"></span><span className="w">contrato até {ctrTxt(p.ctr)}</span></>}
        </div>
        {emp && emp.s !== "comprar" && <div className="sub emp-linha">Emprestado · {p.emp.de.n} até {ctrTxt(p.emp.ate)}</div>}
      </div>
      <Nota st={p.st} className="so-largo" />
      <div className="rt"><div className="v num"><Valor p={p} /></div>{pill}</div>
    </button>
  );
}

// Jogador contratado (com o mini escudo do clube de onde veio)
function LinhaChegada({ app, m }) {
  const p = jogador(app.plano, m.id);
  return (
    <button className="row" onClick={() => app.abrirJogador(p.id)}>
      <Avatar p={p} z={42} clube={p.club !== "NOVO" ? p.club : null} /><Ovr p={p} />
      <div className="mid">
        <div className="nm">{p.n}<Bandeiras p={p} /></div>
        <div className="sub meta"><Pos pos={p.pos} />{p.a} anos<span className="pt"></span>{p.club === "NOVO" ? "criado por você" : "veio do " + D.CL[p.club].n}</div>
      </div>
      <Nota st={p.st} className="so-largo" />
      <div className="rt">
        <div className="v num"><Valor p={p} /></div>
        <span className="pill in">Chega · {m.type === "emprestimo" ? "empréstimo" : m.fee ? dinheiro(m.fee) : "grátis"}</span>
      </div>
    </button>
  );
}

// Jogador emprestado a outro clube: onde está e até quando (ou "Volta de empréstimo" / "Vendido")
function LinhaEmprestado({ app, item }) {
  const { p, para, ate } = item;
  const x = situacaoEmp(app.plano, p.id);
  const pill = x.s === "voltar" ? <span className="pill in">Volta de empréstimo</span>
    : x.s === "vender" ? <span className="pill out">Vendido {dinheiro(+x.fee || 0)}</span> : null;
  return (
    <button className={"row" + (x.s === "vender" ? " gone" : "")} onClick={() => app.abrirJogador(p.id)}>
      <Avatar p={p} z={42} clube={!p.avulso && D.CL[p.club] ? p.club : null} /><Ovr p={p} />
      <div className="mid">
        <div className="nm">{p.n}<Bandeiras p={p} /></div>
        <div className="sub meta"><Pos pos={p.pos} />{p.a ? p.a + " anos" : ""}<span className="pt"></span>{x.s === "voltar" ? "voltou do " : "no "}{para.n || "outro clube"}</div>
        {x.s !== "voltar" && <div className="sub emp-linha">Emprestado até {ctrTxt(ate)}</div>}
      </div>
      <Nota st={p.st} className="so-largo" />
      <div className="rt"><div className="v num"><Valor p={p} /></div>{pill}</div>
    </button>
  );
}
