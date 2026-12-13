// Painel "Compartilhar plano": o link do plano e a imagem para redes sociais (Feed 4:5 ou Stories 9:16).
// Duas imagens: "Time" (campinho, números e os primeiros que chegam/saem) e "Chegam e saem" (todos, com valores).
// O link leva o plano inteiro no endereço (logica/compartilhar.js); a imagem é desenhada num canvas
// (logica/imagemPlano.js) e pode ser baixada ou enviada pelo menu de compartilhar do celular.
import { useEffect, useMemo, useRef, useState } from "react";
import { D } from "../../logica/dados.js";
import { dadosDoCartao, linkDoPlano } from "../../logica/compartilhar.js";
import { FORMATOS, TIPOS_IMAGEM, paraBlob } from "../../logica/imagemPlano.js";
import { nomeDoPlano } from "../../logica/planos.js";
import { norm } from "../../logica/formato.js";
import { Cabecalho } from "../Painel.jsx";
import { Escudo } from "../Imagens.jsx";

export const IconeCompartilhar = ({ z = 18 }) => (
  <svg viewBox="0 0 24 24" width={z} height={z} aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 15V3.5M7.5 8 12 3.5 16.5 8" /><path d="M5 12.5v6A2.5 2.5 0 0 0 7.5 21h9a2.5 2.5 0 0 0 2.5-2.5v-6" />
  </svg>
);

// O navegador consegue mandar arquivos pelo menu de compartilhar (celular, alguns computadores)?
const podeEnviarArquivo = (arq) => { try { return !!navigator.canShare?.({ files: [arq] }); } catch (e) { return false; } };

