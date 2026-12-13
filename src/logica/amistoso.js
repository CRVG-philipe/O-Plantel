// Amistosos: um jogo entre dois lados quaisquer (um plano seu ou qualquer clube do mundo), com o mesmo motor,
// substituições, cartões, lance a lance e pênaltis do simulador da temporada (simulacao/).
//
// jogarAmistoso(A, B, { mando, penaltis, semente }) → partida pronta para o jogo ao vivo:
//   { clubes: [k casa, k fora], nomes: [casa, fora], ladoA (0 ou 1: em que lado do jogo está o A), jogo, narr, pen,
//     notas: [[id, lado, gols, assist, nota]], vencedor: 0 | 1 | null, semente }
//   jogo = [casa, fora, gols casa, gols fora, eventos, subs, cartões] (o formato dos resultados do simulador)
// A e B vêm de montarLado() (comparar.js). mando: "a" (A em casa), "b" (B em casa) ou "neutro".
// penaltis = true: empate vai para a disputa por pênaltis.
import { D } from "./dados.js";
import { jogarPartida } from "./simulacao/motor.js";
import { narrarJogo, narrarPenaltis } from "./simulacao/narracao.js";
import { disputarPenaltis, ladoDosPenaltis } from "./simulacao/penaltis.js";
import { misturar, mulberry32, novaSemente } from "./simulacao/aleatorio.js";
import { nomesDosLados } from "./comparar.js";
import { short } from "./formato.js";

export function jogarAmistoso(A, B, { mando = "a", penaltis = false, semente = novaSemente() } = {}) {
  const ladoA = mando === "b" ? 1 : 0;
  const lados = ladoA === 0 ? [A, B] : [B, A];
  const neutro = mando === "neutro";
  const nomes = (() => { const [na, nb] = nomesDosLados(A, B); return ladoA === 0 ? [na, nb] : [nb, na]; })();
  const extras = [...(A.custom || []), ...(B.custom || [])];
  const jogador = (id) => D.BYID[id] || extras.find((p) => p.id === id) || null;

  const rng = mulberry32(misturar(semente, "amistoso"));
  const r = jogarPartida(rng, lados[0].time, lados[1].time, neutro);
  const jogo = [lados[0].k, lados[1].k, r.gc, r.gf, r.eventos, r.subs, r.cartoes];

  // Lance a lance: as chaves "0" e "1" no lugar dos clubes (os dois lados podem ser do mesmo clube)
  const nomeDe = (x) => nomes[+x];
  const narrBase = narrarJogo(mulberry32(misturar(semente, "lances")), ["0", "1", ...jogo.slice(2)], lados.map((L) => L.time), jogador, nomeDe);
  let pen = null, narr = { ...narrBase, pen: null }, vencedor = r.gc > r.gf ? 0 : r.gf > r.gc ? 1 : null;
  if (penaltis && vencedor === null) {
    const d = disputarPenaltis(mulberry32(misturar(semente, "penaltis")), ladoDosPenaltis(lados[0].time), ladoDosPenaltis(lados[1].time));
    pen = { placar: d.placar, cob: d.cob, vence: d.vence };
    vencedor = d.vence;
    const goleiro = (lado) => { const g = lados[lado].time.onze.find((x) => x.p?.pos === "GOL")?.p; return g ? short(g.n) : "o goleiro"; };
    const fim = narrBase.lances.find((x) => x.marco === "fim");
    const lances = narrBase.lances.map((x) => (x === fim ? { ...x, txt: `Fim do tempo normal: ${nomes[0]} ${r.gc} × ${r.gf} ${nomes[1]}. A decisão vai para os pênaltis!` } : x));
    narr = { ...narrBase, lances: [...lances, ...narrarPenaltis(mulberry32(misturar(semente, "lances-pen")), pen, jogador, nomeDe, "0", "1", goleiro)], pen };
  }
  return { clubes: [lados[0].k, lados[1].k], nomes, ladoA, jogo, narr, pen, notas: r.jogadores, vencedor, semente, jogador };
}

// Melhor em campo: maior nota (desempate: gols + assistências)
export function melhorEmCampo(partida) {
  const l = [...partida.notas].sort((a, b) => b[4] - a[4] || b[2] + b[3] - (a[2] + a[3]));
  return l[0] ? { p: partida.jogador(l[0][0]), lado: l[0][1], nota: l[0][4], g: l[0][2], a: l[0][3] } : null;
}

// ---------- Histórico (os últimos 12 amistosos, no navegador) ----------
const CHAVE = "plantel:amistosos";
export const MAX_HISTORICO = 12;
export function lerHistorico() {
  try { const l = JSON.parse(localStorage.getItem(CHAVE)); return Array.isArray(l) ? l : []; } catch (e) { return []; }
}
// Guarda o resultado do ponto de vista de A: { quando, a: {k, nome, sub}, b: {...}, gols: [A, B], pen: [A, B] | null, mando }
export function guardarNoHistorico(A, B, partida, mando) {
  const { jogo, ladoA, pen } = partida;
  const gA = ladoA === 0 ? jogo[2] : jogo[3], gB = ladoA === 0 ? jogo[3] : jogo[2];
  const pA = pen ? (ladoA === 0 ? pen.placar : [pen.placar[1], pen.placar[0]]) : null;
  const item = { quando: Date.now(), a: { k: A.k, nome: A.nome, sub: A.sub }, b: { k: B.k, nome: B.nome, sub: B.sub }, gols: [gA, gB], pen: pA, mando };
  const l = [item, ...lerHistorico()].slice(0, MAX_HISTORICO);
  try { localStorage.setItem(CHAVE, JSON.stringify(l)); } catch (e) { /* sem espaço: segue */ }
  return l;
}
export function limparHistorico() {
  try { localStorage.removeItem(CHAVE); } catch (e) { /* segue */ }
}
