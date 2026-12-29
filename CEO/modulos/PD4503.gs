/**
 * modulos/PD4503.gs — Ensaio de Vedação Qualitativo de EPR (PD 4503).
 *
 * ADAPTADOR. O template pdf/PdfTemplate.html e o logo assets/AperamLogo.html
 * são cópias byte a byte do projeto original (legado/PD4503_original) e NÃO
 * devem ser editados. Este módulo converte o registro da CEO no mesmo objeto
 * `record` que o PD 4503 original entrega ao template, usando as mesmas regras
 * de normalização (normalizeRecord_) e de visão (buildPdfView_) do original.
 *
 * O Web App antigo continua independente e intocado.
 */

/** Campos aceitos pelo PD 4503 original (mesma lista e ordem de PD4503_FIELDS). */
var PD4503_CAMPOS = [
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

/** Limites de tamanho do original (normalizeRecord_). */
var PD4503_LIMITES = { comentarios: 300, agentesRisco: 220, medEspirometriaDescricao: 180, tipoRestricao: 180, medOutro: 150, tipoSensitivoOutro: 100 };

/** Listas fechadas, extraídas do formulário original (Index.html). */
var PD4503_OPCOES = {
  tipoSensitivo: ['FUMOS_IRRITANTES', 'SACARINA', 'BITREX', 'OUTRO'],
  respValvula: ['VALVULADO', 'SEM_VALVULA'],
  respTipo: ['QUARTO_FACE', 'MEIA_FACE', 'FACE_INTEIRA', 'SEM_MANUTENCAO'],
  respPff: ['PFF1', 'PFF2', 'PFF3'],
  respTamanho: ['P', 'M', 'G', 'UNICO'],
  bombeadas: ['10', '20', '30'],
  correcaoVisao: ['OCULOS', 'LENTE_CONTATO', 'NA'],
  pressaoPositiva: ['SATISFATORIO', 'DEFICIENTE', 'NA'],
  pressaoNegativa: ['SATISFATORIO', 'DEFICIENTE', 'NA'],
  resultadoVedacao: ['SATISFATORIO', 'DEFICIENTE'],
  exercicio: ['SIM', 'NAO'],
  esforcoFisico: ['SIM', 'NAO'],
  aceitacao: ['APROVADO', 'REPROVADO'],
  adaptacaoResultado: ['APROVADO', 'REPROVADO'],
  simNao: ['SIM', 'NAO'],
  medEspirometriaResultado: ['NORMAL', 'ANORMAL'],
  resultadoMedico: ['SEM_RESTRICOES', 'RESTRICAO_ESFORCO', 'RESTRICOES', 'CONTRAINDICACAO']
};
var PD4503_SIM_NAO = ['medDeformidades', 'medDoencasPulmonares', 'medDoencasCardiovasculares',
  'medDoencasNeurologicas', 'medAlteracoesPsiquiatricas', 'medEspirometria'];
var PD4503_DATAS = ['filtro1Data', 'filtro2Data', 'adaptacaoData', 'medEspirometriaData',
  'dataProximoTeste', 'dataProximaEspirometria', 'dataAvaliacao'];
var PD4503_ROTULO_RESULTADO = { SATISFATORIO: 'Satisfatório', DEFICIENTE: 'Deficiente' };

/**
 * Campos de preenchimento obrigatório (definição do responsável, 28/12/2026: todos).
 * Condicionais: só são exigidos quando se aplicam às respostas dadas.
 * - filtros: dispensados em respirador descartável (sem manutenção/PFF); "N/A" no modelo dispensa a data.
 * - adaptação: é avaliada após 7 dias de uso; se iniciada, exige os três campos.
 * - assinaturaEmpregado: vazia, recebe o nome do empregado (regra do original).
 * A mesma regra existe em ui/form_PD4503.html (equivalência coberta pelos testes locais).
 */
var PD4503_OBRIGATORIOS = ['ramal', 'setor', 'funcao', 'tipoSensitivo',
  'respValvula', 'respModelo', 'respCA', 'respTipo', 'respTamanho',
  'bombeadas', 'correcaoVisao', 'pressaoPositiva', 'pressaoNegativa', 'resultadoVedacao',
  'exercicio1', 'exercicio2', 'exercicio3', 'exercicio4', 'exercicio5', 'exercicio6', 'exercicio7',
  'comentarios', 'agentesRisco', 'horasDia', 'diasSemana', 'esforcoFisico', 'aceitacao', 'operadorMatricula',
  'medDeformidades', 'medDoencasPulmonares', 'medDoencasCardiovasculares', 'medDoencasNeurologicas',
  'medAlteracoesPsiquiatricas', 'medOutro', 'medEspirometria', 'resultadoMedico',
  'dataProximoTeste', 'dataProximaEspirometria', 'cidade', 'dataAvaliacao', 'medicoNome'];

/**
 * Parte médica. Pode ser deixada para depois (campo medDepois = SIM, que não é gravado):
 * o exame entra em Pendências até ser completado. Preenchida agora, é toda obrigatória.
 */
var PD4503_MEDICOS = ['medDeformidades', 'medDoencasPulmonares', 'medDoencasCardiovasculares', 'medDoencasNeurologicas',
  'medAlteracoesPsiquiatricas', 'medOutro', 'medEspirometria', 'medEspirometriaData', 'medEspirometriaResultado',
  'medEspirometriaDescricao', 'resultadoMedico', 'tipoRestricao', 'dataProximoTeste', 'dataProximaEspirometria',
  'cidade', 'dataAvaliacao', 'medicoNome'];
var PD4503_ADAPTACAO = ['adaptacaoResultado', 'adaptacaoData', 'adaptacaoAssinatura'];

function pd4503Obrigatorios_(c) {
  var depois = c.medDepois === 'SIM';
  var r = PD4503_OBRIGATORIOS.filter(function (k) { return !depois || PD4503_MEDICOS.indexOf(k) === -1; });
  function na(v) { return /^n\s*\/?\s*a$/i.test(String(v || '').trim()); }
  if (c.tipoSensitivo === 'OUTRO') r.push('tipoSensitivoOutro');
  if (c.respTipo === 'SEM_MANUTENCAO') r.push('respPff');
  if (c.respTipo !== 'SEM_MANUTENCAO' && !c.respPff) {
    r.push('filtro1Modelo', 'filtro1CA', 'filtro2Modelo', 'filtro2CA');
    if (!na(c.filtro1Modelo)) r.push('filtro1Data');
    if (!na(c.filtro2Modelo)) r.push('filtro2Data');
  }
  if (!depois && c.medEspirometria === 'SIM') r.push('medEspirometriaData', 'medEspirometriaResultado', 'medEspirometriaDescricao');
  if (!depois && c.resultadoMedico && c.resultadoMedico !== 'SEM_RESTRICOES') r.push('tipoRestricao');
  if (c.adaptacaoResultado || c.adaptacaoData || c.adaptacaoAssinatura) r.push('adaptacaoResultado', 'adaptacaoData', 'adaptacaoAssinatura');
  return r;
}

function MODULO_PD4503_() {
  return {
    id: 'PD4503',
    nome: 'Ensaio de Vedação (PD 4503)',
    nomeCurto: 'Ensaio de Vedação',
    descricao: 'Ensaio de Vedação Qualitativo de EPR — documento PD 4503',
    cor: 'ved',
    icone: 'shield',
    horaAutomatica: true,
    prefixoId: 'VED',
    pastaDrive: 'Ensaios de Vedação',
    rotuloArquivo: 'ENSAIO DE VEDACAO',
    versao: 'PD 4503 v.4',
    abaDetalhes: 'PD4503_Dados',
    cabecalhosDetalhes: ['ID_Exame'].concat(PD4503_CAMPOS),
    colunasTexto: ['ID_Exame'].concat(PD4503_CAMPOS), // texto: preserva valores exatamente como no original
    template: 'pdf/PdfTemplate',
    formulario: 'ui/form_PD4503',
    opcoesPublicas: { limites: PD4503_LIMITES },

    validar: function (p) {
      p = p || {};
      var c = Object.assign({}, p.campos);
      var depois = c.medDepois === 'SIM';
      if (depois) PD4503_MEDICOS.forEach(function (k) { c[k] = ''; });
      var v = new Validador_();
      v.data('data', 'Data do ensaio', p.data, { obrigatorio: true, naoFutura: true });
      v.valores.hora = agoraHoraTexto_(); // o PD 4503 não registra hora; usa o horário do registro
      v.valores.motivo = '';

      var campos = {};
      function texto(k, rotulo, max) { campos[k] = v.texto(k, rotulo, c[k], { max: max || PD4503_LIMITES[k] || 250 }); }
      function opcao(k, rotulo, lista, obrig) { campos[k] = v.opcao(k, rotulo, c[k], lista, { obrigatorio: !!obrig }); }
      function data(k, rotulo) { campos[k] = v.data(k, rotulo, c[k], {}); }

      texto('ramal', 'Ramal', 30);
      texto('setor', 'Sigla/Setor', 80);
      texto('funcao', 'Função', 100);
      opcao('tipoSensitivo', 'o tipo de teste sensitivo', PD4503_OPCOES.tipoSensitivo, true);
      texto('tipoSensitivoOutro', 'Outro agente');
      if (campos.tipoSensitivo === 'OUTRO' && !campos.tipoSensitivoOutro) {
        v.erro('tipoSensitivoOutro', 'Especifique o outro agente do teste sensitivo.');
      }
      opcao('respValvula', 'a válvula', PD4503_OPCOES.respValvula);
      texto('respModelo', 'Modelo do respirador', 80);
      texto('respCA', 'C.A. do respirador', 40);
      opcao('respTipo', 'o tipo do respirador', PD4503_OPCOES.respTipo);
      opcao('respPff', 'a classe PFF', PD4503_OPCOES.respPff);
      opcao('respTamanho', 'o tamanho do respirador', PD4503_OPCOES.respTamanho);
      texto('filtro1Modelo', 'Modelo do filtro 1', 70); texto('filtro1CA', 'C.A. do filtro 1', 35); data('filtro1Data', 'Data indicada do filtro 1');
      texto('filtro2Modelo', 'Modelo do filtro 2', 70); texto('filtro2CA', 'C.A. do filtro 2', 35); data('filtro2Data', 'Data indicada do filtro 2');
      opcao('bombeadas', 'o número de bombeadas', PD4503_OPCOES.bombeadas);
      opcao('correcaoVisao', 'a correção de visão', PD4503_OPCOES.correcaoVisao);
      opcao('pressaoPositiva', 'o teste de pressão positiva', PD4503_OPCOES.pressaoPositiva);
      opcao('pressaoNegativa', 'o teste de pressão negativa', PD4503_OPCOES.pressaoNegativa);
      opcao('resultadoVedacao', 'o resultado do teste de vedação', PD4503_OPCOES.resultadoVedacao, true);
      for (var i = 1; i <= 7; i++) opcao('exercicio' + i, 'o exercício ' + i, PD4503_OPCOES.exercicio);
      texto('comentarios', 'Comentários');
      texto('agentesRisco', 'Agentes de risco');
      campos.horasDia = v.decimal('horasDia', 'Horas por dia', c.horasDia, { casas: 1, min: 0, max: 24 }) === null ? '' : String(c.horasDia).trim();
      campos.diasSemana = v.decimal('diasSemana', 'Dias por semana', c.diasSemana, { casas: 0, min: 0, max: 7 }) === null ? '' : String(c.diasSemana).trim();
      opcao('esforcoFisico', 'o esforço físico', PD4503_OPCOES.esforcoFisico);
      opcao('aceitacao', 'a aceitação do respirador', PD4503_OPCOES.aceitacao);
      texto('operadorMatricula', 'Matrícula do operador', 40);
      texto('assinaturaEmpregado', 'Assinatura do empregado', 160);
      opcao('adaptacaoResultado', 'o resultado da adaptação', PD4503_OPCOES.adaptacaoResultado);
      data('adaptacaoData', 'Data da adaptação');
      texto('adaptacaoAssinatura', 'Assinatura da adaptação', 120);
      PD4503_SIM_NAO.forEach(function (k) { opcao(k, 'a avaliação médica', PD4503_OPCOES.simNao); });
      texto('medOutro', 'Outro(s)');
      data('medEspirometriaData', 'Data da espirometria');
      opcao('medEspirometriaResultado', 'o resultado da espirometria', PD4503_OPCOES.medEspirometriaResultado);
      texto('medEspirometriaDescricao', 'Descrição da espirometria');
      opcao('resultadoMedico', 'o resultado da avaliação médica', PD4503_OPCOES.resultadoMedico);
      texto('tipoRestricao', 'Tipo de restrição');
      data('dataProximoTeste', 'Data do próximo teste');
      data('dataProximaEspirometria', 'Data da próxima espirometria');
      texto('cidade', 'Cidade', 80);
      data('dataAvaliacao', 'Data da avaliação');
      texto('medicoNome', 'Nome do médico', 120);

      var comErro = {};
      v.erros.forEach(function (e) { comErro[e.campo] = true; });
      pd4503Obrigatorios_(Object.assign({ medDepois: depois ? 'SIM' : '' }, campos)).forEach(function (k) {
        if (!campos[k] && !comErro[k]) v.erro(k, 'Preenchimento obrigatório.');
      });

      v.valores.resultado = campos.resultadoVedacao ? PD4503_ROTULO_RESULTADO[campos.resultadoVedacao] : '';
      v.valores.campos = campos;
      return v;
    },

    /** Grava os campos já no formato do PD 4503 (datas ISO), como o JSON do original. */
    paraLinhaDetalhes: function (id, campos) {
      var linha = { ID_Exame: id };
      PD4503_CAMPOS.forEach(function (k) { linha[k] = campos.hasOwnProperty(k) ? pd4503ValorArmazenado_(k, campos[k]) : ''; });
      return linha;
    },

    deLinhaDetalhes: function (l) {
      var c = {};
      PD4503_CAMPOS.forEach(function (k) {
        var val = l[k] === undefined || l[k] === null ? '' : String(l[k]);
        c[k] = PD4503_DATAS.indexOf(k) !== -1 ? pd4503IsoParaBr_(val) : val;
      });
      return c;
    },

    /** Adaptador: exame da CEO → objeto `record` idêntico ao do PD 4503 original. */
    dadosDoPdf: function (exame) {
      return pd4503ConstruirVisao_(pd4503MontarRegistro_(exame));
    },

    /** Renderização idêntica à do original (renderPdf_): mesmas variáveis e mesmo método. */
    renderizar: function (dados, nomeArquivo) {
      var template = HtmlService.createTemplateFromFile('pdf/PdfTemplate');
      template.record = dados;
      template.medicoAssinaturaDataUri = ''; // MEDICAL_SIGNATURE_AUTO_APPLY = false no original
      var html = template.evaluate().setTitle(nomeArquivo);
      return html.getAs(MimeType.PDF).setName(nomeArquivo);
    }
  };
}

function pd4503BrParaIso_(t) {
  var p = analisarData_(t);
  return p ? p.a + '-' + ('0' + p.m).slice(-2) + '-' + ('0' + p.d).slice(-2) : '';
}
function pd4503IsoParaBr_(t) {
  var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(t || ''));
  return m ? m[3] + '/' + m[2] + '/' + m[1] : String(t || '');
}
function pd4503ValorArmazenado_(k, valor) {
  return PD4503_DATAS.indexOf(k) !== -1 ? pd4503BrParaIso_(valor) : (valor === undefined || valor === null ? '' : String(valor));
}

