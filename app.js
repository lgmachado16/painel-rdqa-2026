const CONFIG_PLOT = { displayModeBar: false, responsive: true };
const STATUS_PREENCHIMENTO = ["Completo", "Incompleto", "Não iniciado"];
const STATUS_VALIDACAO = ["Validado", "Em validação", "Não validado"];
const COR_FILL = { Completo: "#2dd4bf", Incompleto: "#f59e0b", "Não iniciado": "#64748b" };
const COR_VALID = { Validado: "#38bdf8", "Em validação": "#a78bfa", "Não validado": "#475569" };
const RECORTE_STATUS = { Geral: "status_geral", "Ações": "status_acao", Meta: "status_meta" };
const RECORTE_PCT = { Geral: "perc_geral", "Ações": "perc_acao", Meta: "perc_meta" };

let painel = null;

function layoutBase() {
  return {
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    font: { color: "#e8eaed", family: "Segoe UI, sans-serif", size: 12 },
    legend: { orientation: "h", yanchor: "top", y: -0.18, x: 0, bgcolor: "rgba(0,0,0,0)" },
    margin: { l: 36, r: 16, t: 36, b: 48 },
    xaxis: { gridcolor: "#2a3344", zeroline: false, linecolor: "#2a3344" },
    yaxis: { gridcolor: "#2a3344", zeroline: false, linecolor: "#2a3344" },
  };
}

function figuraVazia(texto) {
  const layout = layoutBase();
  layout.annotations = [{ text: texto || "Sem dados para o recorte", showarrow: false, xref: "paper", yref: "paper", x: 0.5, y: 0.5, font: { color: "#9aa3b2", size: 13 } }];
  layout.xaxis = { visible: false };
  layout.yaxis = { visible: false };
  return { data: [], layout };
}

function desenhar(id, figura) {
  if (typeof Plotly === "undefined" || !document.getElementById(id)) return;
  Plotly.react(id, figura.data, figura.layout, CONFIG_PLOT);
}

