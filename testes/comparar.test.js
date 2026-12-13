// Comparar (times/planos e jogadores) e amistosos: logica/comparar.js e logica/amistoso.js
import fs from "node:fs";
import { beforeAll, beforeEach, expect, test } from "vitest";
import { D, carregarDados } from "../src/logica/dados.js";
import { buscarParaComparar, linhasJogadores, montarLado, nomesDosLados, numerosDoLado, previsaoDoJogo, rotuloCurto } from "../src/logica/comparar.js";
import { MAX_HISTORICO, guardarNoHistorico, jogarAmistoso, lerHistorico, melhorEmCampo } from "../src/logica/amistoso.js";
import { novoPlano } from "../src/logica/elenco.js";
import { escalarSozinho } from "../src/logica/escalacao.js";

beforeAll(async () => {
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync("public/" + url, "utf8")) });
  await carregarDados();
});
beforeEach(() => localStorage.clear());

const porNome = (lg, nome) => D.CLUBS.find((c) => c.lg === lg && c.n === nome)?.k;
const craqueDe = (k) => D.ALL.filter((p) => p.club === k && p.pos !== "GOL").sort((a, b) => b.ovr - a.ovr)[0];

// Plano do Flamengo que contratou o melhor jogador de linha do Real Madrid
function dbComPlano() {
  const fla = porNome("BRA", "Flamengo"), rma = porNome("ESP", "Real Madrid");
  const p = novoPlano(fla);
  p.budget = 200;
  const craque = craqueDe(rma);
  p.ins.push({ id: craque.id, type: "compra", fee: craque.v });
  escalarSozinho(p, "o");
  return { db: { plans: { [fla]: p }, last: fla }, fla, rma, craque };
}

test("lados: plano, elenco atual e clube de fora; quem o plano contratou não joga pelo clube de origem", () => {
  const { db, fla, rma, craque } = dbComPlano();
  const A = montarLado({ tipo: "plano", id: fla }, db, [{ tipo: "clube", k: rma }]);
  const B = montarLado({ tipo: "clube", k: rma }, db, [{ tipo: "plano", id: fla }]);
  expect(A.elenco.some((p) => p.id === craque.id)).toBe(true);
  expect(B.elenco.some((p) => p.id === craque.id)).toBe(false);        // agora é do Flamengo
  expect(B.time.onze.some((x) => x.p?.id === craque.id)).toBe(false);
  // Sem o plano na comparação, o Real Madrid joga com ele
  const B2 = montarLado({ tipo: "clube", k: rma }, db, []);
  expect(B2.elenco.some((p) => p.id === craque.id)).toBe(true);
  // Mesmo clube dos dois lados ("antes e depois"): o elenco atual continua inteiro e os nomes se diferenciam
  const atual = montarLado({ tipo: "clube", k: fla }, db, [{ tipo: "plano", id: fla }]);
  expect(atual.elenco.length).toBe(D.ALL.filter((p) => p.club === fla).length);
  expect(nomesDosLados(A, atual)).toEqual(["Flamengo · Plano 1", "Flamengo · Elenco atual"]);
  expect([rotuloCurto(A, atual), rotuloCurto(atual, A)]).toEqual(["Plano 1", "Elenco atual"]);
  expect(rotuloCurto(A, B)).toBe("Flamengo");
  // Plano apagado ou clube inexistente: sem lado
  expect(montarLado({ tipo: "plano", id: "nao-existe" }, db)).toBeNull();
  expect(montarLado({ tipo: "clube", k: "T0" }, db)).toBeNull();
});

test("números do lado e previsão do jogo (soma 100%, sempre igual, mando conta)", () => {
  const { db, fla, rma } = dbComPlano();
  const A = montarLado({ tipo: "plano", id: fla }, db, [{ tipo: "clube", k: rma }]);
  const B = montarLado({ tipo: "clube", k: rma }, db, [{ tipo: "plano", id: fla }]);
  const na = numerosDoLado(A);
  expect(na.titulares).toBeGreaterThan(60);
  expect(na.jogadores).toBe(A.elenco.length);
  expect(na.destaques.length).toBe(5);
  expect(Object.keys(na.setores)).toEqual(["gol", "def", "mei", "ata"]);
  expect(na.caixa).toBeCloseTo(200 - (D.BYID[A.plano.ins[0].id].v || 0), 5);
  expect(numerosDoLado(B).caixa).toBeNull();
  const p = previsaoDoJogo(A, B, "neutro");
  expect(p.a + p.e + p.b).toBeCloseTo(100, 0);
  expect(previsaoDoJogo(A, B, "neutro")).toEqual(p); // mesmo sorteio
  // O Real Madrid (mais forte) é favorito; jogar em casa ajuda o Flamengo
  expect(p.b).toBeGreaterThan(p.a);
  expect(previsaoDoJogo(A, B, "a").a).toBeGreaterThan(previsaoDoJogo(A, B, "b").a);
});

