/* Site chrome behaviour: the mobile navigation drawer.
 *
 * Listeners are delegated from `document` rather than bound to nodes,
 * because the DC runtime re-renders the page on state changes and would
 * otherwise throw away anything bound directly to those nodes.
 */
(function () {
  'use strict';

  /* ---------------------------------------------------------------- nav -- */
  var BREAKPOINT = '(max-width:1100px)';

  function nav() { return document.getElementById('site-nav'); }
  function toggle() { return document.querySelector('.nav-toggle'); }

  function setOpen(open) {
    var n = nav(), t = toggle();
    if (!n || !t) return;
    n.classList.toggle('is-open', open);
    document.documentElement.classList.toggle('nav-open', open);
    var header = n.closest('.site-header');
    if (header) header.classList.toggle('nav-open', open);
    t.setAttribute('aria-expanded', open ? 'true' : 'false');
    t.setAttribute('aria-label', open ? '메뉴 닫기' : '메뉴 열기');
  }

  function isOpen() {
    var n = nav();
    return !!n && n.classList.contains('is-open');
  }

  document.addEventListener('click', function (e) {
    var target = e.target;
    if (!target.closest) return;
    if (target.closest('.nav-toggle')) {
      e.preventDefault();
      setOpen(!isOpen());
      return;
    }
    if (!isOpen()) return;
    if (target.closest('.nav-close')) { setOpen(false); var t = toggle(); if (t) t.focus(); return; }
    // A link inside the drawer navigates; anything outside it just closes.
    if (target.closest('#site-nav a') || !target.closest('#site-nav')) setOpen(false);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && isOpen()) {
      setOpen(false);
      var t = toggle();
      if (t) t.focus();
    }
  });

  // Leaving the drawer breakpoint must not strand the page in the open state.
  var mq = window.matchMedia(BREAKPOINT);
  var onChange = function (ev) { if (!ev.matches) setOpen(false); };
  if (mq.addEventListener) mq.addEventListener('change', onChange);
  else if (mq.addListener) mq.addListener(onChange);
})();
