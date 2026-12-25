"""Adds more variants to art/car.blend and leaves everything already in it alone.

blender --background --python scripts/blender/add_car_parts.py

A part that exists is never touched. To make one again, delete it in the file
or name it: add_car_parts.py -- --again hood_scoop"""
import sys
from pathlib import Path

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from build_car import *  # noqa: E402,F403
from build_car import Car, wheel_five  # noqa: E402,F401


def recolour(item, old, new):
    slots = item.data.materials
    for i, material in enumerate(slots):
        if material == old:
            slots[i] = new
    return item


def top_finder(item):
    """Finds the height of a shape above a point of the ground."""
    tree = BVHTree.FromPolygons([vertex.co[:] for vertex in item.data.vertices], [polygon.vertices[:] for polygon in item.data.polygons])
    return lambda x, z: tree.ray_cast((x, -z, 9), (0, 0, -1))[0].z


class MoreParts(Car):
    def __init__(self, m):
        super().__init__(m)
        self.hood_at = top_finder(self.shell)
        cabin = cabin_shape(m["paint"])
        self.roof_at = top_finder(cabin)
        remove(cabin)

    # ------------------------------------------------------------ Bumpers

    def opening(self, item, points, depth, low, high, corner=0.03):
        """Cuts a hole into a bumper and closes it with a dark wall further in."""
        m = self.m
        minus(item, prism(outline(points, corner), "z", low, high, m["trim"]))
        return shade(overlap(self.inset(depth, m["trim"]), prism(outline(points, corner, -0.001), "z", low, high, m["trim"])), 40)

    def splitter(self, reach, low, high, material):
        x = np.linspace(-0.79, 0.79, 25)
        edge = 2.075 - 0.2 * np.abs(x / HALF_WIDTH) ** 2.7 + reach
        plate = np.concatenate([np.stack([x, edge], 1), [[0.74, 1.72], [-0.74, 1.72]]])
        return finish(prism(plate, "y", low, high, material), "splitter", 30, 0.004)

    def front_race(self, name):
        m = self.m
        item = self.panel(prism(outline(BUMPER_FRONT, 0, -GAP), "x", -2, 2, m["trim"]))
        parts = [self.opening(item, [(-0.67, 0.225), (-0.6, 0.462), (0.6, 0.462), (0.67, 0.225)], 0.085, ARCH_FRONT, FRONT, 0.04)]
        # Intercooler behind the wide mouth.
        core = [(-0.44, 0.25), (-0.44, 0.43), (0.44, 0.43), (0.44, 0.25)]
        parts.append(shade(overlap(self.inset(0.06, m["metal"]), prism(outline(core, 0.012), "z", 1.86, FRONT, m["metal"])), 40))
        for y in np.linspace(0.272, 0.408, 6):
            strip = [(-0.425, y - 0.004), (0.425, y - 0.004), (0.425, y + 0.004), (-0.425, y + 0.004)]
            parts.append(shade(overlap(self.inset(0.054, m["trim"]), prism(outline(strip), "z", 1.88, FRONT, m["trim"])), 40))
        parts.append(self.splitter(0.115, 0.15, 0.172, m["carbon"]))
        for x in (0.5, -0.5):
            parts.append(flat_shade(rod([x, 0.168, 2.12], [x, 0.488, self.z_at(x, 0.488) - 0.012], 0.007, m["metal"], 8)))
        return join([finish(item, name)] + parts, name)

    def front_rally(self, name):
        m = self.m
        item = self.panel(prism(outline(BUMPER_FRONT, 0, -GAP), "x", -2, 2, m["trim"]))
        parts = [self.opening(item, [(-0.56, 0.235), (-0.52, 0.335), (0.52, 0.335), (0.56, 0.235)], 0.075, ARCH_FRONT, FRONT)]
        for y in (0.262, 0.285, 0.308):
            strip = [(-0.55, y - 0.005), (0.55, y - 0.005), (0.55, y + 0.005), (-0.55, y + 0.005)]
            parts.append(shade(overlap(self.inset(0.04, m["trim"]), prism(outline(strip), "z", 1.86, FRONT, m["trim"])), 40))
        # Four lamps on their own brackets, clear of the bumper.
        for x in (-0.44, -0.16, 0.16, 0.44):
            r, y = 0.082, 0.45
            z = max(self.z_at(x + dx, y + dy) for dx in (-0.06, 0, 0.06) for dy in (-0.07, 0, 0.05)) + 0.075
            shell = lathe([(-0.055, 0.03), (-0.045, 0.06), (-0.012, r), (0.012, r), (0.012, r - 0.008), (0.004, r - 0.008)], m["trim"], 28, "z")
            lens = lathe([(0.0, r - 0.009), (0.009, r - 0.012), (0.014, r * 0.55), (0.016, r * 0.1)], m["headlight"], 28, "z")
            ring = lathe([(0.0125, r + 0.0005), (0.0165, r - 0.002), (0.0165, r - 0.009), (0.0125, r - 0.0095)], m["metal"], 28, "z", False)
            for piece, soft in ((shell, 35), (lens, 60), (ring, 35)):
                parts.append(shade(move(piece, lambda p, x=x, z=z: p + [x, y, z]), soft))
            parts.append(flat_shade(rod([x, y - 0.075, z - 0.012], [x, y - 0.1, self.z_at(x, y - 0.1) - 0.02], 0.009, m["trim"], 8)))
        parts.append(self.splitter(0.02, 0.166, 0.184, m["trim"]))
        return join([finish(item, name)] + parts, name)

    def reflectors(self):
        m = self.m
        rows = []
        for side in (1, -1):
            strip = [(side * 0.63, 0.45), (side * 0.63, 0.475), (side * 0.78, 0.475), (side * 0.78, 0.45)]
            rows.append(shade(overlap(self.inset(-0.003, m["reflector"]), prism(outline(strip, 0.006), "z", REAR, -1.7, m["reflector"])), 40))
        return rows

    def fin(self, x, low, high, back, material):
        shape = [(-1.75, low), (-2.0 - back, low + 0.015), (-2.03 - back * 0.6, high), (-1.75, high)]
        return flat_shade(prism(outline(shape, 0.01), "x", x - 0.006, x + 0.006, material))

    def rear_street(self, name):
        m = self.m
        item = self.panel(prism(outline(BUMPER_REAR, 0, -GAP), "x", -2, 2, m["trim"]))
        parts = [self.opening(item, [(-0.58, 0.2), (-0.545, 0.35), (0.545, 0.35), (0.58, 0.2)], 0.05, REAR, -1.7)]
        for side in (1, -1):
            for y in (0.29, 0.335, 0.38):
                slot = [(side * 0.65, y), (side * 0.645, y + 0.026), (side * 0.785, y + 0.032), (side * 0.78, y + 0.006)]
                parts.append(self.opening(item, slot, 0.03, REAR, -1.7, 0.008))
        parts += [self.fin(x, 0.2, 0.345, 0.03, m["trim"]) for x in (-0.27, -0.09, 0.09, 0.27)]
        return join([finish(item, name)] + parts + self.reflectors(), name)

    def rear_race(self, name):
        m = self.m
        item = self.panel(prism(outline(BUMPER_REAR, 0, -GAP), "x", -2, 2, m["trim"]))
        parts = [self.opening(item, [(-0.72, 0.2), (-0.6, 0.43), (0.6, 0.43), (0.72, 0.2)], 0.06, REAR, -1.7, 0.035)]
        parts += [self.fin(x, 0.165, 0.385, 0.15, m["carbon"]) for x in (-0.27, -0.18, -0.09, 0, 0.09, 0.18, 0.27)]
        parts += [self.fin(x, 0.165, 0.39, 0.15, m["carbon"]) for x in (-0.575, 0.575)]
        return join([finish(item, name)] + parts + self.reflectors(), name)

    # ------------------------------------------------------------ Hood, roof and sides

    def scoop(self, at, front, back, half, high, material):
        """A smooth air scoop that grows out of the surface below it."""
        rows = []
        for share in np.linspace(0, 1, 15):
            z = front + (back - front) * share
            width = half * (1 - 0.25 * share)
            lift = high * (1 - smoothstep(0.25, 1, share)) - 0.012 * share
            across = np.array([-1, -0.97, -0.88, -0.6, 0, 0.6, 0.88, 0.97, 1])
            rise = np.array([-0.03, 0.55, 0.88, 0.99, 1, 0.99, 0.88, 0.55, -0.03])
            base = np.array([at(x * width, z) for x in across])
            upper = np.stack([across * width, base + np.where(rise < 0, -0.02, rise * lift), np.full(9, z)], 1)
            low = np.array([[width * 0.9, base.min() - 0.03, z], [-width * 0.9, base.min() - 0.03, z]])
            rows.append(np.concatenate([upper, low]))
        item = tube(rows, material)
        base = at(0, front)
        mouth = [(-half * 0.86, base + high * 0.16), (-half * 0.74, base + high * 0.84), (half * 0.74, base + high * 0.84), (half * 0.86, base + high * 0.16)]
        depth = (front - back) * 0.3
        return minus(item, prism(outline(mouth, 0.012), "z", front - depth, front + 1, self.m["trim"]))

    def hood_scoop(self, name):
        hood = self.hood(name, False)
        return join([hood, finish(self.scoop(self.hood_at, 1.5, 0.93, 0.2, 0.085, self.m["paint"]), "scoop", 40, 0.003)], name)

    def hood_carbon(self, name):
        return recolour(self.hood(name, False), self.m["paint"], self.m["carbon"])

    def skirts_race(self, name):
        m = self.m
        parts = [finish(self.panel(prism(outline(SKIRT, 0, -GAP), "x", -2, 2, m["trim"])), name)]
        blade = np.array([[0.86, -0.72], [0.985, -0.66], [0.97, 0.7], [0.855, 0.78], [0.7, 0.78], [0.7, -0.72]])
        plate = finish(prism(blade, "y", 0.138, 0.156, m["carbon"]), "blade", 30, 0.004)
        pieces = [plate]
        for z, high in ((-0.6, 0.15), (0.62, 0.09)):
            wing = [(z - 0.055, 0.15), (z - 0.055, 0.15 + high), (z + 0.0, 0.15 + high), (z + 0.085, 0.15)]
            pieces.append(flat_shade(prism(outline(wing, 0.01), "x", 0.952, 0.962, m["carbon"])))
        return join(parts + both(pieces), name)

    def fenders(self, name, boxy):
        """Wide arches that sit on the body like bolted ones."""
        m = self.m
        pieces = []
        for axle in AXLES:
            rows = []
            angles = np.radians(np.linspace(-12, 192 if axle > 0 else 186, 41))
            for a in angles:
                reach = 0.453
                if boxy:
                    reach /= np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))) ** 0.45
                inner = 0.3885
                if boxy:
                    section = [(inner, 0.8), (inner, 0.952), (inner + 0.01, 0.96), (inner + (reach - inner) * 0.7, 0.957), (reach - 0.004, 0.925), (reach, 0.915), (reach, 0.8)]
                else:
                    section = [(inner, 0.8), (inner, 0.958), (inner + 0.008, 0.966), (inner + 0.03, 0.958), (reach - 0.012, 0.915), (reach, 0.9), (reach, 0.8)]
                # Below the middle of the wheel the arch runs straight down, like the body.
                rows.append(np.array([[x, 0.335 + np.sin(a) * r, axle + (np.cos(a) if a > 0 and a < np.pi else np.sign(np.cos(a))) * r] for r, x in section]))
            pieces.append(finish(tube(rows, m["paint"]), "arch", 32, 0))
            if not boxy:
                for a in np.radians(np.linspace(8, 172, 7)):
                    bolt = lathe([(-0.02, 0.0085), (0.0, 0.0085), (0.0045, 0.006), (0.006, 0.001)], m["metal"], 10)
                    pieces.append(shade(move(bolt, lambda p, a=a, axle=axle: p + [0.924, 0.335 + np.sin(a) * 0.434, axle + np.cos(a) * 0.434]), 40))
        return join(both(pieces), name)

    def roof_scoop(self, name):
        item = finish(self.scoop(self.roof_at, 0.02, -0.42, 0.15, 0.07, self.m["paint"]), name, 40, 0.003)
        return item

    def roof_rack(self, name):
        m = self.m
        height = self.roof_at(0, -0.25) + 0.062
        corners = [(0.4, -0.56), (0.4, 0.02), (-0.4, 0.02), (-0.4, -0.56)]
        parts = []
        path = np.array([[x, height, z] for x, z in outline(corners, 0.07)])
        path = np.concatenate([path, path[:2]])
        parts.append(shade(along(path, [0.011] * len(path), m["trim"], 10), 50))
        for z in np.linspace(-0.47, -0.07, 5):
            parts.append(flat_shade(box([0, height, z], [0.79, 0.012, 0.03], m["metal"], 0.004)))
        for x in (0.4, -0.4):
            for z in (-0.46, -0.08):
                foot = rod([x, height, z], [x * 1.03, self.roof_at(x * 1.03, z) - 0.006, z], 0.012, m["trim"], 10)
                parts.append(flat_shade(foot))
        return join(parts, name)

    def mirrors_sport(self, name):
        m = self.m
        points, faces = rounded_box((0.075, 0.036, 0.05), 0.024, (3, 3, 3))
        points = points * (1 - 0.45 * smoothstep(-0.02, 0.05, points[:, 2]))[:, None]
        points[:, 2] = np.where(points[:, 2] > 0, points[:, 2] / 0.55, points[:, 2])
        cap = shade(turned(make(points, faces, m["carbon"]), -0.12, [0.875, 0.985, 0.6]), 60)
        points, faces = rounded_box((0.062, 0.025, 0.004), 0.0035, (2, 2, 2))
        face = shade(turned(make(points, faces, m["metal"]), -0.12, [0.881, 0.985, 0.55]), 40)
        arms = [flat_shade(rod([0.69, 0.9, 0.62 + dz], [0.83, 0.97, 0.605 + dz], 0.007, m["trim"], 8)) for dz in (-0.018, 0.018)]
        return join(both([cap, face, *arms]), name)

    # ------------------------------------------------------------ Spoilers

    def ducktail(self, name):
        rows = []
        for value in np.linspace(-0.69, 0.69, 31):
            u = abs(value) / HALF_WIDTH
            back = -HALF_LENGTH + 0.012 + 0.11 * u**3
            base = [self.hood_at(value, z) for z in (-1.62, -1.72, -1.9, -2.0)]
            end = smoothstep(0.69, 0.56, abs(value))
            tip = base[3] + 0.018 + 0.13 * end
            rows.append(np.array([
                [value, base[0] - 0.025, -1.6], [value, base[0] + 0.0015, -1.62], [value, base[1] + 0.004 + 0.008 * end, -1.72],
                [value, base[2] + 0.012 + 0.05 * end, -1.9], [value, tip - 0.012 * end, back - 0.02], [value, tip, back - 0.055], [value, tip - 0.014, back - 0.052],
                [value, base[3] + 0.004, back + 0.012], [value, base[3] - 0.04, back + 0.05],
            ]))
        return finish(tube(rows, self.m["paint"]), name, 38, 0)

    def wing_gt(self, name):
        m = self.m
        main = np.array([(0.16, 0.0), (0.15, 0.016), (0.07, 0.03), (-0.05, 0.034), (-0.15, 0.052), (-0.152, 0.046), (-0.05, 0.01), (0.07, -0.012), (0.15, -0.012)])
        flap = np.array([(0.05, 0.0), (0.045, 0.009), (0.01, 0.018), (-0.055, 0.05), (-0.057, 0.045), (0.01, 0.004), (0.045, -0.006)])
        parts = []
        for section, y, z in ((main, 1.31, -1.93), (flap, 1.385, -2.1)):
            rows = [np.stack([np.full(len(section), x), section[:, 1] + y, section[:, 0] + z], 1) for x in np.linspace(-0.82, 0.82, 9)]
            parts.append(finish(tube(rows, m["carbon"]), "blade", 40, 0))
        side = prism(outline([(-1.72, 1.25), (-1.74, 1.4), (-2.0, 1.47), (-2.2, 1.49), (-2.2, 1.26)], 0.03), "x", 0.818, 0.83, m["carbon"])
        # Swan necks hold the blade from above, so the air below stays clean.
        neck = [(-1.6, 0.87), (-1.66, 1.2), (-1.72, 1.38), (-1.83, 1.42), (-1.93, 1.4), (-1.93, 1.336), (-1.87, 1.33), (-1.86, 1.365), (-1.79, 1.35), (-1.745, 1.2), (-1.75, 0.87)]
        stand = prism(outline(neck, 0.012), "x", 0.36, 0.374, m["trim"])
        return join(parts + both([finish(side, "side", 30, 0.003), finish(stand, "neck", 30, 0.002)]), name)

    def roof_blade(self, name):
        rows = []
        for value in np.linspace(-0.5, 0.5, 21):
            end = smoothstep(0.5, 0.4, abs(value))
            at = lambda z: self.roof_at(value, z)  # noqa: E731
            level = at(-0.7)
            rows.append(np.array([
                [value, at(-0.6) - 0.02, -0.59], [value, at(-0.6) + 0.004, -0.6], [value, level + 0.01 + 0.006 * end, -0.72], [value, level + 0.016 * end + 0.006, -0.9],
                [value, level + 0.022 * end, -1.03 - 0.04 * end], [value, level + 0.022 * end - 0.012, -1.03 - 0.036 * end], [value, level - 0.012, -0.88], [value, at(-0.74) - 0.02, -0.74],
            ]))
        return finish(tube(rows, self.m["paint"]), name, 38, 0)

    # ------------------------------------------------------------ Exhausts

    def raised(self, name):
        """Two pipes that climb behind the bumper."""
        m = self.m
        parts, tips = [], []
        r = 0.04
        for x in (0.42, -0.42):
            bend = [[x, 0.255, z] for z in (-1.7, -1.9, -2.06)]
            bend += [[x, 0.255 + 0.13 * (1 - np.cos(a)), -2.06 - 0.13 * np.sin(a)] for a in np.radians([14, 28, 42, 56])]
            way = np.array([0, np.sin(np.radians(62)), -np.cos(np.radians(62))])
            last = np.array(bend[-1])
            bend += [list(last + way * d) for d in (0.03, 0.06)]
            parts.append(shade(along(bend, [r] * len(bend), m["pipe"], 20, bottom=False, top=False), 50))
            end = last + way * 0.34
            tilt = np.arctan2(way[1], -way[2])
            # The straight end is an open pipe with a dark wall inside. It points to -z before it is tilted.
            for profile, material in (([(0.29, r * 1.03), (0.02, r * 1.03), (0.0, r * 1.12), (0.001, r * 0.95), (0.08, r * 0.92)], "pipe"), ([(0.075, r * 0.93), (0.08, 0.001)], "trim")):
                parts.append(shade(turned(lathe(profile, m[material], 24, "z", False), 0, end, tilt), 35))
            tips.append((end - way * 0.02, way, r))
        item = join(parts, name)
        for i, (at, way, r) in enumerate(tips):
            tip = bpy.data.objects.new(f"flame_{name}_{i}", None)
            tip.empty_display_size = 0.05
            bpy.context.scene.collection.objects.link(tip)
            tip.location = (at[0], -at[2], at[1])
            tip.rotation_euler = (np.arctan2(way[1], -way[2]), 0, 0)
            tip.scale = (r * 1.1,) * 3
            tip.parent = item
        return item