test("jogadores: busca por nome/apelido e a tabela com o melhor de cada linha", () => {
  const haaland = buscarParaComparar("haaland")[0];
  expect(haaland.n).toBe("Erling Haaland");
  expect(buscarParaComparar("h")).toEqual([]); // pelo menos 2 letras
  const kane = buscarParaComparar("harry kane")[0];
  const l = linhasJogadores([haaland, kane]);
  const ovr = l.find((x) => x.nome === "Overall");
  expect(ovr.valores).toEqual([haaland.ovr, kane.ovr]);
  expect(ovr.melhor).toBe(haaland.ovr > kane.ovr ? 0 : haaland.ovr < kane.ovr ? 1 : -1);
  expect(l.find((x) => x.nome === "Idade").melhor).toBe(-1); // idade não tem "melhor"
  // Empate não destaca ninguém
  expect(linhasJogadores([haaland, haaland]).find((x) => x.nome === "Overall").melhor).toBe(-1);
  // Jogador criado (sem estatísticas): "—"
  const criado = { id: "NOVO1", n: "Zé", pos: "CA", a: 20, v: 1, st: null, club: "NOVO" };
  expect(linhasJogadores([haaland, criado]).find((x) => x.nome === "Gols").texto[1]).toBe("—");
});

test("amistoso: mesma semente = mesmo jogo; mando e pênaltis; melhor em campo; histórico", () => {
  const { db, fla, rma } = dbComPlano();
  const A = montarLado({ tipo: "plano", id: fla }, db, [{ tipo: "clube", k: rma }]);
  const B = montarLado({ tipo: "clube", k: rma }, db, [{ tipo: "plano", id: fla }]);
  const j1 = jogarAmistoso(A, B, { mando: "a", semente: 42 }), j2 = jogarAmistoso(A, B, { mando: "a", semente: 42 });
  expect(j1.jogo).toEqual(j2.jogo);
  expect(j1.narr.lances.map((x) => x.txt)).toEqual(j2.narr.lances.map((x) => x.txt));
  expect(j1.clubes).toEqual([fla, rma]);
  expect(j1.ladoA).toBe(0);
  const fora = jogarAmistoso(A, B, { mando: "b", semente: 42 });
  expect(fora.clubes).toEqual([rma, fla]);
  expect(fora.ladoA).toBe(1);
  // Gols: cada um tem autor do time certo
  for (const [, lado, autor] of j1.jogo[4]) if (autor) expect(j1.notas.some((n) => n[0] === autor && n[1] === lado)).toBe(true);
  // Pênaltis: em empate, sempre há vencedor
  let empates = 0;
  for (let s = 1; s <= 60; s++) {
    const j = jogarAmistoso(A, B, { mando: "neutro", penaltis: true, semente: s });
    if (j.jogo[2] === j.jogo[3]) {
      empates++;
      expect(j.pen).not.toBeNull();
      expect([0, 1]).toContain(j.vencedor);
      expect(j.narr.lances.some((x) => x.tipo === "penalti")).toBe(true);
    } else expect(j.pen).toBeNull();
  }
  expect(empates).toBeGreaterThan(0);
  const m = melhorEmCampo(j1);
  expect(m.p).toBeTruthy();
  expect(m.nota).toBe(Math.max(...j1.notas.map((n) => n[4])));
  // Histórico: do ponto de vista do A, no máximo 12
  guardarNoHistorico(A, B, fora, "b");
  const h = lerHistorico()[0];
  expect(h.a.k).toBe(fla);
  expect(h.gols).toEqual([fora.jogo[3], fora.jogo[2]]); // o A jogou fora
  for (let i = 0; i < 20; i++) guardarNoHistorico(A, B, j1, "a");
  expect(lerHistorico().length).toBe(MAX_HISTORICO);
});

test("amistoso entre dois lados do mesmo clube (plano × elenco atual) funciona e tem nomes diferentes", () => {
  const { db, fla } = dbComPlano();
  const A = montarLado({ tipo: "plano", id: fla }, db, [{ tipo: "clube", k: fla }]);
  const B = montarLado({ tipo: "clube", k: fla }, db, [{ tipo: "plano", id: fla }]);
  const j = jogarAmistoso(A, B, { mando: "neutro", semente: 7 });
  expect(j.clubes).toEqual([fla, fla]);
  expect(j.nomes[0]).not.toBe(j.nomes[1]);
  expect(j.narr.lances.find((x) => x.marco === "fim").txt).toContain(j.nomes[0]);
});
