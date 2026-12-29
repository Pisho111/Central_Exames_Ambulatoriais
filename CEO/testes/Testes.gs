/**
 * testes/Testes.gs — testes de integração executados no próprio Apps Script,
 * com dados fictícios marcados como TESTE (coluna Teste = SIM, nomes com "TESTE CEO").
 * PDFs de teste vão para CEA/_Testes CEO/... Nada é apagado.
 * Acesso: somente administrador, pela página ?pagina=testes do Web App de teste.
 */

var TESTE_PREFIXO = 'TESTE CEO';

function api_testes_executar(etapa) {
  return executarApi_('testes_' + etapa, function () {
    exigirAdmin_();
    var fn = TESTES_ETAPAS_[etapa];
    if (!fn) throw new ErroNegocio_('Etapa de teste desconhecida: ' + etapa);
    var r = [];
    function check(nome, condicao, detalhe) { r.push({ nome: nome, ok: !!condicao, detalhe: detalhe === undefined ? '' : String(detalhe) }); }
    try { fn(check); } catch (e) { check('Erro inesperado na etapa', false, (e && e.message) + ' ' + (e && e.stack || '')); }
    var falhas = r.filter(function (x) { return !x.ok; });
    registrarLog_('TESTE_INTEGRACAO', 'Testes', etapa, (r.length - falhas.length) + '/' + r.length + ' ok' +
      (falhas.length ? ' | FALHAS: ' + falhas.map(function (x) { return x.nome + ' [' + x.detalhe + ']'; }).join(' ; ') : ''));
    return r;
  });
}

/** Dados fictícios padronizados. */
function testeEmpregado_(n) {
  return {
    nome: TESTE_PREFIXO + ' Empregado ' + n, registroAC: 'TST-AC-' + n, r3: 'TST-R3-' + n,
    dataNascimento: '01/01/1990', empresa: TESTE_PREFIXO + ' Empresa Fictícia', contato: '0000-000' + n
  };
}
function testeTecnico_() {
  var t = listarTecnicos_(true).filter(function (x) { return x.nome === TESTE_PREFIXO + ' Técnico A'; })[0];
  if (t) {
    if (!t.ativo) comLock_(function () { salvarTecnicoInterno_({ id: t.id, nome: t.nome, coren: t.coren, ativo: true }); });
    return t;
  }
  return comLock_(function () { return salvarTecnicoInterno_({ nome: TESTE_PREFIXO + ' Técnico A', coren: 'TESTE-0001', ativo: true }); });
}
function testeEmpregadoId_(n) {
  var e = buscarEmpregados_('TST-AC-' + n)[0];
  return e || null;
}
/** Dados do empregado de teste já com o ID do cadastro (cria se não existir). */
function testeEmpregadoComId_(n) {
  var e = testeEmpregadoId_(n) || comLock_(function () { return salvarEmpregadoInterno_(testeEmpregado_(n)); });
  return Object.assign(testeEmpregado_(n), { id: e.id, contato: e.contato });
}
function contarPaginasPdf_(blob) {
  var s = blob.getDataAsString('ISO-8859-1');
  var m = s.match(/\/Type\s*\/Page(?!s)/g);
  return m ? m.length : -1;
}
function verificarPdfDoExame_(check, id, paginasEsperadas, pastaTipo) {
  var r = buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', id);
  check(id + ': registro gravado', !!r);
  if (!r) return;
  check(id + ': status CONCLUIDO', r.Status === CEO.STATUS.CONCLUIDO, r.Status);
  check(id + ': marcado como teste', r.Teste === 'SIM');
  var arq = DriveApp.getFileById(String(r.PDF_ID));
  var blob = arq.getBlob();
  check(id + ': arquivo é PDF', blob.getContentType() === 'application/pdf', blob.getContentType());
  check(id + ': nome no padrão', /^.+ - .+ - \d{2}-\d{2}-\d{4} - [A-Z]{3}-\d{8}-[0-9A-F]{4}\.pdf$/.test(arq.getName()), arq.getName());
  var pag = contarPaginasPdf_(blob);
  check(id + ': ' + paginasEsperadas + ' página(s)', pag === paginasEsperadas || pag === -1, pag === -1 ? 'contagem não verificável' : pag);
  var mes = arq.getParents().next(), ano = mes.getParents().next(), tipo = ano.getParents().next(), base = tipo.getParents().next();
  var p = analisarData_(dataParaTexto_(r.Data_Exame));
  check(id + ': pasta ' + [base.getName(), tipo.getName(), ano.getName(), mes.getName()].join('/'),
    base.getName() === CEO.PASTA_TESTES && tipo.getName() === pastaTipo && ano.getName() === String(p.a) && mes.getName() === nomePastaMes_(p.m));
  var acesso = arq.getSharingAccess();
  check(id + ': PDF não é público', acesso !== DriveApp.Access.ANYONE && acesso !== DriveApp.Access.ANYONE_WITH_LINK, acesso);
}