# ---------------------------------------------------------------- Wheels

def wheel_steel(m):
    dish = lathe([(0.03, 0.2275), (0.075, 0.221), (0.082, 0.2), (0.062, 0.165), (0.058, 0.12), (0.07, 0.085), (0.072, 0.045), (0.05, 0.042), (0.05, 0.085), (0.044, 0.12), (0.046, 0.17), (0.03, 0.21)], m["rim"], 60, "x", False)
    # The profile runs around, so its ends meet and the ring is closed.
    item = lathe([(0.044, 0.001), (0.044, 0.226), (0.078, 0.226), (0.084, 0.2), (0.064, 0.165), (0.06, 0.12), (0.071, 0.085), (0.073, 0.001)], m["rim"], 60)
    remove(dish)
    for k in range(10):
        a = k / 10 * np.pi * 2
        hole = [(np.sin(a) * 0.148 + np.cos(t) * 0.019, np.cos(a) * 0.148 + np.sin(t) * 0.019) for t in circle(14)]
        minus(item, prism(outline(hole), "x", 0.02, 0.2, m["trim"]))
    cap = lathe([(0.07, 0.036), (0.088, 0.034), (0.094, 0.024), (0.095, 0.001)], m["metal"], 28)
    nuts = [flat_shade(move(lathe([(0.066, 0.0075), (0.08, 0.0075), (0.082, 0.005)], m["metal"], 6), lambda p, a=a: p + [0, np.cos(a) * 0.058, np.sin(a) * 0.058])) for a in np.arange(5) / 5 * np.pi * 2]
    return join([tyre(m), barrel(m), finish(item, "face", 30, 0.002), shade(cap, 40), *nuts], "wheels_steel")


