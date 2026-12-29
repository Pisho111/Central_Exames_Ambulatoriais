/**
 * modulos/Toxicologico.gs — Teste Toxicológico (Urina).
 * PDF de 2 páginas: Termo de Anuência + Registro da coleta e resultado.
 * Não há decisão automática de Apto/Inapto: o resultado é escolhido pelo examinador.
 */

var TOX_TERMO = 'Estou ciente, concordo e autorizo ser submetido na presente data aos procedimentos ' +
  'e medidas descritas no Programa de Conscientização do Uso de Álcool e Drogas, de acordo com a ' +
  'NTA 24-0065, manifestando livremente minha vontade em realizar o procedimento para coleta de ' +
  'urina para análise toxicológica por meio da assinatura do presente termo.';

var TOX_LIMITES = { medicamento: 90, positivoPara: 60, observacao: 110 };
var TOX_RESULTADO_URINA = ['negativo', 'positivo'];

function MODULO_TOXICOLOGICO_() {
  return {
    id: 'TOXICOLOGICO',
    nome: 'Teste Toxicológico (Urina)',
    nomeCurto: 'Toxicológico',
    descricao: 'Termo de anuência e registro da coleta de urina',
    cor: 'tox',
    icone: 'flask',
    par: 'ETILOMETRO',
    prefixoId: 'TOX',
    pastaDrive: 'Toxicológico',
    rotuloArquivo: 'TOXICOLOGICO',
    versao: '1.0',
    abaDetalhes: 'TOX_Dados',
    cabecalhosDetalhes: ['ID_Exame', 'Temperatura_C', 'Medicamento_1', 'Medicamento_2', 'Medicamento_3',
                         'Resultado_Urina', 'Positivo_Para', 'Observacao', 'Temperatura_Texto'],
    colunasTexto: ['ID_Exame', 'Temperatura_Texto'],
    template: 'pdf/pdf_Toxicologico',
    formulario: 'ui/form_Toxicologico',
    opcoesPublicas: {
      motivos: MOTIVOS_TESTE, resultados: RESULTADOS_APTIDAO, resultadoUrina: TOX_RESULTADO_URINA,
      limites: TOX_LIMITES, termo: TOX_TERMO
    },

    validar: function (p) {
      p = p || {};
      var c = p.campos || {};
      var v = new Validador_();
      v.opcao('motivo', 'o motivo do teste', p.motivo, MOTIVOS_TESTE, { obrigatorio: true });
      v.data('data', 'Data da coleta', p.data, { obrigatorio: true, naoFutura: true });
      v.hora('hora', 'Hora da coleta', p.hora, { obrigatorio: true });
      // Limites apenas de formato (não são faixas clínicas).
      v.decimal('temperatura', 'Temperatura da urina', c.temperatura, { obrigatorio: true, casas: 1, min: 0, max: 100 });
      v.texto('medicamento1', 'Medicamentos (linha 1)', c.medicamento1, { max: TOX_LIMITES.medicamento });
      v.texto('medicamento2', 'Medicamentos (linha 2)', c.medicamento2, { max: TOX_LIMITES.medicamento });
      v.texto('medicamento3', 'Medicamentos (linha 3)', c.medicamento3, { max: TOX_LIMITES.medicamento });
      var ru = v.opcao('resultadoUrina', 'o resultado do teste de urina', c.resultadoUrina, TOX_RESULTADO_URINA, { obrigatorio: true });
      if (ru === 'positivo') {
        v.texto('positivoPara', 'Positivo, para', c.positivoPara, { obrigatorio: true, max: TOX_LIMITES.positivoPara });
      } else {
        v.valores.positivoPara = '';
      }
      v.texto('observacao', 'Observação', c.observacao, { max: TOX_LIMITES.observacao });
      v.opcao('resultado', 'o resultado (Apto/Inapto)', p.resultado, RESULTADOS_APTIDAO, { obrigatorio: true });
      v.valores.campos = {
        temperatura: v.valores.temperatura,
        medicamento1: v.valores.medicamento1, medicamento2: v.valores.medicamento2, medicamento3: v.valores.medicamento3,
        resultadoUrina: v.valores.resultadoUrina, positivoPara: v.valores.positivoPara, observacao: v.valores.observacao
      };
      return v;
    },

    paraLinhaDetalhes: function (id, c) {
      return {
        ID_Exame: id,
        Temperatura_C: c.temperatura ? Number(String(c.temperatura).replace(',', '.')) : '',
        Medicamento_1: c.medicamento1, Medicamento_2: c.medicamento2, Medicamento_3: c.medicamento3,
        Resultado_Urina: c.resultadoUrina, Positivo_Para: c.positivoPara, Observacao: c.observacao,
        Temperatura_Texto: c.temperatura // como foi digitada (35,0 continua 35,0 ao gerar o PDF de novo)
      };
    },

    deLinhaDetalhes: function (l) {
      return {
        temperatura: numeroDigitado_(l.Temperatura_Texto, l.Temperatura_C, 1),
        medicamento1: String(l.Medicamento_1 || ''), medicamento2: String(l.Medicamento_2 || ''),
        medicamento3: String(l.Medicamento_3 || ''), resultadoUrina: String(l.Resultado_Urina || ''),
        positivoPara: String(l.Positivo_Para || ''), observacao: String(l.Observacao || '')
      };
    },

    dadosDoPdf: function (exame) {
      var d = identificacaoPdf_(exame);
      var c = exame.campos;
      d.titulo = 'Teste Toxicológico (Urina)';
      d.termo = TOX_TERMO;
      d.motivos = opcoesMarcadas_(MOTIVOS_TESTE, exame.motivo);
      d.temperatura = c.temperatura;
      d.medicamentos = [c.medicamento1, c.medicamento2, c.medicamento3];
      d.marcaNegativo = marcaOpcao_(c.resultadoUrina === 'negativo');
      d.marcaPositivo = marcaOpcao_(c.resultadoUrina === 'positivo');
      d.positivoPara = c.positivoPara;
      d.observacao = c.observacao;
      d.marcaApto = marcaOpcao_(exame.resultado === 'Apto');
      d.marcaInapto = marcaOpcao_(exame.resultado === 'Inapto');
      return d;
    }
  };
}
