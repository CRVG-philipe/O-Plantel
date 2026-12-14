import fs from "node:fs";
import { beforeAll, test } from "vitest";
import { D, carregarDados } from "../src/logica/dados.js";
import { criarEstado, simularDatas, totalDatas } from "../src/logica/simulacao/temporada.js";
import { concluirVirada, novaCarreira, prepararVirada } from "../src/logica/carreira/carreira.js";
import { sincronizarMundo } from "../src/logica/carreira/mundo.js";
import { escalarSozinho } from "../src/logica/escalacao.js";
beforeAll(async () => { globalThis.fetch = async (url) => ({ ok: true, json: async () => JSON.parse(fs.readFileSync("public/" + url, "utf8")) }); await carregarDados(); });
function rodar(lg, nome, n) {
  const k = D.CLUBS.find((c) => c.lg === lg && c.n === nome).k;
  let { car, plano } = novaCarreira({ club: k });
  for (let s = 1; s <= n; s++) {
    sincronizarMundo(car);
    escalarSozinho(plano, "o");
    const e0 = criarEstado(plano, { semente: 200 + s, semPrevisaoCopas: true });
    const t0 = Date.now();
    const e = simularDatas(e0, plano, totalDatas(e0));
    const t1 = Date.now();
    const pv = prepararVirada(car, e, plano);
    const t2 = Date.now();
    console.log(`L ${nome} T${s} ${e.liga} ${pv.pos}º/${pv.n} copas:[${Object.keys(e.copas).join(",")}] tit:[${[...pv.titLiga, ...pv.titCopas].join(",")}] obj:${car.objetivo.texto} conf:${car.confianca}->${pv.avaliacao.conf} caixa:${plano.budget}->${pv.caixaFinal} fin:${JSON.stringify(pv.fin)} contratos:${pv.contratos.length} apos:${pv.aposentadorias.length} ofertas:${pv.ofertas.length} prox:${pv.proximaLiga} sim:${t1 - t0}ms virada:${t2 - t1}ms`);
    const r = concluirVirada(car, pv, { renovar: new Set(pv.contratos.filter((c) => c.padrao).map((c) => c.p.id)), promover: new Set(), novoClube: pv.avaliacao.demitido ? pv.ofertas[0]?.k : null }, plano);
    car = r.car; plano = r.plano;
  }
  sincronizarMundo(null);
}
test("dbg", () => { rodar("ENG", "Arsenal", 3); rodar("BRB", "Criciúma", 3); rodar("BRA", "Flamengo", 2); });
