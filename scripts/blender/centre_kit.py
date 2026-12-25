"""The buildings of the centre. build_regions.py places them.

The rules of town_kit.py hold here as well: models stand at the origin and look to +z,
and parts that touch are pushed into each other, so no two faces share a plane."""
import numpy as np

from town_kit import TAU, Model, apartment, cooler, disc, hip_roof, roof_things, shop_front, sign, signal_head, window

SIDES = {"front": 0, "back": np.pi, "left": np.pi / 2, "right": -np.pi / 2}


def pane(b, x, y, z, width, height, side="front", bars=1, frame="trim"):
    """A plain window for tall buildings, lighter than the one of the houses."""
    part = Model()
    part.box([0, 0, 0.02], [width + 0.18, height + 0.18, 0.1], frame)
    part.box([0, 0, 0.055], [width, height, 0.06], "window", window=True)
    for k in range(bars):
        part.box([((k + 1) / (bars + 1) - 0.5) * width, 0, 0.07], [0.06, height - 0.04, 0.08], frame)
    turn = SIDES[side]
    c, s = np.cos(turn), np.sin(turn)
    b.model(part, [x * c + z * s, y, -x * s + z * c], turn)


def parapet(b, width, depth, top, wall, trim="trim", high=0.8):
    front = depth / 2
    for s in (1, -1):
        b.box([s * (width / 2 - 0.02), top + high / 2 - 0.1, 0], [0.3, high, depth + 0.16], wall)
        b.box([s * (width / 2 - 0.02), top + high - 0.06, 0], [0.42, 0.12, depth + 0.3], trim)
        b.box([0, top + high / 2 - 0.1, s * (front - 0.02)], [width - 0.28, high - 0.04, 0.3], wall)
        b.box([0, top + high - 0.065, s * (front - 0.02)], [width - 0.4, 0.12, 0.42], trim)


def stairs(b, width, front, count, material="stone", rise=0.16, step=0.36):
    """Steps in front of a door. The highest one ends at the wall."""
    for k in range(count):
        low, back = -0.3 - k * 0.02, front - 0.1 - k * 0.01
        high, ahead = rise * (count - k), front + step * (k + 1)
        b.box([0, (low + high) / 2, (back + ahead) / 2], [width + k * 0.3, high - low, ahead - back], material)


def column(b, x, z, bottom, top, radius, material="limestone"):
    b.box([x, bottom + 0.11, z], [radius * 2.7, 0.3, radius * 2.7], material)
    b.round([[bottom + 0.2, radius * 1.2], [bottom + 0.34, radius * 1.2], [bottom + 0.42, radius], [top - 0.42, radius * 0.86], [top - 0.3, radius * 1.15], [top - 0.18, radius * 1.15]], material, (x, 0, z), 14)
    b.box([x, top - 0.09, z], [radius * 2.7, 0.24, radius * 2.7], material)


def star(size, x=0.0, y=0.0):
    a = np.arange(10) / 10 * TAU + TAU / 4
    return [(x + np.cos(t) * size * (1, 0.42)[k % 2], y + np.sin(t) * size * (1, 0.42)[k % 2]) for k, t in enumerate(a)]


def outline(b, points, z, material, x=0.0, y=0.0, thick=0.08):
    b.rows([np.array([[x + u, y + v, z + dz] for u, v in points]) for dz in (-0.03, thick - 0.03)], material)


def office_block():
    """Offices of many small firms above a row of shops, with their boards outside."""
    b, rng = Model(), np.random.default_rng(11)
    bays, bay, ground, tall, floors, depth = 5, 3.4, 4.0, 3.2, 6, 12.5
    width, front = bays * bay + 0.8, depth / 2
    height = ground + floors * tall
    b.box([0, height / 2 - 0.2, 0], [width, height + 0.4, depth], "plaster")
    b.box([0, 0, 0], [width + 0.1, 0.9, depth + 0.1], "stone")
    b.box([0, ground - 0.16, 0], [width + 0.3, 0.36, depth + 0.3], "trim")
    xs = [(i - (bays - 1) / 2) * bay for i in range(bays)]
    for i, x in enumerate(xs):
        if i == 2:
            b.box([x, 1.6, front + 0.03], [2.4, 3.0, 0.14], "dark")
            for s in (1, -1):
                b.box([x + s * 0.55, 1.5, front + 0.09], [1.0, 2.5, 0.08], "shopWindow", window=True)
                b.box([x + s * 0.12, 1.4, front + 0.17], [0.05, 0.7, 0.06], "metal")
            b.box([x, 0.08, front + 0.5], [2.8, 0.26, 1.0], "stone")
        else:
            shop_front(b, x, front, bay - 0.25, ["awningC", None, None, "awningA", "awningD"][i], rng)
    for level in range(floors):
        y = ground + level * tall
        for x in xs:
            pane(b, x, y + 1.75, front, 2.6, 1.7)
            pane(b, x, y + 1.75, front, 2.2, 1.5, "back")
        for z in (-3.9, 0, 3.9):
            for side in ("left", "right"):
                pane(b, z, y + 1.75, width / 2, 2.2, 1.6, side)
    # Piers between the windows run up to the roof.
    for k in range(bays + 1):
        b.box([(k - bays / 2) * bay, (ground + height) / 2, front + 0.08], [0.42, height - ground + 0.1, 0.42], "trim")
    # The boards of the firms: colours and lines instead of words.
    for i, level, color in ((0, 0, "boardC"), (1, 0, "boardB"), (3, 0, "boardA"), (4, 0, "boardC"), (1, 1, "red"), (3, 2, "boardB")):
        y = ground + level * tall + 0.4
        b.box([xs[i], y, front + 0.17], [2.7, 0.62, 0.16], color)
        b.box([xs[i] + 0.25, y + 0.08, front + 0.26], [1.6, 0.14, 0.05], "white" if color != "boardB" else "dark")
        b.box([xs[i] + 0.05, y - 0.14, front + 0.26], [1.2, 0.08, 0.05], "white" if color != "boardB" else "dark")
        outline(b, disc(0.2, 0, 0, 10), front + 0.26, "white" if color != "boardB" else "dark", xs[i] - 0.98, y, 0.05)
    for i, level in ((0, 2), (4, 1), (2, 3), (1, 4), (3, 4)):
        cooler(b, xs[i] + 0.7, ground + level * tall + 0.42, front)
    parapet(b, width, depth, height, "plaster")
    b.box([-4, height + 1.1, -2.6], [3.4, 2.4, 3.0], "plaster")
    b.box([-4, height + 2.34, -2.6], [3.7, 0.14, 3.3], "trim")
    # A board on the roof, held from behind.
    for x in (0.6, 3.5, 6.4):
        b.rod([[x, height - 0.1, 2.2], [x, height + 4.1, 3.5]], 0.07, "metal")
        b.rod([[x, height - 0.1, 3.8], [x, height + 4.0, 3.75]], 0.07, "metal")
    b.box([3.5, height + 2.9, 3.98], [7.4, 2.9, 0.2], "dark")
    b.box([3.5, height + 2.9, 4.08], [7.1, 2.6, 0.08], "boardA")
    sign(b, "cup", 1.7, height + 2.9, 4.15, 1.6, "white")
    for k, w in enumerate((3.0, 2.4, 1.6)):
        b.box([4.2 + w / 2 - 0.9, height + 3.6 - k * 0.6, 4.14], [w, 0.28, 0.06], "white")
    return b


