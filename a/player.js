/* Player: one audio element, kept alive while moving around the site (pages are swapped in place),
   a mini-player at the bottom, lock-screen controls, and the full-screen listening mode with synced
   lyrics (r/<slug>/listen.json, made by sync.py). Nothing stored, nothing loaded from elsewhere. */
{
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const abs = (u, b = document.baseURI) => new URL(u, b).href;
  const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  const el = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const I = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="i-play" d="M7 4.5v15l12-7.5z"/><path class="i-pause" d="M6 4h4v16H6zM14 4h4v16h-4z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2.5v14H6zM19 5v14L9 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 5H18v14h-2.5zM5 5v14l10-7z"/></svg>',
    full: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v2H6v4H4zM14 4h6v6h-2V6h-4zM4 14h2v4h4v2H4zM18 14h2v6h-6v-2h4z"/></svg>',
    close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.6 4.2 12 10.6l6.4-6.4 1.4 1.4-6.4 6.4 6.4 6.4-1.4 1.4-6.4-6.4-6.4 6.4-1.4-1.4 6.4-6.4-6.4-6.4z"/></svg>'
  };
  const audio = new Audio(); audio.preload = 'none';
  let queue = [], idx = -1, raf = 0, wantAt = null;
  const cur = () => queue[idx];
  const dur = () => (isFinite(audio.duration) && audio.duration) || (cur() ? cur().dur : 0);
  const now = () => wantAt != null ? wantAt : audio.currentTime;

  /* ---- queue = the track list of the page where playback was started ---- */
  const readList = ol => [...$$('.trk', ol).map(li => li.dataset), ...JSON.parse(ol.dataset.rest || '[]')].map(t => ({
    src: abs(t.src), dur: +t.dur, title: t.title, num: t.num,
    release: ol.dataset.release, cover: abs(ol.dataset.cover), page: abs(ol.dataset.page), listen: ol.dataset.listen ? abs(ol.dataset.listen) : ''
  }));
  const rowOf = t => t && $$('.trk').find(li => abs(li.dataset.src) === t.src);

  function load(i, at) {
    const same = queue[i] === cur() && audio.src === queue[i].src;
    if (!same) { idx = i; wantAt = null; audio.src = cur().src; meta(); }
    if (at != null) {
      if (same && audio.readyState >= 1) { wantAt = null; audio.currentTime = at; }
      else if (at > 0 || same) { wantAt = at; audio.addEventListener('loadedmetadata', () => { if (wantAt != null) audio.currentTime = wantAt; wantAt = null; }, { once: true }); }
    }
  }
  function play(i, at) { load(i, at); audio.play().catch(() => {}); refresh(); }
  function toggle() { audio.paused ? audio.play().catch(() => {}) : audio.pause(); }
  function step(d) {
    if (d < 0 && now() > 4) return play(idx, 0);
    const n = idx + d; if (n >= 0 && n < queue.length) play(n, 0);
  }
  function seekTo(s) { if (cur()) { load(idx, Math.min(Math.max(0, s), dur() - .2)); refresh(); } }

  /* ---- lock screen, headphones, car ---- */
  const ms = navigator.mediaSession;
  function meta() {
    if (!ms || !window.MediaMetadata) return;
    const t = cur();
    ms.metadata = new MediaMetadata({ title: t.title, artist: document.documentElement.dataset.artist, album: t.release, artwork: [{ src: t.cover, sizes: '600x600', type: 'image/jpeg' }] });
  }
  if (ms) for (const [a, f] of [['play', () => audio.play()], ['pause', () => audio.pause()], ['previoustrack', () => step(-1)], ['nexttrack', () => step(1)],
    ['seekto', e => seekTo(e.seekTime)]]) try { ms.setActionHandler(a, f); } catch (e) {}

  /* ---- mini-player ---- */
  const mini = el(`<div class="mini" role="region" aria-label="Player" hidden><input class="mseek" type="range" min="0" max="1000" value="0" aria-label="Seek">
<a class="mcov"><img alt="" width="48" height="48"></a><a class="mtxt"><b></b><small></small></a>
<button class="mprev" aria-label="Previous track">${I.prev}</button><button class="mpp" aria-label="Play or pause">${I.play}</button><button class="mnext" aria-label="Next track">${I.next}</button><button class="mfull" aria-label="Listen full screen with lyrics">${I.full}</button></div>`);
  document.body.append(mini);
  $('.mprev', mini).onclick = () => step(-1); $('.mnext', mini).onclick = () => step(1); $('.mpp', mini).onclick = toggle;
  $('.mfull', mini).onclick = () => openFilm();
  $('.mseek', mini).oninput = e => seekTo(e.target.value / 1000 * dur());

  function paintRow(li, active) {
    const t = active ? now() : 0, bars = $$('.wave rect', li), n = Math.round((active ? t / (dur() || 1) : 0) * bars.length);
    bars.forEach((b, i) => b.classList.toggle('p', i < n));
    $('.cur', li).textContent = fmt(t); $('.seek', li).setAttribute('aria-valuenow', Math.floor(t));
  }
  function refresh() {          // state that only changes on events
    const t = cur(), on = !audio.paused, row = rowOf(t);
    $$('.trk').forEach(li => { li.classList.toggle('on', li === row && on); paintRow(li, li === row); });
    if (t) {
      mini.hidden = false; document.body.classList.add('has-mini');
      mini.classList.toggle('on', on);
      const im = $('img', mini); if (im.src !== t.cover) im.src = t.cover;
      $('b', mini).textContent = t.title; $('small', mini).textContent = t.release;
      $$('a', mini).forEach(a => a.href = t.page);
      $('.mprev', mini).disabled = idx === 0 && queue.length === 1; $('.mnext', mini).disabled = idx >= queue.length - 1;
      $('.mfull', mini).hidden = !t.listen;
    }
    film && film.refresh();
    tick();
  }
  function tick() {
    cancelAnimationFrame(raf);
    const t = cur(); if (!t) return;
    const row = rowOf(t); if (row && !(film && film.open)) paintRow(row, true);
    const v = Math.round(now() / (dur() || 1) * 1000);
    const r = $('.mseek', mini); if (document.activeElement !== r || !audio.paused) r.value = v; r.style.setProperty('--v', v / 10 + '%'); r.setAttribute('aria-valuetext', fmt(now()));
    film && film.tick();
    if (!audio.paused) raf = requestAnimationFrame(tick);
  }
  for (const e of ['play', 'pause', 'seeked', 'loadedmetadata']) audio.addEventListener(e, refresh);
  audio.addEventListener('ended', () => { if (idx < queue.length - 1) play(idx + 1, 0); else { refresh(); film && film.end(); } });

  /* ---- full-screen listening mode ---- */
  let film = null;
  const cache = {};
  const getListen = u => cache[u] || (cache[u] = fetch(u).then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
    for (const t of Object.values(d.tracks)) {
      t.img = t.img.map(i => abs(i, u)); t.st = [];
      for (const l of t.lines) { if (l.g || !t.st.length) t.st.push([]); t.st[t.st.length - 1].push(l); }
      t.st = t.st.map(ls => ({ ls, a: ls[0].w[0][1], b: ls[ls.length - 1].e }));
      t.st.forEach((s, i) => { const p = i ? t.st[i - 1].b : 0; s.show = i ? Math.max(s.a - 1.4, p + Math.min(.35, (s.a - p) / 2)) : Math.max(0, s.a - 1.4); });
      t.st.forEach((s, i) => { const n = t.st[i + 1]; s.hide = n && n.show < s.b + 4 ? n.show : s.b + 2.5; });
    }
    return d;
  }).catch(e => { delete cache[u]; throw e; }));

  function makeFilm() {
    const box = el(`<div class="film" role="dialog" aria-modal="true" aria-label="Full screen listening" tabindex="-1" hidden>
<div class="fbg"></div><div class="fcard"><span class="fn"></span><span class="ft"></span></div><div class="fly"></div>
<div class="fend" hidden><img alt="" width="300" height="300"><p class="ft"></p><p class="fthx">Free to stream, free to download.</p><div><button class="freplay">Play again</button><button class="fback">Back to the page</button></div></div>
<div class="fui"><div class="fbar"><div class="fnow"><b></b><small></small></div>
<button class="mprev" aria-label="Previous track">${I.prev}</button><button class="mpp" aria-label="Play or pause">${I.play}</button><button class="mnext" aria-label="Next track">${I.next}</button>
<span class="ftime"></span></div><input class="mseek" type="range" min="0" max="1000" value="0" aria-label="Seek"></div>
<button class="fclose" aria-label="Close">${I.close}</button></div>`);
    document.body.append(box);
    const bg = $('.fbg', box), ly = $('.fly', box), card = $('.fcard', box), end = $('.fend', box), r = $('.mseek', box);
    let data = null, tr = null, si = -2, words = [], lines = [], idle = 0, lock = null, back = null, pushed = false;
    const F = { open: false };

    function wake() { box.classList.remove('idle'); clearTimeout(idle); idle = setTimeout(() => { if (!audio.paused && !box.contains(document.querySelector('.film :focus-visible'))) box.classList.add('idle'); }, 3000); }
    async function awake() { try { if (F.open && !audio.paused && document.visibilityState === 'visible' && navigator.wakeLock) { if (!lock || lock.released) lock = await navigator.wakeLock.request('screen'); } else if (lock) { lock.release(); lock = null; } } catch (e) {} }
    document.addEventListener('visibilitychange', awake);

    function picture(t) {
      const src = t.img[innerWidth * Math.min(2, devicePixelRatio) > 1100 || innerHeight > innerWidth ? 0 : 1];
      const last = bg.lastElementChild; if (last && last.dataset.src === src) return;
      const d = el('<div class="fim"><img alt=""></div>'), im = $('img', d);
      d.dataset.src = src; d.style.setProperty('--px', t.x + '%'); d.style.setProperty('--b', t.b || .8); d.style.setProperty('--ox', t.ox + '%');
      im.onload = () => { d.classList.add('in'); const old = [...bg.children].filter(x => x !== d); setTimeout(() => old.forEach(x => x.remove()), 1700); };
      im.src = src; bg.append(d);
    }
    function fit() {
      const s = $('.fst:last-child', ly); if (!s) return;
      s.classList.remove('wrap'); s.style.fontSize = '100px';
      const w = Math.max(...$$('.fl', s).map(l => l.firstElementChild.offsetLeft + l.firstElementChild.offsetWidth)), k = Math.min(ly.clientWidth / w, ly.clientHeight / s.offsetHeight) * 100;
      const size = Math.min(k, innerWidth > innerHeight ? Math.min(76, innerHeight * .085) : 46), min = innerWidth > innerHeight ? 13 : 24;
      s.classList.toggle('wrap', size < min);       // phones: very long lines wrap rather than shrink
      s.style.fontSize = Math.max(min, size) + 'px';
      if (size < min) { const h = ly.clientHeight / s.offsetHeight; if (h < 1) s.style.fontSize = min * h + 'px'; }
    }
    function stanza(i) {
      si = i; words = []; lines = [];
      $$('.fst', ly).forEach(s => { s.classList.add('out'); setTimeout(() => s.remove(), 450); });
      if (i < 0) return;
      const s = document.createElement('div'); s.className = 'fst';
      for (const l of tr.st[i].ls) {
        const p = document.createElement('div'), q = document.createElement('span'); p.className = 'fl' + (l.p ? ' bk' : ''); p.style.setProperty('--i', l.i);
        l.w.forEach(([txt, at], n) => { const w = document.createElement('span'); w.textContent = txt; q.append(w); if (n < l.w.length - 1) q.append(' '); words.push([w, at]); });
        p.append(q); s.append(p); lines.push([p, l.w[0][1], l.e]);
      }
      ly.append(s); fit();
    }
    F.tick = () => {
      if (!F.open || !cur()) return;
      const t = now(), d = dur();
      const v = t / (d || 1); if (document.activeElement !== r || !audio.paused) r.value = v * 1000; r.style.setProperty('--v', v * 100 + '%'); r.setAttribute('aria-valuetext', fmt(t));
      $('.ftime', box).textContent = fmt(t) + ' / ' + fmt(d);
      if (!tr) return;
      let i = -1; for (let k = 0; k < tr.st.length; k++) if (t >= tr.st[k].show && t < tr.st[k].hide) i = k;
      if (i !== si) stanza(i);
      for (const [w, at] of words) w.classList.toggle('s', t >= at - .03);
      for (const [p, a, b] of lines) p.classList.toggle('done', t > b + .25);
      card.classList.toggle('in', t < Math.max(0, tr.st[0].show - .3) && t < 8);
    };
    F.refresh = () => {
      if (!F.open || !cur()) return;
      const t = cur(); box.classList.toggle('on', !audio.paused);
      if (t.listen !== F.url) return F.close();
      const n = data && data.tracks[t.num] || null;
      if (n !== tr) {
        tr = n; si = -2;
        if (tr) { picture(tr); const nx = queue[idx + 1]; if (nx && data.tracks[nx.num]) data.tracks[nx.num].img.slice(0, 1).forEach(u => { new Image().src = u; }); }
        end.hidden = true; box.classList.remove('ended');
      }
      if (!audio.paused) { end.hidden = true; box.classList.remove('ended'); }
      $('.fnow b', box).textContent = t.title; $('.fnow small', box).textContent = queue.length > 1 ? `${t.release} · ${idx + 1} of ${queue.length}` : document.documentElement.dataset.artist;
      $('.fn', card).textContent = queue.length > 1 ? idx + 1 : document.documentElement.dataset.artist; $('.ft', card).textContent = t.title;
      $('.mprev', box).disabled = false; $('.mnext', box).disabled = idx >= queue.length - 1;
      awake(); wake(); F.tick();
    };
    F.end = () => { if (!F.open) return; stanza(-1); $('img', end).src = cur().cover; $('.ft', end).textContent = cur().release; end.hidden = false; box.classList.add('ended'); box.classList.remove('idle'); clearTimeout(idle); };
    F.show = url => {
      F.url = url; F.open = true; back = document.activeElement; box.hidden = false; document.documentElement.classList.add('filming');
      $$('body > *').forEach(x => { if (x !== box) x.inert = true; });
      box.focus({ preventScroll: true });
      try { history.pushState({ film: 1 }, ''); pushed = true; } catch (e) { pushed = false; }
      if (matchMedia('(min-width:861px)').matches && box.requestFullscreen) box.requestFullscreen().catch(() => {});
      getListen(url).then(d => { data = d; tr = null; refresh(); }).catch(() => F.close());
      refresh();
    };
    F.close = fromPop => {
      if (!F.open) return; F.open = false; box.hidden = true; document.documentElement.classList.remove('filming');
      $$('body > *').forEach(x => x.inert = false);
      bg.textContent = ''; ly.textContent = ''; tr = null; si = -2; end.hidden = true; box.classList.remove('ended'); awake();
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      if (pushed && !fromPop) { skipPop = true; try { history.back(); } catch (e) {} setTimeout(() => { skipPop = false; }, 400); }
      back && back.isConnected && back.focus({ preventScroll: true }); refresh();
    };
    $('.fclose', box).onclick = $('.fback', box).onclick = () => F.close();
    $('.freplay', box).onclick = () => play(0, 0);
    $('.mpp', box).onclick = () => end.hidden ? toggle() : play(0, 0); $('.mprev', box).onclick = () => step(-1); $('.mnext', box).onclick = () => step(1);
    r.oninput = () => seekTo(r.value / 1000 * dur());
    let wasIdle = false;
    box.addEventListener('pointerdown', () => { wasIdle = box.classList.contains('idle'); wake(); }, true);
    box.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') wake(); });
    box.addEventListener('click', e => {      // tap outside the controls: show them, tap again: hide
      if (e.target.closest('button,input') && !wasIdle) return;
      if (wasIdle) { e.preventDefault(); e.stopPropagation(); } else if (!audio.paused && !box.classList.contains('ended')) { clearTimeout(idle); box.classList.add('idle'); }
    }, true);
    box.addEventListener('keydown', e => {
      wake(); const k = e.key, onR = e.target === r;
      if (k === 'Escape') { e.preventDefault(); F.close(); }
      else if (k === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); toggle(); }
      else if ((k === 'ArrowRight' || k === 'ArrowLeft') ) { e.preventDefault(); seekTo(now() + (k === 'ArrowRight' ? 5 : -5)); }
      else if (k === 'n') step(1); else if (k === 'p') step(-1);
      else if (k === 'Tab') { const f = $$('button,input', box).filter(x => x.offsetParent && !x.disabled), a = document.activeElement;
        if (e.shiftKey && (a === f[0] || a === box)) { e.preventDefault(); f[f.length - 1].focus(); } else if (!e.shiftKey && a === f[f.length - 1]) { e.preventDefault(); f[0].focus(); } }
    });
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && F.open && F.fs) F.close(); F.fs = !!document.fullscreenElement; });
    addEventListener('resize', () => { if (F.open) fit(); });
    return F;
  }
  function openFilm() { film = film || makeFilm(); film.show(cur().listen); }

  /* ---- page wiring, run again after each in-place page change ---- */
  function wire() {
    $$('ol.tracks').forEach(ol => $$('.trk', ol).forEach((li, i) => {
      const start = at => { const t = cur(), src = abs(li.dataset.src); if (!t || t.src !== src) { queue = readList(ol); idx = -1; play(i, at); } else play(idx, at); };
      $('.pp', li).addEventListener('click', () => { const t = cur(); t && t.src === abs(li.dataset.src) && !audio.paused ? audio.pause() : start(); });
      const seek = $('.seek', li), go = e => { const b = seek.getBoundingClientRect(); start(Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)) * +li.dataset.dur); };
      seek.addEventListener('pointerdown', e => { seek.setPointerCapture(e.pointerId); go(e); });
      seek.addEventListener('pointermove', e => { if (seek.hasPointerCapture(e.pointerId)) go(e); });
      seek.addEventListener('keydown', e => { const d = e.key === 'ArrowRight' ? 5 : e.key === 'ArrowLeft' ? -5 : 0; if (d) { e.preventDefault(); start(Math.max(0, (rowOf(cur()) === li ? now() : 0) + d)); } });
    }));
    $$('.filmgo').forEach(b => b.addEventListener('click', () => {
      const ol = $('ol.tracks'), first = readList(ol), t = cur();
      if (!t || !first.some(x => x.src === t.src)) { queue = first; idx = -1; play(0, 0); } else if (audio.paused) audio.play().catch(() => {});
      openFilm();
    }));
    refresh();
  }

  /* ---- moving around the site without cutting the music (only while something is loaded in the player) ---- */
  let skipPop = false, here = location.href.split('#')[0];
  const absAll = (doc, base) => {
    for (const a of ['href', 'src', 'data-src', 'data-cover', 'data-page', 'data-listen']) $$(`[${a}]`, doc.body).forEach(n => { const v = n.getAttribute(a); if (v && !/^(#|mailto:|data:)/.test(v)) n.setAttribute(a, abs(v, base)); });
    $$('[srcset]', doc.body).forEach(n => n.setAttribute('srcset', n.getAttribute('srcset').split(',').map(p => { const [u, w] = p.trim().split(/\s+/); return abs(u, base) + ' ' + (w || ''); }).join(', ')));
    $$('[data-rest]', doc.body).forEach(n => n.setAttribute('data-rest', JSON.stringify(JSON.parse(n.getAttribute('data-rest')).map(t => ({ ...t, src: abs(t.src, base) })))));
    $$('[data-files]', doc.body).forEach(n => n.setAttribute('data-files', JSON.stringify(JSON.parse(n.getAttribute('data-files')).map(f => ({ ...f, url: abs(f.url, base) })))));
  };
  async function go(url, push) {
    const [page, hash] = url.split('#');
    try {
      const r = await fetch(page); if (!r.ok || !/html/.test(r.headers.get('content-type') || '')) throw 0;
      const doc = new DOMParser().parseFromString(await r.text(), 'text/html'), main = $('main', doc); if (!main) throw 0;
      if (push) try { history.pushState({}, '', url); } catch (e) {}
      absAll(doc, page); here = page;
      document.title = doc.title;
      for (const s of ['header.top', 'main', 'footer.foot']) $(s).replaceWith(document.adoptNode($(s, doc)));
      $$('main script').forEach(s => { const n = document.createElement('script'); if (s.src) n.src = s.src; else n.textContent = s.textContent; s.replaceWith(n); });
      $$('script[data-again]').forEach(s => { const n = document.createElement('script'); n.dataset.again = ''; if (s.src) n.src = s.src; else n.textContent = s.textContent; s.replaceWith(n); });
      wire();
      const t = hash && document.getElementById(hash); if (t) t.scrollIntoView({ behavior: 'instant' }); else scrollTo({ top: 0, behavior: 'instant' });
    } catch (e) { location.href = url; }
  }
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href]');
    if (!a || !cur() || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || a.target || a.hasAttribute('download')) return;
    const u = new URL(a.href); if (u.origin !== location.origin || !/(\/|\.html)$/.test(u.pathname) || a.getAttribute('href')[0] === '#') return;
    e.preventDefault();
    const same = u.href.split('#')[0].replace(/index\.html$/, '') === here.replace(/index\.html$/, '');
    if (same) { const t = u.hash && $(u.hash); t ? t.scrollIntoView() : scrollTo({ top: 0 }); return; }
    go(u.href, true);
  });
  addEventListener('popstate', () => {
    if (skipPop) { skipPop = false; return; }
    if (film && film.open) return film.close(true);
    if (location.href.split('#')[0] !== here) go(location.href, false);
  });
  document.addEventListener('DOMContentLoaded', () => $$('script[data-again][src],link[rel=icon]').forEach(n => n.src ? n.src = n.src : n.href = n.href));   // absolute, so they survive a change of address
  wire();
}
