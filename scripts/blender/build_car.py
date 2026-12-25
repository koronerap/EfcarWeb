"""Creates the first version of the car, art/car.blend.

blender --background --python scripts/blender/build_car.py

Every part that can be swapped is an object called <slot>_<variant>, such as
hood_vented. All panels are cut from one body shape, so every variant of a slot
fits. An existing car.blend is never replaced without --replace."""
import json
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
from shapes import *  # noqa: E402,F403

HALF_WIDTH = 0.88
HALF_LENGTH = 2.12
AXLES = (1.3, -1.25)
WHEEL_X, WHEEL_RADIUS, WHEEL_WIDTH = 0.75, 0.32, 0.22
ARCH = 0.385
ARCH_FRONT = AXLES[0] + ARCH + 0.03  # Nothing behind the bumper reaches into the wheel arch.
GAP = 0.007  # Between two panels. The cut edges are dark, so panel lines stay dark.
REAR = -HALF_LENGTH - 0.6
FRONT = HALF_LENGTH + 0.6


# ---------------------------------------------------------------- Tools

def curve(knots):
    """A smooth line through [position, value] pairs."""
    x, y = np.array(sorted(knots), float).T
    slope = np.gradient(y, x)

    def at(value):
        value = np.clip(value, x[0], x[-1])
        i = np.clip(np.searchsorted(x, value, side="right") - 1, 0, len(x) - 2)
        h = x[i + 1] - x[i]
        t = (value - x[i]) / h
        return (2 * t**3 - 3 * t**2 + 1) * y[i] + (t**3 - 2 * t**2 + t) * h * slope[i] + (-2 * t**3 + 3 * t**2) * y[i + 1] + (t**3 - t**2) * h * slope[i + 1]

    return at


def rounded_box(half, radius, counts, extra=((), (), ())):
    """A box around the origin with round edges and an even grid on its sides."""
    half, radius = np.array(half, float), np.broadcast_to(np.array(radius, float), 3)
    lines = []
    for h, r, n, more in zip(half, radius, counts, extra):
        inner = np.unique(np.concatenate([np.linspace(-(h - r), h - r, n), more]).round(6))
        bend = np.tan(np.radians(np.array([9, 18, 27, 36, 45]))) * r
        lines.append(np.concatenate([(-(h - r) - bend)[::-1], inner, h - r + bend]))
    points, faces, known = [], [], {}

    def add(p):
        key = tuple(np.round(p, 6))
        if key not in known:
            known[key] = len(points)
            points.append(p)
        return known[key]

    for axis in range(3):
        a, b = [k for k in range(3) if k != axis]
        for sign in (-1, 1):
            grid = np.empty((len(lines[a]), len(lines[b])), int)
            for i, u in enumerate(lines[a]):
                for j, v in enumerate(lines[b]):
                    p = np.zeros(3)
                    p[axis], p[a], p[b] = sign * half[axis], u, v
                    grid[i, j] = add(p)
            faces += [(grid[i, j], grid[i + 1, j], grid[i + 1, j + 1], grid[i, j + 1]) for i in range(grid.shape[0] - 1) for j in range(grid.shape[1] - 1)]
    points = np.array(points)
    inner = np.clip(points, -(half - radius), half - radius)
    way = (points - inner) / radius
    way /= np.linalg.norm(way, axis=1)[:, None]
    return inner + way * radius, faces


def outline(points, radius=0.0, grow=0.0):
    """A polygon with round corners, optionally larger on every side."""
    points = np.array(points, float)
    x, y = points.T
    if np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) < 0:
        points = points[::-1]
    after, before = np.roll(points, -1, 0) - points, points - np.roll(points, 1, 0)
    after /= np.linalg.norm(after, axis=1)[:, None]
    before /= np.linalg.norm(before, axis=1)[:, None]
    if grow:
        n1, n2 = np.stack([before[:, 1], -before[:, 0]], 1), np.stack([after[:, 1], -after[:, 0]], 1)
        points = points + (n1 + n2) / (1 + np.sum(n1 * n2, 1))[:, None] * grow
    if not radius:
        return points
    rows = []
    for i, p in enumerate(points):
        limit = min(np.linalg.norm(points[(i + 1) % len(points)] - p), np.linalg.norm(points[i - 1] - p)) * 0.45
        r = min(radius, limit)
        a, b = p - before[i] * r, p + after[i] * r
        rows += [(1 - t) ** 2 * a + 2 * t * (1 - t) * p + t * t * b for t in np.linspace(0, 1, 5)]
    return np.array(rows)


def prism(points, axis, low, high, material=None):
    """Stretches an outline. Outlines are (z, y) for x, (x, z) for y and (x, y) for z."""
    order = {"x": (2, 1, 0), "y": (0, 2, 1), "z": (0, 1, 2)}[axis]
    rows = []
    for at in (low, high):
        row = np.empty((len(points), 3))
        row[:, order[0]], row[:, order[1]], row[:, order[2]] = points[:, 0], points[:, 1], at
        rows.append(row)
    return tube(rows, material)


