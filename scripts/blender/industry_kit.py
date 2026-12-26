"""The buildings and heavy things of the industry. build_regions.py places them.

The rules of town_kit.py hold here as well: models stand at the origin and look to +z,
and parts that touch are pushed into each other, so no two faces share a plane."""
import numpy as np

from centre_kit import pane, parapet, stairs
from old_kit import on_side
from town_kit import SIGNS, TAU, Model, cooler, crates, sign, tyre

SLAT = 0.24  # Metres, one slat of a roller shutter.
RIB = 0.5  # Metres from one rib of a metal sheet to the next.


# Parts ----------------------------------------------------------------------

def sheet(b, width, low, high, z, color, side="front", rib=RIB):
    """Ribbed metal in front of a wall. `high` may be a function of x, for gables."""
    count = max(1, round(width / rib))
    step = width / count
    line = []
    for k in range(count):
        x = -width / 2 + k * step
        line += [(x, 0.02), (x + step * 0.24, 0.08), (x + step * 0.52, 0.08), (x + step * 0.76, 0.02)]
    line += [(width / 2, 0.02), (width / 2, -0.06), (-width / 2, -0.06)]
    top = high if callable(high) else lambda x: high
    part = Model()
    part.rows([np.array([[x, y(x), d] for x, d in line]) for y in (lambda x: low, top)], color)
    on_side(b, part, 0, 0, z, side)


def shutter(b, x, low, width, height, z, color, leak=False):
    """A roller shutter in its frame. `leak`: it stopped a hand above the floor, and light comes out."""
    frame = "metal"
    if leak:
        b.box([x, low + 0.08, z + 0.02], [width - 0.02, 0.2, 0.05], "bulb")
        low, height = low + 0.16, height - 0.16
    count = round(height / SLAT)
    step = height / count
    front = [(z + (0.13 if k % 2 else 0.07), low + k * step / 2) for k in range(count * 2 + 1)]
    b.extrude(front + [(z - 0.05, low + height), (z - 0.05, low)], x - width / 2, x + width / 2, color)
    for s in (1, -1):
        b.box([x + s * (width / 2 + 0.05), low + height / 2 - 0.02, z + 0.06], [0.18, height + 0.06, 0.28], frame)
    b.box([x, low + height + 0.12, z + 0.08], [width + 0.36, 0.34, 0.36], frame)
    b.box([x, low + 0.34, z + 0.14], [0.44, 0.06, 0.06], frame)


def raised(b, width, depth, front=0.95):
    """Lifts a building with an open floor above uneven ground. A slab with a slope in front leads up to it."""
    top, f = 0.42, depth / 2
    result = Model()
    result.extrude([(-f - 0.05, -0.4), (f + front + 0.75, -0.4), (f + front + 0.75, 0.02), (f + front, top + 0.07), (-f - 0.05, top + 0.07)], -width / 2 - 0.08, width / 2 + 0.08, "concrete")
    result.model(b, (0, top, 0))
    return result


def steel_door(b, x, z, color="shutter", low=0.0):
    b.box([x, low + 1.12, z + 0.05], [1.2, 2.36, 0.18], "metal")
    b.box([x, low + 1.1, z + 0.12], [0.98, 2.14, 0.1], color)
    b.box([x + 0.34, low + 1.08, z + 0.18], [0.07, 0.2, 0.06], "white")


def wall_lamp(b, x, y, z):
    """A lamp on a bent arm, as above every gate."""
    b.rod([[x, y, z - 0.05], [x, y + 0.34, z + 0.5], [x, y + 0.2, z + 0.92]], 0.035, "metal")
    b.round([[y - 0.06, 0.32], [y + 0.12, 0.13], [y + 0.24, 0.05]], "dark", (x, 0, z + 0.92), 12)
    b.ball([x, y - 0.05, z + 0.92], [0.13, 0.1, 0.13], "bulb", 8, 5)


def gable_roof(b, width, depth, top, rise, over=0.45):
    """Two slopes of tin that fall to the sides, with their seams."""
    w, f = width / 2 + over, depth / 2 + over
    b.rows([np.array([[-w, top - 0.05, z], [w, top - 0.05, z], [w, top + 0.13, z], [0, top + rise, z], [-w, top + 0.13, z]]) for z in (-f, f)], "tin")
    for z in np.linspace(-f + 0.1, f - 0.1, max(3, round(depth / 1.6))):
        for s in (1, -1):
            b.rod([[s * (w - 0.04), top + 0.16, z], [0, top + rise + 0.02, z]], 0.055, "tin", 4, False)
    b.box([0, top + rise + 0.03, 0], [0.5, 0.12, f * 2 - 0.1], "metal")


def roof_fan(b, x, y, z):
    b.round([[y - 0.5, 0.24], [y + 0.24, 0.24]], "metal", (x, 0, z), 10)
    b.round([[y + 0.2, 0.3], [y + 0.36, 0.44], [y + 0.6, 0.42], [y + 0.74, 0.12]], "white", (x, 0, z), 10, False)


def hazard(b, x, y, z, width, high=0.24):
    """Yellow and black along an edge."""
    count = max(2, round(width / 0.55))
    step = width / count
    for k in range(count):
        b.box([x + (k + 0.5) * step - width / 2, y, z + (0.004 if k % 2 else 0)], [step + 0.01, high, 0.06], "yellow" if k % 2 else "dark")


def drum(b, x, z, color, y=0.0):
    b.round([[y, 0.28], [y + 0.03, 0.3], [y + 0.29, 0.29], [y + 0.31, 0.31], [y + 0.34, 0.29], [y + 0.58, 0.29], [y + 0.6, 0.31], [y + 0.63, 0.29], [y + 0.88, 0.3], [y + 0.9, 0.27]], color, (x, 0, z), 14)


def pallet(b, x, y, z, turn=0.0):
    part = Model()
    for k in range(5):
        part.box([0, 0.125, -0.48 + k * 0.24], [1.2, 0.03, 0.17], "wood")
    for s in (-0.52, 0, 0.52):
        part.box([s, 0.06, 0], [0.1, 0.115, 1.1], "woodDark")
    b.model(part, (x, y, z), turn)


def rim(b, at, r, color="tin"):
    """The wheel of a truck, standing along x."""
    x, y, z = at
    a = np.arange(16) / 16 * TAU
    for radius, half, material in ((r, 0.15, "dark"), (r * 0.56, 0.165, color), (r * 0.2, 0.19, "metal")):
        b.rows([np.stack([np.full(16, x + dx), y + np.cos(a) * rr, z + np.sin(a) * rr], 1) for dx, rr in ((-half, radius * 0.94), (-half + 0.03, radius), (half - 0.03, radius), (half, radius * 0.94))], material, True)


