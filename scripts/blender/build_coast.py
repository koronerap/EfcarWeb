"""Makes art/coast.blend: the models of town_kit.py and a first placement of them
around the roads of src/data/map.json. From then on things are moved by hand in
Blender, so an existing file is never touched without --replace.

blender --background --python scripts/blender/build_coast.py

To change a model without losing the placement:
blender --background --python scripts/blender/build_coast.py -- --models bench lamp"""
import json
import subprocess
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.append(str(Path(__file__).parent))
from build_character import paint_materials
from town_kit import KIT, TAU

ROOT = Path(__file__).resolve().parents[2]
TARGET = ROOT / "art/coast.blend"
MAP = json.loads((ROOT / "src/data/map.json").read_text(encoding="utf-8"))
PAVEMENT, LAND, SEA = 0.12, 0.1, MAP["sea"]["height"]
# Metres a tree needs around its trunk. Its leaves may hang over a street.
TREES = {"pineA": 3.0, "pineB": 3.0, "cypress": 0.95, "treeA": 1.5, "treeB": 2.1, "palmA": 1.6, "palmB": 1.6}


def segments(loop, closed=True):
    a = np.asarray(loop, float)
    return (a, np.roll(a, -1, 0)) if closed else (a[:-1], a[1:])


def distance(points, parts):
    """Metres from every point to the nearest piece of line."""
    best = np.full(len(points), np.inf)
    for a, b in parts:
        d = b - a
        t = np.clip(((points[:, None] - a) * d).sum(2) / np.maximum((d * d).sum(1), 1e-9), 0, 1)
        best = np.minimum(best, np.linalg.norm(points[:, None] - a - d * t[..., None], axis=2).min(1))
    return best


def crossings(points, parts):
    """True where a point is inside an odd number of outlines."""
    inside = np.zeros(len(points), bool)
    for a, b in parts:
        x, z = points[:, None, 0], points[:, None, 1]
        cut = (a[:, 1] > z) != (b[:, 1] > z)
        with np.errstate(divide="ignore", invalid="ignore"):
            at = a[:, 0] + (z - a[:, 1]) / (b[:, 1] - a[:, 1]) * (b[:, 0] - a[:, 0])
        inside ^= ((cut & (x < at)).sum(1) % 2).astype(bool)
    return inside


