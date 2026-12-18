// Modo carreira: várias temporadas seguidas com o mesmo técnico (você).
//
// Guardado em "plantel:carreiras" = { "<id>": carreira }. O plano da temporada em andamento fica no plantel:v2, com
// id = id da carreira e o campo "carreira" (ele não aparece nas listas de planos comuns). O simulador da temporada é o
// de sempre (plantel:sim, pela mesma chave).
//
// Uma carreira:
//   id, tecnico, club (clube atual), clubeInicial, criadaEm, temporada (1, 2, ...), liga (a liga desta temporada)
//   objetivo { tipo, texto, meta, previsto }  confianca (0–100)
//   ligas { lg: [clubes] }   composição das ligas acompanhadas (acesso e rebaixamento simulados)
//   tabelas { lg: [clubes na ordem final] } da temporada anterior (vagas nas copas)
//   rebaixados [clubes], finais { final_lib_2026: { vence }... } campeões da temporada anterior (vagas extras)
//   campeoes { "<confederação>:<ano>": clube, "INT:<ano>", "MUN:<ano>" } campeões continentais e mundiais de cada ano da
//     carreira (os representantes da Copa Intercontinental de cada temporada, a Libertadores e a Champions simuladas):
//     a Copa do Mundo de Clubes (2029, 2033...) é montada com eles
//   entraram / sairam { lg: [{ k, de|para, tipo }] } para o quadro "Quem chega e quem sai" do simulador
//   mundo { transf: { id: clube } }, contratos { id: "AAAA-MM" }, bonus { id: pontos de overall }, base [jovens]
//   historico [temporadas], trofeus [{ t, ano, nome, club }], lendas { id: { n, j, g, a, club } }, noticias [textos]
//   caixa (orçamento da temporada em andamento), versaoMundo
//
// A virada de temporada tem duas partes: prepararVirada (calcula tudo sem mudar nada: classificação, objetivo,
// finanças, outras ligas, acesso e rebaixamento, contratos, evolução, base, propostas, notícias) e concluirVirada
// (aplica as escolhas da pessoa e devolve a carreira e o plano da temporada seguinte).
import { D } from "../dados.js";
import { NEED, SETOR } from "../constantes.js";
import { calcularDinheiro } from "../dinheiro.js";
import { elencoAtual, novoPlano } from "../elenco.js";
import { caixaSugerido } from "../times.js";
import { misturar, mulberry32 } from "../simulacao/aleatorio.js";
import { forcaRapida, idsDoPlano } from "../simulacao/escalar.js";
import { sortearPlacar } from "../simulacao/motor.js";
import { classificacao, fecharRodada, garantirRodada, montarEsqueleto, titulos } from "../simulacao/formatos.js";
import { comporLiga, contextoProjecao, pares, resolverPendencias, rotuloLiga } from "../simulacao/composicao.js";
import { CONFEDS, campanhaCopa, campeaoCopa, copasDaLiga, defCopa, nomeCopa, participantesDe } from "../simulacao/copas.js";
import { valorDoElenco } from "../simulacao/mercadoIA.js";
import { esqCopa, nomeClube, tabelaAtual, timeDe, titulosDe } from "../simulacao/temporada.js";
import { formatoDa } from "../simulacao/formatos.js";
import { baseDoClube, IDADE_MAX_BASE } from "../base.js";
import { dadosOriginais, nomeDaBase, potencial, sincronizarMundo, trajetoria, valorDoJovem } from "./mundo.js";

// Número entre 0 e 1, sempre o mesmo para os mesmos argumentos. O "embaralhamento final" (fmix32, do MurmurHash3)
// garante que ids quase iguais ("T42-3" e "T42-4") deem números bem diferentes (o misturar sozinho daria quase iguais).
const fmix = (h) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
const h01 = (...x) => fmix(misturar(...x)) / 4294967296;

// ---------- Guardar ----------
const CHAVE = "plantel:carreiras";
export function lerCarreiras() {
  try { const x = JSON.parse(localStorage.getItem(CHAVE)); return x && typeof x === "object" ? x : {}; } catch (e) { return {}; }
}
export function salvarCarreiras(c) {
  try { localStorage.setItem(CHAVE, JSON.stringify(c)); } catch (e) { /* sem espaço: segue */ }
}

// ---------- Rótulos ----------
// Ano da temporada t de uma liga: "2027", "2028"... (calendário anual) ou "2027/28", "2028/29"...
export function anoDaTemporada(lg, t) {
  const cal = D.LG[lg]?.cal, a = 2026 + t;
  return cal ? String(a) : `${a}/${String((a + 1) % 100).padStart(2, "0")}`;
}

// ---------- Vagas de acesso e rebaixamento de uma liga ----------
const parSite = (p) => D.LG[p.de] && p.para && D.LG[p.para];
export function vagasAcesso(lg) { return pares().filter((p) => p.de === lg && p.tipo === "acesso" && parSite(p)).reduce((s, p) => s + p.n, 0); }
export function vagasQueda(lg) {
  const n = pares().filter((p) => p.de === lg && p.tipo !== "acesso").reduce((s, p) => s + p.n, 0);
  return n || formatoDa(lg).rebaixamento?.n || 0;
}

