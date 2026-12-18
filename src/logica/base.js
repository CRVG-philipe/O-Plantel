// Jogadores da base (sub-20): public/base-sub20.json, gerado por scripts/montar-base-sub20.cjs.
//
// O arquivo só é carregado quando precisa (aba Base do Elenco, "Incluir base" no Mercado, Lista de jogadores, modo
// carreira, ou um plano salvo/link que já usa jogadores da base): carregarBase(). Depois disso:
//   D.BASE = { porClube: { "<k>": [jogadores] }, todos: [jogadores], porChave: Map("<k>|tm:123" → jogador) }
// Cada jogador da base é um objeto igual ao dos profissionais (id, n, pos, a, v, ovr, nat, club, lg...) mais:
//   sub20: true    chave: "tm:<id do Transfermarkt>" (ou "sofa:<id do Sofascore>")    fotoBase: id da foto em
//   public/fotos-base/    stBase: { j, g, a, nota, comp } (melhor temporada nas ligas de base)    orig: { a, ovr, v }
// Ele entra em D.BYID (para planos, Mercado, simulador e carreira acharem pelo id), mas não em D.ALL: os elencos
// profissionais continuam os do data.json.
//
// Subir para o profissional: o plano ganha o campo novo "base" = ["tm:123", "sofa:456"] (planos antigos não têm;
// a falta vale como lista vazia). promovidos(plano) devolve esses jogadores, e elencoAtual() os junta ao elenco.
import { D } from "./dados.js";
import { norm } from "./formato.js";
import { PRECO_MINIMO } from "./dinheiro.js";

export const IDADE_MAX_BASE = 20; // da 2ª temporada da carreira em diante, quem passa disso sai da base

let promessa = null;
export const baseCarregada = () => !!D.BASE;

// Carrega o arquivo uma vez só (enquanto carrega, as chamadas devolvem a mesma promessa). Se falhar, dá para tentar
// de novo. carregarDados() apaga o D.BASE (os jogadores da base apontam para os clubes do data.json carregado).
export function carregarBase() {
  if (D.BASE) return Promise.resolve(D.BASE);
  if (!promessa) {
    promessa = fetch("base-sub20.json")
      .then((r) => r.json())
      .then((j) => montarBase(j))
      .finally(() => { promessa = null; });
  }
  return promessa;
}

// Idade na temporada planejada (mesma regra dos profissionais, em dados.js)
function idadeEm(L, nasc) {
  const ref = L.cal ? new Date(2027, 0, 1) : new Date(2027, 6, 1);
  const b = new Date(nasc);
  let a = ref.getFullYear() - b.getFullYear();
  if (new Date(ref.getFullYear(), b.getMonth(), b.getDate()) > ref) a--;
  return a;
}

export function montarBase(json) {
  const clubes = json && typeof json.clubes === "object" ? json.clubes : {};
  // O mesmo jogador não pode estar na base e no profissional (de qualquer clube): mesmo nome e nascimento = fica de fora
  const noProfissional = new Set(D.ALL.map((p) => p.nn + "|" + p.nasc));
  const porClube = {}, todos = [], porChave = new Map(), vistos = new Set();
  for (const [k, lista] of Object.entries(clubes)) {
    const c = D.CL[k];
    if (!c || c.criado || !Array.isArray(lista)) continue;
    const L = D.LG[c.lg];
    const lim = L.cal ? "2026-12" : "2027-06";
    const l = [];
    for (const b of lista) {
      if (!b || !b.nome || !b.nasc) continue;
      const chave = b.tm ? "tm:" + b.tm : b.sofa ? "sofa:" + b.sofa : null;
      const nn = norm(b.nome);
      if (!chave || vistos.has(chave) || noProfissional.has(nn + "|" + b.nasc)) continue;
      vistos.add(chave);
      const a = idadeEm(L, b.nasc);
      const v = b.valor > 0 ? Math.round(b.valor * 1000) / 1000 : PRECO_MINIMO;
      const ctr = typeof b.contrato === "string" && /^\d{4}-\d{2}$/.test(b.contrato) ? b.contrato : "";
      const st = b.stats && b.stats.j ? { j: b.stats.j, g: b.stats.g || 0, a: b.stats.a || 0, nota: b.stats.nota || null, comp: b.stats.comp || "" } : null;
      const p = {
        id: k + "-b" + chave.replace(":", ""), num: b.num ? String(b.num) : "", n: b.nome, nn, nasc: b.nasc, pos: b.pos || "MC",
        ctr, v, vEst: !(b.valor > 0), nat: (b.nac || []).join("/"), a: a >= 13 ? a : 17, st: null, sp: -1, hd: 0,
        fotoBase: b.foto || null, lg: c.lg, club: k, end26: !!ctr && ctr <= lim, ovr: b.ovr ?? null, atr: null,
        sub20: true, chave, stBase: st,
      };
      p.orig = { a: p.a, ovr: p.ovr, v: p.v, lg: p.lg, end26: p.end26 };
      l.push(p);
      todos.push(p);
      porChave.set(k + "|" + chave, p);
      D.BYID[p.id] = p;
    }
    l.sort((x, y) => (y.ovr ?? 0) - (x.ovr ?? 0) || y.v - x.v);
    porClube[k] = l;
  }
  D.BASE = { porClube, todos, porChave, atualizado: json?.atualizado || "" };
  return D.BASE;
}