def wheel_dish(m):
    lip = shade(lathe([(0.046, 0.15), (0.052, 0.162), (0.054, 0.178), (0.098, 0.2195), (0.104, 0.2255), (0.099, 0.2285), (0.05, 0.186), (0.042, 0.168)], m["metal"], 60, "x", False), 40)
    spokes = [spoke(m, k / 8 * np.pi * 2, [(0.045, 0.015, 0.0585, 0.018, 0), (0.1, 0.013, 0.06, 0.016, 0), (0.158, 0.018, 0.057, 0.014, 0)]) for k in range(8)]
    bolts = [shade(move(lathe([(0.05, 0.0042), (0.0575, 0.0042), (0.059, 0.002)], m["disc"], 8), lambda p, a=a: p + [0, np.cos(a) * 0.17, np.sin(a) * 0.17]), 40) for a in np.arange(24) / 24 * np.pi * 2]
    return join([tyre(m), barrel(m), lip, *spokes, *bolts, *hub(m)], "wheels_dish")


def wheel_turbine(m):
    rows = [(0.045, 0.006, 0.064, 0.022, 0.0), (0.1, 0.0075, 0.074, 0.028, 0.012), (0.16, 0.009, 0.086, 0.032, 0.036), (0.224, 0.011, 0.098, 0.038, 0.072)]
    return join([tyre(m), barrel(m), *[spoke(m, k / 16 * np.pi * 2, rows) for k in range(16)], *hub(m)], "wheels_turbine")


