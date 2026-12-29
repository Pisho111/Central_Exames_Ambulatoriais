/**
 * core/Historico.gs — consulta filtrada e paginada dos exames.
 * Devolve somente as colunas exibidas (sem DN, contato ou detalhes médicos).
 */

/** Filtros normalizados (datas DD/MM/AAAA → chave numérica AAAAMMDD). */
function normalizarFiltros_(f) {
  f = f || {};
  var di = analisarData_(f.dataInicio), df = analisarData_(f.dataFim);
  return {
    tipo: limparTexto_(f.tipo),
    termo: limparTexto_(f.termo),
    // Filtrar por examinador revela o volume de cada um: somente administradores.
    tecnicoId: ehAdmin_() ? limparTexto_(f.tecnicoId) : '',
    resultado: limparTexto_(f.resultado),
    inicio: di ? di.a * 10000 + di.m * 100 + di.d : 0,
    fim: df ? df.a * 10000 + df.m * 100 + df.d : 99999999,
    incluirTestes: f.incluirTestes === true
  };
}

function chaveData_(v) {
  var t = dataParaTexto_(v);
  var p = analisarData_(t);
  return p ? p.a * 10000 + p.m * 100 + p.d : 0;
}

/** Aplica os filtros às linhas de Registros. */
function filtrarRegistros_(linhas, f) {
  var termo = normalizarBusca_(f.termo);
  var cod = normalizarCodigo_(f.termo);
  return linhas.filter(function (r) {
    if (!r.ID_Exame) return false;
    if (!f.incluirTestes && String(r.Teste) === 'SIM') return false;
    if (f.tipo && String(r.Tipo) !== f.tipo) return false;
    if (f.tecnicoId && String(r.Tecnico_ID) !== f.tecnicoId) return false;
    if (f.resultado && String(r.Resultado) !== f.resultado) return false;
    var k = chaveData_(r.Data_Exame);
    if (k < f.inicio || k > f.fim) return false;
    if (termo) {
      var ok = normalizarBusca_(r.Nome).indexOf(termo) !== -1 ||
        (cod.length >= 2 && (normalizarCodigo_(r.Registro_AC).indexOf(cod) !== -1 ||
                             normalizarCodigo_(r.R3).indexOf(cod) !== -1 ||
                             normalizarCodigo_(r.ID_Exame).indexOf(cod) !== -1));
      if (!ok) return false;
    }
    return true;
  });
}

/** Ordena do mais recente para o mais antigo (data do exame, hora, criação). */
function ordenarRecentes_(lista) {
  return lista.sort(function (a, b) {
    var ka = chaveData_(a.Data_Exame) * 10000 + Number(String(a.Hora_Exame || '0:0').replace(':', ''));
    var kb = chaveData_(b.Data_Exame) * 10000 + Number(String(b.Hora_Exame || '0:0').replace(':', ''));
    if (kb !== ka) return kb - ka;
    return (b.Criado_Em instanceof Date ? b.Criado_Em.getTime() : 0) - (a.Criado_Em instanceof Date ? a.Criado_Em.getTime() : 0);
  });
}

function registroResumo_(r, nomesModulos) {
  return {
    id: String(r.ID_Exame),
    tipo: String(r.Tipo),
    tipoNome: nomesModulos[r.Tipo] || String(r.Tipo),
    data: dataParaTexto_(r.Data_Exame),
    hora: String(r.Hora_Exame || ''),
    nome: String(r.Nome || ''),
    registroAC: String(r.Registro_AC || ''),
    r3: String(r.R3 || ''),
    empresa: String(r.Empresa || ''),
    tecnicoNome: String(r.Tecnico_Nome || ''),
    resultado: String(r.Resultado || ''),
    status: String(r.Status || ''),
    cancelado: String(r.Status) === CEO.STATUS.CANCELADO,
    alteravel: exameAlteravel_(r),
    alteracao: r.Alterado_Em ? { quando: dataHoraParaTexto_(r.Alterado_Em), autor: String(r.Alterado_Por || ''), motivo: String(r.Motivo_Alteracao || '') } : null,
    temPdf: !!r.PDF_ID,
    pdfUrl: r.PDF_ID ? String(r.PDF_Link || '') : '',
    teste: String(r.Teste) === 'SIM'
  };
}

function nomesModulos_() {
  var n = {};
  listarModulos_().forEach(function (m) { n[m.id] = m.nomeCurto; });
  return n;
}

/**
 * Linhas para a planilha Excel, com os mesmos filtros da tela (somente administrador).
 * Não inclui data de nascimento, contato nem detalhes médicos.
 */
function exportarHistorico_(filtros) {
  var lista = ordenarRecentes_(filtrarRegistros_(lerTodos_(ABAS.REGISTROS.nome), normalizarFiltros_(filtros)));
  if (lista.length > CEO.EXPORTACAO_MAX) {
    throw new ErroNegocio_('São ' + lista.length + ' exames. Filtre por período para exportar até ' + CEO.EXPORTACAO_MAX + ' por vez.');
  }
  var nomes = nomesModulos_();
  var situacao = {};
  situacao[CEO.STATUS.CONCLUIDO] = 'Concluído'; situacao[CEO.STATUS.PDF_PENDENTE] = 'PDF pendente'; situacao[CEO.STATUS.CANCELADO] = 'Cancelado';
  registrarLog_('EXPORTAR_HISTORICO', 'Exame', '', String(lista.length));
  return {
    cabecalhos: ['ID do exame', 'Tipo', 'Data', 'Hora', 'Empregado', 'Registro AC', 'R3', 'Empresa', 'Examinador', 'COREN', 'Motivo do teste', 'Resultado', 'Situação', 'Alterado por', 'Motivo da alteração'],
    linhas: lista.map(function (r) {
      return [r.ID_Exame, nomes[r.Tipo] || r.Tipo, dataParaTexto_(r.Data_Exame), r.Hora_Exame, r.Nome, r.Registro_AC, r.R3, r.Empresa,
        r.Tecnico_Nome, r.Tecnico_COREN, r.Motivo, r.Resultado, situacao[r.Status] || r.Status, r.Alterado_Por, r.Motivo_Alteracao]
        .map(function (v) { return v === undefined || v === null ? '' : String(v); });
    })
  };
}

function consultarHistorico_(filtros, pagina, tamanho) {
  var f = normalizarFiltros_(filtros);
  var lista = ordenarRecentes_(filtrarRegistros_(lerTodos_(ABAS.REGISTROS.nome), f));
  var nomes = nomesModulos_();
  var pag = paginar_(lista, pagina, tamanho);
  pag.itens = pag.itens.map(function (r) { return registroResumo_(r, nomes); });
  return pag;
}
