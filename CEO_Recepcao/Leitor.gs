/**
 * CEO_Recepcao/Leitor.gs — lê os e-mails da Revista Aleatória e cria os convocados da CEO.
 *
 * Projeto Apps Script separado, instalado na conta que recebe os e-mails. A cada minuto procura
 * mensagens novas do ForAcesso, confere remetente e assunto e grava uma linha na planilha
 * "CEO - Convocados". Só lê a caixa (gmail.readonly): não envia, não marca e não apaga nada.
 *
 * Instalação: propriedade do script PLANILHA_ID = ID da planilha "CEO - Convocados" e
 * executar instalar() uma vez. Para parar: desinstalar().
 */

var REMETENTE = 'no-reply@aperam.com';
var ASSUNTO = 'ForAcesso - Bloqueio por Revista Aleatoria';
/** Convocações anteriores a este dia não entram (AAAAMMDD). */
var INICIO = 20261229;
var ABA = 'Convocados';

function instalar() {
  if (!PropertiesService.getScriptProperties().getProperty('PLANILHA_ID')) throw new Error('Preencha a propriedade PLANILHA_ID.');
  desinstalar();
  ScriptApp.newTrigger('verificarEmails').timeBased().everyMinutes(1).create();
  verificarEmails();
}

function desinstalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) {
    if (t.getHandlerFunction() === 'verificarEmails') ScriptApp.deleteTrigger(t);
  });
}

function verificarEmails() {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // a verificação anterior ainda está rodando
  try {
    var props = PropertiesService.getScriptProperties();
    var vistos = JSON.parse(props.getProperty('VISTOS') || '[]'), jaVisto = {};
    vistos.forEach(function (id) { jaVisto[id] = true; });
    var novos = listarMensagens_().filter(function (id) { return !jaVisto[id]; });
    if (!novos.length) return;
    var convocados = novos.map(function (id) { return convocadoDaMensagem_(Gmail.Users.Messages.get('me', id, { format: 'full' })); })
      .filter(function (c) { return c && c.chaveDia >= INICIO; });
    gravar_(convocados.reverse()); // do mais antigo para o mais novo
    // Só depois de gravar: se algo falhar, a próxima verificação tenta de novo, sem duplicar.
    props.setProperty('VISTOS', JSON.stringify(novos.concat(vistos).slice(0, 400)));
  } finally {
    lock.releaseLock();
  }
}

/** IDs das mensagens dos últimos dias com o remetente e o assunto esperados, da mais nova para a mais antiga. */
function listarMensagens_() {
  var ids = [], pagina = null;
  do {
    var r = Gmail.Users.Messages.list('me', { q: 'from:' + REMETENTE + ' subject:"' + ASSUNTO + '" newer_than:3d', maxResults: 100, pageToken: pagina || undefined });
    (r.messages || []).forEach(function (m) { ids.push(m.id); });
    pagina = r.nextPageToken;
  } while (pagina && ids.length < 400);
  return ids;
}

/** Convocado da mensagem, ou null se não for um e-mail da Revista Aleatória (a busca do Gmail é aproximada). */
function convocadoDaMensagem_(msg) {
  var cab = {};
  (msg.payload.headers || []).forEach(function (h) { cab[h.name.toLowerCase()] = h.value; });
  var de = /<([^>]+)>\s*$/.exec(cab.from || '');
  if ((de ? de[1] : String(cab.from || '')).trim().toLowerCase() !== REMETENTE) return null;
  if (String(cab.subject || '').trim() !== ASSUNTO) return null;
  var c = lerTexto_(textoDaParte_(msg.payload));
  if (c) return c;
  // Modelo de e-mail diferente: aparece na lista para alguém conferir, em vez de sumir.
  var quando = Utilities.formatDate(new Date(Number(msg.internalDate)), 'America/Sao_Paulo', 'dd/MM/yyyy HH:mm').split(' ');
  return { id: 'EMAIL-' + msg.id, nome: 'Convocação não reconhecida: confira o e-mail', registro: '', empresa: '', area: '', tipo: '',
    data: quando[0], hora: quando[1], equipamento: '', chaveDia: chaveDia_(quando[0]) };
}

