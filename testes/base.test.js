// Jogadores da base (sub-20): public/base-sub20.json e src/logica/base.js.
import fs from "node:fs";
import { afterEach, beforeAll, expect, test } from "vitest";
import { D, carregarDados } from "../src/logica/dados.js";
import { FILTROS_PADRAO } from "../src/logica/constantes.js";
import { elencoAtual, nChegam, novoPlano } from "../src/logica/elenco.js";
import { calcularDinheiro, precoDeCompra } from "../src/logica/dinheiro.js";
import { completarTime, escalarSozinho } from "../src/logica/escalacao.js";
import { contarEstrangeiros, ehEstrangeiro } from "../src/logica/estrangeiros.js";
import { buscarJogadores, contarFiltros } from "../src/logica/mercado.js";
import { LISTA_PADRAO, filtrarLista, lerFiltrosDaUrl, urlDosFiltros } from "../src/logica/lista.js";
import { codificarPlano, decodificarPlano, linkUsaBase } from "../src/logica/compartilhar.js";
import { baseDoClube, carregarBase, contratoNoProfissional, daBase, numeroNoProfissional, promovidos, temBase } from "../src/logica/base.js";
import { criarEstado, simularDatas, totalDatas } from "../src/logica/simulacao/temporada.js";
import { concluirVirada, novaCarreira, prepararVirada } from "../src/logica/carreira/carreira.js";
import { sincronizarMundo } from "../src/logica/carreira/mundo.js";

const JSON_BASE = JSON.parse(fs.readFileSync("public/base-sub20.json", "utf8"));

beforeAll(async () => {
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync("public/" + url, "utf8")) });
  await carregarDados();
  await carregarBase();
});
afterEach(() => sincronizarMundo(null));

const porNome = (lg, nome) => D.CLUBS.find((c) => c.lg === lg && c.n === nome)?.k;

test("cada clube das 5 grandes ligas e das Séries A e B tem base carregada (aviso para quem tem menos de 15)", () => {
  const poucos = [];
  for (const lg of ["ENG", "ESP", "ITA", "GER", "FRA", "BRA", "BRB"]) {
    for (const c of D.CLUBS.filter((x) => x.lg === lg)) {
      expect(c.k in JSON_BASE.clubes, `${lg} ${c.n} sem base no arquivo`).toBe(true);
      expect(Array.isArray(D.BASE.porClube[c.k])).toBe(true);
      const n = D.BASE.porClube[c.k].length;
      if (n < 15) poucos.push(`${c.n} (${lg}): ${n}`);
    }
  }
  if (poucos.length) console.warn(`Clubes com menos de 15 jogadores na base (${poucos.length}):\n  ` + poucos.join("\n  "));
  expect(D.BASE.todos.length).toBeGreaterThan(3000);
  expect(temBase(porNome("BRA", "Flamengo"))).toBe(true);
});

test("a base entra no D.BYID mas não no D.ALL, sem repetir quem já é profissional", () => {
  const pro = new Set(D.ALL.map((p) => p.nn + "|" + p.nasc));
  for (const p of D.BASE.todos) {
    expect(pro.has(p.nn + "|" + p.nasc)).toBe(false);
    expect(D.BYID[p.id]).toBe(p);
    expect(p.sub20).toBe(true);
    expect(p.a).toBeGreaterThanOrEqual(13);
    expect(p.v).toBeGreaterThan(0); // sem valor: € 0,1 mi (o preço de compra tem o mínimo de € 0,1 mi)
  }
  expect(D.ALL.some((p) => p.sub20)).toBe(false);
  // Ordem por overall
  const l = baseDoClube(porNome("BRA", "Palmeiras"));
  for (let i = 1; i < l.length; i++) expect(l[i - 1].ovr ?? 0).toBeGreaterThanOrEqual(l[i].ovr ?? 0);
});

test("subir para o profissional: sai da base, entra no elenco sem custo, conta nos estrangeiros e pode ser escalado; voltar desfaz", () => {
  const k = porNome("BRA", "Flamengo");
  const P = novoPlano(k);
  escalarSozinho(P, "v");
  // Um estrangeiro da base (só com outra nacionalidade) e um brasileiro
  const est = D.BASE.todos.find((p) => ehEstrangeiro(p, "BRA")) && baseDoClube(k).find((p) => ehEstrangeiro(p, "BRA"));
  const alvo = est || baseDoClube(k)[0];
  const antes = { n: elencoAtual(P).length, chegam: nChegam(P), caixa: calcularDinheiro(P).caixa, est: contarEstrangeiros(P).elenco, base: baseDoClube(k, P).length };

  P.base = [alvo.chave];
  completarTime(P);
  expect(promovidos(P).map((p) => p.id)).toEqual([alvo.id]);
  expect(elencoAtual(P).length).toBe(antes.n + 1);
  expect(nChegam(P)).toBe(antes.chegam + 1);
  expect(calcularDinheiro(P).caixa).toBe(antes.caixa); // sem custo no caixa
  expect(baseDoClube(k, P).length).toBe(antes.base - 1);
  expect(baseDoClube(k, P).some((p) => p.id === alvo.id)).toBe(false);
  if (est) expect(contarEstrangeiros(P).elenco).toBe(antes.est + 1);
  // Número livre mais perto do dele e contrato (o da base ou 3 anos)
  const num = numeroNoProfissional(P, alvo, elencoAtual(P));
  expect(elencoAtual(P).filter((p) => p.id !== alvo.id && +p.num === num).length).toBe(0);
  expect(contratoNoProfissional(alvo, D.LG.BRA)).toMatch(/^\d{4}-\d{2}$/);
  // Escalado como titular (o completarTime mantém)
  P.xi[0] = alvo.id;
  completarTime(P);
  expect(P.xi[0]).toBe(alvo.id);
  if (est) expect(contarEstrangeiros(P).campo).toBeGreaterThanOrEqual(1);

  // Voltar para a base: sai do elenco e do time
  P.base = [];
  delete P.xi[0];
  completarTime(P);
  expect(elencoAtual(P).length).toBe(antes.n);
  expect(Object.values(P.xi)).not.toContain(alvo.id);
  expect(baseDoClube(k, P).length).toBe(antes.base);
});