def measure(mesh):
    """Volume and the number of edges that leave the shape open."""
    build = bmesh.new()
    build.from_mesh(mesh)
    result = build.calc_volume(), sum(1 for edge in build.edges if not edge.is_manifold)
    build.free()
    return result


def combine(item, other, how, keep=False):
    before, taken = measure(item.data)[0], measure(other.data)[0]
    modifier = item.modifiers.new("cut", "BOOLEAN")
    modifier.operation, modifier.solver, modifier.object, modifier.material_mode = how, "EXACT", other, "TRANSFER"
    for attempt in range(8):
        # Shapes that defeat the first solver usually work with the other one.
        modifier.solver = "EXACT" if attempt % 4 < 2 else "MANIFOLD"
        bpy.context.view_layer.update()
        mesh = bpy.data.meshes.new_from_object(item.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        after, holes = measure(mesh)
        possible = after > max(1e-7, before - taken - 1e-5) if how == "DIFFERENCE" else 1e-7 < after <= min(before, taken) + 1e-5
        if possible and not holes:
            break
        # Points that lie exactly on each other can break the result. A nudge helps.
        move(other, lambda p: p + np.array([0.7, 1.1, 0.9]) * 0.0002)
    else:
        raise RuntimeError(f"Could not cut {item.name}: volumes {before:.6f} and {taken:.6f} gave {after:.6f} with {holes} open edges")
    item.modifiers.clear()
    old, item.data = item.data, mesh
    bpy.data.meshes.remove(old)
    if not keep:
        remove(other)
    return item


def minus(item, *others, **options):
    for other in others:
        combine(item, other, "DIFFERENCE", **options)
    return item


def overlap(item, other):
    return combine(item, other, "INTERSECT")


def clone(item):
    other = item.copy()
    other.data = item.data.copy()
    bpy.context.scene.collection.objects.link(other)
    return other


def finish(item, name, degrees=32, edge=0.0035):
    """Softens the cut edges so they catch the light."""
    build = bmesh.new()
    build.from_mesh(item.data)
    bmesh.ops.remove_doubles(build, verts=build.verts, dist=0.0004)
    bmesh.ops.dissolve_degenerate(build, edges=build.edges, dist=0.0004)
    build.to_mesh(item.data)
    build.free()
    if edge:
        modify(item, "BEVEL", width=edge, segments=1, limit_method="ANGLE", angle_limit=np.radians(48), use_clamp_overlap=True)
    shade(item, degrees)
    item.name = item.data.name = name
    return item


def both(items):
    return items + [mirrored(item) for item in items]


def turned(item, turn=0.0, at=(0, 0, 0), tilt=0.0):
    """Tilts around the x axis, spins around the upright axis, then moves."""
    def change(p):
        c, s = np.cos(tilt), np.sin(tilt)
        p = np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * s, p[:, 1] * s + p[:, 2] * c], 1)
        c, s = np.cos(turn), np.sin(turn)
        return np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], -p[:, 0] * s + p[:, 2] * c], 1) + at
    return move(item, change)


def lathe(profile, material, sides=40, axis="x", closed=True):
    """Spins [distance along the axis, radius] pairs around the axis."""
    a = circle(sides)
    rows = []
    for along_axis, radius in profile:
        ring = [np.full(sides, along_axis), np.cos(a) * radius, np.sin(a) * radius]
        rows.append(np.stack(ring if axis == "x" else [ring[1], ring[2], ring[0]], 1))
    return tube(rows, material, bottom=closed, top=closed)


def surface_finder(item):
    """Finds where a line along the car meets the shape, from the front or the back."""
    tree = BVHTree.FromPolygons([vertex.co[:] for vertex in item.data.vertices], [polygon.vertices[:] for polygon in item.data.polygons])

    def z_at(x, y, front=True):
        hit = tree.ray_cast((x, -9 if front else 9, y), (0, 1 if front else -1, 0))[0]
        return -hit.y

    return z_at


# ---------------------------------------------------------------- Body shape

TOP = curve([(-2.12, 0.875), (-1.85, 0.905), (-1.4, 0.905), (-0.8, 0.875), (0.2, 0.865), (0.95, 0.855), (1.4, 0.8), (1.8, 0.712), (2.12, 0.625)])
BOTTOM = curve([(-2.12, 0.3), (-1.7, 0.235), (-1.2, 0.18), (0, 0.17), (1.3, 0.175), (2.12, 0.19)])
PLAN = curve([(-2.12, 0.92), (-1.75, 0.965), (-1.25, 0.99), (0, 0.965), (1.0, 0.975), (1.5, 0.965), (2.12, 0.885)])
SIDE = curve([(0, 0.945), (0.12, 0.975), (0.36, 0.985), (0.62, 1.0), (0.8, 0.98), (1, 0.93)])
CREASE = 0.7  # Height share of the line along the doors.


