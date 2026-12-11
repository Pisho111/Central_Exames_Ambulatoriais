/**
 * core/Empregados.gs — cadastro compartilhado de empregados.
 * Pesquisa por Nome, Registro AC ou R3. Empresa com pesquisa e novos valores.
 * O exame guarda um snapshot dos dados; atualizar o cadastro não altera exames antigos.
 */

var LIMITES_EMPREGADO = { nome: 120, ac: 20, r3: 20, empresa: 80, contato: 40 };

/** Código comparável (AC/R3): letras e dígitos, maiúsculas, sem pontuação. */
function normalizarCodigo_(t) {
  return String(t || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
}

/** Valida os dados de identificação do empregado. Retorna valores normalizados. */
function validarEmpregado_(dados) {
  dados = dados || {};
  var v = new Validador_();
  v.texto('nome', 'Nome completo', dados.nome, { obrigatorio: true, max: LIMITES_EMPREGADO.nome, min: 3 });
  v.texto('registroAC', 'Registro AC', dados.registroAC, { obrigatorio: true, max: LIMITES_EMPREGADO.ac });
  v.texto('r3', 'R3', dados.r3, { obrigatorio: true, max: LIMITES_EMPREGADO.r3 });
  v.data('dataNascimento', 'Data de nascimento', dados.dataNascimento, { obrigatorio: true, naoFutura: true });
  v.texto('empresa', 'Empresa', dados.empresa, { obrigatorio: true, max: LIMITES_EMPREGADO.empresa });
  v.texto('contato', 'Contato', dados.contato, { max: LIMITES_EMPREGADO.contato });
  if (v.valores.registroAC && !normalizarCodigo_(v.valores.registroAC)) v.erro('registroAC', 'Registro AC inválido.');
  if (v.valores.r3 && !normalizarCodigo_(v.valores.r3)) v.erro('r3', 'R3 inválido.');
  v.valores.id = limparTexto_(dados.id);
  return v;
}

/** Objeto público (o mínimo necessário para o formulário). */
function empregadoPublico_(o) {
  return {
    id: String(o.ID),
    nome: String(o.Nome || ''),
    registroAC: String(o.Registro_AC || ''),
    r3: String(o.R3 || ''),
    dataNascimento: dataParaTexto_(o.Data_Nascimento),
    empresa: String(o.Empresa || ''),
    contato: String(o.Contato || '')
  };
}

/** Pesquisa por nome (sem acento), AC ou R3. Retorna no máximo N resultados. */
function buscarEmpregados_(termo) {
  var t = normalizarBusca_(termo);
  if (t.length < 2) return [];
  var cod = normalizarCodigo_(termo);
  var r = [];
  var todos = lerTodos_(ABAS.EMPREGADOS.nome);
  for (var i = 0; i < todos.length && r.length < CEO.BUSCA_MAX_RESULTADOS; i++) {
    var o = todos[i];
    var porNome = normalizarBusca_(o.Nome).indexOf(t) !== -1;
    var porCodigo = cod.length >= 2 &&
      (normalizarCodigo_(o.Registro_AC).indexOf(cod) !== -1 || normalizarCodigo_(o.R3).indexOf(cod) !== -1);
    if (porNome || porCodigo) r.push(empregadoPublico_(o));
  }
  return r;
}

/** Lista paginada para a tela de cadastros. */
function listarEmpregados_(termo, pagina, tamanho) {
  var t = normalizarBusca_(termo);
  var cod = normalizarCodigo_(termo);
  var todos = lerTodos_(ABAS.EMPREGADOS.nome).filter(function (o) {
    if (!t) return true;
    return normalizarBusca_(o.Nome).indexOf(t) !== -1 ||
      normalizarBusca_(o.Empresa).indexOf(t) !== -1 ||
      (cod.length >= 2 && (normalizarCodigo_(o.Registro_AC).indexOf(cod) !== -1 ||
                           normalizarCodigo_(o.R3).indexOf(cod) !== -1));
  });
  todos.sort(function (a, b) { return normalizarBusca_(a.Nome) < normalizarBusca_(b.Nome) ? -1 : 1; });
  return paginar_(todos.map(empregadoPublico_), pagina, tamanho);
}

/**
 * Cria ou atualiza um empregado. Chamar dentro de comLock_.
 * - Com id: atualiza o cadastro existente.
 * - Sem id: cria; recusa se AC ou R3 já pertencem a outro empregado.
 */
function salvarEmpregadoInterno_(dados) {
  var v = validarEmpregado_(dados);
  if (!v.ok()) throw new ErroValidacao_(v.erros);
  var e = v.valores;
  var ac = normalizarCodigo_(e.registroAC), r3 = normalizarCodigo_(e.r3);

  var todos = lerTodos_(ABAS.EMPREGADOS.nome);
  var conflito = todos.filter(function (o) {
    return String(o.ID) !== e.id &&
      (normalizarCodigo_(o.Registro_AC) === ac || normalizarCodigo_(o.R3) === r3);
  })[0];
  if (conflito) {
    throw new ErroNegocio_('Já existe um empregado com este Registro AC ou R3: ' + conflito.Nome +
      '. Pesquise e selecione o cadastro existente.');
  }

  var registro = {
    Registro_AC: e.registroAC,
    R3: e.r3,
    Nome: e.nome,
    Data_Nascimento: textoParaData_(e.dataNascimento),
    Empresa: e.empresa,
    Contato: e.contato,
    Atualizado_Em: new Date()
  };

  if (e.id) {
    var atual = todos.filter(function (o) { return String(o.ID) === e.id; })[0];
    if (!atual) throw new ErroNegocio_('Empregado não encontrado: ' + e.id);
    atualizarPorChave_(ABAS.EMPREGADOS.nome, 'ID', e.id, registro);
    registrarLog_('ATUALIZAR_EMPREGADO', 'Empregado', e.id, '');
  } else {
    e.id = gerarIdSequencial_(ABAS.EMPREGADOS.nome, 'ID', 'EMP', 6);
    registro.ID = e.id;
    inserir_(ABAS.EMPREGADOS.nome, registro);
    registrarLog_('CRIAR_EMPREGADO', 'Empregado', e.id, '');
  }
  return {
    id: e.id, nome: e.nome, registroAC: e.registroAC, r3: e.r3,
    dataNascimento: e.dataNascimento, empresa: e.empresa, contato: e.contato
  };
}

/**
 * Empresas: valores distintos do cadastro de empregados e dos exames.
 * Não há aba própria: um novo nome passa a existir quando é salvo num empregado.
 */
function listarEmpresas_(termo) {
  var t = normalizarBusca_(termo);
  var contagem = {};
  var nomes = {};
  function add(nome, campo) {
    var n = limparTexto_(nome);
    if (!n) return;
    var k = normalizarBusca_(n);
    if (!nomes[k]) { nomes[k] = n; contagem[k] = { empregados: 0, exames: 0 }; }
    contagem[k][campo]++;
  }
  lerTodos_(ABAS.EMPREGADOS.nome).forEach(function (o) { add(o.Empresa, 'empregados'); });
  lerColuna_(ABAS.REGISTROS.nome, 'Empresa').forEach(function (n) { add(n, 'exames'); });
  return Object.keys(nomes)
    .filter(function (k) { return !t || k.indexOf(t) !== -1; })
    .sort()
    .map(function (k) { return { nome: nomes[k], empregados: contagem[k].empregados, exames: contagem[k].exames }; });
}

/** Paginação genérica de uma lista já filtrada. */
function paginar_(lista, pagina, tamanho) {
  tamanho = Math.min(Math.max(Number(tamanho) || CEO.PAGINA_TAMANHO_PADRAO, 1), CEO.PAGINA_TAMANHO_MAX);
  var total = lista.length;
  var paginas = Math.max(1, Math.ceil(total / tamanho));
  pagina = Math.min(Math.max(Number(pagina) || 1, 1), paginas);
  var inicio = (pagina - 1) * tamanho;
  return { itens: lista.slice(inicio, inicio + tamanho), pagina: pagina, paginas: paginas, total: total, tamanho: tamanho };
}
