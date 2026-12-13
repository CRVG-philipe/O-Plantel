// Link do plano (#plano=...) e dados do cartão/imagem: logica/compartilhar.js
import fs from "node:fs";
import { beforeAll, expect, test } from "vitest";
import { D, carregarDados } from "../src/logica/dados.js";
import { codigoDaUrl, codificarPlano, dadosDoCartao, decodificarPlano, linkDoPlano } from "../src/logica/compartilhar.js";
import { elencoAtual, novoPlano } from "../src/logica/elenco.js";
import { completarTime, escalarSozinho, reservasDa } from "../src/logica/escalacao.js";
import { FORMS } from "../src/logica/constantes.js";

beforeAll(async () => {
  globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync("public/" + url, "utf8")) });
  await carregarDados();
});

const porNome = (lg, nome) => D.CLUBS.find((c) => c.lg === lg && c.n === nome)?.k;
const jog = (k, nome) => D.ALL.find((p) => p.club === k && p.n === nome)?.id;
const algum = (k, i = 0) => D.ALL.filter((p) => p.club === k)[i].id;
const BASE = { origin: "https://plantel.example", pathname: "/" };

// Plano "de verdade": vendas, empréstimo, liberado, compras dos três tipos, jogador criado, reservas, nome, outra formação
function planoCompleto() {
  const fla = porNome("BRA", "Flamengo"), p = novoPlano(fla);
  p.budget = 80.5;
  p.nome = "Galáticos ✨ 2027";
  p.form = "4-2-3-1";
  const meus = D.ALL.filter((x) => x.club === fla);
  p.st[meus[0].id] = { s: "vende", fee: 12.3 };
  p.st[meus[1].id] = { s: "empresta", fee: null };
  p.st[meus[2].id] = { s: "libera", fee: null };
  p.ins.push({ id: jog(porNome("ARG", "Boca Juniors"), D.ALL.find((x) => x.club === porNome("ARG", "Boca Juniors")).n), type: "compra", fee: 7.5 });
  p.ins.push({ id: algum(porNome("ENG", "Arsenal FC") || D.CLUBS.find((c) => c.lg === "ENG").k, 3), type: "emprestimo", fee: null });
  p.ins.push({ id: algum(porNome("ESP", "Real Madrid") || D.CLUBS.find((c) => c.lg === "ESP").k, 5), type: "livre", fee: 0 });
  p.custom.push({ id: "NOVO1700000000000", n: "Zé da Várzea", pos: "CA", a: 19, v: 0.4, nat: "", club: "NOVO", num: "", ctr: "" });
  p.ins.push({ id: "NOVO1700000000000", type: "compra", fee: 0.4 });
  escalarSozinho(p, "o");
  // dois reservas na vaga 0 (goleiro): os dois goleiros que não são titulares
  const gols = elencoAtual(p).filter((x) => x.pos === "GOL" && x.id !== p.xi[0]).slice(0, 2).map((x) => x.id);
  p.res = { 0: gols };
  completarTime(p);
  return p;
}

test("link: ida e volta mantém o plano inteiro (saídas, chegadas, criado, titulares, reservas, nome, formação, orçamento)", () => {
  const p = planoCompleto();
  const link = linkDoPlano(p, null, BASE);
  expect(link.startsWith("https://plantel.example/#plano=")).toBe(true);
  expect(link.length).toBeLessThan(2000); // cabe em qualquer mensagem
  const cod = codigoDaUrl(link.slice(link.indexOf("#")));
  expect(cod).toBeTruthy();
  const { plano: q, time } = decodificarPlano(cod);
  expect(time).toBeNull();
  expect(q.club).toBe(p.club);
  expect(q.budget).toBe(80.5);
  expect(q.nome).toBe("Galáticos ✨ 2027");
  expect(q.form).toBe("4-2-3-1");
  expect(q.st).toEqual(p.st);
  // O jogador criado ganha um id novo (não pode bater com os de quem abre), com os mesmos dados
  expect(q.custom.length).toBe(1);
  expect(q.custom[0]).toMatchObject({ n: "Zé da Várzea", pos: "CA", a: 19, v: 0.4 });
  expect(q.custom[0].id).not.toBe("NOVO1700000000000");
  const troca = (id) => (id === "NOVO1700000000000" ? q.custom[0].id : id);
  expect(q.ins).toEqual(p.ins.map((m) => ({ ...m, id: troca(m.id) })));
  expect(Object.fromEntries(Object.entries(q.xi).map(([v, id]) => [v, id]))).toEqual(Object.fromEntries(Object.entries(p.xi).map(([v, id]) => [v, troca(id)])));
  expect(reservasDa(q, 0)).toEqual(reservasDa(p, 0));
});

