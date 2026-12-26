"""The buildings of the hill above the town. build_regions.py places them.

The rules of town_kit.py hold here as well."""
import numpy as np

from town_kit import TAU, Model, cooler, crates, hip_roof, sign, tree, tyre
from centre_kit import pane
from industry_kit import emblem
from yard_kit import DROP, text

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


def pump(b, x, z, low):
    """A petrol pump with a display on both sides."""
    b.box([x, low + 0.06, z], [0.9, 0.14, 0.62], "metal")
    b.box([x, low + 0.95, z], [0.78, 1.7, 0.46], "white")
    b.box([x, low + 1.86, z], [0.86, 0.2, 0.54], "red")
    for s in (1, -1):
        b.box([x, low + 1.42, z + s * 0.235], [0.56, 0.36, 0.05], "dark")
        b.box([x, low + 1.46, z + s * 0.265], [0.44, 0.14, 0.03], "panel")
        b.box([x, low + 0.98, z + s * 0.235], [0.6, 0.12, 0.05], "yellow")
        # Two nozzles with their hoses.
        for k in (1, -1):
            b.box([x + k * 0.43, low + 1.12, z + s * 0.1], [0.12, 0.3, 0.09], "dark")
            b.rod([[x + k * 0.45, low + 1.0, z + s * 0.1], [x + k * 0.56, low + 0.5, z + s * 0.13], [x + k * 0.52, low + 0.34, z + s * 0.16], [x + k * 0.44, low + 0.55, z + s * 0.19], [x + k * 0.4, low + 0.8, z + s * 0.19]], 0.022, "dark", 5)


