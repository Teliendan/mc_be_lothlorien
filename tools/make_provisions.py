"""Deterministic 16px salve, filled/empty Miruvor skins, venison and Lembas icons.

Run with python -B tools/make_provisions.py. Shapes are pixel polygons; material
ramps and intentional folds/cut marks supply detail without random texture noise.
"""
from pathlib import Path
import argparse
from PIL import Image, ImageDraw

OUT = Path(__file__).resolve().parents[1] / 'lothlorien_rp/textures/tel/lothlorien/items'
CREAM = ['#75614b', '#ab9068', '#c7ae83', '#dfcca1', '#f1e3ba', '#fff2d0']
GOLD = ['#614027', '#966034', '#bb813c', '#d9ab52', '#edcf7b', '#fff0b2']
LEAF = ['#263e38', '#375c46', '#527952', '#77965e', '#a3b97b', '#d2d8a0']
RAW = ['#522a39', '#793445', '#9c4052', '#bc5664', '#d97c80', '#eeaaa0']
COOKED = ['#422824', '#653a2b', '#895037', '#ad7148', '#ce9864', '#e9bd87']
LEATHER = ['#49372d', '#6b4936', '#916442', '#b38655', '#cfa774', '#e4c99a']


class Canvas:
    def __init__(self):
        self.im = Image.new('RGBA', (16, 16))

    def shape(self, points, ramp, light=0):
        mask = Image.new('1', (16, 16))
        ImageDraw.Draw(mask).polygon(points, fill=1)
        x0, y0, x1, y1 = mask.getbbox()
        for y in range(y0, y1):
            for x in range(x0, x1):
                if not mask.getpixel((x, y)):
                    continue
                edge = any(not (0 <= xx < 16 and 0 <= yy < 16) or not mask.getpixel((xx, yy))
                           for xx, yy in ((x-1,y),(x+1,y),(x,y-1),(x,y+1)))
                value = 4.8 - (x-x0)*1.7/max(1,x1-x0-1) - (y-y0)*2.3/max(1,y1-y0-1) + light
                if edge:
                    value -= 1.5 if x > (x0+x1)/2 or y > (y0+y1)/2 else .6
                self.dot(x, y, ramp[max(0, min(len(ramp)-1, round(value)))])

    def dot(self, x, y, colour):
        ImageDraw.Draw(self.im).point((x,y), fill=colour)

    def line(self, points, colour, width=1):
        ImageDraw.Draw(self.im).line(points, fill=colour, width=width)

    def save(self, name):
        assert self.im.size == (16,16)
        assert set(self.im.getchannel('A').getdata()) <= {0,255}
        assert self.im.getbbox() and all(0 < n < 16 for n in self.im.getbbox()[:2])
        assert self.im.getbbox()[2] < 16 and self.im.getbbox()[3] < 16
        self.im.save(OUT / (name+'.png'))


def salve():
    c = Canvas()
    # Low glass jar with a wide mouth and a wide cork lid: a salve is taken with the fingers (owner's pick B, 2026-12-15).
    # g glint, l light, m mid, k dark glass; p..t cork light to dark; 0..5 LEAF ramp.
    colours = {'g': '#e5f7f5', 'l': '#b5d8e4', 'm': '#86adc8', 'k': '#577fa9',
               'p': LEATHER[5], 'q': LEATHER[4], 'r': LEATHER[3], 's': LEATHER[2], 't': LEATHER[1],
               **{str(i): colour for i, colour in enumerate(LEAF)}}
    rows = [   # 10 x 10: about the size of the vanilla bottles beside it
        "....pqqqrrss....",
        "....rrrsssst....",
        "...gllmmmmmkk...",
        "....l433321k....",
        "...l54433321k...",
        "...l54343221k...",
        "...l44332211k...",
        "...m33222110k...",
        "...m22111000k...",
        "....mmkkkkkk....",
    ]
    for y, row in enumerate(rows, 5):
        for x, key in enumerate(row):
            if key != '.':
                c.dot(x, y, colours[key])
    c.save('athelas_salve')
    return c.im


def miruvor():
    c = Canvas()
    # Asymmetric shoulder, narrow spout and a folded leather belly.
    c.line([(9,4),(12,5),(13,7),(12,9)], LEATHER[1])
    c.shape([(8,2),(10,2),(10,4),(8,5)], GOLD)
    c.shape([(7,4),(10,4),(10,6),(12,8),(12,11),(10,14),(5,14),(3,12),(3,9),(5,6),(7,6)], LEATHER)
    c.line([(8,4),(10,4)], GOLD[4])
    c.line([(4,10),(4,12),(6,13),(9,13),(11,11)], LEATHER[0])
    c.line([(5,8),(5,10)], LEATHER[5])
    c.line([(10,8),(10,11),(9,12)], LEATHER[2])
    # Precious cordial's emblem: small gold leaf on the skin, no fake glass.
    c.shape([(7,7),(9,8),(9,9),(7,11),(6,9)], GOLD, .6)
    c.line([(7,10),(8,8)], GOLD[5])
    c.dot(6,12,LEATHER[4]); c.dot(8,13,LEATHER[3])
    c.save('miruvor')
    return c.im


