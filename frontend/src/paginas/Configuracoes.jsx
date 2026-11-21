import { useState } from "react";
import { requisitarApi, iniciais } from "../api";
import { Indicador, Cartao, Campo, Janela } from "../componentes";
import "./servicos.css";
function Configuracoes({
  user: usuario,
  setUser: definirUsuario,
  run: executar,
  busy: processando,
  signOut: sairDaConta,
}) {
  const [senha, definirSenha] = useState(false);
  const [foto, definirFoto] = useState(false);
  const gestor = usuario.role === "sindico";
  const perfis = {
    sindico: "Síndico / gestor",
    morador: "Morador",
    portaria: "Portaria",
  };
  const permissoes = gestor
    ? [
        ["Gerenciar moradores", "401a4"],
        ["Publicar comunicados", "5dacc"],
        ["Acompanhar financeiro", "de0e7"],
        ["Configurar portaria", "cdf4d"],
      ]
    : usuario.role === "morador"
      ? [
          ["Reservar áreas", "401a4"],
          ["Acompanhar suas cobranças", "de0e7"],
          ["Consultar suas encomendas", "cdf4d"],
        ]
      : [
          ["Registrar encomendas", "cdf4d"],
          ["Validar entradas", "401a4"],
        ];
  return (
    <>
      <Cartao className="profile-header settings-header">
        {usuario.photo_version ? (
          <img
            className="profile-photo"
            src={`/api/me/photo?v=${usuario.photo_version}`}
            alt="Sua foto de perfil"
          />
        ) : (
          <span className="avatar large">{iniciais(usuario.name)}</span>
        )}
        <div>
          <h2>{usuario.name}</h2>
          <p>{perfis[usuario.role]}</p>
          <small>Condo Parque Azul · {usuario.unit}</small>
          <div>
            <Indicador>Perfil ativo</Indicador>
          </div>
        </div>
        <button onClick={() => definirFoto(true)}>Alterar foto</button>
      </Cartao>
      <div className="two-columns settings-layout">
        <Cartao title="Dados do perfil">
          <p className="muted">
            Informações usadas na identificação e comunicação.
          </p>
          <form
            key={`${usuario.id}:${usuario.email}:${usuario.name}:${usuario.phone}:${usuario.weekly}:${usuario.management_period}`}
            onSubmit={(evento) => {
              evento.preventDefault();
              const valores = Object.fromEntries(
                new FormData(evento.currentTarget),
              );
              executar(
                async () =>
                  definirUsuario(
                    await requisitarApi("/me", {
                      method: "PATCH",
                      data: {
                        ...valores,
                        weekly: valores.weekly === "on",
                      },
                    }),
                  ),
                "Perfil atualizado.",
              );
            }}
          >
            <div className="form-grid">
              <Campo
                label="Nome completo"
                name="name"
                defaultValue={usuario.name}
                required
                maxLength={200}
              />
              <Campo
                label="E-mail"
                name="email"
                type="email"
                defaultValue={usuario.email}
                required
              />
              <Campo
                label="Telefone"
                name="phone"
                defaultValue={usuario.phone}
                maxLength={30}
              />
              <Campo label="Condomínio" value="Condo Parque Azul" readOnly />
              <Campo label="Função" value={perfis[usuario.role]} readOnly />
              {gestor ? (
                <Campo
                  label="Período de gestão"
                  name="management_period"
                  defaultValue={usuario.management_period}
                  maxLength={80}
                  placeholder="Jan 2026 – Dez 2027"
                />
              ) : (
                <Campo label="Unidade" value={usuario.unit} readOnly />
              )}
            </div>
            <h3>Preferências de comunicação</h3>
            <label className="check inset notice-toggle">
              <img className="icon" src="/assets/7a562.svg" alt="" />
              <span>
                <strong>Resumo semanal da administração</strong>
                <small>Preferência para envio por e-mail</small>
              </span>
              <input
                className="switch"
                type="checkbox"
                name="weekly"
                defaultChecked={Boolean(usuario.weekly)}
              />
            </label>
            <p className="muted">
              Preferência salva. O serviço de envio ainda não está conectado.
            </p>
            <div className="form-actions settings-actions">
              <button className="primary" disabled={processando}>
                ✓ Salvar alterações
              </button>
              <button type="reset">Cancelar</button>
            </div>
          </form>
        </Cartao>
        <div className="stack">
          <Cartao
            title={
              gestor ? "Permissões administrativas" : "Permissões do perfil"
            }
          >
            <p className="muted">Acessos vinculados ao perfil</p>
            <div className="stack">
              {permissoes.map(([texto, icone]) => (
                <div className="permission-row" key={texto}>
                  <span className="icon-tile blue">
                    <img className="icon" src={`/assets/${icone}.svg`} alt="" />
                  </span>
                  <strong>{texto}</strong>
                  <span className="permission-enabled" aria-label="Permitido">
                    ✓
                  </span>
                </div>
              ))}
            </div>
            <small>Permissões definidas pela gestão do sistema.</small>
          </Cartao>
          <Cartao title="Segurança da conta">
            <button className="security-row" onClick={() => definirSenha(true)}>
              <span className="icon-tile blue">
                <img className="icon" src="/assets/cdf4d.svg" alt="" />
              </span>
              <span>
                <strong>Senha de acesso</strong>
                <small>Alterar a senha da sua conta</small>
              </span>
              <span>→</span>
            </button>
            <div className="inset security-pending">
              <strong>Verificação em duas etapas</strong>
              <small>Ainda não disponível nesta versão.</small>
            </div>
            <button
              className="link"
              onClick={() => executar(sairDaConta, "", false)}
            >
              Sair da conta
            </button>
          </Cartao>
        </div>
      </div>
      {foto && (
        <Janela
          title="Alterar foto de perfil"
          onClose={() => definirFoto(false)}
        >
          <form
            onSubmit={(evento) => {
              evento.preventDefault();
              const valores = new FormData(evento.currentTarget);
              executar(async () => {
                const resultado = await requisitarApi("/me/photo", {
                  method: "POST",
                  data: valores,
                });
                definirUsuario({
                  ...usuario,
                  ...resultado,
                });
                definirFoto(false);
              }, "Foto atualizada.");
            }}
          >
            <Campo label="Foto (JPG ou PNG, até 10 MB)">
              <input
                type="file"
                name="photo"
                accept="image/jpeg,image/png"
                required
              />
            </Campo>
            <button className="primary full" disabled={processando}>
              Salvar foto
            </button>
          </form>
        </Janela>
      )}
      {senha && (
        <Janela title="Alterar senha" onClose={() => definirSenha(false)}>
          <form
            onSubmit={(evento) => {
              evento.preventDefault();
              const valores = Object.fromEntries(
                new FormData(evento.currentTarget),
              );
              executar(
                async () => {
                  await requisitarApi("/password", {
                    method: "POST",
                    data: valores,
                  });
                  definirUsuario(null);
                },
                "Senha alterada. Entre novamente.",
                false,
              );
            }}
          >
            <Campo
              label="Senha atual"
              name="current"
              type="password"
              autoComplete="current-password"
              required
            />
            <Campo
              label="Nova senha (mínimo 10 caracteres)"
              name="new"
              type="password"
              autoComplete="new-password"
              minLength={10}
              required
            />
            <button className="primary full" disabled={processando}>
              Salvar nova senha
            </button>
          </form>
        </Janela>
      )}
    </>
  );
}
export { Configuracoes };
