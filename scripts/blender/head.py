"""The head: a sculpted face with a real mouth, eyes with lids, brows and hair."""
import bpy
import bmesh
import numpy as np
from shapes import *

HEAD = Surface(
    [
        [-0.006, 0.004, 0.004, 0.05], [0.0, 0.038, 0.034, 0.048], [0.014, 0.056, 0.054, 0.037], [0.036, 0.073, 0.075, 0.021],
        [0.07, 0.088, 0.093, 0.008], [0.11, 0.098, 0.102, 0.002], [0.15, 0.1015, 0.106, 0], [0.185, 0.103, 0.11, -0.004],
        [0.22, 0.097, 0.106, -0.008], [0.25, 0.078, 0.087, -0.012], [0.27, 0.046, 0.052, -0.014], [0.279, 0.004, 0.004, -0.014],
    ],
    2.25,
)
EYE = {"x": 0.041, "y": 0.146, "radius": 0.026}
BROW_Y = 0.19
MOUTH_Y = 0.06
MOUTH_WIDTH = 0.03
FRONT = np.pi / 2
GRID = 44


def from_front(angle):
    return np.abs(np.arctan2(np.sin(angle - FRONT), np.cos(angle - FRONT)))


def push(points, center, radius, offset):
    """A soft brush, like grab in sculpt mode. `radius` may differ per axis."""
    away = np.sum(((points - center) / radius) ** 2, 1)
    points += np.exp(-away)[:, None] * np.asarray(offset, float)


def both(points, center, radius, offset):
    for side in (1, -1):
        push(points, np.multiply(center, [side, 1, 1]), radius, np.multiply(offset, [side, 1, 1]))


def lip_line(u, size):
    """Heights of the outer lip edges above and below the closed mouth."""
    round_ = np.maximum(0, 1 - u * u) ** 0.6
    bow = 1 - 0.22 * np.exp(-((u / 0.16) ** 2))
    return 0.0072 * size * round_ * bow, -0.0088 * size * round_


