/**
 * core/Validacao.gs — validação e normalização de entradas no servidor.
 * Toda entrada vinda do navegador passa por aqui antes de ser gravada.
 * Funções puras (sem acesso a planilha/Drive), cobertas pelos testes locais.
 */

/** Coletor de erros e valores normalizados. */
function Validador_() {
  this.erros = [];
  this.valores = {};
}

Validador_.prototype.erro = function (campo, mensagem) {
  this.erros.push({ campo: campo, mensagem: mensagem });
};

Validador_.prototype.ok = function () { return this.erros.length === 0; };

/** Texto de uma linha: remove controles e quebras, colapsa espaços. */
Validador_.prototype.texto = function (campo, rotulo, valor, opc) {
  opc = opc || {};
  var max = opc.max || 120;
  var t = limparTexto_(valor);
  if (!t) {
    if (opc.obrigatorio) this.erro(campo, rotulo + ' é obrigatório.');
    this.valores[campo] = '';
    return '';
  }
  if (t.length > max) this.erro(campo, rotulo + ' deve ter no máximo ' + max + ' caracteres.');
  if (opc.min && t.length < opc.min) this.erro(campo, rotulo + ' deve ter pelo menos ' + opc.min + ' caracteres.');
  if (opc.padrao && !opc.padrao.test(t)) this.erro(campo, rotulo + ' ' + (opc.mensagemPadrao || 'tem formato inválido.'));
  this.valores[campo] = t;
  return t;
};

/** Data no formato DD/MM/AAAA. Guarda a string normalizada. */
Validador_.prototype.data = function (campo, rotulo, valor, opc) {
  opc = opc || {};
  var t = limparTexto_(valor);
  if (!t) {
    if (opc.obrigatorio) this.erro(campo, rotulo + ' é obrigatória.');
    this.valores[campo] = '';
    return '';
  }
  var p = analisarData_(t);
  if (!p) {
    this.erro(campo, rotulo + ' deve estar no formato DD/MM/AAAA.');
    this.valores[campo] = '';
    return '';
  }
  var chave = p.a * 10000 + p.m * 100 + p.d;
  var hoje = analisarData_(hojeTexto_());
  var chaveHoje = hoje.a * 10000 + hoje.m * 100 + hoje.d;
  if (opc.naoFutura && chave > chaveHoje) this.erro(campo, rotulo + ' não pode ser uma data futura.');
  if (p.a < 1900) this.erro(campo, rotulo + ' tem ano inválido.');
  this.valores[campo] = formatarDataPartes_(p);
  return this.valores[campo];
};

/** Hora no formato HH:MM (00:00–23:59). */
Validador_.prototype.hora = function (campo, rotulo, valor, opc) {
  opc = opc || {};
  var t = limparTexto_(valor);
  if (!t) {
    if (opc.obrigatorio) this.erro(campo, rotulo + ' é obrigatória.');
    this.valores[campo] = '';
    return '';
  }
  var m = /^(\d{1,2}):(\d{2})$/.exec(t);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59) {
    this.erro(campo, rotulo + ' deve estar no formato HH:MM.');
    this.valores[campo] = '';
    return '';
  }
  this.valores[campo] = ('0' + Number(m[1])).slice(-2) + ':' + m[2];
  return this.valores[campo];
};

/**
 * Número decimal (aceita vírgula). Limites são apenas de formato/digitação,
 * nunca regras clínicas. Guarda a string com vírgula e o número.
 */
Validador_.prototype.decimal = function (campo, rotulo, valor, opc) {
  opc = opc || {};
  var t = limparTexto_(valor).replace(/\s/g, '');
  if (!t) {
    if (opc.obrigatorio) this.erro(campo, rotulo + ' é obrigatório.');
    this.valores[campo] = '';
    return null;
  }
  var casas = opc.casas === undefined ? 2 : opc.casas;
  var re = new RegExp('^\\d{1,4}([.,]\\d{1,' + Math.max(casas, 1) + '})?$');
  if (!re.test(t) || (casas === 0 && /[.,]/.test(t))) {
    this.erro(campo, rotulo + ' deve ser um número com até ' + casas + ' casa(s) decimal(is).');
    this.valores[campo] = '';
    return null;
  }
  var n = Number(t.replace(',', '.'));
  if (opc.min !== undefined && n < opc.min) this.erro(campo, rotulo + ' deve ser maior ou igual a ' + opc.min + '.');
  if (opc.max !== undefined && n > opc.max) this.erro(campo, rotulo + ' deve ser menor ou igual a ' + opc.max + '.');
  this.valores[campo] = t.replace('.', ',');
  return n;
};

