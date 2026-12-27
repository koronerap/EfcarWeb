"""The models of the town by the sea. build_coast.py places them.

Every model stands on the ground at the origin and looks to +z, towards the road.
Parts that touch are pushed into each other by at least a centimetre, so no two
faces ever share a plane."""
import bpy
import bmesh
import numpy as np
from shapes import ball, coords, fuse, lighten, remove, shade, smoothstep, to_blender, to_game

TAU = np.pi * 2
CORE = 96  # Tells the game which part of a crown lies behind the leaves.


class Model:
    """Collects simple parts and turns them into one mesh."""

    def __init__(self):
        self.points, self.faces, self.slots, self.soft, self.windows = [], [], [], [], []
        self.normals = {}  # Of the corners of single leaves, which are open.
        self.count = 0
        self.window = 0

    def add(self, points, faces, material, soft=False, window=0):
        self.points.append(np.asarray(points, float))
        for face in faces:
            self.faces.append([int(i) + self.count for i in face])
            self.slots.append(material)
            self.soft.append(soft)
            self.windows.append(window)
        self.count += len(points)

    def box(self, center, size, material, turn=0.0, lean=0.0, window=False):
        p = np.array([[x, y, z] for x in (-0.5, 0.5) for y in (-0.5, 0.5) for z in (-0.5, 0.5)]) * size
        c, s = np.cos(lean), np.sin(lean)
        p = np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * s, p[:, 1] * s + p[:, 2] * c], 1)
        c, s = np.cos(turn), np.sin(turn)
        p = np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], -p[:, 0] * s + p[:, 2] * c], 1) + center
        if window:
            self.window += 1
        self.add(p, [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)], material, False, self.window if window else 0)

    def rows(self, rows, material, soft=False):
        n = len(rows[0])
        faces = [(i * n + j, i * n + (j + 1) % n, (i + 1) * n + (j + 1) % n, (i + 1) * n + j) for i in range(len(rows) - 1) for j in range(n)]
        faces += [tuple(range(n)), tuple(range((len(rows) - 1) * n, len(rows) * n))]
        self.add(np.concatenate(rows), faces, material, soft)

    def round(self, rings, material, at=(0, 0, 0), sides=12, soft=True):
        """Rings of [y, radius] or [y, half width, half depth]."""
        a = np.arange(sides) / sides * TAU
        self.rows([np.stack([np.cos(a) * r[1], np.full(sides, r[0]), np.sin(a) * r[-1]], 1) + at for r in rings], material, soft)

    def rod(self, path, radius, material, sides=6, soft=True, flat=1.0):
        path = np.asarray(path, float)
        radii = np.broadcast_to(radius, len(path))
        a = np.arange(sides)[:, None] / sides * TAU
        rows = []
        for point, tangent, r in zip(path, np.gradient(path, axis=0), radii):
            tangent = tangent / np.linalg.norm(tangent)
            helper = np.array([0, 0, 1.0]) if abs(tangent[2]) < 0.9 else np.array([1.0, 0, 0])
            across = np.cross(tangent, helper)
            across /= np.linalg.norm(across)
            rows.append(point + r * (np.cos(a) * across + np.sin(a) * np.cross(across, tangent) * flat))
        self.rows(rows, material, soft)

    def extrude(self, profile, x0, x1, material):
        """A [z, y] outline drawn out along x."""
        self.rows([np.array([[x, y, z] for z, y in profile]) for x in (x0, x1)], material)

    def ball(self, center, size, material, sides=10, rings=6):
        size = np.broadcast_to(np.asarray(size, float), 3)
        v = np.linspace(-np.pi / 2, np.pi / 2, rings + 1)
        self.round([[np.sin(t) * size[1], max(0.02, np.cos(t)) * size[0], max(0.02, np.cos(t)) * size[2]] for t in v], material, center, sides)

    def item(self, item, material, soft=False, window=0):
        """Takes over a mesh made with shapes.py."""
        self.add(coords(item), [polygon.vertices[:] for polygon in item.data.polygons], material, soft, window)
        remove(item)

    def model(self, other, at=(0, 0, 0), turn=0.0, scale=1.0):
        c, s = np.cos(turn), np.sin(turn)
        p = np.concatenate(other.points) * scale
        offset = self.count
        self.points.append(np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], -p[:, 0] * s + p[:, 2] * c], 1) + at)
        self.faces += [[i + offset for i in face] for face in other.faces]
        for face, looks in other.normals.items():
            self.normals[face + len(self.slots)] = np.stack([looks[:, 0] * c + looks[:, 2] * s, looks[:, 1], -looks[:, 0] * s + looks[:, 2] * c], 1)
        self.slots += other.slots
        self.soft += other.soft
        self.windows += [w + self.window if w else 0 for w in other.windows]
        self.window += other.window
        self.count += len(p)

    def mesh(self, name, materials):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(to_blender(np.concatenate(self.points)).tolist(), [], self.faces)
        names = list(dict.fromkeys(self.slots))
        for slot in names:
            mesh.materials.append(materials[slot])
        mesh.polygons.foreach_set("material_index", [names.index(slot) for slot in self.slots])
        mesh.polygons.foreach_set("use_smooth", self.soft)
        # Tells the game which window is which, so that only some are lit.
        uv = mesh.uv_layers.new(name="UVMap")
        uv.data.foreach_set("uv", np.repeat(np.array([[w, 0.0] for w in self.windows]), [len(f) for f in self.faces], axis=0).ravel())
        build = bmesh.new()
        build.from_mesh(mesh)
        build.faces.ensure_lookup_table()
        bmesh.ops.recalc_face_normals(build, faces=[face for face in build.faces if face.index not in self.normals])
        for edge in build.edges:
            if len(edge.link_faces) == 2 and edge.calc_face_angle(0) > np.radians(42):
                edge.smooth = False
        build.to_mesh(mesh)
        build.free()
        if self.normals:
            looks = np.empty(len(mesh.loops) * 3)
            mesh.corner_normals.foreach_get("vector", looks)
            looks = looks.reshape(-1, 3)
            for face, own in self.normals.items():
                start = mesh.polygons[face].loop_start
                looks[start : start + len(own)] = to_blender(own)
            mesh.normals_split_custom_set(looks.tolist())
        return mesh


def leaves(model, blobs, material, triangles, voxel, count=0, size=0.3):
    """Balls melted into one crown with flat faces, like the bushes of the cafe. With a
    `count` the crown is soft and wears that many folded leaves, as long as `size`."""
    parts = [ball(center, size_, None, 10, 7) for center, size_ in blobs]
    core = shade(lighten(fuse(parts, voxel, None, 1), triangles), 180 if count else 1)
    if not count:
        return model.item(core, material)
    core.data.calc_loop_triangles()
    p = coords(core)
    n = to_game(np.array([vertex.normal[:] for vertex in core.data.vertices]))
    corners = np.array([triangle.vertices[:] for triangle in core.data.loop_triangles])
    model.item(core, material, True, CORE)
    a, b, c = (p[corners[:, k]] for k in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1)
    rng = np.random.default_rng(count)
    # Spread evenly: every leaf takes the free spot that is farthest from the others.
    picks = rng.choice(len(area), count * 6, p=area / area.sum())
    share = rng.dirichlet([1, 1, 1], len(picks))
    spots = np.einsum("nk,nkj->nj", share, p[corners[picks]])
    looks = np.einsum("nk,nkj->nj", share, n[corners[picks]])
    looks /= np.linalg.norm(looks, axis=1)[:, None]
    chosen, away = [0], np.linalg.norm(spots - spots[0], axis=1)
    while len(chosen) < count:
        chosen.append(int(away.argmax()))
        away = np.minimum(away, np.linalg.norm(spots - spots[chosen[-1]], axis=1))
    for number, k in enumerate(rng.permutation(chosen)):
        spot, up = spots[k], looks[k]
        way = rng.normal(size=3) + [0, -0.7, 0]
        way -= up * (way @ up)
        way /= np.linalg.norm(way)
        side = np.cross(way, up)
        long = size * rng.uniform(0.75, 1.25)
        wide = long * rng.uniform(0.26, 0.33)
        lift = rng.uniform(0.12, 0.5)
        middle = spot + up * (0.02 + long * lift * 0.45)
        leaf = np.array([spot - way * long * 0.4 - up * 0.02, middle + side * wide + up * long * 0.08, spot + way * long * 0.6 + up * long * lift, middle - side * wide + up * long * 0.08])
        for face in ((0, 1, 2), (0, 2, 3)):
            flat = np.cross(leaf[face[1]] - leaf[face[0]], leaf[face[2]] - leaf[face[0]])
            if flat @ up < 0:
                face = face[::-1]
                flat = -flat
            own = up * 0.7 + flat / np.linalg.norm(flat) * 0.3
            model.normals[len(model.slots)] = np.tile(own / np.linalg.norm(own), (3, 1))
            model.add(leaf[list(face)], [(0, 1, 2)], material, True, number % (CORE - 1) + 1)


# Buildings ------------------------------------------------------------------

def window(b, x, y, z, width, height, side="front", shutters=False, box=False):
    """A framed window. `z` is the wall it sits in, `side` where that wall looks."""
    part = Model()
    part.window = 0
    part.box([0, 0, 0.02], [width + 0.22, height + 0.22, 0.1], "trim")
    part.box([0, 0, 0.055], [width, height, 0.06], "window", window=True)
    part.box([0, 0, 0.07], [0.07, height - 0.04, 0.08], "trim")
    if height > 1.2:
        part.box([0, height * 0.22, 0.055], [width - 0.04, 0.06, 0.08], "trim")
    part.box([0, -height / 2 - 0.14, 0.1], [width + 0.36, 0.08, 0.28], "trim")
    if shutters:
        for s in (1, -1):
            part.box([s * (width / 2 + 0.32), 0, 0.075], [0.42, height + 0.1, 0.07], "shutter")
            for k in range(5):
                part.box([s * (width / 2 + 0.32), (k - 2) * height * 0.19, 0.115], [0.32, 0.05, 0.03], "shutter")
    if box:
        part.box([0, -height / 2 - 0.02, 0.27], [width, 0.2, 0.22], "wood")
        for k in range(5):
            part.ball([(k - 2) * width * 0.2, -height / 2 + 0.14, 0.27], [0.14, 0.12, 0.12], "leafA" if k % 2 else "flower", 6, 4)
    turn = {"front": 0, "back": np.pi, "left": np.pi / 2, "right": -np.pi / 2}[side]
    c, s = np.cos(turn), np.sin(turn)
    b.model(part, [x * c + z * s, y, -x * s + z * c], turn)


