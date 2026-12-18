// Tela de quem abriu um link de plano (#plano=...): mostra o plano (campinho, números, quem chega e quem sai)
// e deixa salvar uma cópia nos próprios planos. Nada muda nos planos da pessoa até ela tocar em "Salvar".
// Usa a mesma moldura das telas de escolha (fundo na cor do clube, linhas de campo).
import { useMemo } from "react";
import { D } from "../logica/dados.js";
import { corDoSetor } from "../logica/constantes.js";
import { dadosDoCartao } from "../logica/compartilhar.js";
import { dinheiro } from "../logica/dinheiro.js";
import { corDeFundo, short } from "../logica/formato.js";
import { Moldura } from "./EscolhaClube.jsx";
import { Escudo, Foto } from "./Imagens.jsx";
import { fmtForca } from "./Time.jsx";

const COR_ERRO = "#2a2d33";
const MAX_LISTA = 6;

function rotulo(m) {
  if (m.tipo === "emprestimo") return "empréstimo";
  if (m.tipo === "livre") return "livre";
  if (m.tipo === "volta") return "volta de empréstimo";
  if (m.tipo === "base") return "da base";
  if (m.tipo === "empresta") return "emprestado";
  if (m.tipo === "libera") return "liberado";
  if (m.tipo === "devolve") return "devolvido";
  return m.fee ? dinheiro(+m.fee) : m.tipo === "compra" ? "grátis" : "—";
}

function Lista({ id, titulo, lista, classe }) {
  return (
    <div className={"rec-lista " + classe} id={id}>
      <h2><span>{titulo}</span><span>{lista.length}</span></h2>
      {lista.length ? (
        <ul>
          {lista.slice(0, MAX_LISTA).map((m) => (
            <li key={m.p.id}>
              <Foto p={m.p} z={30} />
              <span className="rec-nome">{m.p.n}</span>
              <span className="rec-valor">{rotulo(m)}</span>
            </li>
          ))}
          {lista.length > MAX_LISTA && <li className="rec-mais">+ {lista.length - MAX_LISTA} outros</li>}
        </ul>
      ) : <p className="rec-vazio">Ninguém</p>}
    </div>
  );
}

export default function PlanoRecebido({ app, recebido }) {
  const { plano, erro } = recebido;
  const dados = useMemo(() => (plano ? dadosDoCartao(plano, { nomePlano: plano.nome || "", criterio: app.criterio }) : null), [plano, app.criterio]);

  if (erro || !dados) {
    return (
      <Moldura cor={COR_ERRO} app={app}>
        <div className="rec-tela" id="plano-recebido">
          <p className="esc-rotulo">Link de plano</p>
          <h1 className="esc-titulo">Não deu para abrir este plano</h1>
          <p className="rec-aviso" id="erro-recebido">{erro || "O link está incompleto."}</p>
          <button className="esc-cta" style={{ color: COR_ERRO }} id="descartar-recebido" onClick={app.descartarRecebido}>Ir para o início</button>
        </div>
      </Moldura>
    );
  }

  const c = dados.clube, cor = corDeFundo(c);
  const { antes, depois } = dados.forca;
  const dif = antes != null && depois != null ? Math.round((depois - antes) * 10) / 10 : null;
  const jaTem = Object.values(app.db.plans || {}).filter((p) => p?.club === plano.club).length;

  return (
    <Moldura cor={cor} app={app}>
      <div className="rec-tela" id="plano-recebido">
        <p className="esc-rotulo">Plano compartilhado com você</p>
        <div className="rec-cab">
          <span className="rec-escudo"><Escudo k={dados.k} z={64} /></span>
          <div>
            <h1 className="esc-nome rec-clube">{c.n}</h1>
            <p className="esc-sub rec-sub">{[plano.nome, `${dados.liga.n} ${dados.temporada}`, dados.formacao].filter(Boolean).join(" · ")}</p>
          </div>
        </div>

        <div className="rec-campo" aria-label={`Time titular (${dados.formacao})`}>
          {dados.vagas.map((v, i) => (
            <div className="rec-vaga" key={i} style={{ left: v.x + "%", top: v.y + "%", "--anel": corDoSetor(v.vaga) }}>
              {v.p ? (
                <>
                  <span className="rec-foto"><Foto p={v.p} z={40} />{v.novo && <i className="rec-novo">NOVO</i>}</span>
                  <span className="rec-n">{short(v.p.n)}</span>
                </>
              ) : (
                <>
                  <span className="rec-foto rec-vazia" />
                  <span className="rec-n">vazio</span>
                </>
              )}
            </div>
          ))}
        </div>

        <div className="esc-cartoes rec-cartoes">
          <div className="esc-cartao" id="rec-forca">
            <b>{depois != null ? fmtForca(depois) : "—"}</b>
            <span>força{dif != null ? <> · <em className={dif > 0 ? "rec-sobe" : dif < 0 ? "rec-desce" : ""}>{dif > 0 ? "+" : dif < 0 ? "−" : "±"}{fmtForca(Math.abs(dif))}</em></> : ""}</span>
          </div>
          <div className="esc-cartao" id="rec-caixa"><b>{dinheiro(dados.caixa)}</b><span>caixa final</span></div>
          <div className="esc-cartao"><b><span className="rec-sobe">+{dados.chegam.length}</span> <span className="rec-desce">−{dados.saem.length}</span></b><span>chegam · saem</span></div>
        </div>

        <div className="rec-listas">
          <Lista id="rec-chegam" titulo="Chegam" lista={dados.chegam} classe="chegam" />
          <Lista id="rec-saem" titulo="Saem" lista={dados.saem} classe="saem" />
        </div>

        <div className="rec-acoes">
          <button className="esc-cta" style={{ color: cor }} id="salvar-recebido" onClick={app.salvarRecebido}>Salvar e abrir este plano</button>
          <button className="rec-agora-nao" id="descartar-recebido" onClick={app.descartarRecebido}>Agora não</button>
        </div>
        <p className="rec-nota">
          Ele entra nos seus planos como um plano novo do {c.n}
          {jaTem ? ` (você já tem ${jaTem === 1 ? "1 plano" : jaTem + " planos"} dele, que não mudam)` : ""}.
          {c.criado ? " O time criado do zero vem junto." : ""}
        </p>
      </div>
    </Moldura>
  );
}
