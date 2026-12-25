"""Modelling helpers. Points use the game's axes: +x is the character's left,
+y is up and +z is the front. They are turned into Blender's axes on creation."""
import bpy
import bmesh
import numpy as np
from mathutils import noise


def to_blender(points):
    points = np.asarray(points, float)
    return np.stack([points[:, 0], -points[:, 2], points[:, 1]], 1)


def to_game(points):
    return np.stack([points[:, 0], points[:, 2], -points[:, 1]], 1)


def smoothstep(low, high, value):
    t = np.clip((np.asarray(value, float) - low) / (high - low), 0, 1)
    return t * t * (3 - 2 * t)


def make(points, faces, material=None, name="part"):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(points).tolist(), [], [list(map(int, face)) for face in faces])
    build = bmesh.new()
    build.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(build, faces=build.faces)
    build.to_mesh(mesh)
    build.free()
    item = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(item)
    if material:
        mesh.materials.append(material)
    return item


def coords(item):
    flat = np.empty(len(item.data.vertices) * 3)
    item.data.vertices.foreach_get("co", flat)
    return to_game(flat.reshape(-1, 3))


def set_coords(item, points):
    item.data.vertices.foreach_set("co", to_blender(points).ravel())
    item.data.update()


def push_out(item, distance):
    """Moves every point outward along the surface."""
    normals = np.array([vertex.normal[:] for vertex in item.data.vertices])
    set_coords(item, coords(item) + to_game(normals) * distance)
    return item


def copy(item, material):
    other = item.copy()
    other.data = item.data.copy()
    bpy.context.scene.collection.objects.link(other)
    other.data.materials.clear()
    other.data.materials.append(material)
    return other


def edges_of(item):
    edges = np.empty(len(item.data.edges) * 2, int)
    item.data.edges.foreach_get("vertices", edges)
    return edges.reshape(-1, 2)


def spread(edges, values, rounds, strength=0.5, mask=None):
    """Averages values with their neighbours. Smooths shapes and bone weights."""
    values = np.array(values, float)
    count = np.zeros(len(values))
    np.add.at(count, edges[:, 0], 1)
    np.add.at(count, edges[:, 1], 1)
    count = np.maximum(count, 1)
    share = strength if mask is None else strength * np.asarray(mask, float)
    if values.ndim == 2:
        count = count[:, None]
        share = share if np.isscalar(share) else share[:, None]
    for _ in range(rounds):
        total = np.zeros_like(values)
        np.add.at(total, edges[:, 0], values[edges[:, 1]])
        np.add.at(total, edges[:, 1], values[edges[:, 0]])
        values += (total / count - values) * share
    return values


def box(center, size, material=None, bevel=0.01, turn=0.0):
    """A block with softened edges. `turn` spins it around the upright axis."""
    corners = np.array([[x, y, z] for x in (-0.5, 0.5) for y in (-0.5, 0.5) for z in (-0.5, 0.5)]) * size
    faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
    x, y, z = corners.T
    turned = np.stack([x * np.cos(turn) + z * np.sin(turn), y, -x * np.sin(turn) + z * np.cos(turn)], 1)
    item = make(turned + center, faces, material)
    if bevel:
        modify(item, "BEVEL", width=min(bevel, min(size) * 0.45), segments=1)
    return item


def smooth(item, rounds, strength=0.5, mask=None):
    set_coords(item, spread(edges_of(item), coords(item), rounds, strength, mask))
    return item


class Surface:
    """Rings of [y, half width, half depth, z offset], bottom to top."""

    def __init__(self, rings, power=2.0):
        self.rings = np.array([list(ring) + [0] * (4 - len(ring)) for ring in rings], float)
        self.power = power

    def at(self, y):
        return [np.interp(y, self.rings[:, 0], self.rings[:, k]) for k in (1, 2, 3)]

    def point(self, angle, y, outward=0.0, profile=None):
        width, depth, z = self.at(y if profile is None else profile)
        c, s = np.cos(angle), np.sin(angle)
        e = 2 / self.power
        return np.stack(np.broadcast_arrays(np.sign(c) * np.abs(c) ** e * (width + outward), y, z + np.sign(s) * np.abs(s) ** e * (depth + outward)), -1)

    def front(self, x, y):
        width, depth, z = self.at(y)
        return z + depth * np.maximum(0, 1 - np.abs(np.asarray(x) / width) ** self.power) ** (1 / self.power)


def tube(rows, material=None, bottom=True, top=True, name="tube"):
    rows = [np.asarray(row, float) for row in rows]
    sides = len(rows[0])
    faces = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) * sides + (j + 1) % sides, (i + 1) * sides + j) for i in range(len(rows) - 1) for j in range(sides)]
    if bottom:
        faces.append(tuple(range(sides)))
    if top:
        faces.append(tuple(range((len(rows) - 1) * sides, len(rows) * sides)))
    return make(np.concatenate(rows), faces, material, name)


def circle(sides):
    return np.arange(sides) / sides * np.pi * 2


def loft(rings, material=None, sides=20, power=2.0, **caps):
    surface = Surface(rings, power)
    return tube([surface.point(circle(sides), ring[0]) for ring in rings], material, **caps)