def fuel_station():
    """The last petrol before the canyon. The canopy reaches over the pavement."""
    b = Model()
    w, d, low = 25.0, 16.0, 0.24
    f = d / 2
    b.box([0, -0.1, 0], [w, 0.68, d], "concrete")
    # The canopy with its lamps, on four columns.
    x, z, wide, deep, y = -2.5, 4.6, 17.0, 8.6, 5.0
    b.box([x, y + 0.36, z], [wide, 0.7, deep], "white")
    b.box([x, y + 0.36, z], [wide + 0.14, 0.26, deep + 0.14], "red")
    b.box([x, y + 0.6, z], [wide + 0.1, 0.06, deep + 0.1], "neonA")
    b.box([x, y + 0.12, z], [wide + 0.1, 0.06, deep + 0.1], "neonA")
    for i in range(4):
        for k in (-1, 1):
            b.box([x + (i - 1.5) * 4.0, y - 0.01, z + k * 2.1], [1.5, 0.07, 0.8], "panel")
    for s in (1, -1):
        middle = x + s * 4.2
        b.box([middle, low + 0.08, z - 0.4], [6.4, 0.22, 1.3], "stone")
        for k in (1, -1):
            b.box([middle + k * 2.55, (low + y) / 2 + 0.1, z - 0.4], [0.42, y - low + 0.1, 0.42], "white")
            b.box([middle + k * 2.55, low + 0.75, z - 0.4], [0.5, 1.1, 0.5], "red")
            b.round([[low + 0.1, 0.09], [low + 0.95, 0.09], [low + 1.0, 0.05]], "yellow", (middle + k * 3.02, 0, z - 0.4), 8)
        pump(b, middle - 0.75, z - 0.4, low + 0.18)
        pump(b, middle + 0.85, z - 0.4, low + 0.18)
        b.box([middle + 1.75, low + 0.5, z - 0.4], [0.4, 0.7, 0.4], "awningC")
    front = z + deep / 2 + 0.07
    b.box([x, y + 1.12, front - 0.3], [9.4, 1.0, 0.16], "dark")
    text(b, "SON BENZİN", x + 0.45, y + 1.1, front - 0.22, 0.82, "bulb")
    emblem(b, DROP, x - 3.75, y + 1.12, front - 0.19, 0.62, "neonA")
    # The shop at the back.
    sx, sw, sd, h = -3.0, 15.0, 5.0, 3.5
    back = -f + 0.3
    face = back + sd
    b.box([sx, h / 2 + 0.1, back + sd / 2], [sw, h, sd], "white")
    b.box([sx, h + 0.22, back + sd / 2], [sw + 0.5, 0.36, sd + 0.5], "red")
    b.box([sx, h + 0.42, back + sd / 2], [sw + 0.1, 0.1, sd + 0.1], "concrete")
    b.box([sx, 0.5, face + 0.02], [sw - 0.3, 0.62, 0.1], "metal")
    for k, width in ((-5.2, 3.6), (-1.35, 3.6), (4.9, 3.9)):
        b.box([sx + k, 1.86, face + 0.02], [width + 0.16, 2.2, 0.1], "metal")
        b.box([sx + k, 1.86, face + 0.05], [width, 2.04, 0.1], "shopWindow", window=True)
    b.box([sx + 1.75, 1.6, face + 0.03], [2.1, 2.76, 0.1], "metal")
    for s in (1, -1):
        b.box([sx + 1.75 + s * 0.49, 1.52, face + 0.07], [0.92, 2.5, 0.08], "shopWindow", window=True)
        b.box([sx + 1.75 + s * 0.1, 1.4, face + 0.14], [0.04, 0.6, 0.05], "metal")
    text(b, "MARKET", sx + 1.75, h + 0.22, face + 0.25, 0.3, "bulb", 0.03)
    # What a shop at the road sells outside: ice cream, water, charcoal and gas.
    b.box([sx - 5.6, low + 0.42, face + 0.62], [1.5, 0.86, 0.7], "white")
    b.box([sx - 5.6, low + 0.89, face + 0.62], [1.42, 0.1, 0.62], "glassBlue")
    b.box([sx - 5.6, low + 0.45, face + 0.975], [1.3, 0.4, 0.03], "clothA")
    for i in range(4):
        for k in range(2):
            b.round([[low + 0.02 + k * 0.4, 0.13], [low + 0.3 + k * 0.4, 0.13], [low + 0.36 + k * 0.4, 0.05], [low + 0.41 + k * 0.4, 0.05]], "glassBlue", (sx - 2.4 + i * 0.3, 0, face + 0.45), 8)
    for i in range(3):
        b.box([sx - 0.62, low + 0.11 + i * 0.21, face + 0.48], [0.62, 0.2, 0.4], "awningB" if i % 2 else "dark", turn=0.06 * (-1) ** i)
    cage = sx + 5.1
    for i in range(4):
        b.round([[low + 0.05, 0.16], [low + 0.55, 0.17], [low + 0.66, 0.08], [low + 0.74, 0.08]], "awningC", (cage - 0.63 + i * 0.42, 0, face + 0.5), 10)
    for x_ in (-0.95, 0.95):
        for z_ in (0.24, 0.78):
            b.box([cage + x_, low + 0.6, face + z_], [0.05, 1.22, 0.05], "yellow")
    for y_ in (0.3, 0.85, 1.2):
        b.box([cage, low + y_, face + 0.78], [1.9, 0.035, 0.035], "yellow")
    b.box([sx - 4.6, h + 0.85, back + 1.6], [1.5, 0.8, 1.2], "tin")
    b.box([sx + 3.6, h + 0.75, back + 1.8], [1.1, 0.6, 1.1], "tin")
    # Air and water, tyres, and the tank for gas behind a fence.
    ax = 6.4
    b.box([ax, low + 0.75, 1.0], [0.5, 1.5, 0.4], "awningC")
    b.box([ax, low + 1.2, 1.21], [0.36, 0.3, 0.04], "panel")
    b.rod([[ax + 0.25, low + 1.0, 1.0], [ax + 0.4, low + 0.5, 1.05], [ax + 0.38, low + 0.1, 1.2], [ax + 0.7, low + 0.04, 1.5], [ax + 1.1, low + 0.04, 1.2]], 0.022, "dark", 5)
    for k in range(3):
        tyre(b, 5.6, low + 0.33, -2.35 + k * 0.27)
    gx, gz = 9.3, -4.6
    turn = np.arange(14) / 14 * TAU
    b.rows([np.stack([np.full(14, gx + dx), low + 1.3 + np.cos(turn) * r, gz + np.sin(turn) * r], 1) for dx, r in ((-2.1, 0.3), (-1.95, 0.62), (-1.6, 0.8), (1.6, 0.8), (1.95, 0.62), (2.1, 0.3))], "white", True)
    b.box([gx, low + 1.3, gz + 0.8], [2.4, 0.22, 0.04], "red")
    for s in (1, -1):
        b.box([gx + s * 1.2, low + 0.3, gz], [0.3, 0.64, 1.2], "concrete")
    b.rod([[gx + 0.4, low + 2.0, gz], [gx + 0.4, low + 2.4, gz]], 0.05, "metal", 6)
    for x_ in np.linspace(-2.7, 2.7, 5):
        b.rod([[gx + x_, low - 0.02, gz + 1.7], [gx + x_, low + 1.5, gz + 1.7]], 0.035, "metal", 5)
    for y_ in np.linspace(0.2, 1.4, 6):
        b.box([gx, low + y_, gz + 1.7], [5.4, 0.025, 0.025], "metal")
    for x_ in np.linspace(-2.6, 2.6, 21):
        b.box([gx + x_, low + 0.8, gz + 1.7], [0.02, 1.3, 0.02], "metal")
    # The board with the prices.
    px, pz = 10.6, 6.6
    b.box([px, low + 0.1, pz], [2.6, 0.3, 0.9], "stone")
    for s in (1, -1):
        b.box([px + s * 0.95, 3.4, pz], [0.16, 6.6, 0.3], "metal")
    b.box([px, 6.2, pz], [2.4, 2.2, 0.4], "red")
    emblem(b, DROP, px, 6.25, pz + 0.2, 1.4, "neonA")
    b.box([px, 3.65, pz], [2.3, 2.6, 0.36], "dark")
    for k, (name, price) in enumerate((("BENZİN", "52.40"), ("MOTORİN", "53.10"), ("ÇAY", "15.00"))):
        y_ = 4.55 - k * 0.86
        text(b, name, px - 0.42, y_ + 0.14, pz + 0.18, 0.24, "white", 0.02)
        text(b, price, px + 0.52, y_ - 0.12, pz + 0.18, 0.4, "neonA" if k < 2 else "neonB", 0.02)
        b.box([px, y_ - 0.42, pz + 0.18], [2.1, 0.03, 0.03], "metal")
    return b