def balcony(b, x, y, z, width, extra):
    depth = 1.15
    b.box([x, y, z + depth / 2 - 0.05], [width, 0.16, depth + 0.1], "trim")
    front = z + depth - 0.07
    for h, t in ((0.95, 0.07), (0.2, 0.05)):
        b.box([x, y + h, front], [width - 0.06, t, 0.05], "metal")
        for s in (1, -1):
            b.box([x + s * (width / 2 - 0.05), y + h, z + depth / 2], [0.05, t - 0.02, depth - 0.16], "metal")
    n = int(width / 0.24)
    for k in range(n + 1):
        b.box([x - width / 2 + 0.05 + k * (width - 0.1) / n, y + 0.5, front], [0.03, 0.86, 0.03], "metal")
    for s in (1, -1):
        for k in range(1, 4):
            b.box([x + s * (width / 2 - 0.05), y + 0.5, front - k * 0.28], [0.03, 0.86, 0.03], "metal")
    if extra == "plants":
        for k, r in ((-0.36, 0.2), (0.3, 0.26)):
            b.round([[y + 0.06, 0.13], [y + 0.36, 0.17]], "terracotta", (x + k * width, 0, z + 0.72), 8)
            b.ball([x + k * width, y + 0.36 + r * 0.8, z + 0.72], [r, r * 1.1, r], "leafA", 7, 5)
    elif extra == "laundry":
        b.box([x, y + 1.55, z + 0.86], [width - 0.1, 0.02, 0.02], "metal")
        for s in (1, -1):
            b.box([x + s * (width / 2 - 0.07), y + 1.25, z + 0.86], [0.03, 0.62, 0.03], "metal")
        for k, (w, h, color) in enumerate(((0.42, 0.62, "clothA"), (0.3, 0.45, "clothB"), (0.5, 0.7, "white"), (0.26, 0.4, "clothC"))):
            b.box([x + (k - 1.5) * width * 0.22, y + 1.58 - h / 2, z + 0.86], [w, h, 0.035], color)
    elif extra == "table":
        b.round([[y + 0.07, 0.16], [y + 0.1, 0.03], [y + 0.66, 0.03], [y + 0.67, 0.3], [y + 0.71, 0.3]], "white", (x + 0.3, 0, z + 0.62), 10)
        b.box([x - 0.35, y + 0.42, z + 0.62], [0.36, 0.05, 0.36], "clothB")
        b.box([x - 0.52, y + 0.68, z + 0.62], [0.05, 0.5, 0.36], "clothB")
        for p in ((-0.5, 0.48), (-0.2, 0.48), (-0.5, 0.76), (-0.2, 0.76)):
            b.box([x + p[0], y + 0.23, z + p[1]], [0.04, 0.36, 0.04], "metal")


def cooler(b, x, y, z):
    b.box([x, y, z + 0.17], [0.86, 0.58, 0.3], "white")
    b.box([x - 0.12, y, z + 0.325], [0.46, 0.46, 0.03], "dark")
    b.box([x, y - 0.32, z + 0.14], [0.7, 0.05, 0.34], "metal")


def roof_things(b, width, depth, top, rng):
    """Water tanks heated by the sun, dishes and aerials, as on every roof here."""
    for k in range(max(1, int(width / 6))):
        x, z = -width / 2 + 2.2 + k * 5.2, rng.uniform(-1.6, 0.4)
        for s in (0.55, -0.55):
            b.box([x + s, top + 0.5, z - 0.4], [0.06, 1.1, 0.06], "metal")
            b.box([x + s, top + 0.25, z + 1.1], [0.06, 0.6, 0.06], "metal")
        b.box([x, top + 0.72, z + 0.36], [1.7, 0.07, 1.75], "solar", lean=0.42)
        b.box([x, top + 0.765, z + 0.38], [1.56, 0.03, 1.6], "glassDark", lean=0.42)
        a = np.arange(12) / 12 * TAU
        b.rows([np.stack([np.full(12, x + dx), top + 1.32 + np.cos(a) * r, z - 0.42 + np.sin(a) * r], 1) for dx, r in ((-0.88, 0.2), (-0.82, 0.29), (0.82, 0.29), (0.88, 0.2))], "white", True)
    for _ in range(2):
        x, z = rng.uniform(-width / 2 + 0.7, width / 2 - 0.7), depth / 2 - 0.55
        b.rod([[x, top, z], [x, top + 1.25, z]], 0.03, "metal")
        a = np.arange(10) / 10 * TAU
        b.rows([np.stack([x + np.cos(a) * r, top + 1.3 + np.sin(a) * r, np.full(10, z + dz)], 1) for r, dz in ((0.08, 0.05), (0.42, 0.16), (0.42, 0.19), (0.08, 0.1))], "white", True)
    x = rng.uniform(-1, 1)
    b.rod([[x, top, -depth / 2 + 1], [x, top + 2.6, -depth / 2 + 1]], 0.025, "metal")
    for k in range(5):
        b.box([x, top + 2.5 - k * 0.14, -depth / 2 + 1.03], [0.9 - k * 0.1, 0.025, 0.025], "metal")


def shop_front(b, x, z, width, awning, rng, goods=None):
    """One shop bay on the ground floor, 3.3 metres high."""
    b.box([x, 1.62, z + 0.03], [width - 0.3, 2.86, 0.12], "dark")
    split = width * 0.32
    b.box([x - split / 2 - 0.08, 1.58, z + 0.075], [width - 0.6 - split, 2.3, 0.08], "shopWindow", window=True)
    b.box([x + width / 2 - split / 2 - 0.24, 1.32, z + 0.075], [split - 0.14, 2.2, 0.08], "shopWindow", window=True)
    b.box([x + width / 2 - split - 0.06, 1.32, z + 0.17], [0.05, 0.6, 0.06], "metal")
    b.box([x - split / 2 - 0.08, 0.34, z + 0.1], [width - 0.56 - split, 0.36, 0.12], "wood")
    if awning:
        n = int(width / 0.42)
        step = (width - 0.2) / n
        for k in range(n):
            x0 = x - (width - 0.2) / 2 + k * step
            b.extrude([(z + 0.02, 3.2), (z + 1.3, 2.78), (z + 1.33, 2.5), (z + 1.28, 2.5), (z + 1.25, 2.72), (z + 0.02, 3.12)], x0, x0 + step, awning if k % 2 else "awningB")
    if goods:
        for k in range(2):
            gx = x - width / 2 + 0.75 + k * 1.05
            b.box([gx, 0.42, z + 0.62], [0.92, 0.1, 0.72], "wood", lean=0.3)
            b.box([gx, 0.2, z + 0.42], [0.84, 0.42, 0.3], "woodDark")
            for i in range(4):
                for j in range(3):
                    b.ball([gx - 0.31 + i * 0.205, 0.53 - j * 0.06, z + 0.44 + j * 0.2], 0.1, goods[k % len(goods)], 6, 4)


def apartment(seed, floors, bays, shops=True, balconies=(0, 2)):
    rng = np.random.default_rng(seed)
    b = Model()
    bay, ground, tall, depth = 3.1, 3.5, 3.0, 10.0
    width = bays * bay + 0.6
    front = depth / 2
    height = ground + floors * tall
    b.box([0, height / 2 - 0.25, 0], [width, height + 0.5, depth], "plaster")
    b.box([0, 0.0, 0], [width + 0.1, 0.9, depth + 0.1], "stone")
    b.box([0, ground - 0.02, 0.02], [width + 0.22, 0.22, depth + 0.26], "trim")
    xs = [(i - (bays - 1) / 2) * bay for i in range(bays)]
    door = bays // 2
    for i, x in enumerate(xs):
        if i == door:
            b.box([x, 1.32, front + 0.03], [1.75, 2.65, 0.12], "trim")
            b.box([x, 1.22, front + 0.08], [1.4, 2.3, 0.08], "woodDark")
            for s in (1, -1):
                b.box([x + s * 0.34, 1.55, front + 0.13], [0.42, 1.2, 0.04], "window")
            b.box([x, 2.76, front + 0.5], [2.1, 0.12, 1.0], "trim")
            b.box([x, 0.1, front + 0.42], [2.0, 0.22, 0.8], "stone")
            b.box([x, 2.67, front + 0.62], [0.34, 0.07, 0.34], "bulb")
        elif shops:
            shop_front(b, x, front, bay - 0.1, ["awningA", "awningC", "awningD"][(seed + i) % 3], rng, [["fruitA", "fruitB"], None, ["fruitC", "fruitA"]][(seed + i) % 3])
        else:
            window(b, x, 1.95, front, 1.5, 1.4, box=(i + seed) % 2 == 0)
    extras = ["plants", "laundry", "table", None]
    for level in range(floors):
        y = ground + level * tall
        if level:
            b.box([0, y, 0], [width + 0.12, 0.14, depth + 0.12], "trim")
        for i, x in enumerate(xs):
            if i in balconies:
                window(b, x, y + 1.3, front, 1.7, 2.1)
                balcony(b, x, y + 0.13, front, bay - 0.35, extras[(level * 3 + i + seed) % 4])
            else:
                window(b, x, y + 1.62, front, 1.35, 1.5, shutters=seed % 2 == 0, box=(level + i) % 3 == 0)
                if (level * 5 + i * 3 + seed) % 4 == 0:
                    cooler(b, x + 1.12 if seed % 2 else x, y + (1.0 if seed % 2 else 0.42), front)
            window(b, x, y + 1.6, front, 1.2, 1.4, "back")
        for z in (-2.4, 2.4):
            window(b, z, y + 1.6, width / 2, 1.1, 1.4, "left")
            window(b, z, y + 1.6, width / 2, 1.1, 1.4, "right")
    for s in (1, -1):
        b.box([s * (width / 2 - 0.02), height + 0.3, 0], [0.3, 0.8, depth + 0.16], "plaster")
        b.box([s * (width / 2 - 0.02), height + 0.74, 0], [0.42, 0.12, depth + 0.3], "trim")
        b.box([0, height + 0.3, s * (front - 0.02)], [width - 0.28, 0.76, 0.3], "plaster")
        b.box([0, height + 0.735, s * (front - 0.02)], [width - 0.4, 0.12, 0.42], "trim")
        b.rod([[s * (width / 2 - 0.12), 0.5, front + 0.18], [s * (width / 2 - 0.12), height + 0.2, front + 0.18]], 0.055, "metal")
    b.box([width / 4, height + 1.0, -depth / 4], [2.6, 2.2, 2.6], "plaster")
    b.box([width / 4, height + 2.14, -depth / 4], [2.9, 0.14, 2.9], "trim")
    roof_things(b, width * 0.72, depth, height, rng)
    return b


