#!/usr/bin/env node
/*
 Monta public/base-sub20.json com os jogadores da base (sub-20) dos clubes das 5 grandes
 ligas europeias e das Séries A e B do Brasil.

 Uso (na raiz do projeto):
   node scripts/montar-base-sub20.cjs <base-tm.json> <base-sofa.json> [arquivos de elencos...]

 - base-tm.json   : elencos da base no Transfermarkt (nome, posição, nascimento, nacionalidades, valor, contrato)
 - base-sofa.json : jogadores da base no Sofascore (id da foto, posição detalhada, estatísticas nas ligas de base)
 - arquivos de elencos: JSONs do site com os elencos profissionais (padrão: public/data.json).
   Quem já está no profissional (mesmo nome e nascimento) fica de fora.

 Saída: public/base-sub20.json
   { "_sobre": ..., "clubes": { "<k do clube>": [ jogador, ... ] } }
   jogador = { nome, pos, nasc, nac: [..], valor, contrato, num, ovr, foto, sofa, tm, stats }
     foto  = id do Sofascore com foto em public/fotos-base/<id>.webp (null = sem foto)
     stats = { j, g, a, nota, comp } da melhor temporada nas ligas de base (ou null)
*/
const fs = require('fs');
const path = require('path');

const [, , tmPath, sofaPath, ...elencoPaths] = process.argv;
if (!tmPath || !sofaPath) {
  console.error('uso: node scripts/montar-base-sub20.cjs <base-tm.json> <base-sofa.json> [elencos...]');
  process.exit(1);
}
const TM = JSON.parse(fs.readFileSync(tmPath, 'utf8'));
const SO = JSON.parse(fs.readFileSync(sofaPath, 'utf8'));
const elencos = elencoPaths.length ? elencoPaths : ['public/data.json'];

// força de referência de cada clube = média do overall dos 16 melhores do profissional (overall balanceado)
const REF = require('./base-sub20-ref.json');

// ---------- utilidades ----------
const nz = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const toks = (s) => nz(s).split(' ').filter((t) => t.length >= 3);
const dia = (iso) => Math.round(Date.parse(iso + 'T00:00:00Z') / 864e5);
const isoDeTs = (ts) => new Date(ts * 1000).toISOString().slice(0, 10);
const HOJE = Date.parse('2027-01-01T00:00:00Z');
const idade = (iso) => (HOJE - Date.parse(iso + 'T00:00:00Z')) / (365.25 * 864e5);

const POS_TM = {
  'Goleiro': 'GOL', 'Zagueiro': 'ZAG', 'Lateral Esq.': 'LE', 'Lateral Dir.': 'LD', 'Volante': 'VOL',
  'Meia Central': 'MC', 'Meia Ofensivo': 'MEI', 'Meia Esquerda': 'ME', 'Meia Direita': 'MD',
  'Ponta-Esquerda': 'PE', 'Ponta-Direita': 'PD', 'Seg. Atacante': 'SA', 'Centroavante': 'CA',
};
const POS_GEN = { 'Defensores': 'ZAG', 'Meio-Campo': 'MC', 'Atacante': 'CA' };
const POS_SO = { GK: 'GOL', CB: 'ZAG', LB: 'LE', RB: 'LD', LWB: 'LE', RWB: 'LD', DM: 'VOL', CM: 'MC', AM: 'MEI', LM: 'ME', RM: 'MD', LW: 'PE', RW: 'PD', ST: 'CA', CF: 'CA', SS: 'SA' };
const POS_SO1 = { G: 'GOL', D: 'ZAG', M: 'MC', F: 'CA' };
const PAIS = {
  Brazil: 'Brasil', Argentina: 'Argentina', Uruguay: 'Uruguai', Paraguay: 'Paraguai', Colombia: 'Colômbia', Chile: 'Chile',
  Ecuador: 'Equador', Peru: 'Perú', Venezuela: 'Venezuela', Bolivia: 'Bolívia', Spain: 'Espanha', Portugal: 'Portugal',
  France: 'França', Germany: 'Alemanha', Italy: 'Itália', England: 'Inglaterra', Scotland: 'Escócia', Wales: 'País de Gales',
  'Northern Ireland': 'Irlanda do Norte', Ireland: 'Irlanda', Netherlands: 'Holanda', Belgium: 'Bélgica', Switzerland: 'Suiça',
  Austria: 'Áustria', Croatia: 'Croácia', Serbia: 'Sérvia', Morocco: 'Marrocos', Algeria: 'Argélia', Tunisia: 'Tunísia',
  Senegal: 'Senegal', 'Ivory Coast': 'Costa do Marfim', "Côte d'Ivoire": 'Costa do Marfim', Cameroon: 'Camarões', Ghana: 'Gana',
  Nigeria: 'Nigéria', Mali: 'Mali', Guinea: 'Guiné', 'DR Congo': 'RD do Congo', Angola: 'Angola', 'United States': 'Estados Unidos',
  USA: 'Estados Unidos', Mexico: 'México', Canada: 'Canadá', Japan: 'Japão', 'South Korea': 'Coreia do Sul', Denmark: 'Dinamarca',
  Sweden: 'Suécia', Norway: 'Noruega', Poland: 'Polónia', Ukraine: 'Ucrânia', Albania: 'Albânia', Kosovo: 'Kosovo', Greece: 'Grécia',
  Turkey: 'Turquia', 'Türkiye': 'Turquia', Romania: 'Roménia', Hungary: 'Hungria', 'Czech Republic': 'República Checa', Czechia: 'República Checa',
  Slovakia: 'Eslováquia', Slovenia: 'Eslovénia', 'Bosnia & Herzegovina': 'Bósnia-Herzegovina', 'Bosnia and Herzegovina': 'Bósnia-Herzegovina',
  Montenegro: 'Montenegro', 'North Macedonia': 'Macedónia do Norte', Bulgaria: 'Bulgária', Finland: 'Finlândia', Iceland: 'Islândia',
  Australia: 'Austrália', 'Cape Verde': 'Cabo Verde', 'Guinea-Bissau': 'Guiné Bissau', Gambia: 'Gâmbia', Jamaica: 'Jamaica',
};
const pais = (n) => PAIS[n] || n;
const EUR = 1; // valores já em € milhões

