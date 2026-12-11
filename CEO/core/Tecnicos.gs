/**
 * core/Tecnicos.gs — cadastro de técnicos de enfermagem (aba Tec_Enfermagem).
 * A: ID · B: Registro COREN · C: Nome · D: Ativo
 * O examinador é identificado pela seleção do nome (todos usam o mesmo e-mail).
 * O COREN vem sempre do cadastro, nunca digitado no formulário do exame.
 */

var COL_TEC = { ID: 'ID', COREN: 'Registro COREN', NOME: 'Nome', ATIVO: 'Ativo' };

/** Ativo vazio é tratado como ativo (compatível com cadastro feito à mão). */
function tecnicoAtivo_(valor) {
  var t = normalizarBusca_(valor);
  if (valor === true) return true;
  if (valor === false) return false;
  return t === '' || t === 'sim' || t === 's' || t === 'true' || t === 'ativo';
}

function tecnicoPublico_(o) {
  return {
    id: String(o[COL_TEC.ID]),
    coren: String(o[COL_TEC.COREN] || ''),
    nome: String(o[COL_TEC.NOME] || ''),
    ativo: tecnicoAtivo_(o[COL_TEC.ATIVO])
  };
}

/** Técnicos (ativos por padrão), em ordem alfabética. */
function listarTecnicos_(incluirInativos) {
  return lerTodos_(ABAS.TECNICOS.nome)
    .filter(function (o) { return String(o[COL_TEC.ID] || '').trim() && String(o[COL_TEC.NOME] || '').trim(); })
    .map(tecnicoPublico_)
    .filter(function (t) { return incluirInativos || t.ativo; })
    .sort(function (a, b) { return normalizarBusca_(a.nome) < normalizarBusca_(b.nome) ? -1 : 1; });
}

/** Busca o técnico ativo pelo ID (usado na gravação do exame). */
function obterTecnicoAtivo_(id) {
  var t = listarTecnicos_(false).filter(function (x) { return x.id === String(id); })[0];
  if (!t) throw new ErroValidacao_([{ campo: 'tecnicoId', mensagem: 'Selecione um examinador ativo do cadastro.' }]);
  if (!t.coren) throw new ErroValidacao_([{ campo: 'tecnicoId', mensagem: 'O examinador selecionado não tem COREN cadastrado.' }]);
  return t;
}

/** Cria ou atualiza um técnico (somente administrador). Chamar dentro de comLock_. */
function salvarTecnicoInterno_(dados) {
  dados = dados || {};
  var v = new Validador_();
  v.texto('nome', 'Nome', dados.nome, { obrigatorio: true, max: 120, min: 3 });
  v.texto('coren', 'Registro COREN', dados.coren, { obrigatorio: true, max: 30 });
  if (!v.ok()) throw new ErroValidacao_(v.erros);
  var id = limparTexto_(dados.id);
  var ativo = dados.ativo === false ? 'NÃO' : 'SIM';
  var corenNorm = normalizarCodigo_(v.valores.coren);

  var todos = listarTecnicos_(true);
  var dup = todos.filter(function (t) { return t.id !== id && normalizarCodigo_(t.coren) === corenNorm; })[0];
  if (dup) throw new ErroNegocio_('Este COREN já está cadastrado para ' + dup.nome + '.');

  var registro = {};
  registro[COL_TEC.COREN] = v.valores.coren;
  registro[COL_TEC.NOME] = v.valores.nome;
  registro[COL_TEC.ATIVO] = ativo;

  if (id) {
    if (!atualizarPorChave_(ABAS.TECNICOS.nome, COL_TEC.ID, id, registro)) {
      throw new ErroNegocio_('Técnico não encontrado: ' + id);
    }
    registrarLog_('ATUALIZAR_TECNICO', 'Tecnico', id, 'Ativo=' + ativo);
  } else {
    id = gerarIdSequencial_(ABAS.TECNICOS.nome, COL_TEC.ID, 'TEC', 3);
    registro[COL_TEC.ID] = id;
    inserir_(ABAS.TECNICOS.nome, registro);
    registrarLog_('CRIAR_TECNICO', 'Tecnico', id, '');
  }
  return { id: id, nome: v.valores.nome, coren: v.valores.coren, ativo: ativo === 'SIM' };
}
