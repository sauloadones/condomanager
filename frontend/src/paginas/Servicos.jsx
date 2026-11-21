import { useState } from "react";
import {
  requisitarApi,
  formatarData,
  formatarDataHora,
  iniciais,
  dataLocal,
} from "../api";
import { Indicador, Cartao, EstadoVazio, Campo, Janela } from "../componentes";
import "./servicos.css";
const formatarMoeda = (centavos) =>
  new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
  }).format(centavos / 100);
const formatarHorario = (valor) =>
  formatarDataHora(valor, {
    timeStyle: "short",
  });
function RecursoVisual({ file: arquivo }) {
  return <img className="icon" src={`/assets/${arquivo}.svg`} alt="" />;
}
function IndicadorServico({
  label: rotulo,
  value: valor,
  note: observacao,
  icon: icone,
  tone: tom,
}) {
  return (
    <div className="card service-metric">
      <div>
        <span className={`icon-tile ${tom}`}>
          <RecursoVisual file={icone} />
        </span>
        <small>{rotulo}</small>
      </div>
      <strong>{valor}</strong>
      <small className={tom + "-text"}>{observacao}</small>
    </div>
  );
}
function Encomendas({
  user: usuario,
  data: dados,
  run: executar,
  busy: processando,
  search: busca,
}) {
  const [filtro, definirFiltro] = useState("Todas");
  const [filtroNome, definirFiltroNome] = useState("");
  const [identificadorSelecionado, definirIdentificadorSelecionado] =
    useState(null);
  const [nomeFoto, definirNomeFoto] = useState("");
  const equipe = usuario.role !== "morador";
  const todos = dados.packages || [];
  const selecionado = todos.find(
    (elemento) => elemento.id === identificadorSelecionado,
  );
  const hoje = dataLocal();
  const registros = todos.filter(
    (elemento) =>
      (filtro === "Todas" || elemento.status === filtro) &&
      `${elemento.name} ${elemento.unit} ${elemento.carrier} ${elemento.tracking}`
        .toLowerCase()
        .includes(`${busca} ${filtroNome}`.trim().toLowerCase()),
  );
  return (
    <>
      <div className="metrics service-metrics">
        <IndicadorServico
          label="Aguardando retirada"
          value={todos.filter((elemento) => !elemento.collected_at).length}
          note="Atualizado agora"
          icon="62b5d"
          tone="amber"
        />
        <IndicadorServico
          label="Recebidas hoje"
          value={
            todos.filter((elemento) => elemento.received_at.startsWith(hoje))
              .length
          }
          note="Atualizado agora"
          icon="57606"
          tone="blue"
        />
        <IndicadorServico
          label="Avisos no aplicativo"
          value={todos.filter((elemento) => elemento.notified_at).length}
          note="Notificações internas"
          icon="2c9f6"
          tone="teal"
        />
        <IndicadorServico
          label="Retiradas hoje"
          value={
            todos.filter((elemento) => elemento.collected_at?.startsWith(hoje))
              .length
          }
          note="Atualizado agora"
          icon="a420f"
          tone="green"
        />
      </div>
      <div className="two-columns packages-layout">
        <Cartao
          title={equipe ? "Encomendas registradas" : "Minhas encomendas"}
          action={
            <div className="service-filters">
              <input
                aria-label="Buscar morador ou encomenda"
                placeholder="Buscar morador"
                value={filtroNome}
                onChange={(evento) => definirFiltroNome(evento.target.value)}
              />
              <select
                aria-label="Filtrar encomendas"
                value={filtro}
                onChange={(evento) => definirFiltro(evento.target.value)}
              >
                {["Todas", "Aguardando", "Notificado", "Retirada"].map(
                  (elemento) => (
                    <option key={elemento}>{elemento}</option>
                  ),
                )}
              </select>
            </div>
          }
        >
          <div className="stack">
            {registros.map((item) => (
              <article className="package-row" key={item.id}>
                <span
                  className={`icon-tile ${item.collected_at ? "green" : item.notified_at ? "blue" : "amber"}`}
                >
                  <RecursoVisual
                    file={
                      item.collected_at
                        ? "1eda2"
                        : item.notified_at
                          ? "39339"
                          : "78bbc"
                    }
                  />
                </span>
                <div className="package-description">
                  <strong>{item.name}</strong>
                  <small>Unidade {item.unit}</small>
                  <b>
                    {item.carrier}
                    {item.tracking && ` · #${item.tracking}`}
                  </b>
                  <small>{formatarHorario(item.received_at)}</small>
                </div>
                <div className="package-action">
                  <Indicador>{item.status}</Indicador>
                  <button
                    className="link"
                    onClick={() => definirIdentificadorSelecionado(item.id)}
                  >
                    Ver detalhes
                  </button>
                </div>
              </article>
            ))}
            {!registros.length && (
              <EstadoVazio>Nenhuma encomenda encontrada.</EstadoVazio>
            )}
          </div>
        </Cartao>
        {equipe ? (
          <Cartao title="Registrar recebimento">
            <form
              onSubmit={async (evento) => {
                evento.preventDefault();
                const formulario = evento.currentTarget;
                const dadosEnvio = new FormData(formulario);
                const notificados = dadosEnvio.get("notify") === "on";
                if (
                  await executar(
                    () =>
                      requisitarApi("/packages", {
                        method: "POST",
                        data: dadosEnvio,
                      }),
                    notificados
                      ? "Encomenda registrada e aviso disponível no aplicativo do morador."
                      : "Encomenda registrada.",
                  )
                ) {
                  formulario.reset();
                  definirNomeFoto("");
                }
              }}
            >
              <Campo label="Morador / unidade">
                <select name="user_id" required defaultValue="">
                  <option value="" disabled>
                    Buscar morador
                  </option>
                  {(dados["package-residents"] || []).map((pessoa) => (
                    <option key={pessoa.id} value={pessoa.id}>
                      {pessoa.name} · {pessoa.unit}
                    </option>
                  ))}
                </select>
              </Campo>
              <Campo
                label="Transportadora"
                name="carrier"
                placeholder="Ex.: Correios, Amazon…"
                required
                maxLength={100}
              />
              <Campo
                label="Código de rastreio"
                name="tracking"
                placeholder="Opcional"
                maxLength={100}
              />
              <Campo label="Comprovante">
                <div className="upload service-upload">
                  <RecursoVisual file="e2062" />
                  <strong>{nomeFoto || "Adicionar foto da encomenda"}</strong>
                  <small>JPG ou PNG · até 10 MB</small>
                  <input
                    name="photo"
                    onChange={(evento) =>
                      definirNomeFoto(evento.target.files[0]?.name || "")
                    }
                    type="file"
                    accept="image/jpeg,image/png"
                  />
                </div>
              </Campo>
              <label className="check inset teal notice-toggle">
                <RecursoVisual file="f6c09" />
                <span>
                  <strong>Notificar o morador</strong>
                  <small>Aviso dentro do aplicativo</small>
                </span>
                <input type="checkbox" name="notify" defaultChecked />
              </label>
              <button className="primary full" disabled={processando}>
                Registrar recebimento
              </button>
              <p className="pickup-note">
                Retirada confirmada com código individual
              </p>
              <small>Push e e-mail ainda não estão conectados.</small>
            </form>
          </Cartao>
        ) : (
          <Cartao title="Como retirar">
            <p>
              A portaria registra suas encomendas aqui. Abra os detalhes para
              consultar o código individual.
            </p>
            <div className="inset blue">
              Apresente o código à portaria no momento da retirada.
            </div>
            <p className="muted">
              Somente você pode consultar seu código pelo aplicativo. A portaria
              valida o código e registra quem retirou.
            </p>
          </Cartao>
        )}
      </div>
      {selecionado && (
        <Janela
          title={`Encomenda · #${selecionado.id}`}
          onClose={() => definirIdentificadorSelecionado(null)}
        >
          <h3>
            {selecionado.carrier} · {selecionado.tracking || "Sem rastreio"}
          </h3>
          <p>
            {selecionado.name} · Unidade {selecionado.unit}
          </p>
          <Indicador>{selecionado.status}</Indicador>
          <p>Recebida em {formatarHorario(selecionado.received_at)}</p>
          {Boolean(selecionado.has_photo) && (
            <a
              href={`/api/packages/${selecionado.id}/photo`}
              target="_blank"
              rel="noreferrer"
            >
              <img
                className="package-proof"
                src={`/api/packages/${selecionado.id}/photo`}
                alt="Comprovante de recebimento da encomenda"
              />
            </a>
          )}
          {selecionado.collected_at ? (
            <div className="inset green">
              Retirada por {selecionado.recipient} em{" "}
              {formatarHorario(selecionado.collected_at)}.
            </div>
          ) : equipe ? (
            <>
              <form
                onSubmit={(evento) => {
                  evento.preventDefault();
                  const valores = Object.fromEntries(
                    new FormData(evento.currentTarget),
                  );
                  executar(
                    () =>
                      requisitarApi(`/packages/${selecionado.id}/collect`, {
                        method: "POST",
                        data: valores,
                      }),
                    "Retirada confirmada.",
                  );
                }}
              >
                <Campo
                  label="Nome de quem está retirando"
                  name="recipient"
                  required
                  maxLength={150}
                />
                <Campo
                  label="Código apresentado pelo morador"
                  name="code"
                  required
                  maxLength={30}
                  autoComplete="off"
                />
                <button className="primary full" disabled={processando}>
                  Confirmar retirada
                </button>
              </form>
              {!selecionado.notified_at && (
                <button
                  className="secondary full"
                  disabled={processando}
                  onClick={() =>
                    executar(
                      () =>
                        requisitarApi(`/packages/${selecionado.id}/notify`, {
                          method: "POST",
                        }),
                      "Aviso disponível no aplicativo do morador.",
                    )
                  }
                >
                  Notificar no aplicativo
                </button>
              )}
            </>
          ) : (
            <div className="inset blue">
              <small>Seu código de retirada</small>
              <strong className="pickup-code">{selecionado.pickup_code}</strong>
            </div>
          )}
        </Janela>
      )}
    </>
  );
}
export { Encomendas };
function Financeiro({
  user: usuario,
  data: dados,
  run: executar,
  busy: processando,
  search: busca,
  setInfo: definirInformacao,
}) {
  const [filtroUnidade, definirFiltroUnidade] = useState("");
  const [novaCobranca, definirNovaCobranca] = useState(false);
  const [pagamento, definirPagamento] = useState(null);
  const [lembrete, definirLembrete] = useState(null);
  const todos = dados.charges || [];
  const gestor = usuario.role === "sindico";
  const hoje = dataLocal();
  const pendentes = todos.filter((elemento) => !elemento.paid_at);
  const emAtraso = pendentes.filter((elemento) => elemento.days_overdue > 0);
  const soma = (registros) =>
    registros.reduce((total, elemento) => total + elemento.amount_cents, 0);
  const registros = todos.filter((elemento) =>
    `${elemento.name} ${elemento.unit} ${elemento.description}`
      .toLowerCase()
      .includes(`${busca} ${filtroUnidade}`.trim().toLowerCase()),
  );
  const unidadesEmAtraso = new Set(emAtraso.map((elemento) => elemento.unit))
    .size;
  const percentual = todos.length
    ? ((emAtraso.length / todos.length) * 100).toLocaleString("pt-BR", {
        maximumFractionDigits: 1,
      })
    : "0";
  return (
    <>
      <div className="metrics service-metrics finance-metrics">
        <IndicadorServico
          label="Arrecadado no mês"
          value={formatarMoeda(
            soma(
              todos.filter((elemento) =>
                elemento.paid_at?.startsWith(hoje.slice(0, 7)),
              ),
            ),
          )}
          note="Pagamentos registrados"
          icon="f6c12"
          tone="green"
        />
        <IndicadorServico
          label="A receber"
          value={formatarMoeda(soma(pendentes))}
          note={`${pendentes.length} cobranças`}
          icon="38b38"
          tone="blue"
        />
        <IndicadorServico
          label="Inadimplência"
          value={`${percentual}%`}
          note={`${unidadesEmAtraso} unidades · proporção de cobranças`}
          icon="b4260"
          tone="red"
        />
        <IndicadorServico
          label="Vencem hoje"
          value={
            pendentes.filter((elemento) => elemento.due_date === hoje).length
          }
          note={formatarMoeda(
            soma(pendentes.filter((elemento) => elemento.due_date === hoje)),
          )}
          icon="2a599"
          tone="amber"
        />
      </div>
      <div className="two-columns finance-layout">
        <Cartao
          title="Cobranças condominiais"
          action={
            <div className="service-filters">
              <input
                aria-label="Buscar unidade"
                placeholder="Buscar unidade"
                value={filtroUnidade}
                onChange={(evento) => definirFiltroUnidade(evento.target.value)}
              />
              {gestor && (
                <button
                  className="primary"
                  onClick={() => definirNovaCobranca(true)}
                >
                  ＋ Nova cobrança
                </button>
              )}
            </div>
          }
        >
          <div className="finance-table-wrap">
            <table className="finance-table">
              <thead>
                <tr>
                  <th>Morador / unidade</th>
                  <th>Vencimento</th>
                  <th>Valor</th>
                  <th>Status</th>
                  <th>Ação</th>
                </tr>
              </thead>
              <tbody>
                {registros.map((item) => (
                  <tr
                    key={item.id}
                    className={item.status === "Em atraso" ? "late" : ""}
                  >
                    <td>
                      <div className="finance-person">
                        <span className="mini-avatar">
                          {iniciais(item.name)}
                        </span>
                        <div>
                          <strong>{item.name}</strong>
                          <small>{item.unit}</small>
                          <small>{item.description}</small>
                        </div>
                      </div>
                    </td>
                    <td>{formatarData(item.due_date)}</td>
                    <td className="money-cell">
                      {formatarMoeda(item.amount_cents)}
                    </td>
                    <td>
                      <Indicador>{item.status}</Indicador>
                    </td>
                    <td>
                      <div className="finance-row-actions">
                        <a href={`/api/charges/${item.id}/receipt`}>
                          {item.paid_at ? "Recibo" : "Demonstrativo"}
                        </a>
                        {gestor && !item.paid_at && (
                          <button
                            className="link"
                            onClick={() => definirPagamento(item)}
                          >
                            Registrar pagamento
                          </button>
                        )}
                        {gestor && item.days_overdue > 0 && (
                          <button
                            className="link red-text"
                            onClick={() => definirLembrete(item)}
                          >
                            Cobrar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!registros.length && (
            <EstadoVazio>Nenhuma cobrança encontrada.</EstadoVazio>
          )}
          <p className="finance-disclaimer">
            Controle local: demonstrativos e recibos de registro manual. Boletos
            bancários e conciliação automática ainda não estão integrados.
          </p>
        </Cartao>
        <div className="stack">
          <Cartao title="Controle de inadimplência">
            <p className="muted">{unidadesEmAtraso} unidades em atraso</p>
            {[
              ["Até 30 dias", 1, 30, "amber"],
              ["31 a 60 dias", 31, 60, "red"],
              ["Mais de 60 dias", 61, Infinity, "red"],
            ].map(([rotulo, minimo, maximo, tom]) => {
              const grupo = emAtraso.filter(
                (elemento) =>
                  elemento.days_overdue >= minimo &&
                  elemento.days_overdue <= maximo,
              );
              return (
                <div className={`arrears ${tom}-text`} key={rotulo}>
                  <div className="between">
                    <strong>{rotulo}</strong>
                    <small>
                      {grupo.length} · {formatarMoeda(soma(grupo))}
                    </small>
                  </div>
                  <progress
                    aria-label={rotulo}
                    value={soma(grupo)}
                    max={soma(emAtraso) || 1}
                  />
                </div>
              );
            })}
            <div className="arrears-total">
              Total pendente · {formatarMoeda(soma(emAtraso))}
            </div>
          </Cartao>
          <Cartao title="Ações de cobrança">
            <div className="stack">
              <div className="inset collection-option">
                <span className="icon-tile amber">
                  <RecursoVisual file="12faa" />
                </span>
                <div>
                  <strong>Lembrete automático</strong>
                  <small>Não configurado nesta versão</small>
                </div>
              </div>
              <div className="inset collection-option">
                <span className="icon-tile red">
                  <RecursoVisual file="0ffeb" />
                </span>
                <div>
                  <strong>Notificar em atraso</strong>
                  <small>Aviso dentro do aplicativo</small>
                </div>
              </div>
              {gestor ? (
                <button
                  className="primary red-button"
                  disabled={processando || !emAtraso.length}
                  onClick={() =>
                    definirLembrete({
                      all: true,
                    })
                  }
                >
                  Enviar cobranças no aplicativo
                </button>
              ) : (
                <p className="muted">
                  Para combinar o pagamento, procure a administração do
                  condomínio.
                </p>
              )}
              <button
                className="link"
                onClick={() =>
                  definirInformacao(
                    "A emissão de boleto e a segunda via bancária dependem de integração com uma instituição de pagamento. Nesta versão, o sistema registra cobranças locais e disponibiliza demonstrativos informativos, sem linha digitável ou movimentação de dinheiro.",
                  )
                }
              >
                Sobre boletos e 2ª via
              </button>
            </div>
          </Cartao>
        </div>
      </div>
      {novaCobranca && (
        <Janela
          title="Registrar cobrança"
          onClose={() => definirNovaCobranca(false)}
        >
          <p>Registro local; não emite boleto bancário.</p>
          <form
            onSubmit={(evento) => {
              evento.preventDefault();
              const valores = Object.fromEntries(
                new FormData(evento.currentTarget),
              );
              executar(async () => {
                await requisitarApi("/charges", {
                  method: "POST",
                  data: valores,
                });
                definirNovaCobranca(false);
              }, "Cobrança registrada.");
            }}
          >
            <Campo label="Morador / unidade">
              <select name="user_id" required defaultValue="">
                <option value="" disabled>
                  Selecione um morador
                </option>
                {(dados.residents || []).map((pessoa) => (
                  <option key={pessoa.id} value={pessoa.id}>
                    {pessoa.name} · {pessoa.unit}
                  </option>
                ))}
              </select>
            </Campo>
            <Campo
              label="Descrição"
              name="description"
              required
              maxLength={200}
              placeholder="Cota condominial — dezembro"
            />
            <Campo
              label="Valor (R$)"
              name="amount"
              type="number"
              min="0.01"
              max="1000000"
              step="0.01"
              required
            />
            <Campo label="Vencimento" name="due_date" type="date" required />
            <button className="primary full" disabled={processando}>
              Salvar cobrança
            </button>
          </form>
        </Janela>
      )}
      {pagamento && (
        <Janela
          title="Registrar pagamento conferido"
          onClose={() => definirPagamento(null)}
        >
          <p>
            {pagamento.name} · {formatarMoeda(pagamento.amount_cents)}
          </p>
          <p>
            Confirme somente após conferir o pagamento. Esta ação não movimenta
            dinheiro.
          </p>
          <form
            onSubmit={(evento) => {
              evento.preventDefault();
              const observacao = new FormData(evento.currentTarget).get("note");
              executar(async () => {
                await requisitarApi(`/charges/${pagamento.id}/pay`, {
                  method: "POST",
                  data: {
                    note: observacao,
                  },
                });
                definirPagamento(null);
              }, "Pagamento registrado.");
            }}
          >
            <Campo
              label="Referência do comprovante / observação"
              name="note"
              required
              maxLength={300}
            />
            <button className="primary full" disabled={processando}>
              Confirmar registro
            </button>
          </form>
        </Janela>
      )}
      {lembrete && (
        <Janela
          title="Criar aviso de cobrança"
          onClose={() => definirLembrete(null)}
        >
          <p>
            {lembrete.all
              ? `${emAtraso.length} cobranças em atraso receberão avisos no aplicativo dos respectivos moradores.`
              : `${lembrete.name} receberá um aviso no aplicativo referente a ${lembrete.description}.`}
          </p>
          <p>Não será enviado e-mail, SMS ou push.</p>
          <button
            className="primary full"
            disabled={processando}
            onClick={() =>
              executar(async () => {
                await requisitarApi("/charges/remind", {
                  method: "POST",
                  data: lembrete.all
                    ? {}
                    : {
                        id: lembrete.id,
                      },
                });
                definirLembrete(null);
              }, "Avisos de cobrança disponíveis no aplicativo.")
            }
          >
            Confirmar avisos internos
          </button>
        </Janela>
      )}
    </>
  );
}
export { Financeiro };
