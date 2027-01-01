"""Loremaster book and traders' note: art (textures/tel/lothlorien/book/) and the layout (ui/server_form.json).
Design: proposal B "Illuminated book", owner's pick 2026-12-14, accepted in game 2026-12-15 (docs/design/elven_inhabitants.md 3).
1 texture pixel = 1 GUI unit; fixed-size images are drawn at their texture size, stretched ones get a nine-slice .json.

    python -B tools/make_loremaster_book.py        (from the mod folder; writes into lothlorien_rp)

Form contract with loremaster.js. The title starts with the family marker FAMILY, then BOOK (Loremaster) or NOTE
(trader), then a readable title. Overkill's PDA uses the same FAMILY marker and hide binding, so both packs can be
active together.

Book: one form carries every page, so reading never closes it. `page_table()` is the single list of pages and their
slots; main() also writes it to lothlorien_bp/scripts/loremaster_pages.js for the script. Form entries in order: for
each page a label (its text; the main page has none, it uses the form body) and one button per slot; an empty text
hides the slot. A slot with a target page is a UI-only radio toggle, any other slot is a real button that closes the
form and tells the script. After FAMILY + BOOK the title carries the code of the page to open on (HOMES): the layout
exists once per such page, with a hidden "home" toggle selected at the start.
Page turn: each row has its own leaf overlay (a flip book that plays when first drawn) and the page turn sound; a row
that opens a lesson or an offer plays the Loremaster's "explain" voice instead. The first and last frames are empty, so
a leaf that does not play is never seen.
A main page body starts with CAP + "Mae govannen" (Sindarin, the same in every language, followed by ", " or ". "): the
book draws the gold initial M with "ae govannen," beside it and sets everything after it below at full width; without
it the body starts at the top of the page.

Note: body, then the buttons.
"""
import json
import math
import random
import re
from pathlib import Path

from PIL import Image

RP = Path(__file__).resolve().parents[1] / "lothlorien_rp"
SCRIPTS = RP.parent / "lothlorien_bp/scripts"


# ---- pixel helpers ----

def hexc(h, a=255):
    h = h.lstrip("#")
    return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16), a)


def put(im, x, y, c):
    if 0 <= x < im.width and 0 <= y < im.height:
        if c[3] == 255:
            im.putpixel((x, y), c)
        else:
            base = im.getpixel((x, y))
            a = c[3] / 255
            im.putpixel((x, y), tuple(round(base[i] * (1 - a) + c[i] * a) for i in range(3)) + (max(base[3], c[3]),))


def rect(im, x0, y0, x1, y1, c):  # inclusive
    for y in range(y0, y1 + 1):
        for x in range(x0, x1 + 1):
            put(im, x, y, c)


def frame(im, x0, y0, x1, y1, c):
    for x in range(x0, x1 + 1):
        put(im, x, y0, c); put(im, x, y1, c)
    for y in range(y0, y1 + 1):
        put(im, x0, y, c); put(im, x1, y, c)


def sprite(rows, pal):
    h, w = len(rows), max(len(r) for r in rows)
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    for y, r in enumerate(rows):
        for x, ch in enumerate(r):
            if ch in pal:
                im.putpixel((x, y), pal[ch])
    return im


def stamp(im, sp, x, y):
    for sy in range(sp.height):
        for sx in range(sp.width):
            c = sp.getpixel((sx, sy))
            if c[3]:
                put(im, x + sx, y + sy, c)


def value_noise(w, h, cell, rng):
    gw, gh = w // cell + 2, h // cell + 2
    grid = [[rng.random() for _ in range(gw)] for _ in range(gh)]
    out = [[0.0] * w for _ in range(h)]
    for y in range(h):
        for x in range(w):
            gx, gy = x / cell, y / cell
            ix, iy = int(gx), int(gy)
            fx, fy = gx - ix, gy - iy
            fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
            a = grid[iy][ix] * (1 - fx) + grid[iy][ix + 1] * fx
            b = grid[iy + 1][ix] * (1 - fx) + grid[iy + 1][ix + 1] * fx
            out[y][x] = a * (1 - fy) + b * fy
    return out


def shade(c, f):
    return tuple(max(0, min(255, round(c[i] * f))) for i in range(3)) + (c[3],)


