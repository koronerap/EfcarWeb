"""The west side of the hill: the wedding hall, the villas, the terraces with a
view and the signs of the road. build_regions.py places them.

The rules of town_kit.py hold here as well."""
import numpy as np

from town_kit import TAU, Model
from hill_kit import bulbs
from industry_kit import emblem
from yard_kit import text

FLOOR = 0.24  # Metres from the ground to the top of the floors here.

HEART = [[(0, -0.5), (0.3, -0.2), (0.5, 0.08), (0.5, 0.3), (0.36, 0.45), (0.18, 0.45), (0, 0.27), (-0.18, 0.45), (-0.36, 0.45), (-0.5, 0.3), (-0.5, 0.08), (-0.3, -0.2)]]


def block(b, x, y, z, material):
    """A box between two values on every axis."""
    (x0, x1), (y0, y1), (z0, z1) = x, y, z
    b.box([(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], [x1 - x0, y1 - y0, z1 - z0], material)


def glazing(b, x, y, z, width, height, side="front", bars=1, frame="metal"):
    """A large window with thin bars. `z` is the wall, `x` runs to the right on it."""
    part = Model()
    part.box([0, 0, 0.02], [width + 0.16, height + 0.16, 0.1], frame)
    part.box([0, 0, 0.055], [width, height, 0.07], "window", window=True)
    for k in range(bars):
        part.box([((k + 1) / (bars + 1) - 0.5) * width, 0, 0.075], [0.07, height - 0.02, 0.08], frame)
    turn = {"front": 0, "right": np.pi / 2, "left": -np.pi / 2}[side]
    c, s = np.cos(turn), np.sin(turn)
    b.model(part, [x * c + z * s, y, -x * s + z * c], turn)


def blossoms(b, path, size, count, seed):
    """Flowers and leaves along a path."""
    rng = np.random.default_rng(seed)
    path = np.asarray(path, float)
    metres = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))])
    for k in range(count):
        at = np.array([np.interp((k + 0.5) / count * metres[-1], metres, path[:, i]) for i in range(3)])
        r = size * rng.uniform(0.75, 1.15)
        b.ball(at + rng.uniform(-0.3, 0.3, 3) * size, [r, r * 0.9, r], ("flower", "white", "leafA", "flower", "awningB", "leafB")[k % 6], 7, 4)


def wedding_chair():
    b = Model()
    b.box([0, 0.24, 0], [0.42, 0.48, 0.42], "white")
    b.box([0, 0.68, -0.18], [0.42, 0.54, 0.07], "white")
    b.box([0, 0.72, -0.175], [0.45, 0.13, 0.1], "yellow")
    return b


def wedding_table(seed):
    """A round table with a long white cloth, set for five."""
    b = Model()
    b.round([[0, 0.86], [0.7, 0.76], [0.74, 0.76]], "white", sides=14, soft=False)
    b.round([[0.72, 0.5], [0.752, 0.5]], "flower", sides=14)
    b.round([[0.74, 0.07], [1.0, 0.05], [1.04, 0.1]], "yellow", sides=8)
    blossoms(b, [[-0.1, 1.12, 0], [0.1, 1.12, 0]], 0.12, 5, seed)
    for k in range(5):
        a = k * TAU / 5 + seed * 0.4
        away = np.array([np.sin(a), 0, np.cos(a)])
        b.model(wedding_chair(), away * 1.22, a + np.pi)
        b.round([[0.735, 0.08], [0.76, 0.12]], "awningB", away * 0.62, 9)
    return b


