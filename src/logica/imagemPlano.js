// Imagem do plano para redes sociais (PNG), desenhada num <canvas>, sem bibliotecas.
//
//   desenharPlano(dados, formato) → Promise<canvas | null>   (null = o navegador não desenha em canvas)
//   paraBlob(canvas) → Promise<Blob>
//
// "dados" vem de dadosDoCartao() (compartilhar.js). Formatos: "feed" (1080×1350, 4:5) e "stories" (1080×1920, 9:16).
// Duas imagens: "Time" (desenharPlano) e "Chegam e saem" (desenharMovimentos, com TODOS que chegam e saem).
// Peças da imagem "Time", de cima para baixo: cabeçalho (escudo, temporada, clube, nome do plano), campinho com os 11 (foto, nome e o
// selo "NOVO" em quem chegou; o overall dos jogadores não aparece), quatro números (força, caixa, chegam/saem, idade) e as listas de quem chega e
// quem sai. No rodapé, a marca do Plantel e o endereço do site.
// As fotos e escudos são os mesmos arquivos do site (mesmo endereço), então o canvas pode virar PNG.
import { SETOR } from "./constantes.js";
import { dinheiro } from "./dinheiro.js";
import { corDeFundo, iniciais, lum, short } from "./formato.js";
import { ESCUDO } from "../componentes/Imagens.jsx";

export const FORMATOS = {
  feed: { w: 1080, h: 1350, nome: "Feed", sub: "4:5" },
  stories: { w: 1080, h: 1920, nome: "Stories", sub: "9:16" },
};

// Posições de cada parte em cada formato (em pixels)
const LAYOUT = {
  // Stories: o Instagram cobre ~250 px em cima e ~250 px embaixo; o principal fica no meio
  feed: { pad: 60, topo: 56, campo: [236, 634], r: 44, nums: 894, numsH: 116, listas: 1058, linhas: 3, rodape: 1314 },
  stories: { pad: 60, topo: 200, campo: [390, 860], r: 52, nums: 1282, numsH: 132, listas: 1468, linhas: 4, rodape: 1800 },
};

const COR_SETOR = { gol: "#f2b544", def: "#4f9dff", mei: "#3ecf8e", ata: "#ff6b6b" };
const corSetor = (pos) => COR_SETOR[SETOR[pos] || "mei"];
const VERDE = "#3ecf8e", VERMELHO = "#ff6b6b";
const FONTE = "Inter, 'Segoe UI', system-ui, -apple-system, sans-serif";
const fonte = (peso, tam) => `${peso} ${tam}px ${FONTE}`;
const virgula = (x, casas = 1) => x.toFixed(casas).replace(".", ",");

// ---------- carregar imagens e fontes ----------
function carregar(src, ms = 6000) {
  return new Promise((ok) => {
    const img = new Image();
    const fim = (x) => { clearTimeout(t); ok(x); };
    const t = setTimeout(() => fim(null), ms);
    img.onload = () => fim(img);
    img.onerror = () => fim(null);
    img.decoding = "async";
    img.src = new URL(src, document.baseURI).href;
  });
}
async function esperarFontes() {
  if (!document.fonts?.load) return;
  const t = new Promise((ok) => setTimeout(ok, 2500));
  await Promise.race([t, Promise.all([500, 600, 700, 800].map((p) => document.fonts.load(fonte(p, 40)).catch(() => null)))]);
}

