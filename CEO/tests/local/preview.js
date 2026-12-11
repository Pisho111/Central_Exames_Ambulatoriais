/*
 * Pré-visualização local (sem Google): monta o Index e os templates de PDF
 * resolvendo os scriptlets do HtmlService e simula google.script.run com
 * dados fictícios. Uso:  node CEO/tests/local/preview.js <pasta-de-saida>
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

/* ---------- Mock do servidor ---------- */
const mock = `
<script>
(function(){
  var modulos = [
    {id:'PD4503',nome:'Ensaio de Vedação (PD 4503)',nomeCurto:'Ensaio de Vedação',descricao:'Ensaio de Vedação Qualitativo de EPR — documento PD 4503',opcoes:{}},
    {id:'TOXICOLOGICO',nome:'Teste Toxicológico (Urina)',nomeCurto:'Toxicológico',descricao:'Termo de anuência e registro da coleta de urina',
     opcoes:{motivos:['Admissional','Sorteio','Rotina','Spot/Parada','Atividades especiais','Veículos leves/Carretas'],resultados:['Apto','Inapto'],limites:{medicamento:90,positivoPara:60,observacao:110},termo:'Estou ciente, concordo e autorizo ser submetido na presente data aos procedimentos e medidas descritas no Programa de Conscientização do Uso de Álcool e Drogas, de acordo com a NTA 24-0065, manifestando livremente minha vontade em realizar o procedimento para coleta de urina para análise toxicológica por meio da assinatura do presente termo.'}},
    {id:'ETILOMETRO',nome:'Teste Etilômetro (Bafômetro)',nomeCurto:'Etilômetro',descricao:'Termo de anuência e registro do teste do etilômetro',
     opcoes:{motivos:['Admissional','Sorteio','Rotina','Spot/Parada','Atividades especiais','Veículos leves/Carretas'],resultados:['Apto','Inapto'],limites:{nEtilometro:30,nTeste:30,ocorrencias:110},termo:'Estou ciente...'}}
  ];
  var rec = [];
  var tipos=['PD4503','TOXICOLOGICO','ETILOMETRO'], nomes={PD4503:'Ensaio de Vedação',TOXICOLOGICO:'Toxicológico',ETILOMETRO:'Etilômetro'};
  for (var i=0;i<26;i++){ var t=tipos[i%3]; rec.push({id:t.slice(0,3)+'-202612'+(10-i%9)+'-A'+i,tipo:t,tipoNome:nomes[t],data:(10-i%9)+'/12/2026',hora:'09:'+(10+i),nome:'TESTE CEO Empregado '+i,registroAC:'TST-AC-'+i,r3:'TST-R3-'+i,empresa:'TESTE CEO Empresa',tecnicoNome:i%2?'TESTE CEO Técnico A':'TESTE CEO Técnico B',resultado:t==='PD4503'?(i%4?'Satisfatório':'Deficiente'):(i%5?'Apto':'Inapto'),status:'CONCLUIDO',temPdf:i!==4,pdfUrl:'#',teste:true}); }
  var meses=['jan/26','fev/26','mar/26','abr/26','mai/26','jun/26','jul/26','ago/26','set/26','out/26','nov/26','dez/26'];
  var R = {
    api_inicializar: {app:{nome:'CEO — Centro de Exames Ocupacionais',versao:'1.0.0'},admin:true,hoje:'10/12/2026',modulos:modulos,
      tecnicos:[{id:'TEC001',nome:'TESTE CEO Técnico A',coren:'TESTE-0001'},{id:'TEC002',nome:'TESTE CEO Técnico B',coren:'TESTE-0002'}]},
    api_dashboard: {totalGeral:128,totalPeriodo:31,mesAtual:31,pendentesPdf:1,
      tipos:[{id:'PD4503',nome:'Ensaio de Vedação',total:9},{id:'TOXICOLOGICO',nome:'Toxicológico',total:12},{id:'ETILOMETRO',nome:'Etilômetro',total:10}],
      resultados:[{tipo:'PD4503',nome:'Ensaio de Vedação',valores:[{rotulo:'Deficiente',total:2},{rotulo:'Satisfatório',total:7}]},{tipo:'TOXICOLOGICO',nome:'Toxicológico',valores:[{rotulo:'Apto',total:11},{rotulo:'Inapto',total:1}]},{tipo:'ETILOMETRO',nome:'Etilômetro',valores:[{rotulo:'Apto',total:10}]}],
      examinadores:[{nome:'TESTE CEO Técnico A',total:18},{nome:'TESTE CEO Técnico B',total:13}],
      mensal:meses.map(function(m,i){return {rotulo:m,porTipo:{PD4503:i%4+1,TOXICOLOGICO:(i*3)%7,ETILOMETRO:(i*5)%6}};}),
      recentes:rec.slice(0,6)},
    api_consultarHistorico: function(f,p,t){ var it=rec.filter(function(r){return !f.tipo||r.tipo===f.tipo;}); var pg=Math.max(1,Math.ceil(it.length/t)); p=Math.min(p,pg); return {itens:it.slice((p-1)*t,p*t),pagina:p,paginas:pg,total:it.length}; },
    api_buscarEmpregados: [{id:'EMP000001',nome:'TESTE CEO Empregado 1',registroAC:'TST-AC-1',r3:'TST-R3-1',dataNascimento:'01/01/1990',empresa:'TESTE CEO Empresa',contato:'0000'}],
    api_listarEmpresas: [{nome:'TESTE CEO Empresa',empregados:3,exames:20},{nome:'Outra Empresa Fictícia',empregados:1,exames:2}],
    api_listarEmpregados: {itens:[{id:'EMP000001',nome:'TESTE CEO Empregado 1',registroAC:'TST-AC-1',r3:'TST-R3-1',dataNascimento:'01/01/1990',empresa:'TESTE CEO Empresa',contato:'0000'}],pagina:1,paginas:1,total:1},
    api_listarTecnicos: [{id:'TEC001',nome:'TESTE CEO Técnico A',coren:'TESTE-0001',ativo:true},{id:'TEC002',nome:'TESTE CEO Técnico B',coren:'TESTE-0002',ativo:false}],
    api_salvarExame: {id:'TOX-20261210-7F3A',pdf:{id:'x',url:'#',nome:'TESTE CEO EMPREGADO 1 - TOXICOLOGICO - 10-12-2026 - TOX-20261210-7F3A.pdf'},status:'CONCLUIDO'}
  };
  function runner(s,f){ return new Proxy({}, { get: function(_, nome){
    if (nome==='withSuccessHandler') return function(h){ return runner(h,f); };
    if (nome==='withFailureHandler') return function(h){ return runner(s,h); };
    return function(){ var a=arguments; setTimeout(function(){ var r=R[nome]; if(r===undefined){ s&&s({ok:false,erro:'(mock) '+nome}); return; } s&&s({ok:true,dados: typeof r==='function'? r.apply(null,a): JSON.parse(JSON.stringify(r))}); }, 250); };
  }}); }
  window.google = { script: { get run(){ return runner(null,null); } } };
})();
</script>`;

let index = avaliar(ler('ui/Index'), { app: { nome: 'CEO — Centro de Exames Ocupacionais', versao: '1.0.0' } });
index = index.replace('<head>', '<head><meta name="viewport" content="width=device-width, initial-scale=1">' + mock);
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
