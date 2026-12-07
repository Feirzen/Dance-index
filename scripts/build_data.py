"""Merge the per-game tracklists in data/games/*.json into data/songs.json.

Run: python3 scripts/build_data.py
Each games/*.json file is an array of
{title, artist, game, songYear, players, difficulty, genre, note}.
"""
import json, re, sys, unicodedata, hashlib
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'data' / 'games'
OUT = ROOT / 'data' / 'songs.json'

# Game order + release year. key = file stem.
GAMES = [
    ('jd1', 'Just Dance', 2009),
    ('jd2', 'Just Dance 2', 2010),
    ('jd-kids', 'Just Dance Kids', 2010),
    ('mj-experience', 'Michael Jackson: The Experience', 2010),
    ('jd-summer-party', 'Just Dance: Summer Party', 2011),
    ('jd3', 'Just Dance 3', 2011),
    ('jd-wii', 'Just Dance Wii', 2011),
    ('jd-kids-2', 'Just Dance Kids 2', 2011),
    ('jd-greatest-hits', 'Just Dance: Greatest Hits', 2012),
    ('jd-wii-2', 'Just Dance Wii 2', 2012),
    ('jd4', 'Just Dance 4', 2012),
    ('jd-disney-party', 'Just Dance: Disney Party', 2012),
    ('jd2014', 'Just Dance 2014', 2013),
    ('jd-kids-2014', 'Just Dance Kids 2014', 2013),
    ('jd-wii-u', 'Just Dance Wii U', 2014),
    ('jd2015', 'Just Dance 2015', 2014),
    ('jd2016', 'Just Dance 2016', 2015),
    ('jd-disney-party-2', 'Just Dance: Disney Party 2', 2015),
    ('jd-yokai', 'Yo-kai Watch Dance: Just Dance Special Version', 2015),
    ('jd2017', 'Just Dance 2017', 2016),
    ('jd2018', 'Just Dance 2018', 2017),
    ('jd2019', 'Just Dance 2019', 2018),
    ('jd2020', 'Just Dance 2020', 2019),
    ('jd2021', 'Just Dance 2021', 2020),
    ('jd2022', 'Just Dance 2022', 2021),
    ('jd2023', 'Just Dance 2023 Edition', 2022),
    ('jd2024', 'Just Dance 2024 Edition', 2023),
    ('jd2025', 'Just Dance 2025 Edition', 2024),
    ('jd2026', 'Just Dance 2026 Edition', 2025),
    ('jd-asia', None, 2016),  # name comes from the file if the game exists
]

# Crowd-pleasers, in rough order of fan popularity: (title, artist substring or '').
FAN_FAVORITES = [
    ('Rasputin', 'boney'), ('Gangnam Style', 'psy'), ('Uptown Funk', 'ronson'), ('Despacito', 'fonsi'),
    ('Call Me Maybe', 'jepsen'), ('Happy', 'pharrell'), ('Kill This Love', 'blackpink'), ('Dynamite', 'bts'),
    ('Bad Guy', 'eilish'), ('Toxic', 'spears'), ('Moves Like Jagger', 'maroon'), ('Levitating', 'lipa'),
    ('Shape of You', 'sheeran'), ('Sorry', 'bieber'), ('Cheap Thrills', 'sia'), ('Chandelier', 'sia'),
    ('Timber', 'pitbull'), ('Problem', 'grande'), ('Bang Bang', 'jessie'), ('Roar', 'perry'),
    ('Starships', 'minaj'), ('What Makes You Beautiful', 'direction'), ('TiK ToK', ''), ('Firework', 'perry'),
    ('Mr. Saxobeat', 'alexandra'), ('Dame Tu Cosita', 'chombo'), ('Old Town Road (Remix)', 'nas'), ('Rain On Me', 'gaga'),
    ('Butter', 'bts'), ('Con Calma', 'yankee'), ('Blurred Lines', 'thicke'), ('Gentleman', 'psy'),
    ('Swish Swish', 'perry'), ('Side To Side', 'grande'), ('Bubble Pop!', 'hyuna'),
    ('Bubble Pop', 'hyuna'), ('Kick It', 'nct'), ('Daddy Cool', 'boney'), ('Thriller', 'jackson'),
    ('Beat It', 'jackson'), ('Hey Ya!', 'outkast'), ('Hey Ya', 'outkast'),
    ('Single Ladies (Put a Ring on It)', 'beyonc'), ('Wannabe', 'spice'), ('Macarena', ''),
    ('Cotton Eye Joe', 'rednex'), ("Can't Stop The Feeling!", 'timberlake'), ('Waka Waka (This Time for Africa)', 'shakira'),
    ('Party Rock Anthem', 'lmfao'), ('Sexy And I Know It', 'lmfao'), ('Wake Me Up Before You Go-Go', 'wham'),
    ('Girls Just Want to Have Fun', 'lauper'), ('Just Dance', 'gaga'), ('Flowers', 'cyrus'), ('Physical', 'lipa'),
    ('Boombayah', 'blackpink'), ('How You Like That', 'blackpink'), ('Lean On', 'lazer'), ('Want To Want Me', 'derulo'),
    ('Swalla', 'derulo'), ('Watch Me (Whip / Nae Nae)', 'silento'), ('Ievan Polkka', ''), ('Blame It On The Boogie', ''),
    ('Havana', 'cabello'), ('Bum Bum Tam Tam', ''), ('Ddu-Du Ddu-Du', ''), ('New Rules', 'lipa'), ('24K Magic', 'mars'), ('Bad Romance', 'gaga'), ('The Fox (What Does The Fox Say?)', 'ylvis'), ('Bailando', 'iglesias'), ('Dark Horse', 'perry'), ('Run The Night', ''), ('Fine China', 'brown'), ('Copacabana', 'manilow'),
    ('Crazy In Love', 'beyonc'), ('Pon de Replay', 'rihanna'), ('Hips Don\'t Lie', 'shakira'),
]