def office_tower():
    """The tallest house of the town: glass from the pavement to the roof."""
    b = Model()
    width, depth, ground, tall, floors = 19.0, 14.5, 5.0, 3.3, 9
    front = depth / 2
    height = ground + floors * tall
    b.box([0, height / 2 - 0.2, 0], [width, height + 0.4, depth], "glassBlue")
    b.box([0, 0, 0], [width + 0.3, 0.7, depth + 0.3], "stone")
    for level in range(floors + 1):
        b.box([0, ground + level * tall - 0.05, 0], [width + 0.36, 0.5, depth + 0.36], "dark")
    for level in range(floors):
        y = ground + level * tall + 1.7
        for k in range(6):
            pane(b, (k - 2.5) * 3.1, y, front, 2.75, 2.55, bars=0, frame="metal")
            pane(b, (k - 2.5) * 3.1, y, front, 2.75, 2.55, "back", 0, "metal")
        for k in range(4):
            for side in ("left", "right"):
                pane(b, (k - 1.5) * 3.3, y, width / 2, 2.95, 2.55, side, 0, "metal")
    for sx in (1, -1):
        for sz in (1, -1):
            b.box([sx * (width / 2 - 0.1), height / 2, sz * (front - 0.1)], [0.7, height + 0.3, 0.7], "white")
    # A high hall with a canopy.
    for k in range(6):
        if k not in (2, 3):
            b.box([(k - 2.5) * 3.1, 2.5, front + 0.05], [2.8, 3.9, 0.12], "shopWindow", window=True)
    b.box([0, 2.45, front + 0.06], [5.6, 4.0, 0.16], "dark")
    for x in (-1.95, -0.66, 0.66, 1.95):
        b.box([x, 1.85, front + 0.13], [1.16, 2.7, 0.08], "shopWindow", window=True)
        b.box([x + (0.42 if x < 0 else -0.42), 1.7, front + 0.2], [0.05, 0.9, 0.06], "metal")
    b.box([0, 3.95, front + 1.3], [7.4, 0.26, 2.9], "white")
    b.box([0, 3.8, front + 1.5], [6.2, 0.1, 0.24], "panel")
    for x in (-3.3, 3.3):
        b.rod([[x, 0, front + 2.4], [x, 3.9, front + 2.4]], 0.09, "metal", 10)
    b.box([0, 0.1, front + 1.4], [8.0, 0.3, 2.9], "stone")
    # The crown carries a light that is seen from everywhere.
    b.box([0, height + 0.9, 0], [width - 1.6, 1.8, depth - 1.6], "dark")
    b.box([0, height + 1.2, 0], [width - 1.4, 0.16, depth - 1.4], "neonB")
    b.box([0, height + 1.85, 0], [width - 1.2, 0.2, depth - 1.2], "white")
    outline(b, disc(1.25, 0, 0, 20), front + 0.24, "white", 0, height - 2.0)
    outline(b, [(-0.7, -0.5), (-0.25, 0.1), (0.05, -0.15), (0.6, 0.6), (0.8, 0.45), (0.1, -0.6), (-0.2, -0.3), (-0.5, -0.65)], front + 0.32, "neonB", 0, height - 2.0)
    for x, high in ((-5, 4.5), (-4, 3.0), (5, 6.0)):
        b.rod([[x, height + 1.8, 0], [x, height + 1.8 + high, 0]], 0.05, "metal")
    b.ball([5, height + 7.9, 0], 0.14, "signalRed", 8, 6)
    return b


