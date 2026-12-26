"""Karburator, the cat of Efe. build_set.py calls it.

It is made in three poses that share one head: asleep in a curl, sitting, and hanging
from the hands of whoever lifts it. The game shows one pose at a time. In every pose the
head and the tail are objects of their own that turn around the neck and the root of the
tail, and every eye exists open and shut."""
import bpy
import bmesh
import numpy as np
from hospital import anchor
from mathutils import Vector
from mathutils.bvhtree import BVHTree
from shapes import *

FAR = 0.02  # How far from a colour a field may say it is.


def split(item, fields, materials, finer=1):
    """Colours a skin in crisp shapes. Every field gives a number for a point, and where it
    is above zero the skin has the material beside it. The triangles are cut along zero."""
    build = bmesh.new()
    build.from_mesh(item.data)
    bmesh.ops.triangulate(build, faces=build.faces)
    # Small triangles only where a colour ends.
    for _ in range(finer):
        points = to_game(np.array([vertex.co[:] for vertex in build.verts]))
        build.verts.index_update()
        close = np.min([np.abs(field(points)) for field in fields], 0)
        edges = [edge for edge in build.edges if edge.calc_length() > 0.0035 and min(close[vertex.index] for vertex in edge.verts) < edge.calc_length() * 0.45]
        bmesh.ops.subdivide_edges(build, edges=edges, cuts=1)
        bmesh.ops.triangulate(build, faces=[face for face in build.faces if len(face.verts) > 3])
    for field in fields:
        build.verts.ensure_lookup_table()
        value = field(to_game(np.array([vertex.co[:] for vertex in build.verts])))
        # A cut that nearly meets a corner goes through the corner.
        value[np.abs(value) < 1e-4] = 0
        level = {vertex: value[i] for i, vertex in enumerate(build.verts)}
        for edge in list(build.edges):
            a, b = edge.verts
            if level[a] * level[b] < 0:
                share = level[a] / (level[a] - level[b])
                _, new = bmesh.utils.edge_split(edge, a, min(max(share, 0.04), 0.96))
                level[new] = 0
        for face in list(build.faces):
            zero = [vertex for vertex in face.verts if level[vertex] == 0]
            if len(face.verts) > 3 and len(zero) >= 2:
                for i, a in enumerate(zero):
                    other = next((b for b in zero[i + 1 :] if not build.edges.get((a, b))), None)
                    if other:
                        bmesh.utils.face_split(face, a, other)
                        break
        bmesh.ops.triangulate(build, faces=[face for face in build.faces if len(face.verts) > 3])
    build.to_mesh(item.data)
    build.free()
    item.data.materials.clear()
    for material in materials:
        item.data.materials.append(material)
    middles = to_game(np.array([polygon.center[:] for polygon in item.data.polygons]))
    slots = np.zeros(len(middles), int)
    for k, field in enumerate(fields):
        slots[field(middles) > 0] = k + 1
    item.data.polygons.foreach_set("material_index", slots)
    return shade(item, 180)


def limb(points, radii, flat=1.0, steps=14):
    """A closed tube through a few points, round at its ends."""
    points, t = np.array(points, float), np.linspace(0, len(points) - 1, steps)
    # A soft curve instead of corners.
    at = lambda values, u: np.interp(u, range(len(values)), values)
    path = np.stack([(at(points[:, k], np.clip(t - 0.25, 0, None)) + 2 * at(points[:, k], t) + at(points[:, k], np.clip(t + 0.25, None, len(points) - 1))) / 4 for k in range(3)], 1)
    width = at(np.array(radii, float), t)
    return [along(path, width, None, 14, flat), ball(path[0], width[0], None, 14, 9), ball(path[-1], width[-1], None, 14, 9)]


def both(*values):
    """Where all of the shapes are."""
    return np.minimum.reduce(np.broadcast_arrays(*values)).clip(-FAR, FAR)


def either(*values):
    return np.maximum.reduce(np.broadcast_arrays(*values))


def lines(value, every, half):
    """Stripes of twice `half` along a length."""
    return half - np.abs(value % every - every / 2)


HEAD = 0.078  # Half the width of the head.