test("plano antigo sem o campo base abre normalmente; o link leva quem subiu", () => {
  const k = porNome("BRA", "Palmeiras");
  const antigo = { club: k, budget: 30, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] };
  expect(promovidos(antigo)).toEqual([]);
  expect(elencoAtual(antigo).length).toBe(elencoAtual(novoPlano(k)).length);
  escalarSozinho(antigo, "v");
  expect(Object.keys(antigo.xi).length).toBe(11);
  expect(linkUsaBase(codificarPlano(antigo))).toBe(false);

  const b = baseDoClube(k)[0];
  const P = { ...novoPlano(k), budget: 30, base: [b.chave, "tm:999999999"] }; // o 2º não existe
  escalarSozinho(P, "o");
  const cod = codificarPlano(P);
  expect(linkUsaBase(cod)).toBe(true);
  const { plano } = decodificarPlano(cod);
  expect(plano.base).toEqual([b.chave]);
  expect(promovidos(plano)[0].id).toBe(b.id);
  expect(daBase(k, b.chave)).toBe(b);
});

test("Mercado: 'Incluir base' desligado por padrão; ligado, a base dos outros clubes aparece; Lista: ligado por padrão", () => {
  const k = porNome("BRA", "Flamengo");
  const P = { ...novoPlano(k), budget: 500 };
  expect(FILTROS_PADRAO.base).toBe(false);
  const F = { ...FILTROS_PADRAO, fit: false };
  expect(buscarJogadores(P, "", 0, F, new Map()).some((p) => p.sub20)).toBe(false);
  const comBase = buscarJogadores(P, "", 0, { ...F, base: true }, new Map());
  expect(comBase.some((p) => p.sub20)).toBe(true);
  expect(comBase.some((p) => p.sub20 && p.club === k)).toBe(false); // a do próprio clube fica na aba Base
  expect(contarFiltros({ ...F, base: true })).toBe(contarFiltros(F) + 1);
  // Contratar um da base de outro clube: preço = valor (mínimo € 0,1 mi)
  const de = comBase.find((p) => p.sub20);
  P.ins.push({ id: de.id, type: "compra", fee: de.v });
  expect(elencoAtual(P).some((p) => p.id === de.id)).toBe(true);
  expect(precoDeCompra(de)).toBeGreaterThanOrEqual(0.1);

  expect(LISTA_PADRAO.base).toBe(true);
  expect(filtrarLista({ ...LISTA_PADRAO, q: "" }).some((p) => p.sub20)).toBe(true);
  expect(filtrarLista({ ...LISTA_PADRAO, base: false }).some((p) => p.sub20)).toBe(false);
  expect(urlDosFiltros({ ...LISTA_PADRAO, base: false })).toContain("base=0");
  expect(lerFiltrosDaUrl("?jogadores&base=0").base).toBe(false);
  expect(lerFiltrosDaUrl("?jogadores").base).toBe(true);
});

test("carreira: quem sobe vira parte do elenco salvo e envelhece; quem passa de 20 anos sai da base", () => {
  const k = porNome("BRA", "Flamengo");
  const { car, plano } = novaCarreira({ club: k, tecnico: "Teste" });
  const b = baseDoClube(k)[0];
  plano.base = [b.chave];
  escalarSozinho(plano, "o");
  const e0 = criarEstado(plano, { semente: 7, semPrevisaoCopas: true });
  const estado = simularDatas(e0, plano, totalDatas(e0));
  const previa = prepararVirada(car, estado, plano);
  expect(previa.fica).toContain(b.id);
  // Avisos de quem sai da base (completa 21 anos): todos têm 21+ na próxima temporada
  for (const x of previa.saemDaBase) expect(x.a).toBeGreaterThan(20);
  const r = concluirVirada(car, previa, { renovar: new Set(), promover: new Set(), novoClube: null }, plano);
  const salvo = r.car.base.find((x) => x.id === b.id);
  expect(salvo).toMatchObject({ sub20: true, club: k, t0: 1 });

  sincronizarMundo(r.car);
  const p = D.BYID[b.id];
  expect(p).not.toBe(b); // agora é profissional (objeto do mundo da carreira)
  expect(p.club).toBe(k);
  expect(p.a).toBe(b.orig.a + 1);
  expect(D.ALL).toContain(p);
  expect(r.plano.xi && elencoAtual(r.plano).some((x) => x.id === b.id)).toBe(true);
  // A base da 2ª temporada: ninguém com mais de 20 anos, e o promovido não está mais nela
  const base2 = baseDoClube(k);
  expect(base2.every((x) => x.a <= 20)).toBe(true);
  expect(base2.some((x) => x.id === b.id)).toBe(false);
  for (const x of previa.saemDaBase) expect(base2.some((y) => y.id === x.id)).toBe(false);

  // De volta ao mundo real: a base volta às idades reais
  sincronizarMundo(null);
  expect(D.BYID[b.id]).toBe(b);
  expect(b.a).toBe(b.orig.a);
});
