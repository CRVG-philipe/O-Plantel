// Modo carreira: logica/carreira/mundo.js e logica/carreira/carreira.js, com o simulador de verdade.
import fs from "node:fs";
import { afterEach, beforeAll, expect, test } from "vitest";
import { D, carregarDados } from "../src/logica/dados.js";
import { criarEstado, simularDatas, totalDatas, tabelaAtual } from "../src/logica/simulacao/temporada.js";
import { concluirVirada, novaCarreira, prepararVirada, objetivoDaTemporada, piramide, financasDaTemporada, avaliar, anoDaTemporada } from "../src/logica/carreira/carreira.js";
import { aposenta, deltaOvr, deslocarAnos, h01, sincronizarMundo, trajetoria } from "../src/logica/carreira/mundo.js";
import { rotuloLiga } from "../src/logica/simulacao/composicao.js";
import { escalarSozinho } from "../src/logica/escalacao.js";

beforeAll(async () => {
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync("public/" + url, "utf8")) });
  await carregarDados();
});
afterEach(() => sincronizarMundo(null));

const porNome = (lg, nome) => D.CLUBS.find((c) => c.lg === lg && c.n === nome)?.k;

// Joga uma temporada inteira da carreira e vira para a seguinte
function jogarTemporada(car, plano, semente, escolhas = {}) {
  sincronizarMundo(car);
  if (!Object.keys(plano.xi).length) escalarSozinho(plano, "o");
  const e0 = criarEstado(plano, { semente, semPrevisaoCopas: true });
  const estado = simularDatas(e0, plano, totalDatas(e0)); // devolve o estado novo
  const previa = prepararVirada(car, estado, plano);
  const renovar = new Set(previa.contratos.filter((c) => c.padrao).map((c) => c.p.id));
  const promover = new Set(previa.base.slice(0, 1).map((b) => b.id));
  const novoClube = previa.avaliacao.demitido ? previa.ofertas[0]?.k : escolhas.novoClube || null;
  const r = concluirVirada(car, previa, { renovar, promover, novoClube }, plano);
  return { estado, previa, ...r };
}

test("carreira: 3 temporadas do Flamengo com o simulador (liga, copas, acesso/rebaixamento, mundo, finanças, histórico)", () => {
  const fla = porNome("BRA", "Flamengo");
  let { car, plano } = novaCarreira({ club: fla, tecnico: "Philipe" });
  expect(car.temporada).toBe(1);
  expect(plano.carreira).toBe(car.id);
  expect(car.objetivo.tipo).toBe("titulo");
  const idadeAntes = D.BYID[fla + "-0"].a, braAntes = D.CLUBS.filter((c) => c.lg === "BRA").length;
  const t0 = Date.now();
  for (let s = 1; s <= 3; s++) {
    const r = jogarTemporada(car, plano, 100 + s);
    const { previa } = r;
    expect(previa.pos).toBeGreaterThanOrEqual(1);
    expect(previa.n).toBe(20);
    // Brasil: BRA, BRB e BRC, 4 sobem e 4 caem entre cada par
    expect(piramide("BRA").sort()).toEqual(["BRA", "BRB", "BRC"]);
    expect(previa.ligasNovas.BRA.length).toBe(20);
    expect(previa.ligasNovas.BRB.length).toBe(20);
    expect(new Set([...previa.ligasNovas.BRA, ...previa.ligasNovas.BRB, ...previa.ligasNovas.BRC]).size)
      .toBe(previa.ligasNovas.BRA.length + previa.ligasNovas.BRB.length + previa.ligasNovas.BRC.length);
    expect(previa.base.length).toBe(3);
    car = r.car; plano = r.plano;
    expect(car.temporada).toBe(s + 1);
    expect(car.historico.length).toBe(s);
    expect(car.historico[s - 1].ano).toBe(anoDaTemporada("BRA", s));
  }
  console.log("3 temporadas em", Date.now() - t0, "ms", car.historico.map((h) => `${h.ano} ${h.ligaNome} ${h.pos}º ${h.titulos.join(",")}`));
  // Mundo da temporada 4: todos 3 anos mais velhos, rótulos de 2030
  sincronizarMundo(car);
  const p = D.BYID[fla + "-0"];
  if (D.ALL.includes(p)) expect(p.a).toBe(idadeAntes + 3);
  expect(rotuloLiga("BRA")).toMatch(/2030/);
  expect(D.LG.BRA.plan).toBe("2030");
  expect(D.CLUBS.filter((c) => c.lg === "BRA").length).toBe(braAntes);
  // A temporada 4 monta normalmente, com a liga da carreira
  const e4 = criarEstado(plano, { semente: 9, semPrevisaoCopas: true });
  expect(e4.liga).toBe(car.liga);
  expect(e4.composicao.clubes).toEqual(expect.arrayContaining([car.club]));
  expect(Object.keys(e4.pendenciasResolvidas)).toEqual([]);
  // Voltar ao mundo real
  sincronizarMundo(null);
  expect(D.BYID[fla + "-0"].a).toBe(idadeAntes);
  expect(D.LG.BRA.plan).toBe("2027");
  expect(rotuloLiga("BRA")).toMatch(/2027/);
});

