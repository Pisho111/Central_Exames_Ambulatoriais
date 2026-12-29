/**
 * core/Convocados.gs — empregados sorteados na Revista Aleatória que precisam fazer
 * Etilômetro e Toxicológico.
 *
 * As linhas são criadas pelo leitor de e-mails (pasta CEO_Recepcao), que roda na conta da
 * recepção. Ficam em uma planilha separada para que essa conta não precise de acesso à
 * planilha CEA, onde estão os resultados dos exames. A CEO só muda o Status das linhas:
 * nada é apagado, e excluir da lista pode ser desfeito.
 */

var CONVOCADO_EXAMES = ['ETILOMETRO', 'TOXICOLOGICO'];

var planilhaConvocadosCache_ = null;
/** Planilha dos convocados, ou null se ainda não foi criada. */
function planilhaConvocados_() {
  if (!planilhaConvocadosCache_) {
    var id = config_('CONVOCADOS_ID');
    if (id) planilhaConvocadosCache_ = SpreadsheetApp.openById(id);
  }
  return planilhaConvocadosCache_;
}

/** Cria a planilha dos convocados uma única vez e libera a conta da recepção (RECEPCAO_EMAIL). */
function configurarConvocados_() {
  if (config_('CONVOCADOS_ID')) return;
  var est = ABAS.CONVOCADOS;
  var ss = SpreadsheetApp.create('CEO - Convocados');
  var sh = ss.insertSheet(est.nome);
  sh.getRange(1, 1, 1, est.cabecalhos.length).setValues([est.cabecalhos]);
  formatarAbaNova_(sh, est);
  PropertiesService.getScriptProperties().setProperty('CONVOCADOS_ID', ss.getId());
  planilhaConvocadosCache_ = ss;
  var recepcao = config_('RECEPCAO_EMAIL');
  if (recepcao) {
    try { ss.addEditor(recepcao); } catch (e) { console.error('Compartilhe a planilha CEO - Convocados com a recepção: ' + e); }
  }
}

function minutosDaHora_(h) {
  var m = /^(\d{1,2}):(\d{2})/.exec(String(h || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Data e hora em minutos corridos (compara também na virada do dia). null se faltar um dos dois. */
function minutosCorridos_(data, hora) {
  var p = analisarData_(dataParaTexto_(data)), h = minutosDaHora_(hora);
  return p && h !== null ? Date.UTC(p.a, p.m - 1, p.d) / 60000 + h : null;
}

/**
 * O exame `r` atende à convocação `c`? Mesmo registro (AC ou R3), ou mesmo nome completo em até 24 horas.
 * O e-mail pode chegar depois do atendimento: vale também o exame feito até
 * CEO.CONVOCADO_TOLERANCIA_MIN minutos antes do bloqueio.
 */
function exameAtendeConvocacao_(r, c) {
  var exame = minutosCorridos_(r.Data_Exame, r.Hora_Exame), bloqueio = minutosCorridos_(c.Data, c.Hora), proximo;
  if (exame !== null && bloqueio !== null) {
    if (exame < bloqueio - CEO.CONVOCADO_TOLERANCIA_MIN) return false;
    proximo = exame < bloqueio + 1440;
  } else { // sem a hora, compara só o dia
    var diaExame = chaveData_(r.Data_Exame), dia = chaveData_(c.Data);
    if (!dia || diaExame < dia) return false;
    proximo = diaExame === dia;
  }
  var registro = normalizarCodigo_(c.Registro);
  if (!registro) return false;
  return normalizarCodigo_(r.Registro_AC) === registro || normalizarCodigo_(r.R3) === registro ||
    (proximo && normalizarBusca_(r.Nome) === normalizarBusca_(c.Nome));
}

/** Convocados que ainda não fizeram os dois exames, do mais recente para o mais antigo. */
function listarConvocados_() {
  if (!planilhaConvocados_()) return [];
  var linhas = lerTodos_(ABAS.CONVOCADOS.nome).filter(function (c) { return c.ID !== '' && String(c.Status) !== 'EXCLUIDO'; });
  if (!linhas.length) return [];
  var exames = lerTodos_(ABAS.REGISTROS.nome).filter(function (r) {
    return CONVOCADO_EXAMES.indexOf(String(r.Tipo)) !== -1 && String(r.Status) !== CEO.STATUS.CANCELADO && String(r.Teste) !== 'SIM';
  });
  return linhas.map(function (c) {
    return {
      id: String(c.ID), nome: String(c.Nome || ''), registro: String(c.Registro || ''), empresa: String(c.Empresa || ''),
      area: String(c.Area || ''), visitante: String(c.Tipo_Pessoa) === 'VISITANTE',
      data: dataParaTexto_(c.Data), hora: String(c.Hora || ''),
      falta: CONVOCADO_EXAMES.filter(function (tipo) {
        return !exames.some(function (r) { return String(r.Tipo) === tipo && exameAtendeConvocacao_(r, c); });
      })
    };
  }).filter(function (c) { return c.falta.length; }).sort(function (a, b) {
    return chaveData_(b.data) - chaveData_(a.data) || (minutosDaHora_(b.hora) || 0) - (minutosDaHora_(a.hora) || 0);
  });
}

/** Tira da lista (ou devolve, no desfazer). A linha continua na planilha, com quem mudou e quando. */
function mudarConvocado_(id, excluir, autorId) {
  var autor = autorDaOperacao_(autorId);
  if (!planilhaConvocados_() || !atualizarPorChave_(ABAS.CONVOCADOS.nome, 'ID', id, {
    Status: excluir ? 'EXCLUIDO' : 'PENDENTE', Alterado_Em: new Date(), Alterado_Por: autor
  })) throw new ErroNegocio_('Convocado não encontrado. Atualize a página.');
  registrarLog_(excluir ? 'EXCLUIR_CONVOCADO' : 'RESTAURAR_CONVOCADO', 'Convocados', id, '');
  return listarConvocados_();
}
