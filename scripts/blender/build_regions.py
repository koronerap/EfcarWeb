"""Makes art/<region>.blend for the regions behind the coast: a first placement
around their roads in src/data/map.json. Lamps, trees and street furniture are
links to the models of art/coast.blend. Buildings are plain grey boxes until the
region gets models of its own. Places of the story are orange.

From then on things are moved by hand in Blender, so an existing file is never
touched without --replace. A region is read from its own roads only.

blender --background --python scripts/blender/build_regions.py -- centre hill"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.append(str(Path(__file__).parent))
from build_character import paint_materials
from build_coast import LAND, MAP, PAVEMENT, ROOT, TARGET, TREES, Town, distance, facing, walk
from town_kit import KIT, TAU, Model

REGIONS = [name for name in MAP["regions"] if name != "coast"]
FRONT = 1.0  # Metres between a pavement and the houses.
PINES = ("pineA", "pineB", "cypress")

# Buildings along the streets, most wanted first, and the gap between them.
STREETS = {
    "centre": dict(houses=("greyTower", "greyBlock", "greyShop", "greyBlock", "greyTower", "greyShop"), gap=1.4, lamps=26, along=9, trees=("treeA", "treeB", "treeA", "cypress"), density=0.010, hedge=0.35),
    "oldTown": dict(houses=("greyHouse", "greyHouseTall", "greyHouse", "greyShop"), gap=0.8, lamps=24, along=14, trees=("treeA", "cypress", "treeB"), density=0.009, hedge=0.3),
    "industry": dict(houses=("greyHall", "greyDepot", "greyDepot"), gap=5.0, lamps=30, along=26, trees=("treeB", "pineB", "cypress"), density=0.006, hedge=0.25),
    "hill": dict(houses=(), gap=0.0, lamps=36, along=0, trees=PINES + ("pineA", "pineB"), density=0.022, hedge=0.12),
}

# Places of the story: near which spot they stand, on the closest pavement.
PLACES = {
    "centre": {"officeTower": (-6, 446)},
    "oldTown": {"homeFlat": (-256, 434), "kebabShop": (-309, 358)},
    "industry": {"oilShop": (210, 446)},
    "hill": {"teaHouse": (46, 891)},
}


def grey(width, depth, floors, high=3.1, wall="greyWall", spread=3.4, trim="greyTrim"):
    """A box with ledges and rows of windows, so that its size can be read."""
    b = Model()
    top = floors * high
    b.box([0, top / 2, 0], [width, top, depth], wall)
    b.box([0, top + 0.15, 0], [width + 0.5, 0.5, depth + 0.5], trim)
    for floor in range(1, floors):
        b.box([0, floor * high, 0], [width + 0.16, 0.18, depth + 0.16], trim)
    for floor in range(floors):
        y = (floor + 0.55) * high
        for length, along, side in ((width, 0, depth / 2), (depth, 2, width / 2)):
            count = max(1, int(length // spread))
            for k in range(count):
                at = (k - (count - 1) / 2) * length / count
                for sign in (1, -1):
                    if floor == 0 and along == 0 and sign == 1 and k == count // 2:
                        continue
                    center = [at, y, side * sign] if along == 0 else [side * sign, y, at]
                    size = [1.35, 1.3, 0.1] if along == 0 else [0.1, 1.3, 1.35]
                    b.box(center, size, "window", window=True)
    b.box([(width / max(1, int(width // spread))) * (0.5 if int(width // spread) % 2 == 0 else 0), 1.1, depth / 2], [1.2, 2.2, 0.14], trim)
    return b


def monument():
    b = Model()
    for size, y in ((13, 0.2), (10.4, 0.6), (7.8, 1.0)):
        b.box([0, y, 0], [size, 0.44, size], "greyTrim")
    b.box([0, 5.2, 0], [2.4, 8.2, 2.4], "greyPlace")
    b.box([0, 9.4, 0], [3.4, 0.6, 3.4], "greyTrim")
    return b


GREY = {
    "greyTower": lambda: grey(18, 14, 7),
    "greyBlock": lambda: grey(15, 12, 5),
    "greyShop": lambda: grey(11, 10, 2, 3.6),
    "greyHouse": lambda: grey(9, 8, 2),
    "greyHouseTall": lambda: grey(7.5, 8.5, 3),
    "greyHall": lambda: grey(27, 17, 1, 8.5, spread=5.4),
    "greyDepot": lambda: grey(17, 13, 1, 6.5, spread=4.2),
    "officeTower": lambda: grey(20, 15, 9, wall="greyPlace"),
    "homeFlat": lambda: grey(11, 8, 3, wall="greyPlace"),
    "kebabShop": lambda: grey(6.5, 6, 1, 3.6, wall="greyPlace"),
    "oilShop": lambda: grey(16, 11, 1, 6, wall="greyPlace"),
    "teaHouse": lambda: grey(15, 8, 1, 4, wall="greyPlace"),
    "monument": monument,
}


class Region(Town):
    """The whole town, but places things in one region only, and quickly."""

    STEP = 0.5
    CELL = 24

    def __init__(self, name, meshes):
        self.cells = {}
        super().__init__(meshes)
        self.name = name
        self.samples = np.concatenate([np.array(road["samples"]) for road in self.roads])
        self.reach = np.concatenate([np.full(len(road["samples"]), road["width"] / 2) for road in self.roads])
        self.owner = np.concatenate([np.full(len(road["samples"]), road["region"]) for road in self.roads])
        points = np.concatenate(self.pavement)
        self.low, self.high = points.min(0) - 2, points.max(0) + 2
        self.on_road, self.on_pavement = self.picture(self.edge_parts), self.picture(self.pavement_parts)

    def picture(self, parts):
        """Which half metres lie inside the outlines."""
        a, b = (np.concatenate([part[k] for part in parts]) for k in (0, 1))
        across, down = np.ceil((self.high - self.low) / self.STEP).astype(int)
        x = self.low[0] + (np.arange(across) + 0.5) * self.STEP
        result = np.zeros((down, across), bool)
        for k in range(down):
            z = self.low[1] + (k + 0.5) * self.STEP
            cut = (a[:, 1] > z) != (b[:, 1] > z)
            at = a[cut, 0] + (z - a[cut, 1]) / (b[cut, 1] - a[cut, 1]) * (b[cut, 0] - a[cut, 0])
            result[k] = np.searchsorted(np.sort(at), x) % 2 == 1
        return result

    def inside(self, picture, points):
        i, k = np.floor((np.asarray(points) - self.low) / self.STEP).astype(int).T
        valid = (i >= 0) & (k >= 0) & (i < picture.shape[1]) & (k < picture.shape[0])
        return picture[np.where(valid, k, 0), np.where(valid, i, 0)] & valid

    def mine(self, points):
        """Whether the closest road belongs to this region, and how far its edge is."""
        points = np.atleast_2d(points)
        gap = np.sqrt((points[:, :1] - self.samples[:, 0]) ** 2 + (points[:, 1:] - self.samples[:, 1]) ** 2) - self.reach
        nearest = gap.argmin(1)
        return self.owner[nearest] == self.name, gap[np.arange(len(points)), nearest]

    def around(self, middle, reach):
        low, high = np.floor((middle - reach) / self.CELL).astype(int), np.floor((middle + reach) / self.CELL).astype(int)
        return [(i, k) for i in range(low[0], high[0] + 1) for k in range(low[1], high[1] + 1)]

    def reserve(self, box):
        box = np.asarray(box, float)
        middle = box.mean(0)
        size = np.linalg.norm(box - middle, axis=1).max()
        for cell in self.around(middle, size):
            self.cells.setdefault(cell, []).append((box, middle, size))

    def hits(self, box):
        middle = box.mean(0)
        size = np.linalg.norm(box - middle, axis=1).max()
        self.taken = [other for cell in self.around(middle, size) for other in self.cells.get(cell, ())]
        return super().hits(box)

    def grid(self, box):
        return np.array([box[0] + (box[1] - box[0]) * u + (box[3] - box[0]) * v for u in np.linspace(0, 1, 9) for v in np.linspace(0, 1, 7)])

    def fits(self, box, shore):
        # Large things stay on this side of the border to the next region.
        if np.ptp(box, axis=0).max() > 5 and not self.mine(box)[0].all():
            return False
        return not self.inside(self.on_pavement, self.grid(box)).any()

    def put(self, name, x, z, turn=0.0, y=LAND, scale=1.0, margin=0.25, check="land", shore=0.6, bounds=None):
        if check == "street":
            own = np.array(bounds or self.bounds[name]) * scale
            box = self.corners(own, x, z, turn, margin)
            if self.inside(self.on_road, self.grid(box)).any() or self.hits(box):
                return False
            if not super().put(name, x, z, turn, y, scale, margin, None):
                return False
            self.reserve(box)
            return True
        return super().put(name, x, z, turn, y, scale, margin, check, shore, bounds)


def place_everything(town, name):
    rng = np.random.default_rng(100 + REGIONS.index(name))
    plan, put = STREETS[name], town.put
    kerbs = [walk(loop) for loop in town.edge]
    backs = [walk(loop) for loop in town.pavement]

    def spots(lines, step, start=0.0):
        """Points along the outlines that belong to this region."""
        for length, at in lines:
            along = np.arange(start, length - step / 2, step)
            if not len(along):
                continue
            found = [at(value) for value in along]
            own, _ = town.mine(np.array([point for point, _ in found]))
            for k in np.flatnonzero(own):
                yield k, *found[k]

    if name == "centre":
        x, z = np.array(next(road["samples"] for road in town.roads if road["name"] == "plaza")).mean(0)
        put("monument", x, z)
        for k in range(8):
            a = k / 8 * TAU + TAU / 16
            put("bench", x + np.sin(a) * 13, z + np.cos(a) * 13, a, LAND)
            put("treeA", x + np.sin(a + TAU / 16) * 17, z + np.cos(a + TAU / 16) * 17, a, LAND, bounds=(-1.5, 1.5, -1.5, 1.5))

    for place, wanted in PLACES[name].items():
        choices = sorted(((np.hypot(*(point - wanted)), k, point, way) for k, (_, point, way) in enumerate(spots(backs, 1.6))), key=lambda c: c[:2])
        depth = town.bounds[place][3]
        if not any(put(place, *(point + way * (depth + 0.6)), facing(-way), margin=0.5) for _, _, point, way in choices[:40]):
            sys.exit(f"No room for {place}")

    for _, point, way in spots(kerbs, plan["lamps"]):
        put("lamp", *(point + way * 0.75), facing(-way), PAVEMENT, check="street", bounds=(-0.25, 0.25, -0.25, 0.25))

    if name == "industry":
        x, z, width, depth = town.lots["containerYard"][:4]
        for k in range(10):
            put(("containerA", "containerB", "containerC")[k % 3], x + width / 2 + 7.2, z - depth / 2 + 6 + k * 7.4, 0.02 * (-1) ** k, LAND, margin=0.05)
        for _, point, way in spots(backs, 70, 20):
            put("crates", *(point + way * rng.uniform(2, 4)), rng.uniform(0, TAU), LAND)

    # Buildings line the streets, turned towards them.
    for length, at in backs if plan["houses"] else ():
        steps = np.arange(0, length, 2.5)
        own = town.mine(np.array([at(value)[0] for value in steps]))[0]
        along, turn_ = 0.0, int(rng.integers(0, 6))
        while along < length - 6:
            if not own[min(int(along / 2.5), len(own) - 1)]:
                along += 2.5
                continue
            kinds = plan["houses"]
            for k in range(len(kinds)):
                kind = kinds[(turn_ + k) % len(kinds)]
                x0, x1, _, z1 = town.bounds[kind]
                middle, out = at(along + (x1 - x0) / 2)
                if put(kind, *(middle + out * (z1 + FRONT)), facing(-out), margin=0.35):
                    along += x1 - x0 + plan["gap"] + rng.uniform(0, 1.5)
                    turn_ += k + 1
                    break
            else:
                along += 2.5

    # On the pavements.
    for _, point, way in spots(kerbs, plan["along"], 6) if plan["along"] else ():
        pick = rng.random()
        if pick < 0.5:
            put("treeA", *(point + way * 1.5), rng.uniform(0, TAU), PAVEMENT, rng.uniform(0.75, 0.95), check="street", margin=0, bounds=(-1.25, 1.25, -1.0, 1.0))
        elif pick < 0.62:
            put("bench", *(point + way * 2.3), facing(-way), PAVEMENT, check="street")
        elif pick < 0.74:
            put("bin", *(point + way * 0.9), facing(-way), PAVEMENT, check="street")
        elif pick < 0.82:
            put("powerBox", *(point + way * 2.75), facing(-way), PAVEMENT, check="street")
        elif pick < 0.92:
            put("planter", *(point + way * 1.0), facing(-way), PAVEMENT, check="street")
    for _, point, way in spots(backs, 2.75, 1.5):
        if rng.random() < plan["hedge"]:
            put("hedge", *(point + way * 0.75), facing(-way), LAND, margin=0.02)

    # Trees everywhere else, thinner away from the streets.
    own = town.samples[town.owner == name]
    low, high = own.min(0) - 62, own.max(0) + 62
    area = np.prod(high - low)
    points = rng.uniform(low, high, (int(area * plan["density"]), 2))
    for chunk in np.array_split(points, max(1, len(points) // 500)):
        for (x, z), here, near in zip(chunk, *town.mine(chunk)):
            if not here or not 4.5 < near < 62:
                continue
            kind = plan["trees"][int(rng.integers(len(plan["trees"])))]
            half = TREES[kind]
            put(kind, x, z, rng.uniform(0, TAU), LAND, rng.uniform(0.85, 1.2), margin=0.3 + max(0, near - 25) * 0.05, bounds=(-half, half, -half, half))
    points = rng.uniform(low, high, (int(area * plan["density"] * 0.7), 2))
    for chunk in np.array_split(points, max(1, len(points) // 500)):
        for (x, z), here, near in zip(chunk, *town.mine(chunk)):
            if here and 4 < near < 30:
                small = ("rocksA", "bushA", "rocksB", "bushB") if name == "hill" else ("bushA", "bushB", "bushA", "flowers")
                put(small[int(rng.integers(4))], x, z, rng.uniform(0, TAU), LAND, rng.uniform(0.8, 1.4), margin=0.1)


def standing(path):
    """What stands in another file, as (model, x, z, turn, scale)."""
    with bpy.data.libraries.load(str(path), link=True) as (source, wanted):
        wanted.scenes = [name for name in source.scenes if name != "Made way"]
    return [(item.data.name, item.location.x, -item.location.y, item.rotation_euler.z, item.scale.x) for scene in wanted.scenes for item in scene.objects if item.type == "MESH"]


if __name__ == "__main__":
    neighbours = standing(TARGET)
    arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    for name in [name for name in arguments if name != "--replace"] or REGIONS:
        target = ROOT / f"art/{name}.blend"
        if target.exists() and "--replace" not in arguments:
            sys.exit(f"{target} exists and may hold manual work. Add --replace to start over.")
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.context.preferences.filepaths.save_version = 0
        # An empty file is saved first, so that links are relative to it.
        bpy.ops.wm.save_as_mainfile(filepath=str(target))
        with bpy.data.libraries.load(str(TARGET), link=True, relative=True) as (source, wanted):
            wanted.meshes = [mesh for mesh in source.meshes if mesh in KIT]
        meshes = {mesh.name: mesh for mesh in wanted.meshes}
        materials = paint_materials({part: MAP["colors"][part] for part in ("greyWall", "greyTrim", "greyPlace", "window")})
        meshes.update({kind: build().mesh(kind, materials) for kind, build in GREY.items()})
        town = Region(name, meshes)
        for kind, x, z, turn, scale in neighbours:
            half = TREES.get(kind)
            town.reserve(town.corners(np.array((-half, half, -half, half) if half else town.bounds[kind]) * scale, x, z, turn, 0))
        place_everything(town, name)
        bpy.ops.outliner.orphans_purge(do_recursive=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(target))
        count = {}
        for item in bpy.context.scene.objects:
            count[item.data.name] = count.get(item.data.name, 0) + 1
        print("REGION", name, town.placed, count)
