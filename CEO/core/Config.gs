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
  VERSAO: '1.4.0',
  /** Muda quando há abas ou colunas novas: a planilha é ajustada na próxima abertura. */
  ESTRUTURA: '3',
  DOMINIO_EMAIL: 'aperam.com',
  FUSO: 'America/Sao_Paulo',

  PADRAO: Object.freeze({
    PLANILHA_ID: '193fmQN76t_ZnRJK6AnPMMR3NvO1vJqcQdggEXjFErSs',
    PASTA_RAIZ_ID: '1ZPy8_1YUH_Ub-ZIEDpC9FXEXes8i_VWa'
  }),

  /** Pasta (dentro da raiz) que recebe somente os PDFs de testes automatizados. */
  PASTA_TESTES: '_Testes CEO',

  LOCK_TIMEOUT_MS: 30000,
  PAGINA_TAMANHO_PADRAO: 20,
  PAGINA_TAMANHO_MAX: 100,
  BUSCA_MAX_RESULTADOS: 10,
  EXPORTACAO_MAX: 20000,
  IMPORTACAO_MAX: 2000,

  /** Prazo para corrigir ou cancelar um exame, em horas (definição do responsável, 28/12/2026). */
  PRAZO_ALTERACAO_H: 24,
  /** Dias de uso do respirador até a avaliação da adaptação. */
  DIAS_ADAPTACAO: 7,
  /** Antecedência máxima do aviso de exames a vencer. */
  DIAS_AVISO_VENCIMENTO: 90,

  /** Convocados: exame feito até tantos minutos antes do bloqueio também vale (o e-mail pode atrasar). */
  CONVOCADO_TOLERANCIA_MIN: 60,

  STATUS: Object.freeze({
    PDF_PENDENTE: 'PDF_PENDENTE',
    CONCLUIDO: 'CONCLUIDO',
    CANCELADO: 'CANCELADO'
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
                 'PDF_ID', 'PDF_Link', 'PDF_Nome', 'Status', 'Criado_Em', 'Versao_Modulo', 'Teste',
                 'Chave_Envio', 'Revisao', 'Alterado_Em', 'Alterado_Por', 'Motivo_Alteracao', 'Completado_Em'],
    texto: ['Chave_Envio', 'ID_Exame', 'Tipo', 'Hora_Exame', 'Empregado_ID', 'Registro_AC', 'R3', 'Contato',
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
  EMPRESAS: {
    nome: 'Empresas',
    // Unificada_Em: ID da empresa que ficou no lugar deste nome (vazio = empresa em uso).
    cabecalhos: ['ID', 'Nome', 'Unificada_Em', 'Criado_Em', 'Atualizado_Em'],
    texto: ['ID', 'Nome', 'Unificada_Em']
  },
  ACESSOS: {
    nome: 'Acessos',
    cabecalhos: ['Email', 'Nome', 'Papel', 'Ativo', 'Atualizado_Em', 'Atualizado_Por'],
    texto: ['Email', 'Nome', 'Papel', 'Ativo']
  },
  /** Trilha das correções, cancelamentos e complementos, com a versão anterior do exame. */
  ALTERACOES: {
    nome: 'Alteracoes',
    cabecalhos: ['Data_Hora', 'ID_Exame', 'Acao', 'Motivo', 'Autor', 'Usuario', 'Revisao', 'PDF_Anterior_ID', 'Dados_Anteriores', 'Chave_Envio'],
    texto: ['ID_Exame', 'Motivo', 'Autor', 'PDF_Anterior_ID', 'Dados_Anteriores', 'Chave_Envio']
  },
  /** Fica na planilha "CEO - Convocados" (propriedade CONVOCADOS_ID), não na CEA. Ver core/Convocados.gs. */
  CONVOCADOS: {
    nome: 'Convocados',
    cabecalhos: ['ID', 'Nome', 'Registro', 'Empresa', 'Area', 'Tipo_Pessoa', 'Data', 'Hora', 'Equipamento',
                 'Recebido_Em', 'Status', 'Alterado_Em', 'Alterado_Por'],
    texto: ['ID', 'Nome', 'Registro', 'Empresa', 'Area', 'Data', 'Hora', 'Equipamento']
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
  if (CEO.PADRAO.hasOwnProperty(chave)) return CEO.PADRAO[chave];
  // E-mails garantidos no código: core/ContasLocais.gs, que não vai para o GitHub (repositório público).
  var contas = typeof CONTAS_LOCAIS === 'undefined' ? {} : CONTAS_LOCAIS;
  return contas.hasOwnProperty(chave) ? contas[chave] : '';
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
