"""Creates the first version of the other cars, such as art/sedan.blend, from vehicle_specs.py.

blender --background --python scripts/blender/build_vehicles.py -- sedan

Objects are called <slot>_<variant>, like in car.blend. Wheels, brakes and
exhausts come from car.blend. A file that exists may hold manual work and is
never replaced without --replace."""
import json
import sys
from pathlib import Path
from types import SimpleNamespace

import bpy
import numpy as np
from mathutils.bvhtree import BVHTree

sys.path.insert(0, str(Path(__file__).parent))
from shapes import *  # noqa: E402,F403
from vehicle_extras import Extras  # noqa: E402
from vehicle_specs import SPECS, rect  # noqa: E402
from build_car import GAP, clone, curve, finish, flat_shade, flip, lathe, minus, outline, overlap, prism, both, rod, rounded_box, surface_finder, turned  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
COUPE = SimpleNamespace(width=0.88, length=2.12, wheel=0.32)  # Sizes the shared parts were made for.


OPTIONS = dict(
    lift=0,  # How much higher the finished body sits. Heights in the shape do not count it.
    arch_gap=0.065,  # From the tyre to its arch.
    bumpers=(0.535, 0.55),  # Upper edges of the front and rear bumper.
    bulge=None,  # Half width and height of a raised middle of the hood.
    strip=("trim", 0.42, 0.47),  # Around the standard bumpers.
    chrome=None,  # Heights of a thin strip along the sides.
    bed=None, cockpit=None, spare=None, deck=None, intakes=[], skip=[],
    hood_mid=None, hood_room=1,  # Middle of the parts on the hood and how much of their usual size fits.
    scoop_back=-9,  # Where the paint of the roof ends, if the glass comes far up.
    rack_length=0.95, window_low=0, window_top=None, roof_spoiler=True,
)