def road_spring():
    """Cold water from the mountain for everybody who boils over on the way up."""
    b = Model()
    b.box([0, -0.02, 0.35], [5.6, 0.5, 3.3], "fieldStone")
    b.box([0, 1.35, -0.7], [4.2, 2.6, 0.9], "fieldStone")
    b.extrude([(-1.13, 2.6), (-0.27, 2.6), (-0.27, 2.75), (-0.7, 2.98), (-1.13, 2.75)], -2.12, 2.12, "fieldStone")
    b.extrude([(-1.42, 2.72), (-0.7, 3.1), (0.12, 2.68), (0.12, 2.78), (-0.7, 3.22), (-1.42, 2.82)], -2.4, 2.4, "tile")
    # Posts of rough stone on both sides.
    for s in (1, -1):
        b.box([s * 2.2, 1.3, -0.66], [0.62, 2.5, 1.12], "limestone")
        b.box([s * 2.2, 2.5, -0.66], [0.74, 0.16, 1.24], "stone")
    arch = [(-1.35, 0.5), (1.35, 0.5), (1.35, 1.45)] + [(np.cos(a) * 1.35, 1.45 + np.sin(a) * 0.82) for a in np.linspace(0.25, np.pi - 0.25, 9)] + [(-1.35, 1.45)]
    b.rows([np.array([[x, y, z] for x, y in arch]) for z in (-0.3, -0.2)], "limestone")
    small = [(x * 0.86, 0.53 + (y - 0.5) * 0.88) for x, y in arch]
    b.rows([np.array([[x, y, z] for x, y in small]) for z in (-0.25, -0.16)], "stoneWarm")
    # A tulip between the spouts.
    emblem(b, [[(-0.1, -0.5), (0.1, -0.5), (0.34, -0.1), (0.4, 0.42), (0.16, 0.14), (0, 0.56), (-0.16, 0.14), (-0.4, 0.42), (-0.34, -0.1)]], 0, 1.62, -0.15, 0.62, "limestone")
    for x in (-0.6, 0.6):
        b.box([x, 1.12, -0.14], [0.3, 0.3, 0.08], "limestone")
        b.rod([[x, 1.12, -0.12], [x, 1.14, 0.1], [x, 1.08, 0.17]], 0.035, "yellow", 6)
        b.rod([[x, 1.1, 0.17], [x, 0.95, 0.21], [x, 0.66, 0.23]], 0.024, "glassBlue", 6)
    for z in (-0.02, 0.86):
        b.box([0, 0.5, z], [3.1, 0.56, 0.16], "limestone")
    for s in (1, -1):
        b.box([s * 1.47, 0.495, 0.42], [0.16, 0.55, 0.8], "limestone")
        b.box([s * 2.2, 0.42, 1.0], [0.72, 0.42, 1.5], "limestone")
    b.box([0, 0.45, 0.42], [2.8, 0.4, 0.8], "glassBlue")
    # A tin cup on a chain, for everybody.
    b.rod([[0.0, 1.1, -0.15], [0.02, 0.95, -0.08], [0.0, 0.86, -0.06]], 0.008, "metal", 4)
    b.round([[0.79, 0.04], [0.88, 0.05]], "tin", (0, 0, -0.03), 8)
    b.box([0, 2.5, -0.16], [0.18, 0.26, 0.2], "bulb")
    return b


def melon(b, x, y, z, r, half=False):
    if half:
        b.round([[y, r * 0.3], [y + r * 0.35, r * 0.8], [y + r * 0.8, r]], "leafC", (x, 0, z), 10)
        b.round([[y + r * 0.79, r * 0.9], [y + r * 0.84, r * 0.9]], "fruitA", (x, 0, z), 10)
        return
    b.ball([x, y + r * 0.92, z], [r, r * 0.92, r], "leafC", 9, 6)
    for k in range(4):
        a = k * TAU / 4 + 0.4
        path = [[x + np.cos(a) * np.cos(t) * r * 0.985, y + r * 0.92 + np.sin(t) * r * 0.905, z + np.sin(a) * np.cos(t) * r * 0.985] for t in np.linspace(-1.1, 1.2, 6)]
        b.rod(path, r * 0.09, "fruitC", 4)


