"""Generates the unicorn (mobs/unicorn.md): behaviour entity, client entity, geometry, animations, animation controllers,
render controller and texture.

    python -B mods/lothlorien/tools/make_unicorn.py

Output (overwritten every run): lothlorien_bp/entities/unicorn.json, lothlorien_rp/entity/unicorn.entity.json,
lothlorien_rp/models/entity/unicorn.geo.json, lothlorien_rp/animations/unicorn.animation.json,
lothlorien_rp/animation_controllers/unicorn.animation_controllers.json, lothlorien_rp/render_controllers/unicorn.render_controllers.json, lothlorien_rp/textures/tel/lothlorien/entity/unicorn/unicorn.png.

Body = the vanilla horse (geometry.horse.v3, white horse texture, walk/look animations) with the saddle, bridle, bags and
mule ears left out and a three-step horn added on the head; the coat is tinted pearl, mane and tail lilac. Reads the
vanilla files from reference/vanilla/current (git-ignored; rebuild with tools/refresh_vanilla_ref.ps1).
Not seen in game yet. Flight and lure come from tools/wildlife_wariness.py (LM-01: each player judged by their own Harmony band tag,
no script poll); the groups state_wild, lure, offer_wait, state_alarmed and bonded are the unicorn's whole state machine.
"""
import json
import sys
from pathlib import Path
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wildlife_wariness as table  # noqa: E402
from block_fmt import FMT  # noqa: E402

MOD = Path(__file__).resolve().parents[1]
BP, RP = MOD / "lothlorien_bp", MOD / "lothlorien_rp"
VANILLA_RP = MOD.parents[1] / "reference" / "vanilla" / "current" / "resource_packs" / "vanilla"
ID = "tel_lothlorien:unicorn"
ELANOR = "tel_lothlorien:elanor"
SEAT = [0.0, 1.1, -0.2]  # blocks; +z is forward (the vanilla horse's seat)
OFFER_WAIT_SECONDS = 10  # = OFFER_GAP_TICKS / 20 in scripts/unicorn_rules.js (tests/unicorn_luring.mjs checks they agree)