def hip_roof(b, width, depth, y, rise, material="tile"):
    w, d, r = width / 2, depth / 2, max(0.2, (width - depth) / 2)
    p = [[-w, y, -d], [w, y, -d], [w, y, d], [-w, y, d], [-w, y + 0.16, -d], [w, y + 0.16, -d], [w, y + 0.16, d], [-w, y + 0.16, d], [-r, y + rise, 0], [r, y + rise, 0]]
    b.add(p, [(0, 1, 2, 3), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 9, 8), (5, 6, 9), (6, 7, 8, 9), (7, 4, 8)], material)
    # Rows of tiles as low steps on the long sides, and ridges.
    slope = np.array([0, rise - 0.16, d])
    for side in (1, -1):
        for k in range(1, 6):
            t = k / 6
            half = w + (r - w) * t
            b.box([0, y + 0.16 + slope[1] * t + 0.015, side * d * (1 - t)], [half * 2 - 0.1, 0.07, 0.1], "tileDark", lean=side * 0.45)
    b.rod([[-r, y + rise, 0], [r, y + rise, 0]], 0.1, "tileDark")
    for sx in (1, -1):
        for sz in (1, -1):
            b.rod([[sx * w, y + 0.17, sz * d], [sx * r, y + rise, 0]], 0.085, "tileDark", 5)


def house(seed):
    """An old wooden house whose upper floor leans out over the street."""
    b = Model()
    width, depth = 8.6 + seed % 2, 7.6
    f = depth / 2
    b.box([0, 1.1, 0], [width, 4.4, depth], "plaster")
    b.box([0, -1.2, 0], [width + 0.16, 3.4, depth + 0.16], "stone")
    b.box([0, 4.7, 0], [width + 0.3, 2.9, depth + 0.3], "plaster")
    b.box([0, 3.28, 0], [width + 0.5, 0.2, depth + 0.5], "trim")
    # The bay stands on wooden brackets.
    b.box([0, 4.75, f + 0.45], [3.3, 2.78, 1.3], "plaster")
    b.box([0, 3.36, f + 0.47], [3.5, 0.2, 1.42], "trim")
    b.box([0, 6.08, f + 0.47], [3.5, 0.18, 1.42], "trim")
    for s in (1, -1):
        b.extrude([(f - 0.02, 3.3), (f + 0.95, 3.3), (f + 0.2, 2.5), (f - 0.02, 2.35)], s * 1.3 - 0.09, s * 1.3 + 0.09, "woodDark")
        window(b, s * 0.78, 4.8, f + 1.1, 0.95, 1.6)
        window(b, s * (width / 2 - 1.35), 4.8, f + 0.15, 1.0, 1.5, shutters=True)
        window(b, s * (width / 2 - 1.5), 1.9, f, 1.1, 1.4, shutters=True, box=True)
        for z in (-1.7, 1.5):
            for side in ("left", "right"):
                if s > 0:
                    window(b, z, 4.8, width / 2 + 0.15, 1.0, 1.5, side)
                    window(b, z, 1.9, width / 2, 1.0, 1.3, side)
        window(b, s * 2.2, 4.8, f + 0.15, 1.1, 1.4, "back")
        window(b, s * 2.2, 1.9, f, 1.1, 1.3, "back")
    b.box([0, 1.5, f + 0.03], [1.5, 2.5, 0.14], "trim")
    b.box([0, 1.42, f + 0.09], [1.14, 2.2, 0.08], "shutter")
    b.box([0, 2.05, f + 0.14], [0.7, 0.5, 0.04], "window")
    for k in range(3):
        b.box([0, 0.38 - k * 0.17, f + 0.35 + k * 0.32], [1.9 + k * 0.16, 0.2, 0.7], "stone")
    b.box([0.95, 2.35, f + 0.14], [0.16, 0.26, 0.16], "bulb")
    hip_roof(b, width + 1.5, depth + 1.7, 6.12, 2.5)
    b.box([width / 4, 7.8, -1.3], [0.7, 2.4, 0.7], "brick")
    b.box([width / 4, 9.0, -1.3], [0.86, 0.14, 0.86], "trim")
    return b


def market():
    b = Model()
    b.box([0, 2.0, 0], [11, 4.8, 8], "plaster")
    b.box([0, 0.05, 0], [11.12, 0.8, 8.12], "stone")
    for i, x in enumerate((-3.6, 0, 3.6)):
        shop_front(b, x, 4.0, 3.55, "awningA", None, [["fruitA", "fruitB"], None, ["fruitC", "fruitB"]][i])
    b.box([0, 4.45, 0], [11.4, 0.2, 8.4], "trim")
    b.box([0, 3.78, 4.12], [8.4, 0.92, 0.3], "dark")
    for x, kind, color in ((-2.6, "apple", "fruitA"), (0, "cup", "bulb"), (2.6, "apple", "fruitC")):
        sign(b, kind, x, 3.76, 4.27, 0.66, color)
    for x in (-4.6, 4.6):
        window(b, 0, 2.2, 5.5, 1.4, 1.2, "left" if x > 0 else "right")
    roof_things(b, 7, 8, 4.5, np.random.default_rng(3))
    # Ice cream box.
    b.box([4.75, 0.5, 5.2], [1.0, 0.9, 0.62], "white")
    b.box([4.75, 0.97, 5.2], [1.04, 0.06, 0.66], "clothA")
    b.box([4.75, 0.52, 5.52], [0.8, 0.4, 0.03], "clothC")
    return b


def fish(b, at, size, material, eye="white"):
    x, y, z = at
    outline = [(-1.0, 0.0), (-0.7, 0.28), (-0.2, 0.4), (0.3, 0.3), (0.66, 0.08), (1.0, 0.36), (0.92, 0.0), (1.0, -0.36), (0.66, -0.08), (0.3, -0.3), (-0.2, -0.4), (-0.7, -0.28)]
    b.rows([np.array([[x + u * size, y + v * size, z + dz] for u, v in outline]) for dz in (-0.07, 0.07)], material)
    b.box([x - 0.62 * size, y + 0.08 * size, z + 0.08], [0.12 * size, 0.12 * size, 0.04], eye)


def restaurant():
    """The fish restaurant: a glass pavilion on a wooden terrace."""
    b = Model()
    b.box([0, 0.02, 0], [17, 0.5, 11.4], "woodDark")
    for k in range(28):
        b.box([0, 0.275, -5.55 + k * 0.411], [16.96, 0.05, 0.37], "wood")
    b.box([0, 2.1, -1.2], [11.6, 3.7, 6.4], "plaster")
    for x in np.arange(-4.6, 4.7, 2.3):
        for side, z in (("front", 2.0), ("back", 4.4)):
            window(b, x, 1.9, z, 1.9, 2.3, side)
    for side in ("left", "right"):
        for z in (-0.4, 1.9):
            window(b, z if side == "left" else -z, 1.9, 5.8, 1.8, 2.3, side)
    b.box([0, 4.02, -1.2], [12.8, 0.24, 7.6], "trim")
    hip_roof(b, 12.4, 7.2, 4.1, 1.7, "awningC")
    fish(b, (0, 6.75, 0.9), 1.5, "neonB")
    for s in (0.5, -0.5):
        b.rod([[s, 4.9, 0.9], [s, 6.4, 0.9]], 0.04, "metal")
    for x in (-8.2, -4.1, 0.0, 4.1, 8.2):
        b.box([x, 1.72, 5.45], [0.14, 2.9, 0.14], "woodDark")
    t = np.linspace(-8.2, 8.2, 41)
    y = 3.1 - 0.35 * np.abs(np.sin((t + 8.2) / 4.1 * np.pi))
    b.rod(np.stack([t, y, np.full(41, 5.45)], 1), 0.012, "dark", 4)
    for k in range(1, 40, 2):
        b.ball([t[k], y[k] - 0.09, 5.45], [0.06, 0.08, 0.06], "bulb", 6, 4)
    for x in (-6.9, 6.9):
        b.model(tea_set(False), (x, 0.3, 3.6), 0.4)
        b.model(tea_set(False), (x, 0.3, 0.2), 1.1)
        b.model(tea_set(False), (x, 0.3, -3.4), 0.1)
    b.model(tea_set(False), (-3.2, 0.3, 3.75), 0.2)
    b.model(tea_set(False), (3.2, 0.3, 3.75), 0.8)
    return b