def fruit_stall():
    """Honey and watermelons, sold until the last car has passed."""
    b = Model()
    half, deep = 2.3, 1.3
    for x in (-half, half):
        for z, tall in ((-deep, 2.75), (deep, 2.35)):
            b.rod([[x, -0.3, z], [x, tall, z]], 0.045, "wood", 6)
    count = 12
    for k in range(count):
        x0 = -half - 0.3 + k * (half * 2 + 0.6) / count
        x1 = x0 + (half * 2 + 0.6) / count
        color = "awningA" if k % 2 else "awningB"
        b.extrude([(-deep - 0.35, 2.84), (deep + 0.45, 2.3), (deep + 0.47, 2.05), (deep + 0.43, 2.05), (deep + 0.41, 2.26), (-deep - 0.35, 2.79)], x0, x1, color)
    # The table: honey on the left, melons on the right.
    b.box([0, 0.78, 0.5], [4.2, 0.07, 1.0], "wood")
    b.box([0, 0.48, 0.98], [4.16, 0.56, 0.05], "clothA")
    for x in (-1.95, 1.95):
        for z in (0.1, 0.88):
            b.box([x, 0.37, z], [0.08, 0.78, 0.08], "woodDark")
    for row in range(3):
        y, z = 0.8 + row * 0.16, 0.82 - row * 0.24
        if row:
            b.box([-1.05, 0.8 + row * 0.08, z], [1.9, row * 0.16 + 0.02, 0.23], "woodDark")
        for k in range(8):
            x = -1.9 + k * 0.24
            b.round([[y + 0.005, 0.065], [y + 0.13, 0.065]], "fruitB" if (k + row) % 3 else "neonA", (x, 0, z), 8)
            b.round([[y + 0.125, 0.07], [y + 0.16, 0.07]], "yellow", (x, 0, z), 8)
    for k, (x, z, r) in enumerate(((0.35, 0.72, 0.2), (0.8, 0.74, 0.19), (0.58, 0.32, 0.2), (1.02, 0.34, 0.19))):
        melon(b, x, 0.81, z, r)
    melon(b, 0.68, 1.09, 0.54, 0.18)
    melon(b, 1.36, 0.81, 0.74, 0.2, True)
    melon(b, 1.8, 0.81, 0.72, 0.19, True)
    # Scales, and the pile that is left for tomorrow.
    b.box([1.6, 0.86, 0.3], [0.42, 0.12, 0.3], "metal")
    b.round([[0.92, 0.05], [0.95, 0.2], [0.98, 0.21]], "tin", (1.6, 0, 0.3), 12)
    for k, (x, y, z) in enumerate(((2.75, 0, 0.6), (3.2, 0, 0.55), (2.98, 0, 0.2), (2.72, 0, -0.2), (3.15, 0, -0.2), (2.97, 0.28, 0.42), (2.92, 0.28, -0.02))):
        melon(b, x, y - 0.02, z, 0.215)
    b.model(crates(), (-1.5, 0, -0.8), 0.2, 0.8)
    b.round([[0.4, 0.17], [0.46, 0.19], [0.5, 0.18]], "wood", (0.6, 0, -0.65), 10)
    for k in range(3):
        a = k * TAU / 3
        b.rod([[0.6 + np.cos(a) * 0.17, -0.05, -0.65 + np.sin(a) * 0.17], [0.6 + np.cos(a) * 0.1, 0.42, -0.65 + np.sin(a) * 0.1]], 0.02, "woodDark", 5)
    # The board leans against nothing, it hangs from the roof.
    for x in (-1.35, 1.35):
        b.rod([[x, 2.25, deep + 0.36], [x, 2.02, deep + 0.36]], 0.012, "dark", 4)
    b.box([0, 1.82, deep + 0.36], [3.3, 0.46, 0.05], "woodDark")
    text(b, "BAL  KARPUZ", 0, 1.81, deep + 0.385, 0.36, "bulb", 0.015)
    b.rod([[-0.4, 2.52, 0.3], [-0.4, 2.2, 0.3]], 0.01, "dark", 4)
    b.ball([-0.4, 2.14, 0.3], [0.07, 0.09, 0.07], "bulb", 8, 5)
    return b


def skewers(b, x, y, z, count, width):
    for k in range(count):
        at = x + (k - (count - 1) / 2) * width / count
        b.rod([[at, y, z - 0.42], [at, y, z + 0.46]], 0.008, "metal", 4)
        for i in range(4):
            b.box([at, y, z - 0.22 + i * 0.13], [0.07, 0.07, 0.09], "doner" if i % 3 else "fruitA", turn=0.3 * i)