GEAR = [[(np.cos(t) * r, np.sin(t) * r) for k in range(8) for t, r in ((k * TAU / 8 - 0.2, 0.36), (k * TAU / 8 - 0.13, 0.5), (k * TAU / 8 + 0.13, 0.5), (k * TAU / 8 + 0.2, 0.36))]]
BOLT = [[(0.12, 0.55), (-0.3, -0.06), (-0.04, -0.06), (-0.14, -0.55), (0.3, 0.1), (0.04, 0.1)]]


def emblem(b, shapes, x, y, z, size, material):
    for k, shape in enumerate(shapes):
        b.rows([np.array([[x + px * size, y + py * size, z + dz] for px, py in shape]) for dz in (-0.04, 0.05 + k * 0.012)], material)


# Buildings ------------------------------------------------------------------

def factory():
    """A brick hall under a saw of glass. Somebody is always on the night shift."""
    b = Model()
    w, d, h, bays = 28.0, 17.0, 7.2, 7
    f, bay = d / 2, w / bays
    b.box([0, h / 2 - 0.2, 0], [w, h + 0.4, d], "brick")
    b.box([0, 0, 0], [w + 0.14, 0.9, d + 0.14], "concrete")
    b.box([0, h - 0.02, 0], [w + 0.5, 0.3, d + 0.5], "limestone")
    for s in (1, -1):
        for k in range(bays + 1):
            b.box([(k - bays / 2) * bay * (1 - 0.35 / w), h / 2, s * (f + 0.06)], [0.62, h - 0.1, 0.34], "brick")
        for z in np.linspace(-f + 0.3, f - 0.3, 5):
            b.box([s * (w / 2 + 0.06), h / 2 - 0.02, z], [0.34, h - 0.14, 0.62], "brick")
    for k in range(bays):
        x = (k - (bays - 1) / 2) * bay
        if k == 3:
            # The gate, with a small door in one of its wings.
            b.box([x, 2.3, f + 0.03], [3.3, 4.7, 0.2], "metal")
            for s in (1, -1):
                b.box([x + s * 0.74, 2.26, f + 0.1], [1.4, 4.4, 0.16], "sheetB")
                for y in (0.5, 2.4, 4.1):
                    b.box([x + s * 0.74, y, f + 0.2], [1.36, 0.12, 0.08], "metal")
            b.box([x + 0.8, 1.32, f + 0.215], [0.86, 1.9, 0.07], "dark")
            b.box([x + 0.46, 1.3, f + 0.26], [0.06, 0.2, 0.05], "white")
            hazard(b, x, 0.2, f + 0.19, 2.8, 0.2)
            wall_lamp(b, x, 5.0, f + 0.1)
        else:
            pane(b, x, 3.5, f, 2.4, 3.7, bars=3, frame="metal")
            for y in (2.6, 3.5, 4.4):
                b.box([x, y, f + 0.085], [2.3, 0.07, 0.08], "metal")
            b.box([x, 5.55, f + 0.06], [2.9, 0.34, 0.26], "limestone")
            b.box([x, 1.52, f + 0.1], [2.9, 0.18, 0.36], "limestone")
        pane(b, x, 3.6, f, 2.2, 2.6, "back", bars=2, frame="metal")
    for z in (-5.6, -1.9, 1.9, 5.6):
        for side in ("left", "right"):
            pane(b, z, 3.7, w / 2, 1.9, 2.6, side, bars=2, frame="metal")
    # The saw: one tooth over every bay, glass to one side.
    for k in range(bays):
        x0 = -w / 2 + k * bay
        z = f - 0.25 - (k % 2) * 0.004
        b.rows([np.array([[x0 + 0.04, h + 0.05, s], [x0 + bay - 0.04, h + 0.05, s], [x0 + bay - 0.04, h + 0.2, s], [x0 + 0.4, h + 2.5, s], [x0 + 0.04, h + 2.5, s]]) for s in (-z, z)], "tin")
        for n in range(4):
            b.box([x0 + 0.03, h + 1.36, (n - 1.5) * 4.05], [0.1, 1.7, 3.7], "window", window=True)
        for y in (0.42, 2.3):
            b.box([x0 + 0.02, h + y, 0], [0.18, 0.16, d - 0.7], "metal")
        for n in range(5):
            b.box([x0 + 0.02, h + 1.36, (n - 2) * 4.05], [0.17, 1.9, 0.2], "metal")
    # A pipe that lost its way.
    b.rod([[w / 2 - bay, 0.3, f + 0.42], [w / 2 - bay, h + 0.9, f + 0.42], [w / 2 - bay, h + 1.5, f - 0.3], [w / 2 - bay, h + 1.5, f - 1.8]], 0.16, "rust", 8)
    for y in (1.2, 3.4, 5.6):
        b.box([w / 2 - bay, y, f + 0.28], [0.5, 0.1, 0.4], "metal")
    b.box([-w / 2 + bay * 0.5, 6.35, f + 0.1], [2.5, 1.0, 0.22], "dark")
    emblem(b, GEAR, -w / 2 + bay * 0.5, 6.35, f + 0.22, 0.72, "neonA")
    return b


def metal_depot(color, icon, leak=False):
    """A shed of ribbed sheets with a gate for lorries."""
    b = Model()
    w, d, h, rise = 17.0, 13.0, 5.6, 2.1
    f = d / 2
    b.box([0, h / 2 - 0.2, 0], [w, h + 0.4, d], color)
    roof = lambda x: h + 0.06 + (rise - 0.16) * (1 - abs(x) / (w / 2 + 0.45))
    b.rows([np.array([[-w / 2 + 0.02, h - 0.1, z], [w / 2 - 0.02, h - 0.1, z], [w / 2 - 0.02, roof(w / 2) - 0.02, z], [0, roof(0) - 0.02, z], [-w / 2 + 0.02, roof(w / 2) - 0.02, z]]) for z in (-f + 0.01, f - 0.01)], color)
    b.box([0, 0, 0], [w + 0.3, 1.0, d + 0.3], "concrete")
    for side, width, z, high in (("front", w, f, roof), ("back", w, f, roof), ("left", d, w / 2, h), ("right", d, w / 2, h)):
        sheet(b, width - 0.1, 0.44, high, z, color, side)
    for sx in (1, -1):
        for sz in (1, -1):
            b.box([sx * w / 2, h / 2 + 0.2, sz * f], [0.26, h - 0.2, 0.26], "metal")
    gable_roof(b, w, d, h, rise)
    for z in (-3.4, 0.2, 3.8):
        roof_fan(b, 0, h + rise + 0.45, z)
    gate = -2.2
    b.box([gate, 2.3, f + 0.06], [5.5, 4.6, 0.22], "metal")
    shutter(b, gate, 0.04, 5.0, 4.1, f + 0.14, "sheetD", leak)
    hazard(b, gate - 2.62, 0.95, f + 0.33, 0.3, 1.7)
    hazard(b, gate + 2.62, 0.95, f + 0.33, 0.3, 1.7)
    wall_lamp(b, gate, 5.2, f + 0.12)
    b.box([4.4, 0.24, f + 0.7], [1.7, 0.5, 1.2], "concrete")
    steel_door(b, 4.4, f + 0.08, "awningC", 0.46)
    b.box([4.4, 3.15, f + 0.5], [1.7, 0.1, 0.95], "metal")
    pane(b, 6.7, 3.0, f + 0.08, 1.3, 1.0, bars=1, frame="metal")
    for z in (-3.6, 0, 3.6):
        for side in ("left", "right"):
            pane(b, z, 4.2, w / 2 + 0.07, 2.4, 0.85, side, bars=2, frame="metal")
    b.box([4.9, 4.55, f + 0.14], [3.0, 1.3, 0.16], "dark")
    for x, shapes, tone in ((4.15, icon, "bulb"), (5.65, GEAR, "boardA")):
        emblem(b, shapes, x, 4.55, f + 0.24, 0.8, tone)
    return b


