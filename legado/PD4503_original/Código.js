/**
 * PD 4503 — Web App de Ensaio de Vedação Qualitativo de EPR
 * Planilha vinculada: 193fmQN76t_ZnRJK6AnPMMR3NvO1vJqcQdggEXjFErSs
 *
 * IMPORTANTE:
 * 1) Execute setupProject() uma vez pelo editor do Apps Script.
 * 2) A função cria somente a aba Registros_PD4503; as demais abas não são alteradas.
 * 3) O PDF é gerado a partir de PdfTemplate.html e salvo no Drive.
 */

const PD4503_CONFIG = Object.freeze({
  SPREADSHEET_ID: '193fmQN76t_ZnRJK6AnPMMR3NvO1vJqcQdggEXjFErSs',
  RECORDS_SHEET: 'Registros_PD4503',
  ROOT_FOLDER_NAME: 'PD 4503 - Ensaios de Vedação',
  ROOT_FOLDER_PROPERTY: 'PD4503_ROOT_FOLDER_ID',
  MEDICAL_SIGNATURE_FILE_ID: '1QkEcEPKvxcrfZ53QNw5HSAX--HNYAnkp',
  MEDICAL_SIGNATURE_AUTO_APPLY: false,
  TIMEZONE: 'America/Sao_Paulo',
  FORM_VERSION: 'PD 4503 v.4'
});

const PD4503_HEADERS = [
  'ID', 'Criado em', 'Data do ensaio', 'Nome do empregado', 'R/3',
  'Sigla/Setor', 'Função', 'Operador do ensaio', 'Resultado do ensaio',
  'Resultado da avaliação médica', 'ID do arquivo Drive', 'Link do PDF',
  'Dados completos (JSON)'
];

// Campos aceitos do formulário. A lista também limita o que pode ser gravado.
const PD4503_FIELDS = [
  'nome', 'r3', 'dataEnsaio', 'ramal', 'setor', 'funcao',
  'tipoSensitivo', 'tipoSensitivoOutro',
  'respValvula', 'respModelo', 'respCA', 'respTipo', 'respPff', 'respTamanho',
  'filtro1Modelo', 'filtro1CA', 'filtro1Data', 'filtro2Modelo', 'filtro2CA', 'filtro2Data',
  'bombeadas', 'correcaoVisao', 'pressaoPositiva', 'pressaoNegativa', 'resultadoVedacao',
  'exercicio1', 'exercicio2', 'exercicio3', 'exercicio4', 'exercicio5', 'exercicio6', 'exercicio7',
  'comentarios', 'agentesRisco', 'horasDia', 'diasSemana', 'esforcoFisico',
  'aceitacao', 'operadorNome', 'operadorMatricula', 'assinaturaEmpregado',
  'adaptacaoResultado', 'adaptacaoData', 'adaptacaoAssinatura',
  'medDeformidades', 'medDoencasPulmonares', 'medDoencasCardiovasculares',
  'medDoencasNeurologicas', 'medAlteracoesPsiquiatricas', 'medOutro',
  'medEspirometria', 'medEspirometriaData', 'medEspirometriaResultado', 'medEspirometriaDescricao',
  'resultadoMedico', 'tipoRestricao', 'dataProximoTeste', 'dataProximaEspirometria',
  'cidade', 'dataAvaliacao', 'medicoNome'
];

