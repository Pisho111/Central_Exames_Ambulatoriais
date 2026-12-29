/*
 * Pré-visualização local (sem Google): monta o Index e os templates de PDF
 * resolvendo os scriptlets do HtmlService. google.script.run executa o código real do
 * servidor (.gs) sobre um Google simulado em memória (gas_falso.js), com dados fictícios. Uso:  node CEO/tests/local/preview.js <pasta-de-saida>
 * Abra index.html (administrador) ou index.html?papel=tecnico.
 * Serve para revisar layout e detectar erros de JavaScript no navegador.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const RAIZ = path.resolve(__dirname, '..', '..');
const SAIDA = path.resolve(process.argv[2] || path.join(__dirname, 'saida'));
fs.mkdirSync(SAIDA, { recursive: true });

const ALIAS = { AperamLogo: 'assets/AperamLogo' };
function ler(nome) { return fs.readFileSync(path.join(RAIZ, (ALIAS[nome] || nome) + '.html'), 'utf8'); }

/** Avaliador simplificado de templates do HtmlService (<? ?>, <?= ?>, <?!= ?>). */
function avaliar(src, vars) {
  const esc = s => String(s === undefined || s === null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  let code = 'let __o="";\n', i = 0;
  const re = /<\?(!=|=)?([\s\S]*?)\?>/g; let m;
  while ((m = re.exec(src))) {
    code += '__o+=' + JSON.stringify(src.slice(i, m.index)) + ';\n';
    const expr = m[2].trim().replace(/;$/, '');
    if (m[1] === '=') code += '__o+=__esc(' + expr + ');\n';
    else if (m[1] === '!=') code += '__o+=String(' + expr + ');\n';
    else code += m[2] + '\n';
    i = re.lastIndex;
  }
  code += '__o+=' + JSON.stringify(src.slice(i)) + ';\nreturn __o;';
  const nomes = Object.keys(vars);
  return Function.apply(null, nomes.concat(['include', '__esc', code])).apply(null, nomes.map(k => vars[k]).concat([n => avaliar(ler(n), vars), esc]));
}

/* ---------- Servidor: o código real (.gs) sobre o Google simulado ---------- */
const VERSAO = /VERSAO: '([^']+)'/.exec(fs.readFileSync(path.join(RAIZ, 'core/Config.gs'), 'utf8'))[1];
const gs = ['core', 'modulos'].map(d => fs.readdirSync(path.join(RAIZ, d)).filter(f => f.endsWith('.gs') && f !== 'ContasLocais.gs')
  .map(f => fs.readFileSync(path.join(RAIZ, d, f), 'utf8')).join('\n')).join('\n') + '\n' + fs.readFileSync(path.join(__dirname, 'contas_teste.js'), 'utf8');
const apis = Array.from(new Set(gs.match(/function api_\w+/g))).map(x => x.slice(9));

