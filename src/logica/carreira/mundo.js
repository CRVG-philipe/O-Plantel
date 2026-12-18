// O "mundo" da carreira: como estão todos os jogadores e clubes na temporada N da carreira.
//
// A temporada 1 é o mundo de verdade (data.json). Da 2ª em diante, aplicarMundo(carreira) muda o objeto D no lugar:
//   idade +1 por temporada; overall que evolui (jovens sobem, veteranos caem; tudo com sorteio fixo por jogador);
//   valor de mercado que acompanha o overall e a idade; aposentadorias (com um jovem da base do clube no lugar, nos
//   clubes da IA); transferências acumuladas (as da janela da IA, as vendas do seu clube e quem você contratou);
//   empréstimos reais encerrados (cada um volta ao dono); contratos renovados; a liga de cada clube (acesso e
//   rebaixamento simulados); os anos nos rótulos (2028, "28/29"...).
// restaurarMundo() desfaz tudo (o resto do site volta aos dados reais). sincronizarMundo(carreira | null) faz o
// que for preciso e não faz nada se o mundo já está certo (pode ser chamado a cada desenho da tela).
//
// Tudo é calculado a partir dos dados originais + o que a carreira guardou, com sorteios fixos (misturar), então
// a mesma carreira sempre dá o mesmo mundo, sem precisar guardar os 32 mil jogadores.
import { D } from "../dados.js";
import { misturar } from "../simulacao/aleatorio.js";
import { norm } from "../formato.js";
import { proximoMundial } from "../simulacao/copas.js";
import { envelhecerBase, restaurarBase } from "../base.js";

// Número entre 0 e 1, sempre o mesmo para os mesmos argumentos. O "embaralhamento final" (fmix32, do MurmurHash3)
// garante que ids quase iguais ("T42-3" e "T42-4") deem números bem diferentes (o misturar sozinho daria quase iguais).
const fmix = (h) => { h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return h >>> 0; };
export const h01 = (...x) => fmix(misturar(...x)) / 4294967296;

// ---------- Evolução ----------
// Variação média do overall numa temporada, pela idade no começo dela (recalibrada em 14/12/2026).
// O auge vai até os 28–29 anos: dos 26 aos 28 a média ainda sobe um pouco (antes os de 27 caíam tanto quanto subiam e
// os de 28 já caíam mais do que subiam); a queda começa aos 30 e acelera depois dos 32.
// Os números seguem a curva de idade dos dados reais (overall médio por idade: 55,6 aos 18, 63,3 aos 26, estável até
// ~32): antes os jovens ganhavam ~14 pontos dos 18 aos 26 (+ potencial) e o topo do mundo inflava a cada temporada
// (os jogadores 85+ iam de 97 para ~450 em 10 temporadas). Conferir com testes/carreira.test.js ("mundo estável").
const BASE_IDADE = (a) => (a <= 17 ? 1.8 : a === 18 ? 1.7 : a === 19 ? 1.6 : a === 20 ? 1.5 : a === 21 ? 1.3 : a === 22 ? 1.1
  : a === 23 ? 0.9 : a === 24 ? 0.75 : a === 25 ? 0.6 : a === 26 ? 0.5 : a === 27 ? 0.4 : a === 28 ? 0.3 : a === 29 ? 0.1
  : a === 30 ? -0.25 : a === 31 ? -0.65 : a === 32 ? -1.1 : a === 33 ? -1.7 : a === 34 ? -2.3 : -3);
// Potencial de cada jogador (−1 a +1), fixo: decide se o jovem vira craque ou estaciona
export const potencial = (id) => h01("pot", id) * 2 - 1;
export const OVR_MIN = 40, OVR_MAX = 94;
// Quanto mais alto o overall, mais difícil subir (senão o topo do mundo inflaria a cada temporada): fator da subida
const FREIO_TOPO = (o) => (o >= 90 ? 0.15 : o >= 87 ? 0.25 : o >= 84 ? 0.4 : o >= 80 ? 0.55 : o >= 76 ? 0.7 : o >= 72 ? 0.85 : 1);

// Quanto o overall muda na passagem da temporada t para t+1 (idade a no começo da temporada t, overall o)
export function deltaOvr(id, t, a, o) {
  let b = BASE_IDADE(a);
  if (a <= 24) b += potencial(id) * 1.1;
  if (b > 0) b *= FREIO_TOPO(o);
  const ruido = (h01("evo", id, t) - 0.5) * 2.4;
  return Math.round(b + ruido);
}
// Fator do valor de mercado numa temporada, pela idade
const FATOR_IDADE = (a) => (a <= 21 ? 1.08 : a <= 24 ? 1.03 : a <= 27 ? 1 : a <= 29 ? 0.92 : a <= 31 ? 0.82 : a <= 33 ? 0.72 : 0.6);
export const arredValor = (v) => Math.max(0.05, Math.round(v * 20) / 20);

