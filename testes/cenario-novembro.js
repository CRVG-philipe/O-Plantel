// Cenário de 22/11/2026: o Brasileirão ainda tinha 2–3 rodadas, o rebaixamento estava em aberto e os playoffs da
// Série B não tinham sido jogados. Os dados reais (public/) já têm tudo isso definido (atualização de 13/12/2026),
// mas os testes da tela "Escolher" / "Simular" das vagas em aberto e das finais precisam de pendências.
// reabrirBrasileirao(acesso, atual) muda os objetos recebidos (use uma cópia ou devolva o original depois).
// reabrirFinais(copas) tira o resultado real das finais de 2026 (voltam a ser "Simular" / "Escolher campeão").

// [clube, j, v, e, d, gp, gc, pts]: a tabela real de 22/11/2026
const TABELA_BRA_22_11 = [
  ["T5981", 36, 24, 8, 4, 74, 31, 80], ["T1963", 36, 21, 11, 4, 64, 26, 74], ["T1954", 36, 20, 6, 10, 59, 50, 66],
  ["T1961", 36, 18, 9, 9, 57, 42, 63], ["T1967", 36, 16, 9, 11, 56, 47, 57], ["T1955", 36, 14, 12, 10, 50, 46, 54],
  ["T1977", 35, 14, 9, 12, 44, 40, 51], ["T1999", 36, 14, 8, 14, 46, 41, 50], ["T1968", 35, 13, 11, 11, 51, 49, 50],
  ["T1974", 36, 13, 8, 15, 47, 52, 47], ["T1982", 36, 12, 9, 15, 41, 52, 45], ["T1981", 35, 12, 8, 15, 39, 40, 44],
  ["T1958", 35, 11, 9, 15, 46, 57, 42], ["T1962", 35, 11, 8, 16, 37, 52, 41], ["T21982", 36, 10, 11, 15, 39, 49, 41],
  ["T1957", 35, 10, 10, 15, 40, 42, 40], ["T1966", 35, 9, 11, 15, 39, 44, 38], ["T5926", 35, 9, 11, 15, 38, 47, 38],
  ["T2012", 36, 7, 11, 18, 41, 61, 32], ["T21845", 36, 4, 9, 23, 34, 74, 21],
];

export function reabrirBrasileirao(acesso, atual) {
  const par = (de, tipo) => acesso.pares.find((p) => p.de === de && p.tipo === tipo);
  Object.assign(par("BRA", "rebaixamento"), {
    confirmados: ["T21845"],
    pendentes: { vagas: 3, candidatos: ["T2012", "T1957", "T5926", "T1966", "T21982", "T1962"] },
  });
  Object.assign(par("BRB", "acesso"), {
    confirmados: ["T135514", "T1980"],
    pendentes: { vagas: 2, playoffs: [["T2021", "T7314"], ["T2020", "T1984"]] },
  });
  if (atual) atual.BRA.tabela = TABELA_BRA_22_11.map(([k, j, v, e, d, gp, gc, pts]) => ({ k, j, v, e, d, gp, gc, pts }));
}

export function reabrirFinais(copas) {
  for (const f of copas.copas.LIB.pendentes) delete f.resultado;
}
