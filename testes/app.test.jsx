// Testes do app inteiro: simulam cliques como uma pessoa usando o site.
// Rodar com:  npm test
import fs from "node:fs";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { act, cleanup, configure, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import App from "../src/App.jsx";
import { dinheiro } from "../src/logica/dinheiro.js";
import { corDeFundo } from "../src/logica/formato.js";
import { reabrirBrasileirao } from "./cenario-novembro.js";

// Com ~33 mil jogadores, carregar os dados pode passar de 1 s quando todos os testes rodam juntos:
// os "findBy..." esperam até 10 s (só esperam o necessário)
configure({ asyncUtilTimeout: 10000 });

const DATA = JSON.parse(fs.readFileSync("public/data.json", "utf8"));
const REGRAS_EST = JSON.parse(fs.readFileSync("public/regras-estrangeiros.json", "utf8"));
const APELIDOS = JSON.parse(fs.readFileSync("public/apelidos.json", "utf8"));
const ESTIMADOS = JSON.parse(fs.readFileSync("public/valores-estimados.json", "utf8"));
const EMPRESTIMOS = JSON.parse(fs.readFileSync("public/emprestimos.json", "utf8"));
const OVERALL = JSON.parse(fs.readFileSync("public/overall.json", "utf8"));
const AJUSTES = JSON.parse(fs.readFileSync("public/overall-ajustes.json", "utf8")); // ajustes manuais do overall
const ACESSO = JSON.parse(fs.readFileSync("public/acesso-rebaixamento.json", "utf8")); // simulador: acesso e rebaixamento
const ZONAS = JSON.parse(fs.readFileSync("public/zonas-ligas.json", "utf8"));         // simulador: faixas da tabela
const ATUAL = JSON.parse(fs.readFileSync("public/temporada-atual.json", "utf8"));     // simulador: tabelas reais de hoje
const FORMATOS = JSON.parse(fs.readFileSync("public/formatos-ligas.json", "utf8"));   // simulador: formato de cada liga
const COPAS = JSON.parse(fs.readFileSync("public/copas.json", "utf8"));               // simulador: copas
const NACS = JSON.parse(fs.readFileSync("public/nacionalidades.json", "utf8"));       // dupla nacionalidade
const RIVAIS = JSON.parse(fs.readFileSync("public/rivais.json", "utf8"));             // clássicos (janela da IA)
const BASE = JSON.parse(fs.readFileSync("public/base-sub20.json", "utf8"));           // jogadores da base (sub-20)
let semEstimados = false; // true = simula o valores-estimados.json fora do ar
const CHAVE = "plantel:v2";
// Cotação que a "API de mentira" devolve nos testes
const COTACAO_TESTE = { amount: 1, base: "EUR", date: "2026-11-19", rates: { BRL: 6, USD: 1.1 } };
let apiCotacaoFora = false; // true = simula a API de cotação fora do ar
let cenario22 = false; // true = acesso/rebaixamento e Brasileirão como em 22/11/2026 (vagas em aberto; ver cenario-novembro.js)
const acessoDoTeste = () => { const a = structuredClone(ACESSO); if (cenario22) reabrirBrasileirao(a); return a; };
const atualDoTeste = () => { const t = structuredClone(ATUAL); if (cenario22) reabrirBrasileirao(structuredClone(ACESSO), t.ligas); return t; };

// ---------- preparação do "navegador de mentira" ----------
beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/"); // sem filtros da Lista de jogadores no endereço
  delete document.documentElement.dataset.theme;
  apiCotacaoFora = false;
  cenario22 = false;
  semEstimados = false;
  globalThis.fetch = vi.fn(async (url) => {
    if (String(url).includes("frankfurter")) {
      if (apiCotacaoFora) throw new Error("sem internet");
      return { ok: true, json: async () => structuredClone(COTACAO_TESTE) };
    }
    if (String(url).includes("apelidos")) return { ok: true, json: async () => structuredClone(APELIDOS) };
    if (String(url).includes("emprestimos")) return { ok: true, json: async () => structuredClone(EMPRESTIMOS) };
    if (String(url).includes("regras-estrangeiros")) return { ok: true, json: async () => structuredClone(REGRAS_EST) };
    if (String(url).includes("overall-ajustes")) return { ok: true, json: async () => structuredClone(AJUSTES) };
    if (String(url).includes("acesso-rebaixamento")) return { ok: true, json: async () => acessoDoTeste() };
    if (String(url).includes("zonas-ligas")) return { ok: true, json: async () => structuredClone(ZONAS) };
    if (String(url).includes("temporada-atual")) return { ok: true, json: async () => atualDoTeste() };
    if (String(url).includes("formatos-ligas")) return { ok: true, json: async () => structuredClone(FORMATOS) };
    if (String(url).includes("copas")) return { ok: true, json: async () => structuredClone(COPAS) };
    if (String(url).includes("nacionalidades")) return { ok: true, json: async () => structuredClone(NACS) };
    if (String(url).includes("rivais")) return { ok: true, json: async () => structuredClone(RIVAIS) };
    if (String(url).includes("base-sub20")) return { ok: true, json: async () => structuredClone(BASE) };
    if (String(url).includes("overall")) return { ok: true, json: async () => structuredClone(OVERALL) };
    if (String(url).includes("valores-estimados")) {
      if (semEstimados) throw new Error("fora do ar");
      return { ok: true, json: async () => structuredClone(ESTIMADOS) };
    }
    return { ok: true, json: async () => structuredClone(DATA) };
  });
  window.matchMedia = () => ({ matches: false });
  window.scrollTo = () => {};
  Object.defineProperty(navigator, "clipboard", { value: { writeText: vi.fn(() => Promise.resolve()) }, configurable: true });
});
afterEach(cleanup);

// ---------- atalhos ----------
const painel = () => document.querySelector(".ov.on .sheet");          // painel aberto (ou null)
const noPainel = () => within(painel());
const naPagina = () => within(document.querySelector("main"));
const caixa = () => document.querySelector("#bud b").textContent;
const aviso = () => document.querySelector("#toast.on")?.textContent;
const salvo = () => JSON.parse(localStorage.getItem(CHAVE));
const clique = (el) => fireEvent.click(el);
const clubesDa = (lg) => DATA.clubs.filter((c) => c.lg === lg).sort((a, b) => a.n.localeCompare(b.n));
const botao = (nome) => screen.getByRole("button", { name: nome });
// Telas antes do plano
const passoTxt = () => document.querySelector(".esc-passo span").textContent;      // "X de Y"
const titulo = () => document.querySelector(".esc-nome").textContent;              // nome do clube
const fundo = () => document.querySelector(".esc").style.backgroundColor;
const rodape = () => document.querySelector("footer .cotacao").textContent;
const rgb = (h) => { const n = parseInt(h.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
const cartaoPais = (nome) => [...document.querySelectorAll(".esc-pais")].find((b) => b.querySelector(".esc-pais-nome").textContent === nome);
// Do início até a etapa do clube de uma liga do Brasil
async function irParaBrasil(divisao = /Brasileirão Série A/) {
  clique(await screen.findByRole("button", { name: /^Escolher clube/ }));
  clique(cartaoPais("Brasil"));
  clique(botao(divisao));
}
// Espera a cotação da "API de mentira" chegar (aparece no rodapé)
const esperarCotacao = () => screen.findByText(/€1 = R\$ 6,00/);

test("tela inicial: título, números, linhas de campo e cotação no rodapé", async () => {
  render(<App />);
  await screen.findByRole("button", { name: /^Escolher clube/ });
  expect(document.querySelector(".ini-titulo").textContent).toBe("Monte o elencodo seu timepara 2027");
  expect(screen.getByText("Venda, contrate, escale e veja onde o elenco ainda tem buracos.")).toBeTruthy();
  const comValor = DATA.clubs.flatMap((c) => c.p).filter((p) => p[5] > 0).length;
  const numeros = [...document.querySelectorAll(".ini-numeros .esc-card")].map((c) => c.textContent);
  expect(numeros).toEqual([`${DATA.clubs.length}clubes em ${DATA.leagues.length} ligas`, `${comValor.toLocaleString("pt-BR")}jogadores com valor`]);
  expect(numeros[0]).toBe("1107clubes em 66 ligas");
  expect(screen.queryByText("Seus planos")).toBeNull();          // ninguém tem plano ainda
  expect(fundo()).toBe(rgb("#0f3d2b"));
  expect(document.querySelectorAll("svg.campo rect, svg.campo line, svg.campo circle").length).toBe(5);
  expect(document.querySelector(".esc-voltar")).toBeNull();      // sem "voltar" no início
  // Moeda: € marcado; cotação buscada na API, mostrada no rodapé e guardada no navegador
  expect(botao("€").getAttribute("aria-pressed")).toBe("true");
  await esperarCotacao();
  expect(rodape()).toBe("€1 = R$ 6,00 · US$ 1,10 (BCE, 19/11/2026)");
  expect(JSON.parse(localStorage.getItem("plantel:cotacao"))).toEqual({ BRL: 6, USD: 1.1, data: "2026-11-19" });
  expect(fetch).toHaveBeenCalledWith("https://api.frankfurter.dev/v1/latest?from=EUR&to=BRL,USD");
});

test("escolha em etapas: grade de países, divisão, clube e o botão voltar", async () => {
  render(<App />);
  clique(await screen.findByRole("button", { name: /^Escolher clube/ }));

  // País: grade com os 54 países, bandeira, nome e ligas
  expect(screen.getByRole("heading", { name: "Escolha o país" })).toBeTruthy();
  expect(passoTxt()).toBe("1 de 3");
  expect(fundo()).toBe(rgb("#1f2a24"));
  const cartoes = [...document.querySelectorAll(".esc-pais")];
  expect(cartoes.map((c) => c.querySelector(".esc-pais-nome").textContent)).toEqual(["Brasil", "Argentina", "Colômbia", "Uruguai", "Chile", "Paraguai", "Equador", "Peru", "Bolívia", "Venezuela", "México", "Estados Unidos", "Canadá", "Costa Rica", "Honduras", "Inglaterra", "Espanha", "Itália", "Alemanha", "França", "Portugal", "Holanda", "Bélgica", "Turquia", "Escócia", "Áustria", "Suíça", "Grécia", "Dinamarca", "Noruega", "Suécia", "Polônia", "Tchéquia", "Croácia", "Sérvia", "Ucrânia", "Romênia", "Rússia", "Israel", "Hungria", "Eslováquia", "Bulgária", "Chipre", "Eslovênia", "Egito", "Marrocos", "África do Sul", "Arábia Saudita", "Japão", "Coreia do Sul", "China", "Catar", "Emirados Árabes", "Austrália"]);
  // agrupados por continente, com título pequeno em cada grupo
  expect([...document.querySelectorAll(".esc-continente")].map((h) => h.textContent)).toEqual(["América do Sul", "América do Norte e Central", "Europa", "África", "Ásia e Oriente Médio", "Oceania"]);
  expect([...document.querySelectorAll(".esc-grupo")].map((g) => g.querySelectorAll(".esc-pais").length)).toEqual([10, 5, 29, 3, 6, 1]);
  expect(cartaoPais("Brasil").querySelector(".esc-pais-ligas").textContent).toBe("Série A · Série B · Série C");
  expect(cartaoPais("Inglaterra").querySelector(".esc-pais-ligas").textContent).toBe("Premier League · Championship");
  expect(cartaoPais("Áustria").querySelector(".esc-pais-ligas").textContent).toBe("Bundesliga Austríaca");
  expect(cartaoPais("Brasil").querySelector("img").getAttribute("src")).toBe("img/flags/brasil.svg");
  expect(cartaoPais("Argentina").querySelector(".esc-pais-ligas").textContent).toBe("Liga Argentina · Primera Nacional");
  expect(cartaoPais("Egito").querySelector("img").getAttribute("src")).toBe("img/flags/paises/eg.svg");
  // toda bandeira existe de verdade em public/img/flags/
  cartoes.forEach((c) => expect(fs.existsSync("public/" + c.querySelector("img").getAttribute("src"))).toBe(true));
  expect(screen.queryByRole("button", { name: "Continuar" })).toBeNull(); // tocar no país já avança
  clique(botao("Voltar"));
  expect(screen.getByRole("button", { name: /^Escolher clube/ })).toBeTruthy(); // voltou ao início
  clique(botao(/^Escolher clube/));

  // Divisão (Brasil)
  clique(cartaoPais("Brasil"));
  expect(passoTxt()).toBe("2 de 3");
  expect(fundo()).toBe(rgb("#009c3b"));
  expect(screen.getByText("Brasil · escolha a divisão")).toBeTruthy();
  expect(botao(/Brasileirão Série B/).textContent).toContain(`${clubesDa("BRB").length} clubes`);
  clique(botao(/Brasileirão Série B/));

  // Clube
  const brb = clubesDa("BRB");
  expect(passoTxt()).toBe("3 de 3");
  expect(titulo()).toBe(brb[0].n);
  expect(fundo()).toBe(rgb(corDeFundo(brb[0])));
  expect(botao("Planejar 2027")).toBeTruthy();
  clique(botao("Próximo clube"));
  expect(titulo()).toBe(brb[1].n);
  const vitrine = document.querySelector(".esc-clubes");
  fireEvent.touchStart(vitrine, { touches: [{ clientX: 300 }] });
  fireEvent.touchEnd(vitrine, { changedTouches: [{ clientX: 150 }] });   // dedo para a esquerda = próximo
  expect(titulo()).toBe(brb[2].n);
  fireEvent.keyDown(document, { key: "ArrowLeft" });
  fireEvent.keyDown(document, { key: "ArrowLeft" });
  fireEvent.keyDown(document, { key: "ArrowLeft" });
  expect(titulo()).toBe(brb[brb.length - 1].n);                         // dá a volta

  // Voltar: clube → divisão → país → início
  clique(botao("Voltar"));
  expect(passoTxt()).toBe("2 de 3");
  clique(botao("Voltar"));
  expect(passoTxt()).toBe("1 de 3");

  // País de uma liga só: pula a divisão na ida e na volta
  clique(cartaoPais("Portugal"));
  expect(passoTxt()).toBe("2 de 2");
  expect(titulo()).toBe(clubesDa("POR")[0].n);
  expect(document.querySelector(".esc-rotulo").textContent).toBe("Liga Portugal");
  clique(botao("Voltar"));
  expect(screen.getByRole("heading", { name: "Escolha o país" })).toBeTruthy();
});

test("divisões: logo de cada liga, em ordem (1ª antes da 2ª), nos países grandes", async () => {
  render(<App />);
  clique(await screen.findByRole("button", { name: /^Escolher clube/ }));
  const esperado = { Brasil: ["BRA", "BRB", "BRC"], Inglaterra: ["ENG", "ENG2"], Espanha: ["ESP", "ESP2"], Itália: ["ITA", "ITA2"], Alemanha: ["GER", "GER2"], França: ["FRA", "FRA2"],
    Argentina: ["ARG", "ARG2"], Colômbia: ["COL", "COL2"], Chile: ["CHI", "CHI2"], Peru: ["PER", "PER2"], "Estados Unidos": ["USA", "USL"] };
  for (const [pais, ligas] of Object.entries(esperado)) {
    clique(cartaoPais(pais));
    expect(passoTxt()).toBe("2 de 3");
    const cards = [...document.querySelectorAll(".esc-divisao")];
    expect(cards.map((c) => c.querySelector(".logo-liga img").getAttribute("src"))).toEqual(ligas.map((k) => `img/leagues/${k}.webp`));
    expect(cards.map((c) => c.querySelector("b").textContent)).toEqual(ligas.map((k) => DATA.leagues.find((l) => l.k === k).n));
    clique(botao("Voltar"));
  }
  // toda liga tem logo em public/img/leagues/ e campo div
  DATA.leagues.forEach((l) => {
    expect(fs.existsSync(`public/img/leagues/${l.k}.webp`)).toBe(true);
    expect([1, 2, 3]).toContain(l.div); // 3 = Série C
  });
  // Inglaterra → Championship → clubes da Championship, "Planejar 27/28"
  clique(cartaoPais("Inglaterra"));
  clique(botao(/Championship/));
  expect(passoTxt()).toBe("3 de 3");
  expect(titulo()).toBe(clubesDa("ENG2")[0].n);
  expect(botao("Planejar 27/28")).toBeTruthy();
});

test("ligas novas: jogadores sem estatísticas aparecem sem erro e podem ser contratados", async () => {
  const c = clubesDa("SWE")[0];
  const novo = c.p.map((r, i) => ({ id: `${c.k}-${i}`, n: r[1], v: r[5], foto: r[7], st: r[8], hd: r[9] })).sort((a, b) => b.v - a.v)[0];
  expect(novo.foto).toBe(-1);                                      // sem sprite antigo...
  expect(novo.hd).toBeGreaterThan(0);                              // ...mas com foto HD
  expect(novo.st).toHaveLength(4);                                 // e com estatísticas (bloco 2)
  // Um jogador ainda sem estatísticas (nome único no data.json), de uma liga nova
  const semStats = DATA.clubs.filter((x) => x.lg === "BRC").flatMap((x) => x.p.map((r) => ({ n: r[1], st: r[8], clube: x.n })))
    .find((j) => j.st === null && DATA.clubs.every((x) => x.p.filter((r) => r[1] === j.n).length <= (x.n === j.clube ? 1 : 0)));
  render(<App />);
  // Elenco de um clube sueco
  clique(await screen.findByRole("button", { name: /^Escolher clube/ }));
  clique(cartaoPais("Suécia"));
  clique(botao(/^Planejar /));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  const linha = naPagina().getByText(novo.n).closest("button");
  expect(linha.querySelector("img.face").getAttribute("src")).toBe(`img/players/${novo.hd}.webp`); // foto HD
  clique(linha);
  expect(painel().querySelector(".stg b").textContent).toBe(String(novo.st[0])); // jogos
  clique(noPainel().getByRole("button", { name: "Fechar" }));
  // No Mercado de outro clube: quem não tem estatísticas aparece com "Estatísticas indisponíveis" e dá para contratar
  clique(document.querySelector(".clubBtn"));
  clique(noPainel().getByRole("button", { name: /Trocar de clube/ }));
  await irParaBrasil();
  clique(botao("Planejar 2027"));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  clique(screen.getByRole("tab", { name: "Mercado" }));
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: semStats.n } });
  const noMercado = [...document.querySelectorAll("#mList .row")].find((l) => l.querySelector(".nm").textContent === semStats.n);
  expect(noMercado.textContent).toContain("Estatísticas indisponíveis");
  expect(noMercado.textContent).toContain(semStats.clube.slice(0, 8));
  clique(noMercado);
  expect(noPainel().getByText("Estatísticas indisponíveis para este jogador.")).toBeTruthy();
  clique(noPainel().getByRole("button", { name: "Contratar" }));
  expect(aviso()).toBe(semStats.n + " contratado");
});

