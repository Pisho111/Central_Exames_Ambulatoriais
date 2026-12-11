/**
 * core/Setup.gs — preparação idempotente da planilha CEA.
 *
 * Regras:
 * - Inspeciona as abas existentes antes de qualquer ação.
 * - Cria somente as abas ausentes da CEO.
 * - Em aba existente, apenas acrescenta cabeçalhos ausentes no fim (em células
 *   vazias); nunca renomeia, reordena, limpa ou apaga.
 * - Abas que não pertencem à CEO (ex.: "Registros_PD4503", "Página1") não são tocadas.
 */

/** Todas as estruturas de aba da CEO (núcleo + detalhes dos módulos). */
function estruturasAbas_() {
  var lista = [ABAS.REGISTROS, ABAS.EMPREGADOS, ABAS.TECNICOS, ABAS.LOG];
  listarModulos_().forEach(function (m) {
    lista.push({ nome: m.abaDetalhes, cabecalhos: m.cabecalhosDetalhes, texto: m.colunasTexto || [] });
  });
  return lista;
}

/** Verdadeiro quando todas as abas da CEO já existem (somente leitura). */
function planilhaConfigurada_() {
  var ss = planilha_();
  return estruturasAbas_().every(function (e) { return !!ss.getSheetByName(e.nome); });
}

/**
 * Executar pelo editor (ou pela tela de administração) uma vez após a instalação.
 * Pode ser executada de novo com segurança.
 */
function configurarPlanilha() {
  return comLock_(function () {
    var ss = planilha_();
    var relatorio = { criadas: [], cabecalhosAcrescentados: [], existentesSemAlteracao: [], divergencias: [] };

    estruturasAbas_().forEach(function (est) {
      var sh = ss.getSheetByName(est.nome);
      if (!sh) {
        sh = ss.insertSheet(est.nome);
        sh.getRange(1, 1, 1, est.cabecalhos.length).setValues([est.cabecalhos]);
        formatarAbaNova_(sh, est);
        relatorio.criadas.push(est.nome);
        return;
      }
      var cab = mapaCabecalhos_(sh);
      var ausentes = est.cabecalhos.filter(function (c) { return !cab.mapa.hasOwnProperty(c); });
      if (!ausentes.length) {
        relatorio.existentesSemAlteracao.push(est.nome);
        return;
      }
      // Só acrescenta no fim, em células vazias da linha 1.
      var col = Math.max(cab.total, 0) + 1;
      var destino = sh.getRange(1, col, 1, ausentes.length);
      var ocupado = destino.getValues()[0].some(function (v) { return v !== ''; });
      if (ocupado) {
        relatorio.divergencias.push(est.nome + ': colunas ausentes ' + ausentes.join(', ') + ' (não acrescentadas: células ocupadas)');
        return;
      }
      if (sh.getMaxColumns() < col + ausentes.length - 1) {
        sh.insertColumnsAfter(sh.getMaxColumns(), col + ausentes.length - 1 - sh.getMaxColumns());
      }
      destino.setValues([ausentes]).setFontWeight('bold');
      aplicarFormatoTexto_(sh, est);
      relatorio.cabecalhosAcrescentados.push(est.nome + ': ' + ausentes.join(', '));
    });

    registrarLog_('CONFIGURAR_PLANILHA', 'Planilha', '', JSON.stringify(relatorio));
    Logger.log(JSON.stringify(relatorio, null, 2));
    return relatorio;
  });
}

function formatarAbaNova_(sh, est) {
  var n = est.cabecalhos.length;
  sh.setFrozenRows(1);
  sh.getRange(1, 1, 1, n)
    .setFontWeight('bold')
    .setBackground('#F3EDE4')
    .setFontColor('#3D3229');
  aplicarFormatoTexto_(sh, est);
  // Cabeçalho protegido com aviso (o responsável ainda pode editar conscientemente).
  var protecao = sh.getRange(1, 1, 1, n).protect();
  protecao.setDescription('Cabeçalhos da CEO — não renomear nem reordenar');
  protecao.setWarningOnly(true);
  // Remove colunas extras vazias só em abas recém-criadas (deixa a aba enxuta).
  if (sh.getMaxColumns() > n) sh.deleteColumns(n + 1, sh.getMaxColumns() - n);
}

/** Formata como texto simples as colunas declaradas em `texto`. */
function aplicarFormatoTexto_(sh, est) {
  var cab = mapaCabecalhos_(sh);
  (est.texto || []).forEach(function (c) {
    if (cab.mapa.hasOwnProperty(c)) {
      sh.getRange(1, cab.mapa[c] + 1, sh.getMaxRows(), 1).setNumberFormat('@');
    }
  });
}

/** Diagnóstico somente leitura: abas e cabeçalhos atuais da planilha. */
function inspecionarPlanilha() {
  var ss = planilha_();
  var r = ss.getSheets().map(function (sh) {
    var cab = sh.getLastColumn() ? sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0] : [];
    return { aba: sh.getName(), linhas: sh.getLastRow(), cabecalhos: cab };
  });
  Logger.log(JSON.stringify(r, null, 2));
  return r;
}