// Aposenta na passagem da temporada t para t+1? (a = idade no começo da temporada t)
export function aposenta(id, t, a, o) {
  const idade = a + 1;
  const ch = idade >= 38 ? 0.95 : idade === 37 ? 0.7 : idade === 36 ? 0.5 : idade === 35 ? 0.3 : idade === 34 ? (o < 70 ? 0.22 : 0.12) : idade === 33 && o < 62 ? 0.15 : 0;
  return ch > 0 && h01("apos", id, t) < ch;
}

// Trajetória de um jogador da temporada 1 (overall o1, valor v1, idade a1) até a temporada n: { ovr, v, a, aposentouEm }
// bonus = pontos de overall ganhos por jogar bem no seu clube (somados no fim de cada temporada)
export function trajetoria(id, o1, v1, a1, n, bonus = 0, t0 = 1) {
  let o = o1, v = v1, a = a1;
  for (let t = t0; t < n; t++) {
    if (aposenta(id, t, a, o ?? 60)) return { ovr: o, v, a, aposentouEm: t };
    if (o != null) {
      const d = deltaOvr(id, t, a, o);
      const novo = Math.max(OVR_MIN, Math.min(OVR_MAX, o + d));
      v = v * Math.exp(0.115 * (novo - o));
      o = novo;
    }
    v = arredValor(v * FATOR_IDADE(a));
    a++;
  }
  if (o != null && bonus) o = Math.max(OVR_MIN, Math.min(OVR_MAX, o + bonus));
  return { ovr: o, v, a, aposentouEm: null };
}

// ---------- Nomes (jovens da base e substitutos de quem se aposenta) ----------
// Um nome plausível para a nacionalidade: primeiro nome de um jogador real e sobrenome de outro, da mesma nacionalidade
let pools = null;
function poolDe(nat) {
  if (!pools) {
    pools = new Map();
    for (const p of ORIGINAL?.ALL || D.ALL) {
      const w = (p.n || "").split(" ").filter(Boolean);
      if (w.length < 2 || !p.nat) continue;
      const k = p.nat.split("/")[0];
      if (!pools.has(k)) pools.set(k, { prim: [], sob: [] });
      const x = pools.get(k);
      x.prim.push(w[0]);
      x.sob.push(w[w.length - 1]);
    }
  }
  return pools.get(nat) || pools.get("Brasil") || { prim: ["João"], sob: ["Silva"] };
}
export function nomeDaBase(nat, ...semente) {
  const P = poolDe(nat);
  const a = P.prim[Math.floor(h01("nome1", ...semente) * P.prim.length)], b = P.sob[Math.floor(h01("nome2", ...semente) * P.sob.length)];
  return a === b ? a : `${a} ${b}`;
}
// Valor de mercado de um jovem a partir do overall (€ mi)
export const valorDoJovem = (ovr, idade) => arredValor(0.3 * Math.exp(0.13 * (ovr - 55)) * (idade <= 18 ? 1.3 : 1));

// ---------- Aplicar e restaurar ----------
let ORIGINAL = null;   // fotografia dos dados reais (tirada uma vez, na 1ª aplicação)
// Carreira em uso (o simulador lê para montar a temporada da carreira; null fora da carreira)
let CONTEXTO = null;
export const carreiraDoContexto = () => CONTEXTO;
let aplicado = null;   // assinatura do mundo aplicado agora (null = mundo real)

function fotografar() {
  if (ORIGINAL) return;
  ORIGINAL = {
    ALL: D.ALL,
    jog: new Map(D.ALL.map((p) => [p.id, { a: p.a, ovr: p.ovr, atr: p.atr, v: p.v, vEst: p.vEst, club: p.club, lg: p.lg, ctr: p.ctr, end26: p.end26, emp: p.emp }])),
    lgClube: new Map(D.CLUBS.map((c) => [c.k, c.lg])),
    plan: new Map(D.LEAGUES.map((l) => [l.k, l.plan])),
    rotulos: new Map(Object.entries(D.FORMATOS || {}).map(([k, f]) => [k, f.rotulo])),
    copas: new Map(Object.entries(D.COPAS?.copas || {}).map(([k, c]) => [k, c.nome])),
    EMP: D.EMP,
  };
}
export const dadosOriginais = () => ORIGINAL;

