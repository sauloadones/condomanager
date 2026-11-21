import { useState } from "react";
import { requisitarApi, formatarData } from "../api";
import { Indicador, Cartao, EstadoVazio, Campo } from "../componentes";
function Ocorrencias({
  data: dados,
  go: navegar,
  run: executar,
  busy: processando,
  user: usuario,
  search: busca,
}) {
  const [selecionado, definirSelecionado] = useState(null);
  const registros = (dados.occurrences || []).filter((elemento) =>
    `${elemento.title} ${elemento.location}`
      .toLowerCase()
      .includes(busca.toLowerCase()),
  );
  const atual =
    registros.find((elemento) => elemento.id === selecionado) || registros[0];
  return (
    <>
      <Cartao>
        <div className="status-metrics">
          {[
            ["Em aberto", "amber"],
            ["Em atendimento", "blue"],
            ["Resolvida", "green"],
            ["Aguardando retorno", "teal"],
          ].map(([situacao, tom]) => (
            <div className={`inset ${tom}`} key={situacao}>
              <small>{situacao}</small>
              <strong>
                {
                  registros.filter((elemento) => elemento.status === situacao)
                    .length
                }
              </strong>
            </div>
          ))}
        </div>
      </Cartao>
      <div className="two-columns">
        <Cartao
          title={
            usuario.role === "sindico"
              ? "Ocorrências do condomínio"
              : "Minhas ocorrências"
          }
          action={
            <button
              className="primary"
              onClick={() => navegar("new-occurrence")}
            >
              ＋ Nova ocorrência
            </button>
          }
        >
          <div className="stack">
            {registros.map((item) => (
              <button
                className={`occurrence-row ${atual?.id === item.id ? "chosen" : ""}`}
                key={item.id}
                onClick={() => definirSelecionado(item.id)}
              >
                <div>
                  <small>#OC-{String(item.id).padStart(4, "0")}</small>
                  <strong>{item.title}</strong>
                  <small>{item.location}</small>
                </div>
                <div>
                  <Indicador>{item.status}</Indicador>
                  <small>{formatarData(item.created_at)}</small>
                </div>
                <span>→</span>
              </button>
            ))}
            {!registros.length && <EstadoVazio />}
          </div>
        </Cartao>
        <Cartao
          title={
            atual
              ? `Detalhes · #OC-${String(atual.id).padStart(4, "0")}`
              : "Detalhes"
          }
        >
          {atual ? (
            <>
              <h3>{atual.title}</h3>
              <p className="muted">
                {atual.location} · {atual.priority}
              </p>
              <p>{atual.description}</p>
              <div className="photo-list">
                {atual.photos.map((foto) => (
                  <a
                    key={foto.id}
                    href={`/api/photos/${foto.id}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <img
                      src={`/api/photos/${foto.id}`}
                      alt={`Anexo da ocorrência ${atual.id}`}
                    />
                  </a>
                ))}
              </div>
              <ol className="timeline">
                <li>
                  <strong>Ocorrência registrada</strong>
                  <small>{formatarData(atual.created_at)}</small>
                </li>
                <li>
                  <strong>{atual.status}</strong>
                  <small>
                    {atual.status === "Resolvida"
                      ? "Atendimento concluído."
                      : "Acompanhe as atualizações da administração."}
                  </small>
                </li>
                {atual.messages.map((item) => (
                  <li key={item.id}>
                    <strong>{item.name}</strong>
                    <p>{item.content}</p>
                    <small>{formatarData(item.created_at)}</small>
                  </li>
                ))}
              </ol>
              {usuario.role === "sindico" && (
                <Campo label="Atualizar status">
                  <select
                    value={atual.status}
                    disabled={processando}
                    onChange={(evento) =>
                      executar(
                        () =>
                          requisitarApi(`/occurrences/${atual.id}`, {
                            method: "PATCH",
                            data: {
                              status: evento.target.value,
                            },
                          }),
                        "Status atualizado.",
                      )
                    }
                  >
                    {[
                      "Em aberto",
                      "Em atendimento",
                      "Aguardando retorno",
                      "Resolvida",
                    ].map((situacao) => (
                      <option key={situacao}>{situacao}</option>
                    ))}
                  </select>
                </Campo>
              )}
              <form
                key={atual.id}
                className="message-form"
                onSubmit={async (evento) => {
                  evento.preventDefault();
                  const formulario = evento.currentTarget;
                  const textoConteudo = new FormData(formulario).get("content");
                  if (
                    await executar(
                      () =>
                        requisitarApi(`/occurrences/${atual.id}/messages`, {
                          method: "POST",
                          data: {
                            content: textoConteudo,
                          },
                        }),
                      "Mensagem enviada.",
                    )
                  )
                    formulario.reset();
                }}
              >
                <input
                  name="content"
                  aria-label="Mensagem da ocorrência"
                  placeholder="Escrever uma mensagem…"
                  required
                  maxLength={2000}
                />
                <button
                  className="primary"
                  aria-label="Enviar mensagem"
                  disabled={processando}
                >
                  →
                </button>
              </form>
            </>
          ) : (
            <EstadoVazio>Selecione uma ocorrência.</EstadoVazio>
          )}
        </Cartao>
      </div>
    </>
  );
}
export { Ocorrencias };
function NovaOcorrencia({ go: navegar, run: executar, busy: processando }) {
  const [arquivos, definirArquivos] = useState([]);
  return (
    <div className="two-columns">
      <Cartao title="Descreva a solicitação">
        <p className="muted">
          Quanto mais detalhes, mais rápido o condomínio poderá ajudar.
        </p>
        <form
          onSubmit={(evento) => {
            evento.preventDefault();
            const formulario = new FormData(evento.currentTarget);
            executar(async () => {
              await requisitarApi("/occurrences", {
                method: "POST",
                data: formulario,
              });
              navegar("occurrences");
            }, "Ocorrência registrada com sucesso.");
          }}
        >
          <Campo label="Categoria">
            <select name="category">
              {["Manutenção", "Segurança", "Convivência", "Outros"].map(
                (situacao) => (
                  <option key={situacao}>{situacao}</option>
                ),
              )}
            </select>
          </Campo>
          <div className="form-grid">
            <Campo
              label="Local"
              name="location"
              placeholder="Bloco B · 2º andar"
              required
              maxLength={200}
            />
            <Campo label="Prioridade">
              <select name="priority" defaultValue="Média">
                {["Baixa", "Média", "Alta"].map((situacao) => (
                  <option key={situacao}>{situacao}</option>
                ))}
              </select>
            </Campo>
          </div>
          <Campo
            label="Título"
            name="title"
            placeholder="Descreva o problema em poucas palavras"
            required
            maxLength={150}
          />
          <Campo label="Descrição">
            <textarea
              name="description"
              placeholder="O que aconteceu? Desde quando?"
              required
              maxLength={4000}
              rows={5}
            />
          </Campo>
          <Campo label="Fotos e anexos">
            <div className="upload">
              <input
                type="file"
                name="photos"
                accept="image/jpeg,image/png"
                multiple
                onChange={(evento) =>
                  definirArquivos(
                    [...evento.target.files].map((arquivo) => arquivo.name),
                  )
                }
              />
              <strong>Selecione até 3 fotos</strong>
              <small>JPG ou PNG · até 10 MB por arquivo</small>
            </div>
          </Campo>
          {arquivos.length > 0 && (
            <p className="muted">{arquivos.join(" · ")}</p>
          )}
          <div className="inset blue">
            <strong>☑ Ocorrência privada</strong>
            <p>
              Somente você e o síndico/gestor terão acesso. Outros moradores e a
              portaria não podem visualizar esta ocorrência.
            </p>
          </div>
          <div className="form-actions">
            <button type="button" onClick={() => navegar("occurrences")}>
              Cancelar
            </button>
            <button className="primary" disabled={processando}>
              {processando ? "Enviando…" : "Enviar ocorrência"}
            </button>
          </div>
        </form>
      </Cartao>
      <div className="stack">
        <Cartao title="Acompanhamento">
          <p className="muted">Etapas após o envio</p>
          <ol className="timeline">
            {[
              ["Registro", "Protocolo criado na hora"],
              ["Triagem", "Categoria e prioridade avaliadas"],
              ["Atendimento", "Equipe responsável atualiza o status"],
              ["Conclusão", "Histórico fica disponível"],
            ].map(([titulo, texto]) => (
              <li key={titulo}>
                <strong>{titulo}</strong>
                <small>{texto}</small>
              </li>
            ))}
          </ol>
        </Cartao>
        <Cartao title="Antes de enviar" className="amber">
          <p>• Não exponha dados pessoais nas fotos.</p>
          <p>• Em emergência, contate a portaria.</p>
          <p>• Consulte as atualizações na tela de ocorrências.</p>
        </Cartao>
      </div>
    </div>
  );
}
export { NovaOcorrencia };