def hotel():
    """Three stars, all of them on the sign."""
    b = Model()
    width, depth, ground, tall, floors = 15.6, 11.5, 4.2, 3.0, 6
    front = depth / 2
    height = ground + floors * tall
    b.box([0, height / 2 - 0.2, 0], [width, height + 0.4, depth], "plaster")
    b.box([0, 0, 0], [width + 0.12, 1.2, depth + 0.12], "stone")
    b.box([0, ground - 0.05, 0], [width + 0.4, 0.4, depth + 0.4], "limestone")
    # The middle stands out over its whole height.
    b.box([0, height / 2 + 0.4, front + 0.3], [4.6, height + 0.8, 1.2], "limestone")
    for level in range(floors):
        y = ground + level * tall
        pane(b, -0.95, y + 1.55, front + 0.9, 1.45, 1.75, bars=0)
        pane(b, 0.95, y + 1.55, front + 0.9, 1.45, 1.75, bars=0)
        if level:
            b.box([0, y, 0], [width + 0.14, 0.16, depth + 0.14], "trim")
        for x in (-6.2, -3.7, 3.7, 6.2):
            pane(b, x, y + 1.3, front, 1.5, 2.1)
            pane(b, x, y + 1.6, front, 1.4, 1.5, "back")
        for s in (1, -1):
            # One balcony for two rooms, with a wall between them.
            x = s * 4.95
            b.box([x, y + 0.12, front + 0.62], [4.5, 0.16, 1.4], "trim")
            b.box([x, y + 0.62, front + 1.27], [4.42, 0.84, 0.05], "glassBlue")
            b.box([x, y + 1.09, front + 1.27], [4.5, 0.08, 0.1], "metal")
            b.box([x, y + 0.85, front + 0.6], [0.09, 1.34, 1.24], "trim")
            for q in (1, -1):
                b.box([x + q * 2.2, y + 0.65, front + 0.63], [0.05, 0.92, 1.2], "metal")
        for z in (-3.2, 0.2, 3.4):
            for side in ("left", "right"):
                pane(b, z, y + 1.6, width / 2, 1.4, 1.5, side)
    # Ground floor: a lit lobby and a canopy above a red carpet.
    for x in (-6.0, -3.85, 3.85, 6.0):
        b.box([x, 2.25, front + 0.04], [1.95, 2.8, 0.14], "dark")
        b.box([x, 2.25, front + 0.1], [1.7, 2.5, 0.08], "shopWindow", window=True)
    b.box([0, 1.9, front + 0.92], [3.6, 3.2, 0.12], "dark")
    for x in (-0.86, 0.86):
        b.box([x, 1.75, front + 0.99], [1.55, 2.7, 0.08], "shopWindow", window=True)
        b.box([x * 0.25, 1.6, front + 1.06], [0.06, 1.0, 0.07], "yellow")
    b.box([0, 0.06, front + 1.75], [4.8, 0.3, 2.1], "stone")
    b.box([0, 0.215, front + 1.8], [1.9, 0.04, 2.14], "red")
    b.box([0, 3.72, front + 2.1], [5.6, 0.34, 2.8], "red")
    b.box([0, 3.72, front + 2.1], [5.7, 0.1, 2.9], "yellow")
    for k in range(6):
        b.ball([(k - 2.5) * 0.95, 3.54, front + 3.3], 0.09, "bulb", 7, 5)
    for x in (-2.55, 2.55):
        b.rod([[x, 0.1, front + 2.6], [x, 3.6, front + 2.6]], 0.07, "yellow", 8)
        b.round([[0.05, 0.3], [0.65, 0.4]], "white", (x * 1.35, 0, front + 1.2), 10)
        b.ball([x * 1.35, 1.25, front + 1.2], [0.42, 0.72, 0.42], "leafA", 8, 6)
    # The sign stands out from the wall, so that it is read along the street.
    b.box([width / 2 + 0.42, height - 4.4, front - 0.6], [0.3, 7.6, 1.7], "dark")
    for y in (height - 7.2, height - 1.8):
        b.box([width / 2 + 0.12, y, front - 0.6], [0.5, 0.14, 0.14], "metal")
    for k in range(3):
        for s in (1, -1):
            points = np.array([[0, height - 6.9 + k * 1.5 + v, front - 0.6 + u] for u, v in star(0.62)])
            b.rows([points + [width / 2 + 0.42 + s * q, 0, 0] for q in (0.13, 0.21)], "neonA")
    for s in (1, -1):
        part = Model()
        sign(part, "letterH", 0, 0, 0.18, 1.3, "neonB")
        b.model(part, (width / 2 + 0.42, height - 1.75, front - 0.6), s * TAU / 4)
    parapet(b, width, depth, height, "plaster")
    b.box([0, height + 0.88, front + 0.3], [5.0, 0.2, 1.6], "trim")
    roof_things(b, 10, depth, height, np.random.default_rng(5))
    return b