def create_face(look, materials):
    build = bmesh.new()
    bmesh.ops.create_cube(build, size=2)
    bmesh.ops.subdivide_edges(build, edges=build.edges[:], cuts=GRID - 1, use_grid_fill=True)
    build.verts.ensure_lookup_table()
    raw = np.array([v.co[:] for v in build.verts])
    # Tangent spacing gives even squares on the ball.
    ball_ = np.tan(raw * np.pi / 4)
    ball_ /= np.linalg.norm(ball_, axis=1)[:, None]
    y = 0.1365 + ball_[:, 1] * 0.1425
    points = HEAD.point(np.arctan2(ball_[:, 2], ball_[:, 0]), y)
    edges = np.array([[v.index for v in e.verts] for e in build.edges])
    points = spread(edges, points, 14)

    push_scale = look["nose"]
    both(points, [0.042, 0.148, 0.1], 0.028, [0, 0, -0.006])  # Eye sockets
    both(points, [0.04, 0.187, 0.1], [0.035, 0.013, 0.05], [0, 0, 0.004])  # Brow ridge
    both(points, [0.062, 0.103, 0.075], 0.028, [0.0035, 0, 0.0055])  # Cheeks
    both(points, [0.07, 0.045, 0.03], 0.03, np.array([0.005, -0.002, 0]) * look["jaw"])
    push(points, [0, 0.014, 0.09], [0.026, 0.02, 0.03], np.array([0, -0.002, 0.008]) * look["chin"])
    push(points, [0, 0.142, 0.11], [0.011, 0.024, 0.04], [0, 0, 0.009 * push_scale])  # Nose bridge
    push(points, [0, 0.112, 0.11], [0.0135 * push_scale, 0.014, 0.05], [0, 0, 0.034 * push_scale])
    both(points, [0.0135 * push_scale, 0.104, 0.105], [0.008, 0.008, 0.04], [0.003, 0, 0.015 * push_scale])
    push(points, [0, 0.092, 0.12], [0.022, 0.0075, 0.04], [0, 0.007, -0.008])
    points = spread(edges, points, 1)

    # The mouth sits on straight grid lines, so the lips get a clean outline.
    row = np.rint((raw[:, 1] + 1) * GRID / 2).astype(int)
    column = np.rint((raw[:, 0] + 1) * GRID / 2).astype(int) - GRID // 2
    front = raw[:, 2] > 0.999
    middle = min(range(GRID), key=lambda r: abs(points[front & (row == r) & (column == 0)][0][1] - MOUTH_Y))
    reach = 7
    held = front & (np.abs(row - middle) <= 2) & (np.abs(column) <= reach)
    u = column / reach
    high, low = lip_line(u, look["lipSize"])
    level = row - middle
    height = np.where(level > 0, high * np.array([0, 0.5, 1])[np.clip(level, 0, 2)], low * np.array([0, 0.5, 1])[np.clip(-level, 0, 2)])
    face_z = points[:, 2].copy()
    points[held, 0] = (np.sin(u * np.pi / 2 * 0.86) / np.sin(np.pi / 2 * 0.86) * MOUTH_WIDTH)[held]
    points[held, 1] = MOUTH_Y + height[held]
    base = HEAD.front(points[:, 0], points[:, 1])
    puff = np.array([0.0, 0.0052, 0.0012])[np.minimum(np.abs(level), 2)] * look["lipSize"] * np.maximum(0, 1 - u * u) ** 0.5
    points[held, 2] = (base + puff + 0.0015)[held]
    near = np.exp(-(((points[:, 0]) / 0.05) ** 2 + ((points[:, 1] - MOUTH_Y) / 0.034) ** 2)) * (points[:, 2] > 0.03)
    points = spread(edges, points, 40, 0.5, np.where(held, 0, np.minimum(1, near * 1.6)))

    for vertex, point in zip(build.verts, to_blender(points)):
        vertex.co = point
    lip_faces = set()
    for face in build.faces:
        ids = [v.index for v in face.verts]
        if held[ids].all():
            lip_faces.add(face)

    # Rip the closed mouth open and fold a pocket inward.
    side_layer = build.verts.layers.int.new("lip")
    slit = [e for e in build.edges if all(front[v.index] and row[v.index] == middle and abs(column[v.index]) <= reach for v in e.verts)]
    bmesh.ops.split_edges(build, edges=slit)
    for face in build.faces:
        if not any(e.is_boundary for e in face.edges):
            continue
        above = face.calc_center_median().z > MOUTH_Y
        for edge in face.edges:
            if edge.is_boundary:
                for vertex in edge.verts:
                    if not (abs(abs(vertex.co.x) - MOUTH_WIDTH) < 1e-6):
                        vertex[side_layer] = 1 if above else -1
    ring = [e for e in build.edges if e.is_boundary]
    pocket = set()
    for depth, grow in ((0.012, 0.0), (0.03, 0.0)):
        made = bmesh.ops.extrude_edge_only(build, edges=ring)["geom"]
        pocket.update(g for g in made if isinstance(g, bmesh.types.BMFace))
        for vertex in (g for g in made if isinstance(g, bmesh.types.BMVert)):
            vertex.co.y += depth
            vertex.co.x *= 0.94
            source = next((e.other_vert(vertex) for e in vertex.link_edges if e.other_vert(vertex) not in made), None)
            if source:
                vertex[side_layer] = source[side_layer]
        ring = [g for g in made if isinstance(g, bmesh.types.BMEdge) and g.is_boundary]
    pocket.update(bmesh.ops.holes_fill(build, edges=ring, sides=0)["faces"])

    # The scalp under the hair is never seen.
    hidden = [v for v in build.verts if v.co.z > look["scalp"][0] and v.co.y > look["scalp"][1] and v[side_layer] == 0]
    for face in build.faces:
        face.material_index = 2 if face in pocket else 1 if face in lip_faces else 0
        face.smooth = True
    bmesh.ops.delete(build, geom=hidden, context="VERTS")

    mesh = bpy.data.meshes.new("face")
    build.to_mesh(mesh)
    build.free()
    skin_count = len(mesh.vertices)
    lip = np.zeros(skin_count, int)
    mesh.attributes["lip"].data.foreach_get("value", lip)
    mesh.attributes.remove(mesh.attributes["lip"])
    for name in ("skin", "lips", "mouth"):
        mesh.materials.append(materials[name])
    head = bpy.data.objects.new("face", mesh)
    bpy.context.scene.collection.objects.link(head)

    # Teeth and tongue wait behind the closed lips.
    def dental(top, bottom, back):
        xs = np.linspace(-1, 1, 13)
        z = lambda x: HEAD.front(x, MOUTH_Y) - back - 2.2 * x * x
        rows = []
        for offset in (0, 0.004):
            for level_ in (bottom, top):
                rows.append(np.stack([xs * 0.027, np.full(13, level_), z(xs * 0.027) - offset], 1))
        order = [rows[0], rows[1], rows[3], rows[2]]
        faces = [(i * 13 + j, i * 13 + j + 1, ((i + 1) % 4) * 13 + j + 1, ((i + 1) % 4) * 13 + j) for i in range(4) for j in range(12)]
        faces += [(0, 13, 26, 39), (12, 25, 38, 51)]
        return shade(make(np.concatenate(order), faces, materials["teeth"]), 40)

    upper = dental(MOUTH_Y + 0.012, MOUTH_Y - 0.0062, 0.0085)
    tongue = shade(ball([0, MOUTH_Y - 0.012, HEAD.front(0, MOUTH_Y) - 0.03], [0.018, 0.006, 0.02], materials["tongue"], 16, 8), 180)
    ears = []
    for side in (1, -1):
        ear = ball([0, 0, 0], [0.0095, 0.03, 0.019], materials["skin"], 18, 14)
        shape = coords(ear)
        push(shape, [0.012, 0.004, 0.003], [0.02, 0.016, 0.009], [-0.011, 0, 0])
        shape[:, 2] += shape[:, 1] * -0.18
        shape[:, 2] *= 1 - 0.3 * smoothstep(0, -0.03, shape[:, 1])
        shape = shape * [side, 1, 1] + [side * 0.1035, 0.134, -0.006]
        set_coords(ear, shape)
        if side < 0:
            ear.data.flip_normals()
        ears.append(shade(ear, 180))
    counts = [len(item.data.vertices) for item in (upper, tongue)]
    head = join([head, upper, tongue, *ears], "face")
    add_mouth_shapes(head, skin_count, lip, counts)

    # Stubble is a soft darkening painted on the vertices.
    paint = head.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    p = coords(head)
    jaw = smoothstep(0, 0.03, 0.093 + np.abs(p[:, 0]) * 0.42 - p[:, 1]) * smoothstep(-0.05, -0.02, p[:, 2])
    jaw *= (np.arange(len(p)) < skin_count) * look["stubble"]
    blush = np.exp(-(((np.abs(p[:, 0]) - 0.06) / 0.022) ** 2 + ((p[:, 1] - 0.1) / 0.018) ** 2)) * (p[:, 2] > 0.03) * look["blush"]
    color = 1 - jaw[:, None] * [0.5, 0.45, 0.38] - blush[:, None] * [0.0, 0.22, 0.2]
    paint.data.foreach_set("color", np.column_stack([color, np.ones(len(p))]).astype(np.float32).ravel())
    head.data.color_attributes.active_color = paint
    return head


