/**
 * core/Empregados.gs — cadastro compartilhado de empregados.
 * Pesquisa por Nome, Registro AC ou R3. A empresa segue a lista única (core/Empresas.gs).
 *
 * Pesquisa rápida: o navegador recebe um índice leve (sem data de nascimento nem contato)
 * e pesquisa na memória. O servidor guarda esse índice em cache e só relê a planilha
 * quando algum empregado muda.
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

/** Índice [ID, Nome, AC, R3, Empresa] de todos os empregados, em cache. */
var CACHE_INDICE = 'indice_empregados';
function indiceEmpregados_() {
  var cache = CacheService.getScriptCache();
  try {
    var n = Number(cache.get(CACHE_INDICE) || 0);
    if (n) {
      var chaves = [];
      for (var i = 0; i < n; i++) chaves.push(CACHE_INDICE + i);
      var partes = cache.getAll(chaves);
      if (chaves.every(function (k) { return partes[k]; })) return JSON.parse(chaves.map(function (k) { return partes[k]; }).join(''));
    }
  } catch (e) { console.error('Índice em cache ilegível: ' + e); }
  var lista = lerTodos_(ABAS.EMPREGADOS.nome).filter(function (o) { return o.ID; }).map(function (o) {
    return [String(o.ID), String(o.Nome || ''), String(o.Registro_AC || ''), String(o.R3 || ''), String(o.Empresa || '')];
  });
  try {
    var texto = JSON.stringify(lista), novo = {}, q = 0;
    for (var j = 0; j < texto.length; j += 30000) novo[CACHE_INDICE + (q++)] = texto.slice(j, j + 30000);
    novo[CACHE_INDICE] = String(q);
    cache.putAll(novo, 1800);
  } catch (e2) { console.error('Índice não foi para o cache: ' + e2); }
  return lista;
}
function invalidarIndiceEmpregados_() {
  try { CacheService.getScriptCache().remove(CACHE_INDICE); } catch (e) { console.error(String(e)); }
}

function obterEmpregado_(id) {
  var o = buscarPorChave_(ABAS.EMPREGADOS.nome, 'ID', id);
  if (!o) throw new ErroNegocio_('Empregado não encontrado: ' + id);
  return empregadoPublico_(o);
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
  var empresas = catalogoEmpresas_();
  e.empresa = empresas.resolver(e.empresa);

  var todos = lerTodos_(ABAS.EMPREGADOS.nome);
  // Digitou tudo sem pesquisar: completa o cadastro que a convocação criou, em vez de recusar.
  var incompleto = e.id ? null : todos.filter(function (o) {
    return !o.Registro_AC && normalizarCodigo_(o.R3) === r3 && normalizarBusca_(o.Nome) === normalizarBusca_(e.nome);
  })[0];
  if (incompleto) e.id = String(incompleto.ID);
  var conflito = todos.filter(function (o) {
    return String(o.ID) !== e.id &&
      (normalizarCodigo_(o.Registro_AC) === ac || normalizarCodigo_(o.R3) === r3);
  })[0];
  if (conflito) {
    throw new ErroNegocio_('Já existe um empregado com este Registro AC ou R3: ' + conflito.Nome +
      '. Pesquise e selecione o cadastro existente.');
  }

  empresas.gravarNovas();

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
    if (empregadoMudou_(atual, e)) {
      atualizarPorChave_(ABAS.EMPREGADOS.nome, 'ID', e.id, registro);
      registrarLog_('ATUALIZAR_EMPREGADO', 'Empregado', e.id, '');
      invalidarIndiceEmpregados_();
    }
  } else {
    e.id = gerarIdSequencial_(ABAS.EMPREGADOS.nome, 'ID', 'EMP', 6);
    registro.ID = e.id;
    inserir_(ABAS.EMPREGADOS.nome, registro);
    registrarLog_('CRIAR_EMPREGADO', 'Empregado', e.id, '');
    invalidarIndiceEmpregados_();
  }
  return {
    id: e.id, nome: e.nome, registroAC: e.registroAC, r3: e.r3,
    dataNascimento: e.dataNascimento, empresa: e.empresa, contato: e.contato
  };
}

/** Evita regravar o cadastro (e poluir o log) quando nada mudou. */
function empregadoMudou_(atual, novo) {
  var a = empregadoPublico_(atual);
  return ['nome', 'registroAC', 'r3', 'dataNascimento', 'empresa', 'contato'].some(function (k) { return a[k] !== novo[k]; });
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