def body_shape(material):
    half = np.array([HALF_WIDTH, 0.3, HALF_LENGTH])
    points, faces = rounded_box(half, (0.085, 0.075, 0.1), (17, 11, 57), ((), [(CREASE - 0.5) * 0.6, (CREASE - 0.55) * 0.6], ()))
    x, y, z = points.T
    v = y / 0.6 + 0.5
    u = np.abs(x) / HALF_WIDTH
    low, high = BOTTOM(z), TOP(z)
    height = low + (high - low) * v
    upper = smoothstep(0.55, 1, v)
    height += 0.04 * (1 - u**2) * upper
    # Front wings stand a little higher than the hood.
    height += 0.02 * np.exp(-(((z - 1.2) / 0.55) ** 2)) * np.exp(-(((u - 0.86) / 0.14) ** 2)) * upper
    width = HALF_WIDTH * PLAN(z) * SIDE(v)
    # Sharp line along the doors, fading out over the wheels.
    width -= 0.02 * smoothstep(CREASE - 0.05, CREASE + 0.001, v) * smoothstep(1.02, CREASE, v) * smoothstep(1.7, 1.0, np.abs(z))
    side = smoothstep(0.75, 1, u)
    for axle in AXLES:
        reach = np.hypot(height - WHEEL_RADIUS, z - axle)
        width += side * 0.034 * smoothstep(0.66, 0.4, reach)
    length = z.copy()
    nose, tail = smoothstep(1.1, 2.12, z), smoothstep(-1.3, -2.12, z)
    length -= nose * (0.2 * u**2.7 + 0.13 * smoothstep(0.45, 1.05, v) + 0.05 * smoothstep(0.3, 0, v))
    length += tail * (0.11 * u**3 + 0.07 * smoothstep(0.55, 0, v) + 0.012 * smoothstep(0.75, 1, v))
    return make(np.stack([np.sign(x) * u * width, height, length], 1), faces, material, "shell")


ROOF_FRONT = curve([(0, 1.02), (0.3, 0.77), (0.6, 0.5), (0.85, 0.255), (1, 0.09)])
ROOF_REAR = curve([(0, -1.76), (0.3, -1.5), (0.6, -1.2), (0.85, -0.93), (1, -0.72)])
CABIN_LOW, CABIN_HIGH = 0.8, 1.245


def cabin_shape(material, grow=0.0):
    points, faces = rounded_box((1, 0.5, 1), (0.13, 0.12, 0.09), (17, 13, 25))
    x, y, z = points.T
    v = y + 0.5
    width = 0.765 - 0.2 * v + 0.028 * np.sin(np.pi * np.clip(v, 0, 1))
    front, rear = ROOF_FRONT(v), ROOF_REAR(v)
    share = (z + 1) / 2
    length = rear + (front - rear) * share
    width = width * (1 - 0.13 * smoothstep(0.45, 0, share) * 1.0 - 0.03 * smoothstep(0.8, 1, share))
    length -= 0.11 * x**2 * smoothstep(0.5, 1, share)
    length += 0.09 * x**2 * smoothstep(0.5, 0, share)
    height = CABIN_LOW + (CABIN_HIGH - CABIN_LOW) * v + smoothstep(0.5, 1, v) * (0.022 * (1 - x**2) - 0.018 * z**2)
    item = make(np.stack([x * width, height, length], 1), faces, material, "cabin")
    return push_out(item, grow) if grow else item


def window_shapes(material):
    """What the windows cut out of the cabin: windscreen, rear and both rows at the sides."""
    return [
        prism(outline([(-0.655, 0.87), (0.655, 0.87), (0.505, 1.205), (-0.505, 1.205)], 0.04), "z", 0.02, 2, material),
        prism(outline([(-0.535, 0.957), (0.535, 0.957), (0.43, 1.195), (-0.43, 1.195)], 0.05), "z", -2, -0.6, material),
        prism(outline([(0.67, 0.89), (0.38, 1.04), (0.07, 1.182), (-0.43, 1.19), (-0.47, 0.895)], 0.03), "x", -2, 2, material),
        prism(outline([(-0.525, 0.897), (-0.485, 1.188), (-0.72, 1.165), (-1.17, 0.945), (-1.17, 0.915)], 0.03), "x", -2, 2, material),
    ]


# Outlines of the panels.
BUMPER_FRONT = [(1.45, 0), (1.45, 0.47), (1.78, 0.5), (2.02, 0.525), (FRONT, 0.535), (FRONT, 0)]
BUMPER_REAR = [(-1.4, 0), (-1.4, 0.5), (-1.75, 0.53), (REAR, 0.55), (REAR, 0)]
SKIRT = [(-1.0, 0), (-1.0, 0.27), (1.05, 0.27), (1.05, 0)]
DOOR = [(0.83, 0.285), (0.86, 0.7), (0.76, 1.0), (-0.5, 1.0), (-0.53, 0.62), (-0.46, 0.285)]
HOOD = [(-0.655, 0.86), (-0.62, 1.5), (-0.5, 1.93), (0.5, 1.93), (0.62, 1.5), (0.655, 0.86)]
TRUNK = [(-0.56, REAR), (-0.56, -1.5), (0.56, -1.5), (0.56, REAR)]
HEADLIGHT = [(0.47, 0.552), (0.5, 0.632), (0.86, 0.685), (0.86, 0.575)]
TAILLIGHT = [(0.42, 0.672), (0.42, 0.79), (0.95, 0.79), (0.95, 0.655)]