# Signs show what a place is without words. Every outline is about two units wide.
def disc(r, x=0.0, y=0.0, n=14):
    a = np.arange(n) / n * TAU
    return [(x + np.cos(t) * r, y + np.sin(t) * r) for t in a]


SIGNS = {
    "car": [[(-1, -0.18), (-0.98, 0.1), (-0.62, 0.18), (-0.3, 0.46), (0.28, 0.46), (0.58, 0.16), (0.98, 0.06), (1, -0.18)], disc(0.19, -0.55, -0.22), disc(0.19, 0.55, -0.22)],
    "wrench": [[(-0.62, 0.1), (-0.72, 0.3), (-0.98, 0.3), (-0.84, 0.08), (-0.84, -0.08), (-0.98, -0.3), (-0.72, -0.3), (-0.62, -0.1), (0.62, -0.1), (0.72, -0.3), (0.98, -0.3), (0.84, -0.08), (0.84, 0.08), (0.98, 0.3), (0.72, 0.3), (0.62, 0.1)]],
    "apple": [[(-0.08, 0.3), (-0.36, 0.36), (-0.5, 0.1), (-0.42, -0.28), (-0.18, -0.48), (0, -0.42), (0.18, -0.48), (0.42, -0.28), (0.5, 0.1), (0.36, 0.36), (0.08, 0.3), (0, 0.24)], [(0.02, 0.38), (0.1, 0.56), (0.34, 0.6), (0.22, 0.44)]],
    "cup": [[(-0.42, 0.34), (-0.36, -0.2), (-0.2, -0.34), (0.16, -0.34), (0.32, -0.2), (0.38, 0.34)], [(0.42, 0.24), (0.66, 0.2), (0.62, -0.08), (0.38, -0.14), (0.4, -0.04), (0.52, 0.0), (0.54, 0.12), (0.41, 0.14)], [(-0.6, -0.4), (0.56, -0.4), (0.46, -0.48), (-0.5, -0.48)]],
    "cone": [[(-0.24, 0.0), (0, -0.52), (0.24, 0.0)], disc(0.27, 0, 0.29)],
    "anchor": [[(-0.05, 0.3), (-0.05, -0.36), (-0.3, -0.24), (-0.38, -0.02), (-0.5, -0.22), (-0.3, -0.44), (0, -0.54), (0.3, -0.44), (0.5, -0.22), (0.38, -0.02), (0.3, -0.24), (0.05, -0.36), (0.05, 0.3)], disc(0.13, 0, 0.44)],
    "cross": [[(-0.16, 0.5), (-0.16, 0.16), (-0.5, 0.16), (-0.5, -0.16), (-0.16, -0.16), (-0.16, -0.5), (0.16, -0.5), (0.16, -0.16), (0.5, -0.16), (0.5, 0.16), (0.16, 0.16), (0.16, 0.5)]],
    "letterH": [[(-0.4, 0.5), (-0.4, -0.5), (-0.2, -0.5), (-0.2, -0.1), (0.2, -0.1), (0.2, -0.5), (0.4, -0.5), (0.4, 0.5), (0.2, 0.5), (0.2, 0.1), (-0.2, 0.1), (-0.2, 0.5)]],
}


def sign(b, kind, x, y, z, size, material):
    """`z` is the board behind it."""
    for outline in SIGNS[kind]:
        b.rows([np.array([[x + u * size, y + v * size, z + dz] for u, v in outline]) for dz in (-0.03, 0.05)], material)


def cross_sign():
    """For the canopy of the hospital."""
    b = Model()
    sign(b, "cross", 0, 0, 0, 0.56, "bulb")
    for s in (1, -1):
        b.box([s * 1.25, 0, 0], [1.3, 0.1, 0.06], "bulb")
    return b


def hospital_sign():
    b = Model()
    b.box([0, 0.12, 0], [1.6, 0.4, 0.7], "concrete")
    b.box([0, 2.0, 0], [1.3, 3.6, 0.3], "clinic")
    sign(b, "letterH", 0, 2.95, 0.15, 0.95, "bulb")
    sign(b, "cross", 0, 1.75, 0.15, 0.55, "bulb")
    return b


def tea_set(parasol=True):
    """A small table with stools and glasses of tea."""
    b = Model()
    b.round([[0, 0.24], [0.04, 0.22], [0.06, 0.035], [0.6, 0.035], [0.62, 0.42], [0.67, 0.42]], "wood", sides=14)
    for k in range(4):
        a = k * np.pi / 2 + 0.4
        x, z = np.cos(a) * 0.82, np.sin(a) * 0.82
        b.round([[0.36, 0.17], [0.4, 0.2], [0.44, 0.2]], "clothA", (x, 0, z), 10)
        for q in range(3):
            c = q * TAU / 3
            b.rod([[x + np.cos(c) * 0.17, 0, z + np.sin(c) * 0.17], [x + np.cos(c) * 0.1, 0.38, z + np.sin(c) * 0.1]], 0.018, "woodDark", 5)
        if k % 2:
            gx, gz = np.cos(a) * 0.25, np.sin(a) * 0.25
            b.round([[0.672, 0.055], [0.685, 0.06]], "white", (gx, 0, gz), 10)
            b.round([[0.687, 0.024], [0.72, 0.02], [0.76, 0.028]], "tea", (gx, 0, gz), 8)
    if parasol:
        b.rod([[0, 0.65, 0], [0, 2.5, 0]], 0.025, "metal")
        for k in range(8):
            a, c = k * TAU / 8, (k + 1) * TAU / 8
            rim = [[np.cos(q) * 1.5, 2.02, np.sin(q) * 1.5] for q in (a, c)]
            low = [[np.cos(q) * 1.47, 1.86, np.sin(q) * 1.47] for q in (a, c)]
            b.add([[0, 2.5, 0], *rim, *low, [0, 2.45, 0]], [(0, 1, 2), (1, 3, 4, 2), (5, 4, 3), (0, 5, 3, 1), (0, 2, 4, 5)], "awningA" if k % 2 else "awningB")
    return b


def kiosk():
    b = Model()
    b.box([0, 0.55, 0], [3.4, 1.3, 2.4], "shutter")
    b.box([0, 1.24, 0.12], [3.7, 0.1, 2.8], "wood")
    b.box([0, 1.95, -1.05], [3.4, 1.5, 0.3], "shutter")
    b.box([0, 1.9, -0.88], [3.0, 1.2, 0.05], "window")
    for sx in (1, -1):
        for sz in (1, -1):
            b.box([sx * 1.62, 1.95, sz * 1.1], [0.14, 1.5, 0.14], "trim")
    for y in (1.6, 2.0):
        b.box([0, y, -0.72], [2.9, 0.04, 0.3], "wood")
        for k in range(13):
            b.round([[y + 0.02, 0.05], [y + 0.16, 0.05], [y + 0.22, 0.02], [y + 0.27, 0.02]], ["bottleA", "clothA", "bottleB", "fruitB"][k % 4], (-1.3 + k * 0.215, 0, -0.72), 7)
    b.box([0, 2.78, 0.1], [4.1, 0.22, 3.2], "trim")
    b.box([0, 3.15, 0.9], [3.1, 0.7, 0.16], "dark")
    for x, kind, color in ((-0.95, "cone", "flower"), (0, "cup", "bulb"), (0.95, "cone", "awningB")):
        sign(b, kind, x, 3.17, 0.98, 0.5, color)
    n = 9
    for k in range(n):
        x0 = -2.0 + k * 4.0 / n
        b.extrude([(1.6, 2.72), (2.5, 2.4), (2.52, 2.18), (2.47, 2.18), (2.44, 2.33), (1.6, 2.64)], x0, x0 + 4.0 / n, "awningD" if k % 2 else "awningB")
    b.box([0, 2.65, 0.4], [1.6, 0.06, 0.4], "bulb")
    b.box([0.9, 1.45, 0.75], [0.7, 0.34, 0.5], "fruitB")
    return b


def gallery():
    """The car dealer: a bright hall behind tall glass. The game parks cars in it."""
    b = Model()
    w, d, h = 28.0, 13.0, 6.2
    f = d / 2
    b.box([0, 0.02, 0], [w + 0.1, 0.4, d + 0.1], "stone")
    b.box([0, 0.24, -0.1], [w - 0.6, 0.06, d - 0.6], "showFloor")
    b.box([0, h / 2, -f + 0.2], [w, h, 0.4], "plaster")
    b.box([0, 1.75, -f + 0.43], [w - 1, 2.9, 0.08], "showWall")
    for s in (1, -1):
        b.box([s * (w / 2 - 0.2), h / 2, -0.4], [0.4, h - 0.01, d - 0.9], "plaster")
    b.box([0, h + 0.3, 0.7], [w + 1.6, 0.9, d + 2.2], "metal")
    b.box([0, h + 0.79, 0.7], [w + 1.9, 0.1, d + 2.5], "white")
    for s in (1, -1):
        b.box([s * (w / 4 + 0.6), h + 0.3, f + 1.83], [w / 2 - 3.2, 0.12, 0.08], "neonB")
    sign(b, "car", 0, h + 0.28, f + 1.8, 1.15, "neonB")
    for x in np.linspace(-w / 2 + 0.3, w / 2 - 0.3, 9):
        b.box([x, h / 2 + 0.1, f - 0.12], [0.14, h - 0.3, 0.2], "metal")
    for y in (0.32, 3.1, 5.0):
        b.box([0, y, f - 0.12], [w - 0.5, 0.1, 0.16], "metal")
    for x in (-10.4, -5.2, 5.2, 10.4):
        for z in (-3, 1.8):
            b.box([x, h - 0.18, z], [3.4, 0.08, 0.5], "panel")
    for x in (-8.8, 0.0, 8.8):
        b.round([[0.25, 2.85], [0.4, 2.8], [0.44, 2.7]], "showWall", (x, 0, -0.5), 32)
        b.round([[0.3, 2.9], [0.34, 2.9]], "neonB", (x, 0, -0.5), 32)
    b.box([11.6, 0.75, -4.4], [2.6, 1.0, 0.8], "wood")
    b.box([11.6, 1.28, -4.4], [2.8, 0.07, 1.0], "white")
    for s in (1, -1):
        b.model(planter(), (s * 12.6, 0, f + 1.6))
    return b


