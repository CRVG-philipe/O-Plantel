// Compartilhar um plano por link (e os dados do cartão/imagem do plano).
//
// O link leva o plano inteiro no próprio endereço, depois do "#": https://site/#plano=<código>.
// Nada vai para um servidor: quem abre o link lê o plano direto do endereço (o "#" nem chega à Vercel).
//
// O código é o plano num JSON compacto, em base64url (letras, números, "-" e "_"):
//   { v: 1, c: clube, b: orçamento, f: formação, n?: nome do plano,
//     s?: [[id, "v"|"e"|"l", valor]]              saídas (vende, empresta, libera)
//     i?: [[id, "c"|"e"|"l", valor]]              chegadas (compra, empréstimo, livre)
//     e?: [[id, "d"|"c"|"v"|"o", valor]]          empréstimos (devolver, comprar, vender, voltar)
//     x?: [id ou 0, ...]                          titulares na ordem das vagas da formação
//     r?: [[vaga, id, id?], ...]                  reservas
//     u?: [[id, nome, posição, idade, valor]]     jogadores criados ("N0", "N1"...)
//     p?: ["tm:123", "sofa:456"]                  jogadores da base (sub-20) do clube que sobem para o profissional
//     t?: { n, s, c, c2, m, l, x } }              time criado do zero (nome, sigla, cores, modelo, liga, caixa inicial)
//   Jogador do próprio clube vira só o número ("T1958-12" → 12); os outros ficam com o id inteiro.
//   Jogadores da base (ids "T1958-btm123") só existem depois de carregar public/base-sub20.json: linkUsaBase() diz se
//   o link precisa dela (o App e o Plantel carregam antes de abrir).
//
// Quem abre o link não confia em nada do que vem nele: decodificarPlano() confere clube, liga, jogadores, valores,
// cores e textos, e descarta o que não existe mais (por exemplo, um jogador que saiu da base numa atualização).
import { D } from "./dados.js";
import { FORMS, ORDER } from "./constantes.js";
import { MODELOS } from "./times.js";
import { norm } from "./formato.js";
import { calcularDinheiro } from "./dinheiro.js";
import { devolvidos, elencoAtual, elencoOriginal, jogador, saidas, vendidosFora, voltam } from "./elenco.js";
import { completarTime, escalarSozinho, forcaAntes, forcaDoTime, preencherVagas } from "./escalacao.js";
import { daBase, promovidos } from "./base.js";

const VERSAO = 1;
const ST = { vende: "v", empresta: "e", libera: "l" };
const IN = { compra: "c", emprestimo: "e", livre: "l" };
const EMP = { devolver: "d", comprar: "c", vender: "v", voltar: "o" };
const inverter = (o) => Object.fromEntries(Object.entries(o).map(([a, b]) => [b, a]));
const ST_ = inverter(ST), IN_ = inverter(IN), EMP_ = inverter(EMP);

