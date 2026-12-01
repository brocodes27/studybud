if (import.meta.env.DEV) {
  // Safety net: ensure no stale SW survives in development.
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) => Promise.all(registrations.map((r) => r.unregister())))
      .catch(() => {
        // Ignore failures
      });
  }
} else if ('serviceWorker' in navigator) {
  void import('workbox-window').then(({ Workbox }) => {
    const worker = new Workbox('/sw.js');
    worker.addEventListener('activated', event => {
      // A conversation can contain a playing lecture or a generation in progress.
      // Its next page load will use the newly installed shell.
      if ((event.isUpdate || event.isExternal) && !location.pathname.startsWith('/c/')) {
        window.location.reload();
      }
    });
    return worker.register();
  }).catch(() => {
    // The online app still works when service workers are unavailable.
  });
}
