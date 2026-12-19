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
  apply(current());
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', setup); else setup();
})();
