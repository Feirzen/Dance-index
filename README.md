# Jam Index

Every song we can play at the Doghouse, in four rooms you pick from on the home page:

| Room | Game | Data | Built by |
|---|---|---|---|
| Dance | Just Dance (JDMO) | `data/songs.json`, `data/art.json` | `scripts/build_data.py` from `data/games/*.json` (every official tracklist) |
| Rock | YARG | `data/rock/songs.json` + `data/rock/art/` | `scripts/scan_jam.py` from the HomeBox drive |
| Sing | UltraStar (karaoke) | `data/sing/songs.json` | `scripts/scan_jam.py` |
| Step | ITGmania (dance mat) | `data/step/songs.json` + `data/step/art/` | `scripts/scan_jam.py` |

Live: https://feirzen.github.io/Dance-index/ (moving to Cloudflare: `dance-index`).

## Pages
- `index.html` + `home.css` + `home.js`: the home page (gig poster look), search across every room, QR for guests (always made for the current address).
- `dance/`: the original Dance Index (uses `app.js`, `styles.css` at the top level).
- `rock/`, `sing/`, `step/`: made from `core/room.html` by `scripts/build_rooms.py`. They share `core/room.js` and `core/room.css`; each room's rules (filters, tabs, badges) live in `rooms/<room>.js`.
- `core/request.js`: the "Request a song" button. Requests go to `/_fh/song-request`, which the Cloudflare server hands to the Flag Hub (one inbox, tagged by room: flag-hub `requests.html`).

## Adding songs (Rock, Sing, Step)
Only songs that are actually on the drive show up. After new songs are added to the HomeBox:
1. On the HomeBox PC: `python3 R:\HomeBox\Apps\JamIndex\scan_jam.py --rock R:\HomeBox\Arcade\YARG\songs --sing R:\HomeBox\Arcade\UltraStar\songs --sing R:\HomeBox\Arcade\UltraStar\app\songs --step R:\HomeBox\Arcade\ITGmania\songs --out R:\HomeBox\Apps\JamIndex\out`
2. Copy `out/rock`, `out/sing`, `out/step` over `data/rock`, `data/sing`, `data/step` and commit.
(Or just ask Claude: "rescan the Jam Index".) The scanner only reads; it never changes the song folders.

Favorites, theme, sound and music-app choice are saved per browser. No accounts.
