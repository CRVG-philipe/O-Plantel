// Mundiais: Copa Intercontinental (todo ano) e Copa do Mundo de Clubes (2029, 2033...), em copas.js e temporada.js
import fs from "node:fs";
import { afterEach, beforeAll, expect, test } from "vitest";
import { D, carregarDados } from "../src/logica/dados.js";
import { campeaoDe, criarEstado, datasDe, esqCopa, simularDatas, totalDatas } from "../src/logica/simulacao/temporada.js";
import { CONFEDS, campanhaCopa, classificarMundial, confedDe, mundiaisDaTemporada, nomeCopa, participantesDe, proximoMundial, vistasCopa } from "../src/logica/simulacao/copas.js";
import { novoPlano } from "../src/logica/elenco.js";
import { escalarSozinho } from "../src/logica/escalacao.js";
import { concluirVirada, novaCarreira, prepararVirada } from "../src/logica/carreira/carreira.js";
import { sincronizarMundo } from "../src/logica/carreira/mundo.js";

beforeAll(async () => {
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync("public/" + url, "utf8")) });
  await carregarDados();
});
afterEach(() => sincronizarMundo(null));

const porNome = (lg, nome) => D.CLUBS.find((c) => c.lg === lg && c.n === nome)?.k;
const planoDe = (k) => { const p = novoPlano(k); escalarSozinho(p, "o"); return p; };
const jogar = (plano, semente) => { const e0 = criarEstado(plano, { semente, semPrevisaoCopas: true, mercadoAtivo: false }); return simularDatas(e0, plano, totalDatas(e0)); };

test("Intercontinental 2027 numa temporada brasileira: o campeão da Libertadores 2027 entra no Dérbi das Américas, em dezembro", () => {
  const fla = porNome("BRA", "Flamengo"), plano = planoDe(fla);
  const e = jogar(plano, 7);
  expect(mundiaisDaTemporada("BRA")).toEqual({ INT: 2027, MUN: null, cal: true });
  expect(Object.keys(e.copas)).toEqual(expect.arrayContaining(["LIB", "INT"]));
  expect(e.copas.MUN).toBeUndefined(); // 2027: sem Copa do Mundo de Clubes
  const p = e.copas.INT.part;
  expect(p.libNaTemporada).toBe(true);
  expect(p.conmebol).toEqual([]);
  for (const c of ["uefa", "concacaf", "afc", "caf", "ofc"]) { expect(p[c].length).toBe(1); expect(confedDe(p[c][0])).toBe(c); }
  expect(p.ofc).toEqual([porNome("AUS", "Auckland FC")]);
  // Ordem do calendário: a final da Libertadores vem antes do Dérbi; o Dérbi, a Challenger e a final, depois da última rodada da liga
  const datas = datasDe(e), idx = (c, r) => datas.findIndex((x) => x.c === c && x.r === r);
  const E = esqCopa(e, "INT"), ELib = esqCopa(e, "LIB");
  expect(E.etapas.map((x) => x.fase)).toEqual(["Eliminatória África-Ásia-Pacífico", "Copa África-Ásia-Pacífico", "Dérbi das Américas", "Copa Challenger", "Final"]);
  const ultimaLiga = Math.max(...datas.map((x, i) => (x.c === "liga" ? i : -1)));
  expect(idx("LIB", ELib.total - 1)).toBeLessThan(idx("INT", 2));
  expect(idx("INT", 2)).toBeGreaterThan(ultimaLiga);
  // Jogos: 5, todos jogados; o Dérbi tem o campeão da Libertadores e o da Concacaf
  const lib = campeaoDe(e, "LIB");
  expect(e.copas.INT.resultados.length).toBe(5);
  expect(e.copas.INT.chaves[2].pares[0]).toEqual(expect.arrayContaining([lib, p.concacaf[0]]));
  expect(e.copas.INT.chaves[4].pares[0]).toContain(p.uefa[0]);
  const campeao = campeaoDe(e, "INT");
  expect(campeao).toBeTruthy();
  // Do Dérbi em diante, campo neutro
  for (const r of [2, 3, 4]) expect(e.copas.INT.agenda[r].jogos[0][2]).toBe(1);
  // A campanha do campeão da Libertadores no Intercontinental aparece (ele entrou durante a temporada)
  expect(campanhaCopa("INT", e.copas.INT, E, lib).fora).toBeFalsy();
  console.log("Intercontinental 2027:", nomeCopa("INT"), "campeão", D.CL[campeao].n, "| Libertadores", D.CL[lib].n);
});

