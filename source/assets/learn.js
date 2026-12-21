/*
  learn.js - progress tracking, search, final quizzes, cheat sheet printing
  and offline support. Everything a learner saves (lessons done, quiz scores,
  the name on a certificate) stays in this browser's localStorage: nothing is
  sent anywhere.
*/
(function () {
  'use strict';
  var REL = document.body.getAttribute('data-rel') || '';
  var KEY_DONE = 'psa-progress', KEY_QUIZ = 'psa-quiz';

  // ---- storage that never throws (private windows, file:// pages) ----
  function load(key) { try { return JSON.parse(localStorage.getItem(key) || '{}') || {}; } catch (e) { return {}; } }
  function save(key, val) { try { localStorage.setItem(key, JSON.stringify(val)); return true; } catch (e) { return false; } }
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function el(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  // ======================================================================
  //  Progress: "Mark this lesson done"
  // ======================================================================
  function doneMap() { return load(KEY_DONE); }
  function isDone(k) { return !!doneMap()[k]; }
  function setDone(k, on) { var m = doneMap(); if (on) m[k] = new Date().toISOString().slice(0, 10); else delete m[k]; save(KEY_DONE, m); }
  function countDone(course) { var m = doneMap(), n = 0; for (var k in m) if (k.indexOf(course + '/') === 0) n++; return n; }

  function bar(done, total, label) {
    var pct = total ? Math.round(done / total * 100) : 0;
    return '<div class="progress-bar" role="progressbar" aria-valuemin="0" aria-valuemax="' + total + '" aria-valuenow="' + done + '">' +
      '<span style="width:' + pct + '%"></span></div><span class="progress-label">' + label + '</span>';
  }

  function paintSidebar() {
    $$('[data-progress]').forEach(function (a) {
      if (a.tagName !== 'A') return;
      a.classList.toggle('is-done', isDone(a.getAttribute('data-progress')));
    });
  }

  function setupLessonDone() {
    var box = $('.lesson-done');
    if (!box) return;
    var key = box.getAttribute('data-progress'), unit = (box.getAttribute('data-unit') || 'Day').toLowerCase();
    var b = el('button', 'btn done-toggle');
    b.type = 'button';
    function paint() {
      var on = isDone(key);
      b.classList.toggle('btn-primary', !on);
      b.classList.toggle('btn-ghost', on);
      b.setAttribute('aria-pressed', on ? 'true' : 'false');
      b.innerHTML = on ? '&#10003; Done. Click to mark it not done' : 'Mark this ' + unit + ' done';
      paintSidebar();
    }
    b.addEventListener('click', function () { setDone(key, !isDone(key)); paint(); });
    box.appendChild(b);
    box.appendChild(el('span', 'muted done-note', 'Saved in this browser only.'));
    paint();
  }

  function setupCourseProgress() {
    $$('.course-progress, .card-progress').forEach(function (box) {
      var course = box.getAttribute('data-course'), total = +box.getAttribute('data-total') || 0;
      var unit = (box.getAttribute('data-unit') || 'lesson').toLowerCase();
      if (!total) return;
      function paint() {
        var n = countDone(course);
        if (box.classList.contains('card-progress') && !n) { box.innerHTML = ''; return; }
        var quiz = load(KEY_QUIZ)[course];
        var label = n + ' of ' + total + ' done' + (quiz && quiz.passed ? ' &middot; quiz passed' : '');
        box.innerHTML = bar(n, total, label);
        if (box.classList.contains('course-progress') && n) {
          var r = el('button', 'linklike reset-progress', 'Reset my progress for this course');
          r.type = 'button';
          r.addEventListener('click', function () {
            if (!window.confirm('Clear the ' + unit + 's you marked done in this course? Quiz results stay.')) return;
            var m = doneMap(); for (var k in m) if (k.indexOf(course + '/') === 0) delete m[k];
            save(KEY_DONE, m); paint(); paintSidebar();
          });
          box.appendChild(r);
        }
      }
      paint();
    });
  }

  // ======================================================================
  //  Search
  // ======================================================================
  function goSearch() { location.href = REL + 'search.html'; }
  document.addEventListener('keydown', function (e) {
    if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey) return;
    var t = e.target, tag = t && t.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    var box = $('#site-search');
    e.preventDefault();
    if (box) box.focus(); else goSearch();
  });

  function setupSearch() {
    var box = $('#site-search');
    if (!box) return;
    var list = $('#search-results'), count = $('#search-count');
    function run() {
      var data = window.PSSearch || [];
      var words = box.value.toLowerCase().split(/\s+/).filter(Boolean);
      list.innerHTML = '';
      if (!words.length) { count.textContent = ''; return; }
      var hits = [];
      data.forEach(function (it) {
        var t = it.t.toLowerCase(), h = (it.h || '').toLowerCase(), k = (it.k || '').toLowerCase(), g = (it.g || '').toLowerCase(), score = 0;
        for (var i = 0; i < words.length; i++) {
          var w = words[i], s = 0;
          if (t.indexOf(w) >= 0) s += 6;
          if (k.indexOf(w) >= 0) s += 3;
          if (h.indexOf(w) >= 0) s += 3;
          if (g.indexOf(w) >= 0) s += 1;
          if (!s) return;      // every word has to match somewhere
          score += s;
        }
        if (it.c === 'Command' || it.c === 'Term') score -= 1;
        hits.push({ it: it, score: score });
      });
      hits.sort(function (a, b) { return b.score - a.score || a.it.t.localeCompare(b.it.t); });
      count.textContent = hits.length ? hits.length + (hits.length === 1 ? ' match' : ' matches') + (hits.length > 60 ? ', showing the best 60' : '') : 'No matches. Try fewer or shorter words.';
      hits.slice(0, 60).forEach(function (x) {
        var li = el('li', 'search-hit');
        li.innerHTML = '<span class="badge search-course">' + esc(x.it.c) + '</span> <a href="' + REL + esc(x.it.u) + '">' + esc(x.it.t) + '</a>' +
          (x.it.g ? '<p class="muted">' + esc(x.it.g) + '</p>' : '');
        list.appendChild(li);
      });
    }
    var s = document.createElement('script');
    s.src = REL + 'assets/search-index.js';
    s.onload = run;
    document.body.appendChild(s);
    box.addEventListener('input', run);
    var q = /[?&]q=([^&]*)/.exec(location.search);
    if (q) box.value = decodeURIComponent(q[1].replace(/\+/g, ' '));
    box.focus();
    if (window.PSSearch) run();
  }

  // ======================================================================
  //  Final quiz and certificate
  // ======================================================================
  function setupQuiz() {
    var page = $('[data-quiz]');
    if (!page) return;
    var slug = page.getAttribute('data-quiz'), pass = +page.getAttribute('data-pass') || 80, title = page.getAttribute('data-course-title');
    var form = $('.quiz-form', page), result = $('.quiz-result', page), cert = $('.certificate', page);
    var items = $$('.quiz-q', page);

    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var right = 0, missing = 0;
      items.forEach(function (q, i) {
        var pick = $('input[name="q' + i + '"]:checked', q), ans = q.getAttribute('data-answer');
        q.classList.remove('is-right', 'is-wrong', 'is-missing');
        $$('li', q).forEach(function (li) { li.classList.remove('opt-right', 'opt-picked'); });
        if (!pick) { missing++; q.classList.add('is-missing'); return; }
      });
      if (missing) {
        result.hidden = false;
        result.innerHTML = '<p class="quiz-warn">' + missing + (missing === 1 ? ' question has' : ' questions have') + ' no answer yet. They&rsquo;re marked: answer them, then check again.</p>';
        var first = $('.is-missing', page); if (first && first.scrollIntoView) first.scrollIntoView({ block: 'center' });
        return;
      }
      items.forEach(function (q, i) {
        var pick = $('input[name="q' + i + '"]:checked', q), ans = q.getAttribute('data-answer');
        var opts = $$('.quiz-opts > li', q);
        if (opts[+ans]) opts[+ans].classList.add('opt-right');
        if (pick.value === ans) { right++; q.classList.add('is-right'); } else { q.classList.add('is-wrong'); opts[+pick.value].classList.add('opt-picked'); }
        $('.quiz-why', q).hidden = false;
      });
      var pct = Math.round(right / items.length * 100), passed = pct >= pass;
      var all = load(KEY_QUIZ), prev = all[slug] || {};
      all[slug] = { best: Math.max(prev.best || 0, pct), passed: !!(prev.passed || passed), date: passed ? new Date().toISOString().slice(0, 10) : (prev.date || ''), name: prev.name || '' };
      save(KEY_QUIZ, all);
      result.hidden = false;
      result.innerHTML = '<p class="quiz-score ' + (passed ? 'pass' : 'fail') + '">You got ' + right + ' of ' + items.length + ' (' + pct + '%). ' +
        (passed ? 'You passed.' : 'You need ' + pass + '% to pass. The explanations under each question show what to review.') + '</p>';
      var again = el('button', 'btn btn-ghost', 'Try again');
      again.type = 'button';
      again.addEventListener('click', function () {
        form.reset();
        items.forEach(function (q) { q.classList.remove('is-right', 'is-wrong', 'is-missing'); $('.quiz-why', q).hidden = true; $$('li', q).forEach(function (li) { li.classList.remove('opt-right', 'opt-picked'); }); });
        result.hidden = true; cert.hidden = true;
        if (page.scrollIntoView) page.scrollIntoView();
      });
      result.appendChild(again);
      if (passed) {
        var name = el('div', 'cert-form');
        name.innerHTML = '<label for="cert-name">Your name, as it should appear on the certificate</label> ' +
          '<input id="cert-name" type="text" maxlength="80" autocomplete="name" value="' + esc(all[slug].name) + '"> ';
        var mk = el('button', 'btn btn-primary', 'Show my certificate');
        mk.type = 'button';
        mk.addEventListener('click', function () {
          var n = $('#cert-name').value.trim();
          if (!n) { $('#cert-name').focus(); return; }
          var a2 = load(KEY_QUIZ); a2[slug] = a2[slug] || {}; a2[slug].name = n; save(KEY_QUIZ, a2);
          showCert(n, pct);
        });
        name.appendChild(mk);
        result.appendChild(name);
      }
      if (result.scrollIntoView) result.scrollIntoView({ block: 'start' });
    });

    function showCert(name, pct) {
      var d = new Date(), date = d.toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' });
      cert.innerHTML = '<div class="cert-card">' +
        '<p class="cert-site">PowerShell Academy <span>by Drgn_Lrd</span></p>' +
        '<p class="cert-kind">Certificate of completion</p>' +
        '<p class="cert-this">This certifies that</p>' +
        '<p class="cert-name">' + esc(name) + '</p>' +
        '<p class="cert-this">completed the final quiz of</p>' +
        '<p class="cert-course">' + esc(title) + '</p>' +
        '<p class="cert-meta">Score ' + pct + '% &middot; ' + esc(date) + '</p>' +
        '<p class="cert-small">A self-paced course. This certificate records a passed quiz on this site; it isn&rsquo;t an official qualification.</p>' +
        '</div><p class="no-print cert-actions"><button type="button" class="btn btn-primary" data-print>Print the certificate</button> ' +
        '<span class="muted">Choose "Save as PDF" in the print window to keep a copy.</span></p>';
      cert.hidden = false;
      document.body.classList.add('printing-cert');
      if (cert.scrollIntoView) cert.scrollIntoView({ block: 'start' });
    }
  }

  // ======================================================================
  //  Printing (cheat sheets and certificates)
  // ======================================================================
  document.addEventListener('click', function (e) {
    var t = e.target && e.target.closest ? e.target.closest('[data-print]') : null;
    if (t && window.print) window.print();
  });

  // ======================================================================
  //  Offline: a service worker saves pages as you visit them
  // ======================================================================
  function setupOffline() {
    var btn = $('[data-save-offline]'), status = $('.offline-status');
    var inFrame = false;
    try { inFrame = window.top !== window.self; } catch (e) { inFrame = true; }
    var can = 'serviceWorker' in navigator && location.protocol === 'https:' && !inFrame;
    if (!can) {
      if (btn) { btn.disabled = true; if (status) status.textContent = 'Offline saving works when the site is opened from its web address, like the GitHub Pages site.'; }
      return;
    }
    navigator.serviceWorker.register(REL + 'sw.js', { scope: REL || './' }).catch(function () {
      if (btn) { btn.disabled = true; if (status) status.textContent = 'This browser didn\u2019t allow offline saving here.'; }
    });
    if (!btn) return;
    navigator.serviceWorker.addEventListener('message', function (e) {
      var d = e.data || {};
      if (d.type === 'save-progress' && status) status.textContent = 'Saving: ' + d.done + ' of ' + d.total + ' files\u2026';
      if (d.type === 'save-done') { if (status) status.textContent = 'Done. Every lesson is saved in this browser and opens without a connection.'; btn.disabled = false; }
    });
    btn.addEventListener('click', function () {
      btn.disabled = true;
      if (status) status.textContent = 'Starting\u2026';
      navigator.serviceWorker.ready.then(function (reg) {
        (reg.active || navigator.serviceWorker.controller).postMessage({ type: 'save-all' });
      });
    });
  }

  function setup() {
    paintSidebar();
    setupLessonDone();
    setupCourseProgress();
    setupSearch();
    setupQuiz();
    setupOffline();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