def loading_store():
    """A store for lorries that back up to its platform."""
    b = Model()
    w, d, h, dock = 24.0, 13.0, 6.6, 1.15
    f = d / 2 - 1.4
    wall = d - 2.8
    b.box([0, h / 2 - 0.2, 0], [w, h + 0.4, wall], "plaster")
    b.box([0, 0, 0], [w + 0.12, 0.9, wall + 0.12], "concrete")
    b.box([0, h + 0.04, 0], [w + 0.34, 0.2, wall + 0.34], "trim")
    parapet(b, w, wall, h + 0.1, "plaster", high=0.9)
    b.box([0, dock / 2 - 0.2, f + 1.35], [w - 0.6, dock + 0.4, 2.9], "concrete")
    hazard(b, 0, dock - 0.14, f + 2.81, w - 0.7, 0.2)
    b.extrude([(f - 0.05, 4.95), (f + 3.1, 4.55), (f + 3.1, 4.72), (f - 0.05, 5.14)], -w / 2 + 0.4, w / 2 - 0.4, "tin")
    for k in range(5):
        x = (k - 2) * (w - 1.6) / 4
        b.rod([[x, 4.7, f + 2.9], [x, 6.1, f - 0.05]], 0.045, "metal", 6)
    gates = (-8.2, -2.9, 2.4)
    for k, x in enumerate(gates):
        b.box([x, dock + 1.6, f + 0.05], [3.9, 3.3, 0.24], "dark")
        if k == 1:
            # Somebody left this one open.
            b.box([x, dock + 1.46, f + 0.14], [3.2, 2.86, 0.09], "shopWindow", window=True)
            b.rod([[x - 1.6, dock + 3.0, f + 0.3], [x + 1.6, dock + 3.0, f + 0.3]], 0.2, "sheetD", 10)
        else:
            shutter(b, x, dock - 0.03, 3.1, 2.86, f + 0.16, "sheetA" if k else "sheetB", k == 0)
        for s in (1, -1):
            b.box([x + s * 1.3, dock - 0.42, f + 2.9], [0.3, 0.62, 0.3], "dark")
        b.box([x, 4.42, f + 1.6], [1.2, 0.1, 0.22], "panel")
        b.rod([[x, 4.44, f + 1.6], [x, 4.84, f + 1.6]], 0.03, "metal", 5)
    steel_door(b, 6.2, f, "awningA", dock)
    pane(b, 9.0, dock + 1.75, f, 2.6, 1.3, bars=2)
    # Steps at the end of the platform.
    part = Model()
    stairs(part, 1.4, 0, 5, "concrete", rise=0.21, step=0.32)
    b.model(part, (9.9, 0, f + 2.7))
    for z in (0.3, 1.75):
        b.rod([[9.1, dock - 0.05 - z * 0.5, f + 2.7 + z], [9.1, dock + 0.95 - z * 0.5, f + 2.7 + z]], 0.03, "yellow", 6)
    b.rod([[9.1, dock + 0.8, f + 3.0], [9.1, dock + 0.075, f + 4.45]], 0.035, "yellow", 6)
    for x, n in ((-5.5, 3), (4.6, 5)):
        for k in range(n):
            pallet(b, x, dock - 0.01 + k * 0.142, f + 1.0, 0.06 * (-1) ** k)
    b.model(crates(), (-10.6, dock - 0.01, f + 1.3), 0.3)
    drum(b, 0.1, f + 0.7, "clothC", dock - 0.01)
    drum(b, -0.3, f + 1.35, "sheetB", dock - 0.01)
    for x in np.linspace(-w / 2 + 2, w / 2 - 2, 6):
        pane(b, x, 5.85, f, 2.2, 0.7, bars=2)
        pane(b, x, 4.6, wall / 2, 2.0, 1.2, "back", bars=2)
    for z in (-2.6, 2.6):
        for side in ("left", "right"):
            pane(b, z, 4.6, w / 2, 2.0, 1.2, side, bars=2)
    for x in (-7.0, 1.0, 7.5):
        b.box([x, h + 0.62, -1.2], [2.0, 1.0, 1.6], "metal")
        b.round([[h + 1.08, 0.5], [h + 1.2, 0.5]], "dark", (x, 0, -1.2), 12)
    return b


