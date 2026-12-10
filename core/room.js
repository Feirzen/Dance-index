/* Jam Index room engine: one shared app for the Rock, Sing and Step rooms.
   Each room page sets window.ROOM (see rooms/*.js) before loading this file. */
(function () {
  'use strict';
  const R = window.ROOM;

  // ---------- tiny helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9$]+/g, ' ').trim();
  const P = R.storePrefix;
  const store = {
    get(k, d) { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(P + k, JSON.stringify(v)); return true; } catch (e) { return false; } },
  };
  const shared = { // theme + sound are shared by every room
    get(k, d) { try { const v = localStorage.getItem('jam-' + k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem('jam-' + k, JSON.stringify(v)); } catch (e) {} },
  };
  const ICON = {
    heart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/></svg>',
    x: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
    share: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 8l5-5 5 5"/><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>',
    trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>',
    shuffle: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5"/></svg>',
  };

  // ---------- state ----------
  let GROUPS = [];           // [{key, name, order}]
  let GROUP = {};
  let SONGS = [];
  let BY_ID = {};
  const favs = new Set(store.get('favs', []));
  const blankF = () => { const f = {}; R.filters.forEach((d) => { f[d.key] = new Set(); }); return f; };
  const cloneF = (f) => { const o = {}; for (const k in f) o[k] = new Set(f[k]); return o; };
  const activeCount = (f = F) => Object.values(f).reduce((n, s) => n + s.size, 0);
  const sameF = (a, b) => Object.keys(a).every((k) => a[k].size === b[k].size && [...a[k]].every((v) => b[k].has(v)));
  let F = blankF();
  let query = '';
  let tab = 'home';
  let sortBy = store.get('sort', 'az');
  let listLimit = 60;
  let currentSong = null;
  let draftF = null;
  const ctx = { store, songs: () => SONGS, groups: () => GROUPS, rerender: () => { $('#viewHome').innerHTML = ''; render(); } };

  // ---------- sound: soft, sparing (shared on/off across rooms) ----------
  let soundOn = shared.get('sound', true);
  let actx = null;
  function tone(freq, dur = 0.09, vol = 0.035, when = 0, type = 'sine') {
    if (!soundOn) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === 'suspended') actx.resume();
      const t = actx.currentTime + when;
      const o = actx.createOscillator();
      const g = actx.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(actx.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    } catch (e) { /* no audio */ }
  }
  const base = R.soundBase || 1; // each room is tuned a little differently
  const sfx = {
    tap: () => tone(660 * base, 0.06, 0.02, 0, R.wave || 'sine'),
    open: () => { tone(520 * base, 0.1, 0.022, 0, R.wave || 'sine'); tone(780 * base, 0.12, 0.018, 0.05, R.wave || 'sine'); },
    fav: () => { tone(784 * base, 0.12, 0.03); tone(1047 * base, 0.18, 0.026, 0.08); },
    unfav: () => tone(440 * base, 0.1, 0.022),
    share: () => { tone(587 * base, 0.1, 0.025); tone(880 * base, 0.16, 0.022, 0.07); tone(1175 * base, 0.2, 0.018, 0.14); },
  };

  // ---------- art ----------
  function hueFor(key) { const i = GROUPS.findIndex((g) => g.key === key); return (R.hue + (i < 0 ? 0 : i) * 37) % 360; }
  function phStyle(s) { const h = hueFor(s.g); return `background:linear-gradient(135deg,hsl(${h} 80% 58%),hsl(${(h + 40) % 360} 70% 34%))`; }
  function initials(t) { const w = String(t).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }
  function artUrl(s) {
    if (s.art) return R.artBase + s.art;
    const a = store.get('art-' + s.id, null);
    return a && a.art ? a.art : '';
  }
  function artHTML(s, cls = '') {
    const url = artUrl(s);
    return `<div class="art ${cls}" style="${phStyle(s)}" data-art="${s.id}"><span class="ph" aria-hidden="true">${esc(initials(s.t))}</span>${url ? `<img src="${esc(url)}" alt="" loading="lazy" decoding="async" onload="this.classList.add('loaded')" onerror="this.remove()">` : ''}</div>`;
  }
  // Songs without a cover: ask Apple's free search, gently (one request every ~3 seconds).
  const artQueue = [], artAsked = new Set();
  let artTimer = null;
  function wantArt(id) {
    const s = BY_ID[id];
    if (!s || s.art || artAsked.has(id) || store.get('art-' + id, null)) return;
    artAsked.add(id); artQueue.push(id);
    if (!artTimer) artTimer = setInterval(nextArt, 3000);
  }
  function primaryArtist(a) { return String(a || '').split(/ ft\.| feat\.| featuring | & | x | and /i)[0].trim(); }
  function nextArt() {
    const id = artQueue.shift();
    if (!id) { clearInterval(artTimer); artTimer = null; return; }
    const s = BY_ID[id]; if (!s) return;
    const cb = 'jiArt' + Math.random().toString(36).slice(2);
    const sc = document.createElement('script');
    window[cb] = (res) => {
      delete window[cb]; sc.remove();
      const pa = norm(primaryArtist(s.a));
      const list = (res && res.results) || [];
      const hit = list.find((r) => norm(r.artistName).includes(pa) || pa.includes(norm(r.artistName))) || null;
      const val = hit ? { art: hit.artworkUrl100.replace('100x100bb', '400x400bb'), apple: hit.trackViewUrl } : { art: '' };
      store.set('art-' + id, val);
      if (val.art) document.querySelectorAll(`[data-art="${id}"]`).forEach((el) => {
        if (!el.querySelector('img')) el.insertAdjacentHTML('beforeend', `<img src="${esc(val.art)}" alt="" onload="this.classList.add('loaded')" onerror="this.remove()">`);
      });
    };
    sc.src = `https://itunes.apple.com/search?term=${encodeURIComponent(`${s.t} ${primaryArtist(s.a)}`)}&entity=song&limit=5&callback=${cb}`;
    sc.onerror = () => { delete window[cb]; sc.remove(); };
    document.head.appendChild(sc);
  }
  const artObserver = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => {
    ents.forEach((e) => { if (e.isIntersecting) { artObserver.unobserve(e.target); if (!e.target.querySelector('img')) wantArt(e.target.dataset.art); } });
  }, { rootMargin: '200px' }) : null;
  function watchArt(root) { if (artObserver) root.querySelectorAll('.art[data-art]').forEach((el) => { if (!el.querySelector('img')) artObserver.observe(el); }); }

  // ---------- filtering ----------
  const isFiltering = () => query.trim() !== '' || activeCount() > 0;
  function matches(s, f = F) {
    for (const d of R.filters) { const set = f[d.key]; if (set.size && !d.test(s, set, ctx)) return false; }
    return true;
  }
  function searchScore(s, words) {
    let score = 0;
    for (const w of words) {
      if (!s._s.includes(w)) return -1;
      if (s._t.startsWith(w)) score += 6; else if (s._t.includes(w)) score += 4;
      if (s._a.includes(w)) score += 3;
    }
    return score;
  }
  const SORTS = [['az', 'A to Z'], ['artist', 'Artist'], ['year', 'Newest song']].concat(R.sorts || []);
  function results() {
    const words = norm(query).split(' ').filter(Boolean);
    const out = [];
    for (const s of SONGS) {
      if (!matches(s)) continue;
      if (words.length) { const sc = searchScore(s, words); if (sc < 0) continue; s._score = sc; } else s._score = 0;
      out.push(s);
    }
    const byTitle = (a, b) => a._t.localeCompare(b._t);
    const custom = (R.sorts || []).find((x) => x[0] === sortBy);
    if (words.length && sortBy === 'az') out.sort((a, b) => b._score - a._score || byTitle(a, b));
    else if (sortBy === 'az') out.sort(byTitle);
    else if (sortBy === 'artist') out.sort((a, b) => a._a.localeCompare(b._a) || byTitle(a, b));
    else if (sortBy === 'year') out.sort((a, b) => (b.y || 0) - (a.y || 0) || byTitle(a, b));
    else if (custom) out.sort((a, b) => custom[2](a, b) || byTitle(a, b));
    return out;
  }

  // ---------- rendering ----------
  function heartBtn(s, cls) {
    const on = favs.has(s.id);
    return `<button class="${cls}${on ? ' on' : ''}" data-fav="${s.id}" aria-label="${on ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${on}">${ICON.heart}</button>`;
  }
  const groupName = (s) => (GROUP[s.g] ? GROUP[s.g].name : s.g || '');
  function tileHTML(s, { showGroup = true } = {}) {
    return `<div class="tile" data-song="${s.id}" role="button" tabindex="0" aria-label="${esc(s.t)} by ${esc(s.a)}">
      <div style="position:relative">${artHTML(s)}${heartBtn(s, 'heart')}</div>
      <div class="t-title">${esc(s.t)}</div>
      <div class="t-sub">${esc(showGroup ? groupName(s) : s.a)}</div>
      ${R.tileExtra ? R.tileExtra(s, esc) : ''}
    </div>`;
  }
  function rowHTML(s, num) {
    return `<div class="row" data-song="${s.id}" role="button" tabindex="0">
      ${num ? `<span class="num">${num}</span>` : ''}
      ${artHTML(s)}
      <div class="r-main"><div class="r-title">${esc(s.t)}</div><div class="r-sub">${esc(R.rowSub(s))}</div>${R.groupWord ? `<div class="r-game">${esc(R.foundLabel)} ${esc(groupName(s))}</div>` : ''}</div>
      ${R.rowExtra ? R.rowExtra(s, esc) : ''}
      ${heartBtn(s, 'row-heart')}
    </div>`;
  }

  function renderHome() {
    const el = $('#viewHome');
    let html = `<p class="intro">${esc(R.intro(SONGS.length, GROUPS.length))}</p>`;
    for (const shelf of (R.topShelves ? R.topShelves(SONGS, ctx) : [])) {
      if (!shelf.songs.length) continue;
      html += `<div class="shelf"><div class="shelf-head"><h2>${esc(shelf.title)}</h2>${shelf.goto ? `<button class="see-all" data-goto="${shelf.goto}">See all</button>` : ''}</div>
        <div class="track">${shelf.songs.slice(0, 20).map((s) => tileHTML(s)).join('')}</div></div>`;
    }
    for (const g of GROUPS) {
      const list = SONGS.filter((s) => s.g === g.key);
      if (!list.length) continue;
      html += `<div class="shelf"><div class="shelf-head"><h2>${esc(g.name)}<small>${list.length}</small></h2><button class="see-all" data-group="${esc(g.key)}">See all</button></div>
        <div class="track">${list.slice(0, 40).map((s) => tileHTML(s, { showGroup: false })).join('')}</div></div>`;
    }
    if (!SONGS.length) html += `<div class="empty">${ICON.search}<h3>No songs here yet</h3><p>${esc(R.emptyLibrary)}</p></div>`;
    el.innerHTML = html;
    watchArt(el);
  }

  function filterChipsHTML() {
    const chips = [];
    R.filters.forEach((d) => F[d.key].forEach((k) => chips.push([d.key, k, d.chipLabel ? d.chipLabel(k, ctx) : (d.label1 ? d.label1(k) : k)])));
    if (!chips.length) return '';
    return `<div class="active-filters">${chips.map(([grp, k, label]) => `<button class="chip on" data-unfilter="${grp}" data-k="${esc(k)}" aria-label="Remove filter ${esc(label)}">${esc(label)} ${ICON.x}</button>`).join('')}</div>`;
  }
  function renderResults(keepLimit) {
    if (!keepLimit) listLimit = 60;
    const el = $('#viewResults');
    const list = results();
    const title = query.trim() ? `Results for “${esc(query.trim())}”` : 'Filtered songs';
    let html = `<div class="list-head"><div><h2>${title}</h2><div class="count">${list.length.toLocaleString()} song${list.length === 1 ? '' : 's'}</div></div>
      <select class="sort" id="sortSel" aria-label="Sort">${SORTS.map(([k, l]) => `<option value="${k}"${sortBy === k ? ' selected' : ''}>${k === 'az' && query.trim() ? 'Best match' : l}</option>`).join('')}</select></div>` + filterChipsHTML();
    if (!list.length) html += `<div class="empty">${ICON.search}<h3>No songs match</h3><p>Try fewer filters or a different spelling.</p><button class="btn ghost small" id="resetAll">Clear search and filters</button></div>`;
    else {
      html += `<div class="rows">${list.slice(0, listLimit).map((s) => rowHTML(s)).join('')}</div>`;
      if (list.length > listLimit) html += `<button class="btn ghost small more" id="moreBtn">Show more (${(list.length - listLimit).toLocaleString()} left)</button>`;
    }
    el.innerHTML = html;
    watchArt(el);
  }
  function renderSpecial() {
    const el = $('#viewSpecial');
    const sp = R.special;
    const list = sp.list(SONGS, ctx);
    el.innerHTML = `<div class="list-head"><div><h2>${esc(sp.title)}</h2><div class="count">${esc(sp.blurb(list.length))}</div></div>
      ${list.length ? `<button class="btn ghost small" id="randomBtn">${ICON.shuffle} Surprise me</button>` : ''}</div>
      ${sp.controls ? sp.controls(ctx, esc) : ''}
      ${list.length ? `<div class="rows">${list.slice(0, 300).map((s, i) => rowHTML(s, sp.numbered ? i + 1 : 0)).join('')}</div>` : `<div class="empty">${ICON.search}<h3>Nothing here yet</h3><p>${esc(sp.emptyText)}</p></div>`}`;
    watchArt(el);
  }
  function renderFavs() {
    const el = $('#viewFavs');
    const list = [...favs].map((id) => BY_ID[id]).filter(Boolean);
    if (!list.length) {
      el.innerHTML = `<div class="empty">${ICON.heart}<h3>No favorites yet</h3><p>Tap the heart on any song to save it here. Your list stays on this device.</p></div>`;
      return;
    }
    el.innerHTML = `<div class="list-head"><div><h2>Favorites</h2><div class="count">${list.length} song${list.length === 1 ? '' : 's'} saved on this device</div></div></div>
      <div class="fav-actions"><button class="btn primary small" id="shareBtn">${ICON.share} Share list</button><button class="btn ghost small" id="clearFavs">${ICON.trash} Clear</button></div>
      <div class="rows">${list.map((s, i) => rowHTML(s, i + 1)).join('')}</div>`;
    watchArt(el);
  }
  function presetActive(p) { const f = blankF(); p.apply(f, ctx); return activeCount() > 0 && sameF(f, F); }
  function renderPresets() {
    $('#presetRow').innerHTML = R.presets.map((p) => `<button class="chip${presetActive(p) ? ' on' : ''}" data-preset="${p.key}">${esc(p.label)}</button>`).join('');
  }
  function updateBadges() {
    const n = activeCount();
    const b = $('#filterCount'); b.hidden = !n; b.textContent = n;
    const fc = $('#favCount'); fc.hidden = !favs.size; fc.textContent = favs.size;
    $('#clearQ').hidden = !query;
  }
  function render() {
    updateBadges();
    renderPresets();
    const filtering = isFiltering();
    $('#viewHome').hidden = !(tab === 'home' && !filtering);
    $('#viewResults').hidden = !(tab === 'home' && filtering);
    $('#viewSpecial').hidden = tab !== 'special';
    $('#viewFavs').hidden = tab !== 'favs';
    $('#presetRow').hidden = tab !== 'home';
    $('#searchWrap').hidden = tab !== 'home';
    if (tab === 'home') { if (filtering) renderResults(); else if (!$('#viewHome').innerHTML) renderHome(); }
    if (tab === 'special') renderSpecial();
    if (tab === 'favs') renderFavs();
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
  }
  function goTab(t) {
    if (tab === t) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    tab = t; sfx.tap(); render(); window.scrollTo({ top: 0 });
  }
  ctx.goTab = goTab;

  // ---------- favorites ----------
  function toggleFav(id, btn) {
    if (favs.has(id)) { favs.delete(id); sfx.unfav(); } else { favs.add(id); sfx.fav(); }
    if (!store.set('favs', [...favs])) toast("Couldn't save favorites on this device (private browsing?)");
    const on = favs.has(id);
    document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => { b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.setAttribute('aria-label', on ? 'Remove from favorites' : 'Add to favorites'); });
    if (btn) { btn.classList.remove('bump'); void btn.offsetWidth; btn.classList.add('bump'); }
    if (currentSong && currentSong.id === id) paintSheetFav();
    updateBadges();
    if (tab === 'favs' && !on) renderFavs();
  }

  // ---------- song sheet ----------
  const sheet = $('#songSheet');
  const scrim = $('#scrim');
  let openSheetEl = null;
  function showSheet(el) {
    if (openSheetEl && openSheetEl !== el) hideSheet(openSheetEl, true);
    openSheetEl = el;
    scrim.hidden = false; el.hidden = false;
    requestAnimationFrame(() => { scrim.classList.add('show'); el.classList.add('show'); });
    document.body.style.overflow = 'hidden';
  }
  function hideSheet(el = openSheetEl, instant) {
    if (!el) return;
    el.classList.remove('show'); scrim.classList.remove('show');
    const done = () => { el.hidden = true; if (!openSheetEl || openSheetEl === el) { scrim.hidden = true; openSheetEl = null; document.body.style.overflow = ''; } };
    if (instant) done(); else setTimeout(done, 360);
    if (el === sheet) currentSong = null;
  }
  function openSong(id) {
    const s = BY_ID[id]; if (!s) return;
    currentSong = s;
    sfx.open();
    $('#sArt').outerHTML = artHTML(s, 's-art').replace('class="art s-art"', 'class="art s-art" id="sArt"');
    $('#sTitle').textContent = s.t;
    $('#sArtist').textContent = s.a || 'Unknown artist';
    $('#sFoundLabel').textContent = R.foundLabel;
    $('#sGame').textContent = groupName(s);
    const note = R.note ? R.note(s) : '';
    $('#sNote').textContent = note; $('#sNote').hidden = !note;
    $('#sStats').innerHTML = R.stats(s).filter(([, v]) => v != null && v !== '').map(([k, v]) => `<div class="stat"><div class="k">${esc(k)}</div><div class="v">${v && String(v).startsWith('<') ? v : esc(v || 'Unknown')}</div></div>`).join('');
    paintSheetFav(); paintPlay();
    $('#playApps').hidden = true;
    watchArt(sheet);
    showSheet(sheet);
  }
  function paintSheetFav() {
    const on = currentSong && favs.has(currentSong.id);
    const b = $('#sFav');
    b.innerHTML = `${ICON.heart}<span>${on ? 'In favorites' : 'Add to favorites'}</span>`;
    b.classList.toggle('is-fav', !!on);
    b.dataset.fav = currentSong ? currentSong.id : '';
  }
  const APPS = { spotify: 'Spotify', apple: 'Apple Music', youtube: 'YouTube Music' };
  function appLinks(s) {
    const q = encodeURIComponent(`${s.t} ${primaryArtist(s.a)}`);
    const a = store.get('art-' + s.id, null);
    return { spotify: `https://open.spotify.com/search/${q}`, apple: (a && a.apple) || `https://music.apple.com/us/search?term=${q}`, youtube: `https://music.youtube.com/search?q=${q}` };
  }
  function paintPlay() {
    const s = currentSong; if (!s) return;
    const links = appLinks(s);
    $('#pSpotify').href = links.spotify; $('#pApple').href = links.apple; $('#pYouTube').href = links.youtube;
    const pref = shared.get('app', null);
    $('#sPlayLabel').textContent = pref ? `Play on ${APPS[pref]}` : 'Listen';
  }
  $('#sPlay').addEventListener('click', () => {
    const pref = shared.get('app', null);
    if (pref && currentSong) { sfx.tap(); window.open(appLinks(currentSong)[pref], '_blank', 'noopener'); return; }
    const box = $('#playApps'); box.hidden = !box.hidden; sfx.tap();
    if (!box.hidden) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  [['#pSpotify', 'spotify'], ['#pApple', 'apple'], ['#pYouTube', 'youtube']].forEach(([sel, key]) => {
    $(sel).addEventListener('click', () => { if ($('#pRemember').checked) { shared.set('app', key); paintPlay(); toast(`Saved. “Play” will open ${APPS[key]}. Long-press Play to change.`); } });
  });
  let lpTimer = null;
  const showChooser = () => { shared.set('app', null); paintPlay(); $('#playApps').hidden = false; sfx.tap(); };
  $('#sPlay').addEventListener('pointerdown', () => { lpTimer = setTimeout(() => { lpTimer = 'fired'; showChooser(); }, 600); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => $('#sPlay').addEventListener(ev, () => { if (lpTimer !== 'fired') clearTimeout(lpTimer); setTimeout(() => { lpTimer = null; }, 0); }));
  $('#sPlay').addEventListener('click', (e) => { if (lpTimer === 'fired') e.stopImmediatePropagation(); }, true);
  $('#sPlay').addEventListener('contextmenu', (e) => { e.preventDefault(); showChooser(); });
  $('#sArtist').addEventListener('click', () => { if (!currentSong) return; const a = primaryArtist(currentSong.a); hideSheet(); setQuery(a); });
  $('#sGame').addEventListener('click', () => { if (!currentSong) return; const g = currentSong.g; hideSheet(); F = blankF(); if (F.group) F.group.add(g); setQuery(''); });

  // ---------- filter sheet ----------
  const fSheet = $('#filterSheet');
  function openFilters() { draftF = cloneF(F); paintFilters(); sfx.open(); showSheet(fSheet); }
  function paintFilters() {
    const f = draftF;
    const ch = (grp, k, label, on) => `<button class="chip${on ? ' on' : ''}" data-fgrp="${grp}" data-k="${esc(k)}" aria-pressed="${on}">${esc(label)}</button>`;
    const sec = (title, inner, cls = '') => `<div class="f-sec ${cls}"><h3>${esc(title)}</h3><div class="wrap">${inner}</div></div>`;
    const presetHTML = R.presets.map((p) => { const t = blankF(); p.apply(t, ctx); return `<button class="chip${activeCount(f) && sameF(t, f) ? ' on' : ''}" data-fpreset="${p.key}">${esc(p.label)}</button>`; }).join('');
    let html = sec('Suggested', presetHTML);
    for (const d of R.filters) {
      const opts = d.options(SONGS, ctx);
      if (!opts.length || (d.key === 'group' && opts.length < 2)) continue;
      html += sec(d.title, opts.map(([k, label]) => ch(d.key, k, label, f[d.key].has(k))).join(''), d.key === 'group' ? 'games' : '');
    }
    $('#fBody').innerHTML = html;
    const n = SONGS.filter((s) => matches(s, f)).length;
    $('#fApply').textContent = `Show ${n.toLocaleString()} song${n === 1 ? '' : 's'}`;
  }
  $('#fBody').addEventListener('click', (e) => {
    const p = e.target.closest('[data-fpreset]');
    if (p) { const pr = R.presets.find((x) => x.key === p.dataset.fpreset); const t = blankF(); pr.apply(t, ctx); draftF = sameF(t, draftF) ? blankF() : t; sfx.tap(); paintFilters(); return; }
    const c = e.target.closest('[data-fgrp]'); if (!c) return;
    const set = draftF[c.dataset.fgrp], k = c.dataset.k;
    if (set.has(k)) set.delete(k); else set.add(k);
    sfx.tap();
    const w = $('.f-sec.games .wrap'); const scroll = w ? w.scrollTop : 0;
    paintFilters();
    if ($('.f-sec.games .wrap')) $('.f-sec.games .wrap').scrollTop = scroll;
  });
  $('#fReset').addEventListener('click', () => { draftF = blankF(); sfx.tap(); paintFilters(); });
  $('#fApply').addEventListener('click', () => { F = draftF; hideSheet(fSheet); tab = 'home'; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  $('#filterBtn').addEventListener('click', openFilters);
  scrim.addEventListener('click', () => hideSheet());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openSheetEl) hideSheet(); });
  [sheet, fSheet].forEach((el) => {
    let y0 = null, dy = 0;
    el.addEventListener('touchstart', (e) => { if (el.scrollTop > 0) { y0 = null; return; } y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
    el.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy > 0) { el.style.transition = 'none'; el.style.transform = `translate(-50%, ${dy}px)`; } }, { passive: true });
    el.addEventListener('touchend', () => { if (y0 == null) return; el.style.transition = ''; el.style.transform = ''; if (dy > 90) hideSheet(el); y0 = null; });
  });

  // ---------- search ----------
  let qTimer = null;
  function setQuery(v) { query = v; $('#q').value = v; tab = 'home'; render(); window.scrollTo({ top: 0 }); }
  $('#q').addEventListener('input', (e) => { clearTimeout(qTimer); qTimer = setTimeout(() => { query = e.target.value; tab = 'home'; render(); }, 120); });
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('#clearQ').addEventListener('click', () => { setQuery(''); $('#q').focus(); });

  // ---------- global clicks ----------
  document.addEventListener('click', (e) => {
    const fb = e.target.closest('[data-fav]');
    if (fb && fb.dataset.fav) { e.stopPropagation(); toggleFav(fb.dataset.fav, fb.classList.contains('btn') ? null : fb); return; }
    const pr = e.target.closest('[data-preset]');
    if (pr) {
      const p = R.presets.find((x) => x.key === pr.dataset.preset);
      const t = blankF(); p.apply(t, ctx);
      F = sameF(t, F) && activeCount() ? blankF() : t;
      sfx.tap(); tab = 'home'; render(); window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const uf = e.target.closest('[data-unfilter]');
    if (uf) { F[uf.dataset.unfilter].delete(uf.dataset.k); sfx.tap(); render(); return; }
    const ga = e.target.closest('[data-group]');
    if (ga) { F = blankF(); F.group.add(ga.dataset.group); sfx.tap(); setQuery(''); return; }
    const gt = e.target.closest('[data-goto]');
    if (gt) { goTab(gt.dataset.goto); return; }
    const act = e.target.closest('[data-act]');
    if (act && R.special.onAction) { R.special.onAction(act.dataset.act, act, ctx); sfx.tap(); renderSpecial(); return; }
    const so = e.target.closest('[data-song]');
    if (so) { openSong(so.dataset.song); return; }
    const t = e.target.closest('.tab');
    if (t) { goTab(t.dataset.tab); return; }
    if (e.target.closest('#moreBtn')) { listLimit += 120; renderResults(true); return; }
    if (e.target.closest('#resetAll')) { F = blankF(); setQuery(''); return; }
    if (e.target.closest('#randomBtn')) { const pool = R.special.list(SONGS, ctx); const s = pool[Math.floor(Math.random() * pool.length)]; if (s) openSong(s.id); return; }
    if (e.target.closest('#shareBtn')) { shareFavs(); return; }
    if (e.target.closest('#clearFavs')) { if (confirmClear()) { favs.clear(); store.set('favs', []); sfx.unfav(); render(); document.querySelectorAll('[data-fav]').forEach((b) => { b.classList.remove('on'); b.setAttribute('aria-pressed', false); }); } return; }
  });
  document.addEventListener('keydown', (e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-song]')) { e.preventDefault(); openSong(e.target.dataset.song); } });
  document.addEventListener('change', (e) => {
    if (e.target.id === 'sortSel') { sortBy = e.target.value; store.set('sort', sortBy); renderResults(); }
    else if (e.target.dataset.act && R.special.onAction) { R.special.onAction(e.target.dataset.act, e.target, ctx); renderSpecial(); }
  });
  let clearArmed = 0;
  function confirmClear() { if (Date.now() - clearArmed < 3000) { clearArmed = 0; return true; } clearArmed = Date.now(); toast('Tap Clear again to remove all favorites'); return false; }

  // ---------- share ----------
  function shareText(list) {
    const lines = [R.shareTitle, ''];
    list.forEach((s, i) => { lines.push(`${i + 1}. ${s.t}${s.a ? ' by ' + s.a : ''}`); const d = R.shareDetail(s); if (d) lines.push('   ' + d); });
    lines.push('', 'Browse every song: ' + location.origin + location.pathname);
    return lines.join('\n');
  }
  function roundRect(c, x, y, w, h, r) { c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
  function fit(c, text, max) { if (c.measureText(text).width <= max) return text; let t = text; while (t.length > 1 && c.measureText(t + '…').width > max) t = t.slice(0, -1); return t + '…'; }
  async function shareImage(list) {
    try { await document.fonts.ready; } catch (e) {}
    const W = 1080, rowH = 132, top = 250, H = top + list.length * rowH + 140;
    const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const c = cv.getContext('2d');
    const cs = getComputedStyle(document.documentElement);
    const col = (v, d) => (cs.getPropertyValue(v).trim() || d);
    c.fillStyle = col('--share-bg', '#140C24'); c.fillRect(0, 0, W, H);
    const g = c.createRadialGradient(140, 60, 0, 140, 60, 520); g.addColorStop(0, col('--share-glow', 'rgba(255,120,60,.4)')); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H);
    const ink = col('--share-ink', '#FFFFFF'), dim = col('--share-dim', '#C7BBD9'), acc = col('--share-accent', '#FF9A66');
    const disp = col('--share-font', '"Baloo 2", sans-serif');
    c.fillStyle = ink; c.font = `800 80px ${disp}`; c.fillText(fit(c, R.shareTitle, 940), 70, 150);
    c.fillStyle = dim; c.font = '500 34px Inter, sans-serif'; c.fillText(`${list.length} song${list.length === 1 ? '' : 's'} · Jam Index · ${R.name}`, 72, 205);
    list.forEach((s, i) => {
      const y = top + i * rowH;
      c.fillStyle = 'rgba(127,127,127,.12)'; roundRect(c, 50, y, W - 100, rowH - 18, 28); c.fill();
      const h = hueFor(s.g); const sw = c.createLinearGradient(80, y + 17, 160, y + 97); sw.addColorStop(0, `hsl(${h} 80% 58%)`); sw.addColorStop(1, `hsl(${(h + 40) % 360} 70% 34%)`);
      c.fillStyle = sw; roundRect(c, 76, y + 17, 80, 80, 18); c.fill();
      c.fillStyle = '#FFFFFF'; c.font = `800 40px ${disp}`; c.textAlign = 'center'; c.fillText(String(i + 1), 116, y + 72); c.textAlign = 'left';
      c.fillStyle = ink; c.font = '700 38px Inter, sans-serif'; c.fillText(fit(c, s.t, 820), 186, y + 50);
      c.fillStyle = dim; c.font = '500 28px Inter, sans-serif'; const art = fit(c, s.a || '', 400); c.fillText(art, 186, y + 92);
      const aw = c.measureText(art + '   ').width;
      c.fillStyle = acc; c.font = '700 28px Inter, sans-serif'; c.fillText(fit(c, R.shareDetail(s), 800 - aw), 186 + aw, y + 92);
    });
    c.fillStyle = dim; c.font = '500 28px Inter, sans-serif'; c.fillText((location.host + location.pathname).replace(/\/$/, ''), 72, H - 60);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }
  async function shareFavs() {
    const list = [...favs].map((id) => BY_ID[id]).filter(Boolean); if (!list.length) return;
    const btn = $('#shareBtn'); btn.disabled = true; btn.classList.add('busy');
    sfx.share();
    try {
      const text = shareText(list);
      let blob = null; try { blob = await shareImage(list); } catch (e) {}
      const file = blob ? new File([blob], `my-${R.key}-picks.png`, { type: 'image/png' }) : null;
      try {
        if (file && navigator.canShare && navigator.canShare({ files: [file], text })) { await navigator.share({ files: [file], text, title: R.shareTitle }); return; }
        if (navigator.share) { await navigator.share({ text, title: R.shareTitle }); return; }
      } catch (e) { if (e && e.name === 'AbortError') return; }
      let copied = false; try { await navigator.clipboard.writeText(text); copied = true; } catch (e) {}
      if (blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `my-${R.key}-picks.png`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
      toast(copied ? 'List copied, and the picture downloaded' : 'Picture downloaded (copying text was blocked)');
    } finally { btn.disabled = false; btn.classList.remove('busy'); }
  }

  // ---------- misc UI ----------
  let toastT = null;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
  ctx.toast = toast;
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; shared.set('theme', next); sfx.tap();
  });
  function paintSound() { const b = $('#soundBtn'); b.setAttribute('aria-pressed', soundOn); b.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off'); }
  $('#soundBtn').addEventListener('click', () => { soundOn = !soundOn; shared.set('sound', soundOn); paintSound(); if (soundOn) sfx.tap(); });
  paintSound();
  const sw = $('#searchWrap');
  new IntersectionObserver(([e]) => sw.classList.toggle('stuck', e.intersectionRatio < 1), { threshold: [1], rootMargin: '-1px 0px 0px 0px' }).observe(sw);

  // ---------- boot ----------
  async function boot() {
    let data;
    try {
      const r = await fetch(R.dataUrl, { cache: 'no-cache' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      data = await r.json();
    } catch (e) {
      $('#viewHome').innerHTML = `<div class="empty"><h3>Couldn't load the songs</h3><p>Check your connection, then try again.</p><button class="btn primary small" id="retryLoad">Try again</button></div>`;
      $('#retryLoad').addEventListener('click', (ev) => { ev.target.disabled = true; ev.target.textContent = 'Loading…'; boot(); });
      return;
    }
    SONGS = data.songs.map(R.normalize);
    GROUPS = R.groupsOf(SONGS).map((g, i) => ({ ...g, order: i }));
    GROUPS.forEach((g) => { GROUP[g.key] = g; });
    SONGS.forEach((s) => {
      s._t = norm(s.t); s._a = norm(s.a);
      s._s = [s._t, s._a, norm(groupName(s)), norm(R.searchExtra ? R.searchExtra(s) : ''), String(s.y || '')].join(' ');
      BY_ID[s.id] = s;
    });
    for (const id of [...favs]) if (!BY_ID[id]) favs.delete(id);
    const n = $('#roomCount'); if (n) n.textContent = SONGS.length.toLocaleString();
    const q0 = new URLSearchParams(location.search).get('q');
    if (q0) { query = q0; $('#q').value = q0; }
    render();
  }
  boot();
})();
