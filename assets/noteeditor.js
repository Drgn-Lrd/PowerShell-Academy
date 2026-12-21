/*
  noteeditor.js - a note editor for Redmine.
  Three views of one note: a visual editor, the note as Textile or Markdown
  text (which you can also edit), and a preview of how that text will look.
  Everything happens in this page: nothing is saved, stored or sent anywhere.
*/
(function () {
  'use strict';

  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // =====================================================================
  //  Visual note (HTML) -> Textile or Markdown
  // =====================================================================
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

  function isMono(n) { return /monospace|consolas|courier|cascadia/i.test((n.style && n.style.fontFamily) || ''); }

  function inline(n, fmt) {
    if (n.nodeType === 3) return n.nodeValue.replace(/\u200b/g, '').replace(/\u00a0/g, ' ').replace(/\s*\n\s*/g, ' ');
    if (n.nodeType !== 1) return '';
    var tag = n.tagName, t;
    if (tag === 'BR') return '\n';
    if (tag === 'CODE' || tag === 'KBD' || tag === 'SAMP' || isMono(n)) {
      t = n.textContent.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
      return fmt === 'textile' ? wrap(t, '@') : wrap(t, '`');
    }
    t = inlineText(n, fmt);
    var st = n.style || {}, deco = (st.textDecoration || '') + ' ' + (st.textDecorationLine || '');
    var bold = tag === 'B' || tag === 'STRONG' || /^(bold|[6-9]00)$/.test(st.fontWeight || '');
    var ital = tag === 'I' || tag === 'EM' || st.fontStyle === 'italic';
    var under = tag === 'U' || tag === 'INS' || /underline/.test(deco);
    var strike = tag === 'S' || tag === 'STRIKE' || tag === 'DEL' || /line-through/.test(deco);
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

  // The text of a code block: line breaks may be newlines, <br> or one <div> per line.
  function preText(node) {
    var out = '';
    Array.prototype.forEach.call(node.childNodes, function (c) {
      if (c.nodeType === 3) out += c.nodeValue;
      else if (c.nodeType === 1 && c.tagName === 'BR') out += '\n';
      else if (c.nodeType === 1 && /^(DIV|P)$/.test(c.tagName)) { if (out && !/\n$/.test(out)) out += '\n'; out += preText(c); if (!/\n$/.test(out)) out += '\n'; }
      else if (c.nodeType === 1) out += preText(c);
    });
    return out.replace(/\u00a0/g, ' ').replace(/\u200b/g, '');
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
      // A checklist item starts with a box. Markdown has its own way to write it: - [ ] and - [x].
      var box = /^([\u2610\u2611])\s*/.exec(own);
      if (box && fmt === 'markdown') own = (box[1] === '\u2611' ? '[x] ' : '[ ] ') + own.slice(box[0].length);
      else if (box) own = box[1] + ' ' + own.slice(box[0].length);
      var mark = fmt === 'textile' ? new Array(depth + 2).join(ordered ? '#' : '*') + ' '
        : new Array(depth + 1).join('   ') + (ordered ? n + '. ' : '- ');
      lines.push(mark + own);
      subs.forEach(function (s) { if (s) lines.push(s); });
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
        t = preText(n).replace(/\n+$/, '');
        if (t.trim()) out.push(fmt === 'textile' ? '<pre>\n' + t + '\n</pre>' : '```\n' + t + '\n```');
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
    var t = blocksOf(root, fmt).join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
    return t ? t + '\n' : '';
  }

  // =====================================================================
  //  Textile or Markdown -> HTML, for the preview (the parts Redmine notes use)
  // =====================================================================
  function safeUrl(u) { return /^(https?:\/\/|mailto:|\/|#)/i.test(u) ? u : '#'; }
  function link(t, u) { return '<a href="' + esc(safeUrl(u.replace(/&amp;/g, '&'))) + '" rel="noopener">' + t + '</a>'; }

  function inlineTextile(s) {
    var codes = [];
    s = esc(s).replace(/@([^@\n]+)@/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/&quot;([^\n]+?)&quot;:(\S+?)(?=[\s,;!?)]|\.(?:\s|$)|$)/g, function (m, t, u) { return link(t, u); });
    var B = '(^|[\\s(>\\[{\'"])', E = '(?=$|[\\s.,;:!?)\\]}<\'"])';
    s = s.replace(new RegExp(B + '\\*(\\S(?:[^*\\n]*\\S)?)\\*' + E, 'g'), '$1<strong>$2</strong>');
    s = s.replace(new RegExp(B + '_(\\S(?:[^_\\n]*\\S)?)_' + E, 'g'), '$1<em>$2</em>');
    s = s.replace(new RegExp(B + '\\+(\\S(?:[^+\\n]*\\S)?)\\+' + E, 'g'), '$1<ins>$2</ins>');
    s = s.replace(new RegExp(B + '-(\\S(?:[^\\n]*?\\S)?)-' + E, 'g'), '$1<del>$2</del>');
    s = s.replace(/&amp;#124;/g, '|');
    return s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return '<code>' + codes[+i] + '</code>'; }).replace(/\n/g, '<br>');
  }

  function inlineMarkdown(s) {
    var codes = [];
    s = esc(s).replace(/`([^`\n]+)`/g, function (m, c) { codes.push(c); return '\u0000' + (codes.length - 1) + '\u0000'; });
    s = s.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, function (m, t, u) { return link(t, u); });
    s = s.replace(/\*\*(\S(?:[^*\n]*\S)?)\*\*/g, '<strong>$1</strong>').replace(/__(\S(?:[^_\n]*\S)?)__/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^\w*])\*(\S(?:[^*\n]*\S)?)\*(?!\w)/g, '$1<em>$2</em>').replace(/(^|[^\w])_(\S(?:[^_\n]*\S)?)_(?!\w)/g, '$1<em>$2</em>');
    s = s.replace(/~~(\S(?:[^~\n]*\S)?)~~/g, '<del>$1</del>').replace(/\\\|/g, '|');
    return s.replace(/\u0000(\d+)\u0000/g, function (m, i) { return '<code>' + codes[+i] + '</code>'; }).replace(/\n/g, '<br>');
  }

  function checkBox(done) { return '<span class="ne-check" contenteditable="false" title="Click to tick or untick">' + (done ? '\u2611' : '\u2610') + '</span>'; }

  // Lists: each line is {depth, ord, text}; build nested <ul>/<ol>.
  function renderList(items, inl) {
    var html = '', stack = [];
    items.forEach(function (it) {
      var want = it.ord ? 'ol' : 'ul';
      while (stack.length > it.depth + 1) html += '</li></' + stack.pop() + '>';
      if (stack.length === it.depth + 1 && stack[stack.length - 1] !== want) html += '</li></' + stack.pop() + '>';
      if (stack.length < it.depth + 1) {
        while (stack.length < it.depth + 1) { html += '<' + want + '>'; stack.push(want); }
      } else html += '</li>';
      var bx = /^(?:\[([ xX])\]|([\u2610\u2611]))\s*/.exec(it.text);
      if (bx) html += '<li>' + checkBox(bx[1] ? bx[1] !== ' ' : bx[2] === '\u2611') + ' ' + inl(it.text.slice(bx[0].length));
      else html += '<li>' + inl(it.text);
    });
    while (stack.length) html += '</li></' + stack.pop() + '>';
    return html;
  }

  function splitRow(l) {
    var body = l.trim().replace(/^\|/, '').replace(/\|$/, ''), cells = [], cur = '';
    for (var i = 0; i < body.length; i++) {
      if (body[i] === '\\' && body[i + 1] === '|') { cur += '\\|'; i++; }
      else if (body[i] === '|') { cells.push(cur); cur = ''; }
      else cur += body[i];
    }
    cells.push(cur);
    return cells;
  }

  function renderTable(lines, fmt, inl) {
    var sep = /^\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/;
    var hasSep = fmt === 'markdown' && lines.length > 1 && sep.test(lines[1]);
    var rows = lines.filter(function (l, i) { return !(fmt === 'markdown' && i === 1 && hasSep); });
    return '<table>' + rows.map(function (l, i) {
      return '<tr>' + splitRow(l).map(function (c) {
        var th = fmt === 'textile' ? /^_\.\s/.test(c.trim()) : (hasSep && i === 0);
        c = c.trim().replace(/^_\.\s*/, '');
        var html = inl(c) || '<br>';   // an empty cell keeps a line, so you can click into it
        return th ? '<th>' + html + '</th>' : '<td>' + html + '</td>';
      }).join('') + '</tr>';
    }).join('') + '</table>';
  }

  function render(text, fmt) {
    var inl = fmt === 'textile' ? inlineTextile : inlineMarkdown;
    var src = String(text || '').replace(/\r\n?/g, '\n'), out = [], codeBlocks = [];
    function keep(m, c) { codeBlocks.push(c); return '\n\n\u0001' + (codeBlocks.length - 1) + '\u0001\n\n'; }
    // Code blocks first, so blank lines inside them don't split them.
    if (fmt === 'textile') src = src.replace(/<pre>(?:<code>)?\n?([\s\S]*?)\n?(?:<\/code>)?<\/pre>/g, keep);
    else src = src.replace(/^```[^\n]*\n([\s\S]*?)\n?```[ \t]*$/gm, keep);
    src.split(/\n[ \t]*\n+/).forEach(function (block) {
      block = block.replace(/^\n+|\n+$/g, '');
      if (!block.trim()) return;
      var m, lines = block.split('\n');
      if ((m = /^\u0001(\d+)\u0001$/.exec(block.trim()))) { out.push('<pre>' + esc(codeBlocks[+m[1]]) + '</pre>'); return; }
      if (/^(-{3,}|\*{3,})$/.test(block.trim())) { out.push('<hr>'); return; }
      if (fmt === 'textile') {
        if ((m = /^h([1-6])\.\s+([\s\S]*)$/.exec(block))) { out.push('<h' + m[1] + '>' + inl(m[2]) + '</h' + m[1] + '>'); return; }
        if ((m = /^bq\.\s+([\s\S]*)$/.exec(block))) { out.push('<blockquote><p>' + inl(m[1]) + '</p></blockquote>'); return; }
        if ((m = /^p\.\s+([\s\S]*)$/.exec(block))) { out.push('<p>' + inl(m[1]) + '</p>'); return; }
        if (lines.every(function (l) { return /^[*#]+\s/.test(l); })) {
          out.push(renderList(lines.map(function (l) { var mm = /^([*#]+)\s+(.*)$/.exec(l); return { depth: mm[1].length - 1, ord: mm[1].slice(-1) === '#', text: mm[2] }; }), inl)); return;
        }
      } else {
        if ((m = /^(#{1,6})\s+([\s\S]*)$/.exec(block))) { out.push('<h' + m[1].length + '>' + inl(m[2]) + '</h' + m[1].length + '>'); return; }
        if (lines.every(function (l) { return /^>\s?/.test(l); })) { out.push('<blockquote>' + render(lines.map(function (l) { return l.replace(/^>\s?/, ''); }).join('\n'), fmt) + '</blockquote>'); return; }
        if (lines.every(function (l) { return /^\s*([-*+]|\d+[.)])\s+/.test(l); })) {
          var prev = -1;
          out.push(renderList(lines.map(function (l) {
            var mm = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(l), ind = mm[1].replace(/\t/g, '    ').length;
            var d = Math.min(Math.floor(ind / 2), prev + 1); prev = d;
            return { depth: d, ord: /\d/.test(mm[2]), text: mm[3] };
          }), inl)); return;
        }
      }
      if (lines.every(function (l) { return /^\s*\|.*\|\s*$/.test(l); })) { out.push(renderTable(lines, fmt, inl)); return; }
      out.push('<p>' + inl(block) + '</p>');
    });
    return out.join('\n');
  }


  // =====================================================================
  //  The page: the code on one side, the visual note on the other.
  //  Typing in either one updates the other as you go.
  // =====================================================================
  var MARK = {
    textile: { bold: ['*', '*'], italic: ['_', '_'], underline: ['+', '+'], strike: ['-', '-'], code: ['@', '@'],
      h1: 'h1. ', h2: 'h2. ', h3: 'h3. ', p: '', ul: '* ', ol: '# ', quote: 'bq. ', check: '* \u2610 ' },
    markdown: { bold: ['**', '**'], italic: ['*', '*'], underline: null, strike: ['~~', '~~'], code: ['`', '`'],
      h1: '# ', h2: '## ', h3: '### ', p: '', ul: '- ', ol: '1. ', quote: '> ', check: '- [ ] ' }
  };
  var LINE_PREFIX = /^(h[1-6]\.\s+|p\.\s+|bq\.\s+|#{1,6}\s+|>\s?|[*#]+\s+(?:[\u2610\u2611]\s*)?|\s*(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)/;

  function setup() {
    var root = document.querySelector('[data-note-editor]');
    if (!root) return;
    var area = root.querySelector('.ne-area'), code = root.querySelector('.ne-out'), status = root.querySelector('.ne-status');
    var codeLabel = root.querySelector('.ne-code-label');
    var fmt = 'textile', lastRange = null, focusPane = 'visual', timer = null;

    function fmtName() { return fmt === 'textile' ? 'Textile' : 'Markdown'; }
    function say(t) { status.textContent = t || ''; }
    // Visual -> code
    function toCode() { code.value = convert(area, fmt); }
    // Code -> visual
    function toVisual() { area.innerHTML = render(code.value, fmt) || '<p><br></p>'; }

    // ---- remembering where the cursor was in the visual pane ----
    function inArea(r) { return r && area.contains(r.commonAncestorContainer); }
    document.addEventListener('selectionchange', function () {
      var s = window.getSelection && window.getSelection();
      if (s && s.rangeCount && inArea(s.getRangeAt(0))) lastRange = s.getRangeAt(0).cloneRange();
    });
    area.addEventListener('focus', function () { focusPane = 'visual'; });
    code.addEventListener('focus', function () { focusPane = 'code'; });
    function range() {
      var s = window.getSelection();
      if (s && s.rangeCount && inArea(s.getRangeAt(0))) return s.getRangeAt(0);
      var r;
      if (lastRange && inArea(lastRange)) r = lastRange.cloneRange();
      else { r = document.createRange(); r.selectNodeContents(area); r.collapse(false); }
      s.removeAllRanges(); s.addRange(r);
      return r;
    }
    function caretIn(node, atStart) {
      var r = document.createRange(); r.selectNodeContents(node); r.collapse(!!atStart);
      var s = window.getSelection(); s.removeAllRanges(); s.addRange(r); lastRange = r.cloneRange();
    }
    function topBlock(node) {
      while (node && node !== area && node.parentNode !== area) node = node.parentNode;
      return node && node !== area ? node : null;
    }
    // Put a new block where the cursor is: replace an empty line, or go after the current block.
    function placeBlock(el) {
      var b = topBlock(range().startContainer);
      if (b && b.nodeType === 1 && /^(P|DIV|H[1-6])$/.test(b.tagName) && !b.textContent.replace(/[\u00a0\u200b\s]/g, '')) area.replaceChild(el, b);
      else if (b) area.insertBefore(el, b.nextSibling);
      else area.appendChild(el);
      var after = el.nextSibling;
      if (!after || after.nodeType !== 1 || after.tagName !== 'P') { after = document.createElement('p'); after.innerHTML = '<br>'; area.insertBefore(after, el.nextSibling); }
      return after;
    }
    function boxNode(done) { var t = document.createElement('span'); t.innerHTML = checkBox(done); return t.firstChild; }

    function cmd(name, val) { area.focus(); range(); try { document.execCommand(name, false, val || null); } catch (e) { /* older browsers */ } toCode(); }

    function tableEl(rows, cols, withHead) {
      var t = document.createElement('table');
      for (var i = 0; i < rows; i++) {
        var tr = document.createElement('tr');
        for (var j = 0; j < cols; j++) {
          var h = withHead && i === 0, cl = document.createElement(h ? 'th' : 'td');
          if (h) cl.textContent = 'Heading ' + (j + 1); else cl.innerHTML = '<br>';
          tr.appendChild(cl);
        }
        t.appendChild(tr);
      }
      return t;
    }

    // ---- toolbar actions in the visual pane ----
    var visual = {
      bold: function () { cmd('bold'); },
      italic: function () { cmd('italic'); },
      underline: function () { cmd('underline'); },
      strike: function () { cmd('strikeThrough'); },
      code: function () {
        area.focus();
        var r = range(), t = r.collapsed ? 'code' : r.toString();
        var c = document.createElement('code'); c.textContent = t;
        r.deleteContents(); r.insertNode(c);
        // Leave a space after the code so typing goes on in plain text.
        var next = c.nextSibling, r2 = document.createRange();
        if (next && next.nodeType === 3 && /^[\s\u00a0]/.test(next.nodeValue)) r2.setStart(next, 1);
        else { var gap = document.createTextNode('\u00a0'); c.parentNode.insertBefore(gap, next); r2.setStartAfter(gap); }
        r2.collapse(true);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r2);
        toCode();
      },
      h1: function () { cmd('formatBlock', '<h1>'); },
      h2: function () { cmd('formatBlock', '<h2>'); },
      h3: function () { cmd('formatBlock', '<h3>'); },
      p: function () { cmd('formatBlock', '<p>'); },
      ul: function () { cmd('insertUnorderedList'); },
      ol: function () { cmd('insertOrderedList'); },
      quote: function () { cmd('formatBlock', '<blockquote>'); },
      check: function () {
        area.focus();
        var b = topBlock(range().startContainer);
        if (b && (b.tagName === 'UL' || b.tagName === 'OL')) {
          // Turn the list into a checklist, or back into a plain list.
          var lis = Array.prototype.filter.call(b.children, function (li) { return li.tagName === 'LI'; });
          var all = lis.every(function (li) { return li.querySelector(':scope > .ne-check'); });
          lis.forEach(function (li) {
            var bx = li.querySelector(':scope > .ne-check');
            if (all && bx) { if (bx.nextSibling && bx.nextSibling.nodeType === 3) bx.nextSibling.nodeValue = bx.nextSibling.nodeValue.replace(/^\s/, ''); bx.remove(); }
            else if (!all && !bx) { li.insertBefore(document.createTextNode(' '), li.firstChild); li.insertBefore(boxNode(false), li.firstChild); }
          });
        } else {
          var ul = document.createElement('ul'), li = document.createElement('li');
          li.appendChild(boxNode(false)); li.appendChild(document.createTextNode(' '));
          ul.appendChild(li); placeBlock(ul); caretIn(li);
        }
        toCode();
      },
      tick: function () {
        area.focus();
        var r = range(), n = r.startContainer, li = (n.nodeType === 1 ? n : n.parentNode).closest('li');
        if (!li || !area.contains(li)) { say('Put the cursor in a checklist item to tick it.'); return; }
        var bx = li.querySelector(':scope > .ne-check');
        if (bx) bx.textContent = bx.textContent === '\u2611' ? '\u2610' : '\u2611';
        else { li.insertBefore(document.createTextNode(' '), li.firstChild); li.insertBefore(boxNode(true), li.firstChild); }
        toCode();
      },
      pre: function () {
        area.focus();
        var r = range(), t = r.collapsed ? '' : r.toString();
        var pre = document.createElement('pre');
        pre.textContent = t || 'Paste command output here';
        if (t) r.deleteContents();
        placeBlock(pre);
        if (t) caretIn(pre);
        else { var r2 = document.createRange(); r2.selectNodeContents(pre); var s = window.getSelection(); s.removeAllRanges(); s.addRange(r2); lastRange = r2.cloneRange(); }
        toCode();
      },
      link: function () {
        var saved = range().cloneRange();
        var url = window.prompt('Link address (https://...)', 'https://');
        if (!url || url === 'https://') return;
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(saved);
        if (!saved.collapsed) cmd('createLink', url);
        else { var a = document.createElement('a'); a.href = url; a.textContent = url; saved.insertNode(a); toCode(); }
      },
      table: function (rows, cols, withHead) {
        area.focus();
        var t = tableEl(rows, cols, withHead);
        placeBlock(t);
        caretIn(t.querySelector(withHead && rows > 1 ? 'tr:nth-child(2) td' : 'th, td'), true);
        toCode();
      },
      hr: function () { area.focus(); var after = placeBlock(document.createElement('hr')); caretIn(after); toCode(); },
      clear: function () { cmd('removeFormat'); cmd('formatBlock', '<p>'); },
      undo: function () { cmd('undo'); },
      redo: function () { cmd('redo'); }
    };

    // ---- the same actions in the code pane: they add the markup around your selection ----
    function codeEdit(fn) {
      var v = code.value, a = code.selectionStart, b = code.selectionEnd;
      var res = fn(v, a, b);
      code.value = res.v; code.focus(); code.setSelectionRange(res.a, res.b);
      toVisual();
    }
    function lineRange(v, a, b) { var s = v.lastIndexOf('\n', a - 1) + 1, e = v.indexOf('\n', b); return [s, e < 0 ? v.length : e]; }
    function blockText(v, a, b, text) {
      var before = v.slice(0, a), after = v.slice(b);
      var pre = before && !/\n\n$/.test(before) ? (/\n$/.test(before) ? '\n' : '\n\n') : '';
      var post = after && !/^\n\n/.test(after) ? (/^\n/.test(after) ? '\n' : '\n\n') : '\n';
      return { v: before + pre + text + post + after, a: a + pre.length, b: a + pre.length + text.length };
    }
    var textAct = {
      wrap: function (k) {
        var m = MARK[fmt][k];
        if (!m) { say('Markdown has no underline, so there is nothing to add.'); return; }
        codeEdit(function (v, a, b) {
          var sel = v.slice(a, b) || (k === 'code' ? 'code' : 'text');
          return { v: v.slice(0, a) + m[0] + sel + m[1] + v.slice(b), a: a + m[0].length, b: a + m[0].length + sel.length };
        });
      },
      prefix: function (k) {
        var p = MARK[fmt][k];
        codeEdit(function (v, a, b) {
          var lr = lineRange(v, a, b), lines = v.slice(lr[0], lr[1]).split('\n'), n = 0;
          var outL = lines.map(function (l) {
            if (!l.trim() && lines.length > 1) return l;
            n++;
            var bare = l.replace(LINE_PREFIX, '');
            var pf = k === 'ol' && fmt === 'markdown' ? n + '. ' : p;
            return pf + bare;
          }).join('\n');
          return { v: v.slice(0, lr[0]) + outL + v.slice(lr[1]), a: lr[0], b: lr[0] + outL.length };
        });
      },
      block: function (text) { codeEdit(function (v, a, b) { return blockText(v, a, b, text); }); },
      link: function () {
        var url = window.prompt('Link address (https://...)', 'https://');
        if (!url || url === 'https://') return;
        codeEdit(function (v, a, b) {
          var t = v.slice(a, b) || url, s = fmt === 'textile' ? '"' + t + '":' + url : '[' + t + '](' + url + ')';
          return { v: v.slice(0, a) + s + v.slice(b), a: a, b: a + s.length };
        });
      }
    };
    function textTable(rows, cols, withHead) {
      var tmp = document.createElement('div'); tmp.appendChild(tableEl(rows, cols, withHead));
      Array.prototype.forEach.call(tmp.querySelectorAll('td'), function (td) { td.textContent = ' '; });
      return convert(tmp, fmt).replace(/\n$/, '');
    }
    function doAction(k, extra) {
      if (focusPane === 'code' && k !== 'undo' && k !== 'redo' && k !== 'clear' && k !== 'count') {
        if (MARK.textile[k] && Array.isArray(MARK.textile[k])) return textAct.wrap(k);
        if (typeof MARK.textile[k] === 'string') return textAct.prefix(k);
        if (k === 'link') return textAct.link();
        if (k === 'tick') return codeEdit(function (v, a, b) {
          var lr = lineRange(v, a, b), part = v.slice(lr[0], lr[1]).split('\n').map(function (l) {
            if (/^[*#]+\s+\u2610/.test(l)) return l.replace('\u2610', '\u2611');
            if (/^[*#]+\s+\u2611/.test(l)) return l.replace('\u2611', '\u2610');
            if (/^\s*(?:[-*+]|\d+[.)])\s+\[ \]/.test(l)) return l.replace('[ ]', '[x]');
            if (/^\s*(?:[-*+]|\d+[.)])\s+\[[xX]\]/.test(l)) return l.replace(/\[[xX]\]/, '[ ]');
            if (/^\s*(?:[*#]+|[-+]|\d+[.)])\s+/.test(l) || !l.trim()) return l;
            return (fmt === 'textile' ? '* \u2611 ' : '- [x] ') + l;
          }).join('\n');
          return { v: v.slice(0, lr[0]) + part + v.slice(lr[1]), a: lr[0], b: lr[0] + part.length };
        });
        if (k === 'hr') return textAct.block('---');
        if (k === 'pre') return codeEdit(function (v, a, b) { var sel = v.slice(a, b) || 'Paste command output here'; return blockText(v, a, b, fmt === 'textile' ? '<pre>\n' + sel + '\n</pre>' : '```\n' + sel + '\n```'); });
        if (k === 'table') return textAct.block(textTable(extra.r, extra.c, extra.head));
      }
      if (k === 'table') return visual.table(extra.r, extra.c, extra.head);
      if (k === 'count') return countAction();
      if (focusPane === 'code' && (k === 'undo' || k === 'redo')) { code.focus(); try { document.execCommand(k); } catch (e) { /* ignore */ } toVisual(); return; }
      if (visual[k]) visual[k]();
    }
    Array.prototype.forEach.call(root.querySelectorAll('[data-ne]'), function (btn) {
      btn.addEventListener('mousedown', function (e) { e.preventDefault(); });   // keep the cursor where it was
      btn.addEventListener('click', function () { doAction(btn.getAttribute('data-ne')); });
    });
    // ---- Server checklist: each click adds the whole checklist for the next server (server1, server2, ...).
    //      The steps are in notetemplates.js (window.PSServerChecklist), so they're easy to change. ----
    // A server block is a list whose items are the checklist steps, each after "name: ".
    function reEsc(t) { return String(t).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
    function serverBlocks(cfg) {
      // A filled-in word (like Patch -> KB5034441) still counts as the same step.
      var stepRes = cfg.steps.map(function (st) {
        var r = reEsc(st);
        (cfg.fill || []).forEach(function (f) { r = r.replace(new RegExp('\\b' + reEsc(f.word) + '\\b', 'g'), '\\S+'); });
        return new RegExp('^' + r + '$', 'i');
      });
      var stepSet = { test: function (t) { return stepRes.some(function (re) { return re.test(t); }); } };
      return Array.prototype.filter.call(area.children, function (el) {
        if (el.tagName !== 'UL' && el.tagName !== 'OL') return false;
        var lis = Array.prototype.filter.call(el.children, function (li) { return li.tagName === 'LI'; });
        return lis.length && lis.every(function (li) {
          var m = /^[\u2610\u2611]?\s*[^:]+:\s*(.+)$/.exec(li.textContent.replace(/[\u00a0\s]+/g, ' ').trim());
          return m && stepSet.test(m[1]);
        });
      });
    }
    function nextServerNumber(cfg, blocks) {
      var esc2 = cfg.server.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      var re = new RegExp('(^|[^A-Za-z0-9])' + esc2 + '(\\d+):', 'gim'), m, max = 0, text = area.textContent + '\n' + code.value;
      while ((m = re.exec(text))) max = Math.max(max, +m[2]);
      // Renamed blocks still count, so the next one doesn't reuse a number.
      return Math.max(max, blocks.length) + 1;
    }
    function addServerChecklist() {
      var cfg = window.PSServerChecklist || { server: 'server', steps: [] };
      if (!cfg.steps.length) { say('There are no server checklist steps set up yet.'); return; }
      var blocks = serverBlocks(cfg), name = cfg.server + nextServerNumber(cfg, blocks);
      var items = cfg.steps.map(function (st) { return name + ': ' + st; });
      if (focusPane === 'code') {
        var text = items.map(function (x) { return fmt === 'textile' ? '* \u2610 ' + x : '- [ ] ' + x; }).join('\n');
        codeEdit(function (v, a, b) { var res = blockText(v, a, b, text), end = res.b + 1; return { v: res.v, a: end, b: end }; });
      } else {
        area.focus();
        var ul = document.createElement('ul');
        items.forEach(function (x) { var li = document.createElement('li'); li.appendChild(boxNode(false)); li.appendChild(document.createTextNode(' ' + x)); ul.appendChild(li); });
        // The new server goes right after the last server block, wherever the cursor is.
        if (blocks.length) {
          var lastB = blocks[blocks.length - 1];
          area.insertBefore(ul, lastB.nextSibling);
          var gap = document.createElement('p'); gap.innerHTML = '<br>';
          if (!ul.nextSibling || ul.nextSibling.tagName === 'UL' || ul.nextSibling.tagName === 'OL') area.insertBefore(gap, ul.nextSibling);
          ul.scrollIntoView && ul.scrollIntoView({ block: 'nearest' });
          caretIn(ul.lastChild);
        } else { var after = placeBlock(ul); caretIn(after); }
        toCode();
      }
      say('Added the checklist for ' + name + '. Rename ' + name + ' to the real server name in your copy.');
    }
    root.querySelector('.ne-server-btn').addEventListener('mousedown', function (e) { e.preventDefault(); });
    root.querySelector('.ne-server-btn').addEventListener('click', addServerChecklist);

    // ---- Fill in: replace every Server1, Server2 ... and words like Patch, in one step.
    //      What you type is used once and then cleared; nothing is kept. ----
    var fillBtn = root.querySelector('.ne-fill-btn'), fillPop = root.querySelector('.ne-fill-pop'), fillRows = root.querySelector('.ne-fill-rows');
    function fillTargets() {
      var cfg = window.PSServerChecklist || { server: 'server', fill: [] }, found = [], seen = {}, m;
      var re = new RegExp('(^|[^A-Za-z0-9])(' + reEsc(cfg.server) + '\\d+)(?![A-Za-z0-9])', 'gi');
      while ((m = re.exec(code.value))) {
        var key = m[2].toLowerCase();
        if (!seen[key]) { seen[key] = 1; found.push({ word: m[2], label: m[2], hint: 'Host name', ci: true }); }
      }
      found.sort(function (a, b) { return (+a.word.replace(/\D/g, '')) - (+b.word.replace(/\D/g, '')); });
      (cfg.fill || []).forEach(function (f) {
        if (new RegExp('\\b' + reEsc(f.word) + '\\b').test(code.value)) found.push({ word: f.word, label: f.label || f.word, hint: f.hint || '', ci: false });
      });
      return found;
    }
    function openFill() {
      var t = fillTargets();
      fillRows.innerHTML = '';
      if (!t.length) { say('There is nothing to fill in yet. Add a server checklist first.'); return; }
      t.forEach(function (x, i) {
        var row = document.createElement('label'); row.className = 'ne-fill-row';
        row.innerHTML = '<span class="ne-fill-word"></span><input type="text" spellcheck="false" autocomplete="off">';
        row.firstChild.textContent = x.label;
        var inp = row.lastChild; inp.placeholder = x.hint; inp.setAttribute('data-word', x.word); inp.setAttribute('data-ci', x.ci ? '1' : '');
        fillRows.appendChild(row);
        if (i === 0) setTimeout(function () { inp.focus(); }, 0);
      });
      popFrom = focusPane; fillPop.hidden = false; fillBtn.setAttribute('aria-expanded', 'true');
    }
    function closeFill(back) { fillPop.hidden = true; fillBtn.setAttribute('aria-expanded', 'false'); fillRows.innerHTML = ''; if (back) (popFrom === 'code' ? code : area).focus(); }
    function applyFill() {
      var v = code.value, n = 0;
      Array.prototype.forEach.call(fillRows.querySelectorAll('input'), function (inp) {
        var to = inp.value.trim();
        if (!to) return;
        var re = new RegExp('(^|[^A-Za-z0-9])' + reEsc(inp.getAttribute('data-word')) + '(?![A-Za-z0-9])', inp.getAttribute('data-ci') ? 'gi' : 'g');
        v = v.replace(re, function (m0, pre) { n++; return pre + to; });
      });
      closeFill(false);
      if (!n) { say('Nothing was filled in.'); return; }
      code.value = v; toVisual();
      say('Filled in ' + n + ' place' + (n === 1 ? '' : 's') + '.');
    }
    fillBtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    fillBtn.addEventListener('click', function () { if (fillPop.hidden) openFill(); else closeFill(true); });
    root.querySelector('.ne-fill-apply').addEventListener('click', applyFill);
    root.querySelector('.ne-fill-cancel').addEventListener('click', function () { closeFill(true); });
    fillPop.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') closeFill(true);
      else if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); applyFill(); }
    });
    document.addEventListener('mousedown', function (e) { if (!fillPop.hidden && !fillPop.contains(e.target) && e.target !== fillBtn) closeFill(false); });

    // ---- Count: how many checklist items are ticked, and which are not ----
    function checklistTally() {
      var done = [], notDone = [];
      Array.prototype.forEach.call(area.querySelectorAll('li'), function (li) {
        var bx = li.querySelector(':scope > .ne-check');
        if (!bx) return;
        var name = li.textContent.replace(bx.textContent, '').replace(/[\u00a0\s]+/g, ' ').trim();
        if (!name) return;
        (bx.textContent === '\u2611' ? done : notDone).push(name);
      });
      return { done: done, notDone: notDone };
    }
    function countAction() {
      var t = checklistTally(), total = t.done.length + t.notDone.length;
      if (!total) { say('There are no checklist items to count yet.'); return; }
      var lineDone = 'Completed (' + t.done.length + ' of ' + total + '): ', lineNot = 'Not completed (' + t.notDone.length + '): ';
      var dl = t.done.join(', ') || 'none', nl = t.notDone.join(', ') || 'none';
      if (focusPane === 'code') {
        var b = MARK[fmt].bold;
        var text = b[0] + lineDone.trim() + b[1] + ' ' + dl + '\n' + b[0] + lineNot.trim() + b[1] + ' ' + nl;
        codeEdit(function (v, a, bb) { return blockText(v, a, bb, text); });
      } else {
        area.focus();
        var p = document.createElement('p');
        p.innerHTML = '<strong>' + esc(lineDone.trim()) + '</strong> ' + esc(dl) + '<br><strong>' + esc(lineNot.trim()) + '</strong> ' + esc(nl);
        var after = placeBlock(p); caretIn(after); toCode();
      }
      say(t.done.length + ' of ' + total + ' ticked.');
    }

    // ---- the Templates menu (the templates themselves are in notetemplates.js) ----
    var tplBtn = root.querySelector('.ne-tpl-btn'), tplMenu = root.querySelector('.ne-tpl-menu');
    (window.PSNoteTemplates || []).forEach(function (t, i) {
      var it = document.createElement('button');
      it.type = 'button'; it.className = 'ne-tpl-item'; it.setAttribute('role', 'menuitem');
      it.title = t.tip || ''; it.setAttribute('data-tpl', i);
      it.innerHTML = '<span class="ne-tpl-name">' + esc(t.name) + '</span>';
      tplMenu.appendChild(it);
    });
    function tplItems() { return tplMenu.querySelectorAll('.ne-tpl-item'); }
    function openTpl() { tplMenu.hidden = false; tplBtn.setAttribute('aria-expanded', 'true'); if (tplItems()[0]) tplItems()[0].focus(); }
    function closeTpl(back) { tplMenu.hidden = true; tplBtn.setAttribute('aria-expanded', 'false'); if (back) tplBtn.focus(); }
    function useTemplate(i) {
      var t = (window.PSNoteTemplates || [])[i];
      closeTpl(false);
      if (!t) return;
      if ((area.textContent.trim() || code.value.trim()) && !window.confirm('Replace the note with the "' + t.name + '" template?')) return;
      var cfg = window.PSServerChecklist || { server: 'server', steps: [] };
      var lines = [];
      t.text.forEach(function (l) {
        if (l.trim() === '{{server checklist}}') cfg.steps.forEach(function (st) { lines.push('* \u2610 ' + cfg.server + '1: ' + st); });
        else lines.push(l);
      });
      area.innerHTML = render(lines.join('\n'), 'textile');
      toCode();
      say('Started from the ' + t.name + ' template. Replace the text in [square brackets].');
    }
    tplBtn.addEventListener('click', function () { if (tplMenu.hidden) openTpl(); else closeTpl(true); });
    tplMenu.addEventListener('click', function (e) { var it = e.target.closest && e.target.closest('.ne-tpl-item'); if (it) useTemplate(+it.getAttribute('data-tpl')); });
    tplMenu.addEventListener('keydown', function (e) {
      var items = Array.prototype.slice.call(tplItems()), i = items.indexOf(document.activeElement);
      if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
      else if (e.key === 'Escape') closeTpl(true);
    });
    document.addEventListener('mousedown', function (e) { if (!tplMenu.hidden && !tplMenu.contains(e.target) && e.target !== tplBtn && !tplBtn.contains(e.target)) closeTpl(false); });

    // ---- the table size picker ----
    var tbtn = root.querySelector('.ne-table-btn'), pop = root.querySelector('.ne-grid-pop'), grid = root.querySelector('.ne-grid'), glabel = root.querySelector('.ne-grid-label');
    var hdr = root.querySelector('.ne-grid-header'), MAX_R = 10, MAX_C = 10, pick = { r: 1, c: 1 }, popFrom = 'visual';
    for (var r = 1; r <= MAX_R; r++) for (var c = 1; c <= MAX_C; c++) {
      var cell = document.createElement('span'); cell.className = 'ne-cell'; cell.setAttribute('data-r', r); cell.setAttribute('data-c', c); grid.appendChild(cell);
    }
    function paintGrid() {
      Array.prototype.forEach.call(grid.children, function (el) { el.classList.toggle('on', +el.getAttribute('data-r') <= pick.r && +el.getAttribute('data-c') <= pick.c); });
      glabel.textContent = pick.c + ' \u00d7 ' + pick.r;
      grid.setAttribute('aria-valuetext', pick.c + ' columns by ' + pick.r + ' rows');
    }
    function openPop() { popFrom = focusPane; pop.hidden = false; tbtn.setAttribute('aria-expanded', 'true'); pick = { r: 1, c: 1 }; paintGrid(); grid.focus(); }
    function closePop(back) { pop.hidden = true; tbtn.setAttribute('aria-expanded', 'false'); focusPane = popFrom; if (back) (popFrom === 'code' ? code : area).focus(); }
    function insertTable() { closePop(false); doAction('table', { r: pick.r, c: pick.c, head: !hdr || hdr.checked }); }
    tbtn.addEventListener('mousedown', function (e) { e.preventDefault(); });
    tbtn.addEventListener('click', function () { if (pop.hidden) openPop(); else closePop(true); });
    pop.addEventListener('mousedown', function (e) { if (e.target !== hdr && !(e.target.closest && e.target.closest('label'))) e.preventDefault(); });
    grid.addEventListener('mouseover', function (e) {
      var el = e.target.closest && e.target.closest('.ne-cell'); if (!el) return;
      pick = { r: +el.getAttribute('data-r'), c: +el.getAttribute('data-c') }; paintGrid();
    });
    grid.addEventListener('click', function (e) { if (e.target.closest && e.target.closest('.ne-cell')) insertTable(); });
    grid.addEventListener('keydown', function (e) {
      var k = e.key;
      if (k === 'ArrowRight') pick.c = Math.min(MAX_C, pick.c + 1);
      else if (k === 'ArrowLeft') pick.c = Math.max(1, pick.c - 1);
      else if (k === 'ArrowDown') pick.r = Math.min(MAX_R, pick.r + 1);
      else if (k === 'ArrowUp') pick.r = Math.max(1, pick.r - 1);
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); insertTable(); return; }
      else if (k === 'Escape') { closePop(true); return; }
      else return;
      e.preventDefault(); paintGrid();
    });
    document.addEventListener('mousedown', function (e) { if (!pop.hidden && !pop.contains(e.target) && e.target !== tbtn) closePop(false); });

    // ---- format switch ----
    Array.prototype.forEach.call(root.querySelectorAll('input[name="ne-format"]'), function (rd) {
      rd.addEventListener('change', function () {
        if (!rd.checked) return;
        fmt = rd.value;
        codeLabel.textContent = fmtName() + ' code';
        toCode();
        say('');
      });
    });

    // ---- keeping the two panes in step ----
    code.addEventListener('input', function () { clearTimeout(timer); timer = setTimeout(toVisual, 120); });
    area.addEventListener('input', function () {
      // A new item under a checklist item gets its own box.
      Array.prototype.forEach.call(area.querySelectorAll('li'), function (li) {
        var prev = li.previousElementSibling;
        if (prev && prev.querySelector(':scope > .ne-check') && !li.querySelector('.ne-check') && !li.textContent.replace(/[\s\u00a0\u200b]/g, '')) {
          li.innerHTML = ''; li.appendChild(boxNode(false)); li.appendChild(document.createTextNode(' ')); caretIn(li);
        } else if (li.querySelector(':scope > .ne-check + .ne-check')) li.querySelector(':scope > .ne-check + .ne-check').remove();
      });
      toCode();
    });
    area.addEventListener('keyup', toCode);
    // Click a box to tick or untick it.
    area.addEventListener('mousedown', function (e) {
      var bx = e.target.closest && e.target.closest('.ne-check');
      if (!bx) return;
      e.preventDefault();
      bx.textContent = bx.textContent === '\u2611' ? '\u2610' : '\u2611';
      toCode();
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
        var mono = isMono(x);
        Array.prototype.slice.call(x.attributes).forEach(function (a) { if (a.name !== 'href') x.removeAttribute(a.name); });
        if (mono && x.tagName === 'SPAN') { var cd2 = document.createElement('code'); cd2.textContent = x.textContent; x.parentNode.replaceChild(cd2, x); }
      });
      try { document.execCommand('insertHTML', false, tmp.innerHTML); } catch (err) { area.insertAdjacentHTML('beforeend', tmp.innerHTML); }
      toCode();
    });
    // In a table, Tab moves to the next cell (and adds a row at the end); Shift+Tab goes back.
    area.addEventListener('keydown', function (e) {
      if (e.key !== 'Tab') return;
      var n = range().startContainer, cellEl = (n.nodeType === 1 ? n : n.parentNode).closest('td, th');
      if (!cellEl || !area.contains(cellEl)) return;
      e.preventDefault();
      var tbl = cellEl.closest('table'), cells = Array.prototype.slice.call(tbl.querySelectorAll('td, th')), i = cells.indexOf(cellEl);
      var next = cells[i + (e.shiftKey ? -1 : 1)];
      if (!next && !e.shiftKey) {
        var last = tbl.rows[tbl.rows.length - 1], tr = document.createElement('tr');
        for (var j = 0; j < last.cells.length; j++) { var td = document.createElement('td'); td.innerHTML = '<br>'; tr.appendChild(td); }
        last.parentNode.appendChild(tr); next = tr.cells[0]; toCode();
      }
      if (next) {
        var rr = document.createRange(); rr.selectNodeContents(next);
        if (!next.textContent.trim()) rr.collapse(true);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(rr); lastRange = rr.cloneRange();
      }
    });
    // In a code block, Enter makes a new line in the block; Enter on an empty last line leaves it.
    area.addEventListener('keydown', function (e) {
      if (e.key !== 'Enter' || e.shiftKey) return;
      var rr = range(), b = topBlock(rr.startContainer);
      if (!b || b.tagName !== 'PRE') return;
      e.preventDefault();
      b.normalize();
      rr = range();
      var last = b.lastChild;
      var atEnd = rr.collapsed && last && last.nodeType === 3 && rr.endContainer === last && rr.endOffset >= last.nodeValue.replace(/\u200b$/, '').length;
      if (atEnd && /\n\u200b?$/.test(last.nodeValue)) {
        last.nodeValue = last.nodeValue.replace(/\n\u200b?$/, '');
        var p = document.createElement('p'); p.innerHTML = '<br>'; area.insertBefore(p, b.nextSibling); caretIn(p, true);
      } else {
        var nl = document.createTextNode('\n'); rr.deleteContents(); rr.insertNode(nl);
        // A newline at the very end only shows if something follows it.
        if (!nl.nextSibling) b.appendChild(document.createTextNode('\u200b'));
        var r2 = document.createRange(); r2.setStartAfter(nl); r2.collapse(true);
        var s = window.getSelection(); s.removeAllRanges(); s.addRange(r2);
      }
      toCode();
    });

    root.querySelector('.ne-copy').addEventListener('click', function () {
      var done = function () { say('Copied as ' + fmtName() + '. Paste it into the note box in Redmine.'); };
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(code.value).then(done, function () { code.select(); document.execCommand('copy'); done(); });
      else { code.select(); document.execCommand('copy'); done(); }
    });
    root.querySelector('.ne-clear').addEventListener('click', function () {
      if (!window.confirm('Clear the note? Nothing is saved, so it will be gone.')) return;
      area.innerHTML = '<p><br></p>'; code.value = ''; say(''); area.focus();
    });
    toCode();
  }

  window.PSNoteEditor = { convert: convert, render: render };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