function textoHtml(valor) {
  return String(valor ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function pct(parte, total) {
  if (total <= 0) return "0%";
  return `${((100 * parte) / total).toFixed(1).replace(".", ",")}%`;
}

function mediaPct(valores) {
  if (!valores.length) return "0,0%";
  const media = valores.reduce((soma, valor) => soma + Number(valor || 0), 0) / valores.length;
  return `${(100 * media).toFixed(1).replace(".", ",")}%`;
}

function naturalCompare(esquerda, direita) {
  const partes = (valor) => String(valor).split(/(\d+)/).map((parte) => (/^\d+$/.test(parte) ? Number(parte) : parte));
  const a = partes(esquerda);
  const b = partes(direita);
  const limite = Math.max(a.length, b.length);
  for (let indice = 0; indice < limite; indice += 1) {
    if (a[indice] === undefined) return -1;
    if (b[indice] === undefined) return 1;
    if (a[indice] === b[indice]) continue;
    if (typeof a[indice] === "number" && typeof b[indice] === "number") return a[indice] - b[indice];
    return String(a[indice]) < String(b[indice]) ? -1 : 1;
  }
  return 0;
}

function valoresSelect(id) {
  return [...document.getElementById(id).selectedOptions].map((opcao) => opcao.value).filter(Boolean);
}

function preencherMulti(id, valores, selecionados) {
  const select = document.getElementById(id);
  const atuais = new Set(selecionados || valoresSelect(id));
  select.innerHTML = "";
  valores.forEach((valor) => {
    const opcao = document.createElement("option");
    opcao.value = valor;
    opcao.textContent = valor;
    opcao.selected = atuais.has(valor);
    select.appendChild(opcao);
  });
}

function unicos(lista, chave) {
  return [...new Set(lista.map((item) => item[chave]).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

function filtrar(lista, filtros) {
  return lista.filter((item) => {
    if (filtros.secretarias.length && !filtros.secretarias.includes(item.secretaria)) return false;
    if (filtros.areas.length && !filtros.areas.includes(item.area)) return false;
    if (filtros.responsaveis.length && !filtros.responsaveis.includes(item.responsavel)) return false;
    if (filtros.status.length && !filtros.status.includes(item.status_acao)) return false;
    return true;
  });
}

function contar(lista, chave, ordem) {
  const mapa = Object.fromEntries(ordem.map((nome) => [nome, 0]));
  lista.forEach((item) => {
    if (mapa[item[chave]] !== undefined) mapa[item[chave]] += 1;
  });
  return mapa;
}

function kpiCard(rotulo, valor, sub, tom) {
  return `<div class="kpi-card"><div class="kpi-label">${textoHtml(rotulo)}</div><div class="kpi-value ${tom}">${textoHtml(valor)}</div><div class="kpi-sub">${textoHtml(sub)}</div></div>`;
}

function figDonut(contagens) {
  const total = STATUS_PREENCHIMENTO.reduce((soma, nome) => soma + contagens[nome], 0);
  if (!total) return figuraVazia();
  const layout = layoutBase();
  layout.title = { text: "Distribuição do status", font: { size: 13, color: "#9aa3b2" } };
  return {
    data: [{
      type: "pie",
      labels: STATUS_PREENCHIMENTO,
      values: STATUS_PREENCHIMENTO.map((nome) => contagens[nome]),
      hole: 0.62,
      marker: { colors: STATUS_PREENCHIMENTO.map((nome) => COR_FILL[nome]), line: { color: "#1a2230", width: 2 } },
      textinfo: "percent",
      hovertemplate: "%{label}: %{value} (%{percent})<extra></extra>",
    }],
    layout,
  };
}

function figSerie(historico, campo) {
  if (!historico.length) return figuraVazia();
  const grupos = {};
  historico.forEach((item) => {
    if (!item.t) return;
    const chave = `${item.t}||${item[campo]}`;
    grupos[chave] = (grupos[chave] || 0) + 1;
  });
  const layout = layoutBase();
  layout.title = { text: "Evolução por extração", font: { size: 13, color: "#9aa3b2" } };
  layout.yaxis.title = { text: "Metas" };
  layout.xaxis.title = { text: "Extração" };
  const data = STATUS_PREENCHIMENTO.map((status) => {
    const pontos = Object.entries(grupos)
      .filter(([chave]) => chave.endsWith(`||${status}`))
      .map(([chave, n]) => ({ t: chave.split("||")[0], n }))
      .sort((a, b) => a.t.localeCompare(b.t));
    return {
      type: "scatter",
      mode: "lines+markers",
      name: status,
      x: pontos.map((ponto) => ponto.t),
      y: pontos.map((ponto) => ponto.n),
      line: { color: COR_FILL[status], width: 2 },
      marker: { size: 6 },
      hovertemplate: `%{x}<br>${status}: %{y}<extra></extra>`,
    };
  });
  return { data, layout };
}

function figStackSe(lista, campo) {
  if (!lista.length) return figuraVazia();
  const secretarias = unicos(lista, "secretaria");
  const layout = layoutBase();
  layout.barmode = "stack";
  layout.title = { text: "Status por secretaria executiva", font: { size: 13, color: "#9aa3b2" } };
  layout.yaxis.tickformat = ".0%";
  layout.yaxis.title = { text: "Participação" };
  const data = STATUS_PREENCHIMENTO.map((status) => ({
    type: "bar",
    name: status,
    x: secretarias,
    y: secretarias.map((secretaria) => {
      const doGrupo = lista.filter((item) => item.secretaria === secretaria);
      const n = doGrupo.filter((item) => item[campo] === status).length;
      return doGrupo.length ? n / doGrupo.length : 0;
    }),
    marker: { color: COR_FILL[status] },
    hovertemplate: `%{x}<br>${status}: %{y:.1%}<extra></extra>`,
  }));
  return { data, layout };
}

function figMeanSe(lista, campo) {
  if (!lista.length) return figuraVazia();
  const medias = unicos(lista, "secretaria").map((secretaria) => {
    const valores = lista.filter((item) => item.secretaria === secretaria).map((item) => Number(item[campo] || 0));
    const media = valores.reduce((soma, valor) => soma + valor, 0) / valores.length;
    return { secretaria, media };
  }).sort((a, b) => b.media - a.media);
  const layout = layoutBase();
  layout.title = { text: "Média de preenchimento por secretaria", font: { size: 13, color: "#9aa3b2" } };
  layout.yaxis.tickformat = ".0%";
  layout.yaxis.title = { text: "Preenchimento médio" };
  return {
    data: [{
      type: "bar",
      x: medias.map((item) => item.secretaria),
      y: medias.map((item) => item.media),
      marker: { color: "#38bdf8" },
      hovertemplate: "%{x}<br>Média: %{y:.1%}<extra></extra>",
    }],
    layout,
  };
}

function figCarga(completas) {
  if (!completas.length) return figuraVazia("Nenhuma meta completa no recorte");
  const responsaveis = unicos(completas, "responsavel").sort((a, b) => {
    const na = completas.filter((item) => item.responsavel === a).length;
    const nb = completas.filter((item) => item.responsavel === b).length;
    return na - nb;
  });
  const layout = layoutBase();
  layout.barmode = "stack";
  layout.title = { text: "Carga de qualificação por responsável — metas completas", font: { size: 13, color: "#9aa3b2" } };
  layout.xaxis.title = { text: "Metas completas" };
  layout.margin.l = 90;
  const data = STATUS_VALIDACAO.map((status) => ({
    type: "bar",
    orientation: "h",
    name: status,
    y: responsaveis,
    x: responsaveis.map((nome) => completas.filter((item) => item.responsavel === nome && item.validacao === status).length),
    marker: { color: COR_VALID[status] },
    customdata: responsaveis.map((nome) => completas.filter((item) => item.responsavel === nome).length),
    hovertemplate: `%{y}<br>${status}: %{x} de %{customdata}<extra></extra>`,
  }));
  return { data, layout };
}

function classeStatus(status) {
  if (status === "Completo") return "completo";
  if (status === "Incompleto") return "incompleto";
  return "";
}

function classeValidacao(status) {
  if (status === "Validado") return "validado";
  if (status === "Em validação") return "em-validacao";
  return "";
}

function render() {
  if (!painel) return;
  const recorte = document.getElementById("filtro-recorte").value || "Geral";
  const campoStatus = RECORTE_STATUS[recorte] || "status_geral";
  const campoPct = RECORTE_PCT[recorte] || "perc_geral";
  const secretarias = valoresSelect("filtro-se");
  const areasDisponiveis = unicos(
    painel.snapshot.filter((item) => !secretarias.length || secretarias.includes(item.secretaria)),
    "area",
  );
  const areasAtuais = valoresSelect("filtro-area").filter((area) => areasDisponiveis.includes(area));
  preencherMulti("filtro-area", areasDisponiveis, areasAtuais);

  const filtros = {
    secretarias,
    areas: areasAtuais,
    status: valoresSelect("filtro-status"),
    responsaveis: valoresSelect("filtro-responsavel"),
  };
  const snap = filtrar(painel.snapshot, filtros);
  const hist = filtrar(painel.historico, filtros);
  const total = snap.length;
  const fill = contar(snap, campoStatus, STATUS_PREENCHIMENTO);
  const valid = contar(snap, "validacao", STATUS_VALIDACAO);
  const completas = snap.filter((item) => item.status_geral === "Completo");
  const compValid = contar(completas, "validacao", STATUS_VALIDACAO);

  document.getElementById("subtitulo").textContent =
    `Última extração ${painel.dt_extracao} · ${total} meta(s) no recorte` +
    (painel.hierarquia ? ` · hierarquia ${painel.hierarquia}` : "");

  document.getElementById("kpis-preenchimento").innerHTML = [
    kpiCard("Completo", String(fill.Completo), pct(fill.Completo, total), "kpi-completo"),
    kpiCard("Incompleto", String(fill.Incompleto), pct(fill.Incompleto, total), "kpi-incompleto"),
    kpiCard("Não iniciado", String(fill["Não iniciado"]), pct(fill["Não iniciado"], total), "kpi-nao-iniciado"),
    kpiCard("Ações", mediaPct(snap.map((item) => item.perc_acao)), "média de preenchimento", "kpi-neutral"),
    kpiCard("Justificativa", mediaPct(snap.map((item) => item.perc_just)), "média de preenchimento", "kpi-neutral"),
    kpiCard("Meta", mediaPct(snap.map((item) => item.perc_meta)), "média de preenchimento", "kpi-neutral"),
  ].join("");

  document.getElementById("kpis-validacao").innerHTML = [
    kpiCard("Validado", String(valid.Validado), pct(valid.Validado, total), "kpi-validado"),
    kpiCard("Em validação", String(valid["Em validação"]), pct(valid["Em validação"], total), "kpi-em-validacao"),
    kpiCard("Não validado", String(valid["Não validado"]), pct(valid["Não validado"], total), "kpi-nao-validado"),
  ].join("");

  document.getElementById("kpis-completas").innerHTML = [
    kpiCard("Completas validadas", pct(compValid.Validado, completas.length), `${compValid.Validado} de ${completas.length} metas completas`, "kpi-validado"),
    kpiCard("Completas em validação", pct(compValid["Em validação"], completas.length), `${compValid["Em validação"]} de ${completas.length} metas completas`, "kpi-em-validacao"),
    kpiCard("Completas não validadas", pct(compValid["Não validado"], completas.length), `${compValid["Não validado"]} de ${completas.length} metas completas`, "kpi-nao-validado"),
    kpiCard("Metas completas no recorte", String(completas.length), "universo usado nos percentuais ao lado", "kpi-completo"),
  ].join("");

  desenhar("fig-donut", figDonut(fill));
  desenhar("fig-serie", figSerie(hist, campoStatus));
  desenhar("fig-stack-se", figStackSe(snap, campoStatus));
  desenhar("fig-mean-se", figMeanSe(snap, campoPct));
  desenhar("fig-carga", figCarga(completas));
  ligarCliqueSecretaria();

  const linhas = [...snap].sort((a, b) => naturalCompare(a.id, b.id));
  document.getElementById("tabela-corpo").innerHTML = linhas.map((item) => {
    const percentual = `${(100 * Number(item[campoPct] || 0)).toFixed(1).replace(".", ",")}%`;
    return `<tr>
      <td>${textoHtml(item.id)}</td>
      <td>${textoHtml(item.secretaria)}</td>
      <td>${textoHtml(item.area)}</td>
      <td class="${classeStatus(item[campoStatus])}">${textoHtml(item[campoStatus])}</td>
      <td>${percentual}</td>
      <td class="${classeValidacao(item.validacao)}">${textoHtml(item.validacao)}</td>
      <td>${textoHtml(item.responsavel)}</td>
    </tr>`;
  }).join("");
}

function exportar() {
  if (!painel || typeof XLSX === "undefined") return;
  const recorte = document.getElementById("filtro-recorte").value || "Geral";
  const campoStatus = RECORTE_STATUS[recorte] || "status_geral";
  const campoPct = RECORTE_PCT[recorte] || "perc_geral";
  const filtros = {
    secretarias: valoresSelect("filtro-se"),
    areas: valoresSelect("filtro-area"),
    status: valoresSelect("filtro-status"),
    responsaveis: valoresSelect("filtro-responsavel"),
  };
  const linhas = filtrar(painel.snapshot, filtros)
    .sort((a, b) => naturalCompare(a.id, b.id))
    .map((item) => ({
      Meta: item.id,
      Secretaria: item.secretaria,
      Área: item.area,
      Status: item[campoStatus],
      "%": `${(100 * Number(item[campoPct] || 0)).toFixed(1).replace(".", ",")}%`,
      Validação: item.validacao,
      "Responsável ASPLAN": item.responsavel,
    }));
  if (!linhas.length) return;
  const planilha = XLSX.utils.json_to_sheet(linhas);
  const livro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(livro, planilha, "Fila");
  XLSX.writeFile(livro, "fila-operacional-rdqa2.xlsx");
}

function limpar() {
  ["filtro-se", "filtro-area", "filtro-status", "filtro-responsavel"].forEach((id) => {
    [...document.getElementById(id).options].forEach((opcao) => {
      opcao.selected = false;
    });
  });
  document.getElementById("filtro-recorte").value = "Geral";
  render();
}

function ligarEventos() {
  ["filtro-se", "filtro-area", "filtro-recorte", "filtro-status", "filtro-responsavel"].forEach((id) => {
    document.getElementById(id).addEventListener("change", render);
  });
  document.getElementById("btn-exportar").addEventListener("click", exportar);
  document.getElementById("btn-clear").addEventListener("click", limpar);
  document.getElementById("btn-refresh").addEventListener("click", () => carregar(true));
  document.getElementById("logo").addEventListener("error", (evento) => {
    evento.target.hidden = true;
  });
}

function ligarCliqueSecretaria() {
  const grafico = document.getElementById("fig-stack-se");
  if (!grafico || grafico.dataset.ligado === "1") return;
  grafico.dataset.ligado = "1";
  grafico.on("plotly_click", (evento) => {
    const secretaria = evento.points && evento.points[0] && evento.points[0].x;
    if (!secretaria) return;
    [...document.getElementById("filtro-se").options].forEach((opcao) => {
      opcao.selected = opcao.value === secretaria;
    });
    render();
  });
}

async function carregar(forcar) {
  const aviso = document.getElementById("aviso");
  try {
    const endereco = `dados/painel.json?v=20261222a${forcar ? `&t=${Date.now()}` : ""}`;
    const resposta = await fetch(endereco);
    if (!resposta.ok) throw new Error(`HTTP ${resposta.status}`);
    painel = await resposta.json();
    preencherMulti("filtro-se", unicos(painel.snapshot, "secretaria"), []);
    preencherMulti("filtro-status", STATUS_PREENCHIMENTO, []);
    const responsaveis = unicos(painel.snapshot, "responsavel").sort((a, b) => {
      if (a === "Sem responsável") return 1;
      if (b === "Sem responsável") return -1;
      return a.localeCompare(b, "pt-BR");
    });
    preencherMulti("filtro-responsavel", responsaveis, []);
    aviso.hidden = true;
    render();
    if (typeof Plotly === "undefined") {
      aviso.hidden = false;
      aviso.textContent = "Os dados foram lidos, mas a biblioteca dos gráficos não carregou. Atualize com Ctrl+F5.";
    }
  } catch (erro) {
    aviso.hidden = false;
    aviso.textContent = "Não foi possível ler dados/painel.json. Rode exportar-site.bat.";
    document.getElementById("subtitulo").textContent = "Aguardando a exportação";
  }
}

ligarEventos();
carregar(false);
