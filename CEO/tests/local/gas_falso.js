/*
 * Google simulado, em memória, para os testes locais (Node) e a pré-visualização (navegador).
 * Implementa só o que a CEO usa de SpreadsheetApp, DriveApp, LockService, CacheService,
 * PropertiesService, Session, HtmlService e Utilities. Nada sai deste computador.
 */
(function (raiz) {
  'use strict';
  function criarGasFalso(opc) {
    opc = opc || {};
    var agora = opc.agora || function () { return new Date(); };
    var g = { email: 'dona.conta@aperam.com', falharPdf: false, leituras: 0 };
    function pad(n) { return ('0' + n).slice(-2); }

    /* ----- Planilha ----- */
    function Aba(nome) { this.nome = nome; this.cel = []; this.fmt = {}; this.max = 1000; this.maxCol = 26; }
    function converter(v, texto) { // o Sheets interpreta textos como números, exceto em colunas de texto
      if (typeof v !== 'string') return v === null || v === undefined ? '' : v;
      if (v.charAt(0) === "'") return v.slice(1);
      if (v.charAt(0) === '=') throw new Error('FÓRMULA gravada: ' + v);
      if (!texto && /^-?\d+([.,]\d+)?$/.test(v)) return Number(v.replace(',', '.'));
      return v;
    }
    Aba.prototype = {
      getName: function () { return this.nome; },
      getLastRow: function () { for (var i = this.cel.length; i > 0; i--) if ((this.cel[i - 1] || []).some(function (v) { return v !== '' && v !== undefined; })) return i; return 0; },
      getLastColumn: function () { return this.cel.reduce(function (m, l) { for (var i = (l || []).length; i > m; i--) if (l[i - 1] !== '' && l[i - 1] !== undefined) return i; return m; }, 0); },
      getMaxRows: function () { return this.max; }, getMaxColumns: function () { return this.maxCol; },
      insertColumnsAfter: function (c, n) { this.maxCol += n; }, deleteColumns: function (c, n) { this.maxCol -= n; },
      insertRowsAfter: function (l, n) { this.max += n; }, setFrozenRows: function () {},
      appendRow: function (l) { this.getRange(this.getLastRow() + 1, 1, 1, l.length).setValues([l]); },
      getRange: function (l, c, nl, nc) {
        var s = this; nl = nl || 1; nc = nc || 1;
        if (l < 1 || c < 1 || l + nl - 1 > s.max || c + nc - 1 > s.maxCol) throw new Error('Intervalo fora da aba ' + s.nome + ': ' + [l, c, nl, nc]);
        var r = {
          getValues: function () { g.leituras += nl * nc; var o = []; for (var i = 0; i < nl; i++) { var x = []; for (var j = 0; j < nc; j++) { var v = (s.cel[l - 1 + i] || [])[c - 1 + j]; x.push(v === undefined ? '' : v); } o.push(x); } return o; },
          setValues: function (vs) {
            if (vs.length !== nl || vs.some(function (x) { return x.length !== nc; })) throw new Error('Tamanho divergente em ' + s.nome);
            vs.forEach(function (x, i) { var L = s.cel[l - 1 + i] = s.cel[l - 1 + i] || []; x.forEach(function (v, j) { for (var k = L.length; k < c - 1 + j; k++) L[k] = ''; L[c - 1 + j] = converter(v, s.fmt[c + j]); }); });
            return r;
          },
          setNumberFormats: function (fs) { fs[0].forEach(function (f, j) { s.fmt[c + j] = f === '@'; }); return r; },
          setNumberFormat: function (f) { for (var j = 0; j < nc; j++) s.fmt[c + j] = f === '@'; return r; },
          getNumberFormats: function () { return [new Array(nc).fill('')]; },
          getFormula: function () { return ''; },
          setFontWeight: function () { return r; }, setBackground: function () { return r; }, setFontColor: function () { return r; },
          protect: function () { return { setDescription: function () {}, setWarningOnly: function () {} }; }
        };
        return r;
      }
    };
    function novaPlanilha(id) {
    var abas = [];
    return {
      getId: function () { return id; }, editores: [], addEditor: function (e) { this.editores.push(e); },
      getSheetByName: function (n) { return abas.filter(function (a) { return a.nome === n; })[0] || null; },
      insertSheet: function (n) { var a = new Aba(n); abas.push(a); return a; },
      getSheets: function () { return abas.slice(); }
    };
    }
    var ss = novaPlanilha('CEA'), outras = {};
    g.outras = outras;
    g.aba = ss.getSheetByName;

    /* ----- Drive ----- */
    var arquivos = {}, seq = 0;
    g.arquivos = arquivos;
    function iter(l) { var i = 0; return { hasNext: function () { return i < l.length; }, next: function () { return l[i++]; } }; }
    function Pasta(nome, pai) { this.nome = nome; this.pai = pai; this.filhas = []; this.arqs = []; }
    Pasta.prototype = {
      getName: function () { return this.nome; },
      getFoldersByName: function (n) { return iter(this.filhas.filter(function (p) { return p.nome === n; })); },
      createFolder: function (n) { var p = new Pasta(n, this); this.filhas.push(p); return p; },
      getFilesByName: function (n) { return iter(this.arqs.filter(function (a) { return a.nome === n; })); },
      createFile: function (b) {
        var id = 'arq' + (++seq), a = { id: id, nome: b.nome, blob: b, pasta: this };
        a.getId = function () { return id; }; a.getName = function () { return a.nome; }; a.setName = function (n) { a.nome = n; };
        a.getUrl = function () { return 'https://drive.example/' + id; }; a.getBlob = function () { return a.blob; };
        this.arqs.push(a); arquivos[id] = a; return a;
      }
    };
    var raizDrive = new Pasta('CEA');
    function blob(nome, dados) { var b = { nome: nome, dados: dados, setName: function (n) { b.nome = n; return b; }, getBytes: function () { return dados; } }; return b; }

    /* ----- Demais serviços ----- */
    var props = {}, cache = {}, preso = false;
    g.props = props; g.cache = cache;
    g.servicos = {
      SpreadsheetApp: { openById: function (id) { return outras[id] || ss; }, create: function (n) { return outras[n] = novaPlanilha(n); }, flush: function () {} },
      DriveApp: { getFolderById: function () { return raizDrive; }, getFileById: function (id) { if (!arquivos[id]) throw new Error('arquivo inexistente'); return arquivos[id]; } },
      LockService: { getScriptLock: function () { return { tryLock: function () { if (preso) return false; preso = true; return true; }, releaseLock: function () { preso = false; } }; } },
      CacheService: { getScriptCache: function () { return {
        get: function (k) { return cache.hasOwnProperty(k) ? cache[k] : null; },
        getAll: function (ks) { var o = {}; ks.forEach(function (k) { if (cache.hasOwnProperty(k)) o[k] = cache[k]; }); return o; },
        put: function (k, v) { cache[k] = String(v); }, putAll: function (o) { Object.keys(o).forEach(function (k) { cache[k] = String(o[k]); }); },
        remove: function (k) { delete cache[k]; } }; } },
      PropertiesService: { getScriptProperties: function () { return { getProperty: function (k) { return props.hasOwnProperty(k) ? props[k] : null; }, setProperty: function (k, v) { props[k] = v; } }; } },
      Session: { getActiveUser: function () { return { getEmail: function () { return g.email; } }; }, getEffectiveUser: function () { return { getEmail: function () { return 'dona.conta@aperam.com'; } }; } },
      Logger: { log: function () {} }, MimeType: { PDF: 'application/pdf' },
      HtmlService: { createTemplateFromFile: function (arq) {
        var t = {};
        t.evaluate = function () {
          if (g.falharPdf) throw new Error('PDF indisponível (simulado)');
          g.ultimoPdf = { arquivo: arq, dados: JSON.parse(JSON.stringify(t.d || t.record || {})) };
          var h = { setTitle: function () { return h; }, getAs: function () { return blob('', g.ultimoPdf); } };
          return h;
        };
        return t;
      } },
      Utilities: {
        formatDate: function (d, tz, f) { return f.replace('dd', pad(d.getDate())).replace('MM', pad(d.getMonth() + 1)).replace('yyyy', d.getFullYear()).replace('HH', pad(d.getHours())).replace('mm', pad(d.getMinutes())); },
        getUuid: function () { return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return Math.floor(Math.random() * 16).toString(16); }); },
        base64Encode: function (d) { return g.pdfBase64 || (typeof btoa === 'function' ? btoa('%PDF ' + d.arquivo) : ''); }
      }
    };
    /** Linhas de uma aba como objetos (para conferir nos testes). */
    g.linhas = function (n, planilha) { var a = (planilha || ss).getSheetByName(n), c = a.cel[0]; return a.cel.slice(1).filter(Boolean).map(function (l) { var o = {}; c.forEach(function (k, i) { o[k] = l[i] === undefined ? '' : l[i]; }); return o; }); };
    return g;
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = criarGasFalso;
  else raiz.criarGasFalso = criarGasFalso;
})(this);
