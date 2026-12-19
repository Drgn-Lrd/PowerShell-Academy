/*
  explain.js - the "What this does" pane and tab completion for the practice console.

  PSExplain.describe(code, session)  -> plain-English lines saying what the code would do
  PSExplain.changes(before, after)   -> what actually changed on the pretend lab server
  PSExplain.complete(text, pos, session, cycleState) -> completion choices for Tab and Ctrl+Space

  It reads command descriptions from window.PSRef (built from content/appendix/reference.json)
  and aliases from window.PSSim. It's a teaching aid: it reads the code the way a person
  would, so for unusual code it falls back to a short description of each command.
*/
(function (root) {
  'use strict';

  function ref() { return root.PSRef || { commands: [] }; }
  function sim() { return root.PSSim || { aliases: {} }; }

  var byName = null;
  function lookup(name) {
    if (!byName) {
      byName = {};
      ref().commands.forEach(function (c) { byName[c.name.toLowerCase()] = c; });
    }
    return byName[String(name).toLowerCase()] || null;
  }
  function resolveAlias(name) {
    var a = sim().aliases || {};
    var full = a[String(name).toLowerCase()];
    return full || null;
  }

  // ------------------------------------------------------------------
  //  A small reader: statements -> pipelines -> elements -> words
  // ------------------------------------------------------------------
  function readWords(src) {
    // Splits into statements (newline or ;) of pipeline elements (|) of words.
    var stmts = [], pipe = [], words = [], cur = '', depth = 0, i = 0, q = null;
    function pushWord() { if (cur !== '') { words.push(cur); cur = ''; } }
    function pushElem() { pushWord(); if (words.length) pipe.push(words); words = []; }
    function pushStmt() { pushElem(); if (pipe.length) stmts.push(pipe); pipe = []; }
    while (i < src.length) {
      var c = src.charAt(i);
      if (q) {
        cur += c;
        if (c === '`' && q === '"') { cur += src.charAt(i + 1); i += 2; continue; }
        if (c === q) { if (src.charAt(i + 1) === q) { cur += q; i += 2; continue; } q = null; }
        i++; continue;
      }
      if (c === "'" || c === '"') { q = c; cur += c; i++; continue; }
      if (depth === 0 && c === '#') { while (i < src.length && src.charAt(i) !== '\n') i++; continue; }
      if (c === '<' && src.charAt(i + 1) === '#') { var end = src.indexOf('#>', i + 2); i = end < 0 ? src.length : end + 2; continue; }
      if (c === '{' || c === '(' || c === '[') { depth++; cur += c; i++; continue; }
      if (c === '}' || c === ')' || c === ']') { depth = Math.max(0, depth - 1); cur += c; i++; continue; }
      if (depth > 0) { cur += c; i++; continue; }
      if (c === '`' && src.charAt(i + 1) === '\n') { i += 2; continue; }
      if (c === '|') { pushElem(); i++; while (/\s/.test(src.charAt(i))) i++; continue; }
      if (c === '\n' || c === ';') {
        // a line ending in | continues on the next line
        pushWord();
        var tail = src.substring(0, i).replace(/\s+$/, '').slice(-1);
        if (c === '\n' && (tail === '|' || tail === ',') && (words.length || pipe.length)) { i++; continue; }
        pushStmt(); i++; continue;
      }
      if (c === ' ' || c === '\t' || c === '\r') { pushWord(); i++; continue; }
      cur += c; i++;
    }
    pushStmt();
    // "Name, Length" is one argument: join words split around commas
    stmts.forEach(function (pipe) {
      pipe.forEach(function (ws, n) {
        var merged = [];
        ws.forEach(function (w) {
          if (merged.length && (/,$/.test(merged[merged.length - 1]) || /^,/.test(w))) merged[merged.length - 1] += w;
          else merged.push(w);
        });
        pipe[n] = merged;
      });
    });
    return stmts;
  }

  function unquote(w) {
    if (!w) return w;
    if ((w.charAt(0) === "'" && w.slice(-1) === "'") || (w.charAt(0) === '"' && w.slice(-1) === '"')) return w.slice(1, -1);
    return w;
  }

  // Positional parameters, in order, for the commands we explain.
  var POSITION = {
    'get-childitem': ['Path', 'Filter'], 'get-item': ['Path'], 'test-path': ['Path'], 'new-item': ['Path'], 'mkdir': ['Path'],
    'copy-item': ['Path', 'Destination'], 'move-item': ['Path', 'Destination'], 'rename-item': ['Path', 'NewName'],
    'remove-item': ['Path'], 'get-content': ['Path'], 'set-content': ['Path', 'Value'], 'add-content': ['Path', 'Value'],
    'out-file': ['FilePath'], 'get-filehash': ['Path'], 'set-location': ['Path'], 'join-path': ['Path', 'ChildPath'], 'split-path': ['Path'],
    'get-service': ['Name'], 'start-service': ['Name'], 'stop-service': ['Name'], 'restart-service': ['Name'], 'set-service': ['Name'],
    'get-process': ['Name'], 'stop-process': ['Name'], 'where-object': ['Property', 'Value'], 'foreach-object': ['Process'],
    'select-object': ['Property'], 'sort-object': ['Property'], 'measure-object': ['Property'], 'group-object': ['Property'],
    'format-table': ['Property'], 'format-list': ['Property'], 'format-wide': ['Property'], 'export-csv': ['Path'], 'import-csv': ['Path'],
    'test-connection': ['ComputerName'], 'test-wsman': ['ComputerName'], 'invoke-command': ['ScriptBlock'], 'get-help': ['Name'],
    'get-command': ['Name'], 'get-alias': ['Name'], 'select-string': ['Pattern', 'Path'], 'write-host': ['Object'], 'write-output': ['InputObject'],
    'write-warning': ['Message'], 'get-date': ['Date'], 'start-sleep': ['Seconds'], 'get-itemproperty': ['Path', 'Name'],
    'measure-command': ['Expression'], 'tee-object': ['FilePath'], 'get-ciminstance': ['ClassName'], 'convertto-html': ['Property'],
    'get-variable': ['Name'], 'compare-object': ['ReferenceObject', 'DifferenceObject']
  };
  var COMMON = ['WhatIf', 'Confirm', 'ErrorAction', 'ErrorVariable', 'Verbose', 'OutVariable', 'WarningAction', 'PassThru'];
  var SWITCHES = /^(recurse|force|file|directory|whatif|confirm|descending|quiet|unique|autosize|notypeinformation|sum|average|maximum|minimum|passthru|raw|wrap|append|simplematch|casesensitive|leaf|parent|examples|full|online|showwindow|verbose|noelement|includeequal|usebasicparsing|wait|paging|list|nonewline)$/i;

  function paramNames(cmdLower) {
    var c = lookup(cmdLower);
    var names = c ? c.params.map(function (p) { return p[0]; }).filter(function (n) { return /^[A-Za-z]/.test(n); }) : [];
    return names.concat(COMMON.filter(function (n) { return names.indexOf(n) < 0; }));
  }

  // Turn one pipeline element's words into { cmd, typed, alias, named, pos }
  function bind(words) {
    var typed = words[0], lc = typed.toLowerCase(), alias = null;
    var full = resolveAlias(lc);
    if (full && full.toLowerCase() !== lc) { alias = typed; lc = full.toLowerCase(); }
    var known = paramNames(lc), named = {}, pos = [];
    var splats = [];
    for (var i = 1; i < words.length; i++) {
      var w = words[i];
      if (/^@[A-Za-z_]\w*$/.test(w)) { splats.push('$' + w.substr(1)); continue; }
      var m = /^-([A-Za-z][\w]*)(:(.*))?$/.exec(w);
      if (m && !/^-\d/.test(w)) {
        var given = m[1], name = given;
        var hits = known.filter(function (k) { return k.toLowerCase().indexOf(given.toLowerCase()) === 0; });
        var exact = known.filter(function (k) { return k.toLowerCase() === given.toLowerCase(); });
        if (exact.length) name = exact[0]; else if (hits.length === 1) name = hits[0];
        if (m[3] !== undefined) { named[name.toLowerCase()] = m[3]; continue; }
        if (SWITCHES.test(name) || i + 1 >= words.length || (/^-[A-Za-z]/.test(words[i + 1]) && !/^-\d/.test(words[i + 1]))) { named[name.toLowerCase()] = true; continue; }
        named[name.toLowerCase()] = words[++i];
        continue;
      }
      pos.push(w);
    }
    var order = POSITION[lc] || [];
    var posUsed = 0;
    order.forEach(function (p) {
      if (named[p.toLowerCase()] === undefined && posUsed < pos.length) named[p.toLowerCase()] = pos[posUsed++];
    });
    var c = lookup(lc);
    return { cmd: c ? c.name : (full || typed), lc: lc, typed: typed, alias: alias, named: named, extra: pos.slice(posUsed), ref: c, splats: splats };
  }

  // ------------------------------------------------------------------
  //  Describe
  // ------------------------------------------------------------------
  function V(b, n) { var v = b.named[n.toLowerCase()]; return v === undefined ? undefined : v; }
  function has(b, n) { return b.named[n.toLowerCase()] !== undefined; }
  function txt(v) { return unquote(String(v)); }

  function pathInfo(session, p) {
    if (!session || p === undefined || p === true) return { full: p, exists: null };
    var raw = txt(p);
    if (/^\$/.test(raw) || /[*?]/.test(raw) || /^[A-Za-z]+:\\?$/.test(raw) && !/^[A-Za-z]:/.test(raw)) return { full: raw, exists: null };
    if (/^(cert|env|hklm|hkcu):/i.test(raw)) return { full: raw, exists: null };
    var full;
    try { full = session.resolvePath(raw); } catch (e) { return { full: raw, exists: null }; }
    var nd = session.fs ? session.fs[full.toLowerCase()] : null;
    return { full: full, exists: !!nd, isDir: nd ? nd.type === 'dir' : null };
  }
  function showPath(session, p, notes) {
    var info = pathInfo(session, p);
    if (info.exists === false) notes.push(info.full + " doesn't exist on the lab server yet, so expect an error unless something makes it first.");
    return info.full;
  }

  function whatIfNote(b, verb) {
    if (has(b, 'WhatIf')) return '-WhatIf is on, so nothing is ' + verb + '. PowerShell only prints "What if:" lines saying what it would do.';
    return '';
  }

  function list(v) { return txt(v).split(/\s*,\s*/).map(txt).join(', '); }

  function sentence(b, idx, session, notes) {
    var lc = b.lc, piped = idx > 0, s;
    var P = function (n) { return V(b, n); };
    switch (lc) {
      case 'get-childitem': {
        var path = P('Path') !== undefined ? showPath(session, P('Path'), notes) : (session ? session.cwd + ' (the current folder)' : 'the current folder');
        s = 'Lists the ' + (has(b, 'File') ? 'files' : has(b, 'Directory') ? 'folders' : 'files and folders') + ' in ' + path;
        if (has(b, 'Recurse')) s += ' and every folder under it';
        if (P('Filter') !== undefined) s += ', keeping only names that match ' + txt(P('Filter'));
        if (P('Include') !== undefined) s += ', keeping only names that match ' + list(P('Include'));
        if (P('Exclude') !== undefined) s += ', skipping names that match ' + list(P('Exclude'));
        return s + '.';
      }
      case 'get-item': return 'Gets the item ' + showPath(session, P('Path'), notes) + ' itself, not what is inside it.';
      case 'test-path': return 'Checks whether ' + (pathInfo(session, P('Path')).full || 'the path') + ' exists, and answers True or False.';
      case 'new-item': case 'mkdir': {
        var kind = lc === 'mkdir' || /^dir/i.test(txt(P('ItemType') || '')) ? 'folder' : 'file';
        var target = pathInfo(session, P('Path')).full;
        if (P('Name') !== undefined) target = (target ? target.replace(/\\$/, '') + '\\' : '') + txt(P('Name'));
        s = 'Makes a new ' + kind + ' at ' + target + '.';
        if (pathInfo(session, target).exists) s += has(b, 'Force') ? ' It already exists, and -Force means that is fine.' : ' It already exists, so expect an error (add -Force to allow it).';
        return s;
      }
      case 'copy-item': case 'move-item': {
        var verb = lc === 'copy-item' ? 'Copies' : 'Moves';
        var src = piped && P('Path') === undefined ? 'each item from the pipeline' : showPath(session, P('Path'), notes);
        var dInfo = P('Destination') !== undefined ? pathInfo(session, P('Destination')) : { full: 'the current folder', exists: true, isDir: true };
        var dest = dInfo.full;
        var sInfo = piped ? { exists: null } : pathInfo(session, P('Path'));
        if (dInfo.exists && dInfo.isDir) s = verb + ' ' + src + ' into the folder ' + dest + '.';
        else s = verb + ' ' + src + ' to ' + dest + '.';
        if (dInfo.exists === false && sInfo.exists && !sInfo.isDir) {
          var leafName = String(dest).split('\\').pop();
          s += ' ' + dest + " doesn't exist, so PowerShell won't make a folder: the file ends up named " + leafName + '. If you meant a folder, make it first with New-Item -ItemType Directory.';
        } else if (dInfo.exists === false && piped) {
          s += ' ' + dest + " doesn't exist yet. Make the folder first, or each item will be " + (lc === 'copy-item' ? 'copied' : 'moved') + ' to that name.';
        }
        if (lc === 'move-item') s += ' Afterwards it is no longer in its old place.';
        if (has(b, 'Recurse')) s += ' -Recurse includes everything inside folders.';
        var wi = whatIfNote(b, lc === 'copy-item' ? 'copied' : 'moved'); if (wi) s += ' ' + wi;
        return s;
      }
      case 'rename-item': return 'Renames ' + (piped && P('Path') === undefined ? 'each item from the pipeline' : showPath(session, P('Path'), notes)) + ' to ' + txt(P('NewName') || '(a new name)') + ', in the same folder.' + (has(b, 'WhatIf') ? ' ' + whatIfNote(b, 'renamed') : '');
      case 'remove-item': {
        var what = piped && P('Path') === undefined ? 'each item from the pipeline' : showPath(session, P('Path'), notes);
        s = 'Deletes ' + what + (has(b, 'Recurse') ? ' and everything inside it' : '') + '. Deleted items do not go to the Recycle Bin.';
        var wi2 = whatIfNote(b, 'deleted');
        return s + (wi2 ? ' ' + wi2 : ' Tip: run it with -WhatIf first.');
      }
      case 'get-content': {
        s = 'Reads ' + showPath(session, P('Path'), notes);
        if (P('TotalCount') !== undefined) s += ', only the first ' + txt(P('TotalCount')) + ' lines';
        if (P('Tail') !== undefined) s += ', only the last ' + txt(P('Tail')) + ' lines';
        return s + (has(b, 'Raw') ? ' as one block of text.' : ', one line at a time.');
      }
      case 'set-content': return 'Writes ' + (P('Value') !== undefined ? txt(P('Value')) : 'the pipeline input') + ' into ' + pathInfo(session, P('Path')).full + ', replacing whatever was in it.';
      case 'add-content': return 'Adds ' + (P('Value') !== undefined ? txt(P('Value')) : 'the pipeline input') + ' to the end of ' + pathInfo(session, P('Path')).full + ', keeping what was there.';
      case 'out-file': return 'Saves ' + (piped ? 'that output' : 'the output') + ' to the text file ' + pathInfo(session, P('FilePath')).full + (has(b, 'Append') ? ', adding to the end.' : ', replacing the file if it exists.');
      case 'get-filehash': return 'Works out the ' + txt(P('Algorithm') || 'SHA256') + ' hash (fingerprint) of ' + (piped && P('Path') === undefined ? 'each file from the pipeline' : showPath(session, P('Path'), notes)) + '. Two files with the same hash have the same contents.';
      case 'set-location': return 'Changes the current folder to ' + showPath(session, P('Path'), notes) + '. The prompt will show the new folder.';
      case 'get-location': return 'Shows the current folder' + (session ? ' (' + session.cwd + ').' : '.');
      case 'join-path': return 'Joins ' + txt(P('Path') || '') + ' and ' + txt(P('ChildPath') || '') + ' into one path.';
      case 'get-service': {
        if (P('Name') !== undefined) return 'Gets the service' + (/,/.test(String(P('Name'))) ? 's ' : ' ') + list(P('Name')) + ' and shows whether it is running.';
        return 'Lists every service on the lab server with its status.';
      }
      case 'start-service': case 'stop-service': case 'restart-service': {
        var act = { 'start-service': ['Starts', 'started'], 'stop-service': ['Stops', 'stopped'], 'restart-service': ['Restarts', 'restarted'] }[lc];
        s = act[0] + ' ' + (P('Name') !== undefined ? 'the ' + list(P('Name')) + ' service' : 'each service from the pipeline') + '.';
        var wi3 = whatIfNote(b, act[1]); return s + (wi3 ? ' ' + wi3 : '');
      }
      case 'get-process': return P('Name') !== undefined ? 'Gets the running program(s) named ' + list(P('Name')) + '.' : 'Lists the programs running on the lab server.';
      case 'stop-process': return 'Ends ' + (P('Name') !== undefined ? 'the ' + list(P('Name')) + ' program' : P('Id') !== undefined ? 'process ' + txt(P('Id')) : 'each process from the pipeline') + ' without letting it save anything.' + (has(b, 'WhatIf') ? ' ' + whatIfNote(b, 'ended') : '');
      case 'where-object': {
        if (P('FilterScript') !== undefined || (P('Property') !== undefined && /^\{/.test(String(P('Property'))))) {
          var blk = String(P('FilterScript') !== undefined ? P('FilterScript') : P('Property'));
          return 'Keeps only the objects where this test is true: ' + blk.replace(/^\{\s*|\s*\}$/g, '') + '. ($_ means "the current object".)';
        }
        var ops = b.extra.join(' ');
        var opm = /(-\w+)/.exec(Object.keys(b.named).map(function (k) { return '-' + k; }).join(' ')) ;
        var op = Object.keys(b.named).filter(function (k) { return /^(eq|ne|gt|ge|lt|le|like|notlike|match|notmatch|contains|in)$/i.test(k); })[0];
        var prop = P('Property'), val = op ? b.named[op] : P('Value');
        var words = { eq: 'equals', ne: 'is not', gt: 'is greater than', ge: 'is at least', lt: 'is less than', le: 'is at most', like: 'matches the wildcard', notlike: "doesn't match", match: 'matches the pattern', notmatch: "doesn't match the pattern", contains: 'contains', 'in': 'is one of' };
        void ops; void opm;
        if (prop !== undefined) return 'Keeps only the objects whose ' + txt(prop) + ' ' + (op ? words[op.toLowerCase()] + ' ' + txt(val) : 'is set') + '.';
        return 'Keeps only the objects that pass a test.';
      }
      case 'foreach-object': {
        var body = P('Process') !== undefined ? String(P('Process')) : '';
        if (/^\{/.test(body)) return 'Runs { ' + body.replace(/^\{\s*|\s*\}$/g, '') + ' } once for each object coming down the pipeline. Inside it, $_ is the current object.';
        if (body) return 'Reads ' + txt(body) + ' from each object coming down the pipeline.';
        return 'Runs a block of code once for each object.';
      }
      case 'select-object': {
        var parts = [];
        if (P('First') !== undefined) parts.push('keeps only the first ' + txt(P('First')));
        if (P('Last') !== undefined) parts.push('keeps only the last ' + txt(P('Last')));
        if (P('Skip') !== undefined) parts.push('skips the first ' + txt(P('Skip')));
        if (P('ExpandProperty') !== undefined) parts.push('outputs just the values of ' + txt(P('ExpandProperty')));
        if (P('Property') !== undefined) parts.push('keeps only the properties ' + list(P('Property')));
        if (has(b, 'Unique')) parts.push('drops duplicates');
        return parts.length ? capital(parts.join(', then ')) + '.' : 'Selects properties of each object.';
      }
      case 'sort-object': return 'Sorts ' + (piped ? 'them' : 'the input') + (P('Property') !== undefined ? ' by ' + list(P('Property')) : '') + (has(b, 'Descending') ? ', largest or latest first' : ', smallest or earliest first') + '.';
      case 'measure-object': {
        var m2 = [];
        ['Sum', 'Average', 'Maximum', 'Minimum'].forEach(function (k) { if (has(b, k)) m2.push(k.toLowerCase()); });
        return 'Counts ' + (piped ? 'them' : 'the input') + (m2.length ? ' and works out the ' + m2.join(', ') + ' of ' + txt(P('Property') || 'the values') : '') + '.';
      }
      case 'group-object': return 'Groups ' + (piped ? 'them' : 'the input') + ' by ' + txt(P('Property') || 'value') + ' and counts each group.';
      case 'format-table': return 'Shows ' + (piped ? 'them' : 'the input') + ' as a table' + (P('Property') !== undefined ? ' with the columns ' + list(P('Property')) : '') + '. Format- commands are for reading on screen, so put them last.';
      case 'format-list': return 'Shows ' + (piped ? 'each one' : 'the input') + ' as a list of Name : Value lines' + (P('Property') !== undefined ? ' (' + (txt(P('Property')) === '*' ? 'every property' : list(P('Property'))) + ')' : '') + '.';
      case 'export-csv': return 'Saves ' + (piped ? 'them' : 'the input') + ' to the CSV file ' + pathInfo(session, P('Path')).full + ', which Excel can open.' + (has(b, 'NoTypeInformation') ? '' : ' In 5.1, add -NoTypeInformation to leave out the #TYPE line.');
      case 'import-csv': return 'Reads the CSV file ' + showPath(session, P('Path'), notes) + ' and turns each row into an object.';
      case 'test-connection': return 'Pings ' + list(P('ComputerName') || 'the computer') + (P('Count') !== undefined ? ' ' + txt(P('Count')) + ' time(s)' : '') + (has(b, 'Quiet') ? ' and answers just True or False.' : '.');
      case 'test-wsman': return 'Checks whether PowerShell remoting answers on ' + list(P('ComputerName') || 'this computer') + '.';
      case 'invoke-command': return 'Runs ' + (P('ScriptBlock') !== undefined ? '{ ' + String(P('ScriptBlock')).replace(/^\{\s*|\s*\}$/g, '') + ' }' : 'the commands') + ' on ' + (P('ComputerName') !== undefined ? list(P('ComputerName')) : 'this computer') + ' and brings the results back. Each result is tagged with the computer it came from (PSComputerName).';
      case 'get-help': return 'Shows the help for ' + txt(P('Name') || 'Get-Help itself') + (has(b, 'Examples') ? ', examples only' : has(b, 'Full') ? ', in full' : '') + '.';
      case 'get-command': return P('Noun') !== undefined ? 'Lists the commands whose noun is ' + txt(P('Noun')) + '.' : P('Verb') !== undefined ? 'Lists the commands that start with the verb ' + txt(P('Verb')) + '.' : 'Finds commands named ' + txt(P('Name') || '*') + '.';
      case 'get-member': return 'Lists the properties and methods of ' + (piped ? 'those objects' : 'the input') + ', and their type name.';
      case 'select-string': return 'Searches ' + (P('Path') !== undefined ? txt(P('Path')) : 'the input') + ' for lines matching ' + txt(P('Pattern') || 'the pattern') + '.';
      case 'robocopy': {
        var src2 = b.extra[0] !== undefined ? b.extra[0] : P('Path'), dst2 = b.extra[1];
        var flags = b.extra.slice(2);
        var files = flags.filter(function (x) { return x.charAt(0) !== '/'; });
        var sw = flags.filter(function (x) { return x.charAt(0) === '/'; }).map(function (x) { return x.toUpperCase(); });
        s = (sw.indexOf('/MOV') >= 0 ? 'Moves ' : sw.indexOf('/MIR') >= 0 ? 'Mirrors ' : 'Copies ') + (files.length ? files.join(', ') + ' from ' : 'files from ') + txt(src2 || '?') + ' to ' + txt(dst2 || '?');
        if (sw.indexOf('/E') >= 0) s += ', including every subfolder';
        s += '.';
        if (sw.indexOf('/MIR') >= 0) s += ' /MIR also deletes anything in the destination that is not in the source.';
        if (sw.indexOf('/L') >= 0) s += ' /L means list only: nothing is actually copied.';
        return s + ' robocopy is a Windows program, so it prints a text summary, not objects.';
      }
      case 'cmd': {
        var rest = b.extra.join(' ').replace(/^\/c\s+/i, '');
        var mm = /^(move|copy)\s+(\S+)\s+(\S+)/i.exec(rest);
        if (mm) return 'Runs the old Command Prompt ' + mm[1].toLowerCase() + ' command: ' + (mm[1].toLowerCase() === 'move' ? 'moves ' : 'copies ') + mm[2] + ' to ' + mm[3] + '.';
        return 'Runs "' + rest + '" in the old Command Prompt (cmd.exe).';
      }
      case 'write-host': return 'Writes ' + (P('Object') !== undefined ? txt(P('Object')) : 'text') + ' straight to the screen' + (P('ForegroundColor') !== undefined ? ' in ' + txt(P('ForegroundColor')) : '') + '. It does not go down the pipeline.';
      case 'write-output': return 'Outputs ' + txt(P('InputObject') || 'the value') + '.';
      case 'get-date': return P('Format') !== undefined ? 'Gets the date and time, shown as ' + txt(P('Format')) + '.' : 'Gets the current date and time.';
      case 'clear-host': return 'Clears the screen.';
      case 'get-alias': return P('Definition') !== undefined ? 'Lists the aliases for ' + txt(P('Definition')) + '.' : P('Name') !== undefined ? 'Shows which command the alias ' + txt(P('Name')) + ' runs.' : 'Lists every alias.';
    }
    if (session && session.functions && session.functions[lc]) return 'Runs ' + b.cmd + ', a function defined in this session' + (idx > 0 ? ', with the objects from the pipeline as its input' : '') + '.';
    if (b.ref) return b.ref.desc;
    if (sim().unsupported && sim().unsupported.indexOf(lc) >= 0) return b.cmd + ' works on a real machine, but this practice console does not run it. Try it on your lab VM.';
    if (sim().hasCommand && sim().hasCommand(lc)) return 'Runs ' + b.cmd + '.';
    return null;
  }

  function capital(s) { return s.charAt(0).toUpperCase() + s.slice(1); }

  function describeStatement(pipe, session) {
    var out = [], notes = [];
    var first = pipe[0];
    // assignment: $x = ...
    if (first.length >= 2 && /^\$[\w:]+$/.test(first[0]) && /^([-+*/]?=)$/.test(first[1])) {
      var name = first[0];
      var rhs = first.slice(2);
      var rest = [rhs].concat(pipe.slice(1)).filter(function (w) { return w.length; });
      if (!rest.length) return { lines: ['Sets ' + name + '.'], notes: notes };
      var looksCmd = rest.length > 1 || /^[A-Za-z][\w]*-[\w]+$/.test(rest[0][0]) || (sim().hasCommand && sim().hasCommand(rest[0][0]));
      if (!looksCmd) return { lines: ['Stores ' + rest[0].join(' ') + ' in the variable ' + name + '.'], notes: notes };
      var inner = describeStatement(rest, session);
      out.push('Stores the result in the variable ' + name + ', so nothing shows on screen. Type ' + name + ' on its own to see it.');
      return { lines: out.concat(inner.lines.map(function (l) { return '  ' + l; })), notes: notes.concat(inner.notes) };
    }
    if (/^\.[A-Z]{3,}/.test(first[0] || '')) return { lines: ['A comment-based help keyword (' + first[0] + '). It belongs inside a <# #> block at the top of a script or function, where Get-Help reads it.'], notes: notes };
    var kwm = /^(param|if|foreach|for|while|switch|function|try|do|else|elseif|return)(?![\w-])/i.exec(first[0] || '');
    var kw = kwm ? kwm[1].toLowerCase() : (first[0] || '').toLowerCase();
    if (first[0] === '.' && first[1]) {
      return { lines: ['Dot-sources the script ' + unquote(first[1]) + ': runs it in this scope, so the functions and variables it makes are still there when it ends. Run by its path alone, a script forgets them.'], notes: notes };
    }
    if (/\.ps1$/i.test(first[0]) || /^\.\\/.test(first[0]) || (first[0] === '&' && first[1])) {
      var script = first[0] === '&' ? first[1] : first[0];
      return { lines: ['Runs the script ' + unquote(script) + (first.length > (first[0] === '&' ? 2 : 1) ? ', passing it the values after its name' : '') + '. A script runs top to bottom, like typing each line yourself.'], notes: notes };
    }
    var kws = {
      'if': 'Runs a test, and only runs the code in { } when the test is true.',
      'elseif': 'A second test, tried only if the ones before it were false.',
      'else': 'Runs when none of the tests above were true.',
      'foreach': 'Repeats the code in { } once for each item in the list.',
      'for': 'Repeats the code in { } a set number of times.',
      'while': 'Repeats the code in { } as long as the test stays true.',
      'do': 'Runs the code in { } at least once, then repeats while (or until) the test is true.',
      'switch': 'Compares one value against several cases and runs the matching one.',
      'function': 'Defines a function: a named block of code you can run like a command afterwards.',
      'param': 'Lists the parameters a script or function accepts.',
      'try': 'Runs the code in { }, and if it hits a stopping error, jumps to the catch block.',
      'return': 'Ends the function and hands back a value.'
    };
    if (kw === 'foreach' && pipe.length === 1) {
      var fm = /^\(\s*(\$\w+)\s+in\s+([^)]+)\)/i.exec(first.slice(1).join(' '));
      if (fm) return { lines: ['Repeats the code in { } once for each item in ' + fm[2].trim() + '. Each time round, ' + fm[1] + ' holds the current item.'], notes: notes };
    }
    if (kw === 'if' && pipe.length === 1) {
      var im = /^\((.*)\)\s*\{/.exec(first.slice(1).join(' '));
      if (im) return { lines: ['Tests whether ' + im[1].trim() + ' is true, and only runs the code in { } if it is.'], notes: notes };
    }
    if (kws[kw] && pipe.length === 1) return { lines: [kws[kw]], notes: notes };
    if (/^-[a-z]+$/i.test(first[0]) && pipe.length === 1) return { lines: ['Works out the value of ' + first.join(' ') + '.'], notes: notes };
    if (/,/.test(first[0]) && first.length === 1 && pipe.length === 1) return { lines: ['A list of values: ' + first[0] + '.'], notes: notes };
    if (/^[$'"(\d@\[]/.test(first[0]) && pipe.length === 1) {
      if (/^\$[\w:]+$/.test(first[0]) && first.length === 1) return { lines: ['Shows what is in the variable ' + first[0] + '.'], notes: notes };
      if (/^["']/.test(first[0]) && first.length === 1) return { lines: [first[0].charAt(0) === '"' ? 'Outputs the text, filling in any $variables inside the double quotes.' : 'Outputs the text exactly as typed. Single quotes never fill in $variables.'], notes: notes };
      return { lines: ['Works out the value of ' + first.join(' ') + ' and shows it.'], notes: notes };
    }
    pipe.forEach(function (words, idx) {
      if (!words.length) return;
      if (/^[$'"(\d@\[]/.test(words[0])) { out.push((idx ? 'Then sends ' : 'Sends ') + words.join(' ') + ' down the pipeline.'); return; }
      var b = bind(words);
      var s = sentence(b, idx, session, notes);
      if (s === null) {
        out.push((idx ? 'Then: ' : '') + 'PowerShell has no command called "' + b.typed + '". Check the spelling, or type a few letters and press Tab.');
        return;
      }
      if (b.alias) s += ' (' + b.alias + ' is an alias for ' + b.cmd + ': the same command, spelled shorter.)';
      if (b.splats && b.splats.length) s += ' It also takes the parameters stored in ' + b.splats.join(' and ') + ' (splatting: each key in the hashtable becomes a -Parameter, each value its value).';
      out.push(idx ? 'Then ' + s.charAt(0).toLowerCase() + s.slice(1) : s);
    });
    if (pipe.length > 1) {
      var last = bind(pipe[pipe.length - 1]);
      var midFmt = pipe.slice(0, -1).some(function (w) { return /^(format-|ft$|fl$)/i.test(w[0]); });
      if (midFmt && !/^(out-host|out-string)$/.test(last.lc)) notes.push('A Format- command is not last in this pipeline. Its output is only for the screen, so the next command gets formatting data instead of real objects.');
    }
    return { lines: out, notes: notes };
  }

  function describe(code, session) {
    var stmts = readWords(code || '');
    var lines = [], notes = [], groups = [];
    stmts.forEach(function (p) {
      var d = describeStatement(p, session);
      if (d.lines.length) groups.push(d.lines);
      lines = lines.concat(d.lines);
      notes = notes.concat(d.notes);
    });
    // groups: one list of sentences per statement, so several lines of code read as a numbered list
    return { lines: lines, groups: groups, notes: notes.filter(function (n, i, a) { return a.indexOf(n) === i; }) };
  }

  // ------------------------------------------------------------------
  //  What changed after running
  // ------------------------------------------------------------------
  function changes(before, after) {
    var out = [];
    if (!before || !after) return out;
    var removed = [], added = [], changed = [];
    Object.keys(before.files).forEach(function (k) { if (!after.files[k]) removed.push(before.files[k]); });
    Object.keys(after.files).forEach(function (k) {
      if (!before.files[k]) added.push(after.files[k]);
      else if (after.files[k].type === 'file' && (after.files[k].content !== before.files[k].content || after.files[k].size !== before.files[k].size)) changed.push(after.files[k]);
    });
    // pair removed + added with the same leaf and contents as a move
    var moved = [];
    removed = removed.filter(function (r) {
      var leaf = r.path.split('\\').pop().toLowerCase();
      for (var i = 0; i < added.length; i++) {
        var a = added[i];
        if (a.type === r.type && a.path.split('\\').pop().toLowerCase() === leaf && (r.type === 'dir' || a.content === r.content)) {
          moved.push([r, a]); added.splice(i, 1); return false;
        }
      }
      return true;
    });
    // one file gone and one file new with the same contents: moved and renamed
    var rf = removed.filter(function (r) { return r.type === 'file'; }), af = added.filter(function (a) { return a.type === 'file'; });
    if (rf.length === 1 && af.length === 1 && rf[0].content === af[0].content) {
      moved.push([rf[0], af[0]]);
      removed.splice(removed.indexOf(rf[0]), 1); added.splice(added.indexOf(af[0]), 1);
    }
    // hide children of a moved, added or removed folder
    function under(list, p) { p = p.toLowerCase(); return list.some(function (x) { var q = (x.path || x[1].path).toLowerCase(); return q !== p && p.indexOf(q + '\\') === 0; }); }
    var movedDirsFrom = moved.filter(function (m) { return m[0].type === 'dir'; }).map(function (m) { return m[0]; });
    var movedDirsTo = moved.filter(function (m) { return m[1].type === 'dir'; }).map(function (m) { return m[1]; });
    moved.forEach(function (m) {
      if (under(movedDirsFrom, m[0].path)) return;
      var sameDir = m[0].path.substring(0, m[0].path.lastIndexOf('\\')).toLowerCase() === m[1].path.substring(0, m[1].path.lastIndexOf('\\')).toLowerCase();
      var renamed = m[0].path.split('\\').pop().toLowerCase() !== m[1].path.split('\\').pop().toLowerCase();
      out.push({ kind: 'move', text: (sameDir ? 'Renamed ' : 'Moved ') + m[0].path + ' to ' + m[1].path + (renamed && !sameDir ? ' (a new name as well as a new place)' : '') });
    });
    added.filter(function (a) { return !under(added.filter(function (x) { return x.type === 'dir'; }), a.path) && !under(movedDirsTo, a.path); })
      .forEach(function (a) { out.push({ kind: 'add', text: 'Created ' + (a.type === 'dir' ? 'folder ' : 'file ') + a.path }); });
    removed.filter(function (r) { return !under(removed.filter(function (x) { return x.type === 'dir'; }), r.path) && !under(movedDirsFrom, r.path); })
      .forEach(function (r) { out.push({ kind: 'del', text: 'Deleted ' + (r.type === 'dir' ? 'folder ' : 'file ') + r.path }); });
    changed.forEach(function (c) { out.push({ kind: 'edit', text: 'Changed the contents of ' + c.path }); });
    Object.keys(after.services).forEach(function (n) {
      if (before.services[n] !== after.services[n]) out.push({ kind: 'svc', text: 'The ' + n + ' service went from ' + before.services[n] + ' to ' + after.services[n] });
    });
    if (before.cwd !== after.cwd) out.push({ kind: 'cwd', text: 'The current folder is now ' + after.cwd });
    after.vars.forEach(function (v) { if (before.vars.indexOf(v) < 0 && !/^(_|args|input|matches|lastexitcode|psitem|error|this)$/.test(v)) out.push({ kind: 'var', text: 'Made a new variable $' + v }); });
    return out;
  }

  // ------------------------------------------------------------------
  //  Completion (Tab and Ctrl+Space)
  // ------------------------------------------------------------------
  var commandCache = null;
  function allCommands() {
    if (commandCache) return commandCache;
    var seen = {}, list = [];
    function add(n, kind) { var k = n.toLowerCase(); if (seen[k]) return; seen[k] = 1; list.push({ text: n, kind: kind }); }
    ref().commands.forEach(function (c) { if (/^[A-Za-z][\w-]*$/.test(c.name)) add(c.name, 'command'); });
    if (sim().commandNames) sim().commandNames().forEach(function (n) { add(n, 'command'); });
    commandCache = list.sort(function (a, b) { return a.text.toLowerCase() < b.text.toLowerCase() ? -1 : 1; });
    return commandCache;
  }

  // Find the word under the cursor and what kind of word it is.
  function context(text, pos) {
    var before = text.substring(0, pos);
    var start = pos;
    // walk back over the word; allow quoted paths
    var inQuote = null, i;
    var dq = (before.match(/"/g) || []).length % 2, sq = (before.match(/'/g) || []).length % 2;
    if (dq || sq) { inQuote = dq ? '"' : "'"; start = before.lastIndexOf(inQuote); }
    else { for (i = pos - 1; i >= 0; i--) { if (/[\s|;({,=]/.test(before.charAt(i))) break; } start = i + 1; }
    var word = text.substring(start, pos);
    var end = pos; while (end < text.length && !/[\s|;)},]/.test(text.charAt(end))) end++;
    // what's before this word in the same pipeline element?
    var elemStart = Math.max(before.lastIndexOf('|', start - 1), before.lastIndexOf(';', start - 1), before.lastIndexOf('\n', start - 1), before.lastIndexOf('{', start - 1), before.lastIndexOf('(', start - 1));
    var lead = before.substring(elemStart + 1, start).trim();
    var leadWords = lead ? lead.split(/\s+/) : [];
    var isFirst = leadWords.length === 0 || (leadWords.length === 2 && /^\$/.test(leadWords[0]) && leadWords[1] === '=') || (leadWords.length === 1 && /^[-+*/]?=$/.test(leadWords[0]));
    var cmd = isFirst ? null : leadWords[0];
    if (cmd && /^\$/.test(cmd) && leadWords[1] === '=') cmd = leadWords[2] || null;
    return { start: start, end: end, word: word, quote: inQuote, isFirst: isFirst, cmd: cmd };
  }

  function pathChoices(word, session, quote) {
    if (!session || !session.fs) return [];
    var raw = word.replace(/^["']/, '');
    var slash = raw.lastIndexOf('\\');
    var dirPart = slash >= 0 ? raw.substring(0, slash + 1) : '';
    var leaf = slash >= 0 ? raw.substring(slash + 1) : raw;
    var base;
    try { base = dirPart ? session.resolvePath(dirPart === '\\' ? '\\' : dirPart) : session.cwd; } catch (e) { return []; }
    if (/^[A-Za-z]:$/.test(dirPart.replace(/\\$/, ''))) base = dirPart.charAt(0).toUpperCase() + ':\\';
    var node = session.fs[base.toLowerCase()];
    var kids = node && node.type === 'dir' ? session.children(base) : (base.length === 3 ? session.children(base) : []);
    var re = new RegExp('^' + leaf.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.'), 'i');
    var prefixRel = dirPart || (/^\.\\/.test(raw) ? '.\\' : '');
    return kids.filter(function (k) { return re.test(k.path.split('\\').pop()); }).map(function (k) {
      var name = k.path.split('\\').pop();
      var t = (dirPart ? dirPart : (word.charAt(0) === '.' ? '' : '.\\')) + name;
      if (!dirPart && word === '') t = '.\\' + name;
      if (!dirPart && word !== '' && !/^\./.test(word)) t = '.\\' + name;
      void prefixRel;
      var needsQ = /\s/.test(t);
      if (quote) t = quote + t + quote; else if (needsQ) t = "'" + t + "'";
      return { text: t, label: name + (k.type === 'dir' ? '\\' : ''), kind: k.type === 'dir' ? 'folder' : 'file' };
    });
  }

  function complete(text, pos, session) {
    var c = context(text, pos), w = c.word, items = [];
    var lw = w.toLowerCase();
    if (/^\$env:/i.test(w) && session) {
      var pre = w.substring(5).toLowerCase();
      items = session.envNames().filter(function (n) { return n.indexOf(pre) === 0; }).map(function (n) {
        var pretty = n.toUpperCase(); return { text: '$env:' + pretty, label: '$env:' + pretty, kind: 'variable' };
      });
    } else if (w.charAt(0) === '$') {
      var names = (session ? session.variableNames() : []).concat(['_', 'PSItem', 'env:']);
      items = names.filter(function (n) { return n.toLowerCase().indexOf(lw.substring(1)) === 0; }).filter(function (n, i, a) { return a.indexOf(n) === i; }).map(function (n) {
        var pretty = n === 'psversiontable' ? 'PSVersionTable' : n === 'pshome' ? 'PSHOME' : n;
        return { text: '$' + pretty, label: '$' + pretty, kind: 'variable' };
      });
    } else if (w.charAt(0) === '-' && c.cmd) {
      var full = resolveAlias(c.cmd) || c.cmd;
      items = paramNames(full.toLowerCase()).filter(function (p) { return p.toLowerCase().indexOf(lw.substring(1)) === 0; })
        .map(function (p) { return { text: '-' + p, label: '-' + p, kind: 'parameter' }; });
    } else if (c.isFirst && !/[\\:.]/.test(w) && w !== '') {
      items = allCommands().filter(function (x) { return x.text.toLowerCase().indexOf(lw) === 0; })
        .map(function (x) { return { text: x.text, label: x.text, kind: 'command' }; });
      // wildcard in the middle: Get-*Service
      if (!items.length && /\*/.test(w)) {
        var re = new RegExp('^' + w.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*') + '$', 'i');
        items = allCommands().filter(function (x) { return re.test(x.text); }).map(function (x) { return { text: x.text, label: x.text, kind: 'command' }; });
      }
    } else if (c.cmd && !c.isFirst && w === '' && /^(get-service|start-service|stop-service|restart-service|gsv|sasv|spsv)$/i.test(c.cmd) && session) {
      items = session.services.map(function (s) { return { text: s.Name, label: s.Name, kind: 'value' }; });
    } else {
      items = pathChoices(w, session, c.quote);
      if (!items.length && c.cmd && /^(get-service|start-service|stop-service|restart-service|gsv|sasv|spsv)$/i.test(c.cmd) && session) {
        items = session.services.filter(function (s) { return s.Name.toLowerCase().indexOf(lw) === 0; }).map(function (s) { return { text: s.Name, label: s.Name, kind: 'value' }; });
      }
    }
    return { start: c.start, end: c.end, word: w, items: items };
  }

  // ------------------------------------------------------------------
  //  Checking a typed command against a lab step
  // ------------------------------------------------------------------
  var KEYWORDS = /^(if|elseif|else|foreach|for|while|do|switch|function|param|try|catch|finally|return|break|continue|until|filter|begin|process|end|trap|throw|exit)(?![\w-])/i;

  function normValue(v, session) {
    if (v === true) return 'true';
    var t = String(v);
    if (/^[{(@]/.test(t) || /^\$/.test(t)) return t.toLowerCase().replace(/"/g, "'").replace(/\s+/g, '');
    t = unquote(t);
    if (session && (/^[A-Za-z]:\\/.test(t) || /^\.{1,2}\\/.test(t) || /^~/.test(t)) && !/[*?]/.test(t)) {
      try { t = session.resolvePath(t); } catch (e) { /* keep as typed */ }
    }
    return t.toLowerCase().replace(/\\$/, '').replace(/,\s+/g, ',');
  }

  function firstWord(words) { return (words[0] === '&' || (words[0] === '.' && words.length > 1)) ? words.slice(1) : words; }

  function canonElem(words, session) {
    words = firstWord(words);
    if (!words.length) return '';
    var w0 = words[0];
    if (/^[$'"(\d@\[-]/.test(w0) || KEYWORDS.test(w0)) return words.join(' ').toLowerCase().replace(/"/g, "'").replace(/\s+/g, '');
    if (/\.ps1$/i.test(unquote(w0))) words = [normValue(w0, session)].concat(words.slice(1));
    var b = bind(words);
    var keys = Object.keys(b.named).sort();
    var parts = [b.lc];
    keys.forEach(function (k) { parts.push('-' + k + '=' + normValue(b.named[k], session)); });
    b.extra.forEach(function (x) { parts.push(normValue(x, session)); });
    return parts.join(' ');
  }

  function canonStmt(pipe, session) {
    var first = pipe[0] || [];
    if (first.length >= 2 && /^\$[\w:]+$/.test(first[0]) && /^[-+*/]?=$/.test(first[1])) {
      var rest = [first.slice(2)].concat(pipe.slice(1)).filter(function (w) { return w.length; });
      return first[0].toLowerCase() + first[1] + rest.map(function (w) { return canonElem(w, session); }).join(' | ');
    }
    if (first.length && /^\[[\w.]+\]\$\w+$/.test(first[0])) return pipe.map(function (w) { return w.join(' '); }).join('|').toLowerCase().replace(/"/g, "'").replace(/\s+/g, '');
    return pipe.map(function (w) { return canonElem(w, session); }).join(' | ');
  }

  function canon(code, session) {
    return readWords(code || '').map(function (p) { return canonStmt(p, session); }).join(' ; ');
  }

  // Typed code with aliases and shortened parameter names written out, for require patterns.
  function resolvedText(code) {
    return readWords(code || '').map(function (pipe) {
      return pipe.map(function (words) {
        words = firstWord(words);
        if (!words.length) return '';
        var full = resolveAlias(words[0]);
        var lc = (full || words[0]).toLowerCase();
        var known = paramNames(lc);
        var out = [full || words[0]];
        words.slice(1).forEach(function (w) {
          var m = /^-([A-Za-z]\w*)$/.exec(w);
          if (m) {
            var hits = known.filter(function (k) { return k.toLowerCase().indexOf(m[1].toLowerCase()) === 0; });
            var exact = known.filter(function (k) { return k.toLowerCase() === m[1].toLowerCase(); });
            out.push('-' + (exact[0] || (hits.length === 1 ? hits[0] : m[1])));
          } else out.push(w);
        });
        return out.join(' ');
      }).join(' | ');
    }).join(' ; ').toLowerCase();
  }

  function commandsIn(code) {
    var list = [];
    readWords(code || '').forEach(function (pipe) {
      pipe.forEach(function (words, i) {
        words = firstWord(words);
        var w0 = words[0];
        if (!w0) return;
        if (i === 0 && words.length >= 2 && /^\$[\w:]+$/.test(w0) && /^[-+*/]?=$/.test(words[1])) { w0 = words[2]; words = words.slice(2); }
        if (!w0 || /^[$'"(\d@\[{-]/.test(w0) || KEYWORDS.test(w0)) return;
        list.push({ typed: w0, full: /\.ps1$/i.test(unquote(w0)) ? 'script' : (resolveAlias(w0) || w0), words: words });
      });
    });
    return list;
  }

  function editDistance(a, b) {
    a = a.toLowerCase(); b = b.toLowerCase();
    var d = [];
    for (var i = 0; i <= a.length; i++) { d[i] = [i]; }
    for (var j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++)
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1));
    return d[a.length][b.length];
  }
  function closest(name) {
    var best = null, bestD = 99;
    allCommands().forEach(function (c) { var dd = editDistance(name, c.text); if (dd < bestD) { bestD = dd; best = c.text; } });
    Object.keys(sim().aliases || {}).forEach(function (a) { var dd = editDistance(name, a); if (dd < bestD) { bestD = dd; best = a; } });
    return bestD <= Math.max(2, Math.floor(name.length / 4)) ? best : null;
  }

  function knownCommand(name) {
    var n = String(name).toLowerCase();
    if (/\.ps1$/.test(n)) return true;
    if (sim().hasCommand && sim().hasCommand(n)) return true;
    if (lookup(n) || lookup(resolveAlias(n) || '')) return true;
    if (sim().unsupported && sim().unsupported.indexOf(n) >= 0) return true;
    return /^(exit-pssession|get-netipaddress|test-netconnection)$/.test(n);
  }

  // What the step is about, in a few words, for the step pane.
  function stepTopic(cmd) {
    var cs = commandsIn(cmd);
    if (!cs.length) {
      var k = KEYWORDS.exec((readWords(cmd)[0] || [[]])[0][0] || '');
      if (k) return { name: k[1].toLowerCase(), desc: 'a ' + k[1].toLowerCase() + ' statement' };
      if (/^\s*[$\[]/.test(cmd)) return { name: 'variables', desc: 'a variable or a value' };
      return { name: 'an expression', desc: 'PowerShell works out the value and shows it' };
    }
    var main = cs[0];
    if (main.full === 'script') return { name: 'a script', desc: 'type its full path to run it' };
    var c = lookup(main.full);
    return { name: c ? c.name : main.full, desc: c ? c.desc : '' };
  }

  function checkStep(typed, step, session) {
    var code = (typed || '').replace(/\s+$/, '');
    if (!code.trim()) return { kind: 'empty' };
    var perr = sim().parseCheck ? sim().parseCheck(code) : null;
    if (perr) return { kind: 'syntax', message: perr };
    var cs = commandsIn(code);
    var defined = {};
    (code.match(/\b(?:function|filter)\s+([\w-]+)/gi) || []).forEach(function (m) { defined[m.replace(/^\w+\s+/, '').toLowerCase()] = true; });
    if (session && session.functions) Object.keys(session.functions).forEach(function (k) { defined[k] = true; });
    // A step can deliberately run a name PowerShell won't find (to show a private helper stays hidden).
    var expectsIt = step && step.cmd && !step.think && [step.cmd].concat(step.accept || []).some(function (a) { return canon(a, session) === canon(code, session); });
    for (var i = 0; i < cs.length && !expectsIt; i++) {
      if (cs[i].full !== 'script' && !defined[String(cs[i].typed).toLowerCase()] && !knownCommand(cs[i].typed)) {
        return { kind: 'unknown', name: cs[i].typed, suggestion: closest(cs[i].typed) };
      }
    }
    if (!step || step.think || !step.cmd) return { kind: 'free' };
    var mine = canon(code, session);
    var answers = [step.cmd].concat(step.accept || []);
    var matched = answers.some(function (a) { return canon(a, session) === mine; });
    if (!matched && step.require && step.require.length) {
      var rt = resolvedText(code);
      matched = step.require.every(function (r) { return new RegExp(r, 'i').test(rt); });
    }
    if (matched && /^\s*\.\s/.test(step.cmd) && !/^\s*\.\s/.test(code))
      return { kind: 'close', message: 'Right script, but this step dot-sources it. Put a dot and a space in front (. ' + unquote(commandsIn(step.cmd)[0].typed) + ') so the functions it defines are still there when it ends.' };
    if (matched && step.aliases) {
      var expected = commandsIn(step.cmd)[0], got = cs[0];
      if (got && expected && got.typed.toLowerCase() !== expected.typed.toLowerCase())
        return { kind: 'close', message: 'Right command, but this step is about the alias: type ' + expected.typed + ' instead of ' + got.typed + '.' };
    }
    if (matched && step.fullnames) {
      var short = [];
      cs.forEach(function (c) {
        if (c.full !== c.typed && c.full.toLowerCase() !== c.typed.toLowerCase()) short.push(c.typed + ' (write ' + c.full + ')');
        var known = paramNames(c.full.toLowerCase());
        c.words.slice(1).forEach(function (w) {
          var m = /^-([A-Za-z]\w*)$/.exec(w);
          if (m && !known.some(function (k) { return k.toLowerCase() === m[1].toLowerCase(); })) {
            var hit = known.filter(function (k) { return k.toLowerCase().indexOf(m[1].toLowerCase()) === 0; })[0];
            if (hit) short.push(w + ' (write -' + hit + ')');
          }
        });
      });
      var pos = cs.some(function (c) { var lc = c.full.toLowerCase(); return (lc === 'get-childitem' || lc === 'sort-object' || lc === 'select-object') && !/-(path|property)\b/i.test(c.words.join(' ')); });
      if (short.length) return { kind: 'close', message: 'It does the right thing, but this step wants full names. Change ' + short.join(', ') + '.' };
      if (pos) return { kind: 'close', message: 'Nearly: also name the parameters you gave by position, like -Path and -Property.' };
    }
    if (matched) return { kind: 'match' };
    // Same commands as the step, different details?
    var want = commandsIn(step.cmd).map(function (c) { return c.full.toLowerCase(); });
    var have = cs.map(function (c) { return c.full.toLowerCase(); });
    var topic = stepTopic(step.cmd);
    if (want.length && want.join('|') === have.join('|')) {
      var hints = [];
      var we = readWords(step.cmd), he = readWords(code);
      (we[0] || []).forEach(function (wordsW, idx) {
        var wordsH = (he[0] || [])[idx];
        if (!wordsH) return;
        var bw = bind(firstWord(wordsW)), bh = bind(firstWord(wordsH));
        Object.keys(bw.named).forEach(function (k) {
          var shown = (bw.ref && bw.ref.params.filter(function (p) { return p[0].toLowerCase() === k; })[0] || [k])[0];
          if (bh.named[k] === undefined) hints.push('add -' + shown);
          else if (normValue(bh.named[k], session) !== normValue(bw.named[k], session)) hints.push('check the value of -' + shown);
        });
        Object.keys(bh.named).forEach(function (k) {
          if (bw.named[k] === undefined && !/^(erroraction|verbose)$/.test(k)) hints.push('this step doesn\'t use -' + k);
        });
      });
      return { kind: 'close', message: 'Right command' + (want.length > 1 ? 's' : '') + ', different details' + (hints.length ? ': ' + hints.slice(0, 3).join('; ') : '') + '.' };
    }
    if (step.aliases) {
      var ex = commandsIn(step.cmd)[0];
      if (ex) return { kind: 'close', message: 'That works, but this step practices the short spelling: start with ' + ex.typed + '.' };
    }
    return { kind: 'different', topic: topic };
  }

  var PSExplain = { describe: describe, changes: changes, complete: complete, readWords: readWords, bind: bind,
    canon: canon, resolvedText: resolvedText, checkStep: checkStep, stepTopic: stepTopic, closest: closest };
  if (typeof module !== 'undefined' && module.exports) module.exports = PSExplain; else root.PSExplain = PSExplain;
})(typeof window !== 'undefined' ? window : this);