def hearth():
    """A stone grill with a hood. The coals never go out."""
    b = Model()
    b.box([0, 0.42, 0], [2.2, 0.9, 1.3], "fieldStone")
    b.box([0, 0.9, 0.02], [2.4, 0.12, 1.44], "stone")
    b.box([0, 1.32, -0.52], [2.16, 0.76, 0.26], "fieldStone")
    for s in (1, -1):
        b.box([s * 0.96, 1.32, 0.0], [0.26, 0.76, 1.24], "fieldStone")
    b.box([0, 0.99, 0.08], [1.66, 0.1, 0.92], "signalRed")
    for k in range(9):
        b.box([-0.64 + k * 0.16, 1.05, 0.08 + 0.16 * np.sin(k * 2.3)], [0.13, 0.07, 0.3], "dark", turn=k * 0.7)
    for z in (-0.28, 0.5):
        b.box([0, 1.24, z], [1.68, 0.035, 0.035], "metal")
    skewers(b, 0, 1.285, 0.1, 8, 1.5)
    b.rows([np.array([[x * a, y, z * c - 0.06] for x, z in ((-1, -1), (1, -1), (1, 1), (-1, 1))]) for y, a, c in ((1.68, 1.18, 0.72), (1.82, 1.18, 0.72), (2.7, 0.42, 0.34))], "brick")
    b.box([0, 3.25, -0.06], [0.72, 1.2, 0.58], "brick")
    b.box([0, 3.84, -0.06], [0.9, 0.12, 0.76], "stone")
    for s in (1, -1):
        b.box([s * 0.3, 4.0, -0.06], [0.1, 0.24, 0.5], "brick")
    b.box([0, 4.15, -0.06], [0.86, 0.08, 0.72], "stone")
    b.box([0, 0.36, 0.62], [1.1, 0.56, 0.1], "dark")
    for k in range(5):
        b.round([[-0.0, 0.07], [0.3, 0.07]], "wood", (-0.38 + k * 0.19, 0.12, 0.72), 7)
    return b


def arbour(seed):
    """A roof on four posts with a table and a grill of its own."""
    b, half = Model(), 1.75
    b.box([0, 0.09, 0], [half * 2 + 0.2, 0.22, half * 2 + 0.2], "woodDark")
    b.box([0, 0.19, 0], [half * 2 + 0.06, 0.06, half * 2 + 0.06], "wood")
    for x in (-half + 0.08, half - 0.08):
        for z in (-half + 0.08, half - 0.08):
            b.box([x, 1.42, z], [0.15, 2.5, 0.15], "woodDark")
        b.box([x, 0.98, 0], [0.07, 0.08, half * 2 - 0.3], "wood")
        for k in range(7):
            b.box([x, 0.6, (k - 3) * 0.44], [0.045, 0.7, 0.06], "wood")
    b.box([0, 0.98, -half + 0.08], [half * 2 - 0.3, 0.08, 0.07], "wood")
    for k in range(7):
        b.box([(k - 3) * 0.44, 0.6, -half + 0.08], [0.06, 0.7, 0.045], "wood")
    for s in (1, -1):
        b.box([0, 2.6, s * (half - 0.08)], [half * 2 + 0.1, 0.16, 0.12], "woodDark")
        b.box([s * (half - 0.08), 2.61, 0], [0.12, 0.15, half * 2 + 0.06], "woodDark")
    hip_roof(b, half * 2 + 0.9, half * 2 + 0.9, 2.66, 1.15)
    b.box([0, 0.92, -0.25], [1.05, 0.06, 1.9], "wood")
    b.box([0, 0.956, -0.25], [0.9, 0.02, 1.76], ("clothA", "clothB", "clothC", "awningB")[seed % 4])
    for z in (-1.0, 0.5):
        b.box([0, 0.55, z], [0.7, 0.7, 0.08], "woodDark")
    for s in (1, -1):
        b.box([s * 0.95, 0.62, -0.25], [0.34, 0.06, 1.8], "wood")
        for z in (-0.95, 0.45):
            b.box([s * 0.95, 0.4, z], [0.26, 0.4, 0.07], "woodDark")
    rng = np.random.default_rng(seed)
    for x, z in ((0.25, 0.3), (-0.25, 0.2), (0.24, -0.6), (-0.26, -0.72)):
        b.round([[0.966, 0.08], [0.985, 0.13]], "white", (x, 0, z), 10)
        if rng.random() < 0.7:
            b.box([x, 1.0, z], [0.11, 0.05, 0.08], ("doner", "fruitC", "fruitA")[int(rng.integers(3))], turn=rng.uniform(0, 3))
    b.round([[0.966, 0.055], [1.16, 0.05], [1.2, 0.03]], "white", (0.0, 0, -0.2), 8)
    b.rod([[0, 2.72, -0.2], [0, 2.32, -0.2]], 0.01, "dark", 4)
    b.round([[2.2, 0.16], [2.34, 0.05]], "tin", (0, 0, -0.2), 10)
    b.ball([0, 2.19, -0.2], 0.07, "bulb", 8, 5)
    return b