test("mundo: evolução pela idade, aposentadoria de veteranos, sorteios variados e anos nos rótulos", () => {
  // Jovem com potencial alto sobe; veterano cai (média de muitos jogadores fictícios)
  const media = (a, o) => { let s = 0; for (let i = 0; i < 400; i++) s += deltaOvr("X" + i, 1, a, o); return s / 400; };
  expect(media(18, 60)).toBeGreaterThan(1.2);
  expect(media(26, 75)).toBeGreaterThan(0.2); // no auge ainda sobe um pouco
  expect(media(26, 75)).toBeLessThan(0.9);
  expect(media(28, 75)).toBeGreaterThan(0); // 28 anos: mantém ou sobe, na média
  expect(media(31, 75)).toBeLessThan(-0.4);
  expect(media(33, 75)).toBeLessThan(-1.4);
  expect(media(19, 91)).toBeLessThan(1.5); // quem já é craque cresce pouco
  // Ids vizinhos não evoluem igual (sorteio bem misturado)
  const viz = new Set(Array.from({ length: 30 }, (_, i) => deltaOvr("T42-" + i, 1, 21, 70)));
  expect(viz.size).toBeGreaterThan(3);
  // Aposentadoria: quase todo mundo com 38, ninguém com 25
  let a38 = 0, a25 = 0;
  for (let i = 0; i < 300; i++) { if (aposenta("Y" + i, 1, 37, 70)) a38++; if (aposenta("Y" + i, 1, 24, 70)) a25++; }
  expect(a38).toBeGreaterThan(250);
  expect(a25).toBe(0);
  // Trajetória: sempre a mesma; valor cai com a idade
  expect(trajetoria("Z1", 80, 50, 31, 4)).toEqual(trajetoria("Z1", 80, 50, 31, 4));
  expect(trajetoria("Z1", 80, 50, 31, 4).v).toBeLessThan(50);
  expect(deslocarAnos("Brasileirão 2027", 2)).toBe("Brasileirão 2029");
  expect(deslocarAnos("Premier League 2027/28", 1)).toBe("Premier League 2028/29");
  expect(deslocarAnos("Champions League 2027/28", 3)).toBe("Champions League 2030/31");
});

test("carreira de clube rebaixado na vida real começa na divisão certa (Botafogo na Série B de 2027)", () => {
  const bot = porNome("BRA", "Botafogo");
  const { car } = novaCarreira({ club: bot, tecnico: "Teste" });
  expect(car.liga).toBe("BRB");
  expect(["acesso", "titulo", "topo"]).toContain(car.objetivo.tipo); // um dos mais fortes da Série B
  expect(car.noticias[0]).toMatch(/Teste assume o Botafogo/);
});