test("Intercontinental numa temporada europeia: em dezembro (meio da temporada), com o campeão da Champions 2026/27 projetado", () => {
  const che = porNome("ENG", "Chelsea"), e = jogar(planoDe(che), 3);
  const p = e.copas.INT.part;
  expect(p.libNaTemporada).toBe(false);
  expect(CONFEDS.every((c) => p[c].length === 1)).toBe(true);
  expect(p.selo[p.uefa[0]]).toBe("projeção");
  const datas = datasDe(e), ligas = datas.filter((x) => x.c === "liga").length;
  const final = datas.findIndex((x) => x.c === "INT" && x.r === 4);
  const antes = datas.slice(0, final).filter((x) => x.c === "liga").length;
  expect(antes / ligas).toBeGreaterThan(0.35);
  expect(antes / ligas).toBeLessThan(0.55);
  expect(campeaoDe(e, "INT")).toBeTruthy();
});

test("campeões reais nos mundiais: PSG, Palmeiras, Toluca, Al-Ahli, Sundowns e Auckland FC são os de 2026", () => {
  const part = classificarMundial({ ano: 2029, cal: true, campeoes: {}, semente: 1 });
  const todos = participantesDe("MUN", part);
  expect(todos.length).toBe(32);
  expect(new Set(todos).size).toBe(32);
  for (const nome of [["FRA", "Paris Saint-Germain"], ["BRA", "Flamengo"], ["BRA", "Palmeiras"], ["MEX", "Cruz Azul"], ["MEX", "CD Toluca"], ["SAU", "Al-Ahli"], ["EGY", "Pyramids FC"], ["RSA", "Mamelodi Sundowns"], ["AUS", "Auckland FC"]]) {
    const k = porNome(...nome);
    expect(todos).toContain(k);
    expect(part.selo[k]).toBe("real");
  }
  // Vagas por confederação (a sede é de qualquer uma)
  const conta = (c) => todos.filter((k) => part.conf[k] === c).length;
  const sede = part.sede[0];
  expect(conta("uefa") - (part.conf[sede] === "uefa")).toBe(12);
  expect(conta("conmebol") - (part.conf[sede] === "conmebol")).toBe(6);
  for (const c of ["concacaf", "afc", "caf"]) expect(conta(c) - (part.conf[sede] === c)).toBe(4);
  expect(conta("ofc")).toBe(1);
  // Pelo ranking, ninguém passa de 2 por país (só campeões podem passar disso); a sede não conta
  const paisDe = (k) => (["BRA", "BRB", "BRC"].includes(D.CL[k].lg) ? "BRA" : D.CL[k].lg.replace(/2$/, ""));
  const pais = {};
  for (const k of [...part.campeoes, ...part.ranking]) pais[paisDe(k)] = (pais[paisDe(k)] || 0) + 1;
  for (const k of part.ranking) expect(pais[paisDe(k)], D.CL[k].n).toBeLessThanOrEqual(2);
  console.log("Mundial 2029:", part.campeoes.map((k) => D.CL[k].n).join(", "), "| ranking:", part.ranking.map((k) => D.CL[k].n).join(", "), "| sede:", D.CL[sede].n);
  expect(proximoMundial(2027)).toBe(2029);
  // Ano certo: o Mundial de 2029 cai na temporada 2029 (ano fechado) e no fim da 2028/29 (europeia)
  try {
    D.ANO = 1; expect(mundiaisDaTemporada("ENG")).toEqual({ INT: 2028, MUN: 2029, cal: false }); expect(mundiaisDaTemporada("BRA").MUN).toBe(null);
    D.ANO = 2; expect(mundiaisDaTemporada("BRA")).toEqual({ INT: 2029, MUN: 2029, cal: true }); expect(mundiaisDaTemporada("ENG").MUN).toBe(null);
    D.ANO = 6; expect(mundiaisDaTemporada("BRA").MUN).toBe(2033); expect(mundiaisDaTemporada("ESP").MUN).toBe(null);
  } finally { D.ANO = 0; }
  expect(mundiaisDaTemporada("ESP").MUN).toBe(null); // fora da carreira (2027/28): não tem Mundial
  expect(proximoMundial(2030)).toBe(2033);
});