/**
 * Monta o registro no formato do original a partir do exame da CEO e aplica
 * as mesmas regras de normalizeRecord_ (limites e valores padrão).
 */
function pd4503MontarRegistro_(exame) {
  var c = exame.campos || {};
  var entrada = {};
  PD4503_CAMPOS.forEach(function (k) { entrada[k] = pd4503ValorArmazenado_(k, c[k]); });
  entrada.nome = exame.empregado.nome;
  entrada.r3 = exame.empregado.r3;
  entrada.dataEnsaio = pd4503BrParaIso_(exame.data);
  entrada.operadorNome = exame.tecnico.nome;
  return pd4503Normalizar_(entrada);
}

/** Cópia fiel de normalizeRecord_ do PD 4503 original. */
function pd4503Normalizar_(input) {
  var out = {};
  PD4503_CAMPOS.forEach(function (key) {
    var value = input[key] === undefined || input[key] === null ? '' : String(input[key]);
    var max = PD4503_LIMITES[key] || 250;
    out[key] = value.trim().slice(0, max);
  });
  if (!out.assinaturaEmpregado) out.assinaturaEmpregado = out.nome;
  if (!out.cidade) out.cidade = 'Timóteo';
  if (!out.dataAvaliacao) out.dataAvaliacao = out.dataEnsaio;
  return out;
}

/** Cópia fiel de buildPdfView_ do PD 4503 original (não alterar). */
function pd4503ConstruirVisao_(r) {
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