class Town:
    def __init__(self, meshes):
        text = subprocess.run(["node", str(ROOT / "scripts/town-outline.mjs")], capture_output=True, text=True, check=True).stdout
        data = json.loads(text)
        self.edge = [np.array(loop) for loop in data["edge"]]
        self.pavement = [np.array(loop) for loop in data["pavement"]]
        self.shore = np.array(data["shore"])
        self.roads, self.lots, self.ground = data["roads"], data["lots"], data["ground"]
        self.stops = data["stops"]
        self.railway = np.array(data["railway"])
        self.edge_parts = [segments(loop) for loop in self.edge]
        self.pavement_parts = [segments(loop) for loop in self.pavement]
        self.shore_parts = [segments(self.shore, False)]
        self.meshes, self.taken, self.placed = meshes, [], 0
        self.bounds = {}
        for name, mesh in meshes.items():
            p = np.array([v.co[:] for v in mesh.vertices])
            self.bounds[name] = (p[:, 0].min(), p[:, 0].max(), -p[:, 1].max(), -p[:, 1].min())

    def corners(self, bounds, x, z, turn, margin):
        x0, x1, z0, z1 = bounds
        p = np.array([[x0 - margin, z0 - margin], [x1 + margin, z0 - margin], [x1 + margin, z1 + margin], [x0 - margin, z1 + margin]])
        c, s = np.cos(turn), np.sin(turn)
        return np.stack([p[:, 0] * c + p[:, 1] * s + x, -p[:, 0] * s + p[:, 1] * c + z], 1)

    def hits(self, box):
        centre, reach = box.mean(0), np.linalg.norm(box - box.mean(0), axis=1).max()
        for other, middle, size in self.taken:
            if np.hypot(*(middle - centre)) > reach + size:
                continue
            axes = [box[1] - box[0], box[2] - box[1], other[1] - other[0], other[2] - other[1]]
            if all((box @ n).max() > (other @ n).min() and (other @ n).max() > (box @ n).min() for n in axes):
                return True
        return False

    def reserve(self, box):
        box = np.asarray(box, float)
        self.taken.append((box, box.mean(0), np.linalg.norm(box - box.mean(0), axis=1).max()))

    def inland(self, points):
        return points[:, 1] - np.interp(points[:, 0], self.shore[:, 0], self.shore[:, 1])

    def fits(self, box, shore):
        grid = np.array([box[0] + (box[1] - box[0]) * u + (box[3] - box[0]) * v for u in np.linspace(0, 1, 7) for v in np.linspace(0, 1, 5)])
        if (self.inland(grid) < 0).any() or distance(grid, self.shore_parts).min() < shore:
            return False
        return not crossings(grid, self.pavement_parts).any()

    def put(self, name, x, z, turn=0.0, y=LAND, scale=1.0, margin=0.25, check="land", shore=0.6, bounds=None):
        """`check`: land, street (may stand on the pavement), or None."""
        own = np.array(bounds or self.bounds[name]) * scale
        box = self.corners(own, x, z, turn, margin)
        if check and self.hits(box):
            return False
        if check == "land" and not self.fits(box, shore):
            return False
        if check == "street" and (crossings(np.vstack([box, box.mean(0)]), self.edge_parts).any() or distance(box.mean(0)[None], self.edge_parts)[0] < 0.6):
            return False
        item = bpy.data.objects.new(name, self.meshes[name])
        item.location = (x, -z, y)
        item.rotation_euler = (0, 0, turn)
        item.scale = (scale,) * 3
        folder = bpy.data.collections.get(name) or bpy.data.collections.new(name)
        if name not in bpy.context.scene.collection.children:
            bpy.context.scene.collection.children.link(folder)
        folder.objects.link(item)
        if check is not None:
            self.reserve(box)
        self.placed += 1
        return True


def walk(loop, closed=True):
    """Returns length and a function: place along a line -> point, way away from the road."""
    a, b = segments(loop, closed)
    steps = np.linalg.norm(b - a, axis=1)
    ends = np.concatenate([[0], np.cumsum(steps)])

    def at(along):
        along = along % ends[-1] if closed else np.clip(along, 0, ends[-1] - 1e-6)
        i = min(np.searchsorted(ends, along, "right") - 1, len(a) - 1)
        # The direction of a few metres, so buildings do not twist at every step.
        lo, hi = (i - 2) % len(a) if closed else max(i - 2, 0), (i + 2) % len(a) if closed else min(i + 2, len(a) - 1)
        d = b[hi] - a[lo]
        d /= np.linalg.norm(d)
        return a[i] + (b[i] - a[i]) * (along - ends[i]) / steps[i], np.array([d[1], -d[0]])

    return ends[-1], at


def facing(way):
    return float(np.arctan2(way[0], way[1]))


def district(x, z):
    """Which buildings stand where, most wanted first."""
    if x > 225 and z < 125:
        return ["depotA", "depotB", "apartmentE", "depotA", "houseB"], 4.0
    if x < -215:
        return ["houseA", "houseB", "houseA", "apartmentE"], 9.0
    if -215 <= x < -20 and 70 < z < 190:
        return ["houseA", "houseB", "houseB", "market", "houseA"], 2.2
    if z > 185:
        return ["apartmentB", "apartmentE", "houseB", "apartmentB", "apartmentD"], 6.0
    return ["apartmentA", "apartmentC", "houseB", "apartmentD", "market", "apartmentB", "apartmentC", "houseA"], 1.6


