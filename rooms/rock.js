/* Rock room: YARG songs on the HomeBox drive. Data: data/rock/songs.json (built by scripts/scan_jam.py). */
(function () {
  const TIERS = ['Warmup', 'Apprentice', 'Solid', 'Moderate', 'Challenging', 'Nightmare', 'Impossible'];
  const PARTS = [['guitar', 'Guitar'], ['bass', 'Bass'], ['drums', 'Drums'], ['vocals', 'Vocals'], ['keys', 'Keys']];
  const has = (s, p) => s.parts && s.parts[p] != null;
  const tier = (d) => (d == null ? '' : TIERS[Math.max(0, Math.min(6, d))]);
  const decade = (y) => (y ? (y < 1970 ? 'old' : String(Math.floor(y / 10) * 10)) : '');
  const DEC = { old: 'Before 1970', 1970: '70s', 1980: '80s', 1990: '90s', 2000: '2000s', 2010: '2010s', 2020: '2020s' };
  const fullBand = (s) => ['guitar', 'bass', 'drums', 'vocals'].every((p) => has(s, p));
  const bandScore = (s) => (s.band != null ? s.band : Math.max(...['guitar', 'bass', 'drums', 'vocals'].map((p) => (has(s, p) ? s.parts[p] : 0))));

  window.ROOM = {
    key: 'rock', name: 'Rock', storePrefix: 'jr-', hue: 18, soundBase: 0.75, wave: 'triangle',
    dataUrl: '../data/rock/songs.json', artBase: '../data/rock/art/',
    groupWord: 'source', foundLabel: 'From',
    intro: (n, g) => `${n.toLocaleString()} songs ready to play in YARG${g > 1 ? `, from ${g} song packs` : ''}. Tap a song to see every part's difficulty.`,
    emptyLibrary: 'The YARG song list hasn\'t been scanned yet.',
    shareTitle: 'Our Rock Band setlist',
    normalize: (s) => ({ ...s, t: s.title, a: s.artist || '', g: s.source || 'Songs', y: s.year, ge: s.genre || '' }),
    groupsOf: (songs) => [...new Set(songs.map((s) => s.g))].sort((a, b) => a.localeCompare(b)).map((k) => ({ key: k, name: k })),
    rowSub: (s) => [s.a, s.ge, s.y].filter(Boolean).join(' · '),
    rowExtra: (s, esc) => `<div class="parts" aria-label="${esc(PARTS.slice(0, 4).map(([p, l]) => `${l} ${has(s, p) ? tier(s.parts[p]) : 'not charted'}`).join(', '))}">${PARTS.slice(0, 4).map(([p]) => `<span class="pd d${has(s, p) ? s.parts[p] : 'x'}"></span>`).join('')}</div>`,
    searchExtra: (s) => [s.album, s.charter].join(' '),
    note: (s) => [s.album ? 'Album: ' + s.album : '', s.charter ? 'Charted by ' + s.charter : ''].filter(Boolean).join(' · '),
    shareDetail: (s) => (fullBand(s) ? 'Full band' : PARTS.filter(([p]) => has(s, p)).map(([, l]) => l).join(', ')),
    stats: (s) => PARTS.filter(([p]) => p !== 'keys' || has(s, p)).map(([p, l]) => [l, has(s, p) ? `<span class="tier d${s.parts[p]}">${tier(s.parts[p])}</span>` : 'Not charted'])
      .concat([['Harmonies', s.harmonies ? `${s.harmonies} parts` : 'No'], ['Length', s.lengthSec ? `${Math.floor(s.lengthSec / 60)}:${String(s.lengthSec % 60).padStart(2, '0')}` : '']]),
    sorts: [['band', 'Easiest for the band', (a, b) => bandScore(a) - bandScore(b)], ['short', 'Shortest', (a, b) => (a.lengthSec || 999) - (b.lengthSec || 999)]],
    filters: [
      { key: 'group', title: 'Song pack', options: (songs) => [...new Set(songs.map((s) => s.g))].sort().map((k) => [k, k]), test: (s, set) => set.has(s.g) },
      { key: 'parts', title: 'Has a part for', options: () => PARTS.map(([p, l]) => [p, l]), test: (s, set) => [...set].every((p) => has(s, p)), chipLabel: (k) => 'Has ' + (PARTS.find(([p]) => p === k) || [, k])[1] },
      { key: 'drums', title: 'Drums difficulty', options: () => [['easy', 'Easy (Warmup–Solid)'], ['mid', 'Medium'], ['hard', 'Hard (Nightmare+)']], test: (s, set) => has(s, 'drums') && [...set].some((k) => (k === 'easy' ? s.parts.drums <= 2 : k === 'mid' ? s.parts.drums >= 3 && s.parts.drums <= 4 : s.parts.drums >= 5)), chipLabel: (k) => ({ easy: 'Easy drums', mid: 'Medium drums', hard: 'Hard drums' }[k]) },
      { key: 'guitar', title: 'Guitar difficulty', options: () => [['easy', 'Easy (Warmup–Solid)'], ['mid', 'Medium'], ['hard', 'Hard (Nightmare+)']], test: (s, set) => has(s, 'guitar') && [...set].some((k) => (k === 'easy' ? s.parts.guitar <= 2 : k === 'mid' ? s.parts.guitar >= 3 && s.parts.guitar <= 4 : s.parts.guitar >= 5)), chipLabel: (k) => ({ easy: 'Easy guitar', mid: 'Medium guitar', hard: 'Hard guitar' }[k]) },
      { key: 'extra', title: 'Extras', options: () => [['harm', 'Has harmonies'], ['short', 'Under 4 minutes'], ['band', 'Full band']], test: (s, set) => [...set].every((k) => (k === 'harm' ? s.harmonies > 1 : k === 'short' ? s.lengthSec && s.lengthSec < 240 : fullBand(s))), chipLabel: (k) => ({ harm: 'Harmonies', short: 'Under 4 min', band: 'Full band' }[k]) },
      { key: 'genre', title: 'Genre', options: (songs) => [...new Set(songs.map((s) => s.ge).filter(Boolean))].sort().map((k) => [k, k]), test: (s, set) => set.has(s.ge) },
      { key: 'decade', title: 'Song release year', options: (songs) => Object.keys(DEC).filter((d) => songs.some((s) => decade(s.y) === d)).map((d) => [d, DEC[d]]), test: (s, set) => set.has(decade(s.y)), chipLabel: (k) => DEC[k] },
    ],
    presets: [
      { key: 'band', label: 'Full band', apply: (f) => { f.extra.add('band'); } },
      { key: 'easyd', label: 'Easy drums', apply: (f) => { f.drums.add('easy'); } },
      { key: 'easyg', label: 'Easy guitar', apply: (f) => { f.guitar.add('easy'); } },
      { key: 'harm', label: 'Harmonies', apply: (f) => { f.extra.add('harm'); } },
      { key: 'short', label: 'Under 4 min', apply: (f) => { f.extra.add('short'); } },
      { key: 'keys', label: 'Has keys', apply: (f) => { f.parts.add('keys'); } },
      { key: 'throw', label: 'Throwbacks', apply: (f) => { ['old', '1970', '1980', '1990'].forEach((d) => f.decade.add(d)); } },
    ],
    topShelves: (songs) => [
      { title: 'Easy full-band songs', goto: 'special', songs: songs.filter(fullBand).sort((a, b) => bandScore(a) - bandScore(b)) },
    ],
    special: {
      title: 'Band night',
      tabLabel: 'Band night',
      blurb: (n) => `${n} song${n === 1 ? '' : 's'} with a part for everyone, easiest first. Tell it who's playing:`,
      emptyText: 'No songs have every part you picked. Try turning one off.',
      controls: (ctx) => {
        const on = ctx.store.get('band', ['guitar', 'bass', 'drums', 'vocals']);
        return `<div class="chips-row inline" role="group" aria-label="Who's playing">${PARTS.map(([p, l]) => `<button class="chip${on.includes(p) ? ' on' : ''}" data-act="band:${p}" aria-pressed="${on.includes(p)}">${l}</button>`).join('')}</div>`;
      },
      onAction: (act, el, ctx) => {
        const p = act.split(':')[1];
        const on = new Set(ctx.store.get('band', ['guitar', 'bass', 'drums', 'vocals']));
        if (on.has(p)) on.delete(p); else on.add(p);
        ctx.store.set('band', [...on]);
      },
      list: (songs, ctx) => {
        const on = ctx.store.get('band', ['guitar', 'bass', 'drums', 'vocals']);
        if (!on.length) return [];
        const score = (s) => Math.max(...on.map((p) => s.parts[p]));
        return songs.filter((s) => on.every((p) => has(s, p))).sort((a, b) => score(a) - score(b));
      },
    },
  };
})();
