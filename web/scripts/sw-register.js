// Service Worker registration
if ('serviceWorker' in navigator) {
  // Grace window at boot: a new worker activating right after load used to
  // trigger an instant hard reload — the app visibly loaded twice on every
  // open following a deploy. HTML/JS are network-first anyway, so the page
  // is already fresh; only reload when an update lands mid-session instead.
  var BOOT_GRACE_MS = 10000;

  window.addEventListener('load', function () {
    var hasReloadedForServiceWorker = false;
    var bootTime = Date.now();

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (hasReloadedForServiceWorker) {
        return;
      }

      if (Date.now() - bootTime < BOOT_GRACE_MS) {
        // Update activated during startup — this load already fetched fresh
        // assets from the network. Next open picks up the new cache cleanly.
        return;
      }

      hasReloadedForServiceWorker = true;
      window.location.reload();
    });

    navigator.serviceWorker
      .register('/service-worker.js')
      .then(function (registration) {
        function activateWaitingWorker(worker) {
          if (!worker) {
            return;
          }

          worker.postMessage({ type: 'SKIP_WAITING' });
        }

        registration.update().catch(function () {
          // Update checks are best effort only.
        });

        activateWaitingWorker(registration.waiting);

        registration.addEventListener('updatefound', function () {
          var nextWorker = registration.installing;
          if (!nextWorker) {
            return;
          }

          nextWorker.addEventListener('statechange', function () {
            if (nextWorker.state === 'installed' && navigator.serviceWorker.controller) {
              activateWaitingWorker(nextWorker);
            }
          });
        });
      })
      .catch(function () {
        // SW registration failed — app works fine without it
      });
  });
}