def add_mouth_shapes(head, skin_count, lip, counts):
    rest = coords(head)
    index = np.arange(len(rest))
    lips = np.zeros(len(rest), int)
    lips[:skin_count] = lip
    skin = index < skin_count
    tongue = (index >= skin_count + counts[0]) & (index < skin_count + sum(counts))
    x, y, z = rest.T
    u = np.clip(np.abs(x) / MOUTH_WIDTH, 0, 1)
    open_ = np.maximum(0, 1 - u * u) ** 0.55
    below = MOUTH_Y - y
    forward = smoothstep(-0.02, 0.05, z)
    is_low = np.where(lips != 0, lips < 0, below > 1e-5) & skin
    is_high = np.where(lips != 0, lips > 0, below < -1e-5) & skin

    head.shape_key_add(name="Basis", from_mix=False)

    def key(name, change):
        block = head.shape_key_add(name=name, from_mix=False)
        block.value = 0
        block.slider_min, block.slider_max = -1, 1.5
        block.data.foreach_set("co", to_blender(rest + change).ravel())

    change = np.zeros_like(rest)
    far = smoothstep(0, 0.03, below)
    drop = 0.032 * (open_ * (1 - far) + np.exp(-((x / 0.055) ** 2)) * 0.72 * far) * forward
    change[is_low, 1] = -np.where(lips != 0, 0.032 * open_, drop)[is_low]
    change[is_high, 1] = (0.007 * open_ * np.where(lips != 0, 1, np.exp(np.minimum(below, 0) / 0.011)) * forward)[is_high]
    change[is_low, 2] -= (0.004 * far * forward)[is_low]
    change[tongue, 1] = -0.014
    key("open", change)

    corner = np.exp(-(((np.abs(x) - MOUTH_WIDTH) / 0.021) ** 2 + ((y - MOUTH_Y) / 0.02) ** 2)) * forward * skin
    cheek = np.exp(-(((np.abs(x) - 0.055) / 0.024) ** 2 + ((y - 0.092) / 0.02) ** 2)) * forward * skin
    side = np.sign(x)
    change = np.zeros_like(rest)
    # The whole lip line bends into one round arc.
    inside = index >= skin_count
    around = np.where(inside, np.abs(x) < 0.05, np.exp(-(((y - MOUTH_Y) / 0.019) ** 2)) * np.exp(-(np.maximum(0, np.abs(x) - MOUTH_WIDTH) / 0.014) ** 2) * forward)
    arc = 0.0165 * np.minimum(np.abs(x) / MOUTH_WIDTH, 1.1) ** 2 - 0.0045
    change[:, 0] = side * (corner * 0.007 + cheek * 0.002) + inside * (np.abs(x) < 0.05) * x * 0.12
    change[:, 1] = around * arc + cheek * 0.005
    change[:, 2] = -corner * 0.004 + cheek * 0.005
    key("smile", change)

    change = np.zeros_like(rest)
    change[:, 0] = x / MOUTH_WIDTH * 0.009 * np.exp(-(((np.abs(x)) / 0.045) ** 4 + ((y - MOUTH_Y) / 0.022) ** 2)) * forward * skin
    change[:, 2] = -corner * 0.003
    key("wide", change)

    change = np.zeros_like(rest)
    area = np.exp(-((x / 0.05) ** 4 + ((y - MOUTH_Y) / 0.022) ** 2)) * forward * skin
    change[:, 0] = area * 0.004
    change[:, 1] = area * np.clip(x / MOUTH_WIDTH, -1.2, 1.2) * 0.0075
    key("skew", change)