function doGet() {
  return HtmlService.createTemplateFromFile('Index')
    .evaluate()
    .setTitle('PD 4503 | Ensaio de Vedação')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

/** Executar manualmente uma vez para preparar aba e pasta principal. */
function setupProject() {
  const sheet = ensureRecordsSheet_();
  const folder = getOrCreateRootFolder_();
  return {
    success: true,
    sheetName: sheet.getName(),
    spreadsheetUrl: SpreadsheetApp.openById(PD4503_CONFIG.SPREADSHEET_ID).getUrl(),
    folderName: folder.getName(),
    folderUrl: folder.getUrl()
  };
}

/** Dados iniciais necessários pela interface. */
function getAppData() {
  ensureRecordsSheet_();
  return {
    formVersion: PD4503_CONFIG.FORM_VERSION,
    today: Utilities.formatDate(new Date(), PD4503_CONFIG.TIMEZONE, 'yyyy-MM-dd'),
    recentRecords: listRecentRecords()
  };
}

/** Lista apenas metadados básicos; não expõe o JSON médico na tela inicial. */
function listRecentRecords() {
  const sheet = ensureRecordsSheet_();
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];

  const startRow = Math.max(2, lastRow - 11);
  const values = sheet.getRange(startRow, 1, lastRow - startRow + 1, PD4503_HEADERS.length).getValues();
  return values.reverse().map((row, index) => {
    const actualRow = lastRow - index;
    const richLink = sheet.getRange(actualRow, 12).getRichTextValue();
    const pdfUrl = richLink && richLink.getLinkUrl()
      ? richLink.getLinkUrl()
      : (String(row[11] || '').indexOf('http') === 0 ? String(row[11]) : '');
    return {
      id: String(row[0] || ''),
      createdAt: row[1] instanceof Date
        ? Utilities.formatDate(row[1], PD4503_CONFIG.TIMEZONE, 'dd/MM/yyyy HH:mm')
        : String(row[1] || ''),
      date: row[2] instanceof Date
        ? Utilities.formatDate(row[2], PD4503_CONFIG.TIMEZONE, 'dd/MM/yyyy')
        : formatIsoDate_(row[2]),
      name: String(row[3] || ''),
      r3: String(row[4] || ''),
      pdfUrl: pdfUrl
    };
  });
}

/** Recebe o formulário, gera o PDF, salva no Drive e registra a referência na planilha. */
function savePd4503(formData) {
  const record = normalizeRecord_(formData || {});
  validateRecord_(record);

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  let pdfFile = null;

  try {
    const sheet = ensureRecordsSheet_();
    const yearFolder = getOrCreateYearFolder_(record.dataEnsaio.substring(0, 4));
    const fileName = buildUniqueFileName_(yearFolder, record.nome, record.dataEnsaio);
    const pdfBlob = renderPdf_(record, fileName);
    pdfFile = yearFolder.createFile(pdfBlob);

    const id = Utilities.getUuid();
    const createdAt = new Date();
    const row = [
      id,
      createdAt,
      parseIsoDateLocal_(record.dataEnsaio),
      record.nome,
      record.r3,
      record.setor,
      record.funcao,
      record.operadorNome,
      record.resultadoVedacao,
      record.resultadoMedico,
      pdfFile.getId(),
      pdfFile.getUrl(),
      JSON.stringify(record)
    ];

    const nextRow = sheet.getLastRow() + 1;
    sheet.getRange(nextRow, 1, 1, row.length).setValues([row]);
    sheet.getRange(nextRow, 2).setNumberFormat('dd/MM/yyyy HH:mm');
    sheet.getRange(nextRow, 3).setNumberFormat('dd/MM/yyyy');
    sheet.getRange(nextRow, 12).setRichTextValue(
      SpreadsheetApp.newRichTextValue()
        .setText('Abrir PDF')
        .setLinkUrl(pdfFile.getUrl())
        .build()
    );
    sheet.getRange(nextRow, 13).setNumberFormat('@');

    return {
      success: true,
      id: id,
      fileName: pdfFile.getName(),
      pdfUrl: pdfFile.getUrl(),
      spreadsheetUrl: SpreadsheetApp.openById(PD4503_CONFIG.SPREADSHEET_ID).getUrl(),
      message: 'Ensaio registrado e PDF salvo no Google Drive.'
    };
  } catch (error) {
    // Evita deixar um PDF órfão se a gravação na planilha falhar.
    if (pdfFile) {
      try { pdfFile.setTrashed(true); } catch (cleanupError) { console.error(cleanupError); }
    }
    throw new Error('Não foi possível concluir o registro: ' + error.message);
  } finally {
    lock.releaseLock();
  }
}

