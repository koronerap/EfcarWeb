"""What only some vehicles have (a truck bed, an open cockpit, an engine deck) and
the later variants of the parts. Everything is measured on the vehicle itself, so
each variant fits every body. See build_vehicles.py."""
import numpy as np

from shapes import *  # noqa: F403
from build_car import GAP, both, finish, flat_shade, flip, lathe, minus, outline, overlap, prism, rod, rounded_box, turned
from vehicle_specs import rect


def block(half, radius, material, at, tilt=0.0, turn=0.0, counts=(3, 3, 3)):
    """A soft block. `half` are its half sizes."""
    return shade(turned(make(*rounded_box(half, radius, counts), material), turn, at, tilt), 60)


class Extras:
    # ------------------------------------------------------------ Bodies

    def cavity(self, grow=0.0):
        """The room of the truck bed or the cockpit. The wheel boxes stay inside the bed."""
        s, m = self.s, self.m
        hole = s.bed or s.cockpit
        low, high = sorted(hole["ends"])
        half = hole["half"]
        room = prism(outline([(-half, low), (-half, high), (half, high), (half, low)], 0.06, grow), "y", hole["floor"] - grow, 3, m["trim"])
        return minus(room, *self.wells(m["trim"], 0.045 - grow)) if s.bed else room

    def windscreen(self, depth):
        """The room ahead of a surface that lies `depth` behind the windscreen and follows its bend."""
        c = self.s.cabin
        ys = np.linspace(c.low - 0.1, c.high + 0.1, 9)
        rows = []
        for x in np.linspace(-1.1, 1.1, 25):
            v = np.clip((ys - c.low) / (c.high - c.low), 0, 1)
            z = self.roof_front(v) - c.bend * np.minimum(1, (x / self.cabin_half(v)) ** 2) - depth
            rows.append(np.array([[x, y, at] for y, at in zip(ys, z)] + [[x, ys[-1], 3], [x, ys[0], 3]]))
        return tube(rows, self.m["trim"])

    def interior(self):
        s, m = self.s, self.m
        half, front = s.cockpit["half"], max(s.cockpit["ends"])
        level = self.top(front)
        parts = []
        for x in (0.27, -0.27):
            parts += [
                block((0.2, 0.075, 0.24), 0.05, m["leather"], [x, 0.46, -0.2]),
                block((0.2, 0.27, 0.055), 0.05, m["leather"], [x, 0.73, -0.48], -0.2),
                block((0.1, 0.06, 0.03), 0.025, m["leather"], [x, 1.03, -0.545], -0.2),
                flat_shade(box([x, 0.38, -0.22], [0.3, 0.1, 0.36], m["trim"], 0.01)),
            ]
            for side in (-0.05, 0.05):
                parts.append(flat_shade(rod([x + side, 0.94, -0.52], [x + side, 1.02, -0.542], 0.006, m["metal"], 8)))
        dash = [(front + 0.1, level + 0.0), (front - 0.12, level + 0.012), (front - 0.2, level - 0.05), (front - 0.15, level - 0.2), (front + 0.1, level - 0.2)]
        parts.append(finish(prism(outline(dash, 0.02), "x", -half + 0.004, half - 0.004, m["trim"]), "dash", 35, 0.004))
        parts.append(flat_shade(box([0, 0.42, -0.12], [0.1, 0.2, 0.98], m["trim"], 0.02)))
        parts += [flat_shade(rod([0, 0.5, 0.0], [0, 0.62, -0.03], 0.008, m["metal"], 8)), shade(ball([0, 0.63, -0.032], 0.024, m["leather"], 14, 8), 60)]
        for x in (0.2, 0.34):
            dial = lathe([(0.0, 0.045), (-0.012, 0.045), (-0.014, 0.038), (-0.008, 0.034), (-0.008, 0.001)], m["metal"], 22, "z")
            parts.append(shade(turned(dial, 0, [x, level - 0.055, front - 0.185], 0.35), 40))
        # The steering wheel faces the driver on the left.
        middle, tilt = np.array([0.27, level - 0.03, front - 0.36]), 0.45
        a = np.linspace(0, np.pi * 2, 33)
        ring = np.stack([np.cos(a) * 0.165, np.sin(a) * 0.165, np.zeros(33)], 1)
        wheel = [along(ring, [0.0125] * 33, m["trim"], 10, bottom=False, top=False), lathe([(-0.02, 0.03), (0.012, 0.034), (0.03, 0.02)], m["trim"], 20, "z")]
        wheel += [rod([np.cos(t) * 0.02, np.sin(t) * 0.02, 0], [np.cos(t) * 0.16, np.sin(t) * 0.16, 0], 0.009, m["metal"], 8) for t in np.radians([0, 180, 270])]
        parts += [shade(turned(item, 0, middle, tilt), 50) for item in wheel]
        parts.append(flat_shade(rod(middle + [0, -0.004, 0.01], middle + [0, -0.12, 0.25], 0.02, m["trim"], 10)))
        return parts

    def spare_wheel(self):
        m, (x, y, r) = self.m, self.s.spare
        z = min(self.z_at(x, y - r * 0.6, False), self.z_at(x, y, False)) + 0.01
        cover = lathe([(0.03, r * 0.5), (0.0, r * 0.95), (-0.03, r), (-0.15, r), (-0.185, r * 0.94), (-0.19, r * 0.72)], m["trim"], 48, "z", False)
        plate = lathe([(-0.186, r * 0.7195), (-0.196, r * 0.69), (-0.2, r * 0.6), (-0.202, 0.001)], m["paint"], 48, "z", False)
        ring = lathe([(-0.189, r * 0.745), (-0.2, r * 0.745), (-0.2, r * 0.722), (-0.189, r * 0.722)], m["metal"], 48, "z", False)
        return [shade(move(item, lambda p: p + [x, y, z]), 40) for item in (cover, plate, ring)]

    def engine_deck(self):
        """Slats over the engine behind the seats."""
        z0, z1, half = self.s.deck
        rows = []
        for z in np.linspace(z0, z1 + 0.09, 6):
            h = self.hood_at(0, z)
            wedge = [(z, h - 0.012), (z, h + 0.02), (z - 0.075, h - 0.012)]
            rows.append(flat_shade(prism(outline(wedge, 0.004), "x", -half, half, self.m["trim"])))
        return rows

    def side_openings(self, items, shape, depth):
        """Cuts an opening into both sides and closes it with a dark wall further in."""
        m = self.m["trim"]
        walls = []
        for near, far in ((0.35, 2), (-2, -0.35)):
            for item in items:
                minus(item, prism(outline(shape, 0.025), "x", near, far, m))
            walls.append(shade(overlap(self.inset(depth, m), prism(outline(shape, 0.025, -0.001), "x", near, far, m)), 40))
        return walls

    # ------------------------------------------------------------ Front bumpers

    def face(self, end):
        return self.panel(prism(outline(self.regions[end], 0, -GAP), "x", -2, 2, self.m["trim"]))

    def slats(self, mouth, count, depth=0.035):
        """Bars across an opening whose left and right edge run from its bottom to its top."""
        low, high = mouth[0][1], mouth[1][1]
        rows = []
        for y in np.linspace(low, high, count + 2)[1:-1]:
            left, right = (np.interp(y, [low, high], pair) for pair in ((mouth[0][0], mouth[1][0]), (mouth[3][0], mouth[2][0])))
            left, right = sorted((left, right))
            rows.append(self.slab(depth, "trim", rect(left - 0.004, y - 0.006, right + 0.004, y + 0.006), self.under_front[0] + 0.01, self.ends, 0))
        return rows

    def front_rally(self, name):
        """Four lamps on their own brackets, clear of the bumper."""
        m = self.m
        item = self.face("front")
        mouth = self.scaled([(-0.56, 0.235), (-0.52, 0.335), (0.52, 0.335), (0.56, 0.235)])
        parts = [self.hole(item, mouth, 0.075, self.under_front), *self.slats(mouth, 3), self.splitter(0.02, 0.166, 0.184, "trim")]
        r = 0.08
        y = self.bumper_front - 0.085
        for x in np.array([-0.44, -0.16, 0.16, 0.44]) * self.wide:
            z = max(self.z_at(x + dx, y + dy) for dx in (-0.06, 0, 0.06) for dy in (-0.07, 0, 0.05)) + 0.075
            shell = lathe([(-0.055, 0.03), (-0.045, 0.06), (-0.012, r), (0.012, r), (0.012, r - 0.008), (0.004, r - 0.008)], m["trim"], 28, "z")
            lens = lathe([(0.0, r - 0.009), (0.009, r - 0.012), (0.014, r * 0.55), (0.016, r * 0.1)], m["headlight"], 28, "z")
            ring = lathe([(0.0125, r + 0.0005), (0.0165, r - 0.002), (0.0165, r - 0.009), (0.0125, r - 0.0095)], m["metal"], 28, "z", False)
            for piece, soft in ((shell, 35), (lens, 60), (ring, 35)):
                parts.append(shade(move(piece, lambda p, x=x, z=z: p + [x, y, z]), soft))
            parts.append(flat_shade(rod([x, y - 0.074, z - 0.012], [x, y - 0.1, self.z_at(x, y - 0.1) - 0.02], 0.009, m["trim"], 8)))
        return join([finish(item, name)] + parts, name)

    def front_twin(self, name):
        """Two large mouths with a painted post between them."""
        item = self.face("front")
        mouth = self.scaled([(0.07, 0.235), (0.075, 0.455), (0.62, 0.455), (0.72, 0.235)])
        parts = [self.splitter(0.045, 0.16, 0.184, "trim")]
        for p in (mouth, flip(mouth)):
            parts += [self.hole(item, p, 0.075, self.under_front), *self.slats(p, 4)]
        return join([finish(item, name)] + parts, name)

    def front_clean(self, name):
        """No strips and no lamps, only a slim mouth and a painted chin."""
        item = self.face("front")
        mouth = self.scaled([(-0.6, 0.25), (-0.58, 0.32), (0.58, 0.32), (0.6, 0.25)])
        parts = [self.hole(item, mouth, 0.06, self.under_front), *self.slats(mouth, 1), self.splitter(0.035, 0.162, 0.186, "paint")]
        return join([finish(item, name)] + parts, name)

    def canard(self, low, high, reach):
        """A small wing that climbs along the corner of the bumper."""
        start = self.s.axles[0] + self.arch + 0.03
        end = max(self.s.length - 0.1, start + 0.12)
        rows = []
        for t in np.linspace(0, 1, 11):
            z, y = end + (start - end) * t, low + (high - low) * t**1.6
            edge = self.x_at(z, y)
            out = edge + reach * np.sin(np.pi * min(0.5, 0.08 + t * 0.6))
            rows.append(np.array([[edge - 0.035, y - 0.004, z], [out, y - 0.002, z], [out, y + 0.006, z], [edge - 0.035, y + 0.004, z]]))
        return flat_shade(tube(rows, self.m["carbon"]))

    def front_canards(self, name):
        item = self.face("front")
        mouth = self.scaled([(-0.52, 0.23), (-0.46, 0.44), (0.46, 0.44), (0.52, 0.23)])
        parts = [self.hole(item, mouth, 0.075, self.under_front), *self.slats(mouth, 3), self.splitter(0.085, 0.15, 0.17, "carbon")]
        low, high = (y for _, y in self.scaled([(0, 0.27), (0, 0.37)]))
        parts += both([self.canard(low, low + 0.075, 0.065), self.canard(high, high + 0.075, 0.055)])
        return join([finish(item, name)] + parts, name)

    def front_guard(self, name):
        """A tube guard for rough roads with a metal plate under it."""
        m = self.m
        item = self.face("front")
        mouth = self.scaled([(-0.5, 0.25), (-0.47, 0.36), (0.47, 0.36), (0.5, 0.25)])
        parts = [self.hole(item, mouth, 0.07, self.under_front), *self.slats(mouth, 2), self.splitter(0.015, 0.166, 0.182, "metal")]
        half, low, top = 0.36 * self.wide, 0.2, self.bumper_front + 0.17
        z = max(self.z_at(x, y) for x in (0, half) for y in np.linspace(0.25, top, 6)) + 0.06
        bend = [(-half, low), (-half, top - 0.1)] + [(-half + 0.1 - 0.1 * np.cos(a), top - 0.1 + 0.1 * np.sin(a)) for a in np.linspace(0.2, np.pi / 2, 7)]
        hoop = np.array([[x, y, z] for x, y in bend + [(-x, y) for x, y in bend[::-1]]])
        parts.append(shade(along(hoop, [0.022] * len(hoop), m["metal"], 14), 60))
        level = self.bumper_front - 0.11
        xs = np.linspace(-0.66, 0.66, 13) * self.s.width
        cross = np.array([[x, level, max(self.z_at(x, level) + 0.05, z - 0.02 if abs(x) <= half else 0)] for x in xs])
        cross = spread(np.stack([np.arange(12), np.arange(1, 13)], 1), cross, 2)
        parts.append(shade(along(cross, [0.019] * 13, m["metal"], 12), 60))
        for x in (-half, half):
            parts.append(flat_shade(rod([x, 0.3, z], [x, 0.3, self.z_at(x, 0.3) - 0.03], 0.016, m["trim"], 10)))
        return join([finish(item, name)] + parts, name)

    # ------------------------------------------------------------ Rear bumpers

    LOW_MOUTH = [(-0.6, 0.2), (-0.56, 0.345), (0.56, 0.345), (0.6, 0.2)]

    def reflectors(self, low=0.45):
        strip = self.scaled(rect(0.63, low, 0.79, low + 0.025), True)
        return [self.slab(-0.003, "reflector", p, -self.ends, -self.s.length + 0.2, 0.006) for p in (strip, flip(strip))]

    def rear_clean(self, name):
        item = self.face("rear")
        parts = [self.hole(item, self.scaled(self.LOW_MOUTH, True), 0.055, self.under_rear), *self.reflectors(0.41)]
        return join([finish(item, name)] + parts, name)

    def rear_tunnel(self, name):
        """Two deep tunnels with a red lamp between them."""
        item = self.face("rear")
        tunnel = self.scaled([(0.09, 0.2), (0.12, 0.425), (0.5, 0.425), (0.6, 0.2)], True)
        parts = self.reflectors()
        for p in (tunnel, flip(tunnel)):
            parts.append(self.hole(item, p, 0.12, self.under_rear))
        lamp = rect(-0.05, 0.33, 0.05, 0.385)
        parts += [self.hole(item, lamp, 0.03, self.under_rear, 0.012), self.slab(0.012, "taillight", lamp, -self.ends, -self.s.length + 0.2, 0.01, -0.008)]
        parts += [self.fin(x * self.wide, 0.18, 0.41, 0.1, "carbon") for x in (-0.3, -0.21, 0.21, 0.3)]
        return join([finish(item, name)] + parts, name)

    def rear_vented(self, name):
        """Tall slots at the corners let the air out of the wheel arches."""
        item = self.face("rear")
        parts = [self.hole(item, self.scaled(self.LOW_MOUTH, True), 0.055, self.under_rear)]
        # On a round tail the slots move in, to where the surface still faces the back.
        edge = min(self.corner(False, 0.35, 0.09) - 0.02, self.side_at(self.s.axles[1]) - 0.105)  # Clear of the fenders.
        for i in range(3):
            x = min(0.655 * self.wide, edge - 0.158) + 0.055 * i
            slot = [(x, 0.25), (x + 0.018, 0.45), (x + 0.048, 0.45), (x + 0.03, 0.25)]
            for p in (slot, flip(slot)):
                parts.append(self.hole(item, p, 0.035, self.under_rear, 0.01))
        parts += [self.fin(x, 0.19, 0.335, 0.05, "trim") for x in (-0.24, -0.08, 0.08, 0.24)]
        return join([finish(item, name)] + parts, name)

    def rear_guard(self, name):
        m = self.m
        item = self.face("rear")
        parts = [self.hole(item, self.scaled(self.LOW_MOUTH, True), 0.055, self.under_rear), *self.reflectors()]
        half, low, top = 0.3, 0.21, self.bumper_rear + 0.02
        z = min(self.z_at(x, y, False) for x in (0, half) for y in (0.3, 0.45, top)) - 0.075
        bend = [(-half, low), (-half, top - 0.08)] + [(-half + 0.08 - 0.08 * np.cos(a), top - 0.08 + 0.08 * np.sin(a)) for a in np.linspace(0.2, np.pi / 2, 7)]
        hoop = np.array([[x, y, z] for x, y in bend + [(-x, y) for x, y in bend[::-1]]])
        parts.append(shade(along(hoop, [0.022] * len(hoop), m["metal"], 14), 60))
        parts.append(shade(rod([-half, 0.3, z], [half, 0.3, z], 0.017, m["metal"], 12), 60))
        for x in (-half, half):
            parts.append(flat_shade(rod([x, 0.4, z], [x, 0.4, self.z_at(x, 0.4, False) + 0.03], 0.016, m["trim"], 10)))
        return join([finish(item, name)] + parts, name)

    # ------------------------------------------------------------ Hoods

    def hood_extras(self, kind):
        """What stands on top of a plain hood."""
        s, m = self.s, self.m
        middle, room = self.hood_mid, s.hood_room
        half = min(abs(x) for x, _ in s.hood)
        if kind == "ram":
            return [self.cowl(min(middle + 0.42 * room, max(z for _, z in s.hood) - 0.03), max(middle - 0.42 * room, s.hood[0][1] + 0.03), min(0.3, half - 0.1))]
        if kind == "twinScoop":
            parts, x = [], s.bulge[0] - 0.13 if s.bulge and s.bulge[0] > 0.3 else min(0.3, half * 0.52)
            for side in (x, -x):
                scoop = self.scoop(lambda at, z, side=side: self.hood_at(at + side, z), middle + 0.2 * room, middle - 0.2 * room, 0.095, 0.062)
                parts.append(finish(move(scoop, lambda p, side=side: p + [side, 0, 0]), "scoop", 40, 0.002))
            return parts
        if kind == "louvered":
            parts, x = [], min(0.29, half * 0.55)
            for z in np.linspace(middle - 0.24 * room, middle + 0.24 * room, max(3, round(7 * room))):
                for side in (x, -x):
                    levels = [self.hood_at(side + d, z + e) for d in (-0.12, 0, 0.12) for e in (0, 0.05)]
                    h, top = min(levels), max(levels)
                    wedge = [(z, h - 0.012), (z, top + 0.022), (z + 0.065, h - 0.012)]
                    parts.append(flat_shade(prism(outline(wedge, 0.004), "x", side - 0.12, side + 0.12, m["paint"])))
                    slit = rect(z - 0.002, h - 0.008, z + 0.004, top + 0.015)
                    parts.append(flat_shade(prism(outline(slit), "x", side - 0.11, side + 0.11, m["trim"])))
            return parts
        if kind == "blower":
            return self.blower(middle, 0.62 + 0.38 * room)
        return []

    def cowl(self, front, back, half):
        """A raised middle that opens towards the windscreen."""
        across = np.array([-1, -0.97, -0.9, -0.6, 0, 0.6, 0.9, 0.97, 1])
        rise = np.array([-0.03, 0.5, 0.88, 0.99, 1, 0.99, 0.88, 0.5, -0.03])
        rows, high = [], 0.08
        for share in np.linspace(0, 1, 15):
            z, width = front + (back - front) * share, half * (0.72 + 0.28 * share)
            lift = high * smoothstep(-0.05, 0.85, share)
            base = np.array([self.hood_at(x * width, z) for x in across])
            upper = np.stack([across * width, base + np.where(rise < 0, -0.02, rise * lift), np.full(9, z)], 1)
            rows.append(np.concatenate([upper, [[width * 0.9, base.min() - 0.03, z], [-width * 0.9, base.min() - 0.03, z]]]))
        base = self.hood_at(0, back)
        mouth = [(-half * 0.86, base + high * 0.12), (-half * 0.8, base + high * 0.82), (half * 0.8, base + high * 0.82), (half * 0.86, base + high * 0.12)]
        item = minus(tube(rows, self.m["paint"]), prism(outline(mouth, 0.012), "z", back - 1, back + (front - back) * 0.2, self.m["trim"]))
        return finish(item, "cowl", 40, 0.003)

    def blower(self, z, size):
        """A supercharger that did not fit under the hood."""
        m = self.m
        case = [(-0.15, 0.05), (-0.175, 0.1), (-0.125, 0.2), (0.125, 0.2), (0.175, 0.1), (0.15, 0.05)]
        parts = [box([0, 0.02, 0], [0.38, 0.09, 0.46], m["trim"], 0.012), prism(outline(case, 0.03), "z", -0.21, 0.21, m["metal"])]
        parts += [prism(outline(case, 0.03, 0.007), "z", at - 0.007, at + 0.007, m["metal"]) for at in np.linspace(-0.17, 0.17, 7)]
        for x in (-0.07, 0.07):
            pulley = lathe([(0.2, 0.05), (0.235, 0.05), (0.237, 0.062), (0.247, 0.062), (0.249, 0.048), (0.279, 0.048), (0.281, 0.062), (0.291, 0.062), (0.293, 0.02), (0.293, 0.001)], m["trim"], 26, "z")
            parts.append(move(pulley, lambda p, x=x: p + [x, 0.115, 0]))
        parts.append(box([0, 0.212, -0.01], [0.21, 0.04, 0.32], m["trim"], 0.006))
        horn = prism(outline([(0.16, 0.226), (0.2, 0.37), (-0.04, 0.37), (-0.17, 0.27), (-0.17, 0.226)], 0.025), "x", -0.15, 0.15, m["paint"])
        parts.append(finish(minus(horn, prism(outline(rect(-0.132, 0.246, 0.132, 0.352), 0.02), "z", 0.06, 1, m["trim"])), "horn", 35, 0.003))
        for x in (-0.086, 0, 0.086):
            flap = lathe([(-0.004, 0.036), (0.004, 0.036), (0.006, 0.03), (0.006, 0.001)], m["signal"], 24, "z")
            parts.append(turned(flap, 0, [x, 0.3, 0.145], 0.25))
        parts.append(rod([-0.128, 0.3, 0.1445], [0.128, 0.3, 0.1445], 0.005, m["metal"], 8))
        ground = min(self.hood_at(x, z + d) for x in (0, 0.18) for d in (-0.2, 0, 0.2))
        return [shade(move(item, lambda p: p * size + [0, ground, z]), 35) for item in parts]

    # ------------------------------------------------------------ Skirts

    def skirt(self, name):
        return finish(self.panel(prism(outline(self.regions["skirt"], 0, -GAP), "x", -2, 2, self.m["trim"])), name)

    def between_arches(self):
        """The free length between the wheels, clear of the widest fenders."""
        return self.s.axles[1] + self.arch * 1.28, self.s.axles[0] - self.arch * 1.28

    def skirts_pipes(self, name):
        """Exhaust pipes along the doors, under a shield with slots."""
        m = self.m
        z0, z1 = self.between_arches()
        side = max(self.x_at(z, 0.24) for z in np.linspace(z0, z1, 7))
        r, x, y = 0.036, side + 0.03, 0.2
        path = np.array([[side - 0.07, 0.25, z1 - 0.01], [side - 0.02, 0.235, z1 - 0.06], [x - 0.006, 0.21, z1 - 0.12], [x, y, z1 - 0.18], [x, y, (z0 + z1) / 2], [x, y, z0 + 0.1]])
        pipe = shade(along(path, [r] * len(path), m["pipe"], 18), 60)
        tip = lathe([(0.14, r * 1.02), (0.03, r * 1.12), (0.0, r * 1.2), (0.001, r * 1.02), (0.05, r * 0.98)], m["pipe"], 22, "z", False)
        inside = lathe([(0.045, r * 1.0), (0.05, 0.001)], m["trim"], 22, "z", False)
        parts = [pipe] + [shade(move(item, lambda p: p + [x, y, z0]), 35) for item in (tip, inside)]
        low, high = y - r - 0.006, y + r + 0.02
        ends = (z0 + 0.2, z1 - 0.24)
        shield = prism(outline(rect(ends[0], low, ends[1], high), 0.02), "x", x + r + 0.002, x + r + 0.008, m["metal"])
        slots = []
        for z in np.arange(ends[0] + 0.05, ends[1] - 0.06, 0.055):
            slots.append(prism(outline([(z, low + 0.014), (z + 0.014, high - 0.014), (z + 0.03, high - 0.014), (z + 0.016, low + 0.014)], 0.005), "x", x, x + 0.2, m["trim"]))
        parts.append(flat_shade(minus(shield, join(slots))))
        for z in ends:
            inward = 0.03 if z == ends[0] else -0.03
            parts.append(flat_shade(rod([side - 0.02, high - 0.01, z + inward], [x + r + 0.004, high - 0.01, z + inward], 0.006, m["trim"], 8)))
        return join([self.skirt(name)] + both(parts), name)

    def skirts_step(self, name):
        """A step for climbing in."""
        m = self.m
        z0, z1 = self.between_arches()
        z0, z1 = z0 + 0.03, z1 - 0.03
        side = max(self.x_at(z, 0.25) for z in np.linspace(z0, z1, 7))
        x, y = side + 0.075, 0.17
        path = np.array([[side - 0.06, y + 0.02, z0], [side + 0.02, y + 0.008, z0 + 0.025], [x - 0.012, y, z0 + 0.07], [x, y, z0 + 0.13], [x, y, z1 - 0.13], [x - 0.012, y, z1 - 0.07], [side + 0.02, y + 0.008, z1 - 0.025], [side - 0.06, y + 0.02, z1]])
        parts = [shade(along(path, [0.03] * len(path), m["metal"], 16), 60)]
        middle, reach = (z0 + z1) / 2, (z1 - z0) / 2 - 0.2
        for z in (middle - reach * 0.6, middle + reach * 0.6):
            parts.append(flat_shade(box([x, y + 0.024, z], [0.05, 0.022, reach * 0.8], m["trim"], 0.006)))
        for z in (middle - reach, middle, middle + reach):
            parts.append(flat_shade(rod([side - 0.05, y + 0.03, z], [x, y, z], 0.013, m["trim"], 10)))
        return join([self.skirt(name)] + both(parts), name)

    def skirts_wide(self, name):
        """A full sill that grows out of the doors."""
        z0, z1 = self.between_arches()
        rows = []
        for z in np.linspace(z0, z1, 25):
            grow = smoothstep(z0, z0 + 0.12, z) * smoothstep(z1, z1 - 0.3, z)
            at = lambda y, z=z: self.x_at(z, y)  # noqa: E731
            section = [(at(0.4) - 0.03, 0.4), (at(0.4) + 0.001 + 0.002 * grow, 0.398), (at(0.34) + 0.002 + 0.02 * grow, 0.34), (at(0.27) + 0.003 + 0.06 * grow, 0.27), (at(0.22) + 0.003 + 0.078 * grow, 0.2), (at(0.22) + 0.002 + 0.062 * grow, 0.155), (at(0.22) - 0.1, 0.15), (at(0.22) - 0.1, 0.4)]
            rows.append(np.array([[x, y, z] for x, y in section]))
        return join([self.skirt(name)] + both([finish(tube(rows, self.m["paint"]), "sill", 35, 0)]), name)

    # ------------------------------------------------------------ Fenders

    def arches(self, name, style):
        m, s = self.m, self.s
        inner = self.arch + 0.0035
        wide = self.arch * {"slim": 1.1, "offroad": 1.2, "carbon": 1.19}[style]
        material = m[{"slim": "paint", "offroad": "trim", "carbon": "carbon"}[style]]
        pieces = []
        for axle in s.axles:
            out = self.side_at(axle) - 0.9
            rows = []
            for a in np.radians(np.linspace(-12, 192 if axle > 0 else 186, 41)):
                reach = wide / np.maximum(np.abs(np.cos(a)), np.abs(np.sin(a))) ** (0.35 if style == "offroad" else 0)
                section = {
                    "slim": [(inner, 0.8), (inner, 0.932), (inner + 0.006, 0.938), (reach - 0.006, 0.921), (reach, 0.912), (reach, 0.8)],
                    "offroad": [(inner, 0.8), (inner, 0.956), (inner + 0.01, 0.966), (reach - 0.016, 0.956), (reach, 0.938), (reach, 0.8)],
                    "carbon": [(inner, 0.8), (inner, 0.97), (inner + 0.006, 0.977), (inner + 0.018, 0.972), (inner + 0.026, 0.95), (reach - 0.01, 0.918), (reach, 0.905), (reach, 0.8)],
                }[style]
                along_z = np.cos(a) if 0 < a < np.pi else np.sign(np.cos(a))
                rows.append(np.array([[x + out, self.hub + np.sin(a) * r, axle + along_z * r] for r, x in section]))
            pieces.append(finish(tube(rows, material), "arch", 32, 0))
            if style == "offroad":
                for a in np.radians(np.linspace(12, 168, 7)):
                    r = wide / max(abs(np.cos(a)), abs(np.sin(a))) ** 0.35 - 0.032
                    bolt = lathe([(-0.02, 0.01), (0.0, 0.01), (0.005, 0.007), (0.006, 0.001)], m["metal"], 10)
                    pieces.append(shade(move(bolt, lambda p, a=a, r=r, axle=axle, out=out: p + [0.96 + out, self.hub + np.sin(a) * r, axle + np.cos(a) * r]), 40))
        return join(both(pieces), name)

    # ------------------------------------------------------------ Roofs

    def roof_span(self):
        """The free part of the roof. Spoilers that stand on it need the rear end."""
        return self.roof_rear(1) + (0.27 if self.s.wing_base == "roof" else 0), self.roof_front(1), self.cabin_half(1)

    def roof_lights(self, name):
        m = self.m
        _, front, half = self.roof_span()
        z, r, half = front - 0.11, 0.062, half - 0.1
        y = self.roof_at(0, z) + 0.085
        parts = [shade(rod([-half, y - 0.03, z - 0.05], [half, y - 0.03, z - 0.05], 0.014, m["trim"], 12), 60)]
        for x in np.linspace(-half + r, half - r, 5):
            shell = lathe([(-0.05, 0.026), (-0.04, 0.046), (-0.01, r), (0.012, r), (0.012, r - 0.007), (0.004, r - 0.007)], m["trim"], 24, "z")
            lens = lathe([(0.0, r - 0.008), (0.009, r - 0.011), (0.014, r * 0.55), (0.016, r * 0.1)], m["headlight"], 24, "z")
            parts += [shade(move(item, lambda p, x=x: p + [x, y, z]), 45) for item in (shell, lens)]
        for x in (-half + 0.02, half - 0.02):
            parts.append(flat_shade(rod([x, y - 0.03, z - 0.05], [x, self.roof_at(x, z - 0.05) - 0.008, z - 0.05], 0.012, m["trim"], 10)))
        return join(parts, name)

    def roof_fins(self, name):
        """Small fins at the rear edge and a large one in the middle."""
        m = self.m
        half, on_roof = self.cabin_half(1), self.s.wing_base == "roof"
        z, parts = self.roof_rear(1) + 0.1, []
        for x in np.linspace(-half + 0.09, half - 0.09, 8):
            y = self.roof_at(x, z + 0.03) - 0.012
            parts.append(flat_shade(prism(outline([(z - 0.03, y), (z - 0.04, y + 0.045), (z - 0.01, y + 0.042), (z + 0.09, y)], 0.004), "x", x - 0.004, x + 0.004, m["trim"])))
        rows = []
        for share in np.linspace(0, 1, 8):
            ahead = 0.14 if on_roof else 0
            at = [z + ahead + 0.2 - 0.1 * share**1.6, z + ahead + 0.06 - 0.02 * share]
            thick = 0.022 * (1 - share) ** 0.7 + 0.002
            y = self.roof_at(0, z + ahead + 0.12) - 0.012 + 0.115 * share
            rows.append(np.array([[0, y, at[0]], [thick, y, (at[0] + at[1]) / 2 + 0.02], [thick * 0.5, y, at[1]], [-thick * 0.5, y, at[1]], [-thick, y, (at[0] + at[1]) / 2 + 0.02]]))
        parts.append(shade(tube(rows, m["paint"]), 40))
        return join(parts, name)

    def cross_bars(self, zs, half, height):
        m = self.m
        parts = []
        for z in zs:
            parts.append(flat_shade(box([0, height, z], [half * 2, 0.02, 0.035], m["metal"], 0.006)))
            for x in (half - 0.03, -half + 0.03):
                parts.append(flat_shade(rod([x, height, z], [x * 1.02, self.roof_at(x * 1.02, z) - 0.008, z], 0.013, m["trim"], 10)))
        return parts

    def roof_luggage(self, name):
        rear, front, half = self.roof_span()
        middle, length = (rear + front) / 2, min(0.68, (front - rear) * 0.62)
        base = self.roof_at(0, middle) + 0.055
        points, faces = rounded_box((0.27, 0.13, length), (0.07, 0.07, 0.1), (5, 4, 13))
        share = points[:, 2] / length
        points[:, 1] *= 1 - 0.45 * smoothstep(0.2, 1, share) * (points[:, 1] > 0)
        points[:, 0] *= 1 - 0.18 * smoothstep(0.4, 1, share)
        lid = shade(move(make(points, faces, self.m["carbon"]), lambda p: p + [0, base + 0.135, middle]), 50)
        reach = min(0.34, (front - rear) * 0.3)
        return join([lid, *self.cross_bars((middle - reach, middle + reach), half - 0.05, base)], name)

    def roof_board(self, name):
        """A surfboard, because the town has a beach."""
        m = self.m
        rear, front, half = self.roof_span()
        middle = (rear + front) / 2
        base = self.roof_at(0, middle) + 0.055
        across = np.array([-1, -0.92, -0.6, -0.14, 0.14, 0.6, 0.92, 1, 0.9, 0.5, 0, -0.5, -0.9])
        rise = np.array([0.5, 0.8, 0.97, 1, 1, 0.97, 0.8, 0.5, 0.18, 0.03, 0, 0.03, 0.18]) * 0.05
        rows = []
        for share in np.linspace(0, 1, 29):
            z = middle - 0.95 + 1.9 * share
            width = 0.25 * max(0.02, np.sin(np.pi * np.clip(0.06 + share * 0.93, 0, 1)) ** 0.6)
            nose = 0.13 * smoothstep(0.7, 1, share) ** 1.5
            thick = 0.45 + 0.55 * np.sin(np.pi * np.clip(share, 0.05, 0.95)) ** 0.5
            rows.append(np.stack([across * width, base + 0.012 + nose + rise * thick, np.full(13, z)], 1))
        board = tube(rows, m["plate"])
        board.data.materials.append(m["signal"])
        for polygon in board.data.polygons:
            if len(polygon.vertices) == 4 and all(vertex % 13 in (3, 4) for vertex in polygon.vertices):
                polygon.material_index = 1
        shade(board, 50)
        fin = prism(outline([(middle - 0.88, base + 0.03), (middle - 0.93, base + 0.17), (middle - 0.88, base + 0.17), (middle - 0.76, base + 0.03)], 0.012), "x", -0.006, 0.006, m["signal"])
        reach = min(0.4, (front - rear) * 0.3)
        return join([board, flat_shade(fin), *self.cross_bars((middle - reach, middle + reach), half - 0.05, base)], name)

    def closed_roof(self, name, soft):
        """A top for the open car. It ends just behind the windscreen."""
        m = self.m
        cuts = self.windows()
        remove(cuts[0])
        shell = self.cabin(m["trim" if soft else "paint"])
        if soft:
            # Cloth sinks a little between the bows that carry it.
            c = self.s.cabin
            points = coords(shell)
            high = smoothstep(c.low + 0.2, c.high - 0.05, points[:, 1])
            points[:, 1] += high * 0.012 * (np.cos((points[:, 2] - self.roof_front(1)) / 0.2 * np.pi * 2) - 1) / 2
            set_coords(shell, points)
        shell = minus(shell, *cuts[1:], self.windscreen(0.076))
        glass = minus(self.cabin(m["glass"], -0.024 if soft else -0.009), self.windscreen(0.076))
        return join([finish(shell, name, 40, 0.003), shade(glass, 40)], name)

    def roll_hoops(self, name):
        """Two bars behind the seats of the open car."""
        m = self.m
        back = min(self.s.cockpit["ends"]) + 0.03
        parts = []
        for x in (0.27, -0.27):
            bend = [(-0.15, 0.7), (-0.15, 1.02)] + [(-0.15 + 0.1 - 0.1 * np.cos(a), 1.02 + 0.1 * np.sin(a)) for a in np.linspace(0.2, np.pi / 2, 7)]
            hoop = np.array([[x + at, y, back] for at, y in bend + [(-at, y) for at, y in bend[::-1]]])
            parts.append(shade(along(hoop, [0.022] * len(hoop), m["metal"], 14), 60))
            for dy in (0.9, 0.96, 1.02):
                parts.append(flat_shade(rod([x - 0.15, dy, back], [x + 0.15, dy, back], 0.004, m["trim"], 6)))
        return join(parts, name)

    # ------------------------------------------------------------ Mirrors

    def mirror_place(self):
        """How far the doors of this body are from the ones the mirrors were made for."""
        return np.array([self.x_at(self.roof_front(0) - 0.42, 0.7) - 0.86, self.top(0.5) - 0.862, self.roof_front(0) - 1.02])

    def mirrors_classic(self, name):
        m, at = self.m, self.mirror_place() + [0.875, 0.985, 0.6]
        dome = lathe([(0.05, 0.001), (0.046, 0.025), (0.03, 0.046), (0.0, 0.06), (-0.018, 0.062), (-0.022, 0.056), (-0.014, 0.053)], m["metal"], 30, "z", False)
        face = lathe([(-0.0145, 0.0525), (-0.0145, 0.001)], m["disc"], 30, "z", False)
        parts = [shade(turned(item, -0.12, at), 50) for item in (dome, face)]
        parts.append(flat_shade(rod(self.mirror_place() + [0.67, 0.89, 0.62], at + [-0.035, -0.04, 0.012], 0.008, m["metal"], 10)))
        return join(both(parts), name)

    def mirrors_fender(self, name):
        """Mirrors far ahead on the wings, as old cars had them."""
        m, s = self.m, self.s
        x, z = 0.75 * s.width, max(s.axles[0], self.roof_front(0) + 0.02) + 0.1
        ground = self.hood_at(x, z)
        parts = [
            flat_shade(rod([x, ground - 0.012, z + 0.02], [x + 0.03, ground + 0.115, z], 0.009, m["metal"], 10)),
            shade(lathe([(0, 0.02), (0.008, 0.018), (0.012, 0.01)], m["metal"], 16), 40),
            block((0.066, 0.036, 0.034), 0.025, m["paint"], [x + 0.03, ground + 0.14, z]),
            block((0.054, 0.026, 0.004), 0.0035, m["disc"], [x + 0.03, ground + 0.14, z - 0.033], counts=(2, 2, 2)),
        ]
        move(parts[1], lambda p: np.stack([p[:, 1], p[:, 0], p[:, 2]], 1) + [x, ground - 0.003, z + 0.02])
        parts[1].data.flip_normals()
        return join(both(parts), name)

    def mirrors_aero(self, name):
        """Slim blades on long arms."""
        m, at = self.m, self.mirror_place() + [0.94, 1.0, 0.6]
        cap = block((0.085, 0.022, 0.042), 0.018, m["carbon"], at, turn=-0.1)
        face = block((0.072, 0.014, 0.004), 0.0035, m["metal"], at + [0.004, 0, -0.041], turn=-0.1, counts=(2, 2, 2))
        arm = along([self.mirror_place() + p for p in ([0.67, 0.885, 0.64], [0.78, 0.93, 0.62], [0.87, 0.99, 0.603])], [0.018, 0.013, 0.012], m["trim"], 12, 0.5)
        return join(both([cap, face, shade(arm, 50)]), name)

    # ------------------------------------------------------------ Spoilers

    def stand_base(self):
        """Where blades stand: the surface, the place along the car and half the width."""
        if self.s.wing_base == "roof":
            return self.roof_at, self.roof_rear(1) + 0.02, self.cabin_half(1) - 0.02, True
        return self.hood_at, -self.s.length + 0.22, 0.78 * self.s.width, False

    BLADE = np.array([(0.13, 0.0), (0.12, 0.013), (0.06, 0.024), (-0.04, 0.026), (-0.13, 0.046), (-0.132, 0.041), (-0.04, 0.008), (0.06, -0.008), (0.12, -0.009)])

    def blade(self, half, y, z, size, material):
        section = self.BLADE * size
        rows = [np.stack([np.full(len(section), x), section[:, 1] + y, section[:, 0] + z], 1) for x in np.linspace(-half, half, 11)]
        return finish(tube(rows, self.m[material]), "blade", 40, 0)

    def spoiler_double(self, name):
        """Two blades on top of each other."""
        on, z, half, on_roof = self.stand_base()
        base = on(0, z + 0.05)
        y1, y2 = base + (0.1 if on_roof else 0.15), base + (0.23 if on_roof else 0.31)
        plate = prism(outline([(z + 0.17, y1 - 0.04), (z + 0.1, y2 + 0.045), (z - 0.19, y2 + 0.08), (z - 0.15, y1 - 0.03)], 0.025), "x", half, half + 0.012, self.m["paint"])
        feet = (z + 0.2, z + 0.1) if on_roof else (z + 0.18, z - 0.02)
        stand = [(feet[0], 0), (z + 0.07, y1 + 0.018), (z - 0.02, y1 + 0.018), (feet[1], 0)]
        blades = [self.blade(half, y1, z, 1, "paint"), self.blade(half, y2, z - 0.04, 0.85, "paint")]
        return join(blades + both([finish(plate, "plate", 30, 0.003)]) + self.stands(stand, 0.46 * half / 0.68, 0.016, "trim", on), name)

    def spoiler_tall(self, name):
        """A drag racing wing, far above the car."""
        m = self.m
        on, z, half, on_roof = self.stand_base()
        base = on(0, z + 0.05)
        y, half = base + (0.3 if on_roof else 0.52), half + 0.04
        plate = prism(outline([(z + 0.24, y - 0.12), (z + 0.2, y + 0.07), (z - 0.22, y + 0.15), (z - 0.25, y - 0.1)], 0.03), "x", half, half + 0.012, m["carbon"])
        feet = (z + 0.24, z + 0.12) if on_roof else (z + 0.24, z + 0.08)
        stand = [(feet[0], 0), (z + 0.05, y + 0.025), (z - 0.07, y + 0.03), (feet[1], 0)]
        parts = [self.blade(half, y, z, 1.55, "carbon")] + both([finish(plate, "plate", 30, 0.003)]) + self.stands(stand, 0.36 * half / 0.68, 0.018, "trim", on)
        return join(parts, name)

    def spoiler_bridge(self, name):
        """One curved piece that rises from the sides, as cars of the eighties wore it."""
        on, z, half, on_roof = self.stand_base()
        if on_roof:
            z, half, high, chord = z + 0.1, half - 0.04, 0.155, 0.075  # A board on the roof fits under it.
        else:
            half, high, chord = self.s.trunk[1][2][0] - 0.04, 0.15, 0.09
        x = np.concatenate([-half + 0.13 * (1 - np.cos(np.linspace(0, np.pi / 2, 9))), np.linspace(-half + 0.16, half - 0.16, 15), half - 0.13 * (1 - np.cos(np.linspace(np.pi / 2, 0, 9)))])
        rise = np.concatenate([np.sin(np.linspace(0, np.pi / 2, 9)), np.ones(15), np.sin(np.linspace(np.pi / 2, 0, 9))])
        foot = min(on(side * at, z + d) for side in (1, -1) for at in (half, half - 0.13) for d in (-chord, chord)) - 0.02
        level = on(0, z) + high
        path = np.stack([x, foot + (level - foot) * rise], 1)
        way = np.gradient(path, axis=0)
        way /= np.linalg.norm(way, axis=1)[:, None]
        section = [(1, 0.0), (0.7, 0.012), (0, 0.017), (-0.75, 0.013), (-1, 0.004), (-1, -0.006), (0, -0.012), (0.75, -0.01)]
        rows = [np.array([[p[0] - w[1] * t, p[1] + w[0] * t + (0.02 * -a if a < 0 else 0), z + a * chord] for a, t in section]) for p, w in zip(path, way)]
        return finish(tube(rows, self.m["paint"]), name, 40, 0)

    def spoiler_whale(self, name):
        """A broad tray with a soft dark edge."""
        half = self.s.trunk[1][2][0] + 0.01
        rows, edge = [], []
        for x in np.linspace(-half, half, 31):
            back = self.tail_z(x) + 0.012
            end = smoothstep(half, half - 0.16, abs(x))
            base = [self.hood_at(x, back + d) for d in (0.5, 0.4, 0.22, 0.09)]
            tip = base[3] + 0.02 + 0.075 * end
            out = back - 0.03 - 0.12 * end
            rows.append(np.array([
                [x, base[0] - 0.025, back + 0.52], [x, base[0] + 0.0015, back + 0.5], [x, base[1] + 0.004 + 0.012 * end, back + 0.4], [x, base[2] + 0.012 + 0.045 * end, back + 0.2],
                [x, tip - 0.01 * end, back + 0.02], [x, tip, out], [x, tip - 0.022, out], [x, base[3] + 0.002, back + 0.008], [x, base[3] - 0.045, back + 0.05],
            ]))
            edge.append([x, tip - 0.002 + 0.012 * end, out - 0.008])
        lip = shade(along(edge, [0.0165] * 31, self.m["trim"], 12), 50)
        return join([finish(tube(rows, self.m["paint"]), name, 38, 0), lip], name)

    # ------------------------------------------------------------ Names

    def extra_recipes(self):
        makers = {
            "frontBumper_rally": self.front_rally,
            "frontBumper_twin": self.front_twin,
            "frontBumper_clean": self.front_clean,
            "frontBumper_canards": self.front_canards,
            "frontBumper_guard": self.front_guard,
            "rearBumper_clean": self.rear_clean,
            "rearBumper_tunnel": self.rear_tunnel,
            "rearBumper_vented": self.rear_vented,
            "rearBumper_guard": self.rear_guard,
            "skirts_pipes": self.skirts_pipes,
            "skirts_step": self.skirts_step,
            "skirts_wide": self.skirts_wide,
            "mirrors_classic": self.mirrors_classic,
            "mirrors_fender": self.mirrors_fender,
            "mirrors_aero": self.mirrors_aero,
            "spoiler_double": self.spoiler_double,
            "spoiler_tall": self.spoiler_tall,
            "spoiler_bridge": self.spoiler_bridge,
        }
        for kind in ("ram", "twinScoop", "louvered", "blower"):
            makers[f"hood_{kind}"] = lambda name, kind=kind: self.hood(name, kind)
        for style in ("slim", "offroad", "carbon"):
            makers[f"fenders_{style}"] = lambda name, style=style: self.arches(name, style)
        if self.s.wing_base == "trunk":
            makers["spoiler_whale"] = self.spoiler_whale
        if self.s.cockpit:
            makers |= {"roof_softTop": lambda name: self.closed_roof(name, True), "roof_hardTop": lambda name: self.closed_roof(name, False), "roof_hoops": self.roll_hoops}
        else:
            makers |= {"roof_lights": self.roof_lights, "roof_fins": self.roof_fins, "roof_luggage": self.roof_luggage, "roof_board": self.roof_board}
        return makers