def wheel_split(m):
    spokes = []
    for k in range(5):
        for side in (1, -1):
            spokes.append(spoke(m, k / 5 * np.pi * 2, [(0.04, 0.0105, 0.064, 0.036, side * 0.0125), (0.1, 0.0105, 0.075, 0.034, side * 0.022), (0.17, 0.0115, 0.088, 0.034, side * 0.034), (0.228, 0.015, 0.0995, 0.045, side * 0.046)]))
    return join([tyre(m), barrel(m), *spokes, *hub(m)], "wheels_split")


def wheel_star(m):
    spokes = [spoke(m, k / 6 * np.pi * 2, [(0.045, 0.021, 0.064, 0.036, 0), (0.085, 0.014, 0.078, 0.036, 0), (0.15, 0.019, 0.092, 0.036, 0), (0.19, 0.034, 0.098, 0.04, 0), (0.229, 0.062, 0.1, 0.05, 0)]) for k in range(6)]
    return join([tyre(m), barrel(m), *spokes, *hub(m)], "wheels_star")


def wheel_cover(m):
    item = lathe([(0.044, 0.001), (0.044, 0.224), (0.092, 0.224), (0.1, 0.212), (0.106, 0.15), (0.109, 0.07), (0.11, 0.001)], m["rim"], 72)
    for k in range(6):
        a = k / 6 * np.pi * 2
        slot = []
        for reach, side in ((0.09, -1), (0.195, -1), (0.195, 1), (0.09, 1)):
            turn = a + reach * 2.4 + side * 0.012 / reach
            slot.append((np.sin(turn) * reach, np.cos(turn) * reach))
        minus(item, prism(outline(slot, 0.006), "x", 0.02, 0.2, m["trim"]))
    middle = lathe([(0.1, 0.032), (0.115, 0.03), (0.118, 0.022), (0.118, 0.001)], m["metal"], 28)
    return join([tyre(m), barrel(m), finish(item, "face", 30, 0.002), shade(middle, 40)], "wheels_cover")


