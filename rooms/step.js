/* Step room: ITGmania (DDR-style) songs on the HomeBox drive. Data: data/step/songs.json (built by scripts/scan_jam.py). */
(function () {
  const DIFFS = ['Beginner', 'Easy', 'Medium', 'Hard', 'Challenge', 'Edit'];
  const lv = (s) => Object.values(s.levels || {});
  const minLv = (s) => (lv(s).length ? Math.min(...lv(s)) : 99);
  const maxLv = (s) => (lv(s).length ? Math.max(...lv(s)) : 0);
  const bpm = (s) => s.bpmHigh || s.bpmLow || 0;
  const BANDS = [['1', 'Levels 1–3', 1, 3], ['4', 'Levels 4–6', 4, 6], ['7', 'Levels 7–9', 7, 9], ['10', 'Level 10+', 10, 99]];
  const SPEEDS = [['slow', 'Slow (under 120 BPM)', 0, 119], ['mid', '120–150 BPM', 120, 150], ['fast', '151–180 BPM', 151, 180], ['vfast', 'Over 180 BPM', 181, 999]];

  window.ROOM = {
    key: 'step', name: 'Step', storePrefix: 'jt-', hue: 95, soundBase: 1.3, wave: 'square',
    dataUrl: '../data/step/songs.json', artBase: '../data/step/art/',
    groupWord: 'pack', foundLabel: 'Pack:',
    intro: (n, g) => `${n.toLocaleString()} step songs in ${g} pack${g === 1 ? '' : 's'}, ready for the dance mat. Numbers are how hard each chart is.`,
    emptyLibrary: 'The ITGmania song list hasn\'t been scanned yet.',
    shareTitle: 'Our dance mat setlist',
    normalize: (s) => ({ ...s, t: s.title + (s.subtitle ? ' ' + s.subtitle : ''), a: s.artist || '', g: s.pack || 'Songs', y: null, ge: '' }),
    groupsOf: (songs) => [...new Set(songs.map((s) => s.g))].sort((a, b) => a.localeCompare(b)).map((k) => ({ key: k, name: k })),
    rowSub: (s) => [s.a, bpm(s) ? (s.bpmLow && s.bpmLow !== s.bpmHigh ? `${s.bpmLow}–${s.bpmHigh} BPM` : `${bpm(s)} BPM`) : ''].filter(Boolean).join(' · '),
    rowExtra: (s, esc) => `<div class="levels">${DIFFS.filter((d) => s.levels && s.levels[d] != null).slice(0, 5).map((d) => `<span class="lv ${d.toLowerCase()}" title="${esc(d)}">${s.levels[d]}</span>`).join('')}</div>`,
    note: (s) => (s.doubles ? 'Also has a doubles chart (two mats, one player)' : ''),
    shareDetail: (s) => `${s.g}${lv(s).length ? ` · levels ${minLv(s)}–${maxLv(s)}` : ''}`,
    stats: (s) => DIFFS.filter((d) => s.levels && s.levels[d] != null).map((d) => [d, `<span class="lv ${d.toLowerCase()}">${s.levels[d]}</span>`])
      .concat([['Speed', s.bpmLow && s.bpmLow !== s.bpmHigh ? `${s.bpmLow}–${s.bpmHigh} BPM` : bpm(s) ? `${bpm(s)} BPM` : '']]),
    sorts: [['easiest', 'Easiest first', (a, b) => minLv(a) - minLv(b)], ['slow', 'Slowest first', (a, b) => bpm(a) - bpm(b)]],
    filters: [
      { key: 'group', title: 'Pack', options: (songs) => [...new Set(songs.map((s) => s.g))].sort().map((k) => [k, k]), test: (s, set) => set.has(s.g) },
      { key: 'level', title: 'Has a chart at', options: () => BANDS.map(([k, l]) => [k, l]), test: (s, set) => [...set].some((k) => { const b = BANDS.find((x) => x[0] === k); return lv(s).some((v) => v >= b[2] && v <= b[3]); }), chipLabel: (k) => (BANDS.find((x) => x[0] === k) || [, k])[1] },
      { key: 'speed', title: 'Speed', options: () => SPEEDS.map(([k, l]) => [k, l]), test: (s, set) => [...set].some((k) => { const b = SPEEDS.find((x) => x[0] === k); return bpm(s) >= b[2] && bpm(s) <= b[3]; }), chipLabel: (k) => (SPEEDS.find((x) => x[0] === k) || [, k])[1].replace(/ \(.*\)/, '') },
      { key: 'extra', title: 'Extras', options: () => [['beg', 'Has a Beginner chart'], ['dbl', 'Has doubles']], test: (s, set) => [...set].every((k) => (k === 'beg' ? s.levels && s.levels.Beginner != null : s.doubles)), chipLabel: (k) => (k === 'beg' ? 'Beginner chart' : 'Doubles') },
    ],
    presets: [
      { key: 'start', label: 'First time on the mat', apply: (f) => { f.level.add('1'); f.speed.add('slow'); f.speed.add('mid'); } },
      { key: 'beg', label: 'Beginner charts', apply: (f) => { f.extra.add('beg'); } },
      { key: 'warm', label: 'Warm-up (levels 4–6)', apply: (f) => { f.level.add('4'); } },
      { key: 'fast', label: 'Fast', apply: (f) => { f.speed.add('fast'); f.speed.add('vfast'); } },
      { key: 'dbl', label: 'Doubles', apply: (f) => { f.extra.add('dbl'); } },
    ],
    topShelves: (songs) => [
      { title: 'Easy start', goto: 'special', songs: songs.filter((s) => minLv(s) <= 3).sort((a, b) => minLv(a) - minLv(b) || bpm(a) - bpm(b)) },
    ],
    special: {
      title: 'Easy start',
      tabLabel: 'Easy start',
      numbered: true,
      blurb: (n) => `${n} song${n === 1 ? '' : 's'} with a chart at level 3 or below, slowest first. Great for guests and kids.`,
      emptyText: 'No easy charts found yet.',
      list: (songs) => songs.filter((s) => minLv(s) <= 3).sort((a, b) => bpm(a) - bpm(b) || minLv(a) - minLv(b)),
    },
  };
})();