def balloons(b, x, z, low, seed):
    rng = np.random.default_rng(seed)
    b.box([x, low + 0.07, z], [0.26, 0.18, 0.26], "yellow")
    for k in range(6):
        a = k * TAU / 6 + rng.uniform(0, 0.4)
        r = 0.32 if k % 2 else 0.12
        top = np.array([x + np.sin(a) * r, low + 2.0 + 0.36 * (k % 3), z + np.cos(a) * r])
        b.rod([[x, low + 0.12, z], (np.array([x, low + 0.9, z]) + top) / 2 - [0, 0.25, 0], top - [0, 0.19, 0]], 0.006, "white", 3)
        b.ball(top, [0.17, 0.21, 0.17], ("red", "white", "yellow", "flower")[k % 4], 8, 6)


def wedding_hall():
    """Every Saturday somebody gets married up here. The view is included."""
    b = Model()
    w, d = 40.0, 24.0
    b.box([0, -0.11, 0], [w, 0.7, d], "limestone")
    # The hall.
    hw, h, back, face = 25.0, 6.4, -11.4, -2.0
    middle, deep = (back + face) / 2, face - back
    b.box([0, h / 2 + 0.1, middle], [hw, h, deep], "trim")
    b.box([0, 0.48, middle], [hw + 0.24, 0.62, deep + 0.24], "limestone")
    b.box([0, h + 0.2, middle], [hw + 0.8, 0.42, deep + 0.8], "white")
    b.box([0, h + 0.62, middle], [hw + 0.3, 0.56, deep + 0.3], "trim")
    b.box([0, h + 0.93, middle], [hw + 0.6, 0.14, deep + 0.6], "yellow")
    b.box([0, h + 0.98, middle], [hw - 0.4, 0.12, deep - 0.4], "concrete")
    for x in (-10.4, -7.0, 7.0, 10.4):
        # Tall windows with a round head.
        glazing(b, x, 3.0, face, 1.9, 3.7, bars=1, frame="white")
        head = [(np.cos(a) * 1.08, np.sin(a) * 0.95) for a in np.linspace(0, np.pi, 9)]
        b.rows([np.array([[x + px, 4.9 + py, z] for px, py in head]) for z in (face - 0.05, face + 0.13)], "yellow")
        b.rows([np.array([[x + px * 0.8, 4.96 + py * 0.78, z] for px, py in head]) for z in (face, face + 0.16)], "panel")
    for x in (-12.3, -8.7, -5.3, 5.3, 8.7, 12.3):
        b.box([x, h / 2 + 0.3, face + 0.06], [0.5, h - 0.5, 0.34], "white")
        b.box([x, h - 0.12, face + 0.1], [0.72, 0.34, 0.5], "yellow")
    for s, side in ((1, "right"), (-1, "left")):
        for k in (-1, 1):
            glazing(b, -s * (middle + k * 2.3), 3.0, hw / 2, 1.8, 3.4, side, frame="white")
    # The porch before the doors.
    b.box([0, 5.3, face + 1.7], [9.6, 0.7, 4.0], "white")
    b.box([0, 5.3, face + 1.7], [9.74, 0.2, 4.14], "yellow")
    b.box([0, 4.94, face + 1.9], [7.6, 0.07, 0.4], "panel")
    for x in (-4.2, -2.1, 2.1, 4.2):
        b.round([[FLOOR - 0.04, 0.42], [FLOOR + 0.22, 0.42], [FLOOR + 0.26, 0.28], [4.6, 0.24], [4.68, 0.4], [5.0, 0.4]], "white", (x, 0, face + 3.2), 14)
    b.box([0, 1.95, face + 0.03], [3.9, 3.5, 0.12], "yellow")
    for s in (1, -1):
        b.box([s * 0.9, 1.88, face + 0.08], [1.7, 3.26, 0.12], "woodDark")
        b.box([s * 0.9, 2.2, face + 0.13], [1.2, 2.1, 0.08], "window", window=True)
        b.box([s * 0.18, 1.5, face + 0.2], [0.05, 0.9, 0.07], "yellow")
    # The name on the roof.
    top, front = h + 1.0, face + 0.1
    for x in (-7.2, -2.4, 2.4, 7.2):
        b.rod([[x, top - 0.1, front - 0.1], [x, top + 2.2, front - 0.1]], 0.06, "metal", 6)
        b.rod([[x, top + 1.7, front - 0.1], [x, top - 0.06, front - 1.5]], 0.04, "metal", 5)
    b.box([0, top + 1.45, front], [16.6, 2.3, 0.14], "dark")
    text(b, "MANZARA", 0, top + 1.95, front + 0.07, 1.0, "bulb")
    text(b, "DÜĞÜN SALONU", 0, top + 0.86, front + 0.07, 0.78, "neonA")
    for s in (1, -1):
        emblem(b, HEART, s * 6.9, top + 1.5, front + 0.1, 1.25, "signalRed")
    # The carpet, and the gate of flowers at its end.
    b.box([0, FLOOR + 0.015, (face + 11.9) / 2], [2.2, 0.05, 11.9 - face - 0.2], "red")
    gate = 10.6
    arch = [[np.cos(a) * 1.75, 2.3 + np.sin(a) * 1.2, gate] for a in np.linspace(0, np.pi, 11)]
    path = [[1.75, FLOOR - 0.04, gate]] + arch + [[-1.75, FLOOR - 0.04, gate]]
    for z in (-0.24, 0.24):
        b.rod(np.array(path) + [0, 0, z], 0.05, "white", 6)
    blossoms(b, np.array(path) + [0, 0.14, 0], 0.25, 54, 5)
    emblem(b, HEART, 0, 4.0, gate + 0.3, 0.72, "signalRed")
    for s in (1, -1):
        for k, z in enumerate((2.6, 5.2, 7.8)):
            # Posts with flowers beside the carpet.
            b.round([[FLOOR - 0.03, 0.2], [FLOOR + 0.05, 0.2], [FLOOR + 0.08, 0.05], [FLOOR + 0.95, 0.05], [FLOOR + 1.0, 0.16]], "white", (s * 1.55, 0, z), 9)
            blossoms(b, [[s * 1.55, FLOOR + 1.1, z - 0.06], [s * 1.55, FLOOR + 1.1, z + 0.06]], 0.15, 5, 20 + k)
        balloons(b, s * 2.75, gate + 0.1, FLOOR, 30 + s)
    # Tables under the lamps.
    for i, x in enumerate((-16.2, -12.0, -7.8, 7.8, 12.0)):
        for k, z in enumerate((3.4, 7.6)):
            b.model(wedding_table(i * 2 + k), (x, FLOOR - 0.01, z))
    for x in (-18.6, -5.4, 5.4, 14.6):
        for z in (0.7, 10.6):
            b.rod([[x, FLOOR - 0.05, z], [x, 4.0, z]], 0.05, "white", 6)
    for a, c in ((-18.6, -5.4), (5.4, 14.6)):
        for z0, z1 in ((0.7, 0.7), (10.6, 10.6), (0.7, 10.6), (10.6, 0.7)):
            level = 3.92 if z0 == z1 else 3.8 if z0 < z1 else 3.68
            bulbs(b, (a, level, z0), (c, level, z1), 0.5 if z0 == z1 else 0.62, 17 if c < 0 else 12)
    # Boxes with hedges along the edge. The place at the right belongs to the car.
    for x in (-17.6, -13.9, -10.2, -6.5, 6.5, 10.2):
        b.box([x, FLOOR + 0.2, 11.55], [3.1, 0.46, 0.6], "white")
        b.box([x, FLOOR + 0.56, 11.55], [2.9, 0.42, 0.44], "leafB")
        blossoms(b, [[x - 1.3, FLOOR + 0.78, 11.55], [x + 1.3, FLOOR + 0.78, 11.55]], 0.09, 8, 40)
    return b