def small_grill(b, x, y, z, turn):
    part = Model()
    part.box([0, 0.74, 0], [0.9, 0.18, 0.42], "metal")
    part.box([0, 0.82, 0], [0.78, 0.05, 0.3], "signalRed")
    for s in (1, -1):
        for k in (1, -1):
            part.rod([[s * 0.38, 0, k * 0.2], [s * 0.36, 0.7, k * 0.14]], 0.018, "metal", 5)
    skewers(part, 0, 0.87, 0.0, 5, 0.7)
    b.model(part, (x, y, z), turn)


def butcher():
    """Here the meat is sold. Everybody grills it for himself. It looks towards +z."""
    b = Model()
    w, d, h = 9.6, 4.6, 3.2
    f = d / 2
    b.box([0, h / 2, -f + 0.1], [w, h, 0.2], "plaster")
    for s in (1, -1):
        b.box([s * (w / 2 - 0.1), h / 2 - 0.005, 0], [0.2, h - 0.01, d - 0.41], "plaster")
        pane(b, 0.1 * s, 1.75, w / 2, 1.3, 1.1, "right" if s > 0 else "left")
        b.box([s * (w / 2 - 0.03), 0.5, 0], [0.24, 1.0, d + 0.05], "fieldStone")
    for x0, x1, y0, y1 in ((-4.7, -4.2, 0, h), (-4.2, 1.2, 0, 0.6), (-4.2, 1.2, 2.55, h), (1.2, 2.0, 0, h), (2.0, 3.1, 2.25, h), (3.1, 4.7, 0, h)):
        b.box([(x0 + x1) / 2, (y0 + y1) / 2, f - 0.1], [x1 - x0, y1 - y0, 0.2], "plaster")
    b.box([2.55, 1.12, f - 0.12], [1.08, 2.22, 0.08], "woodDark")
    b.box([2.55, 1.6, f - 0.07], [0.66, 0.8, 0.06], "window")
    b.ball([2.94, 1.05, f - 0.04], 0.045, "yellow", 8, 5)
    # The counter with a glass over the meat.
    b.box([-1.5, 0.36, f + 0.06], [5.5, 0.74, 0.8], "awningA")
    b.box([-1.5, 0.76, f + 0.06], [5.6, 0.07, 0.9], "white")
    for i in range(9):
        for k in range(2):
            x, z = -3.9 + i * 0.6, f - 0.14 + k * 0.32
            b.box([x, 0.81, z], [0.5, 0.04, 0.27], "tin")
            for q in range(3):
                b.box([x - 0.15 + q * 0.15, 0.87, z], [0.11, 0.09, 0.2], ("fruitA", "doner", "clothA", "awningB")[(i + k * 2) % 4], turn=0.15 * (-1) ** q)
    b.box([-1.5, 1.24, f + 0.06], [5.5, 0.04, 0.72], "glassBlue")
    for x in (-4.2, -2.4, -0.6, 1.2):
        b.box([x, 1.01, f + 0.44], [0.035, 0.48, 0.035], "metal")
        b.box([x, 1.01, f - 0.3], [0.035, 0.48, 0.035], "metal")
    b.box([-1.5, 1.5, -0.9], [6.0, 2.9, 0.12], "white")
    b.box([1.6, 1.5, 0.1], [0.12, 2.9, 4.0], "white")
    b.box([-1.5, 0.01, 0.1], [6.0, 0.05, 4.0], "stoneWarm")
    b.rod([[-4.2, 2.3, 0.3], [1.2, 2.3, 0.3]], 0.03, "metal", 6)
    for k in range(6):
        x = -3.8 + k * 0.85
        b.rod([[x, 2.3, 0.3], [x, 2.05, 0.3]], 0.012, "metal", 4)
        if k % 2:
            b.round([[1.35, 0.06], [1.5, 0.12], [1.85, 0.13], [2.08, 0.05]], "clothA", (x, 0, 0.3), 8)
        else:
            for q in range(4):
                b.ball([x, 1.98 - q * 0.17, 0.3], [0.06, 0.09, 0.06], "doner", 7, 5)
    b.box([-1.5, 2.95, 0.9], [3.6, 0.06, 0.24], "panel")
    for k in range(13):
        x = -4.4 + (k + 0.5) * 0.45
        b.box([x, 2.62, f + 0.5], [0.445, 0.04, 1.06], "awningA" if k % 2 else "awningB", lean=0.3)
        b.box([x, 2.36, f + 1.0], [0.445, 0.22, 0.03], "awningA" if k % 2 else "awningB")
    hip_roof(b, w + 1.2, d + 1.3, h, 1.6)
    front = f + 0.32
    for x in (-3.9, 0, 3.9):
        b.rod([[x, h + 0.1, front - 0.12], [x, h + 1.9, front - 0.12]], 0.045, "metal", 6)
    b.box([0, h + 1.28, front], [9.2, 1.6, 0.14], "woodDark")
    text(b, "KENDİN PİŞİR", 0, h + 1.64, front + 0.07, 0.68, "bulb")
    text(b, "KENDİN YE", 0, h + 0.92, front + 0.07, 0.68, "neonA")
    return b


