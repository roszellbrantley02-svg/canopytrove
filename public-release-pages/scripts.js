// Canopy Trove public pages — shared behavior.
// CSP-safe: no inline scripts, external file only.

// Scroll-reveal via IntersectionObserver
(function () {
  var targets = document.querySelectorAll('[data-reveal]');
  if (!targets.length) return;
  var observer = new IntersectionObserver(
    function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('revealed');
          observer.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.08 },
  );
  targets.forEach(function (el) {
    observer.observe(el);
  });
})();

// Mobile nav toggle
(function () {
  var btn = document.querySelector('.nav-toggle');
  var nav = document.querySelector('.nav');
  if (!btn || !nav) return;
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('nav-open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
    btn.setAttribute('aria-label', open ? 'Close navigation' : 'Open navigation');
  });
})();

// Starfield canvas (homepage only) — twinkling stars with slow drift.
(function () {
  var canvas = document.getElementById('sky-canvas');
  if (!canvas) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var stars = [];
  var width = 0;
  var height = 0;
  var rafId = null;
  var running = false;

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function seed() {
    var count = Math.min(220, Math.max(90, Math.round((width * height) / 11000)));
    stars = [];
    for (var i = 0; i < count; i++) {
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.4 + Math.random() * 1.3,
        baseAlpha: 0.25 + Math.random() * 0.55,
        twinkleSpeed: 0.4 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        drift: 0.008 + Math.random() * 0.03, // px per frame, slow upward drift
      });
    }
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);
    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var twinkle = 0.5 + 0.5 * Math.sin(s.phase + time * 0.001 * s.twinkleSpeed);
      var alpha = s.baseAlpha * (0.45 + 0.55 * twinkle);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(247, 244, 238,' + alpha.toFixed(3) + ')';
      ctx.fill();
      // Slow upward drift; wrap around.
      s.y -= s.drift;
      if (s.y < -2) {
        s.y = height + 2;
        s.x = Math.random() * width;
      }
    }
    rafId = window.requestAnimationFrame(draw);
  }

  function start() {
    if (!running) {
      running = true;
      rafId = window.requestAnimationFrame(draw);
    }
  }

  function stop() {
    running = false;
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  var resizeTimer = null;
  window.addEventListener('resize', function () {
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 150);
  });

  // Pause when the tab is hidden.
  document.addEventListener('visibilitychange', function () {
    if (document.hidden) stop();
    else start();
  });

  resize();
  start();
})();

// Spotlight cards — cursor-follow glow on hover-capable devices.
// Tilt lives in CSS (--tilt-x/--tilt-y) so the reveal transform never fights it.
(function () {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;

  var cards = document.querySelectorAll('[data-spotlight]');
  cards.forEach(function (card) {
    card.addEventListener('mousemove', function (event) {
      var rect = card.getBoundingClientRect();
      var x = event.clientX - rect.left;
      var y = event.clientY - rect.top;
      card.style.setProperty('--spot-x', x + 'px');
      card.style.setProperty('--spot-y', y + 'px');

      if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
      // Gentle tilt, capped small.
      var rx = ((y / rect.height) - 0.5) * -3; // deg
      var ry = ((x / rect.width) - 0.5) * 3; // deg
      card.style.setProperty('--tilt-x', rx.toFixed(2) + 'deg');
      card.style.setProperty('--tilt-y', ry.toFixed(2) + 'deg');
    });

    card.addEventListener('mouseleave', function () {
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
    });
  });
})();