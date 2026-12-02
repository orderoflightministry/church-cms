/* DRMA Members App: tabs, offline support and the push notification button. */
(function () {
  var tabs = document.querySelectorAll('.app-tabs a');
  function show(name) {
    if (!document.getElementById(name)) name = 'home';
    document.querySelectorAll('.tab').forEach(function (t) { t.classList.toggle('on', t.id === name); });
    tabs.forEach(function (a) { a.classList.toggle('on', a.dataset.tab === name); });
    window.scrollTo(0, 0);
  }
  tabs.forEach(function (a) { a.addEventListener('click', function (e) { e.preventDefault(); history.replaceState(null, '', '#' + a.dataset.tab); show(a.dataset.tab); }); });
  show((location.hash || '#home').slice(1));

  if ('serviceWorker' in navigator && window.DRMA_APP) navigator.serviceWorker.register(DRMA_APP.sw, { scope: DRMA_APP.scope }).catch(function () {});

  // Push notifications come from the OneSignal plugin when it is installed on the site.
  var box = document.getElementById('push-box'), btn = document.getElementById('push-on');
  if (box && window.OneSignalDeferred) {
    window.OneSignalDeferred.push(function (OneSignal) {
      if (!OneSignal.Notifications || !OneSignal.Notifications.isPushSupported()) return;
      var update = function () { box.hidden = OneSignal.Notifications.permission === true; };
      update();
      OneSignal.Notifications.addEventListener('permissionChange', update);
      btn.addEventListener('click', function () { OneSignal.Notifications.requestPermission(); });
    });
  }
})();