// Ligas ligadas por acesso/rebaixamento (o "país" da liga): BRA → BRA, BRB, BRC
export function piramide(lg) {
  const vistas = new Set([lg]), fila = [lg];
  while (fila.length) {
    const x = fila.shift();
    for (const p of pares()) {
      if (!parSite(p)) continue;
      const y = p.de === x ? p.para : p.para === x ? p.de : null;
      if (y && !vistas.has(y)) { vistas.add(y); fila.push(y); }
    }
  }
  return [...vistas];
}
// Trocas entre duas ligas: { cima, baixo, n } (n = o mínimo entre os que caem e os que sobem, para os tamanhos ficarem iguais)
function trocasDaPiramide(ligas) {
  const out = [];
  for (const p of pares()) {
    if (p.tipo !== "rebaixamento" || !parSite(p) || !ligas.includes(p.de) || !ligas.includes(p.para)) continue;
    const sobe = pares().find((q) => q.tipo === "acesso" && q.de === p.para && q.para === p.de);
    const n = Math.min(p.n, sobe?.n || 0);
    if (n > 0) out.push({ cima: p.de, baixo: p.para, n });
  }
  return out;
}

// ---------- Objetivo da diretoria ----------
// Pela força do elenco entre os clubes da liga (previsto = posição pela força)
export function objetivoDaTemporada(k, lg, clubes) {
  const n = clubes.length || 1;
  const ordem = [...clubes].sort((a, b) => forcaRapida(b) - forcaRapida(a));
  const r = Math.max(1, ordem.indexOf(k) + 1);
  const div = D.LG[lg]?.div || 1, nAc = vagasAcesso(lg), nQ = vagasQueda(lg);
  if (div >= 2 && nAc && r <= nAc + 3) return { tipo: "acesso", texto: "Conseguir o acesso", meta: nAc, previsto: r };
  if (r <= 2) return { tipo: "titulo", texto: "Brigar pelo título (terminar até o 2º)", meta: 2, previsto: r };
  const topo = Math.max(4, Math.round(n * 0.25));
  if (r <= topo) return { tipo: "topo", texto: `Terminar entre os ${topo} primeiros`, meta: topo, previsto: r };
  const meio = Math.round(n * 0.6);
  if (r <= meio) return { tipo: "meio", texto: `Campanha segura (até o ${meio}º)`, meta: meio, previsto: r };
  return { tipo: "fugir", texto: "Não cair", meta: n - (nQ || 3), previsto: r };
}

// ---------- Criar ----------
// Orçamento inicial: parte do valor do elenco e da média da liga
export function orcamentoInicial(k) {
  const c = D.CL[k], valor = D.ALL.filter((p) => p.club === k).reduce((s, p) => s + (p.v || 0), 0);
  const x = 0.12 * valor + 0.12 * caixaSugerido(c.lg);
  return x >= 10 ? Math.round(x) : Math.round(x * 10) / 10;
}

// Liga real do clube em 2027 (a 1ª temporada da carreira): com o acesso/rebaixamento de 2026 já confirmado
// (ex.: o Botafogo caiu em 2026 e joga a Série B em 2027). Vagas ainda em aberto não contam aqui.
export function ligaDe2027(k) {
  const lg0 = D.CL[k].lg;
  const par = pares().find((p) => p.de === lg0 && p.para && D.LG[p.para] && (p.confirmados || []).includes(k));
  return par ? par.para : lg0;
}
export function clubesDe2027(lg) {
  const r = comporLiga(lg, {}).clubes;
  return r.filter((k) => D.CL[k]);
}

export function novaCarreira({ club, tecnico = "", plano = null }) {
  const id = "C" + Date.now();
  const lg = D.CL[club].criado ? D.CL[club].lg : ligaDe2027(club);
  const clubes = clubesDe2027(lg);
  if (!clubes.includes(club)) clubes.push(club);
  const p = plano ? structuredClone(plano) : novoPlano(club);
  if (p.budget == null) p.budget = orcamentoInicial(club);
  p.carreira = id;
  p.nome = "Carreira";
  const car = {
    id, v: 1, tecnico: (tecnico || "").trim().slice(0, 30) || "Você", club, clubeInicial: club, criadaEm: Date.now(), temporada: 1, liga: lg,
    objetivo: objetivoDaTemporada(club, lg, clubes), confianca: 60, ligas: {}, tabelas: {}, rebaixados: [], finais: {}, campeoes: {}, entraram: {}, sairam: {},
    mundo: { transf: {} }, contratos: {}, bonus: {}, base: [], historico: [], trofeus: [], lendas: {}, versaoMundo: 0, caixa: p.budget,
    noticias: [`${(tecnico || "").trim() || "O novo técnico"} assume o ${D.CL[club].n} para a temporada ${anoDaTemporada(lg, 1)}.`],
  };
  return { car, plano: p };
}

// ---------- Temporada rápida de uma liga (só placares, com o formato dela) ----------
export function temporadaRapidaLiga(lg, clubes, forca, semente) {
  const E = montarEsqueleto(lg, clubes, semente);
  const rng = mulberry32(misturar(semente, "rapida", lg)), st = { agenda: [], chaves: {}, grupos: {}, resultados: [] };
  const sorteio = Object.fromEntries(clubes.map((k) => [k, h01("sorteio", semente, lg, k)]));
  for (let r = 0; r < E.total; r++) {
    const jogos = garantirRodada(st, E, r, sorteio);
    if (!jogos) break;
    st.resultados.push(jogos.map(([c, f, neutro]) => { const [a, b] = sortearPlacar(rng, forca(c), forca(f), !!neutro); return [c, f, a, b]; }));
    fecharRodada(st, E, r, Object.fromEntries(clubes.map((k) => [k, forca(k)])), () => rng());
  }
  const ordem = classificacao(st, E, sorteio).map((l) => l.k);
  const tit = titulos(st, E, sorteio).filter((x) => x.k);
  return { ordem, campeao: tit[0]?.k || ordem[0], titulos: tit };
}