def empty_miruvor_skin():
    c = Canvas()
    # Same gold neck, leather strap and leaf badge as the full skin. The emptied
    # belly collapses into a narrow, asymmetric hanging fold instead of a bulge.
    c.line([(9,4),(12,5),(13,7),(12,10),(10,12)], LEATHER[1])
    c.shape([(8,2),(10,2),(10,4),(8,5)], GOLD)
    c.shape([(7,4),(10,4),(10,6),(9,8),(10,10),(10,13),
             (8,14),(6,12),(5,9),(6,7),(7,6)], LEATHER)
    c.line([(8,4),(10,4)], GOLD[4])
    c.line([(7,6),(6,8),(6,10),(8,13)], LEATHER[1])
    c.line([(7,7),(7,9),(9,12)], LEATHER[4])
    c.line([(9,7),(8,10),(9,13)], LEATHER[0])
    c.line([(6,8),(7,10)], LEATHER[5])
    # The familiar badge folds with the leather rather than floating over it.
    c.line([(8,8),(8,9),(7,10)], GOLD[3])
    c.dot(8,8,GOLD[5])
    c.dot(7,9,GOLD[4])
    c.dot(8,12,LEATHER[3])
    c.save('empty_miruvor_skin')
    return c.im


def venison(cooked=False):
    c = Canvas()
    # Narrow rib chop, ivory shank below a triangular cut (not a beef slab).
    c.shape([(4,10),(6,11),(5,12),(4,14),(2,14),(2,12),(3,12)], CREAM)
    c.dot(3,13,CREAM[5])
    ramp = COOKED if cooked else RAW
    c.shape([(7,3),(10,3),(13,5),(13,8),(11,10),(7,12),(4,11),(3,9),(4,6)], ramp)
    c.line([(4,7),(5,5),(8,4),(10,4),(12,5)], COOKED[4] if cooked else CREAM[4])
    c.line([(4,10),(7,11),(10,10),(12,8)], ramp[1])
    if cooked:
        c.line([(6,6),(8,7)], COOKED[0]); c.line([(9,5),(11,6)], COOKED[1])
        c.line([(7,9),(9,8)], COOKED[0])
        c.line([(5,8),(6,9)], COOKED[5])
        c.dot(10,7,COOKED[4])
    else:
        c.line([(5,8),(7,7),(8,8),(10,6)], RAW[5])
        c.line([(7,10),(9,9),(10,9)], RAW[4])
        c.dot(5,6,RAW[5]); c.dot(11,7,RAW[2])
    c.save('venison_cooked' if cooked else 'venison_raw')
    return c.im


# Lembas set (owner's picks, 2026-12-15): a-f CREAM, A-F GOLD, 0-5 LEAF, x/y the pale crust. Light from the top left.
LEMBAS_KEYS = {**dict(zip('abcdef', CREAM)), **dict(zip('ABCDEF', GOLD)), **dict(zip('012345', LEAF)),
               'x': '#dfb878', 'y': '#caa05c'}


def lembas(name, rows):
    c = Canvas()
    assert len(rows) == 16 and all(len(row) == 16 for row in rows), name
    for y, row in enumerate(rows):
        for x, key in enumerate(row):
            if key != '.':
                c.dot(x, y, LEMBAS_KEYS[key])
    c.save(name)
    return c.im


def dough():
    # Kneaded ball with one crease.
    return lembas('lembas_dough', [
        '................',
        '................',
        '................',
        '.....deeeed.....',
        '...defffeeddc...',
        '..deffeeeeeddc..',
        '..effeeeeecddc..',
        '.defeeeeecdeddb.',
        '.deeeeeccdeeddb.',
        '.deeecccdeeddcb.',
        '.ddeeeeeeeeddcb.',
        '..ddeeeeedddcb..',
        '..cdddddddcccb..',
        '...bccccccbbb...',
        '.....bbbbaa.....',
        '................',
    ])


def cake():
    # Square waybread with rounded corners and a stamped Mallorn leaf.
    return lembas('lembas_cake', [
        '................',
        '....yxxxxyyy....',
        '..yxffeeeeeeyC..',
        '..xfeeeeeeDDeC..',
        '.yffeeeeDCDDeyC.',
        '.xfeeeeDDCCDedB.',
        '.xfeeeDCCDDDedB.',
        '.xeeeDDCDCDeedB.',
        '.yeeeDCDDDeeedB.',
        '.yeeeCDDDeeeddB.',
        '.yeeCeeeeeeedCB.',
        '.CeCeeeeeedddBA.',
        '..CeddddddddCA..',
        '...CCBBBBBBBA...',
        '................',
        '................',
    ])


def wrapped():
    # The same cake, half covered by one folded Mallorn leaf: dark fold edge, raised midrib.
    return lembas('lembas_wrapped', [
        '................',
        '....yxxxxyyy....',
        '..2xffeeeeeeyC..',
        '..52eeeeeeDDeC..',
        '.5552eeeDCDDeyC.',
        '.54452eDDCCDedB.',
        '.544452CCDDDedB.',
        '.4444342DCDeedB.',
        '.53433342DeeedB.',
        '.4423333331eddB.',
        '.43422332231dCB.',
        '.4334311222220A.',
        '..333233112112..',
        '..222221221120..',
        '...1111111010...',
        '................',
    ])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--only', choices=['empty-miruvor-skin'], help='Regenerate only the separate empty skin icon.')
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    if args.only:
        empty_miruvor_skin()
        print('Wrote empty Miruvor skin icon')
    else:
        salve(); miruvor(); empty_miruvor_skin(); venison(); venison(True); dough(); cake(); wrapped()
        print('Wrote eight provision icons')


if __name__ == '__main__':
    main()