// "2027" → "2029"; "2027/28" → "2029/30"; "27/28" → "29/30"
export function deslocarAnos(txt, anos) {
  if (!txt || !anos) return txt;
  return txt.replace(/\b20(\d\d)\/(\d\d)\b/g, (m, a, b) => `20${+a + anos}/${String(+b + anos).padStart(2, "0")}`)
    .replace(/\b(\d\d)\/(\d\d)\b/g, (m, a, b) => `${+a + anos}/${String(+b + anos).padStart(2, "0")}`)
    .replace(/\b20(\d\d)\b(?!\/)/g, (m, a) => `20${+a + anos}`);
}

export function restaurarMundo() {
  if (!ORIGINAL || aplicado === null) return;
  D.ALL = ORIGINAL.ALL;
  for (const p of D.ALL) Object.assign(p, ORIGINAL.jog.get(p.id));
  for (const id of Object.keys(D.BYID)) if (!ORIGINAL.jog.has(id) && !D.BYID[id].avulso) delete D.BYID[id];
  for (const c of D.CLUBS) c.lg = ORIGINAL.lgClube.get(c.k);
  for (const l of D.LEAGUES) l.plan = ORIGINAL.plan.get(l.k);
  for (const [k, r] of ORIGINAL.rotulos) if (D.FORMATOS?.[k]) D.FORMATOS[k].rotulo = r;
  for (const [k, n] of ORIGINAL.copas) if (D.COPAS?.copas?.[k]) D.COPAS.copas[k].nome = n;
  D.EMP = ORIGINAL.EMP;
  D.ANO = 0;
  restaurarBase(); // jogadores da base (sub-20): voltam aos dados reais (e ao D.BYID)
  aplicado = null;
}

const assinatura = (car) => (car ? `${car.id}:${car.temporada}:${car.versaoMundo || 0}` : null);

// Deixa o D no mundo da carreira (ou no real, com null). Não faz nada se já está assim.
export function sincronizarMundo(car) {
  CONTEXTO = car || null;
  const alvo = car && car.temporada > 1 ? assinatura(car) : null;
  if (alvo === aplicado) return;
  restaurarMundo();
  if (alvo) aplicarMundo(car);
}
export const mundoAplicado = () => aplicado;
// A base (sub-20) acabou de carregar com o mundo da carreira já aplicado: aplica de novo, para ela envelhecer também
export function aoCarregarBase() {
  if (!CONTEXTO || !aplicado) return;
  const c = CONTEXTO;
  restaurarMundo();
  aplicarMundo(c);
}

// O limite de contrato "acabando antes da temporada" no ano da carreira
const limiteContrato = (L, anos) => (L.cal ? `${2026 + anos}-12` : `${2027 + anos}-06`);