// ---------- Destinos de quem sai (vendido, liberado, sem contrato) ----------
function destino(p, t, carClube, faixa) {
  const o = p.ovr ?? 60;
  const cands = D.CLUBS.filter((c) => c.k !== carClube && !c.criado && D.LG[c.lg]).filter((c) => { const f = forcaRapida(c.k); return f >= o + faixa[0] && f <= o + faixa[1]; });
  if (!cands.length) return D.CLUBS.filter((c) => c.k !== carClube && !c.criado).sort((a, b) => Math.abs(forcaRapida(a.k) - o) - Math.abs(forcaRapida(b.k) - o))[0].k;
  return cands[Math.floor(h01("destino", p.id, t) * cands.length)].k;
}

// ---------- Finanças da temporada ----------
const FASE = (txt) => (/Campeão/.test(txt) ? "titulo" : /Vice/.test(txt) ? "final" : /Semi/.test(txt) ? "semi" : /Quartas/.test(txt) ? "quartas" : /Oitavas|16/.test(txt) ? "oitavas" : "participou");
// Prêmio das copas: fração da média do valor dos elencos dos participantes da copa (c.ref); copas nacionais, da liga
const PREMIO_COPA = { continental: { titulo: 0.3, final: 0.18, semi: 0.1, quartas: 0.07, oitavas: 0.045, participou: 0.025 }, nacional: { titulo: 0.12, final: 0.07, semi: 0.04, quartas: 0.025, oitavas: 0.015, participou: 0.008 } };
// Receitas: TV/patrocínio/bilheteria (pela liga e pelo tamanho do clube), premiação da liga e das copas.
// TV/patrocínio = parte pela liga (ref) + 6% do valor do elenco (marca, patrocínio e torcida de clube grande).
// Despesa: folha salarial estimada (14% do valor do elenco). ref = média do valor dos elencos da liga.
export function financasDaTemporada({ lg, pos, n, campanhas, valorElenco }) {
  const ref = Math.max(5, caixaSugerido(lg));
  const porte = Math.max(0.5, Math.min(2.5, valorElenco / ref));
  const tv = 0.25 * ref * (0.6 + 0.4 * porte) + 0.06 * valorElenco;
  const premio = 0.15 * ref * Math.pow((n - pos) / Math.max(1, n - 1), 1.4) + (pos === 1 ? 0.05 * ref : 0);
  const copas = campanhas.filter((c) => !c.fora).reduce((s, c) => s + PREMIO_COPA[c.continental ? "continental" : "nacional"][FASE(c.txt)] * (c.continental ? c.ref || ref : ref), 0);
  const folha = 0.14 * valorElenco;
  const r = (x) => Math.round(x * 10) / 10;
  return { tv: r(tv), premio: r(premio), copas: r(copas), folha: r(folha), saldo: r(tv + premio + copas - folha) };
}

// ---------- Avaliação da diretoria ----------
export function avaliar(car, { pos, n, titulos: nTit, caiu, subiu }) {
  const ob = car.objetivo || { tipo: "meio", meta: Math.round(n * 0.6) };
  let delta = ob.tipo === "acesso" ? (subiu ? 22 : pos <= ob.meta + 2 ? -6 : -20) : Math.max(-30, Math.min(20, (ob.meta - pos) * 4));
  delta += nTit * 12;
  if (caiu) delta -= 30;
  const cumpriu = ob.tipo === "acesso" ? subiu : pos <= ob.meta;
  if (cumpriu && delta < 5) delta = 5;
  const conf = Math.max(0, Math.min(100, Math.round(car.confianca + delta)));
  const demitido = conf < 15;
  const veredito = demitido ? "A diretoria decidiu te demitir."
    : conf >= 85 ? "A diretoria está encantada com o seu trabalho."
      : cumpriu ? "Objetivo cumprido. A diretoria está satisfeita."
        : conf >= 40 ? "Objetivo não cumprido, mas a diretoria ainda confia em você."
          : "A diretoria está insatisfeita. Mais uma temporada ruim e você pode ser demitido.";
  return { cumpriu, delta, conf, demitido, veredito };
}

// ---------- Jogadores do seu clube: contrato, evolução ----------
// Contrato "de verdade" (sem a renovação automática dos clubes da IA): o renovado pela carreira ou o original
function contratoBruto(car, p) {
  if (car.contratos[p.id]) return car.contratos[p.id];
  if (p.base) return p.ctr;
  return dadosOriginais()?.jog.get(p.id)?.ctr ?? p.ctr;
}
const limite = (lg, t) => (D.LG[lg]?.cal ? `${2025 + t}-12` : `${2026 + t}-06`); // contrato que acaba antes da temporada t

// Overall de um jogador na temporada n (para mostrar a evolução antes de aplicar o mundo)
function ovrNa(car, p, n, bonusExtra = 0) {
  const b = car.base.find((x) => x.id === p.id);
  if (b) return trajetoria(b.id, b.ovr, b.v, b.a, n, (car.bonus[b.id] || 0) + bonusExtra, b.t0);
  // Jogador da base (sub-20): parte dos números reais dele (o objeto já está envelhecido no mundo da carreira)
  const o = dadosOriginais()?.jog.get(p.id) || p.orig || p;
  return trajetoria(p.id, o.ovr, o.v, o.a, n, (car.bonus[p.id] || 0) + bonusExtra);
}

