#!/usr/bin/env python3
"""Jam Index library scanner.

Reads the song folders on the HomeBox drive and writes one songs.json per room:
  rock  <- YARG / Clone Hero songs (song.ini folders and .sng packages)
  sing  <- UltraStar songs (.txt)
  step  <- ITGmania / StepMania songs (.ssc / .sm)
Only reads files. Never changes, moves or deletes anything in the libraries.

Usage: python3 scan_jam.py --rock DIR [--rock DIR2] --sing DIR --step DIR --out OUTDIR
Each room writes OUTDIR/<room>/songs.json, plus small cover thumbnails to
OUTDIR/<room>/art/ when Pillow is installed (skipped quietly otherwise).
"""
import argparse, configparser, hashlib, io, json, os, re, struct, sys

NOTE_NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"]
IMG_EXT = (".png", ".jpg", ".jpeg", ".webp")


def read_text(path):
    raw = open(path, "rb").read()
    for enc in ("utf-8-sig", "cp1252", "latin-1"):
        try:
            return raw.decode(enc)
        except UnicodeDecodeError:
            continue
    return raw.decode("utf-8", "replace")


def sid(*parts):
    return hashlib.sha1("|".join(p.lower().strip() for p in parts).encode()).hexdigest()[:12]


def to_int(v):
    try:
        return int(float(str(v).strip()))
    except (TypeError, ValueError):
        return None


def clean(s):
    s = (s or "").strip()
    # Clone Hero color tags like <color=#fff>Name</color>
    return re.sub(r"</?color[^>]*>|</?b>|</?i>", "", s).strip()


# ---------- art ----------
def save_thumb(img_bytes, out_dir, key, size=240):
    try:
        from PIL import Image
    except ImportError:
        return None
    try:
        im = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        im.thumbnail((size, size))
        os.makedirs(out_dir, exist_ok=True)
        name = key + ".jpg"
        im.save(os.path.join(out_dir, name), "JPEG", quality=78, optimize=True)
        return name
    except Exception:
        return None


def find_art(folder, preferred=None):
    if preferred:
        p = os.path.join(folder, preferred)
        if os.path.isfile(p):
            return p
    files = sorted(os.listdir(folder))
    for stem in ("album", "cover", "folder", "jacket", "bn", "banner"):
        for f in files:
            lf = f.lower()
            if lf.startswith(stem) and lf.endswith(IMG_EXT):
                return os.path.join(folder, f)
    for f in files:
        if f.lower().endswith(IMG_EXT) and "bg" not in f.lower() and "background" not in f.lower():
            return os.path.join(folder, f)
    return None


# ---------- ROCK (YARG / Clone Hero) ----------
PARTS = ["guitar", "bass", "drums", "keys", "vocals"]


def rock_from_meta(meta, folder_label):
    m = {k.lower(): v for k, v in meta.items()}
    diffs = {}
    for p in PARTS:
        d = to_int(m.get("diff_" + p))
        diffs[p] = d if d is not None and d >= 0 else None
    harm = to_int(m.get("vocal_parts")) or (2 if to_int(m.get("diff_vocals_harm", -1)) not in (None, -1) else 1)
    length = to_int(m.get("song_length"))
    return {
        "title": clean(m.get("name")),
        "artist": clean(m.get("artist")),
        "album": clean(m.get("album")),
        "genre": clean(m.get("genre")),
        "year": to_int(re.sub(r"[^0-9]", "", str(m.get("year", "")))[:4] or None),
        "lengthSec": round(length / 1000) if length else None,
        "charter": clean(m.get("charter") or m.get("frets")),
        "parts": diffs,
        "band": to_int(m.get("diff_band")),
        "harmonies": harm if harm and harm > 1 else 0,
        "source": folder_label,
    }


