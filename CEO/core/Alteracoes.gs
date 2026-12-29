/**
 * core/Alteracoes.gs — correção, cancelamento e complemento de exames.
 *
 * - Corrigir e cancelar: até CEO.PRAZO_ALTERACAO_H horas depois do registro (ou do
 *   último complemento), com motivo obrigatório. Vale para técnicos e administradores.
 * - Completar: adaptação e parte médica do ensaio de vedação, sem prazo.
 * - A versão anterior (dados e PDF) nunca é apagada: fica na aba Alteracoes, com quem
 *   fez, quando e por quê, e o PDF antigo continua no Drive marcado como SUBSTITUIDO
 *   ou CANCELADO no nome.
 */

/** Dentro do prazo e não cancelado? */
function exameAlteravel_(r) {
  if (String(r.Status) === CEO.STATUS.CANCELADO) return false;
  var base = [r.Criado_Em, r.Completado_Em].reduce(function (m, d) {
    return Object.prototype.toString.call(d) === '[object Date]' ? Math.max(m, d.getTime()) : m;
  }, 0);
  return base > 0 && Date.now() - base <= CEO.PRAZO_ALTERACAO_H * 3600000;
}

function registroPorId_(id) {
  var r = buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', id);
  if (!r) throw new ErroNegocio_('Exame não encontrado: ' + id);
  return r;
}
function exigirAlteravel_(r) {
  if (String(r.Status) === CEO.STATUS.CANCELADO) throw new ErroNegocio_('Este exame já foi cancelado.');
  if (!exameAlteravel_(r)) {
    throw new ErroNegocio_('O prazo de ' + CEO.PRAZO_ALTERACAO_H + ' horas para corrigir ou cancelar este exame terminou.');
  }
}
function motivoAlteracao_(motivo) {
  var v = new Validador_();
  v.texto('motivoAlteracao', 'O motivo', motivo, { obrigatorio: true, min: 5, max: 200 });
  if (!v.ok()) throw new ErroValidacao_(v.erros);
  return v.valores.motivoAlteracao;
}

/** Dados do exame para o formulário de correção ou de complemento. */
function obterExameParaEdicao_(id) {
  var r = registroPorId_(id);
  if (String(r.Status) === CEO.STATUS.CANCELADO) throw new ErroNegocio_('Este exame foi cancelado.');
  var modulo = obterModulo_(r.Tipo);
  var det = buscarPorChave_(modulo.abaDetalhes, 'ID_Exame', id);
  if (!det) throw new ErroNegocio_('Detalhes do exame não encontrados.');
  var e = exameDeRegistro_(r, modulo.deLinhaDetalhes(det));
  e.alteravel = exameAlteravel_(r);
  return e;
}

/** Guarda a versão anterior na aba Alteracoes. Chamar dentro de comLock_, antes de gravar. */
function guardarVersaoAnterior_(acao, r, det, motivo, autor, chave) {
  function texto(o) {
    var t = {};
    Object.keys(o || {}).forEach(function (k) {
      if (k === '_linha' || k === 'Chave_Envio' || o[k] === '') return;
      t[k] = /_Em$/.test(k) ? dataHoraParaTexto_(o[k]) : /^Data_/.test(k) ? dataParaTexto_(o[k]) : o[k];
    });
    return t;
  }
  inserir_(ABAS.ALTERACOES.nome, {
    Data_Hora: new Date(), ID_Exame: String(r.ID_Exame), Acao: acao, Motivo: motivo, Autor: autor, Usuario: usuarioAtual_(),
    Revisao: Number(r.Revisao || 0), PDF_Anterior_ID: String(r.PDF_ID || ''),
    Dados_Anteriores: JSON.stringify({ registro: texto(r), detalhes: texto(det) }).slice(0, 49000), Chave_Envio: chave || ''
  });
}

/** Examinador na correção: técnicos não trocam; administradores podem trocar. */
function tecnicoDaCorrecao_(r, idPedido) {
  var idAtual = String(r.Tecnico_ID);
  var id = ehAdmin_() && idPedido ? String(idPedido) : idAtual;
  if (id !== idAtual) return obterTecnicoAtivo_(id);
  var t = listarTecnicos_(true).filter(function (x) { return x.id === id; })[0]; // pode estar inativo hoje
  return t && t.coren ? t : { id: idAtual, nome: String(r.Tecnico_Nome || ''), coren: String(r.Tecnico_COREN || '') };
}

