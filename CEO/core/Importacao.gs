/**
 * core/Importacao.gs — importação da lista de empregados (somente administrador).
 * Primeiro confere tudo sem gravar; só grava quando a conferência é confirmada.
 */

/**
 * linhas: [{ nome, registroAC, r3, dataNascimento, empresa, contato }]
 * opcoes: { confirmar, atualizar }  atualizar = altera também quem já está cadastrado.
 * Quem já existe é reconhecido pelo Registro AC ou pelo R3. Chamar dentro de comLock_.
 */
function importarEmpregados_(linhas, opcoes) {
  opcoes = opcoes || {};
  if (!Array.isArray(linhas) || !linhas.length) throw new ErroNegocio_('Nenhum empregado encontrado na lista.');
  if (linhas.length > CEO.IMPORTACAO_MAX) throw new ErroNegocio_('Importe no máximo ' + CEO.IMPORTACAO_MAX + ' empregados por vez.');

  var porAc = {}, porR3 = {}, vistosAc = {}, vistosR3 = {};
  lerTodos_(ABAS.EMPREGADOS.nome).forEach(function (o) {
    porAc[normalizarCodigo_(o.Registro_AC)] = o;
    porR3[normalizarCodigo_(o.R3)] = o;
  });
  var empresas = catalogoEmpresas_();
  var novos = [], mudar = [], iguais = 0, existentes = 0, erros = [];

  linhas.forEach(function (l, i) {
    function erro(m) { erros.push({ linha: i + 1, nome: limparTexto_(l && l.nome).slice(0, 60), mensagem: m }); }
    var v = validarEmpregado_(l);
    if (!v.ok()) { erro(v.erros.map(function (e) { return e.mensagem; }).join(' ')); return; }
    var e = v.valores;
    var ac = normalizarCodigo_(e.registroAC), r3 = normalizarCodigo_(e.r3);
    if (vistosAc[ac] || vistosR3[r3]) { erro('Registro AC ou R3 repetido na própria lista (linha ' + (vistosAc[ac] || vistosR3[r3]) + ').'); return; }
    vistosAc[ac] = vistosR3[r3] = i + 1;
    var a = porAc[ac], b = porR3[r3];
    if (a && b && a !== b) { erro('O Registro AC é de ' + a.Nome + ' e o R3 é de ' + b.Nome + '.'); return; }
    var atual = a || b;
    if (!atual) { e.empresa = empresas.resolver(e.empresa); novos.push(e); return; }
    // Cadastro criado pela convocação (sem AC ou nascimento) é sempre completado pela lista.
    if (!opcoes.atualizar && atual.Registro_AC && atual.Data_Nascimento) { existentes++; return; }
    e.empresa = empresas.resolver(e.empresa);
    if (!e.contato) e.contato = String(atual.Contato || ''); // contato vazio na lista não apaga o cadastrado
    if (empregadoMudou_(atual, e)) mudar.push({ linha: atual._linha, dados: e }); else iguais++;
  });

  var r = {
    total: linhas.length, novos: novos.length, atualizados: mudar.length, iguais: iguais, existentes: existentes,
    empresasNovas: empresas.novas.map(function (x) { return x.nome; }),
    erros: erros.slice(0, 200), totalErros: erros.length, gravado: false
  };
  if (!opcoes.confirmar) return r;

  function linhaCadastro(e) {
    return {
      Registro_AC: e.registroAC, R3: e.r3, Nome: e.nome, Data_Nascimento: textoParaData_(e.dataNascimento),
      Empresa: e.empresa, Contato: e.contato, Atualizado_Em: new Date()
    };
  }
  empresas.gravarNovas();
  if (novos.length) {
    var prox = Number(gerarIdSequencial_(ABAS.EMPREGADOS.nome, 'ID', 'EMP', 6).slice(3));
    inserirVarios_(ABAS.EMPREGADOS.nome, novos.map(function (e, i) {
      return Object.assign({ ID: 'EMP' + ('000000' + (prox + i)).slice(-6) }, linhaCadastro(e));
    }));
  }
  if (mudar.length) {
    var sh = aba_(ABAS.EMPREGADOS.nome), cab = mapaCabecalhos_(sh);
    mudar.forEach(function (m) { gravarNaLinha_(sh, cab, m.linha, linhaCadastro(m.dados)); });
  }
  invalidarIndiceEmpregados_();
  registrarLog_('IMPORTAR_EMPREGADOS', 'Empregado', '', 'novos=' + novos.length + ' atualizados=' + mudar.length + ' erros=' + erros.length);
  r.gravado = true;
  return r;
}
