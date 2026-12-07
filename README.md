# Dance Index

Every Just Dance song (Just Dance 1 through 2026 Edition, plus Michael Jackson: The Experience, Kids, Disney Party, Greatest Hits, the Japan-only Wii/Wii U games and Yo-kai Watch Dance), searchable, with the game each one is in.

Live: https://feirzen.github.io/Dance-index/

- `data/games/*.json`: one tracklist per game (from Wikipedia and the Just Dance Wiki).
- `scripts/build_data.py`: merges them into `data/songs.json` and sets the fan-favorite ranking.
- `scripts/fetch_art.py` + `.github/workflows/art.yml`: looks up album art and Apple Music links on GitHub's servers and saves `data/art.json`. Runs automatically when `songs.json` changes.
- `icons/qr.png`, `icons/qr-card.png`: QR code to the site.

Favorites, theme, sound and your music app choice are saved in each browser only. No accounts.