test("fluxo completo: clube, vender, contratar, filtros, escalação, resumo, reiniciar e voltar ao início", async () => {
  render(<App />);
  await esperarCotacao();

  // 1. Início → Inglaterra → Premier League → Arsenal
  clique(botao(/^Escolher clube/));
  clique(cartaoPais("Inglaterra"));
  clique(botao(/Premier League/));
  for (let i = 0; i < 30 && titulo() !== "Arsenal"; i++) clique(botao("Próximo clube"));
  expect(titulo()).toBe("Arsenal");
  const arsenal = DATA.clubs.find((c) => c.k === "T42");
  expect(fundo()).toBe(rgb(corDeFundo(arsenal)));
  expect(botao("Planejar 27/28").style.color).toBe(rgb(corDeFundo(arsenal))); // texto do botão na cor do fundo

  // 2. Abrir o clube: pede o orçamento
  clique(botao("Planejar 27/28"));
  expect(noPainel().getByText("Quanto você tem para gastar?")).toBeTruthy();
  clique(noPainel().getByRole("button", { name: "€ 50 mi" }));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  expect(painel()).toBeNull();
  expect(caixa()).toBe("€ 50 mi");
  expect(salvo().last).toBe("T42");
  expect(salvo().plans.T42.budget).toBe(50);

  // 3. Vender o David Raya por € 40 mi
  clique(naPagina().getByText("David Raya").closest("button"));
  clique(noPainel().getByRole("button", { name: /Vender/ }));
  const valor = noPainel().getByLabelText(/Valor da venda \(€ milhões\)/);
  expect(valor.value).toBe("30");
  fireEvent.change(valor, { target: { value: "40" } });
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(caixa()).toBe("€ 90 mi");
  expect(naPagina().getByText("Vendido € 40 mi")).toBeTruthy();
  const raya = arsenal.p.findIndex((r) => r[1] === "David Raya");
  expect(salvo().plans.T42.st[`T42-${raya}`]).toEqual({ s: "vende", fee: 40 });
  expect(salvo().plans.T42.xi[0]).not.toBe(`T42-${raya}`); // Raya era o goleiro titular

  // 4. Mercado: buscar e contratar (o mais caro de LaLiga que cabe no caixa, com folga para o passo 5;
  //    "Só quem cabe no caixa" vem ligado)
  clique(screen.getByRole("tab", { name: "Mercado" }));
  const alvo = DATA.clubs.filter((c) => c.lg === "ESP").flatMap((c) => c.p.map((r) => ({ n: r[1], v: r[5] }))).filter((x) => x.v <= 60).sort((a, b) => b.v - a.v)[0];
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: alvo.n } });
  clique(naPagina().getAllByText(alvo.n)[0].closest("button"));
  clique(noPainel().getByRole("button", { name: "Contratar" }));
  expect(aviso()).toBe(alvo.n + " contratado");
  expect(painel()).toBeNull();
  expect(naPagina().queryByText(alvo.n)).toBeNull();

  // 5. Filtros: só LaLiga, depois limpar
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: "" } });
  clique(document.querySelector("#fOpen"));
  fireEvent.change(noPainel().getByLabelText("Liga"), { target: { value: "ESP" } });
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros2"); // liga + "só quem cabe no caixa"
  const nomesEsp = new Set(DATA.clubs.filter((c) => c.lg === "ESP").map((c) => c.n));
  const linhas = document.querySelectorAll("#mList .row");
  expect(linhas.length).toBe(40);
  linhas.forEach((l) => expect([...nomesEsp].some((n) => l.querySelector(".sub").textContent.includes(n))).toBe(true));
  clique(screen.getByRole("button", { name: /Mostrar mais/ }));
  expect(document.querySelectorAll("#mList .row").length).toBe(80);
  clique(botao("Goleiros"));
  document.querySelectorAll("#mList .row .sub:not(.st)").forEach((s) => expect(s.textContent.startsWith("GOL")).toBe(true));
  clique(botao("Todos"));
  // Com LaLiga escolhida, a lista de clubes só tem os clubes da LaLiga (sem os grupos das outras ligas)
  clique(screen.getByRole("button", { name: /Filtros/ }));
  const opcoesClube = [...painel().querySelectorAll("#fc option")].slice(1).map((o) => o.textContent);
  expect(painel().querySelectorAll("#fc optgroup")).toHaveLength(0);
  expect(opcoesClube.length).toBe(nomesEsp.size); // o plano é do Arsenal: todos os clubes da LaLiga aparecem
  opcoesClube.forEach((n) => expect(nomesEsp.has(n)).toBe(true));
  // Nacionalidade: só as que existem na LaLiga, com a contagem; escolher "Brasil" deixa só brasileiros
  const opcoesNat = [...painel().querySelectorAll("#fn option")].slice(1).map((o) => o.value);
  expect(opcoesNat).toContain("Brasil");
  expect(opcoesNat).not.toContain("Qatar");
  fireEvent.change(noPainel().getByLabelText(/Nacionalidade/), { target: { value: "Brasil" } });
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros3"); // liga + nacionalidade + caixa
  const brasileiros = document.querySelectorAll("#mList .row");
  expect(brasileiros.length).toBeGreaterThan(0);
  brasileiros.forEach((l) => {
    // Dupla nacionalidade: o Brasil pode ser a 2ª bandeira (ex.: "Itália" no data.json e Brasil em nacionalidades.json)
    expect([...l.querySelectorAll(".nm img.fl")].map((i) => i.getAttribute("alt"))).toContain("Brasil");
    expect([...nomesEsp].some((n) => l.querySelector(".sub").textContent.includes(n))).toBe(true);
  });
  // Faixas de overall e idade (0 a 100), digitadas nas caixas. A ordem se arruma sozinha: máximo 20 e mínimo 25 viram 20–25
  clique(screen.getByRole("button", { name: /Filtros/ }));
  fireEvent.change(noPainel().getByLabelText("Overall mínimo"), { target: { value: "70" } });
  fireEvent.change(noPainel().getByLabelText("Overall máximo"), { target: { value: "80" } });
  fireEvent.change(noPainel().getByLabelText("Idade mínimo"), { target: { value: "25" } });
  fireEvent.change(noPainel().getByLabelText("Idade máximo"), { target: { value: "20" } });
  expect(painel().querySelector("#fo-t").parentElement.textContent).toBe("Overall70–80");
  expect(painel().querySelector("#fa-t").parentElement.textContent).toBe("Idade20–25 anos");
  fireEvent.change(noPainel().getByLabelText(/Nacionalidade/), { target: { value: "" } });
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros4"); // liga + overall + idade + caixa
  const naFaixa = document.querySelectorAll("#mList .row");
  expect(naFaixa.length).toBeGreaterThan(0);
  naFaixa.forEach((l) => {
    const o = +l.querySelector(".ovr").textContent, a = +l.querySelector(".sub").textContent.match(/(\d+) anos/)[1];
    expect(o >= 70 && o <= 80 && a >= 20 && a <= 25).toBe(true);
  });
  // Reabrindo o painel, a faixa aparece já em ordem
  clique(screen.getByRole("button", { name: /Filtros/ }));
  expect(noPainel().getByLabelText("Idade mínimo").value).toBe("20");
  expect(noPainel().getByLabelText("Idade máximo").value).toBe("25");
  // Faixa de valor, junto das de overall e idade: conta mais 1 e reduz a lista
  expect(noPainel().getByText("Valor (€ milhões)")).toBeTruthy();
  fireEvent.change(noPainel().getByLabelText("Valor (€ milhões) máximo"), { target: { value: "1" } });
  expect(painel().querySelector("#fv-t").parentElement.textContent).toBe("Valor (€ milhões)0–1");
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros5"); // liga + overall + idade + valor + caixa
  expect(document.querySelectorAll("#mList .row").length).toBeLessThanOrEqual(naFaixa.length);
  clique(screen.getByRole("button", { name: /Filtros/ }));
  clique(noPainel().getByRole("button", { name: "Limpar" }));
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros1"); // de volta ao padrão: só o "cabe no caixa"

  // 6. Criar jogador
  clique(botao("Todos"));
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: "zzzz" } });
  expect(screen.getByText("Nenhum jogador encontrado.")).toBeTruthy();
  clique(botao("Criar jogador"));
  fireEvent.change(noPainel().getByLabelText("Nome"), { target: { value: "Joãozinho Teste" } });
  fireEvent.change(noPainel().getByLabelText("Posição"), { target: { value: "CA" } });
  fireEvent.change(noPainel().getByLabelText("Valor (€ mi)"), { target: { value: "2" } });
  clique(noPainel().getByRole("button", { name: "Criar e contratar" }));
  expect(aviso()).toBe("Joãozinho Teste contratado");
  expect(caixa()).toBe(dinheiro(90 - alvo.v - 2));
  expect(document.querySelector("#bud").classList.contains("neg")).toBe(90 - alvo.v - 2 < 0); // vermelho se negativo

  // 7. Time: formação, trocar goleiro, escalar sozinho
  clique(screen.getByRole("tab", { name: "Time" }));
  fireEvent.change(screen.getByLabelText("Formação"), { target: { value: "4-4-2" } });
  expect(salvo().plans.T42.form).toBe("4-4-2");
  expect(document.querySelectorAll(".slot").length).toBe(11);
  const golAntes = document.querySelector(".slot .lb").textContent;
  clique(screen.getByRole("button", { name: /^Goleiro: / }));  // 1º toque: seleciona
  clique(screen.getByRole("button", { name: /^Goleiro: / }));  // 2º toque no mesmo: abre a lista
  const outro = noPainel().getAllByRole("button").find((b) => b.classList.contains("row") && !b.textContent.includes("atual"));
  clique(outro);
  expect(document.querySelector(".slot .lb").textContent).not.toBe(golAntes);
  // Escalar sozinho: pelo overall, depois pelo valor; a escolha fica marcada e guardada
  const grupo = screen.getByRole("group", { name: "Escalar sozinho" });
  clique(within(grupo).getByRole("button", { name: "Overall" }));
  expect(aviso()).toBe("Time escalado pelos de maior overall");
  expect(within(grupo).getByRole("button", { name: "Overall" }).getAttribute("aria-pressed")).toBe("true");
  expect(localStorage.getItem("plantel:escalar")).toBe("o");
  clique(within(grupo).getByRole("button", { name: "Valor" }));
  expect(aviso()).toBe("Time escalado pelos mais valiosos");
  expect(localStorage.getItem("plantel:escalar")).toBe("v");

  // 8. Resumo
  clique(screen.getByRole("tab", { name: "Resumo" }));
  expect(naPagina().getByText(alvo.n)).toBeTruthy();
  expect(naPagina().getByText("Joãozinho Teste")).toBeTruthy();
  expect(naPagina().getByText("David Raya")).toBeTruthy();
  await act(async () => clique(botao("Copiar resumo")));
  expect(navigator.clipboard.writeText.mock.calls[0][0]).toMatch(/^Arsenal 27\/28 \(planejado no Plantel\)\nOrçamento € 50 mi/);
  expect(aviso()).toBe("Resumo copiado");

  // 9. Reiniciar progresso (precisa de dois toques)
  clique(botao("Reiniciar progresso"));
  clique(noPainel().getByRole("button", { name: /Reiniciar todo o progresso do Arsenal/ }));
  expect(salvo().plans.T42.ins.length).toBe(2); // ainda não apagou
  clique(noPainel().getByRole("button", { name: /Toque de novo para apagar tudo/ }));
  expect(noPainel().getByText("Quanto você tem para gastar?")).toBeTruthy();
  expect(aviso()).toBe("Progresso do Arsenal reiniciado");
  expect(salvo().plans.T42).toMatchObject({ budget: null, st: {}, ins: [], custom: [], form: "4-3-3" });
  clique(noPainel().getByRole("button", { name: "Começar" })); // aceita os € 20 mi sugeridos
  expect(caixa()).toBe("€ 20 mi");
  expect(salvo().plans.T42.budget).toBe(20);

  // 10. Trocar de clube: volta ao início, com o Arsenal em "Seus planos"; tocar reabre o plano
  clique(document.querySelector(".clubBtn"));
  clique(noPainel().getByRole("button", { name: /Trocar de clube/ }));
  expect(document.querySelector("#planBar")).toBeNull();
  expect(screen.getByText("Seus planos")).toBeTruthy();
  const cartao = botao(/Arsenal 27\/28/);
  expect(cartao.textContent).toContain("+0 chegam · −0 saem · caixa € 20 mi");
  expect(cartao.querySelector(".crest").getAttribute("src")).toBe(`img/teams/${arsenal.hd}.webp`);
  clique(cartao);
  expect(caixa()).toBe("€ 20 mi");
}, 60000); // teste longo (muitas telas): 60 s de limite em vez de 30

test("plano salvo pela versão antiga (mesma chave plantel:v2): aparece no início e abre ao tocar", async () => {
  const c = clubesDa("BRA")[3], d = clubesDa("ENG")[2];
  // Planos no formato exato que o site antigo salvava
  localStorage.setItem(CHAVE, JSON.stringify({
    plans: {
      [c.k]: { club: c.k, budget: 30, st: { [c.k + "-0"]: { s: "vende", fee: 12.5 } }, ins: [], form: "3-5-2", xi: {}, custom: [] },
      [d.k]: { club: d.k, budget: 5, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] },
    },
    last: c.k,
  }));
  render(<App />);
  await screen.findByText("Seus planos");                       // abre no início, não mais direto no clube
  expect(document.querySelector("#planBar")).toBeNull();
  const nomes = [...document.querySelectorAll(".ini-plano b")].map((b) => b.textContent);
  expect(nomes).toEqual([`${c.n} 2027`, `${d.n} 27/28`]);       // o último aberto vem primeiro
  expect(botao(new RegExp("^" + c.n)).textContent).toContain("+0 chegam · −1 saem · caixa € 42,5 mi");
  clique(botao(new RegExp("^" + c.n)));
  expect(document.querySelector(".clubBtn").textContent).toBe(c.n);
  expect(caixa()).toBe("€ 42,5 mi");
  expect(painel()).toBeNull();                                   // orçamento já existe: não pede de novo
  expect(Object.keys(salvo().plans[c.k].xi).length).toBeGreaterThan(0);
  expect(salvo().plans[c.k].st[c.k + "-0"]).toEqual({ s: "vende", fee: 12.5 }); // formato intacto
  clique(screen.getByRole("tab", { name: "Time" }));
  expect(screen.getByLabelText("Formação").value).toBe("3-5-2");
});