// ---------- ajudantes de desenho ----------
function caixaArredondada(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
// Corta o texto com "…" para caber na largura
function caber(ctx, t, larg) {
  if (ctx.measureText(t).width <= larg) return t;
  while (t.length > 1 && ctx.measureText(t + "…").width > larg) t = t.slice(0, -1);
  return t.trimEnd() + "…";
}
function texto(ctx, t, x, y, { peso = 600, tam = 24, cor = "#fff", alinhar = "left", larg = 0, espaco = 0 } = {}) {
  ctx.font = fonte(peso, tam);
  ctx.fillStyle = cor;
  ctx.textAlign = alinhar;
  ctx.textBaseline = "alphabetic";
  if ("letterSpacing" in ctx) ctx.letterSpacing = espaco + "px";
  ctx.fillText(larg ? caber(ctx, t, larg) : t, x, y);
  if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
}
const rgba = (hex, a) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// Foto redonda (fundo branco, como no site); sem foto, as iniciais sobre a cor do setor
function foto(ctx, img, p, x, y, r, anel) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fillStyle = img ? "#fff" : rgba(anel, 0.28);
  ctx.fill();
  ctx.clip();
  if (img) ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
  else {
    ctx.font = fonte(800, Math.round(r * 0.72));
    ctx.fillStyle = "#fff";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(iniciais(p?.n || "?"), x, y + 1);
  }
  ctx.restore();
  if (anel) {
    ctx.beginPath();
    ctx.arc(x, y, r + Math.max(3, r * 0.08), 0, Math.PI * 2);
    ctx.lineWidth = Math.max(4, r * 0.11);
    ctx.strokeStyle = anel;
    ctx.stroke();
  }
}
function pilula(ctx, t, x, y, { tam = 16, fundo = VERDE, tinta = "#06291a", peso = 800 } = {}) {
  ctx.font = fonte(peso, tam);
  const w = ctx.measureText(t).width + tam * 1.1, h = tam * 1.6;
  caixaArredondada(ctx, x - w / 2, y - h / 2, w, h, h / 2);
  ctx.fillStyle = fundo;
  ctx.fill();
  ctx.fillStyle = tinta;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(t, x, y + 1);
}

// Escudo de time criado do zero (o mesmo desenho do EscudoCriado, em canvas)
function escudoCriado(ctx, c, x, y, tam) {
  const s = tam / 120, p = new Path2D(ESCUDO);
  ctx.save();
  ctx.translate(x - 50 * s, y - 60 * s);
  ctx.scale(s, s);
  const tinta = (cor) => (lum(cor || "#000") > 0.6 ? "#151619" : "#fff");
  let corTexto = c.c, ySigla = 70;
  if (c.modelo === "redondo") {
    ctx.beginPath(); ctx.arc(50, 60, 46, 0, Math.PI * 2); ctx.fillStyle = c.c2; ctx.fill();
    ctx.beginPath(); ctx.arc(50, 60, 37, 0, Math.PI * 2); ctx.fillStyle = c.c; ctx.fill();
  } else if (c.modelo === "faixa") {
    ctx.save(); ctx.clip(p);
    ctx.fillStyle = c.c; ctx.fillRect(0, 0, 100, 120);
    ctx.fillStyle = c.c2; ctx.fillRect(0, 44, 100, 36);
    ctx.restore();
    ctx.lineWidth = 4; ctx.strokeStyle = c.c2; ctx.stroke(p);
    corTexto = c.c2; ySigla = 71;
  } else {
    ctx.fillStyle = c.c; ctx.fill(p);
    ctx.lineWidth = 7; ctx.lineJoin = "round"; ctx.strokeStyle = c.c2; ctx.stroke(p);
    ySigla = 68;
  }
  ctx.font = fonte(800, (c.sigla || "").length > 2 ? 27 : 32);
  ctx.fillStyle = tinta(corTexto);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(c.sigla || "", 50, ySigla);
  ctx.restore();
}

