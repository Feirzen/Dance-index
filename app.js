/* Dance Index: every Just Dance song, searchable, with the game it's in. */
(function () {
  'use strict';

  // ---------- tiny helpers ----------
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const norm = (s) => String(s ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9$]+/g, ' ').trim();
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode etc. */ } },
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
  let GAMES = [];            // [{key, name, year}]
  let GAME = {};             // key -> game
  let SONGS = [];            // [{id,t,a,g,y,p,d,ge,n,fav, _s}]
  let BY_ID = {};
  let ART = {};              // id -> {art, apple}
  const favs = new Set(store.get('di-favs', []));
  const F = { games: new Set(), genres: new Set(), players: new Set(), diff: new Set(), decades: new Set(), fanFav: false };
  let query = '';
  let tab = 'home';
  let sortBy = store.get('di-sort', 'az');
  let listLimit = 60;
  let currentSong = null;
  let draftF = null;

  const DECADES = [
    { key: 'old', label: 'Before 1970', test: (y) => y < 1970 },
    { key: '70', label: '70s', test: (y) => y >= 1970 && y < 1980 },
    { key: '80', label: '80s', test: (y) => y >= 1980 && y < 1990 },
    { key: '90', label: '90s', test: (y) => y >= 1990 && y < 2000 },
    { key: '00', label: '2000s', test: (y) => y >= 2000 && y < 2010 },
    { key: '10', label: '2010s', test: (y) => y >= 2010 && y < 2020 },
    { key: '20', label: '2020s', test: (y) => y >= 2020 },
  ];
  const PLAYERS = ['Solo', 'Duet', 'Trio', 'Dance Crew'];
  const DIFFS = ['Easy', 'Medium', 'Hard', 'Extreme'];

  // Suggested one-tap filters
  const PRESETS = [
    { key: 'fav', label: 'Fan favorites', apply: (f) => { f.fanFav = true; } },
    { key: 'party', label: 'Party anthems', apply: (f) => { f.fanFav = true; f.genres = new Set(['Pop', 'Hip-Hop', 'Electronic']); } },
    { key: 'kpop', label: 'K-Pop', apply: (f) => { f.genres = new Set(['K-Pop']); } },
    { key: 'latin', label: 'Latin', apply: (f) => { f.genres = new Set(['Latin']); } },
    { key: 'easy', label: 'Easy to learn', apply: (f) => { f.diff = new Set(['Easy']); } },
    { key: 'group', label: 'Duets & crews', apply: (f) => { f.players = new Set(['Duet', 'Trio', 'Dance Crew']); } },
    { key: 'throw', label: 'Throwbacks', apply: (f) => { f.decades = new Set(['old', '70', '80', '90']); } },
    { key: 'disco', label: 'Disco & funk', apply: (f) => { f.genres = new Set(['Disco & Funk']); } },
    { key: 'new', label: 'Newest games', apply: (f) => { f.games = new Set(GAMES.slice().sort((a, b) => b.year - a.year).slice(0, 4).map((g) => g.key)); } },
  ];

  // ---------- sound: soft, sparing ----------
  let soundOn = store.get('di-sound', true);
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
  const sfx = {
    tap: () => tone(660, 0.06, 0.02),
    open: () => { tone(520, 0.1, 0.022); tone(780, 0.12, 0.018, 0.05); },
    fav: () => { tone(784, 0.12, 0.03); tone(1047, 0.18, 0.026, 0.08); },
    unfav: () => tone(440, 0.1, 0.022),
    share: () => { tone(587, 0.1, 0.025); tone(880, 0.16, 0.022, 0.07); tone(1175, 0.2, 0.018, 0.14); },
  };

  // ---------- art ----------
  const HUES = [330, 195, 270, 45, 160, 10, 220, 300, 120, 25, 250, 180];
  function gameHue(key) { const i = GAMES.findIndex((g) => g.key === key); return HUES[(i < 0 ? 0 : i) % HUES.length]; }
  function phStyle(s) {
    const h = gameHue(s.g);
    return `background:linear-gradient(135deg,hsl(${h} 90% 62%),hsl(${(h + 40) % 360} 75% 38%))`;
  }
  function initials(t) { const w = String(t).replace(/[^\p{L}\p{N} ]/gu, '').trim().split(/\s+/); return ((w[0] || '?')[0] + (w[1] ? w[1][0] : '')).toUpperCase(); }
  function artHTML(s, cls = '') {
    const url = artUrl(s);
    return `<div class="art ${cls}" style="${phStyle(s)}" data-art="${s.id}"><span class="ph" aria-hidden="true">${esc(initials(s.t))}</span>${url ? `<img src="${esc(url)}" alt="" loading="lazy" decoding="async" onload="this.classList.add('loaded')" onerror="this.remove()">` : ''}</div>`;
  }
  function artUrl(s) {
    const a = ART[s.id] || store.get('di-art-' + s.id, null);
    return a && a.art ? a.art : '';
  }
  // Fallback: look up missing art on Apple's free search, gently (one request every ~3 seconds).
  const artQueue = [];
  const artAsked = new Set();
  let artTimer = null;
  function wantArt(id) {
    if (ART[id] || artAsked.has(id) || store.get('di-art-' + id, null)) return;
    artAsked.add(id); artQueue.push(id);
    if (!artTimer) artTimer = setInterval(nextArt, 3000);
  }
  function nextArt() {
    const id = artQueue.shift();
    if (!id) { clearInterval(artTimer); artTimer = null; return; }
    const s = BY_ID[id]; if (!s) return;
    const cb = 'diArt' + Math.random().toString(36).slice(2);
    const sc = document.createElement('script');
    const term = encodeURIComponent(`${s.t} ${primaryArtist(s.a)}`);
    window[cb] = (res) => {
      delete window[cb]; sc.remove();
      const hit = pickHit(s, res && res.results);
      const val = hit ? { art: hit.artworkUrl100.replace('100x100bb', '400x400bb'), apple: hit.trackViewUrl } : { art: '' };
      store.set('di-art-' + id, val);
      if (val.art) document.querySelectorAll(`[data-art="${id}"]`).forEach((el) => {
        if (el.querySelector('img')) return;
        el.insertAdjacentHTML('beforeend', `<img src="${esc(val.art)}" alt="" onload="this.classList.add('loaded')" onerror="this.remove()">`);
      });
    };
    sc.src = `https://itunes.apple.com/search?term=${term}&entity=song&limit=5&callback=${cb}`;
    sc.onerror = () => { delete window[cb]; sc.remove(); };
    document.head.appendChild(sc);
  }
  function primaryArtist(a) { return String(a).split(/ ft\.| feat\.| featuring | & | x | and /i)[0].trim(); }
  function pickHit(s, results) {
    if (!results || !results.length) return null;
    const pa = norm(primaryArtist(s.a)); const nt = norm(s.t).split(' ')[0];
    return results.find((r) => norm(r.artistName).includes(pa) || pa.includes(norm(r.artistName))) ||
      results.find((r) => norm(r.trackName).startsWith(nt)) || null;
  }
  const artObserver = 'IntersectionObserver' in window ? new IntersectionObserver((ents) => {
    ents.forEach((e) => { if (e.isIntersecting) { artObserver.unobserve(e.target); const id = e.target.dataset.art; if (!e.target.querySelector('img')) wantArt(id); } });
  }, { rootMargin: '200px' }) : null;
  function watchArt(root) { if (!artObserver) return; root.querySelectorAll('.art[data-art]').forEach((el) => { if (!el.querySelector('img')) artObserver.observe(el); }); }

  // ---------- filtering ----------
  function activeCount(f = F) { return f.games.size + f.genres.size + f.players.size + f.diff.size + f.decades.size + (f.fanFav ? 1 : 0); }
  function isFiltering() { return query.trim() !== '' || activeCount() > 0; }
  function matches(s, f = F) {
    if (f.fanFav && !s.fav) return false;
    if (f.games.size && !f.games.has(s.g)) return false;
    if (f.genres.size && !f.genres.has(s.ge)) return false;
    if (f.players.size && !f.players.has(s.p)) return false;
    if (f.diff.size && !f.diff.has(s.d)) return false;
    if (f.decades.size) { if (!s.y) return false; let ok = false; for (const d of DECADES) if (f.decades.has(d.key) && d.test(s.y)) ok = true; if (!ok) return false; }
    return true;
  }
  function searchScore(s, words) {
    let score = 0;
    for (const w of words) {
      if (!s._s.includes(w)) return -1;
      if (s._t.startsWith(w)) score += 6; else if (s._t.includes(w)) score += 4;
      if (s._a.includes(w)) score += 3;
    }
    return score + (s.fav ? 1 : 0);
  }
  function results() {
    const words = norm(query).split(' ').filter(Boolean);
    let out = [];
    for (const s of SONGS) {
      if (!matches(s)) continue;
      if (words.length) { const sc = searchScore(s, words); if (sc < 0) continue; s._score = sc; } else s._score = 0;
      out.push(s);
    }
    const byTitle = (a, b) => a._t.localeCompare(b._t);
    if (words.length && sortBy === 'az') out.sort((a, b) => b._score - a._score || byTitle(a, b));
    else if (sortBy === 'az') out.sort(byTitle);
    else if (sortBy === 'game') out.sort((a, b) => (GAME[b.g].year - GAME[a.g].year) || byTitle(a, b));
    else if (sortBy === 'year') out.sort((a, b) => (b.y || 0) - (a.y || 0) || byTitle(a, b));
    else if (sortBy === 'pop') out.sort((a, b) => (a.fav || 999) - (b.fav || 999) || byTitle(a, b));
    return out;
  }

  // ---------- rendering ----------
  function heartBtn(s, cls) {
    const on = favs.has(s.id);
    return `<button class="${cls}${on ? ' on' : ''}" data-fav="${s.id}" aria-label="${on ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${on}">${ICON.heart}</button>`;
  }
  function tileHTML(s, { showGame = true, rank = 0 } = {}) {
    return `<div class="tile" data-song="${s.id}" role="button" tabindex="0" aria-label="${esc(s.t)} by ${esc(s.a)}, found in ${esc(GAME[s.g].name)}">
      <div style="position:relative">${artHTML(s)}${heartBtn(s, 'heart')}${rank ? `<span class="rank">${rank}</span>` : ''}</div>
      <div class="t-title">${esc(s.t)}</div>
      ${showGame ? `<div class="t-game">${esc(GAME[s.g].name)}</div>` : `<div class="t-sub">${esc(s.a)}</div>`}
    </div>`;
  }
  function rowHTML(s, num) {
    const sub = [s.a, s.ge, s.y].filter(Boolean).join(' · ');
    return `<div class="row" data-song="${s.id}" role="button" tabindex="0">
      ${num ? `<span class="num">${num}</span>` : ''}
      ${artHTML(s)}
      <div class="r-main"><div class="r-title">${esc(s.t)}</div><div class="r-sub">${esc(sub)}</div><div class="r-game">Found in ${esc(GAME[s.g].name)}</div></div>
      ${heartBtn(s, 'row-heart')}
    </div>`;
  }

  function renderHome() {
    const el = $('#viewHome');
    const popular = SONGS.filter((s) => s.fav).sort((a, b) => a.fav - b.fav).slice(0, 20);
    let html = `<p class="intro">${SONGS.length.toLocaleString()} songs across ${GAMES.length} games. Tap a song to see where to find it.</p>`;
    if (popular.length) {
      html += `<div class="shelf"><div class="shelf-head"><h2>Fan favorites</h2><button class="see-all" data-goto="popular">See all</button></div>
        <div class="track">${popular.map((s, i) => tileHTML(s, { rank: i + 1 })).join('')}</div></div>`;
    }
    const games = GAMES.slice().sort((a, b) => b.year - a.year || a.order - b.order);
    for (const g of games) {
      const list = SONGS.filter((s) => s.g === g.key).sort((a, b) => (a.fav || 999) - (b.fav || 999) || a._t.localeCompare(b._t));
      if (!list.length) continue;
      html += `<div class="shelf"><div class="shelf-head"><h2>${esc(g.name)}<small>${list.length}</small></h2><button class="see-all" data-game="${g.key}">See all</button></div>
        <div class="track">${list.map((s) => tileHTML(s, { showGame: false })).join('')}</div></div>`;
    }
    el.innerHTML = html;
    watchArt(el);
  }

  function filterChipsHTML() {
    const chips = [];
    if (F.fanFav) chips.push(['fanFav', '', 'Fan favorites']);
    F.games.forEach((k) => chips.push(['games', k, GAME[k] ? GAME[k].name : k]));
    F.genres.forEach((k) => chips.push(['genres', k, k]));
    F.players.forEach((k) => chips.push(['players', k, k]));
    F.diff.forEach((k) => chips.push(['diff', k, k]));
    F.decades.forEach((k) => chips.push(['decades', k, (DECADES.find((d) => d.key === k) || {}).label]));
    if (!chips.length) return '';
    return `<div class="active-filters">${chips.map(([grp, k, label]) => `<button class="chip on" data-unfilter="${grp}" data-k="${esc(k)}" aria-label="Remove filter ${esc(label)}">${esc(label)} ${ICON.x}</button>`).join('')}</div>`;
  }

  function renderResults(keepLimit) {
    if (!keepLimit) listLimit = 60;
    const el = $('#viewResults');
    const list = results();
    const title = query.trim() ? `Results for “${esc(query.trim())}”` : 'Filtered songs';
    let html = `<div class="list-head"><div><h2>${title}</h2><div class="count">${list.length.toLocaleString()} song${list.length === 1 ? '' : 's'}</div></div>
      <select class="sort" id="sortSel" aria-label="Sort">
        <option value="az"${sortBy === 'az' ? ' selected' : ''}>${query.trim() ? 'Best match' : 'A to Z'}</option>
        <option value="pop"${sortBy === 'pop' ? ' selected' : ''}>Most popular</option>
        <option value="game"${sortBy === 'game' ? ' selected' : ''}>Newest game</option>
        <option value="year"${sortBy === 'year' ? ' selected' : ''}>Newest song</option>
      </select></div>` + filterChipsHTML();
    if (!list.length) {
      html += `<div class="empty">${ICON.search}<h3>No songs match</h3><p>Try fewer filters or a different spelling.</p><button class="btn ghost small" id="resetAll">Clear search and filters</button></div>`;
    } else {
      html += `<div class="rows">${list.slice(0, listLimit).map((s) => rowHTML(s)).join('')}</div>`;
      if (list.length > listLimit) html += `<button class="btn ghost small more" id="moreBtn">Show more (${(list.length - listLimit).toLocaleString()} left)</button>`;
    }
    el.innerHTML = html;
    watchArt(el);
  }

  function renderPopular() {
    const el = $('#viewPopular');
    const list = SONGS.filter((s) => s.fav).sort((a, b) => a.fav - b.fav);
    el.innerHTML = `<div class="list-head"><div><h2>Most popular</h2><div class="count">The crowd-pleasers. Can't pick? Start at the top.</div></div>
      <button class="btn ghost small" id="randomBtn">${ICON.shuffle} Surprise me</button></div>
      <div class="rows">${list.map((s, i) => rowHTML(s, i + 1)).join('')}</div>`;
    watchArt(el);
  }

  function renderFavs() {
    const el = $('#viewFavs');
    const list = [...favs].map((id) => BY_ID[id]).filter(Boolean);
    if (!list.length) {
      el.innerHTML = `<div class="empty">${ICON.heart}<h3>No favorites yet</h3><p>Tap the heart on any song to save it here. Your list stays on this phone, so you can pull it up when it's time to pick what's next.</p><button class="btn primary small" data-goto="popular">Browse popular songs</button></div>`;
      return;
    }
    el.innerHTML = `<div class="list-head"><div><h2>Favorites</h2><div class="count">${list.length} song${list.length === 1 ? '' : 's'} saved on this phone</div></div></div>
      <div class="fav-actions"><button class="btn primary small" id="shareBtn">${ICON.share} Share list</button><button class="btn ghost small" id="clearFavs">${ICON.trash} Clear</button></div>
      <div class="rows">${list.map((s, i) => rowHTML(s, i + 1)).join('')}</div>`;
    watchArt(el);
  }

  function renderPresets() {
    const row = $('#presetRow');
    row.innerHTML = PRESETS.map((p) => `<button class="chip${presetActive(p) ? ' on' : ''}" data-preset="${p.key}">${esc(p.label)}</button>`).join('');
  }
  function blankF() { return { games: new Set(), genres: new Set(), players: new Set(), diff: new Set(), decades: new Set(), fanFav: false }; }
  function sameF(a, b) {
    const eq = (x, y) => x.size === y.size && [...x].every((v) => y.has(v));
    return a.fanFav === b.fanFav && eq(a.games, b.games) && eq(a.genres, b.genres) && eq(a.players, b.players) && eq(a.diff, b.diff) && eq(a.decades, b.decades);
  }
  function presetActive(p) { const f = blankF(); p.apply(f); return activeCount() > 0 && sameF(f, F); }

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
    $('#viewPopular').hidden = tab !== 'popular';
    $('#viewFavs').hidden = tab !== 'favs';
    $('#presetRow').hidden = tab === 'favs';
    $('#searchWrap').hidden = tab === 'favs';
    if (tab === 'home') { if (filtering) renderResults(); else if (!$('#viewHome').innerHTML) renderHome(); }
    if (tab === 'popular') renderPopular();
    if (tab === 'favs') renderFavs();
    document.querySelectorAll('.tab').forEach((t) => t.classList.toggle('active', t.dataset.tab === tab));
  }

  function goTab(t) {
    if (tab === t) { window.scrollTo({ top: 0, behavior: 'smooth' }); return; }
    tab = t; sfx.tap(); render(); window.scrollTo({ top: 0 });
  }

  // ---------- favorites ----------
  function toggleFav(id, btn) {
    if (favs.has(id)) { favs.delete(id); sfx.unfav(); } else { favs.add(id); sfx.fav(); }
    store.set('di-favs', [...favs]);
    const on = favs.has(id);
    document.querySelectorAll(`[data-fav="${id}"]`).forEach((b) => {
      b.classList.toggle('on', on);
      b.setAttribute('aria-pressed', on);
      b.setAttribute('aria-label', on ? 'Remove from favorites' : 'Add to favorites');
    });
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
    $('#sArtist').textContent = s.a;
    $('#sGame').textContent = GAME[s.g].name;
    const also = SONGS.filter((o) => o !== s && o._t === s._t && norm(primaryArtist(o.a)) === norm(primaryArtist(s.a))).map((o) => GAME[o.g].name);
    const note = [s.n, also.length ? 'Also in ' + [...new Set(also)].join(', ') : ''].filter(Boolean).join(' · ');
    $('#sNote').textContent = note;
    $('#sNote').hidden = !note;
    const stat = (k, v) => `<div class="stat"><div class="k">${k}</div><div class="v">${esc(v || 'Unknown')}</div></div>`;
    $('#sStats').innerHTML = stat('Genre', s.ge) + stat('Song year', s.y) + stat('Players', s.p) + stat('Difficulty', s.d);
    paintSheetFav();
    paintPlay();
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
    const a = ART[s.id] || store.get('di-art-' + s.id, null);
    return {
      spotify: `https://open.spotify.com/search/${q}`,
      apple: (a && a.apple) || `https://music.apple.com/us/search?term=${q}`,
      youtube: `https://music.youtube.com/search?q=${q}`,
    };
  }
  function paintPlay() {
    const s = currentSong; if (!s) return;
    const links = appLinks(s);
    $('#pSpotify').href = links.spotify; $('#pApple').href = links.apple; $('#pYouTube').href = links.youtube;
    const pref = store.get('di-app', null);
    $('#sPlayLabel').textContent = pref ? `Play on ${APPS[pref]}` : 'Listen';
  }
  $('#sPlay').addEventListener('click', () => {
    const pref = store.get('di-app', null);
    if (pref && currentSong) { sfx.tap(); window.open(appLinks(currentSong)[pref], '_blank', 'noopener'); return; }
    const box = $('#playApps'); box.hidden = !box.hidden; sfx.tap();
    if (!box.hidden) box.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  });
  [['#pSpotify', 'spotify'], ['#pApple', 'apple'], ['#pYouTube', 'youtube']].forEach(([sel, key]) => {
    $(sel).addEventListener('click', () => { if ($('#pRemember').checked) { store.set('di-app', key); paintPlay(); toast(`Saved. “Play” will open ${APPS[key]}. Long-press Play to change.`); } });
  });
  // Long-press (or right-click) Play to pick a different app.
  let lpTimer = null;
  const showChooser = () => { store.set('di-app', null); paintPlay(); $('#playApps').hidden = false; sfx.tap(); };
  $('#sPlay').addEventListener('pointerdown', () => { lpTimer = setTimeout(() => { lpTimer = 'fired'; showChooser(); }, 600); });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => $('#sPlay').addEventListener(ev, () => { if (lpTimer !== 'fired') clearTimeout(lpTimer); setTimeout(() => { lpTimer = null; }, 0); }));
  $('#sPlay').addEventListener('click', (e) => { if (lpTimer === 'fired') e.stopImmediatePropagation(); }, true);
  $('#sPlay').addEventListener('contextmenu', (e) => { e.preventDefault(); showChooser(); });

  $('#sArtist').addEventListener('click', () => { if (!currentSong) return; const a = primaryArtist(currentSong.a); hideSheet(); setQuery(a); });
  $('#sGame').addEventListener('click', () => { if (!currentSong) return; const g = currentSong.g; hideSheet(); Object.assign(F, blankF()); F.games.add(g); setQuery(''); });

  // ---------- filter sheet ----------
  const fSheet = $('#filterSheet');
  function cloneF(f) { return { games: new Set(f.games), genres: new Set(f.genres), players: new Set(f.players), diff: new Set(f.diff), decades: new Set(f.decades), fanFav: f.fanFav }; }
  function openFilters() { draftF = cloneF(F); paintFilters(); sfx.open(); showSheet(fSheet); }
  function paintFilters() {
    const f = draftF;
    const genres = [...new Set(SONGS.map((s) => s.ge).filter(Boolean))].sort();
    const ch = (grp, k, label, on) => `<button class="chip${on ? ' on' : ''}" data-fgrp="${grp}" data-k="${esc(k)}" aria-pressed="${on}">${esc(label)}</button>`;
    const sec = (title, inner, cls = '') => `<div class="f-sec ${cls}"><h3>${title}</h3><div class="wrap">${inner}</div></div>`;
    const presetHTML = PRESETS.map((p) => { const t = blankF(); p.apply(t); return `<button class="chip${activeCount(f) && sameF(t, f) ? ' on' : ''}" data-fpreset="${p.key}">${esc(p.label)}</button>`; }).join('');
    const gamesSorted = GAMES.slice().sort((a, b) => a.year - b.year || a.order - b.order);
    $('#fBody').innerHTML =
      sec('Suggested', presetHTML) +
      sec('Game', gamesSorted.map((g) => ch('games', g.key, g.name, f.games.has(g.key))).join(''), 'games') +
      sec('Genre', genres.map((g) => ch('genres', g, g, f.genres.has(g))).join('')) +
      sec('Song release year', DECADES.map((d) => ch('decades', d.key, d.label, f.decades.has(d.key))).join('')) +
      sec('Players', PLAYERS.map((p) => ch('players', p, p, f.players.has(p))).join('')) +
      sec('Difficulty', DIFFS.map((d) => ch('diff', d, d, f.diff.has(d))).join('')) +
      sec('Only', ch('fanFav', '', 'Fan favorites', f.fanFav));
    const n = SONGS.filter((s) => matches(s, f)).length;
    $('#fApply').textContent = `Show ${n.toLocaleString()} song${n === 1 ? '' : 's'}`;
  }
  $('#fBody').addEventListener('click', (e) => {
    const p = e.target.closest('[data-fpreset]');
    if (p) { const pr = PRESETS.find((x) => x.key === p.dataset.fpreset); const t = blankF(); pr.apply(t); draftF = sameF(t, draftF) ? blankF() : t; sfx.tap(); paintFilters(); return; }
    const c = e.target.closest('[data-fgrp]'); if (!c) return;
    const grp = c.dataset.fgrp, k = c.dataset.k;
    if (grp === 'fanFav') draftF.fanFav = !draftF.fanFav;
    else if (draftF[grp].has(k)) draftF[grp].delete(k); else draftF[grp].add(k);
    sfx.tap();
    const scroll = $('.f-sec.games .wrap') ? $('.f-sec.games .wrap').scrollTop : 0;
    paintFilters();
    if ($('.f-sec.games .wrap')) $('.f-sec.games .wrap').scrollTop = scroll;
  });
  $('#fReset').addEventListener('click', () => { draftF = blankF(); sfx.tap(); paintFilters(); });
  $('#fApply').addEventListener('click', () => { Object.assign(F, draftF); hideSheet(fSheet); tab = 'home'; render(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
  $('#filterBtn').addEventListener('click', openFilters);
  scrim.addEventListener('click', () => hideSheet());
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && openSheetEl) hideSheet(); });
  // swipe down to close
  [sheet, fSheet].forEach((el) => {
    let y0 = null, dy = 0;
    el.addEventListener('touchstart', (e) => { if (el.scrollTop > 0) { y0 = null; return; } y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
    el.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy > 0) { el.style.transition = 'none'; el.style.transform = `translate(-50%, ${dy}px)`; } }, { passive: true });
    el.addEventListener('touchend', () => { if (y0 == null) return; el.style.transition = ''; el.style.transform = ''; if (dy > 90) hideSheet(el); y0 = null; });
  });

  // ---------- search ----------
  let qTimer = null;
  function setQuery(v) { query = v; $('#q').value = v; tab = 'home'; render(); window.scrollTo({ top: 0 }); }
  $('#q').addEventListener('input', (e) => {
    clearTimeout(qTimer);
    qTimer = setTimeout(() => { query = e.target.value; if (tab !== 'home') tab = 'home'; render(); }, 120);
  });
  $('#q').addEventListener('keydown', (e) => { if (e.key === 'Enter') e.target.blur(); });
  $('#clearQ').addEventListener('click', () => { setQuery(''); $('#q').focus(); });

  // ---------- global clicks ----------
  document.addEventListener('click', (e) => {
    const fb = e.target.closest('[data-fav]');
    if (fb && fb.dataset.fav) { e.stopPropagation(); toggleFav(fb.dataset.fav, fb.classList.contains('btn') ? null : fb); return; }
    const pr = e.target.closest('[data-preset]');
    if (pr) {
      const p = PRESETS.find((x) => x.key === pr.dataset.preset);
      const t = blankF(); p.apply(t);
      Object.assign(F, sameF(t, F) && activeCount() ? blankF() : t);
      sfx.tap(); tab = 'home'; render(); window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    const uf = e.target.closest('[data-unfilter]');
    if (uf) { const g = uf.dataset.unfilter; if (g === 'fanFav') F.fanFav = false; else F[g].delete(uf.dataset.k); sfx.tap(); render(); return; }
    const ga = e.target.closest('[data-game]');
    if (ga) { Object.assign(F, blankF()); F.games.add(ga.dataset.game); sfx.tap(); setQuery(''); return; }
    const gt = e.target.closest('[data-goto]');
    if (gt) { goTab(gt.dataset.goto); return; }
    const so = e.target.closest('[data-song]');
    if (so) { openSong(so.dataset.song); return; }
    const t = e.target.closest('.tab');
    if (t) { goTab(t.dataset.tab); return; }
    if (e.target.closest('#moreBtn')) { listLimit += 120; renderResults(true); return; }
    if (e.target.closest('#resetAll')) { Object.assign(F, blankF()); setQuery(''); return; }
    if (e.target.closest('#randomBtn')) { const pool = SONGS.filter((s) => s.fav); const s = pool[Math.floor(Math.random() * pool.length)]; if (s) openSong(s.id); return; }
    if (e.target.closest('#shareBtn')) { shareFavs(); return; }
    if (e.target.closest('#clearFavs')) { if (confirmClear()) { favs.clear(); store.set('di-favs', []); sfx.unfav(); render(); renderHomeHearts(); } return; }
  });
  document.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-song]')) { e.preventDefault(); openSong(e.target.dataset.song); }
  });
  document.addEventListener('change', (e) => { if (e.target.id === 'sortSel') { sortBy = e.target.value; store.set('di-sort', sortBy); renderResults(); } });
  let clearArmed = 0;
  function confirmClear() {
    if (Date.now() - clearArmed < 3000) { clearArmed = 0; return true; }
    clearArmed = Date.now(); toast('Tap Clear again to remove all favorites'); return false;
  }
  function renderHomeHearts() { document.querySelectorAll('[data-fav]').forEach((b) => { const on = favs.has(b.dataset.fav); b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); }); }

  // ---------- share ----------
  function favList() { return [...favs].map((id) => BY_ID[id]).filter(Boolean); }
  function shareText(list) {
    const lines = ['My Just Dance picks', ''];
    list.forEach((s, i) => { lines.push(`${i + 1}. ${s.t} by ${s.a}`); lines.push(`   Find it in: ${GAME[s.g].name}`); });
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
    const bg = c.createLinearGradient(0, 0, W, H); bg.addColorStop(0, '#1E0F48'); bg.addColorStop(1, '#120830'); c.fillStyle = bg; c.fillRect(0, 0, W, H);
    const glow = (x, y, r, col) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, W, H); };
    glow(120, 60, 420, 'rgba(255,46,147,.45)'); glow(980, 80, 380, 'rgba(0,200,240,.35)');
    c.fillStyle = '#FFFFFF'; c.font = '800 84px "Baloo 2", sans-serif'; c.fillText('My Just Dance picks', 70, 150);
    c.fillStyle = '#C2B8E6'; c.font = '500 34px Inter, sans-serif'; c.fillText(`${list.length} song${list.length === 1 ? '' : 's'} · Dance Index`, 72, 205);
    list.forEach((s, i) => {
      const y = top + i * rowH;
      c.fillStyle = 'rgba(255,255,255,.07)'; roundRect(c, 50, y, W - 100, rowH - 18, 28); c.fill();
      const h = gameHue(s.g); const sw = c.createLinearGradient(80, y + 17, 160, y + 97); sw.addColorStop(0, `hsl(${h} 90% 62%)`); sw.addColorStop(1, `hsl(${(h + 40) % 360} 75% 38%)`);
      c.fillStyle = sw; roundRect(c, 76, y + 17, 80, 80, 18); c.fill();
      c.fillStyle = '#FFFFFF'; c.font = '800 40px "Baloo 2", sans-serif'; c.textAlign = 'center'; c.fillText(String(i + 1), 116, y + 72); c.textAlign = 'left';
      c.fillStyle = '#FFFFFF'; c.font = '700 38px Inter, sans-serif'; c.fillText(fit(c, s.t, 820), 186, y + 50);
      c.fillStyle = '#C2B8E6'; c.font = '500 28px Inter, sans-serif'; const art = fit(c, s.a, 400); c.fillText(art, 186, y + 92);
      const aw = c.measureText(art + '   ').width;
      c.fillStyle = '#4FDDFA'; c.font = '700 28px Inter, sans-serif'; c.fillText(fit(c, GAME[s.g].name, 800 - aw), 186 + aw, y + 92);
    });
    c.fillStyle = '#9A8FC4'; c.font = '500 28px Inter, sans-serif'; c.fillText((location.host + location.pathname).replace(/\/$/, ''), 72, H - 60);
    return new Promise((res) => cv.toBlob((b) => res(b), 'image/png'));
  }
  async function shareFavs() {
    const list = favList(); if (!list.length) return;
    sfx.share();
    const text = shareText(list);
    let blob = null; try { blob = await shareImage(list); } catch (e) {}
    const file = blob ? new File([blob], 'my-just-dance-picks.png', { type: 'image/png' }) : null;
    try {
      if (file && navigator.canShare && navigator.canShare({ files: [file], text })) { await navigator.share({ files: [file], text, title: 'My Just Dance picks' }); return; }
      if (navigator.share) { await navigator.share({ text, title: 'My Just Dance picks' }); return; }
    } catch (e) { if (e && e.name === 'AbortError') return; }
    // Fallback (computers): copy the text and download the picture.
    try { await navigator.clipboard.writeText(text); } catch (e) {}
    if (blob) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'my-just-dance-picks.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); }
    toast('List copied, and the picture downloaded');
  }

  // ---------- misc UI ----------
  let toastT = null;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2600); }
  $('#themeBtn').addEventListener('click', () => {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    document.documentElement.dataset.theme = next; try { localStorage.setItem('di-theme', next); localStorage.setItem('jam-theme', JSON.stringify(next)); } catch (e) {}
    sfx.tap();
  });
  function paintSound() { const b = $('#soundBtn'); b.setAttribute('aria-pressed', soundOn); b.setAttribute('aria-label', soundOn ? 'Sound on' : 'Sound off'); }
  $('#soundBtn').addEventListener('click', () => { soundOn = !soundOn; store.set('di-sound', soundOn); paintSound(); if (soundOn) sfx.tap(); });
  paintSound();
  const sw = $('#searchWrap');
  new IntersectionObserver(([e]) => sw.classList.toggle('stuck', e.intersectionRatio < 1), { threshold: [1], rootMargin: '-1px 0px 0px 0px' }).observe(sw);

  // ---------- boot ----------
  async function boot() {
    try {
      const [data, art] = await Promise.all([
        fetch('../data/songs.json?v=2').then((r) => r.json()),
        fetch('../data/art.json?v=2').then((r) => (r.ok ? r.json() : {})).catch(() => ({})),
      ]);
      ART = art || {};
      GAMES = data.games.map((g, i) => ({ ...g, order: i }));
      GAMES.forEach((g) => { GAME[g.key] = g; });
      SONGS = data.songs.filter((s) => GAME[s.g]);
      SONGS.forEach((s) => {
        s._t = norm(s.t); s._a = norm(s.a);
        s._s = [s._t, s._a, norm(GAME[s.g].name), norm(s.ge), norm(s.n), String(s.y || '')].join(' ');
        BY_ID[s.id] = s;
      });
    } catch (e) {
      $('#viewHome').innerHTML = '<div class="empty"><h3>Couldn\'t load the songs</h3><p>Check your connection, then try again.</p><button class="btn primary small" id="retryLoad">Try again</button></div>';
      $('#retryLoad').addEventListener('click', (ev) => { ev.target.disabled = true; ev.target.textContent = 'Loading…'; boot(); });
      return;
    }
    for (const id of [...favs]) if (!BY_ID[id]) favs.delete(id);
    const rc = $('#roomCount'); if (rc) rc.textContent = SONGS.length.toLocaleString();
    const q0 = new URLSearchParams(location.search).get('q');
    if (q0) { query = q0; $('#q').value = q0; }
    render();
  }
  boot();
})();
