// Um jogo minuto a minuto: placar com escudos, relógio (0' a 90' + acréscimos, intervalo e pênaltis), linha do tempo,
// lance a lance, estatísticas, animação de gol e a barra de baixo (pausar, velocidade 1x–8x, pular para o fim).
// Usado pelo simulador da temporada (AoVivo, em Simulador.jsx) e pelos amistosos (Amistoso.jsx).
//
// Props: clubes [k casa, k fora] (escudos e cores), nomes [casa, fora], jogo [casa, fora, gc, gf, eventos, ...],
// narr { lances, acrescimos, base, pen }, jogador(id), rotulo (linha de cima do placar), ladoMeu (0, 1 ou -1),
// outros(t, placar) (opcional: seção "outros jogos"), botoesFim (o que aparece na barra quando o jogo acaba),
// onFim (chamado uma vez, quando o relógio chega ao fim), folga (texto quando o clube não joga nesta rodada).
import { useEffect, useMemo, useRef, useState } from "react";
import { D } from "../logica/dados.js";
import { instanteDoGol, short } from "../logica/formato.js";
import { TIPOS_GOL, estatisticasAte } from "../logica/simulacao/narracao.js";
import { VELOCIDADES, lerVelocidade, salvarVelocidade } from "../logica/simulacao/temporada.js";
import { Escudo } from "./Imagens.jsx";
import { Avatar } from "./Jogador.jsx";

export function passosDoRelogio([a1, a2], pen = null) {
  const l = [{ t: 0, rot: "Começando" }];
  for (let m = 1; m <= 45; m++) l.push({ t: m, rot: `${m}'` });
  for (let x = 1; x <= a1; x++) l.push({ t: 45 + x / 10, rot: `45+${x}'` });
  l.push({ t: 45 + (a1 + 0.5) / 10, rot: "Intervalo", intervalo: true });
  for (let m = 46; m <= 90; m++) l.push({ t: m, rot: `${m}'` });
  for (let x = 1; x <= a2; x++) l.push({ t: 90 + x / 10, rot: `90+${x}'` });
  if (!pen) { l.push({ t: 90 + (a2 + 0.5) / 10, rot: "Fim de jogo", fim: true }); return l; }
  l.push({ t: 90 + (a2 + 0.5) / 10, rot: "Fim do tempo normal", intervalo: true });
  pen.cob.forEach((_, k) => l.push({ t: 91 + (k + 1) / 100, rot: "Pênaltis", penalti: true }));
  l.push({ t: 91 + (pen.cob.length + 1) / 100, rot: "Fim de jogo", fim: true });
  return l;
}
export const minutoDoLance = (x) => (x.acr >= 1 ? `${x.min}+${Math.floor(x.acr)}'` : `${x.min}'`);
// Cor do clube que aparece bem sobre fundo claro e com texto branco: a principal, senão a 2ª, senão cinza
// (e diferente de "outra", para as barras dos dois times não ficarem iguais)
const luz = (hex) => {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return 0.5;
  const n = parseInt(m[1], 16);
  return (0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255)) / 255;
};
export function corVisivel(k, outra = "") {
  const ok = (x) => x && luz(x) < 0.78 && x.toLowerCase() !== outra.toLowerCase();
  const c = D.CL[k]?.c, c2 = D.CL[k]?.c2;
  return ok(c) ? c : ok(c2) ? c2 : "#8a8f98";
}
// As duas cores de um confronto, diferentes entre si (mesmo clube dos dois lados: o 2º fica com a 2ª cor ou cinza)
export function coresDoJogo(ka, kb) {
  const a = corVisivel(ka);
  return [a, corVisivel(kb, a)];
}