test("link: empréstimos (Botafogo) e jogador do próprio clube vira só o número", () => {
  const bot = porNome("BRA", "Botafogo"), p = novoPlano(bot);
  p.budget = 30;
  const fora = D.EMP[bot].out[0], dentro = D.EMP[bot].in[0];
  p.emp = { [fora.id]: { s: "vender", fee: 2 }, ...(dentro ? { [dentro]: { s: "devolver" } } : {}) };
  escalarSozinho(p);
  const cod = codificarPlano(p);
  const o = JSON.parse(Buffer.from(cod.replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
  expect(o.x.every((x) => typeof x === "number")).toBe(true); // titulares do próprio clube: só o número
  const { plano: q } = decodificarPlano(cod);
  expect(q.emp[fora.id]).toEqual({ s: "vender", fee: 2 });
  if (dentro) expect(q.emp[dentro].s).toBe("devolver");
});

test("link: time criado do zero vem junto (nome, sigla, cores, escudo, liga e caixa)", () => {
  const k = "U1700000000123";
  const time = { n: "Várzea FC", sigla: "VFC", c: "#c8102e", c2: "#ffffff", modelo: "faixa", lg: "BRB", caixa: 15 };
  D.CL[k] = { k, lg: "BRB", n: time.n, coach: "", c: time.c, c2: time.c2, hd: 0, p: [], criado: true, sigla: "VFC", modelo: "faixa" };
  const p = { ...novoPlano(k), budget: 15 };
  p.ins.push({ id: algum(porNome("BRB", "Juventude") || D.CLUBS.find((c) => c.lg === "BRB").k, 1), type: "compra", fee: 1 });
  escalarSozinho(p);
  const cod = codificarPlano(p, time);
  delete D.CL[k]; // quem abre o link não tem esse time
  const { plano: q, time: t } = decodificarPlano(cod);
  expect(t).toEqual(time);
  expect(q.club).toBe(k);
  expect(D.CL[k]).toMatchObject({ n: "Várzea FC", criado: true, temporario: true, lg: "BRB" });
  expect(q.ins.length).toBe(1);
  // Quem abre já tem OUTRO time com essa chave: o recebido ganha uma chave nova
  D.CL[k] = { ...D.CL[k], n: "Outro time", temporario: false };
  const r = decodificarPlano(cod);
  expect(r.plano.club).not.toBe(k);
  expect(D.CL[r.plano.club].n).toBe("Várzea FC");
  delete D.CL[k];
  delete D.CL[r.plano.club];
});

// Monta um código a partir de um objeto qualquer (para simular links alterados)
const cod = (o) => Buffer.from(JSON.stringify(o), "utf8").toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

test("link alterado: nada que vem do endereço passa sem conferência", () => {
  expect(() => decodificarPlano("nao-e-um-plano")).toThrow(/incompleto/);
  expect(() => decodificarPlano(cod({ v: 99, c: "T5981" }))).toThrow(/versão/);
  expect(() => decodificarPlano(cod({ v: 1, c: "T999999999" }))).toThrow(/não está mais/);
  expect(() => decodificarPlano(cod({ v: 1, c: "U1", t: { n: "", l: "BRA" } }))).toThrow(/time/);
  expect(codigoDaUrl("#plano=abc<script>")).toBeNull();
  expect(codigoDaUrl("#outra-coisa")).toBeNull();

  const fla = porNome("BRA", "Flamengo"), pal = porNome("BRA", "Palmeiras");
  const meu = algum(fla, 0), dele = algum(pal, 0);
  const { plano: q } = decodificarPlano(cod({
    v: 1, c: fla, b: -50, f: "9-9-9", n: "  <b>Plano\u0000 com um nome comprido demais para caber no limite de quarenta</b>  ",
    s: [[0, "v", -3], [dele, "v", 5], ["inventado", "l", 0], [1, "x", 1]],           // venda negativa, jogador de outro clube, id falso, situação falsa
    i: [[dele, "c", 10], [dele, "c", 10], [0, "c", 1], ["N7", "c", 1], ["T1-99999", "c", 1]], // repetido, do próprio clube, criado que não existe, id falso
    u: [["N0", "Sem posição", "XX", 99, -1], ["N0", "Repetido", "CA", 20, 1], ["X", "id ruim", "CA", 20, 1]],
    x: [dele, "lixo", 3, 3],
    r: [[0, dele], [99, 2], ["a", 3]],
  }));
  expect(q.budget).toBeNull();                 // orçamento negativo: ignorado (a pessoa informa ao abrir)
  expect(q.form).toBe("4-3-3");                // formação que não existe
  expect(q.nome.length).toBeLessThanOrEqual(40);
  expect(q.nome).not.toMatch(/\u0000/);
  expect(q.st).toEqual({ [meu]: { s: "vende", fee: 0 } }); // só a venda do próprio jogador, sem valor negativo
  expect(q.ins).toEqual([{ id: dele, type: "compra", fee: 10 }]);
  expect(q.custom).toEqual([]);                // o criado não chegou: fica de fora
  // Titulares: só quem está no elenco, sem repetir, e o completarTime preenche o resto
  const elenco = new Set(elencoAtual(q).map((p) => p.id));
  Object.values(q.xi).forEach((id) => expect(elenco.has(id)).toBe(true));
  expect(new Set(Object.values(q.xi)).size).toBe(Object.values(q.xi).length);
  expect(Object.keys(q.xi).length).toBe(FORMS["4-3-3"].length);

  // Time criado com cores e modelo inválidos: valores padrão
  const r = decodificarPlano(cod({ v: 1, c: "U42", t: { n: "Time X", s: "x!y@z#w", c: "red;background:url(x)", c2: "#12345", m: "<svg>", l: "BRA", x: 1e12 } }));
  expect(r.time).toMatchObject({ sigla: "XYZ", c: "#0b3d91", c2: "#ffffff", modelo: "classico", caixa: 0 });
  delete D.CL[r.plano.club];
});

test("cartão do plano: titulares com 'novo', chegam e saem (melhores primeiro) e os números", () => {
  const p = planoCompleto();
  const d = dadosDoCartao(p, { nomePlano: "Galáticos" });
  expect(d.vagas.length).toBe(11);
  expect(d.formacao).toBe("4-2-3-1");
  expect(d.temporada).toBe("2027");
  const novos = d.vagas.filter((v) => v.novo).map((v) => v.p.id);
  const chegaram = new Set(p.ins.map((m) => m.id));
  novos.forEach((id) => expect(chegaram.has(id)).toBe(true));
  d.vagas.filter((v) => v.p && !v.novo).forEach((v) => expect(v.p.club).toBe(p.club));
  expect(d.chegam.length).toBe(4);
  expect(d.saem.length).toBe(3);
  for (let i = 1; i < d.chegam.length; i++) expect((d.chegam[i - 1].p.ovr ?? 0) >= (d.chegam[i].p.ovr ?? 0)).toBe(true);
  expect(d.forca.antes).toBeGreaterThan(60);
  expect(d.forca.depois).toBeGreaterThan(60);
  expect(d.jogadores).toBe(elencoAtual(p).length);
  expect(typeof d.caixa).toBe("number");
  // Para a imagem "Chegam e saem": clube de origem e os totais de dinheiro
  const deFora = d.chegam.filter((m) => !String(m.p.id).startsWith("NOVO"));
  deFora.forEach((m) => expect(m.de).toBe(D.CL[m.p.club].n));
  expect(d.chegam.find((m) => String(m.p.id).startsWith("NOVO")).de).toBeNull(); // criado: sem clube de origem
  expect(d.compras).toBeCloseTo(7.5 + 0.4, 5);   // compras pagas (empréstimo e livre não custam)
  expect(d.vendas).toBeCloseTo(12.3, 5);
  expect(d.caixa).toBeCloseTo(80.5 + 12.3 - 7.9, 5);
});
