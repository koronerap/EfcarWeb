"""What the insides of the vehicles are made of. cockpit_designs.py puts the parts
together, build_cockpits.py makes the files.

Everything is in the coordinates of the car: +x is the driver's side, +y is up
and +z is the way ahead. Pillars, roof, windows and doors follow the body of the
vehicle itself, and the controls stand around the driver's eyes, `eyes` in
src/data/interiors.json.

Single parts are made looking at the driver: x is to the right as the driver sees
it, y up and z toward the driver."""
from types import SimpleNamespace

import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

import build_car
from build_car import curve, finish, minus, outline, overlap, prism, rounded_box
from build_vehicles import OPTIONS, Vehicle
from shapes import *
from vehicle_specs import SPECS

SKIN = (0.012, 0.042)  # The lining lies this far behind the outside of the cabin.
GLASS = -0.009
TO_BLENDER = np.array([[1, 0, 0], [0, 0, -1], [0, 1, 0]], float)


# ---------------------------------------------------------------- The vehicle

class Room(Vehicle):
    """The shape of a vehicle without building the vehicle."""

    def __init__(self, name, m):
        s = self.s = SimpleNamespace(**{**OPTIONS, **SPECS[name]})
        s.cabin = SimpleNamespace(**s.cabin)
        self.m = m
        self.top, self.bottom, self.plan, self.side = (curve(k) for k in (s.top, s.bottom, s.plan, s.side))
        self.roof_front, self.roof_rear = curve(s.cabin.front), curve(s.cabin.rear)
        self.arch, self.hub = s.wheel + s.arch_gap, s.wheel + 0.015 - s.lift
        self.bumper_front, self.bumper_rear = s.bumpers
        self.lift, self.high = s.lift, s.cabin.high
        self.side_low = max(self.top(0) + 0.028, s.window_low)
        self.front_low = max(self.side_low, *(self.top(self.roof_front(v)) + 0.055 for v in (0, 0.15, 0.3)))
        self.front_high = s.window_top or s.cabin.high - 0.045
        self.rear = float(self.roof_rear(0.3))
        # Only the frame of the windscreen stays when the roof is off.
        self.open = bool(s.cockpit)

    def windows(self):
        """Without those too narrow to have a shape."""
        cuts = super().windows()
        good = [not np.isnan(coords(item)).any() for item in cuts]
        for item in [item for item, fine in zip(cuts, good) if not fine]:
            remove(item)
        return [item for item, fine in zip(cuts, good) if fine]

    def front_half(self, y):
        c = self.s.cabin
        return self.cabin_half((y - c.low) / (c.high - c.low)) * 0.97 - 0.07


class CoupeRoom:
    """The same for the car of the story, which has a script of its own."""
    lift, high, open = 0, build_car.CABIN_HIGH, False
    side_low, front_low, front_high, rear = 0.893, 0.87, 1.205, -1.3

    def __init__(self, m):
        self.m = m

    def cabin(self, material, grow=0.0):
        return build_car.cabin_shape(material, grow)

    def shape(self, material):
        return build_car.body_shape(material)

    def windows(self):
        return build_car.window_shapes(self.m["trim"])

    def front_half(self, y):
        return np.interp(y, [0.87, 1.205], [0.655, 0.505])


class Rays:
    """Finds points on a shape, in the coordinates of the game."""

    def __init__(self, item):
        self.tree = BVHTree.FromPolygons([v.co[:] for v in item.data.vertices], [p.vertices[:] for p in item.data.polygons])
        remove(item)

    def cast(self, start, way):
        place, normal, *_ = self.tree.ray_cast(Vector(TO_BLENDER @ np.array(start, float)), Vector(TO_BLENDER @ np.array(way, float)))
        return (None, None) if place is None else (TO_BLENDER.T @ np.array(place), TO_BLENDER.T @ np.array(normal))


# ---------------------------------------------------------------- Placing

def lean_of(lean=0.0, turn=0.0):
    """Axes of a part that looks back along the car, leans away and turns. In the
    middle of the car a `turn` below 0 looks at the driver."""
    c, s = np.cos(lean), np.sin(lean)
    axes = np.array([[-1, 0, 0], [0, c, s], [0, s, -c]], float).T
    c, s = np.cos(turn), np.sin(turn)
    return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) @ axes


def placed(item, at, axes):
    return move(item, lambda p: p @ axes.T + np.asarray(at, float))


def put(item, at, axes=np.eye(3), scale=1.0, parent=None):
    """Gives an object a place of its own, so the game can move it."""
    spin = TO_BLENDER @ axes @ TO_BLENDER.T * scale
    matrix = Matrix([[*row, 0] for row in spin.tolist()] + [[0, 0, 0, 1]])
    matrix.translation = Vector(TO_BLENDER @ np.asarray(at, float))
    item.parent = parent
    item.matrix_basis = matrix
    return item


def anchor(name, *place, **more):
    item = bpy.data.objects.new(name, None)
    item.empty_display_size = 0.03
    bpy.context.scene.collection.objects.link(item)
    return put(item, *place, **more)


# ---------------------------------------------------------------- Single parts

def turned_part(rings, material, sides=28, degrees=35, **caps):
    """A round part from [z, radius] pairs."""
    a = circle(sides)
    return shade(tube([np.stack([np.cos(a) * r, np.sin(a) * r, np.full(sides, z)], 1) for z, r in rings], material, **caps), degrees)


def plate(width, height, depth, material, corner=0.006, edge=0.0025, z=0.0, power=None):
    """A flat piece whose back lies at `z`. The front edge is soft."""
    if power:
        a = circle(44)
        ring = np.stack([np.sign(np.cos(a)) * np.abs(np.cos(a)) ** (2 / power) * width / 2, np.sign(np.sin(a)) * np.abs(np.sin(a)) ** (2 / power) * height / 2], 1)
    else:
        ring = outline([(-width / 2, -height / 2), (width / 2, -height / 2), (width / 2, height / 2), (-width / 2, height / 2)], corner)
    size = np.array([width, height]) / 2
    row = lambda inset, at: np.column_stack([ring * (1 - inset / size), np.full(len(ring), at)])  # noqa: E731
    return shade(tube([row(0, z), row(0, z + depth - edge), row(edge, z + depth)], material), 40)


def bezel(width, height, rim, depth, material, corner=0.008, z=0.0):
    """An open frame."""
    ring = outline([(-width / 2, -height / 2), (width / 2, -height / 2), (width / 2, height / 2), (-width / 2, height / 2)], corner)
    size = np.array([width, height]) / 2
    row = lambda inset, at: np.column_stack([ring * (1 - inset / size), np.full(len(ring), at)])  # noqa: E731
    rows = [row(0, z), row(0, z + depth * 0.7), row(rim * 0.3, z + depth), row(rim * 0.8, z + depth), row(rim, z + depth * 0.6), row(rim, z)]
    count = len(ring)
    faces = [(i * count + j, i * count + (j + 1) % count, (i + 1) % 6 * count + (j + 1) % count, (i + 1) % 6 * count + j) for i in range(6) for j in range(count)]
    return shade(make(np.concatenate(rows), faces, material), 40)


def closed_loop(points, radii, material, sides=14, degrees=180):
    """A tube whose ends meet."""
    points = np.asarray(points, float)
    n = len(points)
    way = np.roll(points, -1, 0) - np.roll(points, 1, 0)
    way /= np.linalg.norm(way, axis=1)[:, None]
    out = np.cross(way, [0, 0, 1.0])
    out /= np.linalg.norm(out, axis=1)[:, None]
    b = circle(sides)
    rows = [p + r * (np.cos(b)[:, None] * o + np.sin(b)[:, None] * np.array([0, 0, 1.0])) for p, o, r in zip(points, out, radii)]
    faces = [(i * sides + j, i * sides + (j + 1) % sides, (i + 1) % n * sides + (j + 1) % sides, (i + 1) % n * sides + j) for i in range(n) for j in range(sides)]
    return shade(make(np.concatenate(rows), faces, material), degrees)


