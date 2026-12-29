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
 *            tecnicoId, motivo, data, hora, resultado, campos:{...}, chave?, teste? }
 * `chave` identifica o envio: repetir o mesmo envio devolve o exame já gravado, sem duplicar.
 */
function salvarExame_(tipo, payload) {
  payload = payload || {};
  var modulo = obterModulo_(tipo);
  if (modulo.disponivel === false) throw new ErroNegocio_('Este módulo ainda não está disponível.');
  var teste = payload.teste === true;
  if (teste) exigirAdmin_();
  var chave = chaveEnvio_(payload.chave);

  // 1) Validação completa no servidor (antes de qualquer gravação).
  var valido = validarExame_(modulo, payload, teste, function () { return obterTecnicoAtivo_(payload.tecnicoId); });
  var val = valido.valores, tecnico = valido.tecnico;

  // 2) Gravação dos dados (com lock).
  var repetido = null;
  var exame = comLock_(function () {
    repetido = chave ? buscarPorChave_(ABAS.REGISTROS.nome, 'Chave_Envio', chave) : null;
    if (repetido) return null;
    var empregado = salvarEmpregadoInterno_(payload.empregado);
    var id = gerarIdExame_(modulo.prefixoId, val.data);
    // Os detalhes vão antes: um registro central nunca fica sem os dados do exame.
    inserir_(modulo.abaDetalhes, modulo.paraLinhaDetalhes(id, val.campos));
    inserir_(ABAS.REGISTROS.nome, Object.assign(linhaRegistro_(modulo, val, empregado, tecnico), {
      ID_Exame: id,
      Tipo: modulo.id,
      Status: CEO.STATUS.PDF_PENDENTE,
      Criado_Em: new Date(),
      Teste: teste ? 'SIM' : '',
      Chave_Envio: chave
    }));
    registrarLog_('CRIAR_EXAME', modulo.id, id, teste ? 'TESTE' : '');
    return montarExame_(modulo, id, val, empregado, tecnico, teste, 0);
  });
  if (repetido) return resultadoDoRegistro_(repetido);

  // 3) PDF + Drive. Falha aqui não perde o registro.
  return concluirGravacao_(modulo, exame);
}

/** Valida empregado, módulo e examinador; lança ErroValidacao_ com todos os campos. */
function validarExame_(modulo, payload, teste, obterTecnico) {
  var vEmp = validarEmpregado_(payload.empregado);
  var vMod = modulo.validar(payload);
  var erros = vEmp.erros.concat(vMod.erros);
  var tecnico = null;
  try { tecnico = obterTecnico(); } catch (e) {
    if (e instanceof ErroValidacao_) erros = erros.concat(e.erros); else throw e;
  }
  if (teste && !/TESTE/i.test(vEmp.valores.nome || '')) {
    erros.push({ campo: 'nome', mensagem: 'Registros de teste devem ter "TESTE" no nome do empregado.' });
  }
  if (erros.length) throw new ErroValidacao_(erros);
  return { valores: vMod.valores, empregado: vEmp.valores, tecnico: tecnico };
}

/** Colunas de Registros que vêm do formulário (criação e correção). */
function linhaRegistro_(modulo, val, empregado, tecnico) {
  return {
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
    Versao_Modulo: modulo.versao
  };
}

function montarExame_(modulo, id, val, empregado, tecnico, teste, revisao) {
  return {
    id: id, tipo: modulo.id, data: val.data, hora: val.hora, motivo: val.motivo || '', resultado: val.resultado,
    empregado: empregado, tecnico: tecnico, campos: val.campos, teste: teste, revisao: revisao
  };
}

/** Gera o PDF de um exame recém-gravado e monta a resposta para a tela. */
function concluirGravacao_(modulo, exame) {
  // Exame complementar (Toxicológico ↔ Etilômetro) já feito na mesma data.
  var retorno = {
    ok: true, id: exame.id, tipo: modulo.id, tipoNome: modulo.nomeCurto,
    empregado: exame.empregado, par: exameParDoDia_(modulo, exame)
  };
  try {
    var pdf = gerarEArmazenarPdf_(modulo, exame);
    if (pdf) return Object.assign(retorno, { pdf: pdf, status: CEO.STATUS.CONCLUIDO });
  } catch (e) {
    console.error('Falha ao gerar PDF de ' + exame.id + ': ' + (e && e.stack || e));
    registrarLog_('FALHA_PDF', modulo.id, exame.id, String(e && e.message || e).slice(0, 300));
  }
  return Object.assign(retorno, { pdf: null, status: CEO.STATUS.PDF_PENDENTE,
    aviso: 'O exame foi registrado, mas o PDF não pôde ser gerado agora. Use "Gerar PDF novamente" no histórico.' });
}

/* ---------- Confirmação de envio (queda de conexão) ---------- */

function chaveEnvio_(chave) {
  var c = String(chave || '');
  return /^[A-Za-z0-9-]{16,64}$/.test(c) ? c : '';
}

/** Mesma resposta de salvarExame_, montada a partir do que está gravado. */
function resultadoDoRegistro_(r) {
  var modulo = obterModulo_(r.Tipo);
  var exame = exameDeRegistro_(r, {});
  return {
    ok: true, id: exame.id, tipo: modulo.id, tipoNome: modulo.nomeCurto, empregado: exame.empregado,
    par: exameParDoDia_(modulo, exame), pdf: pdfDoRegistro_(r), status: String(r.Status || '')
  };
}

function pdfDoRegistro_(r) {
  return r.PDF_ID ? { id: String(r.PDF_ID), url: String(r.PDF_Link || ''), nome: String(r.PDF_Nome || '') } : null;
}