test("finanças e diretoria: campeão ganha mais que o último; demissão abaixo de 15%", () => {
  const base = { lg: "BRA", n: 20, campanhas: [], valorElenco: 100 };
  const campeao = financasDaTemporada({ ...base, pos: 1 }), ultimo = financasDaTemporada({ ...base, pos: 20 });
  expect(campeao.saldo).toBeGreaterThan(ultimo.saldo);
  expect(campeao.folha).toBeCloseTo(14, 5);
  const car = { confianca: 30, objetivo: { tipo: "meio", meta: 12 } };
  expect(avaliar(car, { pos: 3, n: 20, titulos: 0, caiu: false, subiu: false }).cumpriu).toBe(true);
  expect(avaliar(car, { pos: 19, n: 20, titulos: 0, caiu: true, subiu: false }).demitido).toBe(true);
  expect(avaliar({ confianca: 50, objetivo: { tipo: "acesso", meta: 4 } }, { pos: 2, n: 20, titulos: 0, caiu: false, subiu: true }).delta).toBeGreaterThan(15);
  // Objetivo pela força: o mais forte da liga briga pelo título
  const fla = porNome("BRA", "Flamengo");
  expect(objetivoDaTemporada(fla, "BRA", D.CLUBS.filter((c) => c.lg === "BRA").map((c) => c.k)).tipo).toBe("titulo");
});

test("evolução: aos 27 e 28 anos sobem mais jogadores do que caem; aos 31, caem mais", () => {
  for (const idade of [27, 28]) {
    let sobem = 0, caem = 0;
    for (let i = 0; i < 1000; i++) { const d = deltaOvr("E" + i, 1, idade, 72); if (d > 0) sobem++; if (d < 0) caem++; }
    expect(sobem).toBeGreaterThan(2 * caem);
  }
  let sobem = 0, caem = 0;
  for (let i = 0; i < 1000; i++) { const d = deltaOvr("E" + i, 1, 31, 72); if (d > 0) sobem++; if (d < 0) caem++; }
  expect(caem).toBeGreaterThan(2 * sobem);
});

test("mundo estável: em 10 temporadas o overall médio e o número de craques ficam parecidos com os de hoje", () => {
  // O mundo inteiro (sem as transferências): evolução, aposentadoria e um jovem da base no lugar de quem para
  let ps = D.ALL.filter((p) => p.ovr != null && p.a).map((p) => ({ id: p.id, o: p.ovr, a: p.a }));
  const medir = () => ({ media: ps.reduce((s, p) => s + p.o, 0) / ps.length, craques: ps.filter((p) => p.o >= 85).length, bons: ps.filter((p) => p.o >= 80).length });
  const antes = medir();
  for (let t = 1; t < 10; t++) {
    ps = ps.map((p) => {
      if (aposenta(p.id, t, p.a, p.o)) {
        const id = `R${t}-${p.id}`; // como o substituto em mundo.js
        return { id, o: Math.max(48, Math.min(76, Math.round(p.o - 10 + h01("rovr", id) * 8))), a: 17 + Math.floor(h01("rida", id) * 3) };
      }
      return { id: p.id, o: Math.max(40, Math.min(94, p.o + deltaOvr(p.id, t, p.a, p.o))), a: p.a + 1 };
    });
  }
  const depois = medir();
  console.log("mundo: hoje", antes, "daqui a 9 temporadas", depois);
  expect(Math.abs(depois.media - antes.media)).toBeLessThan(1.5);
  expect(depois.craques).toBeLessThan(antes.craques * 1.6);
  expect(depois.craques).toBeGreaterThan(antes.craques * 0.6);
  expect(depois.bons).toBeLessThan(antes.bons * 1.6);
});


test("idades: data de nascimento errada vira idade estimada (nunca um jogador de 0 a 4 anos), também ao longo da carreira", () => {
  // Samuel Tochukwu (Noruega) veio do Transfermarkt com "2026-09-01" (data de entrada no clube) como nascimento
  const p = D.ALL.find((x) => x.n === "Samuel Tochukwu");
  expect(p.nasc).toBe("2026-09-01");
  expect(p.aEst).toBe(true);
  expect(p.a).toBeGreaterThanOrEqual(18);
  expect(p.a).toBeLessThanOrEqual(21);
  expect(D.ALL.filter((x) => !(x.a >= 15))).toEqual([]);
  // Na carreira, todos só envelhecem: nada abaixo de 15 anos na 6ª temporada
  const { car } = novaCarreira({ club: porNome("BRA", "Flamengo"), tecnico: "x" });
  sincronizarMundo({ ...car, temporada: 6 });
  expect(D.ALL.filter((x) => !(x.a >= 15)).map((x) => x.n + " " + x.a)).toEqual([]);
});
