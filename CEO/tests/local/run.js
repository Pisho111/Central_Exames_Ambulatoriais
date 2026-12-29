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
    CacheService: { getScriptCache: () => ({ get: () => null, getAll: () => ({}), put() {}, putAll() {}, remove() {} }) },
    Session: { getActiveUser: () => ({ getEmail: () => ctx.__email || '' }), getEffectiveUser: () => ({ getEmail: () => 'dona.conta@aperam.com' }) }
  };
  vm.createContext(ctx);
  return ctx;
}

/* ---------- 1. Sintaxe ---------- */
console.log('\n1. Sintaxe');
// As contas reais ficam fora dos testes: entram as fictícias no lugar.
const arquivosGs = listar(RAIZ, '.gs').filter(f => path.basename(f) !== 'ContasLocais.gs').concat(path.join(__dirname, 'contas_teste.js'));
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

/* ---------- 2b. Papéis por e-mail e sigilo do volume por examinador ---------- */
console.log('\n2b. Papéis e sigilo');
function como(email, fn) { ctx.__email = email; try { return fn(); } finally { ctx.__email = ''; } }
const ADMINS = ['dona.conta@aperam.com', 'bruno.admin@aperam.com', 'CARLA.ADMIN@aperam.com'];
const TECNICOS = ['recepcao.teste@aperam.com', 'tecnicos.teste@aperam.com'];
teste('as contas de ADMIN_EMAILS são administradoras e têm acesso', () => {
  ADMINS.forEach(e => igual(como(e, () => [g.ehAdmin_(), g.acessoPermitido_()]), [true, true], e));
});
teste('contas de técnicos têm acesso, mas não são administradoras', () => {
  TECNICOS.forEach(e => igual(como(e, () => [g.ehAdmin_(), g.acessoPermitido_()]), [false, true], e));
});
teste('outros e-mails e conta não informada não entram', () => {
  ['alguem@aperam.com', ''].forEach(e => igual(como(e, () => [g.ehAdmin_(), g.acessoPermitido_()]), [false, false], e));
});
const LINHAS = [
  { ID_Exame: 'TOX-1', Tipo: 'TOXICOLOGICO', Data_Exame: '10/12/2026', Hora_Exame: '09:00', Empregado_ID: 'EMP000001', Tecnico_ID: 'TEC001', Tecnico_Nome: 'A', Resultado: 'Apto', PDF_ID: 'p1', PDF_Link: 'u1', PDF_Nome: 'n1', Teste: '' },
  { ID_Exame: 'ETI-1', Tipo: 'ETILOMETRO', Data_Exame: '09/12/2026', Hora_Exame: '09:00', Empregado_ID: 'EMP000001', Tecnico_ID: 'TEC002', Tecnico_Nome: 'B', Resultado: 'Apto', Teste: '' }
];
function comLinhas(fn) { const o = ctx.lerTodos_; ctx.lerTodos_ = () => LINHAS; try { return fn(); } finally { ctx.lerTodos_ = o; } }
teste('dashboard: volume por examinador só vai para administradores', () => {
  comLinhas(() => {
    igual(como(ADMINS[1], () => g.dashboard_({}).examinadores.length), 2);
    TECNICOS.forEach(e => igual(como(e, () => JSON.stringify(g.dashboard_({})).indexOf('xaminador')), -1, e));
  });
});
teste('histórico: filtro por examinador é ignorado para técnicos', () => {
  comLinhas(() => {
    igual(como(ADMINS[0], () => g.consultarHistorico_({ tecnicoId: 'TEC001' }, 1, 20).total), 1);
    igual(como(TECNICOS[0], () => g.consultarHistorico_({ tecnicoId: 'TEC001' }, 1, 20).total), 2);
  });
});
teste('exame complementar: reconhece só o do mesmo empregado, na mesma data', () => {
  comLinhas(() => {
    const etil = g.MODULO_ETILOMETRO_(), tox = g.MODULO_TOXICOLOGICO_(), ved = g.MODULO_PD4503_();
    const ex = (id, data, t) => ({ empregado: { id }, data, teste: !!t });
    igual(g.exameParDoDia_(etil, ex('EMP000001', '10/12/2026')), { id: 'TOX-1', tipo: 'TOXICOLOGICO', tipoNome: 'Toxicológico', pdf: { id: 'p1', url: 'u1', nome: 'n1' } });
    igual(g.exameParDoDia_(tox, ex('EMP000001', '10/12/2026')), null, 'data diferente');
    igual(g.exameParDoDia_(etil, ex('EMP000002', '10/12/2026')), null, 'outro empregado');
    igual(g.exameParDoDia_(etil, ex('EMP000001', '10/12/2026', true)), null, 'teste não se mistura com real');
    igual(g.exameParDoDia_(ved, ex('EMP000001', '10/12/2026')), null, 'vedação não tem par');
  });
});
teste('cadastro do empregado só é regravado quando muda', () => {
  const a = { ID: 'EMP1', Nome: 'X', Registro_AC: '1', R3: '2', Data_Nascimento: '01/01/1990', Empresa: 'E', Contato: '' };
  const n = { nome: 'X', registroAC: '1', r3: '2', dataNascimento: '01/01/1990', empresa: 'E', contato: '' };
  igual(g.empregadoMudou_(a, n), false);
  igual(g.empregadoMudou_(a, Object.assign({}, n, { empresa: 'F' })), true);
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
/** Todos os campos obrigatórios preenchidos (filtro 2 não usado = N/A). */
function formularioPreenchido() {
  return Object.assign(formularioOriginalCompleto(), {
    filtro2Modelo: 'N/A', filtro2CA: 'N/A', respPff: '', exercicio5: 'SIM', medOutro: 'Nenhum',
    tipoRestricao: 'Teste', dataProximaEspirometria: '2027-11-30', cidade: 'Timóteo', dataAvaliacao: '2026-12-10'
  });
}
function errosPD(alteracoes) {
  return g.MODULO_PD4503_().validar(payloadCeo(Object.assign(formularioPreenchido(), alteracoes))).erros.map(e => e.campo).sort();
}
teste('PD 4503: cada campo obrigatório vazio é recusado', () => {
  igual(errosPD({}), []);
  g.PD4503_OBRIGATORIOS.forEach(k => verdade(errosPD({ [k]: '' }).indexOf(k) !== -1, k + ' vazio foi aceito'));
  verdade(g.MODULO_PD4503_().validar({}).erros.length >= g.PD4503_OBRIGATORIOS.length + 1);
});
teste('PD 4503: campos condicionais', () => {
  igual(errosPD({ filtro1Modelo: '', filtro1CA: '', filtro1Data: '' }), ['filtro1CA', 'filtro1Data', 'filtro1Modelo']);
  igual(errosPD({ respTipo: 'SEM_MANUTENCAO', respPff: 'PFF2', filtro1Modelo: '', filtro1CA: '', filtro1Data: '', filtro2Modelo: '', filtro2CA: '' }), []);
  igual(errosPD({ respTipo: 'SEM_MANUTENCAO' }), ['respPff']);
  igual(errosPD({ medEspirometria: 'NAO', medEspirometriaData: '', medEspirometriaResultado: '', medEspirometriaDescricao: '' }), []);
  igual(errosPD({ medEspirometriaData: '' }), ['medEspirometriaData']);
  igual(errosPD({ tipoRestricao: '' }), ['tipoRestricao']);
  igual(errosPD({ resultadoMedico: 'SEM_RESTRICOES', tipoRestricao: '' }), []);
  igual(errosPD({ adaptacaoResultado: '', adaptacaoData: '', adaptacaoAssinatura: '' }), []);
  igual(errosPD({ adaptacaoAssinatura: '' }), ['adaptacaoAssinatura']);
});
teste('PD 4503: tela e servidor exigem os mesmos campos', () => {
  const js = [...fs.readFileSync(path.join(RAIZ, 'ui', 'form_PD4503.html'), 'utf8').matchAll(/<script>([\s\S]*?)<\/script>/g)][0][1];
  const nav = { Formularios: {} }; vm.createContext(nav); vm.runInContext(js, nav);
  [{}, { tipoSensitivo: 'OUTRO' }, { respTipo: 'SEM_MANUTENCAO' }, { respTipo: 'MEIA_FACE' }, { respTipo: 'MEIA_FACE', respPff: 'PFF1' },
    { filtro1Modelo: 'n/a', filtro2Modelo: 'NA' }, { medEspirometria: 'SIM' }, { medEspirometria: 'NAO' }, { resultadoMedico: 'RESTRICOES' },
    { resultadoMedico: 'SEM_RESTRICOES' }, { adaptacaoData: '10/12/2026' }]
    .forEach(c => igual(nav.Formularios.PD4503.obrigatorios(c), g.pd4503Obrigatorios_(c), JSON.stringify(c)));
});
teste('validação aceita o formulário completo', () => {
  const v = g.MODULO_PD4503_().validar(payloadCeo(formularioPreenchido()));
  igual(v.erros, []);
  igual(v.valores.resultado, 'Satisfatório');
});
teste('validação replica as regras do original', () => {
  const o = formularioPreenchido(); o.tipoSensitivoOutro = '';
  igual(g.MODULO_PD4503_().validar(payloadCeo(o)).erros.map(e => e.campo), ['tipoSensitivoOutro']);
  const p = payloadCeo(formularioPreenchido()); p.campos.resultadoVedacao = '';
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

/* ---------- 6. Servidor completo com Google simulado ---------- */
console.log('\n6. Servidor completo (planilha e Drive simulados)');
const criarGasFalso = require('./gas_falso.js');
const HORA = 3600000;
/** App novo, com planilha vazia já configurada, um técnico e relógio controlável. */
function novoApp() {
  let t = new Date(2026, 11, 10, 15, 30).getTime();
  const RealDate = Date;
  function D(...a) { return a.length ? new RealDate(...a) : new RealDate(t); }
  D.UTC = RealDate.UTC; D.now = () => t; D.prototype = RealDate.prototype;
  const gas = criarGasFalso();
  // Erros previstos (PDF simulado como indisponível) não poluem a saída.
  const c = Object.assign({ console: Object.assign({}, console, { error(m) { if (process.env.DETALHE) console.log(m); } }), Date: D }, gas.servicos);
  vm.createContext(c);
  arquivosGs.forEach(f => vm.runInContext(fs.readFileSync(f, 'utf8'), c, { filename: f }));
  const app = {
    gas, c, passar: ms => { t += ms; },
    /** Chama a API como o navegador faria (a resposta precisa ser serializável). */
    api(nome, ...args) {
      c.acessosMemoria_ = null; c.planilhaCache_ = null; c.planilhaConvocadosCache_ = null; // cada chamada é uma execução nova
      const r = c[nome](...JSON.parse(JSON.stringify(args)));
      if (JSON.stringify(r).length && /\[object Date\]/.test(JSON.stringify(r, (k, v) => v))) throw new Error('Date na resposta');
      return JSON.parse(JSON.stringify(r));
    },
    ok(nome, ...args) { const r = app.api(nome, ...args); if (!r.ok) throw new Error(nome + ': ' + JSON.stringify(r)); return r.dados; },
    erro(nome, ...args) { const r = app.api(nome, ...args); if (r.ok) throw new Error(nome + ' deveria falhar'); return r; },
    como(email) { gas.email = email; return app; }
  };
  app.ok('api_inicializar');
  app.tec = app.ok('api_salvarTecnico', { nome: 'TESTE Técnico A', coren: '111' }).id;
  app.tec2 = app.ok('api_salvarTecnico', { nome: 'TESTE Técnico B', coren: '222' }).id;
  return app;
}
const EMP = n => ({ nome: 'Pessoa ' + n, registroAC: 'AC' + n, r3: 'R' + n, dataNascimento: '01/01/1990', empresa: 'Aperam S.A.', contato: '' });
const ETI = (app, n, x) => Object.assign({ empregado: EMP(n), tecnicoId: app.tec, motivo: 'Rotina', data: '10/12/2026', hora: '09:00', resultado: 'Apto',
  campos: { nEtilometro: '08857', valor: '0,000', nTeste: '1', ocorrencias: '' }, chave: 'chave-de-teste-' + n + '-0000' }, x);
const CONTA = 'recepcao.teste@aperam.com';

teste('repetir o mesmo envio não duplica o exame nem o empregado', () => {
  const a = novoApp();
  const x = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1)), y = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1));
  igual(y.id, x.id); igual(y.pdf.id, x.pdf.id);
  igual([a.gas.linhas('Registros').length, a.gas.linhas('ETIL_Dados').length, a.gas.linhas('Empregados').length], [1, 1, 1]);
  igual(a.ok('api_verificarEnvio', ETI(a, 1).chave).id, x.id);
  igual(a.ok('api_verificarEnvio', 'chave-que-nunca-chegou'), null);
  igual(a.ok('api_verificarEnvio', ''), null);
});
teste('PDF gerado de novo mantém 0,000 e 35,0', () => {
  const a = novoApp(); a.gas.falharPdf = true;
  const e = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1)); igual(e.status, 'PDF_PENDENTE');
  const t = a.ok('api_salvarExame', 'TOXICOLOGICO', ETI(a, 2, { campos: { temperatura: '35,0', resultadoUrina: 'negativo' } }));
  a.gas.falharPdf = false;
  a.ok('api_regerarPdf', e.id); igual([a.gas.ultimoPdf.dados.valor, a.gas.ultimoPdf.dados.nEtilometro], ['0,000', '08857']);
  a.ok('api_regerarPdf', t.id); igual(a.gas.ultimoPdf.dados.temperatura, '35,0');
  igual(a.c.numeroDigitado_('', 0, 3), '0,000'); // exame antigo, sem o texto guardado
  a.ok('api_regerarPdf', e.id); igual(Object.keys(a.gas.arquivos).length, 2, 'não gera outro arquivo se já existe');
});
teste('corrigir: troca os dados, guarda a versão anterior, o motivo e o autor', () => {
  const a = novoApp();
  const x = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1));
  a.como(CONTA);
  const p = ETI(a, 1, { resultado: 'Inapto', tecnicoId: a.tec2, chave: 'chave-da-correcao-1', campos: { nEtilometro: '1', valor: '0,250', nTeste: '7', ocorrencias: '' } });
  p.empregado = Object.assign({ id: x.empregado.id }, p.empregado);
  igual(a.erro('api_corrigirExame', x.id, p, '', a.tec2).erros[0].campo, 'motivoAlteracao');
  verdade(/Identifique-se/.test(a.erro('api_corrigirExame', x.id, p, 'Valor digitado errado', '').erro));
  const y = a.ok('api_corrigirExame', x.id, p, 'Valor digitado errado', a.tec2);
  igual([y.id, y.status], [x.id, 'CONCLUIDO']); verdade(y.pdf.id !== x.pdf.id && / - REV 1\.pdf$/.test(y.pdf.nome), y.pdf.nome);
  const r = a.gas.linhas('Registros')[0];
  igual([r.Resultado, r.Tecnico_ID, r.Alterado_Por, r.Motivo_Alteracao, r.Revisao], ['Inapto', a.tec, 'TESTE Técnico B (' + a.tec2 + ')', 'Valor digitado errado', 1]);
  igual(a.gas.linhas('ETIL_Dados')[0].Valor_Texto, '0,250');
  const h = a.gas.linhas('Alteracoes')[0], ant = JSON.parse(h.Dados_Anteriores);
  igual([h.Acao, h.PDF_Anterior_ID, h.Usuario, ant.registro.Resultado, ant.detalhes.Valor_Texto], ['CORRIGIR', x.pdf.id, CONTA, 'Apto', '0,000']);
  verdade(/^SUBSTITUIDO - /.test(a.gas.arquivos[x.pdf.id].nome));
  // repetir o envio da correção não corrige duas vezes
  igual(a.ok('api_corrigirExame', x.id, p, 'Valor digitado errado', a.tec2).pdf.id, y.pdf.id);
  igual(a.gas.linhas('Alteracoes').length, 1);
  igual(a.gas.linhas('Empregados').length, 1);
});
teste('corrigir: administrador pode trocar o examinador; hora do ensaio de vedação é mantida', () => {
  const a = novoApp();
  const x = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1));
  a.ok('api_corrigirExame', x.id, ETI(a, 1, { empregado: Object.assign({ id: x.empregado.id }, EMP(1)), tecnicoId: a.tec2, chave: 'chave-da-correcao-2' }), 'Examinador errado', '');
  igual([a.gas.linhas('Registros')[0].Tecnico_Nome, a.gas.linhas('Registros')[0].Alterado_Por], ['TESTE Técnico B', 'Dona (administrador)']);
  const v = a.ok('api_salvarExame', 'PD4503', VED(a, 3));
  a.passar(2 * HORA);
  const p = VED(a, 3, { chave: 'chave-da-correcao-3' }); p.empregado.id = v.empregado.id; p.campos.setor = 'Outro';
  a.ok('api_corrigirExame', v.id, p, 'Setor errado', '');
  const r = a.gas.linhas('Registros').filter(l => l.ID_Exame === v.id)[0];
  igual([r.Hora_Exame, a.gas.linhas('PD4503_Dados')[0].setor], ['15:30', 'Outro']);
});
teste('prazo de 24 horas vale para corrigir e cancelar, também para administrador', () => {
  const a = novoApp();
  const x = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1));
  a.passar(24 * HORA); igual(a.ok('api_obterExame', x.id).alteravel, true);
  a.passar(1000); igual(a.ok('api_consultarHistorico', {}, 1, 20).itens[0].alteravel, false);
  verdade(/prazo/.test(a.erro('api_cancelarExame', x.id, 'Pessoa errada', '').erro));
  verdade(/prazo/.test(a.erro('api_corrigirExame', x.id, ETI(a, 1, { chave: 'chave-fora-do-prazo' }), 'Pessoa errada', '').erro));
});
teste('cancelar: sai das contagens e do par do dia, mas continua no histórico', () => {
  const a = novoApp();
  const t = a.ok('api_salvarExame', 'TOXICOLOGICO', ETI(a, 1, { campos: { temperatura: '35', resultadoUrina: 'negativo' } }));
  a.como(CONTA); a.ok('api_cancelarExame', t.id, 'Empregado errado', a.tec); a.como('dona.conta@aperam.com');
  verdade(/^CANCELADO - /.test(a.gas.arquivos[t.pdf.id].nome));
  const h = a.ok('api_consultarHistorico', {}, 1, 20).itens[0];
  igual([h.cancelado, h.alteravel, h.alteracao.motivo], [true, false, 'Empregado errado']);
  igual(a.ok('api_dashboard', {}).totalPeriodo, 0);
  const e = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 9, { empregado: Object.assign({ id: t.empregado.id }, EMP(1)) }));
  igual(e.par, null);
  verdade(/cancelado/.test(a.erro('api_cancelarExame', t.id, 'De novo não', '').erro));
  verdade(/cancelado/.test(a.erro('api_regerarPdf', t.id).erro));
});
teste('PDF que termina depois de uma correção não substitui o correto', () => {
  const a = novoApp();
  const x = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1));
  const m = a.c.MODULO_ETILOMETRO_(), velho = a.c.exameDeRegistro_(a.c.buscarPorChave_('Registros', 'ID_Exame', x.id), ETI(a, 1).campos);
  const y = a.ok('api_corrigirExame', x.id, ETI(a, 1, { empregado: Object.assign({ id: x.empregado.id }, EMP(1)), chave: 'chave-da-correcao-4' }), 'Teste de corrida', '');
  igual(a.c.gerarEArmazenarPdf_(m, velho).id, y.pdf.id);
  igual(a.gas.linhas('Registros')[0].PDF_ID, y.pdf.id);
});

