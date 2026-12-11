/*
 * Testes locais da CEO (Node.js, sem acesso ao Google).
 * Executar:  node CEO/tests/local/run.js
 *
 * Cobre: sintaxe de todos os arquivos, validações, sanitização, nomes de
 * arquivos/pastas, regras dos módulos e a EQUIVALÊNCIA do adaptador do PD 4503
 * com o código original (legado/PD4503_original/Código.js).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const RAIZ = path.resolve(__dirname, '..', '..');
const LEGADO = path.resolve(RAIZ, '..', 'legado', 'PD4503_original');
let ok = 0, falhas = 0;
function teste(nome, fn) {
  try { fn(); ok++; console.log('  ✓ ' + nome); }
  catch (e) { falhas++; console.log('  ✗ ' + nome + '\n      ' + (e && e.message || e)); }
}
function igual(a, b, msg) {
  const ja = JSON.stringify(a), jb = JSON.stringify(b);
  if (ja !== jb) throw new Error((msg || 'diferente') + '\n      obtido:   ' + ja + '\n      esperado: ' + jb);
}
function verdade(v, msg) { if (!v) throw new Error(msg || 'esperado verdadeiro'); }

function listar(dir, ext) {
  let r = [];
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) { if (f !== 'tests' && f !== 'node_modules') r = r.concat(listar(p, ext)); }
    else if (p.endsWith(ext)) r.push(p);
  }
  return r;
}

/* ---------- Mocks mínimos do Apps Script ---------- */
const HOJE = new Date(2026, 11, 10, 15, 30);
function pad(n) { return ('0' + n).slice(-2); }
const Utilities = {
  formatDate(d, tz, f) {
    return f.replace('dd', pad(d.getDate())).replace('MM', pad(d.getMonth() + 1)).replace('yyyy', d.getFullYear())
      .replace('HH', pad(d.getHours())).replace('mm', pad(d.getMinutes()));
  },
  getUuid() { return require('crypto').randomUUID(); }
};
function criarContexto() {
  const RealDate = Date;
  function FakeDate(...a) { return a.length ? new RealDate(...a) : new RealDate(HOJE.getTime()); }
  FakeDate.UTC = RealDate.UTC; FakeDate.now = () => HOJE.getTime(); FakeDate.prototype = RealDate.prototype;
  const ctx = {
    console, Utilities, Date: FakeDate,
    PropertiesService: { getScriptProperties: () => ({ getProperty: () => null }) },
    Session: { getActiveUser: () => ({ getEmail: () => '' }), getEffectiveUser: () => ({ getEmail: () => '' }) }
  };
  vm.createContext(ctx);
  return ctx;
}