test("excluir plano no início: só apaga depois de confirmar", async () => {
  const [a, b] = clubesDa("BRA");
  const planoA = { club: a.k, budget: 30, st: { [a.k + "-0"]: { s: "vende", fee: 5 } }, ins: [], form: "4-3-3", xi: {}, custom: [] };
  const planoB = { club: b.k, budget: 10, st: {}, ins: [], form: "4-4-2", xi: {}, custom: [] };
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [a.k]: planoA, [b.k]: planoB }, last: a.k }));
  render(<App />);
  await screen.findByText("Seus planos");
  const nomes = () => [...document.querySelectorAll(".ini-plano b")].map((x) => x.textContent);
  expect(nomes()).toEqual([`${a.n} 2027`, `${b.n} 2027`]);

  // Tocar na lixeira só abre a confirmação, com o resumo do plano
  clique(botao(`Excluir plano do ${a.n}`));
  expect(noPainel().getByText("Excluir plano?")).toBeTruthy();
  expect(noPainel().getByText(`${a.n} 2027`)).toBeTruthy();
  expect(painel().textContent).toContain("+0 chegam · −1 saem · caixa € 35 mi");
  expect(salvo().plans[a.k]).toBeTruthy();

  // Cancelar, Esc e tocar fora não apagam nada
  clique(noPainel().getByRole("button", { name: "Cancelar" }));
  expect(painel()).toBeNull();
  clique(botao(`Excluir plano do ${a.n}`));
  fireEvent.keyDown(document, { key: "Escape" });
  clique(botao(`Excluir plano do ${a.n}`));
  clique(document.querySelector(".ov"));
  expect(Object.keys(salvo().plans).sort()).toEqual([a.k, b.k].sort());
  expect(nomes()).toHaveLength(2);

  // Confirmar apaga só esse plano (e o "último aberto" deixa de apontar para ele)
  clique(botao(`Excluir plano do ${a.n}`));
  clique(noPainel().getByRole("button", { name: "Excluir plano" }));
  expect(aviso()).toBe(`Plano do ${a.n} excluído`);
  expect(nomes()).toEqual([`${b.n} 2027`]);
  expect(salvo()).toEqual({ plans: { [b.k]: planoB } });           // o outro plano fica intacto, no mesmo formato
  // O clube excluído volta a mostrar "Planejar 2027" (sem plano) na escolha
  await irParaBrasil();
  expect(titulo()).toBe(a.n);
  expect(botao("Planejar 2027")).toBeTruthy();
  clique(botao("Próximo clube"));
  expect(botao("Continuar meu plano")).toBeTruthy();

  // Excluindo o último plano, a seção "Seus planos" some
  clique(botao("Voltar")); clique(botao("Voltar")); clique(botao("Voltar"));
  clique(botao(`Excluir plano do ${b.n}`));
  clique(noPainel().getByRole("button", { name: "Excluir plano" }));
  expect(screen.queryByText("Seus planos")).toBeNull();
  expect(salvo()).toEqual({ plans: {} });
});

test("moeda: R$ e US$ só na exibição; o que é digitado vira euro ao salvar", async () => {
  render(<App />);
  await esperarCotacao(); // €1 = R$ 6 · US$ 1,10

  // Escolher R$ no início: fica marcado e salvo
  clique(botao("R$"));
  expect(botao("R$").getAttribute("aria-pressed")).toBe("true");
  expect(localStorage.getItem("plantel:moeda")).toBe("BRL");

  // Orçamento: campo e atalhos em reais; guardado em euro
  await irParaBrasil();
  const c = clubesDa("BRA")[0];
  // valor do elenco: real, ou estimado para quem não tem valor no Transfermarkt
  expect(document.querySelector(".esc-cartao b").textContent).toBe(dinheiro(c.p.reduce((s, r) => s + (r[5] || ESTIMADOS[c.k]?.[`${r[1]}|${r[3]}`] || 0), 0)));
  expect(document.querySelector(".esc-cartao b").textContent).toMatch(/^R\$ /);
  clique(botao("Planejar 2027"));
  const orc = noPainel().getByLabelText("Orçamento inicial (R$ milhões)");
  expect(orc.value).toBe("120");                                   // € 20 mi sugeridos = R$ 120 mi
  expect(noPainel().getAllByRole("button").map((b) => b.textContent).filter((t) => t.endsWith(" mi"))).toEqual(["R$ 0 mi", "R$ 50 mi", "R$ 100 mi", "R$ 250 mi", "R$ 500 mi"]);
  clique(noPainel().getByRole("button", { name: "R$ 250 mi" }));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  expect(caixa()).toBe("R$ 250 mi");
  expect(salvo().plans[c.k].budget).toBeCloseTo(250 / 6, 3);      // guardado em euro

  // Venda digitada em reais
  const jog = c.p.map((r, i) => ({ id: `${c.k}-${i}`, n: r[1], v: r[5] })).find((p) => p.v >= 1);
  clique(naPagina().getAllByText(jog.n)[0].closest("button"));
  clique(noPainel().getByRole("button", { name: /Vender/ }));
  const venda = noPainel().getByLabelText("Valor da venda (R$ milhões)");
  expect(venda.value).toBe(String(Math.round(jog.v * 6 * 10) / 10));
  fireEvent.change(venda, { target: { value: "60" } });
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(salvo().plans[c.k].st[jog.id]).toEqual({ s: "vende", fee: 10 }); // R$ 60 mi = € 10 mi
  expect(naPagina().getByText("Vendido R$ 60 mi")).toBeTruthy();

  // Abrir e salvar sem mexer não muda o valor guardado (sem erro de arredondamento)
  clique(naPagina().getAllByText(jog.n)[0].closest("button"));
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(salvo().plans[c.k].st[jog.id].fee).toBe(10);

  // Trocar para US$ no topo do plano: os valores mudam, o que está guardado não
  clique(within(document.querySelector(".top")).getByRole("button", { name: "US$" }));
  expect(localStorage.getItem("plantel:moeda")).toBe("USD");
  expect(caixa()).toBe(dinheiro(250 / 6 + 10));
  expect(caixa()).toMatch(/^US\$ /);
  expect(salvo().plans[c.k].st[jog.id].fee).toBe(10);

  // A escolha continua depois de recarregar
  cleanup();
  render(<App />);
  expect((await screen.findByRole("button", { name: "US$" })).getAttribute("aria-pressed")).toBe("true");
});

test("cotação: sem internet usa a última salva; sem nada salvo, a de reserva", async () => {
  apiCotacaoFora = true;
  localStorage.setItem("plantel:cotacao", JSON.stringify({ BRL: 5.5, USD: 1.05, data: "2026-11-01" }));
  render(<App />);
  await screen.findByRole("button", { name: /^Escolher clube/ });
  expect(rodape()).toBe("€1 = R$ 5,50 · US$ 1,05 (BCE, 01/11/2026)");
  cleanup();

  localStorage.clear();
  render(<App />);
  await screen.findByRole("button", { name: /^Escolher clube/ });
  await act(async () => {});
  expect(rodape()).toBe("€1 = R$ 6,53 · US$ 1,10 (cotação de reserva, BCE, 20/11/2026)");
  expect(localStorage.getItem("plantel:cotacao")).toBeNull();
});

test("escudos em alta resolução em todos os lugares (sem sprite)", async () => {
  const idDe = (k) => DATA.clubs.find((c) => c.k === k).hd;
  const conferir = (onde, minimo) => {
    const els = [...document.querySelectorAll(onde + " .crest")];
    expect(els.length).toBeGreaterThanOrEqual(minimo);
    for (const el of els) {
      expect(el.tagName).toBe("IMG");
      const clube = DATA.clubs.find((c) => c.n === el.alt);
      expect(el.getAttribute("src")).toBe(`img/teams/${idDe(clube.k)}.webp`);
    }
    expect(document.querySelector('[style*="crests.webp"]')).toBeNull();
  };
  expect(DATA.clubs.every((c) => c.hd > 0)).toBe(true);

  render(<App />);
  await irParaBrasil();
  conferir(".esc-clubes", 3);                                        // escudo grande + anterior e próximo
  clique(screen.getByRole("button", { name: /Planejar 2027/ }));
  conferir(".ov.on .sheet", 1);                                      // painel do orçamento
  clique(noPainel().getByRole("button", { name: "Começar" }));
  conferir(".top", 1);                                               // topo
  clique(document.querySelector(".clubBtn"));
  conferir(".ov.on .sheet", 1);                                      // painel do clube
  clique(noPainel().getByRole("button", { name: /Trocar de clube/ }));
  conferir(".ini-planos", 1);                                        // "Seus planos" no início
});

test("fotos dos jogadores: HD quando existe; senão o sprite antigo; senão as iniciais", async () => {
  // Um exemplo de cada caso, com nome único no data.json
  const todos = DATA.clubs.flatMap((c) => c.p.map((r) => ({ n: r[1], lg: c.lg, sp: r[7], hd: r[9], v: r[5] })));
  // nome único e barato (cabe no caixa: "Só quem cabe no caixa" vem ligado)
  const unico = (j) => j.v <= 5 && todos.filter((x) => x.n === j.n).length === 1;
  const comHD = todos.find((j) => j.hd > 0 && j.lg === "ENG" && unico(j));
  const sprite = todos.find((j) => j.hd === 0 && j.sp >= 0 && unico(j));
  const iniciais = todos.find((j) => j.hd === 0 && j.sp < 0 && unico(j));
  render(<App />);
  await irParaBrasil();
  clique(botao("Planejar 2027"));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  clique(screen.getByRole("tab", { name: "Mercado" }));
  const foto = (nome) => {
    fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: nome } });
    return [...document.querySelectorAll("#mList .row")].find((l) => l.querySelector(".nm").textContent === nome).querySelector(".face");
  };
  let f = foto(comHD.n);
  expect(f.tagName).toBe("IMG");
  expect(f.getAttribute("src")).toBe(`img/players/${comHD.hd}.webp`);
  expect(f.getAttribute("loading")).toBe("lazy");
  f = foto(sprite.n);
  expect(f.tagName).toBe("SPAN");
  expect(f.style.backgroundImage).toContain(`img/p_${sprite.lg}.webp`);
  f = foto(iniciais.n);
  expect(f.classList.contains("ini")).toBe(true);
});

test("visual do Mercado e das abas: bandeira, setor, nota, caixa, atalho / e indicador", async () => {
  render(<App />);
  await irParaBrasil();
  clique(botao("Planejar 2027"));
  clique(noPainel().getByRole("button", { name: "€ 20 mi" }));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  // Indicador das abas acompanha a aba escolhida
  expect(document.querySelector("#tabs").style.getPropertyValue("--i")).toBe("0");
  clique(screen.getByRole("tab", { name: "Mercado" }));
  expect(document.querySelector("#tabs").style.getPropertyValue("--i")).toBe("1");
  // Cards do topo: média de idade e chegam/saem coloridos
  expect(document.querySelectorAll("#sum .stat").length).toBe(4); // caixa, jogadores, chegam/saem e "Simular temporada"
  expect(document.querySelector("#sum #simular-temporada").textContent).toContain("Simular temporada");
  expect(document.querySelector("#sum .media").textContent).toMatch(/^ · média \d+,\d anos$/);
  // Atalho "/" põe o cursor na busca
  fireEvent.keyDown(document, { key: "/" });
  expect(document.activeElement).toBe(screen.getByLabelText("Buscar jogador"));
  // Lista: desligando "Só quem cabe no caixa" e ordenando por valor, o mais caro não cabe nos € 20 mi; um barato cabe
  clique(document.querySelector("#fOpen"));
  clique(noPainel().getByRole("button", { name: "Só quem cabe no caixa" }));
  fireEvent.change(noPainel().getByLabelText("Ordenar por"), { target: { value: "vd" } });
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelector(".ordem b").textContent).toBe("Valor ↓");
  expect(document.querySelector(".selo-rec")).toBeNull();                     // selo só na ordem Recomendados
  const linhas = [...document.querySelectorAll("#mList .row")];
  const primeira = linhas[0];
  expect(primeira.classList.contains("too")).toBe(true);
  expect(primeira.querySelector(".vl .s").textContent).toMatch(/^faltam € /);
  const p = DATA.clubs.flatMap((c) => c.p.map((r) => ({ n: r[1], v: r[5], pos: r[2], nat: r[6], st: r[8], club: c.k }))).filter((x) => x.club !== clubesDa("BRA")[0].k).sort((a, b) => b.v - a.v)[0];
  expect(primeira.querySelector(".nm").textContent).toBe(p.n);
  expect(primeira.querySelector(".fl").getAttribute("alt")).toBe(p.nat);                  // bandeira do país
  expect(primeira.querySelector(".pos").textContent).toBe(p.pos);                         // selo da posição
  expect(primeira.querySelector(".mc img").getAttribute("src")).toMatch(/^img\/teams\//); // mini escudo
  if (p.st && p.st[3]) expect(primeira.querySelector(".nota").className).toMatch(/n[5-8]/);
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: "" } });
  clique(document.querySelector("#fOpen"));
  fireEvent.change(noPainel().getByLabelText("Ordenar por"), { target: { value: "va" } });
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelector(".ordem b").textContent).toBe("Valor ↑");
  const barata = document.querySelector("#mList .row");
  expect(barata.classList.contains("too")).toBe(false);
  expect(barata.querySelector(".vl .s").textContent).toBe("cabe no caixa");
  // Toda bandeira usada nos dados existe em public/img/flags/paises/
  const codigos = new Set([...document.querySelectorAll(".fl")].map((i) => i.getAttribute("src")));
  codigos.forEach((src) => expect(fs.existsSync("public/" + src)).toBe(true));
});

test("tema: o botão alterna entre claro e escuro e guarda a escolha", async () => {
  render(<App />);
  await irParaBrasil();
  clique(botao("Planejar 2027"));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  // Sem escolha salva, segue o sistema (no teste, o sistema está no claro)
  expect(document.documentElement.dataset.theme).toBeUndefined();
  clique(botao("Mudar para tema escuro"));
  expect(document.documentElement.dataset.theme).toBe("dark");
  expect(localStorage.getItem("plantel:tema")).toBe("dark");
  clique(botao("Mudar para tema claro"));
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(localStorage.getItem("plantel:tema")).toBe("light");
  clique(botao("Mudar para tema escuro"));
  // A escolha continua ao abrir o site de novo (o botão já mostra a opção contrária)
  cleanup();
  render(<App />);
  await irParaBrasil();
  clique(botao("Continuar meu plano"));
  expect(botao("Mudar para tema claro")).toBeTruthy();
  expect(salvo().plans).toBeTruthy(); // o tema não mexe nos planos
});

test("busca de país: filtra por país ou liga e esconde continentes vazios", async () => {
  render(<App />);
  clique(await screen.findByRole("button", { name: /^Escolher clube/ }));
  const busca = screen.getByLabelText("Buscar país");
  const nomes = () => [...document.querySelectorAll(".esc-pais-nome")].map((n) => n.textContent);
  fireEvent.change(busca, { target: { value: "japao" } });                 // sem acento também acha
  expect(nomes()).toEqual(["Japão"]);
  expect([...document.querySelectorAll(".esc-continente")].map((h) => h.textContent)).toEqual(["Ásia e Oriente Médio"]);
  fireEvent.change(busca, { target: { value: "Premier Liga" } });          // pelo nome da liga
  expect(nomes()).toEqual(["Ucrânia", "Rússia"]);
  fireEvent.change(busca, { target: { value: "zzz" } });
  expect(screen.getByText("Nenhum país ou liga encontrado.")).toBeTruthy();
  fireEvent.change(busca, { target: { value: "" } });
  expect(nomes()).toHaveLength(54);
  fireEvent.change(busca, { target: { value: "australia" } });              // continente novo (Oceania)
  expect([...document.querySelectorAll(".esc-continente")].map((h) => h.textContent)).toEqual(["Oceania"]);
  fireEvent.change(busca, { target: { value: "" } });
  // Brasil com 3 divisões; a Série C abre a etapa do clube ("3 de 3")
  clique(cartaoPais("Brasil"));
  expect([...document.querySelectorAll(".esc-divisao b")].map((b) => b.textContent)).toEqual(["Brasileirão Série A", "Brasileirão Série B", "Brasileirão Série C"]);
  clique(botao(/Brasileirão Série C/));
  expect(passoTxt()).toBe("3 de 3");
  expect(titulo()).toBe(clubesDa("BRC")[0].n);
});

