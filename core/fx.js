/* Jam Index polish (works on the home page and in every room, next to each page's own code).
   1. Entrance: new tiles, rows and shelves rise in softly when a view opens.
   2. TV mode: arrow keys, a TV remote or a game controller move a focus ring around the page.
      It turns on by itself the first time arrows or a controller are used, and stays on for
      that screen. Add ?tv=1 to the address to force it on, ?tv=0 to turn it off.
   Nothing here changes saved favorites, songs, or requests. */
(function () {
  'use strict';
  const root = document.documentElement;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem('jam-' + k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('jam-' + k, JSON.stringify(v)); } catch (e) {} },
  };

  // ---------- 1. entrance animations ----------
  const ITEMS = '.tile, .row, .shelf, .res-room, .room-card';
  let typing = false;
  document.addEventListener('focusin', (e) => { typing = e.target.id === 'q'; });
  document.addEventListener('focusout', (e) => { if (e.target.id === 'q') typing = false; });
  function animateIn(container) {
    if (typing) return; // don't make results jump around on every keystroke
    let i = 0;
    const vh = innerHeight;
    container.querySelectorAll(ITEMS).forEach((el) => {
      if (el.closest('.shelf') && el.classList.contains('tile') && i > 40) return;
      const r = el.getBoundingClientRect();
      if (r.top > vh + 40 || r.left > innerWidth + 40) return; // only what's on screen
      el.style.setProperty('--fx-i', Math.min(i++, 14));
      el.classList.remove('fx-in'); void el.offsetWidth; el.classList.add('fx-in');
      el.addEventListener('animationend', () => el.classList.remove('fx-in'), { once: true });
    });
  }
  const views = document.querySelectorAll('main .view, #results');
  const mo = new MutationObserver((list) => {
    const seen = new Set();
    list.forEach((m) => { const v = m.target.closest('.view, #results') || m.target; if (!seen.has(v)) { seen.add(v); requestAnimationFrame(() => animateIn(v)); } });
  });
  views.forEach((v) => mo.observe(v, { childList: true }));
  // the first view may already be painted before this file runs
  requestAnimationFrame(() => views.forEach((v) => { if (!v.hidden && v.children.length) animateIn(v); }));

  // ---------- 2. TV mode ----------
  const param = new URLSearchParams(location.search).get('tv');
  if (param === '1') store.set('tv', true);
  if (param === '0') store.set('tv', false);
  function setTV(on) {
    root.classList.toggle('tv', !!on);
    if (on && store.get('tv') !== true) store.set('tv', true);
  }
  setTV(store.get('tv') === true);
  // A touch means a phone or tablet: leave TV mode off there unless the address asked for it.
  addEventListener('touchstart', () => { if (param !== '1' && root.classList.contains('tv')) { root.classList.remove('tv'); store.set('tv', false); } }, { passive: true, once: true });

  const hint = document.createElement('div');
  hint.className = 'tv-hint'; hint.setAttribute('aria-hidden', 'true');
  function paintHint(pad) {
    hint.innerHTML = pad ? '<span><b>✥</b>move</span><span><b>A</b>open</span><span><b>B</b>back</span>'
      : '<span><b>↑↓←→</b>move</span><span><b>Enter</b>open</span><span><b>Esc</b>back</span>';
  }
  paintHint(false);
  document.body.append(hint);

  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([type="hidden"]):not([tabindex="-1"]), select, [tabindex="0"]';
  function visible(el) {
    if (el.closest('[hidden]') || el.closest('[aria-hidden="true"]')) return false;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none';
  }
  function openSheet() { return [...document.querySelectorAll('.sheet.show, .qr-big:not([hidden])')].pop() || null; }
  function candidates() {
    const scope = openSheet() || document;
    return [...scope.querySelectorAll(FOCUSABLE)].filter((el) => visible(el) && !el.closest('.req-hp'));
  }
  const center = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
  function pick(from, dir) {
    const a = from.getBoundingClientRect(), ac = center(a);
    let best = null, bestScore = Infinity;
    for (const el of candidates()) {
      if (el === from || el.contains(from) || from.contains(el)) continue;
      const b = el.getBoundingClientRect(), bc = center(b);
      let main, cross;
      if (dir === 'right') { main = b.left - a.right; cross = bc.y - ac.y; if (bc.x <= ac.x + 1) continue; }
      if (dir === 'left') { main = a.left - b.right; cross = bc.y - ac.y; if (bc.x >= ac.x - 1) continue; }
      if (dir === 'down') { main = b.top - a.bottom; cross = bc.x - ac.x; if (bc.y <= ac.y + 1) continue; }
      if (dir === 'up') { main = a.top - b.bottom; cross = bc.x - ac.x; if (bc.y >= ac.y - 1) continue; }
      // overlap on the cross axis counts as "in line"
      const inLine = dir === 'left' || dir === 'right' ? (b.bottom > a.top + 4 && b.top < a.bottom - 4) : (b.right > a.left + 4 && b.left < a.right - 4);
      const score = Math.max(main, 0) + Math.abs(cross) * (inLine ? 0.4 : 2.2) + (inLine ? 0 : 60);
      if (score < bestScore) { bestScore = score; best = el; }
    }
    return best;
  }
  function focusEl(el) {
    el.focus({ preventScroll: true });
    const track = el.closest('.track, .chips-row');
    if (track) {
      const tr = track.getBoundingClientRect(), r = el.getBoundingClientRect();
      if (r.left < tr.left + 12 || r.right > tr.right - 12) track.scrollBy({ left: r.left - tr.left - (tr.width - r.width) / 2, behavior: 'smooth' });
    }
    const r = el.getBoundingClientRect(), top = 90, bottom = innerHeight - 110;
    if (r.top < top || r.bottom > bottom) {
      const sheet = el.closest('.sheet');
      if (sheet) el.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      else window.scrollBy({ top: r.top - innerHeight / 2 + r.height / 2, behavior: 'smooth' });
    }
  }
  function bump(el, dir) {
    if (!el) return;
    const d = { left: [-4, 0], right: [4, 0], up: [0, -4], down: [0, 4] }[dir];
    el.style.setProperty('--fx-bx', d[0] + 'px'); el.style.setProperty('--fx-by', d[1] + 'px');
    el.classList.remove('fx-bump'); void el.offsetWidth; el.classList.add('fx-bump');
    setTimeout(() => el.classList.remove('fx-bump'), 360);
  }
  function move(dir) {
    setTV(true);
    let cur = document.activeElement;
    const sheet = openSheet();
    if (!cur || cur === document.body || !visible(cur) || (sheet && !sheet.contains(cur))) {
      const list = candidates();
      const first = sheet ? list[0] : (list.find((el) => el.matches('.room, .tile, .row')) || list[0]);
      if (first) focusEl(first);
      return;
    }
    const next = pick(cur, dir);
    if (next) focusEl(next); else bump(cur, dir);
  }
  function back() {
    const sheet = openSheet();
    if (sheet) { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); return; }
    const q = document.getElementById('q');
    if (q && q.value) { const c = document.getElementById('clearQ'); if (c) c.click(); return; }
    const backLink = document.querySelector('.top .back');
    if (backLink) location.href = backLink.href;
  }
  function activate() {
    const el = document.activeElement;
    if (!el || el === document.body) { move('down'); return; }
    if (el.matches('input')) { el.blur(); return; }
    el.click();
  }

  const ARROWS = { ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right' };
  document.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const dir = ARROWS[e.key];
    const t = e.target;
    const inText = t && t.matches && t.matches('input:not([type="checkbox"]):not([type="radio"]), textarea, select');
    if (dir) {
      // in a text box, left and right move the cursor; up and down leave the box
      if (inText && (dir === 'left' || dir === 'right')) return;
      if (t && t.matches && t.matches('select')) return;
      e.preventDefault(); move(dir); return;
    }
    if (e.key === 'Backspace' && !inText) { e.preventDefault(); back(); }
  });

  // Escape also goes back (a keyboard or remote's usual back key). Checked in the capture phase, before any
  // sheet's own Escape handler runs, so an open sheet just closes and the page stays put.
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || !e.isTrusted || e.altKey || e.ctrlKey || e.metaKey) return;
    const t = e.target;
    if (t && t.matches && t.matches('input, textarea, select')) return;
    if (openSheet()) return;
    e.preventDefault(); back();
  }, true);

  // When the page redraws (a filter chip, a tab), the focused button gets replaced.
  // Put the focus ring back on the same button, or the first song, so it never disappears.
  let lastKey = null, lastEl = null;
  const KEYS = ['data-preset', 'data-tab', 'data-song', 'data-goto', 'data-group', 'data-game', 'data-fav', 'id'];
  document.addEventListener('focusin', (e) => {
    const el = e.target; lastKey = null; lastEl = el;
    for (const k of KEYS) if (el.hasAttribute && el.hasAttribute(k)) { lastKey = `[${k}="${CSS.escape(el.getAttribute(k))}"]`; break; }
  });
  let recoverT = 0;
  new MutationObserver(() => {
    if (!root.classList.contains('tv')) return;
    clearTimeout(recoverT);
    recoverT = setTimeout(() => {
      const a = document.activeElement;
      if (a && a !== document.body && document.contains(a) && visible(a)) return;
      if (!lastEl || (document.contains(lastEl) && visible(lastEl))) return; // only when the focused button was redrawn away
      const list = candidates();
      const same = lastKey && list.find((el) => el.matches(lastKey));
      const next = same || list.find((el) => el.matches('.tile, .row')) || list[0];
      if (next) focusEl(next);
    }, 60);
  }).observe(document.body, { subtree: true, childList: true });

  // On the TV, start with the first room or song already lit up.
  if (root.classList.contains('tv')) setTimeout(() => {
    if (document.activeElement && document.activeElement !== document.body) return;
    const first = candidates().find((el) => el.matches('.room, .tile, .row'));
    if (first) focusEl(first);
  }, 700);

  // remember where focus was before a sheet opened, and go back there when it closes
  let before = null;
  new MutationObserver(() => {
    const s = openSheet();
    if (s && !before) {
      before = document.activeElement;
      if (root.classList.contains('tv')) setTimeout(() => { const c = candidates(); const f = c.find((el) => el.matches('.chip.on')) || c.find((el) => el.matches('.s-actions .btn.primary')) || c.find((el) => !el.matches('input')) || c[0]; if (f) f.focus({ preventScroll: true }); }, 400);
    } else if (!s && before) {
      const b = before; before = null;
      if (root.classList.contains('tv') && document.contains(b) && visible(b)) setTimeout(() => b.focus({ preventScroll: true }), 380);
    }
  }).observe(document.body, { subtree: true, attributes: true, attributeFilter: ['class', 'hidden'] });

  // ---------- game controller (standard layout: d-pad or left stick, A open, B back) ----------
  let pads = 0, raf = 0;
  const held = {};
  function poll(now) {
    raf = 0;
    const gp = [...(navigator.getGamepads ? navigator.getGamepads() : [])].filter(Boolean);
    if (!gp.length) return;
    const g = gp[0], btn = (i) => !!(g.buttons[i] && g.buttons[i].pressed), ax = (i) => g.axes[i] || 0;
    const state = {
      up: btn(12) || ax(1) < -0.6, down: btn(13) || ax(1) > 0.6, left: btn(14) || ax(0) < -0.6, right: btn(15) || ax(0) > 0.6,
      a: btn(0), b: btn(1),
    };
    for (const k of Object.keys(state)) {
      const h = held[k];
      if (state[k]) {
        // first press, then repeat after a short hold (arrows only)
        if (!h) { held[k] = { t: now, rep: now + 380 }; fire(k); }
        else if (k.length > 1 && now >= h.rep) { h.rep = now + 130; fire(k); }
      } else delete held[k];
    }
    raf = requestAnimationFrame(poll);
  }
  function fire(k) {
    paintHint(true);
    if (k === 'a') { setTV(true); activate(); } else if (k === 'b') back(); else move(k);
  }
  addEventListener('gamepadconnected', () => { pads++; setTV(true); paintHint(true); if (!raf) raf = requestAnimationFrame(poll); });
  addEventListener('gamepaddisconnected', () => { pads = Math.max(0, pads - 1); });
  // a controller that was already plugged in shows up on its first button press
  if (navigator.getGamepads) setTimeout(() => { if ([...navigator.getGamepads()].some(Boolean) && !raf) raf = requestAnimationFrame(poll); }, 600);
})();
