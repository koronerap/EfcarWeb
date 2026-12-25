"""The buildings and small things of the old town. build_regions.py places them.

The rules of town_kit.py hold here as well: models stand at the origin and look to +z,
and parts that touch are pushed into each other, so no two faces share a plane."""
import numpy as np

from centre_kit import SIDES, column, outline, pane, stairs
from town_kit import TAU, Model, apartment, cooler, disc, hip_roof, shop_front, window

DEPTH = 7.6
GROUND, TALL = 3.5, 2.9  # Metres, the ground floor and those above.
UNDER = 0.23  # Metres goods reach into a sloping pavement. The base of a house starts lower.


def on_side(b, part, x, y, z, side="front"):
    """`z` is the wall the part sits on, as for windows."""
    turn = SIDES[side]
    c, s = np.cos(turn), np.sin(turn)
    b.model(part, [x * c + z * s, y, -x * s + z * c], turn)


def boards(b, x, low, high, z, width, side="front"):
    """The shadow lines of wooden walls."""
    part = Model()
    for y in np.arange(low, high, 0.36):
        part.box([0, y - low, 0], [width, 0.05, 0.05], "plaster")
    on_side(b, part, x, low, z, side)


def door(b, x, front, material="shutter", steps=2):
    b.box([x, 1.42, front + 0.03], [1.46, 2.6, 0.14], "limestone")
    b.box([x, 1.36, front + 0.08], [1.12, 2.34, 0.1], material)
    for s in (1, -1):
        for y, high in ((0.86, 0.9), (1.86, 0.72)):
            b.box([x + s * 0.27, y, front + 0.14], [0.36, high, 0.05], "woodDark")
    b.ball([x + 0.07, 1.38, front + 0.17], 0.045, "yellow", 6, 4)
    b.box([x + 0.98, 2.3, front + 0.1], [0.16, 0.26, 0.18], "bulb")
    b.model(steps_at(front, steps), (x, 0, 0))


def steps_at(front, count):
    part = Model()
    stairs(part, 1.6, front, count, rise=0.13, step=0.32)
    return part


def bread(b, x, y, z, turn=0.0):
    part = Model()
    part.round([[-0.09, 0.2, 0.09], [0.0, 0.27, 0.13], [0.07, 0.2, 0.08]], "cork", sides=8)
    b.model(part, (x, y, z), turn)


def hanging_sign(b, x, y, front, shapes, color):
    """A round board on an iron arm. Drivers from both sides can read it."""
    b.rod([[x, y + 0.66, front - 0.1], [x, y + 0.66, front + 1.15]], 0.03, "metal")
    for s in (0.3, 0.9):
        b.rod([[x, y + 0.66, front + s], [x, y + 0.4, front + s]], 0.015, "metal", 5)
    part = Model()
    part.rows([np.array([[px, py, z] for px, py in disc(0.5, n=18)]) for z in (-0.05, 0.05)], "dark")
    for turn in (1, -1):
        for shape in shapes:
            part.rows([np.array([[px * turn, py, z] for px, py in shape]) for z in (0.03 * turn, 0.09 * turn)], color)
    b.model(part, (x, y, front + 0.6), TAU / 4)


LOAF = [[(-0.34, -0.1), (-0.3, 0.08), (-0.12, 0.17), (0.12, 0.17), (0.3, 0.08), (0.34, -0.1), (0.2, -0.17), (-0.2, -0.17)]]
SCISSORS = [
    [(-0.05, -0.02), (0.22, 0.36), (0.27, 0.3), (0.06, -0.06)],
    [(0.08, -0.06), (-0.22, 0.36), (-0.27, 0.3), (-0.1, -0.02)],
    disc(0.12, 0.16, -0.2, 10),
    disc(0.12, -0.16, -0.2, 10),
]
BASKET = [[(-0.3, 0.06), (-0.2, -0.28), (0.2, -0.28), (0.3, 0.06)], [(-0.24, 0.12), (-0.24, 0.3), (0.24, 0.3), (0.24, 0.12), (0.18, 0.12), (0.18, 0.24), (-0.18, 0.24), (-0.18, 0.12)]]