def bank():
    """Columns outside, so that nobody asks what is inside."""
    b = Model()
    width, depth, height = 15.0, 11.0, 9.2
    front = depth / 2
    b.box([0, height / 2 - 0.1, -0.9], [width, height + 0.2, depth - 1.8], "limestone")
    b.box([0, 0.075, 0], [width + 0.5, 1.75, depth + 0.5], "stone")
    stairs(b, 8.4, front + 0.2, 6)
    wall = front - 1.8
    for x in (-5.6, -3.4, 3.4, 5.6):
        pane(b, x, 2.9, wall, 1.35, 2.6)
        pane(b, x, 6.5, wall, 1.35, 1.9)
    for x in (-1.2, 1.2):
        pane(b, x, 6.5, wall, 1.35, 1.9)
    b.box([0, 2.65, wall + 0.05], [3.6, 3.6, 0.2], "stone")
    for s in (1, -1):
        b.box([s * 0.72, 2.45, wall + 0.14], [1.3, 3.0, 0.1], "woodDark")
        for y in (1.75, 3.1):
            b.box([s * 0.72, y, wall + 0.2], [0.9, 1.0, 0.06], "wood")
        b.box([s * 0.16, 2.35, wall + 0.22], [0.07, 0.7, 0.08], "yellow")
    for k in range(6):
        column(b, (k - 2.5) * 2.72, front - 0.45, 0.94, height - 0.35, 0.42)
    b.box([0, height + 0.15, 0], [width + 0.5, 1.2, depth + 0.3], "limestone")
    b.box([0, height + 0.8, 0], [width + 1.0, 0.26, depth + 0.8], "trim")
    # The gable with a coin.
    w, y = width / 2 + 0.35, height + 0.9
    b.rows([np.array([[-w, y, z], [w, y, z], [0, y + 2.5, z]]) for z in (front - 1.4, front + 0.05)], "limestone")
    for s in (1, -1):
        b.rod([[s * (w + 0.1), y + 0.05, front + 0.05], [0, y + 2.62, front + 0.05]], 0.2, "trim", 4, False)
    outline(b, disc(0.78, 0, 0, 20), front + 0.09, "yellow", 0, y + 0.98)
    outline(b, disc(0.6, 0, 0, 20), front + 0.15, "bulb", 0, y + 0.98)
    b.box([0, height + 1.5, -2.2], [width - 2.6, 1.4, depth - 5.6], "limestone")
    b.box([0, height + 2.24, -2.2], [width - 2.2, 0.16, depth - 5.2], "trim")
    for z in (-3.6, -0.6):
        for side in ("left", "right"):
            pane(b, z, 2.9, width / 2, 1.3, 2.4, side)
            pane(b, z, 6.5, width / 2, 1.3, 1.8, side)
    for x in (-5, -1.7, 1.7, 5):
        pane(b, x, 3.0, front, 1.3, 2.2, "back")
        pane(b, x, 6.5, front, 1.3, 1.8, "back")
    # Two cash machines beside the stairs.
    for x in (-6.1, 6.1):
        b.box([x, 1.15, front + 0.55], [1.25, 2.3, 0.8], "clinic")
        b.box([x, 1.62, front + 0.97], [0.72, 0.5, 0.08], "panel")
        b.box([x, 1.2, front + 1.0], [0.8, 0.1, 0.26], "metal")
        b.box([x, 2.36, front + 0.62], [1.45, 0.14, 1.1], "white")
    return b