def wheel_ten(m):
    rows = [(0.045, 0.013, 0.064, 0.036, 0), (0.12, 0.0115, 0.075, 0.032, 0), (0.19, 0.013, 0.09, 0.034, 0), (0.23, 0.02, 0.1, 0.046, 0)]
    return join([tyre(m), barrel(m), *[spoke(m, k / 10 * np.pi * 2, rows) for k in range(10)], *hub(m)], "wheels_ten")


def wheel_twist(m):
    rows = [(0.045, 0.016, 0.064, 0.036, 0.0), (0.085, 0.015, 0.071, 0.034, 0.012), (0.13, 0.016, 0.082, 0.034, 0.035), (0.175, 0.019, 0.092, 0.035, 0.066), (0.205, 0.027, 0.1, 0.046, 0.1)]
    return join([tyre(m), barrel(m), *[spoke(m, k / 7 * np.pi * 2, rows) for k in range(7)], *hub(m)], "wheels_twist")


def wheel_wire(m):
    """Thin crossing spokes and a nut with two ears, as on old sports cars."""
    parts = [tyre(m), barrel(m)]
    for k in range(40):
        a = k / 40 * np.pi * 2
        outer = k % 4 < 2
        lean = np.pi * 2 / 40 * (3 if k % 2 else -3)  # Even gaps at the rim.
        near, far = (0.078, 0.082) if outer else (0.02, 0.045)
        start = [near, np.cos(a) * 0.043, np.sin(a) * 0.043]
        end = [far, np.cos(a + lean) * 0.214, np.sin(a + lean) * 0.214]
        parts.append(shade(rod(start, end, 0.0028, m["metal"], 5), 60))
    parts.append(shade(lathe([(0.0, 0.044), (0.085, 0.044), (0.09, 0.038), (0.098, 0.026), (0.104, 0.024), (0.106, 0.001)], m["metal"], 28), 35))
    parts.append(finish(prism(outline([(-0.055, -0.009), (-0.055, 0.009), (-0.02, 0.016), (0.02, 0.016), (0.055, 0.009), (0.055, -0.009), (0.02, -0.016), (-0.02, -0.016)], 0.004), "x", 0.099, 0.112, m["metal"]), "ears", 35, 0.002))
    parts.append(shade(lathe([(0.084, 0.2205), (0.106, 0.2225), (0.109, 0.2275), (0.106, 0.232), (0.1, 0.2325)], m["metal"], 60, "x", False), 40))
    return join(parts, "wheels_wire")