def head(m, name):
    """Looks to +z. The origin is where it sits on the neck."""
    c = np.array([0, 0.052, 0.022])
    skin = [ball(c, [HEAD, 0.066, 0.064], None, 30, 18), ball(c + [0, -0.022, 0.018], [0.063, 0.042, 0.05], None, 24, 14), ball(c + [0, 0.018, -0.02], [0.06, 0.05, 0.05], None, 20, 12)]
    for s in (1, -1):
        skin.append(ball(c + [s * 0.02, -0.026, 0.056], [0.024, 0.0185, 0.019], None, 18, 12))
        ear = loft([[0, 0.031, 0.017], [0.02, 0.026, 0.0135], [0.045, 0.013, 0.008], [0.058, 0.004, 0.004]], None, 18)
        skin.append(move(ear, lambda p, s=s: np.stack([p[:, 0] + s * (0.044 + p[:, 1] * 0.33), p[:, 1] + 0.094, p[:, 2] + 0.012 - p[:, 1] * 0.06], 1)))
    skin.append(ball(c + [0, -0.044, 0.045], [0.022, 0.013, 0.018], None, 16, 10))
    skin.append(ball(c + [0, 0.0, 0.05], [0.016, 0.026, 0.018], None, 16, 10))
    face = lighten(fuse(skin, 0.0042, None, 4), 3000)

    def white(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        mouth = 0.034 - np.hypot(x * 0.82, y - 0.02)
        blaze = both(0.0095 - x - np.maximum(0, y - 0.045) * 0.2, 0.09 - y, y - 0.03)
        return both(either(mouth, blaze), z - 0.03)

    def stripe(p):
        # The M of a tabby on its forehead, and three lines on every cheek.
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        brow = either(0.0042 - np.abs(x - 0.011), 0.0042 - np.abs(x - 0.029 - (y - 0.092) * 0.25))
        cheek = both(lines(y - 0.012 - (0.06 - z) * 0.22, 0.021, 0.0032), x - 0.052, 0.07 - y, 0.06 - z, z + 0.03)
        return either(both(brow, y - 0.09, z + 0.045), cheek)

    face = split(face, [stripe, white], [m["catCoat"], m["catStripe"], m["catWhite"]], 2)
    tree = BVHTree.FromPolygons([vertex.co[:] for vertex in face.data.vertices], [polygon.vertices[:] for polygon in face.data.polygons])
    front = lambda x, y: -tree.ray_cast(Vector((x, -1, y)), Vector((0, 1, 0)))[0][1]
    parts = [face]
    for s in (1, -1):
        # The inside of the ear lies in front of it.
        inner = loft([[0.004, 0.02, 0.003], [0.02, 0.0165, 0.003], [0.04, 0.007, 0.0025], [0.047, 0.002, 0.002]], m["catPink"], 14)
        parts.append(shade(move(inner, lambda p, s=s: np.stack([p[:, 0] + s * (0.044 + p[:, 1] * 0.33), p[:, 1] + 0.096, p[:, 2] + 0.0275 - p[:, 1] * 0.25], 1)), 60))
        for k in range(3):
            y = 0.03 - k * 0.0065
            root = np.array([s * 0.031, y, front(s * 0.031, y) - 0.002])
            parts.append(along([root, root + [s * 0.04, 0.006 - k * 0.006, 0.004], root + [s * 0.078, 0.002 - k * 0.011, -0.006]], [0.0009, 0.0008, 0.0004], m["catWhite"], 5))
    nose = np.array([0, 0.0395, front(0, 0.0395)])
    parts.append(shade(ball(nose, [0.0088, 0.0062, 0.0055], m["catPink"], 14, 8), 180))
    for s in (1, -1):
        path = [[0, 0.033, 0], [s * 0.0045, 0.0235, 0], [s * 0.0125, 0.0205, 0], [s * 0.0195, 0.0245, 0]]
        path = [[x, y, front(x, y) + 0.0002] for x, y, _ in path]
        parts.append(shade(along(path, [0.0013, 0.0014, 0.0014, 0.0008], m["catDark"], 6), 60))
    joined = join(parts, name)
    eyes = []
    for side, s in (("Left", 1), ("Right", -1)):
        x, y = s * 0.0325, 0.062
        z = front(x, y)
        slope = s * 0.42  # The face turns away to its side.
        turn = lambda p: np.stack([x + p[:, 0] * np.cos(slope) + p[:, 2] * np.sin(slope), y + p[:, 1], z - p[:, 0] * np.sin(slope) + p[:, 2] * np.cos(slope)], 1)
        # One ball with everything drawn on it.
        on = lambda x, y, w, h: lambda p: both((1 - np.hypot((p[:, 0] - x) / w, (p[:, 1] - y) / h)) * min(w, h), p[:, 2])
        eye = ball([0, 0, -0.004], [0.0185, 0.0165, 0.0115], None, 26, 16)
        eye = split(eye, [on(0, 0, 0.0158, 0.0139), on(-s * 0.001, 0, 0.0052, 0.0112), on(0.0048, 0.0058, 0.0029, 0.0029)], [m["catDark"], m["catEye"], m["catDark"], m["catWhite"]])
        eyes.append(shade(move(eye, turn), 180))
        eye.name = f"{name}EyeOpen{side}"
        a = np.linspace(-1, 1, 13)
        lid = [[u * 0.0175, 0.003 - 0.008 * np.cos(u * np.pi / 2), 0] for u in a]
        lid = move(along(lid, 0.0004 + 0.0016 * np.cos(a * np.pi / 2.2), m["catDark"], 6), turn)
        # The line follows the fur.
        points = coords(lid)
        middle = np.repeat(points.reshape(-1, 6, 3).mean(1), 6, 0)
        level = np.array([front(px, py) for px, py in middle[::6, :2]]).repeat(6)
        set_coords(lid, points + np.stack([np.zeros(len(points)), np.zeros(len(points)), level - middle[:, 2]], 1))
        eyes.append(shade(lid, 60))
        eyes[-1].name = f"{name}EyeShut{side}"
    return joined, eyes


def tail(m, name, path, count=7.0):
    parts = limb(path, np.interp(np.linspace(0, 1, len(path)), [0, 0.15, 0.85, 1], [0.021, 0.0195, 0.0185, 0.015]), steps=40)
    middle = coords(parts[0]).reshape(-1, 14, 3).mean(1)
    item = fuse([fuse(parts, 0.006, None, 2)], 0.0085, None, 1)
    long = np.linalg.norm(np.diff(middle, axis=0), axis=1).sum()
    smoothed = lambda p: (lambda d: (d * np.linspace(0, 1, len(middle))).sum(1) / d.sum(1))(np.exp(-((p[:, None] - middle[None]) ** 2).sum(2) / 0.00025))
    item = split(item, [lambda p: both(lines(smoothed(p) * long, long / count, 0.0085), (0.86 - smoothed(p)) * long), lambda p: (smoothed(p) - 0.9) * long], [m["catCoat"], m["catStripe"], m["catWhite"]])
    item.name = name
    return item


def body(m, name, parts, white, stripe):
    # A second, coarser skin has even triangles, which the stripes need.
    item = fuse([fuse(parts, 0.0065, None, 4)], 0.0105, None, 2)
    item = split(item, [stripe, white], [m["catCoat"], m["catStripe"], m["catWhite"]])
    item.name = name
    return item


def same_head(m, name):
    """Every pose has its own objects, but the shapes of the head exist once."""
    if not (known := bpy.data.objects.get("sleepHead")):
        return head(m, f"{name}Head")
    def again(item, title):
        other = bpy.data.objects.new(title, item.data)
        bpy.context.scene.collection.objects.link(other)
        return other
    return again(known, f"{name}Head"), [again(eye, eye.name.replace("sleep", name)) for eye in known.children]


def pose(m, name, trunk, neck, head_turn, tail_path):
    """Hangs the head and the tail on the trunk. `head_turn` is nod, turn and tilt."""
    root = anchor(name, [0, 0, 0])
    trunk.parent = root
    skull, eyes = same_head(m, name)
    for eye in eyes:
        eye.parent = skull
    skull.parent = root
    skull.location = to_blender([neck])[0]
    nod, turn, tilt = np.radians(head_turn)
    skull.rotation_mode = "ZXY"
    skull.rotation_euler = (nod, -tilt, turn)
    base = np.array(tail_path[0], float)
    brush = tail(m, f"{name}Tail", np.array(tail_path, float) - base)
    brush.parent = root
    brush.location = to_blender([base])[0]


def sitting(m):
    parts = limb([[0, 0.085, -0.075], [0, 0.13, -0.05], [0, 0.2, 0.0], [0, 0.262, 0.03], [0, 0.3, 0.04]], [0.082, 0.09, 0.074, 0.055, 0.043])
    parts.append(ball([0, 0.215, 0.045], [0.05, 0.062, 0.042], None))
    for s in (1, -1):
        parts += limb([[s * 0.036, 0.21, 0.045], [s * 0.04, 0.12, 0.075], [s * 0.038, 0.03, 0.082]], [0.031, 0.022, 0.0195])
        parts.append(ball([s * 0.039, 0.0185, 0.094], [0.0225, 0.0185, 0.031], None))
        parts.append(ball([s * 0.071, 0.085, -0.035], [0.04, 0.068, 0.072], None))
        parts.append(ball([s * 0.082, 0.018, 0.028], [0.0215, 0.018, 0.047], None))

    def white(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        bib = both(0.04 - np.hypot(x, (y - 0.235) * 0.58), z - 0.03)
        return either(bib, both(0.036 - y, z - 0.0))

    def stripe(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        back = both(lines(y + x * 0.45 + z * 0.35, 0.042, 0.0065), 0.02 - z, y - 0.06)
        leg = both(lines(y, 0.032, 0.004), z - 0.055, 0.15 - y, y - 0.05)
        return either(back, both(0.008 - x, -z, y - 0.05), leg)

    trunk = body(m, "sitBody", parts, white, stripe)
    pose(m, "sit", trunk, [0, 0.292, 0.045], (4, 0, 0), [[0, 0.03, -0.14], [0.06, 0.022, -0.17], [0.13, 0.021, -0.13], [0.155, 0.021, -0.04], [0.135, 0.021, 0.05], [0.08, 0.021, 0.11]])


def sleeping(m):
    """A curl: the back is the outside, head and paws and tail meet in front."""
    ring = lambda degrees, r, y: [np.sin(np.radians(degrees)) * r, y, np.cos(np.radians(degrees)) * r * 0.86]
    turns = (62, 100, 140, 180, 220, 260, 296)
    path = [ring(d, r, y) for d, r, y in zip(turns, (0.118, 0.113, 0.108, 0.108, 0.112, 0.114, 0.108), (0.066, 0.078, 0.084, 0.086, 0.088, 0.084, 0.07))]
    parts = limb(path, [0.05, 0.068, 0.076, 0.082, 0.086, 0.084, 0.07], steps=26)
    parts.append(ball([0, 0.05, -0.02], [0.095, 0.042, 0.08], None))
    parts.append(ball(ring(272, 0.115, 0.075), [0.062, 0.07, 0.075], None))
    parts += limb([ring(300, 0.12, 0.03), ring(330, 0.135, 0.022), ring(352, 0.128, 0.02)], [0.028, 0.021, 0.02])
    parts += limb([ring(70, 0.11, 0.035), [0.06, 0.024, 0.11], [0.005, 0.022, 0.118]], [0.03, 0.022, 0.0205])

    angle = lambda p: np.degrees(np.arctan2(p[:, 0], p[:, 2] / 0.86)) % 360

    def white(p):
        # Socks, measured from the middle of the paws.
        socks = [np.linalg.norm(p - at, axis=1) for at in ([0.012, 0.022, 0.118], [0.048, 0.024, 0.113], ring(352, 0.128, 0.02), ring(338, 0.133, 0.021))]
        return both(0.034 - np.min(socks, 0), 0.05 - p[:, 1])

    def stripe(p):
        a, r = angle(p), np.hypot(p[:, 0], p[:, 2] / 0.86)
        along_back = both((a - 80) * 0.003, (290 - a) * 0.003)
        across = both(lines((a - 80) * 0.0024, 19 * 0.0024, 0.0062), p[:, 1] - 0.045, r - 0.085)
        return both(either(across, both(0.0065 - np.abs(r - 0.135), p[:, 1] - 0.09)), along_back)

    trunk = body(m, "sleepBody", parts, white, stripe)
    way = [ring(d, r, y) for d, r, y in ((286, 0.182, 0.045), (306, 0.196, 0.026), (328, 0.192, 0.021), (350, 0.18, 0.021), (12, 0.172, 0.021), (32, 0.172, 0.02))]
    pose(m, "sleep", trunk, [0.055, 0.056, 0.075], (16, -28, 20), way)


def hanging(m):
    """Longer than anybody expects. The origin is between the hands, under its front legs."""
    parts = limb([[0, 0.075, 0.0], [0, 0.02, 0.0], [0, -0.1, 0.006], [0, -0.24, 0.004], [0, -0.35, -0.004]], [0.043, 0.06, 0.063, 0.068, 0.07], steps=22)
    for s in (1, -1):
        # The front legs point forward, the hind legs give up.
        parts += limb([[s * 0.042, 0.03, 0.02], [s * 0.056, 0.045, 0.075], [s * 0.056, 0.05, 0.125]], [0.029, 0.021, 0.018])
        parts.append(ball([s * 0.056, 0.052, 0.137], [0.021, 0.0195, 0.024], None))
        parts.append(ball([s * 0.044, -0.36, 0.008], [0.037, 0.066, 0.047], None))
        parts += limb([[s * 0.05, -0.39, 0.012], [s * 0.052, -0.45, 0.006], [s * 0.05, -0.5, 0.018]], [0.029, 0.019, 0.017])
        parts.append(ball([s * 0.05, -0.512, 0.032], [0.02, 0.017, 0.032], None))

    def white(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        belly = both(0.037 - x, z - 0.012, y + 0.4, 0.09 - z)
        return either(belly, -0.478 - y, both(z - 0.112, y))

    def stripe(p):
        x, y, z = np.abs(p[:, 0]), p[:, 1], p[:, 2]
        side = both(lines(y + z * 0.25, 0.044, 0.0062), y + 0.42, 0.05 - y, 0.035 - z)
        return either(side, both(0.0075 - x, -0.02 - z, y + 0.4))

    trunk = body(m, "hangBody", parts, white, stripe)
    pose(m, "hang", trunk, [0, 0.082, 0.004], (6, 0, 0), [[0, -0.375, -0.06], [0.004, -0.42, -0.078], [0.01, -0.5, -0.08], [0.012, -0.57, -0.072], [0.006, -0.62, -0.05]])


def cat(m):
    sleeping(m), sitting(m), hanging(m)


PLACES = {"cat": cat}