def arcade():
    """An old shopping passage: an arch leads to its lit windows."""
    b, rng = Model(), np.random.default_rng(4)
    width, depth, ground, tall, floors = 16.4, 11.0, 5.2, 3.2, 2
    front, gap, deep = depth / 2, 4.4, 3.6
    height = ground + floors * tall
    wing = (width - gap) / 2
    for s in (1, -1):
        b.box([s * (gap / 2 + wing / 2), ground / 2, 0], [wing, ground + 0.6, depth], "limestone")
    b.box([0, ground / 2, -deep / 2], [gap + 0.2, ground + 0.56, depth - deep - 0.06], "plaster")
    b.box([0, height / 2 + ground / 2 + 0.1, 0], [width - 0.04, height - ground + 0.3, depth - 0.04], "limestone")
    b.box([0, -0.16, 0], [width + 0.1, 1.18, depth + 0.1], "stone")
    stairs(b, gap - 0.5, front, 2, rise=0.2)
    # The arch closes the corners of the opening.
    a = np.linspace(0, np.pi, 17)
    r, spring = gap / 2, ground - gap / 2 - 0.35
    for k in range(16):
        two = a[k : k + 2]
        shape = [(np.cos(t) * r, spring + np.sin(t) * r) for t in two]
        shape += [(np.cos(two[1]) * r * 1.0, ground + 0.1), (np.cos(two[0]) * r, ground + 0.1)]
        b.rows([np.array([[x, y, z] for x, y in shape]) for z in (front - 0.5, front - 0.06)], "limestone")
        ring = [(np.cos(t) * q, spring + np.sin(t) * q) for t, q in ((two[0], r - 0.08), (two[1], r - 0.08), (two[1], r + 0.32), (two[0], r + 0.32))]
        b.rows([np.array([[x, y, z] for x, y in ring]) for z in (front - 0.56, front + 0.14)], "trim")
    for s in (1, -1):
        b.box([s * (r + 0.12), spring / 2 + 0.1, front - 0.2], [0.4, spring + 0.1, 0.62], "trim")
    b.box([0, spring + r + 0.18, front + 0.08], [0.5, 0.75, 0.42], "limestone")
    # Inside: windows on three sides below a row of lights.
    back = front - deep
    for x in (-1.05, 1.05):
        b.box([x, 1.95, back + 0.05], [1.95, 2.9, 0.14], "dark")
        b.box([x, 1.95, back + 0.11], [1.7, 2.6, 0.08], "shopWindow", window=True)
    for s in (1, -1):
        b.box([s * (r - 0.03), 1.9, back + 1.6], [0.14, 2.8, 2.5], "dark")
        b.box([s * (r - 0.09), 1.9, back + 1.6], [0.08, 2.5, 2.2], "shopWindow", window=True)
    b.box([0, 3.75, back + 0.12], [3.4, 0.5, 0.2], "red")
    sign(b, "cone", -1.2, 3.75, back + 0.24, 0.34, "bulb")
    sign(b, "cup", 0, 3.75, back + 0.24, 0.34, "bulb")
    sign(b, "apple", 1.2, 3.75, back + 0.24, 0.34, "bulb")
    for z in (back + 0.9, back + 2.3):
        b.box([0, ground - 0.02, z], [2.6, 0.1, 0.2], "bulb")
    for s in (1, -1):
        for k in range(2):
            shop_front(b, s * (gap / 2 + 1.6 + k * 2.75), front, 2.6, "awningD" if s > 0 else "awningA", rng, ["fruitB", "fruitA"] if k == 1 and s > 0 else None)
    b.box([0, ground + 0.12, 0], [width + 0.36, 0.3, depth + 0.36], "trim")
    for level in range(floors):
        y = ground + level * tall
        for k in range(6):
            x = (k - 2.5) * 2.62
            pane(b, x, y + 1.75, front - 0.02, 1.4, 1.9)
            if level == 0:
                b.box([x, y + 2.92, front + 0.08], [1.8, 0.16, 0.36], "trim")
            pane(b, x, y + 1.75, front - 0.02, 1.3, 1.6, "back")
            # Thin half columns between the windows.
            if k and level == 0:
                b.box([x - 1.31, ground + tall + 0.1, front + 0.02], [0.32, tall * 2 - 0.2, 0.24], "trim")
        for z in (-3.2, 0, 3.2):
            for side in ("left", "right"):
                pane(b, z, y + 1.75, width / 2 - 0.02, 1.3, 1.6, side)
    parapet(b, width, depth, height, "limestone")
    b.rows([np.array([[x, height + y, z] for x, y in ((-3.2, 0.4), (3.2, 0.4), (3.2, 0.95), (1.8, 1.25), (0.9, 1.9), (-0.9, 1.9), (-1.8, 1.25), (-3.2, 0.95))]) for z in (front - 0.4, front + 0.24)], "limestone")
    outline(b, disc(0.42, 0, 0, 16), front + 0.27, "clock", 0, height + 1.15)
    b.box([0, height + 1.27, front + 0.34], [0.05, 0.28, 0.03], "dark")
    b.box([0.1, height + 1.15, front + 0.355], [0.22, 0.05, 0.03], "dark")
    return b


def town_hall():
    """The town hall, with a clock that is always right and a door that is mostly shut."""
    b = Model()
    width, depth, ground, tall = 23.0, 11.5, 1.1, 3.7
    front = depth / 2
    height = ground + 3 * tall
    b.box([0, height / 2, 0], [width, height, depth], "plaster")
    b.box([0, 0.2, 0], [width + 0.3, 1.8, depth + 0.3], "stone")
    b.box([0, height / 2 + 0.2, front + 0.4], [9.4, height + 0.4, 2.4], "limestone")
    b.box([0, 0.35, front + 0.4], [9.7, 1.48, 2.7], "stone")
    face = front + 1.6
    for level in range(3):
        y = ground + level * tall
        if level:
            b.box([0, y, 0], [width + 0.24, 0.22, depth + 0.24], "trim")
        for s in (1, -1):
            for x in (6.3, 8.5, 10.4):
                window(b, s * x, y + 1.95, front, 1.2, 1.9)
            for z in (-3.4, 0, 3.4):
                pane(b, z, y + 1.95, width / 2, 1.2, 1.8, "left" if s > 0 else "right")
        for k in range(7):
            pane(b, (k - 3) * 3.0, y + 1.95, front, 1.2, 1.8, "back")
    for x in (-2.7, 0, 2.7):
        pane(b, x, ground + tall + 1.75, face, 1.3, 2.6)
        pane(b, x, ground + 2 * tall + 1.95, face, 1.3, 1.9)
    # The porch carries a balcony for speeches.
    for x in (-4.0, -1.55, 1.55, 4.0):
        column(b, x, face + 1.75, ground - 0.02, ground + tall - 0.2, 0.32)
    b.box([0, ground + tall - 0.12, face + 1.05], [9.6, 0.4, 2.5], "trim")
    b.box([0, 0.48, face + 1.15], [9.2, 1.24, 2.5], "stone")
    stairs(b, 6.0, face + 2.35, 6, rise=0.175)
    for k in range(17):
        b.round([[ground + tall + 0.05, 0.1], [ground + tall + 0.3, 0.06], [ground + tall + 0.55, 0.12], [ground + tall + 0.85, 0.07]], "limestone", ((k - 8) * 0.56, 0, face + 2.05), 6)
    b.box([0, ground + tall + 0.9, face + 2.05], [9.4, 0.16, 0.32], "limestone")
    for s in (1, -1):
        b.box([s * 4.6, ground + tall + 0.53, face + 1.02], [0.24, 0.84, 2.2], "limestone")
        b.box([s * 0.75, ground + 1.45, face + 0.06], [1.36, 2.8, 0.16], "woodDark")
        b.box([s * 0.75, ground + 2.1, face + 0.15], [0.9, 1.0, 0.06], "shopWindow", window=True)
        b.box([s * 0.2, ground + 1.3, face + 0.2], [0.07, 0.6, 0.09], "yellow")
        b.box([s * 2.7, ground + 2.3, face + 0.12], [0.24, 0.5, 0.28], "bulb")
        # Flags lean out over the balcony.
        foot, tip = np.array([s * 3.95, ground + tall * 2 - 0.4, face]), np.array([s * 3.95, ground + tall * 2 + 1.9, face + 2.1])
        b.rod([foot, tip], 0.05, "metal")
        t = np.linspace(0.42, 0.98, 6)
        top = foot + (tip - foot) * t[:, None]
        rows = [np.array([p + [0.03 + 0.07 * np.sin(k * 1.4), 0, 0], p + [-0.03 + 0.07 * np.sin(k * 1.4), 0, 0], p + [-0.03 + 0.12 * np.sin(k * 1.4 + 0.8), -1.5, 0.05], p + [0.03 + 0.12 * np.sin(k * 1.4 + 0.8), -1.5, 0.05]]) for k, p in enumerate(top)]
        b.rows(rows, "red")
    b.box([0, height + 0.12, 0], [width + 0.7, 0.34, depth + 0.7], "trim")
    b.box([0, height + 0.42, front + 0.4], [10.0, 0.3, 3.0], "trim")
    hip_roof(b, width + 0.3, depth + 0.3, height + 0.22, 2.3, "copper")
    # The clock tower.
    y, z = height + 0.4, front - 0.4
    b.box([0, y + 2.4, z], [3.8, 5.2, 3.8], "limestone")
    b.box([0, y + 4.95, z], [4.4, 0.3, 4.4], "trim")
    for turn in range(4):
        part = Model()
        outline(part, disc(1.18, 0, 0, 24), 1.92, "trim")
        outline(part, disc(1.0, 0, 0, 24), 1.98, "clock")
        for k in range(12):
            t = k / 12 * TAU
            part.box([np.sin(t) * 0.84, np.cos(t) * 0.84, 2.04], [0.09, 0.09, 0.05], "dark")
        part.box([0.02, 0.31, 2.05], [0.08, 0.72, 0.04], "dark")
        part.box([0.22, 0.1, 2.07], [0.5, 0.1, 0.04], "dark", 0)
        b.model(part, (0, y + 3.3, z), turn * TAU / 4)
    b.rows([np.array([[sx * w, y + h, z + sz * w] for sx, sz in ((-1, -1), (1, -1), (1, 1), (-1, 1))]) for h, w in ((5.05, 2.05), (5.5, 1.9), (7.6, 0.12))], "copper")
    b.rod([[0, y + 7.4, z], [0, y + 9.0, z]], 0.05, "yellow")
    b.ball([0, y + 8.1, z], 0.18, "yellow", 8, 6)
    return b