def place_everything(town):
    rng = np.random.default_rng(20)
    put = town.put
    kerbs = [walk(loop) for loop in town.edge]
    backs = [walk(loop) for loop in town.pavement]
    coast_length, coast = walk(town.shore, False)
    straight = lambda x: float(np.interp(x, town.shore[:, 0], town.shore[:, 1]))

    # The places of the story and the shops. The cafe and the hospital are models
    # of their own, so only their ground is kept free.
    town.reserve([[-9, -3.4], [9, -3.4], [9, 4.2], [-9, 4.2]])
    town.reserve([[-75, 241.4], [-45, 241.4], [-45, 272], [-75, 272]])
    put("gallery", 50, 73.6, np.pi, check="street")
    put("workshop", 310, 82.4, np.pi, check="street")
    put("crossSign", -60, 248 - 6.14, np.pi, 4.48, check=None)
    put("hospitalSign", -78.5, 242.6, np.pi * 0.96, check="street")
    put("restaurant", 66, 10.6, np.pi, check="street")
    put("clockTower", -58, 9, 0, check="street", margin=2.4)
    put("kiosk", -36, 6.6, np.pi, check="street")
    put("kiosk", -262, 12.5, np.pi, check="street")

    for x, z in ((34, 8), (38.5, 11.5), (43.5, 8.4), (39, 5.8), (47.5, 12), (30.5, 12.2), (43, 15)):
        put("teaSet", x, z, rng.uniform(0, 3), LAND)
    for x in (-13, 13, -17.5, 17.5):
        put("planter", x, 0.4, 0, LAND)
    for x in (-300, -365):
        put("lifeguard", x, straight(x) - 11.5, np.pi, -0.55, check="street")

    # Harbour.
    x, z, width, depth = town.lots["harbour"][:4]
    left, right, low = x - width / 2, x + width / 2, z - depth / 2
    for k, name in enumerate(("containerA", "containerB", "containerC", "containerA")):
        put(name, right + 6.6 + (k % 2) * 0.12, low + 10 + k * 7.2, 0.02 * (-1) ** k, check="street")
    for k, (name, row) in enumerate((("containerC", 0), ("containerB", 2))):
        put(name, right + 6.62, low + 10 + row * 7.2 + 0.05, 0.05, LAND + 2.62, check=None)
    for k in range(5):
        put("crates", left + 8 + k * 17 + rng.uniform(-2, 2), low - 5.0, rng.uniform(0, 3), check="street")
    for k in range(9):
        put("bollard", left + 2 + k * 10, low - 8.6, 0, check="street")
    for k, name in enumerate(("boatA", "boatC", "boatB", "boatA", "boatB")):
        put(name, left + 6 + k * 18, -41 - 2.6 - 0.3 * (k % 2), np.pi / 2 + (np.pi if k % 3 == 1 else 0) + rng.uniform(-0.03, 0.03), SEA, check="street")
    put("lighthouse", 214, -34, 0.4, SEA + 0.6, check="street")
    for k in range(12):
        a = k / 12 * TAU
        put(("rocksA", "rocksB")[k % 2], 214 + np.cos(a) * 5.4, -34 + np.sin(a) * 5.4, a * 3, SEA + 0.1, 1.35 + 0.3 * (k % 3), check=None)

    # Two piers with boats.
    for px, pieces in ((-74, 7), (112, 6)):
        start = straight(px)
        for k in range(pieces):
            put("pier", px, start - 1.9 - k * 4, 0, 0.1, check="street", margin=-0.05)
        for k in range(pieces - 2):
            side = 1 if k % 2 else -1
            put("rowBoat", px + side * 3.0, start - 7 - k * 4.1, rng.uniform(-0.12, 0.12) + (np.pi if k % 3 else 0), SEA + 0.02, check="street")
        put("boatB", px + 0.4, start - pieces * 4 - 3.4, np.pi / 2, SEA, check="street")
        put("smallLamp", px + 1.2, start - pieces * 4 + 1.1, 0, 0.14, check=None)

    # Street lamps on both sides, traffic lights, stops and boards.
    for loop_length, at in kerbs:
        count = max(1, round(loop_length / 27))
        for k in range(count):
            point, way = at(k * loop_length / count)
            spot = point + way * 0.75
            put("lamp", *spot, facing(-way), PAVEMENT, check="street", bounds=(-0.25, 0.25, -0.25, 0.25))
    # Nothing else stands in front of the shops and the hospital.
    for x, z, half in ((50, 64, 15), (310, 74, 12), (-60, 243, 13)):
        town.reserve([[x - half, z - 2], [x + half, z - 2], [x + half, z + 2.4], [x - half, z + 2.4]])
    loops = [segments(loop) for loop in town.edge]

    def kerbside(x, z, back):
        best = None
        for (a, b), (_, _at) in zip(loops, kerbs):
            i = np.linalg.norm(a - [x, z], axis=1).argmin()
            d = b[(i + 1) % len(a)] - a[i - 1]
            d = d / np.linalg.norm(d)
            gap = np.linalg.norm(a[i] - [x, z])
            if best is None or gap < best[0]:
                best = (gap, a[i] + np.array([d[1], -d[0]]) * back, np.array([d[1], -d[0]]))
        return best[1], best[2]

    for road in town.roads:
        if road["closed"]:
            continue
        s = np.array(road["samples"])
        for line in (s, s[::-1]):
            steps = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
            i = np.searchsorted(steps, 19)
            d = (line[i + 1] - line[i]) / np.linalg.norm(line[i + 1] - line[i])
            # On the right of whoever drives to the junction, looking at them.
            right = np.array([d[1], -d[0]])
            spot, way = kerbside(*(line[i] - right * -1 * road["width"] / 2 * 1.0), 0.7)
            put("trafficLight", *spot, facing(d), PAVEMENT, check="street", margin=0.1)
    for x, z in ((-120, 47), (-230, 37), (110, 50), (160, 62), (-140, 240), (100, 209), (380, 70), (-372, 58), (420, 150), (-30, 206)):
        spot, way = kerbside(x, z, 1.75)
        put("busStop", *spot, facing(-way), PAVEMENT, check="street", margin=0.1)

    for x, z in ((-300, 50), (150, 78), (-90, 214), (250, 60), (30, 172), (404, 188), (-200, 186)):
        spot, way = kerbside(x, z, 5.4)
        put("billboard", *spot, facing(-way), margin=0.1)

    # Houses line the streets, turned towards them.
    for length, at in backs:
        along, turn_ = 0.0, int(rng.integers(0, 5))
        while along < length - 6:
            point, way = at(along)
            # The middle of the coast is a park with a view of the sea.
            if way[1] < 0.2 and -95 < point[0] < 135 and point[1] < 50:
                along += 2.5
                continue
            kinds, gap = district(*point)
            done = False
            for k in range(len(kinds)):
                name = kinds[(turn_ + k) % len(kinds)]
                x0, x1, z0, z1 = town.bounds[name]
                middle, out = at(along + (x1 - x0) / 2)
                spot = middle + out * (z1 + 0.5)
                if put(name, *spot, facing(-out), margin=0.35, shore=9.5):
                    along += x1 - x0 + gap + rng.uniform(0, 1.5)
                    turn_ += k + 1
                    done = True
                    break
            if not done:
                along += 2.5
    # Along the sea: lanterns, benches, palms and plants in a rhythm.
    along = 2.0
    while along < coast_length:
        point, way = coast(along)
        look = facing(way)
        rhythm = int(along / 4) % 6
        beach = MAP["beach"]["from"] + 12 < point[0] < MAP["beach"]["to"] - 12
        quay = 246 < point[0] < 354
        if not quay and -470 < point[0] < 470:
            if rhythm == 0:
                put("smallLamp", *(point - way * 1.3), look, LAND)
            elif rhythm in (2, 4):
                put("bench", *(point - way * 2.4), look, LAND)
            elif rhythm == 3:
                put("bin", *(point - way * 2.3), look, LAND)
            if rhythm in (1, 5):
                put(("palmA", "palmB")[int(along / 4) % 2], *(point - way * 9.6), rng.uniform(0, TAU), LAND, rng.uniform(0.9, 1.12), bounds=(-1.4, 1.4, -1.4, 1.4))
            elif rhythm == 3:
                put(("flowers", "planter")[int(along / 24) % 2], *(point - way * 10.4), look, LAND)
        if beach and rhythm in (0, 2, 4):
            # The sand falls towards the water.
            for row, y in ((3.4, -0.1), (7.6, -0.5)):
                if rng.random() < 0.8:
                    put("beachSet", *(point + way * row + [rng.uniform(-0.5, 0.5), 0]), look, y, check="street")
        elif not beach and not quay and rng.random() < 0.7:
            put(("rocksA", "rocksB")[int(along / 4) % 2], *(point + way * rng.uniform(1.0, 1.8)), rng.uniform(0, TAU), SEA - 0.05, rng.uniform(0.8, 1.3), check="street", margin=-0.3)
        along += 4
    # On the pavements.
    for loop_length, at in kerbs:
        for along in np.arange(6, loop_length - 4, 9.0):
            point, way = at(along)
            pick = rng.random()
            if pick < 0.5:
                put("treeA", *(point + way * 1.5), rng.uniform(0, TAU), PAVEMENT, rng.uniform(0.75, 0.95), check="street", margin=0, bounds=(-1.25, 1.25, -1.0, 1.0))
            elif pick < 0.62:
                put("bench", *(point + way * 2.3), facing(-way), PAVEMENT, check="street")
            elif pick < 0.72:
                put("bin", *(point + way * 0.9), facing(-way), PAVEMENT, check="street")
            elif pick < 0.8:
                put("powerBox", *(point + way * 2.75), facing(-way), PAVEMENT, check="street")
            elif pick < 0.9:
                put("planter", *(point + way * 1.0), facing(-way), PAVEMENT, check="street")

    # Hedges behind the pavement where no house stands, then trees everywhere else.
    for length, at in backs:
        for along in np.arange(1.5, length, 2.75):
            point, way = at(along)
            if rng.random() < 0.6:
                put("hedge", *(point + way * 0.75), facing(-way), LAND, margin=0.02)
    low, high = np.array([-520, -20]), np.array([520, 330])
    spots = rng.uniform(low, high, (9000, 2))
    clear = distance(spots, town.edge_parts)
    wanted = (clear > 4.5) & (clear < 62) & (town.inland(spots) > 9)
    for (x, z), near in zip(spots[wanted], clear[wanted]):
        west = x < -215
        kinds = ["pineA", "pineB", "cypress", "treeB"] if z > 200 or abs(x) > 380 else ["palmA", "treeA", "treeB"] if west else ["treeA", "treeB", "cypress", "treeA"]
        name = kinds[int(rng.integers(len(kinds)))]
        half = TREES[name]
        put(name, x, z, rng.uniform(0, TAU), LAND, rng.uniform(0.85, 1.2), margin=0.3 + max(0, near - 25) * 0.05, shore=10, bounds=(-half, half, -half, half))
    spots = rng.uniform(low, high, (5000, 2))
    clear = distance(spots, town.edge_parts)
    for x, z in spots[(clear > 4) & (clear < 30) & (town.inland(spots) > 9)]:
        put(("bushA", "bushB", "bushA", "flowers")[int(rng.integers(4))], x, z, rng.uniform(0, TAU), LAND, rng.uniform(0.8, 1.4), margin=0.1, shore=9.5)


def build_meshes(names):
    materials = {material.name: material for material in bpy.data.materials} or paint_materials(MAP["colors"])
    for part, material in paint_materials({part: color for part, color in MAP["colors"].items() if part not in materials}).items():
        materials[part] = material
    return {name: KIT[name]().mesh(name, materials) for name in names}


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    if "--models" in arguments:
        bpy.ops.wm.open_mainfile(filepath=str(TARGET))
        for name, mesh in build_meshes(arguments[arguments.index("--models") + 1 :]).items():
            old = bpy.data.meshes[name] if bpy.data.meshes[name] != mesh else next(m for m in bpy.data.meshes if m.name == name and m != mesh)
            old.user_remap(mesh)
            bpy.data.meshes.remove(old)
            mesh.name = name
    else:
        if TARGET.exists() and "--replace" not in arguments:
            sys.exit(f"{TARGET} exists and may hold manual work. Add --replace to start over.")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        town = Town(build_meshes(KIT))
        place_everything(town)
        print("PLACED", town.placed)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(TARGET))
    for mesh in sorted(bpy.data.meshes, key=lambda m: m.name):
        mesh.calc_loop_triangles()
        print("PART", mesh.name, len(mesh.loop_triangles), "x", mesh.users)