def tyre(b, x, y, z, r=0.33, w=0.22):
    b.round([[y, r - 0.05], [y + 0.03, r], [y + w - 0.03, r], [y + w, r - 0.05]], "dark", (x, 0, z), 14)
    b.round([[y + 0.01, r * 0.55], [y + w + 0.012, r * 0.55]], "metal", (x, 0, z), 10)


def workshop():
    """Nazim Usta's garage. The middle door stands open."""
    b = Model()
    w, d, h = 23.0, 12.0, 5.4
    f = d / 2
    b.box([0, 0.0, 0], [w + 0.1, 0.42, d + 0.1], "concrete")
    b.box([0, h / 2, -f + 0.2], [w, h, 0.4], "brick")
    for s in (1, -1):
        b.box([s * (w / 2 - 0.2), h / 2, 0], [0.4, h - 0.01, d - 0.78], "brick")
    b.box([0, h - 0.65, f - 0.2], [w, 1.35, 0.4], "brick")
    for x in (-10.9, -3.9, 3.9, 10.9):
        b.box([x, 2.3, f - 0.19], [1.24 if abs(x) < 5 else 1.3, 4.1, 0.44], "brick")
    b.box([0, h + 0.1, 0], [w + 0.7, 0.24, d + 0.7], "metal")
    for k in range(4):
        x0 = -w / 2 + k * w / 4
        b.rows([np.array([[x0 + 0.05, h + 0.18, z], [x0 + w / 4 - 0.05, h + 0.18, z], [x0 + 0.6, h + 1.7, z]]) for z in (-f, f)], "tin")
        b.box([x0 + 0.42, h + 0.92, 0], [0.12, 1.0, d - 0.6], "window", window=True)
    # Two ribbed shutters, and one rolled up.
    for x in (-7.4, 7.4):
        b.box([x, 2.0, f - 0.28], [5.75, 3.7, 0.1], "shutter")
        for k in range(15):
            b.box([x, 0.34 + k * 0.235, f - 0.21], [5.7, 0.12, 0.07], "shutter")
        b.box([x, 0.5, f - 0.15], [0.5, 0.07, 0.08], "metal")
    b.rod([[-3.2, 3.95, f - 0.5], [3.2, 3.95, f - 0.5]], 0.28, "shutter", 12)
    # Inside: a lift, a tool cabinet, a bench and shelves with tyres.
    for s in (1, -1):
        b.box([s * 1.75, 1.7, 0.6], [0.28, 3.0, 0.34], "yellow")
        b.box([s * 1.75, 0.27, 0.6], [0.6, 0.12, 0.9], "yellow")
        for z in (-0.9, 0.9):
            b.box([s * 1.15, 0.62, 0.6 + z * 0.55], [1.1, 0.1, 0.12], "dark", turn=-s * np.sign(z) * 0.55)
    b.box([-4.4, 0.72, -4.9], [1.5, 1.1, 0.7], "red")
    for k in range(4):
        b.box([-4.4, 0.42 + k * 0.25, -4.53], [1.36, 0.19, 0.06], "red")
        b.box([-4.4, 0.46 + k * 0.25, -4.49], [0.6, 0.03, 0.05], "metal")
    b.box([0.4, 1.02, -5.1], [4.6, 0.1, 1.0], "wood")
    for x in (-1.7, 2.5):
        b.box([x, 0.6, -5.1], [0.12, 0.78, 0.9], "metal")
    b.box([0.4, 2.1, -5.55], [4.4, 1.3, 0.1], "cork")
    for k in range(8):
        b.box([-1.4 + k * 0.5, 2.15 + 0.12 * (k % 3), -5.48], [0.08, 0.5 + 0.12 * (k % 2), 0.05], "metal")
        b.box([-1.4 + k * 0.5, 2.44 + 0.12 * (k % 3), -5.47], [0.2, 0.09, 0.06], "red" if k % 2 else "metal")
    for x in (-3.0, 3.0):
        b.box([x, 3.9, 0], [2.4, 0.08, 0.35], "panel")
    for x, n in ((-4.0, 4), (4.1, 3)):
        for k in range(n):
            tyre(b, x + (k % 2) * 0.05, 0.0 + k * 0.235, f + 0.72)
    for x, color in ((10.4, "clothA"), (9.7, "clothC")):
        b.round([[0, 0.29], [0.03, 0.31], [0.3, 0.3], [0.33, 0.32], [0.6, 0.3], [0.63, 0.32], [0.9, 0.31], [0.92, 0.28]], color, (x, 0, f + 0.55), 14)
    b.box([0, 4.95, f + 0.1], [9.0, 1.25, 0.28], "dark")
    sign(b, "wrench", 0, 4.95, f + 0.24, 1.2, "neonA")
    for s in (1, -1):
        sign(b, "car", s * 2.9, 4.95, f + 0.24, 0.85, "bulb")
    b.box([0, 5.62, f + 0.1], [9.2, 0.09, 0.34], "neonA")
    b.box([0, 4.28, f + 0.1], [9.2, 0.09, 0.34], "neonA")
    for x in (-7.4, 7.4):
        b.rod([[x, 4.5, f - 0.05], [x, 4.85, f + 0.5], [x, 4.7, f + 0.95]], 0.035, "metal")
        b.round([[4.45, 0.3], [4.62, 0.12], [4.7, 0.05]], "dark", (x, 0, f + 0.95), 12)
        b.ball([x, 4.45, f + 0.95], [0.12, 0.1, 0.12], "bulb", 8, 5)
    return b


def depot(seed):
    """A harbour warehouse."""
    b = Model()
    w, d, h = 15.0, 10.0, 5.0
    f = d / 2
    b.box([0, h / 2 - 0.2, 0], [w, h + 0.4, d], "brick" if seed % 2 else "plaster")
    b.box([0, 0.05, 0], [w + 0.12, 0.9, d + 0.12], "concrete")
    b.rows([np.array([[-w / 2 - 0.5, h - 0.05, z], [w / 2 + 0.5, h - 0.05, z], [w / 2 + 0.5, h + 0.14, z], [0, h + 2.4, z], [-w / 2 - 0.5, h + 0.14, z]]) for z in (-f - 0.5, f + 0.5)], "tin")
    for z in np.arange(-f, f + 0.1, 1.25):
        for s in (1, -1):
            b.rod([[s * (w / 2 + 0.45), h + 0.17, z], [0, h + 2.42, z]], 0.06, "tin", 4, False)
    b.box([0, 2.15, f + 0.02], [5.2, 4.0, 0.14], "metal")
    for k in range(16):
        b.box([0, 0.38 + k * 0.235, f + 0.1], [4.9, 0.12, 0.08], "shutter")
    b.box([-5.4, 1.5, f + 0.03], [1.2, 2.4, 0.12], "shutter")
    b.box([0, 4.45, f + 0.45], [0.9, 0.12, 0.8], "metal")
    b.box([0, 4.36, f + 0.5], [0.6, 0.07, 0.34], "bulb")
    for x in (4.6, 6.2):
        window(b, x, 3.4, f, 1.1, 0.9)
    for z in (-2.5, 2.5):
        window(b, z, 3.4, w / 2, 1.4, 0.9, "left")
        window(b, z, 3.4, w / 2, 1.4, 0.9, "right")
    b.box([5.4, 1.9, f + 0.06], [1.3, 1.3, 0.12], "clothC")
    sign(b, "anchor", 5.4, 1.92, f + 0.12, 0.85, "white")
    b.model(crates(), (5.4, 0, f + 1.0), 0.15)
    return b


def clock_tower():
    b = Model()
    b.round([[-0.1, 2.6], [0.28, 2.6], [0.3, 2.2], [0.6, 2.2]], "stone", sides=8, soft=False)
    b.box([0, 3.2, 0], [2.3, 5.6, 2.3], "limestone")
    b.box([0, 0.95, 0], [2.7, 0.9, 2.7], "limestone")
    for y, s in ((6.0, 2.8), (9.1, 2.7)):
        b.box([0, y, 0], [s, 0.24, s], "trim")
    b.box([0, 7.5, 0], [2.0, 3.0, 2.0], "limestone")
    for turn in range(4):
        a = turn * np.pi / 2
        side = Model()
        side.box([0, 2.9, 1.14], [0.8, 2.2, 0.1], "woodDark")
        q = np.arange(9) / 8 * np.pi
        side.rows([np.array([[np.cos(t) * 0.52, 3.95 + np.sin(t) * 0.52, z] for t in q]) for z in (1.08, 1.2)], "trim")
        circle = np.arange(24) / 24 * TAU
        for r, z0, z1, color in ((0.78, 0.95, 1.08, "trim"), (0.68, 1.0, 1.11, "clock")):
            side.rows([np.stack([np.cos(circle) * r, 7.5 + np.sin(circle) * r, np.full(24, z)], 1) for z in (z0, z1)], color)
        side.box([0, 7.72, 1.13], [0.06, 0.46, 0.03], "dark")
        side.box([0.16, 7.5, 1.135], [0.34, 0.06, 0.045], "dark")
        for k in range(12):
            t = k / 12 * TAU
            side.box([np.cos(t) * 0.57, 7.5 + np.sin(t) * 0.57, 1.115], [0.05, 0.05, 0.03], "dark")
        b.model(side, (0, 0, 0), a)
        b.rod([[np.cos(a + 0.785) * 1.25, 9.2, np.sin(a + 0.785) * 1.25], [np.cos(a + 0.785) * 1.25, 10.6, np.sin(a + 0.785) * 1.25]], 0.1, "limestone", 8)
    b.round([[10.5, 1.9], [10.7, 1.9], [11.2, 1.45], [11.9, 0.6], [12.5, 0.12], [13.3, 0.05]], "copper", sides=8, soft=False)
    b.ball([0, 13.35, 0], 0.13, "yellow", 8, 6)
    b.ball([0, 9.75, 0], [0.4, 0.5, 0.4], "bulb", 10, 6)
    return b