def shell(hairline, thickness, hangs, columns, flare=0.0, groove=0.0, curl=0.0, volume=0.0):
    """Hair as one solid cap whose lower edge follows the hairline."""
    top = HEAD.rings[-1][0]
    a = circle(columns)
    start = hairline(a)
    count = 18
    outer, inner = [], []
    strands = np.abs(np.sin(a * 11 + np.sin(a * 3) * 1.2)) ** 0.6 - 0.6
    for i in range(count + 1):
        t = i / count
        y = start + (top - start) * (1 - (1 - t) ** 1.7)
        hang = np.maximum(0, hangs - y)
        tip = np.exp(-((y - start) / 0.03)) * (hang > 0)
        fade = min(1, (1 - t) * 3)
        out = thickness * (1 - 0.35 * tip) + hang * flare - curl * tip + strands * groove * fade + volume * np.sin(np.pi * min(1, t * 1.05))
        profile = np.maximum(y, hangs)
        row = HEAD.point(a, y, out, profile)
        row[:, 1] += thickness * t
        outer.append(row)
        if i < count - 3:
            inner.append(HEAD.point(a, y + 0.002, np.minimum(0.0015, out - 0.004) + hang * flare * 0.6 - curl * tip, profile))
    return tube(inner[::-1] + outer)


def lock(root, middle, tip, radius, flat=0.6):
    t = np.linspace(0, 1, 9)[:, None]
    root, middle, tip = (np.asarray(p, float) for p in (root, middle, tip))
    path = (1 - t) ** 2 * root + 2 * t * (1 - t) * middle + t**2 * tip
    return along(path, radius * np.array([0.75, 0.95, 1, 0.98, 0.9, 0.75, 0.56, 0.33, 0.06]), sides=8, flat=flat)


def messy_hair(material):
    def line(a):
        away = from_front(a)
        return np.interp(away, [0, 0.7, 0.95, 1.2, 1.3, 1.75, 1.95, 2.4, np.pi], [0.226, 0.224, 0.19, 0.118, 0.115, 0.165, 0.09, 0.055, 0.05])

    parts = [shell(line, 0.012, 0, 72)]
    rng = np.random.default_rng(7)
    # The front is swept up and to one side, the back lies down in layers.
    for i, x in enumerate(np.linspace(-0.075, 0.075, 9)):
        root = HEAD.point(np.arccos(np.clip(x / 0.1, -1, 1)), 0.226, 0.002)
        lift = 0.052 + 0.014 * np.cos((x - 0.015) / 0.045) + rng.uniform(-0.006, 0.006)
        middle = root + [0.004, lift * 0.85, 0.024]
        tip = root + [0.03 + rng.uniform(-0.008, 0.008), lift, -0.012 + rng.uniform(-0.01, 0.01)]
        parts.append(lock(root - [0, 0.008, 0.006], middle, tip, 0.0165))
    for ring_y, count, length, radius in ((0.262, 9, 0.05, 0.018), (0.238, 13, 0.06, 0.0185), (0.2, 13, 0.062, 0.018), (0.155, 11, 0.058, 0.0165), (0.11, 8, 0.05, 0.015)):
        for i in range(count):
            spread_ = np.pi * (0.8 if ring_y > 0.25 else 0.66 if ring_y > 0.22 else 0.6 if ring_y > 0.18 else 0.42)
            angle = -FRONT + (i / (count - 1) * 2 - 1) * spread_ + rng.uniform(-0.08, 0.08)
            root = HEAD.point(angle, ring_y, 0.002)
            # Combed back and down, close to the head like a short cut.
            back = np.sign(np.cos(angle)) * -0.16 * abs(np.cos(angle)) + rng.uniform(-0.07, 0.07)
            crown = 0.008 if ring_y > 0.22 else 0.0
            middle = HEAD.point(angle + back * 0.5, ring_y - length * 0.4, 0.013 + crown)
            tip = HEAD.point(angle + back, ring_y - length * rng.uniform(0.85, 1.05), 0.007 + crown * 0.5)
            parts.append(lock(root, middle, tip, radius, 0.5))
    hair = fuse(parts, 0.0042, material, 2)
    return shade(lighten(hair, 5200), 48)


