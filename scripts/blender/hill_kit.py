"""The buildings of the hill above the town. build_regions.py places them.

The rules of town_kit.py hold here as well."""
import numpy as np

from town_kit import TAU, Model, hip_roof, sign, tree
from centre_kit import pane
from yard_kit import text

# The top of the terraces above the ground.
TERRACE = 0.345
# Half the width of the lookout, and how far it reaches over the slope.
LOOKOUT = (3.1, 6.2)


def glass_of_tea(b, x, y, z):
    b.round([[y, 0.03], [y + 0.012, 0.055]], "white", (x, 0, z), 10)
    b.round([[y + 0.014, 0.021], [y + 0.04, 0.019], [y + 0.075, 0.026]], "tea", (x, 0, z), 8)


def chair():
    """A wooden chair that looks towards +z."""
    b = Model()
    b.box([0, 0.445, 0], [0.42, 0.045, 0.42], "wood")
    for x in (-0.18, 0.18):
        b.box([x, 0.21, 0.18], [0.045, 0.43, 0.045], "woodDark")
        b.box([x, 0.46, -0.2], [0.045, 0.94, 0.045], "woodDark")
        b.box([x, 0.2, -0.01], [0.028, 0.035, 0.34], "woodDark")
    for y in (0.62, 0.74, 0.86):
        b.box([0, y, -0.2], [0.33, 0.055, 0.024], "wood")
    return b


def tea_table(chairs, cloth, glasses):
    """A square table. `chairs` are the sides that have one, as quarter turns."""
    b = Model()
    b.box([0, 0.7, 0], [0.8, 0.05, 0.8], "woodDark")
    b.box([0, 0.733, 0], [0.86, 0.022, 0.86], cloth)
    for x in (-0.34, 0.34):
        for z in (-0.34, 0.34):
            b.box([x, 0.34, z], [0.055, 0.68, 0.055], "woodDark")
    for k in chairs:
        a = k * TAU / 4
        b.model(chair(), (np.sin(a) * 0.72, 0, np.cos(a) * 0.72), a + np.pi)
    for x, z in glasses:
        glass_of_tea(b, x, 0.746, z)
    # Sugar.
    b.round([[0.746, 0.05], [0.79, 0.06]], "white", (0.02, 0, 0.03), 10)
    return b


def flower_tin(b, x, y, z, color, turn, seed):
    """Old oil tins make the best flower pots."""
    rng = np.random.default_rng(seed)
    part = Model()
    part.box([0, 0.17, 0], [0.27, 0.34, 0.2], color)
    part.box([0, 0.35, 0], [0.24, 0.03, 0.17], "soil")
    part.ball([0, 0.46, 0], [0.18, 0.13, 0.15], "leafA", 8, 5)
    for k in range(6):
        a = k * TAU / 6 + rng.uniform(0, 0.5)
        part.ball([np.cos(a) * 0.13, 0.5 + rng.uniform(0, 0.06), np.sin(a) * 0.11], 0.042, "flower" if seed % 2 else "yellow", 6, 4)
    b.model(part, (x, y, z), turn)


def samovar(b, x, y, z):
    """Two teapots on a kettle that never gets cold."""
    b.round([[y, 0.17], [y + 0.04, 0.17], [y + 0.06, 0.1], [y + 0.12, 0.13], [y + 0.24, 0.2], [y + 0.44, 0.19], [y + 0.52, 0.12], [y + 0.56, 0.12]], "yellow", (x, 0, z), 14)
    b.rod([[x, y + 0.2, z + 0.17], [x, y + 0.2, z + 0.27], [x, y + 0.15, z + 0.29]], 0.018, "metal", 6)
    for s in (1, -1):
        b.rod([[x + s * 0.18, y + 0.42, z], [x + s * 0.27, y + 0.4, z], [x + s * 0.27, y + 0.3, z], [x + s * 0.19, y + 0.27, z]], 0.014, "woodDark", 5)
    b.round([[y + 0.565, 0.08], [y + 0.6, 0.115], [y + 0.68, 0.1], [y + 0.72, 0.03], [y + 0.76, 0.03]], "white", (x, 0, z), 12)
    b.rod([[x + 0.09, y + 0.61, z], [x + 0.17, y + 0.66, z], [x + 0.19, y + 0.71, z]], 0.016, "white", 6)


