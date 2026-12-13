// Moldura das páginas de ferramenta (Comparar e Amistoso): topo fixo com "voltar", título, abas (opcional), conteúdo
// e o rodapé do site. Mesmo visual da página do simulador (classes simp-*).
import Rodape from "./Rodape.jsx";

export default function Pagina({ id, app, titulo, sub, icone, abas = null, aba, onAba, children, acoes = null }) {
  const indice = abas ? Math.max(0, abas.findIndex(([k]) => k === aba)) : 0;
  return (
    <div className="simp pag" id={id}>
      <header className="simp-topo">
        <div className="col">
          <div className="simp-barra">
            <button className="simp-voltar" id="pag-voltar" onClick={app.fecharPagina} aria-label="Voltar">
              <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
              <span>{app.plano ? "Plano" : "Voltar"}</span>
            </button>
            {icone && <span className="pag-icone" aria-hidden="true">{icone}</span>}
            <div className="simp-titulo">
              <span className="simp-titulo-l"><b>{titulo}</b></span>
              {sub && <span>{sub}</span>}
            </div>
          </div>
          {abas && (
            <div className="tabs simp-abas" role="tablist" style={{ "--i": indice, "--n": abas.length }}>
              <span className="ind" aria-hidden="true"></span>
              {abas.map(([k, nome]) => <button key={k} role="tab" id={"pag-aba-" + k} aria-selected={aba === k} onClick={() => onAba(k)}>{nome}</button>)}
            </div>
          )}
        </div>
      </header>
      <main className="col simp-main">{children}</main>
      <Rodape cotacao={app.cotacao} />
      {acoes && <div className="simp-acoes"><div className="col simp-acoes-in">{acoes}</div></div>}
    </div>
  );
}

export const IconeComparar = ({ z = 20 }) => (
  <svg viewBox="0 0 24 24" width={z} height={z} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 4v16M16 4v16M4 8h8M12 16h8" /></svg>
);
export const IconeBola = ({ z = 20 }) => (
  <svg viewBox="0 0 24 24" width={z} height={z} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="9" /><path d="M12 7.5l4 2.9-1.5 4.6h-5L8 10.4z" /><path d="M12 3v4.5M16 10.4l4.3-1.4M14.5 15l2.7 3.7M9.5 15l-2.7 3.7M8 10.4 3.7 9" /></svg>
);
