#!/usr/bin/env python3
"""Writes rock/, sing/ and step/ index.html from core/room.html. Run after changing the template."""
import os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
V = "1"
ICONS = {
    "rock": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4l6 6-3 1-6 6a3 3 0 1 1-4-4l6-6z"/><path d="M8 16l-4 4"/></svg>',
    "sing": '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>',
    "step": '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3l-4 4h3v4h2V7h3zM12 21l4-4h-3v-4h-2v4H8zM3 12l4-4v3h4v2H7v3zM21 12l-4 4v-3h-4v-2h4V8z"/></svg>',
}
ROOMS = {
    "rock": dict(name="Rock", sub="YARG", desc="Every Rock Band song we can play in YARG, with each part's difficulty.", bgDark="#1A0E0A", bgLight="#FFF5EE", placeholder="Search songs, bands, albums", tab1="By pack", tab2="Band night", fonts="&family=Anton&family=Caveat:wght@700"),
    "sing": dict(name="Sing", sub="Karaoke", desc="Every karaoke song we can sing, with the notes each one needs.", bgDark="#08202A", bgLight="#EEFAFD", placeholder="Search songs or artists", tab1="Browse", tab2="Easy to sing", fonts=""),
    "step": dict(name="Step", sub="Dance mat", desc="Every dance mat song we can play in ITGmania, with chart levels and speed.", bgDark="#0E1608", bgLight="#F4FDEB", placeholder="Search songs, artists, packs", tab1="By pack", tab2="Easy start", fonts="&family=Press+Start+2P&family=Silkscreen"),
}
tpl = open(os.path.join(ROOT, "core", "room.html"), encoding="utf-8").read()
for key, r in ROOMS.items():
    html = tpl
    for k, v in dict(r, key=key, v=V, tab2icon=ICONS[key]).items():
        html = html.replace("{{%s}}" % k, v)
    os.makedirs(os.path.join(ROOT, key), exist_ok=True)
    open(os.path.join(ROOT, key, "index.html"), "w", encoding="utf-8").write(html)
    print("wrote", key + "/index.html")