LIGHT_FRONT = (1.66, FRONT)
LIGHT_REAR = (REAR, -1.84)


def lamp_depth(region, step):
    """Keeps the hidden ends of lamp parts from lying on each other."""
    low, high = region
    return (low, high - 0.004 * step) if high < 0 else (low + 0.004 * step, high)


def flip(points):
    return [(-x, y) for x, y in points]


def wells(material, extra=0.0):
    items = []
    for z in AXLES:
        for side in (1, -1):
            a = np.linspace(0, np.pi, 25)
            r = ARCH + extra
            arch = np.stack([z + np.cos(a) * r, 0.335 + np.sin(a) * r], 1)
            arch = np.concatenate([arch, [[z - r, -0.1], [z + r, -0.1]]])
            near, far = 0.45 - extra, 1.3
            items.append(prism(arch, "x", min(side * near, side * far), max(side * near, side * far), material))
    return items


# ---------------------------------------------------------------- Parts

class Car:
    def __init__(self, m):
        self.m = m
        skin = body_shape(m["paint"])
        self.z_at = surface_finder(skin)
        remove(skin)
        self.shell = minus(body_shape(m["paint"]), *wells(m["trim"]))

    def panel(self, *regions):
        item = clone(self.shell)
        for region in regions:
            overlap(item, region)
        return item

    def inset(self, depth, material):
        """The same shape, a little further in."""
        half = np.array([HALF_WIDTH, 0.35, HALF_LENGTH])
        middle = np.array([0, 0.52, 0])
        return move(body_shape(material), lambda p: (p - middle) * (1 - depth / half) + middle)

    def body(self):
        m = self.m
        lower = clone(self.shell)
        minus(
            lower,
            prism(outline(BUMPER_FRONT), "x", -2, 2, m["trim"]),
            prism(outline(BUMPER_REAR), "x", -2, 2, m["trim"]),
            prism(outline(SKIRT), "x", -2, 2, m["trim"]),
            prism(outline(DOOR, 0.05), "x", -2, 2, m["trim"]),
            prism(outline(HOOD, 0.05), "y", 0.5, 2, m["trim"]),
            prism(outline(TRUNK, 0.04), "y", 0.63, 2, m["trim"]),
        )
        for shape, low, high in ((HEADLIGHT, *LIGHT_FRONT), (TAILLIGHT, *LIGHT_REAR)):
            for points in (shape, flip(shape)):
                minus(lower, prism(outline(points, 0.025), "z", low, high, m["trim"]))
        door = self.panel(prism(outline(DOOR, 0.05, -GAP), "x", -2, 2, m["trim"]))
        trunk = self.panel(prism(outline(TRUNK, 0.04, -GAP), "y", 0.63 + GAP, 2, m["trim"]))
        for points in (TAILLIGHT, flip(TAILLIGHT)):
            minus(trunk, prism(outline(points, 0.025), "z", *LIGHT_REAR, m["trim"]))

        # Dark filling behind every gap.
        core = self.inset(0.11, m["trim"])
        core = lighten(minus(core, *wells(m["trim"], 0.02)), 1200)

        frame = cabin_shape(m["paint"])
        minus(frame, *window_shapes(m["trim"]))
        glass = cabin_shape(m["glass"], -0.009)

        details = []
        # Wipers rest on the lower edge of the windscreen.
        glass_z = surface_finder(glass)
        for x in (-0.4, 0.06):
            path = [[at, y, glass_z(at, y) + 0.008] for at, y in zip(np.linspace(x, x + 0.4, 6), np.linspace(0.9, 0.93, 6))]
            details.append(along(path, [0.0055] * 6, m["trim"], 6))
        # Door handles.
        details += both([box([0.858, 0.735, -0.36], [0.03, 0.028, 0.15], m["trim"], 0.008)])
        parts = [finish(item, "panel") for item in (lower, door, trunk)] + [finish(frame, "frame", 30, 0.003), shade(core, 40), shade(glass, 40)]
        return join(parts + [flat_shade(item) for item in details], "body_stock")

    def headlights(self, name, smoked):
        m = self.m
        parts = []
        for points in (HEADLIGHT, flip(HEADLIGHT)):
            back = overlap(self.inset(0.045, m["trim"]), prism(outline(points, 0.025, -0.001), "z", *lamp_depth(LIGHT_FRONT, 1), m["trim"]))
            parts.append(shade(back, 40))
        lamps = []
        for x, y, r in ((0.565, 0.594, 0.032), (0.665, 0.61, 0.032)):
            z = self.z_at(x, y) - 0.022
            lamps.append(shade(turned(lathe([(-0.05, r + 0.008), (0.012, r + 0.008), (0.012, r - 0.001), (0.004, r - 0.001)], m["metal"], 22, "z"), 0.2, [x, y, z], -0.5), 40))
            lamps.append(shade(turned(lathe([(0.0, r - 0.003), (0.011, r - 0.004), (0.02, r * 0.6), (0.023, r * 0.15)], m["headlight"], 22, "z"), 0.2, [x, y, z], -0.5), 60))
        lamps.append(shade(overlap(self.inset(0.026, m["signal"]), prism(outline([(0.712, 0.6), (0.712, 0.65), (0.76, 0.657), (0.76, 0.6)], 0.012), "z", *lamp_depth(LIGHT_FRONT, 2), m["signal"])), 40))
        if not smoked:
            brow = overlap(self.inset(0.022, m["headlight"]), prism(outline([(0.515, 0.629), (0.515, 0.6345), (0.735, 0.667), (0.735, 0.657)], 0.0), "z", *lamp_depth(LIGHT_FRONT, 3), m["headlight"]))
            lamps.append(shade(brow, 40))
        return join(parts + both(lamps), name)

    def taillights(self, name):
        m = self.m
        parts = []
        for points in (TAILLIGHT, flip(TAILLIGHT)):
            back = overlap(self.inset(0.03, m["trim"]), prism(outline(points, 0.025, -0.001), "z", *lamp_depth(LIGHT_REAR, 4), m["trim"]))
            parts.append(shade(back, 40))
        inner = [(0.44, 0.69), (0.44, 0.775), (0.585, 0.775), (0.585, 0.688)]
        outer = [(0.605, 0.687), (0.605, 0.775), (0.752, 0.775), (0.752, 0.682)]
        for points in (inner, outer, flip(inner), flip(outer)):
            lens = overlap(self.inset(0.012, m["taillight"]), prism(outline(points, 0.02), "z", *lamp_depth(LIGHT_REAR, 5), m["taillight"]))
            minus(lens, prism(outline(points, 0.012, -0.022), "z", *lamp_depth(LIGHT_REAR, 6), m["trim"])) if points in (outer, flip(outer)) else None
            parts.append(shade(lens, 40))
        # The middle of the outer ring glows as well, with a dark line around it.
        for points in (outer, flip(outer)):
            parts.append(shade(overlap(self.inset(0.016, m["taillight"]), prism(outline(points, 0.008, -0.032), "z", *lamp_depth(LIGHT_REAR, 7), m["taillight"])), 40))
        return join(parts, name)

    def hood(self, name, vented):
        m = self.m
        item = self.panel(prism(outline(HOOD, 0.05, -GAP), "y", 0.5, 2, m["trim"]))
        for points in (HEADLIGHT, flip(HEADLIGHT)):
            minus(item, prism(outline(points, 0.025), "z", *LIGHT_FRONT, m["trim"]))
        extras = []
        if vented:
            for x in (-0.27, 0.27):
                hole = [(x - 0.13, 1.15), (x - 0.115, 1.52), (x + 0.115, 1.52), (x + 0.13, 1.15)]
                minus(item, prism(outline(hole, 0.03), "y", 0.6, 2, m["trim"]))
                floor = overlap(self.inset(0.07, m["trim"]), prism(outline(hole, 0.03, -0.001), "y", 0.55, 2, m["trim"]))
                extras.append(shade(floor, 40))
                for z in np.linspace(1.2, 1.47, 5):
                    slat = box([0, 0, 0], [0.232 - (z - 1.2) * 0.06, 0.008, 0.07], m["trim"], 0.002)
                    extras.append(flat_shade(turned(slat, 0, [x, TOP(z) + 0.04 * (1 - (x / 0.88) ** 2) - 0.044, z], 0.4)))
        return join([finish(item, name)] + extras, name)

    def front_bumper(self, name, aero):
        m = self.m
        item = self.panel(prism(outline(BUMPER_FRONT, 0, -GAP), "x", -2, 2, m["trim"]))
        if aero:
            mouth = [(-0.5, 0.235), (-0.44, 0.45), (0.44, 0.45), (0.5, 0.235)]
            cheek = [(0.57, 0.24), (0.55, 0.43), (0.74, 0.46), (0.78, 0.26)]
        else:
            mouth = [(-0.42, 0.25), (-0.36, 0.39), (0.36, 0.39), (0.42, 0.25)]
            cheek = [(0.53, 0.265), (0.51, 0.375), (0.7, 0.395), (0.73, 0.28)]
        parts = []
        for points in (mouth, cheek, flip(cheek)):
            minus(item, prism(outline(points, 0.035), "z", ARCH_FRONT, FRONT, m["trim"]))
            back = overlap(self.inset(0.075, m["trim"]), prism(outline(points, 0.035, -0.001), "z", ARCH_FRONT, FRONT, m["trim"]))
            parts.append(shade(back, 40))
        rows = np.linspace(mouth[0][1], mouth[1][1], 6)[1:-1]
        for y in rows:
            half = np.interp(y, [mouth[0][1], mouth[1][1]], [mouth[3][0], mouth[2][0]]) + 0.004
            strip = overlap(self.inset(0.035, m["trim"]), prism(outline([(-half, y - 0.006), (half, y - 0.006), (half, y + 0.006), (-half, y + 0.006)]), "z", 1.9, FRONT, m["trim"]))
            parts.append(shade(strip, 40))
        if not aero:
            for side in (1, -1):
                parts.append(shade(turned(lathe([(-0.06, 0.038), (0, 0.038), (0.006, 0.03), (0.009, 0.01)], m["signal"], 18, "z"), side * 0.25, [side * 0.615, 0.33, 1.925]), 40))
        # Splitter under the bumper, following its outline from above.
        reach = 0.075 if aero else 0.025
        x = np.linspace(-0.79, 0.79, 25)
        edge = 2.075 - 0.2 * np.abs(x / HALF_WIDTH) ** 2.7 + reach
        plate = np.concatenate([np.stack([x, edge], 1), [[0.74, 1.72], [-0.74, 1.72]]])
        parts.append(finish(prism(plate, "y", 0.158 if aero else 0.166, 0.184, m["trim"]), "splitter", 30, 0.004))
        return join([finish(item, name)] + parts, name)

    def rear_bumper(self, name, aero):
        m = self.m
        item = self.panel(prism(outline(BUMPER_REAR, 0, -GAP), "x", -2, 2, m["trim"]))
        parts = []
        if aero:
            opening = [(-0.62, 0.2), (-0.54, 0.4), (0.54, 0.4), (0.62, 0.2)]
        else:
            opening = [(-0.6, 0.2), (-0.56, 0.345), (0.56, 0.345), (0.6, 0.2)]
        minus(item, prism(outline(opening, 0.03), "z", REAR, -1.7, m["trim"]))
        back = overlap(self.inset(0.05, m["trim"]), prism(outline(opening, 0.03, -0.001), "z", REAR, -1.7, m["trim"]))
        parts.append(shade(back, 40))
        fins = (-0.24, -0.12, 0, 0.12, 0.24) if aero else (-0.2, 0, 0.2)
        for x in fins:
            depth = 0.09 if aero else 0.0
            fin = prism(outline([(-1.75, 0.2), (-2.0 - depth, 0.215), (-2.03 - depth * 0.6, 0.395 if aero else 0.34), (-1.75, 0.395 if aero else 0.34)], 0.01), "x", x - 0.006, x + 0.006, m["trim"])
            parts.append(flat_shade(fin))
        # Reflectors.
        for side in (1, -1):
            strip = [(side * 0.63, 0.425), (side * 0.63, 0.45), (side * 0.78, 0.45), (side * 0.78, 0.425)]
            parts.append(shade(overlap(self.inset(-0.003, m["reflector"]), prism(outline(strip, 0.006), "z", REAR, -1.7, m["reflector"])), 40))
        return join([finish(item, name)] + parts, name)

    def skirts(self, name, aero):
        m = self.m
        parts = [finish(self.panel(prism(outline(SKIRT, 0, -GAP), "x", -2, 2, m["trim"])), name)]
        if aero:
            z = np.array([-0.85, -0.78, 0.8, 0.88])
            blade = np.concatenate([np.stack([[0.86, 0.94, 0.925, 0.85], z], 1), [[0.7, 0.88], [0.7, -0.85]]])
            plate = finish(prism(blade, "y", 0.15, 0.166, m["trim"]), "blade", 30, 0.004)
            wing = prism(outline([(-0.84, 0.16), (-0.84, 0.25), (-0.76, 0.25), (-0.62, 0.16)], 0.01), "x", 0.915, 0.925, m["trim"])
            parts += both([plate, flat_shade(wing)])
        return join(parts, name)

    def mirrors(self, name):
        m = self.m
        points, faces = rounded_box((0.095, 0.058, 0.06), 0.04, (3, 3, 3))
        points = points * (1 - 0.28 * smoothstep(-0.02, 0.06, points[:, 2]))[:, None]
        points[:, 2] = np.where(points[:, 2] > 0, points[:, 2] / 0.72, points[:, 2])
        cap = shade(turned(make(points, faces, m["paint"]), -0.12, [0.865, 0.965, 0.6]), 60)
        points, faces = rounded_box((0.078, 0.042, 0.004), 0.0035, (2, 2, 2))
        face = shade(turned(make(points, faces, m["metal"]), -0.12, [0.872, 0.965, 0.54]), 40)
        arm = rod([0.7, 0.88, 0.62], [0.82, 0.935, 0.61], 0.016, m["trim"], 10)
        return join(both([cap, face, flat_shade(arm)]), name)

    def lip(self, name):
        x = np.linspace(-0.63, 0.63, 27)
        rows = []
        for value in x:
            u = abs(value) / HALF_WIDTH
            back = -HALF_LENGTH + 0.012 + 0.11 * u**3
            base = TOP(-2.0) + 0.04 * (1 - u**2)
            end = smoothstep(0.63, 0.5, abs(value))
            rows.append(np.array([[value, base - 0.03, back + 0.3], [value, base - 0.002 + 0.004, back + 0.27], [value, base + 0.02 + 0.03 * end, back + 0.09], [value, base + 0.02 + 0.055 * end, back - 0.03], [value, base + 0.01 + 0.042 * end, back - 0.035], [value, base - 0.02, back + 0.02]]))
        return finish(tube(rows, self.m["paint"]), name, 35, 0.003)

    def wing(self, name):
        m = self.m
        # Section of the blade: [z, y], nose first.
        section = np.array([(0.13, 0.0), (0.12, 0.013), (0.06, 0.024), (-0.04, 0.026), (-0.13, 0.046), (-0.132, 0.041), (-0.04, 0.008), (0.06, -0.008), (0.12, -0.009)])
        rows = []
        for value in np.linspace(-0.68, 0.68, 21):
            lift = 0.02 * (1 - (value / 0.68) ** 2)
            rows.append(np.stack([np.full(len(section), value), section[:, 1] + 1.095 + lift, section[:, 0] - 1.9], 1))
        parts = [finish(tube(rows, m["paint"]), "blade", 40, 0)]
        plate = prism(outline([(-1.74, 1.06), (-1.75, 1.125), (-2.05, 1.175), (-2.055, 1.05)], 0.02), "x", 0.68, 0.692, m["paint"])
        stand = prism(outline([(-1.72, 0.88), (-1.83, 1.113), (-1.92, 1.113), (-1.92, 0.88)], 0.01), "x", 0.4, 0.416, m["trim"])
        return join(parts + both([finish(plate, "plate", 30, 0.003), finish(stand, "stand", 30, 0.003)]), name)

    def exhaust(self, name, tips):
        m = self.m
        parts = []
        for x, r in tips:
            pipe = lathe([(-1.7, r * 0.8), (-1.98, r * 0.8), (-2.0, r), (-2.085, r * 1.04), (-2.09, r * 1.02), (-2.088, r * 0.88), (-1.99, r * 0.84)], m["pipe"], 24, "z", False)
            parts.append(shade(move(pipe, lambda p, x=x: p + [x, 0.255, 0]), 35))
            inside = lathe([(-1.985, r * 0.86), (-1.98, 0.001)], m["trim"], 24, "z", False)
            parts.append(move(inside, lambda p, x=x: p + [x, 0.255, 0]))
        item = join(parts, name)
        for i, (x, r) in enumerate(tips):
            # The game shows a flame of this size here.
            tip = bpy.data.objects.new(f"flame_{name}_{i}", None)
            tip.empty_display_size = 0.05
            bpy.context.scene.collection.objects.link(tip)
            tip.location = (x, 2.05, 0.255)
            tip.scale = (r * 1.2,) * 3
            tip.parent = item
        return item

    def plate(self, name):
        m = self.m
        board = finish(box([0, 0, 0], [0.46, 0.105, 0.012], m["plate"], 0), "board", 30, 0.004)
        text = bpy.data.curves.new("plate", "FONT")
        text.body, text.align_x, text.align_y, text.size, text.extrude = "EFCAR", "CENTER", "CENTER", 0.098, 0.0015
        text.space_character = 1.25
        text.resolution_u = 3
        letters = bpy.data.objects.new("letters", text)
        bpy.context.scene.collection.objects.link(letters)
        mesh = bpy.data.meshes.new_from_object(letters.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        bpy.data.objects.remove(letters)
        flat_text = bpy.data.objects.new("letters", mesh)
        bpy.context.scene.collection.objects.link(flat_text)
        mesh.materials.clear()
        mesh.materials.append(m["trim"])
        raw = np.array([vertex.co[:] for vertex in mesh.vertices])
        middle = (raw.max(0) + raw.min(0)) / 2
        # The text is read from behind the car.
        set_coords(flat_text, np.stack([-(raw[:, 0] - middle[0]), raw[:, 1] - middle[1], -raw[:, 2] - 0.0085], 1))
        parts = [board, flat_shade(flat_text)]
        low, high = (self.z_at(0.2, y, False) for y in (0.41, 0.51))
        return turned(join(parts, name), 0, [0, 0.46, (low + high) / 2 - 0.006], np.arctan2(high - low, 0.1))


def rod(start, end, radius, material, sides=8):
    return along([start, np.add(start, end) / 2, end], [radius] * 3, material, sides)


def flat_shade(item):
    return shade(item, 30)


# Wheels sit around the origin, their outside looks to +x.

def tyre(m):
    r, w = WHEEL_RADIUS, WHEEL_WIDTH / 2
    profile = [(-w * 0.86, 0.232), (-w, 0.25), (-w * 1.04, 0.275), (-w * 0.97, 0.303), (-w * 0.82, r - 0.003)]
    for x in (-0.045, 0.0, 0.045):
        profile += [(x - 0.007, r), (x - 0.0045, r - 0.009), (x + 0.0045, r - 0.009), (x + 0.007, r)]
    profile += [(w * 0.82, r - 0.003), (w * 0.97, 0.303), (w * 1.04, 0.275), (w, 0.25), (w * 0.86, 0.232)]
    return shade(lathe(profile, m["tyre"], 48, "x", False), 40)


def barrel(m):
    w = WHEEL_WIDTH / 2
    profile = [(-w * 0.9, 0.234), (-w * 0.97, 0.24), (-w * 0.97, 0.228), (-w * 0.6, 0.212), (w * 0.3, 0.205), (w * 0.82, 0.222), (w * 0.99, 0.229), (w * 0.99, 0.241), (w * 0.9, 0.235)]
    return shade(lathe(profile, m["rim"], 48, "x", False), 35)


def spoke(m, angle, rows, material="rim"):
    """Rows of [radius, half width, outer x, thickness, sideways]."""
    c, s = np.cos(angle), np.sin(angle)
    rings = []
    for radius, half, x, thick, aside in rows:
        ring = []
        for across, depth in ((-half, thick), (-half * 0.72, 0), (half * 0.72, 0), (half, thick)):
            a, b = radius, across + aside
            ring.append([x - depth, a * c - b * s, a * s + b * c])
        rings.append(ring)
    return finish(tube(rings, m[material]), "spoke", 30, 0.002)


def hub(m):
    face = 0.062
    parts = [shade(lathe([(0.0, 0.066), (face - 0.004, 0.064), (face, 0.058), (face, 0.034), (face + 0.012, 0.031), (face + 0.014, 0.024), (face + 0.014, 0.001)], m["rim"], 30), 30)]
    for k in range(5):
        a = (k + 0.5) / 5 * np.pi * 2
        nut = lathe([(face - 0.004, 0.0065), (face + 0.007, 0.0065), (face + 0.009, 0.004)], m["metal"], 6)
        parts.append(flat_shade(move(nut, lambda p, a=a: p + [0, np.cos(a) * 0.046, np.sin(a) * 0.046])))
    return parts


def wheel_five(m):
    rows = [(0.045, 0.034, 0.066, 0.05, 0), (0.09, 0.028, 0.068, 0.045, 0), (0.16, 0.026, 0.084, 0.042, 0), (0.205, 0.03, 0.097, 0.05, 0), (0.236, 0.042, 0.1, 0.055, 0)]
    spokes = [spoke(m, k / 5 * np.pi * 2, rows) for k in range(5)]
    return join([tyre(m), barrel(m), *spokes, *hub(m)], "wheels_fiveSpoke")


def wheel_mesh(m):
    spokes = []
    for k in range(10):
        a = k / 10 * np.pi * 2
        spokes.append(spoke(m, a, [(0.045, 0.012, 0.064, 0.03, 0), (0.1, 0.0095, 0.07, 0.028, 0), (0.15, 0.0105, 0.08, 0.026, 0)]))
        for side in (1, -1):
            spokes.append(spoke(m, a, [(0.136, 0.0075, 0.0745, 0.022, side * 0.002), (0.18, 0.0075, 0.0868, 0.022, side * 0.021), (0.228, 0.009, 0.0985, 0.03, side * 0.036)]))
    return join([tyre(m), barrel(m), *spokes, *hub(m)], "wheels_mesh")


def brakes(m):
    disc = shade(lathe([(-0.012, 0.07), (-0.012, 0.158), (0.008, 0.158), (0.008, 0.07)], m["disc"], 40, "x", False), 30)
    bell = shade(lathe([(-0.02, 0.074), (0.02, 0.074), (0.024, 0.066), (0.024, 0.001)], m["metal"], 28), 30)
    a = np.linspace(-0.55, 0.55, 9)
    rings = [np.array([[-0.034, np.sin(t) * 0.108, -np.cos(t) * 0.108], [0.03, np.sin(t) * 0.108, -np.cos(t) * 0.108], [0.034, np.sin(t) * 0.15, -np.cos(t) * 0.15], [0.026, np.sin(t) * 0.176, -np.cos(t) * 0.176], [-0.034, np.sin(t) * 0.176, -np.cos(t) * 0.176]]) for t in a]
    caliper = finish(tube(rings, m["caliper"]), "caliper", 30, 0.003)
    return join([disc, bell, caliper], "brakes_stock")


def build(m):
    car = Car(m)
    car.body()
    car.headlights("headlights_stock", False)
    car.taillights("taillights_stock")
    car.hood("hood_stock", False)
    car.hood("hood_vented", True)
    car.front_bumper("frontBumper_stock", False)
    car.front_bumper("frontBumper_aero", True)
    car.rear_bumper("rearBumper_stock", False)
    car.rear_bumper("rearBumper_aero", True)
    car.skirts("skirts_stock", False)
    car.skirts("skirts_aero", True)
    car.mirrors("mirrors_stock")
    car.lip("spoiler_lip")
    car.wing("spoiler_wing")
    car.exhaust("exhaust_dual", [(0.42, 0.046), (-0.42, 0.046)])
    car.exhaust("exhaust_single", [(-0.42, 0.066)])
    car.plate("plate_stock")
    wheel_five(m)
    wheel_mesh(m)
    brakes(m)
    remove(car.shell)


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    target = ROOT / "art/car.blend"
    if target.exists() and "--replace" not in arguments:
        sys.exit(f"{target} exists and may hold manual work. Add --replace to start over.")
    bpy.ops.wm.read_factory_settings(use_empty=True)
    from build_character import paint_materials

    colors = json.loads((ROOT / "src/data/car.json").read_text(encoding="utf-8"))["colors"]
    build(paint_materials(colors))
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
    total = 0
    for item in bpy.data.objects:
        if item.type == "MESH":
            item.data.calc_loop_triangles()
            total += len(item.data.loop_triangles)
            print("PART", item.name, len(item.data.loop_triangles), "open edges", sum(1 for edge in item.data.edges if edge.is_loose))
    print("TOTAL", total)