def garage_row():
    """Five workshops under one roof. Every master paints his own shutter."""
    b = Model()
    bays, bay, d, h = 5, 5.0, 8.6, 4.5
    w, f = bays * bay + 0.4, d / 2
    b.box([0, 0, 0.02], [w + 0.1, 0.2, d + 0.06], "concrete")
    b.box([0, h / 2, -f + 0.18], [w - 0.03, h, 0.36], "brick")
    for k in range(bays + 1):
        b.box([(k - bays / 2) * bay, h / 2 - 0.01, 0.1], [0.4, h - 0.02, d - 0.3], "brick")
    b.box([0, 3.98, f - 0.2], [w - 0.02, 1.02, 0.42], "plaster")
    b.box([0, h + 0.08, 0.35], [w + 0.5, 0.22, d + 1.2], "tin")
    for k in range(bays * 2 + 1):
        b.box([(k - bays) * bay / 2, h + 0.2, 0.35], [0.1, 0.1, d + 1.14], "tin")
    icons = (("wrench", None), (None, BOLT), ("car", None), (None, GEAR), ("wrench", None))
    colors = ("awningC", None, "awningA", None, "awningD")
    for k in range(bays):
        x = (k - (bays - 1) / 2) * bay
        kind, own = icons[k]
        b.box([x, 3.98, f + 0.05], [3.7, 0.86, 0.16], ("dark", "awningC", "dark", "awningA", "dark")[k])
        tone = ("neonB", "bulb", "neonA", "awningB", "bulb")[k]
        if kind:
            sign(b, kind, x, 3.98, f + 0.13, 0.62, tone)
        else:
            emblem(b, own, x, 3.98, f + 0.15, 0.62, tone)
        if colors[k]:
            shutter(b, x, 0.08, bay - 0.75, 3.1, f - 0.2, colors[k], k == 2)
            continue
        # An open workshop: a light, a bench and what is under repair.
        b.rod([[x - 2.1, 3.3, f - 0.5], [x + 2.1, 3.3, f - 0.5]], 0.2, "sheetD", 10)
        b.box([x, h - 0.2, 0.2], [bay - 0.38, 0.4, d - 0.8], "concrete")
        b.box([x, h - 0.48, 0.4], [1.9, 0.09, 0.3], "panel")
        b.box([x, 0.98, -f + 0.85], [3.6, 0.1, 0.9], "wood")
        for s in (1, -1):
            b.box([x + s * 1.55, 0.53, -f + 0.85], [0.12, 0.86, 0.76], "metal")
        b.box([x, 2.0, -f + 0.4], [3.3, 1.1, 0.1], "cork")
        for n in range(6):
            b.box([x - 1.3 + n * 0.5, 2.0 + 0.1 * (n % 3), -f + 0.47], [0.08, 0.55, 0.06], "red" if n % 2 else "metal")
        b.box([x + 1.55, 0.72, -1.2], [0.7, 1.2, 1.1], "red" if k == 1 else "awningC")
        for n in range(3):
            b.box([x + 1.19, 0.4 + n * 0.34, -1.2], [0.06, 0.26, 0.96], "metal")
        if k == 1:
            # An engine that hangs from its hoist.
            for s in (1, -1):
                b.rod([[x - 0.6 + s * 0.8, 0.1, 0.9], [x - 0.6, 2.6, 0.9]], 0.06, "yellow", 6)
            b.rod([[x - 0.6, 2.62, 0.9], [x - 0.6, 1.5, 0.9]], 0.025, "metal", 5)
            b.box([x - 0.6, 1.2, 0.9], [0.62, 0.52, 0.8], "metal")
            for n in range(4):
                b.box([x - 0.6, 1.49, 0.6 + n * 0.2], [0.5, 0.12, 0.13], "tin")
        else:
            for n in range(5):
                tyre(b, x - 1.4, 0.1 + n * 0.235, 0.2)
            for n in range(3):
                tyre(b, x - 0.6, 0.1 + n * 0.235, 0.5)
    for k, (x, color) in enumerate(((-w / 2 + 0.55, "clothC"), (-w / 2 + 5.6, "sheetB"), (w / 2 - 5.4, "clothB"))):
        drum(b, x - 0.18, f + 0.5, color, -0.02)
    for n in range(4):
        tyre(b, 0.0 + bay / 2, n * 0.235 - 0.02, f + 0.55)
    for x in (-7.4, 7.6):
        pane(b, x, 2.4, f, 1.2, 0.8, "back", bars=1)
    b.rod([[w / 2 - 3.0, h + 0.1, -1.0], [w / 2 - 3.0, h + 1.9, -1.0]], 0.14, "rust", 8)
    b.round([[h + 1.86, 0.26], [h + 2.0, 0.24], [h + 2.12, 0.06]], "rust", (w / 2 - 3.0, 0, -1.0), 8)
    return raised(b, w, d)


def standing_tyre(b, x, y, z, r, half, turn=0.0):
    """A tyre that stands and looks to +z."""
    part = Model()
    a = np.arange(28) / 28 * TAU
    ring = [(r * 0.58, -half * 0.8), (r * 0.9, -half), (r, -half * 0.6), (r, half * 0.6), (r * 0.9, half), (r * 0.58, half * 0.8)]
    count = len(ring)
    points = [[np.cos(t) * q, np.sin(t) * q, dz] for t in a for q, dz in ring]
    faces = [(i * count + j, i * count + (j + 1) % count, (i + 1) % 28 * count + (j + 1) % count, (i + 1) % 28 * count + j) for i in range(28) for j in range(count)]
    part.add(points, faces, "dark", True)
    for t in a:
        part.box([np.cos(t) * r, np.sin(t) * r, 0], [0.09, 0.09, half * 1.1], "dark")
    part.rows([np.stack([np.cos(a) * r * 0.62, np.sin(a) * r * 0.62, np.full(28, dz)], 1) for dz in (-half * 0.3, half * 0.3)], "tin")
    for k in range(5):
        t = k * TAU / 5 + TAU / 4
        part.box([np.cos(t) * r * 0.32, np.sin(t) * r * 0.32, 0], [r * 0.13, r * 0.13, half * 1.0], "dark")
    b.model(part, (x, y, z), turn)


