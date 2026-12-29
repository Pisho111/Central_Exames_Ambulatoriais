/**
 * core/App.gs — ponto de entrada do Web App, inclusão de arquivos e controle de acesso.
 */

function doGet(e) {
  var pagina = e && e.parameter && e.parameter.pagina;
  if (!acessoPermitido_()) {
    return HtmlService.createHtmlOutput(
      '<p style="font-family:Arial;padding:40px">Acesso não autorizado à CEO. ' +
      'Solicite a liberação ao responsável.</p>').setTitle(CEO.NOME_APP);
  }
  var arquivo = pagina === 'testes' && ehAdmin_() ? 'testes/TestesUI' : 'ui/Index';
  var t = HtmlService.createTemplateFromFile(arquivo);
  t.app = { nome: CEO.NOME_APP, versao: CEO.VERSAO };
  return t.evaluate()
    .setTitle(CEO.NOME_APP)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * Nomes usados por templates preservados do PD 4503 (que não podem ser editados)
 * e o caminho correspondente na organização de pastas da CEO.
 */
var ALIAS_INCLUDE = { AperamLogo: 'assets/AperamLogo' };

/** Inclui o conteúdo de outro arquivo HTML (CSS/JS/visões/ativos) no template. */
function include(arquivo) {
  var nome = ALIAS_INCLUDE.hasOwnProperty(arquivo) ? ALIAS_INCLUDE[arquivo] : arquivo;
  return HtmlService.createHtmlOutputFromFile(nome).getContent();
}

/* ---------- Controle de acesso ---------- */

/** E-mail de quem está usando o app (vazio se o Google não informar). */
function usuarioAtual_() {
  try { return String(Session.getActiveUser().getEmail() || '').toLowerCase(); } catch (e) { return ''; }
}

function dono_() {
  try { return String(Session.getEffectiveUser().getEmail() || '').toLowerCase(); } catch (e) { return ''; }
}

/** Administrador: administra cadastros e acessos e abre a página de testes. */
function ehAdmin_() { return papelDoEmail_(usuarioAtual_()) === 'ADM'; }

/** Nome de exibição a partir do e-mail: "maria.silva1@..." → "Maria". */
function nomeDoEmail_(email) {
  var p = String(email || '').split('@')[0].split(/[._-]/)[0].replace(/\d+/g, '');
  return p ? p.charAt(0).toUpperCase() + p.slice(1).toLowerCase() : '';
}

/**
 * Acesso ao app. A primeira barreira é a implantação ("Quem pode acessar");
 * depois, só entram os e-mails do código (Config.gs) e os ativos da aba Acessos.
 */
function acessoPermitido_() { return !!papelDoEmail_(usuarioAtual_()); }

function exigirAcesso_() {
  if (!acessoPermitido_()) throw new ErroNegocio_('Acesso não autorizado.');
}

function exigirAdmin_() {
  if (!ehAdmin_()) throw new ErroNegocio_('Somente administradores podem realizar esta operação.');
}