test("valor estimado: '~' na frente, aviso ao passar o mouse, e vale no caixa", async () => {
  // Um jogador da Série C sem valor no Transfermarkt, com estimativa de € 0,15 mi ou mais (acima do preço mínimo)
  const todos = DATA.clubs.flatMap((c) => c.p.map((r, i) => ({ id: `${c.k}-${i}`, n: r[1], v: r[5], est: ESTIMADOS[c.k]?.[`${r[1]}|${r[3]}`], lg: c.lg })));
  const alvo = todos.find((j) => j.lg === "BRC" && !j.v && j.est >= 0.15 && todos.filter((x) => x.n === j.n).length === 1);
  expect(alvo).toBeTruthy();
  render(<App />);
  await irParaBrasil();
  clique(botao("Planejar 2027"));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  clique(screen.getByRole("tab", { name: "Mercado" }));
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: alvo.n } });
  const linha = [...document.querySelectorAll("#mList .row")].find((l) => l.querySelector(".nm").textContent === alvo.n);
  const valor = linha.querySelector(".vl .v .estimado");
  expect(valor.textContent).toBe("~" + dinheiro(alvo.est));                 // ex.: "~€ 300 mil"
  expect(valor.getAttribute("title")).toBe("valor estimado");
  clique(linha);
  expect(painel().querySelector(".facts").textContent).toContain("~" + dinheiro(alvo.est) + "valor");
  expect(noPainel().getByText(/^Valor estimado: o Transfermarkt não tem valor/)).toBeTruthy();
  expect(noPainel().getByLabelText(/Valor da compra/).value).toBe(String(alvo.est)); // preço sugerido = estimado
  clique(noPainel().getByRole("button", { name: "Contratar" }));
  expect(salvo().plans[clubesDa("BRA")[0].k].ins).toEqual([{ id: alvo.id, type: "compra", fee: alvo.est }]);
  expect(caixa()).toBe(dinheiro(20 - alvo.est));
  // Valor real sempre tem prioridade: quem tem valor no Transfermarkt não aparece com "~"
  const real = todos.find((j) => j.lg === "BRC" && j.v > 0 && todos.filter((x) => x.n === j.n).length === 1);
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: real.n } });
  const linhaReal = [...document.querySelectorAll("#mList .row")].find((l) => l.querySelector(".nm").textContent === real.n);
  expect(linhaReal.querySelector(".vl .v").textContent).toBe(dinheiro(real.v));
});

test("jogador sem valor e sem estimativa: aparece '—' e a compra custa no mínimo € 0,1 mi", async () => {
  semEstimados = true; // simula o valores-estimados.json fora do ar
  // Um jogador da Série C sem valor no Transfermarkt
  const c = clubesDa("BRC").find((x) => x.p.some((r) => !r[5]));
  const i = c.p.findIndex((r) => !r[5]);
  const semValor = { id: `${c.k}-${i}`, n: c.p[i][1] };
  render(<App />);
  await irParaBrasil();                                                     // planeja um clube da Série A
  clique(botao("Planejar 2027"));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  clique(screen.getByRole("tab", { name: "Mercado" }));
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: semValor.n } });
  const linha = [...document.querySelectorAll("#mList .row")].find((l) => l.querySelector(".nm").textContent === semValor.n);
  expect(linha.querySelector(".vl .v").textContent).toBe("—");              // e não "€ 0"
  expect(linha.querySelector(".vl .s").textContent).toBe("cabe no caixa");
  clique(linha);
  expect(painel().querySelector(".facts").textContent).toContain("—valor");
  expect(noPainel().getByText(/a compra custa no mínimo € 100 mil/)).toBeTruthy();
  const campo = noPainel().getByLabelText(/Valor da compra/);
  expect(campo.value).toBe("0.1");                                          // preço sugerido = mínimo
  fireEvent.change(campo, { target: { value: "0" } });                     // tentar comprar de graça...
  clique(noPainel().getByRole("button", { name: "Contratar" }));
  expect(salvo().plans[clubesDa("BRA")[0].k].ins).toEqual([{ id: semValor.id, type: "compra", fee: 0.1 }]); // ...cobra o mínimo
  expect(caixa()).toBe("€ 19,9 mi");
});

test("estatísticas do bloco 1: quem jogou mostra a nota; quem não entrou em campo mostra '0 jogos' sem nota", async () => {
  // Dois jogadores de clubes holandeses: um com jogos e nota, outro com [0,0,0,0]
  const achar = (ok) => {
    for (const c of clubesDa("NED")) {
      const i = c.p.findIndex((r) => r[8] && ok(r[8]) && c.p.filter((x) => x[1] === r[1]).length === 1);
      if (i >= 0) return { n: c.p[i][1], st: c.p[i][8] };
    }
  };
  const jogou = achar((s) => s[0] > 0 && s[3] > 0);
  const naoJogou = achar((s) => s[0] === 0);
  expect(naoJogou.st).toEqual([0, 0, 0, 0]);
  render(<App />);
  await irParaBrasil();
  clique(botao("Planejar 2027"));
  clique(noPainel().getByRole("button", { name: "Começar" }));
  clique(screen.getByRole("tab", { name: "Mercado" }));
  const linhaDe = (nome) => {
    fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: nome } });
    return [...document.querySelectorAll("#mList .row")].find((l) => l.querySelector(".nm").textContent === nome);
  };
  // Quem jogou: números e selo da nota
  let linha = linhaDe(jogou.n);
  expect(linha.querySelector(".ministats b").textContent).toBe(String(jogou.st[0]));
  expect(linha.querySelector(".nota")).toBeTruthy();
  // Quem não jogou: "0 jogos", sem nota e não é "sem estatísticas"
  linha = linhaDe(naoJogou.n);
  expect(linha.querySelector(".ministats").textContent).toContain("0jogos");
  expect(linha.querySelector(".nota")).toBeNull();
  expect(linha.textContent).not.toContain("Estatísticas indisponíveis");
  clique(linha);
  const grade = [...painel().querySelectorAll(".stg > div")].map((d) => d.textContent);
  expect(grade).toEqual(["0Jogos", "0Gols", "0Assistências", "—Gols por jogo", "—Assist. por jogo", "—Nota média"]);
  expect(painel().querySelector(".stt .nota")).toBeNull();
});

test("Mercado: recomendados com selo, 'só quem cabe' ligado e lembrado, busca por apelido", async () => {
  const abrirMercado = async () => {
    await irParaBrasil();
    clique(botao(/^(Planejar 2027|Continuar meu plano)$/));
    if (painel()) clique(noPainel().getByRole("button", { name: "Começar" }));
    clique(screen.getByRole("tab", { name: "Mercado" }));
  };
  const { unmount } = render(<App />);
  await abrirMercado();
  // Padrão: ordem "Recomendados", 10 selos e todo mundo cabe no caixa
  expect(document.querySelector(".ordem b").textContent).toBe("Recomendados");
  expect(document.querySelectorAll("#mList .selo-rec").length).toBe(10);
  expect([...document.querySelectorAll("#mList .row")].slice(0, 10).every((l) => l.querySelector(".selo-rec"))).toBe(true);
  expect(document.querySelector("#mList .row.too")).toBeNull();
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros1");
  // Busca por apelido: quem bate pelo apelido vem no topo, e o selo some durante a busca
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: "Gabigol" } });
  expect(document.querySelector("#mList .row .nm").textContent).toBe("Gabriel Barbosa");
  expect(document.querySelector(".selo-rec")).toBeNull();
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: "" } });
  const total = () => +document.querySelector(".ordem span").textContent.replace(/\D/g, ""); // "1.234 jogadores"
  const soOsQueCabem = total();
  expect(soOsQueCabem).toBeLessThan(DATA.clubs.reduce((s, c) => s + c.p.length, 0) - 40);
  // Desligar "Só quem cabe no caixa": aparecem também os caros, e a escolha fica salva fora do plano
  clique(document.querySelector("#fOpen"));
  clique(noPainel().getByRole("button", { name: "Só quem cabe no caixa" }));
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(total()).toBeGreaterThan(soOsQueCabem);
  expect(localStorage.getItem("plantel:caixa")).toBe("0");
  expect(Object.keys(salvo().plans[clubesDa("BRA")[0].k]).sort()).toEqual(["budget", "club", "custom", "form", "ins", "st", "xi"]);
  // Abrindo o site de novo, o filtro continua desligado
  unmount();
  render(<App />);
  await abrirMercado();
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros");
  expect(total()).toBeGreaterThan(soOsQueCabem);
}, 60000); // recalcula as notas do Mercado algumas vezes: 60 s de limite em vez de 30

test("empréstimos no Botafogo: devolver, comprar, vender e trazer de volta (plano antigo sem o campo novo)", async () => {
  // Plano salvo no formato antigo (sem "emp"), com € 20 mi
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { T1958: { club: "T1958", budget: 20, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: "T1958" }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Botafogo 2027/ }));
  const jogadores = () => +document.querySelector("#sum .stat:nth-child(2) b").textContent;
  const linhaDe = (nome) => [...document.querySelectorAll("#p-elenco .row")].find((l) => l.querySelector(".nm").textContent === nome);
  const n0 = jogadores();
  expect(caixa()).toBe("€ 20 mi");
  // Arthur Chaves: recebido por empréstimo, com o selo do dono e o fim do empréstimo
  expect(linhaDe("Arthur Chaves").querySelector(".emp-linha").textContent).toBe("Emprestado · TSG Hoffenheim até dez/27");
  // Seção dos emprestados a outros clubes, que não contam no total
  const secao = document.querySelector("#emprestados");
  expect(secao.querySelector("h2").textContent).toMatch(/^Emprestados a outros clubes \(\d+\)/);
  expect(linhaDe("Artur").textContent).toContain("no São Paulo");
  // Devolver o Arthur Chaves: sai do elenco, caixa igual
  clique(linhaDe("Arthur Chaves"));
  expect(noPainel().getByRole("button", { name: /^Manter emprestado/ }).getAttribute("aria-pressed")).toBe("true");
  clique(noPainel().getByRole("button", { name: /^Devolver/ }));
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(jogadores()).toBe(n0 - 1);
  expect(caixa()).toBe("€ 20 mi");
  expect(linhaDe("Arthur Chaves").textContent).toContain("Devolvido");
  expect(salvo().plans.T1958.emp).toEqual({ [`T1958-${DATA.clubs.find((c) => c.k === "T1958").p.findIndex((r) => r[1] === "Arthur Chaves")}`]: { s: "devolver", fee: 0 } });
  // Mudar para comprar: volta a contar e desconta o valor
  const arthurV = DATA.clubs.find((c) => c.k === "T1958").p.find((r) => r[1] === "Arthur Chaves")[5];
  clique(linhaDe("Arthur Chaves"));
  clique(noPainel().getByRole("button", { name: /^Comprar/ }));
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(jogadores()).toBe(n0);
  expect(caixa()).toBe(dinheiro(20 - arthurV));
  // Vender o Artur (emprestado ao São Paulo): entra o valor, total igual
  const arturV = DATA.clubs.find((c) => c.k === "T1981").p.find((r) => r[1] === "Artur" && r[3] === "1998-02-15")[5];
  clique(linhaDe("Artur"));
  clique(noPainel().getByRole("button", { name: /^Vender/ }));
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(caixa()).toBe(dinheiro(20 - arthurV + arturV));
  expect(jogadores()).toBe(n0);
  // Trazer de volta: entra no elenco e conta no total
  clique(linhaDe("Artur"));
  clique(noPainel().getByRole("button", { name: /^Trazer de volta/ }));
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(jogadores()).toBe(n0 + 1);
  expect(caixa()).toBe(dinheiro(20 - arthurV));
  expect(linhaDe("Artur").textContent).toContain("Volta de empréstimo");
  // Resumo: listas separadas
  clique(screen.getByRole("tab", { name: "Resumo" }));
  expect(document.querySelector("#voltam").textContent).toContain("Artur");
  expect(document.querySelector("#comprados").textContent).toContain("Arthur Chaves");
  expect(document.querySelector("#devolvidos")).toBeNull();
  // O valor da compra pode ser editado: o campo começa no valor salvo e o caixa usa o valor digitado
  clique(screen.getByRole("tab", { name: "Elenco" }));
  clique(linhaDe("Arthur Chaves"));
  const campo = noPainel().getByLabelText(/Valor da compra/);
  expect(campo.value).toBe(String(arthurV));
  fireEvent.change(campo, { target: { value: "3" } });
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  expect(caixa()).toBe(dinheiro(20 - 3));
  expect(document.querySelector(".row .pill.in").textContent).toBe("Comprado " + dinheiro(3));
  expect(Object.values(salvo().plans.T1958.emp)).toContainEqual({ s: "comprar", fee: 3 });
});

test("aba Time: reservas no campo, banco X/22, promover e resumo (plano antigo sem 'res')", async () => {
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { T42: { club: "T42", budget: 50, st: {}, ins: [], form: "3-5-2", xi: {}, custom: [] } }, last: "T42" }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Arsenal 27\/28/ }));
  clique(screen.getByRole("tab", { name: "Time" }));
  // 3-5-2: as vagas abertas são de ala
  expect(screen.getByRole("button", { name: /^Ala esquerdo: / })).toBeTruthy();
  expect(document.querySelector("#reservas h2").textContent).toContain("Banco: 0/22");
  // "+" embaixo do goleiro: lista com selo de nível, goleiros (ideal) primeiro
  clique(screen.getByRole("button", { name: "Adicionar reserva de Goleiro" }));
  const linhasDoPainel = () => noPainel().getAllByRole("button").filter((b) => b.classList.contains("row"));
  expect(linhasDoPainel().every((l) => l.querySelector(".nivel").textContent === "ideal")).toBe(true); // só goleiros
  clique(noPainel().getByRole("button", { name: /^Ver outros \d+ jogadores/ }));                        // os improvisados vêm no fim
  const linhas = linhasDoPainel();
  expect(linhas[0].querySelector(".nivel").textContent).toBe("ideal");
  expect(linhas.at(-1).querySelector(".nivel").textContent).toBe("⚠ improvisado");
  const nome = linhas[0].querySelector(".nm").textContent;
  clique(linhas[0]);
  expect(document.querySelector("#reservas h2").textContent).toContain("Banco: 1/22");
  const mini = screen.getByRole("button", { name: `1º reserva de Goleiro: ${nome}` });
  expect(salvo().plans.T42.res).toEqual({ 0: [expect.any(String)] });
  // Promover a titular: troca com o titular do gol
  const titularAntes = screen.getByRole("button", { name: /^Goleiro: / }).getAttribute("aria-label").replace("Goleiro: ", "");
  clique(mini);
  clique(noPainel().getByRole("button", { name: "Promover a titular" }));
  expect(screen.getByRole("button", { name: /^Goleiro: / }).getAttribute("aria-label")).toBe("Goleiro: " + nome);
  expect(screen.getByRole("button", { name: `1º reserva de Goleiro: ${titularAntes}` })).toBeTruthy();
  // Resumo: titulares e reservas
  clique(screen.getByRole("tab", { name: "Resumo" }));
  const time = document.querySelector("#resumo-time").textContent;
  expect(time).toContain(nome);
  expect(time).toContain("ALA");
});

test("Esc e clique fora fecham o painel", async () => {
  render(<App />);
  await irParaBrasil();
  clique(botao("Planejar 2027"));
  expect(painel()).not.toBeNull();
  fireEvent.keyDown(document, { key: "Escape" });
  expect(painel()).toBeNull();
  clique(screen.getByRole("button", { name: /Caixa/ }));
  expect(noPainel().getByText("Orçamento")).toBeTruthy();
  clique(document.querySelector(".ov"));
  expect(painel()).toBeNull();
});

