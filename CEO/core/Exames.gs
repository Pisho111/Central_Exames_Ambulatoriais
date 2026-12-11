/**
 * core/Exames.gs — fluxo comum de gravação de qualquer exame.
 *
 * validar (empregado + examinador + módulo)
 *   → [lock] cadastro do empregado, ID único, linha em Registros (PDF_PENDENTE) e detalhes
 *   → gerar PDF pelo template do módulo → salvar na pasta tipo/ano/mês
 *   → [lock] vincular PDF ao registro (CONCLUIDO) → log
 *
 * Se a geração do PDF falhar, o registro permanece PDF_PENDENTE e pode ser
 * regerado (regerarPdfExame_) sem duplicar o exame.
 */

/**
 * payload: { empregado:{id?, nome, registroAC, r3, dataNascimento, empresa, contato},
 *            tecnicoId, motivo, data, hora, resultado, campos:{...}, teste? }
 */
function salvarExame_(tipo, payload) {
  payload = payload || {};
  var modulo = obterModulo_(tipo);
  if (modulo.disponivel === false) throw new ErroNegocio_('Este módulo ainda não está disponível.');
  var teste = payload.teste === true;
  if (teste) exigirAdmin_();

  // 1) Validação completa no servidor (antes de qualquer gravação).
  var erros = [];
  var vEmp = validarEmpregado_(payload.empregado);
  erros = erros.concat(vEmp.erros);
  var vMod = modulo.validar(payload);
  erros = erros.concat(vMod.erros);
  var tecnico = null;
  try { tecnico = obterTecnicoAtivo_(payload.tecnicoId); } catch (e) {
    if (e instanceof ErroValidacao_) erros = erros.concat(e.erros); else throw e;
  }
  if (teste && !/TESTE/i.test(vEmp.valores.nome || '')) {
    erros.push({ campo: 'nome', mensagem: 'Registros de teste devem ter "TESTE" no nome do empregado.' });
  }
  if (erros.length) throw new ErroValidacao_(erros);

  var val = vMod.valores;

  // 2) Gravação dos dados (com lock).
  var exame = comLock_(function () {
    var empregado = salvarEmpregadoInterno_(payload.empregado);
    var id = gerarIdExame_(modulo.prefixoId, val.data);
    inserir_(ABAS.REGISTROS.nome, {
      ID_Exame: id,
      Tipo: modulo.id,
      Data_Exame: textoParaData_(val.data),
      Hora_Exame: val.hora,
      Empregado_ID: empregado.id,
      Nome: empregado.nome,
      Registro_AC: empregado.registroAC,
      R3: empregado.r3,
      Empresa: empregado.empresa,
      Data_Nascimento: textoParaData_(empregado.dataNascimento),
      Contato: empregado.contato,
      Tecnico_ID: tecnico.id,
      Tecnico_Nome: tecnico.nome,
      Tecnico_COREN: tecnico.coren,
      Motivo: val.motivo || '',
      Resultado: val.resultado,
      Status: CEO.STATUS.PDF_PENDENTE,
      Criado_Em: new Date(),
      Versao_Modulo: modulo.versao,
      Teste: teste ? 'SIM' : ''
    });
    inserir_(modulo.abaDetalhes, modulo.paraLinhaDetalhes(id, val.campos));
    registrarLog_('CRIAR_EXAME', modulo.id, id, teste ? 'TESTE' : '');
    return {
      id: id, tipo: modulo.id, data: val.data, hora: val.hora, motivo: val.motivo || '',
      resultado: val.resultado, empregado: empregado, tecnico: tecnico, campos: val.campos, teste: teste
    };
  });

  // 3) PDF + Drive. Falha aqui não perde o registro.
  try {
    var pdf = gerarEArmazenarPdf_(modulo, exame);
    return { ok: true, id: exame.id, pdf: pdf, status: CEO.STATUS.CONCLUIDO };
  } catch (e) {
    console.error('Falha ao gerar PDF de ' + exame.id + ': ' + (e && e.stack || e));
    registrarLog_('FALHA_PDF', modulo.id, exame.id, String(e && e.message || e).slice(0, 300));
    return { ok: true, id: exame.id, pdf: null, status: CEO.STATUS.PDF_PENDENTE,
             aviso: 'O exame foi registrado, mas o PDF não pôde ser gerado agora. Use "Gerar PDF novamente" no histórico.' };
  }
}

/** Gera o PDF do exame, salva no Drive e vincula ao registro. */
function gerarEArmazenarPdf_(modulo, exame) {
  var nome = nomeArquivoPdf_(exame.empregado.nome, modulo.rotuloArquivo, exame.data, exame.id);
  var dados = modulo.dadosDoPdf(exame);
  var blob = modulo.renderizar ? modulo.renderizar(dados, nome) : renderizarPdf_(modulo.template, dados, nome);
  var pasta = pastaDestino_(modulo.pastaDrive, exame.data, exame.teste);
  var arquivo = salvarPdf_(blob, pasta, nome);
  comLock_(function () {
    atualizarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', exame.id, {
      PDF_ID: arquivo.id, PDF_Link: arquivo.url, PDF_Nome: arquivo.nome, Status: CEO.STATUS.CONCLUIDO
    });
  });
  registrarLog_('GERAR_PDF', modulo.id, exame.id, arquivo.nome);
  return arquivo;
}

/** Reconstrói o exame a partir das abas (snapshot gravado) e gera o PDF de novo. */
function regerarPdfExame_(idExame) {
  var r = buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', idExame);
  if (!r) throw new ErroNegocio_('Exame não encontrado: ' + idExame);
  if (String(r.Status) === CEO.STATUS.CONCLUIDO && r.PDF_ID) {
    throw new ErroNegocio_('Este exame já possui PDF. Nenhum documento é substituído.');
  }
  var modulo = obterModulo_(r.Tipo);
  var det = buscarPorChave_(modulo.abaDetalhes, 'ID_Exame', idExame);
  if (!det) throw new ErroNegocio_('Detalhes do exame não encontrados.');
  var exame = exameDeRegistro_(r, modulo.deLinhaDetalhes(det));
  return gerarEArmazenarPdf_(modulo, exame);
}

/** Objeto exame a partir da linha de Registros (snapshot) e dos campos do módulo. */
function exameDeRegistro_(r, campos) {
  return {
    id: String(r.ID_Exame), tipo: String(r.Tipo), data: dataParaTexto_(r.Data_Exame), hora: String(r.Hora_Exame || ''),
    motivo: String(r.Motivo || ''), resultado: String(r.Resultado || ''), teste: String(r.Teste) === 'SIM',
    empregado: {
      id: String(r.Empregado_ID), nome: String(r.Nome || ''), registroAC: String(r.Registro_AC || ''),
      r3: String(r.R3 || ''), empresa: String(r.Empresa || ''),
      dataNascimento: dataParaTexto_(r.Data_Nascimento), contato: String(r.Contato || '')
    },
    tecnico: { id: String(r.Tecnico_ID), nome: String(r.Tecnico_Nome || ''), coren: String(r.Tecnico_COREN || '') },
    campos: campos
  };
}
