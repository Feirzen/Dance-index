/* Sing room: UltraStar karaoke songs on the HomeBox drive. Data: data/sing/songs.json (built by scripts/scan_jam.py).
   UltraStar ignores octaves, so each song carries "span": how many notes wide its melody is. Narrow = easy to sing. */
(function () {
  const decade = (y) => (y ? (y < 1970 ? 'old' : String(Math.floor(y / 10) * 10)) : '');
  const DEC = { old: 'Before 1970', 1970: '70s', 1980: '80s', 1990: '90s', 2000: '2000s', 2010: '2010s', 2020: '2020s' };
  const span = (s) => (s.span == null ? 99 : s.span);
  const level = (s) => (s.span == null ? '' : s.span <= 12 ? 'easy' : s.span <= 17 ? 'mid' : 'wide');
  const LEVEL = { easy: ['Easy range', 'Stays close together'], mid: ['Medium range', 'Moves around some'], wide: ['Wide range', 'Big high and low notes'] };
  const ICON = { easy: '●', mid: '●●', wide: '●●●' };
  const langOf = (s) => (s.language || '').split(/[,;/]/)[0].trim() || 'More songs';

  window.ROOM = {
    key: 'sing', name: 'Sing', storePrefix: 'js-', hue: 185, soundBase: 1.15,
    dataUrl: '../data/sing/songs.json', artBase: '../data/sing/art/',
    groupWord: 'language', foundLabel: 'Shelf',
    intro: (n) => `${n.toLocaleString()} karaoke songs. Dots show how wide each melody is: one dot is easy to sing.`,
    emptyLibrary: 'The karaoke song list hasn\'t been scanned yet.',
    shareTitle: 'Our karaoke setlist',
    normalize: (s) => ({ ...s, t: s.title, a: s.artist || '', g: langOf(s), y: s.year, ge: s.genre || '' }),
    groupsOf: (songs) => {
      const count = {}; songs.forEach((s) => { count[s.g] = (count[s.g] || 0) + 1; });
      return Object.keys(count).sort((a, b) => count[b] - count[a]).map((k) => ({ key: k, name: k }));
    },
    rowSub: (s) => [s.a, s.y].filter(Boolean).join(' · '),
    rowExtra: (s, esc) => `${s.duet ? '<span class="pill duet" title="Duet" aria-label="Duet"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M3 20c0-3 2-5 5-5s5 2 5 5M11 20c0-3 2-5 5-5s5 2 5 5"/></svg></span>' : ''}${level(s) ? `<span class="range ${level(s)}" title="${esc(LEVEL[level(s)][0])}" aria-label="${esc(LEVEL[level(s)][0])}">${ICON[level(s)]}</span>` : ''}`,
    searchExtra: (s) => [s.edition, s.language, s.duet ? 'duet' : ''].join(' '),
    note: (s) => [s.edition, s.hasVideo ? 'Has a music video' : ''].filter(Boolean).join(' · '),
    shareDetail: (s) => [s.duet ? 'Duet' : '', level(s) ? LEVEL[level(s)][0] : ''].filter(Boolean).join(' · '),
    stats: (s) => [['Range', level(s) ? `${ICON[level(s)]} ${LEVEL[level(s)][0]}` : ''], ['Singers', s.duet ? 'Duet' : 'Solo'], ['Year', s.y]],
    sorts: [['easy', 'Easiest to sing', (a, b) => span(a) - span(b)]],
    filters: [
      { key: 'group', title: 'Language', options: (songs) => [...new Set(songs.map((s) => s.g))].map((k) => [k, k]), test: (s, set) => set.has(s.g) },
      { key: 'range', title: 'Range', options: () => Object.keys(LEVEL).map((k) => [k, `${ICON[k]} ${LEVEL[k][0]}`]), test: (s, set) => set.has(level(s)), chipLabel: (k) => LEVEL[k][0] },
      { key: 'singers', title: 'Singers', options: () => [['duet', 'Duets'], ['solo', 'Solo']], test: (s, set) => (set.has('duet') && s.duet) || (set.has('solo') && !s.duet), chipLabel: (k) => (k === 'duet' ? 'Duets' : 'Solo') },
      { key: 'extra', title: 'Extras', options: () => [['video', 'Has a music video']], test: (s, set) => !set.has('video') || s.hasVideo, chipLabel: () => 'Music video' },
      { key: 'genre', title: 'Genre', options: (songs) => [...new Set(songs.map((s) => s.ge).filter(Boolean))].sort().map((k) => [k, k]), test: (s, set) => set.has(s.ge) },
      { key: 'decade', title: 'Song year', options: (songs) => Object.keys(DEC).filter((d) => songs.some((s) => decade(s.y) === d)).map((d) => [d, DEC[d]]), test: (s, set) => set.has(decade(s.y)), chipLabel: (k) => DEC[k] },
    ],
    presets: [
      { key: 'easy', label: '● Easy range', apply: (f) => { f.range.add('easy'); } },
      { key: 'duet', label: 'Duets', apply: (f) => { f.singers.add('duet'); } },
      { key: 'big', label: '●●● Show-offs', apply: (f) => { f.range.add('wide'); } },
      { key: 'es', label: 'Español', apply: (f, ctx) => { if (ctx.groups().some((g) => g.key === 'Spanish')) f.group.add('Spanish'); } },
      { key: 'throw', label: 'Throwbacks', apply: (f) => { ['old', '1970', '1980', '1990'].forEach((d) => f.decade.add(d)); } },
    ],
    topShelves: (songs) => [
      { title: 'Easy to sing', goto: 'special', songs: songs.filter((s) => level(s) === 'easy').sort((a, b) => span(a) - span(b)) },
      { title: 'Duets', songs: songs.filter((s) => s.duet) },
    ],
    special: {
      title: 'Easy to sing',
      numbered: true,
      blurb: (n) => `${n} songs, easiest first. Good for warming up or first-timers.`,
      emptyText: 'No range info yet.',
      list: (songs) => songs.filter((s) => s.span != null).sort((a, b) => span(a) - span(b)),
    },
  };
})();
