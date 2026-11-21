// Um único ponto para conversar com o Python e tratar erros da API.
async function requisitarApi(
  caminho,
  { method: metodo = "GET", data: dados } = {},
) {
  const formularioComArquivo = dados instanceof FormData;
  let resposta;
  try {
    resposta = await fetch(`/api${caminho}`, {
      method: metodo,
      credentials: "same-origin",
      headers: {
        "X-Condo-Request": "1",
        ...(!formularioComArquivo && dados
          ? {
              "Content-Type": "application/json",
            }
          : {}),
      },
      body: dados
        ? formularioComArquivo
          ? dados
          : JSON.stringify(dados)
        : undefined,
    });
  } catch {
    throw new Error(
      "Sem conexão com o servidor. Verifique a internet e tente novamente.",
    );
  }
  const resultado = await resposta.json().catch(() => ({}));
  if (!resposta.ok) {
    const erro = new Error(
      resultado.error || "Não foi possível concluir a operação.",
    );
    erro.status = resposta.status;
    throw erro;
  }
  return resultado;
}
export { requisitarApi };
const FUSO_BRASIL = "America/Sao_Paulo";
export { FUSO_BRASIL };
function estaNoPeriodo(inicio, fim, agora = Date.now()) {
  return (
    dataBrasilia(inicio).getTime() <= agora &&
    agora <= dataBrasilia(fim).getTime()
  );
}

// O Python grava horários civis de Brasília sem offset no banco existente.
// Datas com Z ou offset explícito já representam um instante completo.
export { estaNoPeriodo };
function dataBrasilia(valor) {
  if (valor instanceof Date) return valor;
  const texto = String(valor);
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto))
    return new Date(`${texto}T12:00:00-03:00`);
  return new Date(
    /[zZ]$|[+-]\d{2}:?\d{2}$/.test(texto) ? texto : `${texto}-03:00`,
  );
}
const formatarDataHora = (valor, opcoes = {}) =>
  valor
    ? new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "short",
        timeStyle: "medium",
        ...opcoes,
        timeZone: FUSO_BRASIL,
      }).format(dataBrasilia(valor))
    : "—";
export { formatarDataHora };
const formatarData = (valor) =>
  valor
    ? new Intl.DateTimeFormat("pt-BR", {
        dateStyle: "medium",
        timeZone: FUSO_BRASIL,
      }).format(dataBrasilia(valor))
    : "—";
export { formatarData };
function dataLocal(dados) {
  if (!dados) {
    const partes = new Intl.DateTimeFormat("en-CA", {
      timeZone: FUSO_BRASIL,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date());
    const parte = (tipo) => partes.find((item) => item.type === tipo).value;
    return `${parte("year")}-${parte("month")}-${parte("day")}`;
  }
  // Objetos usados como células do calendário representam datas, não instantes.
  return `${dados.getFullYear()}-${String(dados.getMonth() + 1).padStart(2, "0")}-${String(dados.getDate()).padStart(2, "0")}`;
}
export { dataLocal };
const iniciais = (nome) =>
  nome
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((parte) => parte[0])
    .join("");
export { iniciais };
