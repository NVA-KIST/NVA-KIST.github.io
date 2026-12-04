/* Site chrome behaviour: the mobile navigation drawer and the home-page
 * hero animation.
 *
 * Listeners are delegated from `document` rather than bound to nodes, and the
 * hero canvas is looked up on every frame, because the DC runtime re-renders
 * the page on state changes and would otherwise throw away anything bound
 * directly to those nodes.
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

  /* -------------------------------------------------------- hero canvas -- */
  // Circuit-like traces run in from the edges and end in a pulsing node in
  // one of the three logo colours. Ported from nva-lab-web's HeroCanvas.
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var neon = ['#ff5a5f', '#5b8cff', '#f2c05e'];
  var canvas = null, ctx = null, width = 0, height = 0, paths = [], frame = 0;

  function buildPath() {
    var edge = Math.floor(Math.random() * 4), x = 0, y = 0;
    if (edge === 0) { x = 0; y = Math.random() * height; }
    else if (edge === 1) { x = width; y = Math.random() * height; }
    else if (edge === 2) { x = Math.random() * width; y = 0; }
    else { x = Math.random() * width; y = height; }
    var cx = width / 2 + (Math.random() - 0.5) * width * 0.5;
    var cy = height / 2 + (Math.random() - 0.5) * height * 0.5;
    var pts = [{ x: x, y: y },
      { x: edge < 2 ? cx : x, y: edge >= 2 ? cy : y },
      { x: cx, y: cy }];
    var len = 0;
    for (var i = 1; i < pts.length; i++) len += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y);
    return {
      points: pts, len: len, offset: Math.random() * len,
      speed: 0.05 + Math.random() * 0.06,
      color: neon[Math.floor(Math.random() * neon.length)],
      phase: Math.random() * Math.PI * 2
    };
  }

  function resize() {
    if (!canvas || !canvas.parentElement) return;
    var rect = canvas.parentElement.getBoundingClientRect();
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width; height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var count = Math.max(8, Math.round((width * height) / 90000));
    paths = [];
    for (var i = 0; i < count; i++) paths.push(buildPath());
  }

  function stroke(pts) {
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
    ctx.stroke();
  }

  function draw(animate) {
    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < paths.length; i++) {
      var p = paths[i];
      ctx.setLineDash([]);
      ctx.strokeStyle = 'rgba(255,255,255,0.1)';
      ctx.lineWidth = 1;
      stroke(p.points);

      if (animate) {
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.3;
        ctx.setLineDash([26, Math.max(1, p.len - 26)]);
        p.offset -= p.speed * 4;
        if (p.offset < -p.len) p.offset += p.len;
        ctx.lineDashOffset = p.offset;
        stroke(p.points);
        ctx.setLineDash([]);
      }

      var end = p.points[p.points.length - 1];
      var pulse = animate ? 0.55 + 0.45 * Math.sin(frame * 0.03 + p.phase) : 0.8;
      ctx.save();
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 14;
      ctx.fillStyle = p.color;
      ctx.globalAlpha = 0.75 * pulse + 0.15;
      ctx.beginPath();
      ctx.arc(end.x, end.y, 3 + pulse * 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    frame += 1;
  }

  function tick() {
    var el = document.querySelector('.hero-canvas');
    if (el !== canvas) {
      canvas = el;
      ctx = canvas ? canvas.getContext('2d') : null;
      if (ctx) resize();
    }
    if (ctx && !document.hidden) draw(!reduceMotion);
    if (!reduceMotion || !ctx) requestAnimationFrame(tick);
  }

  // Only the home page has a hero; every other page skips the loop.
  function start() { if (document.querySelector('.hero-canvas')) tick(); }
  window.addEventListener('resize', function () { if (ctx) resize(); });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