def ribbon():
    """For the wedding car: ribbons and flowers on the bonnet of the small classic, and tins behind it."""
    b = Model()
    b.rod([[0.6, 0.905, 0.86], [0.34, 0.925, 1.4], [0.02, 0.885, 1.93]], 0.022, "white", 5)
    b.rod([[-0.6, 0.905, 0.86], [-0.34, 0.925, 1.4], [-0.02, 0.885, 1.93]], 0.022, "white", 5)
    blossoms(b, [[-0.24, 0.97, 1.45], [0.24, 0.97, 1.45]], 0.11, 11, 3)
    for k in range(4):
        x = (k - 1.5) * 0.3
        end = -2.55 - 0.22 * (k % 2)
        b.rod([[x * 0.6, 0.32, -1.92], [x, 0.05, -2.2], [x, 0.03, end]], 0.008, "rope", 4)
        b.round([[0.0, 0.055], [0.13, 0.055]], ("tin", "yellow", "red", "tin")[k], (x, 0.005, end - 0.05), 8)
    return b


def sunbed(b, x, z, turn, low):
    part = Model()
    part.box([0, 0.3, 0.25], [0.62, 0.08, 1.4], "white")
    part.box([0, 0.51, -0.66], [0.62, 0.08, 0.62], "white", lean=0.75)
    for s in (1, -1):
        for at in (-0.3, 0.8):
            part.box([s * 0.26, 0.13, at], [0.05, 0.3, 0.05], "metal")
    b.model(part, (x, low, z), turn)