export function aplicarMundo(car) {
  fotografar();
  if (aplicado) restaurarMundo();
  const n = car.temporada, anos = n - 1;
  if (anos <= 0) return;
  const transf = car.mundo?.transf || {}, contratos = car.contratos || {}, bonus = car.bonus || {};
  // Liga de cada clube nesta temporada (acesso/rebaixamento simulados)
  for (const [lg, clubes] of Object.entries(car.ligas || {})) for (const k of clubes) if (D.CL[k]) D.CL[k].lg = lg;
  // Anos nos rótulos
  for (const l of D.LEAGUES) l.plan = l.cal ? String(2027 + anos) : `${27 + anos}/${28 + anos}`;
  for (const [k, r] of ORIGINAL.rotulos) if (D.FORMATOS?.[k] && r) D.FORMATOS[k].rotulo = deslocarAnos(r, anos);
  for (const [k, nome] of ORIGINAL.copas) if (D.COPAS?.copas?.[k]) D.COPAS.copas[k].nome = deslocarAnos(nome, anos);
  // Copa do Mundo de Clubes: o ano da próxima edição (2029, 2033...), contado pelo fim da temporada da liga da carreira
  const mun = D.COPAS?.copas?.MUN;
  if (mun?.nome_base) mun.nome = `${mun.nome_base} ${proximoMundial(2027 + anos + (D.LG[car.liga]?.cal ? 0 : 1))}`;
  D.ANO = anos;
  // Empréstimos reais: acabaram na 1ª temporada
  D.EMP = {};
  const novos = [];
  const ligaDe = (k) => D.CL[k]?.lg;
  for (const p of ORIGINAL.ALL) {
    const o = ORIGINAL.jog.get(p.id);
    const tr = trajetoria(p.id, o.ovr, o.v, o.a, n, bonus[p.id] || 0);
    // Quem estava emprestado volta ao dono (se o dono está no site); depois, as transferências da carreira
    let club = transf[p.id] || (o.emp?.de?.k && D.CL[o.emp.de.k] && o.club !== o.emp.de.k ? o.emp.de.k : o.club);
    if (club === "APOSENTADO") tr.aposentouEm = tr.aposentouEm || n - 1;
    if (tr.aposentouEm) {
      // No lugar dele, um jovem da base do clube (só nos clubes da IA; o seu clube revela os dele no fim da temporada)
      if (club !== car.club && D.CL[club] && !D.CL[club].criado) novos.push(substituto(p, o, club, tr.aposentouEm, n, car));
      continue;
    }
    if (!D.CL[club]) club = o.club;
    const L = D.LG[ligaDe(club)] || D.LG[p.lg];
    const ctr = contratos[p.id] || (o.ctr && o.ctr <= limiteContrato(L, anos) ? `${(L.cal ? 2027 : 2028) + anos + 1}-06` : o.ctr);
    Object.assign(p, {
      a: tr.a, ovr: tr.ovr, v: tr.v, club, lg: ligaDe(club) || p.lg, ctr, end26: !!ctr && ctr <= limiteContrato(L, anos), emp: undefined,
      atr: o.atr ? { tipo: o.atr.tipo, v: o.atr.v.map((x) => Math.max(1, Math.min(99, x + ((tr.ovr ?? o.ovr) - o.ovr)))) } : o.atr,
    });
    novos.push(p);
  }
  // Jovens promovidos da base do seu clube (e jogadores criados que ficaram na carreira)
  for (const b of car.base || []) {
    const club = transf[b.id] || b.club;
    if (club === "APOSENTADO") continue;
    const tr = trajetoria(b.id, b.ovr, b.v, b.a, n, bonus[b.id] || 0, b.t0);
    if (tr.aposentouEm) continue;
    const L = D.LG[ligaDe(club)] || D.LG.BRA;
    const ctr = contratos[b.id] || b.ctr;
    const p = { id: b.id, num: "", n: b.n, nn: norm(b.n), nasc: "", pos: b.pos, ctr, v: tr.v, vEst: true, nat: b.nat, a: tr.a, st: null, sp: -1, hd: 0,
      lg: ligaDe(club), club, end26: !!ctr && ctr <= limiteContrato(L, anos), ovr: tr.ovr, atr: null, base: true, criadoPor: b.criadoPor };
    if (b.sub20) Object.assign(p, { fotoBase: b.foto || null, nasc: b.nasc || "", num: b.num || "" }); // subiu da base (sub-20): já é profissional
    D.BYID[p.id] = p;
    novos.push(p);
  }
  D.ALL = novos;
  // Jogadores da base (sub-20) dos clubes: envelhecem e evoluem como todos (quem subiu já está em car.base, acima)
  envelhecerBase((id, o, v, a, nT) => trajetoria(id, o, v, a, nT, bonus[id] || 0), n);
  aplicado = assinatura(car);
}

// Jovem que entra no lugar de quem se aposentou (clubes da IA), com nome da nacionalidade da liga do clube
function substituto(p, o, club, t, n, car) {
  const id = `R${t}-${p.id}`;
  const L = D.LG[D.CL[club].lg];
  const nat = (L?.nat || p.nat || "Brasil").split("/")[0];
  const a0 = 17 + Math.floor(h01("rida", id) * 3);
  // Overall: um pouco abaixo do que saía, perto do nível do clube
  const o0 = Math.max(48, Math.min(76, Math.round((o.ovr ?? 62) - 10 + h01("rovr", id) * 8)));
  const tr = trajetoria(id, o0, valorDoJovem(o0, a0), a0, n, 0, t + 1);
  const anos = n - 1;
  const ctr = `${(L?.cal ? 2027 : 2028) + anos + 2}-06`;
  const q = { id, num: "", n: nomeDaBase(nat, id), nasc: "", pos: p.pos, ctr, v: tr.v, vEst: true, nat, a: tr.a, st: null, sp: -1, hd: 0,
    lg: D.CL[club].lg, club: car.mundo?.transf?.[id] || club, end26: false, ovr: tr.ovr, atr: null, regen: true };
  q.nn = norm(q.n);
  q.lg = D.CL[q.club]?.lg || q.lg;
  D.BYID[id] = q;
  return q;
}