/** Resultado do envio com esta chave (exame novo, correção ou complemento) ou null se não foi gravado. */
function verificarEnvio_(chave) {
  chave = chaveEnvio_(chave);
  if (!chave) return null;
  var r = buscarPorChave_(ABAS.REGISTROS.nome, 'Chave_Envio', chave);
  if (r) return resultadoDoRegistro_(r);
  var a = buscarPorChave_(ABAS.ALTERACOES.nome, 'Chave_Envio', chave);
  r = a ? buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', a.ID_Exame) : null;
  return r ? resultadoDoRegistro_(r) : null;
}

/**
 * Exame complementar do mesmo empregado na mesma data, se já existir (o mais recente).
 * Serve para o app não sugerir de novo um exame que já foi feito.
 * Uma falha nesta consulta nunca invalida o exame que acabou de ser gravado.
 */
function exameParDoDia_(modulo, exame) {
  if (!modulo.par) return null;
  try {
    var dia = chaveData_(exame.data);
    var r = lerTodos_(ABAS.REGISTROS.nome).filter(function (x) {
      return String(x.Tipo) === modulo.par && String(x.Status) !== CEO.STATUS.CANCELADO && String(x.Empregado_ID) === exame.empregado.id &&
        chaveData_(x.Data_Exame) === dia && (String(x.Teste) === 'SIM') === !!exame.teste;
    }).pop();
    if (!r) return null;
    return {
      id: String(r.ID_Exame), tipo: modulo.par, tipoNome: obterModulo_(modulo.par).nomeCurto,
      pdf: pdfDoRegistro_(r)
    };
  } catch (e) {
    console.error('Falha ao procurar o exame complementar: ' + e);
    return null;
  }
}

/**
 * Gera o PDF do exame, salva no Drive e vincula ao registro.
 * Se o exame mudou enquanto o PDF era gerado (correção, cancelamento ou outro envio),
 * o arquivo que perdeu a validade é marcado no nome e o vínculo correto é mantido.
 */
function gerarEArmazenarPdf_(modulo, exame) {
  var nome = nomeArquivoPdf_(exame.empregado.nome, modulo.rotuloArquivo, exame.data, exame.id + (exame.revisao ? ' - REV ' + exame.revisao : ''));
  var dados = modulo.dadosDoPdf(exame);
  var blob = modulo.renderizar ? modulo.renderizar(dados, nome) : renderizarPdf_(modulo.template, dados, nome);
  var pasta = pastaDestino_(modulo.pastaDrive, exame.data, exame.teste);
  var arquivo = salvarPdf_(blob, pasta, nome);
  var descartado = null;
  comLock_(function () {
    var r = buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', exame.id);
    if (r.PDF_ID || Number(r.Revisao || 0) !== (exame.revisao || 0)) { descartado = { pdf: pdfDoRegistro_(r) }; return; }
    var cancelado = String(r.Status) === CEO.STATUS.CANCELADO;
    atualizarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', exame.id, {
      PDF_ID: arquivo.id, PDF_Link: arquivo.url, PDF_Nome: arquivo.nome,
      Status: cancelado ? CEO.STATUS.CANCELADO : CEO.STATUS.CONCLUIDO
    });
    if (cancelado) marcarArquivoPdf_(arquivo.id, 'CANCELADO');
  });
  if (descartado) {
    marcarArquivoPdf_(arquivo.id, 'SUBSTITUIDO');
    return descartado.pdf;
  }
  registrarLog_('GERAR_PDF', modulo.id, exame.id, arquivo.nome);
  return arquivo;
}

/** Reconstrói o exame a partir das abas (snapshot gravado) e gera o PDF de novo. */
function regerarPdfExame_(idExame) {
  var r = buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', idExame);
  if (!r) throw new ErroNegocio_('Exame não encontrado: ' + idExame);
  if (String(r.Status) === CEO.STATUS.CANCELADO) throw new ErroNegocio_('Este exame foi cancelado.');
  if (r.PDF_ID) return pdfDoRegistro_(r); // já gerado (por exemplo, em outro computador)
  var modulo = obterModulo_(r.Tipo);
  var det = buscarPorChave_(modulo.abaDetalhes, 'ID_Exame', idExame);
  if (!det) throw new ErroNegocio_('Detalhes do exame não encontrados.');
  var exame = exameDeRegistro_(r, modulo.deLinhaDetalhes(det));
  var pdf = gerarEArmazenarPdf_(modulo, exame);
  if (!pdf) throw new ErroNegocio_('O exame foi alterado enquanto o PDF era gerado. Tente novamente.');
  return pdf;
}

/** Objeto exame a partir da linha de Registros (snapshot) e dos campos do módulo. */
function exameDeRegistro_(r, campos) {
  return {
    id: String(r.ID_Exame), tipo: String(r.Tipo), data: dataParaTexto_(r.Data_Exame), hora: String(r.Hora_Exame || ''),
    motivo: String(r.Motivo || ''), resultado: String(r.Resultado || ''), teste: String(r.Teste) === 'SIM', revisao: Number(r.Revisao || 0),
    empregado: {
      id: String(r.Empregado_ID), nome: String(r.Nome || ''), registroAC: String(r.Registro_AC || ''),
      r3: String(r.R3 || ''), empresa: String(r.Empresa || ''),
      dataNascimento: dataParaTexto_(r.Data_Nascimento), contato: String(r.Contato || '')
    },
    tecnico: { id: String(r.Tecnico_ID), nome: String(r.Tecnico_Nome || ''), coren: String(r.Tecnico_COREN || '') },
    campos: campos
  };
}
