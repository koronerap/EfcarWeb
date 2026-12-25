"""Creates the first version of art/hands.blend, the hand the driver sees at the wheel.

blender --background --python scripts/blender/build_hands.py

It is a left hand hanging down: fingers along -y, palm toward -x and thumb at +z.
The game mirrors it for the right one. Every finger has three bones, so it can
close around whatever it holds. The thumb rests as if it held something already.
A file that exists may hold manual work and is never replaced without --replace."""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from build_character import paint_materials  # noqa: E402
from shapes import *  # noqa: E402,F403

ROOT = Path(__file__).resolve().parents[2]
PALM = 0.0135  # From the middle of the hand to the skin of the palm.
SEAT = -0.075  # What the hand holds lies across the palm here.
WRIST = np.array([0, 0, 0.0])

# Where a finger starts, how it spreads, the lengths of its bones and the radii at its joints.
FINGERS = {
    "index": ([0.0015, -0.086, 0.0272], 6, (0.041, 0.025, 0.0215), (0.0098, 0.0089, 0.0081, 0.0066)),
    "middle": ([0.003, -0.089, 0.0088], 1.5, (0.0445, 0.028, 0.0225), (0.01, 0.0091, 0.0083, 0.0067)),
    "ring": ([0.002, -0.0855, -0.0094], -3.5, (0.041, 0.026, 0.0215), (0.0096, 0.0086, 0.0079, 0.0064)),
    "little": ([-0.001, -0.079, -0.0265], -9, (0.032, 0.0195, 0.0185), (0.0086, 0.0076, 0.007, 0.0056)),
}
THUMB = np.array([[-0.009, -0.02, 0.022], [-0.0295, -0.0445, 0.0475], [-0.053, -0.0615, 0.057], [-0.0635, -0.087, 0.0625]])
THUMB_RADII = (0.0135, 0.0118, 0.0104, 0.0078)
CURL = np.radians([14, 30, 42])  # Of a resting finger.


def chain(start, spread, lengths):
    points = [np.array(start, float)]
    for angle, length in zip(CURL, lengths):
        s = np.radians(spread)
        points.append(points[-1] + length * np.array([-np.sin(angle), -np.cos(angle) * np.cos(s), np.sin(s) * np.cos(angle)]))
    return np.array(points)


CHAINS = {name: chain(start, spread, lengths) for name, (start, spread, lengths, _) in FINGERS.items()} | {"thumb": THUMB}
RADII = {name: radii for name, (*_, radii) in FINGERS.items()} | {"thumb": THUMB_RADII}


def digit(name):
    """One finger. Its joints are a little thicker than what lies between them."""
    points, radii = CHAINS[name], np.array(RADII[name])
    path, sizes = [], []
    for k in range(3):
        a, b = points[k], points[k + 1]
        for t in (0.0, 0.25, 0.5, 0.78):
            path.append(a + (b - a) * t)
            waist = 0.93 if t in (0.25, 0.5) else 1.0
            sizes.append((radii[k] + (radii[k + 1] - radii[k]) * t) * waist)
    tip = points[-1] - (points[-1] - points[-2]) / np.linalg.norm(points[-1] - points[-2]) * radii[3] * 0.9
    path.append(tip)
    sizes.append(radii[3])
    # Round the corners of the path.
    path = np.array(path)
    path[1:-1] = path[1:-1] * 0.6 + (path[:-2] + path[2:]) * 0.2
    return [along(path, sizes, None, 16), ball(tip, radii[3] * 1.02, None, 16, 10)]


