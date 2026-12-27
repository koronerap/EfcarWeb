"""Makes art/street.blend: what gives a street its life. Neon signs that stick out of the
walls, fences full of posters, cables and strings of lamps. street.json says where they are, so
here they only stand in a row. From then on they are edited by hand, so an existing file only
gets the models it lacks. --replace starts over.

blender --background --python scripts/blender/build_street.py"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.append(str(Path(__file__).parent))
from build_character import paint_materials
from town_kit import TAU, Model

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / "art/street.blend"
MAP = json.loads((ROOT / "src/data/map.json").read_text(encoding="utf-8"))


def circle(x, y, wide, tall=None, start=0.0, turn=TAU, count=20):
    a = start + np.linspace(0, 1, count + 1) * turn
    return [(x + np.cos(t) * wide, y + np.sin(t) * (tall or wide)) for t in a]


def curve(*points, steps=5):
    """A soft line through the points."""
    p = np.array(points, float)
    result = []
    for i in range(len(p) - 1):
        a, b, c, d = p[max(i - 1, 0)], p[i], p[i + 1], p[min(i + 2, len(p) - 1)]
        for t in np.arange(steps) / steps:
            result.append(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t**2 + (3 * b - a - 3 * c + d) * t**3))
    return [tuple(q) for q in result] + [tuple(p[-1])]


steam = lambda x: curve((x, 0.2), (x + 0.05, 0.27), (x - 0.03, 0.34), (x + 0.03, 0.42))
# Lines of light in a square from -0.45 to 0.45, each with one of the two colours of a sign.
ICONS = {
    "Tea": [
        (0, curve((-0.17, 0.14), (-0.13, 0.0), (-0.16, -0.14), (-0.1, -0.26), (0.0, -0.28), (0.1, -0.26), (0.16, -0.14), (0.13, 0.0), (0.17, 0.14))),
        (0, [(-0.17, 0.14), (0.17, 0.14)]),
        (1, curve((-0.32, -0.3), (-0.16, -0.37), (0.16, -0.37), (0.32, -0.3))),
        (1, steam(-0.07)),
        (1, steam(0.08)),
    ],
    "Fish": [
        (0, curve((-0.38, 0.0), (-0.2, 0.17), (0.04, 0.16), (0.24, 0.0), (0.4, -0.17))),
        (0, curve((-0.38, 0.0), (-0.2, -0.17), (0.04, -0.16), (0.24, 0.0), (0.4, 0.17))),
        (0, [(0.4, -0.17), (0.35, 0.0), (0.4, 0.17)]),
        (1, circle(-0.22, 0.05, 0.025, count=8)),
        (1, curve((-0.4, -0.32), (-0.25, -0.27), (-0.1, -0.32), (0.05, -0.27), (0.2, -0.32), (0.35, -0.27))),
    ],
    "Scissors": [
        (0, circle(-0.17, -0.27, 0.11)),
        (0, circle(0.17, -0.27, 0.11)),
        (1, [(-0.11, -0.18), (0.17, 0.4)]),
        (1, [(0.11, -0.18), (-0.17, 0.4)]),
    ],
    "Note": [
        (0, circle(-0.2, -0.25, 0.12, 0.09)),
        (0, circle(0.2, -0.17, 0.12, 0.09)),
        (1, [(-0.08, -0.24), (-0.08, 0.27), (0.32, 0.36), (0.32, -0.16)]),
        (1, [(-0.08, 0.14), (0.32, 0.23)]),
    ],
    "Simit": [
        (0, circle(0, 0, 0.35, count=28)),
        (0, circle(0, 0, 0.17)),
        *[(1, [(np.cos(a) * 0.23, np.sin(a) * 0.23), (np.cos(a + 0.12) * 0.29, np.sin(a + 0.12) * 0.29)]) for a in np.arange(9) / 9 * TAU],
    ],
}
COLORS = {"Tea": ("neonA", "neonC"), "Fish": ("neonB", "neonD"), "Scissors": ("neonC", "neonB"), "Note": ("neonD", "neonC"), "Simit": ("neonA", "neonB")}


def neon_sign(name):
    """The wall is at z = 0 and the sign sticks out of it, to be read along the street."""
    b = Model()
    first, second = COLORS[name]
    near, far, tall = 0.22, 1.22, 1.16
    middle = (near + far) / 2
    b.box([0, 0, middle], [0.14, tall, far - near], "dark")
    for y in (tall / 2 - 0.16, 0.16 - tall / 2):
        b.rod([[0, y, -0.12], [0, y, near + 0.02]], 0.025, "metal", 6)
        b.box([0, y, 0.0], [0.13, 0.2, 0.05], "metal")
    tubes = [(1, 0.016, [(-0.44, -0.52), (0.44, -0.52), (0.44, 0.52), (-0.44, 0.52), (-0.44, -0.46)])] + [(slot, 0.021, line) for slot, line in ICONS[name]]
    for side in (1, -1):
        for slot, radius, line in tubes:
            # Seen from both sides the picture looks the same way round.
            b.rod([[side * 0.105, y, middle - side * x] for x, y in line], radius, second if slot else first, 5)
    return b


def fence(seed, posters):
    """Boards around an empty lot, three metres wide, with posters glued on. The street is at +z."""
    b, rng = Model(), np.random.default_rng(seed)
    count, wide = 12, 3.0
    for k in range(count):
        tall = 2.25 + rng.uniform(-0.05, 0.05)
        b.box([(k + 0.5) * wide / count - wide / 2, tall / 2 - 0.35, 0.02 * (k % 2)], [wide / count - 0.012, tall + 0.7, 0.03], "wood" if rng.random() < 0.8 else "woodDark")
    for y in (0.5, 1.8):
        b.box([0, y, -0.045], [wide, 0.1, 0.05], "woodDark")
    for x in (-1.42, 0, 1.42):
        b.box([x, 0.8, -0.11], [0.09, 3.0, 0.08], "woodDark")
    for x, y, w, h in posters:
        b.box([x, y, 0.047], [w, h, 0.012], "poster", window=True)
    return b


def cable(span, lines, bulbs=0):
    """Hangs between two points at y = 0."""
    b = Model()
    t = np.linspace(0, 1, bulbs * 2 + 1 if bulbs else 17)
    for sag, down in lines:
        path = np.stack([(t - 0.5) * span, -down - sag * 4 * t * (1 - t), 0 * t], 1)
        b.rod(path, 0.016, "dark", 4)
        if bulbs:
            for x, y, z in path[1::2]:
                b.round([[y - 0.1, 0.03], [y - 0.01, 0.035]], "dark", (x, 0, z), 6)
                b.ball([x, y - 0.17, z], [0.075, 0.09, 0.075], "bulb", 8, 5)
    return b


KIT = {
    **{f"neon{name}": (lambda name=name: neon_sign(name)) for name in ICONS},
    "fenceA": lambda: fence(3, [(-1.0, 1.15, 0.72, 1.05), (-0.2, 1.22, 0.7, 1.0), (0.95, 1.1, 0.95, 1.35)]),
    "fenceB": lambda: fence(8, [(-0.8, 1.12, 1.0, 1.4), (0.35, 1.25, 0.66, 0.95), (1.1, 1.2, 0.66, 0.95)]),
    "cables": lambda: cable(26, [(0.55, 0.0), (0.62, 0.28)]),
    "lampString": lambda: cable(20, [(0.9, 0.0)], 15),
}

if __name__ == "__main__":
    if TARGET.exists() and "--replace" not in sys.argv:
        bpy.ops.wm.open_mainfile(filepath=str(TARGET))
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
    known = {material.name: material for material in bpy.data.materials}
    materials = {**paint_materials({part: color for part, color in MAP["colors"].items() if part not in known}), **known}
    for i, (name, build) in enumerate(KIT.items()):
        if name in bpy.data.objects:
            continue
        mesh = build().mesh(name, materials)
        item = bpy.data.objects.new(name, mesh)
        item.location = (0, i * -4, 0)
        bpy.context.scene.collection.objects.link(item)
        mesh.calc_loop_triangles()
        print("PART", name, len(mesh.loop_triangles))
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(TARGET))