// Linhas de campo (borda, meio, círculo central e as duas áreas)
function linhasDeCampo(ctx, x, y, w, h, alfa, larg = 3) {
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${alfa})`;
  ctx.lineWidth = larg;
  caixaArredondada(ctx, x, y, w, h, 18);
  ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y + h / 2); ctx.lineTo(x + w, y + h / 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(x + w / 2, y + h / 2, Math.min(w, h) * 0.13, 0, Math.PI * 2); ctx.stroke();
  const aw = w * 0.46, ah = h * 0.14, gw = w * 0.22, gh = h * 0.055;
  ctx.strokeRect(x + (w - aw) / 2, y, aw, ah);
  ctx.strokeRect(x + (w - aw) / 2, y + h - ah, aw, ah);
  ctx.strokeRect(x + (w - gw) / 2, y, gw, gh);
  ctx.strokeRect(x + (w - gw) / 2, y + h - gh, gw, gh);
  ctx.restore();
}

// Texto curto do que aconteceu com quem chega / sai
function rotulo(m) {
  if (m.tipo === "emprestimo") return "empréstimo";
  if (m.tipo === "livre") return "livre";
  if (m.tipo === "volta") return "volta";
  if (m.tipo === "base") return "da base";
  if (m.tipo === "empresta") return "emprestado";
  if (m.tipo === "libera") return "liberado";
  if (m.tipo === "devolve") return "devolvido";
  return m.fee ? dinheiro(+m.fee) : m.tipo === "compra" ? "grátis" : "—";
}

// ---------- peças comuns às duas imagens ----------
// Canvas do tamanho do formato (null = o navegador não desenha em canvas)
function novaTela(F) {
  const tela = document.createElement("canvas");
  tela.width = F.w;
  tela.height = F.h;
  let ctx = null;
  try { ctx = tela.getContext("2d"); } catch (e) { ctx = null; }
  return ctx ? { tela, ctx } : null;
}
const carregarEscudo = (clube) => (clube.criado || !clube.hd ? null : carregar(`img/teams/${clube.hd}.webp`));
const carregarFotos = (lista) => Promise.all(lista.map((p) => (p?.hd ? carregar(`img/players/${p.hd}.webp`) : p?.fotoBase ? carregar(`fotos-base/${p.fotoBase}.webp`) : null)));

// Fundo: a cor do clube (escura o bastante para o texto branco), escurecendo para baixo, com brilho da 2ª cor
// e o escudo grande como marca-d'água no canto. Devolve a cor de base (usada no rodapé).
function pintarFundo(ctx, clube, escudo, W, H) {
  const base = corDeFundo(clube);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const brilho = ctx.createRadialGradient(W * 0.85, 0, 0, W * 0.85, 0, W * 0.95);
  const c2 = clube.c2 && clube.c2 !== base ? clube.c2 : "#ffffff";
  brilho.addColorStop(0, rgba(/^#[0-9a-f]{6}$/i.test(c2) ? c2 : "#ffffff", 0.22));
  brilho.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = brilho;
  ctx.fillRect(0, 0, W, H);
  const sombra = ctx.createLinearGradient(0, 0, 0, H);
  sombra.addColorStop(0, "rgba(0,0,0,0)");
  sombra.addColorStop(1, "rgba(0,0,0,.5)");
  ctx.fillStyle = sombra;
  ctx.fillRect(0, 0, W, H);
  if (escudo) {
    ctx.save();
    ctx.globalAlpha = 0.07;
    const z = W * 0.62;
    ctx.drawImage(escudo, W - z * 0.72, -z * 0.18, z, z);
    ctx.restore();
  }
  return base;
}

// Cabeçalho: escudo num círculo branco, "PLANO 2027 · LIGA", nome do clube e uma linha embaixo
function pintarCabecalho(ctx, dados, escudo, Lo, W, linha) {
  const { clube } = dados, pad = Lo.pad;
  const rE = 72, cxE = pad + rE, cyE = Lo.topo + rE;
  ctx.beginPath();
  ctx.arc(cxE, cyE, rE, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.lineWidth = 8;
  ctx.strokeStyle = "rgba(255,255,255,.3)";
  ctx.stroke();
  if (clube.criado) escudoCriado(ctx, clube, cxE, cyE + 2, rE * 1.25);
  else if (escudo) ctx.drawImage(escudo, cxE - rE * 0.66, cyE - rE * 0.66, rE * 1.32, rE * 1.32);
  else texto(ctx, (clube.n || "?").slice(0, 3).toUpperCase(), cxE, cyE + 12, { peso: 800, tam: 36, cor: "#151619", alinhar: "center" });
  const xt = cxE + rE + 30, lt = W - xt - pad;
  texto(ctx, `PLANO ${dados.temporada} · ${dados.liga.n.toUpperCase()}`, xt, Lo.topo + 42, { peso: 700, tam: 24, cor: "rgba(255,255,255,.72)", larg: lt, espaco: 2 });
  texto(ctx, clube.n, xt, Lo.topo + 104, { peso: 800, tam: clube.n.length > 18 ? 50 : 60, larg: lt });
  texto(ctx, linha, xt, Lo.topo + 146, { peso: 500, tam: 28, cor: "rgba(255,255,255,.82)", larg: lt });
}

// Rodapé: linha fina, marca do Plantel e "Monte o seu em <site>"
function pintarRodape(ctx, base, Lo, W, site) {
  const yr = Lo.rodape, pad = Lo.pad;
  ctx.fillStyle = "rgba(255,255,255,.14)";
  ctx.fillRect(pad, yr - 46, W - pad * 2, 2);
  ctx.beginPath();
  ctx.arc(pad + 12, yr - 9, 12, 0, Math.PI * 2);
  ctx.fillStyle = "#fff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(pad + 12, yr - 9, 5, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();
  texto(ctx, "Plantel", pad + 34, yr, { peso: 800, tam: 30 });
  if (site) texto(ctx, "Monte o seu em " + site, W - pad, yr - 2, { peso: 600, tam: 22, cor: "rgba(255,255,255,.72)", alinhar: "right" });
}

// Caixas de números lado a lado: [[rótulo, valor, sub, cor do sub], ...]
function pintarNumeros(ctx, numeros, x0, y, larguraTotal, h) {
  const gap = 16, n = numeros.length, nw = (larguraTotal - gap * (n - 1)) / n;
  numeros.forEach(([rot, val, sub, corSub, corVal], i) => {
    const x = x0 + i * (nw + gap);
    caixaArredondada(ctx, x, y, nw, h, 22);
    ctx.fillStyle = "rgba(255,255,255,.1)";
    ctx.fill();
    texto(ctx, rot, x + 20, y + 34, { peso: 700, tam: 18, cor: "rgba(255,255,255,.65)", larg: nw - 40, espaco: 1.5 });
    texto(ctx, val, x + 20, y + h * 0.64, { peso: 800, tam: 38, cor: corVal || "#fff", larg: nw - 40 });
    texto(ctx, sub, x + 20, y + h - 18, { peso: 600, tam: 19, cor: corSub || "rgba(255,255,255,.65)", larg: nw - 40 });
  });
}

// ---------- imagem 1: o time ----------
export async function desenharPlano(dados, formato = "feed", { site = window.location.host } = {}) {
  const F = FORMATOS[formato] || FORMATOS.feed, Lo = LAYOUT[formato] || LAYOUT.feed;
  const t = novaTela(F);
  if (!t) return null;
  const { tela, ctx } = t;
  const { clube, vagas } = dados;
  const N = Lo.linhas;
  const listados = [...dados.chegam.slice(0, N), ...dados.saem.slice(0, N)];
  // Carrega escudo, fotos e fontes ao mesmo tempo
  const [escudo, fotosCampo, fotosLista] = await Promise.all([
    carregarEscudo(clube), carregarFotos(vagas.map((v) => v.p)), carregarFotos(listados.map((m) => m.p)), esperarFontes(),
  ]);

  const W = F.w, H = F.h, pad = Lo.pad;
  const base = pintarFundo(ctx, clube, escudo, W, H);
  pintarCabecalho(ctx, dados, escudo, Lo, W, [dados.nomePlano, dados.formacao].filter(Boolean).join(" · "));

  // ---------- campinho ----------
  const [cy0, ch] = Lo.campo, cx0 = pad, cw = W - pad * 2;
  ctx.save();
  caixaArredondada(ctx, cx0, cy0, cw, ch, 22);
  ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.06)";
  ctx.fillRect(cx0, cy0, cw, ch);
  // faixas do gramado
  for (let i = 0; i < 10; i += 2) {
    ctx.fillStyle = "rgba(255,255,255,.025)";
    ctx.fillRect(cx0, cy0 + (ch / 10) * i, cw, ch / 10);
  }
  ctx.restore();
  linhasDeCampo(ctx, cx0, cy0, cw, ch, 0.16);

  const R = Lo.r;
  // y das vagas: 14% (ataque) a 91% (goleiro), espalhados para caber nome e foto dentro do campo
  const yDe = (y) => cy0 + R + 14 + ((y - 12) / (92 - 12)) * (ch - R * 2 - 70);
  const xDe = (x) => cx0 + R + 24 + ((x - 10) / 80) * (cw - R * 2 - 48);
  vagas.forEach((v, i) => {
    const x = xDe(v.x), y = yDe(v.y), cor = corSetor(v.vaga);
    if (!v.p) {
      ctx.save();
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(x, y, R, 0, Math.PI * 2);
      ctx.strokeStyle = "rgba(255,255,255,.45)";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.restore();
      texto(ctx, "vazio", x, y + R + 36, { peso: 600, tam: 22, cor: "rgba(255,255,255,.6)", alinhar: "center" });
      return;
    }
    foto(ctx, fotosCampo[i], v.p, x, y, R, cor);
    if (v.novo) pilula(ctx, "NOVO", x - R * 0.7, y - R * 0.86, { tam: Math.round(R * 0.32) });
    // nome numa pílula escura, embaixo da foto
    ctx.font = fonte(700, 22);
    const nome = caber(ctx, short(v.p.n), 190), wn = ctx.measureText(nome).width + 26, yn = y + R + 26;
    caixaArredondada(ctx, x - wn / 2, yn - 19, wn, 36, 18);
    ctx.fillStyle = "rgba(0,0,0,.5)";
    ctx.fill();
    texto(ctx, nome, x, yn + 8, { peso: 700, tam: 22, alinhar: "center" });
  });

  // ---------- números ----------
  const { antes, depois } = dados.forca;
  const dif = antes != null && depois != null ? Math.round((depois - antes) * 10) / 10 : null;
  pintarNumeros(ctx, [
    ["FORÇA", depois != null ? virgula(depois) : "—", antes != null && dif != null ? `antes ${virgula(antes)} · ${dif > 0 ? "+" : dif < 0 ? "−" : "±"}${virgula(Math.abs(dif))}` : "titulares", dif > 0 ? VERDE : dif < 0 ? VERMELHO : null],
    ["CAIXA", dinheiro(dados.caixa), "no fim do plano", dados.caixa < 0 ? VERMELHO : null],
    ["CHEGAM · SAEM", `+${dados.chegam.length}  −${dados.saem.length}`, `${dados.jogadores} no elenco`, null],
    ["IDADE MÉDIA", dados.idade != null ? virgula(dados.idade) : "—", "anos", null],
  ], pad, Lo.nums, W - pad * 2, Lo.numsH);

  // ---------- quem chega e quem sai (os primeiros; todos estão na imagem "Chegam e saem") ----------
  const colW = (W - pad * 2 - 24) / 2, ly = Lo.listas, lh = 56;
  [[dados.chegam, "CHEGAM", VERDE, 0], [dados.saem, "SAEM", VERMELHO, N]].forEach(([lista, tit, cor, desloc], col) => {
    const x = pad + col * (colW + 24);
    ctx.beginPath();
    ctx.arc(x + 8, ly - 7, 7, 0, Math.PI * 2);
    ctx.fillStyle = cor;
    ctx.fill();
    texto(ctx, `${tit} (${lista.length})`, x + 24, ly, { peso: 800, tam: 22, cor: "rgba(255,255,255,.85)", espaco: 1.5 });
    if (!lista.length) { texto(ctx, "Ninguém", x, ly + 48, { peso: 600, tam: 24, cor: "rgba(255,255,255,.5)" }); return; }
    const mostrar = lista.length > N ? N - 1 : N;
    lista.slice(0, mostrar).forEach((m, j) => {
      const y = ly + 26 + j * lh + lh / 2, rr = 20;
      foto(ctx, fotosLista[desloc + j], m.p, x + rr, y, rr, corSetor(m.p.pos));
      const rot = rotulo(m);
      ctx.font = fonte(600, 20);
      const wr = ctx.measureText(rot).width;
      texto(ctx, m.p.n, x + rr * 2 + 16, y + 8, { peso: 700, tam: 24, larg: colW - rr * 2 - 16 - wr - 24 });
      texto(ctx, rot, x + colW, y + 7, { peso: 600, tam: 20, cor: "rgba(255,255,255,.7)", alinhar: "right" });
    });
    if (lista.length > N) texto(ctx, `+ ${lista.length - mostrar} outros`, x, ly + 26 + mostrar * lh + lh / 2 + 8, { peso: 600, tam: 22, cor: "rgba(255,255,255,.6)" });
  });

  pintarRodape(ctx, base, Lo, W, site);
  return tela;
}

// ---------- imagem 2: todos que chegam e saem ----------
// Cada linha: foto, nome, "posição · idade · de onde veio / para onde vai" e, à direita, o valor (ou o tipo).
// Uma coluna quando cabe com linhas de 56 px ou mais; senão, duas (chegam à esquerda, saem à direita). As linhas vão
// de 92 px (poucos jogadores: tudo maior) a 44 px (muitos: letra menor). Cabem ~36 no Feed e ~50 no Stories;
// só acima disso a última linha da lista vira "+ N outros".
const LINHA_MAX = 92, LINHA_MIN = 44, UMA_COLUNA_MIN = 56, TITULO = 58;

function detalhe(m, chega) {
  const p = m.p, partes = [p.pos];
  if (p.a) partes.push(`${p.a} anos`);
  if (chega) {
    if (m.tipo === "volta") partes.push("volta de empréstimo");
    else if (m.tipo === "base") partes.push("sobe da base");
    else if (m.de) partes.push("do " + m.de);
    else if (String(p.id).startsWith("NOVO")) partes.push("criado no Plantel");
  } else {
    if (m.tipo === "devolve" && p.emp?.de?.n) partes.push("volta ao " + p.emp.de.n);
    else if (m.foraEmprestado) partes.push("estava emprestado");
  }
  return partes.join(" · ");
}

// Tamanhos das letras pela altura da linha
const tamanhos = (h) => (h >= 84 ? [31, 22, 29, 22] : h >= 66 ? [27, 20, 26, 21] : h >= 54 ? [24, 18, 24, 19] : [21, 15.5, 21, 17]);

function pintarLinha(ctx, m, img, x, y, w, h, chega) {
  const r = Math.round(Math.min(34, h * 0.37)), cy = y + h / 2;
  const [tNome, tSub, tValor, tTipo] = tamanhos(h);
  foto(ctx, img, m.p, x + r + 4, cy, r, corSetor(m.p.pos));
  const valor = rotulo(m);
  const destaque = (m.tipo === "compra" || m.tipo === "vende") && m.fee;
  ctx.font = fonte(destaque ? 800 : 600, destaque ? tValor : tTipo);
  const wv = ctx.measureText(valor).width;
  const xt = x + r * 2 + Math.max(16, h * 0.24), lt = w - (xt - x) - wv - 20;
  texto(ctx, m.p.n, xt, cy - h * 0.04, { peso: 700, tam: tNome, larg: lt });
  texto(ctx, detalhe(m, chega), xt, cy + tSub + h * 0.06, { peso: 500, tam: tSub, cor: "rgba(255,255,255,.68)", larg: lt });
  texto(ctx, valor, x + w, cy + tValor * 0.34, { peso: destaque ? 800 : 600, tam: destaque ? tValor : tTipo, cor: destaque ? "#fff" : "rgba(255,255,255,.72)", alinhar: "right" });
}

function pintarTitulo(ctx, tit, n, cor, x, y, w, total) {
  ctx.beginPath();
  ctx.arc(x + 9, y + 26, 9, 0, Math.PI * 2);
  ctx.fillStyle = cor;
  ctx.fill();
  texto(ctx, `${tit} (${n})`, x + 28, y + 34, { peso: 800, tam: 26, cor: "rgba(255,255,255,.9)", espaco: 1.5 });
  if (total) texto(ctx, total, x + w, y + 34, { peso: 700, tam: 22, cor: "rgba(255,255,255,.7)", alinhar: "right" });
}

// Desenha uma lista (título + linhas) a partir de y, com no máximo "cabem" linhas; devolve a altura usada
function pintarLista(ctx, lista, fotos, { tit, cor, total, chega }, x, y, w, h, cabem) {
  pintarTitulo(ctx, tit, lista.length, cor, x, y, w, total);
  let yy = y + TITULO;
  if (!lista.length) {
    texto(ctx, "Ninguém", x, yy + 34, { peso: 600, tam: 24, cor: "rgba(255,255,255,.5)" });
    return TITULO + h;
  }
  const mostrar = lista.length > cabem ? Math.max(0, cabem - 1) : lista.length;
  lista.slice(0, mostrar).forEach((m, j) => {
    if (j) { ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.fillRect(x, yy, w, 1.5); }
    pintarLinha(ctx, m, fotos[j], x, yy, w, h, chega);
    yy += h;
  });
  if (lista.length > mostrar) { texto(ctx, `+ ${lista.length - mostrar} outros`, x, yy + h / 2 + 8, { peso: 600, tam: 23, cor: "rgba(255,255,255,.62)" }); yy += h; }
  return yy - y;
}

export async function desenharMovimentos(dados, formato = "feed", { site = window.location.host } = {}) {
  const F = FORMATOS[formato] || FORMATOS.feed, Lo = LAYOUT[formato] || LAYOUT.feed;
  const t = novaTela(F);
  if (!t) return null;
  const { tela, ctx } = t;
  const { clube, chegam, saem } = dados;
  const W = F.w, H = F.h, pad = Lo.pad, larg = W - pad * 2;

  // Espaço para as listas: do fim do cabeçalho até a faixa de números (acima do rodapé)
  const numsH = 112, yNums = Lo.rodape - 46 - 28 - numsH;
  const y0 = Lo.topo + 196, alt = yNums - 24 - y0;
  const nc = Math.max(1, chegam.length), ns = Math.max(1, saem.length);
  // Uma coluna: as duas listas uma embaixo da outra
  const hUma = Math.min(LINHA_MAX, (alt - TITULO * 2 - 20) / (nc + ns));
  const umaColuna = hUma >= UMA_COLUNA_MIN;
  const colW = umaColuna ? larg : (larg - 36) / 2;
  const h = umaColuna ? hUma : Math.max(LINHA_MIN, Math.min(LINHA_MAX, (alt - TITULO) / Math.max(nc, ns)));
  const cabem = umaColuna ? Infinity : Math.floor((alt - TITULO) / h);
  const visiveis = (l) => (l.length > cabem ? l.slice(0, Math.max(0, cabem - 1)) : l);

  const [escudo, fotosC, fotosS] = await Promise.all([
    carregarEscudo(clube), carregarFotos(visiveis(chegam).map((m) => m.p)), carregarFotos(visiveis(saem).map((m) => m.p)), esperarFontes(),
  ]);
  const base = pintarFundo(ctx, clube, escudo, W, H);
  pintarCabecalho(ctx, dados, escudo, Lo, W, ["Chegam e saem", dados.nomePlano].filter(Boolean).join(" · "));

  const gastos = dados.compras ? "−" + dinheiro(dados.compras) : "", vendas = dados.vendas ? "+" + dinheiro(dados.vendas) : "";
  const listaC = { tit: "CHEGAM", cor: VERDE, total: gastos, chega: true };
  const listaS = { tit: "SAEM", cor: VERMELHO, total: vendas, chega: false };
  if (umaColuna) {
    const usada = pintarLista(ctx, chegam, fotosC, listaC, pad, y0, larg, h, Infinity);
    pintarLista(ctx, saem, fotosS, listaS, pad, y0 + usada + 20, larg, h, Infinity);
  } else {
    pintarLista(ctx, chegam, fotosC, listaC, pad, y0, colW, h, cabem);
    pintarLista(ctx, saem, fotosS, listaS, pad + colW + 36, y0, colW, h, cabem);
    ctx.fillStyle = "rgba(255,255,255,.1)";
    ctx.fillRect(pad + colW + 17, y0 + 8, 2, alt - 8);
  }

  pintarNumeros(ctx, [
    ["CONTRATAÇÕES", dados.compras ? "−" + dinheiro(dados.compras) : dinheiro(0), `${chegam.length} ${chegam.length === 1 ? "chega" : "chegam"}`, null],
    ["VENDAS", dados.vendas ? "+" + dinheiro(dados.vendas) : dinheiro(0), `${saem.length} ${saem.length === 1 ? "sai" : "saem"}`, null],
    ["CAIXA FINAL", dinheiro(dados.caixa), "no fim do plano", null, dados.caixa < 0 ? VERMELHO : null],
  ], pad, yNums, larg, numsH);

  pintarRodape(ctx, base, Lo, W, site);
  return tela;
}

// As duas imagens que o painel oferece
export const TIPOS_IMAGEM = {
  time: { nome: "Time", desenhar: desenharPlano, arquivo: "time" },
  mov: { nome: "Chegam e saem", desenhar: desenharMovimentos, arquivo: "chegam-e-saem" },
};

export function paraBlob(tela) {
  return new Promise((ok, falha) => {
    try { tela.toBlob((b) => (b ? ok(b) : falha(new Error("sem imagem"))), "image/png"); } catch (e) { falha(e); }
  });
}