export default function PainelCompartilhar({ app }) {
  const { plano, planoId } = app, c = D.CL[plano.club];
  const nomePlano = nomeDoPlano(planoId, plano);
  const link = useMemo(() => linkDoPlano(plano, c.criado ? app.times[plano.club] : null), [plano, c, app.times]);
  const dados = useMemo(() => dadosDoCartao(plano, { nomePlano, criterio: app.criterio }), [plano, nomePlano, app.criterio]);
  const arquivo = `plantel-${norm(c.n).replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "")}-${D.LG[c.lg].plan.replace("/", "-")}`;

  // ---------- link ----------
  const campo = useRef(null);
  const [copiado, setCopiado] = useState(false);
  const copiarLink = () => {
    const ok = () => { setCopiado(true); app.aviso("Link copiado"); };
    const manual = () => { campo.current?.select(); app.aviso("Selecione e copie o link"); };
    try { navigator.clipboard.writeText(link).then(ok, manual); } catch (e) { manual(); }
  };
  const enviarLink = () => navigator.share({ title: `Meu plano do ${c.n}`, text: `${c.n} ${D.LG[c.lg].plan}: ${nomePlano} no Plantel`, url: link }).catch(() => {});

  // ---------- imagem ----------
  const [formato, setFormato] = useState("feed");
  const [tipo, setTipo] = useState("time"); // "time" ou "mov" (chegam e saem)
  const T = TIPOS_IMAGEM[tipo];
  const nomeArquivo = `${arquivo}-${T.arquivo}-${formato}.png`;
  const [img, setImg] = useState({ estado: "desenhando", url: null, arq: null });
  useEffect(() => {
    let vivo = true, url = null;
    setImg((x) => ({ ...x, estado: "desenhando" }));
    (async () => {
      try {
        const tela = await T.desenhar(dados, formato);
        if (!vivo) return;
        if (!tela) return setImg({ estado: "sem-canvas", url: null, arq: null });
        const blob = await paraBlob(tela);
        if (!vivo) return;
        url = URL.createObjectURL(blob);
        const arq = typeof File === "function" ? new File([blob], nomeArquivo, { type: "image/png" }) : null;
        setImg({ estado: "pronta", url, arq });
      } catch (e) {
        if (vivo) setImg({ estado: "erro", url: null, arq: null });
      }
    })();
    return () => { vivo = false; if (url) URL.revokeObjectURL(url); };
  }, [dados, formato, T, nomeArquivo]);

  const baixar = () => {
    if (!img.url) return;
    const a = document.createElement("a");
    a.href = img.url;
    a.download = nomeArquivo;
    document.body.appendChild(a);
    a.click();
    a.remove();
    app.aviso("Imagem baixada");
  };
  const enviarImagem = () => navigator.share({ files: [img.arq], title: `Meu plano do ${c.n}`, text: `Monte o seu: ${link}` }).catch(() => {});
  const F = FORMATOS[formato];

  return (
    <>
      <Cabecalho icone={<Escudo k={plano.club} z={48} />} titulo="Compartilhar plano" sub={`${c.n} ${D.LG[c.lg].plan} · ${nomePlano}`} onFechar={app.fecharPainel} />

      <section className="comp-sec" aria-labelledby="comp-link-tit">
        <h4 id="comp-link-tit">Link do plano</h4>
        <p className="mute comp-nota">Quem abrir vê o seu plano (elenco, chegadas, saídas, time e caixa) e pode salvar uma cópia para mexer.</p>
        <div className="comp-link">
          <input id="link-plano" ref={campo} type="text" readOnly value={link} aria-label="Link do plano" onFocus={(e) => e.target.select()} />
          <button className={"btn pri" + (copiado ? " comp-ok" : "")} id="copiar-link" onClick={copiarLink}>{copiado ? "Copiado ✓" : "Copiar link"}</button>
        </div>
        {typeof navigator !== "undefined" && navigator.share && (
          <button className="btn comp-enviar" id="enviar-link" onClick={enviarLink}>Enviar link…</button>
        )}
      </section>

      <section className="comp-sec" aria-labelledby="comp-img-tit">
        <h4 id="comp-img-tit">Imagem para redes sociais</h4>
        <div className="comp-img-cab">
          <div className="seg" role="group" aria-label="O que a imagem mostra">
            {Object.entries(TIPOS_IMAGEM).map(([k, x]) => (
              <button key={k} id={"img-tipo-" + k} aria-pressed={tipo === k} onClick={() => setTipo(k)}>{x.nome}</button>
            ))}
          </div>
          <div className="seg" role="group" aria-label="Formato da imagem">
            {Object.entries(FORMATOS).map(([k, f]) => (
              <button key={k} id={"img-" + k} aria-pressed={formato === k} onClick={() => setFormato(k)}>{f.nome} <span className="mute">{f.sub}</span></button>
            ))}
          </div>
        </div>
        <div className={"comp-previa comp-" + formato + (img.estado === "desenhando" ? " carregando" : "")} style={{ aspectRatio: `${F.w} / ${F.h}` }}>
          {img.url && <img id="img-previa" src={img.url} alt={`Imagem do plano do ${c.n}: ${T.nome} (${F.nome})`} />}
          {img.estado === "desenhando" && <span className="comp-msg">Desenhando a imagem…</span>}
          {img.estado === "sem-canvas" && <span className="comp-msg">Este navegador não consegue desenhar a imagem. O link funciona normalmente.</span>}
          {img.estado === "erro" && <span className="comp-msg">Não deu para gerar a imagem. Tente de novo em outro formato.</span>}
        </div>
        <div className="acts comp-acoes">
          <button className="btn pri" id="baixar-imagem" disabled={img.estado !== "pronta"} onClick={baixar}>Baixar imagem</button>
          {img.arq && podeEnviarArquivo(img.arq) ? (
            <button className="btn" id="enviar-imagem" onClick={enviarImagem}>Enviar imagem…</button>
          ) : (
            <button className="btn" id="copiar-link-2" onClick={copiarLink}>Copiar link</button>
          )}
        </div>
        <p className="mute comp-nota">
          {tipo === "time" ? "O time titular, os números do plano e os primeiros que chegam e saem." : "Todos que chegam e saem, com os valores e o caixa."}
          {" "}{F.w}×{F.h} px, em PNG. Dica: poste as duas imagens juntas (carrossel) e coloque o link na legenda.
        </p>
      </section>
    </>
  );
}