PLOT = (17.0, 15.0)  # Metres one villa and its garden take.


def plot(b, gate, color):
    """The ground of a villa, with the wall and the gate at the street."""
    w, d = PLOT
    b.box([0, -0.11, 0], [w, 0.7, d], "concrete")
    front = d / 2 - 0.25
    for x0, x1 in ((-w / 2 + 0.1, gate - 1.9), (gate + 1.9, w / 2 - 0.1)):
        if x1 - x0 < 0.4:
            continue
        block(b, (x0, x1), (FLOOR - 0.04, FLOOR + 0.8), (front - 0.12, front + 0.12), color)
        block(b, (x0 - 0.04, x1 + 0.04), (FLOOR + 0.78, FLOOR + 0.88), (front - 0.17, front + 0.17), "greyTrim")
    for s in (1, -1):
        block(b, (gate + s * 1.9 - 0.2, gate + s * 1.9 + 0.2), (FLOOR - 0.05, FLOOR + 1.25), (front - 0.22, front + 0.22), "greyTrim")
        b.box([gate + s * 1.9, FLOOR + 1.3, front], [0.24, 0.16, 0.24], "bulb")
        block(b, (s * (w / 2 - 0.2) - 0.1, s * (w / 2 - 0.2) + 0.1), (FLOOR - 0.03, FLOOR + 0.72), (-d / 2 + 0.2, front - 0.1), color)


def garden_strip(b, x0, x1, z, seed):
    block(b, (x0, x1), (FLOOR - 0.03, FLOOR + 0.16), (z - 0.4, z + 0.4), "greyTrim")
    block(b, (x0 + 0.08, x1 - 0.08), (FLOOR + 0.1, FLOOR + 0.2), (z - 0.32, z + 0.32), "soil")
    rng = np.random.default_rng(seed)
    for x in np.arange(x0 + 0.45, x1 - 0.3, 0.72):
        r = rng.uniform(0.26, 0.36)
        b.ball([x, FLOOR + 0.2 + r * 0.7, z], [r, r, r * 0.9], ("leafA", "leafB", "leafC")[int(rng.integers(3))], 8, 5)


def steps_lamp(b, x, z):
    b.round([[FLOOR - 0.03, 0.05], [FLOOR + 0.5, 0.05]], "metal", (x, 0, z), 8)
    b.round([[FLOOR + 0.49, 0.075], [FLOOR + 0.6, 0.075]], "bulb", (x, 0, z), 8)