def disc_wheel(m, name, profile, holes, extras=()):
    """A closed face with holes. The holes are cut in one go."""
    item = lathe(profile, m["rim"], 72)
    minus(item, join([prism(outline(hole), "x", 0.0, 0.2, m["trim"]) for hole in holes]))
    return join([tyre(m), barrel(m), finish(item, "face", 30, 0.002), *extras], name)


def ring_of(count, reach, radius, sides=16, start=0.0):
    return [[(np.sin(a) * reach + np.cos(t) * radius, np.cos(a) * reach + np.sin(t) * radius) for t in circle(sides)] for a in np.arange(count) / count * np.pi * 2 + start]


FACE = [(0.044, 0.001), (0.044, 0.226), (0.09, 0.226), (0.099, 0.214), (0.098, 0.19), (0.085, 0.12), (0.074, 0.06), (0.072, 0.001)]


def wheel_dial(m):
    """Many round holes, like the dial of an old phone."""
    return disc_wheel(m, "wheels_dial", FACE, ring_of(15, 0.178, 0.0215) + ring_of(5, 0.047, 0.006, 10), [shade(lathe([(0.07, 0.03), (0.082, 0.028), (0.086, 0.001)], m["metal"], 26), 40)])


def wheel_mono(m):
    """A smooth face with five wide openings."""
    holes = []
    for k in range(5):
        a = k / 5 * np.pi * 2
        points = [(0.105, -0.17), (0.2, -0.36), (0.207, -0.18), (0.21, 0), (0.207, 0.18), (0.2, 0.36), (0.105, 0.17), (0.094, 0)]
        holes.append(outline([(np.sin(a + d) * r, np.cos(a + d) * r) for r, d in points], 0.014))
    nuts = [flat_shade(move(lathe([(0.068, 0.0075), (0.08, 0.0075), (0.082, 0.005)], m["metal"], 6), lambda p, a=a: p + [0, np.cos(a) * 0.05, np.sin(a) * 0.05])) for a in (np.arange(5) + 0.5) / 5 * np.pi * 2]
    return disc_wheel(m, "wheels_mono", FACE, holes, [shade(lathe([(0.07, 0.03), (0.08, 0.028), (0.084, 0.001)], m["metal"], 26), 40), *nuts])