/* ---------- 1. Sintaxe ---------- */
console.log('\n1. Sintaxe');
const arquivosGs = listar(RAIZ, '.gs');
const ctx = criarContexto();
arquivosGs.forEach(f => teste('carrega ' + path.relative(RAIZ, f), () => {
  vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
}));
listar(RAIZ, '.html').forEach(f => {
  const html = fs.readFileSync(f, 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
  if (!scripts.length) return;
  teste('JS do navegador em ' + path.relative(RAIZ, f), () => {
    scripts.forEach(s => {
      if (/<\?/.test(s)) return; // scriptlet do servidor
      new vm.Script(s, { filename: f });
    });
  });
});
teste('appsscript.json é JSON válido e com acesso restrito ao domínio', () => {
  const m = JSON.parse(fs.readFileSync(path.join(RAIZ, 'appsscript.json'), 'utf8'));
  igual(m.webapp.access, 'DOMAIN');
  verdade(m.oauthScopes.indexOf('https://www.googleapis.com/auth/spreadsheets') !== -1);
});

/* ---------- 2. Validação ---------- */
console.log('\n2. Validação');
const g = ctx;
teste('analisarData_ aceita datas válidas e rejeita inválidas', () => {
  igual(g.analisarData_('10/12/2026'), { d: 10, m: 12, a: 2026 });
  igual(g.analisarData_('29/02/2024'), { d: 29, m: 2, a: 2024 });
  igual(g.analisarData_('29/02/2026'), null);
  igual(g.analisarData_('31/04/2026'), null);
  igual(g.analisarData_('2026-12-10'), null);
});
teste('Validador.data: formato DD/MM/AAAA e bloqueio de data futura', () => {
  const v = new g.Validador_();
  v.data('a', 'Data', '1/2/2026', { obrigatorio: true });
  igual(v.valores.a, '01/02/2026');
  v.data('b', 'Data', '11/12/2026', { naoFutura: true });
  igual(v.erros.length, 1);
  v.data('c', 'Data', '', { obrigatorio: true });
  igual(v.erros.length, 2);
});
teste('Validador.hora', () => {
  const v = new g.Validador_();
  igual(v.hora('h', 'Hora', '9:05'), '09:05');
  v.hora('x', 'Hora', '24:00'); v.hora('y', 'Hora', '12:60');
  igual(v.erros.length, 2);
});
teste('Validador.decimal: vírgula, casas e limites de formato', () => {
  const v = new g.Validador_();
  igual(v.decimal('t', 'T', '35,5', { casas: 1 }), 35.5);
  igual(v.valores.t, '35,5');
  igual(v.decimal('v', 'V', '0.123', { casas: 3 }), 0.123);
  v.decimal('w', 'W', '1,2345', { casas: 3 });
  v.decimal('z', 'Z', '-1', { casas: 1, min: 0 });
  v.decimal('d', 'D', '2,5', { casas: 0 });
  igual(v.erros.length, 3);
});
teste('Validador.texto: limite, quebras de linha e controle removidos', () => {
  const v = new g.Validador_();
  igual(v.texto('a', 'A', '  linha 1\nlinha\t2  '), 'linha 1 linha 2');
  v.texto('b', 'B', 'x'.repeat(121), { max: 120 });
  igual(v.erros.length, 1);
});
teste('Validador.opcao: somente listas fechadas', () => {
  const v = new g.Validador_();
  igual(v.opcao('m', 'Motivo', 'Rotina', ['Rotina', 'Sorteio']), 'Rotina');
  v.opcao('n', 'Motivo', 'Rotina<script>', ['Rotina']);
  igual(v.erros.length, 1);
});
teste('sanitizarCelula_ impede injeção de fórmula', () => {
  igual(g.sanitizarCelula_('=HYPERLINK("x")'), "'=HYPERLINK(\"x\")");
  igual(g.sanitizarCelula_('+5'), "'+5");
  igual(g.sanitizarCelula_('-5'), "'-5");
  igual(g.sanitizarCelula_('@soma'), "'@soma");
  igual(g.sanitizarCelula_('Normal'), 'Normal');
  igual(g.sanitizarCelula_(12), 12);
});
teste('normalizarBusca_ e normalizarCodigo_', () => {
  igual(g.normalizarBusca_('  JOÃO  da Silva '), 'joao da silva');
  igual(g.normalizarCodigo_('00.272-6'), '002726');
});
teste('validarEmpregado_ exige AC, R3, DN e empresa', () => {
  const v = g.validarEmpregado_({ nome: 'TESTE CEO Fulano' });
  const campos = v.erros.map(e => e.campo).sort();
  igual(campos, ['dataNascimento', 'empresa', 'r3', 'registroAC']);
});
teste('paginar_ limita tamanho e ajusta página', () => {
  const p = g.paginar_(Array.from({ length: 45 }, (_, i) => i), 9, 20);
  igual([p.pagina, p.paginas, p.total, p.itens.length], [3, 3, 45, 5]);
  igual(g.paginar_([1, 2], 1, 1000).tamanho, 100);
});

/* ---------- 3. Drive ---------- */
console.log('\n3. Nomes de arquivos e pastas');
teste('nomeArquivoPdf_ segue NOME - TIPO - DD-MM-AAAA - ID.pdf', () => {
  igual(g.nomeArquivoPdf_('Maria da Silva', 'TOXICOLOGICO', '10/12/2026', 'TOX-20261210-7F3A'),
    'MARIA DA SILVA - TOXICOLOGICO - 10-12-2026 - TOX-20261210-7F3A.pdf');
  igual(g.nomeArquivoPdf_('A/B:C*D?', 'ETILOMETRO', '01/01/2026', 'ETI-1'), 'A B C D - ETILOMETRO - 01-01-2026 - ETI-1.pdf');
});
teste('nomePastaMes_', () => { igual(g.nomePastaMes_(12), '12 - Dezembro'); igual(g.nomePastaMes_(3), '03 - Março'); });

/* ---------- 4. Módulos ---------- */
console.log('\n4. Módulos');
const base = { motivo: 'Sorteio', data: '10/12/2026', hora: '09:50', resultado: 'Apto' };
teste('registro de módulos: 3 módulos, IDs e abas distintos', () => {
  const ms = g.listarModulos_();
  igual(ms.map(m => m.id), ['PD4503', 'TOXICOLOGICO', 'ETILOMETRO']);
  igual(new Set(ms.map(m => m.abaDetalhes)).size, 3);
  igual(new Set(ms.map(m => m.pastaDrive)).size, 3);
  igual(ms.map(m => m.pastaDrive), ['Ensaios de Vedação', 'Toxicológico', 'Etilômetro']);
});
teste('Toxicológico: dados válidos passam', () => {
  const v = g.MODULO_TOXICOLOGICO_().validar(Object.assign({}, base, { campos: { temperatura: '35,5', resultadoUrina: 'negativo' } }));
  igual(v.erros, []);
  igual(v.valores.campos.positivoPara, '');
});
teste('Toxicológico: positivo exige "positivo, para"; negativo descarta', () => {
  const m = g.MODULO_TOXICOLOGICO_();
  const v1 = m.validar(Object.assign({}, base, { campos: { temperatura: '35', resultadoUrina: 'positivo' } }));
  igual(v1.erros.map(e => e.campo), ['positivoPara']);
  const v2 = m.validar(Object.assign({}, base, { campos: { temperatura: '35', resultadoUrina: 'negativo', positivoPara: 'X' } }));
  igual(v2.valores.campos.positivoPara, '');
});
teste('Toxicológico: limites de texto e campos obrigatórios', () => {
  const v = g.MODULO_TOXICOLOGICO_().validar({ campos: { medicamento1: 'x'.repeat(91), observacao: 'y'.repeat(111) } });
  const c = v.erros.map(e => e.campo).sort();
  igual(c, ['data', 'hora', 'medicamento1', 'motivo', 'observacao', 'resultado', 'resultadoUrina', 'temperatura']);
});
teste('Toxicológico: sem decisão automática de resultado', () => {
  const v = g.MODULO_TOXICOLOGICO_().validar(Object.assign({}, base, { resultado: 'Apto', campos: { temperatura: '10', resultadoUrina: 'positivo', positivoPara: 'TESTE' } }));
  igual(v.erros, []);
  igual(v.valores.resultado, 'Apto');
});
teste('Etilômetro: dados válidos e valor com 3 casas', () => {
  const v = g.MODULO_ETILOMETRO_().validar(Object.assign({}, base, { campos: { nEtilometro: '08857', valor: '0,000', nTeste: '9170' } }));
  igual(v.erros, []);
  igual(v.valores.campos.valor, '0,000');
});
teste('Etilômetro: rejeita valor negativo e com 4 casas', () => {
  const m = g.MODULO_ETILOMETRO_();
  igual(m.validar(Object.assign({}, base, { campos: { nEtilometro: '1', valor: '-0,1', nTeste: '1' } })).erros.map(e => e.campo), ['valor']);
  igual(m.validar(Object.assign({}, base, { campos: { nEtilometro: '1', valor: '0,1234', nTeste: '1' } })).erros.map(e => e.campo), ['valor']);
});
teste('Etilômetro: termo corrigido (sem o caractere excedente "o,")', () => {
  verdade(g.ETIL_TERMO.indexOf('NTA 24-0065, manifestando') !== -1);
  verdade(g.ETIL_TERMO.indexOf('0065 o,') === -1);
});
teste('Termos institucionais conferem com a transcrição oficial', () => {
  igual(g.TOX_TERMO, 'Estou ciente, concordo e autorizo ser submetido na presente data aos procedimentos e medidas descritas no Programa de Conscientização do Uso de Álcool e Drogas, de acordo com a NTA 24-0065, manifestando livremente minha vontade em realizar o procedimento para coleta de urina para análise toxicológica por meio da assinatura do presente termo.');
  igual(g.ETIL_TERMO, 'Estou ciente, concordo e autorizo ser submetido na presente data aos procedimentos e medidas descritas no Programa de Conscientização do Uso de Álcool e Drogas, de acordo com a NTA 24-0065, manifestando livremente minha vontade em realizar o teste do etilômetro por meio da assinatura do presente termo.');
});
teste('Detalhes ida e volta (planilha → regeração do PDF)', () => {
  const m = g.MODULO_ETILOMETRO_();
  const c = { nEtilometro: '08857', valor: '0,05', nTeste: '9170', ocorrencias: 'TESTE' };
  const linha = m.paraLinhaDetalhes('ETI-1', c);
  igual(linha.Valor_mgl, 0.05);
  igual(m.deLinhaDetalhes(linha), c);
  const t = g.MODULO_TOXICOLOGICO_();
  const ct = { temperatura: '35,5', medicamento1: 'A', medicamento2: '', medicamento3: '', resultadoUrina: 'negativo', positivoPara: '', observacao: '' };
  igual(t.deLinhaDetalhes(t.paraLinhaDetalhes('TOX-1', ct)), ct);
});
teste('Dados do PDF: assinatura em branco e marcação de opções', () => {
  const exame = {
    id: 'TOX-1', data: '10/12/2026', hora: '09:50', motivo: 'Sorteio', resultado: 'Inapto',
    empregado: { nome: 'TESTE CEO', dataNascimento: '01/01/1990', empresa: 'TESTE', registroAC: '1', r3: '2', contato: '' },
    tecnico: { nome: 'TESTE TÉCNICO', coren: '123' },
    campos: { temperatura: '35', medicamento1: '', medicamento2: '', medicamento3: '', resultadoUrina: 'negativo', positivoPara: '', observacao: '' }
  };
  const d = g.MODULO_TOXICOLOGICO_().dadosDoPdf(exame);
  igual(d.motivos.filter(o => o.marca === 'X').map(o => o.rotulo), ['Sorteio']);
  igual([d.marcaApto, d.marcaInapto, d.marcaNegativo, d.marcaPositivo], ['', 'X', 'X', '']);
  verdade(!('assinatura' in d), 'não deve haver campo de assinatura preenchido');
  igual(d.rodape, 'Confidencial – Área de Saúde da Aperam');
});

/* ---------- 5. PD 4503: equivalência com o original ---------- */
console.log('\n5. PD 4503 — adaptador x código original');
const original = criarContexto();
original.HtmlService = {}; original.LockService = {}; original.SpreadsheetApp = {}; original.DriveApp = {};
vm.runInContext(fs.readFileSync(path.join(LEGADO, 'Código.js'), 'utf8') + '\n;this.__norm = normalizeRecord_; this.__view = buildPdfView_; this.__fields = PD4503_FIELDS;', original);

teste('lista de campos idêntica à do original', () => { igual(g.PD4503_CAMPOS, Array.from(original.__fields)); });
teste('template e logo copiados byte a byte', () => {
  const a = fs.readFileSync(path.join(RAIZ, 'pdf', 'PdfTemplate.html'));
  const b = fs.readFileSync(path.join(LEGADO, 'PdfTemplate.html'));
  verdade(Buffer.compare(a, b) === 0, 'PdfTemplate.html difere do original');
  verdade(Buffer.compare(fs.readFileSync(path.join(RAIZ, 'assets', 'AperamLogo.html')), fs.readFileSync(path.join(LEGADO, 'AperamLogo.html'))) === 0, 'AperamLogo.html difere');
});

function formularioOriginalCompleto() {
  return {
    nome: 'TESTE CEO Fulano', r3: '9990001', dataEnsaio: '2026-12-10', ramal: '1234', setor: 'TESTE', funcao: 'TESTE',
    tipoSensitivo: 'OUTRO', tipoSensitivoOutro: 'Agente teste', respValvula: 'VALVULADO', respModelo: 'MOD-1', respCA: '123',
    respTipo: 'MEIA_FACE', respPff: 'PFF2', respTamanho: 'M', filtro1Modelo: 'F1', filtro1CA: '11', filtro1Data: '2026-12-01',
    filtro2Modelo: '', filtro2CA: '', filtro2Data: '', bombeadas: '20', correcaoVisao: 'NA', pressaoPositiva: 'SATISFATORIO',
    pressaoNegativa: 'DEFICIENTE', resultadoVedacao: 'SATISFATORIO', exercicio1: 'SIM', exercicio2: 'NAO', exercicio3: 'SIM',
    exercicio4: 'SIM', exercicio5: '', exercicio6: 'SIM', exercicio7: 'SIM', comentarios: 'Comentário de teste',
    agentesRisco: 'Poeira (teste)', horasDia: '8', diasSemana: '5', esforcoFisico: 'NAO', aceitacao: 'APROVADO',
    operadorNome: 'TESTE TÉCNICO', operadorMatricula: 'M-1', assinaturaEmpregado: '', adaptacaoResultado: 'APROVADO',
    adaptacaoData: '2026-12-09', adaptacaoAssinatura: 'X', medDeformidades: 'NAO', medDoencasPulmonares: 'NAO',
    medDoencasCardiovasculares: 'SIM', medDoencasNeurologicas: 'NAO', medAlteracoesPsiquiatricas: 'NAO', medOutro: '',
    medEspirometria: 'SIM', medEspirometriaData: '2026-11-30', medEspirometriaResultado: 'NORMAL', medEspirometriaDescricao: 'Teste',
    resultadoMedico: 'RESTRICAO_ESFORCO', tipoRestricao: '', dataProximoTeste: '2027-12-10', dataProximaEspirometria: '',
    cidade: '', dataAvaliacao: '', medicoNome: 'Dr. Teste'
  };
}
/** Converte o formulário do original para o payload da CEO (datas DD/MM/AAAA). */
function payloadCeo(o) {
  const br = iso => iso ? iso.split('-').reverse().join('/') : '';
  const campos = {};
  g.PD4503_CAMPOS.forEach(k => { if (['nome', 'r3', 'dataEnsaio', 'operadorNome'].indexOf(k) === -1) campos[k] = o[k]; });
  g.PD4503_DATAS.forEach(k => { campos[k] = br(o[k]); });
  return { data: br(o.dataEnsaio), campos };
}
teste('validação aceita o formulário completo', () => {
  const v = g.MODULO_PD4503_().validar(payloadCeo(formularioOriginalCompleto()));
  igual(v.erros, []);
  igual(v.valores.resultado, 'Satisfatório');
});
teste('validação replica as regras do original', () => {
  const o = formularioOriginalCompleto(); o.tipoSensitivoOutro = '';
  igual(g.MODULO_PD4503_().validar(payloadCeo(o)).erros.map(e => e.campo), ['tipoSensitivoOutro']);
  const p = payloadCeo(formularioOriginalCompleto()); p.campos.resultadoVedacao = '';
  igual(g.MODULO_PD4503_().validar(p).erros.map(e => e.campo), ['resultadoVedacao']);
});
teste('objeto `record` do adaptador = objeto do original (mesmos dados)', () => {
  const o = formularioOriginalCompleto();
  const esperado = JSON.parse(JSON.stringify(original.__view(original.__norm(o))));
  const m = g.MODULO_PD4503_();
  const v = m.validar(payloadCeo(o));
  // ida e volta pela planilha (como na regeração do PDF)
  const campos = m.deLinhaDetalhes(m.paraLinhaDetalhes('VED-1', v.valores.campos));
  const exame = { data: '10/12/2026', empregado: { nome: o.nome, r3: o.r3 }, tecnico: { nome: o.operadorNome }, campos };
  const obtido = JSON.parse(JSON.stringify(m.dadosDoPdf(exame)));
  igual(obtido, esperado, 'record divergente');
});
teste('padrões do original preservados (assinatura = nome, cidade, data da avaliação)', () => {
  const o = formularioOriginalCompleto();
  const m = g.MODULO_PD4503_();
  const v = m.validar(payloadCeo(o));
  const r = m.dadosDoPdf({ data: '10/12/2026', empregado: { nome: o.nome, r3: o.r3 }, tecnico: { nome: 'T' }, campos: v.valores.campos });
  igual([r.assinaturaEmpregado, r.cidade, r.dataAvaliacao, r.dataAvaliacaoPt], [o.nome, 'Timóteo', '2026-12-10', '10/12/2026']);
});

console.log('\nResultado: ' + ok + ' passaram, ' + falhas + ' falharam.\n');
process.exit(falhas ? 1 : 0);