def read_sng(path):
    """Metadata + embedded album art from a .sng package (SNGPKG format)."""
    with open(path, "rb") as f:
        if f.read(6) != b"SNGPKG":
            return None, None
        f.read(4)  # version
        mask = f.read(16)
        meta_len, = struct.unpack("<Q", f.read(8))
        start = f.tell()
        count, = struct.unpack("<Q", f.read(8))
        meta = {}
        for _ in range(count):
            kl, = struct.unpack("<i", f.read(4)); k = f.read(kl).decode("utf-8", "replace")
            vl, = struct.unpack("<i", f.read(4)); v = f.read(vl).decode("utf-8", "replace")
            meta[k] = v
        f.seek(start + meta_len)
        idx_len, = struct.unpack("<Q", f.read(8))
        n, = struct.unpack("<Q", f.read(8))
        entries = []
        for _ in range(n):
            nl = f.read(1)[0]; name = f.read(nl).decode("utf-8", "replace")
            size, off = struct.unpack("<QQ", f.read(16))
            entries.append((name, size, off))
        art = None
        for name, size, off in entries:
            if name.lower().startswith("album") and name.lower().endswith(IMG_EXT) and size < 8_000_000:
                f.seek(off)
                data = bytearray(f.read(size))
                for i in range(len(data)):
                    data[i] ^= mask[i % 16] ^ (i & 0xFF)
                art = bytes(data)
                break
        return meta, art


def scan_rock(roots, out):
    songs, art_dir = [], os.path.join(out, "rock", "art")
    for root in roots:
        label = os.path.basename(os.path.normpath(root))
        for dirpath, dirs, files in os.walk(root):
            dirs.sort(); lower = {f.lower(): f for f in files}
            pack = os.path.relpath(dirpath, root).split(os.sep)[0]
            pack = label if pack == "." else pack
            if "song.ini" in lower:
                cp = configparser.ConfigParser(strict=False, interpolation=None)
                try:
                    cp.read_string(read_text(os.path.join(dirpath, lower["song.ini"])))
                    sec = next((s for s in cp.sections() if s.lower() == "song"), None)
                    meta = dict(cp[sec]) if sec else {}
                except Exception:
                    meta = {}
                s = rock_from_meta(meta, pack)
                if not s["title"]:
                    s["title"] = os.path.basename(dirpath)
                s["id"] = sid("rock", s["title"], s["artist"])
                ap = find_art(dirpath)
                if ap:
                    s["art"] = save_thumb(open(ap, "rb").read(), art_dir, s["id"])
                songs.append(s)
            for f in files:
                if f.lower().endswith(".sng"):
                    try:
                        meta, art = read_sng(os.path.join(dirpath, f))
                    except Exception:
                        meta, art = None, None
                    if meta is None:
                        continue
                    s = rock_from_meta(meta, pack)
                    s["title"] = s["title"] or os.path.splitext(f)[0]
                    s["id"] = sid("rock", s["title"], s["artist"])
                    if art:
                        s["art"] = save_thumb(art, art_dir, s["id"])
                    songs.append(s)
    return dedupe(songs)


# ---------- SING (UltraStar) ----------
def scan_sing(roots, out):
    songs, art_dir = [], os.path.join(out, "sing", "art")
    for root in roots:
        for dirpath, dirs, files in os.walk(root):
            dirs.sort()
            for f in sorted(files):
                if not f.lower().endswith(".txt"):
                    continue
                path = os.path.join(dirpath, f)
                try:
                    text = read_text(path)
                except Exception:
                    continue
                if "#TITLE" not in text.upper():
                    continue
                head, pitches, duet = {}, [], False
                for line in text.splitlines():
                    if line.startswith("#") and ":" in line:
                        k, v = line[1:].split(":", 1)
                        head.setdefault(k.strip().upper(), v.strip())
                    elif line[:1] in (":", "*", "F", "R", "G"):
                        parts = line.split(None, 4)
                        if len(parts) >= 4 and line[0] in ":*G":
                            p = to_int(parts[3])
                            if p is not None:
                                pitches.append(p)
                    elif line[:2] in ("P1", "P2", "P3") or line.strip() in ("P1", "P2"):
                        duet = True
                if not head.get("TITLE"):
                    continue
                if not duet and (head.get("DUETSINGERP1") or head.get("P1")):
                    duet = True
                span = None
                if pitches:
                    ps = sorted(pitches)
                    # UltraStar ignores octaves, so only the width of the range is meaningful.
                    # Use the 2nd and 98th percentile so one stray note doesn't skew it.
                    span = ps[min(len(ps) - 1, int(len(ps) * 0.98))] - ps[int(len(ps) * 0.02)]
                s = {
                    "title": clean(head.get("TITLE")),
                    "artist": clean(head.get("ARTIST")),
                    "language": head.get("LANGUAGE", "").strip(),
                    "genre": head.get("GENRE", "").strip(),
                    "year": to_int(head.get("YEAR")),
                    "edition": head.get("EDITION", "").strip(),
                    "duet": duet,
                    "span": span,
                    "hasVideo": bool(head.get("VIDEO")),
                }
                s["id"] = sid("sing", s["title"], s["artist"])
                ap = find_art(dirpath, head.get("COVER"))
                if ap:
                    s["art"] = save_thumb(open(ap, "rb").read(), art_dir, s["id"])
                songs.append(s)
    return dedupe(songs)