/** Texto da mensagem: prefere text/plain; sem ele, usa o HTML sem as marcações. */
function textoDaParte_(parte) {
  function achar(p, tipo) {
    if (p.mimeType === tipo && p.body && p.body.data) return decodificar_(p.body.data);
    return (p.parts || []).reduce(function (t, f) { return t || achar(f, tipo); }, '');
  }
  return achar(parte, 'text/plain') || achar(parte, 'text/html').replace(/<(style|script)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ');
}

/** O serviço avançado entrega o corpo em bytes; a API REST, em base64 web. */
function decodificar_(dados) {
  return Utilities.newBlob(typeof dados === 'string' ? Utilities.base64DecodeWebSafe(dados) : dados).getDataAsString('UTF-8');
}

/** Extrai os dados da frase padrão do ForAcesso. null se o texto não seguir o modelo. */
function lerTexto_(texto) {
  var entidades = { nbsp: ' ', amp: '&', quot: '"', aacute: 'á', Aacute: 'Á', agrave: 'à', atilde: 'ã', Atilde: 'Ã', ccedil: 'ç', Ccedil: 'Ç', eacute: 'é', Eacute: 'É', ecirc: 'ê', Ecirc: 'Ê', iacute: 'í', Iacute: 'Í', oacute: 'ó', Oacute: 'Ó', otilde: 'õ', Otilde: 'Õ', ocirc: 'ô', Ocirc: 'Ô', uacute: 'ú', Uacute: 'Ú' };
  var t = String(texto || '').replace(/&#(\d+);/g, function (_, n) { return String.fromCharCode(Number(n)); })
    .replace(/&(\w+);/g, function (tudo, n) { return entidades.hasOwnProperty(n) ? entidades[n] : tudo; })
    .replace(/[\s\u00A0]+/g, ' ');
  var m = /\bo (empregado|visitante) (.{2,120}?) \((?:Registro: ?)?([\w.\-\/]+)(?: - [ÁA]rea: ?([^)]*))?\) da empresa (.{1,120}?) foi selecionad[oa] na Revista Aleat[óo]ria de hoje \((\d{2}\/\d{2}\/\d{4})\)/i.exec(t);
  if (!m) return null;
  var b = /bloqueado [àa]s (\d{1,2}:\d{2})(?::\d{2})?(?: no equipamento (.{1,120}?)\.(?: |$))?/i.exec(t.slice(m.index));
  var dia = chaveDia_(m[6]);
  return {
    id: m[3].toUpperCase() + '-' + dia, // a mesma pessoa bloqueada de novo no mesmo dia não duplica
    nome: m[2].trim(), registro: m[3], area: (m[4] || '').trim(), empresa: m[5].trim(), tipo: m[1].toUpperCase(),
    data: m[6], hora: b ? ('0' + b[1]).slice(-5) : '', equipamento: b && b[2] ? b[2].trim() : '', chaveDia: dia
  };
}

function chaveDia_(data) {
  var p = data.split('/');
  return Number(p[2] + p[1] + p[0]);
}

/** Acrescenta os convocados que ainda não estão na aba, pelas colunas do cabeçalho. */
function gravar_(convocados) {
  if (!convocados.length) return;
  var sh = SpreadsheetApp.openById(PropertiesService.getScriptProperties().getProperty('PLANILHA_ID')).getSheetByName(ABA);
  var ultima = sh.getLastRow(), cab = sh.getRange(1, 1, 1, sh.getLastColumn()).getValues()[0].map(String);
  var existe = {}, colId = cab.indexOf('ID');
  if (colId === -1) throw new Error('A aba ' + ABA + ' está sem a coluna ID.');
  if (ultima > 1) sh.getRange(2, colId + 1, ultima - 1, 1).getValues().forEach(function (l) { existe[String(l[0])] = true; });
  var linhas = convocados.filter(function (c) { return existe[c.id] ? false : (existe[c.id] = true); }).map(function (c) {
    var o = { ID: c.id, Nome: c.nome, Registro: c.registro, Empresa: c.empresa, Area: c.area, Tipo_Pessoa: c.tipo, Data: c.data, Hora: c.hora,
      Equipamento: c.equipamento, Recebido_Em: new Date(), Status: 'PENDENTE' };
    return cab.map(function (k) { var v = o.hasOwnProperty(k) ? o[k] : ''; return typeof v === 'string' && /^[=+\-@]/.test(v) ? "'" + v : v; });
  });
  if (!linhas.length) return;
  var falta = ultima + linhas.length - sh.getMaxRows();
  if (falta > 0) sh.insertRowsAfter(sh.getMaxRows(), falta);
  var destino = sh.getRange(ultima + 1, 1, linhas.length, cab.length);
  // Texto simples em tudo, menos na data de recebimento: preserva zeros à esquerda e horas.
  destino.setNumberFormats(linhas.map(function () { return cab.map(function (k) { return k === 'Recebido_Em' || k === 'Alterado_Em' ? 'dd/mm/yyyy hh:mm' : '@'; }); }));
  destino.setValues(linhas);
}