// ---------- Virada: preparar (sem mudar nada) ----------
export function prepararVirada(car, estado, plano) {
  const t = car.temporada, k = car.club, lg = estado.liga;
  const ordemLiga = tabelaAtual(estado);
  const n = ordemLiga.length, pos = ordemLiga.findIndex((l) => l.k === k) + 1, linha = ordemLiga[pos - 1] || null;
  const titLiga = titulosDe(estado).filter((x) => x.k === k).map((x) => (x.extra ? `${x.nome}` : rotuloLiga(lg).replace(/\s+\d{4}(\/\d{2})?.*$/, "")));
  const ano = anoDaTemporada(lg, t);
  // Copas
  const campanhas = Object.keys(estado.copas || {}).filter((id) => defCopa(id)).map((id) => {
    const c = campanhaCopa(id, estado.copas[id], esqCopa(estado, id), k);
    // Referência do prêmio: a média do valor dos elencos dos participantes
    const part = participantesDe(id, estado.copas[id].part);
    const ref = part.length ? part.reduce((s, x) => s + valorDoElenco(x), 0) / part.length : 0;
    return { id, nome: nomeCopa(id), txt: c.txt, fora: !!c.fora, titulo: !!c.titulo, continental: (defCopa(id).premio || defCopa(id).tipo) === "continental", ref }; // Mundial de Clubes: prêmio de copa continental; Intercontinental: de copa nacional
  });
  const titCopas = campanhas.filter((c) => c.titulo).map((c) => c.nome.replace(/\s+\d{4}(\/\d{2})?$/, ""));
  const campeoesCopas = Object.fromEntries(Object.keys(estado.copas || {}).map((id) => [id, campeaoCopa(estado.copas[id], esqCopa(estado, id))]));
  // Campeões continentais e mundiais do ano (guardados na carreira para os mundiais seguintes): os representantes da
  // Copa Intercontinental, a Libertadores (ano fechado: a do próprio ano) e a Champions (europeia: termina no ano seguinte)
  const anoCar = 2027 + (D.ANO || 0), repsMundiais = {};
  const pInt = estado.copas?.INT?.part;
  if (pInt) for (const c of CONFEDS) if (pInt[c]?.[0]) repsMundiais[`${c}:${pInt.ano}`] = pInt[c][0];
  if (campeoesCopas.LIB && D.LG[lg]?.cal) repsMundiais[`conmebol:${anoCar}`] = campeoesCopas.LIB;
  if (campeoesCopas.UCL && !D.LG[lg]?.cal) repsMundiais[`uefa:${anoCar + 1}`] = campeoesCopas.UCL;
  for (const id of ["INT", "MUN"]) if (campeoesCopas[id]) repsMundiais[`${id}:${estado.copas[id].part.ano}`] = campeoesCopas[id];

  // Outras ligas: a pirâmide da liga do clube e as das copas da temporada seguinte (temporadas rápidas)
  const fora = idsDoPlano(plano), m = estado.mercadoIA || null;
  const forca = new Map();
  const forcaDe = (x, liga) => { if (!forca.has(x)) forca.set(x, timeDe(plano, x, liga, fora, m).forca); return forca.get(x); };
  // Clubes de cada liga nesta temporada: na 1ª, a composição real de 2027 (com o acesso e o rebaixamento de 2026, como o
  // simulador montou); depois, a da carreira
  const ctxReal = t === 1 ? contextoProjecao(estado.semente, estado.escolhas || {}) : null;
  const ligasAtuais = (x) => {
    if (x === lg) return estado.composicao.clubes;
    if (car.ligas[x]) return car.ligas[x];
    if (t === 1) return comporLiga(x, resolverPendencias([x], estado.semente, estado.escolhas || {}, ctxReal)).clubes;
    return D.CLUBS.filter((c) => c.lg === x).map((c) => c.k);
  };
  const ordens = { [lg]: ordemLiga.map((l) => l.k) }, campeoes = { [lg]: titulosDe(estado)[0]?.k || ordemLiga[0]?.k };
  const simular = (x) => {
    if (ordens[x] || !D.LG[x]) return;
    const clubes = ligasAtuais(x).filter((c) => D.CL[c]);
    if (clubes.length < 4) return;
    const r = temporadaRapidaLiga(x, clubes, (c) => forcaDe(c, x), misturar(estado.semente, "virada", x, t));
    ordens[x] = r.ordem;
    campeoes[x] = r.campeao;
  };
  const pir = piramide(lg);
  pir.forEach(simular);
  // Acesso e rebaixamento
  const ligasNovas = Object.fromEntries(pir.map((x) => [x, [...(ordens[x] || ligasAtuais(x))]]));
  const entraram = {}, sairam = {}, rebaixados = [];
  for (const { cima, baixo, n: q } of trocasDaPiramide(pir)) {
    if (!ordens[cima] || !ordens[baixo]) continue;
    const caem = ordens[cima].slice(-q), sobem = ordens[baixo].slice(0, q);
    ligasNovas[cima] = ligasNovas[cima].filter((x) => !caem.includes(x)).concat(sobem);
    ligasNovas[baixo] = ligasNovas[baixo].filter((x) => !sobem.includes(x)).concat(caem);
    rebaixados.push(...caem);
    (sairam[cima] ??= []).push(...caem.map((x) => ({ k: x, para: baixo, tipo: "rebaixamento", de: cima })));
    (entraram[baixo] ??= []).push(...caem.map((x) => ({ k: x, de: cima, tipo: "rebaixamento", para: baixo })));
    (sairam[baixo] ??= []).push(...sobem.map((x) => ({ k: x, para: cima, tipo: "acesso", de: baixo })));
    (entraram[cima] ??= []).push(...sobem.map((x) => ({ k: x, de: baixo, tipo: "acesso", para: cima })));
  }
  const proximaLiga = Object.entries(ligasNovas).find(([, l]) => l.includes(k))?.[0] || lg;
  const caiu = (D.LG[proximaLiga]?.div || 1) > (D.LG[lg]?.div || 1), subiu = (D.LG[proximaLiga]?.div || 1) < (D.LG[lg]?.div || 1);

  // Avaliação, finanças e destaques
  const nTit = titLiga.length + titCopas.length;
  const avaliacao = avaliar(car, { pos, n, titulos: nTit, caiu, subiu });
  const elenco = elencoAtual(plano).filter(Boolean);
  const valorElenco = elenco.reduce((s, p) => s + (p.v || 0), 0);
  const fin = financasDaTemporada({ lg, pos, n, campanhas, valorElenco });
  const caixaFinal = calcularDinheiro(plano).caixa;
  const meus = Object.entries(estado.estatisticas || {}).filter(([, x]) => x[4] === k).map(([id, x]) => ({ id, p: D.BYID[id] || plano.custom?.find((c) => c.id === id), j: x[0], g: x[1], a: x[2], nota: x[0] ? x[3] / 10 / x[0] : 0 })).filter((x) => x.p);
  const minJ = Math.max(5, Math.round((linha?.j || 30) * 0.3));
  const destaques = {
    artilheiro: [...meus].sort((a, b) => b.g - a.g || b.a - a.a)[0] || null,
    garcom: [...meus].sort((a, b) => b.a - a.a || b.g - a.g)[0] || null,
    melhor: [...meus].filter((x) => x.j >= minJ).sort((a, b) => b.nota - a.nota)[0] || null,
  };

  // Quem sai do seu clube (vendas, liberados): para onde vai
  const vendas = {};
  for (const [id, x] of Object.entries(plano.st || {})) {
    const p = D.BYID[id];
    if (!p) continue;
    if (x.s === "vende") vendas[id] = destino(p, t, k, [-4, 6]);
    if (x.s === "libera") vendas[id] = destino(p, t, k, [-12, -1]);
  }
  for (const [id, x] of Object.entries(plano.emp || {})) if (x.s === "vender" && D.BYID[id]) vendas[id] = D.BYID[id].club !== k ? D.BYID[id].club : destino(D.BYID[id], t, k, [-4, 6]);

  // Elenco da próxima temporada (antes das decisões de contrato): quem fica + quem chegou (comprados) + base
  const chegaram = new Set(plano.ins.filter((x) => x.type !== "emprestimo").map((x) => x.id));
  for (const [id, x] of Object.entries(plano.emp || {})) if (x.s === "comprar") chegaram.add(id);
  const sairamIds = new Set(Object.keys(vendas));
  // Fica: do clube (menos quem veio emprestado e não foi comprado: volta ao dono), comprados e jovens da base
  const veioEmprestado = (p) => p.emp && p.emp.de?.k !== k && !chegaram.has(p.id);
  const fica = elenco.filter((p) => !sairamIds.has(p.id) && !veioEmprestado(p) && (p.club === k || chegaram.has(p.id) || p.base) && !(plano.ins.some((x) => x.id === p.id && x.type === "emprestimo")));
  // Emprestados a outros clubes (dados reais, 1ª temporada): voltam ao clube no fim dela
  for (const o of D.EMP?.[k]?.out || []) { const p = D.BYID[o.id]; if (p && !p.avulso && !sairamIds.has(p.id) && !fica.includes(p)) fica.push(p); }
  // Jogadores que voltam de empréstimo (estavam emprestados por você) também estão no clube
  for (const [id, x] of Object.entries(plano.st || {})) if (x.s === "empresta" && D.BYID[id] && !fica.includes(D.BYID[id])) fica.push(D.BYID[id]);
  // Bônus por jogar bem (ou estacionar no banco)
  const bonusNovo = {};
  const jogosDo = Object.fromEntries(meus.map((x) => [x.id, x]));
  const totalJ = linha?.j || 30;
  for (const p of fica) {
    const x = jogosDo[p.id], j = x?.j || 0, nota = x?.nota || 0;
    let b = 0;
    if (j >= totalJ * 0.4 && nota >= 7.2 && (p.a || 25) <= 30) b++;
    if ((p.a || 25) <= 23 && j >= totalJ * 0.4) b++;
    if ((p.a || 25) <= 23 && j < 4) b--;
    if (b) bonusNovo[p.id] = b;
  }
  // Evolução e aposentadorias (do elenco que fica)
  const evolucao = [], aposentadorias = [];
  for (const p of fica) {
    if (String(p.id).startsWith("NOVO")) continue;
    const ag = ovrNa(car, p, t), dep = ovrNa(car, p, t + 1, bonusNovo[p.id] || 0);
    if (dep.aposentouEm) { aposentadorias.push({ p, idade: (ag.a || p.a) + 1 }); continue; }
    if (ag.ovr != null && dep.ovr != null) evolucao.push({ p, de: ag.ovr, para: dep.ovr, a: dep.a });
  }
  const aposIds = new Set(aposentadorias.map((x) => x.p.id));
  // Contratos que acabam (do elenco que fica e não se aposenta)
  const proxLg = proximaLiga;
  const lim = limite(proxLg, t + 1);
  const evo = Object.fromEntries(evolucao.map((x) => [x.p.id, x]));
  const mediaOvr = evolucao.length ? evolucao.reduce((s, x) => s + x.para, 0) / evolucao.length : 65;
  const contratos = fica.filter((p) => !aposIds.has(p.id) && !String(p.id).startsWith("NOVO") && !chegaram.has(p.id)).map((p) => {
    const ctr = contratoBruto(car, p);
    if (!ctr || ctr > lim) return null;
    const e = evo[p.id], ovr = e?.para ?? p.ovr ?? 60, idade = e?.a ?? (p.a || 25) + 1;
    const anos = idade <= 29 ? 3 : idade <= 32 ? 2 : 1;
    const v = p.v || 0.5;
    return { p, ctr, ovr, idade, anos, custo: Math.max(0.05, Math.round(v * 0.1 * 20) / 20), padrao: ovr >= mediaOvr - 4 && idade <= 33 };
  }).filter(Boolean);

  // Promessas da base (3), nas posições em que o elenco tem menos gente
  const base = gerarBase(car, t, fica, proxLg);
  // Jogadores da base (sub-20) do clube que não subiram e completam 21 anos: saem da base no começo da próxima temporada
  const subiram = new Set(plano.base || []);
  const saemDaBase = baseDoClube(k).filter((p) => !subiram.has(p.chave) && p.a + 1 > IDADE_MAX_BASE).map((p) => ({ id: p.id, n: p.n, pos: p.pos, a: p.a + 1, ovr: p.ovr }));

  // Propostas de emprego
  const fAtual = forcaRapida(k);
  const ofertas = (() => {
    const boa = avaliacao.conf >= 75 && (avaliacao.cumpriu || nTit > 0);
    if (!avaliacao.demitido && !boa) return [];
    const faixa = avaliacao.demitido ? [fAtual - 9, fAtual - 1.5] : [fAtual + 1.5, fAtual + 9];
    const cands = D.CLUBS.filter((c) => c.k !== k && !c.criado && D.LG[c.lg]).filter((c) => { const f = forcaRapida(c.k); return f >= faixa[0] && f <= faixa[1]; })
      .sort((a, b) => h01("oferta", car.id, t, a.k) - h01("oferta", car.id, t, b.k));
    const out = [], paises = new Set();
    for (const c of cands) {
      const pais = D.LG[c.lg]?.nat;
      if (paises.has(pais) && cands.length > 6) continue;
      paises.add(pais);
      out.push({ k: c.k, lg: c.lg, forca: Math.round(forcaRapida(c.k) * 10) / 10 });
      if (out.length >= 3) break;
    }
    return out;
  })();

  // Copas da próxima temporada: tabelas das ligas dos países das copas
  for (const id of copasDaLiga(proxLg)) {
    const def = defCopa(id);
    const ligas = [...Object.keys(def.vagas_por_pais || {}), ...(def.participantes?.ligas || []), ...(Object.keys(def.diretas || {}))];
    ligas.forEach((x) => D.LG[x] && simular(x));
  }

  // Lendas (estatísticas no clube) e notícias
  const lendasDelta = Object.fromEntries(meus.map((x) => [x.id, { n: x.p.n, j: x.j, g: x.g, a: x.a }]));
  const noticias = montarNoticias({ car, k, lg, pos, ano, titLiga, titCopas, avaliacao, destaques, aposentadorias, evolucao, campeoes, caiu, subiu, proximaLiga, estado, base, saemDaBase });

  const orcamentoProximo = Math.round((caixaFinal + fin.saldo) * 10) / 10;
  return {
    t, ano, lg, n, pos, linha, k, titLiga, titCopas, campanhas, campeoesCopas, repsMundiais, caiu, subiu, proximaLiga,
    avaliacao, fin, caixaFinal, orcamentoProximo, destaques, vendas, chegaram: [...chegaram], fica: fica.map((p) => p.id),
    bonusNovo, evolucao, aposentadorias, contratos, base, ofertas, ordens, campeoes, ligasNovas, entraram, sairam, rebaixados,
    transfIA: m?.transf || [], lendasDelta, noticias, saemDaBase,
  };
}