def roof(b, x, z, top, material="greyTrim", over=0.35):
    """A flat roof with an edge that stands out. `x` and `z` are the walls below."""
    block(b, (x[0] - over, x[1] + over), (top - 0.08, top + 0.26), (z[0] - over, z[1] + over), material)
    block(b, (x[0] - over + 0.3, x[1] + over - 0.3), (top + 0.2, top + 0.32), (z[0] - over + 0.3, z[1] + over - 0.3), "concrete")


def rail(b, x0, x1, z, y):
    """A balustrade of glass."""
    b.box([(x0 + x1) / 2, y + 0.45, z], [x1 - x0, 0.86, 0.04], "glassBlue")
    b.box([(x0 + x1) / 2, y + 0.92, z], [x1 - x0 + 0.06, 0.06, 0.09], "metal")


def villa_pool():
    """The one with the pool. Nobody has ever been seen in it."""
    b = Model()
    plot(b, -5.2, "white")
    low, high = FLOOR - 0.04, 3.3
    block(b, (-7.6, 3.2), (low, high), (-6.9, -0.9), "white")
    block(b, (-2.6, 7.4), (high - 0.06, 6.5), (-6.6, 0.5), "plaster")
    roof(b, (-7.6, -2.6), (-6.9, -0.9), high)
    roof(b, (-2.6, 7.4), (-6.6, 0.5), 6.5, "woodDark")
    block(b, (6.9, 7.25), (low, high), (-0.2, 0.15), "metal")
    block(b, (6.9, 7.25), (low, high), (-6.3, -5.95), "metal")
    # Wood behind the open ground floor.
    block(b, (3.1, 3.32), (low, high - 0.1), (-6.7, -1.1), "wood")
    b.box([5.2, high - 0.08, -3.0], [3.4, 0.08, 0.3], "panel")
    glazing(b, 0.4, 1.72, -0.9, 4.2, 2.6, bars=2)
    b.box([-5.2, 1.4, -0.86], [1.25, 2.4, 0.12], "woodDark")
    b.box([-4.75, 1.4, -0.78], [0.05, 0.9, 0.06], "metal")
    glazing(b, -3.35, 1.95, -0.9, 1.0, 1.7, bars=0)
    glazing(b, 0.3, 4.85, 0.5, 4.2, 2.3, bars=2)
    glazing(b, 5.2, 4.85, 0.5, 2.9, 2.3, bars=1)
    glazing(b, 3.0, 4.85, 7.4, 3.4, 1.6, "right", bars=1)
    glazing(b, -3.8, 1.9, 7.6, 2.6, 1.4, "left", bars=1)
    # The pool, with its lamps below the edge.
    (x0, x1), (z0, z1) = (0.6, 7.6), (2.3, 6.1)
    for z in (z0 - 0.25, z1 + 0.25):
        block(b, (x0 - 0.5, x1 + 0.5), (low, FLOOR + 0.22), (z - 0.25, z + 0.25), "limestone")
    for x in (x0 - 0.24, x1 + 0.24):
        block(b, (x - 0.25, x + 0.25), (low, FLOOR + 0.21), (z0 - 0.05, z1 + 0.05), "limestone")
    block(b, (x0 - 0.05, x1 + 0.05), (low, FLOOR + 0.1), (z0 - 0.05, z1 + 0.05), "glassBlue")
    for z in (z0 + 0.02, z1 - 0.02):
        b.box([(x0 + x1) / 2, FLOOR + 0.13, z], [x1 - x0 - 0.3, 0.05, 0.05], "neonB")
    for s in (0, 0.55):
        b.rod([[x0 - 0.2, FLOOR + 0.15, z0 + 1.2 + s], [x0 - 0.2, FLOOR + 0.85, z0 + 1.2 + s], [x0 + 0.2, FLOOR + 0.85, z0 + 1.2 + s], [x0 + 0.2, FLOOR + 0.05, z0 + 1.2 + s]], 0.022, "metal", 6)
    for k in range(2):
        sunbed(b, -1.4 - k * 1.0, 3.9, 0.0, FLOOR - 0.01)
    garden_strip(b, -2.6, 0.2, 6.4, 4)
    for z in (0.9, 3.0, 5.0):
        steps_lamp(b, -7.4, z)
    return b


