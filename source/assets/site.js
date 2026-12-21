/*
  site.js - the light/dark switch and the appendix search box.
  The theme choice is kept in this browser only (localStorage).
*/
(function () {
  'use strict';
  var KEY = 'ps-course-theme';
  var LABELS = { auto: 'Theme: Auto', light: 'Theme: Light', dark: 'Theme: Dark' };
  var NEXT = { auto: 'light', light: 'dark', dark: 'auto' };

  function current() { try { return localStorage.getItem(KEY) || 'auto'; } catch (e) { return 'auto'; } }
  function apply(mode) {
    if (mode === 'light' || mode === 'dark') document.documentElement.setAttribute('data-theme', mode);
    else document.documentElement.removeAttribute('data-theme');
  }
  function setup() {
    var b = document.querySelector('.theme-toggle');
    if (b) {
      var mode = current();
      b.textContent = LABELS[mode];
      b.title = 'Auto follows your device. Click to switch between Auto, Light and Dark.';
      b.addEventListener('click', function () {
        mode = NEXT[mode] || 'auto';
        try { if (mode === 'auto') localStorage.removeItem(KEY); else localStorage.setItem(KEY, mode); } catch (e) { /* private mode */ }
        apply(mode);
        b.textContent = LABELS[mode];
      });
    }
    // appendix filter
    var f = document.getElementById('ref-filter');
    if (f) {
      var rows = document.querySelectorAll('[data-ref-row]');
      var sections = document.querySelectorAll('[data-ref-section]');
      var empty = document.getElementById('ref-empty');
      f.addEventListener('input', function () {
        var q = f.value.trim().toLowerCase();
        var shown = 0;
        Array.prototype.forEach.call(rows, function (r) {
          var hit = !q || r.textContent.toLowerCase().indexOf(q) >= 0;
          r.classList.toggle('ref-hidden', !hit);
          if (hit) shown++;
        });
        Array.prototype.forEach.call(sections, function (s) {
          s.classList.toggle('ref-hidden', !!q && !s.querySelector('[data-ref-row]:not(.ref-hidden)'));
        });
        if (empty) empty.classList.toggle('ref-hidden', shown > 0);
      });
    }
  }

  // ---- "See what's planned" tour: one card per lesson in the course plan ----
  function setupTour() {
    var dataEl = document.getElementById('plan-tour');
    if (!dataEl) return;
    var data;
    try { data = JSON.parse(dataEl.textContent); } catch (e) { return; }
    var items = data.items || [];
    if (!items.length) return;
    var overlay = null, idx = 0, lastFocus = null;
    function firstPlanned() { for (var i = 0; i < items.length; i++) if (!items[i].href) return i; return 0; }
    function indexOfNum(n) { for (var i = 0; i < items.length; i++) if (String(items[i].num) === String(n)) return i; return -1; }
    function h(tag, cls, html) { var e = document.createElement(tag); if (cls) e.className = cls; if (html !== undefined) e.innerHTML = html; return e; }
    function render() {
      var it = items[idx], card = overlay.querySelector('.tour-card');
      var body = card.querySelector('.tour-body');
      body.innerHTML = '';
      var top = h('div', 'tour-top');
      top.appendChild(h('span', 'tour-count', it.num ? data.unit + ' ' + it.num + ' of ' + items.length : (idx + 1) + ' of ' + items.length));
      top.appendChild(h('span', 'badge ' + (it.href ? 'ok' : 'wip'), it.href ? 'Ready now' : 'Planned'));
      body.appendChild(top);
      body.appendChild(h('h3', 'tour-title', it.title));
      if (it.covers) { body.appendChild(h('div', 'tour-label', 'What it covers')); body.appendChild(h('p', '', it.covers)); }
      if (it.lab) { body.appendChild(h('div', 'tour-label', it.labKind === 'Exercise' ? 'Exercise' : it.labKind === 'Run' ? 'The capstone run' : 'Lab')); body.appendChild(h('p', '', it.lab)); }
      if (it.href) { var a = h('a', 'btn btn-primary tour-open', 'Open this lesson &rsaquo;'); a.href = it.href; body.appendChild(a); }
      else body.appendChild(h('p', 'tour-note muted', 'Being written. Lessons appear here as they are finished.'));
      var dots = card.querySelector('.tour-dots');
      Array.prototype.forEach.call(dots.children, function (d, i) {
        d.className = 'tour-dot' + (i === idx ? ' current' : '') + (items[i].href ? ' ready' : '');
        d.setAttribute('aria-current', i === idx ? 'step' : 'false');
      });
      card.querySelector('.tour-prev').disabled = idx === 0;
      card.querySelector('.tour-next').disabled = idx === items.length - 1;
    }
    function go(i) { idx = Math.max(0, Math.min(items.length - 1, i)); render(); }
    function close() {
      if (!overlay) return;
      overlay.classList.remove('show');
      document.body.classList.remove('tour-open-body');
      if (/^#tour/.test(location.hash) && history.replaceState) history.replaceState(null, '', location.pathname + location.search);
      if (lastFocus) lastFocus.focus();
    }
    function build() {
      overlay = h('div', 'tour-overlay');
      overlay.setAttribute('role', 'dialog'); overlay.setAttribute('aria-modal', 'true'); overlay.setAttribute('aria-label', 'What is planned for ' + data.course);
      var card = h('div', 'tour-card');
      var head = h('div', 'tour-head');
      head.appendChild(h('div', 'tour-heading', 'What&rsquo;s planned: ' + data.course.replace(/&/g, '&amp;').replace(/</g, '&lt;')));
      var x = h('button', 'tour-close', '&#10005;'); x.type = 'button'; x.setAttribute('aria-label', 'Close'); x.addEventListener('click', close);
      head.appendChild(x);
      card.appendChild(head);
      card.appendChild(h('div', 'tour-body'));
      var foot = h('div', 'tour-foot');
      var prev = h('button', 'btn btn-ghost tour-prev', '&lsaquo; Back'); prev.type = 'button'; prev.addEventListener('click', function () { go(idx - 1); });
      var next = h('button', 'btn btn-primary tour-next', 'Next &rsaquo;'); next.type = 'button'; next.addEventListener('click', function () { go(idx + 1); });
      var dots = h('div', 'tour-dots');
      items.forEach(function (it, i) {
        var d = h('button', 'tour-dot'); d.type = 'button';
        d.title = (it.num ? data.unit + ' ' + it.num + ': ' : '') + it.title.replace(/<[^>]+>/g, '');
        d.setAttribute('aria-label', d.title);
        d.addEventListener('click', function () { go(i); });
        dots.appendChild(d);
      });
      foot.appendChild(prev); foot.appendChild(dots); foot.appendChild(next);
      card.appendChild(foot);
      overlay.appendChild(card);
      overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });
      overlay.addEventListener('keydown', function (e) {
        if (e.key === 'Escape') close();
        else if (e.key === 'ArrowRight') go(idx + 1);
        else if (e.key === 'ArrowLeft') go(idx - 1);
      });
      document.body.appendChild(overlay);
    }
    function open(at) {
      if (!overlay) build();
      lastFocus = document.activeElement;
      overlay.classList.add('show');
      document.body.classList.add('tour-open-body');
      go(at === undefined || at < 0 ? firstPlanned() : at);
      overlay.querySelector('.tour-next').focus();
    }
    Array.prototype.forEach.call(document.querySelectorAll('[data-tour]'), function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); open(); });
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-tour-at]'), function (a) {
      a.addEventListener('click', function (e) { e.preventDefault(); open(indexOfNum(a.getAttribute('data-tour-at'))); });
    });
    var m = /^#tour(?:-(\d+))?$/.exec(location.hash);
    if (m) open(m[1] ? indexOfNum(m[1]) : undefined);
    window.PSTour = { open: open, close: close, items: items };
  }
  apply(current());
  function setupMenus() {
    Array.prototype.forEach.call(document.querySelectorAll('.nav-menu'), function (menu) {
      var btn = menu.querySelector('.nav-menu-btn'), links = menu.querySelectorAll('.nav-menu-list a');
      function show(on) { menu.classList.toggle('open', on); btn.setAttribute('aria-expanded', on ? 'true' : 'false'); }
      btn.addEventListener('click', function (e) { e.stopPropagation(); var on = !menu.classList.contains('open'); show(on); if (on && links[0]) links[0].focus(); });
      menu.addEventListener('keydown', function (e) {
        var i = Array.prototype.indexOf.call(links, document.activeElement);
        if (e.key === 'Escape') { show(false); btn.focus(); }
        else if (e.key === 'ArrowDown') { e.preventDefault(); if (!menu.classList.contains('open')) show(true); links[(i + 1) % links.length].focus(); }
        else if (e.key === 'ArrowUp') { e.preventDefault(); if (i >= 0) links[(i - 1 + links.length) % links.length].focus(); }
      });
      menu.addEventListener('focusout', function (e) { if (!menu.contains(e.relatedTarget)) show(false); });
      document.addEventListener('click', function (e) { if (!menu.contains(e.target)) show(false); });
    });
  }
  function init() { setup(); setupTour(); setupMenus(); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