var TESTES_ETAPAS_ = {
  /** Estrutura da planilha (idempotente). */
  planilha: function (check) {
    var antes = planilha_().getSheets().map(function (s) { return s.getName(); });
    var rel = configurarPlanilha();
    var depois = planilha_().getSheets().map(function (s) { return s.getName(); });
    check('abas existentes preservadas', antes.every(function (n) { return depois.indexOf(n) !== -1; }), antes.join(', '));
    check('Registros_PD4503 intacta', depois.indexOf('Registros_PD4503') !== -1);
    estruturasAbas_().forEach(function (e) { check('aba ' + e.nome, depois.indexOf(e.nome) !== -1); });
    check('sem divergências de cabeçalho', !rel.divergencias.length, JSON.stringify(rel));
    var rel2 = configurarPlanilha();
    check('segunda execução não cria nada', !rel2.criadas.length && !rel2.cabecalhosAcrescentados.length, JSON.stringify(rel2));
  },

  /** Cadastros: técnico, empregado, empresa, duplicidade e injeção de fórmula. */
  cadastros: function (check) {
    var t = testeTecnico_();
    check('técnico de teste ativo', !!t.id, t.id);
    var lista = listarTecnicos_(false);
    check('técnico aparece na lista de ativos', lista.some(function (x) { return x.id === t.id; }));
    var e = testeEmpregadoId_(1) || comLock_(function () { return salvarEmpregadoInterno_(testeEmpregado_(1)); });
    check('empregado criado/encontrado', !!e.id, e.id);
    ['TESTE CEO Empregado 1', 'TST-AC-1', 'tst-r3-1', 'teste ceo empregado'].forEach(function (termo) {
      check('pesquisa por "' + termo + '"', buscarEmpregados_(termo).some(function (x) { return x.id === e.id; }));
    });
    var dup = null;
    try { comLock_(function () { salvarEmpregadoInterno_(testeEmpregado_(1)); }); } catch (err) { dup = err; }
    check('recusa AC/R3 duplicado', dup instanceof ErroNegocio_, dup && dup.message);
    var inj = testeEmpregadoId_(2) || comLock_(function () { return salvarEmpregadoInterno_(Object.assign(testeEmpregado_(2), { contato: '=1+1' })); });
    var linha = buscarPorChave_(ABAS.EMPREGADOS.nome, 'ID', inj.id);
    check('injeção de fórmula neutralizada (contato "=1+1" gravado como texto)', String(linha.Contato) === '=1+1', linha.Contato);
    var sh = aba_(ABAS.EMPREGADOS.nome);
    var col = mapaCabecalhos_(sh).mapa.Contato + 1;
    check('célula sem fórmula', sh.getRange(linha._linha, col).getFormula() === '');
    check('empresa nova pesquisável', listarEmpresas_('fictícia').some(function (x) { return x.nome === TESTE_PREFIXO + ' Empresa Fictícia'; }));
    var erroVal = null;
    try { comLock_(function () { salvarEmpregadoInterno_({ nome: 'X' }); }); } catch (err2) { erroVal = err2; }
    check('validação no servidor recusa cadastro incompleto', erroVal instanceof ErroValidacao_, erroVal && erroVal.message);
  },

  /** Exames dos três módulos, PDF, Drive e integridade. */
  exames: function (check) {
    var t = testeTecnico_();
    var hoje = hojeTexto_();
    var tox = salvarExame_('TOXICOLOGICO', {
      teste: true, empregado: testeEmpregadoComId_(1), tecnicoId: t.id, motivo: 'Sorteio', data: hoje, hora: '09:50', resultado: 'Apto',
      campos: { temperatura: '35,5', medicamento1: 'TESTE medicamento fictício', resultadoUrina: 'negativo', observacao: 'Registro de teste' }
    });
    check('Toxicológico salvo', tox.ok && tox.pdf, tox.id);
    verificarPdfDoExame_(check, tox.id, 2, 'Toxicológico');
    var det = buscarPorChave_('TOX_Dados', 'ID_Exame', tox.id);
    check('TOX_Dados vinculado pelo ID', !!det && Number(det.Temperatura_C) === 35.5 && String(det.Temperatura_Texto) === '35,5');

    var etil = salvarExame_('ETILOMETRO', {
      teste: true, empregado: testeEmpregadoComId_(1), tecnicoId: t.id, motivo: 'Rotina', data: hoje, hora: '10:15', resultado: 'Apto',
      campos: { nEtilometro: 'TESTE-08857', valor: '0,000', nTeste: '9170', ocorrencias: '' }
    });
    check('Etilômetro salvo', etil.ok && etil.pdf, etil.id);
    verificarPdfDoExame_(check, etil.id, 2, 'Etilômetro');
    check('Etilômetro reconhece o Toxicológico do mesmo dia', etil.par && etil.par.tipo === 'TOXICOLOGICO' && !!etil.par.pdf, etil.par && etil.par.id);
    check('ETIL_Dados vinculado pelo ID', !!buscarPorChave_('ETIL_Dados', 'ID_Exame', etil.id));

    var ved = salvarExame_('PD4503', {
      teste: true, empregado: testeEmpregadoComId_(1), tecnicoId: t.id, data: hoje,
      campos: { ramal: '0000', setor: 'TESTE', funcao: 'TESTE', tipoSensitivo: 'SACARINA', respValvula: 'VALVULADO',
                respModelo: 'TESTE', respCA: '000', respTipo: 'MEIA_FACE', respPff: 'PFF2', respTamanho: 'M', bombeadas: '10',
                correcaoVisao: 'NA', pressaoPositiva: 'SATISFATORIO', pressaoNegativa: 'SATISFATORIO', resultadoVedacao: 'SATISFATORIO',
                exercicio1: 'SIM', exercicio2: 'SIM', exercicio3: 'SIM', exercicio4: 'SIM', exercicio5: 'SIM', exercicio6: 'SIM', exercicio7: 'SIM',
                comentarios: 'Registro de teste da CEO', agentesRisco: 'TESTE', horasDia: '8', diasSemana: '5', esforcoFisico: 'NAO',
                aceitacao: 'APROVADO', operadorMatricula: 'TESTE', medDeformidades: 'NAO', medDoencasPulmonares: 'NAO',
                medDoencasCardiovasculares: 'NAO', medDoencasNeurologicas: 'NAO', medAlteracoesPsiquiatricas: 'NAO', medOutro: 'Nenhum',
                medEspirometria: 'NAO', resultadoMedico: 'SEM_RESTRICOES', dataProximoTeste: hoje, dataProximaEspirometria: hoje,
                cidade: 'Timóteo', dataAvaliacao: hoje, medicoNome: 'TESTE Médico Fictício' }
    });
    check('Ensaio de Vedação salvo', ved.ok && ved.pdf, ved.id);
    verificarPdfDoExame_(check, ved.id, 1, 'Ensaios de Vedação');
    var regVed = buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', ved.id);
    check('Resultado do ensaio no registro central', regVed && regVed.Resultado === 'Satisfatório', regVed && regVed.Resultado);
    check('Snapshot do examinador (nome e COREN)', regVed && regVed.Tecnico_Nome === t.nome && String(regVed.Tecnico_COREN) === String(t.coren));

    var erro = null;
    try { salvarExame_('ETILOMETRO', { teste: true, empregado: testeEmpregadoComId_(1), tecnicoId: t.id, motivo: 'Inexistente', data: '31/02/2026', hora: '25:00', resultado: 'Talvez', campos: {} }); }
    catch (e) { erro = e; }
    check('servidor recusa exame inválido', erro instanceof ErroValidacao_, erro && erro.erros && erro.erros.map(function (x) { return x.campo; }).join(','));

    var b = pdfBase64DoExame_(tox.id);
    check('PDF disponível para impressão (base64 %PDF)', b.base64.indexOf('JVBER') === 0, b.nome);
    check('Registros_PD4503 do sistema antigo não recebeu linhas', lerTodos_('Registros_PD4503').every(function (r) { return String(r.ID).indexOf('VED-') !== 0; }));
  },

  /** Histórico, filtros, paginação e dashboard. */
  consultas: function (check) {
    var todos = consultarHistorico_({ termo: TESTE_PREFIXO, incluirTestes: true }, 1, 100);
    check('histórico encontra registros de teste por nome', todos.total > 0, todos.total);
    var semTestes = consultarHistorico_({ termo: TESTE_PREFIXO }, 1, 100);
    check('registros de teste ocultos por padrão', semTestes.total === 0, semTestes.total);
    ['PD4503', 'TOXICOLOGICO', 'ETILOMETRO'].forEach(function (tipo) {
      var r = consultarHistorico_({ tipo: tipo, incluirTestes: true, termo: TESTE_PREFIXO }, 1, 100);
      check('filtro por tipo ' + tipo, r.total > 0 && r.itens.every(function (i) { return i.tipo === tipo; }), r.total);
    });
    var ac = consultarHistorico_({ termo: 'TST-AC-1', incluirTestes: true }, 1, 100);
    check('pesquisa por AC', ac.total > 0);
    var r3 = consultarHistorico_({ termo: 'TST-R3-1', incluirTestes: true }, 1, 100);
    check('pesquisa por R3', r3.total > 0);
    var t = testeTecnico_();
    var ex = consultarHistorico_({ tecnicoId: t.id, incluirTestes: true }, 1, 100);
    check('filtro por examinador', ex.total > 0 && ex.itens.every(function (i) { return i.tecnicoNome === t.nome; }));
    var hoje = hojeTexto_();
    var dia = consultarHistorico_({ dataInicio: hoje, dataFim: hoje, incluirTestes: true, termo: TESTE_PREFIXO }, 1, 100);
    check('filtro por data', dia.total > 0);
    var futuro = consultarHistorico_({ dataInicio: '01/01/2099', incluirTestes: true }, 1, 100);
    check('filtro de período vazio', futuro.total === 0);
    var p1 = consultarHistorico_({ incluirTestes: true, termo: TESTE_PREFIXO }, 1, 2);
    check('paginação (2 por página)', p1.itens.length <= 2 && p1.paginas === Math.ceil(p1.total / 2), p1.paginas);
    var item = p1.itens[0] || {};
    check('histórico não expõe DN nem contato', !('dataNascimento' in item) && !('contato' in item));
    var d = dashboard_({ incluirTestes: true });
    check('dashboard: total por tipo soma o total do período', d.tipos.reduce(function (s, x) { return s + x.total; }, 0) === d.totalPeriodo, d.totalPeriodo);
    check('dashboard: série mensal', d.mensal.length > 0, d.mensal.length);
    check('dashboard: examinadores', d.examinadores.length > 0);
    // O técnico fictício não deve aparecer para os técnicos reais após os testes.
    comLock_(function () { salvarTecnicoInterno_({ id: t.id, nome: t.nome, coren: t.coren, ativo: false }); });
    check('técnico de teste desativado ao final', !listarTecnicos_(false).some(function (x) { return x.id === t.id; }));
  }
};

/** Para o teste de concorrência (chamado em paralelo pela página de testes). */
function api_testes_exameConcorrente(n) {
  return executarApi_('testes_concorrencia', function () {
    exigirAdmin_();
    var t = testeTecnico_();
    var r = salvarExame_('ETILOMETRO', {
      teste: true, empregado: testeEmpregadoComId_(1), tecnicoId: t.id, motivo: 'Rotina', data: hojeTexto_(), hora: '11:0' + (n % 10),
      resultado: 'Apto', campos: { nEtilometro: 'TESTE-CONC', valor: '0,000', nTeste: 'CONC-' + n, ocorrencias: 'Teste de concorrência' }
    });
    return { id: r.id, pdf: !!r.pdf };
  });
}

function api_testes_verificarIds(ids) {
  return executarApi_('testes_verificarIds', function () {
    exigirAdmin_();
    var regs = lerColuna_(ABAS.REGISTROS.nome, 'ID_Exame');
    var det = lerColuna_('ETIL_Dados', 'ID_Exame');
    return ids.map(function (id) {
      return { id: id, registros: regs.filter(function (x) { return x === id; }).length, detalhes: det.filter(function (x) { return x === id; }).length };
    });
  });
}
