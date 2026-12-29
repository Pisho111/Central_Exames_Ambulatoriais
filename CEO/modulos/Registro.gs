/**
 * modulos/Registro.gs — registro dos módulos de exame.
 *
 * Contrato de um módulo:
 *   id, nome, nomeCurto, prefixoId, pastaDrive, rotuloArquivo, versao,
 *   abaDetalhes, cabecalhosDetalhes, colunasTexto,
 *   template                      arquivo do PDF
 *   formulario                    arquivo HTML do formulário
 *   validar(payload)             → Validador_ (valores: data, hora, motivo, resultado, campos)
 *   paraLinhaDetalhes(id, campos) → objeto {cabecalho: valor}
 *   deLinhaDetalhes(linha)       → campos (para regerar o PDF)
 *   dadosDoPdf(exame)            → objeto consumido pelo template
 *   horaAutomatica (opcional)    o formulário não tem hora; usa a do registro
 *   par (opcional)               id do exame feito em sequência com este
 *
 * Para adicionar um exame: criar o arquivo do módulo, o formulário, o template
 * e acrescentar uma linha em listarModulos_(). O núcleo não muda.
 *
 * As referências são resolvidas na chamada (não no carregamento), para não
 * depender da ordem dos arquivos no projeto Apps Script.
 */

function listarModulos_() {
  var lista = [MODULO_TOXICOLOGICO_(), MODULO_ETILOMETRO_()];
  if (typeof MODULO_PD4503_ === 'function') lista.unshift(MODULO_PD4503_());
  return lista;
}

function obterModulo_(id) {
  var m = listarModulos_().filter(function (x) { return x.id === String(id); })[0];
  if (!m) throw new ErroNegocio_('Tipo de exame desconhecido: ' + id);
  return m;
}

/** Metadados seguros para o navegador. */
function modulosPublicos_() {
  return listarModulos_().map(function (m) {
    return {
      id: m.id, nome: m.nome, nomeCurto: m.nomeCurto, descricao: m.descricao,
      cor: m.cor, icone: m.icone, formulario: m.formulario, disponivel: m.disponivel !== false, par: m.par || '',
      opcoes: m.opcoesPublicas || {}
    };
  });
}

/** Opções comuns aos termos de Toxicológico e Etilômetro (conforme os formulários). */
var MOTIVOS_TESTE = ['Admissional', 'Sorteio', 'Rotina', 'Spot/Parada', 'Atividades especiais', 'Veículos leves/Carretas'];
var RESULTADOS_APTIDAO = ['Apto', 'Inapto'];
var RODAPE_SAUDE = 'Confidencial – Área de Saúde da Aperam';

/** Número como foi digitado; em exames antigos, sem o texto guardado, usa as casas do formulário. */
function numeroDigitado_(texto, numero, casas) {
  if (texto !== undefined && texto !== null && String(texto) !== '') return String(texto);
  if (numero === '' || numero === undefined || numero === null) return '';
  return typeof numero === 'number' ? numero.toFixed(casas).replace('.', ',') : String(numero).replace('.', ',');
}

/** Monta a lista de opções marcadas para o PDF. */
function opcoesMarcadas_(opcoes, selecionada) {
  return opcoes.map(function (o) { return { rotulo: o, marca: marcaOpcao_(o === selecionada) }; });
}

/** Campos de identificação comuns aos termos de anuência. */
function identificacaoPdf_(exame) {
  return {
    nome: exame.empregado.nome,
    dn: exame.empregado.dataNascimento,
    empresa: exame.empregado.empresa,
    registroAC: exame.empregado.registroAC,
    contato: exame.empregado.contato,
    examinador: exame.tecnico.nome,
    coren: exame.tecnico.coren,
    data: exame.data,
    hora: exame.hora,
    rodape: RODAPE_SAUDE
  };
}
