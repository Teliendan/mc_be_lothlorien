"""Deterministic worn gifts: integer cubes and exactly one face texel per model unit.

Run python -B tools/make_worn_gifts.py. Balance comes from scripts/gift_rules.js.
Final owner selection: B4-v2 broad-clasp belt, C2-v2 cloak mesh,
green with a gold hem and a flat hood hanging on the back (2026-12-15),
with the hooded inventory icon D.
"""
import json
import subprocess
from pathlib import Path
from PIL import Image, ImageDraw
from json_io import write_json
from block_fmt import FMT

ROOT = Path(__file__).resolve().parents[1]
BP, RP = ROOT / 'lothlorien_bp', ROOT / 'lothlorien_rp'
RULES = json.loads(subprocess.check_output([
    'node', '--input-type=module', '-e',
    "import {CLOAK,BELT} from './lothlorien_bp/scripts/gift_rules.js';console.log(JSON.stringify({CLOAK,BELT}));"
], cwd=ROOT, text=True))


def write(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    write_json(path, value)


def item(name, components):
    write(BP / f'items/{name}.json', {
        'format_version': FMT, 'minecraft:item': {
            'description': {'identifier': f'tel_lothlorien:{name}', 'menu_category': {'category': 'equipment'}},
            'components': {'minecraft:icon': f'tel_lothlorien:{name}', 'minecraft:rarity': 'rare', 'minecraft:max_stack_size': 1, **components},
        },
    })


# Hooded cloak, owner's pick D (2026-12-15): 0-6 green folds dark to light, w-z gold hem dark to light, P/Q silver brooch.
CLOAK_ICON_COLOURS = {
    '0': '#1f352e', '1': '#2d4a3c', '2': '#3d6049', '3': '#52735b', '4': '#6b8c6b', '5': '#8aa67f', '6': '#abc097',
    'w': '#7d7148', 'x': '#a09363', 'y': '#c6ba86', 'z': '#e6dcae', 'P': '#f4fbf6', 'Q': '#a6bdc0',
}
CLOAK_ICON = [
    '................',
    '.....45543......',
    '....5554432.....',
    '....54100132....',
    '....51000012....',
    '...5541001321...',
    '...6554PQ3221...',
    '..65543Qx32211..',
    '..655420013221..',
    '..654420013211..',
    '.65543200332110.',
    '.65443200332110.',
    '.65443200332110.',
    '.zyyxx2002xxwww.',
    '...yxx....xww...',
    '................',
]


def cloak_icon():
    im = Image.new('RGBA', (16, 16))
    for y, row in enumerate(CLOAK_ICON):
        assert len(row) == 16, row
        for x, key in enumerate(row):
            if key != '.':
                im.putpixel((x, y), tuple(bytes.fromhex(CLOAK_ICON_COLOURS[key][1:])) + (255,))
    return im


def icons():
    cloak = cloak_icon()
    belt = belt_icon()
    for name, image in [('elven_cloak', cloak), ('silver_belt', belt)]:
        target = RP / f'textures/tel/lothlorien/items/{name}.png'
        target.parent.mkdir(parents=True, exist_ok=True)
        image.save(target)


TEAL = ['#203e43', '#355c60', '#527b80', '#91aeaa']
SILVER = ['#465e69', '#78929a', '#a6bdc0', '#e3eee8']


def belt_icon():
    im = Image.new('RGBA', (16, 16))
    d = ImageDraw.Draw(im)
    ramp = SILVER
    d.rectangle((2, 6, 13, 10), fill=ramp[1])
    d.line([(2, 6), (13, 6)], fill=ramp[3])
    d.line([(2, 7), (13, 7)], fill=ramp[2])
    d.line([(2, 10), (13, 10)], fill=ramp[0])
    clasp = SILVER
    d.rectangle((6, 5, 9, 11), fill=clasp[2])
    d.line([(6, 5), (9, 5)], fill=clasp[3])
    d.rectangle((7, 7, 8, 9), fill=TEAL[1])
    d.line([(6, 11), (9, 11)], fill=clasp[0])
    d.line([(7, 4), (8, 4)], fill=SILVER[3])
    d.line([(5, 8), (10, 8)], fill=SILVER[3])
    d.line([(7, 12), (8, 12)], fill=SILVER[2])
    return im


# Worn cloak (owner 2026-12-15): the icon's green and gold, shaded folds, a hood hanging flat on the back.
CLOAK_GREEN = ['#1a2e28', '#263e34', '#33523f', '#41664c', '#52735b', '#688a68', '#83a37d', '#a3bc98']
CLOAK_GOLD = ['#7d7148', '#a09363', '#c6ba86', '#e6dcae']
CAPE_FOLDS = [0, 1.0, .3, -1.0, .9, .1, -1.1, .5, 0]     # per column, deeper towards the hem
SHOULDER_FOLDS = [.3, .5, 0, -.5, .2, 0, -.5, .2, -.3]
# The hood seen from behind, 1 texel = 1 unit: digits CLOAK_GREEN, w-z CLOAK_GOLD (rim). One cube, 1 unit thick, per
# run of equal rows; no opening is modelled (owner: one pixel thick, no black space inside).
HOOD = [
    'zzyyyyxxw',
    '766545543',
    '.7654543.',
    '.6643453.',
    '.5643442.',
    '..64343..',
    '..53332..',
    '...432...',
]
HOOD_TOP = 22     # flush with the top of the cape


def pick(ramp, value):
    return tuple(bytes.fromhex(ramp[max(0, min(len(ramp)-1, round(value)))][1:])) + (255,)


def hood_parts():
    """(first row, rows, width) of each hood cube."""
    parts = []
    for y, row in enumerate(HOOD):
        width = len(row.strip('.'))
        if parts and parts[-1][2] == width:
            parts[-1][1] += 1
        else:
            parts.append([y, 1, width])
    return parts


def cloak_face(w, h, role, face):
    im = Image.new('RGBA', (w, h))
    front_back = face in ('north', 'south')
    for y in range(h):
        for x in range(w):
            t = y/max(1, h-1)
            value = {'up': 6, 'down': 1}.get(face, 5.2-2.8*t if role == 'cape' else 5.6-1.4*t)
            if face in ('east', 'west'): value -= 1
            colour = None
            if role == 'cape' and front_back:
                value += CAPE_FOLDS[x]*(.45+t)
                # The hood casts a short shadow on the cape right below it.
                above = HOOD[y-1] if 0 < y <= len(HOOD) else '.'*w
                here = HOOD[y] if y < len(HOOD) else '.'*w
                if face == 'south' and here[x] == '.' and above[x] != '.':
                    value -= 1.6
                if x in (0, w-1) or y == h-1:
                    colour = pick(CLOAK_GOLD, 2.6-1.3*t-(x == w-1)*.6)
            elif role == 'lapel' and front_back:
                if x in (0, w-1): colour = pick(CLOAK_GOLD, 2 if x == 0 else 1)
                elif face == 'north': value -= .4+t
            elif role == 'shoulder':
                if front_back: value += SHOULDER_FOLDS[x]
                elif face == 'up': value += -1 if y in (0, h-1) else .4 if x < 4 else -.2
            elif role == 'clasp':
                colour = pick(SILVER, 3 if y == 0 else 2 if y < h-1 else 0)
                if face == 'north' and y == 1: colour = pick(CLOAK_GREEN, 3)
            elif role.startswith('hood'):
                first = int(role[4:])
                if face == 'south':
                    key = HOOD[first+y].strip('.')[x]
                    colour = pick(CLOAK_GOLD, 'wxyz'.index(key)) if key in 'wxyz' else pick(CLOAK_GREEN, int(key))
                elif first == 0 and (face == 'up' or y == 0):
                    colour = pick(CLOAK_GOLD, 2 if face == 'up' else 1)
                elif face != 'up':
                    value = 4.4-.3*(first+y) if face != 'down' else 1
            im.putpixel((x, y), colour or pick(CLOAK_GREEN, value))
    return im


def paint_face(w, h, role, face, kind):
    """Broad shade clusters and whole-texel ornament; no noise or swatch scaling."""
    if kind == 'cloak':
        return cloak_face(w, h, role, face)
    ramp = trim = SILVER
    im = Image.new('RGBA', (w, h))
    for y in range(h):
        for x in range(w):
            shade = 2 if y < max(1, h//3) else 1
            if face == 'up': shade = 3
            elif face == 'down': shade = 0
            elif face in ('east', 'south'): shade = max(0, shade-1)
            im.putpixel((x, y), tuple(bytes.fromhex(ramp[shade][1:]))+(255,))
    d = ImageDraw.Draw(im)
    if role == 'clasp':
        d.rectangle((0, 0, w-1, h-1), fill=trim[2])
        d.line([(0, 0), (w-1, 0)], fill=trim[3])
        d.line([(0, h-1), (w-1, h-1)], fill=trim[0])
        if w >= 3 and h >= 3: d.point((w//2, h//2), fill=TEAL[1])
        elif face in ('north', 'south') and h >= 3:
            d.line([(0, h//2), (w-1, h//2)], fill=TEAL[1])
    if role == 'band' and face in ('north', 'south'):
        d.line([(0, 0), (w-1, 0)], fill=ramp[3])
    return im


class SurfaceSheet:
    """Pack actual face-sized patches. 64px is atlas capacity, not detail density."""
    def __init__(self):
        self.image = Image.new('RGBA', (64, 64))
        self.x = self.y = self.row = 0

    def face(self, size, role, face, kind):
        w, h = size
        assert all(isinstance(v, int) and v > 0 for v in size)
        if self.x + w > 64:
            self.x = 0; self.y += self.row + 1; self.row = 0
        assert self.y + h <= 64, 'material sheet too small'
        tile = paint_face(w, h, role, face, kind)
        assert tile.getchannel('A').getextrema() == (255, 255), 'unpainted face texel'
        uv = {'uv': [self.x, self.y], 'uv_size': [w, h]}
        self.image.paste(tile, (self.x, self.y))
        self.x += w + 1; self.row = max(self.row, h)
        return uv

    def cube(self, origin, size, role, kind):
        w, h, depth = size
        assert all(isinstance(v, int) and v > 0 for v in size)
        dimensions = {'north': (w, h), 'south': (w, h), 'east': (depth, h),
                      'west': (depth, h), 'up': (w, depth), 'down': (w, depth)}
        return {'origin': origin, 'size': size,
                'uv': {f: self.face(dim, role, f, kind) for f, dim in dimensions.items()}}


def validate_density(cubes, image):
    for c in cubes:
        assert all(isinstance(v, int) and v > 0 for v in c['size'])
        assert not c.get('inflate', 0) and 'scale' not in c
        w, h, depth = c['size']
        sizes = {'north': [w, h], 'south': [w, h], 'east': [depth, h],
                 'west': [depth, h], 'up': [w, depth], 'down': [w, depth]}
        for face, dimensions in sizes.items():
            uv = c['uv'][face]
            assert uv['uv_size'] == dimensions, f'{face}: must be one texel per unit'
            x, y = uv['uv']; a, b = dimensions
            assert image.crop((x, y, x+a, y+b)).getchannel('A').getextrema() == (255, 255)


def design(kind):
    sheet = SurfaceSheet()
    make = lambda origin, size, role: sheet.cube(origin, size, role, kind)
    if kind == 'cloak':
        cubes = [make([-4.5, 20.5, -2.5], [9, 3, 5], 'shoulder'),
                 make([-4.5, 2, 2.5], [9, 20, 1], 'cape'),
                 make([-4.5, 17, -3.5], [3, 5, 1], 'lapel'),
                 make([1.5, 17, -3.5], [3, 5, 1], 'lapel'),
                 make([-1, 19, -3.5], [2, 3, 1], 'clasp')]
        cubes += [make([-width/2, HOOD_TOP-first-rows, 3.5], [width, rows, 1], f'hood{first}')
                  for first, rows, width in hood_parts()]
    else:
        # Hollow band; center x=0, band/buckle center y=14.5. No inflated UVs.
        cubes = [make([-4.5, 13.5, -3], [9, 2, 1], 'band'),
                 make([-1.5, 13, -4], [3, 3, 1], 'clasp'),
                 make([-4.5, 13.5, 2], [9, 2, 1], 'band'),
                 make([-4.5, 13.5, -2], [1, 2, 4], 'band'),
                 make([3.5, 13.5, -2], [1, 2, 4], 'band')]
    validate_density(cubes, sheet.image)
    return cubes, sheet.image


def mesh(name, cubes):
    anchor, bone = f'{name}_anchor', f'{name}_mesh'
    write(RP / f'models/entity/{name}.geo.json', {
        'format_version': '1.16.0', 'minecraft:geometry': [{
            'description': {'identifier': f'geometry.tel_lothlorien.{name}', 'texture_width': 64, 'texture_height': 64,
                            'visible_bounds_width': 2, 'visible_bounds_height': 3, 'visible_bounds_offset': [0, 1, 0]},
            # Scale only the visible child, never the owner-bound anchor. Each
            # attachable has its own names so independent hide gates stay local.
            'bones': [
                {'name': anchor, 'binding': "'body'", 'pivot': [0, 24, 0]},
                {'name': bone, 'parent': anchor, 'pivot': [0, 24, 0], 'cubes': cubes},
            ],
        }],
    })
    hide = f'animation.tel_lothlorien.{name}.hide_first_person'
    write(RP / f'animations/{name}.animation.json', {
        'format_version': '1.8.0', 'animations': {hide: {'loop': True, 'bones': {bone: {'scale': 0}}}},
    })
    write(RP / f'attachables/{name}.json', {
        'format_version': '1.10.0', 'minecraft:attachable': {'description': {
            'identifier': f'tel_lothlorien:{name}',
            'materials': {'default': 'entity_alphatest', 'enchanted': 'entity_alphatest_glint'},
            'textures': {'default': f'textures/tel/lothlorien/models/{name}', 'enchanted': 'textures/misc/enchanted_item_glint'},
            'geometry': {'default': f'geometry.tel_lothlorien.{name}'},
            'animations': {'hide_first_person': hide},
            'scripts': {'animate': [{'hide_first_person': 'c.is_first_person || query.is_invisible' if name == 'elven_cloak' else 'c.is_first_person'}],
                        **({'parent_setup': 'variable.is_holding_left = 0.0;'} if name == 'silver_belt' else {})},
            'render_controllers': ['controller.render.item_default'],
        }},
    })


def main():
    # Bedrock 1.26.52 rejects wearable.dispensable despite the docs listing it.
    item('elven_cloak', {
        'minecraft:wearable': {'slot': 'slot.armor.chest', 'protection': RULES['CLOAK']['armor']},
        'minecraft:durability': {'max_durability': RULES['CLOAK']['durability']},
        'minecraft:enchantable': {'slot': 'armor_torso', 'value': RULES['CLOAK']['enchantability']},
        'minecraft:repairable': {'repair_items': [
            {'items': [RULES['CLOAK']['item']], 'repair_amount': 'context.other->query.remaining_durability'},
            {'items': [RULES['CLOAK']['repairMaterial']],
             'repair_amount': f"query.max_durability * {RULES['CLOAK']['repairFraction']}"},
        ]},
    })
    item('silver_belt', {
        'minecraft:allow_off_hand': True,
        'minecraft:wearable': {'slot': 'slot.weapon.offhand'},
    })
    icons()
    for name, kind in [('elven_cloak', 'cloak'), ('silver_belt', 'belt')]:
        cubes, texture = design(kind)
        mesh(name, cubes)
        target = RP / f'textures/tel/lothlorien/models/{name}.png'
        target.parent.mkdir(parents=True, exist_ok=True)
        texture.save(target)
    print('Generated selected B4-v2 belt and C2-v2 cloak at 1 texel/unit; hooded cloak icon D.')


if __name__ == '__main__':
    main()