// ---------- Promessas da base ----------
function gerarBase(car, t, elenco, lg) {
  const L = D.LG[lg] || D.LG[D.CL[car.club].lg];
  const nat = (L?.nat || "Brasil").split("/")[0];
  const top = elenco.map((p) => p.ovr ?? 60).sort((a, b) => b - a).slice(0, 11);
  const media = top.length ? top.reduce((s, x) => s + x, 0) / top.length : 65;
  const faltas = NEED.map(([nome, ps, min]) => ({ ps, falta: min - elenco.filter((p) => ps.includes(p.pos)).length })).sort((a, b) => b.falta - a.falta);
  return [0, 1, 2].map((i) => {
    const id = `B${t}-${car.id}-${i}`;
    const grupo = faltas[i % faltas.length].falta > 0 ? faltas[i % faltas.length] : faltas[Math.floor(h01("bgrupo", id) * faltas.length)];
    const pos = grupo.ps[Math.floor(h01("bpos", id) * grupo.ps.length)];
    const a = 16 + Math.floor(h01("bidade", id) * 3);
    const ovr = Math.max(45, Math.min(74, Math.round(media - 19 + h01("bovr", id) * 10)));
    const pot = potencial(id);
    return { id, n: nomeDaBase(nat, id), nat, pos, a, ovr, v: valorDoJovem(ovr, a), pot, estrelas: pot > 0.45 ? 3 : pot > -0.1 ? 2 : 1, t0: t + 1, club: car.club };
  });
}

