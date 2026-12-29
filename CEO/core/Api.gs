/**
 * core/Api.gs — as ÚNICAS funções públicas chamadas pelo navegador (google.script.run).
 * Todas passam por executarApi_: controle de acesso, tratamento de erro e
 * resposta padronizada { ok, dados } | { ok:false, erro, erros }.
 * Funções internas terminam com "_" e não são expostas ao cliente.
 */

function executarApi_(nome, fn) {
  try {
    exigirAcesso_();
    return { ok: true, dados: fn() };
  } catch (e) {
    if (e instanceof ErroValidacao_) return { ok: false, erro: 'Revise os campos destacados.', erros: e.erros };
    if (e instanceof ErroNegocio_) return { ok: false, erro: e.message };
    console.error('[' + nome + '] ' + (e && e.stack || e));
    return { ok: false, erro: 'Não foi possível concluir a operação. Tente novamente; se persistir, avise o responsável.' };
  }
}

/** Dados iniciais da aplicação. */
function api_inicializar() {
  return executarApi_('inicializar', function () {
    if (!planilhaConfigurada_()) {
      if (!ehAdmin_()) throw new ErroNegocio_('A CEO ainda não foi configurada. Peça ao responsável para abrir o sistema uma vez.');
      configurarPlanilha_(); // primeira abertura pelo responsável: cria só as abas que faltam
    } else if (estruturaDesatualizada_()) {
      configurarPlanilha_(); // versão nova do app: acrescenta abas e colunas que faltam
    }
    return {
      app: { nome: CEO.NOME_APP, versao: CEO.VERSAO },
      admin: ehAdmin_(),
      usuario: { email: usuarioAtual_(), nome: ehAdmin_() ? nomeDoAcesso_(usuarioAtual_()) : '' },
      prazoAlteracaoH: CEO.PRAZO_ALTERACAO_H,
      hoje: hojeTexto_(),
      agora: agoraHoraTexto_(),
      modulos: modulosPublicos_(),
      tecnicos: listarTecnicos_(false).map(function (t) { return { id: t.id, nome: t.nome, coren: t.coren }; })
    };
  });
}

function api_buscarEmpregados(termo) {
  return executarApi_('buscarEmpregados', function () { return buscarEmpregados_(termo); });
}

function api_listarEmpregados(termo, pagina, tamanho) {
  return executarApi_('listarEmpregados', function () { return listarEmpregados_(termo, pagina, tamanho); });
}

function api_salvarEmpregado(dados) {
  return executarApi_('salvarEmpregado', function () {
    return comLock_(function () { return salvarEmpregadoInterno_(dados); });
  });
}

/** Índice leve (ID, nome, AC, R3, empresa) para pesquisa instantânea no navegador. */
function api_indiceEmpregados() {
  return executarApi_('indiceEmpregados', function () { return indiceEmpregados_(); });
}

function api_obterEmpregado(id) {
  return executarApi_('obterEmpregado', function () { return obterEmpregado_(limparTexto_(id)); });
}

function api_importarEmpregados(linhas, opcoes) {
  return executarApi_('importarEmpregados', function () {
    exigirAdmin_();
    return comLock_(function () { return importarEmpregados_(linhas, opcoes); });
  });
}

function api_salvarEmpresa(dados) {
  return executarApi_('salvarEmpresa', function () {
    exigirAdmin_();
    return comLock_(function () { return salvarEmpresa_(dados); });
  });
}

function api_unificarEmpresas(idDestino, idsOrigem) {
  return executarApi_('unificarEmpresas', function () {
    exigirAdmin_();
    return comLock_(function () { return unificarEmpresas_(idDestino, idsOrigem); });
  });
}

function api_listarAcessos() {
  return executarApi_('listarAcessos', function () { exigirAdmin_(); return listarAcessos_(); });
}

function api_salvarAcesso(dados) {
  return executarApi_('salvarAcesso', function () {
    exigirAdmin_();
    return comLock_(function () { return salvarAcesso_(dados); });
  });
}

function api_listarEmpresas(termo) {
  return executarApi_('listarEmpresas', function () { return listarEmpresas_(termo); });
}

function api_listarTecnicos(incluirInativos) {
  return executarApi_('listarTecnicos', function () {
    if (incluirInativos) exigirAdmin_();
    return listarTecnicos_(!!incluirInativos);
  });
}

function api_salvarTecnico(dados) {
  return executarApi_('salvarTecnico', function () {
    exigirAdmin_();
    return comLock_(function () { return salvarTecnicoInterno_(dados); });
  });
}

function api_salvarExame(tipo, payload) {
  return executarApi_('salvarExame', function () { return salvarExame_(tipo, payload); });
}

/** Confirma se um envio chegou a ser gravado (queda de conexão). null = não gravado. */
function api_verificarEnvio(chave) {
  return executarApi_('verificarEnvio', function () { return verificarEnvio_(chave); });
}

function api_obterExame(idExame) {
  return executarApi_('obterExame', function () { return obterExameParaEdicao_(limparTexto_(idExame)); });
}

/** `autorId`: técnico identificado na tela inicial (contas compartilhadas). */
function api_corrigirExame(idExame, payload, motivo, autorId) {
  return executarApi_('corrigirExame', function () { return corrigirExame_(limparTexto_(idExame), payload, motivo, autorId); });
}

function api_cancelarExame(idExame, motivo, autorId) {
  return executarApi_('cancelarExame', function () { return cancelarExame_(limparTexto_(idExame), motivo, autorId); });
}

function api_completarExame(idExame, parte, campos, autorId, chave) {
  return executarApi_('completarExame', function () { return completarExame_(limparTexto_(idExame), parte, campos, autorId, chave); });
}

function api_pendencias() {
  return executarApi_('pendencias', function () { return pendencias_(); });
}

/** Só os convocados: consulta leve, repetida pela tela para mostrar quem acabou de chegar. */
function api_convocados() {
  return executarApi_('convocados', function () { return listarConvocados_(); });
}

function api_excluirConvocado(id, autorId) {
  return executarApi_('excluirConvocado', function () {
    return comLock_(function () { return mudarConvocado_(limparTexto_(id), true, autorId); });
  });
}

function api_restaurarConvocado(id, autorId) {
  return executarApi_('restaurarConvocado', function () {
    return comLock_(function () { return mudarConvocado_(limparTexto_(id), false, autorId); });
  });
}

/** Biblioteca que junta dois PDFs (assets/PdfLib.html, em base64). Só é enviada quando usada. */
function api_bibliotecaPdf() {
  return executarApi_('bibliotecaPdf', function () { return HtmlService.createHtmlOutputFromFile('assets/PdfLib').getContent(); });
}

function api_regerarPdf(idExame) {
  return executarApi_('regerarPdf', function () { return regerarPdfExame_(limparTexto_(idExame)); });
}

function api_obterPdf(idExame) {
  return executarApi_('obterPdf', function () { return pdfBase64DoExame_(limparTexto_(idExame)); });
}

function api_consultarHistorico(filtros, pagina, tamanho) {
  return executarApi_('consultarHistorico', function () { return consultarHistorico_(filtros, pagina, tamanho); });
}

function api_exportarHistorico(filtros) {
  return executarApi_('exportarHistorico', function () { exigirAdmin_(); return exportarHistorico_(filtros); });
}

function api_dashboard(filtros) {
  return executarApi_('dashboard', function () { return dashboard_(filtros); });
}
