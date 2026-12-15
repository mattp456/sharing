/* Calliope Clean: light/dark theme for every dashboard page. Load in <head> (not deferred) so the
   saved theme applies before the page paints. Adds a sun/moon switch to the page header.
   The choice is shared with the Evaluations app (same localStorage key). */
(function () {
  var KEY = 'calliopeTheme', root = document.documentElement;
  try { var t = localStorage.getItem(KEY) || localStorage.getItem('evalTheme'); if (t === 'dark' || t === 'light') root.dataset.theme = t; } catch (e) {}
  if (!root.dataset.theme) root.dataset.theme = 'light';
  var SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>';
  var MOON = '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>';
  function dark() { return root.dataset.theme === 'dark'; }
  function paint(b) {
    b.innerHTML = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (dark() ? SUN : MOON) + '</svg>';
    b.title = dark() ? 'Light mode' : 'Dark mode'; b.setAttribute('aria-label', b.title);
  }
  window.CalliopeTheme = {
    toggle: function () {
      root.dataset.theme = dark() ? 'light' : 'dark';
      try { localStorage.setItem(KEY, root.dataset.theme); } catch (e) {}
      document.querySelectorAll('.theme-toggle').forEach(paint);
    }
  };
  document.addEventListener('DOMContentLoaded', function () {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'theme-toggle'; paint(b);
    b.addEventListener('click', function (e) { e.preventDefault(); e.stopPropagation(); window.CalliopeTheme.toggle(); });
    // Pages put their title in a <header> (or mark a bar with data-theme-host); the switch goes at its right end.
    // Pages without either get a corner button.
    var host = document.querySelector('[data-theme-host], .site-topbar .header-right, body > header, .page > header, .home > header');
    if (host) host.appendChild(b); else { b.classList.add('floating'); document.body.appendChild(b); }
  });
})();