// ---------- elencos profissionais (para não duplicar) ----------
const PRO = new Set();
for (const f of elencos) {
  if (!fs.existsSync(f)) { console.warn('aviso: não achei', f); continue; }
  const d = JSON.parse(fs.readFileSync(f, 'utf8'));
  const clubs = d.clubs || d.clubes || [];
  for (const c of clubs) for (const p of (c.p || [])) PRO.add(nz(p[1]) + '|' + p[3]);
}

// ---------- Sofascore: índice por clube ----------
const SJ = SO.jogadores; // id -> [nome, nomeCurto, pos, posDet, dobTs, alpha3, pais, num, altura, pe, valor, contratoTs, [clubes]]
const porClube = {};
for (const [id, j] of Object.entries(SJ)) for (const c of j[12]) (porClube[c] = porClube[c] || []).push(id);
const FOTOS = new Set((SO.fotos || []).map(String));
const STATS = SO.stats || {};
const COMP_NOME = SO.competicoes || {};

function melhorStats(id) {
  const l = STATS[id];
  if (!l) return null;
  let best = null;
  for (const [ut, temp, j, g, a, nota, min] of l) {
    if (!j) continue;
    const s = { j, g, a, nota: nota ? Math.round(nota * 100) / 100 : null, min, comp: (COMP_NOME[ut] || ut) + ' ' + temp, ut };
    if (!best || j > best.j) best = s;
  }
  return best;
}

function semelhanca(a, b) {
  const A = toks(a), B = toks(b);
  if (!A.length || !B.length) return nz(a) === nz(b) ? 1 : 0;
  let n = 0;
  for (const t of A) if (B.some((u) => u === t || (t.length >= 4 && (u.startsWith(t) || t.startsWith(u))))) n++;
  return n / Math.min(A.length, B.length);
}

function casarSofa(k, nome, nasc, usados) {
  const cands = porClube[k.slice(1)] || [];
  const d = dia(nasc);
  const dataIncerta = /-01-01$/.test(nasc);
  let best = null, bestSc = 0;
  for (const id of cands) {
    if (usados.has(id)) continue;
    const j = SJ[id];
    const dd = Math.abs(Math.round(j[4] / 86400) - d);
    const sim = Math.max(semelhanca(nome, j[0]), semelhanca(nome, j[1]));
    let sc = 0;
    if (dd <= 1 && sim >= 0.5) sc = 3 + sim;
    else if (dd <= 1 && !dataIncerta) sc = 2;
    else if (sim >= 0.99 && dd <= 400) sc = 1.5;
    if (sc > bestSc) { bestSc = sc; best = id; }
  }
  return best;
}