/** Ensaio de vedação completo (campos do formulário preenchido da seção 5). */
function VED(a, n, x, campos) {
  return Object.assign({ empregado: EMP(n), tecnicoId: a.tec, data: '10/12/2026', campos: Object.assign(payloadCeo(formularioPreenchido()).campos, campos), chave: 'chave-de-vedacao-' + n }, x);
}
const SEM_ADAPT = { adaptacaoResultado: '', adaptacaoData: '', adaptacaoAssinatura: '' };
teste('pendências: parte médica e adaptação entram, são completadas e geram novo PDF', () => {
  const a = novoApp();
  const v = a.ok('api_salvarExame', 'PD4503', VED(a, 1, {}, Object.assign({ medDepois: 'SIM' }, SEM_ADAPT)));
  igual(a.gas.linhas('PD4503_Dados')[0].medicoNome, '');
  let p = a.ok('api_pendencias');
  igual([p.adaptacao.length, p.adaptacao[0].prevista, p.adaptacao[0].dias, p.medica.length, p.vencer.length], [1, '17/12/2026', 7, 1, 0]);
  const med = {}; g.PD4503_MEDICOS.forEach(k => { med[k] = payloadCeo(formularioPreenchido()).campos[k]; });
  a.como(CONTA);
  const er = a.erro('api_completarExame', v.id, 'medica', { resultadoMedico: 'SEM_RESTRICOES' }, a.tec, 'chave-parte-medica-0');
  verdade(er.erros.some(e => e.campo === 'medicoNome') && er.erros.every(e => g.PD4503_MEDICOS.indexOf(e.campo) !== -1));
  a.passar(30 * 24 * HORA); // sem prazo
  const m = a.ok('api_completarExame', v.id, 'medica', med, a.tec, 'chave-parte-medica-1');
  igual(m.status, 'CONCLUIDO'); igual(a.gas.ultimoPdf.dados.medicoNome, 'Dr. Teste');
  igual(a.ok('api_completarExame', v.id, 'medica', med, a.tec, 'chave-parte-medica-1').pdf.id, m.pdf.id, 'reenvio');
  verdade(/já foi preenchida/.test(a.erro('api_completarExame', v.id, 'medica', med, a.tec, 'chave-parte-medica-2').erro));
  igual(a.erro('api_completarExame', v.id, 'adaptacao', { adaptacaoResultado: 'APROVADO' }, a.tec, 'chave-adaptacao-000').erros.map(e => e.campo).sort(), ['adaptacaoAssinatura', 'adaptacaoData']);
  a.ok('api_completarExame', v.id, 'adaptacao', { adaptacaoResultado: 'APROVADO', adaptacaoData: '17/12/2026', adaptacaoAssinatura: 'X' }, a.tec, 'chave-adaptacao-001');
  p = a.ok('api_pendencias'); igual([p.adaptacao.length, p.medica.length], [0, 0]);
  igual(a.gas.linhas('Registros')[0].Revisao, 2);
});
teste('a vencer: só o ensaio mais recente de cada empregado conta', () => {
  const a = novoApp();
  const v = a.ok('api_salvarExame', 'PD4503', VED(a, 1, { data: '01/12/2026' }, { dataProximoTeste: '20/12/2026', dataProximaEspirometria: '01/12/2026' }));
  igual(a.ok('api_pendencias').vencer.map(x => [x.exame, x.dias]), [['Espirometria', -9], ['Ensaio de vedação', 10]]);
  const n = VED(a, 1, { chave: 'chave-de-vedacao-nova' }, { dataProximoTeste: '10/12/2027', dataProximaEspirometria: '10/12/2027' }); n.empregado.id = v.empregado.id;
  a.ok('api_salvarExame', 'PD4503', n);
  igual(a.ok('api_pendencias').vencer, []);
  a.ok('api_salvarExame', 'PD4503', VED(a, 2, {}, Object.assign({ resultadoVedacao: 'DEFICIENTE' }, SEM_ADAPT)));
  igual(a.ok('api_pendencias').adaptacao, [], 'vedação deficiente não gera adaptação');
});
teste('empresas: variações de escrita viram uma só; unificar e renomear', () => {
  const a = novoApp();
  const emp = (n, e) => a.ok('api_salvarEmpregado', Object.assign(EMP(n), { empresa: e }));
  emp(1, 'Aperam S.A.'); igual(emp(2, 'APERAM SA').empresa, 'Aperam S.A.'); emp(3, 'Aperam Inox'); emp(4, 'Outra');
  const id = n => a.ok('api_listarEmpresas', '').filter(e => e.nome === n)[0].id;
  igual(a.ok('api_listarEmpresas', '').map(e => [e.nome, e.empregados]), [['Aperam Inox', 1], ['Aperam S.A.', 2], ['Outra', 1]]);
  a.ok('api_unificarEmpresas', id('Aperam S.A.'), [id('Aperam Inox')]);
  igual(a.ok('api_listarEmpresas', '').map(e => [e.nome, e.empregados, e.sinonimos]), [['Aperam S.A.', 3, ['Aperam Inox']], ['Outra', 1, []]]);
  igual(emp(5, 'aperam inox').empresa, 'Aperam S.A.', 'nome antigo leva à empresa certa');
  a.ok('api_salvarEmpresa', { id: id('Aperam S.A.'), nome: 'Aperam South America' });
  igual(emp(6, 'Aperam S.A.').empresa, 'Aperam South America');
  igual(a.gas.linhas('Empregados').filter(e => e.Empresa === 'Aperam South America').length, 5);
  verdade(/já existe/.test(a.erro('api_salvarEmpresa', { nome: 'OUTRA' }).erro));
  a.como(CONTA); a.erro('api_unificarEmpresas', 'EPR0001', ['EPR0002']); a.erro('api_salvarEmpresa', { nome: 'Nova' });
});
teste('importação: confere antes, grava só ao confirmar e aponta os erros', () => {
  const a = novoApp();
  a.ok('api_salvarEmpregado', Object.assign(EMP(1), { contato: '99' }));
  const lista = [EMP(2), EMP(3), Object.assign(EMP(1), { nome: 'Pessoa 1 Silva' }), Object.assign(EMP(4), { dataNascimento: 'x' }), Object.assign(EMP(5), { r3: 'R2' }), Object.assign(EMP(6), { empresa: 'Nova Ltda' })];
  const c = a.ok('api_importarEmpregados', lista, {});
  igual([c.novos, c.existentes, c.totalErros, c.empresasNovas, c.gravado], [3, 1, 2, ['Nova Ltda'], false]);
  igual(c.erros.map(e => e.linha), [4, 5]);
  igual([a.gas.linhas('Empregados').length, a.gas.linhas('Empresas').length], [1, 1], 'conferência não grava');
  const r = a.ok('api_importarEmpregados', lista, { confirmar: true, atualizar: true });
  igual([r.novos, r.atualizados, r.gravado], [3, 1, true]);
  const e = a.gas.linhas('Empregados');
  igual(e.map(x => [x.ID, x.Nome]), [['EMP000001', 'Pessoa 1 Silva'], ['EMP000002', 'Pessoa 2'], ['EMP000003', 'Pessoa 3'], ['EMP000004', 'Pessoa 6']]);
  igual(e[0].Contato, '99', 'contato vazio não apaga');
  a.como(CONTA); a.erro('api_importarEmpregados', lista, {});
});
teste('acessos: aba da planilha soma com o código, que nunca perde o acesso', () => {
  const a = novoApp();
  igual(a.gas.linhas('Acessos').map(x => x.Papel).sort(), ['ADM', 'ADM', 'ADM', 'TEC', 'TEC']);
  verdade(a.ok('api_listarAcessos').every(x => x.fixo));
  a.como('nova.pessoa@aperam.com').erro('api_inicializar');
  a.como('dona.conta@aperam.com');
  igual(a.erro('api_salvarAcesso', { email: 'x@gmail.com', nome: 'Fora', papel: 'ADM', novo: true }).erros[0].campo, 'email');
  a.ok('api_salvarAcesso', { email: 'nova.pessoa@aperam.com', nome: 'Nova Pessoa', papel: 'ADM', novo: true });
  igual([a.como('nova.pessoa@aperam.com').ok('api_inicializar').admin, a.ok('api_inicializar').usuario.nome], [true, 'Nova Pessoa']);
  a.ok('api_salvarAcesso', { email: 'nova.pessoa@aperam.com', nome: 'Nova Pessoa', papel: 'TEC' });
  igual(a.ok('api_inicializar').admin, false); a.erro('api_salvarAcesso', { email: 'nova.pessoa@aperam.com', nome: 'Nova Pessoa', papel: 'ADM' });
  a.como('dona.conta@aperam.com').ok('api_salvarAcesso', { email: 'nova.pessoa@aperam.com', nome: 'Nova Pessoa', papel: 'TEC', ativo: false });
  a.como('nova.pessoa@aperam.com').erro('api_inicializar');
  a.como('dona.conta@aperam.com'); verdade(/garantido no código/.test(a.erro('api_salvarAcesso', { email: 'carla.admin@aperam.com', nome: 'Carla', papel: 'TEC' }).erro));
  // aba apagada por engano: quem está no código continua entrando
  a.gas.aba('Acessos').nome = 'Acessos apagada'; a.c.limparCacheAcessos_();
  ADMINS.concat(TECNICOS).forEach(e => a.como(e).ok('api_inicializar'));
});
teste('planilha de versão anterior ganha abas e colunas sem perder dados', () => {
  const a = novoApp();
  a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1));
  // desfaz a estrutura nova, como numa planilha da versão 1.0.1
  ['Empresas', 'Acessos', 'Alteracoes'].forEach(n => { a.gas.aba(n).nome = n + '_x'; });
  a.gas.aba('Registros').cel.forEach(l => { l.length = 23; }); a.gas.aba('ETIL_Dados').cel.forEach(l => { l.length = 5; });
  delete a.gas.props.ESTRUTURA; Object.keys(a.gas.cache).forEach(k => delete a.gas.cache[k]);
  a.como(CONTA).ok('api_inicializar');
  const r = a.gas.linhas('Registros')[0];
  igual([r.Nome, r.Chave_Envio, 'Revisao' in r, a.gas.linhas('Empresas').map(e => e.Nome), a.gas.linhas('Acessos').length], ['Pessoa 1', '', true, ['Aperam S.A.'], 5]);
  const abas = a.gas.linhas('Registros').length; a.ok('api_inicializar'); igual(a.gas.linhas('Registros').length, abas);
});
teste('índice de pesquisa: em cache, sem dados sensíveis e refeito quando o cadastro muda', () => {
  const a = novoApp();
  a.ok('api_salvarEmpregado', EMP(1));
  igual(a.ok('api_indiceEmpregados'), [['EMP000001', 'Pessoa 1', 'AC1', 'R1', 'Aperam S.A.']]);
  const antes = a.gas.leituras; a.ok('api_indiceEmpregados'); igual(a.gas.leituras, antes, 'não relê a planilha');
  a.ok('api_salvarEmpregado', EMP(2)); igual(a.ok('api_indiceEmpregados').length, 2);
  igual(a.ok('api_obterEmpregado', 'EMP000002').dataNascimento, '01/01/1990');
});
teste('exportação: só administrador, com os filtros da tela', () => {
  const a = novoApp();
  a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1)); a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 2));
  const x = a.ok('api_exportarHistorico', { termo: 'Pessoa 2' });
  igual([x.linhas.length, x.linhas[0].length, x.linhas[0][4]], [1, x.cabecalhos.length, 'Pessoa 2']);
  a.como(CONTA).erro('api_exportarHistorico', {});
});
teste('painel do técnico: exames de hoje e pendentes, sem examinador nem resultado', () => {
  const a = novoApp();
  a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 1)); a.gas.falharPdf = true; a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 2, { data: '09/12/2026' }));
  const d = a.como(CONTA).ok('api_dashboard', {});
  igual([d.hoje.length, d.pendentes.length], [1, 1]); verdade(!/Técnico A|Apto/.test(JSON.stringify(d)));
});