def pillow(half, radius, material, counts=(5, 5, 5), puff=0.0):
    """A soft block with its middle at the origin. `half` are its half sizes."""
    item = make(*rounded_box(half, radius, counts), material)
    if puff:
        h = np.array(half, float)
        move(item, lambda p: p * (1 + puff * np.prod(1 - (p / h * 0.96) ** 2 * [[0.8, 0.8, 0.0]], axis=1)[:, None] * [0, 0, 1]))
    return shade(item, 60)


class Cockpit:
    def __init__(self, name, eyes, m):
        self.name, self.m = name, m
        self.room = room = CoupeRoom(m) if name == "coupe" else Room(name, m)
        self.eyes = np.array(eyes, float) - [0, room.lift, 0]
        self.glass = Rays(room.cabin(m["trim"], GLASS))
        self.outside = Rays(room.cabin(m["trim"]))
        self.body = Rays(room.shape(m["trim"]))
        self.parts, self.roof_parts, self.ledges = [], [], []
        self.blades = {}  # How `wipers` is called for this vehicle.
        self.foot = self.windscreen(0, room.front_low)[0][2]

    # ------------------------------------------------------------ Measuring

    def windscreen(self, x, y):
        """The glass at a point as seen from the front, and the way out of it."""
        for shrink in (1, 0.985, 0.97, 0.94, 0.9):
            place, normal = self.glass.cast([x * shrink, y, 5], [0, 0, -1])
            if place is not None and normal[2] > 0.05:
                return np.array([x, y, place[2]]), normal
        raise ValueError(f"no windscreen at {x}, {y}")

    def half(self, y, z):
        """Half the width between the side windows."""
        place = self.glass.cast([3, y, z], [-1, 0, 0])[0]
        return 0.0 if place is None else place[0]

    def at(self, x, below, ahead):
        """A point seen from the eyes. `x` counts from the driver toward the middle."""
        return self.eyes + [-x, -below, ahead]

    def nearest(self):
        """Measures how far a point is from everything built so far."""
        points, faces = [], []
        for item in self.parts:
            start = sum(map(len, points))
            points.append(coords(item))
            faces += [[start + v for v in p.vertices] for p in item.data.polygons]
        tree = BVHTree.FromPolygons(np.concatenate(points).tolist(), faces)
        return lambda p: tree.find_nearest(Vector(p))[3]

    def clear(self, x, below, ahead, room):
        """How far ahead something can stand with `room` to the front of the dashboard."""
        y, z, lean = self.front
        return min(ahead, z - self.eyes[2] + float(self.bow(self.eyes[0] - x)) - (y - self.eyes[1] + below) * np.tan(lean) - room)

    # ------------------------------------------------------------ Placing

    def add(self, item, x, below, ahead, lean=0.0, turn=0.0):
        """Puts a part, or a list of them, around the driver."""
        for piece in item if isinstance(item, list) else [item]:
            self.parts.append(placed(piece, self.at(x, below, ahead), lean_of(lean, turn)))

    def on(self, item, x, down, out=0.0, turn=0.0):
        """Puts a part on the front of the dashboard. `x` counts from the middle of the car, + is the driver's side."""
        y, z, lean = self.front
        place = np.array([x, y - down * np.cos(lean) + out * np.sin(lean), z - down * np.sin(lean) - out * np.cos(lean) + self.bow(x)])
        for piece in item if isinstance(item, list) else [item]:
            self.parts.append(placed(piece, place, lean_of(lean, turn)))

    # ------------------------------------------------------------ Dashboard

    EDGES = dict(
        soft=[(0.05, 0.0), (0.022, -0.004), (0.006, -0.014), (0.0, -0.03), (0.007, -0.047), (0.03, -0.055)],
        thin=[(0.03, 0.0), (0.008, -0.002), (0.0, -0.01), (0.002, -0.02), (0.02, -0.024)],
        sharp=[(0.012, 0.0), (0.0, -0.008), (0.012, -0.05), (0.04, -0.054)],
        thick=[(0.07, 0.004), (0.03, 0.0), (0.008, -0.016), (0.0, -0.045), (0.01, -0.078), (0.045, -0.09)],
    )

    def dashboard(self, material, reach, edge="soft", deck=0.0, crown=0.0, bow=lambda x: 0 * x, stitch=True, soft=50):
        """The top of the dashboard, from the glass to an edge `reach` ahead of the eyes. `bow` moves the edge along the car."""
        room = self.room
        self.bow = bow
        self.deck = room.front_low - 0.006 + deck
        self.edge_z = self.eyes[2] + reach
        edge = self.EDGES[edge] if isinstance(edge, str) else edge
        low = room.front_low
        wide = room.front_half(low) + 0.045
        shares = np.sin(np.linspace(-1, 1, 41) * np.pi / 2) * 0.35 + np.linspace(-1, 1, 41) * 0.65
        rows = []
        for share in shares:
            ahead = self.windscreen(share * wide, low - 0.012)[0]
            side = share * (self.half(low, self.edge_z) + 0.01)
            back = self.edge_z + bow(side)
            tips = [[side, self.deck + y, back + z] for z, y in edge]
            start = np.array([ahead[0], min(low - 0.012, self.deck + 0.004), ahead[2] - 0.006])
            line = [start + (np.array(tips[0]) - start) * t + [0, crown * np.sin(np.pi * t), 0] for t in (0.25, 0.5, 0.75)]
            rows.append(np.array([start - [0, 0.07, -0.01], start, *line, *tips, [side, self.deck - 0.1, back + edge[-1][0] + 0.03]]))
        self.parts.append(shade(tube(rows, material), soft))
        under = edge[-1]
        self.front = (self.deck + under[1], self.edge_z + under[0], 0.0)
        if stitch:
            path = [[share * (self.half(low, self.edge_z) - 0.004), 0, 0] for share in np.linspace(-1, 1, 49)]
            path = [[x, self.deck + edge[1][1] + 0.0035, self.edge_z + bow(x) + edge[1][0] + 0.012] for x, _, _ in path]
            self.parts.append(shade(along(path, [0.0019] * 49, self.m["stitch"], 6, 0.6), 180))

    def panel(self, material, height=0.3, lean=0.25, out=0.0, soft=50, low=None):
        """The front of the dashboard below its edge. It leans away further down when `lean` is negative."""
        y, z, _ = self.front
        z -= out
        self.front = (y, z, lean)
        c, s = np.cos(lean), np.sin(lean)
        bottom = self.half(self.room.side_low, z)
        rows = []
        for share in np.linspace(-1, 1, 41):
            x = share * (bottom + 0.01)
            b = z + self.bow(x)
            rows.append(np.array([[x, y + 0.012, b + 0.004], [x, y, b], *[[x, y - height * t * c, b - height * t * s] for t in (0.33, 0.66, 0.97)], [x, y - height * c, b - height * s + 0.012], [x, y - height * c - 0.02, b + 0.16], [x, y + 0.012, b + 0.16]]))
        self.parts.append(shade(tube(rows, material), soft))
        # The dark below it.
        end = z - height * s
        self.parts.append(box([0, y - height * c - 0.16, end + 0.12], [bottom * 2, 0.34, 0.05], low or self.m["trim"], 0))

    def strip(self, material, down, height, depth=0.008, left=None, right=None):
        """A band across the front of the dashboard."""
        y, z, lean = self.front
        wide = self.half(self.room.side_low, z) + 0.004
        a, b = -wide if right is None else right, wide if left is None else left
        rows = []
        for x in np.linspace(a, b, max(3, int((b - a) / 0.04))):
            ring = np.array([[-height / 2, -0.004], [-height / 2, depth - 0.002], [-height / 2 + 0.002, depth], [height / 2 - 0.002, depth], [height / 2, depth - 0.002], [height / 2, -0.004]])
            up, out = ring[:, 0] - down, ring[:, 1]
            rows.append(np.stack([np.full(6, x), y + up * np.cos(lean) + out * np.sin(lean), z + self.bow(x) + up * np.sin(lean) - out * np.cos(lean)], 1))
        self.parts.append(shade(tube(rows, material), 40))

    # ------------------------------------------------------------ Dials

    def cowl(self, x, below, ahead, width, height, material=None, power=3.2, depth=0.16, wall=0.009, slant=0.03, face=0.25, inner=None):
        """A hood around the dials. Its upper edge reaches out by `slant`. The dials stand on a
        plate inside, which leans back by `face` and stays in front of the dashboard."""
        a = circle(48)

        self.level = below
        self.face = self.edge_z - self.eyes[2] + float(self.bow(self.eyes[0] - x)) - height / 2 * np.sin(face) - 0.006, face
        ahead = min(ahead, self.face[0] - height / 2 * np.sin(face) - 0.008)

        def ring(grow, z, tilt=1.0):
            c, s = np.cos(a), np.sin(a)
            u, v = np.sign(c) * np.abs(c) ** (2 / power), np.sign(s) * np.abs(s) ** (2 / power)
            return np.stack([u * (width / 2 + grow), v * (height / 2 + grow), z + tilt * slant * smoothstep(-0.4, 0.9, v)], 1)

        self.add(shade(tube([ring(-0.004, -depth, 0), ring(0, -depth * 0.6, 0.5), ring(0, 0), ring(-wall * 0.4, 0.004), ring(-wall, 0), ring(-wall - 0.004, -0.05, 0)], material or self.m["dash"], bottom=False, top=False), 45), x, below, ahead)
        back = tube([ring(-wall * 0.6, z, 0) * [1, 1 / np.cos(face), 1] for z in (-0.003, 0.0)], inner or self.m["trim"])
        self.add(shade(back, 30), x, below, self.face[0], face)

    def pod(self, x, below, ahead, radius, material=None, depth=0.14, lean=0.2, rim=None, turn=0.0):
        """A round housing for one dial, with a rim."""
        dark = material or self.m["dash"]
        self.add([
            turned_part([(-depth, radius * 0.72), (-depth * 0.6, radius + 0.004), (0.004, radius + 0.011), (0.012, radius + 0.009), (0.012, radius + 0.005), (-0.004, radius + 0.003)], dark, 40),
            turned_part([(-0.004, radius + 0.0055), (0.0145, radius + 0.0055), (0.0165, radius + 0.003), (0.004, radius)], rim or self.m["metal"], 40, top=False, bottom=False),
        ], x, below, ahead, lean, turn)

    def inside(self, item, x, below):
        """Puts a part on the plate of the last `cowl`, whose middle is `level` below the eyes."""
        ahead, lean = self.face
        self.add(item, x, below, ahead - np.tan(lean) * (below - self.level) - 0.004, lean)

    def dial(self, name, x, below, radius, ahead=None, lean=0.0, rim=None, turn=0.0):
        """A place for a dial of the game, `Revs` or `Speed`, with its needle. It stands in the last `cowl`, or `ahead`."""
        m = self.m
        if ahead is None:
            lean = self.face[1]
            ahead = self.face[0] - np.tan(lean) * (below - self.level) - 0.012
        if rim is not False:
            self.add(turned_part([(-0.012, radius + 0.005), (0.005, radius + 0.005), (0.007, radius + 0.003), (0.004, radius), (-0.004, radius)], rim or m["metal"], 40, top=False, bottom=False), x, below, ahead, lean, turn)
        seat = anchor(f"dial{name}", self.at(x, below, ahead), lean_of(lean, turn), radius)
        needle = join([box([0, 0.36, 0], [0.07, 0.94, 0.03], m["stitch"], 0.006), turned_part([(-0.02, 0.13), (0.05, 0.12)], m["trim"], 18)], f"needle{name}")
        put(needle, [0, 0, 0.055], parent=seat)

    def display(self, x, below, width, height, frame=None):
        """A screen the game draws on, in the last `cowl`."""
        lean = self.face[1]
        ahead = self.face[0] - np.tan(lean) * (below - self.level) - 0.013
        self.add([plate(width + 0.016, height + 0.016, 0.012, frame or self.m["trim"], 0.006, z=-0.013)], x, below, ahead, lean)
        seat = anchor("screenDials", self.at(x, below, ahead) + lean_of(lean) @ [0, 0, 0.0004], lean_of(lean))
        seat["width"], seat["height"] = width, height

    def gauge(self, radius=0.024, angle=40, rim=None):
        """A small dial that only looks like one."""
        m = self.m
        items = [
            turned_part([(-0.004, radius + 0.004), (0.008, radius + 0.004), (0.01, radius + 0.002), (0.006, radius)], rim or m["metal"], 28, top=False),
            turned_part([(-0.004, radius + 0.001), (0.004, radius + 0.001)], m["trim"], 28),
        ]
        for t in np.radians(np.linspace(-120, 120, 7)):
            tick = box([0, radius * 0.8, 0.0044], [0.0016, radius * 0.22, 0.0012], m["ivory"], 0)
            items.append(move(tick, lambda p, t=t: np.stack([p[:, 0] * np.cos(t) + p[:, 1] * np.sin(t), p[:, 1] * np.cos(t) - p[:, 0] * np.sin(t), p[:, 2]], 1)))
        t = np.radians(angle)
        needle = box([0, radius * 0.36, 0.0062], [0.002, radius * 0.86, 0.0012], m["stitch"], 0)
        items.append(move(needle, lambda p: np.stack([p[:, 0] * np.cos(t) + p[:, 1] * np.sin(t), p[:, 1] * np.cos(t) - p[:, 0] * np.sin(t), p[:, 2]], 1)))
        items.append(turned_part([(0.0045, radius * 0.16), (0.008, radius * 0.14)], m["trim"], 14))
        return items

    # ------------------------------------------------------------ Small things

    def round_vent(self, radius=0.034, rim=None, slats=4):
        m = self.m
        items = [
            turned_part([(-0.006, radius + 0.004), (0.011, radius + 0.004), (0.014, radius + 0.001), (0.011, radius - 0.003), (0.0, radius - 0.003)], rim or m["metal"], 30, top=False),
            turned_part([(-0.006, radius - 0.002), (0.0005, radius - 0.002)], m["trim"], 30),
        ]
        for y in np.linspace(-0.62, 0.62, slats) * radius:
            items.append(box([0, y, 0.006], [np.sqrt((radius - 0.0032) ** 2 - y**2) * 2, 0.0026, 0.0085], m["dash"], 0))
        return items

    def vent(self, width, height, slats=4, rim=None, corner=0.006, upright=False):
        m = self.m
        items = [bezel(width + 0.012, height + 0.012, 0.0065, 0.012, rim or m["trim"], corner), plate(width + 0.002, height + 0.002, 0.004, m["trim"], corner * 0.6, 0.0004, -0.003)]
        for t in np.linspace(-0.5, 0.5, slats * 2 + 1)[1::2]:
            size, at = ([0.0028, height, 0.008], [t * width, 0, 0.0052]) if upright else ([width, 0.0028, 0.008], [0, t * height, 0.0052])
            items.append(box(at, size, m["dash"], 0))
        items.append(box([0, 0, 0.0085], [0.007, 0.012, 0.007], m["metal"], 0.0015))
        return items

    def knob(self, radius=0.013, material=None, height=0.02, mark=True):
        m = self.m
        items = [turned_part([(-0.003, radius * 1.18), (0.003, radius * 1.18), (0.0035, radius), (height - 0.002, radius * 0.9), (height, radius * 0.72)], material or m["metal"], 22)]
        if mark:
            items.append(box([0, radius * 0.5, height], [0.0022, radius * 0.62, 0.0012], m["stitch"], 0))
        return items

    def buttons(self, columns, rows, width=0.018, height=0.012, gap=0.004, lit=()):
        m = self.m
        items = []
        for c in range(columns):
            for r in range(rows):
                x, y = (c - (columns - 1) / 2) * (width + gap), ((rows - 1) / 2 - r) * (height + gap)
                key = plate(width, height, 0.007, m["dash"], 0.002, 0.0015, -0.001)
                items.append(move(key, lambda p, x=x, y=y: p + [x, y, 0]))
                if (c, r) in lit:
                    items.append(box([x, y, 0.0063], [width * 0.45, 0.0022, 0.0012], m["screen"], 0))
        return items

    def toggle(self, material=None):
        return [turned_part([(-0.002, 0.0085), (0.003, 0.0085), (0.005, 0.0055)], self.m["metal"], 16), shade(along([[0, 0, 0.004], [0, 0.007, 0.014], [0, 0.014, 0.024]], [0.0026, 0.0032, 0.0044], material or self.m["metal"], 10), 60)]

    def radio(self, width=0.18, height=0.052, screen=0.55, knobs=True, buttons=0):
        m = self.m
        items = [plate(width, height, 0.01, m["trim"], 0.004, 0.002, -0.002), plate(width * screen, height * 0.46, 0.003, m["screen"], 0.002, 0.0008, 0.0075)]
        if knobs:
            for x in (-0.5, 0.5):
                items += [move(piece, lambda p, x=x: p + [x * (width - height * 0.62), 0, 0.007]) for piece in self.knob(height * 0.21, mark=False)]
        for k in range(buttons):
            x = (k - (buttons - 1) / 2) * width * screen / buttons
            items.append(box([x, -height * 0.36, 0.0095], [width * screen / buttons * 0.72, height * 0.13, 0.004], m["metal"], 0.0008))
        return items

    # ------------------------------------------------------------ Steering

    def wheel(self, below=0.385, ahead=0.475, radius=0.18, tube=0.0155, lean=22, rim=None, spokes=(4, 176, 270), spoke="bar", spoke_material=None, hub=0.05, hub_shape="round", hub_material=None, badge=None, flat=0.0, mark=None, wood=None, ring=None, dish=0.012, x=0.0):
        """The game turns it around its own axis. Its local axes are those of the car: z ahead, away from the driver."""
        m = self.m
        rim = rim or m["leather"]
        metal = spoke_material or m["metal"]
        t = circle(72)
        edge = np.where(np.sin(t) < -0.2, np.minimum(radius, (radius - flat) / np.maximum(0.2, -np.sin(t))), radius) if flat else np.full(72, radius)
        for _ in range(3):
            edge = (np.roll(edge, 1) + edge * 2 + np.roll(edge, -1)) / 4
        reach = lambda angle: np.interp(angle % (2 * np.pi), np.append(t, 2 * np.pi), np.append(edge, edge[0]))  # noqa: E731
        ring_at = lambda angles, r=None: np.stack([np.cos(angles) * (reach(angles) if r is None else r), np.sin(angles) * (reach(angles) if r is None else r), np.zeros(len(angles))], 1)  # noqa: E731
        parts = [closed_loop(ring_at(t), np.full(72, tube), rim)]
        if wood:  # The upper and lower part of the rim in another material.
            for middle in (np.pi / 2, 3 * np.pi / 2):
                a = np.linspace(middle - 0.62, middle + 0.62, 25)
                parts.append(shade(along(ring_at(a), [tube * 1.05] * 25, wood, 14), 60))
        if mark:
            a = np.linspace(np.pi / 2 - 0.09, np.pi / 2 + 0.09, 7)
            parts.append(shade(along(ring_at(a), [tube * 1.07] * 7, mark, 14), 60))
        for angle in np.radians(spokes):
            across = np.array([-np.sin(angle), np.cos(angle), 0])
            r = reach(angle)
            path = [ring_at(np.array([angle]), d)[0] + [0, 0, dish * (1 - d / r)] for d in np.linspace(hub * 0.6, r - tube * 0.2, 7)]
            if spoke == "bar":
                parts.append(shade(along(path, np.interp(np.linspace(0, 1, 7), [0, 0.5, 1], [0.028, 0.017, 0.02]), metal, 14, 0.24), 60))
            elif spoke == "wide":
                parts.append(shade(along(path, np.interp(np.linspace(0, 1, 7), [0, 0.6, 1], [0.04, 0.026, 0.03]), metal, 14, 0.34), 60))
            elif spoke == "thin":
                parts.append(shade(along(path, [0.0062] * 7, metal, 10, 0.8), 60))
            elif spoke == "wires":
                for k in (-0.013, -0.0045, 0.0045, 0.013):
                    parts.append(shade(along([p + across * k for p in path], [0.0028] * 7, metal, 8), 180))
            elif spoke == "holes":
                size = np.array([[hub * 0.6, 0.026], [r * 0.55, 0.0165], [r - tube * 0.4, 0.0195]])
                border = [(d, w) for d, w in size] + [(d, -w) for d, w in size[::-1]]
                blade = prism(outline(border, 0.003), "z", -0.0018, 0.0018, metal)
                for d, s in zip(np.linspace(hub + 0.024, r - tube - 0.018, 3), (0.0098, 0.0082, 0.0074)):
                    a = circle(18)
                    minus(blade, prism(np.stack([d + np.cos(a) * s, np.sin(a) * s], 1), "z", -0.01, 0.01, metal))
                along_spoke = np.array([np.cos(angle), np.sin(angle), 0])
                parts.append(shade(move(blade, lambda p, u=along_spoke, v=across: p[:, :1] * u + p[:, 1:2] * v + np.stack([p[:, 0] * 0, p[:, 0] * 0, p[:, 2] + dish * (1 - p[:, 0] / r)], 1)), 30))
        back = turned_part([(0.06, 0.028), (0.02, hub * 0.86), (dish * 0.4, hub * 0.92)], m["trim"], 32)
        parts.append(back)
        lean = np.radians(lean)
        axes = np.array([[1, 0, 0], [0, np.cos(lean), np.sin(lean)], [0, -np.sin(lean), np.cos(lean)]]).T
        # Closer to the driver until fingers fit between the rim and what is behind it.
        near = self.nearest()
        top = ring_at(np.radians(np.arange(-65, 246, 10))) @ axes.T
        while min(near(self.at(x, below, ahead) + p) for p in top) < tube + 0.024:
            ahead -= 0.005
        skin = hub_material or m["trim"]
        if hub_shape == "round":
            parts.append(turned_part([(dish + 0.006, hub * 0.97), (-0.006, hub), (-0.014, hub * 0.9), (-0.0185, hub * 0.55), (-0.0195, hub * 0.2)], skin, 36, 50))
        else:  # A cushion, `hub_shape` gives its width and height.
            w, h = hub_shape
            pad = pillow([w / 2, h / 2, 0.017], [min(w, h) * 0.24, min(w, h) * 0.24, 0.015], skin, (7, 5, 3))
            parts.append(move(pad, lambda p: np.stack([p[:, 0] * (1 + 0.5 * p[:, 1] / h), p[:, 1] - 0.004, p[:, 2] - 0.004 - 0.006 * np.exp(-((p[:, 0] / w * 2.4) ** 2))], 1)))
        front = -0.0195 if hub_shape == "round" else -0.0255
        if badge:
            parts.append(turned_part([(front + 0.006, 0.0135), (front - 0.0012, 0.0128), (front - 0.0022, 0.011)], badge, 24))
        if ring:  # A horn ring.
            parts.append(closed_loop(np.stack([np.cos(t) * ring, np.sin(t) * ring, np.full(72, -0.004)], 1), np.full(72, 0.0034), m["metal"], 10))
        wheel = join(parts, "wheel")
        middle = self.at(x, below, ahead)
        put(wheel, middle, axes)
        rim = anchor("rim", [0, 0, 0], parent=wheel)
        # Where the left hand holds it, clear of the spoke below.
        beside = [angle if angle < 180 else angle - 360 for angle in spokes]
        rim["reach"], rim["radius"] = radius, tube
        rim["hold"] = float(np.clip(max([a for a in beside if a < 60], default=0) + 20, 22, 42))
        self.steering = middle, axes

    def column(self, stalks=2, material=None, tip=None, straight=False):
        """What stays still behind the steering wheel, as far as the dashboard."""
        m = self.m
        middle, axes = self.steering
        length = max(0.2, self.edge_z + 0.09 - middle[2])
        parts = [turned_part([(0.05, 0.036), (0.062, 0.046), (length * 0.6, 0.05), (length, 0.056)], material or m["trim"], 28)]
        for side in (1, -1)[:stalks]:
            path = [[side * 0.03, 0.012, 0.085], [side * 0.09, 0.02, 0.08], [side * 0.145, 0.034 if not straight else 0.02, 0.068]]
            parts.append(shade(along(path, [0.0068, 0.0055, 0.0082] if not straight else [0.004, 0.0036, 0.0036], m["trim"] if not straight else m["metal"], 10, 0.75), 40))
            parts.append(shade(ball(path[-1], [0.011, 0.0085, 0.0085], tip or m["metal"], 14, 8), 180))
        self.parts += [placed(item, middle, axes) for item in parts]

    # ------------------------------------------------------------ Hand controls

    def _stick(self, name, base, tip, build, hold, radius, hold_axes=None):
        """A lever that turns around its foot. Its own y runs along it, z ahead."""
        way = np.subtract(tip, base)
        length = np.linalg.norm(way)
        up = way / length
        side = np.cross(up, [0, 0, 1.0])
        side /= np.linalg.norm(side)
        axes = np.stack([side, up, np.cross(side, up)], 1)
        item = put(join(build(length), name), base, axes)
        anchor(hold, [0, length, 0], np.eye(3) if hold_axes is None else hold_axes, parent=item)["radius"] = radius

    def lever(self, kind="ball", x=0.255, below=0.43, ahead=0.56, foot=0.23, back=0.03, material=None, ring=None, boot=None, shaft=None):
        """The gear lever. The hand lies on the knob, or grips it like a pistol."""
        m = self.m
        knob, metal = material or m["leather"], shaft or m["metal"]
        tip = self.at(x, below, self.clear(x, below, ahead, 0.085))
        base = tip + [0, -foot, back]
        rings = {
            "ball": [[-0.024, 0.011], [-0.021, 0.016], [-0.012, 0.022], [0, 0.0255], [0.012, 0.022], [0.02, 0.0155], [0.024, 0.007]],
            "pear": [[-0.045, 0.011], [-0.04, 0.0165], [-0.02, 0.0215], [0.005, 0.0265], [0.018, 0.024], [0.026, 0.0165], [0.029, 0.007]],
            "cap": [[-0.05, 0.012], [-0.045, 0.0165], [-0.012, 0.018], [0.0, 0.0265], [0.012, 0.0285], [0.021, 0.026], [0.024, 0.016]],
            "egg": [[-0.03, 0.009], [-0.027, 0.0135], [-0.014, 0.019], [0.002, 0.021], [0.017, 0.0165], [0.024, 0.007]],
        }

        def build(length):
            parts = [shade(loft([[0, 0.0125, 0.0125], [length * 0.6, 0.0085, 0.0085], [length - 0.02, 0.0068, 0.0068]], metal, 14), 40)]
            if kind == "pistol":
                parts.append(shade(along([[0, length - 0.09, 0.006], [0, length - 0.05, 0.004], [0, length, 0.0], [0, length + 0.045, -0.006], [0, length + 0.058, -0.016]], [0.0135, 0.0175, 0.018, 0.0185, 0.0165], knob, 18, 1.0), 60))
                parts.append(shade(along([[0, length + 0.05, 0.004], [0, length + 0.06, 0.02]], [0.01, 0.0075], m["metal"], 12), 50))
                parts.append(shade(loft([[length - 0.096, 0.0165, 0.0165], [length - 0.088, 0.0165, 0.0165]], m["metal"], 18), 40))
            else:
                parts.append(shade(loft([[length + y, r, r] for y, r in rings[kind]], knob, 26), 60))
                collar = length + rings[kind][0][0]
                parts.append(shade(loft([[collar - 0.007, 0.0118, 0.0118], [collar + 0.002, 0.0125, 0.0125]], ring or m["metal"], 20), 40))
            return parts

        if kind == "pistol":
            self._stick("lever", base, tip, build, "leverGrip", 0.018)
        else:
            self._stick("lever", base, tip, build, "leverKnob", max(r for _, r in rings[kind]))
        if boot is not False:
            floor = base + [0, 0.02, -0.002]
            up = (tip - base) / np.linalg.norm(tip - base)
            rows = [(0.0, 0.056, 0.066), (0.012, 0.055, 0.062), (0.032, 0.045, 0.05), (0.046, 0.043, 0.047), (0.066, 0.032, 0.036), (0.08, 0.031, 0.034), (0.1, 0.02, 0.022), (0.115, 0.0125, 0.0125)]
            a = circle(24)
            self.parts.append(shade(tube([floor + up * h + np.stack([np.cos(a) * w, np.zeros(24), np.sin(a) * d], 1) for h, w, d in rows], boot or m["leather"]), 70))
            self.parts.append(shade(tube([floor + [0, y, 0] + np.stack([np.cos(a) * w, np.zeros(24), np.sin(a) * (w + 0.01)], 1) for y, w in ((-0.004, 0.066), (0.006, 0.066), (0.008, 0.06))], m["metal"]), 40))
        self.console_top = base[1] + 0.02

    def dash_lever(self, x=0.27, below=0.335, ahead=0.56, reach=0.17, material=None, ring=None):
        """A gear lever that stands out of the dashboard."""
        m = self.m
        tip = self.at(x, below, ahead)
        base = tip + [-0.005, -0.075, reach]

        def build(length):
            return [
                shade(loft([[0, 0.012, 0.012], [length - 0.02, 0.0075, 0.0075]], m["metal"], 14), 40),
                shade(loft([[length + y, r, r] for y, r in ([-0.026, 0.011], [-0.02, 0.018], [0, 0.026], [0.014, 0.0225], [0.024, 0.009])], material or m["leather"], 26), 60),
                shade(loft([[length - 0.034, 0.0125, 0.0125], [length - 0.024, 0.0135, 0.0135]], ring or m["metal"], 20), 40),
            ]

        # The hand still comes from above.
        way = (tip - base) / np.linalg.norm(tip - base)
        tilt = np.arctan2(-way[2], way[1]) * 0.72
        c, s = np.cos(tilt), np.sin(tilt)
        self._stick("lever", base, tip, build, "leverKnob", 0.026, np.array([[1, 0, 0], [0, c, s], [0, -s, c]]).T)
        axes = lean_of(-tilt * 0.3)
        self.parts.append(placed(turned_part([(-0.02, 0.05), (0.008, 0.045), (0.016, 0.03), (0.024, 0.016)], m["leather"], 26, 60), base, axes))

    def brake_stick(self, x=0.355, below=0.42, ahead=0.62, foot=0.24, back=0.03, material=None, ring=None, shaft=None):
        """The upright handbrake of a drift car."""
        m = self.m
        tip = self.at(x, below, self.clear(x, below, ahead, 0.07))

        def build(length):
            return [
                shade(loft([[0, 0.016, 0.011], [length - 0.05, 0.012, 0.009]], shaft or m["metal"], 14, 4), 40),
                shade(loft([[length - 0.066, 0.0165, 0.0165], [length - 0.058, 0.0178, 0.0178], [length + 0.055, 0.0178, 0.0178], [length + 0.066, 0.019, 0.019], [length + 0.076, 0.0145, 0.0145]], material or m["leather"], 22), 60),
                shade(loft([[length - 0.072, 0.0192, 0.0192], [length - 0.064, 0.0192, 0.0192]], ring or m["stitch"], 22), 40),
                shade(loft([[length + 0.074, 0.011, 0.011], [length + 0.081, 0.0095, 0.0095]], m["metal"], 18), 40),
            ]

        self._stick("handbrake", tip + [0, -foot, back], tip, build, "handbrakeGrip", 0.0178)

    def brake_handle(self, x=0.2, below=0.43, ahead=0.6, material=None, shaft=None):
        """A handle below the dashboard that is pulled out toward the driver."""
        m = self.m
        ahead = self.clear(x, below, ahead, 0.065)
        grip = [shade(along([[u, 0, 0] for u in np.linspace(-0.062, 0.062, 11)], [0.0125, 0.0155, 0.0165, 0.0165, 0.0165, 0.0165, 0.0165, 0.0165, 0.0165, 0.0155, 0.0125], material or m["trim"], 18), 60)]
        grip.append(shade(along([[0, 0, z] for z in np.linspace(0, 0.24, 5)], [0.0075] * 5, shaft or m["metal"], 14), 60))
        item = put(join(grip, "handbrake"), self.at(x, below, ahead))
        item["pull"] = 1
        # The thumb points to the driver's side.
        anchor("handbrakeGrip", [0, 0, 0], np.array([[0, 1, 0], [1, 0, 0], [0, 0, -1]], float).T, parent=item)["radius"] = 0.0165
        self.parts.append(placed(turned_part([(-0.05, 0.022), (0.0, 0.022), (0.004, 0.017)], m["trim"], 22), self.at(x, below, ahead + 0.075), lean_of()))

    def console(self, material=None, width=0.2, top=None, front=None, back=-0.45, step=0.0, edge=0.02, middle=0.0):
        """The tunnel between the seats."""
        top = self.console_top if top is None else self.eyes[1] - top
        z0 = self.eyes[2] + back
        z1 = self.edge_z + 0.14 if front is None else self.eyes[2] + front
        rows = []
        for z in np.linspace(z0, z1, 15):
            y = top + step * smoothstep(z1 - 0.32, z1 - 0.1, z)
            ring = outline([(-width / 2, y - 0.5), (width / 2, y - 0.5), (width / 2, y), (-width / 2, y)], edge)
            rows.append(np.column_stack([ring[:, 0] + middle, ring[:, 1], np.full(len(ring), z)]))
        self.parts.append(shade(tube(rows, material or self.m["dash"]), 45))

    # ------------------------------------------------------------ Doors, floor and seats

    def doors(self, upper=None, insert=None, lower=None, rest=None, crank=False, grille=False, stitch=True, soft=50, handle=None, pocket=True, bar=False):
        """The inside of the doors follows the side windows."""
        m = self.m
        upper, insert, lower = upper or m["dash"], insert or m["leather"], lower or m["trim"]
        belt = self.room.side_low
        back = max(self.room.rear, self.eyes[2] - 1.0)
        zs = np.linspace(self.edge_z + 0.16, back, 33)
        wide = np.array([self.half(belt - 0.004, z) or 0 for z in zs])
        known = wide > 0
        wide = np.interp(-zs, -zs[known], wide[known])
        ey, ez = self.eyes[1], self.eyes[2]

        def wall(profile, material, span=None):
            """`profile` is a closed line of [inward, height above the belt]."""
            keep = np.ones(len(zs), bool) if span is None else (zs <= ez + span[0]) & (zs >= ez + span[1])
            rows = [np.array([[w - i, belt + y, z] for i, y in profile]) for z, w in zip(zs[keep], wide[keep])]
            for side in (1, -1):
                self.parts.append(shade(tube([row * [side, 1, 1] for row in rows], material), soft))

        wall([(0.0, -0.09), (0.002, 0.003), (0.03, 0.008), (0.047, 0.004), (0.054, -0.01), (0.056, -0.1), (0.045, -0.115)], upper)
        wall([(0.0, -0.1), (0.044, -0.108), (0.047, -0.14), (0.047, -0.3), (0.04, -0.33), (0.0, -0.33)], insert)
        wall([(0.0, -0.32), (0.046, -0.325), (0.055, -0.345), (0.055, -0.62), (0.0, -0.62)], lower)
        if stitch:
            for side in (1, -1):
                self.parts.append(shade(along([[side * (w - 0.0565), belt - 0.03, z] for z, w in zip(zs, wide)], [0.0018] * len(zs), m["stitch"], 6), 180))
        wall([(0.03, -0.2), (0.085, -0.2), (0.098, -0.207), (0.1, -0.225), (0.092, -0.24), (0.03, -0.262)], rest or upper, (0.34, -0.3))
        width_at = lambda ahead: np.interp(-(ez + ahead), -zs, wide)  # noqa: E731
        for side in (1, -1):
            w = width_at(0.36)
            pull = along([[w - 0.044, 0.41, 0], [w - 0.058, 0.4, 0], [w - 0.066, 0.385, 0], [w - 0.067, 0.352, 0], [w - 0.066, 0.32, 0], [w - 0.058, 0.305, 0], [w - 0.044, 0.295, 0]], [0.0062] * 7, handle or m["metal"], 10)
            self.parts.append(shade(move(pull, lambda p: np.stack([p[:, 0] * side, p[:, 2] + belt - 0.15, p[:, 1] + ez], 1)), 50))
            if crank:
                hub = np.array([width_at(0.2) - 0.05, belt - 0.285, ez + 0.2])
                pieces = [along([hub, hub - [0.012, 0, 0]], [0.016, 0.014], m["metal"], 18), along([hub - [0.012, 0, 0], hub - [0.018, -0.03, 0.03], hub - [0.018, -0.055, 0.052]], [0.006, 0.005, 0.006], m["metal"], 10), ball(hub - [0.034, -0.055, 0.052], [0.018, 0.011, 0.011], m["ivory"], 14, 8)]
                self.parts += [shade(move(p, lambda q: q * [side, 1, 1]) if side < 0 else p, 50) for p in pieces]
            if grille:
                hub = np.array([width_at(0.42) - 0.053, belt - 0.42, ez + 0.42])
                rings = [turned_part([(-0.004, 0.06), (0.006, 0.06), (0.008, 0.054), (0.003, 0.05)], m["dash"], 30), turned_part([(-0.002, 0.051), (0.0035, 0.051), (0.007, 0.02)], m["metal"], 30, 60)]
                inward = np.array([[0, 0, 1], [0, 1, 0], [-1, 0, 0]], float).T if side > 0 else np.array([[0, 0, -1], [0, 1, 0], [1, 0, 0]], float).T
                self.parts += [placed(p, hub * [side, 1, 1], inward) for p in rings]
            if bar:  # A strong handle beside the windscreen.
                z = self.edge_z + 0.02
                w = width_at(z - ez)
                self.parts.append(shade(along(np.array([[w - 0.03, belt + 0.05, z], [w - 0.075, belt + 0.075, z - 0.01], [w - 0.09, belt + 0.18, z - 0.05], [w - 0.06, belt + 0.27, z - 0.08]]) * [side, 1, 1], [0.011] * 4, m["trim"], 12), 60))
        # The floor.
        self.parts.append(box([0, 0.3, (zs[0] + back) / 2], [wide.max() * 2, 0.03, zs[0] - back + 0.3], m["trim"], 0))

    def seats(self, kind="comfort", material=None, middle=None, seam=None, x=None, width=0.25, places=(1, -1), back=0.11, low=0.62):
        """`middle` is another material for the parts one sits on."""
        m = self.m
        skin, middle, seam = material or m["leather"], middle or material or m["leather"], seam or m["stitch"]
        ex, ey, ez = self.eyes
        x = ex if x is None else x
        for side in places:
            hip = np.array([side * x, ey - low, ez - back])
            lean = -0.24
            up = np.array([0, np.cos(lean), np.sin(lean)])
            behind = np.array([0, np.sin(lean) * -1, np.cos(lean)]) * -1

            def spot(across, height, out):
                return hip + [across, 0, 0] + up * height - behind * out

            tilt = np.array([[1, 0, 0], up, -behind]).T
            pieces = []

            def cushion(half, radius, stuff, across, height, out, puff=0.0):
                pieces.append(placed(pillow(half, radius, stuff, puff=puff), spot(across, height, out), tilt))

            if kind == "bench":
                if side < 0:
                    continue
                wide = self.half(self.room.side_low, ez - 0.1) - 0.09
                pieces += [placed(pillow([wide, 0.3, 0.075], 0.06, skin, (15, 5, 3)), [0, hip[1] + 0.27, hip[2] - 0.06], tilt), placed(pillow([wide, 0.08, 0.27], 0.06, skin, (15, 3, 5)), [0, hip[1] - 0.06, hip[2] + 0.18], np.eye(3))]
                for k in np.arange(-0.6, 0.61, 0.12):
                    if abs(k) < wide - 0.05:
                        pieces.append(shade(along([[k, *(spot(0, h, 0.017)[1:])] for h in (0.05, 0.27, 0.5)], [0.004] * 3, seam, 6, 0.6), 180))
            else:
                bolster = {"bucket": 0.055, "comfort": 0.03, "plain": 0.0}[kind]
                inner = width - (0.05 if bolster else 0)
                cushion([inner, 0.29, 0.06], 0.045, middle, 0, 0.27, 0.0, 0.25)
                pieces.append(placed(pillow([inner, 0.065, 0.25], 0.05, middle, puff=0.0), hip + [0, 0.0, 0.2], np.eye(3)))
                if bolster:
                    for s in (1, -1):
                        cushion([0.045, 0.24, 0.05 + bolster], 0.04, skin, s * (width - 0.035), 0.26, bolster * 0.7)
                        pieces.append(placed(pillow([0.045, 0.06 + bolster * 0.6, 0.24], 0.04, skin), hip + [s * (width - 0.035), bolster * 0.4, 0.2], np.eye(3)))
                if kind == "bucket":
                    cushion([0.115, 0.1, 0.045], 0.04, skin, 0, 0.62, 0.0)
                    for s in (1, -1):
                        cushion([0.085, 0.085, 0.045], 0.04, skin, s * 0.15, 0.5, 0.005)
                elif kind == "comfort":
                    cushion([0.13, 0.075, 0.045], 0.04, skin, 0, 0.665, 0.0)
                    for s in (0.05, -0.05):
                        pieces.append(shade(along([spot(s, 0.55, 0.0), spot(s, 0.62, 0.0)], [0.006, 0.006], m["metal"], 8), 60))
                for h in (0.14, 0.26, 0.38):
                    pieces.append(shade(along([spot(a * (inner - 0.03), h, 0.0605 + 0.0148 * (1 - a**2)) for a in np.linspace(-1, 1, 9)], [0.0028] * 9, seam, 6, 0.6), 180))
            self.parts += pieces

    # ------------------------------------------------------------ The body around it

    def inset(self, material, depth):
        """The cabin, smaller on every side. It shrinks as a whole, so its corners never fold."""
        item = self.room.cabin(material)
        points = coords(item)
        low, high = points.min(0), points.max(0)
        middle, half = (low + high) / 2, (high - low) / 2
        return move(item, lambda p: (p - middle) * (1 - depth / half) + middle)

    def shell(self, lining=None, pillar=None):
        """Roof and pillars with the windows of the vehicle."""
        m, room = self.m, self.room
        lining, pillar = lining or m["lining"], pillar or m["lining"]

        def skin(material):
            item = minus(self.inset(material, SKIN[0]), self.inset(material, SKIN[1]))
            low = min(room.side_low, room.front_low) - 0.012  # Above the floor of the hollow.
            return overlap(item, box([0, low + 1.5, 0], [4, 3, 8], material, 0))

        cuts = room.windows()
        if room.open:
            for item in cuts[1:]:
                remove(item)
            frame = overlap(minus(skin(pillar), cuts[0]), room.windscreen(0.07))
            self.parts.append(finish(frame, "frame", 35, 0.005))
            cuts = room.windows()
            top = skin(lining)
            minus(top, *cuts)
            minus(top, room.windscreen(0.085))
            self.roof_parts.append(finish(top, "roof", 35, 0.004))
            return
        item = minus(skin(pillar), *cuts)
        self.parts.append(finish(item, "frame", 35, 0.005))
        # The headliner has a colour of its own.
        if lining is not pillar:
            top = overlap(self.inset(lining, SKIN[1] + 0.004), box([0, room.high - 0.05 + 0.5, 0], [4, 1.0, 8], lining, 0))
            minus(top, self.inset(lining, SKIN[1] + 0.009))
            self.roof_parts.append(shade(top, 40))

    def ledge(self):
        """The painted body outside the windows, up to where the game draws the car itself."""
        room = self.room
        y = room.side_low - 0.012
        for side in (1, -1):
            rows = []
            for z in np.concatenate([np.linspace(max(room.rear, self.eyes[2] - 1.0), self.foot - 0.14, 26), np.linspace(self.foot - 0.13, self.foot + 0.012, 9)]):
                near = self.outside.cast([3, y, z], [-1, 0, 0])[0]
                inner = 0.0 if near is None else near[0] - 0.012
                outer = self.body.cast([3, room.side_low - 0.1, z], [-1, 0, 0])[0][0]
                row = []
                for share in np.linspace(0, 1, 9):
                    x = inner + (outer - 0.004 - inner) * share**0.8
                    row.append([side * x, self.body.cast([x, 4, z], [0, -1, 0])[0][1] + 0.0004, z])
                rows.append(row + [[side * (outer - 0.002), row[-1][1] - 0.05, z]])
            rows = np.array(rows)
            n, k = rows.shape[:2]
            faces = [(i * k + j, i * k + j + 1, (i + 1) * k + j + 1, (i + 1) * k + j) for i in range(n - 1) for j in range(k - 1)]
            item = make(rows.reshape(-1, 3), faces, self.m["paint"], "ledge")
            if np.mean([p.normal.z for p in item.data.polygons]) < 0:
                item.data.flip_normals()
            self.ledges.append(shade(item, 60))

    # ------------------------------------------------------------ Glass

    def sheet(self, points, metres, name):
        """A pane from a grid of points. Its texture coordinates are metres on the glass."""
        rows, columns = points.shape[:2]
        faces = [(r * columns + c, r * columns + c + 1, (r + 1) * columns + c + 1, (r + 1) * columns + c) for r in range(rows - 1) for c in range(columns - 1)]
        pane = shade(make(points.reshape(-1, 3), faces, self.m["glassPane"], name), 180)
        layer = pane.data.uv_layers.new(name="UVMap")
        flat = metres.reshape(-1, 2)
        for loop in pane.data.loops:
            layer.data[loop.index].uv = flat[loop.vertex_index]
        return pane

    def slope(self):
        """Heights on the windscreen and how far they are along the glass."""
        ys = np.linspace(self.room.front_low - 0.03, self.room.front_high + 0.02, 40)
        zs = np.array([self.windscreen(0, y)[0][2] for y in ys])
        way = np.concatenate([[0], np.cumsum(np.hypot(np.diff(ys), np.diff(zs)))])
        return ys, way - np.interp(self.room.front_low, ys, way)

    def panes(self):
        room = self.room
        ys, way = self.slope()
        rows, metres = [], []
        for y in np.linspace(ys[0], ys[-1], 12):
            wide = room.front_half(y) + 0.03
            xs = np.linspace(-wide, wide, 27)
            rows.append([self.windscreen(x, y)[0] for x in xs])
            metres.append([[x, np.interp(y, ys, way)] for x in xs])
        self.sheet(np.array(rows), np.array(metres), "paneFront")
        # The side windows end behind the driver's back.
        for side, name in ((1, "paneLeft"), (-1, "paneRight")):
            rows, metres = [], []
            back = self.eyes[2] - 0.75
            for y in np.linspace(room.side_low - 0.02, room.front_high + 0.02, 9):
                ahead = self.windscreen(0, min(max(y, room.front_low), room.front_high))[0][2]
                zs = np.linspace(back, ahead, 200)
                wide = np.array([self.half(y, z) for z in zs])
                good = zs[(wide > 0) & (np.abs(np.gradient(wide, zs)) < 1.6)]
                zs = np.linspace(max(back, good[0]), good[-1], 17)
                rows.append([[side * self.half(y, z), y, z] for z in zs])
                metres.append([[z, y * 1.06] for z in zs])
            self.sheet(np.array(rows), np.array(metres), name)

    def wipers(self, single=False, count=2):
        """Blades that reach the top of the glass. Every step of their way is a shape of its own, because the glass is bent."""
        room, m = self.room, self.m
        ys, way = self.slope()
        height = np.interp(room.front_high, ys, way)
        low, high = room.front_half(room.front_low), room.front_half(room.front_high)
        pillar = np.arctan2(height, high - low)  # How the edge of the glass leans.
        foot = -0.022
        if single:
            length = min(height * 0.955, low * 1.33)
            pivots, end = [-low + length + 0.03], np.radians(74)
        else:
            length = min(height * 0.965 + 0.01, low * 1.12)
            first, last = low - 0.05, -low + length + 0.03
            pivots = [first - k * min(length * 0.94, (first - last) / (count - 1)) for k in range(count)]
            end = pillar + np.radians(1.5)
        start = np.radians(179.2)
        steps = int(np.ceil(np.degrees(start - end) / 6))

        def on_glass(u, v, out):
            points = []
            for a, b, o in zip(u, v, out):
                y = float(np.interp(b, way, ys))
                if b < way[0]:
                    y = ys[0] + (b - way[0]) * 0.6
                place, normal = self.windscreen(np.clip(a, -low - 0.02, low + 0.02), y)
                points.append(place + normal * (o + 0.0012))
            return np.array(points)

        for number, pivot in enumerate(pivots):
            pieces = []

            def beam(r0, r1, half, z0, z1, count, material, side=0.0):
                rows = []
                for t in np.linspace(0, 1, count):
                    r, h = r0 + (r1 - r0) * t, np.interp(t, [0, 1], half)
                    a, b = np.interp(t, [0, 1], z0), np.interp(t, [0, 1], z1)
                    rows.append([[r, side - h, a], [r, side - h, b], [r, side + h, b], [r, side + h, a]])
                pieces.append(tube([np.array(row) for row in rows], material))

            beam(length * 0.12, length, (0.0032, 0.0032), (0.0, 0.0), (0.0085, 0.0085), 17, m["trim"])
            beam(length * 0.125, length * 0.995, (0.0058, 0.0058), (0.0088, 0.0088), (0.0138, 0.0138), 17, m["trim"])
            beam(0.0, length * 0.56, (0.0105, 0.0055), (0.02, 0.0142), (0.0315, 0.0215), 9, m["trim"])
            beam(length * 0.52, length * 0.6, (0.0088, 0.0088), (0.0139, 0.0139), (0.024, 0.021), 3, m["trim"])
            a = circle(16)
            pieces.append(tube([np.stack([np.cos(a) * r, np.sin(a) * r, np.full(16, z)], 1) for z, r in ((0.0, 0.015), (0.034, 0.0145), (0.038, 0.009))], m["trim"]))
            item = join(pieces, f"wiper{number}")
            flat_parts = coords(item)

            def pose(angle):
                r, s, out = flat_parts.T
                return on_glass(pivot + np.cos(angle) * r - np.sin(angle) * s, foot + np.sin(angle) * r + np.cos(angle) * s, out)

            angles = np.linspace(start, end, steps + 1)
            set_coords(item, pose(angles[0]))
            item.data.shade_flat()
            item.shape_key_add(name="Basis")
            for step, angle in enumerate(angles[1:], 1):
                key = item.shape_key_add(name=f"step{step:02d}")
                key.value = 0
                key.data.foreach_set("co", to_blender(pose(angle)).ravel())
        pane = bpy.data.objects["paneFront"]
        pane["pivots"], pane["foot"], pane["length"] = [float(p) for p in pivots], foot, float(length)
        pane["start"], pane["end"] = float(start), float(end)
        print(f"WIPERS {self.name}: {len(pivots)} of {length:.2f} m, the glass is {height:.2f} m high and {low * 2:.2f} m wide")

    # ------------------------------------------------------------ Overhead

    def mirror(self, width=0.22, height=0.06, material=None, shape=None, ahead=0.36, above=0.075, stem="roof"):
        """The mirror in the middle. `shape` 2 is an ellipse, higher is more square."""
        m, case = self.m, material or self.m["trim"]
        top = self.room.front_high
        # Behind the glass, however far that leans back.
        y = self.eyes[1] + above
        glass = min(self.windscreen(x, min(y + height / 2, top - 0.02))[0][2] for x in (0, width / 2))
        place = np.array([0, y, min(self.eyes[2] + ahead, glass - 0.05)])
        items = [plate(width, height, 0.02, case, 0.012, 0.005, -0.016, shape), plate(width - 0.014, height - 0.014, 0.003, m["mirrorGlass"], 0.008, 0.001, 0.0025, shape)]
        axes = lean_of(np.radians(-6), np.radians(-21))
        self.parts += [placed(item, place, axes) for item in items]
        if stem == "roof":
            hit = self.glass.cast(place + [0, 0, 0.02], [0, 1, 0.3])[0]
            end = np.array([0, min(top + 0.03, hit[1] if hit is not None else top), 0]) + [0, 0, (hit[2] if hit is not None else place[2] + 0.05) - 0.01]
        else:
            end = self.windscreen(0, place[1] + 0.03)[0] - [0, 0, 0.006]
        self.parts.append(shade(along([place + [0, 0, 0.014], (place + end) / 2 + [0, 0.012, 0.012], end], [0.0062, 0.0055, 0.009], case, 12), 60))
        self.mirror_at = place

    def visors(self, material=None, width=0.34):
        """Folded up against the roof."""
        room = self.room
        z = self.windscreen(0, room.front_high)[0][2] - 0.13
        for side in (1, -1):
            x = side * min(self.eyes[0], self.half(room.front_high, z) - width / 2 - 0.05)
            roof = self.glass.cast([x, self.eyes[1], z], [0, 1, 0])[0]
            pad = pillow([width / 2, 0.0075, 0.066], [0.02, 0.006, 0.02], material or self.m["lining"], (5, 2, 4))
            (self.roof_parts if room.open else self.parts).append(move(pad, lambda p, x=x, y=roof[1] - 0.038: np.stack([p[:, 0] + x, p[:, 1] + y - p[:, 2] * -0.06, p[:, 2] + z], 1)))

    def charm(self, build, length=0.09):
        """Hangs from the mirror and swings in the corners."""
        top = self.mirror_at + [0, -0.02, -0.012]
        put(join([shade(along([[0, 0, 0], [0, -length / 2, 0], [0, -length, 0]], [0.0011] * 3, self.m["ivory"], 6), 180), *build(-length)], "charm"), top)

    # ------------------------------------------------------------ The end

    def close(self):
        """Joins what never moves and lifts everything to the height of the finished body."""
        join(self.parts, "inside")
        if self.roof_parts:
            join(self.roof_parts, "roof")
        join(self.ledges, "ledge")
        for item in bpy.context.scene.collection.objects:
            if item.parent is None:
                item.location.z += self.room.lift