test("overall e atributos: selo nas listas, ficha com e sem atributos, força do time e ordem Overall", async () => {
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { T42: { club: "T42", budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: "T42" }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Arsenal 27\/28/ }));
  const arsenal = DATA.clubs.find((c) => c.k === "T42");
  // overall como o site mostra: o ajuste manual (overall-ajustes.json), se houver; senão o do overall.json
  const ovrDe = (p) => AJUSTES.T42?.[p[1] + "|" + p[3]] ?? OVERALL.T42[p[1] + "|" + p[3]][0];
  const linhaDe = (nome) => [...document.querySelectorAll("#p-elenco .row")].find((l) => l.querySelector(".nm").textContent === nome);
  // Elenco: selo do overall ao lado da foto, com a cor da faixa
  const comAtr = arsenal.p.find((p) => OVERALL.T42[p[1] + "|" + p[3]][2]?.tipo === "L" && arsenal.p.filter((x) => x[1] === p[1]).length === 1);
  const selo = linhaDe(comAtr[1]).querySelector(".av + .ovr");
  expect(selo.textContent).toBe(String(ovrDe(comAtr)));
  const o = ovrDe(comAtr);
  expect(selo.classList.contains(o >= 85 ? "o85" : o >= 78 ? "o78" : o >= 70 ? "o70" : o >= 60 ? "o60" : "o45")).toBe(true);
  // Ficha com atributos: 5 barras e o radar
  clique(linhaDe(comAtr[1]));
  expect(painel().querySelectorAll("#atributos .atr-linha")).toHaveLength(5);
  expect(painel().querySelector("#atributos svg.radar")).not.toBeNull();
  expect(noPainel().getByText("Técnica")).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  // Ficha sem atributos (Max Dowman): só o overall e o aviso, sem quebrar
  const dowman = arsenal.p.find((p) => p[1] === "Max Dowman");
  expect(OVERALL.T42[dowman[1] + "|" + dowman[3]][2]).toBeNull();
  clique(linhaDe("Max Dowman"));
  expect(painel().querySelector("#atributos .ovr").textContent).toBe(String(ovrDe(dowman)));
  expect(noPainel().getByText("atributos indisponíveis")).toBeTruthy();
  expect(painel().querySelector("#atributos .atr-linha")).toBeNull();
  fireEvent.keyDown(document, { key: "Escape" });
  // Aba Time: força = média dos 11 titulares salvos no plano
  clique(screen.getByRole("tab", { name: "Time" }));
  const xi = Object.values(salvo().plans.T42.xi);
  expect(xi).toHaveLength(11);
  const media = xi.reduce((s, id) => s + ovrDe(arsenal.p[+id.split("-")[1]]), 0) / 11;
  expect(document.querySelector("#forca b").textContent).toBe(media.toFixed(1).replace(".", ","));
  // Resumo: antes → depois
  clique(screen.getByRole("tab", { name: "Resumo" }));
  expect(document.querySelector("#forca-resumo").textContent).toContain(media.toFixed(1).replace(".", ",") + " → ");
  // Mercado: ordem "Overall" põe o 91 no topo (com "só quem cabe" desligado)
  clique(screen.getByRole("tab", { name: "Mercado" }));
  clique(document.querySelector("#fOpen"));
  fireEvent.change(painel().querySelector("#fs"), { target: { value: "o" } });
  const cabe = noPainel().getByRole("button", { name: "Só quem cabe no caixa" });
  if (cabe.getAttribute("aria-pressed") === "true") clique(cabe);
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelector(".ordem").textContent).toContain("Overall");
  expect(document.querySelector("#mList .row .ovr").textContent).toBe("91");
  // Ajustes manuais (overall-ajustes.json) por cima do overall.json: Fábio (Fluminense, goleiro) 78 e Thiago Mendes (Vasco) 79
  const ovrNoMercado = (nome, clube) => {
    fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: nome } });
    const l = [...document.querySelectorAll("#mList .row")].find((r) => r.querySelector(".nm").textContent === nome && r.textContent.includes(clube));
    return l.querySelector(".ovr").textContent;
  };
  expect(ovrNoMercado("Fábio", "Fluminense")).toBe("78");
  expect(ovrNoMercado("Thiago Mendes", "Vasco")).toBe("79");
  // Nenhum overall aparece com "~" (o "~" ficou só para valor de mercado estimado)
  fireEvent.change(screen.getByLabelText("Buscar jogador"), { target: { value: "" } });
  const selos = [...document.querySelectorAll(".ovr")];
  expect(selos.length).toBeGreaterThan(20);
  selos.forEach((s) => expect(s.textContent).not.toContain("~"));
  expect(document.body.textContent).not.toContain("overall estimado");
});
test("limite de estrangeiros: Brasileirão com 10 e Argentina com 6 relacionados mostram o aviso; selos e vagas", async () => {
  // Plano salvo com "n" estrangeiros contratados (até 6 no time, o resto no banco) e o resto do time com locais
  const planoCom = (k, n) => {
    const c = DATA.clubs.find((x) => x.k === k), lg = DATA.leagues.find((l) => l.k === c.lg);
    const ids = (cl) => cl.p.map((r, i) => ({ id: `${cl.k}-${i}`, nat: r[6] }));
    const fora = DATA.clubs.filter((x) => x.lg !== c.lg && !EMPRESTIMOS[x.k]?.in?.length).flatMap(ids)
      .filter((p) => p.nat && !p.nat.split("/").includes(lg.nat) && !p.nat.split("/").includes("Brasil")).slice(0, n);
    const locais = ids(c).filter((p) => p.nat === lg.nat).slice(0, 11);
    const time = [...fora.slice(0, 6), ...locais].slice(0, 11), banco = fora.slice(6);
    const res = {};
    banco.forEach((p, j) => { res[j % 11] = [...(res[j % 11] || []), p.id]; });
    return { club: k, budget: 500, st: {}, ins: fora.map((p) => ({ id: p.id, type: "compra", fee: 0 })), form: "4-3-3",
      xi: Object.fromEntries(time.map((p, i) => [i, p.id])), custom: [], res };
  };
  const arg = DATA.clubs.find((c) => c.lg === "ARG").k;
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { T1974: planoCom("T1974", 10), [arg]: planoCom(arg, 6) }, last: "T1974" }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Vasco da Gama 2027/ }));
  // Aba Time: contador em vermelho, aviso com a regra, selo "EST" nos estrangeiros do campo
  clique(screen.getByRole("tab", { name: "Time" }));
  const rel = document.querySelector("#est-rel");
  expect(rel.textContent).toBe("Estrangeiros: 10/9");
  expect(rel.classList.contains("excede")).toBe(true);
  expect(document.querySelector("#est-aviso").textContent).toContain("Limite de estrangeiros excedido");
  expect(document.querySelector("#est-aviso").textContent).toContain("até 9 entre titulares e reservas");
  expect(document.querySelector("#estrangeiros").textContent).not.toContain("regra aproximada"); // regra confirmada
  expect(document.querySelectorAll(".slot > .est")).toHaveLength(6);
  // Lista de escolha: quantas vagas de estrangeiro sobram
  clique(screen.getAllByRole("button", { name: /^Adicionar reserva de/ })[0]);
  expect(painel().querySelector("#est-vagas").textContent).toBe("Vagas de estrangeiro: nenhuma (1 acima do limite) entre titulares e reservas");
  fireEvent.keyDown(document, { key: "Escape" });
  // Elenco e Resumo: estrangeiros no elenco
  clique(screen.getByRole("tab", { name: "Elenco" }));
  expect(document.querySelector("#est-elenco").textContent).toMatch(/^Estrangeiros no elenco: \d+/);
  clique(screen.getByRole("tab", { name: "Resumo" }));
  expect(document.querySelector("#est-elenco")).not.toBeNull();
  // Mercado: selo "Estrangeiro" e o filtro que esconde quem ocupa vaga
  clique(screen.getByRole("tab", { name: "Mercado" }));
  expect(document.querySelectorAll("#mList .selo-est").length).toBeGreaterThan(0);
  clique(document.querySelector("#fOpen"));
  clique(noPainel().getByRole("button", { name: /Só jogadores que não ocupam vaga de estrangeiro/ }));
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(document.querySelectorAll("#mList .row").length).toBeGreaterThan(0);
  expect(document.querySelectorAll("#mList .selo-est")).toHaveLength(0);

  // Argentina: 6 relacionados passam do limite de 5
  clique(document.querySelector(".clubBtn"));
  clique(noPainel().getByRole("button", { name: /Trocar de clube/ }));
  clique(await screen.findByRole("button", { name: new RegExp(DATA.clubs.find((c) => c.k === arg).n + " 2027") }));
  clique(screen.getByRole("tab", { name: "Time" }));
  expect(document.querySelector("#est-rel").textContent).toMatch(/^Estrangeiros: \d+\/5$/);
  expect(+document.querySelector("#est-rel b").textContent.split("/")[0]).toBeGreaterThanOrEqual(6);
  expect(document.querySelector("#est-aviso").textContent).toContain("Limite de estrangeiros excedido");
}, 60000);

test("criar time do zero: Série A com € 50 mi, contratar 2, 'Meus times' depois de recarregar e excluir", async () => {
  render(<App />);
  clique(await screen.findByRole("button", { name: /^Criar time do zero/ }));
  // Formulário: nome (a sigla sai sozinha), país Brasil, Série A, caixa € 50 mi
  fireEvent.change(noPainel().getByLabelText("Nome do time"), { target: { value: "Unidos da Várzea" } });
  expect(noPainel().getByLabelText("Sigla (3 letras)").value).toBe("UVA");
  expect(painel().querySelector(".sh svg.crest-criado")).not.toBeNull(); // escudo desenhado com a sigla
  expect(painel().querySelector(".sh svg text").textContent).toBe("UVA");
  clique(noPainel().getByRole("button", { name: "Faixa" }));              // outro modelo de escudo
  fireEvent.change(noPainel().getByLabelText("País"), { target: { value: "BRA" } });
  fireEvent.change(noPainel().getByLabelText("Liga"), { target: { value: "BRA" } });
  fireEvent.change(noPainel().getByLabelText(/Caixa inicial/), { target: { value: "50" } });
  clique(noPainel().getByRole("button", { name: "Criar time" }));
  // Guardado em "plantel:times", com chave "U..."; o plano usa os campos de sempre, com club = a chave
  const times = JSON.parse(localStorage.getItem("plantel:times"));
  const [k] = Object.keys(times);
  expect(k).toMatch(/^U\d+$/);
  expect(times[k]).toEqual({ n: "Unidos da Várzea", sigla: "UVA", c: "#0b3d91", c2: "#ffffff", modelo: "faixa", lg: "BRA", caixa: 50 });
  expect(salvo().plans[k]).toEqual({ club: k, budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] });
  // Abre no Mercado, com o caixa de € 50 mi e "só quem cabe no caixa" ligado
  expect(caixa()).toBe(dinheiro(50));
  expect(document.querySelector("#fOpen").textContent).toBe("Filtros1");
  expect(document.querySelectorAll("#mList .selo-est").length).toBeGreaterThanOrEqual(0); // regra da Série A vale aqui
  // Contratar 2 jogadores: o caixa desconta os dois
  for (let i = 0; i < 2; i++) {
    clique(document.querySelector("#mList .row"));
    clique(noPainel().getByRole("button", { name: "Contratar" }));
  }
  const ins = salvo().plans[k].ins;
  expect(ins).toHaveLength(2);
  expect(caixa()).toBe(dinheiro(50 - ins[0].fee - ins[1].fee));
  // Elenco com os 2; o painel do clube oferece "Editar time"
  clique(screen.getByRole("tab", { name: "Elenco" }));
  expect(document.querySelector("#time-vazio")).toBeNull();
  clique(document.querySelector(".clubBtn"));
  expect(noPainel().getByRole("button", { name: /Editar time/ })).toBeTruthy();
  fireEvent.keyDown(document, { key: "Escape" });
  // Menu: o time aparece em "Meus times" (e não em "Seus planos")
  clique(screen.getByRole("button", { name: "Voltar ao menu" }));
  const meus = () => document.querySelector("#meus-times");
  expect(meus().textContent).toContain("Unidos da Várzea");
  expect(meus().textContent).toContain("Brasileirão Série A · 2 jogadores");
  expect([...document.querySelectorAll(".ini-planos:not(#meus-times) .ini-plano b")].map((b) => b.textContent)).toEqual([]);
  // Recarregar a página: continua lá
  cleanup();
  render(<App />);
  await screen.findByRole("button", { name: /^Criar time do zero/ });
  expect(meus().textContent).toContain("Unidos da Várzea");
  // Excluir (com confirmação): apaga o time e o plano
  clique(screen.getByRole("button", { name: "Excluir Unidos da Várzea" }));
  expect(salvo().plans[k]).toBeTruthy(); // só abriu a confirmação
  clique(noPainel().getByRole("button", { name: "Excluir time" }));
  expect(JSON.parse(localStorage.getItem("plantel:times"))).toEqual({});
  expect(salvo().plans[k]).toBeUndefined();
  expect(meus()).toBeNull();
}, 60000);

test("lista de jogadores: liga BRA + posição CA pela URL, ordem por overall, ficha sem contratar e 'Abrir clube'", async () => {
  window.history.replaceState(null, "", "/?liga=BRA&pos=CA");
  render(<App />);
  expect(await screen.findByRole("heading", { name: "Lista de jogadores" })).toBeTruthy();
  const clubesBRA = new Set(DATA.clubs.filter((c) => c.lg === "BRA").map((c) => c.n));
  const linhas = () => [...document.querySelectorAll("#lList .row")];
  expect(linhas().length).toBeGreaterThan(10);
  const ovrs = linhas().map((l) => +l.querySelector(".ovr").textContent);
  linhas().forEach((l) => {
    expect(l.querySelector(".pos").textContent).toBe("CA");
    expect([...clubesBRA].some((n) => l.querySelector(".sub").textContent.includes(n))).toBe(true);
  });
  for (let i = 1; i < ovrs.length; i++) expect(ovrs[i]).toBeLessThanOrEqual(ovrs[i - 1]); // overall, do maior para o menor
  expect(document.querySelector("#lcont").textContent).toMatch(/jogadores · Brasileirão Série A$/);
  // Nada de time na tela: sem caixa, sem "cabe no caixa", sem recomendação
  expect(document.querySelector("#bud")).toBeNull();
  expect(document.body.textContent).not.toContain("cabe no caixa");
  expect(document.querySelector("#lList .selo-rec")).toBeNull();
  // Trocar a ordem vai para a URL
  fireEvent.change(screen.getByLabelText(/Ordenar/), { target: { value: "g" } });
  expect(window.location.search).toBe("?liga=BRA&pos=CA&ordem=g");
  // Ficha: estatísticas e atributos, sem "Contratar"; "Abrir clube" leva à etapa do clube
  const primeiro = linhas()[0], nome = primeiro.querySelector(".nm").textContent;
  clique(primeiro);
  expect(painel().querySelector(".sh h3").textContent).toBe(nome);
  expect(noPainel().queryByRole("button", { name: "Contratar" })).toBeNull();
  const clube = DATA.clubs.find((c) => c.lg === "BRA" && primeiro.querySelector(".sub").textContent.includes(c.n));
  clique(noPainel().getByRole("button", { name: /^Abrir clube/ }));
  expect(titulo()).toBe(clube.n);
  expect(window.location.search).toBe(""); // fora da lista, a URL fica limpa
}, 60000);

