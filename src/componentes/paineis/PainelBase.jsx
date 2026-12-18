// Painel de um jogador da base (sub-20) do próprio clube: "Subir para o profissional" ou, para quem já subiu neste
// plano, "Voltar para a base" (só enquanto a temporada não começou no simulador).
import { BotaoComparar } from "./PainelEscolher.jsx";
import { D } from "../../logica/dados.js";
import { POSN } from "../../logica/constantes.js";
import { ctrTxt } from "../../logica/formato.js";
import { contratoNoProfissional, foiPromovido, naBase, numeroNoProfissional } from "../../logica/base.js";
import { elencoAtual } from "../../logica/elenco.js";
import { lerSim } from "../../logica/simulacao/temporada.js";
import { Cabecalho } from "../Painel.jsx";
import { Foto } from "../Imagens.jsx";
import { Valor } from "../Jogador.jsx";
import { Atributos, Fatos, Estatisticas } from "./comum.jsx";

// A temporada do plano já começou no simulador? (aí quem subiu não volta mais para a base)
export function temporadaComecou(planoId) {
  const e = planoId ? lerSim(planoId) : null;
  return !!e && ((e.dataAtual || 0) > 0 || (e.rodadaAtual || 0) > 0);
}

export default function PainelBase({ app, id }) {
  const p = D.BYID[id];
  if (!p || !p.sub20) return null;
  const { plano } = app;
  const subiu = foiPromovido(plano, p);
  const L = D.LG[D.CL[plano.club].lg];
  const comecou = temporadaComecou(app.planoId);
  const num = subiu ? numeroNoProfissional(plano, p, elencoAtual(plano)) : null;
  return (
    <>
      <Cabecalho icone={<Foto p={p} z={56} />} titulo={p.n} sub={(POSN[p.pos] || p.pos) + " · " + (subiu ? "subiu da base" : "base (sub-20)") + " · " + D.CL[p.club].n} onFechar={app.fecharPainel} />
      <Fatos p={p} />
      <Atributos p={p} />
      <BotaoComparar app={app} p={p} />
      <Estatisticas p={p} />
      {subiu ? (
        <>
          <p className="note" id="base-info">
            No profissional{num ? ` com a camisa ${num}` : ""}, contrato até {ctrTxt(contratoNoProfissional(p, L))}, valor <Valor p={p} />. Não custou nada ao caixa.
          </p>
          {comecou
            ? <p className="mute" id="base-comecou" style={{ fontSize: 13 }}>A temporada já começou no simulador: ele não volta mais para a base.</p>
            : <button className="btn" id="voltar-base" style={{ width: "100%", marginTop: 8 }} onClick={() => app.voltarParaBase(p.id)}>Voltar para a base</button>}
        </>
      ) : naBase(p) ? (
        <>
          <p className="note" id="base-info">
            Ao subir, ele entra no elenco principal sem custo, com valor <Valor p={p} />, contrato até {ctrTxt(contratoNoProfissional(p, L))} e o número livre mais perto do {p.num || "30"}. Passa a contar no total do elenco, no limite de estrangeiros, na escalação e no simulador.
          </p>
          <button className="btn pri" id="subir-base" style={{ width: "100%", marginTop: 8 }} onClick={() => app.subirDaBase(p.id)}>Subir para o profissional</button>
        </>
      ) : null}
    </>
  );
}
