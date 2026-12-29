/**
 * core/Empresas.gs — lista única de empresas (aba Empresas).
 *
 * - Um nome digitado no cadastro de empregado é comparado sem acento, maiúsculas e
 *   pontuação: "APERAM S.A." e "Aperam SA" são a mesma empresa. Nome novo entra na lista.
 * - Unificar: os empregados passam para a empresa escolhida e o nome antigo vira
 *   sinônimo (coluna Unificada_Em), então digitá-lo de novo leva à empresa certa.
 * - Exames já registrados guardam o nome impresso no documento e não são alterados.
 */

/** Chave de comparação do nome da empresa. */
function chaveEmpresa_(nome) {
  var n = normalizarBusca_(nome);
  return n.replace(/[^a-z0-9]/g, '') || n;
}

/** Catálogo em memória: resolver(nome) devolve o nome oficial; nomes novos ficam para gravarNovas(). */
function catalogoEmpresas_() {
  var porId = {}, porChave = {}, novas = [];
  var linhas = lerTodos_(ABAS.EMPRESAS.nome).filter(function (o) { return o.ID; });
  linhas.forEach(function (o) {
    var e = { id: String(o.ID), nome: String(o.Nome || ''), destino: String(o.Unificada_Em || '') };
    porId[e.id] = e;
    var k = chaveEmpresa_(e.nome);
    if (!porChave[k] || porChave[k].destino) porChave[k] = e;
  });
  function oficial(e) {
    for (var i = 0; e.destino && porId[e.destino] && i < 20; i++) e = porId[e.destino];
    return e;
  }
  return {
    linhas: linhas, porId: porId, oficial: oficial,
    achar: function (nome) { var e = porChave[chaveEmpresa_(nome)]; return e ? oficial(e) : null; },
    resolver: function (nome) {
      var n = limparTexto_(nome);
      if (!n) return '';
      var e = this.achar(n);
      if (e) return e.nome;
      e = { id: '', nome: n, destino: '' };
      porChave[chaveEmpresa_(n)] = e;
      novas.push(e);
      return n;
    },
    novas: novas,
    gravarNovas: function () {
      if (!novas.length) return;
      var prox = Number(gerarIdSequencial_(ABAS.EMPRESAS.nome, 'ID', 'EPR', 4).slice(3));
      inserirVarios_(ABAS.EMPRESAS.nome, novas.map(function (e, i) {
        e.id = 'EPR' + ('0000' + (prox + i)).slice(-4);
        porId[e.id] = e;
        return { ID: e.id, Nome: e.nome, Criado_Em: new Date(), Atualizado_Em: new Date() };
      }));
      registrarLog_('CRIAR_EMPRESA', 'Empresa', novas.map(function (e) { return e.id; }).join(' ').slice(0, 200), String(novas.length));
      novas.length = 0;
    }
  };
}

/** Empresas em uso, com a quantidade de empregados e exames e os nomes unificados nelas. */
function listarEmpresas_(termo) {
  var t = normalizarBusca_(termo);
  var cat = catalogoEmpresas_();
  var r = {};
  Object.keys(cat.porId).forEach(function (id) {
    var e = cat.porId[id], o = cat.oficial(e);
    r[o.id] = r[o.id] || { id: o.id, nome: o.nome, empregados: 0, exames: 0, sinonimos: [] };
    if (e !== o && r[o.id].sinonimos.indexOf(e.nome) === -1) r[o.id].sinonimos.push(e.nome);
  });
  function contar(nome, campo) { var e = cat.achar(nome); if (e && r[e.id]) r[e.id][campo]++; }
  lerColuna_(ABAS.EMPREGADOS.nome, 'Empresa').forEach(function (n) { contar(n, 'empregados'); });
  lerColuna_(ABAS.REGISTROS.nome, 'Empresa').forEach(function (n) { contar(n, 'exames'); });
  return Object.keys(r).map(function (k) { return r[k]; })
    .filter(function (e) { return !t || normalizarBusca_([e.nome].concat(e.sinonimos).join(' ')).indexOf(t) !== -1; })
    .sort(function (a, b) { return normalizarBusca_(a.nome) < normalizarBusca_(b.nome) ? -1 : 1; });
}

