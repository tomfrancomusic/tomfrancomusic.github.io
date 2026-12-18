{
  const audio = new Audio();
  audio.preload = 'none';
  let cur = null, raf = 0;
  const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  function paint(trk) {
    const dur = audio.duration || +trk.dataset.dur;
    const frac = dur ? audio.currentTime / dur : 0;
    const bars = trk.querySelectorAll('.wave rect');
    const n = Math.round(frac * bars.length);
    bars.forEach((b, i) => b.classList.toggle('p', i < n));
    trk.querySelector('.cur').textContent = fmt(audio.currentTime);
    trk.querySelector('.seek').setAttribute('aria-valuenow', Math.floor(audio.currentTime));
  }
  function loop() { if (cur) paint(cur); raf = requestAnimationFrame(loop); }

  function select(trk, at) {
    if (cur !== trk) {
      if (cur) { cur.classList.remove('on'); paint(cur); }
      cur = trk;
      audio.src = trk.dataset.src;
    }
    if (at != null) {
      if (audio.readyState >= 1) audio.currentTime = at;
      else audio.addEventListener('loadedmetadata', () => { audio.currentTime = at; }, { once: true });
    }
  }
  function play(trk, at) {
    select(trk, at);
    audio.play().then(() => { trk.classList.add('on'); cancelAnimationFrame(raf); loop(); }).catch(() => {});
  }
  function pause() { audio.pause(); if (cur) cur.classList.remove('on'); }

  document.querySelectorAll('.trk').forEach(trk => {
    trk.querySelector('.pp').addEventListener('click', () => (cur === trk && !audio.paused) ? pause() : play(trk));
    const seek = trk.querySelector('.seek');
    const go = e => {
      const r = seek.getBoundingClientRect();
      const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      play(trk, f * (+trk.dataset.dur));
    };
    seek.addEventListener('pointerdown', e => { seek.setPointerCapture(e.pointerId); go(e); });
    seek.addEventListener('pointermove', e => { if (seek.hasPointerCapture(e.pointerId)) go(e); });
    seek.addEventListener('keydown', e => {
      const d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0;
      if (d) { e.preventDefault(); play(trk, Math.max(0, (cur === trk ? audio.currentTime : 0) + d)); }
    });
  });

  audio.addEventListener('ended', () => {
    const list = [...document.querySelectorAll('.trk')];
    const next = list[list.indexOf(cur) + 1];
    cur.classList.remove('on'); paint(cur);
    if (next) play(next, 0); else cancelAnimationFrame(raf);
  });
  audio.addEventListener('pause', () => { if (cur) cur.classList.remove('on'); });
}
