"""Loremaster book and traders' note: art (textures/ui/lothlorien_book/) and the layout (ui/server_form.json).
Design: proposal B "Illuminated book", owner's pick 2026-12-14, accepted in game 2026-12-15 (docs/design/elven_inhabitants.md 3).
1 texture pixel = 1 GUI unit; fixed-size images are drawn at their texture size, stretched ones get a nine-slice .json.

    python -B tools/make_loremaster_book.py        (from the mod folder; writes into lothlorien_rp)

Form contract with loremaster.js: the title starts with the family marker FAMILY, then BOOK (Loremaster) or NOTE
(trader), then a readable title. Body = the Loremaster's words (left page); buttons = the choices (right page). A
greeting body starts with CAP + "Mae govannen" (Sindarin, the same in every language, followed by ", " or ". "): the
book draws the gold initial M with "ae govannen," beside it and sets everything after it below at full width. Any
other body starts at the top of the page. Without this file the same form reads as a plain dialog (the markers are
formatting codes, so they never show). Overkill's PDA uses the same FAMILY marker and hide binding, so both packs
can be active together.
"""
import json
import math
import random
from pathlib import Path

from PIL import Image

RP = Path(__file__).resolve().parents[1] / "lothlorien_rp"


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

TEX = "textures/ui/lothlorien_book/"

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
    book = sprite([
        "................", "................", "..aaaaa..aaaaa..", ".abbbbba.abbbbba", ".abccccbabccccba",
        ".abcggcbabcddcba", ".abccccbabccccba", ".abcggcbabcddcba", ".abccccbabccccba", ".abcgycbabcddcba",
        ".abccccbabccccba", ".abbbbbbabbbbbba", ".aaaaaaaaaaaaaaa", "........r.......", "........r.......",
        "................"], {"a": hexc("3b2a14"), "b": hexc("7a5a2e"), "c": hexc("efe3c0"), "g": hexc("5d8c3a"),
                               "y": hexc("e8b923"), "d": hexc("a89a7a"), "r": hexc("b0302a")})
    scroll = sprite([
        "................", "..aaaaaaaaaaa...", ".abbbbbbbbbbba..", ".abaaaaaaaaaba..", "..acccccccccca..",
        "..acddddddddca..", "..accccccccca...", "..acdddddddca...", "..accccccccca...", "..acddddcccca...",
        "..accccccggca...", "..accccccgyga...", ".abaaaaaaaaaba..", ".abbbbbbbbbbba..", "..aaaaaaaaaaa...",
        "................"], {"a": hexc("4a3519"), "b": hexc("9c7a44"), "c": hexc("efe3c0"), "d": hexc("8f826a"),
                               "g": hexc("4f7f34"), "y": hexc("e8b923")})
    leaf = sprite([
        "................", "..........aa....", ".........abba...", "........abccba..", ".......abccyba..",
        "......abccyyba..", ".....abccyyba...", "....abccyyba....", "...abccyyba.....", "...abcyyba......",
        "..abcyba........", "..abyba.........", "..aaba..........", ".s.aa...........", "s...............",
        "................"], {"a": hexc("6b4a10"), "b": hexc("c98d1c"), "c": hexc("f2c94c"), "y": hexc("ffe9a0"),
                               "s": hexc("6b5a3a")})
    back = sprite([
        "................", "................", "................", "......a.........", ".....ab.........",
        "....abbaaaaaa...", "...abccccccccb..", "..abccccccccccb.", "...abccccccccb..", "....abbaaaaaa...",
        ".....ab.........", "......a.........", "................", "................", "................",
        "................"], {"a": hexc("3d5a26"), "b": hexc("5d8c3a"), "c": hexc("9cc46a")})
    for name, img in (("icon_teaching", book), ("icon_kin", scroll), ("icon_farewell", leaf), ("icon_back", back)):
        save(img, out, name)


def art(out):
    spread(out)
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
        {"scroll@server_form.lothlorien_scroll": {"size": ["100%", "100%"], "$scrolling_content": content}}]}


def button_list(button, label="lothlorien_empty"):
    return {"type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL,
            "factory": {"name": "buttons", "control_ids": {
                "button": "@server_form." + button, "label": "@server_form." + label,
                "header": "@server_form.lothlorien_empty", "divider": "@server_form.lothlorien_empty"}},
            "collection_name": "form_buttons",
            "bindings": [{"binding_name": "#form_button_contents", "binding_name_override": "#collection_length"}]}


def form_button(width, face):
    return {"$pressed_button_name": "button.form_button_click", "size": [width, BTN_H],
            "bindings": [{"binding_type": "collection_details", "binding_collection_name": "form_buttons"}],
            "controls": [
                {"default@server_form.lothlorien_face": {"$face": TEX + face}},
                {"hover@server_form.lothlorien_face": {"$face": TEX + face + "_hover"}},
                {"pressed@server_form.lothlorien_face": {"$face": TEX + face + "_pressed", "$text_offset": [24, 0]}}]}