# Trees and plants -----------------------------------------------------------

def tree(seed, height=5.6, spread_=1.45):
    rng = np.random.default_rng(seed)
    b = Model()
    top = height - spread_ * 1.5
    b.rod([[0, -0.3, 0], [0.04, 0.6, 0.02], [0.02, top * 0.6, -0.05], [0, top + 0.6, 0]], [0.2, 0.15, 0.12, 0.09], "trunk", 7)
    for k in range(3):
        a = k * TAU / 3 + seed
        b.rod([[0, top * 0.75, 0], [np.cos(a) * spread_ * 0.35, top + 0.3, np.sin(a) * spread_ * 0.35]], [0.08, 0.05], "trunk", 5)
    blobs = [(np.array([0, height - spread_ * 0.95, 0]), np.array([1, 0.9, 1]) * spread_ * 0.72)]
    for k in range(9):
        a = k * 2.4
        blobs.append((np.array([np.cos(a) * spread_ * 0.5, height - spread_ * rng.uniform(0.65, 1.4), np.sin(a) * spread_ * 0.5]), spread_ * rng.uniform(0.38, 0.5)))
    leaves(b, blobs, "leafA" if seed % 2 else "leafB", 260, 0.13, int(300 * spread_), 0.2 + 0.075 * spread_)
    return b


def umbrella_pine(seed):
    rng = np.random.default_rng(seed)
    b = Model()
    b.rod([[0, -0.4, 0], [0.15, 2.0, 0.05], [0.35, 4.4, -0.1], [0.3, 6.6, 0]], [0.3, 0.23, 0.19, 0.13], "trunk", 8)
    blobs = [(np.array([0.3, 7.3, 0]), np.array([1.9, 0.75, 1.9]))]
    for k in range(9):
        a = k * TAU / 9
        r = rng.uniform(1.5, 2.2)
        end = np.array([0.3 + np.cos(a) * r, 7.0 + rng.uniform(-0.2, 0.25), np.sin(a) * r])
        blobs.append((end, np.array([1.15, 0.55, 1.15]) * rng.uniform(0.85, 1.15)))
        if k % 2 == 0:
            b.rod([[0.32, 5.6, 0], [0.3 + np.cos(a) * r * 0.55, 6.6, np.sin(a) * r * 0.55]], [0.1, 0.06], "trunk", 5)
    leaves(b, blobs, "leafC", 420, 0.2, 620, 0.42)
    return b


def cypress():
    b = Model()
    b.rod([[0, -0.3, 0], [0, 0.9, 0]], [0.16, 0.13], "trunk", 6)
    rng = np.random.default_rng(2)
    blobs = []
    for y, r in ((1.05, 0.56), (1.8, 0.74), (2.7, 0.76), (3.6, 0.7), (4.5, 0.58), (5.4, 0.43), (6.2, 0.29), (6.9, 0.16)):
        a = rng.uniform(0, TAU)
        blobs.append((np.array([np.cos(a) * r * 0.12, y, np.sin(a) * r * 0.12]), np.array([r, 0.75, r])))
    leaves(b, blobs, "leafC", 260, 0.13, 420, 0.32)
    return b


def palm(seed):
    rng = np.random.default_rng(seed)
    b = Model()
    height = 6.2 + seed % 3 * 0.7
    t = np.linspace(0, 1, 9)
    bend = 0.5 + 0.35 * (seed % 2)
    path = np.stack([bend * t**2, -0.3 + t * (height + 0.3), 0.15 * np.sin(t * 3)], 1)
    b.rod(path, 0.2 - 0.07 * t + 0.02 * (np.arange(9) % 2), "palmTrunk", 8, False)
    top = path[-1]
    b.ball(top + [0, 0.05, 0], [0.26, 0.24, 0.26], "palmTrunk", 8, 5)
    for k in range(11):
        a = k * TAU / 11 + rng.uniform(-0.12, 0.12)
        lift = 0.75 if k % 2 else 0.35
        reach = rng.uniform(1.9, 2.35)
        q = np.linspace(0, 1, 7)
        out = q * reach
        y = lift * np.sin(q * 2.0) * 1.1 - 1.25 * q**2.2 * (1.0 if k % 2 else 1.35)
        side = np.array([-np.sin(a), 0, np.cos(a)])
        line = top + np.stack([np.cos(a) * out, y + 0.1, np.sin(a) * out], 1)
        wide = 0.36 * np.sin(np.clip(q * 0.94 + 0.08, 0, 1) * np.pi) ** 0.6
        # Folded along the middle, with a thickness so it is seen from below too.
        rows = [np.array([p, p + side * w - [0, w * 0.55, 0], p - [0, 0.035, 0], p - side * w - [0, w * 0.55, 0]]) for p, w in zip(line, wide)]
        b.rows(rows, "leafB" if k % 3 else "leafA")
    return b


def bush(seed):
    rng = np.random.default_rng(seed)
    b = Model()
    leaves(b, [(np.array([rng.uniform(-0.45, 0.45), 0.28, rng.uniform(-0.3, 0.3)]), rng.uniform(0.3, 0.46)) for _ in range(6)], "leafA" if seed % 2 else "leafC", 120, 0.1, 190, 0.18)
    return b


def hedge():
    b = Model()
    leaves(b, [(np.array([x, 0.42, 0.04 * (-1) ** k]), np.array([0.34, 0.5, 0.32])) for k, x in enumerate(np.linspace(-1.15, 1.15, 7))], "leafC", 140, 0.11, 330, 0.17)
    return b


def flowers():
    b = Model()
    rng = np.random.default_rng(8)
    b.round([[-0.05, 1.12], [0.1, 1.05], [0.13, 0.9]], "soil", sides=12)
    for k in range(20):
        r, a = np.sqrt(rng.uniform(0, 0.8)), rng.uniform(0, TAU)
        x, z = np.cos(a) * r, np.sin(a) * r
        h = rng.uniform(0.26, 0.4)
        b.round([[0.09, 0.02], [0.17, 0.1], [h, 0.012]], "leafA", (x, 0, z), 4, False)
        b.round([[h - 0.02, 0.03], [h + 0.03, 0.085], [h + 0.05, 0.03]], ["flower", "fruitB", "white"][k % 3], (x, 0, z), 6)
    return b


def rocks(seed):
    rng = np.random.default_rng(seed)
    b = Model()
    for _ in range(5):
        item = ball([0, 0, 0], np.array([0.75, 0.55, 0.65]) * rng.uniform(0.7, 1.35), None, 7, 5)
        p = coords(item)
        p *= 1 + rng.uniform(-0.16, 0.16, (len(p), 1))
        a = rng.uniform(0, TAU)
        p = np.stack([p[:, 0] * np.cos(a) + p[:, 2] * np.sin(a), p[:, 1], -p[:, 0] * np.sin(a) + p[:, 2] * np.cos(a)], 1) + [rng.uniform(-1.3, 1.3), rng.uniform(-0.2, 0.25), rng.uniform(-0.8, 0.8)]
        faces = [polygon.vertices[:] for polygon in item.data.polygons]
        remove(item)
        b.add(p, faces, "rockA" if rng.random() < 0.6 else "rockB")
    return b


# Street furniture -------------------------------------------------------------

def lamp():
    b = Model()
    b.round([[-0.1, 0.2], [0.12, 0.2], [0.16, 0.14], [0.5, 0.11], [0.55, 0.08]], "metal", sides=8)
    b.rod([[0, 0.5, 0], [0, 6.1, 0], [0, 6.6, 0.12], [0, 6.86, 0.5], [0, 6.92, 1.2], [0, 6.92, 1.5]], [0.075, 0.055, 0.05, 0.045, 0.04, 0.04], "metal", 8)
    b.rod([[0, 5.6, 0], [0, 6.1, 0.35], [0, 6.86, 0.72]], 0.022, "metal", 5)
    b.box([0, 6.9, 1.78], [0.34, 0.12, 0.72], "metal")
    b.box([0, 6.83, 1.8], [0.26, 0.05, 0.56], "lampGlass")
    return b


def small_lamp():
    """An old-fashioned lantern for the promenade."""
    b = Model()
    b.round([[-0.1, 0.17], [0.14, 0.17], [0.2, 0.1], [0.4, 0.07]], "dark", sides=8)
    b.rod([[0, 0.35, 0], [0, 3.1, 0]], [0.05, 0.035], "dark", 8)
    b.rod([[-0.45, 2.95, 0], [0, 3.05, 0], [0.45, 2.95, 0]], 0.025, "dark", 6)
    for s in (1, -1):
        b.round([[2.98, 0.05], [3.02, 0.13], [3.05, 0.13]], "dark", (s * 0.45, 0, 0), 8)
        b.ball([s * 0.45, 3.2, 0], 0.16, "lampGlass", 10, 7)
        b.round([[3.33, 0.12], [3.4, 0.03]], "dark", (s * 0.45, 0, 0), 8)
    return b