function corrigirExame_(id, payload, motivo, autorId) {
  payload = payload || {};
  var repetido = verificarEnvio_(payload.chave);
  if (repetido) return repetido;
  var r0 = registroPorId_(id);
  exigirAlteravel_(r0);
  motivo = motivoAlteracao_(motivo);
  var autor = autorDaOperacao_(autorId);
  var modulo = obterModulo_(r0.Tipo);
  var teste = String(r0.Teste) === 'SIM';
  var valido = validarExame_(modulo, payload, teste, function () { return tecnicoDaCorrecao_(r0, payload.tecnicoId); });
  var val = valido.valores, tecnico = valido.tecnico;

  var antigo = '';
  var exame = comLock_(function () {
    if (payload.chave && buscarPorChave_(ABAS.ALTERACOES.nome, 'Chave_Envio', chaveEnvio_(payload.chave) || '-')) return null;
    var r = registroPorId_(id);
    exigirAlteravel_(r);
    var det = buscarPorChave_(modulo.abaDetalhes, 'ID_Exame', id);
    if (modulo.horaAutomatica) val.hora = String(r.Hora_Exame || '');
    // Empregado igual ao do exame: não mexe no cadastro.
    var atual = exameDeRegistro_(r, {}).empregado, novo = valido.empregado;
    var igual = novo.id === atual.id && ['nome', 'registroAC', 'r3', 'dataNascimento', 'empresa', 'contato']
      .every(function (k) { return novo[k] === atual[k]; });
    var empregado = igual ? atual : salvarEmpregadoInterno_(payload.empregado);
    guardarVersaoAnterior_('CORRIGIR', r, det, motivo, autor, chaveEnvio_(payload.chave));
    antigo = String(r.PDF_ID || '');
    var revisao = Number(r.Revisao || 0) + 1;
    atualizarPorChave_(modulo.abaDetalhes, 'ID_Exame', id, modulo.paraLinhaDetalhes(id, val.campos));
    atualizarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', id, Object.assign(linhaRegistro_(modulo, val, empregado, tecnico), {
      PDF_ID: '', PDF_Link: '', PDF_Nome: '', Status: CEO.STATUS.PDF_PENDENTE, Revisao: revisao,
      Alterado_Em: new Date(), Alterado_Por: autor, Motivo_Alteracao: motivo
    }));
    registrarLog_('CORRIGIR_EXAME', modulo.id, id, 'Revisao ' + revisao + ' por ' + autor);
    return montarExame_(modulo, id, val, empregado, tecnico, teste, revisao);
  });
  if (!exame) return resultadoDoRegistro_(registroPorId_(id));
  marcarArquivoPdf_(antigo, 'SUBSTITUIDO');
  return concluirGravacao_(modulo, exame);
}

function cancelarExame_(id, motivo, autorId) {
  motivo = motivoAlteracao_(motivo);
  var autor = autorDaOperacao_(autorId);
  var pdf = '';
  comLock_(function () {
    var r = registroPorId_(id);
    exigirAlteravel_(r);
    pdf = String(r.PDF_ID || '');
    guardarVersaoAnterior_('CANCELAR', r, null, motivo, autor, '');
    atualizarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', id, {
      Status: CEO.STATUS.CANCELADO, Alterado_Em: new Date(), Alterado_Por: autor, Motivo_Alteracao: motivo
    });
    registrarLog_('CANCELAR_EXAME', String(r.Tipo), id, 'por ' + autor);
  });
  marcarArquivoPdf_(pdf, 'CANCELADO');
  return { id: id };
}

/** Completa a adaptação ou a parte médica de um ensaio de vedação. parte: 'adaptacao' | 'medica'. */
function completarExame_(id, parte, camposNovos, autorId, chave) {
  var repetido = verificarEnvio_(chave);
  if (repetido) return repetido;
  var lista = { adaptacao: PD4503_ADAPTACAO, medica: PD4503_MEDICOS }[parte];
  if (!lista) throw new ErroNegocio_('Parte desconhecida: ' + parte);
  camposNovos = camposNovos || {};
  var autor = autorDaOperacao_(autorId);
  var modulo = obterModulo_('PD4503');
  var antigo = '';
  var exame = comLock_(function () {
    var r = registroPorId_(id);
    if (String(r.Tipo) !== modulo.id) throw new ErroNegocio_('Só o ensaio de vedação tem partes a completar.');
    if (String(r.Status) === CEO.STATUS.CANCELADO) throw new ErroNegocio_('Este exame foi cancelado.');
    var det = buscarPorChave_(modulo.abaDetalhes, 'ID_Exame', id);
    if (!det) throw new ErroNegocio_('Detalhes do exame não encontrados.');
    var campos = modulo.deLinhaDetalhes(det);
    if (parteCompletaPD4503_(campos, parte)) throw new ErroNegocio_('Esta parte já foi preenchida.');
    lista.forEach(function (k) { campos[k] = camposNovos[k]; });
    // Só a parte informada é cobrada: exames antigos podem ter outros campos vazios.
    var base = exameDeRegistro_(r, campos);
    var v = modulo.validar({ data: base.data, campos: campos });
    var erros = v.erros.filter(function (e) { return lista.indexOf(e.campo) !== -1; });
    lista.forEach(function (k) {
      if (parte === 'adaptacao' && !limparTexto_(camposNovos[k]) && !erros.some(function (e) { return e.campo === k; })) {
        erros.push({ campo: k, mensagem: 'Preenchimento obrigatório.' });
      }
    });
    if (erros.length) throw new ErroValidacao_(erros);
    var gravar = {};
    lista.forEach(function (k) { gravar[k] = base.campos[k] = v.valores.campos[k]; });
    guardarVersaoAnterior_('COMPLETAR', r, det, parte === 'medica' ? 'Parte médica' : 'Adaptação', autor, chaveEnvio_(chave));
    antigo = String(r.PDF_ID || '');
    base.revisao++;
    atualizarPorChave_(modulo.abaDetalhes, 'ID_Exame', id, Object.keys(gravar).reduce(function (o, k) {
      o[k] = pd4503ValorArmazenado_(k, gravar[k]); return o;
    }, {}));
    atualizarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', id, {
      PDF_ID: '', PDF_Link: '', PDF_Nome: '', Status: CEO.STATUS.PDF_PENDENTE, Revisao: base.revisao, Completado_Em: new Date()
    });
    registrarLog_('COMPLETAR_EXAME', modulo.id, id, parte + ' por ' + autor);
    return base;
  });
  marcarArquivoPdf_(antigo, 'SUBSTITUIDO');
  return concluirGravacao_(modulo, exame);
}