// Ícones dos lances (SVG: emoji de bandeira/cartão não aparece em todo Windows)
export function IconeLance({ x }) {
  const k = x.tipo === "chance" ? x.como : x.tipo === "marco" ? "apito" : x.tipo;
  const svg = (filhos, cor = "currentColor") => <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke={cor} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">{filhos}</svg>;
  switch (k) {
    case "gol": return svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7l4 3-1.5 4.5h-5L8 10z" fill="currentColor" stroke="none" /></>);
    case "penalti": return x.ok ? svg(<><circle cx="12" cy="12" r="9" /><path d="M8 12.5l2.5 2.5L16 9.5" /></>, "#1a9e55") : svg(<><circle cx="12" cy="12" r="9" /><path d="M9 9l6 6M15 9l-6 6" /></>, "#d33");
    case "cartao": return <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2" fill="#f2c500" /></svg>;
    case "vermelho": return x.segundo
      ? <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="4" y="4" width="10" height="16" rx="2" fill="#f2c500" /><rect x="10" y="2" width="10" height="16" rx="2" fill="#e03131" /></svg>
      : <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><rect x="7" y="3" width="10" height="18" rx="2" fill="#e03131" /></svg>;
    case "sub": return svg(<><path d="M7 20V6M3.5 9.5 7 6l3.5 3.5" stroke="#1a9e55" /><path d="M17 4v14M13.5 14.5 17 18l3.5-3.5" stroke="#d33" /></>);
    case "defesa": return svg(<path d="M6 13V7a2 2 0 0 1 4 0v4M10 11V5a2 2 0 0 1 4 0v6M14 11V7a2 2 0 0 1 4 0v7a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-3l-2-3a2 2 0 0 1 3-2l2 2" />);
    case "trave": return svg(<path d="M4 20V5h16v15" />);
    case "fora": return svg(<><path d="M4 20V8h10v12" /><path d="M13 9l7-6M15 3h5v5" /></>);
    case "escanteio": return svg(<><path d="M6 21V3" /><path d="M6 4h11l-3 4 3 4H6" fill="currentColor" fillOpacity=".25" /></>);
    case "impedimento": return svg(<><path d="M6 21V3" /><path d="M6 4h12v8H6zM12 4v8M6 8h12" /></>);
    case "falta": return svg(<><circle cx="12" cy="12" r="9" /><path d="M12 7v6M12 16.5v.5" /></>);
    default: return svg(<><circle cx="9" cy="14" r="5" /><path d="M13 11l8-5M14 14h7" /></>);
  }
}

// Cartõezinhos vermelhos embaixo do nome do time no placar (um por expulsão até agora)
function Vermelhos({ n }) {
  if (!n) return null;
  return <span className="av-vermelhos" title={n === 1 ? "1 expulso" : `${n} expulsos`}>{Array.from({ length: n }, (_, i) => <i key={i}></i>)}</span>;
}

// Estatísticas do jogo até o momento (barra dos dois lados)
export function EstatisticasDoJogo({ s }) {
  const linhas = [["Posse de bola", s.posse, "%"], ["Finalizações", s.final], ["No alvo", s.alvo], ["Escanteios", s.esc], ["Faltas", s.faltas], ["Cartões", s.cartoes]];
  if (s.vermelhos && s.vermelhos[0] + s.vermelhos[1] > 0) linhas.push(["Expulsões", s.vermelhos]);
  return (
    <div className="card av-est" id="av-est">
      {linhas.map(([nome, [a, b], suf = ""]) => (
        <div className="av-est-l" key={nome}>
          <span className="av-est-nums num"><b>{a}{suf}</b><span>{nome}</span><b>{b}{suf}</b></span>
          <span className="av-est-barra"><i style={{ width: (a + b ? (a / (a + b)) * 100 : 50) + "%" }}></i></span>
        </div>
      ))}
    </div>
  );
}

// Animação de gol: tela escurece, "GOOOL!" na cor do clube, escudo, foto, nome, minuto e assistência. Gol do seu
// clube tem confete; gol contra ele é mais discreto. Tocar pula. Com prefers-reduced-motion, sem movimento (CSS).
function FestaDeGol({ x, clube, nome, cor, meu, jogador, onFim }) {
  const autor = x.autor && jogador(x.autor), assist = x.assist && jogador(x.assist);
  return (
    <div className={"av-festa " + (meu ? "av-festa-meu" : "av-festa-contra")} id="av-festa" role="status" aria-live="assertive" onClick={onFim} style={{ "--cf": cor }}>
      {meu && <div className="av-confete" aria-hidden="true">{Array.from({ length: 28 }, (_, n) => <i key={n} style={{ "--x": ((n * 37) % 100) + "%", "--d": (n % 7) * 0.12 + "s", "--c": ["#f2c500", "#fff", cor, "#1a9e55", "#e86a10"][n % 5] }}></i>)}</div>}
      <div className="av-festa-in">
        <div className="av-rede" aria-hidden="true"></div>
        <b className="av-gooool">{meu ? "GOOOL!" : `Gol do ${nome}`}</b>
        <span className="av-festa-quem">
          <Escudo k={clube} z={meu ? 48 : 30} />
          {autor && <Avatar p={autor} z={meu ? 64 : 40} />}
        </span>
        <span className="av-festa-nome">{autor ? autor.n : nome}</span>
        <span className="av-festa-sub">{minutoDoLance(x)}{x.golTipo && TIPOS_GOL[x.golTipo] ? ` · ${TIPOS_GOL[x.golTipo]}` : ""}{assist ? ` · assistência de ${short(assist.n)}` : ""}</span>
        <span className="av-festa-toque">toque para continuar</span>
      </div>
    </div>
  );
}

