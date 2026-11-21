import { useEffect, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { requisitarApi, iniciais, formatarDataHora } from "./api";
import { ContextoErro, Icone, Janela } from "./componentes";
import { Entrada, VisaoGeral } from "./paginas/VisaoGeral";
import { Configuracoes } from "./paginas/Configuracoes";
import { Financeiro, Encomendas } from "./paginas/Servicos";
import { Reservas } from "./paginas/Reservas";
import { Ocorrencias, NovaOcorrencia } from "./paginas/Ocorrencias";
import { Comunicados, Moradores } from "./paginas/Gestao";
import { Visitantes, Portaria } from "./paginas/Visitantes";
const navegacao = [
  ["dashboard", "Visão geral", "home"],
  ["residents", "Moradores", "people"],
  ["reservations", "Reservas", "calendar"],
  ["visitors", "Visitantes", "people"],
  ["occurrences", "Ocorrências", "alert"],
  ["announcements", "Comunicados", "announcement"],
  ["finance", "Financeiro", "wallet"],
  ["packages", "Encomendas", "package"],
  ["settings", "Configurações", "settings"],
];
const titulos = {
  reservations: [
    "Reservas de áreas comuns",
    "Escolha uma área, consulte a disponibilidade e confirme sua reserva",
  ],
  occurrences: [
    "Ocorrências e solicitações",
    "Registre demandas e acompanhe cada etapa do atendimento",
  ],
  "new-occurrence": [
    "Nova ocorrência",
    "Envie detalhes e fotos para agilizar o atendimento",
  ],
  residents: [
    "Gestão de moradores",
    "Cadastre moradores, dependentes, veículos, animais e alterações",
  ],
  announcements: [
    "Comunicação interna",
    "Avisos e enquetes para os moradores do condomínio",
  ],
  visitors: [
    "Visitantes",
    "Autorize visitas e confirme a chegada dos seus convidados",
  ],
  gate: [
    "Validação de entrada",
    "A entrada só é registrada após conferência presencial",
  ],
  settings: ["Dados do perfil", "Dados de acesso e preferências da sua conta"],
  finance: [
    "Gestão financeira",
    "Acompanhe cobranças, pagamentos e controle a inadimplência",
  ],
  packages: [
    "Controle de encomendas",
    "Registre recebimentos, notifique moradores e confirme retiradas",
  ],
};
function Aplicacao() {
  const [usuario, definirUsuario] = useState(null);
  const [carregando, definirCarregando] = useState(true);
  const [configuracao, definirConfiguracao] = useState({
    demo: false,
  });
  const [pagina, definirPagina] = useState(
    location.hash.slice(1) || "dashboard",
  );
  const [dados, definirDados] = useState({});
  const [erro, definirErro] = useState("");
  const [mensagemTemporaria, definirMensagemTemporaria] = useState("");
  const [processando, definirProcessando] = useState(false);
  const [menu, definirMenu] = useState(false);
  const [semConexao, definirSemConexao] = useState(!navigator.onLine);
  const [instalar, definirInstalar] = useState(null);
  const [informacao, definirInformacao] = useState("");
  const [notificacoesAbertas, definirNotificacoesAbertas] = useState(false);
  const {
    needRefresh: [precisaAtualizar],
    updateServiceWorker: atualizarAplicativo,
  } = useRegisterSW();
  useEffect(() => {
    const fragmento = () => {
      definirPagina(location.hash.slice(1) || "dashboard");
      definirMenu(false);
    };
    const comConexao = () => definirSemConexao(!navigator.onLine);
    const antesDeInstalar = (evento) => {
      evento.preventDefault();
      definirInstalar(evento);
    };
    window.addEventListener("hashchange", fragmento);
    window.addEventListener("online", comConexao);
    window.addEventListener("offline", comConexao);
    window.addEventListener("beforeinstallprompt", antesDeInstalar);
    Promise.all([
      requisitarApi("/config").then(definirConfiguracao),
      requisitarApi("/me")
        .then(definirUsuario)
        .catch((evento) => {
          if (evento.status !== 401) throw evento;
        }),
    ])
      .catch((evento) => definirErro(evento.message))
      .finally(() => definirCarregando(false));
    return () => {
      window.removeEventListener("hashchange", fragmento);
      window.removeEventListener("online", comConexao);
      window.removeEventListener("offline", comConexao);
      window.removeEventListener("beforeinstallprompt", antesDeInstalar);
    };
  }, []);
  useEffect(() => {
    if (!mensagemTemporaria) return;
    const temporizador = setTimeout(() => definirMensagemTemporaria(""), 5000);
    return () => clearTimeout(temporizador);
  }, [mensagemTemporaria]);
  async function atualizarDados(atual = usuario) {
    if (!atual) return;
    const recursos =
      atual.role === "portaria"
        ? ["announcements", "packages", "package-residents", "notifications"]
        : [
            "areas",
            "reservations",
            "my-reservations",
            "occurrences",
            "announcements",
            "visitors",
            "packages",
            "charges",
            "notifications",
            ...(atual.role === "sindico"
              ? [
                  "residents",
                  "package-residents",
                  "admin-reservations",
                  "visitor-receptions",
                ]
              : []),
          ];
    const valores = await Promise.all(
      recursos.map(async (chave) => [chave, await requisitarApi(`/${chave}`)]),
    );
    definirDados(Object.fromEntries(valores));
  }
  useEffect(() => {
    if (usuario)
      atualizarDados(usuario).catch((evento) => {
        definirErro(evento.message);
        if (evento.status === 401) definirUsuario(null);
      });
  }, [usuario]);

  // Todas as mutações passam por aqui: botão ocupado, erro visível e atualização dos dados.
  async function executar(tarefa, sucesso = "", recarregar = true) {
    definirProcessando(true);
    definirErro("");
    try {
      await tarefa();
      if (recarregar && usuario) await atualizarDados();
      if (sucesso) definirMensagemTemporaria(sucesso);
      return true;
    } catch (evento) {
      definirErro(evento.message);
      if (evento.status === 401 && usuario) {
        definirUsuario(null);
        definirDados({});
      }
      return false;
    } finally {
      definirProcessando(false);
    }
  }
  function navegar(proximo) {
    location.hash = proximo;
  }
  async function sairDaConta() {
    await requisitarApi("/logout", {
      method: "POST",
    });
    definirUsuario(null);
    definirDados({});
    navegar("dashboard");
  }
  const compartilhado = {
    user: usuario,
    data: dados,
    go: navegar,
    run: executar,
    busy: processando,
    search: "",
    setInfo: definirInformacao,
  };
  const titulo =
    pagina === "dashboard"
      ? usuario?.role === "sindico"
        ? [
            "Painel administrativo",
            "Indicadores e atividades para a gestão do condomínio",
          ]
        : [
            `Olá, ${usuario?.name.split(" ")[0]} 👋`,
            "Veja o que está acontecendo no seu condomínio",
          ]
      : pagina === "settings" && usuario?.role === "sindico"
        ? [
            "Perfil do síndico / gestor",
            "Dados de acesso, permissões e preferências administrativas",
          ]
        : titulos[pagina] || [
            "Página não encontrada",
            "Escolha uma opção no menu",
          ];
  const permitidos = navegacao.filter(
    ([chave]) =>
      (chave !== "residents" || usuario?.role === "sindico") &&
      (usuario?.role !== "portaria" ||
        ["visitors", "announcements", "settings", "packages"].includes(chave)),
  );
  let tela;
  if (usuario) {
    if (
      usuario.role === "portaria" &&
      !["visitors", "gate", "announcements", "settings", "packages"].includes(
        pagina,
      )
    )
      tela = <Portaria {...compartilhado} />;
    else if (pagina === "dashboard") tela = <VisaoGeral {...compartilhado} />;
    else if (pagina === "reservations") tela = <Reservas {...compartilhado} />;
    else if (pagina === "occurrences")
      tela = <Ocorrencias {...compartilhado} />;
    else if (pagina === "new-occurrence")
      tela = <NovaOcorrencia {...compartilhado} />;
    else if (pagina === "announcements")
      tela = <Comunicados {...compartilhado} />;
    else if (pagina === "residents" && usuario.role === "sindico")
      tela = <Moradores {...compartilhado} />;
    else if (pagina === "visitors")
      tela =
        usuario.role === "portaria" ? (
          <Portaria {...compartilhado} />
        ) : (
          <Visitantes {...compartilhado} />
        );
    else if (pagina === "gate" && usuario.role !== "morador")
      tela = <Portaria {...compartilhado} />;
    else if (pagina === "settings")
      tela = (
        <Configuracoes
          {...compartilhado}
          setUser={definirUsuario}
          signOut={sairDaConta}
        />
      );
    else if (pagina === "packages") tela = <Encomendas {...compartilhado} />;
    else if (pagina === "finance" && usuario.role !== "portaria")
      tela = <Financeiro {...compartilhado} />;
    else
      tela = (
        <section className="card">
          <h2>{titulos[pagina]?.[0] || "Página indisponível"}</h2>
          <p>Selecione uma opção disponível no menu.</p>
          <button onClick={() => navegar("dashboard")}>Voltar ao início</button>
        </section>
      );
  }
  return (
    <ContextoErro.Provider value={erro}>
      {semConexao && (
        <div className="offline" role="status">
          Você está offline. A interface pode ser aberta, mas consultas e
          alterações precisam de conexão.
        </div>
      )}
      {erro && (
        <div className="error-banner" role="alert">
          {erro}
          <button onClick={() => definirErro("")} aria-label="Fechar erro">
            ×
          </button>
        </div>
      )}
      {mensagemTemporaria && (
        <div className="toast" role="status">
          ✓ {mensagemTemporaria}
        </div>
      )}
      {precisaAtualizar && (
        <div className="offline">
          Nova versão disponível.{" "}
          <button onClick={() => atualizarAplicativo(true)}>
            Atualizar aplicativo
          </button>
        </div>
      )}
      {carregando ? (
        <div className="loading">Carregando CondoManager…</div>
      ) : !usuario ? (
        <Entrada
          config={configuracao}
          setUser={definirUsuario}
          run={executar}
          busy={processando}
          setInfo={definirInformacao}
          go={navegar}
        />
      ) : (
        <div className="app-shell">
          {menu && (
            <button
              className="menu-backdrop"
              onClick={() => definirMenu(false)}
              aria-label="Fechar menu"
            />
          )}
          <aside className={`sidebar ${menu ? "open" : ""}`}>
            <a href="#dashboard" className="brand">
              <span className="brand-mark">CM</span>
              <span>
                <strong>CondoManager</strong>
                <small>Condomínio conectado</small>
              </span>
            </a>
            <nav aria-label="Menu principal">
              {permitidos.map(([chave, rotulo, icone]) => (
                <a
                  key={chave}
                  href={`#${chave}`}
                  className={
                    pagina === chave ||
                    (chave === "occurrences" && pagina === "new-occurrence") ||
                    (chave === "visitors" && pagina === "gate")
                      ? "active"
                      : ""
                  }
                >
                  <Icone name={icone} />
                  <span>{rotulo}</span>
                </a>
              ))}
            </nav>
            <div className="sidebar-bottom">
              {instalar && (
                <button
                  onClick={() =>
                    executar(
                      async () => {
                        await instalar.prompt();
                        definirInstalar(null);
                      },
                      "",
                      false,
                    )
                  }
                >
                  Instalar aplicativo
                </button>
              )}
              <a href="#settings" className="profile">
                <span className="avatar">{iniciais(usuario.name)}</span>
                <span>
                  <strong>
                    {
                      {
                        morador: "Morador",
                        sindico: "Síndico / gestor",
                        portaria: "Portaria",
                      }[usuario.role]
                    }
                  </strong>
                  <small>Condo Parque Azul</small>
                </span>
              </a>
              <button
                className="logout"
                onClick={() => executar(sairDaConta, "", false)}
              >
                Sair da conta
              </button>
            </div>
          </aside>
          <div className="main-shell">
            <header className="topbar">
              <button
                className="mobile-menu icon-button"
                onClick={() => definirMenu(true)}
                aria-label="Abrir menu"
              >
                ☰
              </button>
              <div>
                <h1>
                  {usuario.role === "portaria" &&
                  !["settings", "announcements", "packages"].includes(pagina)
                    ? "Validação de entrada"
                    : titulo[0]}
                </h1>
                <p>{titulo[1]}</p>
              </div>
              <div className="header-actions">
                <button
                  className="notification"
                  aria-label="Ver notificações"
                  onClick={() => {
                    definirNotificacoesAbertas(true);
                    executar(async () => {}, "", true);
                  }}
                >
                  <Icone name="bell" />
                  {dados.notifications?.some((item) => !item.read_at) && <i />}
                </button>
              </div>
            </header>
            <main>{tela}</main>
          </div>
        </div>
      )}
      {informacao && (
        <Janela title="CondoManager" onClose={() => definirInformacao("")}>
          <p className="preserve-lines">{informacao}</p>
          <button onClick={() => definirInformacao("")}>Entendi</button>
        </Janela>
      )}
      {notificacoesAbertas && usuario && (
        <Janela
          title="Notificações"
          onClose={() => definirNotificacoesAbertas(false)}
        >
          <div className="notification-list">
            {(dados.notifications || []).map((item) => (
              <article key={item.id}>
                <h3>
                  {!item.read_at && <span className="notification-dot" />}{" "}
                  {item.title}
                </h3>
                <p>{item.message}</p>
                <small>{formatarDataHora(item.created_at)}</small>
              </article>
            ))}
            {!dados.notifications?.length && (
              <p>Nenhum aviso pessoal por enquanto.</p>
            )}
          </div>
          <div className="form-actions">
            <button
              onClick={() => {
                definirNotificacoesAbertas(false);
                navegar("announcements");
              }}
            >
              Ver comunicados
            </button>
            <button
              className="primary"
              disabled={
                processando ||
                !dados.notifications?.some((item) => !item.read_at)
              }
              onClick={() =>
                executar(
                  () =>
                    requisitarApi("/notifications/read", {
                      method: "POST",
                    }),
                  "Avisos marcados como lidos.",
                )
              }
            >
              Marcar como lidas
            </button>
          </div>
        </Janela>
      )}
    </ContextoErro.Provider>
  );
}
export { Aplicacao as default };