def villa_terrace():
    """Two white boxes and a roof terrace with a frame for vines that never grew."""
    b = Model()
    plot(b, 4.6, "greyWall")
    low, high = FLOOR - 0.04, 3.4
    x, z = (-7.4, 7.2), (-6.8, -0.4)
    block(b, x, (low, high), z, "greyWall")
    roof(b, x, z, high, "white")
    block(b, (-7.1, 0.6), (high + 0.2, 6.6), (-6.5, -1.4), "white")
    roof(b, (-7.1, 0.6), (-6.5, -1.4), 6.6)
    # A tower of dark wood where the stairs are.
    block(b, (0.4, 2.6), (low, 7.4), (-6.2, -3.0), "woodDark")
    block(b, (0.2, 2.8), (7.3, 7.52), (-6.4, -2.8), "greyTrim")
    glazing(b, 1.5, 5.6, -3.0, 0.9, 2.4, bars=0)
    glazing(b, -4.3, 1.8, -0.4, 5.2, 2.6, bars=2)
    b.box([4.6, 1.45, -0.36], [1.3, 2.5, 0.12], "wood")
    b.box([5.05, 1.45, -0.28], [0.05, 0.9, 0.06], "metal")
    glazing(b, 1.4, 1.95, -0.4, 3.0, 1.5, bars=1)
    b.box([4.6, 2.98, 0.45], [2.4, 0.14, 1.9], "white")
    b.box([4.6, 2.89, 0.5], [0.8, 0.06, 0.24], "panel")
    glazing(b, -5.1, 5.1, -1.4, 3.2, 2.1, bars=1)
    glazing(b, -1.3, 5.1, -1.4, 2.6, 2.1, bars=1)
    glazing(b, -3.9, 5.1, 7.1, 2.4, 1.4, "left", bars=1)
    glazing(b, 3.6, 1.9, 7.2, 3.2, 1.6, "right", bars=1)
    floor = high + 0.3
    rail(b, 3.0, 7.1, -0.5, floor)
    b.box([7.1, floor + 0.45, -3.6], [0.04, 0.86, 6.1], "glassBlue")
    b.box([7.1, floor + 0.92, -3.6], [0.09, 0.06, 6.2], "metal")
    for px in (3.3, 6.7):
        for pz in (-5.8, -1.4):
            b.box([px, floor + 1.2, pz], [0.12, 2.5, 0.12], "wood")
        b.box([px, floor + 2.48, -3.6], [0.1, 0.16, 5.2], "wood")
    for pz in np.linspace(-5.9, -1.3, 9):
        b.box([5.0, floor + 2.6, pz], [4.2, 0.12, 0.07], "wood")
    bulbs(b, (3.4, floor + 2.36, -1.4), (6.6, floor + 2.36, -5.8), 0.3, 8)
    b.box([5.0, floor + 0.34, -4.6], [1.9, 0.1, 0.9], "wood")
    b.box([5.0, floor + 0.14, -4.6], [1.5, 0.34, 0.6], "woodDark")
    garden_strip(b, -7.6, -0.4, 5.9, 8)
    garden_strip(b, -7.6, -4.6, 1.2, 9)
    for pz in (1.2, 3.2, 5.2):
        steps_lamp(b, 2.4, pz)
        steps_lamp(b, 6.8, pz)
    return b


