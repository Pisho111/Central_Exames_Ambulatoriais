/**
 * core/Acessos.gs — quem entra no app e com qual papel.
 *
 * Duas fontes, somadas:
 * 1. Código (Config.gs: ADMIN_EMAILS e ACESSO_EMAILS): valem sempre e não podem ser
 *    removidos pela tela. São a garantia de entrada se a planilha for alterada por engano.
 * 2. Aba Acessos da planilha: administrada em Cadastros › Acessos.
 *
 * Papéis: ADM (administrador) e TEC (conta usada por técnicos de enfermagem).
 */

var CACHE_ACESSOS = 'acessos_planilha';
var acessosMemoria_ = null;

/** Linhas da aba Acessos (cache de 2 min). Se a leitura falhar, vale só o código. */
function acessosPlanilha_() {
  if (acessosMemoria_) return acessosMemoria_;
  var cache = CacheService.getScriptCache();
  try {
    var c = cache.get(CACHE_ACESSOS);
    if (c) return (acessosMemoria_ = JSON.parse(c));
    var lista = lerTodos_(ABAS.ACESSOS.nome).map(function (o) {
      return {
        email: limparTexto_(o.Email).toLowerCase(), nome: limparTexto_(o.Nome),
        papel: String(o.Papel).trim().toUpperCase() === 'ADM' ? 'ADM' : 'TEC', ativo: tecnicoAtivo_(o.Ativo)
      };
    }).filter(function (a) { return a.email; });
    cache.put(CACHE_ACESSOS, JSON.stringify(lista), 120);
    return (acessosMemoria_ = lista);
  } catch (e) {
    console.error('Aba Acessos indisponível; usando só os e-mails do código. ' + e);
    return [];
  }
}
function limparCacheAcessos_() {
  acessosMemoria_ = null;
  try { CacheService.getScriptCache().remove(CACHE_ACESSOS); } catch (e) { console.error(String(e)); }
}

/** Papel garantido pelo código: 'ADM', 'TEC' ou ''. */
function papelFixo_(email) {
  if (!email) return '';
  if (email === dono_() || configLista_('ADMIN_EMAILS').indexOf(email) !== -1) return 'ADM';
  return configLista_('ACESSO_EMAILS').indexOf(email) !== -1 ? 'TEC' : '';
}

/** Papel efetivo: 'ADM', 'TEC' ou '' (sem acesso). */
function papelDoEmail_(email) {
  email = String(email || '').toLowerCase();
  if (!email) return '';
  var fixo = papelFixo_(email);
  if (fixo) return fixo;
  var a = acessosPlanilha_().filter(function (x) { return x.email === email && x.ativo; })[0];
  return a ? a.papel : '';
}

/** Nome informado na aba Acessos ou, na falta, o início do e-mail. */
function nomeDoAcesso_(email) {
  var a = acessosPlanilha_().filter(function (x) { return x.email === email && x.nome; })[0];
  return a ? a.nome : nomeDoEmail_(email);
}

/** Lista para a tela: aba Acessos + e-mails do código. */
function listarAcessos_() {
  var vistos = {};
  var lista = acessosPlanilha_().map(function (a) {
    vistos[a.email] = true;
    var fixo = papelFixo_(a.email);
    return { email: a.email, nome: a.nome, papel: fixo || a.papel, ativo: !!fixo || a.ativo, fixo: !!fixo };
  });
  configLista_('ADMIN_EMAILS').concat(configLista_('ACESSO_EMAILS'), [dono_()]).forEach(function (e) {
    if (!e || vistos[e]) return;
    vistos[e] = true;
    lista.push({ email: e, nome: nomeDoEmail_(e), papel: papelFixo_(e), ativo: true, fixo: true });
  });
  return lista.sort(function (a, b) {
    return a.papel !== b.papel ? (a.papel === 'ADM' ? -1 : 1) : a.email < b.email ? -1 : 1;
  });
}

/** Inclui ou altera um acesso (somente administrador). Chamar dentro de comLock_. */
function salvarAcesso_(dados) {
  dados = dados || {};
  var v = new Validador_();
  var email = v.texto('email', 'E-mail', String(dados.email || '').toLowerCase(), {
    obrigatorio: true, max: 120,
    padrao: new RegExp('^[a-z0-9._+-]+@' + CEO.DOMINIO_EMAIL.replace('.', '\\.') + '$'),
    mensagemPadrao: 'deve ser uma conta @' + CEO.DOMINIO_EMAIL + '.'
  });
  v.texto('nome', 'Nome', dados.nome, { obrigatorio: true, max: 120, min: 3 });
  v.opcao('papel', 'o papel', dados.papel, ['ADM', 'TEC'], { obrigatorio: true });
  if (!v.ok()) throw new ErroValidacao_(v.erros);
  if (papelFixo_(email)) throw new ErroNegocio_('Este e-mail está garantido no código do app e não é alterado por esta tela.');
  if (dados.novo && acessosPlanilha_().some(function (a) { return a.email === email; })) {
    throw new ErroNegocio_('Este e-mail já está na lista. Use Editar.');
  }
  var ativo = dados.ativo === false ? 'NÃO' : 'SIM';
  var linha = { Nome: v.valores.nome, Papel: v.valores.papel, Ativo: ativo, Atualizado_Em: new Date(), Atualizado_Por: usuarioAtual_() };
  if (!atualizarPorChave_(ABAS.ACESSOS.nome, 'Email', email, linha)) {
    inserir_(ABAS.ACESSOS.nome, Object.assign({ Email: email }, linha));
  }
  limparCacheAcessos_();
  registrarLog_('SALVAR_ACESSO', 'Acesso', email, v.valores.papel + ' Ativo=' + ativo);
  return { email: email };
}

/** Primeira criação da aba: copia para ela os e-mails do código. */
function semearAcessos_() {
  if (lerColuna_(ABAS.ACESSOS.nome, 'Email').length) return;
  var emails = configLista_('ADMIN_EMAILS');
  configLista_('ACESSO_EMAILS').forEach(function (e) { if (emails.indexOf(e) === -1) emails.push(e); });
  inserirVarios_(ABAS.ACESSOS.nome, emails.map(function (e) {
    return { Email: e, Nome: nomeDoEmail_(e), Papel: papelFixo_(e), Ativo: 'SIM', Atualizado_Em: new Date(), Atualizado_Por: 'Config.gs' };
  }));
  limparCacheAcessos_();
}

/**
 * Quem fez a operação, para o registro de correções e cancelamentos.
 * Administrador: nome da conta. Conta compartilhada: o técnico identificado na entrada.
 */
function autorDaOperacao_(tecnicoId) {
  var email = usuarioAtual_();
  if (ehAdmin_()) return nomeDoAcesso_(email) + ' (administrador)';
  var t = listarTecnicos_(false).filter(function (x) { return x.id === String(tecnicoId || ''); })[0];
  if (!t) throw new ErroNegocio_('Identifique-se na tela inicial antes de alterar um exame.');
  return t.nome + ' (' + t.id + ')';
}