def flesh():
    parts = [loft([[-0.088, 0.0098, 0.0345, 0.0005], [-0.08, 0.0125, 0.0372, 0.0005], [-0.06, 0.0142, 0.0375, 0.001], [-0.035, 0.0155, 0.034, 0.001], [-0.012, 0.0165, 0.0285, 0.0], [0.004, 0.0168, 0.0245, 0], [0.03, 0.0178, 0.0238, 0], [0.075, 0.021, 0.026, 0]], None, 32, 2.35)]
    for name in FINGERS:
        parts += digit(name)
        parts.append(ball(CHAINS[name][0] + [0.0015, 0.001, 0], np.array([1.05, 1.15, 0.98]) * RADII[name][0], None, 16, 10))
        # Tendons on the back of the hand.
        start = CHAINS[name][0]
        parts.append(along([start + [0.0035, 0, 0], [0.0095, -0.055, start[2] * 0.75], [0.0105, -0.02, start[2] * 0.45]], [0.0062, 0.0056, 0.005], None, 10))
    parts += digit("thumb")
    # The balls of the thumb and of the little finger, and the pads below the fingers.
    parts.append(ball([-0.009, -0.034, 0.0215], [0.0135, 0.0245, 0.0165], None, 20, 12))
    parts.append(along([[-0.004, -0.012, 0.016], THUMB[0] + [-0.001, -0.008, 0.008], (THUMB[0] + THUMB[1]) / 2, THUMB[1]], [0.013, 0.0145, 0.0135, 0.0118], None, 16))
    parts.append(ball([-0.0065, -0.034, -0.0195], [0.0115, 0.027, 0.013], None, 20, 12))
    parts.append(ball([-0.0062, -0.077, 0.001], [0.0078, 0.0095, 0.033], None, 24, 10))
    # The skin between thumb and index finger.
    parts.append(ball([-0.006, -0.056, 0.0325], [0.0075, 0.0175, 0.0095], None, 16, 10))
    item = fuse(parts, 0.00125, None, 7)
    return shade(lighten(item, 9000), 180)


def nail(name, material, skin):
    """A plate that lies on the skin. Its edges sink in."""
    tree = BVHTree.FromPolygons([v.co[:] for v in skin.data.vertices], [p.vertices[:] for p in skin.data.polygons])
    a, b = CHAINS[name][2:]
    way = (b - a) / np.linalg.norm(b - a)
    # Away from what the finger touches.
    out = np.array([1.0, 0, 0]) if name != "thumb" else np.array([-0.72, 0.2, 0.62])
    out -= way * out.dot(way)
    out /= np.linalg.norm(out)
    side = np.cross(way, out)
    radius = RADII[name][3]
    middle = b - way * radius * 1.12
    rows = []
    for t in np.linspace(-1, 1, 9):
        wide = radius * 0.76 * (1 - 0.16 * max(0, t) ** 2 - 0.3 * max(0, -t) ** 4)
        row = []
        for u in np.linspace(-1, 1, 9):
            start = middle + way * t * radius * 0.95 + side * u * wide + out * 0.03
            hit = None
            while hit is None:  # Corners that hang over the tip move inward.
                hit = tree.ray_cast(Vector(to_blender([start])[0]), Vector(to_blender([-out])[0]), 0.034)[0]
                start = start * 0.95 + (middle + out * 0.03) * 0.05
            row.append(to_game(np.array([hit]))[0] + out * (0.0009 - 0.0012 * max(abs(u), max(0, -t)) ** 5))
        rows.append(row)
    rows = np.array(rows)
    under = rows - out * 0.0016
    grid = lambda k, r, c: k * 81 + r * 9 + c  # noqa: E731
    faces = [(grid(0, r, c), grid(0, r, c + 1), grid(0, r + 1, c + 1), grid(0, r + 1, c)) for r in range(8) for c in range(8)]
    rim = [(0, c) for c in range(9)] + [(r, 8) for r in range(1, 9)] + [(8, c) for c in range(7, -1, -1)] + [(r, 0) for r in range(7, 0, -1)]
    faces += [(grid(0, *p), grid(0, *q), grid(1, *q), grid(1, *p)) for p, q in zip(rim, rim[1:] + rim[:1])]
    item = make(np.concatenate([rows.reshape(-1, 3), under.reshape(-1, 3)]), faces, material)
    return shade(item, 50)


BONES = ["forearm", "palm"] + [f"{name}{k}" for name in CHAINS for k in (1, 2, 3)]