def grill_house():
    """A garden where the guests do the work."""
    b = Model()
    w, back, front = 30.0, -8.0, 6.6
    middle, deep, y = (front + back) / 2, front - back, TERRACE
    b.box([0, -0.1, middle], [w, 0.8, deep], "fieldStone")
    b.box([0, 0.315, middle], [w - 0.5, 0.06, deep - 0.5], "stoneWarm")
    b.box([0, -0.13, front + 0.22], [3.6, 0.6, 0.44], "fieldStone")
    b.model(butcher(), (-8.6, y, -5.0))
    for k in range(3):
        b.model(hearth(), (0.2 + k * 3.6, y - 0.01, -6.6))
    for k, (x, z) in enumerate(((-11.7, 3.2), (-5.6, 3.2), (5.6, 3.2), (11.7, 3.2))):
        b.model(arbour(k), (x, y, z))
        small_grill(b, x + (2.75 if x < 0 else -2.75), y, z + 0.5, 0.25 * (-1) ** k + np.pi / 2)
    edge = w / 2 - 0.2
    for s in (1, -1):
        for x in np.linspace(1.95, edge, 6):
            tall = 3.0 if x < 2 or x > edge - 0.1 else 1.0
            b.box([s * x, y + tall / 2 - 0.02, front - 0.2], [0.13, tall, 0.13], "woodDark")
        for high in (0.38, 0.92):
            b.box([s * (1.95 + edge) / 2, y + high, front - 0.2], [edge - 1.95, 0.07, 0.06], "wood")
        for k in range(34):
            b.box([s * (2.2 + k * 0.372), y + 0.65, front - 0.2], [0.05, 0.47, 0.03], "awningA")
        bulbs(b, (s * 1.95, y + 2.9, front - 0.2), (s * edge, y + 2.9, front - 0.2), 0.5, 15)
        bulbs(b, (s * 1.95, y + 2.9, front - 0.2), (s * 3.2, y + 3.0, -3.0) if s > 0 else (-3.4, y + 3.0, -2.6), 0.45, 10)
    b.rod([[3.2, y - 0.02, -3.0], [3.2, y + 3.05, -3.0]], 0.06, "woodDark", 6)
    b.box([13.0, y + 0.4, -4.2], [1.6, 0.8, 0.9], "woodDark")
    for i in range(5):
        for k in range(3 - i % 2):
            b.rod([[12.4 + k * 0.42 + (i % 2) * 0.2, y + 0.92 + i * 0.13, -4.62], [12.4 + k * 0.42 + (i % 2) * 0.2, y + 0.92 + i * 0.13, -3.78]], 0.085, "wood", 7)
    for k, (x, z, color) in enumerate(((-2.4, 5.9, "red"), (2.4, 5.9, "yellow"), (-14.3, 5.9, "clothC"), (14.3, 5.9, "red"), (-3.2, -2.2, "yellow"), (-13.9, -2.2, "clothC"))):
        flower_tin(b, x, y, z, color, 0.25 * np.sin(k * 5), k)
    return b


MAST = 44.0  # Metres of the radio mast, without its aerial.