/** Troca a empresa dos empregados cujo nome atual pertence a uma das empresas dadas. */
function trocarEmpresaDosEmpregados_(cat, ids, nomeNovo) {
  var sh = aba_(ABAS.EMPREGADOS.nome), cab = mapaCabecalhos_(sh), n = 0;
  lerTodos_(ABAS.EMPREGADOS.nome).forEach(function (o) {
    var e = cat.achar(o.Empresa);
    if (!e || ids.indexOf(e.id) === -1 || String(o.Empresa) === nomeNovo) return;
    gravarNaLinha_(sh, cab, o._linha, { Empresa: nomeNovo, Atualizado_Em: new Date() });
    n++;
  });
  if (n) invalidarIndiceEmpregados_();
  return n;
}

/** Cria ou renomeia uma empresa. Chamar dentro de comLock_. */
function salvarEmpresa_(dados) {
  dados = dados || {};
  var v = new Validador_();
  var nome = v.texto('nome', 'Nome da empresa', dados.nome, { obrigatorio: true, max: LIMITES_EMPREGADO.empresa, min: 2 });
  if (!v.ok()) throw new ErroValidacao_(v.erros);
  var id = limparTexto_(dados.id);
  var cat = catalogoEmpresas_();
  var existente = cat.achar(nome);
  if (existente && existente.id !== id) {
    throw new ErroNegocio_('Esta empresa já existe como "' + existente.nome + '".' + (id ? ' Para juntar as duas, use Unificar.' : ''));
  }
  if (!id) {
    cat.resolver(nome);
    cat.gravarNovas();
    return { nome: nome };
  }
  var atual = cat.porId[id];
  if (!atual || atual.destino) throw new ErroNegocio_('Empresa não encontrada: ' + id);
  var antigo = atual.nome;
  if (antigo === nome) return { nome: nome };
  trocarEmpresaDosEmpregados_(cat, [id], nome);
  atualizarPorChave_(ABAS.EMPRESAS.nome, 'ID', id, { Nome: nome, Atualizado_Em: new Date() });
  if (chaveEmpresa_(antigo) !== chaveEmpresa_(nome)) { // o nome antigo continua reconhecido
    inserir_(ABAS.EMPRESAS.nome, {
      ID: gerarIdSequencial_(ABAS.EMPRESAS.nome, 'ID', 'EPR', 4), Nome: antigo, Unificada_Em: id, Criado_Em: new Date(), Atualizado_Em: new Date()
    });
  }
  registrarLog_('RENOMEAR_EMPRESA', 'Empresa', id, '');
  return { nome: nome };
}

/** Junta empresas repetidas numa só. Chamar dentro de comLock_. */
function unificarEmpresas_(idDestino, idsOrigem) {
  var cat = catalogoEmpresas_();
  var destino = cat.porId[limparTexto_(idDestino)];
  var ids = [].concat(idsOrigem || []).map(limparTexto_).filter(function (id) { return id !== limparTexto_(idDestino); });
  if (!destino || destino.destino) throw new ErroNegocio_('Escolha a empresa que vai permanecer.');
  if (!ids.length) throw new ErroNegocio_('Selecione pelo menos duas empresas.');
  ids.forEach(function (id) {
    if (!cat.porId[id] || cat.porId[id].destino) throw new ErroNegocio_('Empresa não encontrada ou já unificada: ' + id);
  });
  var n = trocarEmpresaDosEmpregados_(cat, ids, destino.nome);
  ids.forEach(function (id) {
    atualizarPorChave_(ABAS.EMPRESAS.nome, 'ID', id, { Unificada_Em: destino.id, Atualizado_Em: new Date() });
  });
  registrarLog_('UNIFICAR_EMPRESAS', 'Empresa', destino.id, ids.join(' '));
  return { nome: destino.nome, empregados: n };
}

/** Primeira criação da aba: reúne os nomes já usados nos empregados e exames. */
function semearEmpresas_() {
  if (lerColuna_(ABAS.EMPRESAS.nome, 'ID').length) return;
  var cat = catalogoEmpresas_();
  lerColuna_(ABAS.EMPREGADOS.nome, 'Empresa').concat(lerColuna_(ABAS.REGISTROS.nome, 'Empresa'))
    .forEach(function (n) { cat.resolver(n); });
  cat.gravarNovas();
}