function normalizeRecord_(input) {
  const out = {};
  PD4503_FIELDS.forEach(key => {
    const value = input[key] === undefined || input[key] === null ? '' : String(input[key]);
    const limits = { comentarios: 300, agentesRisco: 220, medEspirometriaDescricao: 180, tipoRestricao: 180, medOutro: 150, tipoSensitivoOutro: 100 };
    const max = limits[key] || 250;
    out[key] = value.trim().slice(0, max);
  });

  // Assinatura nominal acompanha o nome do empregado quando não informada.
  if (!out.assinaturaEmpregado) out.assinaturaEmpregado = out.nome;
  if (!out.cidade) out.cidade = 'Timóteo';
  if (!out.dataAvaliacao) out.dataAvaliacao = out.dataEnsaio;
  return out;
}

function validateRecord_(r) {
  if (!r.nome) throw new Error('Informe o nome do empregado.');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(r.dataEnsaio)) throw new Error('Informe uma data de ensaio válida.');
  const parts = r.dataEnsaio.split('-').map(Number);
  const d = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  if (d.getUTCFullYear() !== parts[0] || d.getUTCMonth() !== parts[1] - 1 || d.getUTCDate() !== parts[2]) {
    throw new Error('A data do ensaio é inválida.');
  }
  if (!r.r3) throw new Error('Informe a matrícula/R/3 do empregado.');
  if (!r.operadorNome) throw new Error('Informe o nome do operador do ensaio.');
  if (!r.tipoSensitivo) throw new Error('Selecione o tipo de teste sensitivo.');
  if (r.tipoSensitivo === 'OUTRO' && !r.tipoSensitivoOutro) throw new Error('Especifique o outro agente do teste sensitivo.');
  if (!r.resultadoVedacao) throw new Error('Informe o resultado do teste de vedação.');
}

function renderPdf_(record, fileName) {
  const view = buildPdfView_(record);

  const template = HtmlService.createTemplateFromFile('PdfTemplate');

  template.record = view;

  // A assinatura somente é disponibilizada quando houver
  // autorização expressa para sua aplicação automática.
  template.medicoAssinaturaDataUri =
    PD4503_CONFIG.MEDICAL_SIGNATURE_AUTO_APPLY === true
      ? getMedicalSignatureDataUri_()
      : '';

  const html = template.evaluate().setTitle(fileName);

  return html.getAs(MimeType.PDF).setName(fileName);
}

