/* Share button: phone share sheet when available, otherwise copy the link. No third-party code. */
(function () {
  document.querySelectorAll('button.share').forEach(function (b) {
    var label = b.textContent;
    function done(t) { b.textContent = t; setTimeout(function () { b.textContent = label; }, 2000); }
    b.addEventListener('click', function () {
      var data = { title: b.dataset.title, url: b.dataset.url };
      if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
        navigator.share(data).catch(function () {});
      } else if (navigator.clipboard && window.isSecureContext) {
        navigator.clipboard.writeText(data.url).then(function () { done('Link copied'); }, function () { prompt('Copy this link:', data.url); });
      } else {
        prompt('Copy this link:', data.url);
      }
    });
  });
})();