// ---------- base64url de texto (com acentos) ----------
function paraBase64url(texto) {
  const bytes = new TextEncoder().encode(texto);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function deBase64url(cod) {
  const b64 = cod.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((cod.length + 3) % 4);
  const bin = atob(b64);
  return new TextDecoder().decode(Uint8Array.from(bin, (ch) => ch.charCodeAt(0)));
}

// Valor em € mi com no máximo 3 casas (null quando não há)
const valor = (x) => (x == null || x === "" || !isFinite(+x) ? null : Math.round(+x * 1000) / 1000);

// ---------- Codificar ----------
// time = dados do time criado do zero ({ n, sigla, c, c2, modelo, lg, caixa }), só quando o clube é um deles
export function codificarPlano(plano, time = null) {
  const c = plano.club;
  // Jogadores criados ganham ids curtos ("N0", "N1"...) só dentro do link
  const curtoCriado = new Map((plano.custom || []).map((p, i) => [p.id, "N" + i]));
  const id = (x) => {
    if (curtoCriado.has(x)) return curtoCriado.get(x);
    const pre = c + "-";
    return x.startsWith(pre) && /^\d+$/.test(x.slice(pre.length)) ? +x.slice(pre.length) : x;
  };
  const o = { v: VERSAO, c, b: valor(plano.budget), f: plano.form };
  if (plano.nome) o.n = plano.nome;
  const s = Object.entries(plano.st || {}).filter(([, x]) => x && ST[x.s]).map(([k, x]) => [id(k), ST[x.s], valor(x.fee)]);
  if (s.length) o.s = s;
  const i = (plano.ins || []).filter((m) => IN[m.type]).map((m) => [id(m.id), IN[m.type], valor(m.fee)]);
  if (i.length) o.i = i;
  const e = Object.entries(plano.emp || {}).filter(([, x]) => x && EMP[x.s]).map(([k, x]) => [id(k), EMP[x.s], valor(x.fee)]);
  if (e.length) o.e = e;
  const vagas = FORMS[plano.form] || [];
  if (Object.keys(plano.xi || {}).length) o.x = vagas.map((_, v) => (plano.xi[v] ? id(plano.xi[v]) : 0));
  const r = Object.entries(plano.res || {}).filter(([, l]) => l?.length).map(([v, l]) => [+v, ...l.map(id)]);
  if (r.length) o.r = r;
  const u = (plano.custom || []).map((p) => [curtoCriado.get(p.id), p.n, p.pos, p.a, valor(p.v)]);
  if (u.length) o.u = u;
  if (plano.base?.length) o.p = [...plano.base];
  if (time) o.t = { n: time.n, s: time.sigla, c: time.c, c2: time.c2, m: time.modelo, l: time.lg, x: valor(time.caixa) };
  return paraBase64url(JSON.stringify(o));
}

// Endereço completo para compartilhar (a página atual, sem filtros, com #plano=...)
export function linkDoPlano(plano, time = null, base = window.location) {
  return base.origin + base.pathname + "#plano=" + codificarPlano(plano, time);
}

// Código do plano no endereço ("#plano=..."), ou null
export function codigoDaUrl(hash = window.location.hash) {
  const m = /^#plano=([A-Za-z0-9_-]{4,20000})$/.exec(hash || "");
  return m ? m[1] : null;
}

// O link usa jogadores da base (sub-20)? (aí é preciso carregar a base antes de decodificar)
export function linkUsaBase(codigo) {
  try { return /"(tm|sofa):\d|-b(tm|sofa)\d/.test(deBase64url(codigo)); } catch (e) { return false; }
}

// ---------- Decodificar (com conferência de tudo) ----------
const texto = (x, max) => (typeof x === "string" ? x.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, max) : "");
const cor = (x) => (typeof x === "string" && /^#[0-9a-f]{6}$/i.test(x) ? x.toLowerCase() : null);
const dinheiroOk = (x) => { const v = valor(x); return v != null && v >= 0 && v < 100000 ? v : null; };

// Devolve { plano, time } (time = null para clube real) ou lança um erro com uma mensagem para a pessoa
export function decodificarPlano(codigo) {
  let o;
  try { o = JSON.parse(deBase64url(codigo)); } catch (e) { throw new Error("Este link de plano está incompleto ou foi alterado."); }
  if (!o || typeof o !== "object" || Array.isArray(o)) throw new Error("Este link de plano está incompleto ou foi alterado.");
  if (o.v !== VERSAO) throw new Error("Este link foi feito numa versão do Plantel que este site não reconhece.");

  // Clube: um clube da base, ou um time criado do zero que vem junto no link
  let club = o.c, time = null;
  if (o.t) {
    const t = o.t;
    const n = texto(t.n, 40), lg = typeof t.l === "string" && D.LG[t.l] ? t.l : null;
    if (typeof club !== "string" || !/^U\d{1,16}$/.test(club) || !n || !lg) throw new Error("O time deste link não pôde ser lido.");
    time = {
      n, lg,
      sigla: texto(t.s, 20).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 3) || n.slice(0, 3).toUpperCase(),
      c: cor(t.c) || "#0b3d91", c2: cor(t.c2) || "#ffffff",
      modelo: MODELOS.some(([m]) => m === t.m) ? t.m : "classico",
      caixa: dinheiroOk(t.x) ?? 0,
    };
    // A chave do link pode já ser de outro time de quem abriu: aí o time recebido ganha uma chave nova.
    // É o mesmo time (a pessoa abriu o próprio link): usa o que já existe.
    if (D.CL[club] && !(D.CL[club].criado && D.CL[club].n === time.n)) club = "U" + Date.now();
    // Entra em D.CL só para a prévia (marcado como temporário); ao salvar, vira um time de verdade (registrarTimes)
    if (!D.CL[club]) D.CL[club] = { k: club, lg, n, coach: "", c: time.c, c2: time.c2, hd: 0, p: [], nn: norm(n), criado: true, sigla: time.sigla, modelo: time.modelo, temporario: true };
  } else if (typeof club !== "string" || !D.CL[club] || D.CL[club].criado) {
    throw new Error("O clube deste plano não está mais no Plantel.");
  }

  // Jogadores criados: ids novos (não podem bater com os de quem abre o link)
  const custom = [], idCriado = new Map(), carimbo = Date.now();
  for (const u of Array.isArray(o.u) ? o.u.slice(0, 60) : []) {
    if (!Array.isArray(u)) continue;
    const [cid, n0, pos, a, v] = u, n = texto(n0, 40);
    if (typeof cid !== "string" || !/^N\d{1,3}$/.test(cid) || !n || idCriado.has(cid)) continue;
    const id = "NOVO" + carimbo + "x" + custom.length;
    idCriado.set(cid, id);
    custom.push({ id, n, pos: ORDER.includes(pos) ? pos : "MC", a: Number.isInteger(a) && a >= 15 && a <= 45 ? a : 22, v: dinheiroOk(v), nat: "", club: "NOVO", num: "", ctr: "" });
  }
  const resolver = (x) => {
    if (typeof x === "number" && Number.isInteger(x) && x >= 0) return D.BYID[club + "-" + x] ? club + "-" + x : null;
    if (typeof x !== "string") return null;
    if (idCriado.has(x)) return idCriado.get(x);
    return D.BYID[x] ? x : null;
  };
  const lista = (l, max) => (Array.isArray(l) ? l.slice(0, max).filter(Array.isArray) : []);

  // Orçamento: o do link; sem ele, o caixa inicial do time criado (ou null: a pessoa informa ao abrir)
  const plano = { club, budget: dinheiroOk(o.b) ?? (time ? time.caixa : null), st: {}, ins: [], form: FORMS[o.f] ? o.f : "4-3-3", xi: {}, custom };
  const nome = texto(o.n, 40);
  if (nome) plano.nome = nome;

  // Saídas: só jogadores do próprio clube
  for (const [x, s, fee] of lista(o.s, 200)) {
    const id = resolver(x);
    if (!id || !ST_[s] || D.BYID[id]?.club !== club) continue;
    plano.st[id] = { s: ST_[s], fee: ST_[s] === "vende" ? dinheiroOk(fee) ?? 0 : dinheiroOk(fee) };
  }
  // Chegadas: jogadores de outros clubes (ou criados), sem repetir
  const chegou = new Set();
  for (const [x, t, fee] of lista(o.i, 200)) {
    const id = resolver(x);
    if (!id || !IN_[t] || chegou.has(id) || D.BYID[id]?.club === club) continue;
    if (!D.BYID[id] && !custom.some((p) => p.id === id)) continue;
    chegou.add(id);
    plano.ins.push({ id, type: IN_[t], fee: dinheiroOk(fee) });
  }
  // Criados que não chegaram (link alterado): ficam de fora
  plano.custom = custom.filter((p) => chegou.has(p.id));
  // Empréstimos: só jogadores que estão emprestados de/para este clube
  const emp = {};
  for (const [x, s, fee] of lista(o.e, 200)) {
    const id = resolver(x), p = id && D.BYID[id];
    if (!p || !EMP_[s] || !p.emp) continue;
    const doClube = p.club === club || (D.EMP[club]?.out || []).some((m) => m.id === id);
    if (doClube) emp[id] = { s: EMP_[s], fee: dinheiroOk(fee) };
  }
  if (Object.keys(emp).length) plano.emp = emp;
  // Jogadores da base que sobem: só os da base deste clube que existem (sem repetir)
  const base = [...new Set((Array.isArray(o.p) ? o.p.slice(0, 60) : []).filter((x) => typeof x === "string" && /^(tm|sofa):\d{1,12}$/.test(x) && daBase(club, x)))];
  if (base.length) plano.base = base;

  // Titulares e reservas: só quem está no elenco planejado (o resto o completarTime arruma)
  const noElenco = new Set(elencoAtual(plano).filter(Boolean).map((p) => p.id));
  const usados = new Set(), faltam = new Set();
  const vagas = FORMS[plano.form];
  const xs = Array.isArray(o.x) ? o.x : [];
  if (xs.length) vagas.forEach((_, v) => {
    const x = xs[v], id = resolver(x);
    if (id && noElenco.has(id) && !usados.has(id)) { plano.xi[v] = id; usados.add(id); }
    else if (x !== 0) faltam.add(v); // tinha alguém e ele não existe mais (ou o link foi alterado): preenche depois
  });
  const res = {};
  for (const [v, ...ids] of lista(o.r, vagas.length)) {
    if (!Number.isInteger(v) || v < 0 || v >= vagas.length) continue;
    const l = ids.map(resolver).filter((id) => id && noElenco.has(id) && !usados.has(id)).slice(0, 2);
    l.forEach((id) => usados.add(id));
    if (l.length) res[v] = l;
  }
  if (Object.keys(res).length) plano.res = res;
  // Sem titulares no link: escala sozinho (a prévia mostra o campinho cheio); vagas que perderam o jogador: preenche
  if (!Object.keys(plano.xi).length) escalarSozinho(plano);
  else if (faltam.size) preencherVagas(plano, faltam);
  completarTime(plano);
  return { plano, time };
}

// ---------- Dados do cartão (tela do plano recebido e imagem) ----------
// Tudo o que o cartão mostra, já calculado: clube, temporada, os 11 no campo, quem chega e quem sai e os números.
export function dadosDoCartao(plano, { nomePlano = "", criterio = "v" } = {}) {
  const c = D.CL[plano.club], L = D.LG[c.lg], k = plano.club;
  const doClube = new Set(elencoOriginal(plano).map((p) => p.id));
  const vieram = new Set([...plano.ins.map((m) => m.id), ...voltam(plano).map((m) => m.p.id), ...promovidos(plano).map((p) => p.id)]);
  const vagas = FORMS[plano.form].map(([vaga, x, y], i) => {
    const p = plano.xi[i] ? jogador(plano, plano.xi[i]) : null;
    return { vaga, x, y, p, novo: !!p && (vieram.has(p.id) || !doClube.has(p.id)) };
  });
  const porQualidade = (a, b) => (b.p.ovr ?? 0) - (a.p.ovr ?? 0) || (b.p.v || 0) - (a.p.v || 0);
  // "de" = clube de onde o jogador vem (jogador criado não tem)
  const origem = (p) => (p && p.club !== k && D.CL[p.club] ? D.CL[p.club].n : null);
  const chegam = [
    ...plano.ins.map((m) => { const p = jogador(plano, m.id); return { p, tipo: m.type, fee: m.fee, de: origem(p) }; }).filter((m) => m.p),
    ...voltam(plano).map((m) => ({ p: m.p, tipo: "volta", fee: null })),
    ...promovidos(plano).map((p) => ({ p, tipo: "base", fee: null })),
  ].sort(porQualidade);
  const saem = [
    ...saidas(plano).filter((m) => m.p).map((m) => ({ p: m.p, tipo: m.x.s, fee: m.x.fee })),
    ...vendidosFora(plano).map((m) => ({ p: m.p, tipo: "vende", fee: m.x.fee, foraEmprestado: true })),
    ...devolvidos(plano).map((m) => ({ p: m.p, tipo: "devolve", fee: null })),
  ].sort(porQualidade);
  const sq = elencoAtual(plano).filter(Boolean);
  const antes = c.criado ? null : forcaAntes(plano, criterio), depois = forcaDoTime(plano);
  return {
    k, clube: c, liga: L, temporada: L.plan, nomePlano, formacao: plano.form, vagas, chegam, saem,
    forca: { antes: antes?.media ?? null, depois: depois?.media ?? null },
    ...(({ caixa, vendas, compras }) => ({ caixa, vendas, compras }))(calcularDinheiro(plano)),
    valor: sq.reduce((s, p) => s + (p.v || 0), 0),
    idade: sq.length ? sq.reduce((s, p) => s + (p.a || 0), 0) / sq.length : null,
    jogadores: sq.length,
  };
}