test("carreira: a Copa do Mundo de Clubes de 2029 aparece só na temporada certa, com os campeões guardados pela carreira", () => {
  const fla = porNome("BRA", "Flamengo");
  let { car, plano } = novaCarreira({ club: fla, tecnico: "Teste" });
  const vistos = [];
  for (let s = 1; s <= 3; s++) {
    sincronizarMundo(car);
    if (!Object.keys(plano.xi).length) escalarSozinho(plano, "o");
    const e = jogar(plano, 40 + s);
    vistos.push({ ano: 2026 + s, ids: Object.keys(e.copas), int: nomeCopa("INT"), mun: e.copas.MUN ? nomeCopa("MUN") : null });
    if (s === 3) {
      // 2029: Mundial no meio da temporada (junho/julho), antes da metade das rodadas da liga
      expect(e.copas.MUN).toBeTruthy();
      expect(nomeCopa("MUN")).toBe("Copa do Mundo de Clubes da FIFA 2029");
      const part = e.copas.MUN.part, todos = participantesDe("MUN", part);
      expect(todos.length).toBe(32);
      // Campeões guardados pela carreira (Libertadores 2027 e 2028 simuladas) estão no Mundial, como "real"
      for (const y of [2027, 2028]) { const lib = car.campeoes[`conmebol:${y}`]; expect(lib).toBeTruthy(); expect(todos).toContain(lib); expect(part.selo[lib]).toBe("real"); }
      // Formato: 8 grupos de 4 em turno único (3 rodadas), oitavas, quartas, semi e final: 63 jogos
      const E = esqCopa(e, "MUN");
      expect(E.etapas.map((x) => x.fase)).toEqual(["Fase de grupos", "Oitavas", "Quartas", "Semifinal", "Final"]);
      const jogos = e.copas.MUN.resultados.flat().length;
      expect(jogos).toBe(48 + 8 + 4 + 2 + 1);
      const grupos = e.copas.MUN.grupos[0];
      expect(grupos.length).toBe(8);
      for (const g of grupos) {
        expect(g.clubes.length).toBe(4);
        const conf = g.clubes.map((k) => confedDe(k));
        for (const c of new Set(conf)) expect(conf.filter((x) => x === c).length).toBeLessThanOrEqual(c === "uefa" ? 2 : 1);
      }
      // Oitavas: 1A x 2B ... (chave fixa)
      const vistas = vistasCopa("MUN", e.copas.MUN, E);
      expect(vistas.map((v) => v.nome)).toEqual(["Fase de grupos", "Mata-mata"]);
      expect(campeaoDe(e, "MUN")).toBeTruthy();
      const datas = datasDe(e), ligas = datas.filter((x) => x.c === "liga").length;
      const fim = datas.findIndex((x) => x.c === "MUN" && x.r === E.total - 1);
      expect(datas.slice(0, fim).filter((x) => x.c === "liga").length / ligas).toBeLessThan(0.5);
    } else expect(e.copas.MUN).toBeUndefined();
    const previa = prepararVirada(car, e, plano);
    expect(previa.repsMundiais[`INT:${2026 + s}`]).toBe(campeaoDe(e, "INT"));
    const renovar = new Set(previa.contratos.filter((c) => c.padrao).map((c) => c.p.id));
    const r = concluirVirada(car, previa, { renovar, promover: new Set(), novoClube: previa.avaliacao.demitido ? previa.ofertas[0]?.k : null }, plano);
    car = r.car; plano = r.plano;
  }
  console.log(vistos.map((v) => `${v.ano}: ${v.ids.join(", ")}${v.mun ? " · " + v.mun : ""} · ${v.int}`).join(" | "));
  expect(vistos.map((v) => v.int)).toEqual(["Copa Intercontinental da FIFA 2027", "Copa Intercontinental da FIFA 2028", "Copa Intercontinental da FIFA 2029"]);
  expect(car.campeoes["INT:2029"]).toBeTruthy();
});
