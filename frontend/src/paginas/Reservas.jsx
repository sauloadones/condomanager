import { useState } from "react";
import { requisitarApi, formatarData, dataLocal } from "../api";
import { Indicador, Cartao, EstadoVazio, Campo, Janela } from "../componentes";
function Reservas({
  user: usuario,
  data: dados,
  run: executar,
  busy: processando,
  search: busca,
}) {
  const gestor = usuario.role === "sindico";
  const listados =
    dados[gestor ? "admin-reservations" : "my-reservations"] || [];
  const [data, definirData] = useState(dataLocal());
  const [mes, definirMes] = useState(
    () => new Date(`${dataLocal().slice(0, 7)}-01T12:00:00`),
  );
  const [identificadorArea, definirIdentificadorArea] = useState(1);
  const [horario, definirHorario] = useState("19:00 – 23:00");
  const [aceitouRegras, definirAceitouRegras] = useState(false);
  const [cancelamento, definirCancelamento] = useState(null);
  const area = (dados.areas || []).find(
    (elemento) => elemento.id === identificadorArea,
  );
  const reservas = dados.reservations || [];
  const horarios = ["09:00 – 13:00", "14:00 – 18:00", "19:00 – 23:00"];
  const inicio = new Date(mes.getFullYear(), mes.getMonth(), 1 - mes.getDay());
  const dias = Array.from(
    {
      length: 42,
    },
    (_, indice) =>
      new Date(
        inicio.getFullYear(),
        inicio.getMonth(),
        inicio.getDate() + indice,
      ),
  );
  const horarioOcupado = (valor) =>
    reservas.some(
      (elemento) =>
        elemento.area_id === identificadorArea &&
        elemento.date === data &&
        elemento.slot === valor,
    );
  return (
    <>
      <Cartao className="filters">
        <Campo label="Local">
          <select
            value={identificadorArea}
            onChange={(evento) => {
              definirIdentificadorArea(Number(evento.target.value));
              definirAceitouRegras(false);
            }}
          >
            {(dados.areas || []).map((item) => (
              <option key={item.id} value={item.id}>
                {item.name}
              </option>
            ))}
          </select>
        </Campo>
        <Campo
          label="Data"
          type="date"
          min={gestor ? undefined : dataLocal()}
          value={data}
          onChange={(evento) => {
            definirData(evento.target.value);
            if (evento.target.value) {
              const escolhido = new Date(`${evento.target.value}T12:00:00`);
              definirMes(
                new Date(escolhido.getFullYear(), escolhido.getMonth(), 1),
              );
            }
          }}
        />
        <Campo label="Período">
          <select
            value={horario}
            onChange={(evento) => definirHorario(evento.target.value)}
          >
            {horarios.map((valor) => (
              <option key={valor}>{valor}</option>
            ))}
          </select>
        </Campo>
        <button
          className="primary"
          onClick={() =>
            executar(async () => {}, "Disponibilidade atualizada.")
          }
        >
          Buscar horários
        </button>
      </Cartao>
      <div className="two-columns">
        <Cartao
          title={mes.toLocaleDateString("pt-BR", {
            month: "long",
            year: "numeric",
          })}
          action={
            <div className="calendar-controls">
              <button
                aria-label="Mês anterior"
                onClick={() =>
                  definirMes(new Date(mes.getFullYear(), mes.getMonth() - 1, 1))
                }
              >
                ‹
              </button>
              <button
                aria-label="Próximo mês"
                onClick={() =>
                  definirMes(new Date(mes.getFullYear(), mes.getMonth() + 1, 1))
                }
              >
                ›
              </button>
            </div>
          }
        >
          <div className="calendar" aria-label="Calendário de disponibilidade">
            {["DOM", "SEG", "TER", "QUA", "QUI", "SEX", "SÁB"].map((dia) => (
              <strong key={dia}>{dia}</strong>
            ))}
            {dias.map((dia) => {
              const chave = dataLocal(dia);
              const ocupados = reservas.filter(
                (elemento) =>
                  elemento.area_id === identificadorArea &&
                  elemento.date === chave,
              ).length;
              return (
                <button
                  key={chave}
                  disabled={!gestor && chave < dataLocal()}
                  aria-label={`${formatarData(chave)}, ${ocupados === 3 ? "indisponível" : "disponível"}`}
                  aria-pressed={data === chave}
                  className={`${data === chave ? "selected" : ""} ${dia.getMonth() !== mes.getMonth() ? "outside" : ""}`}
                  onClick={() => {
                    definirData(chave);
                    definirAceitouRegras(false);
                  }}
                >
                  <span>{dia.getDate()}</span>
                  {ocupados > 0 && (
                    <i className={ocupados === 3 ? "red-dot" : "amber-dot"} />
                  )}
                </button>
              );
            })}
          </div>
          <div className="legend">
            <span>🟢 Disponível</span>
            <span>🟠 Parcialmente ocupado</span>
            <span>🔴 Indisponível</span>
          </div>
        </Cartao>
        {gestor ? (
          <Cartao title="Reservas no dia selecionado">
            <p>
              {area?.name} · {formatarData(data)}
            </p>
            <div className="stack">
              {listados
                .filter(
                  (item) =>
                    item.area_id === identificadorArea && item.date === data,
                )
                .map((item) => (
                  <div className="inset" key={item.id}>
                    <strong>
                      {item.resident_name} · Unidade {item.unit}
                    </strong>
                    <p>{item.slot}</p>
                    <Indicador>{item.status}</Indicador>
                    {item.status === "Confirmada" && (
                      <button onClick={() => definirCancelamento(item)}>
                        Cancelar reserva
                      </button>
                    )}
                  </div>
                ))}
              {!listados.some(
                (item) =>
                  item.area_id === identificadorArea && item.date === data,
              ) && (
                <EstadoVazio>
                  Nenhuma reserva para este local e data.
                </EstadoVazio>
              )}
            </div>
          </Cartao>
        ) : (
          <Cartao title="Nova reserva">
            <div className="inset blue">
              <h3>{area?.name || "Carregando áreas…"}</h3>
              <p>{formatarData(data)}</p>
              <small>Capacidade: até {area?.capacity} pessoas</small>
            </div>
            <h3>Horários disponíveis</h3>
            <div className="stack">
              {horarios.map((valor) => (
                <label
                  key={valor}
                  className={`slot ${valor === horario ? "chosen" : ""}`}
                >
                  <input
                    name="slot"
                    type="radio"
                    value={valor}
                    checked={horario === valor}
                    disabled={horarioOcupado(valor)}
                    onChange={() => definirHorario(valor)}
                  />
                  {valor}
                  {horarioOcupado(valor) && <small>Ocupado</small>}
                </label>
              ))}
            </div>
            <div className="inset amber rules">
              <strong>Importante</strong>
              <p>{area?.rules}</p>
              <label className="check">
                <input
                  type="checkbox"
                  checked={aceitouRegras}
                  onChange={(evento) =>
                    definirAceitouRegras(evento.target.checked)
                  }
                />
                Li e aceito as regras do espaço.
              </label>
            </div>
            <button
              className="primary full"
              disabled={
                processando ||
                !aceitouRegras ||
                horarioOcupado(horario) ||
                !data
              }
              onClick={() =>
                executar(async () => {
                  await requisitarApi("/reservations", {
                    method: "POST",
                    data: {
                      area_id: identificadorArea,
                      date: data,
                      slot: horario,
                      accepted: aceitouRegras,
                    },
                  });
                  definirAceitouRegras(false);
                }, "Reserva confirmada!")
              }
            >
              Confirmar reserva
            </button>
          </Cartao>
        )}
      </div>
      <Cartao title={gestor ? "Todas as reservas" : "Minhas reservas"}>
        <div className="stack">
          {listados
            .filter((elemento) =>
              elemento.name.toLowerCase().includes(busca.toLowerCase()),
            )
            .map((item) => (
              <div key={item.id} className="list-row">
                <div>
                  <strong>{item.name}</strong>
                  {gestor && (
                    <small>
                      {item.resident_name} · Unidade {item.unit}
                    </small>
                  )}
                  <small>
                    {formatarData(item.date)} · {item.slot}
                  </small>
                </div>
                <Indicador>{item.status}</Indicador>
                {item.status === "Confirmada" && (
                  <button onClick={() => definirCancelamento(item)}>
                    Cancelar
                  </button>
                )}
              </div>
            ))}
          {!listados.length && <EstadoVazio />}
        </div>
      </Cartao>
      {cancelamento && (
        <Janela
          title="Cancelar reserva?"
          onClose={() => definirCancelamento(null)}
        >
          <p>
            {cancelamento.name} · {formatarData(cancelamento.date)} ·{" "}
            {cancelamento.slot}
          </p>
          {gestor && (
            <p>
              {cancelamento.resident_name} · Unidade {cancelamento.unit}. O
              cancelamento libera o horário e mantém o registro no histórico.
            </p>
          )}
          <button
            className="danger"
            disabled={processando}
            onClick={() =>
              executar(async () => {
                await requisitarApi(`/reservations/${cancelamento.id}`, {
                  method: "DELETE",
                });
                definirCancelamento(null);
              }, "Reserva cancelada.")
            }
          >
            Confirmar cancelamento
          </button>
        </Janela>
      )}
    </>
  );
}
export { Reservas };
