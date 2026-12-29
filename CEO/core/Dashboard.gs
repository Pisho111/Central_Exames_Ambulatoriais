/**
 * core/Dashboard.gs — indicadores operacionais agregados no servidor.
 * Administradores recebem contagens e a lista curta de exames recentes.
 * Técnicos recebem só os exames de hoje e os PDFs pendentes, sem o examinador
 * (o volume por examinador nunca é enviado a eles). Cancelados não são contados.
 */

function painelTecnico_() {
  var hoje = chaveData_(hojeTexto_());
  var nomes = nomesModulos_();
  var validos = ordenarRecentes_(lerTodos_(ABAS.REGISTROS.nome).filter(function (r) {
    return r.ID_Exame && String(r.Teste) !== 'SIM' && String(r.Status) !== CEO.STATUS.CANCELADO;
  }));
  function item(r) {
    return {
      id: String(r.ID_Exame), tipo: String(r.Tipo), tipoNome: nomes[r.Tipo] || String(r.Tipo), nome: String(r.Nome || ''),
      data: dataParaTexto_(r.Data_Exame), hora: String(r.Hora_Exame || ''), temPdf: !!r.PDF_ID
    };
  }
  return {
    tecnico: true,
    hoje: validos.filter(function (r) { return chaveData_(r.Data_Exame) === hoje; }).map(item),
    pendentes: validos.filter(function (r) { return !r.PDF_ID; }).map(item)
  };
}

function dashboard_(filtros) {
  if (!ehAdmin_()) return painelTecnico_();
  var f = normalizarFiltros_(filtros);
  var todas = lerTodos_(ABAS.REGISTROS.nome).filter(function (r) { return String(r.Status) !== CEO.STATUS.CANCELADO; });
  var nomes = nomesModulos_();
  var modulos = listarModulos_();

  var semTeste = todas.filter(function (r) { return r.ID_Exame && (f.incluirTestes || String(r.Teste) !== 'SIM'); });
  var periodo = filtrarRegistros_(todas, f);

  var hoje = analisarData_(hojeTexto_());
  var chaveMesAtual = hoje.a * 100 + hoje.m;

  var porTipo = {}, resultados = {}, examinadores = {}, meses = {};
  modulos.forEach(function (m) { porTipo[m.id] = 0; resultados[m.id] = {}; });

  periodo.forEach(function (r) {
    var tipo = String(r.Tipo);
    porTipo[tipo] = (porTipo[tipo] || 0) + 1;
    var res = String(r.Resultado || 'Sem resultado');
    resultados[tipo] = resultados[tipo] || {};
    resultados[tipo][res] = (resultados[tipo][res] || 0) + 1;
    var ex = String(r.Tecnico_Nome || 'Não informado');
    examinadores[ex] = (examinadores[ex] || 0) + 1;
    var k = Math.floor(chaveData_(r.Data_Exame) / 100); // AAAAMM
    meses[k] = meses[k] || {};
    meses[k][tipo] = (meses[k][tipo] || 0) + 1;
  });

  // Série mensal contínua (meses sem exame aparecem com zero), no máximo 24 meses.
  var chavesMes = Object.keys(meses).map(Number).sort();
  var serie = [];
  if (chavesMes.length) {
    var ini = f.inicio ? Math.floor(f.inicio / 100) : chavesMes[0];
    var fim = f.fim < 99999999 ? Math.floor(f.fim / 100) : Math.max(chavesMes[chavesMes.length - 1], chaveMesAtual);
    var a = Math.floor(ini / 100), m = ini % 100;
    var guarda = 0;
    while (a * 100 + m <= fim && guarda++ < 240) {
      var c = a * 100 + m;
      var item = { chave: c, rotulo: CEO.MESES[m - 1].slice(0, 3).toLowerCase() + '/' + String(a).slice(-2), porTipo: {} };
      modulos.forEach(function (mod) { item.porTipo[mod.id] = (meses[c] && meses[c][mod.id]) || 0; });
      serie.push(item);
      m++; if (m > 12) { m = 1; a++; }
    }
    if (serie.length > 24) serie = serie.slice(-24);
  }

  var recentes = ordenarRecentes_(semTeste.slice()).slice(0, 6).map(function (r) { return registroResumo_(r, nomes); });

  return {
    totalPeriodo: periodo.length,
    hoje: semTeste.filter(function (r) { return chaveData_(r.Data_Exame) === hoje.a * 10000 + hoje.m * 100 + hoje.d; }).length,
    pendentesPdf: semTeste.filter(function (r) { return String(r.Status) === CEO.STATUS.PDF_PENDENTE; }).length,
    tipos: modulos.map(function (m) { return { id: m.id, nome: m.nomeCurto, cor: m.cor, total: porTipo[m.id] || 0 }; }),
    resultados: modulos.map(function (m) {
      var r = resultados[m.id] || {};
      return { tipo: m.id, nome: m.nomeCurto, valores: Object.keys(r).sort().map(function (k) { return { rotulo: k, total: r[k] }; }) };
    }),
    examinadores: Object.keys(examinadores).map(function (k) { return { nome: k, total: examinadores[k] }; })
      .sort(function (x, y) { return y.total - x.total; }).slice(0, 12),
    mensal: serie,
    recentes: recentes
  };
}