def tyre_shop():
    """The largest tyre of the town stands on its roof."""
    b = Model()
    w, d, h = 14.0, 9.0, 4.6
    f = d / 2
    b.box([0, 0, 0.02], [w + 0.1, 0.2, d + 0.06], "concrete")
    b.box([0, h / 2, -f + 0.18], [w - 0.03, h, 0.36], "plaster")
    for x in (-w / 2 + 0.18, 1.6, w / 2 - 0.18):
        b.box([x, h / 2 - 0.01, 0.1], [0.36, h - 0.02, d - 0.3], "plaster")
    b.box([0, 4.0, f - 0.2], [w - 0.02, 1.2, 0.42], "awningA")
    b.box([0, h + 0.08, 0], [w + 0.5, 0.24, d + 0.5], "trim")
    # The open bay with racks of tyres.
    x = (-w / 2 + 1.6) / 2 + 0.09
    b.box([x, h - 0.22, 0.2], [8.2, 0.4, d - 0.8], "concrete")
    for s in (1, -1):
        b.box([x + s * 2.0, h - 0.5, 0.8], [1.8, 0.09, 0.28], "panel")
    for level in range(3):
        y = 0.42 + level * 1.05
        b.box([x, y, -f + 0.8], [7.4, 0.08, 0.8], "metal")
        for n in range(9):
            wheel = Model()
            tyre(wheel, 0, -0.11, 0)
            turned = Model()
            p = np.concatenate(wheel.points)
            turned.points = [np.stack([p[:, 1], p[:, 0], p[:, 2]], 1)]
            turned.faces, turned.slots, turned.soft, turned.windows, turned.count = wheel.faces, wheel.slots, wheel.soft, wheel.windows, len(p)
            b.model(turned, (x - 3.3 + n * 0.82, y + 0.37, -f + 0.8), 0.25)
    for s in (1, -1):
        b.box([x + s * 3.66, 1.7, -f + 0.8], [0.09, 3.2, 0.84], "metal")
    b.box([x + 1.6, 0.52, 0.6], [1.1, 0.86, 0.9], "red")
    b.round([[0.9, 0.1], [1.2, 0.1], [1.22, 0.3], [1.28, 0.3]], "metal", (x + 1.6, 0, 0.6), 12)
    # The office.
    ox = (1.6 + w / 2) / 2
    b.box([ox, 1.9, f - 0.24], [w / 2 - 1.95, 3.5, 0.3], "plaster")
    b.box([ox + 0.7, 1.95, f - 0.06], [2.6, 1.9, 0.14], "trim")
    b.box([ox + 0.7, 1.95, f + 0.0], [2.34, 1.64, 0.09], "shopWindow", window=True)
    steel_door(b, ox - 1.55, f - 0.1, "awningC", 0.1)
    b.box([ox, 3.33, f + 0.4], [w / 2 - 1.9, 0.1, 1.0], "metal")
    for n, tall in enumerate((5, 4, 6, 3)):
        for k in range(tall):
            tyre(b, -w / 2 + 0.75 + n * 0.74, k * 0.235 - 0.02, f + 0.6 + 0.07 * (n % 2))
    # And the tyre.
    for s in (1, -1):
        b.box([-2.0 + s * 1.15, h + 0.7, 0.6], [0.24, 1.2, 0.9], "metal")
    b.box([-2.0, h + 0.36, 0.6], [2.9, 0.36, 1.2], "metal")
    standing_tyre(b, -2.0, h + 2.45, 0.6, 2.0, 0.52)
    for s in (1, -1):
        b.box([-2.0 + s * 2.6, h + 0.4, 1.9], [0.3, 0.3, 0.4], "dark")
        b.box([-2.0 + s * 2.6, h + 0.46, 1.68], [0.22, 0.2, 0.1], "panel")
    for n in range(3):
        b.box([-4.6 + n * 1.9, 4.0, f + 0.04], [1.5, 0.12, 0.08], "bulb")
    return raised(b, w, d, 1.15)


def wreck(seed, color):
    """A car that has met the press, about four metres long and half as high as before."""
    b, rng = Model(), np.random.default_rng(seed)
    def slab(low, high, half, wide, lean):
        ring = [(-half, -wide), (-half * 0.4, -wide * 1.05), (half * 0.5, -wide * 0.96), (half, -wide * 0.9), (half * 0.97, wide), (half * 0.3, wide * 1.04), (-half * 0.5, wide * 0.95), (-half * 1.02, wide * 0.92)]
        return [np.array([[x * q + lean, y + rng.uniform(-0.05, 0.05), z * q] for x, z in ring]) for y, q in ((low, 0.94), ((low + high) / 2, 1.0), (high, 0.92))]
    b.rows(slab(0.0, 0.42, 1.95, 0.8, 0), color)
    b.rows(slab(0.36, 0.74, 1.0, 0.68, -0.1), color)
    b.rows(slab(0.44, 0.66, 0.93, 0.74, -0.1), "glassDark")
    for x in (-1.2, 1.25):
        for s in (1, -1):
            a = np.arange(10) / 10 * TAU
            b.rows([np.stack([x + np.cos(a) * 0.3, 0.2 + np.sin(a) * 0.27, np.full(10, s * z)], 1) for z in (0.62, 0.88)], "dark")
    return b


def scrapyard():
    """Cars sleep here in piles, behind a fence of old sheets."""
    b, rng = Model(), np.random.default_rng(4)
    w, d = 22.0, 15.0
    f = d / 2
    colors = ("sheetA", "rust", "sheetB", "sheetC", "sheetD")
    def fence(length, z, side, gap=None):
        x, k = -length / 2, 0
        while x < length / 2 - 0.3:
            wide = min(rng.uniform(1.5, 2.6), length / 2 - x)
            middle = x + wide / 2
            if not gap or abs(middle - gap[0]) > gap[1] + wide / 2:
                part = Model()
                sheet(part, wide - 0.02, -0.02, rng.uniform(2.15, 2.75), 0.01 * (k % 2), colors[int(rng.integers(5))], rib=0.36)
                on_side(b, part, middle, 0, z, side)
            x, k = x + wide, k + 1
    fence(w - 0.3, f - 0.12, "front", (3.2, 2.6))
    for side in ("left", "right"):
        fence(d - 0.5, w / 2 - 0.12, side)
    fence(w - 0.3, f - 0.12, "back")
    for x in (0.35, 6.05):
        b.box([x, 1.75, f - 0.15], [0.34, 3.6, 0.34], "rust")
    b.box([3.2, 3.62, f - 0.15], [6.3, 0.7, 0.26], "dark")
    for k in range(3):
        sign(b, "car", 1.6 + k * 1.6, 3.62, f - 0.01, 0.55, "neonA" if k == 1 else "bulb")
    b.box([4.75, 1.15, f - 1.7], [0.12, 2.0, 2.7], "rust")  # One wing of the gate stands open.
    # Piles of cars, each a little askew.
    paints = ("clothA", "clothC", "yellow", "white", "sheetC", "rust", "awningD", "boatB")
    n = 0
    for x, z, tall, turn in ((-8.0, -4.4, 5, 0.05), (-3.4, -4.9, 4, -0.06), (1.2, -4.8, 6, 0.04), (-8.3, 0.2, 3, 1.5), (-5.4, 0.6, 2, 1.65)):
        for k in range(tall):
            b.model(wreck(n, paints[n % 8]), (x + rng.uniform(-0.12, 0.12), 0.03 + k * 0.735, z + rng.uniform(-0.1, 0.1)), turn + rng.uniform(-0.08, 0.08))
            n += 1
    # The hut of the owner and a heap of tyres.
    b.box([8.2, 1.35, -4.4], [3.8, 2.7, 3.4], "awningB")
    b.box([8.2, 2.78, -4.4], [4.3, 0.18, 3.9], "tin")
    pane(b, 7.6, 1.6, -2.7, 1.3, 1.0, bars=1)
    b.box([9.3, 1.15, -2.68], [0.9, 2.05, 0.12], "woodDark")
    b.rod([[9.8, 2.8, -5.4], [9.8, 3.9, -5.4]], 0.1, "rust", 8)
    for x, z, tall in ((8.8, 0.6, 4), (9.6, 1.1, 3), (8.9, 1.5, 2), (9.7, 0.3, 2)):
        for k in range(tall):
            tyre(b, x, 0.04 + k * 0.235, z)
    # The crane with its magnet.
    b.box([-1.0, 0.5, 1.6], [2.6, 0.96, 2.6], "dark")
    for s in (1, -1):
        b.box([-1.0 + s * 1.2, 0.42, 1.6], [0.62, 0.86, 3.2], "metal")
    b.box([-1.0, 1.75, 1.3], [2.1, 1.6, 2.4], "yellow")
    b.box([-1.5, 2.05, 2.48], [0.8, 0.8, 0.09], "glassDark")
    arm = [[-0.6, 1.9, 1.9], [0.2, 6.6, 0.4], [1.2, 7.7, -4.2]]
    b.rod(arm[:2], 0.2, "yellow", 4, False)
    b.rod(arm[1:], [0.2, 0.13], "yellow", 4, False)
    b.rod([[-0.9, 2.4, 1.3], [0.1, 5.2, 0.85]], 0.09, "metal", 6)
    b.rod([[1.2, 7.7, -4.2], [1.2, 5.5, -4.6]], 0.03, "metal", 5)
    b.round([[5.2, 0.62], [5.44, 0.62], [5.56, 0.2]], "dark", (1.2, 0, -4.6), 14)
    b.box([5.75, 3.3, f - 0.5], [0.34, 0.24, 0.4], "bulb")
    yard = Model()
    yard.extrude([(-f, -0.4), (f + 0.7, -0.4), (f + 0.7, 0.02), (f, 0.32), (-f, 0.32)], -w / 2, w / 2, "concrete")
    yard.model(b, (0, 0.27, 0))
    return yard