def radio_mast():
    """Red and white, on the summit. Its lamps can be seen from the sea."""
    b = Model()
    b.box([0, -0.1, 0], [9.0, 0.66, 9.0], "concrete")
    half = lambda y: 1.55 - 1.15 * y / MAST
    middle = -1.2
    corner = lambda y, k: np.array([half(y) * (1 if k in (0, 3) else -1), y, middle + half(y) * (1 if k < 2 else -1)])
    count = 16
    levels = np.linspace(0.2, MAST, count + 1)
    for i, (low, high) in enumerate(zip(levels, levels[1:])):
        color = "red" if i // 2 % 2 == 0 else "white"
        for k in range(4):
            b.rod([corner(low, k), corner(high, k)], 0.085 - 0.03 * low / MAST, color, 6)
            # A plate covers the joint, where the colours meet.
            b.box(corner(high, k), [0.24, 0.13, 0.24], "metal")
            b.rod([corner(high - 0.04, k), corner(high - 0.04, (k + 1) % 4)], 0.035, color, 4)
            a, c = (k, (k + 1) % 4) if (i + k) % 2 else ((k + 1) % 4, k)
            b.rod([corner(low, a), corner(high, c)], 0.032, color, 4)
        b.box([0, (low + high) / 2, middle], [0.05, high - low + 0.02, 0.05], "metal")
        for k in range(5):
            b.box([0, low + (k + 0.5) * (high - low) / 5, middle], [0.36, 0.03, 0.03], "metal")
    for k in range(4):
        b.box(corner(0.3, k), [0.6, 0.5, 0.6], "stone")
    b.rod([[0, MAST - 0.1, middle], [0, MAST + 4.4, middle]], 0.05, "white", 6)
    b.box([0, MAST + 0.05, middle], [1.0, 0.08, 1.0], "metal")
    turn = np.arange(12) / 12 * TAU
    for y, a, r in ((24, 0.3, 0.85), (27.5, 2.4, 0.7), (31, 4.2, 0.85), (34, 1.3, 0.6), (20, 5.4, 0.7)):
        way = np.array([np.sin(a), 0, np.cos(a)])
        aside = np.array([way[2], 0, -way[0]])
        base = np.array([0, y, middle]) + way * (half(y) + 0.25)
        b.rod([np.array([0, y, middle]) + way * half(y) * 0.6, base + way * 0.05], 0.05, "metal", 6)
        b.rows([base + way * out + np.outer(np.cos(turn) * s, aside) + np.outer(np.sin(turn) * s, [0, 1, 0]) for out, s in ((0.0, r * 0.35), (0.22, r), (0.34, r), (0.3, r * 0.9), (0.14, r * 0.3))], "white", True)
    for y in (38, 40.5):
        for k in range(4):
            a = k * TAU / 4 + 0.4
            b.box([np.sin(a) * (half(y) + 0.3), y, middle + np.cos(a) * (half(y) + 0.3)], [0.26, 1.6, 0.12], "white", turn=a)
            b.rod([[np.sin(a) * 0.2, y, middle + np.cos(a) * 0.2], [np.sin(a) * (half(y) + 0.25), y, middle + np.cos(a) * (half(y) + 0.25)]], 0.025, "metal", 5)
    b.ball([0, MAST + 4.45, middle], [0.16, 0.2, 0.16], "signalRed", 8, 5)
    for y in (15, 29.5):
        for k in range(4):
            b.ball(corner(y, k) * [1.12, 1, 1] + [0, 0, 0.14 if k < 2 else -0.14], [0.13, 0.17, 0.13], "signalRed", 8, 5)
    # The hut with the transmitter.
    b.box([2.6, 1.45, 2.4], [2.8, 2.5, 2.4], "greyWall")
    b.box([2.6, 2.75, 2.4], [3.1, 0.2, 2.7], "greyTrim")
    b.box([2.2, 1.25, 3.6], [0.95, 2.0, 0.08], "awningC")
    b.box([2.2, 1.55, 3.63], [0.34, 0.3, 0.06], "yellow")
    b.ball([2.56, 1.2, 3.67], 0.04, "metal", 6, 4)
    b.box([3.3, 2.3, 3.65], [0.3, 0.14, 0.16], "panel")
    cooler(b, 3.35, 1.2, 3.58)
    b.rod([[1.3, 2.4, 1.6], [0.6, 2.7, 0.9], [half(3) - 0.2, 3.0, middle + half(3)]], 0.05, "dark", 6)
    # A fence of wire. The gate has a chain, which nobody has ever opened.
    reach = 4.3
    for x in np.linspace(-reach, reach, 6):
        for z in (reach, -reach):
            b.rod([[x, 0.1, z], [x, 2.2, z]], 0.04, "metal", 5)
            if abs(x) < reach - 0.1:
                b.rod([[z, 0.1, x], [z, 2.2, x]], 0.04, "metal", 5)
    for s in (1, -1):
        for y in np.linspace(0.35, 2.1, 7):
            b.box([0, y, s * reach], [reach * 2, 0.02, 0.02], "metal")
            b.box([s * reach, y, 0], [0.02, 0.02, reach * 2], "metal")
        for k in range(28):
            b.box([(k - 13.5) * 0.307, 1.22, s * reach], [0.016, 1.8, 0.016], "metal")
            b.box([s * reach, 1.22, (k - 13.5) * 0.307], [0.016, 1.8, 0.016], "metal")
    b.box([-2.0, 1.5, reach + 0.03], [0.7, 0.5, 0.03], "yellow")
    b.rows([np.array([[-2.0 + u, 1.5 + v, reach + z] for u, v in ((-0.02, 0.18), (0.1, 0.18), (0.03, 0.04), (0.12, 0.04), (-0.06, -0.19), (-0.01, -0.02), (-0.1, -0.02))]) for z in (0.04, 0.06)], "dark")
    return b


HILL = {
    "teaHouse": tea_garden, "lookout": lookout, "fuelStation": fuel_station, "roadSpring": road_spring,
    "fruitStall": fruit_stall, "grillHouse": grill_house, "radioMast": radio_mast,
}