def corner_flat():
    """Flats with a round front from the thirties."""
    b, rng = Model(), np.random.default_rng(8)
    width, depth, ground, tall, floors = 12.4, 10.0, 3.7, 3.1, 5
    front = depth / 2
    height = ground + floors * tall
    b.box([0, height / 2 - 0.2, 0], [width, height + 0.4, depth], "plaster")
    b.box([0, 0, 0], [width + 0.1, 0.9, depth + 0.1], "stone")
    shop_front(b, -4.0, front, 3.6, "awningC", rng)
    shop_front(b, 4.0, front, 3.6, "awningC", rng, ["fruitC", "fruitB"])
    b.box([0, 1.5, front + 0.03], [2.9, 2.9, 0.14], "trim")
    for s in (1, -1):
        b.box([s * 0.56, 1.4, front + 0.08], [1.05, 2.5, 0.1], "shutter")
        b.box([s * 0.56, 1.75, front + 0.14], [0.66, 1.4, 0.05], "shopWindow", window=True)
    b.box([0, 0.06, front + 0.42], [3.1, 0.24, 0.86], "stone")
    b.box([0, 3.3, front + 0.3], [0.5, 0.1, 0.34], "bulb")
    # The bow: half an oval that begins above the door.
    reach, half = 1.9, 3.5
    a = np.linspace(0, np.pi, 17)

    def bow(low, high, grow, material):
        line = [(np.cos(t) * (half + grow), front - 0.25 - grow * 0.5 + np.sin(t) * (reach + 0.25 + grow * 1.5)) for t in a]
        b.rows([np.array([[x, y, z] for x, z in line]) for y in (low, high)], material)

    bow(ground - 0.05, height + 0.35, 0, "plaster")
    for level in range(floors + 1):
        y = ground + level * tall
        bow(y - 0.16, y + 0.1, 0.14, "trim")
        if level:
            b.box([0, y - 0.03, 0], [width + 0.14, 0.18, depth + 0.14], "trim")
    for level in range(floors):
        y = ground + level * tall + 1.7
        for t in np.radians([35, 63, 90, 117, 145]):
            x, z = np.cos(t) * half, front - 0.25 + np.sin(t) * (reach + 0.25)
            out = np.arctan2(np.cos(t) / half, np.sin(t) / (reach + 0.25))
            part = Model()
            part.box([0, 0, 0.0], [1.36, 1.84, 0.16], "trim")
            part.box([0, 0, 0.055], [1.18, 1.66, 0.08], "window", window=True)
            part.box([0, 0, 0.075], [0.06, 1.62, 0.09], "trim")
            b.model(part, (x, y, z), out)
        for s in (1, -1):
            window(b, s * 4.85, y - 0.05, front, 1.3, 1.6, box=(level + (s > 0)) % 2 == 0)
            pane(b, s * 3.6, y, front, 1.3, 1.6, "back")
            for side in ("left", "right"):
                if s > 0:
                    pane(b, -2.6, y, width / 2, 1.2, 1.5, side)
                    pane(b, 2.2, y, width / 2, 1.2, 1.5, side)
        pane(b, 0, y, front, 1.3, 1.6, "back")
    for level in (1, 3):
        cooler(b, -4.85, ground + level * tall + 0.42, front)
    parapet(b, width, depth, height, "plaster")
    bow(height + 0.3, height + 0.52, 0.12, "trim")
    roof_things(b, 8, depth, height, rng)
    return b