def small_office():
    """Two floors of paperwork, with the stairs outside to save money."""
    b = Model()
    w, d, tall = 12.0, 8.4, 3.1
    f, h = d / 2, tall * 2 + 0.3
    b.box([0, h / 2 - 0.2, 0], [w, h + 0.4, d], "plaster")
    b.box([0, 0, 0], [w + 0.12, 0.8, d + 0.12], "concrete")
    b.box([0, tall + 0.18, 0], [w + 0.2, 0.22, d + 0.2], "trim")
    b.box([0, h + 0.04, 0], [w + 0.3, 0.2, d + 0.3], "trim")
    parapet(b, w, d, h + 0.1, "plaster", high=0.7)
    for y in (1.9, tall + 1.95):
        for k, x in enumerate((-3.9, 0.2, 3.9)):
            if y < 3 and k == 1:
                continue
            pane(b, x, y, f, 2.9, 1.35, bars=3)
            if k != 1:
                cooler(b, x + 0.6, y - 1.12, f)
        for x in (-3, 3):
            pane(b, x, y, f, 2.2, 1.2, "back", bars=2)
        for z in (-2, 2):
            pane(b, z, y, w / 2, 1.8, 1.2, "right", bars=2)
    b.box([0.2, 1.4, f + 0.04], [2.0, 2.7, 0.18], "metal")
    for s in (1, -1):
        b.box([0.2 + s * 0.45, 1.36, f + 0.1], [0.82, 2.4, 0.1], "shopWindow", window=True)
    b.box([0.2, 2.98, f + 0.7], [2.8, 0.14, 1.5], "metal")
    b.box([0.2, 2.89, f + 0.8], [0.5, 0.07, 0.5], "bulb")
    b.box([0.2, 3.5, f + 0.14], [3.6, 0.72, 0.18], "clinic")
    emblem(b, GEAR, -0.9, 3.5, f + 0.23, 0.5, "white")
    for k in range(3):
        b.box([0.7, 3.68 - k * 0.18, f + 0.24], [1.9 - k * 0.4, 0.07, 0.05], "white")
    # The stairs climb along the left wall, which is at +x.
    x = w / 2 + 0.68
    count = 14
    for k in range(count):
        b.box([x, 0.24 + k * (tall + 0.05) / count, f - 0.4 - k * 0.34], [1.15, 0.07, 0.36], "metal")
    end = f - 0.4 - count * 0.34
    b.box([x, tall + 0.24, end - 0.55], [1.2, 0.09, 1.5], "metal")
    for s in (0.54, -0.54):
        b.rod([[x + s, 0.1, f - 0.2], [x + s, tall + 0.12, end + 0.1]], 0.05, "metal", 6)
    b.rod([[x + 0.54, 1.15, f - 0.2], [x + 0.54, tall + 1.2, end + 0.1], [x + 0.54, tall + 1.2, end - 1.25]], 0.03, "yellow", 6)
    for k in range(0, count + 1, 3):
        z, y = f - 0.3 - k * 0.34, 0.15 + k * (tall + 0.05) / count
        b.rod([[x + 0.54, y, z], [x + 0.54, y + 1.04, z]], 0.024, "metal", 5)
    for z in (end - 0.1, end - 1.2):
        b.rod([[x + 0.5, -0.3, z], [x + 0.5, tall + 0.22, z]], 0.055, "metal", 6)
    part = Model()
    steel_door(part, 0, 0, "awningC")
    on_side(b, part, -(end - 0.55), tall + 0.26, w / 2, "left")
    # On the roof.
    b.round([[h, 0.8], [h + 1.5, 0.8], [h + 1.7, 0.3]], "white", (-3.2, 0, -1.6), 14)
    b.rod([[2.6, h, -1], [2.6, h + 5.2, -1]], 0.05, "metal", 6)
    for k in range(3):
        b.box([2.6, h + 3.2 + k * 0.7, -1], [1.2 - k * 0.25, 0.04, 0.04], "metal")
    b.ball([2.6, h + 5.25, -1], 0.09, "signalRed", 8, 5)
    return b


# Landmarks ------------------------------------------------------------------

def chimney():
    """Twenty-six metres of brick with red lamps for low planes."""
    b = Model()
    b.box([0, 0.9, 0], [4.6, 3.4, 4.6], "brick")
    b.box([0, 2.66, 0], [4.9, 0.3, 4.9], "limestone")
    b.round([[2.6, 1.75], [25.4, 1.12]], "brick", (0, 0, 0), 18)
    for y, r in ((8.5, 1.62), (15, 1.46), (21.4, 1.29)):
        b.round([[y, r], [y + 0.24, r]], "metal", (0, 0, 0), 18)
    b.round([[24.4, 1.2], [24.9, 1.36], [25.7, 1.38], [26.0, 1.24]], "brick", (0, 0, 0), 18)
    b.round([[25.7, 1.0], [26.03, 1.0]], "dark", (0, 0, 0), 18)
    b.box([0, 1.35, 2.32], [1.1, 2.0, 0.16], "metal")
    for k in range(38):
        y = 3.4 + k * 0.55
        b.box([0, y, 1.76 - (y - 2.6) * 0.0276 + 0.14], [0.46, 0.05, 0.05], "metal")
    for s in (0.23, -0.23):
        b.rod([[s, 3.1, 1.74 + 0.16], [s, 24.1, 1.16 + 0.16]], 0.025, "metal", 5)
    for t in (TAU / 8, TAU * 3 / 8, TAU * 5 / 8, TAU * 7 / 8):
        for y, r in ((16.6, 1.5), (24.0, 1.3)):
            b.ball([np.cos(t) * r, y, np.sin(t) * r], [0.14, 0.18, 0.14], "signalRed", 8, 5)
    return b


