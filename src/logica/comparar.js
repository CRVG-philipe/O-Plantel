// Comparar times/planos e jogadores, e a base dos amistosos.
//
// Um "lado" é um time que dá para comparar ou pôr para jogar:
//   { tipo: "plano", id }  um plano salvo (de um clube real ou de um time criado do zero)
//   { tipo: "clube", k }   qualquer clube da base, com o elenco de hoje (data.json)
// montarLado(sel, db, outros) devolve o time pronto: elenco, escalação do motor (onze, banco, força), nomes e cores.
// "outros" = os outros lados da comparação: quem um plano contratou não joga pelo clube de onde saiu.
import { D } from "./dados.js";
import { FORMS, NEED, SETOR } from "./constantes.js";
import { elencoAtual } from "./elenco.js";
import { calcularDinheiro } from "./dinheiro.js";
import { ehEstrangeiro } from "./estrangeiros.js";
import { nomeDoPlano } from "./planos.js";
import { escalarClube, escalarPlano, jogadoresDo } from "./simulacao/escalar.js";
import { ovrDe, sortearPlacar } from "./simulacao/motor.js";
import { misturar, mulberry32 } from "./simulacao/aleatorio.js";
import { norm } from "./formato.js";

export const selIgual = (a, b) => !!a && !!b && a.tipo === b.tipo && (a.tipo === "plano" ? a.id === b.id : a.k === b.k);
export const chaveSel = (s) => (s ? (s.tipo === "plano" ? "p:" + s.id : "c:" + s.k) : "");

// Jogadores que um plano trouxe de outros clubes (não jogam mais pelo clube de origem)
function contratadosDo(plano) {
  return new Set(elencoAtual(plano).filter((p) => p && p.club !== plano.club).map((p) => p.id));
}

// O lado existe? (o plano pode ter sido apagado; o clube pode ter saído da base)
export function ladoValido(sel, db) {
  if (!sel) return false;
  if (sel.tipo === "plano") { const p = db.plans?.[sel.id]; return !!(p && D.CL[p.club]); }
  return !!D.CL[sel.k] && !D.CL[sel.k].criado;
}

export function montarLado(sel, db, outros = []) {
  if (!ladoValido(sel, db)) return null;
  if (sel.tipo === "plano") {
    const plano = db.plans[sel.id], c = D.CL[plano.club];
    const elenco = elencoAtual(plano).filter(Boolean);
    return {
      sel, k: plano.club, clube: c, lg: c.lg, plano, nome: c.n, sub: nomeDoPlano(sel.id, plano), elenco,
      time: escalarPlano(plano), caixa: calcularDinheiro(plano).caixa, custom: plano.custom || [],
    };
  }
  const c = D.CL[sel.k];
  // Quem os planos da comparação contrataram deste clube não joga por ele
  const fora = new Set();
  for (const o of outros) if (o?.tipo === "plano" && db.plans?.[o.id] && db.plans[o.id].club !== sel.k) contratadosDo(db.plans[o.id]).forEach((id) => fora.add(id));
  const elenco = jogadoresDo(sel.k).filter((p) => !fora.has(p.id));
  return { sel, k: sel.k, clube: c, lg: c.lg, plano: null, nome: c.n, sub: "Elenco atual", elenco, time: escalarClube(sel.k, c.lg, fora, elenco), caixa: null, custom: [] };
}

// Nome para mostrar quando os dois lados são do mesmo clube ("Flamengo · Plano 2" e "Flamengo · Elenco atual")
export function nomesDosLados(a, b) {
  if (!a || !b) return [a?.nome || "", b?.nome || ""];
  if (a.k !== b.k) return [a.nome, b.nome];
  return [`${a.nome} · ${a.sub}`, `${b.nome} · ${b.sub}`];
}

// Nome curto de um lado para frases ("Galáticos vence"): o nome do plano/"Elenco atual" quando os dois lados são do
// mesmo clube; senão, o nome do clube
export const rotuloCurto = (L, outro) => (!L ? "" : outro && outro.k === L.k ? L.sub : L.nome);

const media = (l) => (l.length ? l.reduce((s, x) => s + x, 0) / l.length : null);
const umaCasa = (x) => (x == null ? null : Math.round(x * 10) / 10);
const GRUPOS_SETOR = [["gol", "Goleiro"], ["def", "Defesa"], ["mei", "Meio-campo"], ["ata", "Ataque"]];

// Os números de um lado para a tabela de comparação
export function numerosDoLado(L) {
  const titulares = L.time.onze.filter((x) => x.p);
  const ovrs = titulares.map((x) => ovrDe(x.p));
  const top11 = L.elenco.map(ovrDe).sort((a, b) => b - a).slice(0, 11);
  const setores = Object.fromEntries(GRUPOS_SETOR.map(([s]) => [s, umaCasa(media(titulares.filter((x) => (SETOR[x.vaga] || "mei") === s).map((x) => ovrDe(x.p))))]));
  return {
    titulares: umaCasa(media(ovrs)),
    motor: umaCasa(L.time.forca),
    top11: umaCasa(media(top11)),
    valor: L.elenco.reduce((s, p) => s + (p.v || 0), 0),
    jogadores: L.elenco.length,
    idade: umaCasa(media(L.elenco.map((p) => p.a).filter(Boolean))),
    estrangeiros: L.elenco.filter((p) => ehEstrangeiro(p, L.lg)).length,
    caixa: L.caixa,
    setores,
    profundidade: NEED.map(([nome, ps, min]) => ({ nome, min, n: L.elenco.filter((p) => ps.includes(p.pos)).length })),
    destaques: [...L.elenco].sort((a, b) => ovrDe(b) - ovrDe(a) || (b.v || 0) - (a.v || 0)).slice(0, 5),
    formacao: L.time.form,
  };
}
export { GRUPOS_SETOR };

