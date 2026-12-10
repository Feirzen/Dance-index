/* Jam Index: "Request a song". Works in every room and on the home page.
   Sends to /_fh/song-request on the site's own address; the Cloudflare server passes it
   to the Flag Hub, which saves it to one inbox (data/requests.json) tagged by room.
   On the old GitHub Pages address there's no server, so it says requests open soon. */
(function () {
  'use strict';
  const ROOMS = { dance: 'Dance', rock: 'Rock', sing: 'Sing', step: 'Step' };
  const here = document.documentElement.dataset.room || (window.JAM_ROOM || '');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const NOTE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18V6l10-2v10"/><circle cx="6.5" cy="18" r="2.5"/><circle cx="16.5" cy="14" r="2.5"/><path d="M19 19h4M21 17v4" stroke-width="2.2"/></svg>';
  const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

  const scrim = document.createElement('div'); scrim.className = 'scrim req-scrim'; scrim.hidden = true;
  const sh = document.createElement('section');
  sh.className = 'sheet req-sheet'; sh.hidden = true;
  sh.setAttribute('role', 'dialog'); sh.setAttribute('aria-modal', 'true'); sh.setAttribute('aria-labelledby', 'reqTitle');
  sh.innerHTML = `<div class="grabber" aria-hidden="true"></div>
    <div class="req-head"><span class="req-ico">${NOTE}</span><div><h2 id="reqTitle">Request a song</h2><p class="hint">Not here yet? Ask, and it may be ready next time.</p></div></div>
    <form id="reqForm" novalidate>
      <div class="req-rooms" role="radiogroup" aria-label="Which room">${Object.entries(ROOMS).map(([k, l]) => `<button type="button" class="chip" role="radio" data-rroom="${k}" aria-checked="false">${l}</button>`).join('')}</div>
      <label class="req-field"><span>Song</span><input id="reqSong" maxlength="120" autocomplete="off" required placeholder="Song title"></label>
      <label class="req-field"><span>Artist</span><input id="reqArtist" maxlength="120" autocomplete="off" placeholder="Who sings it (optional)"></label>
      <label class="req-field"><span>Your name</span><input id="reqName" maxlength="40" autocomplete="nickname" placeholder="Optional"></label>
      <label class="req-hp" aria-hidden="true">Leave empty<input id="reqHp" tabindex="-1" autocomplete="off"></label>
      <p class="req-msg" id="reqMsg" role="status" aria-live="polite"></p>
      <button class="btn primary wide" id="reqSend" type="submit">${NOTE}<span>Send request</span></button>
    </form>`;
  document.body.append(scrim, sh);
  const $ = (s) => sh.querySelector(s);
  let room = ROOMS[here] ? here : '';

  function paintRoom() {
    sh.querySelectorAll('[data-rroom]').forEach((b) => { const on = b.dataset.rroom === room; b.classList.toggle('on', on); b.setAttribute('aria-checked', on); });
  }
  function msg(text, kind) { const m = $('#reqMsg'); m.textContent = text || ''; m.className = 'req-msg' + (kind ? ' ' + kind : ''); }
  function open(prefill) {
    room = ROOMS[here] ? here : room;
    paintRoom(); msg('');
    $('#reqSend').disabled = false; $('#reqSend').lastChild.textContent = 'Send request';
    if (prefill) $('#reqSong').value = prefill;
    try { const n = localStorage.getItem('jam-req-name'); if (n && !$('#reqName').value) $('#reqName').value = n; } catch (e) {}
    scrim.hidden = false; sh.hidden = false;
    requestAnimationFrame(() => { scrim.classList.add('show'); sh.classList.add('show'); });
    document.body.style.overflow = 'hidden';
    setTimeout(() => $('#reqSong').focus({ preventScroll: true }), 380);
  }
  function close() {
    sh.classList.remove('show'); scrim.classList.remove('show');
    setTimeout(() => { sh.hidden = true; scrim.hidden = true; document.body.style.overflow = ''; }, 360);
  }
  window.JamRequest = { open };

  sh.addEventListener('click', (e) => { const b = e.target.closest('[data-rroom]'); if (b) { room = b.dataset.rroom; paintRoom(); msg(''); } });
  scrim.addEventListener('click', close);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !sh.hidden) close(); });
  let y0 = null, dy = 0;
  sh.addEventListener('touchstart', (e) => { if (sh.scrollTop > 0 || e.target.closest('input')) { y0 = null; return; } y0 = e.touches[0].clientY; dy = 0; }, { passive: true });
  sh.addEventListener('touchmove', (e) => { if (y0 == null) return; dy = e.touches[0].clientY - y0; if (dy > 0) { sh.style.transition = 'none'; sh.style.transform = `translate(-50%, ${dy}px)`; } }, { passive: true });
  sh.addEventListener('touchend', () => { if (y0 == null) return; sh.style.transition = ''; sh.style.transform = ''; if (dy > 90) close(); y0 = null; });

  $('#reqForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const song = $('#reqSong').value.trim();
    if (!room) { msg('Pick a room first: Dance, Rock, Sing or Step.', 'bad'); return; }
    if (!song) { msg('Type the song name.', 'bad'); $('#reqSong').focus(); return; }
    const btn = $('#reqSend'); btn.disabled = true; btn.lastChild.textContent = 'Sending…'; msg('');
    const name = $('#reqName').value.trim();
    try { if (name) localStorage.setItem('jam-req-name', name); } catch (e) {}
    let r = null;
    try {
      r = await fetch('/_fh/song-request', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ app: 'jam', room, song, artist: $('#reqArtist').value.trim(), name, hp: $('#reqHp').value }),
      });
    } catch (err) {
      btn.disabled = false; btn.lastChild.textContent = 'Try again';
      msg(navigator.onLine === false ? "You're offline. Connect and tap Try again." : "Couldn't send. Tap Try again.", 'bad');
      return;
    }
    if (r.ok) {
      btn.lastChild.textContent = 'Sent!'; msg('Got it, thanks! Check back next time.', 'good');
      sh.querySelector('.req-ico').innerHTML = CHECK;
      $('#reqSong').value = ''; $('#reqArtist').value = '';
      setTimeout(() => { close(); sh.querySelector('.req-ico').innerHTML = NOTE; }, 1600);
      return;
    }
    btn.disabled = false; btn.lastChild.textContent = 'Send request';
    if (r.status === 404 || r.status === 405 || r.status === 503) msg('Song requests open soon. For now, tell the host!', 'bad');
    else if (r.status === 429) msg('Lots of requests just now. Try again in a minute.', 'bad');
    else { let t = ''; try { t = (await r.json()).error || ''; } catch (e) {} msg(t || "Couldn't send. Try again in a bit.", 'bad'); }
  });

  // Header button (same spot in every room) + "Not here? Request it" links anywhere on the page.
  const actions = document.querySelector('.top-actions');
  if (actions && !document.getElementById('reqBtn')) {
    const b = document.createElement('button');
    b.className = 'icon-btn'; b.id = 'reqBtn'; b.type = 'button'; b.setAttribute('aria-label', 'Request a song'); b.title = 'Request a song';
    b.innerHTML = NOTE;
    actions.prepend(b);
    b.addEventListener('click', () => open(''));
  }
  document.addEventListener('click', (e) => { const t = e.target.closest('[data-request]'); if (t) { e.preventDefault(); open(t.dataset.request || ''); } });
  // When a search finds nothing, offer to request it.
  const results = document.getElementById('viewResults');
  if (results) new MutationObserver(() => {
    const empty = results.querySelector('.empty'); const q = document.getElementById('q');
    if (empty && q && q.value.trim() && !empty.querySelector('[data-request]')) {
      empty.insertAdjacentHTML('beforeend', `<button class="btn primary small req-inline" data-request="${esc(q.value.trim())}">${NOTE}<span>Request “${esc(q.value.trim())}”</span></button>`);
    }
  }).observe(results, { childList: true });
})();
