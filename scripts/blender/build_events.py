"""Makes art/events.blend: the barriers, the finish gate and the signs of the
drift events. The game places them, so here they only stand in a row. From then
on they are edited by hand, so an existing file only gets the models it lacks.
--replace starts over.

blender --background --python scripts/blender/build_events.py"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.append(str(Path(__file__).parent))
from build_character import paint_materials
from town_kit import TAU, Model

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / "art/events.blend"
MAP = json.loads((ROOT / "src/data/map.json").read_text(encoding="utf-8"))


def road_barrier():
    """Two metres of plastic barrier. The front looks to +z."""
    b = Model()
    half = 0.98
    # Sections share their rims, so the stripes need no faces on top of each other.
    profile = np.array([[-0.24, 0], [0.24, 0], [0.24, 0.16], [0.12, 0.34], [0.09, 0.86], [0.05, 0.92], [-0.05, 0.92], [-0.09, 0.86], [-0.12, 0.34], [-0.24, 0.16]])
    cuts = np.linspace(-half, half, 5)
    n = len(profile)
    for k in range(4):
        points = np.array([[x, y, z] for x in cuts[k : k + 2] for z, y in profile])
        faces = [(j, (j + 1) % n, (j + 1) % n + n, j + n) for j in range(n)]
        if k == 0:
            faces.append(tuple(range(n)))
        if k == 3:
            faces.append(tuple(range(n, 2 * n)))
        b.add(points, faces, "red" if k % 2 else "white")
    b.round([[0.88, 0.05], [0.98, 0.05], [1.0, 0.035]], "dark", (0, 0, 0), 8)
    b.round([[0.99, 0.045], [1.06, 0.07], [1.13, 0.055], [1.17, 0.02]], "bulb", (0, 0, 0), 10)
    return b


def gate_leg():
    """A lattice mast. It stands on the pavement and reaches into the ground."""
    b = Model()
    b.box([0, 0.12, 0], [0.62, 0.36, 0.62], "concrete")
    for x in (-0.16, 0.16):
        for z in (-0.16, 0.16):
            b.rod([[x, 0.25, z], [x, 6.25, z]], 0.032, "metal", 6)
    rungs = np.linspace(0.6, 6.1, 12)
    for low, high in zip(rungs, rungs[1:]):
        for z in (-0.16, 0.16):
            b.rod([[-0.16, low, z], [0.16, high, z]], 0.014, "metal", 4)
        for x in (-0.16, 0.16):
            b.rod([[x, high, -0.16], [x, low, 0.16]], 0.014, "metal", 4)
    b.box([0, 6.28, 0], [0.42, 0.08, 0.42], "metal")
    b.ball([0, 6.42, 0], 0.13, "bulb", 10, 6)
    return b


GATE_SPAN = 16  # Metres between the masts. The game stretches it to the road.


def gate_banner():
    """The chequered banner, seen from both sides."""
    b = Model()
    half, low, high, deep = GATE_SPAN / 2, 4.9, 5.9, 0.06
    columns = 32
    xs = np.linspace(-half, half, columns + 1)
    ys = np.linspace(low, high, 3)
    for side in (1, -1):
        for i in range(columns):
            for j in range(2):
                quad = [[xs[i], ys[j], side * deep], [xs[i + 1], ys[j], side * deep], [xs[i + 1], ys[j + 1], side * deep], [xs[i], ys[j + 1], side * deep]]
                b.add(quad, [(0, 1, 2, 3) if side > 0 else (3, 2, 1, 0)], "white" if (i + j) % 2 else "dark")
    # The rails cover the open edges of the cloth.
    for y in (low, high):
        b.box([0, y, 0], [GATE_SPAN, 0.1, 0.18], "metal")
    for k in range(4):
        x = (k - 1.5) * GATE_SPAN / 4
        b.box([x, high + 0.12, 0.3], [0.5, 0.1, 0.18], "metal")
        b.box([x, high + 0.1, 0.08], [0.06, 0.06, 0.4], "metal")
        b.box([x, high + 0.075, 0.3], [0.42, 0.05, 0.12], "lampGlass")
    return b


def star_sign():
    b = Model()
    def ring(outer, inner, z):
        a = np.arange(10) / 10 * TAU + TAU / 4
        r = np.where(np.arange(10) % 2, inner, outer)
        return np.stack([np.cos(a) * r, np.sin(a) * r, np.full(10, z)], 1)
    b.rows([ring(0.72, 0.33, -0.2), ring(0.85, 0.42, -0.1), ring(0.85, 0.42, 0.1), ring(0.72, 0.33, 0.2)], "neonA")
    return b


def link(center, turn, material):
    """One link of a chain in the plane it is turned into."""
    b = Model()
    a = np.arange(28) / 28 * TAU
    path = np.stack([np.cos(a) * 0.3 + np.sign(np.cos(a)) * np.where(np.abs(np.cos(a)) > 1e-6, 0.24, 0), np.sin(a) * 0.3, 0 * a], 1)
    sides = 8
    s = np.arange(sides) / sides * TAU
    points, faces = [], []
    for p, t in zip(path, np.roll(path, -1, 0) - np.roll(path, 1, 0)):
        t = t / np.linalg.norm(t)
        out = np.array([t[1], -t[0], 0])
        points.append(p + 0.115 * (np.cos(s)[:, None] * out + np.sin(s)[:, None] * np.array([0, 0, 1.0])))
    count = len(path)
    for i in range(count):
        for j in range(sides):
            faces.append((i * sides + j, i * sides + (j + 1) % sides, (i + 1) % count * sides + (j + 1) % sides, (i + 1) % count * sides + j))
    p = np.concatenate(points)
    c, k = np.cos(turn), np.sin(turn)
    p = np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * k, p[:, 1] * k + p[:, 2] * c], 1) + center
    b.add(p, faces, material, True)
    return b


def chain_sign():
    b = Model()
    for x, turn in ((-0.7, 0), (0, TAU / 4), (0.7, 0)):
        b.model(link([x, 0, 0], turn, "neonB"))
    return b


def wall_sign():
    b = Model()
    b.box([0, 0, 0], [1.62, 1.1, 0.24], "dark")
    for row in range(4):
        y = -0.42 + row * 0.28
        edges = [-0.85, -0.3, 0.27, 0.85] if row % 2 else [-0.85, -0.57, 0, 0.56, 0.85]
        for left, right in zip(edges, edges[1:]):
            b.box([(left + right) / 2, y, 0], [right - left - 0.05, 0.22, 0.4], "signalRed")
    return b


def slab(outline, material, deep=0.2, edge=0.07):
    """A flat shape with soft edges, for signs that turn."""
    b = Model()
    p = np.array(outline, float)
    ahead, behind = np.roll(p, -1, 0) - p, p - np.roll(p, 1, 0)
    normal = np.stack([ahead[:, 1] / np.linalg.norm(ahead, axis=1) + behind[:, 1] / np.linalg.norm(behind, axis=1), -ahead[:, 0] / np.linalg.norm(ahead, axis=1) - behind[:, 0] / np.linalg.norm(behind, axis=1)], 1)
    normal /= np.linalg.norm(normal, axis=1)[:, None]
    ring = lambda inset, z: np.column_stack([p - normal * inset, np.full(len(p), z)])
    b.rows([ring(edge, -deep), ring(0, -deep + edge), ring(0, deep - edge), ring(edge, deep)], material)
    return b


def gallery_sign():
    """A small car seen from the side."""
    b = Model()
    body = [[-1.0, -0.28], [1.0, -0.28], [1.04, 0.02], [0.92, 0.16], [0.5, 0.2], [0.2, 0.52], [-0.42, 0.52], [-0.74, 0.2], [-1.0, 0.14]]
    b.model(slab(body, "neonA", 0.3))
    for side in (1, -1):
        for x in (-0.32, 0.1):
            b.box([x, 0.33, side * 0.3], [0.32, 0.2, 0.05], "dark")
    a = np.arange(16) / 16 * TAU
    for x in (-0.6, 0.6):
        for r, deep, material in ((0.25, 0.36, "dark"), (0.12, 0.4, "neonA")):
            b.rows([np.stack([x + np.cos(a) * r, -0.3 + np.sin(a) * r, np.full(16, z)], 1) for z in (-deep, deep)], material)
    return b


def workshop_sign():
    """An open-ended wrench."""
    outline = [[-0.13, -0.62], [0.13, -0.62], [0.13, 0.28], [0.36, 0.48], [0.38, 0.8], [0.17, 1.0], [0.17, 0.66], [0, 0.56], [-0.17, 0.66], [-0.17, 1.0], [-0.38, 0.8], [-0.36, 0.48], [-0.13, 0.28]]
    b = Model()
    c, s = np.cos(-0.6), np.sin(-0.6)
    b.model(slab([[x * c - y * s, x * s + y * c] for x, y in outline], "neonA", 0.15, 0.05))
    return b


def goal_sign():
    """A map pin with a hole, for the next place of the story."""
    b = Model()
    a = np.radians(np.linspace(-38, 218, 25))
    rim = np.column_stack([np.cos(a) * 0.62, 0.3 + np.sin(a) * 0.62])
    outer = np.vstack([rim, [[0, -0.98]]])
    # The hole has as many points as the rim, the last one faces the tip.
    inner = np.vstack([np.column_stack([np.cos(a) * 0.24, 0.3 + np.sin(a) * 0.24]), [[0, 0.06]]])
    ring = lambda p, z: np.column_stack([p, np.full(len(p), z)])
    middle = inner + (inner - [0, 0.3]) * 0.22
    edge = outer + ([0, 0.3] - outer) * 0.09
    rows = [ring(inner, -0.13), ring(middle, -0.2), ring(edge, -0.2), ring(outer, -0.12), ring(outer, 0.12), ring(edge, 0.2), ring(middle, 0.2), ring(inner, 0.13)]
    n = len(outer)
    faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) % len(rows) * n + (j + 1) % n, (i + 1) % len(rows) * n + j) for i in range(len(rows)) for j in range(n)]
    b.add(np.concatenate(rows), faces, "neonA")
    return b


KIT = {"roadBarrier": road_barrier, "gateLeg": gate_leg, "gateBanner": gate_banner, "pointsSign": star_sign, "chainSign": chain_sign, "nearWallSign": wall_sign, "gallerySign": gallery_sign, "workshopSign": workshop_sign, "goalSign": goal_sign}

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
        item.location = ((0, 3, 12, 22, 25, 28, 31, 34, 37)[i], 0, 0)
        bpy.context.scene.collection.objects.link(item)
        mesh.calc_loop_triangles()
        print("PART", name, len(mesh.loop_triangles))
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(TARGET))