def shop_house():
    """Two floors: a coffee house below and its terrace on the roof."""
    b, rng = Model(), np.random.default_rng(2)
    width, depth, ground, height = 9.4, 9.0, 3.7, 7.3
    front = depth / 2
    b.box([0, height / 2 - 0.2, 0], [width, height + 0.4, depth], "plaster")
    b.box([0, 0, 0], [width + 0.1, 0.9, depth + 0.1], "stone")
    shop_front(b, -2.3, front, 4.4, "awningD", rng)
    shop_front(b, 2.3, front, 4.4, "awningD", rng)
    b.box([0, ground + 0.02, 0], [width + 0.24, 0.24, depth + 0.24], "trim")
    for x in (-3.0, 0, 3.0):
        pane(b, x, ground + 1.75, front, 2.1, 2.1, bars=2, frame="shutter")
        pane(b, x, ground + 1.75, front, 1.5, 1.5, "back")
    for z in (-2.4, 2.4):
        for side in ("left", "right"):
            pane(b, z, ground + 1.75, width / 2, 1.4, 1.5, side)
    # The sign hangs across the pavement.
    b.rod([[4.4, ground + 0.75, front - 0.1], [4.4, ground + 0.75, front + 1.25]], 0.035, "metal")
    b.round([[-0.06, 0.52], [0.06, 0.52]], "dark", (0, 0, 0), 4)
    b.points[-1] = np.stack([b.points[-1][:, 1] + 4.4, b.points[-1][:, 0] + ground + 0.2, b.points[-1][:, 2] + front + 0.7], 1)
    for s in (1, -1):
        part = Model()
        sign(part, "cup", 0, 0, 0.08, 0.42, "bulb")
        b.model(part, (4.4, ground + 0.2, front + 0.7), s * TAU / 4)
    parapet(b, width, depth, height, "plaster", high=0.5)
    for k in range(25):
        b.box([(k - 12) * 0.38, height + 0.72, front - 0.05], [0.04, 0.66, 0.04], "metal")
    b.box([0, height + 1.06, front - 0.05], [width - 0.2, 0.07, 0.09], "metal")
    for x, color in ((-2.7, "awningA"), (0.3, "awningB"), (3.1, "awningA")):
        z = front - 1.9
        b.rod([[x, height, z], [x, height + 2.5, z]], 0.04, "wood")
        b.rows([np.stack([np.cos(np.arange(8) / 8 * TAU) * r + x, np.full(8, height + h), np.sin(np.arange(8) / 8 * TAU) * r + z], 1) for h, r in ((2.0, 1.35), (2.08, 1.35), (2.6, 0.08))], color)
        b.round([[height + 0.72, 0.5], [height + 0.79, 0.5]], "white", (x, 0, z), 12)
        for q in (0.85, -0.85):
            b.box([x + q, height + 0.4, z], [0.4, 0.5, 0.4], "wood")
    t = np.linspace(-1, 1, 21)
    y = height + 2.9 - 0.3 * (1 - t * t)
    b.rod(np.stack([t * 4.3, y, np.full(21, front - 0.35)], 1), 0.012, "dark", 4)
    for k in range(1, 20, 2):
        b.ball([t[k] * 4.3, y[k] - 0.09, front - 0.35], [0.06, 0.08, 0.06], "bulb", 6, 4)
    for s in (1, -1):
        b.rod([[s * 4.3, height + 0.2, front - 0.35], [s * 4.3, height + 2.95, front - 0.35]], 0.04, "wood")
    b.box([-2.6, height + 1.15, -2.6], [2.6, 2.4, 2.6], "plaster")
    b.box([-2.6, height + 2.4, -2.6], [2.9, 0.14, 2.9], "trim")
    b.box([-2.6, height + 1.1, -1.28], [0.95, 2.0, 0.1], "shutter")
    return b


def traffic_mast():
    """For wide streets: a second set of lamps hangs above the lane."""
    b = Model()
    b.box([0, 0.1, 0], [0.5, 0.36, 0.5], "concrete")
    b.rod([[0, 0.2, 0], [0, 5.9, 0]], [0.12, 0.09], "metal", 10)
    b.rod([[0.35, 5.75, 0], [-4.6, 6.0, 0]], [0.08, 0.05], "metal", 8)
    b.rod([[0, 5.0, 0], [-1.3, 5.8, 0]], 0.035, "metal", 6)
    b.model(signal_head(), (0, 3.0, 0.1))
    b.box([-4.2, 5.5, 0.1], [0.6, 1.24, 0.05], "dark")
    b.model(signal_head(), (-4.2, 5.5, 0.1), scale=1.2)
    return b


