/* The Sleep Almanac — small shared behaviours */
(function () {
  var y = document.querySelectorAll('[data-year]');
  for (var i = 0; i < y.length; i++) y[i].textContent = String(new Date().getFullYear());
})();

/* Cloudflare Web Analytics (무료 방문자 통계) */
(function () {
  try {
    if (document.querySelector('script[data-cf-beacon]')) return;
    var s = document.createElement('script');
    s.type = 'module';
    s.src = 'https://static.cloudflareinsights.com/beacon.min.js';
    s.setAttribute('data-cf-beacon', JSON.stringify({ token: '1099a48deb8a43629ff65d4a87956cf3' }));
    document.head.appendChild(s);
  } catch (e) {}
})();