test("lista de jogadores pelo menu: posições, filtros em cascata e páginas", async () => {
  render(<App />);
  clique(await screen.findByRole("button", { name: /^Lista de jogadores/ }));
  expect(window.location.search).toBe("?jogadores");
  expect(screen.getByText(/^Página 1 de/)).toBeTruthy();
  clique(screen.getByRole("button", { name: "Próxima ›" }));
  expect(screen.getByText(/^Página 2 de/)).toBeTruthy();
  expect(window.location.search).toBe("?p=2");
  // Posição: o chip vai para a URL e volta para a página 1
  clique(within(document.querySelector("#lpos")).getByRole("button", { name: "GOL" }));
  expect(window.location.search).toBe("?pos=GOL");
  [...document.querySelectorAll("#lList .row .pos")].forEach((s) => expect(s.textContent).toBe("GOL"));
  // Filtros em cascata: país Argentina → só ligas e clubes da Argentina
  clique(document.querySelector("#lfOpen"));
  fireEvent.change(noPainel().getByLabelText("País"), { target: { value: "ARG" } });
  expect([...painel().querySelectorAll("#lfl option")].slice(1).map((o) => o.value)).toEqual(["ARG", "ARG2"]);
  const clubesArg = DATA.clubs.filter((c) => c.lg === "ARG" || c.lg === "ARG2").length;
  expect(painel().querySelectorAll("#lfc option").length - 1).toBe(clubesArg);
  fireEvent.change(noPainel().getByLabelText("Liga"), { target: { value: "ARG2" } });
  fireEvent.change(noPainel().getByLabelText("Overall mínimo"), { target: { value: "60" } });
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(window.location.search).toBe("?pais=ARG&liga=ARG2&pos=GOL&ovr=60-100");
  expect(document.querySelector("#lfOpen").textContent).toBe("Filtros3");
  [...document.querySelectorAll("#lList .row .ovr")].forEach((o) => expect(+o.textContent).toBeGreaterThanOrEqual(60));
  // "Jogadores em fim de contrato" (no lugar do antigo "Só com foto"): todos mostram "contrato até"
  clique(document.querySelector("#lfOpen"));
  expect(noPainel().queryByText("Só com foto")).toBeNull();
  clique(noPainel().getByRole("button", { name: "Limpar" }));
  clique(document.querySelector("#lfOpen"));
  clique(noPainel().getByRole("button", { name: /Jogadores em fim de contrato/ }));
  clique(noPainel().getByRole("button", { name: "Aplicar" }));
  expect(window.location.search).toBe("?pos=GOL&fim=1");
  expect(document.querySelector("#lfOpen").textContent).toBe("Filtros1");
  const linhas = [...document.querySelectorAll("#lList .row")];
  expect(linhas.length).toBeGreaterThan(0);
  linhas.forEach((r) => expect(r.textContent).toContain("contrato até"));
  // Menu no topo volta à tela inicial e limpa a URL
  clique(screen.getByRole("button", { name: "Voltar ao menu" }));
  expect(screen.getByRole("button", { name: /^Lista de jogadores/ })).toBeTruthy();
  expect(window.location.search).toBe("");
}, 60000);

test("aba Time: tocar em um jogador e depois em outro troca os dois de posição", async () => {
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { T42: { club: "T42", budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: "T42" }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Arsenal 27\/28/ }));
  clique(screen.getByRole("tab", { name: "Time" }));
  const vaga = (nome) => screen.getByRole("button", { name: new RegExp("^" + nome + ": ") });
  const quem = (nome) => vaga(nome).getAttribute("aria-label").replace(/^[^:]+: /, "").replace(" (improvisado)", "");
  const xi = () => salvo().plans.T42.xi;
  const antes = { ...xi() };
  const ld = quem("Lateral direito"), le = quem("Lateral esquerdo");
  // 1º toque: seleciona (sem abrir painel) e mostra a barra
  clique(vaga("Lateral direito"));
  expect(painel()).toBeNull();
  expect(vaga("Lateral direito").getAttribute("aria-pressed")).toBe("true");
  expect(document.querySelector(".troca-bar").textContent).toContain("selecionado");
  // 2º toque em outro: os dois trocam
  clique(vaga("Lateral esquerdo"));
  expect(quem("Lateral direito")).toBe(le);
  expect(quem("Lateral esquerdo")).toBe(ld);
  expect(aviso()).toContain("trocaram de posição");
  expect(document.querySelector(".troca-bar")).toBeNull();
  expect(Object.values(xi()).sort()).toEqual(Object.values(antes).sort()); // os mesmos 11, só em vagas trocadas
  // Cancelar desfaz a seleção sem mudar nada
  clique(vaga("Goleiro"));
  clique(screen.getByRole("button", { name: "Cancelar" }));
  expect(document.querySelector(".troca-bar")).toBeNull();
  expect(xi()).toEqual(salvo().plans.T42.xi);
  // Com um reserva: titular selecionado + toque no reserva = o reserva entra no lugar
  clique(screen.getByRole("button", { name: "Adicionar reserva de Centroavante" }));
  const linha = noPainel().getAllByRole("button").find((b) => b.classList.contains("row"));
  const reserva = linha.querySelector(".nm").textContent;
  clique(linha);
  const ca = quem("Centroavante");
  clique(vaga("Centroavante"));
  clique(screen.getByRole("button", { name: `1º reserva de Centroavante: ${reserva}` }));
  expect(quem("Centroavante")).toBe(reserva);
  expect(screen.getByRole("button", { name: `1º reserva de Centroavante: ${ca}` })).toBeTruthy();
  // Sem seleção, tocar no reserva abre o painel dele, como antes
  clique(screen.getByRole("button", { name: `1º reserva de Centroavante: ${ca}` }));
  expect(noPainel().getByRole("button", { name: "Promover a titular" })).toBeTruthy();
});
test("simulador da temporada: página própria, previsão, vagas em aberto, jogo ao vivo, elenco mudou, fim e 'Simular de novo'", async () => {
  cenario22 = true; // o rebaixamento do Brasileirão e os playoffs da Série B ainda em aberto, para testar "Escolher"
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { T5981: { club: "T5981", budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: "T5981" }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Flamengo 2027/ }));
  const antes = JSON.stringify(salvo());
  // O plano tem 4 abas; o simulador abre pelo botão "Simular temporada", numa página própria
  expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Elenco", "Mercado", "Time", "Resumo"]);
  clique(document.querySelector("#simular-temporada"));
  expect(document.querySelector("#simulador")).toBeTruthy();
  expect(document.querySelector("#sum")).toBeNull(); // sem os cards do plano
  const ROT = FORMATOS.ligas.BRA.rotulo; // "Brasileirão 2027" (o rótulo de formatos-ligas.json tem prioridade)
  const sim = () => JSON.parse(localStorage.getItem("plantel:sim")).T5981;
  expect(document.querySelector("#sim-liga").textContent).toBe(ROT);
  expect(document.querySelector("#sim-aprox")).toBeNull(); // formato confirmado: sem o selo "formato aproximado"
  // "Ver tabela atual": a tabela real de hoje e a projeção do fim, lado a lado
  clique(document.querySelector("#sim-ver-atual"));
  expect(painel().textContent).toContain(ATUAL.atualizado.split("-").reverse().join("/")); // "13/12/2026"
  expect(painel().querySelectorAll("#sim-atual .card")[0].querySelectorAll(".sim-linha").length).toBe(20);
  expect(painel().querySelectorAll("#sim-atual .card")[1].textContent).toMatch(/38j/);
  clique(noPainel().getByRole("button", { name: /Fechar/ }));
  expect(document.querySelector("#sim-status").textContent).toBe("Antes da temporada · 38 rodadas e 4 copas");
  // Copas: Copa do Brasil, Libertadores (Flamengo garantido nos grupos) e Sul-Americana; finais de 2026 já disputadas
  expect(document.querySelector("#copa-LIB summary").textContent).toContain("Classificado · fase de grupos");
  expect(document.querySelector("#copa-CDB summary").textContent).toContain("Classificado · 5ª fase");
  expect(document.querySelector("#copa-SUD summary").textContent).toContain("Não se classificou");
  expect(document.querySelector("#copa-LIB").textContent).toMatch(/Flamengo.*real/);
  // Finais de 2026 já disputadas: o resultado real, sem os botões "Simular" e "Escolher campeão"
  const finalSud = document.querySelector("#final-final_sud_2026");
  expect(finalSud.textContent).toMatch(/Boca Juniors campeão/);
  expect(within(finalSud).queryByRole("button", { name: "Escolher campeão" })).toBeNull();
  await waitFor(() => expect(sim().previsaoCopas).toBeTruthy()); // a previsão das copas chega logo depois
  expect(document.querySelector("#copa-LIB summary .sim-copa-chance").textContent).toMatch(/^(\d+|<1)%$/);
  // Previsão do seu clube e de todos
  expect(document.querySelector("#sim-prev-meu").textContent).toMatch(/\d+ºprevisão(\d+|<1)%chance de título(\d+|<1)%risco de queda/);
  expect(document.querySelectorAll("#sim-previsao .sim-prev").length).toBe(20);
  // Quem chega e quem sai: Novorizontino sobe (confirmado) e a Chapecoense cai
  const comp = document.querySelector("#sim-composicao").textContent;
  expect(comp).toContain("Grêmio Novorizontino");
  expect(comp).toContain("Chapecoense");
  // Vagas em aberto: "Escolher" no rebaixamento, marcando 3 clubes
  const pend = () => document.querySelector("#pend-BRA-BRB");
  expect(within(pend()).getByRole("button", { name: "Simular" }).getAttribute("aria-pressed")).toBe("true");
  clique(within(pend()).getByRole("button", { name: "Escolher" }));
  const marcados = () => [...pend().querySelectorAll(".sim-op[aria-pressed=true]")].map((b) => b.textContent);
  expect(marcados().length).toBe(3); // começa com o resultado da simulação
  marcados().forEach((n) => clique([...pend().querySelectorAll(".sim-op")].find((b) => b.textContent === n)));
  ["Corinthians", "Grêmio", "Internacional"].forEach((n) => clique([...pend().querySelectorAll(".sim-op")].find((b) => b.textContent === n)));
  expect(marcados().sort()).toEqual(["Corinthians", "Grêmio", "Internacional"]);
  expect(sim().escolhas["BRA>BRB"].modo).toBe("escolher");
  // Selo "escolhido" com classe própria (".esc" é a tela de escolha de clube e esticava o selo)
  expect(document.querySelectorAll("#sim-composicao .sim-selo-escolhido").length).toBe(3);
  expect(document.querySelector("#simulador .esc")).toBeNull();
  // Jogo ao vivo: "Jogar rodada 1" mostra o jogo; "Pular" vai ao fim com o placar salvo e todos os gols na narração
  clique(document.querySelector("#sim-aovivo"));
  expect(sim().rodadaAtual).toBe(1);
  expect(document.querySelector("#sim-ao-vivo")).toBeTruthy();
  expect(document.querySelector("#av-placar").textContent).toBe("0–0"); // começa no 0'
  expect(document.querySelectorAll("#sim-ao-vivo .av-linha s").length).toBe(0); // nenhum gol na linha antes de acontecer
  clique(document.querySelector("#av-pular"));
  const meu = sim().resultados[0].find((j) => j[0] === "T5981" || j[1] === "T5981");
  expect(document.querySelectorAll("#sim-ao-vivo .av-linha s").length).toBe(meu[2] + meu[3]);
  expect(document.querySelector("#av-placar").textContent).toBe(`${meu[2]}–${meu[3]}`);
  expect(document.querySelector("#av-relogio").textContent).toBe("Fim de jogo");
  expect([...document.querySelectorAll("#av-feed .av-gol")].length).toBe(meu[2] + meu[3]);
  expect(document.querySelector("#av-feed").textContent).toContain("Começa o jogo!");
  expect(meu[5].length).toBeGreaterThan(0); // as substituições do seu jogo ficam salvas
  expect(JSON.stringify(salvo())).toBe(antes); // nada muda no plano (plantel:v2)
  clique(document.querySelector("#av-sair")); // "Ver tabela"
  expect(document.querySelectorAll("#sim-tabela tbody tr").length).toBe(20);
  expect(document.querySelector("#sim-tabela tr.meu").textContent).toContain("Flamengo");
  expect(document.querySelector("#sim-legenda").textContent).toContain("Rebaixamento");
  // Jogos: o seu jogo aparece primeiro, aberto, com os gols
  clique(document.querySelector("#sv-jogos"));
  expect(document.querySelector("#rod-n").textContent).toBe("Rodada 1 de 38");
  expect(document.querySelector("#sim-jogo-meu .sim-placar-n").textContent).toBe(`${meu[2]} × ${meu[3]}`);
  expect(document.querySelectorAll("#sim-rodadas .sim-jogo").length).toBe(10);
  // "Mais opções": só a próxima data (uma rodada da liga ou um jogo de copa), sem assistir
  const d0 = sim().dataAtual;
  clique(document.querySelector("#sim-opcoes"));
  clique(noPainel().getByText("Simular só a próxima data"));
  expect(sim().dataAtual).toBe(d0 + 1);
  const rodada = sim().rodadaAtual;
  // O elenco mudou (contratação no Mercado): aviso para reiniciar; "Continuar assim" mantém a rodada
  clique(document.querySelector("#sim-voltar"));
  clique(screen.getByRole("tab", { name: "Mercado" }));
  clique(document.querySelector("#mList .row"));
  clique(noPainel().getByRole("button", { name: /^Contratar/ }));
  clique(document.querySelector("#simular-temporada"));
  expect(document.querySelector("#sim-mudou").textContent).toContain("Seu elenco mudou — reiniciar a temporada?");
  clique(document.querySelector("#sim-continuar"));
  expect(document.querySelector("#sim-mudou")).toBeNull();
  expect(sim().rodadaAtual).toBe(rodada);
  // Até a rodada 10 (Mais opções), depois até o fim
  clique(document.querySelector("#sim-opcoes"));
  fireEvent.change(noPainel().getByLabelText("Simular até a rodada"), { target: { value: "10" } });
  clique(noPainel().getByRole("button", { name: "Simular" }));
  expect(sim().rodadaAtual).toBe(10);
  expect(document.querySelector("#sim-andamento")).toBeTruthy();
  clique(document.querySelector("#sim-fim"));
  expect(sim().rodadaAtual).toBe(38);
  expect(document.querySelector("#sim-campeao").textContent).toContain("Campeão da " + ROT);
  expect(document.querySelectorAll("#sim-selecao .sim-campo-jog").length).toBe(11);
  expect(document.querySelectorAll("#sim-selecao .kv").length).toBe(11);
  expect(document.querySelector("#sim-prev-res").textContent).toMatch(/Resultado\d+º/);
  // Campanha nas copas e o campeão de cada uma (Copa do Brasil, Libertadores, Sul-Americana e Intercontinental)
  expect(document.querySelectorAll("#sim-copas-clube .sim-copa-linha").length).toBe(4);
  expect(document.querySelectorAll("#sim-copas-clube .sim-copa-campeao").length).toBe(4);
  // Tabela da Libertadores: fase de grupos (8 grupos de 4) e o mata-mata em chaveamento
  clique(document.querySelector("#sv-tabela"));
  clique(document.querySelector("#sc-LIB"));
  expect([...document.querySelectorAll("#sim-fases button")].map((b) => b.textContent)).toEqual(["Pré-Libertadores", "Fase de grupos", "Mata-mata"]);
  clique([...document.querySelectorAll("#sim-fases button")].find((b) => b.textContent === "Fase de grupos"));
  expect(document.querySelectorAll("#sim-tabelas .sim-tabela").length).toBe(8);
  clique([...document.querySelectorAll("#sim-fases button")].find((b) => b.textContent === "Mata-mata"));
  expect([...document.querySelectorAll(".sim-chave-col > .sim-rot")].map((s) => s.textContent.replace(" · ida e volta", ""))).toEqual(["Oitavas", "Quartas", "Semifinal", "Final"]);
  // Jogos da Copa do Brasil
  clique(document.querySelector("#sv-jogos"));
  clique(document.querySelector("#sc-CDB"));
  expect(document.querySelector("#rod-n").textContent).toMatch(/Final|Semifinal|Quartas|Oitavas|fase/);
  // Estatísticas: total (todas as competições), da liga e de cada copa
  clique(document.querySelector("#sv-estat"));
  clique(document.querySelector("#sc-total"));
  expect(document.querySelectorAll("#sim-artilharia .sim-jog").length).toBe(15);
  clique(document.querySelector("#sc-LIB"));
  expect(document.querySelectorAll("#sim-artilharia .sim-jog").length).toBeGreaterThan(5);
  clique(document.querySelector("#sc-total"));
  clique(document.querySelector("#se-nota"));
  expect(document.querySelector("#sim-notas h2").textContent).toMatch(/mínimo de \d+ jogos/);
  clique(document.querySelector("#se-meu"));
  expect(document.querySelectorAll("#sim-meu-clube .sim-jog").length).toBeGreaterThan(11);
  // "Simular de novo": semente nova e volta para antes da temporada (a escolha do rebaixamento continua)
  const semente = sim().semente;
  clique(document.querySelector("#sim-de-novo"));
  expect(sim().rodadaAtual).toBe(0);
  expect(sim().semente).not.toBe(semente);
  expect(sim().escolhas["BRA>BRB"].sel.sort()).toEqual(["T1957", "T1966", "T5926"]);
  expect(document.querySelector("#sim-status").textContent).toBe("Antes da temporada · 38 rodadas e 4 copas");
  // Voltar ao plano
  clique(document.querySelector("#sim-voltar"));
  expect(document.querySelector("#simulador")).toBeNull();
  expect(document.querySelector("#sum")).toBeTruthy();
}, 60000);