def bulbs(b, start, end, sag, count):
    """A cable with lamps between two points."""
    t = np.linspace(0, 1, count * 2 + 1)
    path = np.outer(1 - t, start) + np.outer(t, end)
    path[:, 1] -= sag * 4 * t * (1 - t)
    b.rod(path, 0.012, "dark", 4)
    for point in path[1::2]:
        b.ball(point - [0, 0.09, 0], [0.06, 0.08, 0.06], "bulb", 6, 4)


def tea_kitchen():
    """The small house where the tea comes from. It looks towards +z through a wide hatch."""
    b = Model()
    w, d, h = 10.4, 5.0, 3.1
    f = d / 2
    b.box([0, h / 2, -f + 0.1], [w, h, 0.2], "wood")
    for s in (1, -1):
        b.box([s * (w / 2 - 0.1), h / 2 - 0.005, 0.0], [0.2, h - 0.01, d - 0.41], "wood")
        b.box([s * (w / 2 - 0.02), h / 2, f - 0.02], [0.24, h - 0.04, 0.26], "woodDark")
        b.box([s * (w / 2 - 0.02), h / 2, -f + 0.02], [0.24, h - 0.04, 0.26], "woodDark")
        pane(b, 0.2 * s, 1.75, w / 2, 1.3, 1.2, "right" if s > 0 else "left")
    # The front, with the hatch from -4.4 to 0.4 and the door from 1.3 to 2.4.
    for x0, x1, y0, y1 in ((-5.1, -4.4, 0, h), (-4.4, 0.4, 0, 1.02), (-4.4, 0.4, 2.62, h), (0.4, 1.3, 0, h), (1.3, 2.4, 2.25, h), (2.4, 5.1, 0, h)):
        b.box([(x0 + x1) / 2, (y0 + y1) / 2, f - 0.1], [x1 - x0, y1 - y0, 0.2], "wood")
    for x in np.arange(-4.2, 0.4, 0.4):
        b.box([x, 0.5, f + 0.012], [0.36, 0.9, 0.05], "awningD")
    b.box([1.85, 1.12, f - 0.12], [1.08, 2.22, 0.08], "awningD")
    b.box([1.85, 1.62, f - 0.07], [0.7, 0.8, 0.06], "window")
    b.ball([2.24, 1.05, f - 0.04], 0.045, "yellow", 8, 5)
    pane(b, 3.75, 1.7, f, 1.6, 1.3)
    b.box([-2.0, 1.07, f + 0.02], [5.0, 0.09, 0.72], "woodDark")
    # The kitchen behind the hatch.
    b.box([-2.0, 0.01, -0.1], [5.6, 0.04, 4.2], "stoneWarm")
    b.box([0.9, 1.5, 0.0], [0.12, 2.9, 4.4], "white")
    b.box([-2.1, 1.5, -1.0], [5.8, 2.9, 0.12], "white")
    for level, y in enumerate((1.25, 1.75, 2.25)):
        b.box([-2.0, y, -0.76], [5.0, 0.05, 0.34], "woodDark")
        for k in range(15):
            x = -4.3 + k * 0.33
            if level == 1:
                b.round([[y + 0.027, 0.03], [y + 0.07, 0.026], [y + 0.13, 0.036]], "white", (x, 0, -0.76), 7)
            else:
                b.round([[y + 0.027, 0.1], [y + 0.25, 0.1], [y + 0.27, 0.07], [y + 0.31, 0.07]], ("red", "yellow", "clothC", "awningD")[(k // 2 + level) % 4], (x, 0, -0.76), 8)
    b.box([-2.0, 2.92, 0.7], [3.0, 0.06, 0.24], "panel")
    samovar(b, -3.5, 1.116, f - 0.06)
    samovar(b, -2.8, 1.116, f - 0.1)
    for k in range(8):
        glass_of_tea(b, -1.9 + (k % 4) * 0.16, 1.116, f - 0.02 + (k // 4) * 0.17)
    b.round([[1.116, 0.09], [1.36, 0.1]], "copper", (-0.7, 0, f), 10)
    b.round([[1.116, 0.17], [1.15, 0.19], [1.2, 0.02]], "awningB", (-0.15, 0, f), 12)
    # A striped awning over the hatch.
    for k in range(12):
        x = -4.5 + (k + 0.5) * 0.425
        b.box([x, 2.56, f + 0.52], [0.42, 0.04, 1.06], "awningA" if k % 2 else "awningB", lean=0.3)
        b.box([x, 2.3, f + 1.02], [0.42, 0.22, 0.03], "awningA" if k % 2 else "awningB")
    hip_roof(b, w + 1.3, d + 1.4, h, 1.7)
    b.round([[h + 0.9, 0.13], [h + 2.35, 0.13]], "tin", (3.0, 0, -1.3), 10)
    b.round([[h + 2.42, 0.22], [h + 2.6, 0.04]], "tin", (3.0, 0, -1.3), 10)
    for s in (1, -1):
        b.rod([[3.0 + s * 0.11, h + 2.3, -1.3], [3.0 + s * 0.11, h + 2.45, -1.3]], 0.012, "tin", 4)
    # The sign stands on the eaves.
    front = f + 0.35
    for x in (-4.4, -1.2, 2.0):
        b.rod([[x, h + 0.1, front - 0.1], [x, h + 1.3, front - 0.1]], 0.04, "metal", 6)
    b.box([-1.2, h + 0.98, front], [7.8, 1.0, 0.12], "woodDark")
    text(b, "ÇAY BAHÇESİ", -0.75, h + 0.96, front + 0.06, 0.8, "bulb")
    sign(b, "cup", -4.35, h + 0.98, front + 0.09, 0.62, "neonA")
    return b


def tea_garden():
    """A terrace under an old plane tree, high above the lights of the town."""
    b = Model()
    w, back, front = 17.0, -7.2, 6.0
    middle, deep = (front + back) / 2, front - back
    b.box([0, -0.1, middle], [w, 0.8, deep], "fieldStone")
    count = 30
    for k in range(count):
        b.box([0, 0.32, back + 0.02 + (k + 0.5) * deep / count], [w - 0.04, 0.05, deep / count - 0.035], "wood")
    b.model(tea_kitchen(), (0, TERRACE, -4.3))
    b.box([0, -0.13, front + 0.22], [3.4, 0.6, 0.44], "fieldStone")
    # The railing leaves the steps free.
    y = TERRACE
    posts = {(s * x, front - 0.15) for s in (1, -1) for x in (8.35, 6.0, 3.8, 1.75)} | {(s * 8.35, z) for s in (1, -1) for z in (3.7, 1.5, -0.7)}
    for x, z in sorted(posts):
        tall = 3.1 if (abs(x) > 8 and z in (front - 0.15, -0.7)) or abs(x) == 1.75 else 1.0
        b.box([x, y + tall / 2 - 0.02, z], [0.12, tall, 0.12], "woodDark")
    for s in (1, -1):
        for high in (0.38, 0.92):
            b.box([s * 5.05, y + high, front - 0.15], [6.5, 0.07, 0.06], "wood")
            b.box([s * 8.35, y + high, 2.575], [0.06, 0.07, 6.45], "wood")
        for k in range(18):
            b.box([s * (1.95 + (k + 0.5) * 0.35), y + 0.65, front - 0.15], [0.05, 0.47, 0.03], "awningD")
            b.box([s * 8.35, y + 0.65, -0.55 + (k + 0.5) * 0.345], [0.03, 0.47, 0.05], "awningD")
    top = y + 2.98
    for x0, x1 in ((-8.35, -1.75), (1.75, 8.35)):
        bulbs(b, (x0, top, front - 0.15), (x1, top, front - 0.15), 0.35, 9)
    bulbs(b, (-1.75, top, front - 0.15), (1.75, top, front - 0.15), 0.2, 4)
    for s in (1, -1):
        bulbs(b, (s * 8.35, top, front - 0.15), (s * 8.35, top, -0.7), 0.35, 8)
        bulbs(b, (s * 1.75, top, front - 0.15), (s * 5.6, top, -0.95), 0.4, 9)
    # The plane tree was here before the terrace.
    b.model(tree(31, 5.6, 1.75), (6.6, 0.2, 1.2), 0.4, 1.55)
    b.round([[y, 0.62], [y + 0.36, 0.62], [y + 0.38, 0.5], [y + 0.3, 0.46]], "fieldStone", (6.6, 0, 1.2), 14)
    b.round([[y + 0.02, 0.45], [y + 0.31, 0.45]], "soil", (6.6, 0, 1.2), 12)
    b.model(tea_table((1, 3), "clothA", ((0.24, 0.05), (-0.24, -0.06))), (-5.6, y, 3.9))
    for x, z, turn, chairs, cloth, glasses in (
        (-5.9, 0.7, 0.3, (0, 1, 2), "awningB", ((0.2, 0.2), (-0.1, -0.25))),
        (-2.6, 2.3, 0.15, (0, 1, 3), "clothB", ((0.25, 0.0),)),
        (2.6, 3.6, -0.2, (0, 1, 2, 3), "clothA", ((0.2, 0.2), (-0.22, 0.1), (0.1, -0.25))),
        (3.1, 0.6, 0.35, (1, 3), "awningB", ()),
    ):
        b.model(tea_table(chairs, cloth, glasses), (x, y, z), turn)
    for k, (x, z, color) in enumerate(((-7.9, 5.4, "yellow"), (-7.95, 4.75, "red"), (-3.0, 5.45, "clothC"), (2.1, 5.45, "red"), (7.9, 5.4, "clothC"), (7.95, 4.75, "yellow"), (4.7, -1.15, "red"), (4.2, -1.12, "yellow"), (0.35, -1.12, "clothC"))):
        flower_tin(b, x, y, z, color, 0.25 * np.sin(k * 5), k)
    return b


def lookout():
    """The best table stands across the road, on posts over the slope. The road is at +z,
    the view at -z, and the origin on the edge of the pavement."""
    b = Model()
    half, deep = LOOKOUT
    y, count = TERRACE, 15
    for k in range(count):
        b.box([0, 0.32, -(k + 0.5) * deep / count], [half * 2, 0.05, deep / count - 0.035], "wood")
    for x in (-half + 0.25, 0, half - 0.25):
        b.box([x, 0.18, -deep / 2], [0.18, 0.225, deep - 0.1], "woodDark")
    for z, foot in ((-0.5, -1.5), (-3.1, -6.5), (-deep + 0.35, -10.5)):
        b.box([0, -0.03, z], [half * 2 - 0.2, 0.19, 0.2], "woodDark")
        for x in (-half + 0.35, half - 0.35):
            b.box([x, (foot - 0.125) / 2, z], [0.24, -foot - 0.125, 0.24], "woodDark")
    for x in (-half + 0.35, half - 0.35):
        b.rod([[x, -3.2, -deep + 0.35], [x, -0.2, -3.3]], 0.07, "woodDark", 6)
    b.rod([[-half + 0.35, -4.2, -deep + 0.35], [half - 0.35, -0.3, -deep + 0.35]], 0.07, "woodDark", 6)
    # The railing leaves the side of the road open.
    edge, far, near = half - 0.12, -deep + 0.12, -0.2
    for s in (1, -1):
        for z in (near, (near + far) / 2, far):
            tall = 1.0 if z not in (near, far) else 2.9
            b.box([s * edge, y + tall / 2 - 0.02, z], [0.12, tall, 0.12], "woodDark")
        for high in (0.38, 0.92):
            b.box([s * edge, y + high, (near + far) / 2], [0.06, 0.07, near - far - 0.1], "wood")
        for k in range(14):
            b.box([s * edge, y + 0.65, far + 0.22 + (k + 0.5) * (near - far - 0.44) / 14], [0.03, 0.47, 0.05], "awningD")
        bulbs(b, (s * edge, y + 2.78, near), (s * edge, y + 2.78, far), 0.3, 7)
    for high in (0.38, 0.92):
        b.box([0, y + high, far], [edge * 2 - 0.1, 0.07, 0.06], "wood")
    for k in range(15):
        b.box([(k - 7) * 0.37, y + 0.65, far], [0.05, 0.47, 0.03], "awningD")
    bulbs(b, (-edge, y + 2.78, near), (edge, y + 2.78, near), 0.3, 7)
    b.model(tea_table((1, 3), "clothA", ()), (0, y, -3.7))
    for k, (x, z, color) in enumerate(((-2.6, -5.7, "red"), (2.6, -5.7, "yellow"), (2.62, -0.65, "clothC"))):
        flower_tin(b, x, y, z, color, 0.2 * np.sin(k * 5 + 1), k)
    return b


HILL = {"teaHouse": tea_garden, "lookout": lookout}
