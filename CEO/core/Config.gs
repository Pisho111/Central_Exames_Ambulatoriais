/**
 * CEO — Centro de Exames Ocupacionais
 * core/Config.gs — constantes e configuração central.
 *
 * Os IDs abaixo são os valores oficiais do projeto. Podem ser sobrescritos
 * por Propriedades do Script (Configurações do projeto → Propriedades do script)
 * sem alterar o código: PLANILHA_ID, PASTA_RAIZ_ID, ACESSO_EMAILS, ADMIN_EMAILS.
 */

var CEO = Object.freeze({
  NOME_APP: 'CEO — Centro de Exames Ocupacionais',
  SIGLA: 'CEO',
  VERSAO: '1.0.0',
  FUSO: 'America/Sao_Paulo',

  PADRAO: Object.freeze({
    PLANILHA_ID: '193fmQN76t_ZnRJK6AnPMMR3NvO1vJqcQdggEXjFErSs',
    PASTA_RAIZ_ID: '1ZPy8_1YUH_Ub-ZIEDpC9FXEXes8i_VWa',
    // Contas autorizadas (definidas pelo responsável em 11/12/2026).
    ACESSO_EMAILS: 'enfermagemambulatorio@aperam.com',
    ADMIN_EMAILS: 'higor.fernandes1@aperam.com'
  }),

  /** Pasta (dentro da raiz) que recebe somente os PDFs de testes automatizados. */
  PASTA_TESTES: '_Testes CEO',

  LOCK_TIMEOUT_MS: 30000,
  PAGINA_TAMANHO_PADRAO: 20,
  PAGINA_TAMANHO_MAX: 100,
  BUSCA_MAX_RESULTADOS: 10,

  STATUS: Object.freeze({
    PDF_PENDENTE: 'PDF_PENDENTE',
    CONCLUIDO: 'CONCLUIDO'
  }),

  MESES: ['Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho', 'Julho',
          'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro']
});

/**
 * Estrutura das abas criadas/usadas pela CEO.
 * `texto` lista as colunas formatadas como texto simples (preserva zeros à
 * esquerda e evita conversão automática de "09:50" em hora).
 * Abas de detalhes dos módulos são declaradas no próprio módulo.
 */
var ABAS = Object.freeze({
  REGISTROS: {
    nome: 'Registros',
    cabecalhos: ['ID_Exame', 'Tipo', 'Data_Exame', 'Hora_Exame', 'Empregado_ID', 'Nome',
                 'Registro_AC', 'R3', 'Empresa', 'Data_Nascimento', 'Contato',
                 'Tecnico_ID', 'Tecnico_Nome', 'Tecnico_COREN', 'Motivo', 'Resultado',
                 'PDF_ID', 'PDF_Link', 'PDF_Nome', 'Status', 'Criado_Em', 'Versao_Modulo', 'Teste'],
    texto: ['ID_Exame', 'Tipo', 'Hora_Exame', 'Empregado_ID', 'Registro_AC', 'R3', 'Contato',
            'Tecnico_ID', 'Tecnico_COREN', 'PDF_ID', 'Versao_Modulo']
  },
  EMPREGADOS: {
    nome: 'Empregados',
    cabecalhos: ['ID', 'Registro_AC', 'R3', 'Nome', 'Data_Nascimento', 'Empresa', 'Contato', 'Atualizado_Em'],
    texto: ['ID', 'Registro_AC', 'R3', 'Contato']
  },
  TECNICOS: {
    nome: 'Tec_Enfermagem',
    cabecalhos: ['ID', 'Registro COREN', 'Nome', 'Ativo'],
    texto: ['ID', 'Registro COREN']
  },
  LOG: {
    nome: 'Log',
    cabecalhos: ['Data_Hora', 'Usuario', 'Acao', 'Entidade', 'Referencia', 'Detalhes'],
    texto: ['Referencia']
  }
});

/** Lê uma configuração: Propriedade do Script, se existir, senão o padrão. */
function config_(chave) {
  var valor = PropertiesService.getScriptProperties().getProperty(chave);
  if (valor !== null && valor !== '') return valor;
  return CEO.PADRAO.hasOwnProperty(chave) ? CEO.PADRAO[chave] : '';
}

/** Lista de e-mails de uma propriedade separada por vírgulas (minúsculas). */
function configLista_(chave) {
  return String(config_(chave) || '')
    .split(/[,;\s]+/)
    .map(function (s) { return s.trim().toLowerCase(); })
    .filter(function (s) { return s; });
}

/** Planilha CEA (memorizada por execução). */
var planilhaCache_ = null;
function planilha_() {
  if (!planilhaCache_) planilhaCache_ = SpreadsheetApp.openById(config_('PLANILHA_ID'));
  return planilhaCache_;
}
