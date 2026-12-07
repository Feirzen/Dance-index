"""Look up album art + Apple Music links for every song and save data/art.json.

Runs on GitHub Actions (see .github/workflows/art.yml). Uses Apple's free
iTunes Search API, slowly (about 20 lookups a minute) to stay under its limit.
Songs already in art.json are skipped, so reruns only fill gaps.
"""
import json, re, time, unicodedata, urllib.parse, urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SONGS = json.loads((ROOT / 'data' / 'songs.json').read_text(encoding='utf-8'))['songs']
ART_FILE = ROOT / 'data' / 'art.json'
art = json.loads(ART_FILE.read_text(encoding='utf-8')) if ART_FILE.exists() else {}


def norm(s):
    s = unicodedata.normalize('NFD', str(s or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9$]+', ' ', s).strip()


def primary(a):
    return re.split(r' ft\.| feat\.| featuring | & | x | and ', a, flags=re.I)[0].strip()


def lookup(title, artist):
    term = urllib.parse.quote(f'{title} {primary(artist)}')
    url = f'https://itunes.apple.com/search?term={term}&entity=song&limit=8&country=US'
    for attempt in range(4):
        try:
            with urllib.request.urlopen(url, timeout=20) as r:
                return json.loads(r.read().decode()).get('results', [])
        except Exception as e:  # 403/429 when going too fast: back off
            time.sleep(30 * (attempt + 1))
    return []


def pick(title, artist, results):
    pa, nt = norm(primary(artist)), norm(title)
    def ok_artist(r):
        ra = norm(r.get('artistName'))
        return pa and (pa in ra or ra in pa)
    for r in results:
        if ok_artist(r) and norm(r.get('trackName')).startswith(nt.split(' ')[0]):
            return r
    for r in results:
        if ok_artist(r):
            return r
    return None


todo = [s for s in SONGS if s['id'] not in art]
print(f'{len(todo)} songs to look up ({len(art)} already done)')
for i, s in enumerate(todo, 1):
    hit = pick(s['t'], s['a'], lookup(s['t'], s['a']))
    if hit:
        art[s['id']] = {'art': hit['artworkUrl100'].replace('100x100bb', '400x400bb'), 'apple': hit.get('trackViewUrl', '')}
    else:
        art[s['id']] = {'art': ''}
    if i % 25 == 0:
        ART_FILE.write_text(json.dumps(art, separators=(',', ':')), encoding='utf-8')
        print(f'{i}/{len(todo)}')
    time.sleep(3.2)

ART_FILE.write_text(json.dumps(art, separators=(',', ':')), encoding='utf-8')
found = sum(1 for v in art.values() if v.get('art'))
print(f'Done: art for {found} of {len(art)} songs')