def water_tower():
    b = Model()
    top = 12.0
    b.box([0, -0.1, 0], [5.6, 0.6, 5.6], "concrete")
    legs = [(sx, sz) for sx in (1, -1) for sz in (1, -1)]
    for sx, sz in legs:
        b.rod([[sx * 2.3, 0.1, sz * 2.3], [sx * 1.65, top, sz * 1.65]], 0.15, "rust", 8)
    size = lambda y: 2.3 - 0.65 * y / top
    for y in (3.6, 7.6):
        r = size(y)
        for s in (1, -1):
            b.box([0, y, s * r], [r * 2, 0.14, 0.12], "rust")
            b.box([s * r, y + 0.02, 0], [0.12, 0.14, r * 2], "rust")
    for low, high in ((0.4, 3.6), (3.6, 7.6), (7.6, 11.7)):
        a, c = size(low), size(high)
        for s in (1, -1):
            b.rod([[-a, low, s * (a + 0.02)], [c, high, s * (c + 0.02)]], 0.03, "metal", 5)
            b.rod([[a, low, s * (a - 0.02)], [-c, high, s * (c - 0.02)]], 0.03, "metal", 5)
            b.rod([[s * (a + 0.02), low, -a], [s * (c + 0.02), high, c]], 0.03, "metal", 5)
            b.rod([[s * (a - 0.02), low, a], [s * (c - 0.02), high, -c]], 0.03, "metal", 5)
    b.round([[top - 0.1, 2.75], [top + 0.08, 2.75]], "metal", (0, 0, 0), 20)
    a = np.linspace(0, TAU, 21)
    for y in (0.55, 1.05):
        b.rod(np.stack([np.cos(a) * 2.68, np.full(21, top + y), np.sin(a) * 2.68], 1), 0.03, "metal", 5)
    for t in a[:-1:2]:
        b.box([np.cos(t) * 2.68, top + 0.55, np.sin(t) * 2.68], [0.05, 1.04, 0.05], "metal")
    b.round([[top + 0.05, 1.9], [top + 0.3, 2.15], [top + 3.9, 2.15]], "sheetC", (0, 0, 0), 20)
    for y in (0.9, 2.1, 3.3):
        b.round([[top + y, 2.2], [top + y + 0.12, 2.2]], "rust", (0, 0, 0), 20)
    b.round([[top + 3.86, 2.4], [top + 3.98, 2.4], [top + 5.2, 0.16]], "tin", (0, 0, 0), 20)
    b.rod([[0, 0.1, 0], [0, top + 0.1, 0]], 0.18, "rust", 8)
    b.rod([[0, top + 5.1, 0], [0, top + 6.0, 0]], 0.04, "metal", 5)
    b.ball([0, top + 6.02, 0], 0.13, "signalRed", 8, 5)
    return b


def silos():
    b = Model()
    b.box([0, -0.1, 0], [9.6, 0.6, 5.0], "concrete")
    for x, h, color in ((-2.35, 10.4, "white"), (2.35, 9.0, "sheetC")):
        for k in range(6):
            t = k * TAU / 6 + 0.3
            b.rod([[x + np.cos(t) * 1.7, 0.1, np.sin(t) * 1.7], [x + np.cos(t) * 1.7, 3.0, np.sin(t) * 1.7]], 0.11, "metal", 6)
        b.round([[1.3, 0.24], [3.0, 1.98], [3.2, 2.05], [h, 2.05], [h + 0.95, 0.42], [h + 1.2, 0.4]], color, (x, 0, 0), 20)
        for y in np.arange(4.2, h - 0.2, 1.3):
            b.round([[y, 2.1], [y + 0.1, 2.1]], color, (x, 0, 0), 20)
        for s in (0.2, -0.2):
            b.rod([[x + s, 3.0, 2.22], [x + s, h + 0.6, 2.22]], 0.025, "metal", 5)
        for y in np.arange(3.2, h + 0.4, 0.4):
            b.box([x, y, 2.22], [0.42, 0.04, 0.04], "metal")
    b.box([0, 10.0, 0], [2.6, 0.12, 0.8], "metal")
    b.rod([[4.7, 0.2, 0], [4.7, 8.8, 0], [3.9, 10.2, 0], [2.6, 10.1, 0]], 0.13, "rust", 8)
    return b


# Things in the yards --------------------------------------------------------

def wire_fence():
    """Three metres of mesh. The wires are drawn as thin bars, far enough apart to stay calm."""
    b = Model()
    b.box([0, 0.0, 0], [2.96, 0.34, 0.2], "concrete")
    for x in (-1.46, 1.46):
        b.rod([[x, -0.2, 0], [x, 2.06, 0]], 0.045, "metal", 6)
    for y in (0.3, 1.98):
        b.rod([[-1.5, y, 0], [1.5, y, 0]], 0.028, "metal", 5)
    for k in range(9):
        x = -1.4 + k * 0.35
        for s in (1, -1):
            low, high = np.array([x, 0.3]), np.array([x + s * 1.68, 1.98])
            if abs(high[0]) > 1.44:
                high = low + (high - low) * ((np.sign(high[0]) * 1.44 - low[0]) / (high[0] - low[0]))
            if abs(high[1] - low[1]) > 0.1:
                b.rod([[low[0], low[1], s * 0.012], [high[0], high[1], s * 0.012]], 0.009, "tin", 3, False)
    for s in (1, -1):
        for y in (0.65, 1.0, 1.35, 1.7):
            b.rod([[-s * 1.44, y, s * 0.012], [-s * 1.44 + s * (1.98 - y), 1.98, s * 0.012]], 0.009, "tin", 3, False)
    return b


def pallets():
    b = Model()
    for k in range(7):
        pallet(b, 0.03 * (-1) ** k, k * 0.142 - 0.02, 0, 0.05 * np.sin(k * 2.1))
    part = Model()
    pallet(part, 0, 0, 0)
    p = np.concatenate(part.points)
    c, s = np.cos(1.25), np.sin(1.25)
    b.add(np.stack([p[:, 0], (p[:, 2] + 0.57) * s + p[:, 1] * c - 0.02, -(p[:, 2] + 0.57) * c + p[:, 1] * s + 1.1], 1), part.faces, "wood")
    return b