def parchment(im, x0, y0, x1, y1, base, edge, rng, burn=6, stains=True):
    w, h = x1 - x0 + 1, y1 - y0 + 1
    n1 = value_noise(w, h, 9, rng)
    n2 = value_noise(w, h, 3, rng)
    for y in range(h):
        for x in range(w):
            d = min(x, y, w - 1 - x, h - 1 - y)
            e = max(0.0, 1 - d / burn) ** 1.6
            v = 0.94 + 0.08 * n1[y][x] + 0.03 * n2[y][x] + rng.uniform(-0.012, 0.012)
            c = tuple(round((base[i] * (1 - e) + edge[i] * e) * v) for i in range(3)) + (255,)
            put(im, x0 + x, y0 + y, tuple(min(255, k) for k in c[:3]) + (255,))
    if stains:  # faint fibres
        for _ in range(w * h // 260):
            x, y = rng.randrange(x0 + 3, x1 - 3), rng.randrange(y0 + 3, y1 - 3)
            ln = rng.randint(2, 5)
            for k in range(ln):
                put(im, x + k, y, shade(base, 0.92) [:3] + (90,))


# ---- shared sprites ----
def leaf_sprites(dark, mid, light):
    pal = {"a": dark, "b": mid, "c": light}
    right = sprite([".bbc...", "abbbccc", ".aab..."], pal)
    diag = sprite(["..bcc", ".bbcc", "abbc.", "aab..", "a...."], pal)
    return {
        "r": right, "l": right.transpose(Image.FLIP_LEFT_RIGHT),
        "u": right.transpose(Image.ROTATE_90), "d": right.transpose(Image.ROTATE_270),
        "ur": diag, "ul": diag.transpose(Image.FLIP_LEFT_RIGHT),
        "dr": diag.transpose(Image.FLIP_TOP_BOTTOM), "dl": diag.transpose(Image.ROTATE_180),
    }


def blossom(gold, light, centre, dark):
    return sprite(["..y..", ".yYy.", "yYoYy", ".yYy.", "..d.."], {"y": gold, "Y": light, "o": centre, "d": dark})




def path_vertical(x0, y0, y1, amp, period, phase=0.0):
    pts = []
    for y in range(y0, y1 + 1):
        pts.append((x0 + round(amp * math.sin((y + phase) * 2 * math.pi / period)), y))
    return pts




def spiral(cx, cy, r0, turns, start, direction=1):
    pts = []
    steps = int(turns * 90)
    for i in range(steps + 1):
        t = i / steps
        a = start + direction * t * turns * 2 * math.pi
        r = r0 * (1 - 0.85 * t)
        p = (round(cx + r * math.cos(a)), round(cy + r * math.sin(a)))
        if not pts or pts[-1] != p:
            pts.append(p)
    return pts


def draw_stem(im, pts, stem, hi=None):
    for x, y in pts:
        put(im, x, y, stem)
        if hi:
            put(im, x + 1, y - 1, hi) if False else None
    if hi:
        for x, y in pts[::3]:
            put(im, x, y - 1, hi) if im.getpixel((x, y - 1))[:3] != stem[:3] else None


def leaves_on(im, pts, leaves, rng, every=7, offset=0, flowers=None, flower_every=0, vertical=True, only_side=None):
    side = 1 if only_side is None else only_side
    for i in range(offset, len(pts), every):
        x, y = pts[i]
        if vertical:
            sp = leaves["ur" if side > 0 else "ul"] if rng.random() < 0.5 else leaves["r" if side > 0 else "l"]
            sx = x + 1 if side > 0 else x - sp.width
            stamp(im, sp, sx, y - sp.height // 2 - 1)
        else:
            sp = leaves["ur" if side > 0 else "dr"]
            stamp(im, sp, x - 1, y - sp.height if side > 0 else y + 1)
        side = -side if only_side is None else only_side
    if flowers is not None and flower_every:
        for i in range(offset + every // 2, len(pts), flower_every):
            x, y = pts[i]
            stamp(im, flowers, x - 2, y - 2)


# ---- art ----

TEX = "textures/tel/lothlorien/book/"

# Book layout (GUI units), shared with make_book_ui.py
BOOK_W, BOOK_H = 344, 214
GUTTER = BOOK_W // 2
INITIAL = (20, 28, 26)            # x, y, size of the drop-cap box (left margin)
BODY = (24, 30, 142, 170)          # x, y, w, h of the left page text column
LIST = (180, 30, 144, 170)         # x, y, w, h of the right page button list (rail just right of it)
BTN_H = 32
NOTE_W, NOTE_H = 220, 196
NOTE_LIST = (22, 30, 172, 156)     # body + buttons column of the note
NOTE_BTN_W = 166

INK = hexc("2a1d0c")
GOLD = hexc("b8901e")


def save(img, out, name, nineslice=None):
    path = out / (TEX + name + ".png")
    path.parent.mkdir(parents=True, exist_ok=True)
    img.save(path)
    if nineslice is not None:
        meta = {"nineslice_size": nineslice, "base_size": list(img.size)}
        path.with_suffix(".json").write_text(json.dumps(meta, indent=2) + "\n", encoding="utf-8", newline="\n")


def sprites():
    lv = leaf_sprites(hexc("3d5a26"), hexc("6f9a3c"), hexc("a8c85a"))
    gl = leaf_sprites(hexc("8a5a0a"), hexc("d8a020"), hexc("f6d46a"))
    bl = blossom(hexc("e8b923"), hexc("fff0a8"), hexc("c0651a"), hexc("6b4a0a"))
    return lv, gl, bl


def side_vine(im, x0, y0, y1, side, rng, phase=0):
    lv, gl, bl = sprites()
    pts = path_vertical(x0, y0, y1, 1.4, 18, phase)
    draw_stem(im, pts, hexc("4a5a22"))
    leaves_on(im, pts, lv, rng, every=8, offset=1, only_side=side)
    leaves_on(im, pts, gl, rng, every=19, offset=5, flowers=bl, flower_every=38, only_side=side)


def rule(im, x0, x1, y):
    _, _, bl = sprites()
    for x in range(x0, x1 + 1):
        put(im, x, y, GOLD)
    stamp(im, bl, (x0 + x1) // 2 - 2, y - 2)


def spread(out):
    rng = random.Random(23)
    W, H, gx = BOOK_W, BOOK_H, GUTTER
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    lea = hexc("2f4a2a")
    n = value_noise(W, H, 4, rng)
    for y in range(H):
        for x in range(W):
            put(im, x, y, shade(lea, 0.9 + 0.2 * n[y][x]))
    frame(im, 0, 0, W - 1, H - 1, hexc("15251a"))
    frame(im, 3, 3, W - 4, H - 4, hexc("b8901e"))
    pg, edge = hexc("f1e6c6"), hexc("c7ae7a")
    parchment(im, 8, 7, gx - 2, H - 9, pg, edge, rng, burn=5)
    parchment(im, gx + 1, 7, W - 9, H - 9, pg, edge, rng, burn=5)
    for y in range(7, H - 8):  # gutter shadow
        for k, a in enumerate((140, 90, 50, 25)):
            put(im, gx - 2 - k, y, (90, 70, 40, a))
            put(im, gx + 1 + k, y, (90, 70, 40, a))
    for k in range(1, 4):  # page stack
        for x in range(9, W - 9):
            put(im, x, H - 9 + k, hexc("e2d5b0") if k % 2 else hexc("b9a57a"))
    side_vine(im, 14, 16, H - 18, -1, rng)
    side_vine(im, W - 14, 16, H - 18, 1, rng, phase=9)
    rule(im, 22, gx - 14, 24)
    rule(im, gx + 12, W - 24, 24)
    for y in range(H - 12, H):  # ribbon
        for x in range(gx + 40, gx + 46):
            put(im, x, y, hexc("a8302a") if x < gx + 45 else hexc("701c18"))
    im.putpixel((gx + 42, H - 1), (0, 0, 0, 0))
    im.putpixel((gx + 43, H - 1), (0, 0, 0, 0))
    save(im, out, "spread")


def note(out):
    rng = random.Random(41)
    W, H = NOTE_W, NOTE_H
    im = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    parchment(im, 0, 0, W - 1, H - 1, hexc("efe2bd"), hexc("b8955c"), rng, burn=7)
    frame(im, 0, 0, W - 1, H - 1, hexc("8a6a3a"))
    for x, y in ((0, 0), (W - 1, 0), (0, H - 1), (W - 1, H - 1)):
        im.putpixel((x, y), (0, 0, 0, 0))
    side_vine(im, 9, 14, H - 14, -1, rng)
    side_vine(im, W - 10, 14, H - 14, 1, rng, phase=7)
    rule(im, 30, W - 31, 22)
    save(im, out, "note")


# The gold M of "Mae govannen": 5x5 blocks of 3x3 pixels.
LETTER_M = ["#...#", "##.##", "#.#.#", "#...#", "#...#"]


def initial_m(out):
    s = INITIAL[2]
    im = Image.new("RGBA", (s, s), (0, 0, 0, 0))
    rect(im, 0, 0, s - 1, s - 1, hexc("2f5a3a"))
    frame(im, 0, 0, s - 1, s - 1, hexc("e8b923"))
    frame(im, 1, 1, s - 2, s - 2, hexc("8a6a12"))
    draw_stem(im, spiral(20, 20, 4, 1.2, 0, 1), hexc("a8c85a"))
    for r, row in enumerate(LETTER_M):
        for c, ch in enumerate(row):
            if ch == "#":
                rect(im, 5 + c * 3, 5 + r * 3, 7 + c * 3, 7 + r * 3, hexc("f6d46a"))
                put(im, 5 + c * 3, 5 + r * 3, hexc("fff6c8"))
    save(im, out, "initial_m")


def button(out, name, w, h, fill=None, edge=None, dots=True):
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    if fill:
        rect(im, 0, 0, w - 1, h - 3, fill)
    if edge:
        frame(im, 0, 0, w - 1, h - 3, edge)
        for x, y in ((0, 0), (w - 1, 0), (0, h - 3), (w - 1, h - 3)):
            im.putpixel((x, y), (0, 0, 0, 0))
    if dots:
        for x in range(2, w - 2, 2):
            put(im, x, h - 1, hexc("b8a27a"))
    save(im, out, name)


def close_x(out):
    im = sprite([
        "...ggggg...", "..g.....g..", ".g.a...a.g.", "g...a.a...g", "g....a....g", "g...a.a...g",
        ".g.a...a.g.", "..g.....g..", "...ggggg..."], {"g": hexc("b8901e"), "a": hexc("5a3a1a")})
    save(im, out, "close")
    hover = sprite([
        "...ggggg...", "..gwwwwwg..", ".gwawwwawg.", "gwwwawawwwg", "gwwwwawwwwg", "gwwwawawwwg",
        ".gwawwwawg.", "..gwwwwwg..", "...ggggg..."], {"g": hexc("e8b923"), "a": hexc("8a2a1a"), "w": hexc("fff6d8")})
    save(hover, out, "close_hover")


def scroll_parts(out):
    rail = Image.new("RGBA", (3, 3), hexc("d9c79a"))
    save(rail, out, "scroll_rail", nineslice=1)
    handle = Image.new("RGBA", (3, 3), hexc("8a6a3a"))
    handle.putpixel((1, 1), hexc("b8901e"))
    save(handle, out, "scroll_handle", nineslice=1)


def icons(out):
    back = sprite([
        "................", "................", "................", "......a.........", ".....ab.........",
        "....abbaaaaaa...", "...abccccccccb..", "..abccccccccccb.", "...abccccccccb..", "....abbaaaaaa...",
        ".....ab.........", "......a.........", "................", "................", "................",
        "................"], {"a": hexc("3d5a26"), "b": hexc("5d8c3a"), "c": hexc("9cc46a")})
    save(back, out, "icon_back")


# The turning leaf: angle from the right page (0) to the left page (180) and opacity, frame by frame. It dissolves while it
# lands, so the words of the new page never blink. Empty first and last frame: see the module text.
LEAF = [(15, 1), (40, 1), (65, 1), (90, 1), (115, 0.9), (140, 0.6), (165, 0.3)]
LEAF_RISE = 10                     # the free edge rises above the book
LEAF_H = BOOK_H + LEAF_RISE
LEAF_FPS = 24


def leaf_frame(page, angle, opacity):
    im = Image.new("RGBA", (BOOK_W, LEAF_H), (0, 0, 0, 0))
    w, h = page.size
    c, lift = math.cos(math.radians(angle)), math.sin(math.radians(angle))
    reach = max(2, round(w * abs(c)))
    side = 1 if c >= 0 else -1
    for k in range(reach + 1 + 6):  # columns from the gutter outwards, then the shadow the leaf throws
        x = GUTTER + side * k
        u = min(1, k / reach)
        top = LEAF_RISE + 7 - round(LEAF_RISE * lift * u * u)
        if k > reach:
            for y in range(LEAF_RISE + 9, LEAF_RISE + 7 + h):
                put(im, x, y, (60, 44, 20, round((70 - 11 * (k - reach)) * lift * opacity)))
            continue
        light = 1 - 0.22 * lift * (1 - 0.5 * u) if side > 0 else 1 - 0.1 * lift * (1 - u)
        for y in range(h):
            col = (122, 98, 58, 255) if k == reach else shade(page.getpixel((min(w - 1, round(u * (w - 1))), y)), light)
            im.putpixel((x, top + y), col[:3] + (round(255 * opacity),))
    return im


def leaves_sheet(out):
    page = Image.new("RGBA", (BOOK_W - 10 - GUTTER, BOOK_H - 15), (0, 0, 0, 0))
    parchment(page, 0, 0, page.width - 1, page.height - 1, hexc("f1e6c6"), hexc("c7ae7a"), random.Random(67), burn=5)
    frames = [None, *LEAF, None]
    for name, mirror in (("leaf_next", False), ("leaf_back", True)):
        sheet = Image.new("RGBA", (BOOK_W * len(frames), LEAF_H), (0, 0, 0, 0))
        for i, f in enumerate(frames):
            if f:
                im = leaf_frame(page, *f)
                sheet.paste(im.transpose(Image.FLIP_LEFT_RIGHT) if mirror else im, (i * BOOK_W, 0))
        save(sheet, out, name)


def art(out):
    spread(out)
    leaves_sheet(out)
    note(out)
    initial_m(out)
    lw = LIST[2]
    button(out, "button", lw, BTN_H)
    button(out, "button_hover", lw, BTN_H, fill=hexc("cfe0a8", 170), edge=hexc("8aa85a"), dots=False)
    button(out, "button_pressed", lw, BTN_H, fill=hexc("b4cc84", 200), edge=hexc("6f8a44"), dots=False)
    button(out, "note_button", NOTE_BTN_W, BTN_H)
    button(out, "note_button_hover", NOTE_BTN_W, BTN_H, fill=hexc("cfe0a8", 170), edge=hexc("8aa85a"), dots=False)
    button(out, "note_button_pressed", NOTE_BTN_W, BTN_H, fill=hexc("b4cc84", 200), edge=hexc("6f8a44"), dots=False)
    close_x(out)
    scroll_parts(out)
    icons(out)


# ---- layout: ui/server_form.json ----

FAMILY = "§t§n§d"   # shared by all our mods' styled forms (identical vanilla-hide binding in every RP)
BOOK = "§m§b§q"     # Lothlorien: the Loremaster's book
NOTE = "§m§n§q"     # Lothlorien: a trader's note
CAP = "§r§c§p§r"    # in front of "Mae govannen": the book draws the gold M
MAE = CAP + "Mae govannen"

HOMES = ["main", "teaching", "task"]   # the pages the book can open on; home n has the title code VARIANT[n]
VARIANT = ["§0", "§1", "§2"]


def page_table():
    """The book's pages: [(id, [slot])], slot = {name, to?, back?, voice?}; `to` = the page a row turns to."""
    src = (SCRIPTS / "renown_rules.js").read_text(encoding="utf-8")
    block = re.search(r"export const LESSONS = \[(.*?)\n\];", src, re.S).group(1)
    kinds = dict(re.findall(r'\{ id: "(\w+)", chapter: \d, kind: "(\w+)"', block))
    assert len(kinds) == block.count("{ id:"), "a lesson row this reader does not understand"

    def row(name, to, **more):
        return {"name": name, "to": to, **more}

    def lesson(i):
        return row("lesson_" + i, "lesson_" + i, voice=True)
    tasks, lore = [i for i in kinds if kinds[i] != "lore"], [i for i in kinds if kinds[i] == "lore"]
    back = row("back", "main", back=True)
    return [
        ("main", [row("task", "task"), row("teaching", "teaching"), row("earlier", "earlier"),
                  row("offer", "offer", voice=True), lesson("harmony"), {"name": "farewell"}]),
        ("teaching", [*map(lesson, tasks + lore), row("earlier", "earlier"), back]),
        ("earlier", [*map(lesson, kinds), back]),
        ("task", [{"name": "done"}, row("set_aside", "abandon"), back]),
        ("abandon", [row("keep", "task", back=True), {"name": "set_aside"}]),
        ("offer", [{"name": "accept"}, row("not_now", "main", back=True)]),
        # a lesson is opened from the chapter, from the earlier lessons or (Uneasy) from the main page; one Back is shown
        *[("lesson_" + i, [{"name": "take" if i in tasks else "learn"},
                           *[row("back_" + to, to, back=True) for to in ("teaching", "earlier", "main")]])
          for i in kinds],
    ]


def pages_js(pages):
    rows = ["  {{ id: {}, slots: [{}] }},".format(json.dumps(pid), ", ".join(
        "{ name: " + json.dumps(s["name"]) + (", to: " + json.dumps(s["to"]) if "to" in s else "") + " }"
        for s in slots)) for pid, slots in pages]
    return ("// Generated by tools/make_loremaster_book.py: do not edit. The pages of the Loremaster's book in form order.\n"
            "// A slot with `to` turns the page inside the form; any other slot is a real button (docs/design/elven_inhabitants.md 3).\n"
            "export const PAGES = [\n" + "\n".join(rows) + "\n];\n"
            "// The pages the book can open on: title code digit = index.\n"
            "export const HOMES = " + json.dumps(HOMES) + ";\n")


INK = [0.16, 0.11, 0.05]
TITLE = [0.18, 0.29, 0.16]
COLL = {"binding_type": "collection", "binding_collection_name": "form_buttons"}
TL = {"anchor_from": "top_left", "anchor_to": "top_left"}


def has(prop, marker):
    return "(not (({} - '{}') = {}))".format(prop, marker, prop)


def visible_if(prop, expr):
    return [{"binding_name": prop}, {"binding_type": "view", "source_property_name": expr,
                                     "target_property_name": "#visible"}]


def title_label(marker, **place):
    return {"type": "label", "color": TITLE, "shadow": False, "text_alignment": "center", "layer": 3, "text": "#text",
            "bindings": [{"binding_name": "#title_text"},
                         {"binding_type": "view", "target_property_name": "#text",
                          "source_property_name": "((#title_text - '{}') - '{}')".format(FAMILY, marker)}],
            **place}


def scroll(x, y, w, h, content):
    return {"type": "panel", "size": [w, h], "offset": [x, y], **TL, "layer": 3, "controls": [
        {"scroll@server_form.tel_lothlorien_scroll": {"size": ["100%", "100%"], "$scrolling_content": content}}]}


def button_list(button, label="tel_lothlorien_empty"):
    return {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL,
            "factory": {"name": "buttons", "control_ids": {
                "button": "@server_form." + button, "label": "@server_form." + label,
                "header": "@server_form.tel_lothlorien_empty", "divider": "@server_form.tel_lothlorien_empty"}},
            "collection_name": "form_buttons",
            "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#collection_length"}]}


def shown_if_text():
    """A slot of the book is there only when the script gave it a text."""
    return [{"binding_name": "#form_button_text", "binding_name_override": "#tl_slot_text", **COLL},
            {"binding_type": "view", "source_property_name": "(not (#tl_slot_text = ''))",
             "target_property_name": "#visible"}]


PAGE_SOUND = "item.book.page_turn"                # the vanilla book's page buttons use it the same way
VOICE_SOUND = "tel_lothlorien.voice.explain"      # volume as voice_rules.js MENU
TOGGLE_FACES = {"$" + state + "_control": "server_form.tel_lothlorien_row" + ("_hover" if state.endswith("hover") else "")
                for state in ("unchecked", "checked", "unchecked_hover", "checked_hover", "unchecked_locked",
                              "checked_locked", "unchecked_locked_hover", "checked_locked_hover")}


def toggle(v, name, index, home, **more):
    """UI-only radio toggle of a variant's page group. The home toggle has its own index (`home`), selected at open."""
    return {name + "@common.toggle": {
        "size": ["100%", "100%"], "$toggle_name": "tl_book_pages_{}".format(v), "$radio_toggle_group": True,
        "$toggle_group_forced_index": index, "$toggle_group_default_selected": home,
        "$toggle_default_state": index == home, **more}}


def any_selected(names):
    """Visible while any of these toggles is selected (the game tracks the selection per toggle, not per index)."""
    binds = [{"binding_type": "view", "source_control_name": n, "source_property_name": "#toggle_state",
              "target_property_name": "#tl_s{}".format(j)} for j, n in enumerate(names)]
    return binds + [{"binding_type": "view", "target_property_name": "#visible", "source_property_name":
                     "({})".format(" or ".join("#tl_s{}".format(j) for j in range(len(names))))}]


def book_variant(v, pages, defs):
    """The whole book opening on page HOMES[v]; named parts go into `defs`."""
    ids = [pid for pid, _ in pages]
    home, group = len(ids), "tl_book_{}_".format(v)
    rows = [(pid, s) for pid, slots in pages for s in slots if "to" in s]
    name = lambda pid, s: group + pid + "__" + s["name"]
    controls, entry = [{"home": {"type": "panel", "size": [1, 1], **TL, "controls": [toggle(
        v, group + "home", home, home, **{k: "server_form.tel_lothlorien_empty" for k in TOGGLE_FACES},
        **{"$default_focus_precedence": 1})]}}], 0
    for pid, slots in pages:
        part = "tel_lothlorien_book_{}_{}".format(v, pid)
        if pid == "main":
            words = "server_form.tel_lothlorien_book_words"
        else:
            words = "server_form." + part + "_words"
            defs[part + "_words"] = {
                "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL,
                "collection_name": "form_buttons", "controls": [
                    {"pad_top": {"type": "panel", "size": ["100%", 1]}},
                    {"text": {"type": "label", "collection_index": entry, "size": ["100% - 2px", "default"], "color": INK,
                              "shadow": False, "text": "#form_button_text",
                              "bindings": [{"binding_name": "#form_button_text", **COLL}]}},
                    {"pad_bottom": {"type": "panel", "size": ["100%", 4]}}]}
            entry += 1
        items = []
        for s in slots:
            if "to" in s:
                # Starting focus draws the hover look: at open it stays on the invisible home toggle (precedence 1).
                items.append({"row_" + s["name"]: {
                    "type": "panel", "size": [LIST[2], BTN_H], "collection_index": entry, "bindings": shown_if_text(),
                    "controls": [
                        toggle(v, name(pid, s), ids.index(s["to"]), home, **TOGGLE_FACES,
                               sound_name=VOICE_SOUND if s.get("voice") else PAGE_SOUND,
                               sound_volume=0.7 if s.get("voice") else 1.0,
                               **{"$default_focus_precedence": 0 if pid == HOMES[v] else 2}),
                        {"content@server_form.tel_lothlorien_slot_content": {"layer": 3}}]}})
            else:
                button = form_button(LIST[2], "button")
                button["collection_index"] = entry
                button["bindings"] = button["bindings"] + shown_if_text()
                items.append({"act_" + s["name"] + "@common.button": button})
            entry += 1
        defs[part + "_choices"] = {
            "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL,
            "collection_name": "form_buttons", "controls": items}
        sources = [name(p, s) for p, s in rows if s["to"] == pid] + ([group + "home"] if pid == HOMES[v] else [])
        controls.append({"page_" + pid: {
            "type": "panel", "size": ["100%", "100%"], "bindings": any_selected(sources), "controls": [
                {"words": scroll(BODY[0], BODY[1], BODY[2], BODY[3], words)},
                {"choices": scroll(LIST[0], LIST[1], LIST[2] + 5, LIST[3], "server_form." + part + "_choices")}]}})
    controls.append({"leaves": {"type": "panel", "size": ["100%", "100%"], "layer": 60, "controls": [
        {"leaf_{}@server_form.tel_lothlorien_leaf".format(i): {
            "texture": TEX + ("leaf_back" if s.get("back") else "leaf_next"), "bindings": any_selected([name(p, s)])}}
        for i, (p, s) in enumerate(rows)]}})
    return {"variant_{}".format(v): {
        "type": "panel", "size": ["100%", "100%"], "layer": 2,
        "bindings": visible_if("#title_text", has("#title_text", BOOK + VARIANT[v])), "controls": controls}}


def form_button(width, face):
    return {"$pressed_button_name": "button.form_button_click", "size": [width, BTN_H],
            "bindings": [{"binding_type": "collection_details", "binding_collection_name": "form_buttons"}],
            "controls": [
                {"default@server_form.tel_lothlorien_face": {"$face": TEX + face}},
                {"hover@server_form.tel_lothlorien_face": {"$face": TEX + face + "_hover"}},
                {"pressed@server_form.tel_lothlorien_face": {"$face": TEX + face + "_pressed", "$text_offset": [24, 0]}}]}


def build(rp, pages):
    out = Path(rp) / "ui/server_form.json"
    # Everything after "Mae govannen" and its punctuation; a body without the greeting stays as it is.
    below = "(((#form_text - '{0}, ') - '{0}. ') - '{0}')".format(MAE)
    beside = [("comma", MAE + ", ", "ae govannen,"), ("stop", MAE + ". ", "ae govannen."), ("bare", None, "ae govannen")]
    beside_controls = []
    for name, cut, text in beside:
        if cut:
            cond = has("#form_text", cut)
        else:  # neither punctuation case
            cond = "({} and ((#form_text - '{}, ') = #form_text) and ((#form_text - '{}. ') = #form_text))".format(
                has("#form_text", MAE), MAE, MAE)
        beside_controls.append({"beside_" + name: {
            "type": "label", "size": [BODY[2] - INITIAL[2] - 8, 10], **TL, "offset": [INITIAL[2] + 3, INITIAL[2] - 7],  # glyph rows 19..25 end on the square's last row (owner, 2026-12-15)
            "color": INK, "shadow": False, "text": text, "bindings": visible_if("#form_text", cond)}})
    parts = {}
    defs = {
        "namespace": "server_form",
        "long_form": {"modifications": [{"array_name": "bindings", "operation": "insert_back", "value": [
            {"binding_name": "#title_text"},
            {"binding_type": "view", "source_property_name": "((#title_text - '{}') = #title_text)".format(FAMILY),
             "target_property_name": "#visible"}]}]},
        "main_screen_content": {"modifications": [{"array_name": "controls", "operation": "insert_back", "value": [
            {"tel_lothlorien_book_factory": {"type": "panel", "factory": {
                "name": "server_form_factory", "control_ids": {"long_form": "@server_form.tel_lothlorien_book"}}}},
            {"tel_lothlorien_note_factory": {"type": "panel", "factory": {
                "name": "server_form_factory", "control_ids": {"long_form": "@server_form.tel_lothlorien_note"}}}}]}]},

        "tel_lothlorien_book": {
            "type": "panel", "size": [BOOK_W, BOOK_H], "layer": 4,
            "bindings": visible_if("#title_text", has("#title_text", BOOK)),
            "controls": [
                {"spread": {"type": "image", "texture": TEX + "spread", "size": [BOOK_W, BOOK_H], "layer": 1}},
                {"title": title_label(BOOK, size=[GUTTER - 10, 10], offset=[8, 12], **TL)},
                *[book_variant(v, pages, parts) for v in range(len(HOMES))],
                {"close@server_form.tel_lothlorien_close": {"anchor_from": "top_right", "anchor_to": "top_right",
                                                         "offset": [-12, 9]}},
            ]},
        "tel_lothlorien_book_words": {
            "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL, "controls": [
                {"pad_top": {"type": "panel", "size": ["100%", 1]}},
                # The text below starts 10 (one line) under the greeting, so all rows are evenly spaced.
                {"cap": {"type": "panel", "size": ["100%", INITIAL[2] + 3],
                         "bindings": visible_if("#form_text", has("#form_text", MAE)),
                         "controls": [{"initial": {"type": "image", "texture": TEX + "initial_m",
                                                   "size": [INITIAL[2], INITIAL[2]], **TL, "layer": 2}},
                                      *beside_controls]}},
                {"text": {"type": "label", "size": ["100% - 2px", "default"], "color": INK, "shadow": False,
                          "text": "#text", "bindings": [
                              {"binding_name": "#form_text"},
                              {"binding_type": "view", "source_property_name": below, "target_property_name": "#text"}]}},
                {"pad_bottom": {"type": "panel", "size": ["100%", 4]}}]},
        **{"tel_lothlorien_row" + end: {"type": "image", "texture": TEX + "button" + end} for end in ("", "_hover")},
        "tel_lothlorien_leaf_turn": {"anim_type": "flip_book", "initial_uv": [0, 0], "frame_count": len(LEAF) + 2,
                                     "frame_step": BOOK_W, "fps": LEAF_FPS, "looping": False, "easing": "linear",
                                     "wait_until_rendered_to_play": True},
        "tel_lothlorien_leaf": {"type": "image", "size": [BOOK_W, LEAF_H], "uv_size": [BOOK_W, LEAF_H], **TL,
                                "offset": [0, -LEAF_RISE], "uv": "@server_form.tel_lothlorien_leaf_turn",
                                "disable_anim_fast_forward": True},

        "tel_lothlorien_note": {
            "type": "panel", "size": [NOTE_W, NOTE_H], "layer": 4,
            "bindings": visible_if("#title_text", has("#title_text", NOTE)),
            "controls": [
                {"page": {"type": "image", "texture": TEX + "note", "size": [NOTE_W, NOTE_H], "layer": 1}},
                {"title": title_label(NOTE, size=[NOTE_W - 40, 10], offset=[20, 9], **TL)},
                {"content": scroll(NOTE_LIST[0], NOTE_LIST[1], NOTE_LIST[2], NOTE_LIST[3],
                                   "server_form.tel_lothlorien_note_content")},
                {"close@server_form.tel_lothlorien_close": {"anchor_from": "top_right", "anchor_to": "top_right",
                                                         "offset": [-8, 7]}},
            ]},
        "tel_lothlorien_note_content": {
            "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL, "controls": [
                {"pad_top": {"type": "panel", "size": ["100%", 1]}},
                {"text": {"type": "label", "size": ["100% - 2px", "default"], "color": INK, "shadow": False,
                          "text": "#form_text"}},
                {"gap": {"type": "panel", "size": ["100%", 6]}},
                {"choices": {"type": "panel", "size": ["100%", "100%c"], "controls": [
                    {"list@server_form.tel_lothlorien_note_choices": {}}]}}]},
        "tel_lothlorien_note_choices": button_list("tel_lothlorien_note_button"),
        "tel_lothlorien_empty": {"type": "panel", "size": [0, 0]},
        "tel_lothlorien_note_button@common.button": form_button(NOTE_BTN_W, "note_button"),

        "tel_lothlorien_face": {
            "type": "image", "texture": "$face", "size": ["100%", "100%"],
            "controls": [{"content@server_form.tel_lothlorien_slot_content": {}}]},
        "tel_lothlorien_slot_content": {
            "type": "panel", "size": ["100%", "100%"], "$text_offset|default": [24, -1],
            "controls": [
                {"icon": {"type": "image", "size": [16, 16], "anchor_from": "left_middle", "anchor_to": "left_middle",
                          "offset": [4, -1], "layer": 1, "bindings": [
                              {"binding_name": "#form_button_texture", "binding_name_override": "#texture", **COLL},
                              {"binding_name": "#form_button_texture_file_system",
                               "binding_name_override": "#texture_file_system", **COLL},
                              {"binding_type": "view",
                               "source_property_name": "(not ((#texture = '') or (#texture = 'loading')))",
                               "target_property_name": "#visible"}]}},
                {"label": {"type": "label", "size": ["100% - 28px", "default"], "max_size": ["100% - 28px", 30],
                           "anchor_from": "left_middle", "anchor_to": "left_middle", "offset": "$text_offset",
                           "color": INK, "shadow": False, "layer": 1, "text": "#form_button_text",
                           "bindings": [{"binding_name": "#form_button_text", **COLL}]}}]},
        "tel_lothlorien_close@common.button": {
            "$pressed_button_name": "button.menu_exit", "size": [11, 9], "layer": 5,
            "controls": [
                {"default": {"type": "image", "texture": TEX + "close"}},
                {"hover": {"type": "image", "texture": TEX + "close_hover"}},
                {"pressed": {"type": "image", "texture": TEX + "close_hover"}}]},
        "tel_lothlorien_scroll_rail": {"type": "image", "texture": TEX + "scroll_rail", "size": [3, "100%"], "layer": 3},
        "tel_lothlorien_scroll_handle": {"type": "image", "texture": TEX + "scroll_handle", "size": [3, "100%"],
                                     "layer": 4},
        "tel_lothlorien_scroll@common.scrolling_panel": {
            "$show_background": False,
            "$scroll_size": [3, "100%"], "$scrolling_pane_size": ["100% - 5px", "100%"],
            "$scrolling_pane_offset": [0, 0], "$scroll_bar_right_padding_size": [0, 0],
            "$scroll_track_image_control": "server_form.tel_lothlorien_scroll_rail",
            "$scroll_box_mouse_image_control": "server_form.tel_lothlorien_scroll_handle",
            "$scroll_box_touch_image_control": "server_form.tel_lothlorien_scroll_handle",
            "$allow_scroll_even_when_content_fits": False},
    }
    defs.update(parts)
    out.parent.mkdir(parents=True, exist_ok=True)
    # compact: three copies of the book (one per opening page) would fill megabytes with indents
    out.write_text(json.dumps(defs, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def main():
    art(RP)
    pages = page_table()
    build(RP, pages)
    (SCRIPTS / "loremaster_pages.js").write_text(pages_js(pages), encoding="utf-8", newline="\n")


if __name__ == "__main__":
    main()
