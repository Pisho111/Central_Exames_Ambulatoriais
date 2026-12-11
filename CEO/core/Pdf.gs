/**
 * core/Pdf.gs — renderização genérica template HTML → PDF.
 * Cada módulo fornece o próprio template e o objeto de dados (adaptador).
 * Nos templates, dados variáveis usam somente <?= ?> (escapado).
 */

/** Renderiza o template com o objeto `d` e devolve o blob PDF. */
function renderizarPdf_(arquivoTemplate, dados, nomeArquivo) {
  var t = HtmlService.createTemplateFromFile(arquivoTemplate);
  t.d = dados;
  // Mesmo método de conversão usado pelo PD 4503 original.
  return t.evaluate().setTitle(nomeArquivo || 'documento').getAs(MimeType.PDF).setName(nomeArquivo || 'documento.pdf');
}

/** Marca de opção no padrão dos formulários: "( X )" ou "(    )". */
function marcaOpcao_(selecionado) {
  return selecionado ? 'X' : '';
}

/** Conteúdo do PDF de um exame em base64 (para o fluxo de impressão). */
function pdfBase64DoExame_(idExame) {
  var r = buscarPorChave_(ABAS.REGISTROS.nome, 'ID_Exame', idExame);
  if (!r || !r.PDF_ID) throw new ErroNegocio_('PDF não encontrado para o exame ' + idExame + '.');
  var arquivo = DriveApp.getFileById(String(r.PDF_ID));
  var blob = arquivo.getBlob();
  registrarLog_('OBTER_PDF', 'Exame', idExame, '');
  return { base64: Utilities.base64Encode(blob.getBytes()), nome: arquivo.getName(), url: arquivo.getUrl() };
}
