// Carrega o data.json. Enquanto carrega (ou se der erro), mostra só a moldura da tela inicial.
import { useEffect, useState } from "react";
import { carregarDados } from "./logica/dados.js";
import { lerCotacaoSalva } from "./logica/cotacao.js";
import { carregarBase } from "./logica/base.js";
import { codigoDaUrl, linkUsaBase } from "./logica/compartilhar.js";
import Plantel from "./Plantel.jsx";
import DebugMotor from "./componentes/DebugMotor.jsx";

// Página escondida de calibração do motor: "/debug-motor" ou "?debug-motor"
const ehDebugMotor = () => typeof location !== "undefined" && (/\/debug-motor\/?$/.test(location.pathname) || new URLSearchParams(location.search).has("debug-motor"));
import { Moldura, COR_INICIO } from "./componentes/EscolhaClube.jsx";

// Algum plano salvo, carreira ou link aberto já usa jogadores da base (sub-20)? Aí a base é carregada antes de abrir
// o site (senão, só quando precisar: aba Base, "Incluir base", Lista de jogadores, carreira).
function precisaDaBase() {
  try {
    const ids = /-b(tm|sofa)\d|"base":\[\s*"/;
    if (ids.test(localStorage.getItem("plantel:v2") || "") || ids.test(localStorage.getItem("plantel:carreiras") || "")) return true;
  } catch (e) { /* sem localStorage */ }
  const cod = codigoDaUrl();
  return !!cod && linkUsaBase(cod);
}

export default function App() {
  const [estado, setEstado] = useState("carregando"); // "carregando" | "pronto" | "erro"

  useEffect(() => {
    carregarDados()
      .then(() => (precisaDaBase() ? carregarBase().catch((e) => console.warn("Base sub-20 indisponível:", e.message)) : null))
      .then(() => setEstado("pronto"))
      .catch((e) => { console.error(e); setEstado("erro"); });
  }, []);

  if (estado === "pronto") return ehDebugMotor() ? <DebugMotor /> : <Plantel />;

  return (
    <Moldura cor={COR_INICIO} cotacao={lerCotacaoSalva()}>
      {estado === "erro" && <p className="esc-rotulo">Não foi possível carregar os dados. Recarregue a página.</p>}
    </Moldura>
  );
}