export default function PartidaAoVivo({ clubes, nomes, jogo, narr, jogador, rotulo, ladoMeu = -1, outros = null, botoesFim = null, onFim = null, folga = "" }) {
  const nomeJog = (id) => { const p = id && jogador(id); return p ? short(p.n) : "—"; };
  const passos = useMemo(() => passosDoRelogio(narr?.acrescimos || [2, 4], narr?.pen), [narr]);
  const [p, setP] = useState(0);
  const [vel, setVel] = useState(lerVelocidade);
  const [pausa, setPausa] = useState(false);
  const [festa, setFesta] = useState(null);
  const vistos = useRef(0), avisouFim = useRef(false);
  const passo = passos[p], t = passo.t, acabou = !!passo.fim;
  // Relógio: 1 passo a cada VELOCIDADES[vel] ms; pausa mais longa no intervalo; parado durante a animação de gol
  useEffect(() => {
    if (pausa || acabou || festa) return;
    const tm = setTimeout(() => setP((x) => Math.min(passos.length - 1, x + 1)), VELOCIDADES[vel] * (passo.intervalo ? 4 : passo.penalti ? 6 : 1));
    return () => clearTimeout(tm);
  }, [p, pausa, vel, acabou, festa]); // eslint-disable-line
  useEffect(() => { if (acabou && !avisouFim.current) { avisouFim.current = true; onFim?.(); } }, [acabou]); // eslint-disable-line
  const gols = narr ? narr.lances.filter((x) => x.tipo === "gol" && x.t <= t) : [];
  // Gol novo no relógio: animação
  useEffect(() => {
    if (gols.length > vistos.current) { vistos.current = gols.length; setFesta(gols[gols.length - 1]); }
  }, [gols.length]); // eslint-disable-line
  useEffect(() => {
    if (!festa) return;
    const tm = setTimeout(() => setFesta(null), festa.lado === ladoMeu ? 2500 : 1600);
    return () => clearTimeout(tm);
  }, [festa]); // eslint-disable-line
  const pular = () => { vistos.current = narr ? narr.lances.filter((x) => x.tipo === "gol").length : 0; setFesta(null); setP(passos.length - 1); };
  const mudarVel = (v) => { setVel(v); salvarVelocidade(v); };
  const placar = (j) => [j[4].filter((e) => e[1] === 0 && instanteDoGol(e) <= t).length, j[4].filter((e) => e[1] === 1 && instanteDoGol(e) <= t).length];
  const feed = narr ? narr.lances.filter((x) => x.t <= t).reverse() : [];
  const [a, b] = jogo ? placar(jogo) : [0, 0];
  const stats = narr ? estatisticasAte(narr, t) : null;
  const minAtual = Math.min(90, Math.floor(t));
  // Placar dos pênaltis até agora (a última cobrança já mostrada)
  const penAgora = narr?.pen ? narr.lances.filter((x) => x.tipo === "penalti" && x.t <= t).pop()?.parcial || (t > 91 ? [0, 0] : null) : null;
  const cores = jogo ? coresDoJogo(clubes[0], clubes[1]) : null;

  return (
    <div id="sim-ao-vivo" style={cores ? { "--ea": cores[0], "--eb": cores[1] } : undefined}>
      {festa && jogo && <FestaDeGol x={festa} clube={clubes[festa.lado]} nome={nomes[festa.lado]} cor={cores[festa.lado]} meu={ladoMeu < 0 || festa.lado === ladoMeu} jogador={jogador} onFim={() => setFesta(null)} />}
      <div className="av-placar" style={jogo ? { "--ca": D.CL[clubes[0]]?.c || "#444", "--cb": D.CL[clubes[1]]?.c || "#444" } : undefined}>
        <span className="av-rot">{rotulo}</span>
        {jogo ? (
          <div className="av-times">
            <span className="av-time"><Escudo k={clubes[0]} z={52} /><b>{nomes[0]}</b><Vermelhos n={stats?.vermelhos[0]} /></span>
            <span className={"av-gols num" + (a + b ? " av-pulo" : "")} key={a + "-" + b} id="av-placar" aria-live="polite">{a}<i>–</i>{b}</span>
            <span className="av-time"><Escudo k={clubes[1]} z={52} /><b>{nomes[1]}</b><Vermelhos n={stats?.vermelhos[1]} /></span>
          </div>
        ) : <p className="av-folga">{folga}</p>}
        {penAgora && <span className="av-pen num" id="av-pen">Pênaltis {penAgora[0]} – {penAgora[1]}</span>}
        <span className={"av-relogio" + (acabou ? " fim" : "")} id="av-relogio">{!acabou && <i aria-hidden="true"></i>}{passo.rot}</span>
        <div className="av-linha" aria-hidden="true">
          <i style={{ width: (minAtual / 90) * 100 + "%" }}></i>
          {/* Cada gol só aparece na linha quando acontece (antes disso, entregaria o placar) */}
          {jogo && jogo[4].filter((e) => instanteDoGol(e) <= t).map((e, n) => <s key={n} className={e[1] ? "b" : "a"} style={{ left: (e[0] / 90) * 100 + "%" }}></s>)}
        </div>
      </div>

      {jogo && narr && (
        <div className="av-corpo">
          <section className="sec av-lances">
            <h2><span>Lance a lance</span><span>{stats.final[0] + stats.final[1]} finalizações</span></h2>
            <div className="card av-feed" id="av-feed">
              {feed.map((x) => (
                <div className={"av-ev av-" + x.tipo + (x.lado === ladoMeu ? " av-meu" : "")} key={x.n}>
                  <b className="num">{x.tipo === "marco" ? (x.marco === "inicio" ? "0'" : x.marco === "intervalo" ? "INT" : x.marco === "penaltis" ? "PÊN" : "FIM") : x.tipo === "penalti" ? "PÊN" : minutoDoLance(x)}</b>
                  <span className="av-ico"><IconeLance x={x} /></span>
                  {x.tipo === "gol" ? (
                    <span><strong>GOL do {nomes[x.lado]}!</strong> {x.txt}{x.assist && <span className="mute"> · assistência de {nomeJog(x.assist)}</span>}</span>
                  ) : <span>{x.lado != null && x.tipo !== "marco" && <span className="mute">{nomes[x.lado]}: </span>}{x.txt}</span>}
                </div>
              ))}
            </div>
          </section>
          <section className="sec av-lado">
            <h2><span>Estatísticas</span><span>{passo.rot}</span></h2>
            <EstatisticasDoJogo s={stats} />
          </section>
        </div>
      )}

      {outros && outros(t, placar)}

      <div className="simp-acoes">
        <div className="col simp-acoes-in av-ctrl">
          {!acabou ? (
            <>
              <button className="btn simp-mais" id="av-pausa" aria-label={pausa ? "Continuar" : "Pausar"} onClick={() => setPausa(!pausa)}>
                {pausa ? <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><path d="M7 4.5v15l12-7.5z" /></svg>
                  : <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1" /><rect x="14" y="5" width="4" height="14" rx="1" /></svg>}
              </button>
              <div className="seg av-vel" role="group" aria-label="Velocidade">
                {Object.keys(VELOCIDADES).map((v) => <button key={v} aria-pressed={vel === v} onClick={() => mudarVel(v)}>{v}</button>)}
              </div>
              <button className="btn" id="av-pular" onClick={pular}>Pular para o fim</button>
            </>
          ) : botoesFim}
        </div>
      </div>
    </div>
  );
}