// ---------- Notícias ----------
function montarNoticias({ car, k, lg, pos, ano, titLiga, titCopas, avaliacao, destaques, aposentadorias, evolucao, campeoes, caiu, subiu, proximaLiga, estado, base, saemDaBase = [] }) {
  const n = [], c = D.CL[k].n;
  if (titLiga.length) n.push(`🏆 ${c} é campeão: ${titLiga.join(" e ")} ${ano}!`);
  for (const x of titCopas) n.push(`🏆 ${c} conquista a ${x}!`);
  if (!titLiga.length) n.push(`${rotuloLiga(lg)}: ${c} em ${pos}º; campeão, ${nomeClube(campeoes[lg])}.`);
  if (subiu) n.push(`⬆️ Acesso! Próxima temporada do ${c}: ${D.LG[proximaLiga].n}.`);
  if (caiu) n.push(`⬇️ Rebaixado. Próxima temporada do ${c}: ${D.LG[proximaLiga].n}.`);
  n.push(avaliacao.veredito);
  if (destaques.artilheiro?.g) n.push(`⚽ ${destaques.artilheiro.p.n} foi o artilheiro do time, com ${destaques.artilheiro.g} gols.`);
  if (destaques.melhor) n.push(`⭐ ${destaques.melhor.p.n} teve a melhor nota do elenco (${destaques.melhor.nota.toFixed(2).replace(".", ",")}).`);
  for (const x of aposentadorias.slice(0, 3)) n.push(`👋 ${x.p.n} anuncia a aposentadoria, aos ${x.idade} anos.`);
  if (saemDaBase.length) n.push(`🎓 ${saemDaBase.length === 1 ? saemDaBase[0].n + " completou 21 anos e deixa" : saemDaBase.length + " jogadores completaram 21 anos e deixam"} a base do ${c} sem subir para o profissional.`);
  const sobe = [...evolucao].sort((a, b) => b.para - b.de - (a.para - a.de))[0];
  if (sobe && sobe.para - sobe.de >= 3) n.push(`📈 ${sobe.p.n} evoluiu muito: overall ${sobe.de} → ${sobe.para}.`);
  const joia = base.find((b) => b.estrelas === 3);
  if (joia) n.push(`🌱 A base revela ${joia.n} (${joia.pos}, ${joia.a} anos), apontado como joia.`);
  // Maiores contratações da janela da IA
  const caras = [...(estado.mercadoIA?.transf || [])].map(([id, para]) => ({ p: D.BYID[id], para })).filter((x) => x.p).sort((a, b) => b.p.v - a.p.v).slice(0, 2);
  for (const x of caras) n.push(`💰 ${x.p.n} trocou o ${nomeClube(x.p.club)} pelo ${nomeClube(x.para)}.`);
  // Campeões mundiais (quando não é o seu clube)
  for (const id of ["MUN", "INT"]) {
    const c0 = estado.copas?.[id], ch = c0 && campeaoCopa(c0, esqCopa(estado, id));
    if (ch && ch !== k) n.push(`🌍 ${nomeCopa(id)}: ${nomeClube(ch)} é campeão do mundo.`);
  }
  // Campeões das outras ligas acompanhadas
  for (const [x, ch] of Object.entries(campeoes)) if (x !== lg && ch && piramide(lg).includes(x)) n.push(`${D.LG[x].n}: campeão, ${nomeClube(ch)}.`);
  return n;
}