# ---------------------------------------------------------------- Soft shadows

def occlude(rays=40, reach=0.45, strength=0.85, seed=3):
    """Paints how much light reaches every corner into the vertex colours."""
    rng = np.random.default_rng(seed)
    sphere = rng.normal(size=(rays, 3))
    sphere /= np.linalg.norm(sphere, axis=1)[:, None]
    skip = {"paneFront", "paneLeft", "paneRight", "ledge"}
    items = [item for item in bpy.data.objects if item.type == "MESH" and item.name not in skip and not item.name.startswith(("wiper", "needle"))]
    bpy.context.view_layer.update()
    still = [item for item in items if item.name in ("inside", "roof")]
    points, polygons = [], []
    for item in still:
        start = len(points)
        points += [item.matrix_world @ v.co for v in item.data.vertices]
        polygons += [[start + v for v in p.vertices] for p in item.data.polygons]
    tree = BVHTree.FromPolygons(points, polygons)
    for item in items:
        mesh = item.data
        own = tree if item in still else BVHTree.FromPolygons([item.matrix_world @ v.co for v in mesh.vertices], [p.vertices[:] for p in mesh.polygons])
        spin = item.matrix_world.to_3x3()
        known, values = {}, np.ones((len(mesh.loops), 4), np.float32)
        normals = mesh.corner_normals
        for index, loop in enumerate(mesh.loops):
            normal = normals[index].vector
            key = (loop.vertex_index, round(normal.x, 1), round(normal.y, 1), round(normal.z, 1))
            if key not in known:
                out = (spin @ normal).normalized()
                start = item.matrix_world @ mesh.vertices[loop.vertex_index].co + out * 0.0025
                ways = sphere + np.array(out)
                dark = 0.0
                for way in ways:
                    distance = own.ray_cast(start, Vector(way).normalized(), reach)[3]
                    if distance is not None:
                        dark += 1 - (distance / reach) ** 1.5
                known[key] = 1 - strength * dark / rays
            values[index, :3] = known[key]
        layer = mesh.color_attributes.new("shade", "FLOAT_COLOR", "CORNER")
        layer.data.foreach_set("color", values.ravel())
        mesh.color_attributes.active_color = layer