def bench():
    b = Model()
    for s in (1, -1):
        b.rod([[s * 0.72, 0, 0.24], [s * 0.72, 0.4, 0.2], [s * 0.72, 0.43, -0.2], [s * 0.72, 0.9, -0.36]], 0.035, "dark", 6)
        b.rod([[s * 0.72, 0, -0.34], [s * 0.72, 0.42, -0.16]], 0.035, "dark", 6)
        b.rod([[s * 0.72, 0.42, 0.18], [s * 0.72, 0.64, 0.2], [s * 0.72, 0.65, -0.24]], 0.025, "dark", 6)
    for k in range(4):
        b.box([0, 0.47, 0.18 - k * 0.12], [1.7, 0.04, 0.09], "wood")
    for k in range(3):
        b.box([0, 0.6 + k * 0.13, -0.225 - k * 0.045], [1.7, 0.09, 0.035], "wood", lean=-0.33)
    return b


def bin_():
    b = Model()
    b.round([[0, 0.2], [0.05, 0.23], [0.72, 0.25], [0.76, 0.27], [0.8, 0.27]], "shutter", sides=12)
    b.round([[0.79, 0.24], [0.86, 0.22], [0.92, 0.08]], "dark", sides=12)
    return b


def bollard():
    b = Model()
    b.round([[-0.05, 0.12], [0.06, 0.12], [0.09, 0.08], [0.72, 0.07], [0.76, 0.095], [0.82, 0.09], [0.88, 0.03]], "dark", sides=10)
    b.round([[0.58, 0.086], [0.66, 0.086]], "white", sides=10)
    return b


def planter():
    b = Model()
    b.box([0, 0.24, 0], [1.7, 0.56, 0.7], "concrete")
    b.box([0, 0.5, 0], [1.82, 0.12, 0.82], "limestone")
    leaves(b, [(np.array([x, 0.74, 0.06 * (-1) ** k]), np.array([0.34, 0.3, 0.27])) for k, x in enumerate((-0.6, -0.2, 0.2, 0.6))], "leafA", 110, 0.1, 170, 0.15)
    for k in range(7):
        b.ball([-0.62 + k * 0.2, 0.96 + 0.05 * (k % 2), 0.12 * (-1) ** k], 0.075, "flower" if k % 2 else "fruitB", 6, 4)
    return b


def bus_stop():
    b = Model()
    for s in (1, -1):
        b.box([s * 1.75, 1.25, -0.6], [0.09, 2.5, 0.09], "metal")
        b.box([s * 1.75, 1.25, 0.55], [0.09, 2.5, 0.09], "metal")
        b.box([s * 1.75, 1.25, -0.02], [0.04, 1.8, 1.0], "glassBlue")
    b.box([0, 1.3, -0.6], [3.36, 1.8, 0.04], "glassBlue")
    b.extrude([(-0.85, 2.48), (0.95, 2.62), (0.95, 2.72), (-0.85, 2.58)], -2.0, 2.0, "metal")
    b.box([0, 2.47, 0.1], [2.4, 0.05, 0.18], "panel")
    b.box([-0.5, 0.48, -0.32], [2.2, 0.06, 0.36], "wood")
    for x in (-1.4, 0.4):
        b.box([x, 0.22, -0.32], [0.08, 0.48, 0.26], "metal")
    b.rod([[2.35, -0.05, 0.4], [2.35, 2.9, 0.4]], 0.04, "metal")
    b.box([2.35, 2.6, 0.43], [0.62, 0.62, 0.07], "clothA")
    # A little bus on the sign.
    b.box([2.35, 2.64, 0.475], [0.42, 0.24, 0.03], "white")
    b.box([2.35, 2.68, 0.495], [0.34, 0.09, 0.02], "clothA")
    for s in (0.12, -0.12):
        b.box([2.35 + s, 2.5, 0.475], [0.08, 0.06, 0.03], "white")
    return b


def billboard():
    b = Model()
    for x in (-1.6, 1.6):
        b.box([x, 1.7, 0], [0.16, 3.6, 0.16], "metal")
    b.box([0, 3.9, 0.1], [6.4, 3.0, 0.22], "dark")
    b.box([0, 3.9, 0.215], [6.1, 2.7, 0.06], "boardA")
    # Drawn with shapes instead of words: a road into a sunset by the sea.
    circle = np.arange(28) / 28 * TAU
    b.rows([np.stack([np.cos(circle) * 0.95 + 0.9, np.maximum(3.72, 3.95 + np.sin(circle) * 0.95), np.full(28, z)], 1) for z in (0.23, 0.265)], "boardB")
    b.box([0, 3.14, 0.245], [6.08, 1.16, 0.05], "boardC")
    for k in range(4):
        b.box([0.9 + 0.12 * (-1) ** k, 3.6 - k * 0.2, 0.275], [1.5 - k * 0.28, 0.06, 0.03], "boardB")
    b.rows([np.array([[-2.5, 2.57, z], [-0.7, 2.57, z], [-1.55, 3.7, z], [-1.75, 3.7, z]]) for z in (0.26, 0.29)], "dark")
    for k, (w, y) in enumerate(((0.12, 2.75), (0.09, 3.05), (0.06, 3.32))):
        b.box([-1.6 - k * 0.02, y, 0.295], [w, 0.17, 0.02], "white")
    for x in (-2, 0, 2):
        b.rod([[x, 5.38, 0.1], [x, 5.62, 0.5], [x, 5.55, 0.8]], 0.025, "metal", 5)
        b.box([x, 5.5, 0.86], [0.5, 0.08, 0.16], "bulb")
    return b


def signal_head():
    """Three lamps in a box around the origin. The game says which of them are on."""
    b = Model()
    b.box([0, 0, 0.13], [0.34, 0.95, 0.26], "dark")
    for y, lamp in ((0.29, "lightStop"), (0, "lightReady"), (-0.29, "lightGo")):
        a = np.arange(12) / 12 * TAU
        b.rows([np.stack([np.cos(a) * 0.105, y + np.sin(a) * 0.105, np.full(12, z)], 1) for z in (0.24, 0.285)], lamp)
        b.extrude([(0.25, y + 0.115), (0.42, y + 0.1), (0.42, y + 0.125), (0.25, y + 0.14)], -0.12, 0.12, "dark")
    return b


def traffic_light():
    b = Model()
    b.round([[-0.05, 0.13], [0.25, 0.13], [0.3, 0.07]], "metal", sides=8)
    b.rod([[0, 0.25, 0], [0, 3.4, 0]], 0.055, "metal", 8)
    b.model(signal_head(), (0, 3.0, 0))
    return b


def power_box():
    b = Model()
    b.box([0, 0.55, 0], [0.9, 1.2, 0.42], "shutter")
    b.box([0, 1.18, 0], [1.0, 0.08, 0.52], "metal")
    b.box([0, 0.58, 0.215], [0.02, 0.95, 0.02], "dark")
    for s in (1, -1):
        for k in range(3):
            b.box([s * 0.22, 0.92 - k * 0.06, 0.215], [0.24, 0.02, 0.02], "dark")
    return b


# Harbour and beach -----------------------------------------------------------

def crates():
    b = Model()
    for x, y, z, turn, color in ((0, 0.3, 0, 0.1, "wood"), (0.95, 0.3, 0.1, -0.15, "wood"), (0.45, 0.9, 0.03, 0.3, "woodDark"), (-0.9, 0.22, 0.2, 0.5, "clothC")):
        size = 0.6 if color != "clothC" else 0.44
        crate = Model()
        crate.box([0, 0, 0], [size + 0.14, size - 0.06, size - 0.04], color)
        for s in (1, -1):
            for q in (-0.36, 0, 0.36):
                crate.box([0, q * size, s * (size / 2)], [size + 0.18, size * 0.24, 0.05], color)
            crate.box([s * (size / 2 + 0.03), 0, s * (size / 2 + 0.025)], [0.08, size - 0.1, 0.04], "woodDark")
        b.model(crate, (x, y, z), turn)
    return b


def container(seed):
    b = Model()
    color = ["clothA", "clothC", "yellow"][seed % 3]
    b.box([0, 1.3, 0], [2.36, 2.5, 5.96], color)
    for sx in (1, -1):
        for sz in (1, -1):
            b.box([sx * 1.16, 1.3, sz * 2.95], [0.16, 2.6, 0.16], color)
        for y in (0.1, 2.52):
            b.box([sx * 1.17, y, 0], [0.13, 0.18, 5.8], color)
        for k in range(18):
            b.box([sx * 1.185, 1.3, -2.68 + k * 0.315], [0.07, 2.2, 0.15], color)
    for x in (-0.85, -0.3, 0.3, 0.85):
        b.box([x, 1.3, 2.99], [0.05, 2.3, 0.06], "metal")
        b.box([x + 0.07, 1.1, 3.01], [0.2, 0.06, 0.05], "metal")
    return b


def hull(b, length, width, height, low, color, inside):
    rows, inner = [], []
    for t in np.linspace(0, 1, 11):
        z = (t - 0.5) * length
        w = width / 2 * np.clip(1.16 * np.clip(1 - (max(0, t - 0.42) / 0.58) ** 2, 0, 1) ** 0.8, 0.03, 1) * (0.78 + 0.22 * smoothstep(0, 0.3, t))
        top = height * (1 + 0.55 * np.clip(t - 0.5, 0, 1) ** 2 * 4 * 0.35 + 0.08 * (1 - t))
        rows.append(np.array([[w, top, z], [w * 0.86, top * 0.45, z], [w * 0.4, low, z], [-w * 0.4, low, z], [-w * 0.86, top * 0.45, z], [-w, top, z]]))
        inner.append(np.array([[w * 0.88, top - 0.02, z * 0.97], [w * 0.84, top - 0.14, z * 0.97], [-w * 0.84, top - 0.14, z * 0.97], [-w * 0.88, top - 0.02, z * 0.97]]))
    b.rows(rows, color)
    edge = np.array([row[0] for row in rows])
    for s in (1, -1):
        b.rod(edge * [s, 1, 1] + [0, 0.02, 0], 0.055, "white", 5, False)
    b.rows([row + [0, 0.05, 0] for row in inner], inside)
    return rows