// Titulares agrupados por setor da vaga (para mostrar lado a lado)
export function titularesPorSetor(L) {
  return GRUPOS_SETOR.map(([s, nome]) => ({ s, nome, l: L.time.onze.filter((x) => x.p && (SETOR[x.vaga] || "mei") === s) }));
}

// Chance de cada resultado num jogo entre os dois (motor do simulador, 4.000 jogos, sempre o mesmo sorteio para os
// mesmos times). mando: "a" (A em casa), "b" (B em casa) ou "neutro". Devolve { a, e, b } em % e a média de gols.
export function previsaoDoJogo(A, B, mando = "neutro", n = 4000) {
  const rng = mulberry32(misturar("previsao-amistoso", chaveSel(A.sel), chaveSel(B.sel), mando, Math.round(A.time.forca * 100), Math.round(B.time.forca * 100)));
  const casaA = mando !== "b", neutro = mando === "neutro";
  const Fc = casaA ? A.time.forca : B.time.forca, Ff = casaA ? B.time.forca : A.time.forca;
  let va = 0, e = 0, vb = 0, ga = 0, gb = 0;
  for (let i = 0; i < n; i++) {
    const [gc, gf] = sortearPlacar(rng, Fc, Ff, neutro);
    const [x, y] = casaA ? [gc, gf] : [gf, gc];
    ga += x; gb += y;
    if (x > y) va++; else if (x < y) vb++; else e++;
  }
  const pct = (x) => Math.round((x / n) * 1000) / 10;
  return { a: pct(va), e: pct(e), b: pct(vb), golsA: umaCasa(ga / n), golsB: umaCasa(gb / n) };
}

// ---------- Jogadores ----------
// Busca de jogadores em toda a base (nome, clube e apelidos), mais os criados do plano aberto.
// Apelido igual ao texto vem primeiro, depois o maior overall.
export function buscarParaComparar(q, extras = [], max = 40) {
  const t = norm((q || "").trim());
  if (t.length < 2) return [];
  const porApelido = new Map();
  for (const [apelido, nome] of Object.entries(D.APELIDOS || {})) {
    const forca = apelido === t ? 2 : t.length >= 3 && apelido.startsWith(t) ? 1 : 0;
    if (forca > (porApelido.get(nome) || 0)) porApelido.set(nome, forca);
  }
  const bate = (p) => {
    const nn = p.nn || norm(p.n);
    return nn.includes(t) || porApelido.has(p.n) || norm(D.CL[p.club]?.n || "").includes(t);
  };
  const l = [...extras.filter((p) => norm(p.n).includes(t)), ...D.ALL.filter(bate)];
  return l.sort((a, b) => (porApelido.get(b.n) || 0) - (porApelido.get(a.n) || 0) || ovrDe(b) - ovrDe(a) || (b.v || 0) - (a.v || 0)).slice(0, max);
}

// Linhas da comparação de jogadores: [{ nome, valores: [..], texto: [..], melhor: índice ou -1 }]
// maior = true → o maior número é o melhor; false → o menor; null → ninguém é destacado
export function linhasJogadores(ps) {
  const st = (p, i) => (p.st ? p.st[i] : null);
  const porJogo = (p, f) => (p.st && p.st[0] ? f(p) / p.st[0] : null);
  const linha = (nome, vals, fmt, maior = true) => {
    const nums = vals.map((v) => (v == null || Number.isNaN(v) ? null : v));
    let melhor = -1;
    if (maior !== null && nums.filter((v) => v != null).length > 1) {
      const alvo = maior ? Math.max(...nums.filter((v) => v != null)) : Math.min(...nums.filter((v) => v != null));
      const quantos = nums.filter((v) => v === alvo).length;
      if (quantos === 1) melhor = nums.indexOf(alvo);
    }
    return { nome, valores: nums, texto: nums.map((v, i) => (v == null ? "—" : fmt(v, ps[i]))), melhor };
  };
  const dec = (c) => (v) => v.toFixed(c).replace(".", ",");
  return [
    linha("Overall", ps.map((p) => p.ovr ?? null), (v) => String(v)),
    linha("Idade", ps.map((p) => p.a ?? null), (v) => `${v} anos`, null),
    linha("Valor de mercado", ps.map((p) => p.v || null), (v) => v, true), // texto final é montado na tela (moeda)
    linha("Jogos", ps.map((p) => st(p, 0)), (v) => String(v)),
    linha("Gols", ps.map((p) => st(p, 1)), (v) => String(v)),
    linha("Assistências", ps.map((p) => st(p, 2)), (v) => String(v)),
    linha("Nota média", ps.map((p) => (p.st && p.st[0] ? st(p, 3) || null : null)), dec(2)),
    linha("Gols por jogo", ps.map((p) => porJogo(p, (x) => x.st[1])), dec(2)),
    linha("Participações em gol por jogo", ps.map((p) => porJogo(p, (x) => x.st[1] + x.st[2])), dec(2)),
  ];
}
