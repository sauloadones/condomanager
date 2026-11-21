import { useState } from "react";
import { requisitarApi, formatarData, iniciais } from "../api";
import { Indicador, Cartao, EstadoVazio, Campo, Janela } from "../componentes";
function Comunicados({
  data: dados,
  user: usuario,
  run: executar,
  busy: processando,
  search: busca,
}) {
  const [filtro, definirFiltro] = useState("Todas");
  const [tipoRegistro, definirTipoRegistro] = useState("Aviso");
  const registros = (dados.announcements || []).filter(
    (elemento) =>
      (filtro === "Todas" || elemento.kind === filtro) &&
      `${elemento.title} ${elemento.content}`
        .toLowerCase()
        .includes(busca.toLowerCase()),
  );
  return (
    <div className={usuario.role === "sindico" ? "two-columns" : ""}>
      <Cartao
        title="Publicações"
        action={
          <select
            aria-label="Filtrar publicações"
            value={filtro}
            onChange={(evento) => definirFiltro(evento.target.value)}
          >
            {["Todas", "Aviso", "Enquete", "Urgente"].map((elemento) => (
              <option key={elemento}>{elemento}</option>
            ))}
          </select>
        }
      >
        <div className="stack">
          {registros.map((item) => (
            <article className="publication" key={item.id}>
              <Indicador>{item.kind}</Indicador>
              <h3>{item.title}</h3>
              <p className="preserve-lines">{item.content}</p>
              <small>
                {formatarData(item.created_at)} · Todos os moradores
              </small>
              {item.kind === "Enquete" && (
                <div className="poll">
                  {item.options.map((opcao, indice) => (
                    <button
                      key={indice}
                      disabled={
                        processando ||
                        item.my_vote !== null ||
                        usuario.role === "portaria"
                      }
                      className={item.my_vote === indice ? "chosen" : ""}
                      onClick={() =>
                        executar(
                          () =>
                            requisitarApi(`/announcements/${item.id}/vote`, {
                              method: "POST",
                              data: {
                                option: indice,
                              },
                            }),
                          "Voto registrado.",
                        )
                      }
                    >
                      <span>
                        {opcao} {item.my_vote === indice && "✓"}
                      </span>
                      <span>
                        {item.votes.find(
                          (valorItem) => valorItem.option_index === indice,
                        )?.total || 0}{" "}
                        votos
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </article>
          ))}
          {!registros.length && <EstadoVazio />}
        </div>
      </Cartao>
      {usuario.role === "sindico" && (
        <Cartao title="Nova comunicação">
          <form
            onSubmit={async (evento) => {
              evento.preventDefault();
              const formulario = evento.currentTarget;
              const valores = Object.fromEntries(new FormData(formulario));
              const sucesso = await executar(
                () =>
                  requisitarApi("/announcements", {
                    method: "POST",
                    data: {
                      ...valores,
                      kind: tipoRegistro,
                      options:
                        valores.options
                          ?.split("\n")
                          .map((situacao) => situacao.trim())
                          .filter(Boolean) || [],
                    },
                  }),
                "Comunicação publicada.",
              );
              if (sucesso) {
                formulario.reset();
                definirTipoRegistro("Aviso");
              }
            }}
          >
            <Campo label="Tipo">
              <select
                value={tipoRegistro}
                onChange={(evento) => definirTipoRegistro(evento.target.value)}
              >
                {["Aviso", "Enquete", "Urgente"].map((elemento) => (
                  <option key={elemento}>{elemento}</option>
                ))}
              </select>
            </Campo>
            <Campo
              label="Título"
              name="title"
              required
              placeholder="Digite o título da publicação"
              maxLength={150}
            />
            <Campo label="Mensagem">
              <textarea
                name="content"
                rows={5}
                required
                maxLength={4000}
                placeholder="Escreva a mensagem para os moradores…"
              />
            </Campo>
            {tipoRegistro === "Enquete" && (
              <Campo label="Opções (uma por linha, de 2 a 6)">
                <textarea name="options" rows={4} required />
              </Campo>
            )}
            <Campo label="Público" value="Todos os moradores" readOnly />
            <p className="inset blue">
              A publicação aparece no aplicativo. Notificações push ainda não
              estão integradas.
            </p>
            <button className="primary full" disabled={processando}>
              Publicar comunicação
            </button>
          </form>
        </Cartao>
      )}
    </div>
  );
}
export { Comunicados };
function Moradores({
  data: dados,
  run: executar,
  busy: processando,
  search: busca,
}) {
  const [janelaAberta, definirJanelaAberta] = useState("");
  const [aba, definirAba] = useState("Moradores");
  const [filtrosMorador, definirFiltrosMorador] = useState({});
  const filtroMorador = filtrosMorador[aba] || "";
  const registros = (dados.residents || []).filter(
    (elemento) =>
      (!filtroMorador || String(elemento.id) === filtroMorador) &&
      `${elemento.name} ${elemento.unit} ${elemento.email}`
        .toLowerCase()
        .includes(busca.toLowerCase()),
  );
  const moradores = dados.residents || [];
  const abas = ["Moradores", "Dependentes", "Veículos", "Animais", "Histórico"];
  const tipoPorAba = {
    Dependentes: "Dependente",
    Veículos: "Veículo",
    Animais: "Animal",
  };
  const tipoRegistro = aba === "Moradores" ? "Morador" : tipoPorAba[aba];
  const detalhes = moradores
    .flatMap((pessoa) =>
      (pessoa.details || []).map((item) => ({
        ...item,
        residentId: pessoa.id,
        residentName: pessoa.name,
        unit: pessoa.unit,
      })),
    )
    .filter(
      (item) =>
        (!filtroMorador || String(item.residentId) === filtroMorador) &&
        (aba === "Histórico" || item.kind === tipoPorAba[aba]) &&
        `${item.content} ${item.residentName} ${item.unit}`
          .toLowerCase()
          .includes(busca.toLowerCase()),
    );
  return (
    <>
      <div className="tabs">
        {abas.map((valor) => (
          <button
            key={valor}
            className={aba === valor ? "selected" : ""}
            onClick={() => definirAba(valor)}
          >
            {valor}
          </button>
        ))}
      </div>
      <Cartao className="between">
        <p className="muted">
          {aba === "Moradores"
            ? "Cadastre moradores e use o filtro abaixo para consultar um cadastro."
            : aba === "Histórico"
              ? "Consulte o histórico de todos os registros."
              : `Consulte todos os registros e cadastre ${aba.toLowerCase()} nesta aba.`}
        </p>
        {tipoRegistro && (
          <button
            className="primary"
            disabled={processando}
            onClick={() => definirJanelaAberta(tipoRegistro)}
          >
            ＋ Cadastrar {tipoRegistro.toLowerCase()}
          </button>
        )}
      </Cartao>
      <Cartao>
        <Campo label="Filtrar por morador">
          <select
            value={filtroMorador}
            onChange={(evento) =>
              definirFiltrosMorador((filtros) => ({
                ...filtros,
                [aba]: evento.target.value,
              }))
            }
          >
            <option value="">Todos os moradores</option>
            {moradores.map((pessoa) => (
              <option key={pessoa.id} value={pessoa.id}>
                {pessoa.name} · Unidade {pessoa.unit}
              </option>
            ))}
          </select>
        </Campo>
      </Cartao>
      <Cartao
        title={aba === "Moradores" ? "Moradores ativos" : aba}
        action={
          <small>
            {aba === "Moradores" ? registros.length : detalhes.length} registros
          </small>
        }
      >
        <div className="stack">
          {aba === "Moradores" ? (
            <>
              {registros.map((pessoa) => (
                <div key={pessoa.id} className="resident-row">
                  <span className="avatar">{iniciais(pessoa.name)}</span>
                  <div>
                    <strong>{pessoa.name}</strong>
                    <small>Unidade {pessoa.unit}</small>
                    <small>{pessoa.email}</small>
                  </div>
                  <Indicador>Ativo</Indicador>
                </div>
              ))}
              {!registros.length && (
                <EstadoVazio>Nenhum morador encontrado.</EstadoVazio>
              )}
            </>
          ) : (
            <>
              {detalhes.map((detalhe) => (
                <div className="inset" key={detalhe.id}>
                  <strong>{detalhe.content}</strong>
                  <small>
                    {detalhe.residentName} · Unidade {detalhe.unit}
                  </small>
                  <small>
                    {aba === "Histórico" && `${detalhe.kind} · `}
                    {formatarData(detalhe.created_at)}
                  </small>
                </div>
              ))}
              {!detalhes.length && (
                <EstadoVazio>Nenhum registro encontrado nesta aba.</EstadoVazio>
              )}
            </>
          )}
        </div>
      </Cartao>
      {janelaAberta && (
        <Janela
          title={
            janelaAberta === "Morador"
              ? "Cadastrar morador"
              : `Adicionar ${janelaAberta.toLowerCase()}`
          }
          onClose={() => definirJanelaAberta("")}
        >
          <form
            onSubmit={async (evento) => {
              evento.preventDefault();
              const valores = Object.fromEntries(
                new FormData(evento.currentTarget),
              );
              await executar(async () => {
                await requisitarApi(
                  janelaAberta === "Morador"
                    ? "/residents"
                    : `/residents/${valores.resident_id}/details`,
                  {
                    method: "POST",
                    data:
                      janelaAberta === "Morador"
                        ? valores
                        : {
                            kind: janelaAberta,
                            content:
                              janelaAberta === "Veículo"
                                ? `Modelo: ${valores.model.trim()} · Placa: ${valores.plate.trim().toUpperCase()} · Vaga: ${valores.parking_space.trim()} · Cor: ${valores.color.trim()}`
                                : valores.content,
                          },
                  },
                );
                if (janelaAberta === "Morador") {
                  definirAba("Moradores");
                }
                definirJanelaAberta("");
              }, "Cadastro salvo.");
            }}
          >
            {janelaAberta === "Morador" ? (
              <>
                <Campo label="Nome completo" name="name" required />
                <Campo label="E-mail" name="email" type="email" required />
                <Campo
                  label="Unidade"
                  name="unit"
                  placeholder="B-304"
                  required
                  maxLength={30}
                />
                <Campo
                  label="Senha inicial (mínimo 10 caracteres)"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  minLength={10}
                  required
                />
              </>
            ) : (
              <>
                <Campo label="Morador responsável">
                  <select name="resident_id" defaultValue="" required>
                    <option value="" disabled>
                      Selecione o responsável por este cadastro
                    </option>
                    {moradores.map((pessoa) => (
                      <option key={pessoa.id} value={pessoa.id}>
                        {pessoa.name} · Unidade {pessoa.unit}
                      </option>
                    ))}
                  </select>
                </Campo>
                {!moradores.length && (
                  <p>
                    Cadastre um morador na aba Moradores para poder vincular um
                    responsável.
                  </p>
                )}
                {janelaAberta === "Veículo" ? (
                  <>
                    <Campo
                      label="Modelo"
                      name="model"
                      placeholder="Ex.: Honda Civic"
                      required
                      maxLength={100}
                    />
                    <Campo
                      label="Placa"
                      name="plate"
                      placeholder="Ex.: ABC1D23"
                      required
                      maxLength={10}
                    />
                    <Campo
                      label="Vaga"
                      name="parking_space"
                      placeholder="Ex.: Garagem 1 · Vaga 24"
                      required
                      maxLength={50}
                    />
                    <Campo
                      label="Cor"
                      name="color"
                      placeholder="Ex.: Prata"
                      required
                      maxLength={40}
                    />
                  </>
                ) : (
                  <Campo
                    label="Descrição"
                    name="content"
                    placeholder="Nome e informações"
                    required
                    maxLength={500}
                  />
                )}
              </>
            )}
            <button
              className="primary"
              disabled={
                processando || (janelaAberta !== "Morador" && !moradores.length)
              }
            >
              Salvar cadastro
            </button>
          </form>
        </Janela>
      )}
    </>
  );
}
export { Moradores };