// ---------- montar ----------
const saida = {};
let total = 0, comFoto = 0, soSofa = 0, dup = 0;
const linhas = [];
for (const [k, c] of Object.entries(TM.clubes)) {
  const usados = new Set();
  const vistos = new Set();
  const lista = [];
  for (const p of c.p) {
    const [tm, num, nome, posTm, nasc, nacs, valor, contrato] = p;
    if (!nasc || nasc < '2006-01-01') continue;
    const chave = nz(nome) + '|' + nasc;
    if (PRO.has(chave) || vistos.has(tm)) { dup++; continue; }
    vistos.add(tm);
    const sid = casarSofa(k, nome, nasc, usados);
    if (sid) usados.add(sid);
    let pos = POS_TM[posTm] || null;
    if (!pos && sid) { const det = (SJ[sid][3] || '').split('/')[0]; pos = POS_SO[det] || POS_SO1[SJ[sid][2]] || null; }
    if (!pos) pos = POS_GEN[posTm] || 'MC';
    const v = valor != null ? valor : (sid && SJ[sid][10] ? SJ[sid][10] / 1e6 : null);
    lista.push({ nome, pos, nasc, nac: nacs.length ? nacs : (sid ? [pais(SJ[sid][6])] : []), valor: v, contrato: contrato ? contrato.slice(0, 7) : null,
      num: num && num !== '-' ? num : (sid && SJ[sid][7] ? String(SJ[sid][7]) : null), foto: sid && FOTOS.has(sid) ? Number(sid) : null,
      sofa: sid ? Number(sid) : null, tm: Number(tm), stats: sid ? melhorStats(sid) : null });
  }
  // clubes com elenco fraco no Transfermarkt: completa com o Sofascore
  if (lista.length < 18) {
    for (const id of (porClube[k.slice(1)] || [])) {
      if (usados.has(id)) continue;
      const j = SJ[id];
      const nasc = isoDeTs(j[4]);
      if (nasc < '2006-01-01') continue;
      const chave = nz(j[0]) + '|' + nasc;
      if (PRO.has(chave)) { dup++; continue; }
      if (lista.some((x) => dia(x.nasc) === dia(nasc) && semelhanca(x.nome, j[0]) >= 0.5)) continue;
      const det = (j[3] || '').split('/')[0];
      lista.push({ nome: j[0], pos: POS_SO[det] || POS_SO1[j[2]] || 'MC', nasc, nac: j[6] ? [pais(j[6])] : [], valor: j[10] ? j[10] / 1e6 : null,
        contrato: j[11] ? isoDeTs(j[11]).slice(0, 7) : null, num: j[7] ? String(j[7]) : null, foto: FOTOS.has(id) ? Number(id) : null,
        sofa: Number(id), tm: null, stats: melhorStats(id) });
      usados.add(id); soSofa++;
    }
  }
  saida[k] = lista;
}

// ---------- overall ----------
// pontuação bruta: força do clube + idade + valor + desempenho nas ligas de base; depois vira percentil
// e é mapeada para a escala do site (a maioria entre 50 e 62, poucas promessas acima de 68).
const CURVA = [[0, 44], [0.1, 49], [0.3, 53], [0.5, 56], [0.7, 59], [0.9, 63], [0.97, 67], [0.995, 71], [1, 74]];
const curva = (q) => { for (let i = 1; i < CURVA.length; i++) { const [a, x] = CURVA[i - 1], [b, y] = CURVA[i]; if (q <= b) return x + (y - x) * (q - a) / (b - a); } return 74; };
const brutos = [];
for (const [k, lista] of Object.entries(saida)) {
  const ref = REF[k] || 70;
  for (const p of lista) {
    let s = 0.55 * ref;
    const a = idade(p.nasc);
    s += Math.max(-3, Math.min(4.5, (a - 18) * 1.5));
    if (p.valor) s += Math.max(-1.5, Math.min(9, 4.2 * Math.log10(p.valor / 0.15)));
    const st = p.stats;
    if (st && st.j) {
      const conf = Math.min(1, st.j / 15);
      if (st.nota) s += Math.max(-3, Math.min(5, (st.nota - 6.8) * 6 * conf));
      s += Math.min(2.5, st.j / 10);
      if (st.ut === 2132) s += 1; // UEFA Youth League
    }
    if (p.pos === 'GOL') s -= 0.8;
    brutos.push([s, p]);
  }
}
brutos.sort((x, y) => x[0] - y[0]);
brutos.forEach(([, p], i) => {
  const q = brutos.length > 1 ? i / (brutos.length - 1) : 0.5;
  p.ovr = Math.round(curva(q));
});
for (const lista of Object.values(saida)) {
  lista.sort((x, y) => y.ovr - x.ovr);
  for (const p of lista) { total++; if (p.foto) comFoto++; if (p.stats) delete p.stats.ut; }
}

const out = {
  _sobre: 'Jogadores da base (nascidos em 2006 ou depois) dos clubes das 5 grandes ligas europeias e das Séries A e B. Fontes: Transfermarkt (elenco, posição, nascimento, nacionalidades, valor, contrato) e Sofascore (fotos e estatísticas nas ligas de base), dez/2026. ovr = overall na mesma escala dos profissionais. foto = id do Sofascore (public/fotos-base/<id>.webp).',
  atualizado: '2026-12-17',
  clubes: saida,
};
fs.mkdirSync('public', { recursive: true });
fs.writeFileSync('public/base-sub20.json', JSON.stringify(out));
console.log(`ok: ${Object.keys(saida).length} clubes, ${total} jogadores, ${comFoto} com foto, ${soSofa} vindos só do Sofascore, ${dup} ignorados (já no profissional ou repetidos)`);
const dist = {}; for (const [, p] of brutos) dist[p.ovr] = (dist[p.ovr] || 0) + 1;
console.log('distribuição do overall:', JSON.stringify(dist));
