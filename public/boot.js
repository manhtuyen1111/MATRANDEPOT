// Màn chờ tĩnh (index.html): đếm giây kể từ lúc mở trang, tự dừng khi React thay màn chờ.
// File riêng (không viết script trong trang) để hợp CSP script-src 'self'.
(function () {
  var el = document.getElementById('boot-sec');
  if (!el) return;
  var tick = function () {
    if (!document.body.contains(el)) return clearInterval(timer);
    el.textContent = Math.floor(performance.now() / 1000) + ' giây';
  };
  var timer = setInterval(tick, 250);
  tick();
})();