# ---------- STEP (ITGmania / StepMania) ----------
DIFF_ORDER = ["Beginner", "Easy", "Medium", "Hard", "Challenge", "Edit"]


def parse_bpm(v):
    vals = []
    for pair in (v or "").split(","):
        if "=" in pair:
            try:
                vals.append(float(pair.split("=")[1]))
            except ValueError:
                pass
    vals = [b for b in vals if 0 < b < 1000]
    if not vals:
        return None, None
    return round(min(vals)), round(max(vals))


def scan_step(roots, out):
    songs, art_dir = [], os.path.join(out, "step", "art")
    for root in roots:
        for dirpath, dirs, files in os.walk(root):
            dirs.sort()
            chart = next((f for f in sorted(files) if f.lower().endswith(".ssc")), None) or \
                next((f for f in sorted(files) if f.lower().endswith(".sm")), None)
            if not chart:
                continue
            text = read_text(os.path.join(dirpath, chart))
            tags = {}
            for m in re.finditer(r"#([A-Z]+):([^;]*);", text):
                tags.setdefault(m.group(1).upper(), m.group(2).strip())
            charts = []
            if chart.lower().endswith(".ssc"):
                for block in re.split(r"#NOTEDATA:[^;]*;", text)[1:]:
                    st = re.search(r"#STEPSTYPE:([^;]*);", block)
                    df = re.search(r"#DIFFICULTY:([^;]*);", block)
                    mt = re.search(r"#METER:([^;]*);", block)
                    if st and df and mt:
                        charts.append((st.group(1).strip(), df.group(1).strip(), to_int(mt.group(1))))
            else:
                for m in re.finditer(r"#NOTES:\s*([^:]*):([^:]*):([^:]*):([^:]*):", text):
                    charts.append((m.group(1).strip(), m.group(3).strip(), to_int(m.group(4))))
            single = {}
            doubles = False
            for stype, diff, meter in charts:
                if stype == "dance-double":
                    doubles = True
                if stype != "dance-single" or meter is None:
                    continue
                d = diff.capitalize()
                if d not in DIFF_ORDER:
                    d = "Edit"
                single[d] = max(single.get(d, 0), meter)
            lo, hi = parse_bpm(tags.get("BPMS"))
            rel = os.path.relpath(dirpath, root).split(os.sep)
            pack = rel[0] if len(rel) > 1 else os.path.basename(os.path.normpath(root))
            s = {
                "title": clean(tags.get("TITLE")) or os.path.basename(dirpath),
                "subtitle": clean(tags.get("SUBTITLE")),
                "artist": clean(tags.get("ARTIST")),
                "pack": pack,
                "bpmLow": lo, "bpmHigh": hi,
                "levels": {d: single[d] for d in DIFF_ORDER if d in single},
                "doubles": doubles,
            }
            s["id"] = sid("step", s["title"], s["artist"], pack)
            ap = find_art(dirpath, tags.get("JACKET") or tags.get("BANNER"))
            if ap:
                s["art"] = save_thumb(open(ap, "rb").read(), art_dir, s["id"])
            songs.append(s)
    return songs


def dedupe(songs):
    seen, out = {}, []
    for s in songs:
        if s["id"] in seen:
            continue
        seen[s["id"]] = True
        out.append(s)
    return out


def write(out, room, songs):
    d = os.path.join(out, room)
    os.makedirs(d, exist_ok=True)
    songs.sort(key=lambda s: (s.get("title") or "").lower())
    for s in songs:
        for k in [k for k, v in s.items() if v in (None, "", {}, [])]:
            del s[k]
    with open(os.path.join(d, "songs.json"), "w", encoding="utf-8") as f:
        json.dump({"room": room, "count": len(songs), "songs": songs}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"{room}: {len(songs)} songs")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--rock", action="append", default=[])
    ap.add_argument("--sing", action="append", default=[])
    ap.add_argument("--step", action="append", default=[])
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    if a.rock: write(a.out, "rock", scan_rock(a.rock, a.out))
    if a.sing: write(a.out, "sing", scan_sing(a.sing, a.out))
    if a.step: write(a.out, "step", scan_step(a.step, a.out))


if __name__ == "__main__":
    main()
