/*
  tryit.js - the practice workbench for the course site, laid out like the PowerShell ISE.

    +-------------------------------+------------------+
    | [Run Script F5] [Run Sel. F8] |  This step /     |
    | script pane (Enter = new line)|  the ways /      |
    |-------------------------------|  lab steps       |
    | console pane: PS C:\...> _    |------------------|
    | (you can type here too)       |  What this does  |
    +-------------------------------+------------------+

  Used for the "Try it yourself" buttons in lessons, the guided lab pages and the
  Practice console page. Tab completes names (press again for the next match) and
  Ctrl+Space lists every choice, like IntelliSense in the ISE.
*/
(function () {
  'use strict';

  var BANNER = 'Simulated lab server LAB-WEB01. Not real PowerShell; nothing here touches a real computer.';

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }
  function btn(cls, text, title) { var b = el('button', cls, text); b.type = 'button'; if (title) b.title = title; return b; }

  // Overlays on one lesson page share a pretend lab server, so variables and
  // files you make in one example are still there in the next.
  var shared = { session: null };

  function balanced(code) {
    var depth = 0, q = null;
    for (var i = 0; i < code.length; i++) {
      var c = code.charAt(i);
      if (q) { if (c === '`' && q === '"') { i++; continue; } if (c === q) q = null; continue; }
      if (c === '#') { while (i < code.length && code.charAt(i) !== '\n') i++; continue; }
      // A here-string (@' or @" at the end of a line) runs until the same quote and @ start a line.
      if (c === '@' && (code.charAt(i + 1) === "'" || code.charAt(i + 1) === '"') && /^[ \t]*(\r?\n|$)/.test(code.slice(i + 2))) {
        var hq = code.charAt(i + 1), end = code.slice(i + 2).search(new RegExp('\\n' + hq + '@'));
        if (end < 0) return false;
        i = i + 2 + end + 2; continue;
      }
      if (c === "'" || c === '"') q = c;
      else if (c === '{' || c === '(' || c === '[') depth++;
      else if (c === '}' || c === ')' || c === ']') depth--;
    }
    var t = code.replace(/\s+$/, '');
    return !q && depth <= 0 && !/[|`]$/.test(t);
  }

  // A lesson page can carry the example scripts its Try it blocks run.
  function pageSessionOpts() {
    var pf = document.getElementById('page-files');
    if (!pf) return null;
    try { return { files: JSON.parse(pf.textContent) }; } catch (e) { return null; }
  }

  function buildWorkbench(opts) {
    opts = opts || {};
    var holder = opts.shared ? shared : { session: null };
    if (opts.shared && !opts.sessionOpts) opts.sessionOpts = pageSessionOpts();
    if (!holder.session) holder.session = window.PSSim.createSession(opts.sessionOpts);
    var plan = opts.plan || null;
    var initial = opts.code || '';
    var clearOnSuccess = !!plan;   // guided: a fresh script pane for each step

    var root = el('div', 'wb wb-ise' + (opts.page ? ' wb-page' : ''));

    // ---- title bar ----
    var toolbar = el('div', 'wb-toolbar');
    if (opts.title) toolbar.appendChild(el('span', 'wb-title', opts.title));
    var resetBtn = btn('', plan || opts.onReset ? 'Start over' : 'Reset lab', opts.onReset ? 'Back to the start of this Try it yourself, with a fresh lab server' : 'Put the pretend lab server back the way it started');
    toolbar.appendChild(resetBtn);
    var restoreBtn = null;
    if (!plan && initial) { restoreBtn = btn('', 'Restore code', 'Put the example code back'); toolbar.appendChild(restoreBtn); }
    if (opts.onFree) { var freeBtn = btn('', 'Edit it freely', 'The whole example in the script pane, to change and run as you like'); freeBtn.addEventListener('click', opts.onFree); toolbar.appendChild(freeBtn); }
    if (opts.onGuided) { var gBtn = btn('', 'Type it step by step', 'Back to typing the example one step at a time'); gBtn.addEventListener('click', opts.onGuided); toolbar.appendChild(gBtn); }
    toolbar.appendChild(el('span', 'wb-banner', BANNER));
    if (opts.onClose) {
      var closeBtn = btn('wb-close', 'Close \u2715', 'Close (Esc)');
      closeBtn.addEventListener('click', opts.onClose);
      toolbar.appendChild(closeBtn);
    }

    var grid = el('div', 'wb-grid');
    var mainCol = el('div', 'wb-col wb-col-main'), sideCol = el('div', 'wb-col wb-col-side');
    grid.appendChild(mainCol);
    grid.appendChild(sideCol);

    // ---- script pane ----
    var scriptPane = el('section', 'wb-pane wb-script');
    var runbar = el('div', 'wb-runbar');
    var runBtn = btn('wb-run', '\u25B6 Run Script', 'Run everything in the script pane (F5 or Ctrl+Enter)');
    var selBtn = btn('', 'Run Selection', 'Run the selected text, or the line the cursor is on (F8)');
    var clearScriptBtn = btn('', 'Clear', 'Empty the script pane');
    runbar.appendChild(runBtn);
    runbar.appendChild(selBtn);
    runbar.appendChild(clearScriptBtn);
    runbar.appendChild(el('span', 'wb-runbar-label', plan ? 'Script pane: type here, then Run' : 'Script pane'));
    scriptPane.appendChild(runbar);
    var edWrap = el('div', 'wb-edwrap');
    var gutter = el('pre', 'wb-gutter');
    gutter.setAttribute('aria-hidden', 'true');
    var editor = el('textarea', 'wb-editor');
    editor.spellcheck = false;
    editor.setAttribute('autocapitalize', 'off');
    editor.setAttribute('autocomplete', 'off');
    editor.setAttribute('autocorrect', 'off');
    editor.setAttribute('wrap', 'off');
    editor.setAttribute('aria-label', 'Script pane');
    editor.value = initial;
    edWrap.appendChild(gutter);
    edWrap.appendChild(editor);
    scriptPane.appendChild(edWrap);
    var msgBox = el('div', 'wb-msg');
    msgBox.setAttribute('aria-live', 'polite');
    scriptPane.appendChild(msgBox);
    var keys = el('div', 'wb-keys');
    keys.innerHTML = '<kbd>F5</kbd> or <kbd>Ctrl</kbd>+<kbd>Enter</kbd> runs &middot; <kbd>F8</kbd> runs the selection &middot; <kbd>Tab</kbd> completes (again for the next match) &middot; <kbd>Ctrl</kbd>+<kbd>Space</kbd> lists choices';
    scriptPane.appendChild(keys);
    mainCol.appendChild(scriptPane);

    // ---- console pane ----
    var consolePane = el('section', 'wb-pane wb-console');
    var conLabel = el('div', 'wb-label', 'Console pane');
    conLabel.appendChild(el('span', 'wb-hint', 'Simulated PowerShell: you can type at the prompt too'));
    consolePane.appendChild(conLabel);
    var output = el('div', 'wb-output');
    var outLog = el('pre', 'wb-outlog');
    var conRow = el('div', 'wb-conrow');
    var conPrompt = el('span', 'ps-prompt');
    var conInput = el('input', 'wb-coninput');
    conInput.type = 'text';
    conInput.spellcheck = false;
    conInput.setAttribute('autocomplete', 'off');
    conInput.setAttribute('autocapitalize', 'off');
    conInput.setAttribute('aria-label', 'Console prompt');
    conRow.appendChild(conPrompt);
    conRow.appendChild(conInput);
    output.appendChild(outLog);
    output.appendChild(conRow);
    consolePane.appendChild(output);
    output.addEventListener('mouseup', function () { if (!String(window.getSelection ? window.getSelection() : '')) conInput.focus(); });
    mainCol.appendChild(consolePane);

    // ---- side pane: step / ways / guide, then What this does ----
    var stepBody = null;
    if (opts.guide || plan) {
      var guide = el('section', 'wb-pane wb-guide');
      guide.appendChild(el('div', 'wb-label', plan ? (plan.ways ? 'The task' : 'This step') : (opts.guideLabel || 'Lab steps')));
      var gb = el('div', 'wb-body');
      if (plan) stepBody = gb; else gb.appendChild(opts.guide);
      guide.appendChild(gb);
      sideCol.appendChild(guide);
    }
    var explainPane = el('section', 'wb-pane wb-explain');
    explainPane.appendChild(el('div', 'wb-label', 'What this does'));
    var explainBody = el('div', 'wb-body');
    explainPane.appendChild(explainBody);
    sideCol.appendChild(explainPane);

    root.appendChild(toolbar);
    root.appendChild(grid);

    function session() { return holder.session; }
    function refreshPrompt() { conPrompt.textContent = session().prompt(); }

    // ---- script pane helpers ----
    function updateGutter() {
      var n = editor.value.split('\n').length, s = '';
      for (var i = 1; i <= n; i++) s += i + '\n';
      gutter.textContent = s;
      gutter.scrollTop = editor.scrollTop;
    }
    editor.addEventListener('scroll', function () { gutter.scrollTop = editor.scrollTop; });

    // ---- console output ----
    function show(lines, code, promptBefore) {
      outLog.appendChild(el('span', 'ps-prompt', promptBefore));
      code.replace(/\s+$/, '').split('\n').forEach(function (l, i) {
        if (i > 0) outLog.appendChild(el('span', 'ps-prompt', '>> '));
        outLog.appendChild(el('span', 'ps-echo', l + '\n'));
      });
      lines.forEach(function (l) {
        if (l.cls === 'clear') { outLog.textContent = ''; return; }
        outLog.appendChild(el('span', 'ps-' + l.cls, l.text + '\n'));
      });
      outLog.appendChild(document.createTextNode('\n'));
      refreshPrompt();
      output.scrollTop = output.scrollHeight;
    }
    function greeting() {
      if (!outLog.textContent) outLog.appendChild(el('span', 'ps-banner', 'Windows PowerShell\nCopyright (C) Microsoft Corporation. All rights reserved.\n(Practice console: a pretend lab server, LAB-WEB01.)\n\n'));
      refreshPrompt();
    }

    // ---- message strip under the script pane ----
    function message(kind, text, actions) {
      msgBox.textContent = '';
      msgBox.className = 'wb-msg' + (kind ? ' show ' + kind : '');
      if (!kind) return;
      msgBox.appendChild(el('p', '', text));
      if (actions && actions.length) {
        var bar = el('div', 'wb-msg-actions');
        actions.forEach(function (a) { var b = btn(a.primary ? 'primary' : '', a.label); b.addEventListener('click', a.fn); bar.appendChild(b); });
        msgBox.appendChild(bar);
      }
    }

    // ---- What this does ----
    var last = null;
    function addList(parent, items, liClass) {
      var ul = el('ul');
      items.forEach(function (t) {
        var text = typeof t === 'string' ? t : t.text;
        var li = el('li', liClass ? liClass(t) : '');
        if (/^ {2}/.test(text)) { li.className = 'sub'; text = text.replace(/^\s+/, ''); }
        li.textContent = text;
        ul.appendChild(li);
      });
      parent.appendChild(ul);
    }
    // One statement: a plain list of sentences. Several: a numbered list, one number per line of code.
    function addDescription(parent, d) {
      var groups = d.groups && d.groups.length ? d.groups : [d.lines];
      if (groups.length === 1) { addList(parent, groups[0]); return; }
      var ol = el('ol', 'ex-steps');
      groups.forEach(function (g) {
        var li = el('li');
        li.appendChild(el('span', '', g[0].replace(/^\s+/, '')));
        if (g.length > 1) addList(li, g.slice(1).map(function (t) { return t.replace(/^\s+/, ''); }));
        ol.appendChild(li);
      });
      parent.appendChild(ol);
    }
    function renderExplain() {
      explainBody.textContent = '';
      var E = window.PSExplain;
      var code = editor.value;
      var showPreview = E && code.trim() && (!last || code !== last.code);
      if (showPreview) {
        var d = E.describe(code, session());
        if (d.lines.length) {
          var blk = el('div', 'ex-block');
          blk.appendChild(el('h4', '', 'If you run the script pane'));
          addDescription(blk, d);
          d.notes.forEach(function (n) { blk.appendChild(el('p', 'ex-note', n)); });
          explainBody.appendChild(blk);
        }
      }
      if (last) {
        var b2 = el('div', 'ex-block');
        b2.appendChild(el('h4', '', showPreview ? 'What the last run did' : 'What it did'));
        b2.appendChild(el('div', 'ex-code', last.code.replace(/\s+$/, '')));
        if (!showPreview && E) {
          var d2 = E.describe(last.code, null);
          if (d2.lines.length) addDescription(b2, d2);
        }
        if (last.unsupported) b2.appendChild(el('p', '', 'It uses a command this practice console does not run, so it stopped there. Try that part on your lab VM.'));
        if (last.changes.length) {
          b2.appendChild(el('p', '', 'Changes on the lab server:'));
          addList(b2, last.changes, function (c) { return 'ch-' + c.kind; });
        } else if (!last.unsupported) {
          b2.appendChild(el('p', 'ex-empty', last.whatif
            ? 'Nothing changed: -WhatIf only described the change. Run it again without -WhatIf to do it for real.'
            : 'Nothing on the lab server changed. It only read or showed information.'));
        }
        if (last.errors) b2.appendChild(el('p', 'ex-note', 'It printed ' + (last.errors === 1 ? 'an error' : last.errors + ' errors') + ' in red in the console pane. Read the first line of each: it usually says what went wrong and where.'));
        explainBody.appendChild(b2);
      }
      if (!explainBody.firstChild) {
        explainBody.appendChild(el('p', 'ex-empty', 'Type in the script pane. This pane explains what the code would do before you run it, then what it actually changed on the lab server.'));
      }
    }
    var pending = null;
    function scheduleExplain() { clearTimeout(pending); pending = setTimeout(renderExplain, 200); }

    // ---- guided steps ----
    var stepIndex = 0, revealed = false, waysDone = [];
    function currentStep() { return plan && plan.steps[stepIndex]; }
    function appendOverview() {
      if (!opts.guide) return;
      var d = el('details', 'wb-overview');
      d.appendChild(el('summary', '', 'All steps, as written in the lesson'));
      d.appendChild(opts.guide);
      stepBody.appendChild(d);
    }
    function renderWays() {
      var n = plan.steps.length, left = n - waysDone.filter(Boolean).length;
      var head = el('div', 'wb-step-head');
      head.appendChild(el('span', 'wb-step-count', left ? 'One task, ' + n + ' ways' : 'All ' + n + ' ways done'));
      var bar = el('span', 'wb-progress'); var fill = el('span'); fill.style.width = Math.round((n - left) / n * 100) + '%'; bar.appendChild(fill); head.appendChild(bar);
      stepBody.appendChild(head);
      if (plan.intro) stepBody.appendChild(el('p', 'wb-say', plan.intro));
      stepBody.appendChild(el('p', 'wb-uses', 'It can be done ' + n + ' ways, and all of them give the same result:'));
      var ol = el('ol', 'wb-ways');
      plan.steps.forEach(function (w, i) {
        var li = el('li', (waysDone[i] ? 'done' : '') + (i === stepIndex && left ? ' current' : ''));
        var lab = el('div', 'wb-way-label');
        lab.appendChild(el('strong', '', (waysDone[i] ? '\u2713 ' : '') + 'Way ' + (i + 1) + ': '));
        lab.appendChild(document.createTextNode(w.label));
        li.appendChild(lab);
        li.appendChild(el('code', 'wb-way-code', w.cmd));
        ol.appendChild(li);
      });
      stepBody.appendChild(ol);
      var actions = el('div', 'wb-step-actions');
      if (left) {
        stepBody.appendChild(el('p', 'wb-small', 'Type way ' + (stepIndex + 1) + ' in the script pane and press Run. Then the others, in any order.'));
        var sk = btn('', 'Skip this way \u203A'); sk.addEventListener('click', function () { waysDone[stepIndex] = waysDone[stepIndex] || 'skipped'; nextWay(); renderStep(); editor.focus(); }); actions.appendChild(sk);
      } else {
        stepBody.appendChild(el('p', 'wb-note', plan.doneText));
        var again = btn('', 'Start over'); again.addEventListener('click', function () { resetLab(); }); actions.appendChild(again);
      }
      if (!left && opts.nextHref) { var a = el('a', 'btn btn-primary', opts.nextLabel || 'Next'); a.href = opts.nextHref; actions.appendChild(a); }
      stepBody.appendChild(actions);
    }
    function nextWay() {
      for (var i = 0; i < plan.steps.length; i++) if (!waysDone[i]) { stepIndex = i; return; }
      stepIndex = plan.steps.length;
    }
    function renderStep() {
      if (!stepBody) return;
      stepBody.textContent = '';
      if (plan.ways) { renderWays(); return; }
      var total = plan.steps.length;
      var head = el('div', 'wb-step-head');
      if (stepIndex >= total) {
        head.appendChild(el('span', 'wb-step-count', plan.doneTitle || 'Lab complete'));
        stepBody.appendChild(head);
        stepBody.appendChild(el('p', 'wb-say', plan.doneText || 'You finished every step of this lab. Keep experimenting in the script pane, or move on.'));
        var nav = el('div', 'wb-step-actions');
        var again = btn('', 'Start over'); again.addEventListener('click', function () { resetLab(); }); nav.appendChild(again);
        if (opts.nextHref) { var a = el('a', 'btn btn-primary', opts.nextLabel || 'Next lesson'); a.href = opts.nextHref; nav.appendChild(a); }
        stepBody.appendChild(nav);
        appendOverview();
        return;
      }
      var st = currentStep();
      head.appendChild(el('span', 'wb-step-count', 'Step ' + (stepIndex + 1) + ' of ' + total));
      if (st.vm) head.appendChild(el('span', 'wb-tag', 'On your lab VM'));
      else if (st.think) head.appendChild(el('span', 'wb-tag', 'Think about it'));
      var bar = el('span', 'wb-progress'); var fill = el('span'); fill.style.width = Math.round(stepIndex / total * 100) + '%'; bar.appendChild(fill); head.appendChild(bar);
      stepBody.appendChild(head);
      stepBody.appendChild(el('p', 'wb-say', st.say));
      if (!st.think && window.PSExplain) {
        var tp = window.PSExplain.stepTopic(st.cmd);
        var uses = el('p', 'wb-uses');
        uses.appendChild(document.createTextNode('You\u2019ll use '));
        uses.appendChild(el('code', '', tp.name));
        if (tp.desc) uses.appendChild(document.createTextNode(': ' + tp.desc));
        stepBody.appendChild(uses);
      }
      if (revealed || plan.showCode) {
        if (st.cmd) { var pre = el('pre', 'wb-answer'); pre.textContent = st.cmd; stepBody.appendChild(pre); stepBody.appendChild(el('p', 'wb-small', 'Type it yourself in the script pane and press Run: typing it is how it sticks.')); }
        if (st.think && st.note) stepBody.appendChild(el('p', 'wb-note', st.note));
      }
      var actions = el('div', 'wb-step-actions');
      var back = btn('', '\u2039 Back'); back.disabled = stepIndex === 0; back.addEventListener('click', function () { goStep(stepIndex - 1); });
      actions.appendChild(back);
      if (st.think) {
        if (st.note && !revealed) { var sa = btn('', 'Show answer'); sa.addEventListener('click', function () { revealed = true; renderStep(); }); actions.appendChild(sa); }
        var nx = btn('primary', 'Next step \u203A'); nx.addEventListener('click', function () { goStep(stepIndex + 1); editor.focus(); }); actions.appendChild(nx);
      } else {
        if (!revealed && !plan.showCode) { var sm = btn('', 'Show me'); sm.addEventListener('click', function () { revealed = true; renderStep(); editor.focus(); }); actions.appendChild(sm); }
        var sk2 = btn('', 'Skip \u203A'); sk2.addEventListener('click', function () { goStep(stepIndex + 1); editor.focus(); }); actions.appendChild(sk2);
      }
      stepBody.appendChild(actions);
      appendOverview();
    }
    function goStep(i) { stepIndex = Math.max(0, Math.min(plan.steps.length, i)); revealed = false; renderStep(); }

    function friendly(r) {
      if (r.kind === 'syntax') return 'That isn\u2019t valid PowerShell yet, so nothing ran. PowerShell says: ' + r.message.split('\n')[0] + ' Check for a missing quote, bracket or brace.';
      if (r.kind === 'unknown') return 'PowerShell doesn\u2019t know a command called ' + r.name + ', so nothing ran.' + (r.suggestion ? ' Did you mean ' + r.suggestion + '?' : ' Check the spelling, or type a few letters and press Tab.');
      if (r.kind === 'close') return r.message + ' Nothing ran yet.';
      if (r.kind === 'different') return 'That\u2019s valid PowerShell, but it isn\u2019t this step, so it didn\u2019t run. This step uses ' + r.topic.name + (r.topic.desc ? ' (' + r.topic.desc.replace(/\.$/, '').toLowerCase() + ')' : '') + '.';
      return '';
    }

    // ---- running ----
    // source: 'script' (script pane), 'selection' (F8), or 'console' (typed at the prompt)
    function attempt(code, source) {
      closeMenu();
      if (!code.trim()) return;
      var E = window.PSExplain;
      function after() { if (clearOnSuccess && source === 'script') { editor.value = ''; updateGutter(); } }
      if (!E) { doRun(code); return; }
      var pre = E.checkStep(code, (plan && !plan.ways && stepIndex < plan.steps.length) ? currentStep() : null, session());
      if (!plan) {
        // Free editing works like the ISE: whatever you run, runs. A misspelled command gets a gentle hint.
        message(pre.kind === 'unknown' && pre.suggestion ? 'info' : '', pre.kind === 'unknown' && pre.suggestion ? 'PowerShell doesn\u2019t know ' + pre.name + '. Did you mean ' + pre.suggestion + '?' : '');
        doRun(code);
        return;
      }
      if (pre.kind === 'syntax' || pre.kind === 'unknown') {
        if (source === 'console') { doRun(code); return; }   // the console shows PowerShell's own red error
        message('bad', friendly(pre));
        return;
      }
      if (plan && plan.ways) {
        var lit = function (t) { return t.toLowerCase().replace(/["']/g, '').replace(/\s+/g, ''); };
        var hit = -1;
        plan.steps.forEach(function (w, i) { if (hit < 0 && lit(w.cmd) === lit(code)) hit = i; });
        if (hit < 0) {
          var matches = [];
          plan.steps.forEach(function (w, i) { if (E.checkStep(code, w, session()).kind === 'match') matches.push(i); });
          var short = wayLabel(code) === 'short spelling, using aliases';
          matches.forEach(function (i) { if (hit < 0 && (wayLabel(plan.steps[i].cmd) === 'short spelling, using aliases') === short) hit = i; });
          if (hit < 0) matches.forEach(function (i) { if (hit < 0 && !waysDone[i]) hit = i; });
          if (hit < 0 && matches.length) hit = matches[0];
        }
        if (hit < 0) {
          if (source === 'console') { doRun(code); return; }
          var cur = plan.steps[Math.min(stepIndex, plan.steps.length - 1)];
          var r0 = E.checkStep(code, cur, session());
          message('warn', (r0.kind === 'close' ? r0.message + ' ' : 'That\u2019s valid PowerShell, but it isn\u2019t one of the ' + plan.steps.length + ' ways listed in the side pane. ') + 'Nothing ran yet.', [
            { label: 'Run it anyway', fn: function () { doRun(code); } }
          ]);
          return;
        }
        var already = waysDone[hit] === true;
        waysDone[hit] = true;
        doRun(code);
        nextWay();
        var leftNow = plan.steps.length - waysDone.filter(Boolean).length;
        message('ok', '\u2713 That\u2019s way ' + (hit + 1) + ' (' + plan.steps[hit].label.replace(/\.$/, '') + ').' +
          (already ? ' You\u2019ve done that one already.' : '') +
          (leftNow ? ' Same result, different way of writing it. Now try way ' + (stepIndex + 1) + '.' : ' That was the last one: same result every time.'));
        after();
        renderStep();
        renderExplain();
        return;
      }
      if (plan && stepIndex < plan.steps.length) {
        var st = currentStep();
        var r = E.checkStep(code, st, session());
        if (r.kind === 'match') {
          doRun(code);
          message('ok', '\u2713 Step ' + (stepIndex + 1) + ' done.' + (st.note ? ' ' + st.note : ''));
          after();
          goStep(stepIndex + 1);
          renderExplain();
          return;
        }
        if ((r.kind === 'close' || r.kind === 'different') && source !== 'console') {
          message('warn', friendly(r), [
            { label: 'Run it anyway', fn: function () { doRun(code); } },
            { label: 'Show me', fn: function () { revealed = true; renderStep(); editor.focus(); } }
          ]);
          return;
        }
      }
      message('');
      doRun(code);
    }

    function doRun(code) {
      var promptBefore = session().prompt();
      var before = session().snapshot ? session().snapshot() : null;
      var lines;
      try { lines = session().run(code); }
      catch (e) { lines = [{ text: 'The practice console hit a problem: ' + e.message, cls: 'err' }]; }
      show(lines, code, promptBefore);
      var afterSnap = session().snapshot ? session().snapshot() : null;
      last = {
        code: code,
        changes: window.PSExplain ? window.PSExplain.changes(before, afterSnap) : [],
        errors: lines.filter(function (l) { return l.cls === 'err'; }).length,
        unsupported: lines.some(function (l) { return l.cls === 'note' && /practice console/.test(l.text); }),
        whatif: lines.some(function (l) { return /^What if:/.test(l.text); })
      };
      renderExplain();
    }
    function runScript() { attempt(editor.value, 'script'); editor.focus(); }
    function runSelection() {
      var s = editor.selectionStart, e = editor.selectionEnd, v = editor.value, code;
      if (e > s) code = v.substring(s, e);
      else { var a = v.lastIndexOf('\n', s - 1) + 1, b = v.indexOf('\n', s); code = v.substring(a, b < 0 ? v.length : b); }
      attempt(code, 'selection');
      editor.focus();
    }

    // ---- completion (script pane) ----
    var cycle = null;
    var menu = null, menuItems = [], menuSel = 0, menuCtx = null;
    function applyChoice(start, end, text) {
      var v = editor.value;
      editor.value = v.substring(0, start) + text + v.substring(end);
      var caret = start + text.length;
      editor.selectionStart = editor.selectionEnd = caret;
      updateGutter();
      return caret;
    }
    function tabComplete(backwards) {
      var E = window.PSExplain;
      if (!E) return false;
      if (cycle && editor.value === cycle.value && editor.selectionStart === cycle.caret) {
        cycle.index = (cycle.index + (backwards ? -1 : 1) + cycle.items.length) % cycle.items.length;
        var t = cycle.items[cycle.index].text;
        cycle.caret = applyChoice(cycle.start, cycle.end, t);
        cycle.end = cycle.start + t.length;
        cycle.value = editor.value;
        scheduleExplain();
        return true;
      }
      var before = editor.value.substring(0, editor.selectionStart);
      if (!/\S$/.test(before)) return false;   // nothing typed before the cursor: Tab indents
      var r = E.complete(editor.value, editor.selectionStart, session());
      if (!r.items.length) return false;
      var first = backwards ? r.items.length - 1 : 0;
      var text = r.items[first].text;
      var caret = applyChoice(r.start, r.end, text);
      cycle = { start: r.start, end: r.start + text.length, items: r.items, index: first, value: editor.value, caret: caret };
      scheduleExplain();
      return true;
    }
    function closeMenu() { if (menu && menu.parentNode) menu.parentNode.removeChild(menu); menu = null; }
    function drawMenu() {
      Array.prototype.forEach.call(menu.querySelectorAll('li[data-i]'), function (li) {
        var on = +li.getAttribute('data-i') === menuSel;
        li.className = on ? 'sel' : '';
        li.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on && li.scrollIntoView) li.scrollIntoView({ block: 'nearest' });
      });
    }
    function openMenu() {
      var E = window.PSExplain;
      if (!E) return;
      closeMenu();
      var r = E.complete(editor.value, editor.selectionStart, session());
      menuCtx = r; menuItems = r.items.slice(0, 200); menuSel = 0;
      menu = el('ul', 'wb-menu');
      menu.setAttribute('role', 'listbox');
      if (!menuItems.length) {
        menu.appendChild(el('li', 'wb-menu-head', 'No matches for "' + r.word + '". Try fewer letters.'));
      } else {
        menu.appendChild(el('li', 'wb-menu-head', menuItems.length + ' choice' + (menuItems.length === 1 ? '' : 's') + ': arrows to move, Enter or Tab to pick, Esc to close'));
        menuItems.forEach(function (it, i) {
          var li = el('li');
          li.setAttribute('data-i', i);
          li.setAttribute('role', 'option');
          li.appendChild(el('span', '', it.label || it.text));
          li.appendChild(el('span', 'kind', it.kind || ''));
          li.addEventListener('mousedown', function (e) { e.preventDefault(); menuSel = i; pickMenu(); });
          menu.appendChild(li);
        });
      }
      scriptPane.appendChild(menu);
      if (menuItems.length) drawMenu();
    }
    function pickMenu() {
      if (!menu || !menuItems.length) { closeMenu(); return; }
      applyChoice(menuCtx.start, menuCtx.end, menuItems[menuSel].text);
      closeMenu();
      cycle = null;
      scheduleExplain();
      editor.focus();
    }

    editor.addEventListener('keydown', function (e) {
      if (menu) {
        if (e.key === 'ArrowDown') { e.preventDefault(); menuSel = Math.min(menuItems.length - 1, menuSel + 1); drawMenu(); return; }
        if (e.key === 'ArrowUp') { e.preventDefault(); menuSel = Math.max(0, menuSel - 1); drawMenu(); return; }
        if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickMenu(); return; }
        if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeMenu(); return; }
        closeMenu();
      }
      if (e.ctrlKey && (e.key === ' ' || e.code === 'Space')) { e.preventDefault(); openMenu(); return; }
      if (e.key === 'F5' || ((e.ctrlKey || e.metaKey) && e.key === 'Enter')) { e.preventDefault(); runScript(); return; }
      if (e.key === 'F8') { e.preventDefault(); runSelection(); return; }
      if (e.key === 'Tab') {
        e.preventDefault();
        if (!tabComplete(e.shiftKey) && !e.shiftKey) {
          var s = editor.selectionStart, en = editor.selectionEnd;
          editor.value = editor.value.substring(0, s) + '    ' + editor.value.substring(en);
          editor.selectionStart = editor.selectionEnd = s + 4;
          updateGutter();
        }
        return;
      }
      // Enter is a plain new line, as in the ISE script pane.
    });
    editor.addEventListener('input', function () { cycle = null; updateGutter(); scheduleExplain(); });
    editor.addEventListener('blur', function () { setTimeout(closeMenu, 150); });

    // ---- console prompt: type and press Enter, like the ISE console pane ----
    var history = [], hIndex = -1, draft = '', pendingLines = [], pendingNodes = [];
    conInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        var text = pendingLines.concat([conInput.value]).join('\n');
        if (!balanced(text) && !e.ctrlKey) {
          // unfinished: keep collecting lines, like >> in PowerShell
          var p = el('span', 'ps-prompt', pendingLines.length ? '>> ' : session().prompt());
          var t = el('span', 'ps-echo', conInput.value + '\n');
          outLog.appendChild(p); outLog.appendChild(t);
          pendingNodes.push(p, t);
          pendingLines.push(conInput.value);
          conPrompt.textContent = '>> ';
          conInput.value = '';
          return;
        }
        pendingNodes.forEach(function (n) { if (n.parentNode) n.parentNode.removeChild(n); });
        pendingNodes = []; pendingLines = [];
        conInput.value = '';
        if (!text.trim()) { outLog.appendChild(el('span', 'ps-prompt', session().prompt() + '\n')); refreshPrompt(); return; }
        if (history[history.length - 1] !== text) history.push(text);
        hIndex = -1;
        attempt(text, 'console');
        refreshPrompt();
        output.scrollTop = output.scrollHeight;
        return;
      }
      if (e.key === 'Tab') {
        e.preventDefault();
        var E = window.PSExplain;
        if (!E) return;
        var r = E.complete(conInput.value, conInput.selectionStart, session());
        if (r.items.length) {
          var v = conInput.value;
          conInput.value = v.substring(0, r.start) + r.items[0].text + v.substring(r.end);
          conInput.selectionStart = conInput.selectionEnd = r.start + r.items[0].text.length;
        }
        return;
      }
      if ((e.key === 'ArrowUp' || e.key === 'ArrowDown') && history.length) {
        e.preventDefault();
        if (e.key === 'ArrowUp') { if (hIndex === -1) { draft = conInput.value; hIndex = history.length; } hIndex = Math.max(0, hIndex - 1); conInput.value = history[hIndex]; }
        else if (hIndex !== -1) { hIndex++; if (hIndex >= history.length) { hIndex = -1; conInput.value = draft; } else conInput.value = history[hIndex]; }
      }
      if (e.key === 'Escape') { e.stopPropagation(); conInput.value = ''; }
    });

    runBtn.addEventListener('click', runScript);
    selBtn.addEventListener('click', runSelection);
    clearScriptBtn.addEventListener('click', function () { editor.value = ''; updateGutter(); scheduleExplain(); editor.focus(); });
    function resetLab() {
      holder.session = window.PSSim.createSession(opts.sessionOpts);
      outLog.textContent = '';
      outLog.appendChild(el('span', 'ps-note', 'The pretend lab server is back the way it started.\n\n'));
      last = null;
      message('');
      refreshPrompt();
      if (plan) { waysDone = []; goStep(0); editor.value = ''; updateGutter(); }
      renderExplain();
    }
    resetBtn.addEventListener('click', opts.onReset || resetLab);
    if (restoreBtn) restoreBtn.addEventListener('click', function () { editor.value = initial; updateGutter(); editor.focus(); scheduleExplain(); });

    greeting();
    updateGutter();
    renderExplain();
    if (plan) renderStep();

    return {
      root: root,
      editor: editor,
      consoleInput: conInput,
      run: runScript,
      setCode: function (c) { initial = c; editor.value = c; updateGutter(); scheduleExplain(); },
      step: function () { return stepIndex; },
      messageText: function () { return msgBox.textContent; },
      stepText: function () { return stepBody ? stepBody.textContent : ''; },
      menuOpen: function () { return !!menu; },
      closeMenu: closeMenu,
      explainText: function () { renderExplain(); return explainBody.textContent; },
      outputText: function () { return outLog.textContent; }
    };
  }

  // Turn an example into steps: one per statement, using the comment above it as the step's words.
  function planFromCode(code) {
    var steps = [], acc = '', say = '', inBlock = false;
    code.replace(/\r/g, '').split('\n').forEach(function (ln) {
      var t = ln.trim();
      if (!acc) {
        if (inBlock) { if (/#>/.test(t)) inBlock = false; return; }
        if (/^<#/.test(t)) { if (!/#>/.test(t)) inBlock = true; return; }
        if (!t) return;
        if (/^#/.test(t)) { var c = t.replace(/^#+\s*/, ''); if (c) say = say ? say + ' ' + c : c; return; }
      }
      acc = acc ? acc + '\n' + ln : ln.replace(/^\s+/, '');
      if (balanced(acc) && !/[|`,]\s*(#.*)?$/.test(acc.replace(/\s+$/, ''))) {
        var cmd = acc.replace(/\s+#[^'"\n]*$/, '').replace(/\s+$/, '');
        steps.push({ say: say || 'Type this line of the example.', cmd: cmd, comment: say });
        acc = ''; say = '';
      }
    });
    if (acc.trim()) steps.push({ say: say || 'Type this line of the example.', cmd: acc.replace(/\s+$/, '') });
    return steps;
  }

  // Several lines that each give the same result are "more than one way": one task, tried each way.
  function waysPlan(steps) {
    if (steps.length < 2 || steps.length > 5 || !window.PSSim || !window.PSExplain) return null;
    var outs = steps.map(function (st) {
      if (/^\s*\$\w+\s*=/.test(st.cmd)) return null;   // assignments set up later lines
      try { return window.PSSim.createSession().run(st.cmd).map(function (l) { return l.cls + ':' + l.text; }).join('\n'); }
      catch (e) { return null; }
    });
    if (outs.some(function (o) { return !o || /^(err|note):/m.test(o); })) return null;
    if (outs.some(function (o) { return o !== outs[0]; })) return null;
    var d = window.PSExplain.describe(steps[0].cmd, null);
    var intro = (d.groups && d.groups[0] ? d.groups[0] : d.lines).map(function (t) { return t.replace(/^\s+/, ''); })
      .map(function (t) { return t.replace(/\s*\([^()]*is an alias for[^()]*\)/g, ''); }).join(' ');
    return {
      ways: true, showCode: true, intro: 'What it does: ' + intro,
      doneText: 'Every way gave the same result. Pick the one you find easiest to read. In scripts other people will read, use the full command names.',
      steps: steps.map(function (st) { return { cmd: st.cmd, label: st.comment || wayLabel(st.cmd) }; })
    };
  }
  function wayLabel(cmd) {
    var E = window.PSExplain, words = E.readWords(cmd), aliased = false;
    words.forEach(function (p) { p.forEach(function (w) { var a = window.PSSim.aliases[String(w[0]).toLowerCase()]; if (a && a.toLowerCase() !== String(w[0]).toLowerCase()) aliased = true; }); });
    if (aliased) return 'short spelling, using aliases';
    if (/\.Where\(|\.ForEach\(/i.test(cmd)) return 'a method on the collection';
    if (/\$PSItem/i.test(cmd)) return 'a script block with $PSItem, the long name for $_';
    if (/\{\s*\$_\./.test(cmd)) return 'a script block, with $_ as the current object';
    if (/-f\s/.test(cmd) && /\{\d\}/.test(cmd)) return 'the -f format operator, filling in {0} and {1}';
    if (/^\s*"[^"]*\$/.test(cmd)) return 'a double-quoted string with the variables inside';
    if (/['"]\s*\+\s*\$|\$\w+\s*\+\s*['"]/.test(cmd)) return 'joining pieces of text with +';
    if (/^\s*@\(.*\)\.Count/i.test(cmd)) return 'the Count property, with @( ) so even one result counts';
    if (/^\s*\(.*Measure-Object.*\)\.Count/i.test(cmd)) return 'Measure-Object, then its Count';
    if (/^\s*\(.*\)\.Count/i.test(cmd)) return 'the Count property of the results';
    if (/Where-Object\s+\w+\s+-/i.test(cmd)) return 'full command names, simple Where-Object syntax';
    return 'full command names';
  }

  // ---- overlay for lesson pages ----
  var overlay = null, overlayWb = null, lastFocus = null;
  function openOverlay(code, mode) {
    if (!overlay) {
      lastFocus = document.activeElement;
      overlay = el('div', 'tryit-overlay');
      overlay.setAttribute('role', 'dialog');
      overlay.setAttribute('aria-modal', 'true');
      overlay.setAttribute('aria-label', 'Try it yourself');
      document.body.appendChild(overlay);
      document.body.classList.add('tryit-open');
    }
    overlay.textContent = '';
    var steps = planFromCode(code);
    var labHref = document.body.getAttribute('data-lab-href');
    var ways = mode !== 'free' ? waysPlan(steps) : null;
    if (ways) {
      overlayWb = buildWorkbench({
        shared: true, title: 'Try it yourself', onClose: closeOverlay, plan: ways,
        nextHref: labHref, nextLabel: 'Open today\u2019s lab \u203A',
        onFree: function () { openOverlay(code, 'free'); }
      });
    } else if (mode !== 'free' && steps.length) {
      overlayWb = buildWorkbench({
        shared: true, title: 'Try it yourself', onClose: closeOverlay,
        plan: { steps: steps, showCode: true, doneTitle: 'Example done',
                doneText: 'You typed the whole example. Change something and run it again, or open today\u2019s lab.' },
        nextHref: labHref, nextLabel: 'Open today\u2019s lab \u203A',
        onFree: function () { openOverlay(code, 'free'); }
      });
    } else {
      overlayWb = buildWorkbench({ code: code, onClose: closeOverlay, shared: true, title: 'Try it yourself',
        onGuided: steps.length ? function () { openOverlay(code, 'guided'); } : null,
        onReset: function () { shared.session = null; openOverlay(code, steps.length ? 'guided' : 'free'); } });
    }
    overlay.appendChild(overlayWb.root);
    overlayWb.editor.focus();
    // Nothing runs until you press Run Script or Run Selection, as in the ISE.
  }
  function closeOverlay() {
    if (!overlay) return;
    overlay.parentNode.removeChild(overlay);
    overlay = null; overlayWb = null;
    document.body.classList.remove('tryit-open');
    if (lastFocus) lastFocus.focus();
  }
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && overlay && !(overlayWb && overlayWb.menuOpen())) closeOverlay();
  });

  function addButtons() {
    var blocks = document.querySelectorAll('.lesson .language-powershell');
    Array.prototype.forEach.call(blocks, function (block) {
      var code = block.querySelector('code') || block.querySelector('pre');
      if (!code) return;
      var text = code.textContent;
      // Skip snippets that aren't runnable code: help-block fragments and console transcripts.
      if (/^\s*\.[A-Z]{3,}/.test(text) || /^\s*(\[[^\]]+\]: )?PS [A-Z]:\\[^>]*>/m.test(text)) return;
      if (block.classList.contains('no-try')) return;
      var b = btn('tryit-open-btn', 'Try it yourself \u203A');
      b.addEventListener('click', function () { openOverlay(code.textContent.replace(/\n$/, '')); });
      block.parentNode.insertBefore(b, block.nextSibling);
    });
  }

  // ---- lab pages and the practice page ----
  function mountWorkbenches() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-workbench]'), function (host) {
      var src = host.querySelector('.wb-guide-src');
      var guide = null;
      if (src) { guide = el('div'); while (src.firstChild) guide.appendChild(src.firstChild); src.parentNode.removeChild(src); }
      var plan = null, sessionOpts = null;
      var pj = host.querySelector('script.wb-plan');
      if (pj) {
        try { plan = JSON.parse(pj.textContent); } catch (e) { plan = null; }
        if (plan) sessionOpts = { user: plan.user, cwd: plan.start, files: plan.files };
      }
      var sj = host.querySelector('script.wb-session');
      if (!plan && sj) {
        try { var so = JSON.parse(sj.textContent); sessionOpts = { user: so.user, cwd: so.start, files: so.files }; } catch (e2) { sessionOpts = null; }
      }
      var wb = buildWorkbench({
        guide: guide, guideLabel: host.getAttribute('data-guide-label') || 'Lab steps',
        title: host.getAttribute('data-title') || '', page: host.hasAttribute('data-fixed-height'),
        plan: plan, sessionOpts: sessionOpts,
        nextHref: host.getAttribute('data-next-href'), nextLabel: host.getAttribute('data-next-label')
      });
      host.appendChild(wb.root);
      if (guide) Array.prototype.forEach.call(guide.querySelectorAll('[data-try]'), function (a) {
        a.addEventListener('click', function (e) {
          e.preventDefault();
          wb.setCode(a.getAttribute('data-try'));
          wb.editor.focus();
        });
      });
      host.workbench = wb;
    });
  }

  function init() { addButtons(); mountWorkbenches(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
  window.PSWorkbench = { build: buildWorkbench };
})();