function buildPdfView_(r) {
  const yes = value => value === 'SIM' || value === true;
  const eq = (field, value) => r[field] === value;
  const datePt = value => {
    if (!value) return '';
    const m = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return m ? `${m[3]}/${m[2]}/${m[1]}` : String(value);
  };
  return Object.assign({}, r, {
    dataEnsaioPt: datePt(r.dataEnsaio),
    filtro1DataPt: datePt(r.filtro1Data),
    filtro2DataPt: datePt(r.filtro2Data),
    adaptacaoDataPt: datePt(r.adaptacaoData),
    medEspirometriaDataPt: datePt(r.medEspirometriaData),
    dataProximoTestePt: datePt(r.dataProximoTeste),
    dataProximaEspirometriaPt: datePt(r.dataProximaEspirometria),
    dataAvaliacaoPt: datePt(r.dataAvaliacao),
    checks: {
      sensitivoFumos: eq('tipoSensitivo', 'FUMOS_IRRITANTES'),
      sensitivoSacarina: eq('tipoSensitivo', 'SACARINA'),
      sensitivoBitrex: eq('tipoSensitivo', 'BITREX'),
      sensitivoOutro: eq('tipoSensitivo', 'OUTRO'),
      valvulado: eq('respValvula', 'VALVULADO'),
      semValvula: eq('respValvula', 'SEM_VALVULA'),
      tipoQuarto: eq('respTipo', 'QUARTO_FACE'),
      tipoMeia: eq('respTipo', 'MEIA_FACE'),
      tipoInteira: eq('respTipo', 'FACE_INTEIRA'),
      tipoSemManutencao: eq('respTipo', 'SEM_MANUTENCAO'),
      pff1: eq('respPff', 'PFF1'), pff2: eq('respPff', 'PFF2'), pff3: eq('respPff', 'PFF3'),
      tamP: eq('respTamanho', 'P'), tamM: eq('respTamanho', 'M'), tamG: eq('respTamanho', 'G'), tamUnico: eq('respTamanho', 'UNICO'),
      bombeadas10: eq('bombeadas', '10'), bombeadas20: eq('bombeadas', '20'), bombeadas30: eq('bombeadas', '30'),
      visaoOculos: eq('correcaoVisao', 'OCULOS'), visaoLente: eq('correcaoVisao', 'LENTE_CONTATO'), visaoNA: eq('correcaoVisao', 'NA'),
      posSat: eq('pressaoPositiva', 'SATISFATORIO'), posDef: eq('pressaoPositiva', 'DEFICIENTE'), posNA: eq('pressaoPositiva', 'NA'),
      negSat: eq('pressaoNegativa', 'SATISFATORIO'), negDef: eq('pressaoNegativa', 'DEFICIENTE'), negNA: eq('pressaoNegativa', 'NA'),
      vedSat: eq('resultadoVedacao', 'SATISFATORIO'), vedDef: eq('resultadoVedacao', 'DEFICIENTE'),
      ex1Sim: yes(r.exercicio1), ex1Nao: r.exercicio1 === 'NAO',
      ex2Sim: yes(r.exercicio2), ex2Nao: r.exercicio2 === 'NAO',
      ex3Sim: yes(r.exercicio3), ex3Nao: r.exercicio3 === 'NAO',
      ex4Sim: yes(r.exercicio4), ex4Nao: r.exercicio4 === 'NAO',
      ex5Sim: yes(r.exercicio5), ex5Nao: r.exercicio5 === 'NAO',
      ex6Sim: yes(r.exercicio6), ex6Nao: r.exercicio6 === 'NAO',
      ex7Sim: yes(r.exercicio7), ex7Nao: r.exercicio7 === 'NAO',
      esforcoSim: eq('esforcoFisico', 'SIM'), esforcoNao: eq('esforcoFisico', 'NAO'),
      aceitacaoAprovado: eq('aceitacao', 'APROVADO'), aceitacaoReprovado: eq('aceitacao', 'REPROVADO'),
      adaptAprovado: eq('adaptacaoResultado', 'APROVADO'), adaptReprovado: eq('adaptacaoResultado', 'REPROVADO'),
      medDefSim: eq('medDeformidades', 'SIM'), medDefNao: eq('medDeformidades', 'NAO'),
      medPulmSim: eq('medDoencasPulmonares', 'SIM'), medPulmNao: eq('medDoencasPulmonares', 'NAO'),
      medCardioSim: eq('medDoencasCardiovasculares', 'SIM'), medCardioNao: eq('medDoencasCardiovasculares', 'NAO'),
      medNeuroSim: eq('medDoencasNeurologicas', 'SIM'), medNeuroNao: eq('medDoencasNeurologicas', 'NAO'),
      medPsiqSim: eq('medAlteracoesPsiquiatricas', 'SIM'), medPsiqNao: eq('medAlteracoesPsiquiatricas', 'NAO'),
      medEspSim: eq('medEspirometria', 'SIM'), medEspNao: eq('medEspirometria', 'NAO'),
      espNormal: eq('medEspirometriaResultado', 'NORMAL'), espAnormal: eq('medEspirometriaResultado', 'ANORMAL'),
      medicoSemRestricao: eq('resultadoMedico', 'SEM_RESTRICOES'),
      medicoRestricaoEsforco: eq('resultadoMedico', 'RESTRICAO_ESFORCO'),
      medicoRestricao: eq('resultadoMedico', 'RESTRICOES'),
      medicoContraindicacao: eq('resultadoMedico', 'CONTRAINDICACAO')
    }
  });
}