def tea_monument():
    """The pride of the town: a glass of tea, seven metres high, in a fountain."""
    b = Model()
    b.round([[-2.4, 6.6], [0.2, 6.6], [0.26, 6.5]], "stone", sides=24, soft=False)
    b.round([[0.1, 5.7], [0.86, 5.7], [0.92, 5.6]], "limestone", sides=24, soft=False)
    b.round([[0.6, 5.2], [0.95, 5.2]], "glassBlue", sides=24, soft=False)
    b.round([[0.5, 2.9], [1.5, 2.7], [1.56, 2.6]], "limestone", sides=16, soft=False)
    # Saucer, glass and tea.
    b.round([[1.5, 1.1], [1.62, 1.5], [1.95, 2.95], [2.03, 2.95], [1.8, 1.7], [1.74, 0.3]], "white", sides=32)
    b.round([[1.84, 2.5], [1.93, 3.05], [1.99, 3.05], [2.005, 2.98]], "red", sides=32)
    profile = [[1.76, 1.0], [1.95, 1.22], [2.6, 1.42], [3.4, 1.34], [4.3, 1.06], [5.1, 1.0], [6.0, 1.18], [6.8, 1.42]]
    b.round(profile, "tea", sides=28)
    b.round([[6.72, 1.42], [7.5, 1.66], [7.56, 1.64], [7.56, 1.56], [6.85, 1.3]], "glassBlue", sides=28)
    b.round([[6.7, 1.44], [6.82, 1.47], [6.9, 1.46]], "bulb", sides=28)
    b.round([[7.46, 1.68], [7.6, 1.7], [7.62, 1.6]], "white", sides=28)
    # A spoon leans in the glass and two lumps of sugar wait beside it.
    b.rod([[0.5, 6.2, 0.2], [1.25, 7.6, 0.5], [2.1, 9.2, 0.84]], [0.07, 0.08, 0.13], "white", 8)
    b.ball([2.2, 9.4, 0.88], [0.24, 0.34, 0.12], "white", 10, 6)
    b.box([1.9, 2.32, 1.35], [0.62, 0.62, 0.62], "white", 0.5)
    b.box([1.25, 2.3, 1.95], [0.58, 0.58, 0.58], "white", 1.1)
    # Jets around it, and lamps below the water.
    for k in range(12):
        a = k / 12 * TAU
        c, s = np.sin(a), np.cos(a)
        b.rod([[c * 4.6, 0.9, s * 4.6], [c * 4.1, 1.75, s * 4.1], [c * 3.6, 1.7, s * 3.6], [c * 3.25, 0.9, s * 3.25]], 0.035, "white", 5)
        b.round([[0.9, 0.14], [1.0, 0.12]], "panel", (np.sin(a + TAU / 24) * 4.4, 0, np.cos(a + TAU / 24) * 4.4), 8)
    return b


def simit_cart():
    """A cart with rings of bread behind glass."""
    b = Model()
    b.box([0, 0.85, 0], [1.7, 0.7, 0.85], "red")
    b.box([0, 1.23, 0], [1.8, 0.08, 0.95], "wood")
    b.box([0, 0.86, 0.43], [1.5, 0.1, 0.04], "yellow")
    for sx in (1, -1):
        for sz in (1, -1):
            b.box([sx * 0.82, 1.65, sz * 0.4], [0.05, 0.84, 0.05], "white")
        b.rows([np.stack([np.full(12, sx * 0.88 + dx), 0.36 + np.cos(np.arange(12) / 12 * TAU) * 0.36, np.sin(np.arange(12) / 12 * TAU) * 0.36], 1) for dx in (-0.03, 0.03)], "dark")
    b.box([0, 1.6, 0], [1.6, 0.04, 0.78], "white")
    b.box([0, 2.05, 0], [1.72, 0.08, 0.9], "white")
    b.box([0, 1.98, 0.2], [1.3, 0.06, 0.08], "bulb")
    a = np.arange(9) / 8 * TAU
    for y in (1.3, 1.66):
        for k in range(5):
            for s in (0.18, -0.18):
                b.rod(np.stack([np.cos(a) * 0.11 + (k - 2) * 0.3, np.full(9, y + (k % 2) * 0.012), np.sin(a) * 0.11 + s], 1), 0.036, "bottleB", 5)
    n = 8
    for k in range(n):
        x0 = -1.0 + k * 2.0 / n
        b.extrude([(-0.62, 2.3), (0, 2.62), (0.62, 2.3), (0.62, 2.24), (0, 2.54), (-0.62, 2.24)], x0, x0 + 2.0 / n, "awningA" if k % 2 else "awningB")
    for s in (1, -1):
        b.box([s * 0.82, 2.24, 0], [0.05, 0.44, 0.05], "white")
        b.rod([[s * 0.6, 0.95, -0.4], [s * 0.6, 1.0, -0.95]], 0.03, "wood")
    b.box([0, 1.0, -0.95], [1.3, 0.05, 0.05], "wood")
    return b


CENTRE = {
    "officeBlock": office_block,
    "officeTower": office_tower,
    "hotel": hotel,
    "bank": bank,
    "arcade": arcade,
    "townHall": town_hall,
    "cornerFlat": corner_flat,
    "shopHouse": shop_house,
    "centreFlatA": lambda: apartment(8, 6, 4, True, (0, 3)),
    "centreFlatB": lambda: apartment(9, 5, 5, True, (1, 3)),
    "teaMonument": tea_monument,
    "trafficMast": traffic_mast,
    "simitCart": simit_cart,
}
