/*
  noteeditor.js - a "what you see is what you get" editor for ticket notes.
  You format the note visually; the box below shows the same note as Textile
  (Redmine's default) or Markdown, ready to copy. Everything happens in this
  page: nothing is saved, stored or sent anywhere.
*/
(function () {
  'use strict';

  // ---------------------------------------------------------------------
  //  Converting the visual note into Textile or Markdown
  // ---------------------------------------------------------------------
  var BLOCK = /^(P|DIV|H1|H2|H3|H4|H5|H6|UL|OL|LI|BLOCKQUOTE|PRE|TABLE|THEAD|TBODY|TR|TD|TH|HR)$/;

  function inlineText(node, fmt) {
    var out = '';
    Array.prototype.forEach.call(node.childNodes, function (n) { out += inline(n, fmt); });
    return out;
  }

  function wrap(text, left, right) {
    // Keep spaces outside the markers, or Redmine won't format the text.
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text);
    if (!m[2]) return text;
    return m[1] + left + m[2] + (right === undefined ? left : right) + m[3];
  }

  function inline(n, fmt) {
    if (n.nodeType === 3) return n.nodeValue.replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ');
    if (n.nodeType !== 1) return '';
    var tag = n.tagName, t;
    if (tag === 'BR') return '\n';
    if (tag === 'CODE') return fmt === 'textile' ? wrap(n.textContent, '@') : wrap(n.textContent, '`');
    t = inlineText(n, fmt);
    var st = n.style || {};
    var bold = tag === 'B' || tag === 'STRONG' || /^(bold|[6-9]00)$/.test(st.fontWeight || '');
    var ital = tag === 'I' || tag === 'EM' || st.fontStyle === 'italic';
    var under = tag === 'U' || tag === 'INS' || /underline/.test(st.textDecoration || st.textDecorationLine || '');
    var strike = tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || /line-through/.test(st.textDecoration || st.textDecorationLine || '');
    if (tag === 'A' && n.getAttribute('href')) {
      var href = n.getAttribute('href');
      return fmt === 'textile' ? '"' + t + '":' + href : '[' + t + '](' + href + ')';
    }
    if (fmt === 'textile') {
      if (strike) t = wrap(t, '-');
      if (under) t = wrap(t, '+');
      if (ital) t = wrap(t, '_');
      if (bold) t = wrap(t, '*');
    } else {
      if (strike) t = wrap(t, '~~');
      if (ital) t = wrap(t, '*');
      if (bold) t = wrap(t, '**');
      // Markdown has no underline, so underlined words stay plain.
    }
    return t;
  }

  function cellText(td, fmt) {
    return blocksOf(td, fmt).join(' ').replace(/\n+/g, ' ').replace(/\|/g, fmt === 'textile' ? '&#124;' : '\\|').trim();
  }

  function table(tbl, fmt) {
    var rows = Array.prototype.filter.call(tbl.querySelectorAll('tr'), function (r) { return r.closest('table') === tbl; });
    if (!rows.length) return '';
    var lines = [];
    rows.forEach(function (r, i) {
      var cells = Array.prototype.filter.call(r.children, function (c) { return c.tagName === 'TD' || c.tagName === 'TH'; });
      var head = cells.length && cells.every(function (c) { return c.tagName === 'TH'; });
      if (fmt === 'textile') {
        lines.push('|' + cells.map(function (c) { return (head ? '_. ' : ' ') + cellText(c, fmt) + ' '; }).join('|') + '|');
      } else {
        lines.push('| ' + cells.map(function (c) { return cellText(c, fmt); }).join(' | ') + ' |');
        if (i === 0) lines.push('|' + cells.map(function () { return ' --- '; }).join('|') + '|');
      }
    });
    return lines.join('\n');
  }

  function list(el, fmt, depth) {
    var ordered = el.tagName === 'OL', lines = [], n = 0;
    Array.prototype.forEach.call(el.children, function (li) {
      if (li.tagName !== 'LI') return;
      n++;
      var own = '', subs = [];
      Array.prototype.forEach.call(li.childNodes, function (c) {
        if (c.nodeType === 1 && (c.tagName === 'UL' || c.tagName === 'OL')) subs.push(list(c, fmt, depth + 1));
        else if (c.nodeType === 1 && BLOCK.test(c.tagName)) own += ' ' + blocksOf(c, fmt).join(' ');
        else own += inline(c, fmt);
      });
      own = own.replace(/\s+/g, ' ').trim();
      var mark = fmt === 'textile' ? new Array(depth + 2).join(ordered ? '#' : '*') + ' '
        : new Array(depth + 1).join('   ') + (ordered ? n + '. ' : '- ');
      lines.push(mark + own);
      subs.forEach(function (s) { lines.push(s); });
    });
    return lines.join('\n');
  }

  // Each block element becomes one chunk of text; chunks are separated by a blank line.
  function blocksOf(root, fmt) {
    var out = [], buf = '';
    function flush() { var t = buf.replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); if (t) out.push(t); buf = ''; }
    Array.prototype.forEach.call(root.childNodes, function (n) {
      if (n.nodeType !== 1 || !BLOCK.test(n.tagName)) { buf += inline(n, fmt); return; }
      flush();
      var tag = n.tagName, t;
      if (/^H[1-6]$/.test(tag)) {
        t = inlineText(n, fmt).replace(/\s+/g, ' ').trim();
        var lvl = Math.min(+tag.charAt(1), 3);
        if (t) out.push(fmt === 'textile' ? 'h' + lvl + '. ' + t : new Array(lvl + 1).join('#') + ' ' + t);
      } else if (tag === 'UL' || tag === 'OL') {
        t = list(n, fmt, 0); if (t) out.push(t);
      } else if (tag === 'BLOCKQUOTE') {
        t = blocksOf(n, fmt).join('\n\n');
        if (t) out.push(fmt === 'textile' ? 'bq. ' + t.replace(/\n+/g, ' ') : t.split('\n').map(function (l) { return '> ' + l; }).join('\n'));
      } else if (tag === 'PRE') {
        t = n.textContent.replace(/\u00a0/g, ' ').replace(/\n$/, '');
        out.push(fmt === 'textile' ? '<pre>\n' + t + '\n</pre>' : '```\n' + t + '\n```');
      } else if (tag === 'TABLE') {
        t = table(n, fmt); if (t) out.push(t);
      } else if (tag === 'HR') {
        out.push('---');
      } else {
        out = out.concat(blocksOf(n, fmt));
      }
    });
    flush();
    return out;
  }

  function convert(root, fmt) {
    return blocksOf(root, fmt).join('\n\n').replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  // ---------------------------------------------------------------------
  //  The page
  // ---------------------------------------------------------------------
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function setup() {
    var root = document.querySelector('[data-note-editor]');
    if (!root) return;
    var area = root.querySelector('.ne-area'), out = root.querySelector('.ne-out'), status = root.querySelector('.ne-status');
    var fmt = 'textile';

    function refresh() { out.value = convert(area, fmt); }
    function cmd(name, val) { area.focus(); try { document.execCommand(name, false, val || null); } catch (e) { /* older browsers */ } refresh(); }
    function insertHtml(html) { area.focus(); try { document.execCommand('insertHTML', false, html); } catch (e) { area.insertAdjacentHTML('beforeend', html); } refresh(); }
    function selectedText() { var s = window.getSelection ? window.getSelection() : null; return s ? String(s) : ''; }

    var actions = {
      bold: function () { cmd('bold'); },
      italic: function () { cmd('italic'); },
      underline: function () { cmd('underline'); },
      strike: function () { cmd('strikeThrough'); },
      code: function () { var t = selectedText() || 'code'; insertHtml('<code>' + esc(t) + '</code>&nbsp;'); },
      h1: function () { cmd('formatBlock', '<h1>'); },
      h2: function () { cmd('formatBlock', '<h2>'); },
      h3: function () { cmd('formatBlock', '<h3>'); },
      p: function () { cmd('formatBlock', '<p>'); },
      ul: function () { cmd('insertUnorderedList'); },
      ol: function () { cmd('insertOrderedList'); },
      quote: function () { cmd('formatBlock', '<blockquote>'); },
      pre: function () { var t = selectedText() || 'Paste command output here'; insertHtml('<pre>' + esc(t) + '</pre><p><br></p>'); },
      link: function () {
        var url = window.prompt('Link address (https://...)', 'https://');
        if (!url || url === 'https://') return;
        if (selectedText()) cmd('createLink', url); else insertHtml('<a href="' + esc(url) + '">' + esc(url) + '</a>&nbsp;');
      },
      table: function () {
        var r = parseInt(window.prompt('How many rows, not counting the header row?', '3'), 10);
        var c = parseInt(window.prompt('How many columns?', '3'), 10);
        if (!(r > 0 && c > 0 && r <= 50 && c <= 12)) return;
        var h = '<table><tr>';
        for (var j = 0; j < c; j++) h += '<th>Heading ' + (j + 1) + '</th>';
        h += '</tr>';
        for (var i = 0; i < r; i++) { h += '<tr>'; for (j = 0; j < c; j++) h += '<td>&nbsp;</td>'; h += '</tr>'; }
        insertHtml(h + '</table><p><br></p>');
      },
      hr: function () { insertHtml('<hr><p><br></p>'); },
      clear: function () { cmd('removeFormat'); cmd('formatBlock', '<p>'); },
      undo: function () { cmd('undo'); },
      redo: function () { cmd('redo'); },
      template: function () {
        if (area.textContent.trim() && !window.confirm('Replace what\u2019s in the editor with the change note template?')) return;
        area.innerHTML = '<h3>Summary</h3><p>One line: what was done and the result.</p>' +
          '<h3>What was done</h3><ul><li>Step, with the exact command or setting</li></ul>' +
          '<h3>Result per server</h3><table><tr><th>Server</th><th>Result</th><th>Evidence</th></tr>' +
          '<tr><td>LAB-WEB01</td><td>Done</td><td>Attached screenshot</td></tr><tr><td>LAB-WEB02</td><td>Done</td><td>Command output below</td></tr></table>' +
          '<h3>Follow-up</h3><p>What is left, and who has it.</p>';
        refresh();
      }
    };
    Array.prototype.forEach.call(root.querySelectorAll('[data-ne]'), function (b) {
      b.addEventListener('mousedown', function (e) { e.preventDefault(); });   // keep the selection in the editor
      b.addEventListener('click', function () { var a = actions[b.getAttribute('data-ne')]; if (a) a(); });
    });

    Array.prototype.forEach.call(root.querySelectorAll('input[name="ne-format"]'), function (r) {
      r.addEventListener('change', function () { if (r.checked) { fmt = r.value; refresh(); status.textContent = ''; } });
    });

    // Paste as clean structure: keep headings, lists, tables, bold and the like, drop colors and fonts.
    area.addEventListener('paste', function (e) {
      var cd = e.clipboardData;
      if (!cd) return;
      var html = cd.getData('text/html');
      if (!html) return;
      e.preventDefault();
      var tmp = document.createElement('div');
      tmp.innerHTML = html;
      Array.prototype.forEach.call(tmp.querySelectorAll('script,style,meta,link,title,xml'), function (x) { x.remove(); });
      Array.prototype.forEach.call(tmp.querySelectorAll('*'), function (x) {
        Array.prototype.slice.call(x.attributes).forEach(function (a) { if (a.name !== 'href') x.removeAttribute(a.name); });
      });
      insertHtml(tmp.innerHTML);
    });

    area.addEventListener('input', refresh);
    area.addEventListener('keyup', refresh);

    root.querySelector('.ne-copy').addEventListener('click', function () {
      refresh();
      var done = function () { status.textContent = 'Copied. Paste it into the note box in Redmine' + (fmt === 'markdown' ? ' (set to Markdown)' : '') + '.'; };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(out.value).then(done, function () { out.select(); document.execCommand('copy'); done(); });
      else { out.select(); document.execCommand('copy'); done(); }
    });
    root.querySelector('.ne-clear').addEventListener('click', function () {
      if (!window.confirm('Clear the editor? Nothing is saved, so the note will be gone.')) return;
      area.innerHTML = '<p><br></p>'; refresh(); area.focus();
    });
    refresh();
  }

  window.PSNoteEditor = { convert: convert };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