def bob_hair(material):
    def line(a):
        away = from_front(a)
        # The fringe is a touch longer on one side.
        fringe = 0.207 - 0.006 * np.cos(a) * 1.0
        return np.where(away < 0.7, fringe, np.interp(away, [0.7, 0.93, np.pi], [0.207, 0.008, 0.024]))

    hair = shell(line, 0.02, 0.145, 132, flare=0.13, groove=0.0032, curl=0.013, volume=0.005)
    hair.data.materials.append(material)
    modify(hair, "REMESH", mode="VOXEL", voxel_size=0.0034)
    smooth(hair, 3)
    return shade(lighten(hair, 6000), 50)


def slick_hair(material):
    def line(a):
        away = from_front(a)
        return np.interp(away, [0, 0.35, 0.75, 1.0, 1.25, 1.35, 1.75, 1.95, 2.4, np.pi], [0.222, 0.232, 0.224, 0.19, 0.12, 0.118, 0.165, 0.09, 0.05, 0.045])

    hair = shell(line, 0.009, 0, 132, groove=0.0026, volume=0.013)
    # A side parting.
    points = coords(hair)
    push(points, [0.045, 0.29, 0.03], [0.007, 0.04, 0.07], [0, -0.009, 0])
    set_coords(hair, points)
    hair.data.materials.append(material)
    modify(hair, "REMESH", mode="VOXEL", voxel_size=0.0032)
    smooth(hair, 2)
    return shade(lighten(hair, 4500), 50)


def cropped_hair(material):
    """Clipped short, with the corners of the forehead already bare."""
    def line(a):
        away = from_front(a)
        return np.interp(away, [0, 0.22, 0.55, 0.8, 1.05, 1.3, 1.36, 1.75, 1.95, 2.4, np.pi], [0.219, 0.222, 0.24, 0.222, 0.17, 0.122, 0.122, 0.165, 0.125, 0.09, 0.084])

    hair = shell(line, 0.0085, 0, 132, groove=0.0008, volume=0.004)
    hair.data.materials.append(material)
    modify(hair, "REMESH", mode="VOXEL", voxel_size=0.0031)
    smooth(hair, 2)
    return shade(lighten(hair, 4200), 50)


def receding_hair(material):
    """Short and thin, with two deep bare corners beside the middle of the forehead."""
    def line(a):
        away = from_front(a)
        return np.interp(away, [0, 0.2, 0.5, 0.78, 1.0, 1.25, 1.36, 1.75, 1.95, 2.4, np.pi], [0.232, 0.24, 0.263, 0.255, 0.2, 0.125, 0.122, 0.165, 0.105, 0.065, 0.06])

    hair = shell(line, 0.0088, 0, 132, groove=0.0022, volume=0.004)
    hair.data.materials.append(material)
    modify(hair, "REMESH", mode="VOXEL", voxel_size=0.0031)
    smooth(hair, 2)
    return shade(lighten(hair, 4200), 50)


def swept_hair(material):
    """Thick and grey hair blown back from the forehead."""
    def line(a):
        away = from_front(a)
        return np.interp(away, [0, 0.3, 0.6, 0.85, 1.05, 1.25, 1.36, 1.75, 1.95, 2.4, np.pi], [0.222, 0.227, 0.236, 0.215, 0.175, 0.12, 0.116, 0.165, 0.085, 0.045, 0.04])

    parts = [shell(line, 0.0105, 0, 132, groove=0.0012, volume=0.006)]
    # A wave over the forehead.
    for i, x in enumerate(np.linspace(-0.066, 0.066, 8)):
        root = HEAD.point(np.arccos(np.clip(x / 0.1, -1, 1)), 0.228, 0.001)
        lift = 0.047 + 0.007 * np.cos(x / 0.04)
        parts.append(lock(root - [0, 0.004, 0.006], root + [x * 0.12, lift * 0.95, 0.017], root + [x * 0.16 + 0.004, lift * 1.02, -0.05], 0.0165, 0.62))
    # Combed back in layers that lie on each other.
    for ring_y, count, length, reach in ((0.255, 9, 0.075, 0.75), (0.215, 11, 0.075, 0.6), (0.165, 9, 0.07, 0.46), (0.115, 7, 0.062, 0.36)):
        for i in range(count):
            angle = -FRONT + (i / (count - 1) * 2 - 1) * np.pi * reach
            back = np.sign(np.cos(angle)) * -0.3 * abs(np.cos(angle))
            parts.append(lock(HEAD.point(angle, ring_y, 0.004), HEAD.point(angle + back * 0.5, ring_y - length * 0.4, 0.0165), HEAD.point(angle + back, ring_y - length, 0.008), 0.0165, 0.5))
    return shade(lighten(fuse(parts, 0.0034, material, 2), 5200), 50)