def villa_sale():
    """For sale since the day it was finished."""
    b = Model()
    plot(b, -4.4, "fieldStone")
    low, high = FLOOR - 0.04, 3.2
    block(b, (-7.5, 1.4), (low, high), (-6.8, -0.8), "fieldStone")
    block(b, (1.2, 7.3), (low, 3.7), (-6.4, 0.6), "white")
    roof(b, (1.2, 7.3), (-6.4, 0.6), 3.7)
    block(b, (-7.8, -0.6), (high - 0.05, 6.3), (-7.0, 0.7), "white")
    roof(b, (-7.8, -0.6), (-7.0, 0.7), 6.3)
    glazing(b, -4.2, 4.75, 0.7, 5.8, 2.2, bars=3)
    glazing(b, -3.2, 4.75, 7.8, 3.0, 1.5, "left", bars=1)
    glazing(b, 4.25, 1.95, 0.6, 4.8, 2.7, bars=2)
    glazing(b, 2.9, 1.9, 7.3, 3.0, 1.6, "right", bars=1)
    b.box([-4.4, 1.35, -0.76], [1.25, 2.3, 0.12], "wood")
    b.box([-3.95, 1.35, -0.68], [0.05, 0.9, 0.06], "metal")
    b.box([-4.4, high - 0.07, 0.0], [0.9, 0.08, 0.24], "panel")
    glazing(b, -1.4, 1.8, -0.8, 2.2, 1.6, bars=1)
    # The board that has stood here for years.
    for x in (0.9, 4.7):
        b.box([x, 1.55, 6.5], [0.1, 2.8, 0.1], "woodDark")
    b.box([2.8, 2.3, 6.58], [4.3, 1.5, 0.08], "yellow")
    text(b, "SATILIK", 2.8, 2.6, 6.62, 0.72, "dark", 0.02)
    text(b, "SAHİBİNDEN  MANZARALI", 2.8, 1.92, 6.62, 0.25, "red", 0.02)
    garden_strip(b, 1.6, 7.6, 1.9, 12)
    garden_strip(b, -7.9, -6.7, 2.6, 13)
    for z in (1.6, 3.8, 5.8):
        steps_lamp(b, -2.2, z)
    # A mixer and the bricks that were left over.
    b.box([6.4, FLOOR + 0.2, 4.6], [1.1, 0.46, 0.8], "brick")
    b.box([6.3, FLOOR + 0.52, 4.65], [0.8, 0.24, 0.6], "brick", turn=0.2)
    return b


VIEW_SIZE = (30.0, 9.0)
VIEW_FLOOR = 0.44  # The ground rises towards the road here.


def telescope(b, x, z, low):
    """Ten kurus for two minutes. It looks towards -z."""
    b.round([[low - 0.03, 0.24], [low + 0.07, 0.24], [low + 0.1, 0.07], [low + 1.1, 0.06]], "metal", (x, 0, z), 10)
    b.box([x, low + 1.16, z], [0.16, 0.2, 0.16], "metal")
    b.rod([[x, low + 1.32, z + 0.34], [x, low + 1.36, z - 0.42]], 0.11, "awningC", 10)
    b.rod([[x, low + 1.355, z - 0.38], [x, low + 1.37, z - 0.56]], 0.14, "metal", 10)
    b.rod([[x, low + 1.31, z + 0.32], [x, low + 1.305, z + 0.46]], 0.07, "dark", 8)