def along(path, radii, material=None, sides=10, flat=1.0, **caps):
    """A tube that follows a path. `flat` squeezes its thickness."""
    path = np.asarray(path, float)
    tangents = np.gradient(path, axis=0)
    rows = []
    for point, tangent, radius in zip(path, tangents, radii):
        tangent = tangent / np.linalg.norm(tangent)
        helper = np.array([0, 0, 1.0]) if abs(tangent[2]) < 0.9 else np.array([1.0, 0, 0])
        across = np.cross(tangent, helper)
        across /= np.linalg.norm(across)
        up = np.cross(across, tangent)
        a = circle(sides)[:, None]
        rows.append(point + radius * (np.cos(a) * across + np.sin(a) * up * flat))
    return tube(rows, material, **caps)


def ball(center, size, material=None, segments=20, rings=12):
    size = np.broadcast_to(np.asarray(size, float), 3)
    v = np.linspace(-np.pi / 2, np.pi / 2, rings + 1)[1:-1]
    a = circle(segments)
    rows = [np.stack([np.cos(a) * np.cos(t), np.full(segments, np.sin(t)), np.sin(a) * np.cos(t)], 1) * size + center for t in v]
    points = np.concatenate(rows + [[np.array(center) - [0, size[1], 0], np.array(center) + [0, size[1], 0]]])
    n = len(rows) * segments
    faces = [(i * segments + j, i * segments + (j + 1) % segments, (i + 1) * segments + (j + 1) % segments, (i + 1) * segments + j) for i in range(len(rows) - 1) for j in range(segments)]
    faces += [(n, (j + 1) % segments, j) for j in range(segments)]
    faces += [(n + 1, (len(rows) - 1) * segments + j, (len(rows) - 1) * segments + (j + 1) % segments) for j in range(segments)]
    return make(points, faces, material)


def move(item, change):
    """Applies a function to all points."""
    set_coords(item, change(coords(item)))
    return item


def mirrored(item):
    copy = bpy.data.objects.new(item.name, item.data.copy())
    bpy.context.scene.collection.objects.link(copy)
    set_coords(copy, coords(copy) * [-1, 1, 1])
    copy.data.flip_normals()
    return copy


def join(items, name="part"):
    """Joins objects and keeps their materials."""
    materials, points, faces, slots, soft = [], [], [], [], []
    offset = 0
    for item in items:
        points.append(coords(item))
        for polygon in item.data.polygons:
            faces.append([v + offset for v in polygon.vertices])
            material = item.data.materials[polygon.material_index] if item.data.materials else None
            if material not in materials:
                materials.append(material)
            slots.append(materials.index(material))
            soft.append(polygon.use_smooth)
        offset += len(item.data.vertices)
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(to_blender(np.concatenate(points)).tolist(), [], faces)
    for material in materials:
        if material:
            mesh.materials.append(material)
    mesh.polygons.foreach_set("material_index", slots)
    mesh.polygons.foreach_set("use_smooth", soft)
    # Sharp edges survive the join.
    sharp, offset = [], 0
    for item in items:
        for edge in item.data.edges:
            if edge.use_edge_sharp:
                sharp.append(tuple(sorted(v + offset for v in edge.vertices)))
        offset += len(item.data.vertices)
    sharp = set(sharp)
    mesh.update()
    for edge in mesh.edges:
        if tuple(sorted(edge.vertices)) in sharp:
            edge.use_edge_sharp = True
    for item in items:
        remove(item)
    joined = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(joined)
    return joined


def remove(item):
    mesh = item.data
    bpy.data.objects.remove(item)
    if mesh.users == 0:
        bpy.data.meshes.remove(mesh)


def modify(item, kind, **settings):
    modifier = item.modifiers.new(kind, kind)
    for key, value in settings.items():
        setattr(modifier, key, value)
    bpy.context.view_layer.update()
    mesh = bpy.data.meshes.new_from_object(item.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    item.modifiers.clear()
    old, item.data = item.data, mesh
    bpy.data.meshes.remove(old)
    return item


def fuse(items, voxel, material=None, rounds=5):
    """Melts closed parts into one skin."""
    item = join(items)
    modify(item, "REMESH", mode="VOXEL", voxel_size=voxel)
    item.data.materials.clear()
    if material:
        item.data.materials.append(material)
    return smooth(item, rounds)


def cut(item, cutter):
    whole = item.data.copy()
    for _ in range(5):
        modify(item, "BOOLEAN", operation="DIFFERENCE", solver="EXACT", object=cutter)
        # Now and then the cut swallows nearly everything. A nudge helps.
        if len(item.data.polygons) > len(whole.polygons) * 0.3:
            break
        item.data = whole.copy()
        move(cutter, lambda p: p + np.array([0.7, 1.1, 0.9]) * 0.0003)
    else:
        raise RuntimeError(f"Could not cut {item.name}")
    bpy.data.meshes.remove(whole)
    remove(cutter)
    return item


def lighten(item, triangles):
    item.data.calc_loop_triangles()
    return modify(item, "DECIMATE", ratio=min(1, triangles / len(item.data.loop_triangles)))


def shade(item, degrees):
    item.data.shade_smooth()
    if degrees < 180:
        item.data.set_sharp_from_angle(angle=np.radians(degrees))
    return item


def wrinkle(points, scale, seed):
    return np.array([noise.noise((p[0] * scale[0] + seed, p[1] * scale[1], p[2] * scale[2])) for p in points])
