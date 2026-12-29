/**
 * core/Pendencias.gs — o que ainda precisa ser feito nos ensaios de vedação:
 * adaptação após 7 dias, parte médica e exames a vencer (datas informadas na avaliação).
 */

/** Verdadeiro quando a parte já está preenchida. */
function parteCompletaPD4503_(campos, parte) {
  return parte === 'medica' ? !!campos.resultadoMedico
    : PD4503_ADAPTACAO.every(function (k) { return !!campos[k]; });
}

/** Dias entre hoje e uma data (negativo = passou). */
function diasAte_(dataTexto) {
  var a = analisarData_(dataTexto), h = analisarData_(hojeTexto_());
  return a ? Math.round((Date.UTC(a.a, a.m - 1, a.d) - Date.UTC(h.a, h.m - 1, h.d)) / 86400000) : null;
}
function somarDias_(dataTexto, dias) {
  var p = analisarData_(dataTexto);
  var d = new Date(Date.UTC(p.a, p.m - 1, p.d + dias));
  return formatarDataPartes_({ d: d.getUTCDate(), m: d.getUTCMonth() + 1, a: d.getUTCFullYear() });
}

function pendencias_() {
  var modulo = obterModulo_('PD4503');
  var detalhes = {};
  lerTodos_(modulo.abaDetalhes).forEach(function (d) { detalhes[d.ID_Exame] = d; });
  var exames = ordenarRecentes_(lerTodos_(ABAS.REGISTROS.nome).filter(function (r) {
    return String(r.Tipo) === modulo.id && String(r.Status) !== CEO.STATUS.CANCELADO && String(r.Teste) !== 'SIM' && detalhes[r.ID_Exame];
  }));
  var saida = { adaptacao: [], medica: [], vencer: [], convocados: listarConvocados_() }, visto = {};
  exames.forEach(function (r) {
    var c = modulo.deLinhaDetalhes(detalhes[r.ID_Exame]);
    var item = {
      id: String(r.ID_Exame), nome: String(r.Nome || ''), empresa: String(r.Empresa || ''),
      registroAC: String(r.Registro_AC || ''), data: dataParaTexto_(r.Data_Exame)
    };
    function com(extra) { return Object.assign({}, item, extra); }
    // Respirador reprovado ou vedação deficiente: não há uso a acompanhar.
    var emUso = c.resultadoVedacao !== 'DEFICIENTE' && c.aceitacao !== 'REPROVADO';
    if (emUso && !parteCompletaPD4503_(c, 'adaptacao')) {
      var limite = somarDias_(item.data, CEO.DIAS_ADAPTACAO);
      saida.adaptacao.push(com({ prevista: limite, dias: diasAte_(limite) }));
    }
    if (!parteCompletaPD4503_(c, 'medica')) saida.medica.push(com({ dias: diasAte_(item.data) }));
    // A vencer: só conta o ensaio mais recente de cada empregado que tenha a data.
    [['dataProximoTeste', 'Ensaio de vedação'], ['dataProximaEspirometria', 'Espirometria']].forEach(function (x) {
      var k = x[0] + '|' + r.Empregado_ID;
      if (visto[k] || !c[x[0]]) return;
      visto[k] = true;
      var dias = diasAte_(c[x[0]]);
      if (dias !== null && dias <= CEO.DIAS_AVISO_VENCIMENTO) saida.vencer.push(com({ exame: x[1], vence: c[x[0]], dias: dias }));
    });
  });
  ['adaptacao', 'medica', 'vencer'].forEach(function (k) { saida[k].sort(function (a, b) { return a.dias - b.dias; }); });
  return saida;
}
