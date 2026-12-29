/**
 * core/Arquivos.gs — organização dos PDFs no Google Drive.
 *
 * CEA/<Pasta do tipo>/<AAAA>/<MM - Mês>/NOME - TIPO - DD-MM-AAAA - ID.pdf
 * - A data usada é a data do exame.
 * - Subpastas criadas sob demanda, com lock (evita pastas duplicadas).
 * - Nunca sobrescreve, move ou exclui arquivos. O conteúdo dos PDFs não é alterado.
 * - Exame corrigido ou cancelado: o PDF que perdeu a validade continua na pasta e
 *   só ganha SUBSTITUIDO ou CANCELADO no início do nome.
 * - Não altera compartilhamento: os PDFs herdam o acesso restrito da pasta.
 * - Registros de teste vão para CEA/_Testes CEO/... (mesma estrutura).
 */

/** Nome de arquivo seguro para o Drive. */
function nomeArquivoPdf_(nomeEmpregado, rotuloTipo, dataTexto, idExame) {
  var nome = limparTexto_(nomeEmpregado).toUpperCase().replace(/[\\\/:*?"<>|#%{}~&]/g, ' ').replace(/\s+/g, ' ').trim();
  if (nome.length > 80) nome = nome.slice(0, 80).trim();
  var data = String(dataTexto || '').replace(/\//g, '-');
  return nome + ' - ' + rotuloTipo + ' - ' + data + ' - ' + idExame + '.pdf';
}

/** Nome da pasta do mês: "12 - Dezembro". */
function nomePastaMes_(mes) {
  return ('0' + mes).slice(-2) + ' - ' + CEO.MESES[mes - 1];
}

/** Pasta filha pelo nome; cria se não existir. Chamar dentro de comLock_. */
function obterOuCriarPasta_(pai, nome) {
  var it = pai.getFoldersByName(nome);
  if (it.hasNext()) return it.next();
  return pai.createFolder(nome);
}

/** Pasta de destino de um exame (cria a hierarquia que faltar). */
function pastaDestino_(pastaTipo, dataTexto, teste) {
  var p = analisarData_(dataTexto);
  return comLock_(function () {
    var raiz = DriveApp.getFolderById(config_('PASTA_RAIZ_ID'));
    if (teste) raiz = obterOuCriarPasta_(raiz, CEO.PASTA_TESTES);
    var tipo = obterOuCriarPasta_(raiz, pastaTipo);
    var ano = obterOuCriarPasta_(tipo, String(p.a));
    return obterOuCriarPasta_(ano, nomePastaMes_(p.m));
  });
}

/** Marca no nome um PDF que perdeu a validade. Falha aqui não interrompe a operação. */
function marcarArquivoPdf_(idArquivo, marca) {
  if (!idArquivo) return;
  try {
    var a = DriveApp.getFileById(String(idArquivo));
    if (a.getName().indexOf(marca + ' - ') !== 0) a.setName(marca + ' - ' + a.getName());
  } catch (e) {
    console.error('Falha ao marcar o PDF ' + idArquivo + ': ' + e);
    registrarLog_('FALHA_MARCAR_PDF', 'Arquivo', String(idArquivo), marca);
  }
}

/** Salva o PDF sem sobrescrever: se o nome já existir, acrescenta (2), (3)... */
function salvarPdf_(blob, pasta, nomeArquivo) {
  var nome = nomeArquivo;
  var base = nomeArquivo.replace(/\.pdf$/i, '');
  for (var i = 2; pasta.getFilesByName(nome).hasNext(); i++) {
    nome = base + ' (' + i + ').pdf';
  }
  blob.setName(nome);
  var arquivo = pasta.createFile(blob);
  return { id: arquivo.getId(), url: arquivo.getUrl(), nome: nome };
}
