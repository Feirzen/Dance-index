/* Jam Index home: room counts, search across every room, QR for guests. */
(function () {
  'use strict';
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9$]+/g, ' ').trim();
  const shared = {
    get(k, d) { try { const v = localStorage.getItem('jam-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('jam-' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const ROOMS = [
    { key: 'dance', name: 'Dance', url: 'data/songs.json', map: (s) => ({ t: s.t, a: s.a }) },
    { key: 'rock', name: 'Rock', url: 'data/rock/songs.json', map: (s) => ({ t: s.title, a: s.artist }) },
    { key: 'sing', name: 'Sing', url: 'data/sing/songs.json', map: (s) => ({ t: s.title, a: s.artist }) },
    { key: 'step', name: 'Step', url: 'data/step/songs.json', map: (s) => ({ t: s.title + (s.subtitle ? ' ' + s.subtitle : ''), a: s.artist }) },
  ];
  const ICONS = {}; document.querySelectorAll('.room').forEach((a) => { ICONS[a.dataset.room] = a.querySelector('svg').outerHTML; });
  const DATA = {};

  // ---------- sound (shared across rooms) ----------
  let soundOn = shared.get('sound', true), actx = null;
  function tone(f, d = 0.09, v = 0.03, w = 0) {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t = actx.currentTime + w, o = actx.createOscillator(), g = actx.createGain();
      o.type = 'triangle'; o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + d);
      o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d + 0.02);
    } catch (e) {}
  }
  const strum = () => { [392, 494, 587].forEach((f, i) => tone(f, 0.22, 0.022, i * 0.035)); };
  function paintSound() { const b = $('#soundBtn'); b.setAttribute('aria-pressed', soundOn); b.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off'); }
  $('#soundBtn').addEventListener('click', () => { soundOn = !soundOn; shared.set('sound', soundOn); paintSound(); if (soundOn) tone(660, 0.06, 0.02); });
  paintSound();
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; shared.set('theme', next); tone(660, 0.06, 0.02);
  });
  document.querySelectorAll('.room').forEach((a) => a.addEventListener('click', () => strum()));

  // ---------- counts ----------
  async function load(r) {
    if (DATA[r.key]) return DATA[r.key];
    const res = await fetch(r.url, { cache: 'no-cache' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const j = await res.json();
    DATA[r.key] = j.songs.map((s) => { const m = r.map(s); return { ...m, _t: norm(m.t), _s: norm(m.t + ' ' + (m.a || '')) }; });
    return DATA[r.key];
  }
  ROOMS.forEach((r) => {
    const el = document.querySelector(`[data-count="${r.key}"]`);
    load(r).then((list) => { el.textContent = list.length.toLocaleString(); })
      .catch(() => { el.textContent = '?'; el.parentElement.title = "Couldn't load this room's list"; });
  });

  // ---------- search every room ----------
  let qT = null;
  $('#q').addEventListener('input', (e) => { clearTimeout(qT); qT = setTimeout(() => search(e.target.value), 140); });
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('#clearQ').addEventListener('click', () => { $('#q').value = ''; search(''); $('#q').focus(); });
  async function search(q) {
    const words = norm(q).split(' ').filter(Boolean);
    $('#clearQ').hidden = !q;
    const box = $('#results');
    if (!words.length) { box.hidden = true; $('#rooms').hidden = false; return; }
    $('#rooms').hidden = true; box.hidden = false;
    const parts = await Promise.all(ROOMS.map(async (r) => {
      let list; try { list = await load(r); } catch (e) { return ''; }
      const hits = list.filter((s) => words.every((w) => s._s.includes(w)))
        .sort((a, b) => (b._t.startsWith(words[0]) - a._t.startsWith(words[0])) || a._t.localeCompare(b._t));
      if (!hits.length) return '';
      const more = `${r.key}/?q=${encodeURIComponent(q.trim())}`;
      return `<div class="res-room ${r.key}">
        <a class="res-head" href="${more}">${ICONS[r.key]}<span class="r-n">${r.name}</span><span class="r-c">${hits.length} <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></span></a>
        <ul class="res-list">${hits.slice(0, 5).map((s) => `<li><a href="${r.key}/?q=${encodeURIComponent(s.t)}"><span class="t">${esc(s.t)}</span><span class="a">${esc(s.a || '')}</span></a></li>`).join('')}</ul></div>`;
    }));
    if ($('#q').value !== q) return; // a newer search is running
    const html = parts.join('');
    box.innerHTML = html || `<div class="res-none"><span class="hand">nothing yet for “${esc(q.trim())}”</span>
      <button class="req-big" data-request="${esc(q.trim())}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v10"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="14" r="2.5"/></svg>Request it</button></div>`;
  }

  // ---------- QR for guests (always points at this exact address) ----------
  const here = location.origin + location.pathname.replace(/index\.html$/, '');
  function qrSvg() {
    if (typeof qrcode !== 'function') return '';
    const q = qrcode(0, 'M'); q.addData(here); q.make();
    return q.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
  }
  function paintQr() { const svg = qrSvg(); if (svg) $('#qrSmall').innerHTML = svg; }
  if (typeof qrcode === 'function') paintQr(); else window.addEventListener('load', paintQr);
  $('#qrBtn').addEventListener('click', () => {
    const svg = qrSvg();
    $('#qrLarge').innerHTML = svg || '<p>QR code unavailable. Share this address instead: ' + esc(here) + '</p>';
    $('#qrBig').hidden = false; tone(784, 0.12, 0.025);
  });
  const closeQr = () => { $('#qrBig').hidden = true; };
  $('#qrClose').addEventListener('click', closeQr);
  $('#qrBig').addEventListener('click', (e) => { if (e.target.id === 'qrBig') closeQr(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeQr(); });
})();