def write(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf-8", newline="\n")


# ---------------------------------------------------------------- behaviour entity
# Flight: one avoid_mob_type in state_wild, every player judged by their own band tag (tools/wildlife_wariness.py; a Guest and an
# Uneasy player are both fled from at 13/6, only a Friend may come close, and only while holding Elanor).
# The Elanor lure is vanilla tempt, the same goal as the deer's working corn lure (priority 4, below the flight at 3). It lives in
# its own group `lure`, present from spawn while no offer wait runs and the unicorn is neither alarmed nor bonded; a player of a
# worse band who holds Elanor is fled from at the table distance (owner 2026-11-11: come-and-flee accepted). The wait is the native
# group tel_lothlorien:offer_wait (a 10 s non-looping timer): the script triggers offer_taken on an accepted offer (property offer_ready
# false, lure off, wait on) and the timer's offer_ready event ends it. The alarm group has its own minecraft:timer, so an alarm
# removes the wait (and sets offer_ready true) rather than let two timers share one entity. The pause counts loaded time (owner
# 2026-11-11, LM-05). Owner 2026-10-26: works in Survival (earlier "ignores Elanor" retests were in Creative).
WILD, LURE, ALARMED, WAIT = "tel_lothlorien:state_wild", "tel_lothlorien:lure", "tel_lothlorien:state_alarmed", "tel_lothlorien:offer_wait"
LURE_GROUP = {"minecraft:behavior.tempt": table.tempt("unicorn")}


def groups(*names):
    return {"component_groups": list(names)}


def prop(name, value):
    return {"test": "bool_property", "domain": f"tel_lothlorien:{name}", "value": value}


# The offer is only open to a Friend of Lothlorien (scripts/unicorn.js checks it); the interact entry just gives the prompt
# to every player holding Elanor.
OFFER = {
    "minecraft:interact": {
        "interactions": [
            {
                "on_interact": {
                    "filters": {
                        "all_of": [
                            {"test": "is_family", "subject": "other", "value": "player"},
                            {"test": "has_equipment", "domain": "hand", "subject": "other", "value": ELANOR},
                        ]
                    }
                },
                "use_item": False,
                "swing": True,
                "cooldown": 1,
                "interact_text": "action.interact.tel_lothlorien.offer_elanor",
            }
        ]
    }
}


def state_events():
    events = {}
    # alarm: flight from every player for 20 s (the group's own timer); the offer pause ends, so offer_ready is free again
    events["tel_lothlorien:alarm"] = {
        "set_property": {"tel_lothlorien:alarmed": True, "tel_lothlorien:offer_ready": True},
        "remove": groups(WILD, LURE, WAIT, ALARMED),
        "add": groups(ALARMED),
    }
    # back to wild unless bonded; the lure only when the pause is over (offer_ready was set by the alarm, a tick or more ago)
    events["tel_lothlorien:alarm_over"] = {"sequence": [
        {"set_property": {"tel_lothlorien:alarmed": False}, "remove": groups(WILD, LURE, ALARMED)},
        {"filters": prop("tame", False), "add": groups(WILD)},
        {"filters": {"all_of": [prop("tame", False), prop("offer_ready", True)]}, "add": groups(LURE)},
    ]}
    events["tel_lothlorien:lure_on"] = {"sequence": [{"filters": {"all_of": [prop("alarmed", False), prop("tame", False)]}, "add": groups(LURE)}]}
    # An accepted, non-final offer starts the pause; offer_ready (the timer's time_down_event) ends it. An offer to an alarmed
    # unicorn starts none (the alarm timer owns the entity then; the alarm already set offer_ready true).
    events["tel_lothlorien:offer_taken"] = {"sequence": [{
        "filters": prop("alarmed", False),
        "set_property": {"tel_lothlorien:offer_ready": False},
        "remove": groups(LURE),
        "add": groups(WAIT),
    }]}
    events["tel_lothlorien:offer_ready"] = {"sequence": [
        {"set_property": {"tel_lothlorien:offer_ready": True}, "remove": groups(WAIT)},
        {"trigger": "tel_lothlorien:lure_on"},  # lure_on's filter does not read offer_ready (a property set above is visible next tick)
    ]}
    events["minecraft:entity_spawned"] = {"add": groups(WILD, LURE)}
    # The bond: the script sets the owner. A bonded unicorn flees nobody and is not lured: wild and lure go (an alarmed one keeps
    # the alarm group until alarm_over, which adds nothing to a bonded unicorn).
    events["tel_lothlorien:become_tame"] = {"sequence": [
        {"set_property": {"tel_lothlorien:tame": True}, "add": groups("tel_lothlorien:bonded")},
        {"filters": prop("alarmed", False), "remove": groups(WILD, LURE)},
    ]}
    return events


def behaviour_entity():
    groups = {
        WILD: {"minecraft:behavior.avoid_mob_type": table.wild_avoid("unicorn"), **OFFER},  # the script refuses by band
        LURE: LURE_GROUP,
        "tel_lothlorien:offer_wait": {"minecraft:timer": {"time": {"min": OFFER_WAIT_SECONDS, "max": OFFER_WAIT_SECONDS}, "looping": False,
                                                      "time_down_event": {"event": "tel_lothlorien:offer_ready", "target": "self"}}},
        ALARMED: {"minecraft:behavior.avoid_mob_type": table.alarmed_avoid(), "minecraft:timer": {
            "time": {"min": 20, "max": 20}, "looping": False, "time_down_event": {"event": "tel_lothlorien:alarm_over", "target": "self"}}},
        # Bonded to a player: rideable by its owner without a saddle (scripts/unicorn.js keeps everyone else off), the best
        # horse's jump, never despawns. No saddle slot, no armor slot, not leashable.
        "tel_lothlorien:bonded": {
            "minecraft:is_tamed": {},
            "minecraft:persistent": {},
            "minecraft:healable": {"force_use": False, "items": [{"item": "tel_lothlorien:elanor", "heal_amount": 2}]},
            "minecraft:rideable": {
                "seat_count": 1,
                "family_types": ["player"],
                "interact_text": "action.interact.mount",
                "seats": [{"position": SEAT}],
            },
            "minecraft:behavior.player_ride_tamed": {},
            "minecraft:can_power_jump": {},
            "minecraft:input_ground_controlled": {},
            # a ridden horse steps up a full block (a custom mount only gets the default 0.5625 without this)
            "minecraft:variable_max_auto_step": {"base_value": 1.0625, "controlled_value": 1.0625, "jump_prevented_value": 0.5625},
        },
    }
    components = {
        "minecraft:type_family": {"family": ["tel_lothlorien_unicorn", "mob"]},
        "minecraft:collision_box": {"width": 1.4, "height": 1.6},
        # the best horse: top health, top speed, top jump (vanilla ranges are 15-30, 0.1125-0.3375, 0.4-1.0)
        "minecraft:health": {"value": 30, "max": 30},
        "minecraft:movement": {"value": 0.3375},
        "minecraft:horse.jump_strength": {"value": 1.0},
        "minecraft:navigation.walk": {"can_path_over_water": True, "avoid_water": True, "avoid_damage_blocks": True, "using_door_annotation": True},
        "minecraft:movement.basic": {},
        "minecraft:jump.static": {},
        "minecraft:physics": {},
        "minecraft:pushable_by_entity": {},
        "minecraft:pushable_by_block": {},
        "minecraft:breathable": {"total_supply": 15, "suffocate_time": 0},
        "minecraft:hurt_on_condition": {"damage_conditions": [{"filters": {"test": "in_lava", "subject": "self"}, "cause": "lava", "damage_per_tick": 4}]},
        # Fall damage like the horse, whose reduction the engine codes for horses only: max jump (about 5.3-5.9 blocks) costs nothing,
        # a real fall still hurts, about half. Same mechanism as the vanilla camel (damage_modifier -4).
        "minecraft:damage_sensor": {"triggers": {"cause": "fall", "deals_damage": "yes", "damage_multiplier": 0.5, "damage_modifier": -3}},
        "minecraft:nameable": {},
        "minecraft:is_hidden_when_invisible": {},
        "minecraft:despawn": {"despawn_from_distance": {}},
        "minecraft:conditional_bandwidth_optimization": {},
        "minecraft:ambient_sound_interval": {"value": 12, "range": 20, "event_name": "ambient"},
        "minecraft:behavior.float": {"priority": 0, "chance_per_tick_to_float": 0.0, "time_under_water_to_dismount_passengers": 2.0},
        "minecraft:buoyant": {"base_buoyancy": 1.0, "apply_gravity": False, "can_auto_step_from_liquid": True,
                              "movement_type": "bobbing", "liquid_blocks": ["minecraft:water", "minecraft:flowing_water", "minecraft:lava", "minecraft:flowing_lava"]},
        "minecraft:behavior.panic": {"priority": 1, "speed_multiplier": 1.8},
        "minecraft:behavior.random_stroll": {"priority": 6, "speed_multiplier": 0.7},
        "minecraft:behavior.look_at_player": {"priority": 7, "look_distance": 6, "probability": 0.02},
        "minecraft:behavior.random_look_around": {"priority": 8},
    }
    return {
        "format_version": FMT,
        "minecraft:entity": {
            "description": {
                "identifier": ID,
                "spawn_category": "creature",
                "is_spawnable": True,
                "is_summonable": True,
                "properties": {
                    "tel_lothlorien:alarmed": {"type": "bool", "default": False, "client_sync": False},
                    "tel_lothlorien:tame": {"type": "bool", "default": False, "client_sync": False},
                    "tel_lothlorien:offer_ready": {"type": "bool", "default": True, "client_sync": False},
                    "tel_lothlorien:trust": {"type": "int", "range": [0, 3], "default": 0, "client_sync": False},
                },
            },
            "component_groups": groups,
            "components": components,
            "events": state_events(),
        },
    }


# ---------------------------------------------------------------- client side
KEEP = {"Body", "Tail", "LegBL", "LegBR", "LegFL", "LegFR", "Neck", "Head", "Muzzle", "EarL", "EarR", "Mane"}
# three stepped boxes, each a little further forward (-z) and 3, 3, 2 high: a horn leaning over the muzzle. uv in a free
# patch of the horse texture (rows 2-5, left of the head faces).
HORN = [
    ("HornA", [-0.5, 33, -10.0], [1, 3, 1], [0, 2]),
    ("HornB", [-0.5, 36, -10.5], [1, 3, 1], [5, 2]),
    ("HornC", [-0.5, 39, -11.0], [1, 2, 1], [10, 2]),
]


def geometry():
    src = json.loads((VANILLA_RP / "models/entity/horse_v3.geo.json").read_text(encoding="utf-8"))["geometry.horse.v3"]
    bones = [b for b in src["bones"] if b["name"] in KEEP]
    head = next(b for b in bones if b["name"] == "Head")
    head_pivot = head["pivot"]
    for name, origin, size, uv in HORN:
        bones.append({"name": name, "parent": "Head", "pivot": head_pivot, "cubes": [{"origin": origin, "size": size, "uv": uv}]})
    geo = dict(src)
    geo["bones"] = bones
    return {"format_version": "1.10.0", "geometry.tel_lothlorien.unicorn": {k: v for k, v in geo.items()}}


# The engine feeds stand_anim, eat_anim and shake_tail only to the vanilla horse family, so the unicorn works them out itself:
# - leap: `stand_anim` runs up while it rises in the air under a rider (a power jump; a step up a block keeps it on the ground, and a
#   wild one hops without rearing) and back down before it lands. query.is_jumping is not used: the docs do not say it covers a power jump.
# - graze: standing idle with nobody on its back, it lowers its head for 9 of every 45 seconds, each unicorn at its own time. Animation
#   only: it has no eat_block goal, so no grass turns to dirt (owner, 2026-12-16).
GRAZE_EVERY, GRAZE_FOR = 45, 9
GRAZE_DEGREES = 85.0
GRAZING = ("!query.has_rider && query.is_alive && query.is_on_ground && !query.is_in_water && query.modified_move_speed < 0.05"
           f" && math.mod(query.life_time + variable.graze_offset, {GRAZE_EVERY}.0) > {GRAZE_EVERY - GRAZE_FOR}.0")
LEAPING = "query.has_rider && !query.is_on_ground && !query.is_in_water && query.vertical_speed > 1.0"


def approach(name, condition, up, down):
    """The vanilla horse's easing of eat_anim, for any 0..1 variable."""
    v = f"variable.{name}"
    return (f"{v} = math.clamp({v} + (({condition}) ? ((1.0 - {v}) * {up} + 0.05) : -{v} * {down} - 0.05) * query.delta_time * 20.0, 0.0, 1.0);")


# The leap turns the body about the point under the rider instead of the hind legs (the vanilla rearing, 45 degrees about the hips, lifts
# the back through the rider; the vanilla horse's engine code moves the rider, a custom mount's seat stays put). The hind legs drop
# below their standing height, which only shows in the air. 25 degrees keep the withers below the rider's lap.
LEAP_DEGREES = 25.0
BACK_HEIGHT = 21  # top of the body box


def leap(body_pivot):
    angle = f"({LEAP_DEGREES} * variable.stand_anim)"
    up, ahead = BACK_HEIGHT - body_pivot[1], round(body_pivot[2] + SEAT[2] * 16, 2)  # rider's point from the pivot: above, in front (-z)
    return {"loop": True, "bones": {
        "body": {
            "rotation": [f"-{LEAP_DEGREES} * variable.stand_anim", 0.0, 0.0],
            "position": [0.0, f"{up} - {up} * math.cos{angle} - {ahead} * math.sin{angle}",
                         f"-{ahead} + {ahead} * math.cos{angle} - {up} * math.sin{angle}"],
        },
        "neck": {"rotation": ["15.0 * variable.stand_anim", 0.0, 0.0]},
        "legfl": {"rotation": ["(-50.0 + math.cos(query.life_time * 690.0) * 20.0) * variable.stand_anim", 0.0, 0.0]},
        "legfr": {"rotation": ["(-50.0 - math.cos(query.life_time * 690.0) * 20.0) * variable.stand_anim", 0.0, 0.0]},
        "legbl": {"rotation": ["45.0 * variable.stand_anim", 0.0, 0.0]},
        "legbr": {"rotation": ["45.0 * variable.stand_anim", 0.0, 0.0]},
    }}


def animation():
    src = json.loads((VANILLA_RP / "animations/horse_v3.animation.json").read_text(encoding="utf-8"))["animations"]
    out = {}
    for key in ("walk", "look_at_player", "eat"):
        anim = json.loads(json.dumps(src[f"animation.horse.v3.{key}"]))
        anim["bones"] = {b: v for b, v in anim["bones"].items() if not b.startswith("bag")}
        # query.head_y_rotation takes a clamp in degrees only for the vanilla horse family; any other entity must pass 0 (unclamped, so the head can swing right round while ridden: clamp it ourselves)
        anim["bones"] = json.loads(json.dumps(anim["bones"]).replace("query.head_y_rotation(20)", "math.clamp(query.head_y_rotation(0), -20.0, 20.0)"))
        out[f"animation.tel_lothlorien.unicorn.{key}"] = anim
    # the horse lowers its neck 110 degrees; with the horn on its brow that buries muzzle and horn in the grass, so less
    eat = out["animation.tel_lothlorien.unicorn.eat"]["bones"]["neck"]["rotation"]
    assert "110.0" in eat[0]
    eat[0] = eat[0].replace("110.0", f"{GRAZE_DEGREES}")
    body = next(b for b in geometry()["geometry.tel_lothlorien.unicorn"]["bones"] if b["name"] == "Body")
    out["animation.tel_lothlorien.unicorn.leap"] = leap(body["pivot"])
    # A slow swish, now and then a quick flick (the vanilla shake is 57 degrees and only on a hurt or fed horse), streaming at speed and in a leap.
    out["animation.tel_lothlorien.unicorn.tail"] = {"loop": True, "bones": {"tail": {"rotation": [
        "math.min(query.modified_move_speed, 1.0) * 25.0 + variable.stand_anim * 30.0 + math.sin(query.life_time * 60.0 + variable.graze_offset * 8.0) * 2.0",
        "math.sin(query.life_time * 75.0 + variable.graze_offset * 8.0) * 5.0"
        " + math.pow(math.max(0.0, math.sin(query.life_time * 41.0 + variable.graze_offset * 8.0)), 24.0) * math.sin(query.life_time * 700.0) * 25.0",
        0.0]}}}
    # a snort every few seconds at a gallop (controller gallop_breath)
    out["animation.tel_lothlorien.unicorn.gallop_breath"] = {"loop": True, "animation_length": 5.0, "sound_effects": {"3.0": {"effect": "breathe"}}}
    return {"format_version": "1.8.0", "animations": out}


def controllers():
    """Jump, landing and breathing sounds. The events `jump`, `land` and `breathe` of sounds.json come from the vanilla horse's own engine
    code, so a custom mount plays them from its client entity, as the camel does with its dash. Only real falls (over about a block) thud."""
    falling = "!query.is_on_ground && !query.is_in_water && query.vertical_speed < -6.0"
    return {"format_version": "1.10.0", "animation_controllers": {
        "controller.animation.tel_lothlorien.unicorn.leap_sounds": {"initial_state": "default", "states": {
            "default": {"transitions": [{"leaping": LEAPING}, {"falling": falling}]},
            "leaping": {"sound_effects": [{"effect": "jump"}], "transitions": [{"falling": falling}, {"default": "query.is_on_ground || query.is_in_water"}]},
            "falling": {"transitions": [{"default": "query.is_in_water"}, {"landed": "query.is_on_ground"}]},
            "landed": {"sound_effects": [{"effect": "land"}], "transitions": [{"default": "1.0"}]},
        }},
        "controller.animation.tel_lothlorien.unicorn.gallop_breath": {"initial_state": "default", "states": {
            "default": {"transitions": [{"galloping": "query.has_rider && query.ground_speed > 8.0"}]},
            "galloping": {"animations": ["gallop_breath"], "transitions": [{"default": "!query.has_rider || query.ground_speed < 6.0"}]},
        }},
    }}


def client_entity():
    return {
        "format_version": "1.10.0",
        "minecraft:client_entity": {
            "description": {
                "identifier": ID,
                "materials": {"default": "entity_alphatest"},
                "textures": {"default": "textures/tel/lothlorien/entity/unicorn/unicorn"},
                "geometry": {"default": "geometry.tel_lothlorien.unicorn"},
                "animations": {
                    **{n: f"animation.tel_lothlorien.unicorn.{n}" for n in ("walk", "look_at_player", "eat", "leap", "tail", "gallop_breath")},
                    "leap_sounds": "controller.animation.tel_lothlorien.unicorn.leap_sounds",
                    "gallop_breath_controller": "controller.animation.tel_lothlorien.unicorn.gallop_breath",
                },
                "sound_effects": {"jump": "mob.tel_lothlorien.unicorn.jump", "land": "mob.tel_lothlorien.unicorn.land", "breathe": "mob.horse.breathe"},
                "scripts": {
                    "initialize": ["variable.stand_anim = 0.0;", "variable.eat_anim = 0.0;", f"variable.graze_offset = math.random(0, {GRAZE_EVERY});"],
                    "pre_animation": [
                        approach("stand_anim", LEAPING, 0.5, 0.3),
                        approach("eat_anim", GRAZING, 0.2, 0.2),
                        "variable.head_x_rot = (1.0 - variable.eat_anim) * query.target_x_rotation + (query.modified_move_speed > 0.2 ? (math.cos(query.modified_distance_moved * 11.46) * 11.46 * query.modified_move_speed + query.modified_move_speed * 11.46) : 0.0);",
                        "variable.inverse_max_stand_eat = 1.0 - math.max(variable.stand_anim, variable.eat_anim);",
                        "variable.leg_stand_factor = math.cos((query.modified_distance_moved * 38.38) + 180.0);",
                        "variable.leg_x_rot_anim = variable.leg_stand_factor * 45.8 * query.modified_move_speed;",
                    ],
                    "animate": ["walk", "look_at_player", {"leap": "variable.stand_anim > 0.0"}, {"eat": "variable.eat_anim > 0.0"}, "tail", "leap_sounds", "gallop_breath_controller"],
                },
                "render_controllers": ["controller.render.tel_lothlorien.unicorn"],
                "spawn_egg": {"texture": "tel_lothlorien:spawn_egg_unicorn"},  # icon drawn by make_spawn_eggs.py
            }
        },
    }


def render_controller():
    return {
        "format_version": "1.8.0",
        "render_controllers": {"controller.render.tel_lothlorien.unicorn": {"geometry": "Geometry.default", "materials": [{"*": "Material.default"}], "textures": ["Texture.default"]}},
    }


# ---------------------------------------------------------------- texture
def lerp(a, b, t):
    return tuple(round(a[i] + (b[i] - a[i]) * t) for i in range(3))


def texture():
    im = Image.open(VANILLA_RP / "textures/entity/horse2/horse_white.png").convert("RGBA")
    px = im.load()
    w, h = im.size
    # the white horse is already grey-white; give it a slightly cool pearl cast, keep the dark pixels (eyes, nostrils, hooves)
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a and (r + g + b) / 3 >= 90:
                px[x, y] = (min(255, round(r * 0.97)), min(255, round(g * 0.98)), min(255, round(b * 1.04)), a)

    def lilac(x0, y0, x1, y1):  # mane and tail: pale lilac, darker towards the tips, light and shade of the vanilla texture kept
        for y in range(y0, y1):
            for x in range(x0, x1):
                r, g, b, a = px[x, y]
                if not a:
                    continue
                lum = (r + g + b) / 3 / 255
                base = lerp((236, 222, 248), (160, 134, 200), (y - y0) / max(1, y1 - y0 - 1))
                k = 0.55 + 0.45 * lum
                px[x, y] = (round(base[0] * k), round(base[1] * k), round(base[2] * k), a)

    lilac(42, 36, 56, 54)  # tail (3 x 14 x 4 box)
    lilac(56, 36, 64, 54)  # mane (2 x 16 x 2 box)

    # horn: ivory, a spiral of lighter and darker bands rising to a pale tip; each box's patch is 4 wide (2 high for the tip)
    ivory = [(250, 247, 235), (238, 232, 212), (222, 213, 190)]
    for (_, _, size, uv) in HORN:
        ux, uy = uv
        sw, sh, sd = size
        ext_w, ext_h = 2 * (sw + sd), sh + sd
        for y in range(ext_h):
            for x in range(ext_w):
                shade = (x + y) % 3  # diagonal bands = the spiral
                px[ux + x, uy + y] = ivory[shade] + (255,)
    # clear what the geometry does not use (the vanilla sheet also holds saddle, bridle, bags and mule ears)
    used = [(0, 32, 64, 64), (0, 35, 22, 54), (0, 13, 26, 25), (0, 25, 18, 35), (19, 16, 25, 20), (48, 21, 64, 36), (42, 36, 64, 54)]
    for (_, _, size, uv) in HORN:
        used.append((uv[0], uv[1], uv[0] + 2 * (size[0] + size[2]), uv[1] + size[1] + size[2]))
    for y in range(h):
        for x in range(w):
            if not any(x0 <= x < x1 and y0 <= y < y1 for x0, y0, x1, y1 in used):
                px[x, y] = (0, 0, 0, 0)
    path = RP / "textures/tel/lothlorien/entity/unicorn/unicorn.png"
    path.parent.mkdir(parents=True, exist_ok=True)
    im.save(path)


def main():
    write(BP / "entities/unicorn.json", behaviour_entity())
    write(RP / "entity/unicorn.entity.json", client_entity())
    write(RP / "models/entity/unicorn.geo.json", geometry())
    write(RP / "animations/unicorn.animation.json", animation())
    write(RP / "animation_controllers/unicorn.animation_controllers.json", controllers())
    write(RP / "render_controllers/unicorn.render_controllers.json", render_controller())
    texture()
    print("unicorn written")


if __name__ == "__main__":
    main()
