import { createContext, useContext, useEffect, useRef } from "react";
import { CampoData } from "./CampoData";
const ContextoErro = createContext("");

// Ícones exportados do Figma; preservamos suas dimensões originais.
export { ContextoErro };
const icones = {
  home: "86372.svg",
  calendar: "11fe7.svg",
  people: "f4b17.svg",
  alert: "92c23.svg",
  announcement: "d4b8b.svg",
  wallet: "c0a0f.svg",
  package: "6f869.svg",
  settings: "9d9cd.svg",
  search: "8009f.svg",
  bell: "90457.svg",
  arrow: "75f62.svg",
  reserve: "07a3a.svg",
  visitor: "caac2.svg",
  occurrence: "128b5.svg",
  money: "5c952.svg",
  quickReserve: "d1f9e.svg",
  quickVisitor: "27e95.svg",
  quickOccurrence: "98e43.svg",
  quickMoney: "dd31f.svg",
};
function Icone({ name: nome }) {
  return (
    <img
      className="icon"
      src={`/assets/${icones[nome] || icones.arrow}`}
      alt=""
    />
  );
}
export { Icone };
function Cartao({
  title: titulo,
  action: acao,
  children: conteudo,
  className: classeCss = "",
}) {
  return (
    <section className={`card ${classeCss}`}>
      {(titulo || acao) && (
        <div className="section-heading">
          <h2>{titulo}</h2>
          {acao}
        </div>
      )}
      {conteudo}
    </section>
  );
}
export { Cartao };
function Indicador({ children: conteudo }) {
  const texto = String(conteudo);
  const tom = /Resolvida|Confirmada|Ativo|ativo|Entrada|Retirada|Pago/.test(
    texto,
  )
    ? "green"
    : /Urgente|negado|Cancelada|Em atraso/.test(texto)
      ? "red"
      : /aberto|Aguardando/.test(texto)
        ? "amber"
        : "blue";
  return <span className={`badge ${tom}`}>● {conteudo}</span>;
}
export { Indicador };
function Campo({ label: rotulo, children: conteudo, ...propriedades }) {
  if (!conteudo && ["date", "datetime-local"].includes(propriedades.type)) {
    return <CampoData label={rotulo} {...propriedades} />;
  }
  return (
    <label className="field">
      <span>{rotulo}</span>
      {conteudo || <input {...propriedades} />}
    </label>
  );
}
export { Campo };
function EstadoVazio({ children: conteudo = "Nenhum registro por enquanto." }) {
  return <p className="empty">{conteudo}</p>;
}
export { EstadoVazio };
function Janela({
  title: titulo,
  children: conteudo,
  onClose: aoFechar,
  className: classeCss,
}) {
  const referencia = useRef(null);
  const erro = useContext(ContextoErro);
  useEffect(() => {
    const janela = referencia.current;
    janela.showModal();
    return () => janela.close();
  }, []);
  return (
    <dialog
      className={classeCss}
      ref={referencia}
      onCancel={aoFechar}
      onClick={(evento) => {
        if (evento.target === referencia.current) aoFechar();
      }}
    >
      <div className="section-heading">
        <h2>{titulo}</h2>
        <button className="icon-button" aria-label="Fechar" onClick={aoFechar}>
          ×
        </button>
      </div>
      {erro && (
        <p className="inset red" role="alert">
          {erro}
        </p>
      )}
      {conteudo}
    </dialog>
  );
}
export { Janela };
function IndicadorResumo({
  icon: icone,
  label: rotulo,
  value: valor,
  note: observacao,
  tone: tom = "blue",
  href: destino,
}) {
  const Elemento = destino ? "a" : "div";
  return (
    <Elemento
      className={`card metric${destino ? " metric-link" : ""}`}
      href={destino}
    >
      <span className={`icon-tile ${tom}`}>
        <Icone name={icone} />
      </span>
      <p>{rotulo}</p>
      <strong>{valor}</strong>
      <small>{observacao}</small>
    </Elemento>
  );
}
export { IndicadorResumo };