class Vehicle(Extras):
    def __init__(self, spec, m):
        s = self.s = SimpleNamespace(**{**OPTIONS, **spec})
        self.m = m
        s.cabin = SimpleNamespace(**s.cabin)
        self.top, self.bottom, self.plan, self.side = (curve(k) for k in (s.top, s.bottom, s.plan, s.side))
        self.roof_front, self.roof_rear = curve(s.cabin.front), curve(s.cabin.rear)
        self.arch = s.wheel + s.arch_gap
        self.hub = s.wheel + 0.015 - s.lift
        self.hood_mid = s.hood_mid or s.axles[0] + 0.05
        self.wide = s.width / COUPE.width
        self.ends = s.length + 0.6
        self.bumper_front, self.bumper_rear = s.bumpers
        reach = s.front.get("reach", 0.15)  # How far back the lamps start. Sloping noses need more.
        self.lamp_front, self.lamp_rear = (s.length - reach, self.ends), (-self.ends, -s.length + 0.15)
        self.under_front = (s.axles[0] + self.arch + 0.03, self.ends)  # Clear of the wheel arch.
        self.under_rear = (-self.ends, s.axles[1] - self.arch - 0.03)
        skin = self.shape(m["paint"])
        self.z_at = surface_finder(skin)
        self.hood_at = self.finder(skin)
        remove(skin)
        cabin = self.cabin(m["paint"])
        self.roof_at = self.finder(cabin)
        remove(cabin)
        self.shell = minus(self.shape(m["paint"]), *self.wells(m["trim"]))
        f, r = s.axles
        n = s.length
        self.regions = dict(
            front=[(f + 0.15, 0), (f + 0.15, self.bumper_front - 0.065), (max(n - 0.34, f + 0.2), self.bumper_front - 0.03), (n - 0.1, self.bumper_front - 0.007), (self.ends, self.bumper_front), (self.ends, 0)],
            rear=[(r - 0.15, 0), (r - 0.15, self.bumper_rear - 0.05), (min(-n + 0.37, r - 0.2), self.bumper_rear - 0.02), (-self.ends, self.bumper_rear), (-self.ends, 0)],
            skirt=[(r + 0.25, 0), (r + 0.25, 0.27), (f - 0.25, 0.27), (f - 0.25, 0)],
        )

    @staticmethod
    def finder(item):
        """Finds the height of a shape above a point of the ground."""
        tree = BVHTree.FromPolygons([vertex.co[:] for vertex in item.data.vertices], [polygon.vertices[:] for polygon in item.data.polygons])
        return lambda x, z: tree.ray_cast((x, -z, 9), (0, 0, -1))[0].z

    # ------------------------------------------------------------ Shapes

    def shape(self, material):
        s, n = self.s, self.s.length
        share = lambda z, y: (y - self.bottom(z)) / (self.top(z) - self.bottom(z))  # noqa: E731
        steps = [share(n, self.bumper_front), share(-n, self.bumper_rear)]
        rows = [(v - 0.5) * 0.6 for step in steps for v in (step - 0.02, step + 0.02)] + [(s.crease - 0.5) * 0.6, (s.crease - 0.55) * 0.6]
        points, faces = rounded_box((s.width, 0.3, n), s.corner, (17, 11, 57), ((), rows, ()))
        x, y, z = points.T
        v, u = y / 0.6 + 0.5, np.abs(x) / s.width
        low, high = self.bottom(z), self.top(z)
        height = low + (high - low) * v + 0.028 * (1 - u**2) * smoothstep(0.55, 1, v)
        if s.bulge:
            height += s.bulge[1] * smoothstep(s.bulge[0] + 0.03, s.bulge[0] - 0.03, np.abs(x)) * smoothstep(0.7, 1, v) * smoothstep(0.35, 0.7, z) * smoothstep(n - 0.12, n - 0.45, z)
        width = s.width * self.plan(z) * self.side(v)
        width -= 0.016 * smoothstep(s.crease - 0.05, s.crease + 0.001, v) * smoothstep(1.02, s.crease, v) * smoothstep(n - 0.35, n - 1.0, np.abs(z))
        for axle in s.axles:
            reach = np.hypot(height - s.wheel + s.lift, z - axle)
            width += smoothstep(0.75, 1, u) * s.arch_bulge * smoothstep(self.arch * 1.75, self.arch * 1.04, reach)
        length = z.copy()
        nose, tail = smoothstep(n - 0.9, n, z), smoothstep(-n + 0.8, -n, z)
        length -= nose * (s.nose[0] * u**3 + s.nose[1] * smoothstep(0.4, 1.0, v) + 0.03 * smoothstep(0.2, 0, v))
        length += tail * (s.tail[0] * u**3 + s.tail[1] * smoothstep(0.4, 1.0, v) + 0.04 * smoothstep(0.35, 0, v))
        # Bumpers stand out a little.
        length += s.step * smoothstep(n - 0.12, n, z) * smoothstep(self.bumper_front + 0.012, self.bumper_front - 0.012, height)
        length -= s.step * smoothstep(-n + 0.12, -n, z) * smoothstep(self.bumper_rear + 0.012, self.bumper_rear - 0.012, height)
        return make(np.stack([np.sign(x) * u * width, height, length], 1), faces, material, "shell")

    def cabin_half(self, v):
        c = self.s.cabin
        return c.half - c.lean * v + 0.02 * np.sin(np.pi * np.clip(v, 0, 1))

    def cabin(self, material, grow=0.0):
        c = self.s.cabin
        points, faces = rounded_box((1, 0.5, 1), c.corner, (17, 13, 25))
        x, y, z = points.T
        v, share = y + 0.5, (z + 1) / 2
        front, rear = self.roof_front(v), self.roof_rear(v)
        length = rear + (front - rear) * share
        width = self.cabin_half(v) * (1 - c.narrow * smoothstep(0.45, 0, share) - 0.03 * smoothstep(0.8, 1, share))
        length -= c.bend * x**2 * smoothstep(0.5, 1, share)
        length += c.bend * 0.8 * x**2 * smoothstep(0.5, 0, share)
        height = c.low + (c.high - c.low) * v + smoothstep(0.5, 1, v) * (0.02 * (1 - x**2) - 0.016 * z**2)
        item = make(np.stack([x * width, height, length], 1), faces, material, "cabin")
        return push_out(item, grow) if grow else item

    def wells(self, material, extra=0.0):
        items, r = [], self.arch + extra
        inner = self.wheel_x() - self.s.wheel * 1.03 + 0.01 - extra
        for z in self.s.axles:
            a = np.linspace(0, np.pi, 25)
            arch = np.stack([z + np.cos(a) * r, self.hub + np.sin(a) * r], 1)
            arch = np.concatenate([arch, [[z - r, -0.1], [z + r, -0.1]]])
            for side in (1, -1):
                items.append(prism(arch, "x", min(side * inner, side * 1.4), max(side * inner, side * 1.4), material))
        return items

    def wheel_x(self):
        return self.side_at(self.s.axles[0]) - 0.15

    def side_at(self, axle):
        return self.s.width * self.plan(axle) + self.s.arch_bulge

    def inset(self, depth, material):
        s = self.s
        half, middle = np.array([s.width, 0.35, s.length]), np.array([0, 0.53, 0])
        return move(self.shape(material), lambda p: (p - middle) * (1 - depth / half) + middle)

    def panel(self, *regions):
        item = clone(self.shell)
        for region in regions:
            overlap(item, region)
        return item

    def slab(self, depth, material, points, low, high, corner=0.012, grow=0.0, soft=40):
        """The surface of the car, a little further in, seen through an outline from the front."""
        return shade(overlap(self.inset(depth, self.m[material]), prism(outline(points, corner, grow), "z", low, high, self.m[material])), soft)

    # ------------------------------------------------------------ Body

    def windows(self):
        c, m = self.s.cabin, self.m["trim"]
        at = lambda y: (y - c.low) / (c.high - c.low)  # noqa: E731
        base = max(self.top(0) + 0.028, self.s.window_low)
        roof = self.s.window_top or c.high - 0.045
        cuts = []
        for front in (True, False):
            line = self.roof_front if front else self.roof_rear
            lower = max(base, *(self.top(line(v)) + 0.055 for v in (0, 0.15, 0.3)))
            half = [self.cabin_half(at(y)) * (0.97 if front else 1 - c.narrow) - 0.07 for y in (lower, roof)]
            points = [(-half[0], lower), (half[0], lower), (half[1], roof), (-half[1], roof)]
            zs = (self.roof_front(1) - 0.05, 3) if front else (-3, self.roof_rear(1) + 0.05)
            cuts.append(prism(outline(points, 0.035), "z", *zs, m))
        # Side windows between the pillars.
        ys = np.linspace(base, roof, 6)
        front = [(self.roof_front(at(y)) - c.bend - 0.075, y) for y in ys]
        rear = [(self.roof_rear(at(y)) + c.bend + self.s.pillar_rear, y) for y in ys]
        edges = [front] + [[(z + side, y) for y in ys] for z in self.s.pillars for side in (0.028, -0.028)] + [rear]
        for right, left in zip(edges[::2], edges[1::2]):
            pairs = [(a, b) for a, b in zip(right, left) if a[0] - b[0] > 0.09]
            points = [pairs[0][0], pairs[len(pairs) // 2][0], pairs[-1][0], pairs[-1][1], pairs[len(pairs) // 2][1], pairs[0][1]]
            cuts.append(prism(outline(points, 0.03), "x", -2, 2, m))
        return cuts

    def body(self):
        s, m = self.s, self.m
        lower = clone(self.shell)
        minus(lower, *[prism(outline(self.regions[name]), "x", -2, 2, m["trim"]) for name in ("front", "rear", "skirt")])
        minus(lower, *[prism(outline(points, 0.03), "x", -2, 2, m["trim"]) for points in s.doors])
        minus(lower, prism(outline(s.hood, 0.04), "y", 0.5, 2, m["trim"]))
        axis, points, edge = s.trunk
        lid = lambda grow: prism(outline(points, 0.04, grow), axis, *((edge - grow, 2) if axis == "y" else (-self.ends, edge - grow)), m["trim"])  # noqa: E731
        minus(lower, lid(0))
        trunk = self.panel(lid(-GAP))
        if s.bed or s.cockpit:
            minus(lower, self.cavity())
            minus(trunk, self.cavity())
        holes = lambda end, zone: [prism(outline(p, 0.02), "z", *zone, m["trim"]) for shape in end["openings"] for p in ([shape] if shape[0][0] < 0 else [shape, flip(shape)])]  # noqa: E731
        minus(lower, *holes(s.front, self.lamp_front), *holes(s.rear, self.lamp_rear))
        minus(trunk, *holes(s.rear, self.lamp_rear))
        doors = [self.panel(prism(outline(points, 0.03, -GAP), "x", -2, 2, m["trim"])) for points in s.doors]
        if s.cockpit:
            for door in doors:
                minus(door, self.cavity())
        core = minus(self.inset(0.11, m["trim"]), *self.wells(m["trim"], 0.02))
        core = lighten(minus(core, self.cavity(0.012)) if s.bed or s.cockpit else core, 1200)

        cuts = self.windows()
        frame = self.cabin(m["paint"])
        glass = self.cabin(m["glass"], -0.009)
        if s.cockpit:
            # Only the windscreen belongs to the body. What closes the rest is a roof.
            for item in cuts[1:]:
                remove(item)
            frame = overlap(minus(frame, cuts[0]), self.windscreen(0.07))
            glass = overlap(glass, self.windscreen(0.045))
        else:
            minus(frame, *cuts)
        details = []
        if s.cockpit:
            details += self.interior()
        if s.spare:
            details += self.spare_wheel()
        if s.deck:
            details += self.engine_deck()
        for shape in s.intakes:
            details += self.side_openings([lower, *doors], shape, 0.075)
        # The dark walls behind the lamps and the grille.
        for openings, zone in ((s.front["openings"], self.lamp_front), (s.rear["openings"], self.lamp_rear)):
            for shape in openings:
                for p in [shape] if shape[0][0] < 0 else [shape, flip(shape)]:
                    details.append(self.slab(0.05, "trim", p, *zone, 0.02, -0.001))
        near = self.lamp_front[0]
        if "strips" in s.front:
            left, right, low, high, count = s.front["strips"]
            for y in np.linspace(low, high, count):
                details.append(self.slab(0.022, "trim", rect(left, y - 0.006, right, y + 0.006), near + 0.02, self.ends, 0))
        if "posts" in s.front:
            left, right, low, high, count = s.front["posts"]
            for x in np.linspace(left, right, count):
                details.append(self.slab(0.014, "paint", rect(x - 0.02, low, x + 0.02, high), near + 0.02, self.ends, 0.008))
        for shape in s.front["bars"]:
            for p in (shape, flip(shape)):
                details.append(self.slab(0.012, "paint", p, near + 0.025, self.ends, 0))
        if s.moulding:
            low, high = s.moulding
            z0, z1 = s.axles[1] + self.arch + 0.045, s.axles[0] - self.arch - 0.045
            for side in ((-2, 0), (0, 2)):
                strip = overlap(self.inset(-0.007, m["trim"]), prism(outline([(z0, low), (z0, high), (z1, high), (z1, low)], 0.01), "x", side[0] or 0.3, side[1] or -0.3, m["trim"]))
                details.append(finish(strip, "moulding", 30, 0.002))
        if s.chrome:
            low, high = s.chrome
            for side in ((-2, -0.3), (0.3, 2)):
                strip = overlap(self.inset(-0.005, m["metal"]), prism(outline(rect(-s.length + 0.12, low, s.length - 0.12, high)), "x", *side, m["metal"]))
                details.append(finish(strip, "chrome", 30, 0))
        # Wipers rest on the lower edge of the windscreen.
        glass_z = surface_finder(glass)
        base = max(self.top(0) + 0.028, self.top(self.roof_front(0)) + 0.055) + 0.012
        for x in (-0.44, 0.04):
            path = [[at, y, glass_z(at, y) + 0.008] for at, y in zip(np.linspace(x, x + 0.4, 6), np.linspace(base, base + 0.03, 6))]
            details.append(flat_shade(along(path, [0.0055] * 6, m["trim"], 6)))
        for z in s.handles:
            y = self.top(z) - 0.13
            x = self.x_at(z, y)
            details += [flat_shade(item) for item in both([box([x, y, z], [0.03, 0.026, 0.14], m["trim"], 0.008)])]
        parts = [finish(item, "panel") for item in (lower, trunk, *doors)] + [finish(frame, "frame", 30, 0.003), shade(core, 40), shade(glass, 40)]
        return join(parts + details, "body_stock")

    def x_at(self, z, y):
        skin = getattr(self, "skin_tree", None)
        if not skin:
            item = self.shape(self.m["paint"])
            skin = self.skin_tree = BVHTree.FromPolygons([vertex.co[:] for vertex in item.data.vertices], [polygon.vertices[:] for polygon in item.data.polygons])
            remove(item)
        return skin.ray_cast((9, -z, y), (-1, 0, 0))[0].x

    # ------------------------------------------------------------ Lamps

    def facing(self, x, y, front):
        """How far a round lamp turns and tilts to lie in the surface. Inside an opening it looks straight."""
        for shape in self.s.front["openings"] if front else self.s.rear["openings"]:
            xs, ys = zip(*shape)
            if min(xs) < x < max(xs) and min(ys) < y < max(ys):
                return 0, 0
        across, up = ((self.z_at(x + dx, y + dy, front) - self.z_at(x - dx, y - dy, front)) / 0.06 for dx, dy in ((0.03, 0), (0, 0.03)))
        # The way out of the surface is (-across, -up, 1) at the front and its opposite at the back.
        return np.arctan(-across), np.arctan(up / np.hypot(across, 1))

    def headlights(self, name):
        s, m = self.s, self.m
        parts = []
        near = self.lamp_front[0] + 0.03
        for shape in s.front.get("rects", []):
            for p in (shape, flip(shape)):
                parts.append(self.slab(0.03, "metal", p, near, self.ends, 0.012))
                parts.append(self.slab(0.019, "headlight", p, near + 0.004, self.ends, 0.012, -0.012))
        for x, y, r in s.front.get("rounds", []):
            turn = self.facing(x, y, True)
            z = self.z_at(x, y) - (0.004 if any(turn) else 0.03)
            lamp = [
                shade(lathe([(-0.05, r), (0.024, r), (0.024, r - 0.008), (0.006, r - 0.012)], m["metal"], 30, "z"), 40),
                shade(lathe([(0.002, r - 0.0125), (0.012, r - 0.015), (0.021, r * 0.55), (0.024, r * 0.12)], m["headlight"], 30, "z"), 60),
            ]
            parts += both([turned(item, turn[0], [x, y, z], turn[1]) for item in lamp])
        for shape in s.front["signals"]:
            for p in (shape, flip(shape)):
                parts.append(self.slab(0.019, "signal", p, near + 0.004, self.ends, 0.01))
        return join(parts, name)

    def taillights(self, name):
        s = self.s
        parts = []
        near = -s.length + 0.12
        for key, material in (("lights", "taillight"), ("signals", "signal"), ("reverse", "metal")):
            for shape in s.rear[key]:
                for p in (shape, flip(shape)):
                    parts.append(self.slab(0.014, material, p, -self.ends, near, 0.012))
        for x, y, r, material in s.rear.get("rounds", []):
            z, turn = self.z_at(x, y, False) + 0.004, self.facing(x, y, False)
            lamp = [
                shade(lathe([(0.05, r), (-0.024, r), (-0.024, r - 0.007), (-0.008, r - 0.01)], self.m["metal"], 30, "z"), 40),
                shade(lathe([(-0.004, r - 0.0105), (-0.014, r - 0.013), (-0.021, r * 0.55), (-0.023, r * 0.12)], self.m[material], 30, "z"), 60),
            ]
            parts += both([turned(item, turn[0], [x, y, z], turn[1]) for item in lamp])
        return join(parts, name)

    # ------------------------------------------------------------ Bumpers

    def hole(self, item, points, depth, zone, corner=0.03):
        minus(item, prism(outline(points, corner), "z", *zone, self.m["trim"]))
        return self.slab(depth, "trim", points, *zone, corner, -0.001)

    def corner(self, front, y, room):
        """How far out a bumper still faces the front or the back, with `room` behind it."""
        xs = np.linspace(0.5, 0.96, 47) * self.s.width
        if front:
            return max(x for x in xs if self.z_at(x, y) > self.under_front[0] + room)
        return max(x for x in xs if self.z_at(x, y, False) < self.under_rear[1] - room)

    def scaled(self, points, rear=False):
        """Fits an outline made for the usual bumper to the width and height of this one."""
        rise = 1 if rear else (self.bumper_front - 0.2) / 0.335
        return [(x * self.wide, 0.2 + (y - 0.2) * rise) for x, y in points]

    def splitter(self, reach, low, high, material):
        back, half = max(self.s.length - 0.4, self.under_front[0] + 0.02), self.s.width * 0.84
        # On a round nose the plate ends where the bumper bends away.
        limit = max(x for x in np.linspace(0.5, 0.9, 41) * self.s.width if self.z_at(x, 0.26) > back + 0.03)
        half = min(half, limit - 0.01)
        x = np.linspace(-limit, limit, 25)
        edge = np.array([self.z_at(value, 0.26) for value in x]) + reach
        plate = np.concatenate([np.stack([x, edge], 1), [[half, back], [-half, back]]])
        return finish(prism(plate, "y", low, high, self.m[material]), "splitter", 30, 0.004)

    def front(self, name, kind):
        m, s = self.m, self.s
        zone = self.under_front
        item = self.panel(prism(outline(self.regions["front"], 0, -GAP), "x", -2, 2, m["trim"]))
        parts = []
        if kind == "stock":
            mouth, cheek = [(-0.5, 0.25), (-0.47, 0.36), (0.47, 0.36), (0.5, 0.25)], None
        elif kind == "aero":
            mouth, cheek = [(-0.46, 0.235), (-0.42, 0.44), (0.42, 0.44), (0.46, 0.235)], [(0.55, 0.245), (0.53, 0.42), (0.74, 0.42), (0.77, 0.26)]
        else:
            mouth, cheek = [(-0.7, 0.23), (-0.64, 0.465), (0.64, 0.465), (0.7, 0.23)], None
        mouth = self.scaled(mouth)
        parts.append(self.hole(item, mouth, 0.085 if kind == "race" else 0.07, zone))
        if cheek:
            for p in (self.scaled(cheek), flip(self.scaled(cheek))):
                parts.append(self.hole(item, p, 0.07, zone))
        near = self.under_front[0] + 0.01
        if kind == "race":
            # The cooler starts above the round lower edge of the nose.
            low = max(0.25, self.bottom(s.length) + 0.093)
            core = self.scaled([(-0.46, low), (-0.46, 0.43), (0.46, 0.43), (0.46, low)])
            parts.append(self.slab(0.06, "metal", core, near, self.ends))
            for y in np.linspace(core[0][1] + 0.022, core[1][1] - 0.022, 6):
                parts.append(self.slab(0.054, "trim", rect(-0.445 * self.wide, y - 0.004, 0.445 * self.wide, y + 0.004), near + 0.004, self.ends, 0))
            parts.append(self.splitter(0.1, 0.15, 0.172, "carbon"))
            for x in (0.52 * self.wide, -0.52 * self.wide):
                parts.append(flat_shade(rod([x, 0.168, self.z_at(x, 0.26) + 0.055], [x, self.bumper_front - 0.045, self.z_at(x, self.bumper_front - 0.045) - 0.012], 0.007, m["metal"], 8)))
        else:
            low, high = mouth[0][1], mouth[1][1]
            for y in np.linspace(low, high, 5 if kind == "aero" else 4)[1:-1]:
                half = np.interp(y, [low, high], [mouth[3][0], mouth[2][0]]) + 0.004
                parts.append(self.slab(0.035, "trim", rect(-half, y - 0.006, half, y + 0.006), near, self.ends, 0))
            parts.append(self.splitter(0.065 if kind == "aero" else 0.012, 0.16, 0.184, "trim"))
        if kind == "stock":
            # A strip along the bumper and small lamps, as cars of that time had them.
            z0 = s.axles[0] + self.arch + 0.05
            material, low, high = s.strip
            band = overlap(self.inset(-0.012 if material == "metal" else -0.008, m[material]), prism(outline(self.scaled(rect(-2, low, 2, high))), "z", z0, self.ends, m[material]))
            parts.append(finish(band, "strip", 30, 0.002))
            for side in (1, -1):
                x = min(0.63 * self.wide, self.corner(True, 0.31, 0.05) - 0.07)
                shape = [(x + dx, y) for dx, (_, y) in zip((-0.07, -0.07, 0.07, 0.07), self.scaled(rect(0, 0.285, 1, 0.335)))]
                p = shape if side > 0 else flip(shape)
                parts.append(self.hole(item, p, 0.03, zone, 0.01))
                parts.append(self.slab(0.008, "signal", p, near, self.ends, 0.008, -0.008))
        return join([finish(item, name)] + parts, name)

    def fin(self, x, low, high, back, material):
        z = -self.s.length - self.s.step
        front = z + 0.4
        if abs(x) > self.side_at(self.s.axles[1]) - 0.31:  # Beside the wheel it stays behind it.
            front = min(front, self.s.axles[1] - self.s.wheel - 0.04)
        shape = [(front, low), (z + 0.12 - back, low + 0.015), (z + 0.09 - back * 0.6, high), (front, high)]
        return flat_shade(prism(outline(shape, 0.01), "x", x - 0.006, x + 0.006, self.m[material]))

    def rear(self, name, kind):
        m, s = self.m, self.s
        zone = self.under_rear
        item = self.panel(prism(outline(self.regions["rear"], 0, -GAP), "x", -2, 2, m["trim"]))
        opening = {
            "stock": [(-0.6, 0.2), (-0.56, 0.345), (0.56, 0.345), (0.6, 0.2)],
            "street": [(-0.62, 0.2), (-0.55, 0.37), (0.55, 0.37), (0.62, 0.2)],
            "race": [(-0.74, 0.2), (-0.62, 0.4), (0.62, 0.4), (0.74, 0.2)],
        }[kind]
        parts = [self.hole(item, self.scaled(opening, True), 0.055, zone)]
        if kind == "stock":
            parts += [self.fin(x, 0.215, 0.34, -0.02, "trim") for x in (-0.18, 0, 0.18)]
            z0 = s.axles[1] - self.arch - 0.05
            material, low, high = s.strip
            band = overlap(self.inset(-0.012 if material == "metal" else -0.008, m[material]), prism(outline(rect(-2, low + 0.01, 2, high + 0.01)), "z", -self.ends, z0, m[material]))
            parts.append(finish(band, "strip", 30, 0.002))
        elif kind == "street":
            for side in (1, -1):
                for y in (0.325, 0.365, 0.405):
                    slot = [(x * self.wide, h) for x, h in ((0.66, y), (0.655, y + 0.022), (0.795, y + 0.024), (0.79, y + 0.002))]
                    parts.append(self.hole(item, slot if side > 0 else flip(slot), 0.03, zone, 0.008))
            parts += [self.fin(x, 0.2, 0.365, 0.03, "trim") for x in (-0.26, -0.13, 0, 0.13, 0.26)]
        else:
            parts += [self.fin(x, 0.165, 0.385, 0.13, "carbon") for x in (-0.27, -0.18, -0.09, 0, 0.09, 0.18, 0.27)]
            parts += [self.fin(x * self.wide, 0.165, 0.37, 0.13, "carbon") for x in (-0.6, 0.6)]
        if kind != "stock":
            for side in (1, -1):
                strip = self.scaled(rect(0.63, 0.45, 0.79, 0.475), True)
                parts.append(self.slab(-0.003, "reflector", strip if side > 0 else flip(strip), -self.ends, -s.length + 0.2, 0.006))
        return join([finish(item, name)] + parts, name)

    # ------------------------------------------------------------ Hood, roof and sides

    def hood(self, name, kind):
        m, s = self.m, self.s
        item = self.panel(prism(outline(s.hood, 0.04, -GAP), "y", 0.5, 2, m["trim"]))
        middle, room = self.hood_mid, s.hood_room
        extras = []
        if kind in ("vented", "carbonVented"):
            for x in (-0.28, 0.28):
                hole = [(x - 0.13, middle - 0.2 * room), (x - 0.12, middle + 0.17 * room), (x + 0.12, middle + 0.17 * room), (x + 0.13, middle - 0.2 * room)]
                minus(item, prism(outline(hole, 0.03), "y", 0.6, 2, m["trim"]))
                floor = overlap(self.inset(0.07, m["trim"]), prism(outline(hole, 0.03, -0.001), "y", 0.66, 2, m["trim"]))
                extras.append(shade(floor, 40))
                for z in np.linspace(middle - 0.2 * room + 0.05, middle + 0.17 * room - 0.05, max(2, round(5 * room))):
                    slat = box([0, 0, 0], [0.234, 0.008, 0.07], m["trim"], 0.002)
                    extras.append(flat_shade(turned(slat, 0, [x, self.hood_at(x, z) - 0.042, z], 0.4)))
        if kind == "scoop":
            back = s.hood[0][1] + 0.08
            extras.append(finish(self.scoop(self.hood_at, back + 0.62 * room, back, 0.21, 0.085), "scoop", 40, 0.003))
        extras += self.hood_extras(kind)
        if kind in ("carbon", "carbonVented"):
            for i, material in enumerate(item.data.materials):
                if material == m["paint"]:
                    item.data.materials[i] = m["carbon"]
        return join([finish(item, name)] + extras, name)

    def scoop(self, at, front, back, half, high):
        """A smooth air scoop that grows out of the surface below it."""
        rows = []
        across = np.array([-1, -0.97, -0.88, -0.6, 0, 0.6, 0.88, 0.97, 1])
        rise = np.array([-0.03, 0.55, 0.88, 0.99, 1, 0.99, 0.88, 0.55, -0.03])
        for share in np.linspace(0, 1, 15):
            z, width = front + (back - front) * share, half * (1 - 0.25 * share)
            lift = high * (1 - smoothstep(0.25, 1, share)) - 0.012 * share
            base = np.array([at(x * width, z) for x in across])
            upper = np.stack([across * width, base + np.where(rise < 0, -0.02, rise * lift), np.full(9, z)], 1)
            rows.append(np.concatenate([upper, [[width * 0.9, base.min() - 0.03, z], [-width * 0.9, base.min() - 0.03, z]]]))
        base = max(at(0, front), at(0, front - (front - back) * 0.3) - high * 0.06)
        mouth = [(-half * 0.86, base + high * 0.16), (-half * 0.74, base + high * 0.84), (half * 0.74, base + high * 0.84), (half * 0.86, base + high * 0.16)]
        return minus(tube(rows, self.m["paint"]), prism(outline(mouth, 0.012), "z", front - (front - back) * 0.3, front + 1, self.m["trim"]))

    def skirts(self, name, kind):
        m, s = self.m, self.s
        parts = [finish(self.panel(prism(outline(self.regions["skirt"], 0, -GAP), "x", -2, 2, m["trim"])), name)]
        w = s.width
        z0, z1 = s.axles[1] + self.arch + 0.02, s.axles[0] - self.arch - 0.03
        if kind == "aero":
            blade = [[w - 0.02, z0], [w + 0.06, z0 + 0.07], [w + 0.045, z1 - 0.08], [w - 0.03, z1], [w - 0.18, z1], [w - 0.18, z0]]
            parts += both([finish(prism(np.array(blade), "y", 0.15, 0.17, m["trim"]), "blade", 30, 0.004)])
        elif kind == "race":
            z0, z1 = z0 + 0.13, z1 - 0.1
            blade = [[w - 0.02, z0], [w + 0.105, z0 + 0.06], [w + 0.09, z1 - 0.08], [w - 0.025, z1], [w - 0.18, z1], [w - 0.18, z0]]
            pieces = [finish(prism(np.array(blade), "y", 0.138, 0.156, m["carbon"]), "blade", 30, 0.004)]
            for z, high in ((z0 + 0.12, 0.15), (z1 - 0.16, 0.09)):
                wing = [(z - 0.055, 0.15), (z - 0.055, 0.15 + high), (z, 0.15 + high), (z + 0.085, 0.15)]
                pieces.append(flat_shade(prism(outline(wing, 0.01), "x", w + 0.072, w + 0.082, m["carbon"])))
            parts += both(pieces)
        return join(parts, name)

    def fenders(self, name, boxy):
        m, s = self.m, self.s
        pieces = []
        inner, wide = self.arch + 0.0035, self.arch * 1.177
        for axle in s.axles:
            out = self.side_at(axle) - 0.9
            rows = []
            for a in np.radians(np.linspace(-12, 192 if axle > 0 else 186, 41)):
                reach = wide / (np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))) ** 0.45 if boxy else 1)
                if boxy:
                    section = [(inner, 0.8), (inner, 0.952), (inner + 0.01, 0.96), (inner + (reach - inner) * 0.7, 0.957), (reach - 0.004, 0.925), (reach, 0.915), (reach, 0.8)]
                else:
                    section = [(inner, 0.8), (inner, 0.958), (inner + 0.008, 0.966), (inner + 0.03, 0.958), (reach - 0.012, 0.915), (reach, 0.9), (reach, 0.8)]
                along_z = np.cos(a) if 0 < a < np.pi else np.sign(np.cos(a))
                rows.append(np.array([[x + out, self.hub + np.sin(a) * r, axle + along_z * r] for r, x in section]))
            pieces.append(finish(tube(rows, m["paint"]), "arch", 32, 0))
            if not boxy:
                r = wide - 0.019
                for a in np.radians(np.linspace(8, 172, 7)):
                    bolt = lathe([(-0.02, 0.0085), (0.0, 0.0085), (0.0045, 0.006), (0.006, 0.001)], m["metal"], 10)
                    pieces.append(shade(move(bolt, lambda p, a=a, axle=axle, out=out, r=r: p + [0.924 + out, self.hub + np.sin(a) * r, axle + np.cos(a) * r]), 40))
        return join(both(pieces), name)

    def roof_scoop(self, name):
        front = self.roof_front(1) - 0.07
        back = max(front - 0.44, self.roof_span()[0] + 0.03, self.s.scoop_back)
        return finish(self.scoop(self.roof_at, front, back, 0.15, 0.07), name, 40, 0.003)

    def roof_rack(self, name):
        m = self.m
        half = self.cabin_half(1) - 0.13
        z1 = self.roof_front(1) - 0.1
        z0 = max(self.roof_span()[0] + 0.12, z1 - self.s.rack_length)
        height = self.roof_at(0, (z0 + z1) / 2) + 0.062
        path = np.array([[x, height, z] for x, z in outline([(half, z0), (half, z1), (-half, z1), (-half, z0)], 0.07)])
        path = np.concatenate([path, path[:2]])
        parts = [shade(along(path, [0.011] * len(path), m["trim"], 10), 50)]
        for z in np.linspace(z0 + 0.09, z1 - 0.09, max(5, round((z1 - z0) / 0.12))):
            parts.append(flat_shade(box([0, height, z], [half * 2 - 0.01, 0.012, 0.03], m["metal"], 0.004)))
        for x in (half, -half):
            for z in (z0 + 0.1, z1 - 0.1):
                parts.append(flat_shade(rod([x, height, z], [x * 1.03, self.roof_at(x * 1.03, z) - 0.006, z], 0.012, m["trim"], 10)))
        return join(parts, name)

    def mirrors(self, name, sport):
        m, s = self.m, self.s
        shift = self.mirror_place()
        size, corner, trim = ((0.075, 0.036, 0.05), 0.024, 0.45) if sport else ((0.095, 0.062, 0.05), 0.022, 0.2)
        points, faces = rounded_box(size, corner, (3, 3, 3))
        points = points * (1 - trim * smoothstep(-0.02, 0.05, points[:, 2]))[:, None]
        points[:, 2] = np.where(points[:, 2] > 0, points[:, 2] / (1 - trim), points[:, 2])
        at = [0.875, 0.985, 0.6] if sport else [0.865, 0.97, 0.6]
        cap = shade(turned(make(points, faces, m["carbon" if sport else "paint"]), -0.12, at), 60)
        points, faces = rounded_box((size[0] - 0.014, size[1] - 0.012, 0.004), 0.0035, (2, 2, 2))
        face = shade(turned(make(points, faces, m["metal"]), -0.12, [at[0] + 0.006, at[1], at[2] - size[2]]), 40)
        if sport:
            arms = [flat_shade(rod([0.66, 0.89, 0.62 + dz], [0.83, 0.97, 0.605 + dz], 0.007, m["trim"], 8)) for dz in (-0.018, 0.018)]
        else:
            arms = [flat_shade(rod([0.66, 0.89, 0.62], [0.82, 0.94, 0.61], 0.017, m["trim"], 10))]
        return join(both([move(item, lambda p: p + shift) for item in (cap, face, *arms)]), name)

    # ------------------------------------------------------------ Spoilers

    def tail_z(self, x):
        return self.z_at(x, self.top(-self.s.length) - 0.07, False)

    def lip(self, name):
        half = self.s.trunk[1][2][0] - 0.01
        rows = []
        for x in np.linspace(-half, half, 27):
            back = self.tail_z(x) + 0.012
            base = [self.hood_at(x, back + d) for d in (0.3, 0.27, 0.09, 0.055)]
            end = smoothstep(half, half - 0.13, abs(x))
            rows.append(np.array([[x, base[0] - 0.03, back + 0.3], [x, base[1] + 0.002, back + 0.27], [x, base[2] + 0.014 + 0.03 * end, back + 0.09], [x, base[3] + 0.014 + 0.055 * end, back - 0.03], [x, base[3] + 0.004 + 0.042 * end, back - 0.035], [x, base[3] - 0.035, back + 0.02]]))
        return finish(tube(rows, self.m["paint"]), name, 35, 0.003)

    def ducktail(self, name):
        half = self.s.trunk[1][2][0] + 0.03
        rows = []
        for x in np.linspace(-half, half, 31):
            back = self.tail_z(x) + 0.012
            base = [self.hood_at(x, back + d) for d in (0.46, 0.36, 0.2, 0.09)]
            end = smoothstep(half, half - 0.13, abs(x))
            tip = base[3] + 0.018 + 0.13 * end
            rows.append(np.array([
                [x, base[0] - 0.025, back + 0.48], [x, base[0] + 0.0015, back + 0.46], [x, base[1] + 0.004 + 0.008 * end, back + 0.36], [x, base[2] + 0.012 + 0.05 * end, back + 0.2],
                [x, tip - 0.012 * end, back - 0.02], [x, tip, back - 0.055], [x, tip - 0.014, back - 0.052], [x, base[3] + 0.0, back + 0.008], [x, base[3] - 0.045, back + 0.05],
            ]))
        return finish(tube(rows, self.m["paint"]), name, 38, 0)

    def stands(self, points, x, wide, material, on):
        """A pair of stands whose feet sink into the surface below."""
        foot = min(on(side * (x + d), z) for side in (1, -1) for d in (0, wide) for z, y in points if y == 0) - 0.02
        return both([finish(prism(outline([(z, foot if y == 0 else y) for z, y in points], 0.01), "x", x, x + wide, self.m[material]), "stand", 30, 0.002)])

    def wing(self, name):
        m = self.m
        on_roof = self.s.wing_base == "roof"
        on = self.roof_at if on_roof else self.hood_at
        z = self.roof_rear(1) + 0.02 if on_roof else -self.s.length + 0.22
        base = on(0, z + 0.05 if on_roof else z)
        y = base + (0.13 if on_roof else 0.2)
        half = self.cabin_half(1) - 0.02 if on_roof else 0.78 * self.s.width
        section = np.array([(0.13, 0.0), (0.12, 0.013), (0.06, 0.024), (-0.04, 0.026), (-0.13, 0.046), (-0.132, 0.041), (-0.04, 0.008), (0.06, -0.008), (0.12, -0.009)])
        rows = [np.stack([np.full(len(section), x), section[:, 1] + y, section[:, 0] + z], 1) for x in np.linspace(-half, half, 15)]
        plate = prism(outline([(z + 0.16, y - 0.035), (z + 0.15, y + 0.03), (z - 0.15, y + 0.08), (z - 0.155, y - 0.045)], 0.02), "x", half, half + 0.012, m["paint"])
        # Under the roof edge there is nothing to stand on, so the feet are further ahead.
        feet = (z + 0.2, z + 0.1) if on_roof else (z + 0.18, z - 0.02)
        stand = [(feet[0], 0), (z + 0.07, y + 0.018), (z - 0.02, y + 0.018), (feet[1], 0)]
        return join([finish(tube(rows, m["paint"]), "blade", 40, 0)] + both([finish(plate, "plate", 30, 0.003)]) + self.stands(stand, 0.46 * half / 0.68, 0.016, "trim", on), name)

    def gt(self, name):
        m = self.m
        on_roof = self.s.wing_base == "roof"
        on = self.roof_at if on_roof else self.hood_at
        z = self.roof_rear(1) - 0.02 if on_roof else -self.s.length + 0.19
        y = on(0, z + 0.2) + (0.2 if on_roof else 0.4)
        half = 0.93 * self.s.width
        main = np.array([(0.16, 0.0), (0.15, 0.016), (0.07, 0.03), (-0.05, 0.034), (-0.15, 0.052), (-0.152, 0.046), (-0.05, 0.01), (0.07, -0.012), (0.15, -0.012)])
        flap = np.array([(0.05, 0.0), (0.045, 0.009), (0.01, 0.018), (-0.055, 0.05), (-0.057, 0.045), (0.01, 0.004), (0.045, -0.006)])
        parts = []
        for section, dy, dz in ((main, 0, 0), (flap, 0.075, -0.17)):
            rows = [np.stack([np.full(len(section), x), section[:, 1] + y + dy, section[:, 0] + z + dz], 1) for x in np.linspace(-half, half, 9)]
            parts.append(finish(tube(rows, m["carbon"]), "blade", 40, 0))
        side = prism(outline([(z + 0.21, y - 0.06), (z + 0.19, y + 0.09), (z - 0.07, y + 0.16), (z - 0.27, y + 0.18), (z - 0.27, y - 0.05)], 0.03), "x", half - 0.002, half + 0.01, m["carbon"])
        neck = [(z + 0.33, 0), (z + 0.27, y - 0.09), (z + 0.21, y + 0.07), (z + 0.1, y + 0.11), (z, y + 0.09), (z, y + 0.026), (z + 0.06, y + 0.02), (z + 0.07, y + 0.055), (z + 0.14, y + 0.04), (z + 0.185, y - 0.1), (z + 0.18, 0)]
        return join(parts + both([finish(side, "side", 30, 0.003)]) + self.stands(neck, 0.36, 0.014, "trim", on), name)

    def roof_blade(self, name):
        end_z = self.roof_rear(1)
        half = self.cabin_half(1) - 0.045
        rows = []
        for x in np.linspace(-half, half, 21):
            end = smoothstep(half, half - 0.1, abs(x))
            ahead = self.roof_at(x, end_z + 0.16)
            level = self.roof_at(x, end_z + 0.08)
            rows.append(np.array([
                [x, ahead - 0.02, end_z + 0.17], [x, ahead + 0.007, end_z + 0.16], [x, level + 0.012 + 0.006 * end, end_z + 0.05], [x, level + 0.016 * end + 0.006, end_z - 0.08],
                [x, level + 0.02 * end, end_z - 0.2 - 0.04 * end], [x, level + 0.02 * end - 0.013, end_z - 0.2 - 0.036 * end], [x, level - 0.016, end_z - 0.06], [x, level - 0.03, end_z + 0.06],
            ]))
        return finish(tube(rows, self.m["paint"]), name, 38, 0)

    def plate(self, name):
        m, y = self.m, self.s.plate
        board = finish(box([0, 0, 0], [0.46, 0.105, 0.012], m["plate"], 0), "board", 30, 0.004)
        text = bpy.data.curves.new("plate", "FONT")
        text.body, text.align_x, text.align_y, text.size, text.extrude = "EFCAR", "CENTER", "CENTER", 0.098, 0.0015
        text.space_character, text.resolution_u = 1.25, 3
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
        set_coords(flat_text, np.stack([-(raw[:, 0] - middle[0]), raw[:, 1] - middle[1], -raw[:, 2] - 0.0085], 1))
        at = [self.z_at(0.2, y + d, False) for d in (-0.05, 0, 0.05)]
        tilt = np.arctan2(at[2] - at[0], 0.1)
        # The middle of the plate touches whatever stands out furthest.
        return turned(join([board, flat_shade(flat_text)], name), 0, [0, y, min(at[1], (at[0] + at[2]) / 2) - 0.008 - getattr(self.s, "plate_out", 0)], tilt)