def drums():
    b = Model()
    for x, z, color in ((-0.65, 0, "clothC"), (0.0, 0.12, "sheetB"), (0.66, -0.06, "clothC"), (-0.3, -0.58, "yellow"), (0.36, -0.52, "rust")):
        drum(b, x, z, color, -0.03)
    a = np.arange(14) / 14 * TAU
    b.rows([np.stack([np.full(14, x), 0.27 + np.cos(a) * r, 0.86 + np.sin(a) * r], 1) for x, r in ((-0.42, 0.27), (-0.4, 0.3), (-0.12, 0.29), (-0.1, 0.31), (-0.07, 0.29), (0.18, 0.29), (0.2, 0.31), (0.23, 0.29), (0.46, 0.3), (0.48, 0.27))], "sheetB", True)
    return b


def tyre_pile():
    b = Model()
    for x, z, tall in ((0, 0, 5), (0.72, 0.1, 4), (-0.7, 0.14, 3), (0.3, 0.72, 2), (-0.42, 0.78, 1), (1.4, -0.05, 2)):
        for k in range(tall):
            tyre(b, x + 0.03 * np.sin(k * 3 + x), k * 0.235 - 0.02, z + 0.03 * np.cos(k * 2 + z))
    return b


def forklift():
    b = Model()
    b.box([0, 0.62, -0.35], [1.06, 0.62, 1.9], "yellow")
    b.box([0, 0.86, -1.12], [1.1, 0.78, 0.5], "dark")
    b.box([0, 1.0, -0.3], [0.56, 0.18, 0.56], "dark")
    b.box([0, 1.32, -0.62], [0.54, 0.6, 0.14], "dark", lean=-0.15)
    for sx in (1, -1):
        b.rod([[sx * 0.46, 0.9, 0.5], [sx * 0.44, 2.1, 0.2]], 0.035, "metal", 6)
        b.rod([[sx * 0.46, 1.1, -0.95], [sx * 0.44, 2.1, -0.75]], 0.035, "metal", 6)
        for z, r in ((0.32, 0.31), (-0.95, 0.25)):
            rim(b, (sx * 0.52, r - 0.02, z), r, "white")
        b.box([sx * 0.26, 1.2, 0.72], [0.09, 2.3, 0.12], "metal")
        b.box([sx * 0.26, 0.09, 1.36], [0.13, 0.05, 1.2], "metal")
        b.box([sx * 0.26, 0.42, 0.83], [0.11, 0.72, 0.07], "metal")
    b.box([0, 2.12, -0.28], [1.0, 0.07, 1.1], "metal")
    for y in (0.3, 0.7, 2.3):
        b.box([0, y, 0.735], [0.62, 0.09, 0.05], "metal")
    b.rod([[0, 0.9, 0.42], [0, 1.24, 0.14]], 0.03, "metal", 5)
    b.round([[1.22, 0.17], [1.26, 0.17]], "dark", (0, 0, 0.12), 10)
    b.ball([0.3, 2.2, -0.7], [0.07, 0.09, 0.07], "fruitB", 8, 5)
    return b


def truck(cab, box, stripes):
    """A parked lorry, thirteen metres long, that looks to +z."""
    b = Model()
    # The tractor.
    b.box([0, 0.78, 4.0], [1.0, 0.3, 5.0], "dark")
    b.box([0, 1.95, 5.35], [2.4, 2.2, 1.9], cab)
    b.extrude([(4.42, 3.0), (6.24, 3.0), (5.85, 3.62), (4.42, 3.78)], -1.12, 1.12, cab)
    b.box([0, 2.5, 6.29], [2.16, 0.9, 0.09], "glassDark")
    b.box([0, 1.55, 6.32], [1.7, 0.66, 0.09], "dark")
    for k in range(3):
        b.box([0, 1.36 + k * 0.19, 6.37], [1.6, 0.05, 0.05], "tin")
    b.box([0, 0.8, 6.3], [2.44, 0.42, 0.28], "dark")
    for s in (1, -1):
        b.box([s * 0.95, 1.12, 6.32], [0.36, 0.2, 0.1], "white")
        b.box([s * 1.21, 2.45, 5.6], [0.06, 0.8, 0.95], "glassDark")
        b.box([s * 1.42, 2.4, 6.2], [0.16, 0.62, 0.12], "dark")
        b.rod([[s * 1.15, 2.72, 6.1], [s * 1.42, 2.74, 6.2]], 0.025, "metal", 5)
        b.box([s * 1.1, 0.72, 4.05], [0.36, 0.52, 1.1], "tin")
        for z in (5.35, 2.7):
            rim(b, (s * 1.08, 0.5, z), 0.52)
            b.box([s * 1.08, 1.1, z], [0.4, 0.06, 1.2], "dark")
        for z in (-4.0, -5.25):
            rim(b, (s * 1.05, 0.5, z), 0.52)
        b.box([s * 0.42, 0.95, -1.6], [0.14, 0.26, 9.6], "metal")
        b.rod([[s * 0.8, 0.0, 0.6], [s * 0.8, 1.05, 0.6]], 0.07, "metal", 6)
        b.box([s * 1.0, 0.95, -6.62], [0.44, 0.16, 0.07], "red")
        for k in range(4):
            b.box([s * 1.275, 1.32, 1.6 - k * 2.3], [0.05, 0.1, 0.3], "fruitB")
    # The trailer.
    b.box([0, 2.55, -1.9], [2.46, 2.8, 9.4], box)
    b.box([0, 1.16, -1.9], [2.58, 0.2, 9.5], "metal")
    b.box([0, 3.98, -1.9], [2.58, 0.12, 9.5], "metal")
    for s in (1, -1):
        for k in range(12):
            b.box([s * 1.235, 2.55, 2.4 - k * 0.78], [0.05, 2.66, 0.1], box)
        b.box([s * 1.262, 2.1, -1.9], [0.05, 0.5, 9.2], stripes)
        b.box([s * 0.6, 2.55, -6.62], [1.1, 2.6, 0.08], box)
        b.rod([[s * 0.3, 1.3, -6.7], [s * 0.3, 3.85, -6.7]], 0.025, "metal", 5)
    return b


INDUSTRY = {
    "factory": factory,
    "metalDepotA": lambda: metal_depot("sheetA", BOLT, True),
    "metalDepotB": lambda: metal_depot("sheetB", [[(x * 0.7, y * 0.7) for x, y in shape] for shape in SIGNS["wrench"]]),
    "loadingStore": loading_store,
    "garageRow": garage_row,
    "tyreShop": tyre_shop,
    "scrapyard": scrapyard,
    "smallOffice": small_office,
    "chimney": chimney,
    "waterTower": water_tower,
    "silos": silos,
    "wireFence": wire_fence,
    "pallets": pallets,
    "drums": drums,
    "tyrePile": tyre_pile,
    "forklift": forklift,
    "truckA": lambda: truck("clothA", "white", "clothC"),
    "truckB": lambda: truck("boatB", "sheetD", "yellow"),
}