def fishing_boat(seed):
    b = Model()
    hull(b, 7.6, 2.6, 0.95, -0.5, ["boatA", "boatB", "boatC"][seed % 3], "wood")
    b.box([0, 1.75, -1.2], [1.5, 1.75, 1.9], "white")
    b.box([0, 2.68, -1.15], [1.8, 0.12, 2.25], ["boatA", "boatB", "boatC"][seed % 3])
    for x in (-0.4, 0.4):
        b.box([x, 2.05, -0.23], [0.58, 0.6, 0.06], "window")
    for s in (1, -1):
        b.box([s * 0.76, 2.05, -1.1], [0.05, 0.55, 1.0], "window")
    b.rod([[0, 0.9, 0.9], [0, 4.3, 0.9]], [0.06, 0.035], "woodDark", 7)
    b.rod([[0, 1.9, 0.9], [0, 3.1, 2.6]], 0.035, "woodDark", 6)
    b.rod([[0, 4.2, 0.9], [0, 1.45, 3.65]], 0.012, "rope", 4)
    b.rod([[0, 4.2, 0.9], [0, 2.74, -2.1]], 0.012, "rope", 4)
    b.ball([0, 4.36, 0.9], 0.09, "bulb", 8, 5)
    rng = np.random.default_rng(seed)
    leaves(b, [(np.array([rng.uniform(-0.4, 0.4), 0.98, 1.9 + rng.uniform(-0.35, 0.35)]), np.array([0.36, 0.2, 0.36])) for _ in range(5)], "net", 160, 0.09)
    for k in range(4):
        b.ball([-0.4 + k * 0.27, 1.14, 1.75 + 0.1 * (k % 2)], 0.08, "fruitB", 6, 4)
        for s in (1, -1):
            if k < 3:
                b.rod([[s * 1.32, 0.5, -2.4 + k * 1.05], [s * 1.33, 0.14, -2.4 + k * 1.05]], 0.13, "dark", 7)
    return b


def row_boat():
    b = Model()
    hull(b, 3.8, 1.45, 0.5, -0.16, "boatC", "wood")
    for z in (-0.9, 0.2):
        b.box([0, 0.47, z], [1.16, 0.06, 0.3], "woodDark")
    for s in (1, -1):
        b.rod([[s * 0.35, 0.56, -1.0], [s * 0.42, 0.62, 1.15]], 0.025, "wood", 5)
        b.box([s * 0.43, 0.63, 1.35], [0.16, 0.03, 0.5], "wood")
    return b


def pier():
    """Four metres of wooden pier. Pieces follow each other along z."""
    b = Model()
    for k in range(14):
        b.box([0, 0.0, -1.86 + k * 0.286], [3.2, 0.08, 0.25], "wood" if k % 3 else "woodDark")
    for s in (1, -1):
        b.box([s * 1.35, -0.14, 0], [0.16, 0.22, 3.99], "woodDark")
        b.rod([[s * 1.68, -4, 1.3], [s * 1.68, 0.55, 1.3]], 0.13, "woodDark", 8)
        b.round([[0.54, 0.15], [0.6, 0.13]], "rope", (s * 1.68, 0, 1.3), 8)
    b.box([0, -0.36, 1.3], [3.3, 0.2, 0.18], "woodDark")
    return b


def lighthouse():
    b = Model()
    b.round([[-3.5, 4.2], [0.25, 3.8], [0.3, 3.4], [0.9, 3.3]], "stone", sides=10, soft=False)
    edges = np.linspace(0.8, 11.0, 6)
    for k in range(5):
        r = [1.75 - 0.075 * (y - 0.8) for y in edges[k : k + 2]]
        b.round([[edges[k], r[0]], [edges[k + 1], r[1]]], "white" if k % 2 else "boatA", sides=18)
    b.box([0, 1.85, 1.62], [0.9, 2.0, 0.3], "woodDark")
    for y in (5.2, 8.4):
        b.box([0, y, 1.72 - 0.075 * (y - 0.8)], [0.5, 0.8, 0.16], "window")
    b.round([[10.9, 1.0], [11.05, 1.55], [11.2, 1.55]], "dark", sides=18)
    for k in range(14):
        a = k * TAU / 14
        b.rod([[np.cos(a) * 1.45, 11.15, np.sin(a) * 1.45], [np.cos(a) * 1.45, 12.0, np.sin(a) * 1.45]], 0.025, "dark", 4)
    ring = np.linspace(0, TAU, 25)
    b.rod(np.stack([np.cos(ring) * 1.45, np.full(25, 12.0), np.sin(ring) * 1.45], 1), 0.03, "dark", 5)
    b.round([[11.15, 0.72], [12.5, 0.72]], "lampGlass", sides=12)
    for k in range(6):
        a = k * TAU / 6
        b.rod([[np.cos(a) * 0.76, 11.1, np.sin(a) * 0.76], [np.cos(a) * 0.76, 12.5, np.sin(a) * 0.76]], 0.035, "dark", 5)
    b.round([[12.45, 1.05], [12.55, 1.05], [13.2, 0.25], [13.5, 0.05]], "boatA", sides=14)
    return b


def beach_set():
    """Two sunbeds under a parasol."""
    b = Model()
    b.rod([[0, -0.4, 0], [0, 2.3, 0]], 0.03, "white", 6)
    for k in range(8):
        a, c = k * TAU / 8, (k + 1) * TAU / 8
        rim = [[np.cos(q) * 1.35, 1.95, np.sin(q) * 1.35] for q in (a, c)]
        b.add([[0, 2.35, 0], *rim, [0, 2.3, 0], *[[p[0], 1.9, p[2]] for p in rim]], [(0, 1, 2), (3, 5, 4), (1, 4, 5, 2), (0, 3, 4, 1), (0, 2, 5, 3)], "clothA" if k % 2 else "white")
    for s in (1, -1):
        b.box([s * 0.95, 0.34, 0.3], [0.62, 0.07, 1.3], "white")
        b.box([s * 0.95, 0.53, -0.58], [0.6, 0.06, 0.68], "white", lean=0.62)
        b.box([s * 0.95, 0.395, 0.3], [0.5, 0.06, 1.2], "clothC" if s > 0 else "fruitB")
        for z in (-0.25, 0.8):
            for q in (1, -1):
                b.box([s * 0.95 + q * 0.26, 0.1, z], [0.05, 0.44, 0.05], "wood")
    return b


def lifeguard():
    b = Model()
    for sx in (1, -1):
        for sz in (1, -1):
            b.rod([[sx * 1.15, -0.6, sz * 1.05], [sx * 0.85, 1.75, sz * 0.8]], 0.07, "wood", 6)
    b.box([0, 1.8, 0.1], [2.3, 0.12, 2.3], "wood")
    b.box([0, 2.65, -0.25], [1.7, 1.65, 1.4], "white")
    b.box([0, 2.75, 0.47], [1.1, 0.75, 0.06], "window")
    b.extrude([(-1.2, 3.42), (1.0, 3.6), (1.0, 3.72), (-1.2, 3.54)], -1.1, 1.1, "boatA")
    b.rod([[-1.05, 1.8, 1.15], [-1.05, 2.7, 1.15], [1.05, 2.7, 1.15], [1.05, 1.8, 1.15]], 0.03, "white", 5)
    for s in (1, -1):
        b.rod([[s * 0.28, -0.3, 2.35], [s * 0.28, 1.86, 1.2]], 0.045, "wood", 5)
    for k in range(5):
        t = (k + 0.6) / 5.4
        b.box([0, -0.3 + 2.16 * t, 2.35 - 1.15 * t], [0.6, 0.05, 0.1], "wood")
    b.rod([[0.8, 3.5, -0.6], [0.8, 5.0, -0.6]], 0.03, "metal", 5)
    b.box([1.15, 4.75, -0.6], [0.66, 0.42, 0.03], "fruitB")
    return b


KIT = {
    "apartmentA": lambda: apartment(1, 4, 4, True, (0, 3)),
    "apartmentB": lambda: apartment(2, 5, 3, False, (0, 2)),
    "apartmentC": lambda: apartment(3, 3, 5, True, (1, 3)),
    "apartmentD": lambda: apartment(4, 4, 3, True, (0,)),
    "apartmentE": lambda: apartment(5, 3, 4, False, (0, 1)),
    "houseA": lambda: house(0),
    "houseB": lambda: house(1),
    "market": market,
    "restaurant": restaurant,
    "crossSign": cross_sign,
    "hospitalSign": hospital_sign,
    "teaSet": tea_set,
    "kiosk": kiosk,
    "gallery": gallery,
    "workshop": workshop,
    "depotA": lambda: depot(0),
    "depotB": lambda: depot(1),
    "clockTower": clock_tower,
    "treeA": lambda: tree(1),
    "treeB": lambda: tree(2, 7.0, 2.1),
    "pineA": lambda: umbrella_pine(1),
    "pineB": lambda: umbrella_pine(5),
    "cypress": cypress,
    "palmA": lambda: palm(1),
    "palmB": lambda: palm(2),
    "bushA": lambda: bush(1),
    "bushB": lambda: bush(2),
    "hedge": hedge,
    "flowers": flowers,
    "rocksA": lambda: rocks(1),
    "rocksB": lambda: rocks(2),
    "lamp": lamp,
    "smallLamp": small_lamp,
    "bench": bench,
    "bin": bin_,
    "bollard": bollard,
    "planter": planter,
    "busStop": bus_stop,
    "billboard": billboard,
    "trafficLight": traffic_light,
    "powerBox": power_box,
    "crates": crates,
    "containerA": lambda: container(0),
    "containerB": lambda: container(1),
    "containerC": lambda: container(2),
    "boatA": lambda: fishing_boat(0),
    "boatB": lambda: fishing_boat(1),
    "boatC": lambda: fishing_boat(2),
    "rowBoat": row_boat,
    "pier": pier,
    "lighthouse": lighthouse,
    "beachSet": beach_set,
    "lifeguard": lifeguard,
}
