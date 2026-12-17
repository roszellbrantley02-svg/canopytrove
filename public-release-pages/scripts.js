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

// Starfield canvas (homepage only) — twinkling stars with slow drift,
// occasional colored stars, and rare shooting stars. CSP-safe: external file.
(function () {
  var canvas = document.getElementById('sky-canvas');
  if (!canvas) return;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  var ctx = canvas.getContext('2d');
  if (!ctx) return;

  var dpr = Math.min(window.devicePixelRatio || 1, 2);
  var stars = [];
  var shootingStars = [];
  var width = 0;
  var height = 0;
  var rafId = null;
  var running = false;
  var nextShootAt = 4000 + Math.random() * 6000; // ms until first shooting star

  // A few tinted stars add color depth without looking like confetti.
  var tints = [
    'rgba(239, 200, 110,', // gold
    'rgba(167, 215, 154,', // mint green
    'rgba(125, 198, 168,', // teal
    'rgba(178, 160, 235,', // violet
  ];

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    seed();
  }

  function seed() {
    var count = Math.min(340, Math.max(120, Math.round((width * height) / 7600)));
    stars = [];
    for (var i = 0; i < count; i++) {
      var tinted = Math.random() < 0.12; // ~12% colored stars
      stars.push({
        x: Math.random() * width,
        y: Math.random() * height,
        r: 0.35 + Math.random() * 1.4,
        baseAlpha: 0.22 + Math.random() * 0.6,
        twinkleSpeed: 0.35 + Math.random() * 1.5,
        phase: Math.random() * Math.PI * 2,
        drift: 0.008 + Math.random() * 0.032, // px per frame, slow upward drift
        tint: tinted ? tints[Math.floor(Math.random() * tints.length)] : null,
      });
    }
  }

  function spawnShootingStar(time) {
    var fromLeft = Math.random() < 0.5;
    shootingStars.push({
      x: fromLeft
        ? width * 0.1 + Math.random() * width * 0.3
        : width * 0.6 + Math.random() * width * 0.3,
      y: height * 0.05 + Math.random() * height * 0.3,
      vx: (fromLeft ? 1 : -1) * (7 + Math.random() * 4),
      vy: 3.2 + Math.random() * 2.2,
      life: 1, // fades to 0
      born: time,
    });
  }

  function draw(time) {
    ctx.clearRect(0, 0, width, height);

    for (var i = 0; i < stars.length; i++) {
      var s = stars[i];
      var twinkle = 0.5 + 0.5 * Math.sin(s.phase + time * 0.001 * s.twinkleSpeed);
      var alpha = s.baseAlpha * (0.45 + 0.55 * twinkle);
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fillStyle = (s.tint || 'rgba(247, 244, 238,') + alpha.toFixed(3) + ')';
      ctx.fill();
      // Slow upward drift; wrap around.
      s.y -= s.drift;
      if (s.y < -2) {
        s.y = height + 2;
        s.x = Math.random() * width;
      }
    }

    // Shooting stars: occasional streak with a fading tail.
    if (time > nextShootAt && shootingStars.length < 2) {
      spawnShootingStar(time);
      nextShootAt = time + 5000 + Math.random() * 9000;
    }
    for (var j = shootingStars.length - 1; j >= 0; j--) {
      var m = shootingStars[j];
      m.x += m.vx;
      m.y += m.vy;
      m.life -= 0.016;
      if (m.life <= 0 || m.x < -80 || m.x > width + 80 || m.y > height + 40) {
        shootingStars.splice(j, 1);
        continue;
      }
      var tailX = m.x - m.vx * 9;
      var tailY = m.y - m.vy * 9;
      var grad = ctx.createLinearGradient(m.x, m.y, tailX, tailY);
      grad.addColorStop(0, 'rgba(255, 250, 235,' + (0.85 * m.life).toFixed(3) + ')');
      grad.addColorStop(1, 'rgba(255, 250, 235, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(m.x, m.y);
      ctx.lineTo(tailX, tailY);
      ctx.stroke();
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

// Page-view beacon — anonymous analytics for the public marketing pages.
// Posts a screen_view event to the Canopy Trove API's existing analytics
// pipeline (POST /analytics/events, anonymous-allowed, App Check exempt)
// with platform "marketing-web" so marketing traffic never mixes with app
// telemetry in the daily aggregates. Privacy: no cookies, no PII — just a
// random per-visitor id in localStorage and a per-session id in
// sessionStorage. Fire-and-forget: failures are swallowed.
(function () {
  var API_URL = 'https://api.canopytrove.com/analytics/events';
  var VISITOR_KEY = 'canopytrove:public-visitor-id';
  var SESSION_KEY = 'canopytrove:public-session-id';

  function randomId(prefix) {
    var rand = Math.random().toString(36).slice(2, 10);
    return prefix + '-' + Date.now().toString(36) + '-' + rand;
  }

  function getStored(key, store, prefix) {
    try {
      var value = store.getItem(key);
      if (!value) {
        value = randomId(prefix);
        store.setItem(key, value);
      }
      return value;
    } catch {
      return randomId(prefix);
    }
  }

  function send() {
    var installId = getStored(VISITOR_KEY, window.localStorage, 'web');
    var sessionId = getStored(SESSION_KEY, window.sessionStorage, 'sess');
    var body = {
      platform: 'marketing-web',
      appVersion: null,
      events: [
        {
          eventType: 'screen_view',
          installId: installId,
          sessionId: sessionId,
          occurredAt: new Date().toISOString(),
          screen: window.location.pathname,
          profileKind: 'anonymous',
          metadata: {
            pageType: (document.querySelector('meta[name="robots"]') || {}).content || 'index',
            referrerHost: document.referrer ? safeHost(document.referrer) : '',
          },
        },
      ],
    };

    function safeHost(url) {
      try {
        return new URL(url).hostname;
      } catch {
        return '';
      }
    }

    try {
      var payload = JSON.stringify(body);
      if (navigator.sendBeacon) {
        var blob = new Blob([payload], { type: 'application/json' });
        if (navigator.sendBeacon(API_URL, blob)) return;
      }
      fetch(API_URL, {
        method: 'POST',
        keepalive: true,
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      }).catch(function () {});
    } catch {
      /* fire-and-forget */
    }
  }

  if (document.readyState === 'complete' || document.readyState === 'interactive') {
    window.setTimeout(send, 0);
  } else {
    document.addEventListener('DOMContentLoaded', function () {
      window.setTimeout(send, 0);
    });
  }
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
      var rx = (y / rect.height - 0.5) * -3; // deg
      var ry = (x / rect.width - 0.5) * 3; // deg
      card.style.setProperty('--tilt-x', rx.toFixed(2) + 'deg');
      card.style.setProperty('--tilt-y', ry.toFixed(2) + 'deg');
    });

    card.addEventListener('mouseleave', function () {
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
    });
  });
})();