def recipes(car):
    """Every part of a vehicle and what makes it."""
    s = car.s
    makers = {
        "body_stock": lambda name: car.body(),
        "headlights_stock": car.headlights,
        "taillights_stock": car.taillights,
        "plate_stock": car.plate,
        "mirrors_stock": lambda name: car.mirrors(name, False),
        "mirrors_sport": lambda name: car.mirrors(name, True),
        "fenders_flares": lambda name: car.fenders(name, False),
        "fenders_box": lambda name: car.fenders(name, True),
    }
    for slot, make_part, kinds in (("frontBumper", car.front, "stock aero race"), ("skirts", car.skirts, "stock aero race"), ("rearBumper", car.rear, "stock street race"), ("hood", car.hood, "stock vented scoop carbon carbonVented")):
        for kind in kinds.split():
            makers[f"{slot}_{kind}"] = lambda name, make_part=make_part, kind=kind: make_part(name, kind)
    if not s.cockpit:
        makers |= {"roof_scoop": car.roof_scoop, "roof_rack": car.roof_rack}
        if s.roof_spoiler:
            makers["spoiler_roof"] = car.roof_blade
    if s.wing_base == "trunk":
        makers |= {"spoiler_lip": car.lip, "spoiler_ducktail": car.ducktail}
    makers |= {"spoiler_wing": car.wing, "spoiler_gt": car.gt, **car.extra_recipes()}
    return {name: maker for name, maker in makers.items() if name not in s.skip}