def weigh(points):
    """Every point follows the finger it is nearest to, and bends softly at the joints."""
    best = np.full(len(points), 9.0)
    weights = np.zeros((len(points), len(BONES)))
    for name, joints in CHAINS.items():
        ways = np.diff(joints, axis=0)
        lengths = np.linalg.norm(ways, axis=1)
        ways /= lengths[:, None]
        ends = np.concatenate([[0], np.cumsum(lengths)])
        # The first bone reaches back into the palm.
        near, place = np.full(len(points), 9.0), np.zeros(len(points))
        for k in range(3):
            t = np.einsum("ij,j->i", points - joints[k], ways[k])
            t = np.clip(t, -0.05 if k == 0 else 0, 0.02 + lengths[k] if k == 2 else lengths[k])
            far = np.linalg.norm(points - joints[k] - t[:, None] * ways[k], axis=1) - np.interp(np.clip(t / lengths[k], 0, 1), [0, 1], RADII[name][k : k + 2])
            closer = far < near
            near = np.where(closer, far, near)
            place = np.where(closer, ends[k] + t, place)
        soft = 0.009 if name != "thumb" else 0.013
        first = smoothstep(-soft, soft, place)
        second, third = smoothstep(ends[1] - 0.0062, ends[1] + 0.0062, place), smoothstep(ends[2] - 0.0052, ends[2] + 0.0052, place)
        mine = np.zeros_like(weights)
        at = BONES.index(name + "1")
        mine[:, 1] = 1 - first
        mine[:, at], mine[:, at + 1], mine[:, at + 2] = first * (1 - second), second * (1 - third), third
        closer = near < best
        best = np.where(closer, near, best)
        weights[closer] = mine[closer]
    arm = smoothstep(-0.004, 0.02, points[:, 1])
    weights *= (1 - arm)[:, None]
    weights[:, 0] += arm
    return weights


def skeleton():
    data = bpy.data.armatures.new("hand")
    rig = bpy.data.objects.new("hand", data)
    bpy.context.scene.collection.objects.link(rig)
    bpy.context.view_layer.objects.active = rig
    bpy.ops.object.mode_set(mode="EDIT")

    def bone(name, head, tail, parent=None):
        item = data.edit_bones.new(name)
        item.head, item.tail = (Vector(to_blender([point])[0]) for point in (head, tail))
        item.parent = parent and data.edit_bones[parent]

    # Both turn around the wrist.
    bone("forearm", [0, 0, 0], [0, 0.07, 0])
    bone("palm", [0, 0, 0], [0, -0.06, 0])
    for name, joints in CHAINS.items():
        for k in range(3):
            bone(f"{name}{k + 1}", joints[k], joints[k + 1], f"{name}{k}" if k else "palm")
    bpy.ops.object.mode_set(mode="OBJECT")
    rig["palm"], rig["seat"] = PALM, SEAT
    for name, radii in RADII.items():
        rig[name] = [float(r) for r in radii]
    return rig


if __name__ == "__main__":
    target = ROOT / "art/hands.blend"
    if target.exists() and "--replace" not in sys.argv:
        sys.exit(f"{target} exists and may hold manual work. Use --replace to start over.")
    colors = json.loads((ROOT / "src/data/characters.json").read_text(encoding="utf-8"))["cast"]["efe"]["colors"]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials = paint_materials({"skin": colors["skin"], "nails": json.loads((ROOT / "src/data/cockpit.json").read_text(encoding="utf-8"))["hands"]["nails"]})
    skin = flesh()
    skin.data.materials.clear()
    skin.data.materials.append(materials["skin"])
    values = [spread(edges_of(skin), weigh(coords(skin)), 3)]
    parts = [skin]
    for name in CHAINS:
        item = nail(name, materials["nails"], skin)
        own = np.zeros((len(item.data.vertices), len(BONES)))
        own[:, BONES.index(name + "3")] = 1
        values.append(own)
        parts.append(item)
    hand = join(parts, "skin")
    rig = skeleton()
    weights = np.concatenate(values)
    order = np.argsort(-weights, axis=1)[:, 4:]
    np.put_along_axis(weights, order, 0, axis=1)
    weights /= weights.sum(1, keepdims=True)
    for k, name in enumerate(BONES):
        group = hand.vertex_groups.new(name=name)
        for index in np.nonzero(weights[:, k] > 0.004)[0]:
            group.add([int(index)], float(weights[index, k]), "REPLACE")
    hand.parent = rig
    hand.modifiers.new("Armature", "ARMATURE").object = rig
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
    hand.data.calc_loop_triangles()
    print("BUILT hands", len(hand.data.loop_triangles), "triangles")