/** Dados fictícios, criados pela própria API. */
/* SIM_CONVOCAR: chega um convocado: SIM.convocar(4) */
function semear(S, gas) {
  function ok(r) { if (!r.ok) throw new Error(JSON.stringify(r)); return r.dados; }
  ok(S.api_inicializar());
  var t = [ok(S.api_salvarTecnico({ nome: 'TESTE Técnico A', coren: 'TESTE-0001' })).id, ok(S.api_salvarTecnico({ nome: 'TESTE Técnico B', coren: 'TESTE-0002' })).id];
  function dia(n) { var d = new Date(Date.now() + n * 864e5); return ('0' + d.getDate()).slice(-2) + '/' + ('0' + (d.getMonth() + 1)).slice(-2) + '/' + d.getFullYear(); }
  var empresas = ['Aperam S.A.', 'Aperam Inox', 'Outra Empresa Fictícia'];
  var sim = 'SIM', nao = 'NAO', sat = 'SATISFATORIO';
  var ved = { ramal: '1', setor: 'ABC', funcao: 'Operador', tipoSensitivo: 'BITREX', respValvula: 'VALVULADO', respModelo: '3M', respCA: '1', respTipo: 'SEM_MANUTENCAO', respPff: 'PFF2', respTamanho: 'M',
    bombeadas: '10', correcaoVisao: 'NA', pressaoPositiva: sat, pressaoNegativa: sat, resultadoVedacao: sat, exercicio1: sim, exercicio2: sim, exercicio3: sim, exercicio4: sim, exercicio5: sim, exercicio6: sim, exercicio7: sim,
    comentarios: 'Sem comentários', agentesRisco: 'poeira', horasDia: '8', diasSemana: '5', esforcoFisico: nao, aceitacao: 'APROVADO', operadorMatricula: '9' };
  var med = { medDeformidades: nao, medDoencasPulmonares: nao, medDoencasCardiovasculares: nao, medDoencasNeurologicas: nao, medAlteracoesPsiquiatricas: nao, medOutro: 'Nenhum', medEspirometria: nao,
    resultadoMedico: 'SEM_RESTRICOES', dataProximoTeste: dia(20), dataProximaEspirometria: dia(-3), cidade: 'Timóteo', dataAvaliacao: dia(-9), medicoNome: 'Dr. Teste' };
  var conv = gas.outras['CEO - Convocados'].getSheetByName('Convocados');
  SIM_CONVOCAR = function (n) { conv.appendRow(['TST-' + n, 'CONVOCADO FICTÍCIO ' + n, '000000' + n, 'EMPRESA FICTÍCIA', 'ABC', n === 3 ? 'VISITANTE' : 'EMPREGADO', dia(n === 3 ? -1 : 0), '0' + (5 + n) + ':12', 'PORTARIA', new Date(), 'PENDENTE', '', '']); };
  [1, 2, 3].forEach(SIM_CONVOCAR);
  conv.appendRow(['TST-C', 'Empregado Fictício 8', 'TST-R3-8', 'EMPRESA', 'ABC', 'EMPREGADO', dia(0), '00:05', '', new Date(), 'PENDENTE', '', '']);
  for (var i = 0; i < 9; i++) {
    var emp = { nome: 'Empregado Fictício ' + (i + 1), registroAC: 'TST-AC-' + (i + 1), r3: 'TST-R3-' + (i + 1), dataNascimento: '01/01/1990', empresa: empresas[i % 3], contato: '' };
    var data = dia(-(i % 3) * 9), base = { empregado: emp, tecnicoId: t[i % 2], data: data };
    if (i % 3 === 0) ok(S.api_salvarExame('PD4503', Object.assign({ campos: Object.assign({ medDepois: i ? sim : nao }, ved, i ? {} : med) }, base, { data: dia(-9 + i) })));
    else {
      gas.falharPdf = i === 4;
      ok(S.api_salvarExame(i % 3 === 1 ? 'ETILOMETRO' : 'TOXICOLOGICO', Object.assign({ motivo: 'Rotina', hora: '09:0' + i, resultado: i === 5 ? 'Inapto' : 'Apto',
        campos: i % 3 === 1 ? { nEtilometro: '08857', valor: '0,000', nTeste: '9170', ocorrencias: '' } : { temperatura: '35,0', resultadoUrina: 'negativo', medicamento1: '', medicamento2: '', medicamento3: '', positivoPara: '', observacao: '' } }, base, { data: dia(i === 1 || i === 2 ? 0 : -i) })));
      gas.falharPdf = false;
    }
  }
}
/** Controles para testar pelo console: SIM.gas.falharPdf, SIM.queda = 'antes' | 'depois' (conexão cai). */
function instalar(S, gas, raiz) {
  var SIM = raiz.SIM = { gas: gas, convocar: SIM_CONVOCAR, S: S, queda: '', atraso: 150, chamadas: [] };
  function runner(s, f) { return new Proxy({}, { get: function (_, nome) {
    if (nome === 'withSuccessHandler') return function (h) { return runner(h, f); };
    if (nome === 'withFailureHandler') return function (h) { return runner(s, h); };
    return function () {
      var a = JSON.parse(JSON.stringify(Array.prototype.slice.call(arguments))), queda = SIM.queda;
      SIM.chamadas.push(nome);
      setTimeout(function () {
        if (queda === 'antes') { f && f(new Error('NetworkError')); return; }
        S.novaExecucao();
        var r = JSON.parse(JSON.stringify(S[nome].apply(null, a)));
        if (queda === 'depois') { f && f(new Error('NetworkError')); return; }
        s && s(r);
      }, SIM.atraso);
    };
  } }); }
  raiz.google = { script: { get run() { return runner(null, null); } } };
}
/** PDF mínimo e válido (uma página em branco com o texto dado). */
function pdfMinimo(texto) {
  var o = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>'];
  var c = 'BT /F1 18 Tf 60 760 Td (' + texto + ') Tj ET';
  o.push('<</Length ' + c.length + '>>stream\n' + c + '\nendstream', '<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>');
  var t = '%PDF-1.4\n', pos = [];
  o.forEach(function (x, i) { pos.push(t.length); t += (i + 1) + ' 0 obj' + x + 'endobj\n'; });
  var ini = t.length;
  t += 'xref\n0 6\n0000000000 65535 f \n' + pos.map(function (p) { return ('000000000' + p).slice(-10) + ' 00000 n \n'; }).join('') + 'trailer<</Size 6/Root 1 0 R>>\nstartxref\n' + ini + '\n%%EOF';
  return btoa(t);
}
const seguro = t => t.replace(/<\/script/gi, '<\\/script').replace(/<!--/g, '<\\!--');
const mock = '<script>' + seguro(fs.readFileSync(path.join(__dirname, 'gas_falso.js'), 'utf8')) + '</script>\n<script src="biblioteca.js"></script>\n<script>(function(){\n' +
  'var gas = criarGasFalso(); var s = gas.servicos;\n' + pdfMinimo + '\ngas.pdfBase64 = pdfMinimo("PDF SIMULADO");\n' +
  's.HtmlService.createHtmlOutputFromFile = function () { return { getContent: function () { return window.PDFLIB_B64; } }; };\n' +
  'var SERVIDOR = (function (' + ['SpreadsheetApp', 'DriveApp', 'LockService', 'CacheService', 'PropertiesService', 'Session', 'Logger', 'MimeType', 'HtmlService', 'Utilities'].join(', ') + ') {\n' + seguro(gs) +
  '\nreturn { novaExecucao: function () { acessosMemoria_ = null; }, ' + apis.map(a => a + ': ' + a).join(', ') + ' };\n})(' +
  ['SpreadsheetApp', 'DriveApp', 'LockService', 'CacheService', 'PropertiesService', 'Session', 'Logger', 'MimeType', 'HtmlService', 'Utilities'].map(n => 's.' + n).join(', ') + ');\n' +
  'var SIM_CONVOCAR;\n' + semear + '\n' + instalar + '\nsemear(SERVIDOR, gas); instalar(SERVIDOR, gas, window);\n' +
  'if (/papel=tecnico/.test(location.search)) gas.email = "tecnicos.teste@aperam.com";\n})();</script>';