// ---------- Virada: concluir ----------
// escolhas = { renovar: Set(ids), promover: Set(ids), novoClube: k | null }
// Devolve { car, plano } da temporada seguinte (e deixa o mundo novo aplicado em D).
export function concluirVirada(car0, previa, escolhas, planoAtual) {
  const car = structuredClone(car0);
  const t = previa.t, k = car.club;
  const renovar = escolhas.renovar || new Set(), promover = escolhas.promover || new Set();
  const destinoNovo = escolhas.novoClube && escolhas.novoClube !== k ? escolhas.novoClube : null;
  if (previa.avaliacao.demitido && !destinoNovo) throw new Error("Escolha um novo clube: a diretoria te demitiu.");

  // Histórico e troféus
  const titulosT = [...previa.titLiga, ...previa.titCopas];
  car.historico.push({
    t, ano: previa.ano, club: k, liga: previa.lg, ligaNome: D.LG[previa.lg]?.n, pos: previa.pos, n: previa.n,
    pts: previa.linha?.pts ?? null, v: previa.linha?.v ?? null, e: previa.linha?.e ?? null, d: previa.linha?.d ?? null, gp: previa.linha?.gp ?? null, gc: previa.linha?.gc ?? null,
    titulos: titulosT, copas: previa.campanhas.filter((c) => !c.fora).map((c) => ({ nome: c.nome.replace(/\s+\d{4}(\/\d{2})?$/, ""), txt: c.txt })),
    objetivo: car.objetivo?.texto, cumpriu: previa.avaliacao.cumpriu, confianca: previa.avaliacao.conf,
    artilheiro: previa.destaques.artilheiro ? { n: previa.destaques.artilheiro.p.n, g: previa.destaques.artilheiro.g } : null,
    melhor: previa.destaques.melhor ? { n: previa.destaques.melhor.p.n, nota: Math.round(previa.destaques.melhor.nota * 100) / 100 } : null,
    saldo: previa.fin.saldo, caiu: previa.caiu, subiu: previa.subiu,
  });
  for (const nome of titulosT) car.trofeus.push({ t, ano: previa.ano, nome, club: k });
  for (const [id, x] of Object.entries(previa.lendasDelta)) {
    const l = car.lendas[id] || { n: x.n, j: 0, g: 0, a: 0, club: k };
    car.lendas[id] = { ...l, n: x.n, j: l.j + x.j, g: l.g + x.g, a: l.a + x.a };
  }

  // Mundo: transferências da janela da IA, as suas compras e vendas, quem não renovou
  const transf = car.mundo.transf;
  for (const [id, para] of previa.transfIA) transf[id] = para;
  for (const id of previa.chegaram) transf[id] = k;
  for (const [id, para] of Object.entries(previa.vendas)) transf[id] = para;
  const proxAno = (anos) => `${2026 + t + anos}-06`;
  for (const c of previa.contratos) {
    if (renovar.has(c.p.id)) car.contratos[c.p.id] = proxAno(c.anos);
    else transf[c.p.id] = destino(c.p, t, k, [-10, -1]);
  }
  // Quem chegou ganha contrato de 3 anos (se o dele acabasse antes)
  for (const id of previa.chegaram) car.contratos[id] = car.contratos[id] && car.contratos[id] > proxAno(1) ? car.contratos[id] : proxAno(3);
  // Jogadores criados por você que estavam no elenco: entram na carreira como jogadores do clube
  for (const p of planoAtual.custom || []) {
    if (!previa.fica.includes(p.id) || car.base.some((b) => b.id === p.id)) continue;
    car.base.push({ id: p.id, n: p.n, nat: p.nat || "", pos: p.pos, a: (p.a || 22) + 1, ovr: null, v: p.v || 0.5, t0: t + 1, club: k, ctr: proxAno(3), criadoPor: true });
  }
  for (const b of previa.base) if (promover.has(b.id)) car.base.push({ ...b, ctr: proxAno(3) });
  // Jogadores da base (sub-20) que subiram para o profissional (ou que você contratou da base de outro clube): passam a
  // fazer parte do elenco salvo da carreira. Guardam os números da 1ª temporada (t0 = 1), para envelhecer e evoluir
  // pela mesma trajetória de quando estavam na base. Se foram vendidos ou não renovaram, o transf leva para o novo clube.
  const sub20 = new Set([...previa.fica, ...Object.keys(previa.vendas), ...previa.contratos.map((c) => c.p.id)]);
  for (const id of sub20) {
    const p = D.BYID[id];
    if (!p?.sub20 || !p.orig || car.base.some((b) => b.id === id)) continue;
    car.base.push({ id, n: p.n, nat: p.nat || "", pos: p.pos, a: p.orig.a, ovr: p.orig.ovr, v: p.orig.v, t0: 1, club: k,
      ctr: car.contratos[id] || p.ctr || proxAno(3), sub20: true, foto: p.fotoBase || null, nasc: p.nasc, num: p.num || "",
      ...(p.club !== k ? { comprado: true } : {}) });
  }
  for (const [id, b] of Object.entries(previa.bonusNovo)) car.bonus[id] = (car.bonus[id] || 0) + b;

  // Ligas, tabelas e campeões (vagas nas copas da temporada seguinte)
  car.ligas = { ...car.ligas, ...previa.ligasNovas };
  car.tabelas = previa.ordens;
  car.rebaixados = previa.rebaixados;
  car.entraram = previa.entraram;
  car.sairam = previa.sairam;
  const cc = previa.campeoesCopas;
  car.finais = {};
  if (cc.LIB) car.finais.final_lib_2026 = { vence: cc.LIB, modo: "real" };
  if (cc.SUD) car.finais.final_sud_2026 = { vence: cc.SUD, modo: "real" };
  if (cc.CDB) car.finais.final_cdb_2026 = { vence: cc.CDB, modo: "real" };
  car.campeoes = { ...(car.campeoes || {}), ...(previa.repsMundiais || {}) };

  // Troca de clube (proposta aceita ou demissão)
  car.temporada = t + 1;
  car.versaoMundo = (car.versaoMundo || 0) + 1;
  car.noticias = [...previa.noticias];
  if (destinoNovo) {
    car.noticias.unshift(`✍️ ${car.tecnico} deixa o ${D.CL[k].n} e assina com o ${D.CL[destinoNovo].n}.`);
    car.club = destinoNovo;
    car.confianca = 55;
  } else car.confianca = previa.avaliacao.conf;
  car.liga = Object.entries(car.ligas).find(([, l]) => l.includes(car.club))?.[0] || D.CL[car.club].lg;

  // Mundo novo e o objetivo da temporada seguinte (com a força dos elencos já envelhecidos)
  sincronizarMundo(car);
  const clubes = car.ligas[car.liga] || D.CLUBS.filter((c) => c.lg === car.liga).map((c) => c.k);
  car.objetivo = objetivoDaTemporada(car.club, car.liga, clubes);
  car.caixa = destinoNovo ? orcamentoInicial(car.club) : Math.max(0, previa.orcamentoProximo - previa.contratos.filter((c) => renovar.has(c.p.id)).reduce((s, c) => s + c.custo, 0));
  car.caixa = Math.round(car.caixa * 10) / 10;
  const plano = { ...novoPlano(car.club), budget: car.caixa, carreira: car.id, nome: "Carreira" };
  return { car, plano };
}

// Resumo da carreira para listas: troféus, temporadas, clube
export function resumoCarreira(car) {
  return { titulos: car.trofeus.length, temporadas: car.historico.length, ano: anoDaTemporada(car.liga, car.temporada) };
}

// Ídolos: quem mais jogou/marcou pelos seus clubes na carreira
export const idolos = (car, n = 10) => Object.entries(car.lendas || {}).map(([id, x]) => ({ id, ...x })).sort((a, b) => b.g - a.g || b.j - a.j).slice(0, n);

// Troféus agrupados por nome: [{ nome, n, anos: [...] }]
export function salaDeTrofeus(car) {
  const m = new Map();
  for (const x of car.trofeus || []) {
    const chave = x.nome;
    if (!m.has(chave)) m.set(chave, { nome: x.nome, n: 0, anos: [], clubes: new Set() });
    const g = m.get(chave);
    g.n++; g.anos.push(x.ano); g.clubes.add(x.club);
  }
  return [...m.values()].sort((a, b) => b.n - a.n);
}

export { SETOR };
