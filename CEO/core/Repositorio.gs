/**
 * core/Repositorio.gs — acesso às abas da planilha CEA.
 * - Colunas sempre acessadas pelo nome do cabeçalho, nunca por posição fixa.
 * - Gravações sanitizadas contra injeção de fórmula.
 * - Operações de escrita executadas dentro de comLock_().
 * - Nunca limpa, reordena nem apaga abas ou linhas existentes.
 */

/** Executa fn com o LockService do script (operações concorrentes). */
function comLock_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(CEO.LOCK_TIMEOUT_MS)) {
    throw new ErroNegocio_('O sistema está ocupado com outra gravação. Tente novamente em alguns segundos.');
  }
  try {
    return fn();
  } finally {
    SpreadsheetApp.flush();
    lock.releaseLock();
  }
}

/** Retorna a aba pelo nome; erro amigável se ainda não foi configurada. */
function aba_(nome) {
  var sh = planilha_().getSheetByName(nome);
  if (!sh) throw new ErroNegocio_('A aba "' + nome + '" não existe. Execute a configuração inicial (configurarPlanilha).');
  return sh;
}

/** Mapa cabeçalho → índice (0-based) da linha 1. */
function mapaCabecalhos_(sh) {
  var ultimaCol = sh.getLastColumn();
  var cab = ultimaCol ? sh.getRange(1, 1, 1, ultimaCol).getValues()[0] : [];
  var mapa = {};
  cab.forEach(function (c, i) { if (c !== '') mapa[String(c).trim()] = i; });
  return { mapa: mapa, total: ultimaCol, lista: cab };
}

/** Lê todas as linhas de dados como objetos {cabecalho: valor, _linha: n}. */
function lerTodos_(nomeAba) {
  var sh = aba_(nomeAba);
  var ultima = sh.getLastRow();
  if (ultima < 2) return [];
  var cab = mapaCabecalhos_(sh);
  var valores = sh.getRange(2, 1, ultima - 1, cab.total).getValues();
  return valores.map(function (linha, i) {
    var o = { _linha: i + 2 };
    Object.keys(cab.mapa).forEach(function (k) { o[k] = linha[cab.mapa[k]]; });
    return o;
  });
}

/** Monta a linha na ordem dos cabeçalhos atuais da aba. */
function montarLinha_(cab, obj) {
  var linha = new Array(cab.total).fill('');
  Object.keys(obj).forEach(function (k) {
    if (cab.mapa.hasOwnProperty(k)) linha[cab.mapa[k]] = sanitizarCelula_(obj[k]);
  });
  return linha;
}

/** Acrescenta uma linha (chamar dentro de comLock_). */
function inserir_(nomeAba, obj) {
  var sh = aba_(nomeAba);
  var cab = mapaCabecalhos_(sh);
  var linha = montarLinha_(cab, obj);
  var n = sh.getLastRow() + 1;
  sh.getRange(n, 1, 1, cab.total).setValues([linha]);
  return n;
}

/** Atualiza colunas de uma linha localizada pela coluna-chave (chamar dentro de comLock_). */
function atualizarPorChave_(nomeAba, colunaChave, valorChave, alteracoes) {
  var sh = aba_(nomeAba);
  var cab = mapaCabecalhos_(sh);
  var idx = cab.mapa[colunaChave];
  if (idx === undefined) throw new Error('Coluna-chave inexistente: ' + colunaChave);
  var ultima = sh.getLastRow();
  if (ultima < 2) return false;
  var chaves = sh.getRange(2, idx + 1, ultima - 1, 1).getValues();
  for (var i = 0; i < chaves.length; i++) {
    if (String(chaves[i][0]) === String(valorChave)) {
      var n = i + 2;
      Object.keys(alteracoes).forEach(function (k) {
        if (cab.mapa.hasOwnProperty(k)) {
          sh.getRange(n, cab.mapa[k] + 1).setValue(sanitizarCelula_(alteracoes[k]));
        }
      });
      return true;
    }
  }
  return false;
}

/** Busca uma linha pela coluna-chave. */
function buscarPorChave_(nomeAba, colunaChave, valorChave) {
  var todos = lerTodos_(nomeAba);
  for (var i = 0; i < todos.length; i++) {
    if (String(todos[i][colunaChave]) === String(valorChave)) return todos[i];
  }
  return null;
}

/* ---------- Identificadores ---------- */

/** ID de exame: PREFIXO-AAAAMMDD-XXXX (XXXX hexadecimal aleatório). Chamar dentro de comLock_. */
function gerarIdExame_(prefixo, dataTexto) {
  var p = analisarData_(dataTexto);
  var base = prefixo + '-' + p.a + ('0' + p.m).slice(-2) + ('0' + p.d).slice(-2) + '-';
  var existentes = {};
  lerColuna_(ABAS.REGISTROS.nome, 'ID_Exame').forEach(function (id) { existentes[id] = true; });
  for (var i = 0; i < 50; i++) {
    var sufixo = Utilities.getUuid().replace(/-/g, '').slice(0, 4).toUpperCase();
    if (!existentes[base + sufixo]) return base + sufixo;
  }
  throw new Error('Não foi possível gerar um ID único.');
}

/** ID sequencial: PREFIXO + número com zeros (ex.: EMP000001). Chamar dentro de comLock_. */
function gerarIdSequencial_(nomeAba, coluna, prefixo, digitos) {
  var maior = 0;
  lerColuna_(nomeAba, coluna).forEach(function (id) {
    var m = new RegExp('^' + prefixo + '(\\d+)$').exec(String(id));
    if (m) maior = Math.max(maior, Number(m[1]));
  });
  return prefixo + ('000000000' + (maior + 1)).slice(-digitos);
}

/** Valores de uma coluna (sem cabeçalho). */
function lerColuna_(nomeAba, coluna) {
  var sh = aba_(nomeAba);
  var cab = mapaCabecalhos_(sh);
  var idx = cab.mapa[coluna];
  var ultima = sh.getLastRow();
  if (idx === undefined || ultima < 2) return [];
  return sh.getRange(2, idx + 1, ultima - 1, 1).getValues().map(function (r) { return String(r[0]); });
}