fs.writeFileSync(path.join(SAIDA, 'biblioteca.js'), 'window.PDFLIB_B64=' + JSON.stringify(ler('assets/PdfLib')) + ';');

let index = avaliar(ler('ui/Index'), { app: { nome: 'CEO — Centro de Exames Ocupacionais', versao: VERSAO } });
index = index.replace('<head>', () => '<head><meta name="viewport" content="width=device-width, initial-scale=1">' + mock);
fs.writeFileSync(path.join(SAIDA, 'index.html'), index);

/* ---------- PDFs com dados fictícios ---------- */
const motivos = ['Admissional', 'Sorteio', 'Rotina', 'Spot/Parada', 'Atividades especiais', 'Veículos leves/Carretas'];
const comum = {
  nome: 'TESTE CEO EMPREGADO FICTÍCIO DA SILVA', dn: '01/01/1990', empresa: 'TESTE CEO Empresa Fictícia', registroAC: 'TST-00.272-6',
  contato: '0000-0000', examinador: 'TESTE CEO Técnico A', coren: 'COREN-MG TESTE-0001', data: '10/12/2026', hora: '09:50',
  rodape: 'Confidencial – Área de Saúde da Aperam', motivos: motivos.map(m => ({ rotulo: m, marca: m === 'Sorteio' ? 'X' : '' })),
  marcaApto: 'X', marcaInapto: ''
};
fs.writeFileSync(path.join(SAIDA, 'pdf_etilometro.html'), avaliar(ler('pdf/pdf_Etilometro'), { d: Object.assign({}, comum, {
  termo: 'Estou ciente, concordo e autorizo ser submetido na presente data aos procedimentos e medidas descritas no Programa de Conscientização do Uso de Álcool e Drogas, de acordo com a NTA 24-0065, manifestando livremente minha vontade em realizar o teste do etilômetro por meio da assinatura do presente termo.',
  nEtilometro: '08857', valor: '0,000', nTeste: '9170', ocorrencias: 'TESTE ocorrência fictícia com texto até o limite permitido de cento e dez caracteres xxxxx' }) }));
fs.writeFileSync(path.join(SAIDA, 'pdf_toxicologico.html'), avaliar(ler('pdf/pdf_Toxicologico'), { d: Object.assign({}, comum, {
  termo: 'Estou ciente, concordo e autorizo ser submetido na presente data aos procedimentos e medidas descritas no Programa de Conscientização do Uso de Álcool e Drogas, de acordo com a NTA 24-0065, manifestando livremente minha vontade em realizar o procedimento para coleta de urina para análise toxicológica por meio da assinatura do presente termo.',
  temperatura: '35,5', medicamentos: ['TESTE medicamento fictício 1', 'TESTE medicamento fictício 2', ''], marcaNegativo: 'X', marcaPositivo: '',
  positivoPara: '', observacao: 'TESTE observação fictícia' }) }));
console.log('Pré-visualização gerada em ' + SAIDA);
