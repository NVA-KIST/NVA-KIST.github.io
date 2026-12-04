/* Site chrome behaviour: the mobile navigation drawer and the home-page
 * hero viewer.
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

  /* ------------------------------------------------------- hero viewer -- */
  // A real frame from the lab's tomato-harvesting robot, with a Sobel edge
  // map computed here in the browser. A scan line sweeps across the frame:
  // behind it the edges, ahead of it the photo. Edge direction picks the
  // colour, cycling through the logo's N blue, V red and A gold.
  var SRC = 'assets/hero-robot.webp';
  var PERIOD = 11000;            // ms for one full sweep there and back
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var palette = [[91, 140, 255], [255, 90, 95], [242, 192, 94]];
  var photo = null, edges = null, srcW = 0, srcH = 0;
  var canvas = null, ctx = null, cw = 0, ch = 0, visible = true, t0 = 0;

  function hue(t) {               // t in [0,1): cyclic blend of the palette
    var f = t * 3, i = Math.floor(f) % 3, k = f - Math.floor(f);
    var a = palette[i], b = palette[(i + 1) % 3];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
  }

  function buildEdges(img) {
    srcW = img.naturalWidth; srcH = img.naturalHeight;
    photo = document.createElement('canvas');
    photo.width = srcW; photo.height = srcH;
    var pc = photo.getContext('2d');
    pc.drawImage(img, 0, 0);
    var px = pc.getImageData(0, 0, srcW, srcH).data;
    var n = srcW * srcH, g = new Float32Array(n), b = new Float32Array(n);
    for (var i = 0, j = 0; i < n; i++, j += 4) g[i] = 0.299 * px[j] + 0.587 * px[j + 1] + 0.114 * px[j + 2];
    // 3x3 Gaussian first, so leaf texture does not drown the structure.
    for (var y = 1; y < srcH - 1; y++) for (var x = 1; x < srcW - 1; x++) {
      var o = y * srcW + x;
      b[o] = (4 * g[o] + 2 * (g[o - 1] + g[o + 1] + g[o - srcW] + g[o + srcW]) +
        g[o - srcW - 1] + g[o - srcW + 1] + g[o + srcW - 1] + g[o + srcW + 1]) / 16;
    }
    var mag = new Float32Array(n), ang = new Float32Array(n), sorted = [];
    for (y = 1; y < srcH - 1; y++) for (x = 1; x < srcW - 1; x++) {
      o = y * srcW + x;
      var gx = b[o - srcW + 1] + 2 * b[o + 1] + b[o + srcW + 1] - b[o - srcW - 1] - 2 * b[o - 1] - b[o + srcW - 1];
      var gy = b[o + srcW - 1] + 2 * b[o + srcW] + b[o + srcW + 1] - b[o - srcW - 1] - 2 * b[o - srcW] - b[o - srcW + 1];
      mag[o] = Math.sqrt(gx * gx + gy * gy);
      var th = Math.atan2(gy, gx); if (th < 0) th += Math.PI;
      ang[o] = th / Math.PI;
      if ((o & 15) === 0) sorted.push(mag[o]);
    }
    sorted.sort(function (p, q) { return p - q; });
    var lo = sorted[Math.floor(sorted.length * 0.72)], hi = sorted[Math.floor(sorted.length * 0.985)];
    edges = document.createElement('canvas');
    edges.width = srcW; edges.height = srcH;
    var ec = edges.getContext('2d'), out = ec.createImageData(srcW, srcH), d = out.data;
    for (i = 0, j = 0; i < n; i++, j += 4) {
      var v = (mag[i] - lo) / (hi - lo); v = v < 0 ? 0 : v > 1 ? 1 : Math.pow(v, 0.8);
      var c = hue(ang[i]);
      d[j] = 4 + c[0] * v; d[j + 1] = 6 + c[1] * v; d[j + 2] = 12 + c[2] * v; d[j + 3] = 255;
    }
    ec.putImageData(out, 0, 0);
  }

  function resizeViewer() {
    if (!canvas) return;
    var r = canvas.getBoundingClientRect(), dpr = Math.min(window.devicePixelRatio || 1, 2);
    cw = Math.max(1, Math.round(r.width * dpr)); ch = Math.max(1, Math.round(r.height * dpr));
    canvas.width = cw; canvas.height = ch;
  }

  function cover() {               // source rect that fills the canvas, like object-fit:cover
    var s = Math.max(cw / srcW, ch / srcH), w = cw / s, h = ch / s;
    return [(srcW - w) / 2, (srcH - h) / 2, w, h];
  }

  function render(now) {
    var c = cover(), split;
    if (reduceMotion) split = 0.5;
    else {
      var ph = ((now - t0) % PERIOD) / PERIOD;
      split = 0.06 + 0.88 * (0.5 - 0.5 * Math.cos(ph * 2 * Math.PI));
    }
    var sx = Math.round(split * cw);
    ctx.drawImage(photo, c[0], c[1], c[2], c[3], 0, 0, cw, ch);
    ctx.fillStyle = 'rgba(1,4,9,.18)';
    ctx.fillRect(0, 0, cw, ch);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, sx, ch); ctx.clip();
    ctx.drawImage(edges, c[0], c[1], c[2], c[3], 0, 0, cw, ch);
    ctx.restore();
    var glow = ctx.createLinearGradient(sx - 60, 0, sx, 0);
    glow.addColorStop(0, 'rgba(91,140,255,0)');
    glow.addColorStop(1, 'rgba(91,140,255,.22)');
    ctx.fillStyle = glow; ctx.fillRect(sx - 60, 0, 60, ch);
    ctx.fillStyle = 'rgba(255,255,255,.9)';
    ctx.fillRect(sx - 1, 0, 2, ch);
  }

  function tick(now) {
    var el = document.querySelector('.hero-vision-canvas');
    if (el !== canvas) {
      canvas = el;
      ctx = canvas ? canvas.getContext('2d') : null;
      if (ctx) {
        resizeViewer();
        if ('IntersectionObserver' in window) {
          new IntersectionObserver(function (es) { visible = es[0].isIntersecting; }).observe(canvas);
        }
      }
    }
    if (ctx && edges && visible && !document.hidden) render(now || 0);
    if (!reduceMotion) requestAnimationFrame(tick);
  }

  function start() {
    if (!document.querySelector('.hero-vision-canvas')) return;
    var img = new Image();
    img.decoding = 'async';
    img.onload = function () {
      try { buildEdges(img); } catch (err) { return; }   // the CSS photo stays as a fallback
      t0 = performance.now() - PERIOD * 0.06;
      requestAnimationFrame(tick);
    };
    img.src = SRC;
  }
  window.addEventListener('resize', function () { if (ctx) { resizeViewer(); if (reduceMotion && edges) render(0); } });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