def bun_hair(material):
    """Combed back and tied in a knot."""
    def line(a):
        away = from_front(a)
        return np.interp(away, [0, 0.35, 0.75, 1.0, 1.25, 1.36, 1.75, 1.95, 2.4, np.pi], [0.226, 0.23, 0.222, 0.19, 0.13, 0.125, 0.165, 0.085, 0.05, 0.045])

    hair = shell(line, 0.0095, 0, 132, groove=0.002, volume=0.012)
    hair.data.materials.append(material)
    modify(hair, "REMESH", mode="VOXEL", voxel_size=0.0032)
    smooth(hair, 2)
    knot = [ball([0, 0.281, -0.082], [0.043, 0.04, 0.036], None, 18, 12)]
    for k in range(5):
        a = k * np.pi * 2 / 5
        knot.append(lock([np.cos(a) * 0.012, 0.281 + np.sin(a) * 0.012, -0.116], [np.cos(a + 0.7) * 0.036, 0.281 + np.sin(a + 0.7) * 0.034, -0.104], [np.cos(a + 1.5) * 0.04, 0.281 + np.sin(a + 1.5) * 0.037, -0.078], 0.012, 0.7))
    return join([shade(lighten(hair, 4500), 50), shade(lighten(fuse(knot, 0.003, material, 2), 1500), 50)], "hair")


def curly_hair(material):
    """Short curls, fresh from the hairdresser."""
    def line(a):
        away = from_front(a)
        return np.interp(away, [0, 0.4, 0.8, 1.05, 1.3, 1.75, 2.0, 2.4, np.pi], [0.215, 0.214, 0.19, 0.145, 0.118, 0.12, 0.06, 0.035, 0.03])

    parts = [shell(line, 0.014, 0, 96, volume=0.008)]
    rng = np.random.default_rng(23)
    for k, y in enumerate((0.05, 0.075, 0.1, 0.125, 0.15, 0.175, 0.2, 0.225, 0.247, 0.265, 0.277)):
        around = 2 * np.pi * np.mean(HEAD.at(np.array([y]))[:2])
        count = max(3, int(around / 0.031))
        for a in (np.arange(count) + 0.5 * (k % 2)) * np.pi * 2 / count + rng.uniform(-0.06, 0.06, count):
            if y < line(np.array([a]))[0] + 0.004:
                continue
            # Every curl is a small ring that lies on the head.
            out = HEAD.point(np.array([a]), y, 0.012)[0]
            normal = out - HEAD.point(np.array([a]), y, 0)[0]
            normal /= np.linalg.norm(normal)
            across = np.cross([0, 1, 0], normal)
            across /= np.linalg.norm(across)
            up = np.cross(normal, across)
            start, size = rng.uniform(0, np.pi * 2), rng.uniform(0.0088, 0.0112)
            turn = start + np.linspace(0, np.pi * 1.75, 10)
            path = out + size * (np.cos(turn)[:, None] * across + np.sin(turn)[:, None] * up) + np.linspace(0.001, 0.009, 10)[:, None] * normal
            parts.append(along(path, np.array([0.7, 0.9, 1, 1, 1, 1, 1, 0.95, 0.8, 0.5]) * 0.0088, None, 8))
    return shade(lighten(fuse(parts, 0.0029, material, 2), 7000), 60)


def flat_cap(material):
    """Lies on the head and hangs over a short brim."""
    a = circle(40)
    front = np.maximum(0, np.sin(a))
    ring = lambda y, out, forward=0.0: HEAD.point(a, y, out) + np.stack([np.zeros(40), forward * front * -0.35, forward * front], 1)
    rows = [ring(0.205, 0.004), ring(0.203, 0.013), ring(0.215, 0.02, 0.012), ring(0.232, 0.026, 0.026), ring(0.246, 0.03, 0.026)]
    # Above the widest ring it closes over the crown.
    widest = rows[-1]
    for share, y in ((0.93, 0.262), (0.8, 0.277), (0.58, 0.289), (0.3, 0.296), (0.05, 0.298)):
        center = np.array([0, 0, 0.004])
        rows.append(np.stack([widest[:, 0] * share, np.full(40, y) + (widest[:, 1] - 0.246) * share, center[2] + (widest[:, 2] - center[2]) * share], 1))
    crown = tube(rows, material)
    wide = np.linspace(-1.0, 1.0, 21) + FRONT
    edge = np.cos(np.linspace(-1, 1, 21) * np.pi / 2) ** 0.6
    brim = [HEAD.point(wide, y, 0.006 + reach * edge) - np.stack([np.zeros(21), 0.016 * reach / 0.05 * edge, np.zeros(21)], 1) for y, reach in ((0.21, 0.0), (0.212, 0.05), (0.207, 0.05), (0.204, 0.0))]
    peak = tube([np.array([row[i] for row in brim]) for i in range(21)], material)
    button = ball([0, 0.2985, 0.004], [0.009, 0.004, 0.009], material, 12, 6)
    return join([shade(crown, 60), shade(peak, 40), shade(button, 60)], "hat")


