/* DRMA Members App: tabs and offline support. */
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
})();