def build(rp):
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
            "type": "label", "size": [BODY[2] - INITIAL[2] - 8, 10], **TL, "offset": [INITIAL[2] + 3, 13],  # glyph rows 13..19 end on the letter's last row (5 + 4*3 + 2 = 19)
            "color": INK, "shadow": False, "text": text, "bindings": visible_if("#form_text", cond)}})
    defs = {
        "namespace": "server_form",
        "long_form": {"modifications": [{"array_name": "bindings", "operation": "insert_back", "value": [
            {"binding_name": "#title_text"},
            {"binding_type": "view", "source_property_name": "((#title_text - '{}') = #title_text)".format(FAMILY),
             "target_property_name": "#visible"}]}]},
        "main_screen_content": {"modifications": [{"array_name": "controls", "operation": "insert_back", "value": [
            {"lothlorien_book_factory": {"type": "panel", "factory": {
                "name": "server_form_factory", "control_ids": {"long_form": "@server_form.lothlorien_book"}}}},
            {"lothlorien_note_factory": {"type": "panel", "factory": {
                "name": "server_form_factory", "control_ids": {"long_form": "@server_form.lothlorien_note"}}}}]}]},

        "lothlorien_book": {
            "type": "panel", "size": [BOOK_W, BOOK_H], "layer": 4,
            "bindings": visible_if("#title_text", has("#title_text", BOOK)),
            "controls": [
                {"spread": {"type": "image", "texture": TEX + "spread", "size": [BOOK_W, BOOK_H], "layer": 1}},
                {"title": title_label(BOOK, size=[GUTTER - 10, 10], offset=[8, 12], **TL)},
                {"words": scroll(BODY[0], BODY[1], BODY[2], BODY[3], "server_form.lothlorien_book_words")},
                {"choices": scroll(LIST[0], LIST[1], LIST[2] + 5, LIST[3], "server_form.lothlorien_book_choices")},
                {"close@server_form.lothlorien_close": {"anchor_from": "top_right", "anchor_to": "top_right",
                                                         "offset": [-12, 9]}},
            ]},
        "lothlorien_book_words": {
            "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL, "controls": [
                {"pad_top": {"type": "panel", "size": ["100%", 1]}},
                {"cap": {"type": "panel", "size": ["100%", INITIAL[2] + 4],
                         "bindings": visible_if("#form_text", has("#form_text", MAE)),
                         "controls": [{"initial": {"type": "image", "texture": TEX + "initial_m",
                                                   "size": [INITIAL[2], INITIAL[2]], **TL, "layer": 2}},
                                      *beside_controls]}},
                {"text": {"type": "label", "size": ["100% - 2px", "default"], "color": INK, "shadow": False,
                          "text": "#text", "bindings": [
                              {"binding_name": "#form_text"},
                              {"binding_type": "view", "source_property_name": below, "target_property_name": "#text"}]}},
                {"pad_bottom": {"type": "panel", "size": ["100%", 4]}}]},
        "lothlorien_book_choices": button_list("lothlorien_book_button"),
        "lothlorien_book_button@common.button": form_button(LIST[2], "button"),

        "lothlorien_note": {
            "type": "panel", "size": [NOTE_W, NOTE_H], "layer": 4,
            "bindings": visible_if("#title_text", has("#title_text", NOTE)),
            "controls": [
                {"page": {"type": "image", "texture": TEX + "note", "size": [NOTE_W, NOTE_H], "layer": 1}},
                {"title": title_label(NOTE, size=[NOTE_W - 40, 10], offset=[20, 9], **TL)},
                {"content": scroll(NOTE_LIST[0], NOTE_LIST[1], NOTE_LIST[2], NOTE_LIST[3],
                                   "server_form.lothlorien_note_content")},
                {"close@server_form.lothlorien_close": {"anchor_from": "top_right", "anchor_to": "top_right",
                                                         "offset": [-8, 7]}},
            ]},
        "lothlorien_note_content": {
            "type": "stack_panel", "orientation": "vertical", "size": ["100%", "100%c"], **TL, "controls": [
                {"pad_top": {"type": "panel", "size": ["100%", 1]}},
                {"text": {"type": "label", "size": ["100% - 2px", "default"], "color": INK, "shadow": False,
                          "text": "#form_text"}},
                {"gap": {"type": "panel", "size": ["100%", 6]}},
                {"choices": {"type": "panel", "size": ["100%", "100%c"], "controls": [
                    {"list@server_form.lothlorien_note_choices": {}}]}}]},
        "lothlorien_note_choices": button_list("lothlorien_note_button"),
        "lothlorien_empty": {"type": "panel", "size": [0, 0]},
        "lothlorien_note_button@common.button": form_button(NOTE_BTN_W, "note_button"),

        "lothlorien_face": {
            "type": "image", "texture": "$face", "size": ["100%", "100%"], "$text_offset|default": [24, -1],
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
        "lothlorien_close@common.button": {
            "$pressed_button_name": "button.menu_exit", "size": [11, 9], "layer": 5,
            "controls": [
                {"default": {"type": "image", "texture": TEX + "close"}},
                {"hover": {"type": "image", "texture": TEX + "close_hover"}},
                {"pressed": {"type": "image", "texture": TEX + "close_hover"}}]},
        "lothlorien_scroll_rail": {"type": "image", "texture": TEX + "scroll_rail", "size": [3, "100%"], "layer": 3},
        "lothlorien_scroll_handle": {"type": "image", "texture": TEX + "scroll_handle", "size": [3, "100%"],
                                     "layer": 4},
        "lothlorien_scroll@common.scrolling_panel": {
            "$show_background": False,
            "$scroll_size": [3, "100%"], "$scrolling_pane_size": ["100% - 5px", "100%"],
            "$scrolling_pane_offset": [0, 0], "$scroll_bar_right_padding_size": [0, 0],
            "$scroll_track_image_control": "server_form.lothlorien_scroll_rail",
            "$scroll_box_mouse_image_control": "server_form.lothlorien_scroll_handle",
            "$scroll_box_touch_image_control": "server_form.lothlorien_scroll_handle",
            "$allow_scroll_even_when_content_fits": False},
    }
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(defs, indent=2, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")


def main():
    art(RP)
    build(RP)


if __name__ == "__main__":
    main()
