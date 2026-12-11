/**
 * core/Log.gs — trilha de auditoria das operações relevantes.
 * Nunca grava dados médicos (resultados, medicamentos, valores) no log:
 * apenas a ação, a entidade e o identificador.
 */

function registrarLog_(acao, entidade, referencia, detalhes) {
  try {
    var sh = planilha_().getSheetByName(ABAS.LOG.nome);
    if (!sh) return; // antes da configuração inicial
    var cab = mapaCabecalhos_(sh);
    var linha = montarLinha_(cab, {
      Data_Hora: new Date(),
      Usuario: usuarioAtual_() || '(desconhecido)',
      Acao: acao,
      Entidade: entidade,
      Referencia: referencia || '',
      Detalhes: String(detalhes || '').slice(0, 1000)
    });
    sh.appendRow(linha); // appendRow é atômico no Sheets
  } catch (e) {
    console.error('Falha ao registrar log: ' + e);
  }
}
