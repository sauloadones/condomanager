import { useEffect, useState } from "react";
import { requisitarApi, formatarDataHora, estaNoPeriodo } from "../api";
import { Indicador, Cartao, EstadoVazio, Campo, Janela } from "../componentes";
function usarRelogioVisita() {
  const [agora, definirAgora] = useState(Date.now);
  useEffect(() => {
    const temporizador = setInterval(() => definirAgora(Date.now()), 1000);
    return () => clearInterval(temporizador);
  }, []);
  return agora;
}
function Visitantes({
  data: dados,
  run: executar,
  busy: processando,
  user: usuario,
  go: navegar,
  search: busca,
}) {
  const [autorizacaoAberta, definirAutorizacaoAberta] = useState(false);
  const [visitaParaCancelar, definirVisitaParaCancelar] = useState(null);
  const agora = usarRelogioVisita();
  if (usuario.role === "sindico") {
    return (
      <AtendimentoVisitantes
        data={dados}
        run={executar}
        busy={processando}
        user={usuario}
        now={agora}
      />
    );
  }
  return (
    <>
      <Cartao
        title="Minhas autorizações"
        action={
          <button
            className="primary"
            onClick={() => definirAutorizacaoAberta(true)}
          >
            Nova autorização
          </button>
        }
      >
        <div className="stack">
          {(dados.visitors || [])
            .filter((elemento) =>
              elemento.name.toLowerCase().includes(busca.toLowerCase()),
            )
            .map((item) => (
              <article className="publication" key={item.id}>
                <div className="between">
                  <h3>{item.name}</h3>
                  <Indicador>{item.status}</Indicador>
                </div>
                <p>
                  {formatarDataHora(item.starts_at)} até{" "}
                  {formatarDataHora(item.ends_at)}
                </p>
                <p>
                  Código de consulta: <strong>{item.code}</strong>
                </p>
                <small>
                  O convite não substitui a conferência presencial do documento.
                </small>
                {["Autorizado", "Aguardando decisão"].includes(item.status) &&
                  !estaNoPeriodo(item.starts_at, item.ends_at, agora) && (
                    <p className="inset amber">
                      Fora do período autorizado. Não é possível confirmar a
                      chegada nem liberar a entrada.
                    </p>
                  )}
                {["Autorizado", "Aguardando decisão"].includes(item.status) &&
                  estaNoPeriodo(item.starts_at, item.ends_at, agora) &&
                  Boolean(item.requires_confirmation) &&
                  !item.confirmed && (
                    <div>
                      <p>
                        {item.confirmation_requested
                          ? "A portaria solicita que você confirme a chegada."
                          : "Confirme somente quando o visitante chegar."}
                      </p>
                      <button
                        disabled={processando}
                        onClick={() =>
                          executar(
                            () =>
                              requisitarApi(`/visitors/${item.id}/confirm`, {
                                method: "POST",
                              }),
                            "Chegada confirmada.",
                          )
                        }
                      >
                        Confirmar chegada
                      </button>
                    </div>
                  )}
                {Boolean(item.confirmed) && item.status !== "Cancelada" && (
                  <p
                    className={
                      estaNoPeriodo(item.starts_at, item.ends_at, agora)
                        ? "success-text"
                        : "muted"
                    }
                  >
                    {estaNoPeriodo(item.starts_at, item.ends_at, agora)
                      ? "Chegada confirmada pelo morador."
                      : "Confirmação registrada anteriormente. Ela não prorroga a validade da visita."}
                  </p>
                )}
                {["Autorizado", "Aguardando decisão"].includes(item.status) && (
                  <button
                    className="danger"
                    disabled={processando}
                    onClick={() => definirVisitaParaCancelar(item)}
                  >
                    Cancelar visita
                  </button>
                )}
              </article>
            ))}
          {!dados.visitors?.length && <EstadoVazio />}
        </div>
      </Cartao>
      {visitaParaCancelar && (
        <Janela
          title="Cancelar visita?"
          onClose={() => definirVisitaParaCancelar(null)}
        >
          <p>
            A autorização de {visitaParaCancelar.name} será cancelada e não
            poderá mais ser usada para entrar no condomínio.
          </p>
          <button
            className="danger"
            disabled={processando}
            onClick={() =>
              executar(async () => {
                await requisitarApi(`/visitors/${visitaParaCancelar.id}`, {
                  method: "DELETE",
                });
                definirVisitaParaCancelar(null);
              }, "Visita cancelada.")
            }
          >
            Confirmar cancelamento
          </button>
        </Janela>
      )}
      {autorizacaoAberta && (
        <Janela
          title="Nova autorização"
          onClose={() => definirAutorizacaoAberta(false)}
        >
          <form
            onSubmit={async (evento) => {
              evento.preventDefault();
              const formulario = evento.currentTarget;
              const valores = Object.fromEntries(new FormData(formulario));
              if (
                await executar(
                  () =>
                    requisitarApi("/visitors", {
                      method: "POST",
                      data: {
                        ...valores,
                        requires_confirmation:
                          valores.requires_confirmation === "on",
                      },
                    }),
                  "Autorização criada. Compartilhe o código com seu visitante.",
                )
              )
                definirAutorizacaoAberta(false);
            }}
          >
            <Campo label="Nome completo do visitante" name="name" required />
            <Campo
              label="Documento a conferir na portaria"
              name="document"
              required
              maxLength={40}
            />
            <Campo
              label="Início da visita (horário de Brasília)"
              name="starts_at"
              type="datetime-local"
              required
            />
            <Campo
              label="Fim da visita (horário de Brasília)"
              name="ends_at"
              type="datetime-local"
              required
            />
            <label className="check inset">
              <input
                name="requires_confirmation"
                type="checkbox"
                defaultChecked
              />
              Exigir minha confirmação na chegada
            </label>
            <p className="muted">
              Convite individual, de uso único, válido por até 24 horas. O
              código é gerado aqui; não há envio automático por e-mail ou
              WhatsApp.
            </p>
            <button className="primary full" disabled={processando}>
              Gerar convite seguro
            </button>
          </form>
        </Janela>
      )}
    </>
  );
}
export { Visitantes };
function AtendimentoVisitantes({
  data: dados,
  run: executar,
  busy: processando,
  user: usuario,
  now: agora,
}) {
  const [selecionado, definirSelecionado] = useState(null);
  const [cadastroAberto, definirCadastroAberto] = useState(false);
  const [identificadorVisitante, definirIdentificadorVisitante] = useState("");
  const disponiveis = (dados["visitor-receptions"] || []).filter(
    (item) => item.status === "Autorizado" && !item.has_photo,
  );
  const escolhido = disponiveis.find(
    (item) => String(item.id) === identificadorVisitante,
  );
  const [situacao, definirSituacao] = useState("");
  const [filtroMorador, definirFiltroMorador] = useState("");
  const registros = (dados["visitor-receptions"] || []).filter(
    (item) =>
      (!situacao || item.status === situacao) &&
      (!filtroMorador || String(item.user_id) === filtroMorador),
  );
  return (
    <>
      <Cartao
        title="Visitantes e solicitações de acesso"
        action={
          <button
            disabled={processando}
            onClick={() => executar(async () => {}, "Lista atualizada.")}
          >
            Atualizar lista
          </button>
        }
      >
        <Campo label="Filtrar por morador">
          <select
            value={filtroMorador}
            onChange={(evento) => definirFiltroMorador(evento.target.value)}
          >
            <option value="">Todos os moradores</option>
            {(dados["package-residents"] || []).map((pessoa) => (
              <option key={pessoa.id} value={pessoa.id}>
                {pessoa.name} · Unidade {pessoa.unit}
              </option>
            ))}
          </select>
        </Campo>
        <Campo label="Filtrar por situação">
          <select
            value={situacao}
            onChange={(evento) => definirSituacao(evento.target.value)}
          >
            <option value="">Todas as situações</option>
            {[
              "Aguardando decisão",
              "Autorizado",
              "Entrada registrada",
              "Acesso negado",
              "Cancelada",
            ].map((valor) => (
              <option key={valor}>{valor}</option>
            ))}
          </select>
        </Campo>
        <div className="stack">
          {registros.map((item) => (
            <article className="publication" key={item.id}>
              <div className="between">
                <h3>{item.name}</h3>
                <Indicador>{item.status}</Indicador>
              </div>
              <p>
                {item.resident} · Unidade {item.unit}
              </p>
              <small>
                {item.has_photo
                  ? "Registrado na recepção"
                  : "Convite do morador"}
              </small>
              <p>{item.purpose}</p>
              {!estaNoPeriodo(item.starts_at, item.ends_at, agora) &&
                ["Autorizado", "Aguardando decisão"].includes(item.status) && (
                  <div className="inset amber">
                    <p>Fora do período autorizado pelo morador.</p>
                    <button
                      disabled={processando}
                      onClick={() =>
                        executar(
                          async () => {},
                          "Autorizações consultadas novamente.",
                        )
                      }
                    >
                      Atualizar acesso
                    </button>
                  </div>
                )}
              <p className={item.confirmed ? "success-text" : "muted"}>
                {item.confirmed
                  ? estaNoPeriodo(item.starts_at, item.ends_at, agora)
                    ? "Visita confirmada pelo morador"
                    : "Confirmação anterior registrada · fora do período autorizado"
                  : item.requires_confirmation
                    ? "Aguardando confirmação do morador"
                    : "Confirmação adicional não exigida pelo morador"}
              </p>
              {item.entered_at && (
                <p>
                  Entrada: {formatarDataHora(item.entered_at)}{" "}
                  {item.status !== "Entrada registrada" &&
                    "(aguardando liberação)"}
                </p>
              )}
              {item.exited_at && (
                <p>Saída: {formatarDataHora(item.exited_at)}</p>
              )}
              {item.has_photo ? (
                <button onClick={() => definirSelecionado(item)}>
                  {[
                    "Entrada registrada",
                    "Acesso negado",
                    "Cancelada",
                  ].includes(item.status)
                    ? "Consultar acesso"
                    : "Analisar acesso"}
                </button>
              ) : (
                item.status === "Autorizado" && (
                  <button
                    onClick={() => {
                      definirIdentificadorVisitante(String(item.id));
                      definirCadastroAberto(true);
                    }}
                  >
                    Autorizar acesso
                  </button>
                )
              )}
              {item.status === "Entrada registrada" &&
                item.entered_at &&
                !item.exited_at && (
                  <form
                    onSubmit={async (evento) => {
                      evento.preventDefault();
                      await executar(
                        () =>
                          requisitarApi(`/visitor-receptions/${item.id}/exit`, {
                            method: "PATCH",
                          }),
                        "Saída registrada.",
                      );
                    }}
                  >
                    <small>
                      O horário será registrado automaticamente ao confirmar.
                    </small>
                    <button disabled={processando}>Confirmar saída</button>
                  </form>
                )}
            </article>
          ))}
          {!registros.length && (
            <EstadoVazio>
              Nenhum visitante encontrado para os filtros selecionados.
            </EstadoVazio>
          )}
        </div>
      </Cartao>
      {cadastroAberto && (
        <Janela
          title="Autorizar acesso · Registrar visitante"
          onClose={() => definirCadastroAberto(false)}
        >
          <p>
            Selecione um visitante cadastrado pelo morador e adicione a foto.
            Depois, confira os dados e permita ou negue o acesso.
          </p>
          <form
            onSubmit={async (evento) => {
              evento.preventDefault();
              const formulario = evento.currentTarget;
              if (
                await executar(async () => {
                  await requisitarApi("/visitor-receptions", {
                    method: "POST",
                    data: new FormData(formulario),
                  });
                  definirSelecionado(
                    await requisitarApi(
                      `/gate/lookup?q=${encodeURIComponent(escolhido.code)}`,
                    ),
                  );
                  definirIdentificadorVisitante("");
                  definirCadastroAberto(false);
                }, "Registro salvo. Confira os dados para confirmar ou negar a entrada.")
              )
                formulario.reset();
            }}
          >
            <Campo label="Visitante cadastrado pelo morador">
              <select
                name="visitor_id"
                value={identificadorVisitante}
                onChange={(evento) =>
                  definirIdentificadorVisitante(evento.target.value)
                }
                required
              >
                <option value="" disabled>
                  Selecione o visitante
                </option>
                {disponiveis.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {item.resident} · {item.unit}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo
              label="Nome completo do visitante"
              value={escolhido?.name || ""}
              readOnly
            />
            <Campo
              label="Documento do visitante"
              value={escolhido?.document || ""}
              readOnly
            />
            <Campo
              label="Morador / unidade"
              value={
                escolhido ? `${escolhido.resident} · ${escolhido.unit}` : ""
              }
              readOnly
            />
            {escolhido && (
              <p>
                Período autorizado: {formatarDataHora(escolhido.starts_at)} até{" "}
                {formatarDataHora(escolhido.ends_at)}
              </p>
            )}
            <p>
              Os horários são automáticos: a entrada ao permitir o acesso e a
              saída ao clicar em Confirmar saída.
            </p>
            <Campo
              label="Foto do visitante (JPG ou PNG, até 10 MB)"
              name="photo"
              type="file"
              accept="image/jpeg,image/png"
              capture="user"
              required
            />
            {!disponiveis.length && (
              <p>
                Nenhum visitante aguardando atendimento. O morador deve fazer o
                cadastro primeiro.
              </p>
            )}
            <button
              className="primary full"
              disabled={processando || !escolhido}
            >
              Salvar e conferir acesso
            </button>
          </form>
        </Janela>
      )}
      {selecionado && (
        <Janela
          title={`Acesso do visitante · ${selecionado.name}`}
          className="visitor-analysis-modal"
          onClose={() => definirSelecionado(null)}
        >
          <Portaria
            user={usuario}
            key={selecionado.id}
            initialRecord={selecionado}
            run={executar}
            busy={processando}
          />
        </Janela>
      )}
    </>
  );
}
function Portaria({
  run: executar,
  busy: processando,
  user: usuario,
  initialRecord: registroInicial = null,
}) {
  const [registro, definirRegistro] = useState(registroInicial);
  const agora = usarRelogioVisita();
  const dentroDoPeriodo =
    registro && estaNoPeriodo(registro.starts_at, registro.ends_at, agora);
  const concluido =
    registro &&
    ["Entrada registrada", "Acesso negado", "Cancelada"].includes(
      registro.status,
    );
  const [consulta, definirConsulta] = useState(registroInicial?.code || "");
  const [documentoConferido, definirDocumentoConferido] = useState(false);
  const [identidadeConferida, definirIdentidadeConferida] = useState(false);
  async function consultarAutorizacao() {
    definirRegistro(null);
    definirDocumentoConferido(false);
    definirIdentidadeConferida(false);
    definirRegistro(
      await requisitarApi(`/gate/lookup?q=${encodeURIComponent(consulta)}`),
    );
  }
  const pronto =
    registro &&
    ["Autorizado", "Aguardando decisão"].includes(registro.status) &&
    dentroDoPeriodo &&
    (!registro.requires_confirmation || registro.confirmed) &&
    documentoConferido &&
    identidadeConferida;
  async function registrarDecisao(decisao) {
    await requisitarApi(`/gate/${registro.id}/decision`, {
      method: "POST",
      data: {
        decision: decisao,
        document_checked: documentoConferido,
        identity_checked: identidadeConferida,
      },
    });
    await consultarAutorizacao();
  }
  return (
    <>
      {!registroInicial && (
        <Cartao>
          <form
            className="gate-search"
            onSubmit={(evento) => {
              evento.preventDefault();
              executar(consultarAutorizacao, "", false);
            }}
          >
            <input
              aria-label="Documento ou código do convite"
              placeholder="Documento ou código do convite"
              value={consulta}
              onChange={(evento) => definirConsulta(evento.target.value)}
              required
            />
            <button className="primary" disabled={processando}>
              Localizar autorização
            </button>
            <button
              type="button"
              onClick={() => {
                definirConsulta("");
                definirRegistro(null);
              }}
            >
              Limpar
            </button>
          </form>
        </Cartao>
      )}
      <div className="two-columns">
        <Cartao
          title={registro ? "Autorização localizada" : "Consultar autorização"}
        >
          {registro ? (
            <>
              <div className="inset blue">
                <div className="between">
                  <h3>{registro.name}</h3>
                  <Indicador>{registro.status}</Indicador>
                </div>
                <p>Documento declarado: {registro.document}</p>
                {Boolean(registro.has_photo) && (
                  <img
                    src={`/api/visitor-receptions/${registro.id}/photo`}
                    alt={`Foto de ${registro.name}`}
                    style={{
                      width: "100%",
                      maxWidth: 240,
                      maxHeight: 280,
                      objectFit: "contain",
                      borderRadius: 12,
                    }}
                  />
                )}
                {registro.purpose && <p>Motivo: {registro.purpose}</p>}
                <p>
                  Destino: {registro.resident} · {registro.unit}
                </p>
                <small>
                  {formatarDataHora(registro.starts_at)} –{" "}
                  {formatarDataHora(registro.ends_at)}
                </small>
              </div>
              {!concluido && (
                <>
                  <h3>Conferência obrigatória</h3>
                  <div className="stack">
                    <label className="check check-row">
                      <input
                        type="checkbox"
                        checked={documentoConferido}
                        onChange={(evento) =>
                          definirDocumentoConferido(evento.target.checked)
                        }
                      />
                      <span>
                        <strong>Documento original com foto conferido</strong>
                        <small>
                          Valide presencialmente; não aceite apenas uma imagem.
                        </small>
                      </span>
                    </label>
                    <label className="check check-row">
                      <input
                        type="checkbox"
                        checked={identidadeConferida}
                        onChange={(evento) =>
                          definirIdentidadeConferida(evento.target.checked)
                        }
                      />
                      <span>
                        <strong>
                          Nome e documento correspondem ao cadastro
                        </strong>
                        <small>
                          Os dados declarados devem coincidir com o documento.
                        </small>
                      </span>
                    </label>
                    <div className="check-row">
                      <span>{dentroDoPeriodo ? "✓" : "✕"}</span>
                      <div>
                        <strong>Visita dentro da janela autorizada</strong>
                        <small>
                          {dentroDoPeriodo
                            ? "Horário válido na consulta."
                            : "Fora do horário autorizado."}
                        </small>
                      </div>
                    </div>
                    <div className="check-row">
                      <span>
                        {["Autorizado", "Aguardando decisão"].includes(
                          registro.status,
                        )
                          ? "✓"
                          : "✕"}
                      </span>
                      <div>
                        <strong>Acesso ainda não utilizado ou negado</strong>
                        <small>
                          Cada registro permite somente uma entrada.
                        </small>
                      </div>
                    </div>
                    <div
                      className={`inset ${registro.confirmed ? "green" : "amber"}`}
                    >
                      <strong>
                        {registro.confirmed
                          ? "Chegada confirmada pelo morador"
                          : registro.requires_confirmation
                            ? "Aguardando confirmação do morador"
                            : "Confirmação adicional não exigida"}
                      </strong>
                    </div>
                  </div>
                </>
              )}
            </>
          ) : (
            <EstadoVazio>
              Informe um documento ou código. Na demonstração, use VISITA-DEMO.
            </EstadoVazio>
          )}
        </Cartao>
        <div className="stack">
          <Cartao title="Regra de segurança">
            <div className="inset red">
              <strong>QR e código são só para consulta</strong>
              <p>Nunca substituem a conferência do documento.</p>
            </div>
            <h3>Negar a entrada quando:</h3>
            <p>• O documento não corresponder.</p>
            <p>• O convite estiver vencido ou já utilizado.</p>
            <p>• O morador não confirmar quando exigido.</p>
          </Cartao>
          <Cartao
            title={concluido ? "Análise concluída" : "Decisão da portaria"}
          >
            {concluido ? (
              <p>
                Este acesso foi concluído ou cancelado e não pode ser alterado.
                Este registro está disponível somente para consulta.
              </p>
            ) : (
              <>
                <div className={`inset ${pronto ? "teal" : "amber"}`}>
                  {pronto
                    ? "Todos os critérios atendidos"
                    : "Conclua as verificações antes de registrar."}
                </div>
                <div className="stack gate-actions">
                  {usuario?.role === "sindico" &&
                    registro &&
                    !registro.confirmed && (
                      <>
                        <button
                          disabled={
                            processando ||
                            Boolean(registro.confirmation_notified)
                          }
                          onClick={() =>
                            executar(async () => {
                              await requisitarApi(
                                `/visitors/${registro.id}/notify-resident`,
                                {
                                  method: "POST",
                                },
                              );
                              await consultarAutorizacao();
                            }, "Aviso enviado dentro do aplicativo do morador.")
                          }
                        >
                          {registro.confirmation_notified
                            ? "Morador avisado · aguardando confirmação"
                            : "Avisar morador para confirmar"}
                        </button>
                        <small>
                          O aviso aparece nas notificações e na tela de
                          Visitantes do morador.
                        </small>
                      </>
                    )}
                  <button
                    className="primary green-button"
                    disabled={processando || !pronto}
                    onClick={() =>
                      executar(
                        () => registrarDecisao("entry"),
                        "Entrada registrada.",
                      )
                    }
                  >
                    Permitir e registrar entrada
                  </button>
                  <button
                    className="danger"
                    disabled={
                      processando ||
                      !registro ||
                      !["Autorizado", "Aguardando decisão"].includes(
                        registro.status,
                      )
                    }
                    onClick={() =>
                      executar(() => registrarDecisao("deny"), "Acesso negado.")
                    }
                  >
                    Negar acesso
                  </button>
                  {usuario?.role === "portaria" && (
                    <button
                      disabled={
                        processando ||
                        !registro ||
                        !["Autorizado", "Aguardando decisão"].includes(
                          registro.status,
                        )
                      }
                      onClick={() =>
                        executar(
                          () => registrarDecisao("request_confirmation"),
                          "Solicitação disponível na tela de visitantes do morador.",
                          false,
                        )
                      }
                    >
                      Solicitar nova confirmação
                    </button>
                  )}
                  {registro &&
                    (usuario?.role === "portaria" || !dentroDoPeriodo) && (
                      <button
                        disabled={processando}
                        onClick={() =>
                          executar(
                            consultarAutorizacao,
                            "Autorização consultada novamente.",
                          )
                        }
                      >
                        Atualizar acesso
                      </button>
                    )}
                </div>
              </>
            )}
          </Cartao>
        </div>
      </div>
    </>
  );
}
export { Portaria };