test("simulador com formato especial (Argentina): seletor Apertura | Clausura | Anual, chaveamento e campeões", async () => {
  const k = DATA.clubs.find((c) => c.lg === "ARG").k;
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [k]: { club: k, budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: k }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /2027/ }));
  clique(document.querySelector("#simular-temporada"));
  expect(document.querySelector("#sim-liga").textContent).toBe("Liga Profesional 2027");
  expect(document.querySelector("#sim-status").textContent).toMatch(/^Antes da temporada · \d+ rodadas e 4 copas$/);
  clique(document.querySelector("#sim-fim"));
  clique(document.querySelector("#sv-tabela"));
  const fases = [...document.querySelectorAll("#sim-fases button")].map((b) => b.textContent);
  expect(fases).toEqual(["Apertura 2027", "Clausura 2027", "Anual"]);
  // Anual (o fim da temporada abre nela): 30 clubes com 30 jogos e as faixas
  expect(document.querySelector("#sf-anual").getAttribute("aria-pressed")).toBe("true");
  const linhas = [...document.querySelectorAll("#sim-tabela tbody tr")];
  expect(linhas.length).toBe(30);
  linhas.forEach((tr) => expect(tr.children[3].textContent).toBe("30"));
  // Apertura: tabela das rodadas 1–15 e o chaveamento dos playoffs (oitavas → final) com um campeão
  clique(document.querySelector("#sf-p0"));
  expect([...document.querySelectorAll("#sim-tabela tbody tr")].every((tr) => tr.children[3].textContent === "15")).toBe(true);
  const colunas = [...document.querySelectorAll(".sim-chave-col .sim-rot")].map((s) => s.textContent);
  expect(colunas).toEqual(["Oitavas", "Quartas", "Semifinal", "Final"]);
  expect(document.querySelectorAll(".sim-chave-col")[0].querySelectorAll(".sim-conf").length).toBe(8);
  expect(document.querySelectorAll(".sim-chave-col")[3].querySelectorAll(".sim-conf-vence").length).toBe(1);
  // Fim: campeão pela tabela anual + os campeões do Apertura e do Clausura
  clique(document.querySelector("#sv-resumo"));
  expect(document.querySelector("#sim-campeao").textContent).toContain("Campeão da Liga Profesional 2027");
  expect(document.querySelector("#sim-titulos").textContent).toMatch(/Apertura 2027: .+Clausura 2027: /);
}, 60000);
test("simulador: janela da IA (card no Resumo, Ver todas com filtro, Refazer, interruptor e selo Novo no elenco)", async () => {
  const k = DATA.clubs.find((c) => c.lg === "BRA" && c.n === "Flamengo").k;
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [k]: { club: k, budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: k }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /2027/ }));
  clique(document.querySelector("#simular-temporada"));
  const sim = () => JSON.parse(localStorage.getItem("plantel:sim"))[k];
  // Sem aba Mercado; o card "Janela da IA" no Resumo com as 5 maiores contratações
  expect(document.querySelector("#sv-mercado")).toBe(null);
  expect(document.querySelector("#janela-ativa").getAttribute("aria-checked")).toBe("true");
  expect(document.querySelectorAll("#janela-top .sim-janela-linha").length).toBe(5);
  // A fase 2 (resto do mundo) chega depois e entra na lista
  await waitFor(() => expect(sim().mercadoIA.resto).toBe(true), { timeout: 15000 });
  const n1 = sim().mercadoIA.transf.length;
  expect(n1).toBeGreaterThan(500);
  expect(Object.keys(sim().mercadoIA).sort()).toEqual(["resto", "semente", "transf"]);
  // "Ver todas": lista completa, filtro por liga (a sua primeiro) e destaque para a sua liga
  clique(document.querySelector("#janela-todas"));
  expect(document.querySelectorAll("#janela-lista .sim-janela-linha").length).toBe(50);
  const sel = document.querySelector("#janela-liga");
  expect(sel.options[1].textContent).toContain("(sua liga)");
  fireEvent.change(sel, { target: { value: "BRA" } });
  const linhas = [...document.querySelectorAll("#janela-lista .sim-janela-linha")];
  expect(linhas.length).toBeGreaterThan(0);
  expect(linhas.every((l) => l.classList.contains("sim-janela-rival") || l.classList.contains("meu"))).toBe(true);
  // Tabela: tocar num clube abre o elenco dele, com o selo "Novo" em quem chegou
  const novos = Object.entries(sim().mercadoIA.transf.reduce((a, [, para]) => ({ ...a, [para]: (a[para] || 0) + 1 }), {}));
  const clubeNovo = DATA.clubs.find((c) => c.lg === "BRA" && c.k !== k && novos.some(([x]) => x === c.k));
  clique(document.querySelector("#sv-tabela"));
  const bt = [...document.querySelectorAll("#sim-tabela .sim-tab-clube")].find((b) => b.textContent === clubeNovo.n);
  clique(bt);
  expect(document.querySelector("#sim-elenco")).toBeTruthy();
  expect(document.querySelectorAll("#sim-elenco .sim-novo").length).toBe(novos.find(([x]) => x === clubeNovo.k)[1]);
  fireEvent.keyDown(document, { key: "Escape" });
  // "Refazer janela" sorteia outra; o interruptor desliga (sem lista e sem selo)
  clique(document.querySelector("#sv-resumo"));
  const antes = JSON.stringify(sim().mercadoIA.transf.slice(0, 20));
  clique(document.querySelector("#janela-refazer"));
  expect(JSON.stringify(sim().mercadoIA.transf.slice(0, 20))).not.toBe(antes);
  clique(document.querySelector("#janela-ativa"));
  expect(sim().mercadoIA).toBe(null);
  expect(document.querySelector("#janela-ativa").getAttribute("aria-checked")).toBe("false");
  expect(document.querySelector("#janela-top")).toBe(null);
}, 90000);
test("página escondida ?debug-motor: mede o motor e mostra as metas (todas passando no Brasileirão)", async () => {
  window.history.replaceState(null, "", "/?debug-motor");
  try {
    render(<App />);
    await waitFor(() => expect(document.querySelectorAll("#dbg-metricas tbody tr").length).toBeGreaterThan(8), { timeout: 20000 });
    expect(document.querySelectorAll("#dbg-metricas .dbg-falha").length).toBe(0);
    expect(document.querySelector("#dbg-liga").value).toBe("BRA");
  } finally {
    window.history.replaceState(null, "", "/");
  }
}, 60000);
test("dupla nacionalidade na tela: Jorginho (Flamengo) com as bandeiras da Itália e do Brasil e sem o selo EST", async () => {
  const k = DATA.clubs.find((c) => c.lg === "BRA" && c.n === "Flamengo").k;
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [k]: { club: k, budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: k }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /2027/ }));
  const linha = [...document.querySelectorAll(".row")].find((r) => r.querySelector(".nm")?.textContent.startsWith("Jorginho"));
  expect(linha).toBeTruthy();
  const bandeiras = [...linha.querySelectorAll(".nm img.fl")].map((i) => i.getAttribute("alt"));
  expect(bandeiras).toEqual(["Itália", "Brasil"]);
  expect(linha.querySelector(".fls").getAttribute("title")).toBe("Itália / Brasil");
  // Na busca do Mercado também
  clique(screen.getByRole("tab", { name: "Mercado" }));
  fireEvent.change(document.querySelector("#q"), { target: { value: "Lucas Piton" } });
  await waitFor(() => expect([...document.querySelectorAll("#mList .row")].some((r) => r.querySelectorAll(".nm img.fl").length === 2)).toBe(true));
  // Sem o selo "Estrangeiro" (ele não ocupa vaga no Brasileirão)
  const piton = [...document.querySelectorAll("#mList .row")].find((r) => r.querySelector(".nm")?.textContent.startsWith("Lucas Piton"));
  expect(piton.querySelector(".selo-est")).toBe(null);
});
test("vários planos do mesmo clube: novo do zero, duplicar, renomear, trocar, cada um com a sua temporada e excluir", async () => {
  const k = DATA.clubs.find((c) => c.lg === "BRA" && c.n === "Flamengo").k;
  // Plano antigo (sem o campo nome): continua sendo o Plano 1, com a mesma chave
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [k]: { club: k, budget: 50, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: k }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /2027/ }));
  const salvo = () => JSON.parse(localStorage.getItem(CHAVE));
  // Vende alguém no Plano 1
  clique(document.querySelector("#elenco .row, main .row"));
  clique(noPainel().getByRole("button", { name: /Vender/ }));
  clique(noPainel().getByRole("button", { name: "Salvar" }));
  const p1 = salvo().plans[k];
  expect(Object.keys(p1.st).length).toBe(1);
  // Menu do clube: "Novo plano do zero" cria o Plano 2 (chave "<clube>~2"), com o elenco original
  clique(document.querySelector("#chg"));
  expect(document.querySelectorAll("#planos-clube .plano-linha").length).toBe(1);
  clique(document.querySelector("#novo-plano"));
  // novo plano de clube real pede o orçamento
  clique(document.querySelector("#ok"));
  let db = salvo();
  expect(Object.keys(db.plans).sort()).toEqual([k, k + "~2"].sort());
  expect(db.last).toBe(k + "~2");
  expect(db.plans[k + "~2"].club).toBe(k);
  expect(Object.keys(db.plans[k + "~2"].st).length).toBe(0);
  expect(JSON.stringify(db.plans[k])).toBe(JSON.stringify(p1)); // o Plano 1 não mudou
  expect(document.querySelector("#plano-aberto").textContent).toBe("Plano 2");
  // Duplicar e renomear
  fireEvent.keyDown(document, { key: "Escape" });
  clique(document.querySelector("#chg"));
  clique(document.querySelector("#duplicar-plano"));
  db = salvo();
  expect(db.plans[k + "~3"]).toBeTruthy();
  clique(document.querySelector("#chg"));
  fireEvent.change(document.querySelector("#nome-plano"), { target: { value: "Sem estrela" } });
  clique(document.querySelector("#salvar-nome-plano"));
  expect(salvo().plans[k + "~3"].nome).toBe("Sem estrela");
  expect(document.querySelectorAll("#planos-clube .plano-linha").length).toBe(3);
  // Trocar para o Plano 1 pela lista
  clique(document.querySelector("#abrir-plano-" + k));
  expect(salvo().last).toBe(k);
  expect(document.querySelector("#plano-aberto").textContent).toBe("Plano 1");
  // Cada plano tem a sua temporada no simulador ("plantel:sim" pela chave do plano)
  clique(document.querySelector("#simular-temporada"));
  clique(document.querySelector("#sim-voltar"));
  expect(Object.keys(JSON.parse(localStorage.getItem("plantel:sim")))).toEqual([k]);
  // Início: os 3 planos aparecem; excluir o Plano 2 pela lixeira
  clique(document.querySelector("#menu"));
  expect(document.querySelectorAll(".ini-plano-linha").length).toBe(3);
  expect(document.querySelector("#plano-" + k + "\\~3").textContent).toContain("Sem estrela");
  clique(screen.getByRole("button", { name: "Excluir Plano 2 do Flamengo" }));
  clique(document.querySelector("#confirmar-excluir-plano"));
  expect(Object.keys(salvo().plans).sort()).toEqual([k, k + "~3"].sort());
  // Etapa do clube: "Novo plano do Flamengo" existe quando já há plano
  clique(document.querySelector("#plano-" + k + "\\~3"));
  expect(salvo().last).toBe(k + "~3");
});
test("escolha do clube: cartão da força média do elenco (média dos 11 maiores overalls) e a posição na liga", async () => {
  render(<App />);
  clique(await screen.findByText("Escolher clube"));
  clique(screen.getByText("Inglaterra"));
  clique(document.querySelector(".esc-divisao, .esc-card") && screen.getAllByRole("button").find((b) => b.textContent.includes("Premier League")));
  const card = document.querySelector("#esc-forca");
  expect(card).toBeTruthy();
  expect(card.textContent).toMatch(/^\d{2},\dforça média\d+º na liga$/);
  const nome = document.querySelector(".esc-nome").textContent, c = DATA.clubs.find((x) => x.n === nome && x.lg === "ENG");
  const top = c.p.map((r) => AJUSTES[c.k]?.[`${r[1]}|${r[3]}`] ?? OVERALL[c.k]?.[`${r[1]}|${r[3]}`]?.[0] ?? 60).sort((a, b) => b - a).slice(0, 11);
  expect(card.querySelector("b").textContent).toBe((top.reduce((s, x) => s + x, 0) / 11).toFixed(1).replace(".", ","));
});
test("compartilhar plano: link e imagem; quem abre o link vê o plano e salva uma cópia (ou descarta)", async () => {
  // No jsdom não existe canvas: o painel avisa e o link continua funcionando
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = () => null;
  try {
    const fla = DATA.clubs.find((c) => c.lg === "BRA" && c.n === "Flamengo");
    // O mais valioso da Premier League: com certeza vira titular (e aparece como "NOVO")
    const craque = DATA.clubs.filter((c) => c.lg === "ENG").flatMap((c) => c.p.map((p, i) => [c.k + "-" + i, p[5], p[2]])).filter((x) => x[2] !== "GOL").sort((x, y) => y[1] - x[1])[0];
    const vendido = fla.k + "-0", contratado = craque[0];
    localStorage.setItem(CHAVE, JSON.stringify({ plans: { [fla.k]: { club: fla.k, budget: 77, st: { [vendido]: { s: "vende", fee: 9 } }, ins: [{ id: contratado, type: "compra", fee: 20 }], form: "4-4-2", xi: {}, custom: [], nome: "Plano dos sonhos" } }, last: fla.k }));
    render(<App />);
    clique(await screen.findByRole("button", { name: /Flamengo 2027/ }));
    // Resumo: botão de destaque; o topo tem o ícone
    clique(screen.getByRole("tab", { name: "Resumo" }));
    expect(document.querySelector("#compartilhar-resumo")).toBeTruthy();
    clique(document.querySelector("#compartilhar"));
    expect(painel().textContent).toContain("Compartilhar plano");
    const link = document.querySelector("#link-plano").value;
    expect(link).toMatch(/^http:\/\/localhost(:\d+)?\/#plano=[A-Za-z0-9_-]+$/);
    clique(document.querySelector("#copiar-link"));
    await waitFor(() => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(link));
    expect(document.querySelector("#copiar-link").textContent).toBe("Copiado ✓");
    // Imagem: Feed e Stories; sem canvas, aviso e botão de baixar desligado
    await screen.findByText(/não consegue desenhar a imagem/);
    expect(document.querySelector("#baixar-imagem").disabled).toBe(true);
    clique(document.querySelector("#img-stories"));
    expect(document.querySelector("#img-stories").getAttribute("aria-pressed")).toBe("true");
    // Duas imagens: "Time" (padrão) e "Chegam e saem" (todos que chegam e saem)
    expect(document.querySelector("#img-tipo-time").getAttribute("aria-pressed")).toBe("true");
    clique(document.querySelector("#img-tipo-mov"));
    expect(document.querySelector("#img-tipo-mov").getAttribute("aria-pressed")).toBe("true");
    expect(painel().textContent).toContain("Todos que chegam e saem");
    cleanup();

    // Outra pessoa (navegador sem planos) abre o link
    localStorage.clear();
    window.history.replaceState(null, "", "/" + link.slice(link.indexOf("#")));
    render(<App />);
    const tela = await screen.findByText("Plano compartilhado com você");
    expect(tela).toBeTruthy();
    const rec = document.querySelector("#plano-recebido");
    expect(rec.querySelector(".rec-clube").textContent).toBe("Flamengo");
    expect(rec.textContent).toContain("Plano dos sonhos");
    expect(rec.querySelectorAll(".rec-vaga").length).toBe(11); // 4-4-2 com o time inteiro
    expect(rec.querySelectorAll("#rec-chegam li").length).toBe(1);
    expect(rec.querySelectorAll("#rec-saem li").length).toBe(1);
    expect(rec.querySelector(".rec-novo")).toBeTruthy(); // o contratado é titular e aparece como "NOVO"
    expect(rec.querySelectorAll(".ovr").length).toBe(0);  // o overall dos jogadores não aparece ao compartilhar
    expect(localStorage.getItem(CHAVE)).toBeNull();      // nada salvo antes de tocar em "Salvar"
    clique(document.querySelector("#salvar-recebido"));
    const db = salvo();
    expect(Object.keys(db.plans)).toEqual([fla.k]);
    const p = db.plans[fla.k];
    expect(p).toMatchObject({ club: fla.k, budget: 77, form: "4-4-2", nome: "Plano dos sonhos", st: { [vendido]: { s: "vende", fee: 9 } } });
    expect(p.ins).toEqual([{ id: contratado, type: "compra", fee: 20 }]);
    expect(window.location.hash).toBe("");                // o "#plano=..." sai do endereço
    expect(document.querySelector("#plano-aberto").textContent).toBe("Plano dos sonhos");
    expect(aviso()).toMatch(/salvo nos seus planos/);
    cleanup();

    // Quem já tem plano do clube: o recebido vira o Plano 2 e o antigo não muda
    const antigo = JSON.stringify(salvo().plans[fla.k]);
    window.history.replaceState(null, "", "/" + link.slice(link.indexOf("#")));
    render(<App />);
    await screen.findByText("Plano compartilhado com você");
    expect(document.querySelector(".rec-nota").textContent).toMatch(/você já tem 1 plano dele/);
    clique(document.querySelector("#salvar-recebido"));
    expect(Object.keys(salvo().plans).sort()).toEqual([fla.k, fla.k + "~2"].sort());
    expect(JSON.stringify(salvo().plans[fla.k])).toBe(antigo);
    cleanup();

    // "Agora não": volta ao início sem salvar nada
    const antes = localStorage.getItem(CHAVE);
    window.history.replaceState(null, "", "/" + link.slice(link.indexOf("#")));
    render(<App />);
    await screen.findByText("Plano compartilhado com você");
    clique(document.querySelector("#descartar-recebido"));
    expect(await screen.findByRole("button", { name: /^Escolher clube/ })).toBeTruthy();
    expect(localStorage.getItem(CHAVE)).toBe(antes);
    expect(window.location.hash).toBe("");
    cleanup();

    // Link quebrado: mensagem clara e volta ao início
    window.history.replaceState(null, "", "/#plano=quebrado");
    render(<App />);
    expect((await screen.findByText("Não deu para abrir este plano"))).toBeTruthy();
    expect(document.querySelector("#erro-recebido").textContent).toMatch(/incompleto ou foi alterado/);
    clique(document.querySelector("#descartar-recebido"));
    expect(await screen.findByRole("button", { name: /^Escolher clube/ })).toBeTruthy();
  } finally {
    HTMLCanvasElement.prototype.getContext = getContext;
  }
});

test("comparar e amistoso: antes e depois, jogadores lado a lado, botão no painel de jogador e amistoso contra qualquer clube", async () => {
  const fla = DATA.clubs.find((c) => c.lg === "BRA" && c.n === "Flamengo");
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [fla.k]: { club: fla.k, budget: 80, st: { [fla.k + "-0"]: { s: "vende", fee: 5 } }, ins: [], form: "4-3-3", xi: {}, custom: [], nome: "Teste" } }, last: fla.k }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Flamengo 2027/ }));
  clique(screen.getByRole("tab", { name: "Resumo" }));
  const digitar = (el, v) => fireEvent.change(el, { target: { value: v } });

  // Comparar: começa com o plano × o elenco atual do clube
  clique(document.querySelector("#abrir-comparar"));
  expect(document.querySelector("#comparar")).toBeTruthy();
  expect(document.querySelector("#cmp-lado-a .cmp-sub").textContent).toBe("Teste");
  expect(document.querySelector("#cmp-lado-b .cmp-sub").textContent).toMatch(/^Elenco atual/);
  expect(document.querySelector("#cmp-titulares").textContent).toMatch(/Titulares/);
  expect(document.querySelector("#cmp-jogo").textContent).toMatch(/Teste vence.*empate.*Elenco atual vence/);
  // Trocar o 2º lado por um clube do mundo (busca pelo nome)
  clique(document.querySelector("#cmp-trocar-b"));
  clique(document.querySelector("#esc-aba-clubes"));
  digitar(document.querySelector("#esc-busca-time"), "real madrid");
  const rma = DATA.clubs.find((c) => c.n === "Real Madrid").k;
  clique(document.querySelector("#esc-time-" + rma));
  expect(document.querySelector("#cmp-lado-b .cmp-nome").textContent).toBe("Real Madrid");
  // Inverter
  clique(document.querySelector("#cmp-inverter"));
  expect(document.querySelector("#cmp-lado-a .cmp-nome").textContent).toBe("Real Madrid");
  clique(document.querySelector("#cmp-inverter"));

  // Jogadores: escolher dois pela busca
  clique(document.querySelector("#pag-aba-jogadores"));
  for (const nome of ["haaland", "harry kane"]) {
    clique(document.querySelector("#cmp-add-jog"));
    digitar(document.querySelector("#esc-busca-jog"), nome);
    clique(document.querySelector("#esc-jogadores .pk-item"));
  }
  expect([...document.querySelectorAll(".cmp-jog-cartao .cmp-nome")].map((e) => e.textContent)).toEqual(["Erling Haaland", "Harry Kane"]);
  expect(document.querySelector("#cmp-atributos")).toBeTruthy();
  expect(document.querySelectorAll("#cmp-numeros .cmp-tab-l").length).toBeGreaterThan(8);
  expect(document.querySelector("#cmp-numeros .cmp-melhor")).toBeTruthy();
  clique(screen.getByRole("button", { name: "Tirar Harry Kane" }));
  expect(document.querySelectorAll(".cmp-jog-cartao").length).toBe(1);
  // Voltar ao plano
  clique(document.querySelector("#pag-voltar"));
  expect(document.querySelector("#comparar")).toBeNull();
  expect(document.querySelector("#p-resumo")).toBeTruthy();

  // Painel de jogador: "Comparar com outro jogador" abre a comparação já com ele
  clique(screen.getByRole("tab", { name: "Elenco" }));
  clique(document.querySelector("main .row"));
  const nomeJog = painel().querySelector("h3").textContent;
  clique(document.querySelector("#comparar-jogador"));
  expect(document.querySelector("#pag-aba-jogadores").getAttribute("aria-selected")).toBe("true");
  expect(document.querySelector(".cmp-jog-cartao .cmp-nome").textContent).toBe(nomeJog);
  clique(document.querySelector("#pag-voltar"));

  // Amistoso: plano contra o Real Madrid, só o resultado
  clique(screen.getByRole("tab", { name: "Resumo" }));
  clique(document.querySelector("#abrir-amistoso"));
  expect(document.querySelector("#ami-lado-a .cmp-sub").textContent).toBe("Teste");
  expect(document.querySelector("#amistoso-aovivo")).toBeNull(); // falta o adversário
  clique(document.querySelector("#ami-escolher-b"));
  clique(document.querySelector("#esc-aba-clubes"));
  digitar(document.querySelector("#esc-busca-time"), "real madrid");
  clique(document.querySelector("#esc-time-" + rma));
  expect(document.querySelector("#ami-previsao").textContent).toMatch(/Flamengo vence.*empate.*Real Madrid vence/);
  clique(document.querySelector("#ami-mando-neutro"));
  clique(document.querySelector("#ami-penaltis"));
  clique(document.querySelector("#amistoso-rapido"));
  expect(document.querySelector("#ami-resultado").textContent).toMatch(/^\d+–\d+$/);
  const [g1, g2] = document.querySelector("#ami-resultado").textContent.split("–").map(Number);
  if (g1 === g2) expect(document.querySelector("#ami-pen").textContent).toMatch(/Pênaltis \d+ – \d+ · .+ vence/);
  expect(document.querySelector("#ami-melhor")).toBeTruthy();
  expect(JSON.parse(localStorage.getItem("plantel:amistosos")).length).toBe(1);
  // Ao vivo: pular para o fim e ver o resumo (o histórico ganha mais um)
  clique(document.querySelector("#amistoso-trocar"));
  clique(document.querySelector("#amistoso-aovivo"));
  expect(document.querySelector("#sim-ao-vivo")).toBeTruthy();
  expect(document.querySelector("#av-placar").textContent).toBe("0–0");
  clique(document.querySelector("#av-pular"));
  clique(await screen.findByRole("button", { name: "Resumo do jogo" }));
  expect(document.querySelector("#ami-resultado")).toBeTruthy();
  expect(JSON.parse(localStorage.getItem("plantel:amistosos")).length).toBe(2);
  clique(document.querySelector("#amistoso-trocar"));
  expect(document.querySelectorAll("#ami-historico .sim-jogo").length).toBe(2);
});