/** Valor de uma lista fechada. */
Validador_.prototype.opcao = function (campo, rotulo, valor, opcoes, opc) {
  opc = opc || {};
  var t = limparTexto_(valor);
  if (!t) {
    if (opc.obrigatorio) this.erro(campo, 'Selecione ' + rotulo + '.');
    this.valores[campo] = '';
    return '';
  }
  if (opcoes.indexOf(t) === -1) {
    this.erro(campo, rotulo + ': opção inválida.');
    this.valores[campo] = '';
    return '';
  }
  this.valores[campo] = t;
  return t;
};

/* ---------- utilitários puros ---------- */

/** Remove caracteres de controle, quebras de linha e espaços repetidos. */
function limparTexto_(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor)
    .replace(/[\u0000-\u001F\u007F\u2028\u2029]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** "DD/MM/AAAA" → {d, m, a} ou null se inválida (inclui 31/02 etc.). */
function analisarData_(t) {
  var m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(String(t || '').trim());
  if (!m) return null;
  var d = Number(m[1]), mes = Number(m[2]), a = Number(m[3]);
  if (mes < 1 || mes > 12 || d < 1) return null;
  var diasNoMes = new Date(Date.UTC(a, mes, 0)).getUTCDate();
  if (d > diasNoMes) return null;
  return { d: d, m: mes, a: a };
}

function formatarDataPartes_(p) {
  return ('0' + p.d).slice(-2) + '/' + ('0' + p.m).slice(-2) + '/' + p.a;
}

/** Data de hoje no fuso do projeto, DD/MM/AAAA. */
function hojeTexto_() {
  return Utilities.formatDate(new Date(), CEO.FUSO, 'dd/MM/yyyy');
}

/** Hora atual no fuso do projeto, HH:MM. */
function agoraHoraTexto_() {
  return Utilities.formatDate(new Date(), CEO.FUSO, 'HH:mm');
}

/** "DD/MM/AAAA" → Date (meio-dia, evita deslocamento de fuso ao gravar). */
function textoParaData_(t) {
  var p = analisarData_(t);
  if (!p) return null;
  return new Date(p.a, p.m - 1, p.d, 12, 0, 0);
}

/** Date (ou texto) → "DD/MM/AAAA". */
function dataParaTexto_(v) {
  if (!v) return '';
  if (Object.prototype.toString.call(v) === '[object Date]') {
    if (isNaN(v.getTime())) return '';
    return Utilities.formatDate(v, CEO.FUSO, 'dd/MM/yyyy');
  }
  var p = analisarData_(String(v));
  return p ? formatarDataPartes_(p) : String(v);
}

/** Date → "DD/MM/AAAA HH:MM". */
function dataHoraParaTexto_(v) {
  if (!v || Object.prototype.toString.call(v) !== '[object Date]') return v ? String(v) : '';
  return Utilities.formatDate(v, CEO.FUSO, 'dd/MM/yyyy HH:mm');
}

/**
 * Prevenção de injeção de fórmulas no Sheets: textos iniciados por
 * = + - @ (ou tab/CR) recebem apóstrofo, que o Sheets trata como "texto literal".
 */
function sanitizarCelula_(v) {
  if (typeof v !== 'string') return v;
  if (/^[=+\-@\t\r]/.test(v)) return "'" + v;
  return v;
}

/** Normaliza texto para busca: minúsculas e sem acentos. */
function normalizarBusca_(t) {
  return String(t || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Somente dígitos (para comparar AC/R3 com ou sem pontuação). */
function somenteDigitos_(t) {
  return String(t || '').replace(/\D/g, '');
}

/** Erro de validação com lista de campos, tratado pela camada de API. */
function ErroValidacao_(erros) {
  this.name = 'ErroValidacao';
  this.erros = erros || [];
  this.message = this.erros.map(function (e) { return e.mensagem; }).join(' ');
}
ErroValidacao_.prototype = Object.create(Error.prototype);

/** Erro de regra de negócio/acesso com mensagem amigável. */
function ErroNegocio_(mensagem) {
  this.name = 'ErroNegocio';
  this.message = mensagem;
}
ErroNegocio_.prototype = Object.create(Error.prototype);
