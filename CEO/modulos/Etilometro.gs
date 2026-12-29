/**
 * modulos/Etilometro.gs — Teste Etilômetro (Bafômetro).
 * PDF de 2 páginas: Termo de Anuência + Registro do teste.
 * Não há decisão automática de Apto/Inapto pelo valor detectado.
 *
 * Termo: texto do documento padronizado, com a correção autorizada do
 * caractere excedente ("NTA 24-0065 o,") presente na via fotografada.
 */

var ETIL_TERMO = 'Estou ciente, concordo e autorizo ser submetido na presente data aos procedimentos ' +
  'e medidas descritas no Programa de Conscientização do Uso de Álcool e Drogas, de acordo com a ' +
  'NTA 24-0065, manifestando livremente minha vontade em realizar o teste do etilômetro por meio ' +
  'da assinatura do presente termo.';

var ETIL_LIMITES = { nEtilometro: 30, nTeste: 30, ocorrencias: 110 };

function MODULO_ETILOMETRO_() {
  return {
    id: 'ETILOMETRO',
    nome: 'Teste Etilômetro (Bafômetro)',
    nomeCurto: 'Etilômetro',
    descricao: 'Termo de anuência e registro do teste do etilômetro',
    cor: 'etil',
    icone: 'wind',
    par: 'TOXICOLOGICO',
    prefixoId: 'ETI',
    pastaDrive: 'Etilômetro',
    rotuloArquivo: 'ETILOMETRO',
    versao: '1.0',
    abaDetalhes: 'ETIL_Dados',
    cabecalhosDetalhes: ['ID_Exame', 'N_Etilometro', 'Valor_mgl', 'N_Teste', 'Ocorrencias', 'Valor_Texto'],
    colunasTexto: ['ID_Exame', 'Valor_Texto', 'N_Etilometro', 'N_Teste'],
    template: 'pdf/pdf_Etilometro',
    formulario: 'ui/form_Etilometro',
    opcoesPublicas: { motivos: MOTIVOS_TESTE, resultados: RESULTADOS_APTIDAO, limites: ETIL_LIMITES, termo: ETIL_TERMO },

    validar: function (p) {
      p = p || {};
      var c = p.campos || {};
      var v = new Validador_();
      v.opcao('motivo', 'o motivo do teste', p.motivo, MOTIVOS_TESTE, { obrigatorio: true });
      v.data('data', 'Data da realização', p.data, { obrigatorio: true, naoFutura: true });
      v.hora('hora', 'Hora da realização', p.hora, { obrigatorio: true });
      v.texto('nEtilometro', 'Nº Etilômetro', c.nEtilometro, { obrigatorio: true, max: ETIL_LIMITES.nEtilometro });
      // Limite apenas de formato (não é limite técnico de alcoolemia).
      v.decimal('valor', 'Valor detectado', c.valor, { obrigatorio: true, casas: 3, min: 0 });
      v.texto('nTeste', 'Nº Teste', c.nTeste, { obrigatorio: true, max: ETIL_LIMITES.nTeste });
      v.texto('ocorrencias', 'Ocorrências', c.ocorrencias, { max: ETIL_LIMITES.ocorrencias });
      v.opcao('resultado', 'o resultado (Apto/Inapto)', p.resultado, RESULTADOS_APTIDAO, { obrigatorio: true });
      v.valores.campos = {
        nEtilometro: v.valores.nEtilometro, valor: v.valores.valor,
        nTeste: v.valores.nTeste, ocorrencias: v.valores.ocorrencias
      };
      return v;
    },

    paraLinhaDetalhes: function (id, c) {
      return {
        ID_Exame: id, N_Etilometro: c.nEtilometro,
        Valor_mgl: c.valor === '' ? '' : Number(String(c.valor).replace(',', '.')),
        N_Teste: c.nTeste, Ocorrencias: c.ocorrencias,
        Valor_Texto: c.valor // como foi digitado (0,000 continua 0,000 ao gerar o PDF de novo)
      };
    },

    deLinhaDetalhes: function (l) {
      return {
        nEtilometro: String(l.N_Etilometro || ''),
        valor: numeroDigitado_(l.Valor_Texto, l.Valor_mgl, 3),
        nTeste: String(l.N_Teste || ''), ocorrencias: String(l.Ocorrencias || '')
      };
    },

    dadosDoPdf: function (exame) {
      var d = identificacaoPdf_(exame);
      var c = exame.campos;
      d.titulo = 'Teste Etilômetro (Bafômetro)';
      d.termo = ETIL_TERMO;
      d.motivos = opcoesMarcadas_(MOTIVOS_TESTE, exame.motivo);
      d.nEtilometro = c.nEtilometro;
      d.valor = c.valor;
      d.nTeste = c.nTeste;
      d.ocorrencias = c.ocorrencias;
      d.marcaApto = marcaOpcao_(exame.resultado === 'Apto');
      d.marcaInapto = marcaOpcao_(exame.resultado === 'Inapto');
      return d;
    }
  };
}