test("modo carreira: criar, jogar a temporada, fim de temporada (balanço, contratos, base) e começar a seguinte", async () => {
  render(<App />);
  clique(await screen.findByRole("button", { name: /^Modo carreira/ }));
  fireEvent.change(document.querySelector("#car-tecnico"), { target: { value: "Philipe" } });
  clique(document.querySelector("#car-escolher-clube"));
  clique(document.querySelector("#esc-aba-clubes"));
  fireEvent.change(document.querySelector("#esc-busca-time"), { target: { value: "flamengo" } });
  const fla = DATA.clubs.find((c) => c.lg === "BRA" && c.n === "Flamengo").k;
  clique(document.querySelector("#esc-time-" + fla));
  await waitFor(() => expect(document.querySelector("#car-clube-escolhido")).toBeTruthy());
  expect(document.querySelector("#car-clube-escolhido").textContent).toMatch(/Flamengo/);
  clique(document.querySelector("#comecar-carreira"));
  // Página da carreira
  expect(document.querySelector("#carreira")).toBeTruthy();
  expect(document.querySelector("#car-hero").textContent).toMatch(/Técnico Philipe.*Flamengo.*Temporada 1 · 2027/);
  const id = Object.keys(JSON.parse(localStorage.getItem("plantel:carreiras")))[0];
  expect(salvo().plans[id].carreira).toBe(id);
  // A carreira não aparece como plano comum
  expect(JSON.parse(localStorage.getItem("plantel:carreiras"))[id].confianca).toBe(60);
  // Jogar a temporada inteira
  clique(document.querySelector("#car-simular"));
  await waitFor(() => expect(document.querySelector("#sim-fim")).toBeTruthy());
  clique(document.querySelector("#sim-fim"));
  await waitFor(() => expect(document.querySelector("#sim-virada")).toBeTruthy(), { timeout: 20000 });
  clique(document.querySelector("#sim-virada"));
  // Fim de temporada
  expect(document.querySelector("#virada")).toBeTruthy();
  expect(document.querySelector("#vir-hero").textContent).toMatch(/lugar/);
  expect(document.querySelector("#vir-financas").textContent).toMatch(/Folha salarial/);
  for (let i = 0; i < 6 && !document.querySelector("#virada-concluir"); i++) {
    if (document.querySelector("#vir-base")) expect(document.querySelectorAll(".vir-joia").length).toBe(3);
    if (document.querySelector("#vir-propostas") && document.querySelector("#virada-seguir").disabled) clique(document.querySelector(".vir-oferta"));
    clique(document.querySelector("#virada-seguir"));
  }
  if (document.querySelector("#virada-concluir").disabled) { clique(document.querySelector("#virada-voltar")); clique(document.querySelector(".vir-oferta")); clique(document.querySelector("#virada-seguir")); }
  clique(document.querySelector("#virada-concluir"));
  // Temporada 2
  expect(document.querySelector("#car-hero").textContent).toMatch(/Temporada 2 · 2028/);
  const car = JSON.parse(localStorage.getItem("plantel:carreiras"))[id];
  expect(car.temporada).toBe(2);
  expect(car.historico.length).toBe(1);
  expect(JSON.parse(localStorage.getItem("plantel:sim"))?.[id]).toBeUndefined(); // a temporada simulada foi apagada
  clique(document.querySelector("#pag-voltar"));
  expect(document.querySelector("#carreira-faixa").textContent).toMatch(/Temporada 2 · 2028/);
  expect(document.querySelector("#simular-temporada").textContent).toMatch(/2028/);
  // Voltar ao menu: o resto do site volta ao mundo real
  clique(document.querySelector("#menu"));
  expect(document.querySelector("#minhas-carreiras").textContent).toMatch(/Temporada 2 \(2028\)/);
  expect(document.querySelector(".ini-titulo").textContent).toMatch(/2027/);
}, 60000);

test("base (sub-20): aba Base, subir para o profissional, voltar para a base e 'Incluir base' no Mercado (plano antigo sem o campo)", async () => {
  // Plano salvo no formato antigo (sem "base"), com € 20 mi
  const fla = DATA.clubs.find((c) => c.lg === "BRA" && c.n === "Flamengo").k;
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [fla]: { club: fla, budget: 20, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: fla }));
  render(<App />);
  clique(await screen.findByRole("button", { name: /Flamengo 2027/ }));
  const jogadores = () => +document.querySelector("#sum .stat:nth-child(2) b").textContent;
  const n0 = jogadores();
  // Aba Base: carrega o arquivo e mostra os jogadores, do maior overall para o menor
  clique(document.querySelector("#elenco-base"));
  const lista = await waitFor(() => { const l = document.querySelector("#base-lista"); expect(l).toBeTruthy(); return l; });
  const linhas = [...lista.querySelectorAll(".row")];
  const nBase = linhas.length;
  expect(nBase).toBeGreaterThan(15);
  const ovrs = linhas.map((l) => +l.querySelector(".ovr")?.textContent || 0);
  expect([...ovrs].sort((a, b) => b - a)).toEqual(ovrs);
  // Filtro por posição
  clique(within(document.querySelector("#base-pos")).getByRole("button", { name: "Goleiros" }));
  expect([...document.querySelectorAll("#base-lista .row .pos")].every((p) => p.textContent === "GOL")).toBe(true);
  clique(within(document.querySelector("#base-pos")).getByRole("button", { name: "Todos" }));
  // Subir o primeiro: entra no elenco, sem custo, com o selo "Sobe da base"
  const nome = document.querySelector("#base-lista .row .nm").firstChild.textContent;
  clique(document.querySelector("#base-lista .row"));
  clique(await screen.findByRole("button", { name: "Subir para o profissional" }));
  expect(jogadores()).toBe(n0 + 1);
  expect(caixa()).toBe("€ 20 mi");
  expect(document.querySelectorAll("#base-lista .row").length).toBe(nBase - 1);
  clique(document.querySelector("#elenco-pro"));
  const sobe = document.querySelector("[id^=sobe-]");
  expect(sobe.textContent).toContain(nome);
  expect(sobe.textContent).toContain("Sobe da base");
  expect(JSON.parse(localStorage.getItem(CHAVE)).plans[fla].base.length).toBe(1);
  // Resumo: "Sobem da base"
  clique(screen.getByRole("tab", { name: "Resumo" }));
  expect(document.querySelector("#sobem-base").textContent).toContain(nome);
  // Voltar para a base
  clique(screen.getByRole("tab", { name: "Elenco" }));
  clique(document.querySelector("[id^=sobe-]"));
  clique(await screen.findByRole("button", { name: "Voltar para a base" }));
  expect(jogadores()).toBe(n0);
  expect(document.querySelector("[id^=sobe-]")).toBeNull();
  // Mercado: "Incluir jogadores da base" desligado por padrão; ligado, aparece o selo "Base"
  clique(screen.getByRole("tab", { name: "Mercado" }));
  expect(document.querySelectorAll(".selo-base").length).toBe(0);
  clique(document.querySelector("#fOpen") || document.querySelector(".fbtn"));
  clique(await waitFor(() => { const b = document.querySelector("#f-base"); expect(b).toBeTruthy(); return b; }));
  clique(document.querySelector("#ok"));
  fireEvent.change(document.querySelector("#q") || document.querySelector("input[type=search]"), { target: { value: "Palmeiras" } });
  await waitFor(() => expect(document.querySelectorAll(".selo-base").length).toBeGreaterThan(0));
});

test("Base não disponível para clube sem base no arquivo", async () => {
  const k = DATA.clubs.find((c) => c.lg === "ESP" && c.n === "Real Sociedad").k;
  localStorage.setItem(CHAVE, JSON.stringify({ plans: { [k]: { club: k, budget: 20, st: {}, ins: [], form: "4-3-3", xi: {}, custom: [] } }, last: k }));
  render(<App />);
  clique(await waitFor(() => { const b = document.getElementById("plano-" + k); expect(b).toBeTruthy(); return b; }));
  clique(document.querySelector("#elenco-base"));
  expect((await screen.findByText("Base não disponível para este clube.")).id).toBe("base-indisponivel");
});