def balding_hair(material):
    """A bald crown with hair around it, and a few long strands combed over."""
    a = np.linspace(1.16, np.pi * 2 - 1.16, 97) + FRONT
    away = from_front(a)
    low = np.interp(away, [1.16, 1.3, 1.75, 1.95, 2.4, np.pi], [0.112, 0.115, 0.165, 0.09, 0.055, 0.05])
    high = np.interp(away, [1.16, 1.5, 2.2, np.pi], [0.17, 0.19, 0.2, 0.2]) + 0.0045 * np.sin(a * 23) + 0.003 * np.sin(a * 41 + 1)
    rows = []
    for i, angle in enumerate(a):
        end = np.sin(min(1, (min(i, 96 - i) + 1) / 6) * np.pi / 2)
        middle, tall = (high[i] + low[i]) / 2, (high[i] - low[i]) / 2 * end
        section = [(-0.004, -1), (0.006, -1), (0.011, -0.6), (0.012, 0), (0.0065, 0.6), (0.0015, 1), (-0.004, 1)]
        rows.append(np.concatenate([HEAD.point(np.array([angle]), middle + v * tall, out * end) for out, v in section]))
    parts = [tube(rows)]
    rng = np.random.default_rng(12)
    for ring_y, count, full in ((0.186, 15, 0.045), (0.15, 13, 0.05), (0.11, 9, 0.045)):
        reach = 0.62 if ring_y > 0.17 else 0.58 if ring_y > 0.13 else 0.42
        for i in range(count):
            length = full
            angle = -FRONT + (i / (count - 1) * 2 - 1) * np.pi * reach + rng.uniform(-0.05, 0.05)
            back = np.sign(np.cos(angle)) * -0.2 * abs(np.cos(angle))
            if from_front(np.array([angle]))[0] < (2.0 if ring_y < 0.18 else 1.5):
                continue  # The ears stay free.
            if from_front(np.array([angle]))[0] < 2.0:
                length = 0.026
            parts.append(lock(HEAD.point(angle, ring_y, 0.004), HEAD.point(angle + back * 0.5, ring_y - length * 0.4, 0.017), HEAD.point(angle + back, ring_y - length, 0.008), 0.0145, 0.5))
    hair = shade(lighten(fuse(parts, 0.004, material, 2), 4200), 48)
    strands = []
    for i, z in enumerate((0.034, 0.012, -0.01, -0.032)):
        x = np.linspace(0.082, -0.07 + i * 0.006, 13)
        path = []
        for at in x:
            # The scalp height above this point.
            ys = np.linspace(0.15, 0.2785, 160)
            width, depth, offset = HEAD.at(ys)
            inside = (np.abs(at) / width) ** HEAD.power + (np.abs(z - offset) / depth) ** HEAD.power <= 1
            path.append([at, ys[inside].max() + 0.0012, z + 0.006 * np.sin(at * 30 + i)])
        strands.append(shade(along(path, 0.0042 * np.interp(np.linspace(0, 1, 13), [0, 0.1, 0.8, 1], [0.6, 1, 0.8, 0.15]), material, 7, 0.55), 60))
    return join([hair, *strands], "hair")


def moustache(material, size=1.0):
    """A bigger one is thicker, wider and hangs down at its ends."""
    parts = []
    for side in (1, -1):
        x = np.linspace(0.001, 0.036, 9)
        y = 0.0765 - 0.006 * np.sin(x / 0.036 * np.pi * 0.9) + 0.01 * smoothstep(0.022, 0.036, x) * (3 - 2 * size)
        x = x * (1 + (size - 1) * 0.35)
        path = np.stack([side * x, y, HEAD.front(x, y) + 0.0045 * size], 1)
        parts.append(shade(along(path, 0.0056 * size * np.array([0.8, 1, 1.05, 1, 0.9, 0.75, 0.58, 0.4, 0.12]), material, 8, 0.7), 60))
    return join(parts, "moustache")