def norm(s):
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9$]+', ' ', s).strip()


def main():
    games, songs, seen = [], [], set()
    problems = []
    for key, name, year in GAMES:
        f = SRC / f'{key}.json'
        if not f.exists():
            problems.append(f'missing file {f.name}')
            continue
        rows = json.loads(f.read_text(encoding='utf-8'))
        if not rows:
            continue
        gname = name or rows[0].get('game') or key
        games.append({'key': key, 'name': gname, 'year': year})
        for r in rows:
            t, a = (r.get('title') or '').strip(), (r.get('artist') or '').strip()
            if not t:
                continue
            dedupe = (key, norm(t), norm(a))
            if dedupe in seen:
                continue
            seen.add(dedupe)
            sid = hashlib.md5(f'{key}|{norm(t)}|{norm(a)}'.encode()).hexdigest()[:10]
            s = {'id': sid, 't': t, 'a': a, 'g': key}
            if r.get('songYear'):
                try:
                    s['y'] = int(r['songYear'])
                except (TypeError, ValueError):
                    pass
            for src, dst in (('players', 'p'), ('difficulty', 'd'), ('genre', 'ge'), ('note', 'n')):
                v = (r.get(src) or '').strip() if isinstance(r.get(src), str) else r.get(src)
                if v:
                    s[dst] = v
            songs.append(s)

    # Fan favorites: earliest game appearance wins.
    order = {g['key']: i for i, g in enumerate(games)}
    rank, used = 1, set()
    unmatched = []
    for title, art in FAN_FAVORITES:
        cands = [s for s in songs if norm(s['t']) == norm(title) and (not art or art in norm(s['a']))]
        cands = [s for s in cands if s['id'] not in used]
        if not cands:
            unmatched.append(title)
            continue
        best = min(cands, key=lambda s: (0 if re.fullmatch(r'jd\d+', s['g']) else 1, order[s['g']]))
        if any(norm(best['t']) == norm(u['t']) and norm(best['a']) == norm(u['a']) for u in songs if u['id'] in used):
            continue
        best['fav'] = rank
        used.add(best['id'])
        rank += 1

    OUT.write_text(json.dumps({'games': games, 'songs': songs}, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print(f'{len(songs)} songs, {len(games)} games, {rank - 1} fan favorites -> {OUT}')
    for g in games:
        print(f"  {g['name']}: {sum(1 for s in songs if s['g'] == g['key'])}")
    if unmatched:
        print('Fan favorites not found:', ', '.join(unmatched))
    for p in problems:
        print('NOTE:', p)


if __name__ == '__main__':
    sys.exit(main())