function ensureRecordsSheet_() {
  const ss = SpreadsheetApp.openById(PD4503_CONFIG.SPREADSHEET_ID);
  let sheet = ss.getSheetByName(PD4503_CONFIG.RECORDS_SHEET);
  if (!sheet) sheet = ss.insertSheet(PD4503_CONFIG.RECORDS_SHEET);

  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, PD4503_HEADERS.length).setValues([PD4503_HEADERS]);
    sheet.setFrozenRows(1);
    sheet.getRange(1, 1, 1, PD4503_HEADERS.length)
      .setBackground('#263746').setFontColor('#ffffff').setFontWeight('bold')
      .setWrap(true).setVerticalAlignment('middle');
    sheet.setRowHeight(1, 42);
    const widths = [190, 145, 115, 230, 110, 140, 150, 180, 170, 220, 190, 120, 360];
    widths.forEach((width, i) => sheet.setColumnWidth(i + 1, width));
  } else {
    // Não sobrescreve nem reorganiza cabeçalhos existentes.
    const current = sheet.getRange(1, 1, 1, Math.max(sheet.getLastColumn(), PD4503_HEADERS.length)).getDisplayValues()[0];
    if (current[0] !== PD4503_HEADERS[0]) {
      throw new Error(`A aba ${PD4503_CONFIG.RECORDS_SHEET} já existe, mas não parece pertencer a este sistema. Renomeie-a ou revise seus cabeçalhos antes de executar.`);
    }
  }
  return sheet;
}

function getOrCreateRootFolder_() {
  const props = PropertiesService.getScriptProperties();
  const savedId = props.getProperty(PD4503_CONFIG.ROOT_FOLDER_PROPERTY);
  if (savedId) {
    try { return DriveApp.getFolderById(savedId); } catch (e) { console.warn('Pasta salva não encontrada; será criada outra.'); }
  }
  const folder = DriveApp.createFolder(PD4503_CONFIG.ROOT_FOLDER_NAME);
  props.setProperty(PD4503_CONFIG.ROOT_FOLDER_PROPERTY, folder.getId());
  return folder;
}

function getOrCreateYearFolder_(year) {
  const root = getOrCreateRootFolder_();
  const folders = root.getFoldersByName(String(year));
  return folders.hasNext() ? folders.next() : root.createFolder(String(year));
}

function buildUniqueFileName_(folder, employeeName, isoDate) {
  const dateParts = isoDate.split('-');
  const dateLabel = `${dateParts[2]}-${dateParts[1]}-${dateParts[0]}`;
  const safeName = sanitizeFileName_(employeeName);
  const base = `${safeName} - ${dateLabel}`;
  let candidate = `${base}.pdf`;
  let counter = 2;
  while (folder.getFilesByName(candidate).hasNext()) {
    candidate = `${base} (${counter}).pdf`;
    counter++;
  }
  return candidate;
}

function sanitizeFileName_(value) {
  return String(value || 'Empregado')
    .replace(/[\\/:*?"<>|#%{}~&]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 110) || 'Empregado';
}

function parseIsoDateLocal_(value) {
  const parts = String(value).split('-').map(Number);
  return new Date(parts[0], parts[1] - 1, parts[2]);
}

function formatIsoDate_(value) {
  const text = String(value || '');
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[3]}/${match[2]}/${match[1]}` : text;
}

function getMedicalSignatureDataUri_() {
  const fileId = PD4503_CONFIG.MEDICAL_SIGNATURE_FILE_ID; 
  if (!fileId) {
    throw new Error('O ID da imagem de assinatura médica não foi configurado.');
  }

  const file = DriveApp.getFileById(fileId);
  const blob = file.getBlob();
  const contentType = blob.getContentType();

  if (contentType !== 'image/png') {
    throw new Error(
      'A assinatura médica precisa estar em PNG. Tipo encontrado: ' + contentType
    );
  }

  const base64 = Utilities.base64Encode(blob.getBytes());
  return 'data:image/png;base64,' + base64;
}