def wheel_honeycomb(m):
    size, holes = 0.0275, []
    for i in range(-6, 7):
        for j in range(-6, 7):
            x, y = size * 1.78 * (i + j / 2), size * 1.78 * j * np.sqrt(3) / 2
            if 0.068 < np.hypot(x, y) < 0.19:
                holes.append([(x + np.cos(a) * size * 0.88, y + np.sin(a) * size * 0.88) for a in np.radians(np.arange(6) * 60 + 30)])
    return disc_wheel(m, "wheels_honeycomb", FACE, holes, [shade(lathe([(0.07, 0.04), (0.086, 0.037), (0.09, 0.001)], m["metal"], 30), 40)])


def wheel_offroad(m):
    """Eight heavy spokes inside a bolted ring, on a tyre with blocks."""
    r, w = WHEEL_RADIUS, WHEEL_WIDTH / 2
    low = r - 0.013
    profile = [(-w * 0.86, 0.232), (-w, 0.25), (-w * 1.05, 0.272), (-w, 0.297), (-w * 0.84, low), (w * 0.84, low), (w, 0.297), (w * 1.05, 0.272), (w, 0.25), (w * 0.86, 0.232)]
    parts = [shade(lathe(profile, m["tyre"], 48, "x", False), 40), barrel(m)]
    blocks = []
    for k in range(20):
        a = k / 20 * np.pi * 2
        for x, half, turn in ((-0.066, 0.031, 0.0), (0.0, 0.024, np.pi / 20), (0.066, 0.031, 0.0)):
            block = prism(np.array([(-0.03, low - 0.012), (-0.026, r - 0.0005), (0.026, r - 0.0005), (0.03, low - 0.012)]), "x", x - half, x + half, m["tyre"])
            c, s = np.cos(a + turn), np.sin(a + turn)
            blocks.append(flat_shade(move(block, lambda p, c=c, s=s: np.stack([p[:, 0], p[:, 1] * c - p[:, 2] * s, p[:, 1] * s + p[:, 2] * c], 1))))
    rows = [(0.045, 0.024, 0.062, 0.05, 0), (0.12, 0.021, 0.07, 0.046, 0), (0.205, 0.027, 0.08, 0.05, 0)]
    spokes = [spoke(m, k / 8 * np.pi * 2, rows) for k in range(8)]
    ring = shade(lathe([(0.07, 0.203), (0.108, 0.206), (0.112, 0.211), (0.112, 0.231), (0.108, 0.236), (0.095, 0.237)], m["metal"], 60, "x", False), 35)
    bolts = [flat_shade(move(lathe([(0.108, 0.0062), (0.117, 0.0062), (0.119, 0.004)], m["disc"], 6), lambda p, a=a: p + [0, np.cos(a) * 0.221, np.sin(a) * 0.221])) for a in np.arange(16) / 16 * np.pi * 2]
    return join(parts + blocks + spokes + [ring, *bolts, *hub(m)], "wheels_offroad")


def wheel_classic(m):
    """Chrome caps and tyres with a white wall."""
    r, w = WHEEL_RADIUS, WHEEL_WIDTH / 2
    wall = [(w * 1.03, 0.2835), (w * 1.045, 0.272), (w * 1.01, 0.254)]
    profile = [(-w * 0.86, 0.232), (-w, 0.25), (-w * 1.04, 0.275), (-w * 0.97, 0.303), (-w * 0.82, r - 0.003)]
    for x in (-0.045, 0.0, 0.045):
        profile += [(x - 0.007, r), (x - 0.0045, r - 0.009), (x + 0.0045, r - 0.009), (x + 0.007, r)]
    tread = shade(lathe(profile + [(w * 0.82, r - 0.003), (w * 0.97, 0.303), wall[0]], m["tyre"], 48, "x", False), 40)
    inner = shade(lathe([wall[2], (w * 0.86, 0.232)], m["tyre"], 48, "x", False), 40)
    white = shade(lathe(wall, m["plate"], 48, "x", False), 60)
    dish = lathe([(0.044, 0.001), (0.044, 0.226), (0.078, 0.226), (0.084, 0.2), (0.068, 0.165), (0.066, 0.12), (0.066, 0.001)], m["rim"], 60)
    for hole in [prism(outline(ring), "x", 0.02, 0.2, m["trim"]) for ring in ring_of(8, 0.182, 0.011, 12)]:
        minus(dish, hole)
    cap = shade(lathe([(0.064, 0.155), (0.082, 0.151), (0.086, 0.142), (0.084, 0.13), (0.09, 0.1), (0.104, 0.07), (0.112, 0.035), (0.114, 0.001)], m["metal"], 60), 50)
    return join([tread, inner, white, barrel(m), finish(dish, "face", 30, 0.002), cap], "wheels_classic")


# ---------------------------------------------------------------- Exhausts

