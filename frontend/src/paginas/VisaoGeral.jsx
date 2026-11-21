import { useState } from "react";
import { requisitarApi, formatarData, iniciais } from "../api";
import {
  Indicador,
  Cartao,
  EstadoVazio,
  Campo,
  Icone,
  IndicadorResumo,
} from "../componentes";
function Entrada({
  setUser: definirUsuario,
  run: executar,
  busy: processando,
  setInfo: definirInformacao,
  go: navegar,
}) {
  const [mostrar, definirMostrar] = useState(false);
  async function enviarFormulario(evento) {
    evento.preventDefault();
    const formulario = Object.fromEntries(new FormData(evento.currentTarget));
    await executar(
      async () => {
        const usuario = await requisitarApi("/login", {
          method: "POST",
          data: {
            ...formulario,
            remember: formulario.remember === "on",
          },
        });
        definirUsuario(usuario);
        navegar(usuario.role === "portaria" ? "gate" : "dashboard");
      },
      "",
      false,
    );
  }
  return (
    <div className="login-layout">
      <section className="login-intro">
        <div className="login-brand">
          <span className="login-logo">
            <img src="/assets/f69a4.png" alt="Logo CondoManager" />
          </span>
          <div>
            <strong>CondoManager</strong>
            <small>Condomínio conectado</small>
          </div>
        </div>
        <div className="login-copy">
          <h1>
            Gestão simples.
            <br />
            Condomínio conectado.
          </h1>
          <p>
            Tudo o que moradores e síndicos precisam,
            <br />
            organizado em uma única plataforma.
          </p>
          <ul>
            {[
              [
                "Reservas sem conflito",
                "Consulte horários e reserve áreas comuns.",
              ],
              [
                "Portaria mais segura",
                "Autorize visitantes e acompanhe entradas.",
              ],
              [
                "Gestão transparente",
                "Comunicados, ocorrências e finanças em um só lugar.",
              ],
            ].map(([titulo, texto]) => (
              <li key={titulo}>
                <span>✓</span>
                <div>
                  <strong>{titulo}</strong>
                  <small>{texto}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>
        <div className="protected">
          <span>✓</span>
          <div>
            <strong>Acesso individual</strong>
            <small>Perfis separados para moradores e administração</small>
          </div>
        </div>
      </section>
      <section className="login-form">
        <div>
          <h1>Bem-vindo ao CondoManager</h1>
          <p>Entre para acessar os serviços do seu condomínio.</p>
          <form onSubmit={enviarFormulario}>
            <Campo
              label="E-mail"
              name="email"
              type="email"
              autoComplete="username"
              required
              placeholder="seu@email.com"
            />
            <Campo label="Senha">
              <div className="password-field">
                <input
                  name="password"
                  type={mostrar ? "text" : "password"}
                  autoComplete="current-password"
                  required
                />
                <button
                  type="button"
                  aria-label={mostrar ? "Ocultar senha" : "Mostrar senha"}
                  onClick={() => definirMostrar(!mostrar)}
                >
                  {mostrar ? "Ocultar" : "Mostrar"}
                </button>
              </div>
            </Campo>
            <div className="between">
              <label className="check">
                <input name="remember" type="checkbox" /> Lembrar meu acesso
              </label>
              <button
                className="link"
                type="button"
                onClick={() =>
                  definirInformacao(
                    "Solicite ao responsável pelo condomínio a recuperação do acesso. O envio automático de e-mail ainda não está configurado nesta versão.",
                  )
                }
              >
                Esqueci minha senha
              </button>
            </div>
            <button className="primary full" disabled={processando}>
              {processando ? "Entrando…" : "Entrar na minha conta"}{" "}
              <span>→</span>
            </button>
          </form>
          <p className="login-footnote">
            Ainda não tem acesso? Solicite ao síndico.
          </p>
          <footer>
            © 2026 CondoManager ·{" "}
            <button
              className="link"
              onClick={() =>
                definirInformacao(
                  "Os dados são armazenados no banco local do condomínio. Esta versão é destinada à demonstração e ao desenvolvimento. Não cadastre dados reais antes de configurar a implantação e a política de privacidade.",
                )
              }
            >
              Privacidade
            </button>{" "}
            ·{" "}
            <button
              className="link"
              onClick={() =>
                definirInformacao(
                  "Entre em contato com a administração do seu condomínio para obter suporte.",
                )
              }
            >
              Suporte
            </button>
          </footer>
        </div>
      </section>
    </div>
  );
}
export { Entrada };
function VisaoGeral({ user: usuario, data: dados, go: navegar }) {
  const reservas = (dados["my-reservations"] || []).filter(
    (elemento) => elemento.status === "Confirmada",
  );
  const ocorrencias = dados.occurrences || [];
  const comunicados = dados.announcements || [];
  const visitantes = dados.visitors || [];
  const ativos = ocorrencias.filter(
    (elemento) => elemento.status !== "Resolvida",
  );
  const gestor = usuario.role === "sindico";
  return (
    <>
      <div className="metrics">
        <IndicadorResumo
          icon={gestor ? "visitor" : "reserve"}
          href={gestor ? "#residents" : "#reservations"}
          label={gestor ? "Moradores cadastrados" : "Próxima reserva"}
          value={
            gestor
              ? (dados.residents || []).length
              : reservas[0]?.name || "Nenhuma reserva"
          }
          note={
            gestor
              ? "Cadastros nesta base"
              : reservas[0]
                ? formatarData(reservas[0].date)
                : "Reserve uma área comum"
          }
        />
        <IndicadorResumo
          icon="visitor"
          href={gestor ? "#reservations" : "#visitors"}
          label={gestor ? "Reservas confirmadas" : "Visitantes autorizados"}
          value={
            gestor
              ? (dados.reservations || []).length
              : visitantes.filter(
                  (elemento) => elemento.status === "Autorizado",
                ).length
          }
          note="Dados atualizados do condomínio"
          tone="teal"
        />
        <IndicadorResumo
          icon="occurrence"
          href="#occurrences"
          label="Ocorrências"
          value={`${ativos.length} em andamento`}
          note="Acompanhe o atendimento"
          tone="amber"
        />
        <IndicadorResumo
          icon="money"
          href={gestor ? "#announcements" : "#finance"}
          label={gestor ? "Comunicados" : "Cobranças"}
          value={
            gestor
              ? comunicados.length
              : `${(dados.charges || []).filter((item) => !item.paid_at).length} pendentes`
          }
          note={gestor ? "Publicações disponíveis" : "Consulte o financeiro"}
          tone="green"
        />
      </div>
      {gestor ? (
        <>
          <div className="two-columns">
            <Cartao title="Atividades do condomínio">
              <div className="admin-summary">
                <strong>{ativos.length}</strong>
                <p>solicitações aguardam acompanhamento</p>
                <button
                  className="primary"
                  onClick={() => navegar("occurrences")}
                >
                  Acompanhar ocorrências
                </button>
              </div>
              <p className="muted">
                Arrecadação e inadimplência podem ser acompanhadas no
                financeiro, com base nos registros locais de cobrança e
                pagamento.
              </p>
            </Cartao>
            <Cartao title="Ocorrências por categoria">
              {["Manutenção", "Segurança", "Convivência", "Outros"].map(
                (categoria) => {
                  const quantidade = ocorrencias.filter(
                    (elemento) => elemento.category === categoria,
                  ).length;
                  const porcentagem = ocorrencias.length
                    ? Math.round((quantidade / ocorrencias.length) * 100)
                    : 0;
                  return (
                    <div className="category" key={categoria}>
                      <div className="between">
                        <strong>{categoria}</strong>
                        <span>{porcentagem}%</span>
                      </div>
                      <progress max="100" value={porcentagem} />
                    </div>
                  );
                },
              )}
            </Cartao>
          </div>
          <Cartao
            title="Fila de atenção"
            action={
              <button className="link" onClick={() => navegar("occurrences")}>
                Ver todas
              </button>
            }
          >
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Assunto</th>
                    <th>Categoria</th>
                    <th>Local</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {ativos.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <button
                          className="link"
                          onClick={() => navegar("occurrences")}
                        >
                          {item.title}
                        </button>
                      </td>
                      <td>{item.category}</td>
                      <td>{item.location}</td>
                      <td>
                        <Indicador>{item.status}</Indicador>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!ativos.length && <EstadoVazio />}
          </Cartao>
        </>
      ) : (
        <div className="two-columns dashboard-columns">
          <div className="stack">
            <Cartao title="Ações rápidas">
              <div className="quick-actions">
                {[
                  ["quickReserve", "Reservar área", "reservations", "blue"],
                  ["quickVisitor", "Autorizar visitante", "visitors", "teal"],
                  [
                    "quickOccurrence",
                    "Abrir ocorrência",
                    "new-occurrence",
                    "amber",
                  ],
                  ["quickMoney", "Ver 2ª via", "finance", "green"],
                ].map(([icone, rotulo, pagina, tom]) => (
                  <button key={pagina} onClick={() => navegar(pagina)}>
                    <span className={`icon-tile ${tom}`}>
                      <Icone name={icone} />
                    </span>
                    <strong>{rotulo}</strong>
                  </button>
                ))}
              </div>
            </Cartao>
            <Cartao
              title="Próximos compromissos"
              action={
                <button
                  className="link"
                  onClick={() => navegar("reservations")}
                >
                  Ver calendário
                </button>
              }
            >
              <div className="stack">
                {reservas.map((item) => (
                  <button
                    className="appointment"
                    key={item.id}
                    onClick={() => navegar("reservations")}
                  >
                    <span className="date-tile">
                      <strong>{item.date.slice(8, 10)}</strong>
                      <small>
                        {new Date(`${item.date}T12:00:00`)
                          .toLocaleDateString("pt-BR", {
                            month: "short",
                          })
                          .replace(".", "")
                          .toUpperCase()}
                      </small>
                    </span>
                    <span>
                      <strong>Reserva · {item.name}</strong>
                      <small>{item.slot}</small>
                    </span>
                    <Icone name="arrow" />
                  </button>
                ))}
                {!reservas.length && (
                  <EstadoVazio>
                    Você ainda não tem reservas confirmadas.
                  </EstadoVazio>
                )}
              </div>
            </Cartao>
          </div>
          <Cartao
            title="Comunicados"
            action={
              <button className="link" onClick={() => navegar("announcements")}>
                Ver todos
              </button>
            }
          >
            <div className="stack">
              {comunicados.slice(0, 3).map((item) => (
                <button
                  key={item.id}
                  className="announcement-row"
                  onClick={() => navegar("announcements")}
                >
                  <span
                    className={`icon-tile ${item.kind === "Urgente" ? "red" : "blue"}`}
                  >
                    ●
                  </span>
                  <span>
                    <strong>{item.title}</strong>
                    <small>{item.content}</small>
                  </span>
                  <Icone name="arrow" />
                </button>
              ))}
              {!comunicados.length && <EstadoVazio />}
            </div>
          </Cartao>
        </div>
      )}
    </>
  );
}
export { VisaoGeral };