// Ainda está na base? No mundo real (e na 1ª temporada da carreira), todos. Da 2ª temporada em diante, quem passou
// de 20 anos saiu (completou 21 na temporada anterior), e quem subiu para o profissional na carreira (fica em
// carreira.base, com outro objeto no D.BYID) também.
export const naBase = (p) => !!p && D.BYID[p.id] === p && (!D.ANO || p.a <= IDADE_MAX_BASE);

// O clube tem base no arquivo? (ligas que não estão nele: "Base não disponível para este clube")
export const temBase = (k) => !!D.BASE?.porClube[k]?.length;

// Jogadores na base de um clube (sem os que o plano subiu para o profissional), do maior overall para o menor
export function baseDoClube(k, plano = null) {
  const subiram = new Set(plano?.club === k ? plano.base || [] : []);
  return (D.BASE?.porClube[k] || []).filter((p) => naBase(p) && !subiram.has(p.chave));
}

// Todos os jogadores da base (para o Mercado e a Lista)
export const todosDaBase = () => (D.BASE ? D.BASE.todos.filter(naBase) : []);

// Acha o jogador da base de um clube pela chave ("tm:123")
export const daBase = (k, chave) => D.BASE?.porChave.get(k + "|" + chave) || null;

// Jogadores que o plano subiu para o profissional (planos antigos não têm o campo "base")
export const promovidos = (plano) => (plano.base || []).map((c) => daBase(plano.club, c)).filter((p) => p && naBase(p));
export const foiPromovido = (plano, p) => !!p?.sub20 && p.club === plano.club && (plano.base || []).includes(p.chave);

// Número no profissional: o livre mais próximo do que ele usava na base (empate: o menor). Os promovidos são
// numerados na ordem em que subiram, cada um depois dos anteriores.
export function numeroNoProfissional(plano, p, elenco) {
  const usados = new Set(elenco.filter((x) => !foiPromovido(plano, x) && x.num).map((x) => +x.num));
  for (const q of promovidos(plano)) {
    const n = livreMaisPerto(usados, +q.num || 30);
    if (q.id === p.id) return n;
    usados.add(n);
  }
  return +p.num || null;
}
function livreMaisPerto(usados, alvo) {
  alvo = Math.max(1, Math.min(99, alvo));
  for (let d = 0; d < 99; d++) {
    if (alvo - d >= 1 && !usados.has(alvo - d)) return alvo - d;
    if (alvo + d <= 99 && !usados.has(alvo + d)) return alvo + d;
  }
  return alvo;
}

// Contrato no profissional: o da base, ou 3 anos
export const contratoNoProfissional = (p, L) => p.ctr || (L?.cal ? `${2029 + (D.ANO || 0)}-12` : `${2030 + (D.ANO || 0)}-06`);

// ---------- Modo carreira ----------
// Temporada n da carreira: cada jogador da base envelhece e evolui pelas regras da carreira (a mesma trajetória dos
// profissionais, calculada em mundo.js e passada aqui). restaurarBase() volta tudo aos dados reais.
export function envelhecerBase(trajetoria, n) {
  if (!D.BASE) return;
  for (const p of D.BASE.todos) {
    const tr = trajetoria(p.id, p.orig.ovr, p.orig.v, p.orig.a, n);
    p.a = tr.a; p.ovr = tr.ovr; p.v = tr.v;
    p.end26 = false;
    p.lg = D.CL[p.club]?.lg || p.lg;
    if (!D.BYID[p.id]) D.BYID[p.id] = p;
  }
}
export function restaurarBase() {
  if (!D.BASE) return;
  for (const p of D.BASE.todos) {
    Object.assign(p, { a: p.orig.a, ovr: p.orig.ovr, v: p.orig.v, lg: p.orig.lg, end26: p.orig.end26 });
    D.BYID[p.id] = p;
  }
}
