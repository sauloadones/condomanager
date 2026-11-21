import { useEffect, useId, useRef, useState } from "react";
import flatpickr from "flatpickr";
import { Portuguese } from "flatpickr/dist/l10n/pt.js";
import "flatpickr/dist/flatpickr.css";

// React controla os dois campos: um visível em português e outro oculto em ISO.
// O calendário não cria inputs extras nem move elementos gerenciados pelo React.
function CampoData({
  label: rotulo,
  type: tipo,
  value: valor,
  defaultValue: valorInicial = "",
  onChange: aoAlterar,
  min: minimo,
  max: maximo,
  name: nome,
  ...propriedades
}) {
  const entrada = useRef(null);
  const calendario = useRef(null);
  const seletor = useRef(null);
  const alteracao = useRef(aoAlterar);
  alteracao.current = aoAlterar;
  const [valorArmazenado, definirValorArmazenado] = useState(
    valor ?? valorInicial,
  );
  const ultimoValor = useRef(valor ?? valorArmazenado);
  ultimoValor.current = valor ?? valorArmazenado;
  const identificador = useId();
  const comHorario = tipo === "datetime-local";
  const formatoIso = comHorario ? "Y-m-d\\TH:i" : "Y-m-d";
  useEffect(() => {
    const instancia = flatpickr(entrada.current, {
      locale: {
        ...Portuguese,
        monthAriaLabel: "Mês",
        yearAriaLabel: "Ano",
        hourAriaLabel: "Hora",
        minuteAriaLabel: "Minuto",
      },
      enableTime: comHorario,
      time_24hr: true,
      dateFormat: comHorario ? "d/m/Y H:i" : "d/m/Y",
      ariaDateFormat: "d \\d\\e F \\d\\e Y",
      disableMobile: true,
      allowInput: true,
      appendTo: calendario.current,
      onChange: (datas, _, atual) => {
        const valorIso = datas.length
          ? atual.formatDate(datas[0], formatoIso)
          : "";
        definirValorArmazenado(valorIso);
        alteracao.current?.({
          target: {
            value: valorIso,
          },
        });
      },
    });
    if (ultimoValor.current)
      instancia.setDate(ultimoValor.current, false, formatoIso);
    seletor.current = instancia;
    return () => {
      instancia.destroy();
      seletor.current = null;
    };
  }, [comHorario, formatoIso]);
  useEffect(() => {
    const interpretar = (dados) =>
      dados ? flatpickr.parseDate(dados, formatoIso) : undefined;
    seletor.current?.set("minDate", interpretar(minimo));
    seletor.current?.set("maxDate", interpretar(maximo));
  }, [minimo, maximo, formatoIso]);
  useEffect(() => {
    if (valor !== undefined)
      seletor.current?.setDate(valor || null, false, formatoIso);
  }, [valor, formatoIso]);
  return (
    <div className="field brazil-date-field">
      <label htmlFor={identificador}>{rotulo}</label>
      <input
        ref={entrada}
        {...propriedades}
        id={identificador}
        aria-label={rotulo}
        type="text"
        placeholder={comHorario ? "dd/mm/aaaa hh:mm" : "dd/mm/aaaa"}
      />
      <input type="hidden" name={nome} value={valor ?? valorArmazenado} />
      <div ref={calendario} />
    </div>
  );
}
export { CampoData };