def view_terrace():
    """A place to stop and look at the town, with room for two cars. The view is at the back."""
    b = Model()
    (w, d), low = VIEW_SIZE, VIEW_FLOOR
    b.box([0, low - 0.65, 0], [w, 1.3, d], "concrete")
    b.box([0, low - 0.16, d / 2 + 0.16], [w - 1.0, 0.16, 0.4], "stone")
    b.box([0, low, -d / 2 + 1.5], [w - 0.3, 0.05, 2.7], "limestone")
    # Rough stones and a bar keep everybody on this side.
    edge = -d / 2 + 0.25
    for x in np.linspace(-w / 2 + 0.35, w / 2 - 0.35, 11):
        b.box([x, low + 0.45, edge], [0.42, 1.0, 0.42], "fieldStone")
    for y in (0.4, 0.78):
        b.box([0, low + y, edge], [w - 0.7, 0.1, 0.12], "wood")
    for s in (1, -1):
        for z in (-2.2, 0.0):
            b.box([s * (w / 2 - 0.35), low + 0.45, z], [0.42, 1.0, 0.42], "fieldStone")
        for y in (0.4, 0.78):
            b.box([s * (w / 2 - 0.35), low + y, -2.1], [0.12, 0.1, 4.0], "wood")
    # Lines for two cars, with a stop for the wheels.
    for x in (-13.0, -9.6, -6.2):
        b.box([x, low + 0.015, 1.8], [0.12, 0.05, 5.0], "white")
    for x in (-11.3, -7.9):
        b.box([x, low + 0.05, -0.95], [1.7, 0.16, 0.2], "yellow")
    for x in (-3.4, 4.6):
        # Benches that look at the view.
        for s in (1, -1):
            b.box([x + s * 0.75, low + 0.24, -2.6], [0.14, 0.5, 0.46], "stone")
        b.box([x, low + 0.5, -2.6], [2.0, 0.08, 0.5], "wood")
        b.box([x, low + 0.82, -2.36], [2.0, 0.36, 0.07], "wood")
        for s in (1, -1):
            b.box([x + s * 0.75, low + 0.66, -2.36], [0.09, 0.5, 0.12], "metal")
    for x in (0.6, 8.6):
        telescope(b, x, -3.35, low + 0.02)
    # A board with the name, lit from above.
    for x in (9.6, 13.4):
        b.box([x, low + 1.2, 2.2], [0.16, 2.5, 0.16], "woodDark")
    b.box([11.5, low + 1.75, 2.28], [4.4, 1.2, 0.1], "woodDark")
    text(b, "SEYİR TERASI", 11.5, low + 1.92, 2.33, 0.5, "bulb", 0.02)
    text(b, "Çöpünü dökme, içini dök", 11.5, low + 1.42, 2.33, 0.25, "white", 0.015)
    b.box([11.5, low + 2.42, 2.3], [4.5, 0.08, 0.5], "woodDark")
    b.round([[low - 0.02, 0.2], [low + 0.75, 0.24], [low + 0.8, 0.26]], "metal", (7.0, 0, 1.6), 10)
    return b


def post(b, high):
    b.rod([[0, -0.05, -0.07], [0, high, -0.07]], 0.045, "metal", 7)


def slope_sign():
    """A steep road, for the driver who comes towards +z of the sign."""
    b = Model()
    post(b, 2.75)
    corners = np.array([[np.sin(a) * 0.62, 2.35 + np.cos(a) * 0.62] for a in (0, TAU / 3, 2 * TAU / 3)])
    middle = corners.mean(0)
    for scale, z0, z1, material in ((1, -0.02, 0.02, "red"), (0.76, 0.0, 0.035, "white")):
        b.rows([np.array([[*(middle + (c - middle) * scale), z] for c in corners]) for z in (z0, z1)], material)
    b.rows([np.array([[x, y, z] for x, y in ((-0.27, 2.12), (0.27, 2.12), (-0.27, 2.36))]) for z in (0.02, 0.05)], "dark")
    return b


def view_sign():
    b = Model()
    post(b, 2.6)
    b.box([0, 2.15, 0], [1.7, 0.95, 0.06], "white")
    b.box([0, 2.15, 0.01], [1.6, 0.85, 0.07], "clinic")
    text(b, "MANZARA", 0, 2.32, 0.045, 0.3, "white", 0.012)
    text(b, "200 m", 0, 1.94, 0.045, 0.3, "white", 0.012)
    return b


HILL_WEST = {
    "weddingHall": wedding_hall, "weddingRibbon": ribbon, "villaPool": villa_pool, "villaTerrace": villa_terrace, "villaSale": villa_sale,
    "viewTerrace": view_terrace, "slopeSign": slope_sign, "viewSign": view_sign,
}
