/*
  scconsole.js - the ACAS practice console.

  A pretend scan console, laid out like the Tenable.sc web console that ACAS
  uses: dashboard, vulnerability analysis with filters and four analysis
  tools, scan results, active scans, policies, credentials, asset lists,
  reports, and accept risk requests that only the lab ISSM approves. A "Lab
  servers" page stands in for the changes you or the server team would make
  on the servers themselves, so a re-scan has something to find.

  Every host, address, finding, plugin above 900000, CVE, IAVA and score is
  made up for the course. Nothing leaves the browser: the lab is kept in this
  browser's localStorage, and Reset lab starts it over.

  Used two ways:
    <div data-scconsole data-store="psa-acas-console"></div>   free practice
    <div data-scconsole data-store="..." > + script.scc-plan    a guided lab
*/
(function () {
  'use strict';

  // ---------------------------------------------------------------- helpers
  var DAY = 86400;
  function nowS() { return Math.floor(Date.now() / 1000); }
  function daysAgo(d, hour) { var t = new Date(); t.setDate(t.getDate() - d); t.setHours(hour === undefined ? 2 : hour, 0, 0, 0); return Math.floor(t.getTime() / 1000); }
  function ageDays(t) { return Math.max(0, Math.floor((nowS() - t) / DAY)); }
  function fmt(t) {
    if (!t) return '';
    var d = new Date(t * 1000);
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) + ' ' + ('0' + d.getHours()).slice(-2) + ':' + ('0' + d.getMinutes()).slice(-2);
  }
  function fmtDate(t) { return new Date(t * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }); }
  function stamp() { var d = new Date(); function p(n) { return ('0' + n).slice(-2); } return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()); }
  function clone(o) { return JSON.parse(JSON.stringify(o)); }
  function h(tag, attrs) {
    var e = document.createElement(tag), i, k;
    if (attrs) for (k in attrs) {
      if (attrs[k] === null || attrs[k] === undefined || attrs[k] === false) continue;
      if (k === 'class') e.className = attrs[k];
      else if (k === 'text') e.textContent = attrs[k];
      else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), attrs[k]);
      else e.setAttribute(k, attrs[k] === true ? '' : attrs[k]);
    }
    for (i = 2; i < arguments.length; i++) add(e, arguments[i]);
    return e;
  }
  function add(e, c) {
    if (c === null || c === undefined || c === false) return;
    if (Array.isArray(c)) { c.forEach(function (x) { add(e, x); }); return; }
    e.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  }
  function btn(label, onclick, cls) { return h('button', { type: 'button', class: 'scc-btn' + (cls ? ' ' + cls : ''), onclick: onclick }, label); }
  function fv(form, name) { var e = form.elements.namedItem(name); return e ? e.value : ''; }
  function lc(s) { return String(s === undefined || s === null ? '' : s).toLowerCase(); }

  // ---------------------------------------------------------------- the lab world
  var HOSTS = {
    'LAB-WEB01': { ip: '10.10.20.21', role: 'Web (LabApp)', owner: 'Web team', os: 'Windows Server 2022' },
    'LAB-WEB02': { ip: '10.10.20.22', role: 'Web (LabApp)', owner: 'Web team', os: 'Windows Server 2022' },
    'LAB-SQL01': { ip: '10.10.20.31', role: 'SQL Server', owner: 'Database team', os: 'Windows Server 2022', note: 'Rebuilt 30 days ago. Its old address was 10.10.20.23.' }
  };
  var HOST_NAMES = ['LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01'];
  function hostOfIp(ip) { for (var n in HOSTS) if (HOSTS[n].ip === String(ip).trim()) return n; return null; }
  function hostOfName(s) { s = String(s).trim().toUpperCase().split('.')[0]; return HOSTS[s] ? s : null; }
  function dnsOf(n) { return n.toLowerCase() + '.lab.local'; }
  var SEV = ['Info', 'Low', 'Medium', 'High', 'Critical'];
  var PLUGINS = {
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
  var CHECKS = [
    { id: 'LABSTIG-0010', title: 'Machine inactivity limit must be 900 seconds or less', key: 'inactivity', want: '900 or less', setting: 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\InactivityTimeoutSecs',
      pass: function (s) { return s.inactivity !== null && s.inactivity > 0 && s.inactivity <= 900; }, remote: function (s) { return s.inactivity === null ? 'not set' : String(s.inactivity); } },
    { id: 'LABSTIG-0020', title: 'Do not display last user name must be enabled', key: 'ddlun', want: '1', setting: 'HKLM\\SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Policies\\System\\DontDisplayLastUserName',
      pass: function (s) { return s.ddlun === 1; }, remote: function (s) { return String(s.ddlun); } },
    { id: 'LABSTIG-0030', title: 'The SMB 1.0 protocol must be removed', key: 'smb1', want: 'FS-SMB1 not installed',
      pass: function (s) { return !s.smb1; }, remote: function (s) { return s.smb1 ? 'FS-SMB1 installed' : 'FS-SMB1 not installed'; } }
  ];
  var FIRST = { '104743': 210, '42873': 210, '57582': 300, '900101': 52, '900230': 75, '900301': 140, '26917': 44, '21745': 44 };
  var POLICY_KIND = { '21': 'vuln', '22': 'disc', '23': 'audit' };

  function baselineServers() {
    return {
      'LAB-WEB01': { rr: 'running', tls10: true, des3: true, labzip: true, kbMissing: false, labreader: false, selfSigned: false, inactivity: 900, ddlun: 1, smb1: false },
      'LAB-WEB02': { rr: 'disabled', tls10: true, des3: true, labzip: true, kbMissing: false, labreader: false, selfSigned: false, inactivity: null, ddlun: 1, smb1: false },
      'LAB-SQL01': { rr: 'running', tls10: false, des3: false, labzip: false, kbMissing: true, labreader: true, selfSigned: true, inactivity: 900, ddlun: 0, smb1: true }
    };
  }

  // What a scan of one server reports, from the server's state at the time.
  function findingsFor(host, kind, t, s, ipOverride) {
    var ip = ipOverride || HOSTS[host].ip, out = [], cred = s.rr === 'running';
    function f(pid, port, text, extra) { var o = { host: host, ip: ip, pluginID: pid, port: String(port), protocol: 'TCP', text: text }; if (extra) for (var k in extra) o[k] = extra[k]; out.push(o); }
    var d = new Date(t * 1000);
    if (kind === 'disc') { f('19506', 0, 'Scan policy used : Lab - Host Discovery\nCredentialed checks : no'); return out; }
    f('19506', 0, ['Information about this scan : ', '', 'Nessus version : 10.8.3', 'Scanner edition used : Nessus', 'Scan type : Normal',
      'Scan policy used : ' + (kind === 'audit' ? 'Lab - DISA STIG audit (Windows Server 2022)' : 'Lab - Basic Network Scan (credentialed)'), 'Scanner IP : 10.10.20.5',
      'Port scanner(s) : nessus_syn_scanner', 'Port range : default', 'Safe checks : yes',
      'Credentialed checks : ' + (cred ? "yes, as 'LAB\\svc-acas-scan' via SMB" : 'no'), 'Patch management checks : None',
      'Scan Start Date : ' + d.getFullYear() + '/' + (d.getMonth() + 1) + '/' + d.getDate() + ' ' + d.getHours() + ':' + ('0' + d.getMinutes()).slice(-2),
      'Scan duration : ' + (cred ? 412 : 96) + ' sec'].join('\n'));
    f('10394', 445, "- The SMB tests will be done as 'LAB\\svc-acas-scan'/******");
    if (cred) f('117887', 0, 'OS Security Patch Assessment is available for this host.\n\n  Protocol : SMB\n  User     : LAB\\svc-acas-scan');
    else {
      f('26917', 445, 'Could not connect to the registry because:\nCould not connect to \\winreg');
      f('21745', 0, 'The following issues were reported :\n\n  - Protocol : SMB\n    Message  : Could not connect to the remote registry, so local checks could not run.');
    }
    if (host !== 'LAB-SQL01') {
      if (s.tls10) f('104743', 443, 'TLSv1 is enabled and the server supports at least one cipher.');
      if (s.des3) f('42873', 443, 'List of medium strength cipher suites supported by the remote server :\n\n  Medium Strength Ciphers (> 64-bit and < 112-bit key, or 3DES)\n\n    Name             Code         KEX   Auth   Encryption      MAC\n    DES-CBC3-SHA     0x00, 0x0A   RSA   RSA    3DES-CBC(168)   SHA1');
    } else if (s.selfSigned) {
      f('57582', 1433, 'The following certificate was found at the top of the certificate\nchain sent by the remote host, but it is self-signed and not\nfound in the list of known certificate authorities :\n\n|-Subject : CN=SSL_Self_Signed_Fallback');
    }
    if (cred) {
      if (s.kbMissing) f('900101', 445, 'The remote host is missing one of the following rollup KBs :\n  - 5035857\n\n  - C:\\Windows\\system32\\ntoskrnl.exe has not been patched.\n    Remote version : 10.0.20348.2227\n    Should be      : 10.0.20348.2340');
      if (s.labzip) f('900230', 445, '  Path              : C:\\Program Files\\LabZip\\\n  Installed version : 22.01\n  Fixed version     : 24.07');
      if (s.labreader) f('900301', 445, '  Path              : C:\\Program Files\\LabReader\\\n  Installed version : 1.4.2\n  Fixed version     : 1.6.0\n\nNote: the version was read from the Uninstall registry entry.');
      if (kind === 'audit') CHECKS.forEach(function (c) {
        var ok = c.pass(s);
        f('21156', 0, '[' + (ok ? 'PASSED' : 'FAILED') + ']\n\n' + c.id + ': ' + c.title + '\n\nRemote value: ' + c.remote(s) + '\nPolicy value: ' + c.want + (c.setting ? '\n\nSetting: ' + c.setting : ''),
          { name: c.id + ': ' + c.title, sev: ok ? 0 : 3, check: c.id, passed: ok });
      });
    }
    return out;
  }

  function freshWorld() {
    var W = {
      v: 3, created: nowS(), servers: baselineServers(), nextResult: 1206, nextScan: 34, nextAsset: 13, nextRule: 1, nextRequest: 1, nextReport: 1,
      assets: [
        { id: '11', name: 'Lab servers', description: 'Every lab server, by IP', type: 'static', members: ['10.10.20.21', '10.10.20.22', '10.10.20.23'] },
        { id: '12', name: 'Lab web servers', description: 'Web servers, by DNS name', type: 'dnsname', members: ['lab-web01.lab.local', 'lab-web02.lab.local'] }
      ],
      policies: [
        { id: '21', name: 'Lab - Basic Network Scan (credentialed)', description: 'Full vulnerability scan with Windows credentials', template: 'Basic Network Scan', families: 'All plugin families', audit: '' },
        { id: '22', name: 'Lab - Host Discovery', description: 'Finds live hosts and open ports. No vulnerability checks.', template: 'Host Discovery', families: 'Port scanners, Service detection', audit: '' },
        { id: '23', name: 'Lab - DISA STIG audit (Windows Server 2022)', description: 'Compliance checks from a STIG audit file, with credentials', template: 'SCAP and OVAL Auditing', families: 'Policy Compliance, Windows Compliance Checks, Settings', audit: 'Lab - Windows Server 2022 STIG (made-up checks)' }
      ],
      credentials: [{ id: '41', name: 'Lab SMB - svc-acas-scan', description: 'Windows domain account for credentialed scans', type: 'Windows', auth: 'Password', username: 'svc-acas-scan', domain: 'LAB' }],
      scans: [
        { id: '31', name: 'Lab servers - weekly credentialed', description: 'Every Saturday 02:00', policy: '21', assets: ['11'], ipList: '', credential: '41', schedule: { type: 'weekly', day: 'Saturday', time: '02:00' } },
        { id: '32', name: 'Lab servers - STIG audit', description: 'First Sunday of the month', policy: '23', assets: ['11'], ipList: '', credential: '41', schedule: { type: 'monthly', day: 'first Sunday', time: '03:00' } },
        { id: '33', name: 'Lab - host discovery', description: 'On demand', policy: '22', assets: ['11'], ipList: '', credential: '', schedule: { type: 'template' } }
      ],
      results: [], accept: [], recast: [], requests: [], reports: [], exports: [], changes: [], events: []
    };
    var base = baselineServers();
    function past(id, scan, days, hosts) {
      var t = daysAgo(days, 2), sc = W.scans.filter(function (s) { return s.id === scan; })[0], kind = POLICY_KIND[sc.policy], fs = [];
      hosts.forEach(function (n) { fs = fs.concat(findingsFor(n, kind, t, base[n], n === 'LAB-SQL01' ? '10.10.20.23' : null)); });
      W.results.push({ id: String(id), name: sc.name, scan: scan, policy: sc.policy, status: 'Completed', start: t, finish: t + (kind === 'audit' ? 900 : 1800), total: 3, scanned: hosts.length, hosts: hosts, findings: fs });
    }
    past(1095, '32', 38, ['LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01']);
    past(1102, '31', 37, ['LAB-WEB01', 'LAB-WEB02', 'LAB-SQL01']);
    past(1150, '31', 16, ['LAB-WEB01', 'LAB-WEB02']);
    past(1170, '31', 9, ['LAB-WEB01', 'LAB-WEB02']);
    past(1188, '32', 7, ['LAB-WEB01', 'LAB-WEB02']);
    past(1205, '31', 2, ['LAB-WEB01', 'LAB-WEB02']);
    W.firstSeen = {};
    W.results.forEach(function (r) { r.findings.forEach(function (x) { var k = fkey(x), d = FIRST[x.pluginID] ? daysAgo(FIRST[x.pluginID], 2) : r.start; if (!W.firstSeen[k] || d < W.firstSeen[k]) W.firstSeen[k] = d; }); });
    return W;
  }
  function fkey(x) { return x.host + '|' + x.pluginID + '|' + x.port + '|' + (x.check || ''); }

  // Rows for analysis: cumulative (newest vulnerability scan and newest audit of each address) or one scan result.
  function rowsFrom(W, source) {
    var rows = [];
    function row(x, r) {
      var p = PLUGINS[x.pluginID], sev = x.sev !== undefined ? x.sev : p.sev, k = fkey(x);
      var rc = W.recast.filter(function (q) { return q.plugin === x.pluginID && q.ip === x.ip && (!q.port || q.port === x.port); })[0];
      if (rc) sev = Number(rc.newSev);
      if (!W.firstSeen[k]) W.firstSeen[k] = r.start;
      var acc = W.accept.some(function (q) { return q.plugin === x.pluginID && q.ip === x.ip && (!q.port || q.port === x.port) && (q.expires === -1 || q.expires > nowS()); });
      return { pluginID: x.pluginID, name: x.name || p.name, sev: sev, ip: x.ip, dns: dnsOf(x.host), host: x.host, port: x.port, protocol: x.protocol, family: p.family,
        type: x.check ? 'compliance' : 'active', first: W.firstSeen[k], last: r.start, exploit: p.exploit || 'No', vpr: p.vpr || '', cvss: p.cvss || '', cve: p.cve || '', xref: p.xref || '',
        synopsis: p.synopsis, solution: p.solution, text: x.text, check: x.check || '', passed: x.passed, recast: !!rc, accepted: acc, result: r.id };
    }
    if (source && source !== 'cumulative') {
      var one = W.results.filter(function (r) { return r.id === String(source); })[0];
      if (!one || one.status !== 'Completed') return [];
      return one.findings.map(function (x) { return row(x, one); });
    }
    var latest = {};
    W.results.forEach(function (r) {
      if (r.status !== 'Completed') return;
      var audit = POLICY_KIND[r.policy] === 'audit', by = {};
      r.findings.forEach(function (x) { (by[x.ip] = by[x.ip] || []).push(x); });
      Object.keys(by).forEach(function (ip) {
        var kv = ip + '|v', ka = ip + '|a';
        if (!latest[kv] || latest[kv].r.start <= r.start) latest[kv] = { r: r, f: by[ip].filter(function (x) { return !x.check; }) };
        if (audit && by[ip].some(function (x) { return x.check; }) && (!latest[ka] || latest[ka].r.start <= r.start)) latest[ka] = { r: r, f: by[ip].filter(function (x) { return x.check; }) };
      });
    });
    Object.keys(latest).sort().forEach(function (k) { latest[k].f.forEach(function (x) { rows.push(row(x, latest[k].r)); }); });
    return rows;
  }

  var DEFAULT_FILTERS = { sev: [], pluginID: '', pluginName: '', ip: '', dns: '', exploit: '', firstOp: '', firstDays: '', lastOp: '', lastDays: '', xref: '', family: '', type: '', text: '', accept: 'non' };
  function applyFilters(rows, F) {
    return rows.filter(function (r) {
      if (F.sev.length && F.sev.indexOf(r.sev) < 0) return false;
      if (F.pluginID && F.pluginID.split(',').map(function (x) { return x.trim(); }).indexOf(r.pluginID) < 0) return false;
      if (F.pluginName && lc(r.name).indexOf(lc(F.pluginName)) < 0) return false;
      if (F.ip && F.ip.split(',').map(function (x) { return x.trim(); }).indexOf(r.ip) < 0) return false;
      if (F.dns && r.dns.indexOf(lc(F.dns).replace(/\*/g, '')) < 0) return false;
      if (F.exploit === 'yes' && r.exploit !== 'Yes') return false;
      if (F.exploit === 'no' && r.exploit === 'Yes') return false;
      if (F.firstOp && F.firstDays !== '') { var a = ageDays(r.first); if (F.firstOp === 'older' ? a < Number(F.firstDays) : a > Number(F.firstDays)) return false; }
      if (F.lastOp && F.lastDays !== '') { var b = ageDays(r.last); if (F.lastOp === 'older' ? b < Number(F.lastDays) : b > Number(F.lastDays)) return false; }
      if (F.xref && lc(r.xref).replace(/[#:\s]/g, '').indexOf(lc(F.xref).replace(/[#:\s]/g, '')) < 0) return false;
      if (F.family && lc(r.family).indexOf(lc(F.family)) < 0) return false;
      if (F.type && r.type !== F.type) return false;
      if (F.text && lc(r.text).indexOf(lc(F.text)) < 0) return false;
      if (F.accept === 'non' && r.accepted) return false;
      if (F.accept === 'accepted' && !r.accepted) return false;
      return true;
    });
  }
  function sortRows(rows) { return rows.sort(function (a, b) { return b.sev - a.sev || Number(a.pluginID) - Number(b.pluginID) || (a.ip < b.ip ? -1 : a.ip > b.ip ? 1 : 0); }); }
  function sumIp(rows) {
    var by = {};
    rows.forEach(function (r) { var x = by[r.ip] = by[r.ip] || { ip: r.ip, dns: r.dns, host: r.host, c: [0, 0, 0, 0, 0], last: 0 }; x.c[r.sev]++; x.last = Math.max(x.last, r.last); });
    return Object.keys(by).sort().map(function (k) { var x = by[k]; x.score = x.c[4] * 40 + x.c[3] * 10 + x.c[2] * 3 + x.c[1]; x.total = x.c.reduce(function (a, b) { return a + b; }, 0); return x; });
  }
  function sumId(rows) {
    var by = {};
    rows.forEach(function (r) { var k = r.pluginID + '|' + r.name; var x = by[k] = by[k] || { pluginID: r.pluginID, name: r.name, sev: r.sev, family: r.family, vpr: r.vpr, hosts: {} }; x.hosts[r.ip] = 1; x.sev = Math.max(x.sev, r.sev); });
    return Object.keys(by).map(function (k) { var x = by[k]; x.count = Object.keys(x.hosts).length; return x; })
      .sort(function (a, b) { return b.sev - a.sev || b.count - a.count || Number(a.pluginID) - Number(b.pluginID); });
  }

  // Which servers a scan's targets reach, and which addresses answer nobody.
  function targetsOf(W, scan) {
    var items = [];
    scan.assets.forEach(function (id) { var a = W.assets.filter(function (x) { return x.id === id; })[0]; if (a) items = items.concat(a.members); });
    String(scan.ipList || '').split(/[\s,]+/).forEach(function (x) { if (x) items.push(x); });
    var hosts = [], dead = [], seen = {};
    items.forEach(function (x) {
      var n = /^\d+\.\d+\.\d+\.\d+$/.test(x.trim()) ? hostOfIp(x) : hostOfName(x);
      if (n) { if (!seen[n]) { seen[n] = 1; hosts.push(n); } } else dead.push(x.trim());
    });
    return { items: items, hosts: hosts, dead: dead };
  }
  function scheduleText(s) {
    if (!s || s.type === 'template') return 'On demand';
    if (s.type === 'once') return 'Once, ' + (s.date || '') + ' ' + (s.time || '');
    if (s.type === 'daily') return 'Every day at ' + s.time;
    if (s.type === 'weekly') return 'Every ' + s.day + ' at ' + s.time;
    if (s.type === 'monthly') return 'Monthly, ' + s.day + ' at ' + s.time;
    return s.type;
  }
  function credOf(result, host) {
    var x = result.findings.filter(function (f) { return f.host === host && f.pluginID === '19506'; })[0];
    return !!(x && /Credentialed checks : yes/.test(x.text));
  }

  var KEYS = ['sev', 'pluginID', 'pluginName', 'ip', 'dns', 'exploit', 'firstOp', 'firstDays', 'lastOp', 'lastDays', 'xref', 'family', 'type', 'text', 'accept'];
  function filterSummary(F) {
    var p = [];
    if (F.sev.length) p.push('Severity is ' + F.sev.slice().sort().reverse().map(function (s) { return SEV[s]; }).join(', '));
    if (F.pluginID) p.push('Plugin ID ' + F.pluginID);
    if (F.pluginName) p.push('Plugin name contains "' + F.pluginName + '"');
    if (F.ip) p.push('IP ' + F.ip);
    if (F.dns) p.push('DNS name contains ' + F.dns);
    if (F.exploit) p.push('Exploit available: ' + F.exploit);
    if (F.firstOp && F.firstDays !== '') p.push('Discovered ' + (F.firstOp === 'older' ? 'more than ' : 'within ') + F.firstDays + ' days ago');
    if (F.lastOp && F.lastDays !== '') p.push('Last observed ' + (F.lastOp === 'older' ? 'more than ' : 'within ') + F.lastDays + ' days ago');
    if (F.xref) p.push('Cross reference contains ' + F.xref);
    if (F.family) p.push('Family contains ' + F.family);
    if (F.type) p.push('Plugin type ' + F.type);
    if (F.text) p.push('Plugin output contains "' + F.text + '"');
    p.push(F.accept === 'all' ? 'Accepted and not accepted' : F.accept === 'accepted' ? 'Accepted risks only' : 'Not accepted');
    return p.join('; ');
  }
  function csv(rows, cols) {
    function q(v) { v = String(v === undefined || v === null ? '' : v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }
    return [cols.map(function (c) { return q(c[0]); }).join(',')].concat(rows.map(function (r) { return cols.map(function (c) { return q(typeof c[1] === 'function' ? c[1](r) : r[c[1]]); }).join(','); })).join('\r\n') + '\r\n';
  }
  function download(name, text, type) {
    try {
      var blob = new Blob([text], { type: type || 'text/csv' }), a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
    } catch (e) { /* jsdom or old browser */ }
  }

  // ---------------------------------------------------------------- the console
  function Console(root, opts) {
    var self = this;
    this.root = root; this.opts = opts || {}; this.key = opts.store || 'psa-acas-console';
    this.load();
    this.view = { page: 'dashboard' };
    this.an = { source: 'cumulative', tool: 'sumip', F: clone(DEFAULT_FILTERS), detail: null };
    this.listeners = [];
    root.classList.add('scc');
    root.textContent = '';
    this.top = h('div', { class: 'scc-top' });
    this.body = h('div', { class: 'scc-body' });
    this.toastBox = h('div', { class: 'scc-toasts', 'aria-live': 'polite' });
    root.appendChild(this.top); root.appendChild(this.body); root.appendChild(this.toastBox);
    this.renderTop();
    this.timer = setInterval(function () { self.tick(); }, 1000);
    this.go(opts.start || 'dashboard');
  }
  var P = Console.prototype;
  P.load = function () {
    var W = null;
    try { W = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { W = null; }
    if (!W || W.v !== 3) W = freshWorld();
    this.W = W;
  };
  P.save = function () { try { localStorage.setItem(this.key, JSON.stringify(this.W)); } catch (e) { /* private mode */ } };
  P.reset = function () {
    try { localStorage.removeItem(this.key); } catch (e) { /* */ }
    this.W = freshWorld(); this.save();
    this.an = { source: 'cumulative', tool: 'sumip', F: clone(DEFAULT_FILTERS), detail: null };
    this.emit({ type: 'reset' });
    this.go('dashboard');
  };
  P.emit = function (ev) {
    ev.t = nowS();
    if (ev.type !== 'reset') { this.W.events.push(ev); if (this.W.events.length > 400) this.W.events.shift(); }
    this.save();
    this.listeners.forEach(function (fn) { fn(ev); });
  };
  P.on = function (fn) { this.listeners.push(fn); };
  P.toast = function (msg, kind) {
    var t = h('div', { class: 'scc-toast' + (kind ? ' ' + kind : '') }, msg);
    this.toastBox.appendChild(t);
    setTimeout(function () { t.classList.add('out'); setTimeout(function () { t.remove(); }, 400); }, 4200);
  };

  // Scans that are queued or running finish on their own; requests get the ISSM's answer.
  P.tick = function () {
    var W = this.W, changed = false, self = this, t = nowS();
    W.results.forEach(function (r) {
      if (r.status === 'Completed') return;
      if (r.status === 'Queued' && t >= r.queuedAt + 2) { r.status = 'Running'; changed = true; }
      if (r.status === 'Running' && t >= r.doneAt) {
        var kind = POLICY_KIND[r.policy], fs = [];
        r.hosts.forEach(function (n) { fs = fs.concat(findingsFor(n, kind, r.start, W.servers[n])); });
        r.findings = fs; r.status = 'Completed'; r.finish = t; changed = true;
        var cred = {}; r.hosts.forEach(function (n) { cred[n] = kind === 'disc' ? false : credOf(r, n); });
        self.toast('Scan result ' + r.id + ' (' + r.name + ') finished: ' + r.scanned + ' of ' + r.total + ' targets scanned.', 'ok');
        var open = {}; r.hosts.forEach(function (n) { open[n] = r.findings.filter(function (x) { return x.host === n; }).map(function (x) { return x.pluginID; }); });
        self.emit({ type: 'scan-done', result: r.id, scan: r.scan, kind: kind, hosts: r.hosts.slice(), dead: r.dead || [], cred: cred, open: open });
      }
    });
    W.requests.forEach(function (q) {
      if (q.status !== 'Sent' || t < q.sent + 6) return;
      var miss = [];
      if (!q.ticket) miss.push('the ticket number');
      if (!q.reason || q.reason.length < 20) miss.push('why it can\u2019t be fixed yet');
      if (!q.controls || q.controls.length < 10) miss.push('what reduces the risk until then');
      var until = q.until ? Math.floor(new Date(q.until + 'T23:59:59').getTime() / 1000) : 0;
      if (!until || isNaN(until)) miss.push('an end date');
      else if (until < t) miss.push('an end date in the future');
      else if (until > t + 366 * DAY) miss.push('an end date within a year');
      q.reviewed = t;
      if (miss.length) { q.status = 'Changes asked'; q.issm = 'Please add ' + miss.join(', ') + ', then send it again.'; }
      else {
        q.status = 'Approved'; q.issm = 'Approved. Accept risk rule created; it ends ' + q.until + '. Re-check before then.';
        W.accept.push({ id: String(W.nextRule++), plugin: q.plugin, ip: q.ip, host: q.host, port: q.port, comments: 'Approved by the ISSM. Ticket ' + q.ticket + '. ' + q.reason, expires: until, created: t, user: 'lab.issm' });
      }
      changed = true;
      self.toast('The lab ISSM answered request ' + q.id + ': ' + q.status + '.', q.status === 'Approved' ? 'ok' : 'warn');
      self.emit({ type: 'request-answer', id: q.id, status: q.status, plugin: q.plugin, host: q.host });
    });
    if (changed) { this.save(); this.refresh(); }
  };

  // ---- navigation
  var MENU = [
    ['dashboard', 'Dashboard'],
    ['Analysis', [['analysis', 'Vulnerabilities'], ['requests', 'Accept risk requests'], ['rules', 'Accept and recast rules']]],
    ['Scans', [['results', 'Scan Results'], ['scans', 'Active Scans'], ['policies', 'Policies'], ['credentials', 'Credentials']]],
    ['assets', 'Assets'],
    ['Reporting', [['reports', 'Reports'], ['reportresults', 'Report Results']]],
    ['servers', 'Lab servers']
  ];
  P.renderTop = function () {
    var self = this, nav = h('nav', { class: 'scc-nav', 'aria-label': 'Practice console' });
    MENU.forEach(function (m) {
      if (typeof m[1] === 'string') nav.appendChild(h('button', { type: 'button', class: 'scc-navbtn' + (m[0] === 'servers' ? ' scc-pretend' : ''), 'data-page': m[0], onclick: function () { self.go(m[0]); } }, m[1]));
      else {
        var wrap = h('div', { class: 'scc-dd' }), list = h('div', { class: 'scc-ddlist' });
        var b = h('button', { type: 'button', class: 'scc-navbtn', 'aria-haspopup': 'true', 'data-group': m[0], onclick: function (e) { e.stopPropagation(); var open = wrap.classList.contains('open'); self.closeMenus(); if (!open) wrap.classList.add('open'); } }, m[0] + ' \u25BE');
        m[1].forEach(function (x) { list.appendChild(h('button', { type: 'button', 'data-page': x[0], onclick: function () { self.closeMenus(); self.go(x[0]); } }, x[1])); });
        wrap.appendChild(b); wrap.appendChild(list); nav.appendChild(wrap);
      }
    });
    var user = h('div', { class: 'scc-dd scc-user' });
    var ulist = h('div', { class: 'scc-ddlist right' },
      h('div', { class: 'scc-ddinfo' }, h('strong', null, 'lab.test'), h('br'), 'Role: Security Analyst', h('br'), 'Group: Lab Servers', h('br'), 'Repository: Lab-Repo (IPv4)'),
      h('button', { type: 'button', onclick: function () { self.closeMenus(); self.go('account'); } }, 'My account'),
      h('button', { type: 'button', onclick: function () { self.closeMenus(); if (window.confirm('Start this practice lab over? Your scans, changes and requests here are cleared.')) self.reset(); } }, 'Reset lab'));
    user.appendChild(h('button', { type: 'button', class: 'scc-navbtn', onclick: function (e) { e.stopPropagation(); var open = user.classList.contains('open'); self.closeMenus(); if (!open) { user.classList.add('open'); self.emit({ type: 'page', page: 'usermenu' }); } } }, 'lab.test \u25BE'));
    user.appendChild(ulist);
    this.top.appendChild(h('div', { class: 'scc-brand' }, h('span', { class: 'scc-logo', 'aria-hidden': 'true' }, '\u25C8'), h('span', null, 'Practice scan console'), h('span', { class: 'scc-tag' }, 'made-up lab')));
    this.top.appendChild(nav);
    this.top.appendChild(user);
    document.addEventListener('click', function () { self.closeMenus(); });
  };
  P.closeMenus = function () { Array.prototype.forEach.call(this.root.querySelectorAll('.scc-dd.open'), function (x) { x.classList.remove('open'); }); };
  P.go = function (page, extra) {
    this.view = { page: page };
    if (extra) for (var k in extra) this.view[k] = extra[k];
    Array.prototype.forEach.call(this.top.querySelectorAll('[data-page]'), function (b) { b.classList.toggle('current', b.getAttribute('data-page') === page); });
    this.refresh();
    if (page !== 'analysis') this.emit({ type: 'page', page: page, id: this.view.id || '', tab: this.view.tab || '' });
    else this.emitView();
    if (this.body.scrollTo) this.body.scrollTo(0, 0);
  };
  P.refresh = function () {
    var pg = this['page_' + this.view.page] ? this.view.page : 'dashboard';
    var keep = this.body.querySelector('.scc-keepscroll'), y = keep ? keep.scrollTop : 0;
    this.body.textContent = '';
    this.body.appendChild(this['page_' + pg]());
    var k2 = this.body.querySelector('.scc-keepscroll'); if (k2 && y) k2.scrollTop = y;
  };
  function pageHead(title, sub, actions) {
    return h('div', { class: 'scc-head' }, h('div', null, h('h2', null, title), sub ? h('p', { class: 'scc-sub' }, sub) : null), actions ? h('div', { class: 'scc-actions' }, actions) : null);
  }
  function table(cols, rows, onRow) {
    var t = h('table', { class: 'scc-table' }), tr = h('tr');
    cols.forEach(function (c) { tr.appendChild(h('th', c[2] ? { class: c[2] } : null, c[0])); });
    t.appendChild(h('thead', null, tr));
    var tb = h('tbody');
    if (!rows.length) tb.appendChild(h('tr', null, h('td', { colspan: cols.length, class: 'scc-empty' }, 'No records match.')));
    rows.forEach(function (r) {
      var row = h('tr', onRow ? { class: 'click', tabindex: '0', onclick: function () { onRow(r); }, onkeydown: function (e) { if (e.key === 'Enter') onRow(r); } } : null);
      cols.forEach(function (c) { var v = typeof c[1] === 'function' ? c[1](r) : r[c[1]]; row.appendChild(h('td', c[2] ? { class: c[2] } : null, v)); });
      tb.appendChild(row);
    });
    t.appendChild(tb);
    return h('div', { class: 'scc-tablewrap' }, t);
  }
  function sevBadge(s) { return h('span', { class: 'scc-sev s' + s }, SEV[s]); }
  function card(title, body, cls) { return h('section', { class: 'scc-card' + (cls ? ' ' + cls : '') }, title ? h('h3', null, title) : null, body); }

  // ---- Dashboard
  P.page_dashboard = function () {
    var self = this, W = this.W, rows = applyFilters(rowsFrom(W, 'cumulative'), DEFAULT_FILTERS), c = [0, 0, 0, 0, 0];
    rows.forEach(function (r) { c[r.sev]++; });
    var tiles = h('div', { class: 'scc-tiles' });
    [4, 3, 2, 1].forEach(function (s) {
      tiles.appendChild(h('button', { type: 'button', class: 'scc-tile s' + s, onclick: function () { self.an.source = 'cumulative'; self.an.tool = 'listvuln'; self.an.F = clone(DEFAULT_FILTERS); self.an.F.sev = [s]; self.an.detail = null; self.go('analysis'); } },
        h('span', { class: 'n' }, String(c[s])), h('span', null, SEV[s])));
    });
    var ips = sumIp(rows);
    var hostRows = HOST_NAMES.map(function (n) {
      var lastR = null, lastCred = null;
      W.results.forEach(function (r) { if (r.status === 'Completed' && r.hosts.indexOf(n) >= 0 && POLICY_KIND[r.policy] !== 'disc') { if (!lastR || r.start > lastR.start) lastR = r; if (credOf(r, n) && (!lastCred || r.start > lastCred.start)) lastCred = r; } });
      var x = ips.filter(function (i) { return i.host === n && i.ip === HOSTS[n].ip; })[0];
      return { host: n, ip: HOSTS[n].ip, crit: x ? x.c[4] : 0, high: x ? x.c[3] : 0, med: x ? x.c[2] : 0, last: lastR ? lastR.start : 0, cred: lastCred ? lastCred.start : 0 };
    });
    var hostTable = table([
      ['Server', 'host'], ['Address', 'ip'],
      ['Critical', function (r) { return String(r.crit); }, 'num'], ['High', function (r) { return String(r.high); }, 'num'], ['Medium', function (r) { return String(r.med); }, 'num'],
      ['Last scanned', function (r) { return r.last ? ageDays(r.last) + ' days ago' : 'never'; }],
      ['Last credentialed scan', function (r) { return r.cred ? ageDays(r.cred) + ' days ago' : h('span', { class: 'scc-bad' }, 'none on record'); }]
    ], hostRows, function (r) { self.an.source = 'cumulative'; self.an.tool = 'listvuln'; self.an.F = clone(DEFAULT_FILTERS); self.an.F.ip = r.ip; self.an.detail = null; self.go('analysis'); });
    var vulnResults = W.results.filter(function (r) { return r.status === 'Completed' && POLICY_KIND[r.policy] === 'vuln'; }).sort(function (a, b) { return a.start - b.start; }).slice(-6);
    var trend = h('div', { class: 'scc-trend' });
    var max = 1;
    var tv = vulnResults.map(function (r) { var n = r.findings.filter(function (x) { var p = PLUGINS[x.pluginID]; return (x.sev !== undefined ? x.sev : p.sev) >= 3; }).length; max = Math.max(max, n); return [r, n]; });
    tv.forEach(function (p) { trend.appendChild(h('div', { class: 'bar', title: 'Result ' + p[0].id + ': ' + p[1] + ' critical and high' }, h('span', { style: 'height:' + Math.round(p[1] / max * 100) + '%' }), h('em', null, String(p[1])), h('small', null, fmtDate(p[0].start).replace(/, \d{4}$/, '')))); });
    var newest = W.results.slice().sort(function (a, b) { return b.start - a.start; }).slice(0, 4);
    return h('div', { class: 'scc-page' },
      pageHead('Dashboard', 'Cumulative view: the newest scan of each address. Accepted risks are left out.'),
      tiles,
      h('div', { class: 'scc-grid2' },
        card('Servers in the inventory', hostTable),
        card('Critical and high per weekly scan', h('div', null, trend, h('p', { class: 'scc-small' }, 'Fewer servers scanned also means fewer findings: check the scan covered every server before you call a drop progress.')))),
      card('Newest scan results', table([['ID', 'id'], ['Name', 'name'], ['Status', 'status'], ['Started', function (r) { return fmt(r.start); }], ['Scanned', function (r) { return r.scanned + ' of ' + r.total; }]], newest, function (r) { self.go('result', { id: r.id }); })));
  };

  // ---- My account
  P.page_account = function () {
    return h('div', { class: 'scc-page' }, pageHead('My account', 'What your role can see and do in this lab.'),
      card(null, h('dl', { class: 'scc-dl' },
        h('dt', null, 'User name'), h('dd', null, 'lab.test'), h('dt', null, 'Role'), h('dd', null, 'Security Analyst'),
        h('dt', null, 'Group'), h('dd', null, 'Lab Servers (can see 10.10.20.0/24)'), h('dt', null, 'Repository'), h('dd', null, 'Lab-Repo: IPv4, active scan results'),
        h('dt', null, 'Can'), h('dd', null, 'Read results, run analysis, build asset lists and scans, launch scans, write reports, request risk acceptance.'),
        h('dt', null, 'Can\u2019t'), h('dd', null, 'Edit the shared scan policies, see stored passwords, or approve risk acceptance: only the ISSM approves it and creates the rule, even though this role has the permission.'))));
  };

  // ---- Analysis
  P.emitView = function () {
    var F = this.an.F, f = {}; KEYS.forEach(function (k) { f[k] = k === 'sev' ? F.sev.slice().sort() : F[k]; });
    var src = this.an.source, newest = this.newestResult();
    this.emit({ type: 'view', page: 'analysis', tool: this.an.tool, source: src, newest: !!(newest && src === newest.id), f: f, detail: this.an.detail ? this.an.detail.pluginID + '|' + this.an.detail.host : '' });
  };
  P.newestResult = function (kind) { return this.W.results.filter(function (r) { return r.status === 'Completed' && (!kind || POLICY_KIND[r.policy] === kind); }).sort(function (a, b) { return b.start - a.start; })[0]; };
  P.analysisRows = function () { return applyFilters(rowsFrom(this.W, this.an.source), this.an.F); };
  P.page_analysis = function () {
    var self = this, W = this.W, A = this.an;
    if (A.detail) return this.detailPage(A.detail);
    var rows = this.analysisRows();
    var srcSel = h('select', { 'aria-label': 'Source', onchange: function () { A.source = this.value; self.refresh(); self.emitView(); } },
      h('option', { value: 'cumulative' }, 'Cumulative (newest scan of each address)'));
    W.results.filter(function (r) { return r.status === 'Completed'; }).sort(function (a, b) { return b.start - a.start; }).forEach(function (r) {
      srcSel.appendChild(h('option', { value: r.id }, 'Scan result ' + r.id + ': ' + r.name + ' (' + fmtDate(r.start) + ')'));
    });
    srcSel.value = A.source;
    var tools = [['sumip', 'IP Summary'], ['sumid', 'Vulnerability Summary'], ['listvuln', 'Vulnerability List'], ['vulndetails', 'Vulnerability Detail List']];
    var toolBar = h('div', { class: 'scc-toolbar', role: 'tablist' });
    tools.forEach(function (t) { toolBar.appendChild(h('button', { type: 'button', role: 'tab', class: 'scc-tab' + (A.tool === t[0] ? ' current' : ''), 'aria-selected': A.tool === t[0] ? 'true' : 'false', onclick: function () { A.tool = t[0]; self.refresh(); self.emitView(); } }, t[1])); });
    var out;
    if (A.tool === 'sumip') {
      out = table([['IP Address', 'ip'], ['DNS Name', 'dns'], ['Score', function (r) { return String(r.score); }, 'num'],
        ['Critical', function (r) { return String(r.c[4]); }, 'num'], ['High', function (r) { return String(r.c[3]); }, 'num'], ['Medium', function (r) { return String(r.c[2]); }, 'num'],
        ['Low', function (r) { return String(r.c[1]); }, 'num'], ['Info', function (r) { return String(r.c[0]); }, 'num'], ['Last seen', function (r) { return fmt(r.last) + ' (' + ageDays(r.last) + ' days)'; }]],
        sumIp(rows), function (r) { A.F.ip = r.ip; A.tool = 'listvuln'; self.refresh(); self.emitView(); });
    } else if (A.tool === 'sumid') {
      out = table([['Plugin ID', 'pluginID'], ['Name', 'name'], ['Family', 'family'], ['Severity', function (r) { return sevBadge(r.sev); }], ['VPR', 'vpr', 'num'], ['Hosts', function (r) { return String(r.count); }, 'num']],
        sumId(rows), function (r) { A.F.pluginID = r.pluginID; A.tool = 'listvuln'; self.refresh(); self.emitView(); });
    } else if (A.tool === 'listvuln') {
      out = table([['Plugin ID', 'pluginID'], ['Name', function (r) { return r.name + (r.recast ? ' (recast)' : '') + (r.accepted ? ' (accepted)' : ''); }], ['Severity', function (r) { return sevBadge(r.sev); }],
        ['IP Address', 'ip'], ['DNS Name', 'dns'], ['Port', function (r) { return r.port + '/' + lc(r.protocol); }], ['Exploit', 'exploit'], ['VPR', 'vpr', 'num'],
        ['First seen', function (r) { return ageDays(r.first) + ' days ago'; }], ['Last seen', function (r) { return ageDays(r.last) + ' days ago'; }]],
        sortRows(rows), function (r) { A.detail = { pluginID: r.pluginID, host: r.host, ip: r.ip, port: r.port, check: r.check }; self.refresh(); self.emitView(); });
    } else {
      out = h('div', { class: 'scc-details' });
      var list = sortRows(rows);
      if (!list.length) out.appendChild(h('p', { class: 'scc-empty' }, 'No records match.'));
      list.slice(0, 60).forEach(function (r) { out.appendChild(self.detailCard(r, true)); });
      if (list.length > 60) out.appendChild(h('p', { class: 'scc-small' }, 'Showing the first 60 of ' + list.length + '. Narrow the filters to see the rest.'));
    }
    var count = A.tool === 'sumip' ? sumIp(rows).length + ' hosts' : A.tool === 'sumid' ? sumId(rows).length + ' plugins' : rows.length + ' findings';
    return h('div', { class: 'scc-page scc-analysis' },
      pageHead('Vulnerability analysis', null, [btn('Export CSV', function () { self.exportCsv(); }), btn('Clear filters', function () { A.F = clone(DEFAULT_FILTERS); self.refresh(); self.emitView(); }, 'ghost')]),
      h('div', { class: 'scc-srcrow' }, h('label', null, 'Source ', srcSel)),
      toolBar,
      h('div', { class: 'scc-an' }, this.filterPanel(),
        h('div', { class: 'scc-anout' }, h('p', { class: 'scc-filterline' }, h('strong', null, count), ' \u00b7 ', filterSummary(A.F)), out)));
  };
  P.filterPanel = function () {
    var self = this, F = this.an.F, form = h('form', { class: 'scc-filters', onsubmit: function (e) { e.preventDefault(); apply(); } });
    function field(label, ctl) { return h('label', { class: 'scc-field' }, h('span', null, label), ctl); }
    var sevBox = h('fieldset', { class: 'scc-field' }, h('legend', null, 'Severity'));
    [4, 3, 2, 1, 0].forEach(function (s) { sevBox.appendChild(h('label', { class: 'scc-check' }, h('input', { type: 'checkbox', name: 'sev', value: String(s), checked: F.sev.indexOf(s) >= 0 }), ' ', SEV[s])); });
    function text(name, ph) { return h('input', { type: 'text', name: name, value: F[name], placeholder: ph || '' }); }
    function sel(name, options) { var s = h('select', { name: name }); options.forEach(function (o) { s.appendChild(h('option', { value: o[0], selected: F[name] === o[0] }, o[1])); }); return s; }
    form.appendChild(h('h3', null, 'Filters'));
    form.appendChild(sevBox);
    form.appendChild(field('Plugin ID', text('pluginID', 'e.g. 42873')));
    form.appendChild(field('Plugin name contains', text('pluginName')));
    form.appendChild(field('IP address', text('ip', 'e.g. 10.10.20.21')));
    form.appendChild(field('DNS name contains', text('dns', 'e.g. lab-web01')));
    form.appendChild(field('Exploit available', sel('exploit', [['', 'Any'], ['yes', 'Yes'], ['no', 'No']])));
    form.appendChild(h('div', { class: 'scc-field' }, h('span', null, 'Vulnerability discovered'), h('div', { class: 'scc-pair' }, sel('firstOp', [['', 'Any time'], ['older', 'More than'], ['within', 'Within']]), h('input', { type: 'number', min: '0', name: 'firstDays', value: F.firstDays, 'aria-label': 'days', placeholder: 'days' }), h('span', null, 'days ago'))));
    form.appendChild(h('div', { class: 'scc-field' }, h('span', null, 'Vulnerability last observed'), h('div', { class: 'scc-pair' }, sel('lastOp', [['', 'Any time'], ['older', 'More than'], ['within', 'Within']]), h('input', { type: 'number', min: '0', name: 'lastDays', value: F.lastDays, 'aria-label': 'days', placeholder: 'days' }), h('span', null, 'days ago'))));
    form.appendChild(field('Cross reference contains', text('xref', 'e.g. IAVA')));
    form.appendChild(field('Plugin family contains', text('family')));
    form.appendChild(field('Plugin type', sel('type', [['', 'Any'], ['active', 'Vulnerability (active)'], ['compliance', 'Compliance']])));
    form.appendChild(field('Plugin output contains', text('text')));
    form.appendChild(field('Accept risk', sel('accept', [['non', 'Non-accepted risks'], ['accepted', 'Accepted risks'], ['all', 'All']])));
    function apply() {
      var fd = form.elements;
      F.sev = Array.prototype.filter.call(form.querySelectorAll('input[name=sev]'), function (x) { return x.checked; }).map(function (x) { return Number(x.value); });
      ['pluginID', 'pluginName', 'ip', 'dns', 'exploit', 'firstOp', 'firstDays', 'lastOp', 'lastDays', 'xref', 'family', 'type', 'text', 'accept'].forEach(function (k) { F[k] = String(fv(form, k)).trim(); });
      self.refresh(); self.emitView();
    }
    form.appendChild(h('div', { class: 'scc-formbtns' }, h('button', { type: 'submit', class: 'scc-btn' }, 'Apply')));
    return form;
  };
  P.detailCard = function (r, compact) {
    var self = this;
    var head = h('div', { class: 'scc-dhead' }, sevBadge(r.sev), h('strong', null, ' ' + r.pluginID + ' \u00b7 ' + r.name),
      h('span', { class: 'scc-small' }, ' on ' + r.host + ' (' + r.ip + '), port ' + r.port + '/' + lc(r.protocol)));
    var dl = h('dl', { class: 'scc-dl' },
      h('dt', null, 'Severity'), h('dd', null, SEV[r.sev] + (r.recast ? ' (recast)' : '') + (r.accepted ? ' \u00b7 accepted risk' : '')),
      r.cvss ? [h('dt', null, 'CVSS v3 base'), h('dd', null, r.cvss)] : null,
      r.vpr ? [h('dt', null, 'VPR'), h('dd', null, r.vpr)] : null,
      h('dt', null, 'Exploit available'), h('dd', null, r.exploit),
      h('dt', null, 'Family'), h('dd', null, r.family + (r.type === 'compliance' ? ' (compliance)' : '')),
      r.cve ? [h('dt', null, 'CVE'), h('dd', null, r.cve)] : null,
      r.xref ? [h('dt', null, 'Cross references'), h('dd', null, r.xref)] : null,
      h('dt', null, 'First seen'), h('dd', null, fmt(r.first) + ' (' + ageDays(r.first) + ' days ago)'),
      h('dt', null, 'Last seen'), h('dd', null, fmt(r.last) + ' (' + ageDays(r.last) + ' days ago), scan result ' + r.result));
    var body = [head,
      h('h4', null, 'Plugin output'), h('pre', { class: 'scc-pre' }, r.text),
      dl,
      h('h4', null, 'Synopsis'), h('p', null, r.synopsis), h('h4', null, 'Solution'), h('p', null, r.solution)];
    if (compact) body.push(h('p', null, btn('Open this finding', function () { self.an.detail = { pluginID: r.pluginID, host: r.host, ip: r.ip, port: r.port, check: r.check }; self.refresh(); self.emitView(); }, 'ghost small')));
    return h('article', { class: 'scc-dcard' }, body);
  };
  P.findRow = function (d) {
    var rows = rowsFrom(this.W, this.an.source);
    return rows.filter(function (r) { return r.pluginID === d.pluginID && r.ip === d.ip && r.port === d.port && r.check === (d.check || ''); })[0];
  };
  P.detailPage = function (d) {
    var self = this, r = this.findRow(d);
    var back = btn('\u2190 Back to the list', function () { self.an.detail = null; self.refresh(); self.emitView(); }, 'ghost');
    if (!r) return h('div', { class: 'scc-page' }, pageHead('Finding', 'This finding isn\u2019t in the chosen source any more.', back));
    var line = r.host + ' | ' + r.pluginID + ' ' + r.name.replace(/ \(lab\)$/, '') + ' | ' + SEV[r.sev] + ' | ' + r.port + '/' + lc(r.protocol) + ' | ' + (r.text.split('\n').filter(function (x) { return x.trim(); }).slice(0, 1)[0] || '').trim() + ' | first seen ' + ageDays(r.first) + ' days ago';
    var actions = [back,
      btn('Copy one-line summary', function () { self.copy(line); self.emit({ type: 'copy-line', pluginID: r.pluginID, host: r.host }); }, 'ghost'),
      btn('Recast risk\u2026', function () { self.recastForm(r); }, 'ghost'),
      btn('Accept risk\u2026', function () { self.acceptRefused(r); }, 'ghost')];
    return h('div', { class: 'scc-page' }, pageHead('Finding detail', null, actions), this.detailCard(r, false), h('div', { class: 'scc-formslot' }));
  };
  P.copy = function (text) {
    var self = this;
    function ok() { self.toast('Copied: ' + text); }
    try { if (navigator.clipboard && navigator.clipboard.writeText) { navigator.clipboard.writeText(text).then(ok, ok); return; } } catch (e) { /* */ }
    ok();
  };
  P.slot = function () { return this.body.querySelector('.scc-formslot'); };
  P.acceptRefused = function (r) {
    var self = this, s = this.slot(); s.textContent = '';
    this.emit({ type: 'accept-refused', pluginID: r.pluginID, host: r.host });
    s.appendChild(card('Accept risk', [
      h('p', { class: 'scc-note warn' }, 'Your role has the accept risk permission, but in this lab only the ISSM approves a risk acceptance and creates the rule. Send the ISSM a request instead, with the reason, what reduces the risk until then, and an end date.'),
      btn('Write the request', function () { self.requestForm(r); })]));
  };
  P.requestForm = function (r, prev) {
    var self = this, s = this.slot(); s.textContent = '';
    var def = prev || {};
    var f = h('form', { class: 'scc-form', onsubmit: function (e) {
      e.preventDefault();
      var q = { id: String(self.W.nextRequest++), plugin: r.pluginID, pname: r.name, host: r.host, ip: r.ip, port: r.port, ticket: fv(f, 'ticket').trim(), reason: fv(f, 'reason').trim(), controls: fv(f, 'controls').trim(), evidence: fv(f, 'evidence').trim(), until: fv(f, 'until'), sent: nowS(), status: 'Sent', by: 'lab.test' };
      self.W.requests.push(q); self.save();
      self.toast('Request ' + q.id + ' sent to the lab ISSM. The ISSM answers in a few seconds here (at work, in their own time).');
      self.emit({ type: 'request', id: q.id, plugin: q.plugin, host: q.host, ip: q.ip, ticket: q.ticket, until: q.until });
      self.go('requests');
    } },
      h('p', null, h('strong', null, 'Finding: '), r.pluginID + ' ' + r.name + ' on ' + r.host + ' (' + r.ip + '), port ' + r.port),
      h('label', { class: 'scc-field' }, h('span', null, 'Ticket number'), h('input', { name: 'ticket', type: 'text', value: def.ticket || '', placeholder: 'e.g. 4821' })),
      h('label', { class: 'scc-field' }, h('span', null, 'Why it can\u2019t be fixed yet'), h('textarea', { name: 'reason', rows: '3' }, def.reason || '')),
      h('label', { class: 'scc-field' }, h('span', null, 'What reduces the risk until then'), h('textarea', { name: 'controls', rows: '2' }, def.controls || '')),
      h('label', { class: 'scc-field' }, h('span', null, 'Evidence (plugin output, owner\u2019s note)'), h('textarea', { name: 'evidence', rows: '3' }, def.evidence || r.text)),
      h('label', { class: 'scc-field' }, h('span', null, 'Until (end date)'), h('input', { name: 'until', type: 'date', value: def.until || '' })),
      h('div', { class: 'scc-formbtns' }, h('button', { type: 'submit', class: 'scc-btn' }, 'Send to the ISSM')));
    s.appendChild(card('Risk acceptance request', f));
  };
  P.recastForm = function (r) {
    var self = this, s = this.slot(); s.textContent = '';
    var sel = h('select', { name: 'sev' }); [0, 1, 2, 3, 4].forEach(function (x) { sel.appendChild(h('option', { value: String(x), selected: x === 0 }, SEV[x])); });
    var f = h('form', { class: 'scc-form', onsubmit: function (e) {
      e.preventDefault();
      var c = fv(f, 'comments').trim();
      if (c.length < 15) { self.toast('Write the reason and the evidence in the comments first: a rule without it is useless to the next person.', 'warn'); return; }
      var rule = { id: String(self.W.nextRule++), plugin: r.pluginID, ip: r.ip, host: r.host, port: r.port, newSev: Number(sel.value), comments: c, created: nowS(), user: 'lab.test' };
      self.W.recast.push(rule); self.save();
      self.toast('Recast rule ' + rule.id + ' created: ' + r.pluginID + ' on ' + r.host + ' now shows as ' + SEV[rule.newSev] + '.');
      self.emit({ type: 'recast', plugin: r.pluginID, host: r.host, sev: rule.newSev });
      self.an.detail = null; self.go('rules');
    } },
      h('p', { class: 'scc-note' }, 'A recast changes the severity this finding shows with, for this host and port. Use it only through your site\u2019s process (many sites route recasts through the ISSM too), and only with evidence in the comments.'),
      h('label', { class: 'scc-field' }, h('span', null, 'New severity'), sel),
      h('label', { class: 'scc-field' }, h('span', null, 'Comments: reason and evidence'), h('textarea', { name: 'comments', rows: '3' })),
      h('div', { class: 'scc-formbtns' }, h('button', { type: 'submit', class: 'scc-btn' }, 'Create recast rule')));
    s.appendChild(card('Recast risk', f));
  };
  P.exportCsv = function () {
    var A = this.an, rows = this.analysisRows(), name = 'acas-' + A.tool + '-' + stamp() + '.csv', text;
    if (A.tool === 'sumip') text = csv(sumIp(rows), [['IP Address', 'ip'], ['DNS Name', 'dns'], ['Score', 'score'], ['Critical', function (r) { return r.c[4]; }], ['High', function (r) { return r.c[3]; }], ['Medium', function (r) { return r.c[2]; }], ['Low', function (r) { return r.c[1]; }], ['Info', function (r) { return r.c[0]; }], ['Last Seen', function (r) { return fmt(r.last); }]]);
    else if (A.tool === 'sumid') text = csv(sumId(rows), [['Plugin ID', 'pluginID'], ['Name', 'name'], ['Family', 'family'], ['Severity', function (r) { return SEV[r.sev]; }], ['VPR', 'vpr'], ['Hosts', 'count']]);
    else text = csv(sortRows(rows), [['Plugin ID', 'pluginID'], ['Plugin Name', 'name'], ['Severity', function (r) { return SEV[r.sev]; }], ['IP Address', 'ip'], ['DNS Name', 'dns'], ['Port', 'port'], ['Exploit Available', 'exploit'], ['VPR', 'vpr'], ['Cross References', 'xref'], ['First Seen', function (r) { return fmt(r.first); }], ['Last Seen', function (r) { return fmt(r.last); }], ['Days Open', function (r) { return ageDays(r.first); }]].concat(A.tool === 'vulndetails' ? [['Plugin Output', 'text'], ['Solution', 'solution']] : []));
    var count = text.split('\r\n').length - 2;
    this.W.exports.push({ name: name, tool: A.tool, filters: filterSummary(A.F), rows: count, t: nowS() });
    download(name, text);
    this.toast('Exported ' + name + ': ' + count + ' rows. Filters: ' + filterSummary(A.F) + '.');
    var f = {}; KEYS.forEach(function (k) { f[k] = k === 'sev' ? A.F.sev.slice().sort() : A.F[k]; });
    this.emit({ type: 'export', tool: A.tool, source: A.source, f: f, rows: count, name: name });
  };

  // ---- Requests and rules
  P.page_requests = function () {
    var self = this, W = this.W;
    var list = W.requests.slice().reverse();
    var out = h('div', { class: 'scc-page' }, pageHead('Accept risk requests', 'Requests you sent to the lab ISSM. Only the ISSM approves them and creates the accept risk rule.'));
    if (!list.length) out.appendChild(card(null, h('p', null, 'No requests yet. Open a finding in Analysis and choose Accept risk to write one.')));
    list.forEach(function (q) {
      out.appendChild(card('Request ' + q.id + ': ' + q.plugin + ' on ' + q.host + ' (port ' + q.port + ')', [
        h('p', null, h('span', { class: 'scc-status ' + lc(q.status).replace(/\s+/g, '-') }, q.status), ' \u00b7 sent ' + fmt(q.sent) + (q.reviewed ? ' \u00b7 answered ' + fmt(q.reviewed) : '')),
        h('dl', { class: 'scc-dl' }, h('dt', null, 'Ticket'), h('dd', null, q.ticket || '(none)'), h('dt', null, 'Reason'), h('dd', null, q.reason || '(none)'), h('dt', null, 'Reduces the risk'), h('dd', null, q.controls || '(none)'), h('dt', null, 'Until'), h('dd', null, q.until || '(none)')),
        q.issm ? h('p', { class: 'scc-note' + (q.status === 'Approved' ? '' : ' warn') }, h('strong', null, 'ISSM: '), q.issm) : null,
        q.status === 'Changes asked' ? btn('Fix and send again', function () {
          var r = rowsFrom(W, 'cumulative').filter(function (x) { return x.pluginID === q.plugin && x.ip === q.ip && x.port === q.port; })[0] || { pluginID: q.plugin, name: q.pname, host: q.host, ip: q.ip, port: q.port, text: q.evidence };
          q.status = 'Replaced'; self.save();
          self.an.source = 'cumulative'; self.an.detail = { pluginID: q.plugin, host: q.host, ip: q.ip, port: q.port, check: '' };
          self.go('analysis'); setTimeout(function () { if (self.slot()) self.requestForm(r, q); }, 0);
        }) : null]));
    });
    return out;
  };
  P.page_rules = function () {
    var W = this.W;
    return h('div', { class: 'scc-page' }, pageHead('Accept and recast rules', 'Read-only for your role, except recast rules you create.'),
      card('Accept risk rules', table([['ID', 'id'], ['Plugin', 'plugin'], ['Host', function (r) { return r.host + ' (' + r.ip + ')'; }], ['Port', 'port'], ['Created by', 'user'], ['Created', function (r) { return fmt(r.created); }], ['Expires', function (r) { return r.expires === -1 ? 'never' : fmtDate(r.expires); }], ['Comments', 'comments']], W.accept)),
      card('Recast risk rules', table([['ID', 'id'], ['Plugin', 'plugin'], ['Host', function (r) { return r.host + ' (' + r.ip + ')'; }], ['Port', 'port'], ['New severity', function (r) { return SEV[r.newSev]; }], ['Created by', 'user'], ['Comments', 'comments']], W.recast)));
  };

  // ---- Scan results
  P.page_results = function () {
    var self = this, list = this.W.results.slice().sort(function (a, b) { return b.start - a.start; });
    return h('div', { class: 'scc-page' }, pageHead('Scan Results', 'Every scan run, newest first. Open one to see its hosts, or analyze it on its own.'),
      table([['ID', 'id'], ['Name', 'name'], ['Status', function (r) { return h('span', { class: 'scc-status ' + lc(r.status) }, r.status); }], ['Started', function (r) { return fmt(r.start); }],
        ['Duration', function (r) { return r.status === 'Completed' ? Math.round((r.finish - r.start) / 60) + ' min' : ''; }], ['Scanned', function (r) { return r.scanned + ' of ' + r.total; }]],
        list, function (r) { self.go('result', { id: r.id }); }));
  };
  P.page_result = function () {
    var self = this, W = this.W, r = W.results.filter(function (x) { return x.id === self.view.id; })[0];
    if (!r) return h('div', { class: 'scc-page' }, pageHead('Scan result', 'Not found.'));
    var sc = W.scans.filter(function (s) { return s.id === r.scan; })[0], pol = W.policies.filter(function (p) { return p.id === r.policy; })[0];
    var hostRows = r.hosts.map(function (n) {
      var f = r.findings.filter(function (x) { return x.host === n; }), c = [0, 0, 0, 0, 0];
      f.forEach(function (x) { var p = PLUGINS[x.pluginID]; c[x.sev !== undefined ? x.sev : p.sev]++; });
      var ip = (f[0] && f[0].ip) || HOSTS[n].ip;
      return { host: n, ip: ip, c: c, cred: POLICY_KIND[r.policy] === 'disc' ? 'n/a' : credOf(r, n) ? 'yes' : 'no' };
    });
    var acts = [btn('Analyze this result', function () { self.an.source = r.id; self.an.tool = 'sumip'; self.an.F = clone(DEFAULT_FILTERS); self.an.detail = null; self.go('analysis'); }, r.status === 'Completed' ? '' : 'disabled'), btn('\u2190 All scan results', function () { self.go('results'); }, 'ghost')];
    return h('div', { class: 'scc-page' }, pageHead('Scan result ' + r.id + ': ' + r.name, null, acts),
      card(null, h('dl', { class: 'scc-dl' }, h('dt', null, 'Status'), h('dd', null, r.status), h('dt', null, 'Started'), h('dd', null, fmt(r.start)),
        h('dt', null, 'Policy'), h('dd', null, pol ? pol.name : r.policy), h('dt', null, 'Scan'), h('dd', null, (sc ? sc.name : 'deleted scan') + ' (ID ' + r.scan + ')'),
        h('dt', null, 'Targets'), h('dd', null, r.total + ' in the scan\u2019s targets, ' + r.scanned + ' scanned'),
        r.dead && r.dead.length ? [h('dt', null, 'No answer from'), h('dd', null, r.dead.join(', '))] : null)),
      r.status === 'Completed' ? card('Hosts in this result', table([['Server', 'host'], ['Address', 'ip'], ['Critical', function (x) { return String(x.c[4]); }, 'num'], ['High', function (x) { return String(x.c[3]); }, 'num'], ['Medium', function (x) { return String(x.c[2]); }, 'num'], ['Info', function (x) { return String(x.c[0]); }, 'num'], ['Credentialed', function (x) { return x.cred === 'no' ? h('span', { class: 'scc-bad' }, 'no') : x.cred; }]], hostRows,
        function (x) { self.an.source = r.id; self.an.tool = 'listvuln'; self.an.F = clone(DEFAULT_FILTERS); self.an.F.ip = x.ip; self.an.detail = null; self.go('analysis'); })) : card(null, h('p', null, r.status + '\u2026 the result appears here when the scan finishes.')),
      r.status === 'Completed' ? this.compareCard(r) : null);
  };
  // Compare two scan results by host and plugin: FIXED, STILL OPEN or NEW (low and up, and failed compliance checks).
  P.compareCard = function (r) {
    var self = this, W = this.W;
    var others = W.results.filter(function (x) { return x.status === 'Completed' && x.id !== r.id && POLICY_KIND[x.policy] !== 'disc'; }).sort(function (a, b) { return b.start - a.start; });
    var sel = h('select', { 'aria-label': 'Compare with', onchange: function () { if (this.value) { self.view.cmp = this.value; self.refresh(); var o = W.results.filter(function (x) { return x.id === sel.value; })[0]; var pair = o.start < r.start ? [o, r] : [r, o]; self.emit({ type: 'compare', before: pair[0].id, after: pair[1].id, hosts: pair[1].hosts.filter(function (n) { return pair[0].hosts.indexOf(n) >= 0; }) }); } } },
      h('option', { value: '' }, 'Choose a scan result\u2026'));
    others.forEach(function (o) { sel.appendChild(h('option', { value: o.id, selected: self.view.cmp === o.id }, 'Scan result ' + o.id + ': ' + o.name + ' (' + fmtDate(o.start) + ')')); });
    var body = [h('p', null, h('label', null, 'Compare with ', sel))];
    var o = W.results.filter(function (x) { return x.id === self.view.cmp; })[0];
    if (o) {
      var before = o.start < r.start ? o : r, after = before === o ? r : o;
      var common = after.hosts.filter(function (n) { return before.hosts.indexOf(n) >= 0; });
      function keyed(res) { var m = {}; res.findings.forEach(function (x) { if (common.indexOf(x.host) < 0) return; var p = PLUGINS[x.pluginID], sev = x.sev !== undefined ? x.sev : p.sev; if (sev < 1) return; m[x.host + '|' + x.pluginID + '|' + x.port + '|' + (x.check || '')] = { host: x.host, pluginID: x.pluginID, name: x.name || p.name, sev: sev, port: x.port }; }); return m; }
      var A = keyed(before), B = keyed(after), keys = Object.keys(A).concat(Object.keys(B).filter(function (k) { return !A[k]; })).sort();
      var rows = keys.map(function (k) { var x = A[k] || B[k]; return { host: x.host, pluginID: x.pluginID, name: x.name, sev: x.sev, port: x.port, b: A[k] ? 'yes' : 'no', a: B[k] ? 'yes' : 'no', st: A[k] && !B[k] ? 'FIXED' : A[k] ? 'STILL OPEN' : 'NEW' }; });
      body.push(h('p', { class: 'scc-small' }, 'Before: scan result ' + before.id + ' (' + fmt(before.start) + '). After: scan result ' + after.id + ' (' + fmt(after.start) + '). Hosts in both: ' + (common.join(', ') || 'none') + '. A finding only counts as fixed if the after scan was credentialed for that host.'));
      body.push(table([['Server', 'host'], ['Plugin', 'pluginID'], ['Name', 'name'], ['Severity', function (x) { return sevBadge(x.sev); }], ['Port', 'port'], ['Before', 'b'], ['After', 'a'],
        ['Status', function (x) { return h('strong', { class: x.st === 'FIXED' ? 'scc-ok' : x.st === 'NEW' ? 'scc-bad' : '' }, x.st); }]], rows));
      var nc = common.filter(function (n) { return !credOf(after, n); });
      if (nc.length) body.push(h('p', { class: 'scc-note warn' }, 'Not credentialed in the after scan: ' + nc.join(', ') + '. Findings that need a login can\u2019t be called fixed there.'));
    }
    return card('Compare with another scan result', body);
  };

  // ---- Active scans
  P.page_scans = function () {
    var self = this, W = this.W;
    return h('div', { class: 'scc-page' }, pageHead('Active Scans', 'Scan definitions: what to scan, with which policy and credential, and when.', [btn('+ Add scan', function () { self.go('scanedit', { id: '' }); })]),
      table([['ID', 'id'], ['Name', 'name'], ['Policy', function (s) { var p = W.policies.filter(function (x) { return x.id === s.policy; })[0]; return p ? p.name : s.policy; }],
        ['Targets', function (s) { var t = s.assets.map(function (id) { var a = W.assets.filter(function (x) { return x.id === id; })[0]; return a ? a.name : 'asset ' + id; }); if (s.ipList) t.push(s.ipList); return t.join('; '); }],
        ['Credential', function (s) { return s.credential ? 'Lab SMB - svc-acas-scan' : 'none'; }], ['Schedule', function (s) { return scheduleText(s.schedule); }],
        ['', function (s) { return h('span', { class: 'scc-rowbtns' }, btn('\u25B6 Launch', function (e) { e.stopPropagation(); self.launch(s.id); }, 'small'), btn('Edit', function (e) { e.stopPropagation(); self.go('scanedit', { id: s.id }); }, 'ghost small')); }]],
        W.scans));
  };
  P.page_scanedit = function () {
    var self = this, W = this.W, s = W.scans.filter(function (x) { return x.id === self.view.id; })[0];
    var isNew = !s; s = s ? clone(s) : { name: '', description: '', policy: '21', assets: [], ipList: '', credential: '41', schedule: { type: 'template' } };
    var pol = h('select', { name: 'policy' }); W.policies.forEach(function (p) { pol.appendChild(h('option', { value: p.id, selected: p.id === s.policy }, p.name)); });
    var cred = h('select', { name: 'credential' }, h('option', { value: '' }, 'None (uncredentialed)'), h('option', { value: '41', selected: s.credential === '41' }, 'Lab SMB - svc-acas-scan'));
    var assetBox = h('fieldset', { class: 'scc-field' }, h('legend', null, 'Asset lists'));
    W.assets.forEach(function (a) { assetBox.appendChild(h('label', { class: 'scc-check' }, h('input', { type: 'checkbox', name: 'asset', value: a.id, checked: s.assets.indexOf(a.id) >= 0 }), ' ' + a.name + ' (' + a.members.length + ')')); });
    var st = h('select', { name: 'stype' }); [['template', 'On demand'], ['once', 'Once'], ['daily', 'Daily'], ['weekly', 'Weekly'], ['monthly', 'Monthly']].forEach(function (o) { st.appendChild(h('option', { value: o[0], selected: s.schedule.type === o[0] }, o[1])); });
    var day = h('select', { name: 'sday' }); ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'first Sunday'].forEach(function (d) { day.appendChild(h('option', { value: d, selected: s.schedule.day === d }, d)); });
    var f = h('form', { class: 'scc-form', onsubmit: function (e) {
      e.preventDefault();
      var n = { name: fv(f, 'name').trim(), description: fv(f, 'description').trim(), policy: pol.value, assets: Array.prototype.filter.call(f.querySelectorAll('input[name=asset]'), function (x) { return x.checked; }).map(function (x) { return x.value; }),
        ipList: fv(f, 'ipList').trim(), credential: cred.value, schedule: { type: st.value } };
      if (st.value !== 'template') { n.schedule.time = fv(f, 'stime') || '02:00'; if (st.value === 'weekly' || st.value === 'monthly') n.schedule.day = day.value; if (st.value === 'once') n.schedule.date = fv(f, 'sdate'); }
      if (!n.name) { self.toast('Give the scan a name that says what and where.', 'warn'); return; }
      if (!n.assets.length && !n.ipList) { self.toast('Add targets: an asset list, or addresses and DNS names.', 'warn'); return; }
      var ip = n.ipList.split(/[\s,]+/).filter(Boolean).filter(function (x) { return !/^\d+\.\d+\.\d+\.\d+$/.test(x) && !/^[a-z0-9-]+(\.[a-z0-9-]+)*$/i.test(x); });
      if (ip.length) { self.toast('Not an address or DNS name: ' + ip.join(', '), 'warn'); return; }
      if (isNew) { n.id = String(W.nextScan++); W.scans.push(n); } else { n.id = s.id; W.scans = W.scans.map(function (x) { return x.id === n.id ? n : x; }); }
      self.save();
      var tg = targetsOf(W, n);
      self.toast('Scan ' + n.id + ' saved: ' + n.name + '. Targets reach ' + (tg.hosts.join(', ') || 'no lab servers') + '.');
      self.emit({ type: 'scan-save', id: n.id, kind: POLICY_KIND[n.policy], hosts: tg.hosts, dead: tg.dead, cred: !!n.credential, schedule: n.schedule.type, day: n.schedule.day || '', isNew: isNew });
      self.go('scans');
    } },
      h('label', { class: 'scc-field' }, h('span', null, 'Name'), h('input', { name: 'name', type: 'text', value: s.name, placeholder: 'e.g. LAB-WEB01 - re-scan after fix' })),
      h('label', { class: 'scc-field' }, h('span', null, 'Description'), h('input', { name: 'description', type: 'text', value: s.description })),
      h('label', { class: 'scc-field' }, h('span', null, 'Policy'), pol),
      assetBox,
      h('label', { class: 'scc-field' }, h('span', null, 'Addresses and DNS names (comma separated)'), h('input', { name: 'ipList', type: 'text', value: s.ipList, placeholder: 'e.g. lab-web01.lab.local' })),
      h('label', { class: 'scc-field' }, h('span', null, 'Credential'), cred),
      h('div', { class: 'scc-field' }, h('span', null, 'Schedule'), h('div', { class: 'scc-pair' }, st, day, h('input', { name: 'sdate', type: 'date', value: s.schedule.date || '', 'aria-label': 'date' }), h('input', { name: 'stime', type: 'time', value: s.schedule.time || '02:00', 'aria-label': 'time' }))),
      h('p', { class: 'scc-small' }, 'Day is used for weekly and monthly scans, the date for a one-time scan. Times are the lab\u2019s local time.'),
      h('div', { class: 'scc-formbtns' }, h('button', { type: 'submit', class: 'scc-btn' }, 'Save'), btn('Cancel', function () { self.go('scans'); }, 'ghost')));
    return h('div', { class: 'scc-page' }, pageHead(isNew ? 'Add scan' : 'Edit scan ' + s.id), card(null, f));
  };
  P.launch = function (id) {
    var W = this.W, sc = W.scans.filter(function (x) { return x.id === id; })[0];
    if (!sc) return;
    var tg = targetsOf(W, sc), kind = POLICY_KIND[sc.policy], t = nowS();
    var r = { id: String(W.nextResult++), name: sc.name, scan: sc.id, policy: sc.policy, status: 'Queued', queuedAt: t, start: t, doneAt: t + 4 + tg.hosts.length, finish: 0, total: tg.items.length, scanned: tg.hosts.length, hosts: tg.hosts, dead: tg.dead, findings: [] };
    if (kind !== 'disc' && !sc.credential) { r.policy = sc.policy; }
    W.results.push(r); this.save();
    this.toast('Scan ' + sc.id + ' launched as scan result ' + r.id + '. In this lab it finishes in a few seconds' + (tg.dead.length ? '; nothing answers at ' + tg.dead.join(', ') : '') + '.');
    this.emit({ type: 'launch', scan: sc.id, result: r.id, hosts: tg.hosts, dead: tg.dead });
    this.go('results');
  };

  // ---- Policies and credentials
  P.page_policies = function () {
    var self = this, W = this.W;
    return h('div', { class: 'scc-page' }, pageHead('Policies', 'Shared scan policies. Your role can use them but not change them.'),
      table([['ID', 'id'], ['Name', 'name'], ['Template', 'template'], ['Audit file', function (p) { return p.audit || '\u2014'; }]], W.policies, function (p) { self.go('policy', { id: p.id }); }));
  };
  P.page_policy = function () {
    var self = this, p = this.W.policies.filter(function (x) { return x.id === self.view.id; })[0];
    if (!p) return this.page_policies();
    return h('div', { class: 'scc-page' }, pageHead('Policy ' + p.id + ': ' + p.name, null, btn('\u2190 Policies', function () { self.go('policies'); }, 'ghost')),
      card(null, h('dl', { class: 'scc-dl' }, h('dt', null, 'Description'), h('dd', null, p.description), h('dt', null, 'Template'), h('dd', null, p.template),
        h('dt', null, 'Plugin families'), h('dd', null, p.families), h('dt', null, 'Audit file'), h('dd', null, p.audit || 'none'),
        h('dt', null, 'Credentials'), h('dd', null, p.id === '22' ? 'Not used: discovery only' : 'Uses the scan\u2019s Windows credential for local checks'))));
  };
  P.page_credentials = function () {
    return h('div', { class: 'scc-page' }, pageHead('Credentials', 'Stored in the console and picked by name in a scan. Passwords are never shown, and never go in a script.'),
      table([['ID', 'id'], ['Name', 'name'], ['Type', 'type'], ['Username', function (c) { return c.domain + '\\' + c.username; }], ['Password', function () { return 'stored, not shown'; }]], this.W.credentials));
  };

  // ---- Assets
  P.page_assets = function () {
    var self = this;
    return h('div', { class: 'scc-page' }, pageHead('Assets', 'Asset lists: the exact servers a scan, filter or report covers.', [btn('+ Add asset list', function () { self.go('assetedit', { id: '' }); })]),
      table([['ID', 'id'], ['Name', 'name'], ['Type', function (a) { return a.type === 'dnsname' ? 'DNS name list' : 'Static IP list'; }], ['Members', function (a) { return String(a.members.length); }, 'num'], ['Description', 'description']],
        this.W.assets, function (a) { self.go('asset', { id: a.id }); }));
  };
  P.page_asset = function () {
    var self = this, W = this.W, a = W.assets.filter(function (x) { return x.id === self.view.id; })[0];
    if (!a) return this.page_assets();
    var rows = a.members.map(function (m) {
      var n = a.type === 'dnsname' ? hostOfName(m) : hostOfIp(m);
      return { m: m, host: n, now: n ? (a.type === 'dnsname' ? HOSTS[n].ip : dnsOf(n)) : '' };
    });
    var missing = HOST_NAMES.filter(function (n) { return !rows.some(function (r) { return r.host === n; }); });
    return h('div', { class: 'scc-page' }, pageHead('Asset list ' + a.id + ': ' + a.name, a.description, [btn('Edit', function () { self.go('assetedit', { id: a.id }); }), btn('\u2190 Assets', function () { self.go('assets'); }, 'ghost')]),
      card('Members', table([[a.type === 'dnsname' ? 'DNS name' : 'Address', 'm'], ['Server', function (r) { return r.host || h('span', { class: 'scc-bad' }, 'no lab server answers here'); }], [a.type === 'dnsname' ? 'Resolves to' : 'DNS name', 'now']], rows)),
      card('Inventory servers not in this list', missing.length ? h('p', null, missing.join(', ')) : h('p', null, 'None: every inventory server is in this list.')));
  };
  P.page_assetedit = function () {
    var self = this, W = this.W, a = W.assets.filter(function (x) { return x.id === self.view.id; })[0], isNew = !a;
    a = a ? clone(a) : { name: '', description: '', type: 'static', members: [] };
    var type = h('select', { name: 'type', disabled: !isNew }, h('option', { value: 'static', selected: a.type === 'static' }, 'Static IP list'), h('option', { value: 'dnsname', selected: a.type === 'dnsname' }, 'DNS name list'));
    var f = h('form', { class: 'scc-form', onsubmit: function (e) {
      e.preventDefault();
      var t = type.value, mem = fv(f, 'members').split(/[\s,]+/).filter(Boolean).map(function (x) { return x.trim().toLowerCase(); });
      var bad = mem.filter(function (x) { return t === 'static' ? !/^\d+\.\d+\.\d+\.\d+$/.test(x) : !/^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x); });
      if (!fv(f, 'name').trim()) { self.toast('Give the list a name that says what\u2019s in it.', 'warn'); return; }
      if (bad.length) { self.toast((t === 'static' ? 'Not an IP address: ' : 'Not a full DNS name (like lab-web01.lab.local): ') + bad.join(', '), 'warn'); return; }
      var seen = {}; mem = mem.filter(function (x) { if (seen[x]) return false; seen[x] = 1; return true; });
      var n = { id: isNew ? String(W.nextAsset++) : a.id, name: fv(f, 'name').trim(), description: fv(f, 'description').trim(), type: t, members: mem };
      if (isNew) W.assets.push(n); else W.assets = W.assets.map(function (x) { return x.id === n.id ? n : x; });
      self.save();
      self.toast('Asset list ' + n.id + ' saved with ' + mem.length + ' members.');
      self.emit({ type: 'asset-save', id: n.id, assetType: t, members: mem, isNew: isNew });
      self.go('asset', { id: n.id });
    } },
      h('label', { class: 'scc-field' }, h('span', null, 'Name'), h('input', { name: 'name', type: 'text', value: a.name })),
      h('label', { class: 'scc-field' }, h('span', null, 'Description'), h('input', { name: 'description', type: 'text', value: a.description })),
      h('label', { class: 'scc-field' }, h('span', null, 'Type'), type),
      h('label', { class: 'scc-field' }, h('span', null, 'Members, one per line'), h('textarea', { name: 'members', rows: '5' }, a.members.join('\n'))),
      h('div', { class: 'scc-formbtns' }, h('button', { type: 'submit', class: 'scc-btn' }, 'Save'), btn('Cancel', function () { self.go(isNew ? 'assets' : 'asset', { id: a.id }); }, 'ghost')));
    return h('div', { class: 'scc-page' }, pageHead(isNew ? 'Add asset list' : 'Edit asset list ' + a.id), card(null, f));
  };

  // ---- Reports
  var TEMPLATES = [
    ['by-server', 'Open findings by server', 'For system owners: each server\u2019s open findings by severity, the oldest critical or high, and whether its last scan logged in.'],
    ['by-age', 'Critical and high by age', 'For managers and POA&Ms: critical and high findings bucketed 0-30, 31-60, 61-90 and over 90 days, per server.'],
    ['coverage', 'Scan coverage', 'Is every inventory server scanned, recently, with credentials? The report to run before trusting any other.'],
    ['accepted', 'Accepted risks', 'Every accept risk rule: finding, server, who approved it and when it ends.']
  ];
  P.page_reports = function () {
    var self = this;
    var out = h('div', { class: 'scc-page' }, pageHead('Reports', 'Pick a report template and run it. Results are listed under Report Results.'));
    TEMPLATES.forEach(function (t) {
      var ex = h('input', { type: 'checkbox', checked: true });
      out.appendChild(card(t[1], [h('p', null, t[2]), t[0] === 'accepted' || t[0] === 'coverage' ? null : h('label', { class: 'scc-check' }, ex, ' Leave out accepted risks'),
        h('p', null, btn('Run report', function () { self.runReport(t[0], ex.checked); }))]));
    });
    return out;
  };
  P.runReport = function (tpl, exclude) {
    var W = this.W, t = TEMPLATES.filter(function (x) { return x[0] === tpl; })[0];
    var F = clone(DEFAULT_FILTERS); F.accept = exclude ? 'non' : 'all';
    var rows = applyFilters(rowsFrom(W, 'cumulative'), F).filter(function (r) { return r.type === 'active' || !r.passed; });
    var data = { tpl: tpl, title: t[1], t: nowS(), exclude: exclude };
    var self = this;
    function lastOf(n, credOnly) { var best = null; W.results.forEach(function (r) { if (r.status === 'Completed' && r.hosts.indexOf(n) >= 0 && POLICY_KIND[r.policy] !== 'disc' && (!credOnly || credOf(r, n)) && (!best || r.start > best.start)) best = r; }); return best; }
    if (tpl === 'by-server') data.rows = HOST_NAMES.map(function (n) {
      var mine = rows.filter(function (r) { return r.host === n && r.ip === HOSTS[n].ip; }), c = [0, 0, 0, 0, 0], oldest = 0;
      mine.forEach(function (r) { c[r.sev]++; if (r.sev >= 3) oldest = Math.max(oldest, ageDays(r.first)); });
      var lr = lastOf(n, false);
      return [n, HOSTS[n].ip, c[4], c[3], c[2], c[1], oldest ? oldest + ' days' : '\u2014', lr ? ageDays(lr.start) + ' days ago' : 'never', lr ? (credOf(lr, n) ? 'yes' : 'NO') : '\u2014'];
    });
    if (tpl === 'by-age') data.rows = HOST_NAMES.map(function (n) {
      var b = [0, 0, 0, 0];
      rows.filter(function (r) { return r.host === n && r.ip === HOSTS[n].ip && r.sev >= 3; }).forEach(function (r) { var a = ageDays(r.first); b[a <= 30 ? 0 : a <= 60 ? 1 : a <= 90 ? 2 : 3]++; });
      return [n, b[0], b[1], b[2], b[3], b[0] + b[1] + b[2] + b[3]];
    });
    if (tpl === 'coverage') data.rows = HOST_NAMES.map(function (n) {
      var lr = lastOf(n, false), lc2 = lastOf(n, true);
      var inList = W.assets.filter(function (a) { return a.members.some(function (m) { return (a.type === 'dnsname' ? hostOfName(m) : hostOfIp(m)) === n; }); }).map(function (a) { return a.name; });
      return [n, HOSTS[n].ip, inList.join('; ') || 'NONE', lr ? ageDays(lr.start) + ' days ago' : 'never', lc2 ? ageDays(lc2.start) + ' days ago' : 'never'];
    });
    if (tpl === 'accepted') data.rows = W.accept.map(function (a) { return [a.plugin, a.host + ' (' + a.ip + ')', a.port, a.user, fmtDate(a.created), a.expires === -1 ? 'never' : fmtDate(a.expires), a.comments]; });
    data.cols = { 'by-server': ['Server', 'Address', 'Critical', 'High', 'Medium', 'Low', 'Oldest crit/high', 'Last scanned', 'Logged in'], 'by-age': ['Server', '0-30 days', '31-60', '61-90', 'Over 90', 'Total'],
      coverage: ['Server', 'Address now', 'In asset lists', 'Last scanned', 'Last credentialed'], accepted: ['Plugin', 'Server', 'Port', 'Approved by', 'Created', 'Ends', 'Comments'] }[tpl];
    data.id = String(W.nextReport++);
    W.reports.push(data); this.save();
    this.toast('Report ' + data.id + ' (' + t[1] + ') is ready under Report Results.');
    var fresh = HOST_NAMES.filter(function (n) { var lr = lastOf(n, false); return lr && ageDays(lr.start) <= 7; }).length;
    this.emit({ type: 'report', tpl: tpl, id: data.id, exclude: exclude, fresh: fresh });
    self.go('report', { id: data.id });
  };
  P.page_reportresults = function () {
    var self = this;
    return h('div', { class: 'scc-page' }, pageHead('Report Results', 'Reports you ran, newest first.'),
      table([['ID', 'id'], ['Report', 'title'], ['Ran', function (r) { return fmt(r.t); }]], this.W.reports.slice().reverse(), function (r) { self.go('report', { id: r.id }); }));
  };
  P.page_report = function () {
    var self = this, r = this.W.reports.filter(function (x) { return x.id === self.view.id; })[0];
    if (!r) return this.page_reportresults();
    var t = h('table', { class: 'scc-table' }), tr = h('tr'); r.cols.forEach(function (c) { tr.appendChild(h('th', null, c)); }); t.appendChild(h('thead', null, tr));
    var tb = h('tbody'); if (!r.rows.length) tb.appendChild(h('tr', null, h('td', { colspan: r.cols.length, class: 'scc-empty' }, 'Nothing to report.')));
    r.rows.forEach(function (row) { var x = h('tr'); row.forEach(function (v) { x.appendChild(h('td', { class: v === 'NO' || v === 'NONE' || v === 'never' ? 'scc-bad' : '' }, String(v))); }); tb.appendChild(x); }); t.appendChild(tb);
    var doc = h('div', { class: 'scc-report' }, h('h3', null, r.title), h('p', { class: 'scc-small' }, 'Lab-Repo, cumulative, run ' + fmt(r.t) + ' by lab.test' + (r.exclude ? ', accepted risks left out' : '') + '. Made-up lab data.'), h('div', { class: 'scc-tablewrap' }, t));
    return h('div', { class: 'scc-page' }, pageHead('Report ' + r.id, null, [
      btn('Download CSV', function () { var name = 'report-' + r.tpl + '-' + stamp() + '.csv'; download(name, csv(r.rows, r.cols.map(function (c, i) { return [c, function (row) { return row[i]; }]; }))); self.toast('Downloaded ' + name + '.'); self.emit({ type: 'report-download', tpl: r.tpl }); }),
      btn('Print', function () { var w = window.open('', '_blank'); if (w) { w.document.write('<!DOCTYPE html><title>' + r.title + '</title><style>body{font:14px system-ui;margin:24px}table{border-collapse:collapse}td,th{border:1px solid #999;padding:4px 8px;text-align:left}</style>' + doc.innerHTML); w.document.close(); w.print(); } }, 'ghost'),
      btn('\u2190 Report Results', function () { self.go('reportresults'); }, 'ghost')]), card(null, doc));
  };

  // ---- Lab servers (pretend changes on the servers)
  var ACTIONS = [
    ['rr', 'Remote Registry service', function (s) { return s.rr === 'running' ? 'Automatic, running' : 'Disabled, stopped'; }, function (s) { return s.rr !== 'running'; }, 'Set to Automatic and start', function (s) { s.rr = 'running'; }, 'Remote Registry: Disabled/Stopped \u2192 Automatic/Running'],
    ['tls10', 'TLS 1.0 on port 443', function (s) { return s.tls10 ? 'Enabled' : 'Disabled'; }, function (s) { return s.tls10; }, 'Disable TLS 1.0 (restart)', function (s) { s.tls10 = false; }, 'TLS 1.0 server protocol disabled; restarted'],
    ['des3', 'Triple DES cipher', function (s) { return s.des3 ? 'Enabled' : 'Disabled'; }, function (s) { return s.des3; }, 'Disable 3DES (restart)', function (s) { s.des3 = false; }, 'Triple DES 168 cipher disabled; restarted'],
    ['labzip', 'LabZip 22.01', function (s) { return s.labzip ? 'Installed in C:\\Program Files\\LabZip' : 'Not installed'; }, function (s) { return s.labzip; }, 'Uninstall LabZip', function (s) { s.labzip = false; }, 'LabZip 22.01 uninstalled'],
    ['kbMissing', 'KB5035857 (security update)', function (s) { return s.kbMissing ? 'Not installed' : 'Installed'; }, function (s) { return s.kbMissing; }, 'Install KB5035857 (restart)', function (s) { s.kbMissing = false; }, 'KB5035857 installed; restarted'],
    ['labreader', 'LabReader', function (s) { return s.labreader ? 'Program folder: not found. Uninstall registry entry: still there (LabReader 1.4.2)' : 'Not installed, no entry'; }, function (s) { return s.labreader; }, 'Remove the leftover entry', function (s) { s.labreader = false; }, 'Leftover LabReader uninstall entry removed (program folder was already gone)'],
    ['selfSigned', 'SQL Server certificate (port 1433)', function (s) { return s.selfSigned ? 'Self-signed (SSL_Self_Signed_Fallback, made by SQL Server itself)' : 'From the lab CA'; }, function () { return false; }, '', null, ''],
    ['inactivity', 'Machine inactivity limit', function (s) { return s.inactivity === null ? 'Not set' : s.inactivity + ' seconds'; }, function (s) { return s.inactivity === null || s.inactivity > 900; }, 'Set to 900 seconds', function (s) { s.inactivity = 900; }, 'InactivityTimeoutSecs set to 900'],
    ['ddlun', 'Don\u2019t display last user name', function (s) { return s.ddlun === 1 ? 'Enabled (1)' : 'Disabled (0)'; }, function (s) { return s.ddlun !== 1; }, 'Set to 1', function (s) { s.ddlun = 1; }, 'DontDisplayLastUserName: 0 \u2192 1'],
    ['smb1', 'SMB 1.0', function (s) { return s.smb1 ? 'Installed (FS-SMB1)' : 'Not installed'; }, function (s) { return s.smb1; }, 'Remove SMB 1.0 (restart)', function (s) { s.smb1 = false; }, 'FS-SMB1 removed; restarted']
  ];
  P.page_servers = function () {
    var self = this, W = this.W, tab = this.view.tab || 'servers';
    var tabs = h('div', { class: 'scc-toolbar', role: 'tablist' });
    [['servers', 'Servers'], ['inventory', 'Inventory'], ['notices', 'Notices'], ['messages', 'Messages'], ['changes', 'Change log']].forEach(function (t) {
      tabs.appendChild(h('button', { type: 'button', role: 'tab', class: 'scc-tab' + (tab === t[0] ? ' current' : ''), onclick: function () { self.go('servers', { tab: t[0] }); } }, t[1]));
    });
    var out = h('div', { class: 'scc-page' }, pageHead('Lab servers', 'Pretend changes on the servers. At work, you or the server team make these on the server itself, in an approved window (the lesson\u2019s Advanced box shows the commands). The console only sees them at the next scan.'), tabs);
    if (tab === 'servers') {
      var grid = h('div', { class: 'scc-servers' });
      HOST_NAMES.forEach(function (n) {
        var s = W.servers[n], items = h('ul', { class: 'scc-items' });
        ACTIONS.forEach(function (a) {
          if (n === 'LAB-SQL01' && (a[0] === 'tls10' || a[0] === 'des3' || a[0] === 'labzip')) return;
          if (n !== 'LAB-SQL01' && (a[0] === 'kbMissing' || a[0] === 'labreader' || a[0] === 'selfSigned')) return;
          var needs = a[3](s);
          items.appendChild(h('li', { class: needs ? 'needs' : '' }, h('span', { class: 'lbl' }, a[1]), h('span', { class: 'val' }, a[2](s)),
            needs && a[4] ? btn(a[4], function () { self.serverAction(n, a); }, 'small') : null));
        });
        grid.appendChild(card(n + ' \u00b7 ' + HOSTS[n].ip, [h('p', { class: 'scc-small' }, HOSTS[n].role + ', ' + HOSTS[n].os + '. Owner: ' + HOSTS[n].owner + '.' + (HOSTS[n].note ? ' ' + HOSTS[n].note : '')), items]));
      });
      out.appendChild(grid);
    } else if (tab === 'inventory') {
      out.appendChild(card('Server inventory', table([['Name', 'n'], ['Role', 'role'], ['Owner', 'owner'], ['Address now', 'ip'], ['DNS name', 'dns'], ['Notes', 'note']],
        HOST_NAMES.map(function (n) { return { n: n, role: HOSTS[n].role, owner: HOSTS[n].owner, ip: HOSTS[n].ip, dns: dnsOf(n), note: HOSTS[n].note || '' }; }))));
    } else if (tab === 'notices') {
      out.appendChild(card('IAVA 2026-A-0907 (made up for the course)', h('pre', { class: 'scc-pre' }, 'Title:       LabZip remote code execution\nAffects:     LabZip versions before 24.07\nFix:         update to 24.07 or later, or remove LabZip where it is not needed\nPlugin:      900230 (LabZip < 24.07 Remote Code Execution)\nRelease:     ' + fmtDate(daysAgo(1)) + '\nAcknowledge: 5 days after release\nComply by:   21 days after release (' + fmtDate(daysAgo(-20)) + '), or have an approved POA&M')));
      out.appendChild(card('IAVA 2026-A-0901 (made up for the course)', h('pre', { class: 'scc-pre' }, 'Title:       Windows Server 2022 security update\nAffects:     Windows Server 2022 without KB5035857\nFix:         install KB5035857 or a later cumulative update\nPlugin:      900101\nRelease:     ' + fmtDate(daysAgo(30)) + '\nComply by:   21 days after release (' + fmtDate(daysAgo(9)) + ')')));
    } else if (tab === 'messages') {
      out.appendChild(card('From the LabReports app owner: RE: LabZip on the web servers', h('pre', { class: 'scc-pre wrap' }, 'LAB-WEB02: nothing uses LabZip there. Remove it whenever you like.\nLAB-WEB01: the nightly LabReports export still calls labzip.exe. Version 2.5 of LabReports drops it, and that ships in about 4 weeks. Please leave LabZip on LAB-WEB01 until then.')));
      out.appendChild(card('From the database team: LAB-SQL01 certificate', h('pre', { class: 'scc-pre wrap' }, 'LAB-SQL01 still uses the certificate SQL Server made itself. A certificate from the lab CA needs a change window and an app restart; we can do it in the quarterly window in about 8 weeks. Only the application servers connect to it, from inside the lab network.')));
    } else {
      out.appendChild(card('Change log', table([['When', function (c) { return fmt(c.t); }], ['Server', 'host'], ['Change', 'text']], W.changes.slice().reverse())));
    }
    return out;
  };
  P.serverAction = function (n, a) {
    if (a[0] === 'labzip' && n === 'LAB-WEB01' && !window.confirm('The LabReports app owner asked you to leave LabZip on LAB-WEB01 until LabReports 2.5 ships (Messages tab). Uninstall it anyway?')) return;
    a[5](this.W.servers[n]);
    this.W.changes.push({ t: nowS(), host: n, key: a[0], text: a[6] });
    this.save();
    this.toast(n + ': ' + a[6] + '. Re-scan to prove it.');
    this.emit({ type: 'server', host: n, key: a[0] });
    this.refresh();
  };

  // ---------------------------------------------------------------- guided labs
  function matchF(want, f) {
    for (var k in want) {
      var w = want[k], v = f[k];
      if (k === 'sev') { var a = (v || []).slice().sort().join(','), b = w.slice().sort().join(','); if (a !== b) return false; }
      else if (k === 'firstDays' || k === 'lastDays') { if (v === '' || Number(v) < Number(w)) return false; }
      else if (w === '') { if (v) return false; }
      else if (lc(v).indexOf(lc(w)) < 0) return false;
    }
    return true;
  }
  function matchEvent(c, ev) {
    if (ev.type !== c.ev) return false;
    for (var k in c) {
      if (k === 'ev') continue;
      var w = c[k];
      if (k === 'f') { if (!matchF(w, ev.f || {})) return false; continue; }
      if (k === 'hosts') { if (!w.every(function (x) { return (ev.hosts || []).indexOf(x) >= 0; })) return false; continue; }
      if (k === 'only') { if ((ev.hosts || []).slice().sort().join(',') !== w.slice().sort().join(',')) return false; continue; }
      if (k === 'cred') { if (!w.every(function (x) { return ev.cred && ev.cred[x]; })) return false; continue; }
      if (k === 'without') { if (!ev.open || !ev.cred || !ev.cred[w.host] || !ev.open[w.host] || ev.open[w.host].indexOf(w.plugin) >= 0) return false; continue; }
      if (k === 'members') { if (!w.every(function (x) { return (ev.members || []).indexOf(lc(x)) >= 0; })) return false; continue; }
      if (k === 'lacks') { if (w.some(function (x) { return (ev.members || []).indexOf(lc(x)) >= 0; })) return false; continue; }
      if (k === 'tool' && Array.isArray(w)) { if (w.indexOf(ev.tool) < 0) return false; continue; }
      if (k === 'source' && w === 'result') { if (!ev.source || ev.source === 'cumulative') return false; continue; }
      if (lc(ev[k]) !== lc(w)) return false;
    }
    return true;
  }
  function checkState(con, c) {
    var W = con.W;
    if (c.state === 'asset') return W.assets.some(function (a) {
      if (c.id && a.id !== c.id) return false;
      if (c.type && a.type !== c.type) return false;
      if (c.has && !c.has.every(function (x) { return a.members.indexOf(lc(x)) >= 0; })) return false;
      if (c.lacks && c.lacks.some(function (x) { return a.members.indexOf(lc(x)) >= 0; })) return false;
      return true;
    });
    if (c.state === 'server') { var s = W.servers[c.host]; return !!s && String(s[c.key]) === String(c.is); }
    if (c.state === 'scan') return W.scans.some(function (sc) {
      var tg = targetsOf(W, sc);
      if (c.kind && POLICY_KIND[sc.policy] !== c.kind) return false;
      if (c.hosts && !c.hosts.every(function (x) { return tg.hosts.indexOf(x) >= 0; })) return false;
      if (c.only && tg.hosts.slice().sort().join(',') !== c.only.slice().sort().join(',')) return false;
      if (c.schedule && sc.schedule.type !== c.schedule) return false;
      if (c.cred && !sc.credential) return false;
      if (c.scanId && sc.id !== c.scanId) return false;
      if (c.day && sc.schedule.day !== c.day) return false;
      return true;
    });
    if (c.state === 'request') return W.requests.some(function (q) { return (!c.plugin || q.plugin === c.plugin) && (!c.host || q.host === c.host) && (!c.status || q.status === c.status); });
    if (c.state === 'accepted') return W.accept.some(function (q) { return (!c.plugin || q.plugin === c.plugin) && (!c.host || q.host === c.host); });
    return false;
  }
  function evalCheck(con, c, notes) {
    if (!c) return false;
    if (c.all) return c.all.every(function (x) { return evalCheck(con, x, notes); });
    if (c.any) return c.any.some(function (x) { return evalCheck(con, x, notes); });
    if (c.note) return c.note.every(function (re) { try { return new RegExp(re, 'i').test(notes || ''); } catch (e) { return lc(notes).indexOf(lc(re)) >= 0; } }) && String(notes || '').trim().length >= (c.min || 40);
    if (c.state) return checkState(con, c);
    if (c.ev) return con.W.events.some(function (ev) { return matchEvent(c, ev); });
    return false;
  }

  function Lab(host, plan, con, guideHtml) {
    var self = this;
    this.plan = plan; this.con = con; this.key = con.key + '-lab';
    var st = null; try { st = JSON.parse(localStorage.getItem(this.key) || 'null'); } catch (e) { st = null; }
    this.st = st && st.n === plan.steps.length ? st : { n: plan.steps.length, done: [], notes: '' };
    this.side = h('aside', { class: 'scc-side' });
    var tabs = h('div', { class: 'scc-sidetabs', role: 'tablist' });
    this.panes = {};
    var self2 = this;
    [['steps', 'Lab steps'], ['guide', 'Lab notes'], ['notes', 'Your ticket notes']].forEach(function (t, i) {
      var b = h('button', { type: 'button', role: 'tab', class: i === 0 ? 'current' : '', onclick: function () { Array.prototype.forEach.call(tabs.children, function (x) { x.classList.remove('current'); }); b.classList.add('current'); Object.keys(self2.panes).forEach(function (k) { self2.panes[k].hidden = k !== t[0]; }); } }, t[1]);
      tabs.appendChild(b);
      self2.panes[t[0]] = h('div', { class: 'scc-pane', hidden: i !== 0 });
    });
    this.side.appendChild(tabs);
    this.side.appendChild(this.panes.steps); this.side.appendChild(this.panes.guide); this.side.appendChild(this.panes.notes);
    if (guideHtml) this.panes.guide.appendChild(guideHtml);
    var ta = h('textarea', { class: 'scc-notes', rows: '14', 'aria-label': 'Your ticket notes', placeholder: 'Write the ticket note for this lab here.' });
    ta.value = this.st.notes || '';
    ta.addEventListener('input', function () { self.st.notes = ta.value; self.save(); self.evaluate(); });
    this.panes.notes.appendChild(h('p', { class: 'scc-small' }, 'Kept in this browser only. Even here, best practice is to keep sensitive data out of notes.'));
    this.panes.notes.appendChild(ta);
    this.notesBox = ta;
    host.insertBefore(this.side, host.firstChild);
    con.on(function (ev) { if (ev.type === 'reset') { self.st = { n: plan.steps.length, done: [], notes: self.st.notes }; self.save(); } self.evaluate(); });
    this.evaluate();
  }
  Lab.prototype.save = function () { try { localStorage.setItem(this.key, JSON.stringify(this.st)); } catch (e) { /* */ } };
  Lab.prototype.current = function () { for (var i = 0; i < this.plan.steps.length; i++) if (!this.st.done[i]) return i; return this.plan.steps.length; };
  Lab.prototype.evaluate = function () {
    var i = this.current(), changed = false;
    while (i < this.plan.steps.length) {
      var s = this.plan.steps[i];
      if (s.check && evalCheck(this.con, s.check, this.st.notes)) { this.st.done[i] = true; changed = true; i = this.current(); }
      else break;
    }
    if (changed) this.save();
    this.render();
  };
  Lab.prototype.render = function () {
    var self = this, p = this.panes.steps, cur = this.current(), n = this.plan.steps.length;
    p.textContent = '';
    var bar = h('div', { class: 'scc-progress' }, h('span', { style: 'width:' + Math.round(this.st.done.filter(Boolean).length / n * 100) + '%' }));
    p.appendChild(h('div', { class: 'scc-stephead' }, h('strong', null, cur >= n ? 'Lab complete' : 'Step ' + (cur + 1) + ' of ' + n), bar));
    if (cur >= n) {
      p.appendChild(h('p', { class: 'scc-note' }, this.plan.doneText || 'You finished every step. Keep exploring the console, or move on.'));
      var nav = h('p', null, btn('Start over', function () { if (window.confirm('Start this lab over? The console and your steps are reset; your notes stay.')) self.con.reset(); }, 'ghost'));
      if (this.plan.next) nav.appendChild(h('a', { class: 'scc-btn', href: this.plan.next[0] }, this.plan.next[1]));
      p.appendChild(nav);
    }
    var ol = h('ol', { class: 'scc-steps' });
    this.plan.steps.forEach(function (s, i) {
      var done = !!self.st.done[i], li = h('li', { class: (done ? 'done' : '') + (i === cur ? ' current' : '') });
      li.appendChild(h('div', { class: 'say' }, (done ? '\u2713 ' : '') + s.say));
      if (i === cur) {
        if (s.how) { var hint = h('div', { class: 'scc-hint', hidden: true }, s.how); li.appendChild(h('div', { class: 'scc-stepbtns' }, btn('Hint', function () { hint.hidden = !hint.hidden; }, 'ghost small'), s.manual ? btn(s.manual === true ? 'Done' : s.manual, function () { self.st.done[i] = true; self.save(); self.evaluate(); }, 'small') : null, s.note ? btn('Open your notes', function () { self.side.querySelector('.scc-sidetabs').children[2].click(); self.notesBox.focus(); }, 'ghost small') : null)); li.appendChild(hint); }
        else if (s.manual) li.appendChild(h('div', { class: 'scc-stepbtns' }, btn(s.manual === true ? 'Done' : s.manual, function () { self.st.done[i] = true; self.save(); self.evaluate(); }, 'small')));
        if (s.note) li.appendChild(h('p', { class: 'scc-small' }, 'This step ticks itself when your notes include ' + s.note + '.'));
      }
      ol.appendChild(li);
    });
    p.appendChild(ol);
  };

  // ---------------------------------------------------------------- start
  function init() {
    Array.prototype.forEach.call(document.querySelectorAll('[data-scconsole]'), function (host) {
      if (host.__scc) return;
      var plan = null, pj = host.querySelector('script.scc-plan');
      if (pj) { try { plan = JSON.parse(pj.textContent); } catch (e) { plan = null; } }
      var guide = host.querySelector('.scc-guide-src');
      if (guide) guide.parentNode.removeChild(guide);
      host.textContent = '';
      var app = h('div', { class: 'scc-app' });
      host.appendChild(app);
      host.classList.add('scc-host');
      var con = new Console(app, { store: host.getAttribute('data-store') || 'psa-acas-console', start: host.getAttribute('data-start') || 'dashboard' });
      host.__scc = con;
      if (plan) { host.classList.add('with-lab'); host.__lab = new Lab(host, plan, con, guide); }
    });
  }
  window.PSAConsole = { init: init, freshWorld: freshWorld, rowsFrom: rowsFrom, applyFilters: applyFilters, evalCheck: evalCheck };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