def earrings(material):
    """A pearl below each ear."""
    parts = []
    for side in (1, -1):
        at = HEAD.point(np.array([0.0 if side > 0 else np.pi]), 0.082, 0.009)[0] + [0, 0, 0.004]
        parts.append(shade(ball(at, 0.0085, material, 16, 10), 180))
    return join(parts, "earrings")


HAIR = {"messy": messy_hair, "bob": bob_hair, "slick": slick_hair, "cropped": cropped_hair, "receding": receding_hair, "swept": swept_hair, "bun": bun_hair, "balding": balding_hair, "curly": curly_hair}


def cap(radius, spread_, material):
    """Part of a ball around the front axis."""
    a = circle(24)
    rows = [np.stack([np.cos(a) * np.sin(t), np.sin(a) * np.sin(t), np.full(24, np.cos(t))], 1) * radius for t in np.linspace(spread_, 0.02, 6)]
    return shade(tube(rows, material, bottom=False), 180)


def dome(radius, start, end):
    a = circle(28)
    rows = [np.stack([np.cos(a) * np.sin(t), np.full(28, np.cos(t)), np.sin(a) * np.sin(t)], 1) * radius for t in np.linspace(start, max(end, 0.02), 9)]
    return rows


def lid(radius, lashes, materials):
    """The upper half shell of an eyelid. It turns around the eye like a real one."""
    parts = [shade(tube(dome(radius, np.pi / 2, 0), materials["skin"], bottom=False), 180)]
    if lashes:
        rows = dome(radius * 1.035, np.pi / 2 + 0.01, np.pi / 2 - lashes)
        parts.append(shade(tube(rows, materials["brows"]), 60))
    return join(parts, "lid")


def eye(radius, materials):
    white = shade(ball([0, 0, 0], radius, materials["eyeWhite"], 24, 16), 180)
    glint = shade(ball([radius * 0.26, radius * 0.32, radius * 0.96], radius * 0.13, materials["glint"], 10, 6), 180)
    return join([white, cap(radius * 1.025, 0.64, materials["eyes"]), cap(radius * 1.05, 0.34, materials["pupil"]), glint], "eye")


def sweat(material):
    """Drops on the forehead, the temples and the cheeks. They hang on the skin."""
    parts = []
    for x, y, size in ((-0.036, BROW_Y + 0.041, 1.0), (0.021, BROW_Y + 0.052, 0.8), (0.047, BROW_Y + 0.026, 1.1), (-0.009, BROW_Y + 0.03, 0.7), (-0.061, BROW_Y - 0.052, 1.15), (0.063, BROW_Y - 0.068, 0.95)):
        r = 0.0042 * size
        drop = loft([[-r, r * 0.45, r * 0.4], [-r * 0.6, r * 0.92, r * 0.7], [0, r, r * 0.75], [r * 1.0, r * 0.62, r * 0.5], [r * 2.2, r * 0.16, r * 0.16]], material, 12)
        parts.append(shade(move(drop, lambda p, x=x, y=y: p + [x, y, HEAD.front(x, y) + 0.0006]), 180))
    return join(parts, "sweat")


def brow(thickness, side, material):
    """Centred on its own turning point and curved to fit the forehead."""
    t = np.linspace(0, 1, 9)
    x = side * (t - 0.5) * 0.05
    middle = HEAD.front(EYE["x"], BROW_Y)
    path = np.stack([x, np.sin(t * np.pi) * 0.0055 - t * 0.003, HEAD.front(EYE["x"] * side + x, BROW_Y) - middle], 1)
    item = along(path, 0.0064 * thickness * np.interp(t, [0, 0.12, 0.45, 1], [0.7, 1, 0.92, 0.22]), material, sides=8, flat=0.62)
    return shade(item, 45)


def glasses(material):
    z = HEAD.front(0.03, EYE["y"]) + 0.02
    parts = []
    a = circle(33)
    for side in (1, -1):
        center = np.array([side * (EYE["x"] + 0.003), EYE["y"] - 0.001, z])
        rim = [center + [np.cos(t) * 0.0375, np.sin(t) * 0.036, 0] for t in np.linspace(0, np.pi * 2, 41)]
        parts.append(along(rim, [0.0023] * 41, material, 8))
        hinge = center + [side * 0.0365, 0.006, 0]
        parts.append(along([hinge, hinge + [side * 0.009, 0, -0.012], [side * 0.099, EYE["y"] + 0.004, 0.05], [side * 0.103, EYE["y"], 0.02], [side * 0.103, EYE["y"] - 0.004, -0.01]], [0.002] * 5, material, 8))
    parts.append(along([[-0.0068, EYE["y"] + 0.006, z], [0, EYE["y"] + 0.01, z + 0.003], [0.0068, EYE["y"] + 0.006, z]], [0.002] * 3, material, 8))
    return join([shade(p, 180) for p in parts], "glasses")