/* ---------- 7. Convocados da Revista Aleatória ---------- */
console.log('\n7. Convocados (leitor de e-mails e lista)');
const TEXTO = (quem, hora) => 'Equipe da Saúde Ocupacional,\r\no ' + quem + ' foi selecionado na Revista Aleatoria de hoje (29/12/2026) e teve seu acesso bloqueado as ' + (hora || '08:12') +
  ' no equipamento A02-PORTARIA 2-CANCELA.\r\n\r\nO empregado deverá comparecer na Saúde Ocupacional nos próximos 30 minutos.';
const PESSOA = n => 'empregado PESSOA FICTICIA ' + n + ' (Registro: 000000' + n + ' - Área: ABC) da empresa EMPRESA S.A. TESTE';
/** Leitor com uma caixa de entrada simulada, gravando na planilha de convocados do app `a`. */
function novoLeitor(a) {
  const caixa = [], ss = a.gas.outras['CEO - Convocados'];
  const c = Object.assign({ console, gatilhos: [] }, a.gas.servicos, {
    Gmail: { Users: { Messages: { list: () => ({ messages: caixa.map(m => ({ id: m.id })).reverse() }), get: (eu, id) => caixa.filter(m => m.id === id)[0] } } },
    Utilities: Object.assign({}, a.gas.servicos.Utilities, { newBlob: b => ({ getDataAsString: () => Buffer.from(b).toString('utf8') }), base64DecodeWebSafe: t => Buffer.from(t, 'base64') }),
    PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in c.props ? c.props[k] : null), setProperty: (k, v) => { c.props[k] = v; } }) },
    props: { PLANILHA_ID: 'CEO - Convocados' }
  });
  vm.createContext(c);
  vm.runInContext(fs.readFileSync(path.join(RAIZ, '..', 'CEO_Recepcao', 'Leitor.gs'), 'utf8'), c, { filename: 'Leitor.gs' });
  return {
    c, linhas: () => a.gas.linhas('Convocados', ss),
    chegar(texto, x) {
      x = x || {};
      caixa.push({ id: 'm' + (caixa.length + 1), internalDate: String(new Date(2026, 11, 29, 9, 30).getTime()), payload: { mimeType: 'multipart/alternative',
        headers: [{ name: 'From', value: x.de || 'ForAcesso - Controle de Acesso <no-reply@aperam.com>' }, { name: 'Subject', value: x.assunto || 'ForAcesso - Bloqueio por Revista Aleatoria' }],
        parts: [{ mimeType: x.tipo || 'text/plain', body: { data: [...Buffer.from(texto)] } }] } });
    }
  };
}
teste('leitor: extrai empregado e visitante, em texto ou HTML', () => {
  const l = novoLeitor(novoApp()).c;
  igual(l.lerTexto_(TEXTO(PESSOA(1))), { id: '0000001-20261229', nome: 'PESSOA FICTICIA 1', registro: '0000001', area: 'ABC', empresa: 'EMPRESA S.A. TESTE', tipo: 'EMPREGADO',
    data: '29/12/2026', hora: '08:12', equipamento: 'A02-PORTARIA 2-CANCELA', chaveDia: 20261229 });
  const v = l.lerTexto_(TEXTO('visitante FULANO TESTE (123456789) da empresa AUTOMAÇÃO TESTE'));
  igual([v.tipo, v.registro, v.empresa], ['VISITANTE', '123456789', 'AUTOMAÇÃO TESTE']);
  const h = l.textoDaParte_({ mimeType: 'text/html', body: { data: [...Buffer.from('<style>p{}</style><p>' + TEXTO(PESSOA(2)).replace('Área', '&Aacute;rea') + '</p>')] } });
  igual(l.lerTexto_(h).nome, 'PESSOA FICTICIA 2');
  igual(l.lerTexto_('Outro texto qualquer'), null);
});
teste('leitor: ignora outros e-mails, não duplica e mostra o que não reconheceu', () => {
  const a = novoApp(), l = novoLeitor(a);
  l.chegar(TEXTO(PESSOA(1))); l.chegar(TEXTO(PESSOA(1), '08:20')); l.chegar(TEXTO(PESSOA(2)), { tipo: 'text/html' });
  l.chegar(TEXTO(PESSOA(3)), { de: 'Fulano <fulano@exemplo.com>' }); l.chegar(TEXTO(PESSOA(4)), { de: '"no-reply@aperam.com" <golpe@exemplo.com>' });
  l.chegar(TEXTO(PESSOA(5)), { assunto: 'RES: ForAcesso - Bloqueio por Revista Aleatoria' });
  l.chegar(TEXTO(PESSOA(6)).replace('29/12/2026', '28/12/2026')); // antes do início combinado
  l.c.verificarEmails(); l.c.verificarEmails();
  igual(l.linhas().map(x => [x.ID, x.Registro, x.Hora, x.Status]), [['0000001-20261229', '0000001', '08:12', 'PENDENTE'], ['0000002-20261229', '0000002', '08:12', 'PENDENTE']]);
  l.chegar('Modelo novo de mensagem'); l.c.props.VISTOS = '[]'; l.c.verificarEmails();
  igual(l.linhas().map(x => x.ID), ['0000001-20261229', '0000002-20261229', 'EMAIL-m8']);
});
teste('leitor: falha ao gravar não perde o e-mail', () => {
  const l = novoLeitor(novoApp()); l.chegar(TEXTO(PESSOA(1)));
  const abrir = l.c.SpreadsheetApp; l.c.SpreadsheetApp = { openById() { throw new Error('fora do ar'); } };
  let caiu = false; try { l.c.verificarEmails(); } catch (e) { caiu = true; }
  verdade(caiu); l.c.SpreadsheetApp = abrir; l.c.verificarEmails(); igual(l.linhas().length, 1);
});
teste('convocados: só a recepção ganha acesso, e só à planilha separada', () => {
  const a = novoApp();
  igual(a.gas.outras['CEO - Convocados'].editores, ['caixa.recepcao@aperam.com']); igual(a.gas.aba('Convocados'), null);
  a.ok('api_inicializar'); igual(Object.keys(a.gas.outras).length, 1, 'cria uma vez só');
});
teste('convocados: saem da lista só com os dois exames feitos depois do bloqueio', () => {
  const a = novoApp(), l = novoLeitor(a); a.passar(19 * 24 * HORA); // 29/12/2026
  l.chegar(TEXTO(PESSOA(1))); l.chegar(TEXTO(PESSOA(2), '08:30')); l.c.verificarEmails();
  const falta = () => a.ok('api_convocados').map(x => [x.registro, x.falta]);
  igual(falta(), [['0000002', ['ETILOMETRO', 'TOXICOLOGICO']], ['0000001', ['ETILOMETRO', 'TOXICOLOGICO']]]);
  const emp = Object.assign(EMP(1), { nome: 'Pessoa Fictícia 1', r3: '0000001' }); // digitado à mão, sem pesquisar
  const eti = (n, x) => { const r = a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, n, Object.assign({ empregado: emp, data: '29/12/2026' }, x))); emp.id = r.empregado.id; return r; };
  eti(1, { hora: '07:11' }); igual(falta()[1][1].length, 2, 'mais de 1 hora antes do bloqueio não conta');
  const e = eti(2, { hora: '08:40' }); igual(falta()[1], ['0000001', ['TOXICOLOGICO']]);
  a.ok('api_salvarExame', 'TOXICOLOGICO', { empregado: emp, tecnicoId: a.tec, motivo: 'Sorteio', data: '29/12/2026', hora: '08:45', resultado: 'Apto', chave: 'chave-toxicologico-001',
    campos: { temperatura: '35,0', resultadoUrina: 'negativo', medicamento1: '', medicamento2: '', medicamento3: '', positivoPara: '', observacao: '' } });
  igual(falta().map(x => x[0]), ['0000002']);
  igual(a.ok('api_pendencias').convocados.length, 1);
  igual(a.gas.linhas('Empregados').map(x => [x.R3, x.Registro_AC]).sort(), [['0000001', 'AC1'], ['0000002', '']], 'completa o cadastro automático');
  a.ok('api_cancelarExame', e.id, 'Lançado por engano', ''); igual(falta()[1], ['0000001', ['ETILOMETRO']], 'exame cancelado volta a faltar');
});
teste('convocados: exame feito até 1 hora antes do bloqueio já conta, também na virada do dia', () => {
  const a = novoApp(), l = novoLeitor(a); a.passar(19 * 24 * HORA);
  ['ETILOMETRO', 'TOXICOLOGICO'].forEach((t, i) => a.ok('api_salvarExame', t, ETI(a, i, { empregado: Object.assign(EMP(1), { r3: '0000001', id: i ? 'EMP000001' : '' }), data: '29/12/2026', hora: '07:12',
    campos: i ? { temperatura: '35,0', resultadoUrina: 'negativo', medicamento1: '', medicamento2: '', medicamento3: '', positivoPara: '', observacao: '' } : ETI(a, 1).campos })));
  l.chegar(TEXTO(PESSOA(1))); l.c.verificarEmails(); // e-mail chega depois dos exames
  igual([l.linhas().length, a.ok('api_convocados')], [1, []]);
  const at = (d, h, x) => a.c.exameAtendeConvocacao_(Object.assign({ Data_Exame: d, Hora_Exame: h, Registro_AC: 'X', R3: '1', Nome: 'Zé da Silva' }, x), { Data: '29/12/2026', Hora: '00:30', Registro: '1', Nome: 'ZE DA SILVA' });
  igual([at('28/12/2026', '23:30'), at('28/12/2026', '23:29'), at('30/12/2026', '09:00')], [true, false, true]);
  igual([at('29/12/2026', '09:00', { R3: '2' }), at('30/12/2026', '09:00', { R3: '2' }), at('29/12/2026', '')], [true, false, true]);
});
teste('convocados: excluir e desfazer, com autor e sem apagar a linha', () => {
  const a = novoApp(), l = novoLeitor(a); l.chegar(TEXTO(PESSOA(1))); l.c.verificarEmails();
  a.como(CONTA); a.erro('api_excluirConvocado', '0000001-20261229', ''); // técnico precisa estar identificado
  igual(a.ok('api_excluirConvocado', '0000001-20261229', a.tec), []);
  igual([l.linhas()[0].Status, l.linhas()[0].Alterado_Por], ['EXCLUIDO', 'TESTE Técnico A (' + a.tec + ')']);
  l.c.props.VISTOS = '[]'; l.c.verificarEmails(); igual(a.ok('api_convocados'), [], 'o mesmo e-mail não traz de volta');
  igual(a.ok('api_restaurarConvocado', '0000001-20261229', a.tec).length, 1);
  a.erro('api_excluirConvocado', 'nao-existe', a.tec);
});
teste('convocados: entram no cadastro uma vez só, sem duplicar quem já existe', () => {
  const a = novoApp(), l = novoLeitor(a); a.passar(19 * 24 * HORA);
  a.ok('api_salvarEmpregado', Object.assign(EMP(1), { r3: '000.0001' })); // mesmo registro, outro nome
  a.ok('api_salvarEmpregado', Object.assign(EMP(2), { nome: 'Pessoa Fictícia 2' })); // mesmo nome, outro registro
  a.ok('api_indiceEmpregados');
  [1, 2, 3, 4].forEach(n => l.chegar(TEXTO(PESSOA(n)))); l.chegar(TEXTO('visitante FULANO TESTE (123456789) da empresa X TESTE')); l.chegar('Modelo novo de mensagem');
  l.c.verificarEmails();
  a.como(CONTA); igual(a.ok('api_convocados').length, 6); a.ok('api_convocados'); a.ok('api_pendencias');
  const emps = a.gas.linhas('Empregados');
  igual(emps.map(x => [x.ID, x.Nome, x.R3]).slice(2), [['EMP000003', 'PESSOA FICTICIA 4', '0000004'], ['EMP000004', 'PESSOA FICTICIA 3', '0000003']].sort((x, y) => x[0] < y[0] ? -1 : 1).map((x, i) => [x[0], emps[i + 2].Nome, emps[i + 2].R3]));
  igual(emps.slice(2).map(x => x.R3).sort(), ['0000003', '0000004']);
  igual(a.ok('api_listarEmpresas', '').some(e => e.nome === 'EMPRESA S.A. TESTE'), false, 'empresa só entra na lista ao salvar o exame');
  const achado = a.ok('api_buscarEmpregados', 'ficticia 3')[0]; igual([achado.r3, achado.registroAC, achado.dataNascimento], ['0000003', '', '']);
  igual(a.ok('api_indiceEmpregados').length, 4);
  // Sem data de nascimento e AC o exame não salva; completando, atualiza o mesmo cadastro.
  igual(a.erro('api_salvarExame', 'ETILOMETRO', ETI(a, 3, { empregado: achado, data: '29/12/2026' })).erros.map(e => e.campo).sort(), ['dataNascimento', 'registroAC']);
  const emp = Object.assign(achado, { registroAC: 'AZ3', dataNascimento: '01/02/1990' });
  igual(a.ok('api_salvarExame', 'ETILOMETRO', ETI(a, 3, { empregado: emp, data: '29/12/2026' })).empregado.id, achado.id);
  igual(a.gas.linhas('Empregados').length, 4);
});
teste('convocados: falha ao cadastrar não esconde a lista, e a importação completa o cadastro', () => {
  const a = novoApp(), l = novoLeitor(a); l.chegar(TEXTO(PESSOA(1))); l.c.verificarEmails();
  const f = a.c.inserirVarios_; a.c.inserirVarios_ = () => { throw new Error('fora do ar'); };
  igual([a.ok('api_convocados').length, a.gas.linhas('Empregados').length], [1, 0]);
  a.c.inserirVarios_ = f; a.ok('api_convocados'); igual(a.gas.linhas('Empregados').length, 1);
  const r = a.ok('api_importarEmpregados', [Object.assign(EMP(9), { r3: '0000001' })], { confirmar: true });
  igual([r.novos, r.atualizados, a.gas.linhas('Empregados')[0].Registro_AC], [0, 1, 'AC9']);
});

console.log('\nResultado: ' + ok + ' passaram, ' + falhas + ' falharam.\n');
process.exit(falhas ? 1 : 0);