def make_parts(car, names):
    """Makes the named parts and lifts them to the height of the finished car."""
    makers = recipes(car)
    for name in names:
        before = {item.name for item in bpy.data.objects}
        makers[name](name)
        for item in [item for item in bpy.data.objects if item.name not in before]:
            if item.name != name:
                raise RuntimeError(f"{name} left {item.name} over")
            move(item, lambda p: p + [0, car.s.lift, 0])


def build(name, m):
    car = Vehicle(SPECS[name], m)
    print("SIZE", name, "wheel x", round(float(car.wheel_x()), 3), "rear", round(float(car.side_at(car.s.axles[1]) - 0.15), 3))
    make_parts(car, recipes(car))
    remove(car.shell)


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    from build_character import paint_materials

    colors = json.loads((ROOT / "src/data/car.json").read_text(encoding="utf-8"))["colors"]
    for name in [argument for argument in arguments if argument in SPECS]:
        target = ROOT / f"art/{name}.blend"
        if target.exists() and "--replace" not in arguments:
            sys.exit(f"{target} exists and may hold manual work. Add --replace to start over.")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        build(name, paint_materials({part: color for part, color in colors.items() if color.startswith("#")}))
        bpy.ops.outliner.orphans_purge(do_recursive=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(target))
        total = 0
        for item in bpy.data.objects:
            if item.type == "MESH":
                item.data.calc_loop_triangles()
                total += len(item.data.loop_triangles)
        print("TOTAL", name, total)