def shop(b, kind, width, front, rng):
    """The ground floor of a shop, with a door to the flat above beside it."""
    wide = width - 2.3
    x = -width / 2 + wide / 2 + 0.15
    awning = {"grocery": "awningD", "bakery": "awningA", "tailor": "awningC"}[kind]
    shop_front(b, x, front, wide, awning, rng)
    door(b, width / 2 - 1.05, front, "woodDark", 1)
    if kind == "grocery":
        # The stand is high enough for a pavement that climbs beside it.
        for k, color in enumerate(("fruitA", "fruitC", "fruitB")):
            at = x - wide / 2 + 0.55 + k * 0.86
            b.box([at, 0.72, front + 0.56], [0.8, 0.1, 0.74], "wood", lean=0.3)
            b.box([at, 0.61, front + 0.88], [0.76, 0.2, 0.05], "wood", lean=0.3)
            for i in range(4):
                for j in range(3):
                    b.ball([at - 0.28 + i * 0.187, 0.86 - j * 0.063, front + 0.33 + j * 0.2], 0.092, color, 6, 4)
        for k in range(4):
            b.box([x - wide / 2 + 0.12 + k * 0.86, 0.33 - UNDER / 2, front + 0.5], [0.07, 0.66 + UNDER, 0.5], "woodDark")
        for k, color in enumerate(("clothC", "fruitB", "bottleA")):
            low = -UNDER if k == 0 else 0.02 + k * 0.29
            b.box([x + wide / 2 - 0.35, (low + 0.295 + k * 0.29) / 2, front + 0.62], [0.5 - k * 0.02, 0.295 + k * 0.29 - low, 0.4 - k * 0.02], color)
        shapes, color = BASKET, "fruitC"
    elif kind == "bakery":
        b.box([x - wide * 0.17, 0.62, front + 0.42], [wide * 0.55, 0.08, 0.6], "wood")
        for s in (1, -1):
            b.box([x - wide * 0.17 + s * wide * 0.22, 0.3 - UNDER / 2, front + 0.42], [0.08, 0.6 + UNDER, 0.5], "woodDark")
        for k in range(8):
            bread(b, x - wide * 0.17 + (k % 4 - 1.5) * 0.5, 0.74 + (k // 4) * 0.012, front + 0.3 + (k // 4) * 0.27, 0.15 * (-1) ** k)
        shapes, color = LOAF, "bulb"
    else:
        # A jacket that waits for its buttons.
        at = (x - wide * 0.12, 0, front + 0.62)
        b.round([[-UNDER, 0.22], [0.05, 0.2], [0.07, 0.03], [0.82, 0.03]], "woodDark", at, 10)
        b.round([[0.8, 0.17, 0.12], [1.0, 0.16, 0.11], [1.3, 0.23, 0.14], [1.46, 0.2, 0.1], [1.52, 0.06, 0.06], [1.62, 0.06, 0.06]], "clothC", at, 10)
        shapes, color = SCISSORS, "awningB"
    hanging_sign(b, -width / 2 + 0.25, 4.3, front, shapes, color)


def timber_house(seed, width, floors, bay, ground="home"):
    """A wooden house whose upper floors lean out over the street. `bay` is the part
    that leans out further, as (middle, width)."""
    b, rng = Model(), np.random.default_rng(seed)
    front = DEPTH / 2
    top = GROUND + (floors - 1) * TALL
    b.box([0, GROUND / 2 - 0.1, 0], [width, GROUND + 0.2, DEPTH], "plaster")
    b.box([0, 0, 0], [width + 0.12, 0.9, DEPTH + 0.12], "fieldStone")
    if ground == "home":
        x = width / 2 - 1.25 if seed % 2 else -width / 2 + 1.25
        door(b, x, front, ("shutter", "red", "woodDark")[seed % 3])
        for k in range(2 if width > 6.6 else 1):
            window(b, -np.sign(x) * (0.35 + k * 1.95 if width > 6.6 else 1.2), 1.95, front, 1.0, 1.35, box=k == 0)
    else:
        shop(b, ground, width, front, rng)
    out = 0.28  # The floors above are wider than the one below.
    b.box([0, (GROUND + top) / 2 + 0.06, 0.05], [width + 0.2, top - GROUND + 0.1, DEPTH + out], "plaster")
    face = 0.05 + (DEPTH + out) / 2
    middle, wide = bay
    ahead = face + 0.62
    b.box([middle, (GROUND + top) / 2 + 0.05, face + 0.21], [wide, top - GROUND - 0.02, 0.82], "plaster")
    for s in (1, -1):
        x = middle + s * (wide / 2 - 0.16)
        b.extrude([(front - 0.03, GROUND - 0.02), (ahead - 0.1, GROUND - 0.02), (front + 0.2, GROUND - 0.78), (front - 0.03, GROUND - 0.92)], x - 0.08, x + 0.08, "woodDark")
    for floor in range(floors - 1):
        low = GROUND + floor * TALL
        b.box([0, low + 0.02, 0.05], [width + 0.36, 0.2, DEPTH + out + 0.16], "trim")
        b.box([middle, low + 0.03, face + 0.24], [wide + 0.16, 0.2, 0.92], "trim")
        y = low + 1.6
        boards(b, 0, low + 0.33, low + TALL - 0.1, face, width + 0.12)
        boards(b, middle, low + 0.33, low + TALL - 0.1, ahead, wide - 0.06)
        for s in (1, -1):
            b.box([s * (width / 2 + 0.05), low + TALL / 2, face - 0.02], [0.18, TALL - 0.1, 0.16], "trim")
            b.box([middle + s * (wide / 2 - 0.04), low + TALL / 2, ahead - 0.02], [0.16, TALL - 0.1, 0.14], "trim")
        count = max(1, int((wide - 0.35) / 1.2))
        for k in range(count):
            window(b, middle + (k - (count - 1) / 2) * (wide - 0.35) / count, y, ahead, 0.78, 1.55)
        for s in (1, -1):
            # Only where the wall beside the bay is wide enough.
            left = middle - wide / 2 if s < 0 else width / 2 - middle
            edge = (-width / 2, middle - wide / 2) if s < 0 else (middle + wide / 2, width / 2)
            if edge[1] - edge[0] > 1.75:
                window(b, sum(edge) / 2, y, face, 0.8, 1.45, box=floor % 2 == 0 and left > 0)
        for x in (-width / 4, width / 4):
            window(b, x, y, (DEPTH + out) / 2 - 0.05, 0.9, 1.4, "back")
        for z in (-1.9, 1.5):
            for side in ("left", "right"):
                window(b, z, y, width / 2 + 0.1, 0.9, 1.4, side)
    b.box([0, top + 0.06, 0.05], [width + 0.44, 0.18, DEPTH + out + 0.26], "trim")
    b.box([middle, top + 0.07, face + 0.24], [wide + 0.2, 0.18, 1.0], "trim")
    part = Model()
    hip_roof(part, width + 1.0, DEPTH + 2.2, top + 0.12, 1.9)
    b.model(part, (0, 0, 0.4))
    b.box([width / 4, top + 1.6, -1.4], [0.62, 2.2, 0.62], "brick")
    b.box([width / 4, top + 2.72, -1.4], [0.78, 0.14, 0.78], "trim")
    if seed % 3 == 1 and ground == "home":
        cooler(b, -width / 2 + 0.62, GROUND - 0.55, front)
    return b


def rubble(b, width, low, high, z, rng, count, blocked, side="front"):
    """Single stones that stand out of a wall, but not where something hangs on it."""
    part, kept = Model(), []
    for _ in range(count * 4):
        w, h = rng.uniform(0.34, 0.7), rng.uniform(0.2, 0.34)
        x, y = rng.uniform(-width / 2 + 0.75, width / 2 - 0.75), rng.uniform(low, high)
        if any(abs(x - bx) < (w + bw) / 2 + 0.08 and abs(y - by) < (h + bh) / 2 + 0.08 for bx, by, bw, bh in blocked + kept):
            continue
        kept.append((x, y, w, h))
        part.box([x, y, 0], [w, h, rng.uniform(0.07, 0.13)], ("fieldStone", "stoneWarm", "fieldStone")[len(kept) % 3])
        if len(kept) == count:
            break
    on_side(b, part, 0, 0, z, side)


def stone_house(seed, width, floors):
    """A narrow house of rough stone with pale corners."""
    b, rng = Model(), np.random.default_rng(seed)
    front, tall = DEPTH / 2, 3.0
    height = floors * tall + 0.4
    b.box([0, height / 2 - 0.2, 0], [width, height + 0.4, DEPTH], "fieldStone")
    b.box([0, 0, 0], [width + 0.1, 0.84, DEPTH + 0.1], "stone")
    for sx in (1, -1):
        for sz in (1, -1):
            for k in range(int(height / 0.42) - 1):
                long = 0.62 if k % 2 else 0.4
                b.box([sx * (width / 2 - long / 2 + 0.05), 0.62 + k * 0.42, sz * (front - (1.02 - long) / 2 + 0.05)], [long, 0.36, 1.02 - long], "limestone")
    x = -width / 2 + 1.5 if seed % 2 else width / 2 - 1.5
    door(b, x, front, ("woodDark", "shutter")[seed % 2])
    # The arch above the door.
    a = np.linspace(0, np.pi, 9)
    arch = [(np.cos(t) * 0.73, np.sin(t) * 0.42) for t in a] + [(np.cos(t) * 0.5, np.sin(t) * 0.24 - 0.02) for t in a[::-1]]
    b.rows([np.array([[x + px, 2.68 + py, front + z] for px, py in arch]) for z in (-0.02, 0.13)], "limestone")
    blocked = [(x + 0.2, 1.6, 2.3, 3.4)]
    others = []
    for floor in range(floors):
        y = floor * tall + 2.0
        for wx in (-width / 4, width / 4) if floor else (-np.sign(x) * (width / 2 - 1.55),):
            window(b, wx, y, front, 0.86, 1.25, shutters=True, box=floor == 1)
            b.box([wx, y + 0.8, front + 0.03], [1.36, 0.24, 0.16], "limestone")
            blocked.append((wx, y, 2.1, 2.3))
        for side in ("left", "right"):
            for z in (-1.5, 1.5):
                window(b, z, y, width / 2, 0.8, 1.15, side)
                if side == "left":
                    others.append((z, y, 1.3, 1.9))
        window(b, 0, y, front, 0.9, 1.2, "back")
    rubble(b, width, 0.75, height - 0.4, front, rng, 16, blocked)
    for side in ("left", "right"):
        rubble(b, DEPTH, 0.75, height - 0.4, width / 2, rng, 12, others, side)
    b.box([0, height + 0.04, 0], [width + 0.36, 0.2, DEPTH + 0.36], "limestone")
    hip_roof(b, width + 0.9, DEPTH + 0.9, height + 0.11, 1.7)
    b.box([-width / 4, height + 1.4, -1.2], [0.7, 2.1, 0.7], "fieldStone")
    b.box([-width / 4, height + 2.5, -1.2], [0.86, 0.14, 0.86], "limestone")
    return b


def dome(b, x, y, z, radius, material="tin", sides=18, flat=0.86):
    t = np.linspace(0, np.pi / 2 - 0.06, 7)
    b.round([[y + np.sin(v) * radius * flat, np.cos(v) * radius] for v in t], material, (x, 0, z), sides)


def crescent(b, x, y, z, size=0.3):
    b.rod([[x, y - 0.35, z], [x, y + 0.45, z]], 0.04, "yellow")
    b.ball([x, y + 0.12, z], 0.11, "yellow", 8, 5)
    a = np.radians(np.linspace(-215, 35, 13))
    outer = [(np.cos(t) * size, np.sin(t) * size) for t in a]
    inner = [(np.cos(t) * size * 0.72, np.sin(t) * size * 0.72 + size * 0.2) for t in a[::-1][1:-1]]
    b.rows([np.array([[x + px, y + 0.42 + size + py, z + dz] for px, py in outer + inner]) for dz in (-0.03, 0.03)], "yellow")


def mosque():
    """A small mosque: one dome, a porch with three arches and a minaret."""
    b = Model()
    half, high = 4.6, 5.8
    b.box([0, high / 2 - 0.2, -1.2], [half * 2, high + 0.4, half * 2], "limestone")
    b.box([0, 0.0, -1.2], [half * 2 + 0.12, 0.9, half * 2 + 0.12], "stone")
    b.box([0, high + 0.02, -1.2], [half * 2 + 0.44, 0.3, half * 2 + 0.44], "trim")
    b.round([[high + 0.1, 4.15], [high + 1.5, 4.15]], "limestone", (0, 0, -1.2), 8, soft=False)
    b.round([[high + 1.46, 4.32], [high + 1.68, 4.32]], "trim", (0, 0, -1.2), 8, soft=False)
    for k in range(8):
        a = (k + 0.5) * TAU / 8
        reach = 4.15 * np.cos(TAU / 16)
        part = Model()
        part.box([0, 0, 0.02], [0.72, 0.92, 0.1], "trim")
        part.box([0, 0, 0.05], [0.52, 0.72, 0.1], "window", window=True)
        b.model(part, (np.sin(a) * reach, high + 0.8, -1.2 + np.cos(a) * reach), a)
    dome(b, 0, high + 1.6, -1.2, 3.85, sides=22)
    crescent(b, 0, high + 5.2, -1.2, 0.42)
    front = half - 1.2
    for side in ("left", "right"):
        for z in (-0.8, 3.0):
            for y, h in ((1.9, 1.7), (4.4, 1.1)):
                pane(b, z if side == "left" else -z, y, half, 1.1, h, side, bars=2)
    for x in (-2.9, 2.9):
        pane(b, x, 1.9, front, 1.1, 1.7, bars=2)
        pane(b, x, 2.4, half + 1.2, 1.1, 2.0, "back", bars=2)
    # The porch.
    deep = 2.5
    b.box([0, 0.12, front + deep / 2], [half * 2 + 0.3, 0.72, deep + 0.4], "stone")
    b.model(steps_wide(front + deep + 0.18), (0, 0, 0))
    b.box([0, 1.75, front + 0.03], [2.0, 2.6, 0.16], "trim")
    b.box([0, 1.68, front + 0.1], [1.6, 2.36, 0.1], "woodDark")
    for s in (1, -1):
        b.box([s * 0.39, 1.7, front + 0.16], [0.6, 2.0, 0.06], "shutter")
    b.box([0, 3.32, front + 0.1], [1.5, 0.34, 0.1], "clinic")
    span = (half * 2 - 0.5) / 3
    line = front + deep - 0.25
    for k in range(4):
        column(b, (k - 1.5) * span, line, 0.44, 2.72, 0.17)
    for k in range(3):
        x = (k - 1) * span
        a = np.linspace(0, np.pi, 11)
        r = span / 2 - 0.16
        ring = [(x + np.cos(t) * r, 2.66 + np.sin(t) * r * 0.62) for t in a]
        b.rows([np.array([[px, py, z] for px, py in ring + [(x - span / 2 - 0.003, 2.66), (x - span / 2 - 0.003, 3.86), (x + span / 2 + 0.003, 3.86), (x + span / 2 + 0.003, 2.66)]]) for z in (line - 0.2 - k * 0.004, line + 0.2 + k * 0.004)], "limestone")
        b.box([x, 2.95, line - 1.0], [0.24, 0.3, 0.24], "bulb")
        b.rod([[x, 3.05, line - 1.0], [x, 3.84, line - 1.0]], 0.02, "metal", 5)
        dome(b, x, 3.98, front + deep / 2, 1.22, sides=14, flat=0.7)
    for s in (1, -1):
        b.box([s * (half - 0.12), 3.3, front + deep / 2 - 0.2], [0.34, 1.1, deep - 0.3], "limestone")
    b.box([0, 3.92, front + deep / 2 + 0.02], [half * 2 + 0.34, 0.2, deep + 0.3], "trim")
    # The minaret.
    x, z = half + 0.55, -0.4
    b.box([x, 2.6, z], [1.9, 6.0, 1.9], "limestone")
    b.round([[5.55, 1.25], [6.5, 0.8]], "limestone", (x, 0, z), 12, soft=False)
    b.round([[6.45, 0.74], [13.2, 0.7]], "limestone", (x, 0, z), 12)
    b.round([[12.7, 0.72], [13.3, 1.16], [13.42, 1.24], [13.56, 1.24]], "trim", (x, 0, z), 16, soft=False)
    for r, y in ((1.17, 14.36),):
        a = np.linspace(0, TAU, 17)
        b.rod(np.stack([x + np.cos(a) * r, np.full(17, y), z + np.sin(a) * r], 1), 0.045, "metal", 5)
        for t in a[:-1]:
            b.box([x + np.cos(t) * r, 13.93, z + np.sin(t) * r], [0.05, 0.84, 0.05], "metal")
    b.round([[13.5, 0.58], [15.9, 0.56]], "limestone", (x, 0, z), 12)
    b.round([[14.95, 0.6], [15.05, 0.64], [15.15, 0.6]], "bulb", (x, 0, z), 12)
    b.round([[15.8, 0.78], [15.95, 0.76], [18.9, 0.05]], "tin", (x, 0, z), 12)
    crescent(b, x, 19.05, z, 0.26)
    return b


def steps_wide(front):
    part = Model()
    stairs(part, 3.4, front, 2, rise=0.17, step=0.36)
    return part


def fountain():
    """A street fountain with a pointed arch and a stone trough."""
    b = Model()
    b.box([0, 1.3, -0.3], [3.0, 3.4, 0.9], "limestone")
    b.box([0, 0.02, 0.05], [3.4, 0.4, 2.1], "stone")
    b.box([0, 3.02, -0.3], [3.4, 0.2, 1.3], "trim")
    b.extrude([(-1.0, 3.1), (0.42, 3.1), (0.42, 3.2), (-0.3, 3.75), (-1.0, 3.2)], -1.75, 1.75, "tin")
    arch = [(-0.95, 0.5), (0.95, 0.5), (0.95, 1.75), (0.72, 2.15), (0.4, 2.42), (0, 2.62), (-0.4, 2.42), (-0.72, 2.15), (-0.95, 1.75)]
    outline(b, [(x * 1.16, y * 1.05 - 0.05) for x, y in arch], 0.17, "trim")
    outline(b, arch, 0.21, "clinic")
    b.box([0, 1.95, 0.31], [0.9, 0.42, 0.06], "limestone")
    b.box([0, 1.2, 0.3], [0.44, 0.44, 0.06], "limestone")
    b.rod([[0, 1.2, 0.28], [0, 1.2, 0.5], [0, 1.1, 0.53]], 0.035, "yellow")
    b.box([0, 1.29, 0.44], [0.2, 0.035, 0.035], "yellow")
    for z, deep in ((0.98, 0.16), (0.34, 0.16)):
        b.box([0, 0.42, z], [2.1, 0.5, deep], "limestone")
    for s in (1, -1):
        b.box([s * 0.98, 0.425, 0.66], [0.16, 0.5, 0.6], "limestone")
    b.box([0, 0.36, 0.66], [1.86, 0.3, 0.56], "glassBlue")
    b.box([1.3, 3.0 - 0.65, 0.24], [0.16, 0.26, 0.18], "bulb")
    return b


def doner(b, x, y, z):
    """The meat turns in front of a glowing grill."""
    b.round([[y, 0.3], [y + 0.05, 0.3]], "white", (x, 0, z), 14)
    b.rod([[x, y + 0.02, z], [x, y + 1.36, z]], 0.022, "white")
    rings = [[y + 0.14, 0.13], [y + 0.2, 0.17]]
    for k in range(6):
        rings += [[y + 0.24 + k * 0.14, 0.18 + k * 0.017], [y + 0.33 + k * 0.14, 0.2 + k * 0.017]]
    b.round(rings + [[y + 1.12, 0.22]], "doner", (x, 0, z), 12)
    b.ball([x, y + 1.17, z], [0.12, 0.09, 0.12], "fruitA", 8, 5)
    b.box([x, y + 0.66, z - 0.44], [0.66, 1.24, 0.16], "white")
    for k in range(4):
        b.box([x, y + 0.24 + k * 0.27, z - 0.35], [0.5, 0.15, 0.05], "signalRed")


# A wrap with its paper pulled down and meat and salad looking out at the top.
WRAP = [
    ("boardA", 0.0, [(0.5, -0.3), (0.5, 0.3), (0.86, 0.34), (0.98, 0.16), (1.04, -0.06), (0.92, -0.3)]),
    ("fruitC", 0.02, [(0.62, 0.1), (0.72, 0.42), (0.86, 0.46), (1.02, 0.3), (1.12, 0.32), (1.06, 0.08)]),
    ("fruitA", 0.04, [(0.7, -0.4), (0.68, -0.14), (0.92, -0.1), (1.12, -0.2), (1.02, -0.42)]),
    ("boardB", 0.06, [(-0.3, -0.31), (-0.3, 0.31), (0.7, 0.34), (0.76, 0.0), (0.7, -0.34)]),
    ("awningB", 0.09, [(-1.05, -0.2), (-1.05, 0.2), (0.0, 0.36), (0.16, 0.12), (0.04, -0.1), (0.2, -0.36)]),
    ("red", 0.12, [(-0.72, -0.255), (-0.6, -0.27), (-0.6, 0.27), (-0.72, 0.255)]),
]


def kebab_shop():
    """One open room. The counter stands at the street, where people queue."""
    b = Model()
    width, depth, high = 7.0, 6.4, 3.6
    front = depth / 2
    b.box([0, high / 2 - 0.2, -front + 0.15], [width, high + 0.4, 0.3], "plaster")
    for s in (1, -1):
        b.box([s * (width / 2 - 0.15), high / 2 - 0.19, 0.1], [0.32, high + 0.38, depth - 0.2], "plaster")
    b.box([0, -0.12, 0.04], [width + 0.1, 0.5, depth + 0.1], "stone")
    b.box([0, 0.14, 0], [width - 0.56, 0.06, depth - 0.5], "white")
    b.box([0, high + 0.12, 0.02], [width + 0.3, 0.3, depth + 0.3], "trim")
    # White tiles inside, with a red line.
    b.box([0, 1.7, -front + 0.32], [width - 0.6, 3.1, 0.08], "white")
    b.box([0, 1.5, -front + 0.38], [width - 0.6, 0.14, 0.06], "red")
    for x, w in ((-1.7, 1.7), (0.3, 1.7), (2.2, 1.4)):
        b.box([x, 2.35, -front + 0.4], [w, 0.9, 0.08], "dark")
        for k in range(3):
            b.box([x - 0.12, 2.62 - k * 0.24, -front + 0.45], [w * 0.6, 0.06, 0.05], ("bulb", "awningB", "awningB")[k])
    b.box([0, 0.62, -front + 0.72], [width - 0.7, 0.92, 0.6], "metal")
    b.box([0, 1.1, -front + 0.72], [width - 0.66, 0.06, 0.66], "white")
    for k in range(6):
        b.round([[1.12, 0.08], [1.36, 0.09]], ("fruitA", "bottleB", "fruitC")[k % 3], (-2.6 + k * 0.34, 0, -front + 0.7), 8)
    # The counter.
    z = front - 0.62
    b.box([-0.75, 0.68, z], [4.7, 1.0, 0.8], "red")
    b.box([-0.75, 0.66, z + 0.41], [4.5, 0.12, 0.05], "yellow")
    b.box([-0.75, 1.2, z], [4.9, 0.08, 0.96], "white")
    b.box([-1.4, 1.46, z + 0.36], [3.0, 0.46, 0.04], "glassBlue")
    for k, color in enumerate(("fruitA", "fruitC", "white", "leafA")):
        b.box([-2.45 + k * 0.62, 1.27, z - 0.02], [0.5, 0.1, 0.42], "metal")
        b.ball([-2.45 + k * 0.62, 1.31, z - 0.02], [0.21, 0.08, 0.17], color, 8, 4)
    doner(b, 1.02, 1.23, z - 0.02)
    for x, color in ((0.28, "red"), (0.42, "yellow")):
        b.round([[1.23, 0.05], [1.42, 0.05], [1.5, 0.015], [1.56, 0.012]], color, (x, 0, z + 0.3), 8)
    # Light, an awning and the wrap that shows from the end of the street.
    for x in (-2, 0, 2):
        b.box([x, high - 0.12, 0.6], [1.3, 0.1, 0.2], "panel")
    n = 16
    step = (width + 0.1) / n
    for k in range(n):
        x0 = -(width + 0.1) / 2 + k * step
        b.extrude([(front + 0.1, 3.34), (front + 1.6, 2.92), (front + 1.63, 2.64), (front + 1.58, 2.64), (front + 1.55, 2.86), (front + 0.1, 3.26)], x0, x0 + step, "awningA" if k % 2 else "awningB")
    b.box([0, 3.42, front + 0.04], [width - 0.1, 0.38, 0.2], "red")
    b.box([0, 4.75, front - 0.5], [3.9, 1.5, 0.24], "dark")
    for s in (1, -1):
        b.box([s * 1.5, 4.1, front - 0.7], [0.1, 0.9, 0.1], "metal")
    c, s = np.cos(0.24) * 1.36, np.sin(0.24) * 1.36
    for color, ahead, points in WRAP:
        b.rows([np.array([[x * c - y * s, 4.74 + x * s + y * c, z] for x, y in points]) for z in (front - 0.42, front - 0.34 + ahead)], color)
    b.rod([[2.5, high, -1.9], [2.5, high + 1.5, -1.9]], 0.2, "metal", 10)
    b.round([[high + 1.45, 0.34], [high + 1.6, 0.3], [high + 1.72, 0.08]], "metal", (2.5, 0, -1.9), 10)
    return b


def home_flat():
    """The house Efe lives in. His balcony at the top has a string of lights."""
    b = apartment(6, 3, 3, False, (0, 2))
    y, z = 3.5 + 3 * 3.0 - 0.6, 5 + 1.05
    x = np.linspace(1.75, 4.45, 13)
    drop = y - 0.22 * (1 - ((x - 3.1) / 1.35) ** 2)
    b.rod(np.stack([x, drop, np.full(13, z)], 1), 0.012, "dark", 4)
    for k in range(1, 12, 2):
        b.ball([x[k], drop[k] - 0.08, z], [0.055, 0.07, 0.055], "bulb", 6, 4)
    for end in (1.75, 4.45):
        b.rod([[end, y - 2.3, z], [end, y + 0.04, z]], 0.02, "metal", 5)
    return b


def cat(b, x, y, z, turn, coat, belly="white"):
    """It sits and watches the street."""
    part = Model()
    part.round([[0, 0.1, 0.14], [0.05, 0.12, 0.17], [0.16, 0.1, 0.13], [0.27, 0.065, 0.08], [0.32, 0.05, 0.055]], coat, sides=9)
    part.ball([0, 0.36, 0.03], [0.085, 0.078, 0.08], coat, 9, 6)
    part.ball([0, 0.335, 0.095], [0.04, 0.03, 0.03], belly, 6, 4)
    part.ball([0, 0.16, 0.1], [0.06, 0.09, 0.05], belly, 7, 5)
    for s in (1, -1):
        part.add([[s * 0.075, 0.4, 0.0], [s * 0.02, 0.42, 0.0], [s * 0.05, 0.4, 0.05], [s * 0.06, 0.49, 0.015]], [(0, 1, 2), (0, 1, 3), (1, 2, 3), (2, 0, 3)], coat)
        part.box([s * 0.034, 0.375, 0.105], [0.022, 0.026, 0.02], "bulb")
        part.box([s * 0.045, 0.02, 0.16], [0.05, 0.04, 0.09], belly)
    part.rod([[0.06, 0.03, -0.12], [0.17, 0.03, -0.08], [0.2, 0.03, 0.04], [0.15, 0.03, 0.13]], [0.028, 0.028, 0.026, 0.018], coat)
    b.model(part, (x, y, z), turn)


def garden_wall(seed, watcher=None):
    """Three metres of old wall. Low enough to lean with the ground."""
    b, rng = Model(), np.random.default_rng(seed)
    b.box([0, 0.55, 0], [2.86, 1.7, 0.4], "fieldStone")
    b.box([0, 1.44, 0], [2.92, 0.14, 0.54], "limestone")
    for side in ("front", "back"):
        rubble(b, 3.6, 0.2, 1.2, 0.2, rng, 14, [], side)
    if watcher:
        cat(b, 0.5, 1.5, 0, 0.35, *watcher)
    else:
        for x, r in ((-0.9, 0.3), (-0.45, 0.36), (0.05, 0.28)):
            b.ball([x, 1.5 - r * 0.3, 0.2], [r, r * 0.8, 0.2], "leafB", 8, 5)
        for k in range(6):
            b.ball([-1.05 + k * 0.23, 1.42 + 0.12 * (k % 2), 0.4], 0.055, "flower", 6, 4)
    return b


def chair(b, x, z, turn, color):
    part = Model()
    part.box([0, 0.44, 0], [0.42, 0.05, 0.42], color)
    for sx in (1, -1):
        part.box([sx * 0.18, 0.21, 0.18], [0.045, 0.44, 0.045], "wood")
        part.box([sx * 0.18, 0.46, -0.18], [0.045, 0.94, 0.045], "wood")
    for y in (0.68, 0.86):
        part.box([0, y, -0.18], [0.34, 0.08, 0.03], "wood")
    b.model(part, (x, 0, z), turn)


def door_chairs():
    """Two chairs in front of a door, with tea between them."""
    b = Model()
    chair(b, -0.72, 0, 0.3, "clothA")
    chair(b, 0.72, 0, -0.3, "clothC")
    b.round([[0, 0.16], [0.03, 0.16], [0.05, 0.025], [0.44, 0.025], [0.45, 0.24], [0.49, 0.24]], "white", sides=12)
    for x, z in ((-0.1, 0.05), (0.11, -0.04)):
        b.round([[0.492, 0.05], [0.505, 0.055]], "white", (x, 0, z), 10)
        b.round([[0.507, 0.022], [0.54, 0.018], [0.58, 0.025]], "tea", (x, 0, z), 8)
    return b


def pots():
    """Flowers in whatever could hold soil: pots, and tins of oil and cheese."""
    b = Model()
    for x, r, color, plant in ((-0.62, 0.17, "terracotta", "leafA"), (-0.18, 0.13, "yellow", "flower"), (0.2, 0.15, "clothC", "leafB"), (0.62, 0.19, "terracotta", "flower")):
        b.round([[-0.03, r * 0.8], [r * 1.7, r]], color, (x, 0, 0), 10)
        b.ball([x, r * 2.5, 0], [r * 1.35, r * 1.25, r * 1.3], "leafA" if plant == "flower" else plant, 8, 5)
        if plant == "flower":
            for k in range(5):
                a = k * TAU / 5
                b.ball([x + np.cos(a) * r * 1.0, r * 2.5 + r * 0.8, np.sin(a) * r * 1.0], 0.055, "flower", 6, 4)
    return b


def washing_line():
    """Washing across the street, high above the cars. The posts stand on the
    pavements, so its width belongs to streets of eight metres."""
    b = Model()
    half, high, sag = 5.5, 6.2, 0.7
    for s in (1, -1):
        b.rod([[s * half, -1.0, 0], [s * half, high + 0.25, 0]], 0.07, "woodDark", 8)
        b.box([s * half, high, 0], [0.1, 0.1, 0.7], "woodDark")
    x = np.linspace(-half, half, 25)
    y = high - sag * (1 - (x / half) ** 2)
    for z in (0.28, -0.28):
        b.rod(np.stack([x, y, np.full(25, z)], 1), 0.012, "rope", 4)
    things = [("white", 1.1, 0.85), ("clothA", 0.5, 0.6), ("clothB", 0.42, 0.7), ("clothC", 1.0, 0.8), ("awningB", 0.46, 0.55), ("clothA", 0.8, 0.95), ("white", 0.44, 0.6)]
    for z, shift, turn in ((0.28, 0.0, 1), (-0.28, 0.6, -1)):
        for k, (color, w, h) in enumerate(things[::turn]):
            at = (k - 3) * 1.3 + shift
            top = high - sag * (1 - (at / half) ** 2)
            b.box([at, top + 0.01 - h / 2, z], [w, h, 0.035], color)
            for s in (1, -1):
                b.box([at + s * w * 0.4, top, z], [0.03, 0.1, 0.06], "wood")
    return b


OLD_TOWN = {
    "timberHouseA": lambda: timber_house(3, 7.6, 2, (0, 3.6)),
    "timberHouseB": lambda: timber_house(4, 5.9, 3, (0, 4.2)),
    "timberHouseC": lambda: timber_house(5, 8.4, 3, (-1.7, 3.6)),
    "grocery": lambda: timber_house(6, 7.4, 2, (0, 4.6), "grocery"),
    "bakery": lambda: timber_house(7, 7.8, 3, (1.3, 3.4), "bakery"),
    "tailor": lambda: timber_house(8, 6.8, 2, (-0.9, 3.2), "tailor"),
    "stoneHouseA": lambda: stone_house(1, 6.4, 2),
    "stoneHouseB": lambda: stone_house(2, 6.0, 3),
    "mosque": mosque,
    "streetFountain": fountain,
    "kebabShop": kebab_shop,
    "homeFlat": home_flat,
    "gardenWall": lambda: garden_wall(1),
    "gardenWallCat": lambda: garden_wall(2, ("dark",)),
    "gardenWallTabby": lambda: garden_wall(4, ("fruitB",)),
    "doorChairs": door_chairs,
    "pots": pots,
    "washingLine": washing_line,
}