def shaped_exhaust(m, name, tips, shape, slash=0.0):
    """Pipes whose section is not a circle. `shape` holds points around the middle, one is the usual radius."""
    parts = []
    shape = np.array(shape, float)
    rows = lambda profile, r: [np.concatenate([shape * r * size, np.full((len(shape), 1), z)], 1) for z, size in profile]  # noqa: E731
    for x, r in tips:
        def place(p, x=x):
            p = p + [x, 0.255, 0]
            cut = np.clip((-2.0 - p[:, 2]) / 0.085, 0, 1)
            p[:, 2] -= cut * slash * (p[:, 1] - 0.255)
            return p

        pipe = tube(rows([(-1.7, 0.72), (-1.98, 0.72), (-2.0, 1), (-2.085, 1.04), (-2.09, 1.02), (-2.088, 0.88), (-1.99, 0.84)], r), m["pipe"], bottom=False, top=False)
        inside = tube(rows([(-1.985, 0.86), (-1.98, 0.02)], r), m["trim"], bottom=False, top=False)
        parts += [shade(move(pipe, place), 35), move(inside, place)]
    item = join(parts, name)
    for i, (x, r) in enumerate(tips):
        tip = bpy.data.objects.new(f"flame_{name}_{i}", None)
        tip.empty_display_size = 0.05
        bpy.context.scene.collection.objects.link(tip)
        tip.location = (x, 2.05, 0.255)
        tip.scale = (r * 1.2,) * 3
        tip.parent = item
    return item


ROUND = [(np.cos(a), np.sin(a)) for a in circle(24)]
SQUARE = [(x * 1.12, y * 0.92) for x, y in outline([(-1, -1), (-1, 1), (1, 1), (1, -1)], 0.35)]
OVAL = [(np.sign(np.cos(a)) * (0.55 + abs(np.cos(a)) * 0.78), np.sin(a) * 0.78) for a in circle(28) + np.pi / 28]


def recipes(car, m):
    return {
        "frontBumper_race": car.front_race,
        "frontBumper_rally": car.front_rally,
        "rearBumper_street": car.rear_street,
        "rearBumper_race": car.rear_race,
        "hood_scoop": car.hood_scoop,
        "hood_carbon": car.hood_carbon,
        "skirts_race": car.skirts_race,
        "fenders_flares": lambda name: car.fenders(name, False),
        "fenders_box": lambda name: car.fenders(name, True),
        "roof_scoop": car.roof_scoop,
        "roof_rack": car.roof_rack,
        "mirrors_sport": car.mirrors_sport,
        "spoiler_ducktail": car.ducktail,
        "spoiler_gt": car.wing_gt,
        "spoiler_roof": car.roof_blade,
        "exhaust_quad": lambda name: car.exhaust(name, [(x, 0.038) for x in (0.47, 0.375, -0.375, -0.47)]),
        "exhaust_cannon": lambda name: car.exhaust(name, [(-0.42, 0.083)]),
        "exhaust_raised": car.raised,
        "exhaust_triple": lambda name: car.exhaust(name, [(x, 0.033) for x in (-0.33, -0.405, -0.48)]),
        "exhaust_shotgun": lambda name: car.exhaust(name, [(x, 0.05) for x in (-0.36, -0.473)]),
        "exhaust_square": lambda name: shaped_exhaust(m, name, [(0.42, 0.054), (-0.42, 0.054)], SQUARE),
        "exhaust_oval": lambda name: shaped_exhaust(m, name, [(0.41, 0.06), (-0.41, 0.06)], OVAL),
        "exhaust_slash": lambda name: shaped_exhaust(m, name, [(0.42, 0.055), (-0.42, 0.055)], ROUND, -0.9),
        "wheels_ten": lambda name: wheel_ten(m),
        "wheels_twist": lambda name: wheel_twist(m),
        "wheels_wire": lambda name: wheel_wire(m),
        "wheels_dial": lambda name: wheel_dial(m),
        "wheels_mono": lambda name: wheel_mono(m),
        "wheels_honeycomb": lambda name: wheel_honeycomb(m),
        "wheels_offroad": lambda name: wheel_offroad(m),
        "wheels_classic": lambda name: wheel_classic(m),
        "wheels_steel": lambda name: wheel_steel(m),
        "wheels_dish": lambda name: wheel_dish(m),
        "wheels_turbine": lambda name: wheel_turbine(m),
        "wheels_split": lambda name: wheel_split(m),
        "wheels_star": lambda name: wheel_star(m),
        "wheels_cover": lambda name: wheel_cover(m),
    }


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    again = arguments[arguments.index("--again") + 1 :] if "--again" in arguments else []
    target = ROOT / "art/car.blend"
    bpy.ops.wm.open_mainfile(filepath=str(target))
    if "carbon" not in bpy.data.materials:
        carbon = bpy.data.materials["trim"].copy()
        carbon.name = "carbon"
        carbon.use_fake_user = True
    materials = {material.name: material for material in bpy.data.materials}
    for name in again:
        for item in [item for item in bpy.data.objects if item.name == name or item.name.startswith(f"flame_{name}_")]:
            bpy.data.objects.remove(item)
    kept = {item.name for item in bpy.data.objects}
    car = MoreParts(materials)
    for name, make_part in recipes(car, materials).items():
        if name in kept:
            continue
        item = make_part(name)
        item.data.calc_loop_triangles()
        print("ADDED", item.name, len(item.data.loop_triangles))
    remove(car.shell)
    left = {item.name for item in bpy.data.objects} - kept
    print("NEW", sorted(left))
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
