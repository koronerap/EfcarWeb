"""Makes art/<region>.blend for the regions behind the coast: a first placement
around their roads in src/data/map.json. Lamps, trees and street furniture are
links to the models of art/coast.blend. The centre has its buildings from centre_kit.py,
the old town from old_kit.py and the industry from industry_kit.py, the hill from
hill_kit.py and hill_west_kit.py. Places of the story without a model are plain orange boxes.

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
from centre_kit import CENTRE
from hill_kit import HILL, LOOKOUT
from hill_west_kit import HILL_WEST
from industry_kit import INDUSTRY
from old_kit import DEPTH, OLD_TOWN
from town_kit import KIT, TAU, Model
from yard_kit import LENGTH, YARDS

REGIONS = [name for name in MAP["regions"] if name != "coast"]
FRONT = 1.0  # Metres between a pavement and the houses.
CANOPY = 8.0  # Metres from the middle of the petrol station to the end of its ground.
WIDE = 14  # Metres. Streets from this width on get lights above the lane.
GAP = 0.17  # Metres between a pavement and the houses of the old town.
DROP = 2.5  # Metres the ground falls away behind a guard rail.
PINES = ("pineA", "pineB", "cypress")

# Buildings along the streets, most wanted first, and the gap between them.
STREETS = {
    "centre": dict(houses=("centreFlatA", "shopHouse", "officeBlock", "cornerFlat", "arcade", "centreFlatB", "shopHouse", "cornerFlat", "officeBlock"), gap=1.4, lamps=26, along=9, trees=("treeA", "treeB", "treeA", "cypress"), density=0.010, hedge=0.35),
    "oldTown": dict(houses=("timberHouseA", "stoneHouseB", "timberHouseC", "stoneHouseA", "grocery", "timberHouseB", "timberHouseA", "stoneHouseB", "bakery", "timberHouseC", "stoneHouseA", "timberHouseB", "tailor"), gap=0.15, lamps=24, along=5, trees=("treeA", "cypress", "treeB"), density=0.009, hedge=0),
    "industry": dict(houses=("factory", "garageRow", "metalDepotA", "smallOffice", "loadingStore", "metalDepotB", "tyreShop", "garageRow", "metalDepotA", "scrapyard", "metalDepotB"), gap=5.0, lamps=30, along=30, trees=("treeB", "pineB", "treeB"), density=0.002, hedge=0),
    "hill": dict(houses=(), gap=0.0, lamps=48, along=0, trees=PINES + ("pineA", "pineB"), density=0.022, hedge=0.12),
}

# Places of the story: near which spot they stand, on the closest pavement.
# Houses that stand only so many times in the whole region.
MOST = {"factory": 6, "tyreShop": 2, "scrapyard": 2, "smallOffice": 6, "garageRow": 7}

# These come first, as they need the most room or level ground. Near these spots.
LARGE = (("scrapyard", 462, 386), ("factory", 350, 300), ("factory", 300, 404), ("factory", 412, 250), ("factory", 370, 480), ("scrapyard", 280, 290), ("garageRow", 430, 300))

# Tall things of the industry behind the buildings, near these spots.
LANDMARKS = (("chimney", 350, 256), ("chimney", 306, 540), ("waterTower", 318, 432), ("silos", 356, 356), ("silos", 214, 508))

# Where the rails cross a street, and the crane at the container yard.
CROSSINGS = ((398, 326), (396, 300), (400, 408))
CRANE = (485, 451)

# The radio mast stands on the summit, near this spot behind the tea garden.
MAST = (72, 1088)

# Signs of the hill road: the model, the metre of the road, and 1 for those who
# drive on from there or -1 for those who come back.
SIGNS = (("slopeSign", 48, -1), ("slopeSign", 975, 1), ("viewSign", 1364, -1), ("viewSign", 1428, 1), ("slopeSign", 1500, 1), ("viewSign", 1876, -1))
# This car on show is dressed for the wedding.
BRIDAL = "classic"

PLACES = {
    "centre": {"officeTower": (-6, 446), "townHall": (68, 446), "bank": (-8, 354), "hotel": (68, 354)},
    "oldTown": {"homeFlat": (-256, 434), "kebabShop": (-280, 396), "mosque": (-250, 392), "streetFountain": (-340, 291), "bakery": (-338, 383), "tailor": (-344, 431)},
    "industry": {"oilShop": (210, 462), "repairShop": (266, 454)},
    "hill": {"teaHouse": (34, 1063), "lookout": (35, 1012), "fuelStation": (344, 668), "grillHouse": (226, 978), "roadSpring": (128, 804.5), "fruitStall": (128, 795.5), "weddingHall": (-307, 914), "villaPool": (-340, 678), "villaTerrace": (-340, 660), "villaSale": (-340, 642), "viewTerrace": [(-128, 923), (-192, 713)]},
}


# How far and how wide to each side the view from the lookout stays free of trees.
VIEW = (150, 62)
SMALL_VIEW = (70, 26)  # The same for the terraces beside the road.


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


def guard_rail():
    """Four metres of rail. The post covers the joint with the next one."""
    b = Model()
    b.box([-2, 0.4, 0.02], [0.3, 0.96, 0.28], "metal")
    b.box([0, 0.4, 0], [0.14, 0.96, 0.16], "metal")
    for y, high in ((0.66, 0.12), (0.5, 0.05), (0.34, 0.12)):
        b.box([0, y, 0.1 if high > 0.1 else 0.085], [4, high, 0.05], "concrete")
    b.box([-2, 0.66, 0.165], [0.12, 0.09, 0.05], "signalRed")
    return b


def chevron():
    """The sign on the outer side of a sharp bend, seen from +z."""
    b = Model()
    for x in (-0.45, 0.45):
        b.box([x, 0.75, -0.06], [0.09, 1.5, 0.09], "metal")
    b.box([0, 1.45, 0], [1.5, 0.95, 0.06], "dark")
    for x in (-0.5, 0.05):
        front = [(x, 1.08), (x + 0.2, 1.08), (x + 0.48, 1.45), (x + 0.2, 1.82), (x, 1.82), (x + 0.28, 1.45)]
        points = [(px, y, z) for z in (0.02, 0.05) for px, y in front]
        faces = [(6, 7, 8, 11), (8, 9, 10, 11)] + [(k, (k + 1) % 6, (k + 1) % 6 + 6, k + 6) for k in range(6)]
        b.add(points, faces, "boardB")
    return b


def boulders(seed):
    """Rocks that broke off the canyon walls, half sunk into the ground."""
    b, rng = Model(), np.random.default_rng(seed)
    for k, size in enumerate((1.25, 0.8, 0.5)):
        a = rng.uniform(0, TAU) if k else 0
        at = np.array([np.sin(a), 0, np.cos(a)]) * (1.25 + size * 0.75) * bool(k)
        rings, sides = [], 7
        for y, r in ((-0.6, 0.8), (0.1, 1.0), (0.62, 0.82), (0.95, 0.4)):
            turn = np.arange(sides) / sides * TAU + rng.uniform(-0.15, 0.15, sides)
            wide = r * size * rng.uniform(0.82, 1.12, sides)
            rings.append(np.stack([np.cos(turn) * wide, np.full(sides, y * size) + rng.uniform(-0.08, 0.08, sides) * size, np.sin(turn) * wide], 1) + at)
        b.rows(rings, "cliff")
    return b


GREY = {
    "bouldersA": lambda: boulders(3),
    "bouldersB": lambda: boulders(8),
    "guardRail": guard_rail,
    "chevron": chevron,
    **CENTRE,
    **OLD_TOWN,
    **HILL,
    **HILL_WEST,
    **INDUSTRY,
    **YARDS,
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

    def height(self, points):
        points = np.atleast_2d(points)
        rows = np.array(self.ground["heights"]).reshape(-1, self.ground["across"])
        i, k = ((points - [self.ground["x0"], self.ground["z0"]]) / self.ground["cell"]).T
        i, k = np.clip(i, 0, rows.shape[1] - 1.01), np.clip(k, 0, rows.shape[0] - 1.01)
        i0, k0 = i.astype(int), k.astype(int)
        u, v = i - i0, k - k0
        return (rows[k0, i0] * (1 - u) + rows[k0, i0 + 1] * u) * (1 - v) + (rows[k0 + 1, i0] * (1 - u) + rows[k0 + 1, i0 + 1] * u) * v

    def steep(self, x, z, reach=3.0):
        """Metres the ground rises or falls per metre."""
        left, right, back, front = self.height([(x - reach, z), (x + reach, z), (x, z - reach), (x, z + reach)])
        return np.hypot(right - left, front - back) / (2 * reach)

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


def place_signals(town):
    """A traffic light behind every crossing, on the right of the waiting driver."""
    region = {road["name"]: road["region"] for road in town.roads}
    for stop in town.stops:
        if region[stop["road"]] != town.name:
            continue
        ahead = np.array([np.sin(stop["heading"]), np.cos(stop["heading"])])
        right = np.array([-ahead[1], ahead[0]])
        wanted = np.array([stop["x"], stop["z"]]) + right * stop["width"] / 2
        kind = "trafficMast" if stop["width"] >= WIDE else "trafficLight"
        for step in (3.8, 3.0, 2.2, 1.4, 0.6, 0.0):
            near = wanted + ahead * step
            loop = min(town.edge, key=lambda line: np.linalg.norm(line - near, axis=1).min())
            i = np.linalg.norm(loop - near, axis=1).argmin()
            way = loop[(i + 1) % len(loop)] - loop[i - 1]
            way = np.array([way[1], -way[0]]) / np.linalg.norm(way)
            if town.put(kind, *(loop[i] + way * 0.7), facing(-ahead), PAVEMENT, check="street", margin=0.1, bounds=(-0.25, 0.25, -0.25, 0.25)):
                break
        else:
            print("NO LIGHT", stop)


def front_of(kind):
    return 3.25 if kind == "kebabShop" else DEPTH / 2


def at_street(town, kind):
    """The houses of the old town stand right behind the pavement, and only their
    roofs and bays lean over it. Returns the bounds that need free ground: they end
    before the wall, as the picture of the pavement is only half a metre fine."""
    x0, x1, z0, _ = town.bounds[kind]
    return (x0, x1, z0, front_of(kind) - 0.55)


def keep_door_free(town, kind, x, z, turn):
    """Steps and goods in front of a house reach onto the pavement."""
    x0, x1 = town.bounds[kind][:2]
    town.reserve(town.corners(np.array((x0, x1, front_of(kind) - 0.6, front_of(kind) + 0.1)), x, z, turn, 0))
    points = np.array([(p.co.x, p.co.z, -p.co.y) for p in town.meshes[kind].vertices])
    if kind == "kebabShop":
        # People queue here.
        town.reserve(town.corners(np.array((-3.3, 3.3, 3.2, 5.9)), x, z, turn, 0))
        return
    low = points[(points[:, 1] < 2) & (points[:, 2] > DEPTH / 2 + 0.2)]
    if len(low):
        (left, _, back), (right, _, front) = low.min(0), low.max(0)
        town.reserve(town.corners(np.array((left, right, back, front)), x, z, turn, 0.15))


def place_washing(town, step=46):
    """Lines across the narrow streets, wherever both posts find a pavement."""
    half = 5.5
    for road in (road for road in town.roads if road["region"] == town.name):
        line = np.array(road["samples"])
        metres = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
        wanted = step / 2
        for k in range(2, len(line) - 2):
            if metres[k] < wanted:
                continue
            ahead = (line[k + 1] - line[k - 1]) / np.linalg.norm(line[k + 1] - line[k - 1])
            side = np.array([ahead[1], -ahead[0]])
            posts = np.array([line[k] + side * half * s for s in (1, -1)])
            # The street has to be a plain one some way before and behind the line.
            around = np.concatenate([posts + ahead * shift for shift in (-5, 0, 5)])
            if town.inside(town.on_road, around).any() or not town.inside(town.on_pavement, around).all():
                continue
            boxes = [town.corners(np.array((-0.2, 0.2, -0.4, 0.4)), *post, facing(ahead), 0.1) for post in posts]
            if any(town.hits(box) for box in boxes):
                continue
            town.put("washingLine", *line[k], facing(ahead), PAVEMENT, check=None)
            for box in boxes:
                town.reserve(box)
            wanted = metres[k] + step


def place_signs(town):
    """Road signs on the right of the driver who should read them, behind the guard rail."""
    road = next(road for road in town.roads if road["name"] == "hillRoad")
    line = np.array(road["samples"])
    metres = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))])
    for kind, wanted, way in SIGNS:
        for shift in range(0, 24, 2):
            k = int(np.clip(np.searchsorted(metres, wanted - way * shift), 1, len(line) - 2))
            ahead = (line[k + 1] - line[k - 1]) / np.linalg.norm(line[k + 1] - line[k - 1]) * way
            right = np.array([-ahead[1], ahead[0]])
            if town.put(kind, *(line[k] + right * (road["width"] / 2 + 2.35)), facing(-ahead), PAVEMENT, margin=0.05, check="street"):
                break
        else:
            print("NO SIGN", kind, wanted)


def place_canyon(town, rng, spots, kerbs):
    """Rails where the ground falls away, signs in sharp bends, rocks below the walls."""
    points = [(point, way) for _, point, way in spots(kerbs, 3.94)]
    here = town.height([point for point, _ in points])
    behind = town.height([point + way * 11 for point, way in points])
    for (point, way), level, next_to in zip(points, here, behind):
        if next_to < level - DROP:
            at, turn = point + way * 0.95, facing(-way)
            spot, side = town.lookout
            if np.linalg.norm(at - spot) < 12 and abs((at - spot) @ side) < LOOKOUT[0] + town.bounds["guardRail"][1] - 0.4:
                continue  # The way to the lookout stays open.
            town.put("guardRail", *at, turn, PAVEMENT, margin=0, check=None)
            town.reserve(town.corners(np.array(town.bounds["guardRail"]), *at, turn, 0))
        elif next_to > level + DROP and rng.random() < 0.3:
            at = point + way * rng.uniform(2.6, 4.2)
            if town.steep(*at, 1.5) < 0.5:
                town.put(("bouldersA", "bouldersB")[int(rng.integers(2))], *at, rng.uniform(0, TAU), LAND, rng.uniform(0.5, 1.1), margin=0.1, check="street")
    for road in (road for road in town.roads if road["canyon"]):
        line = np.array(road["samples"])
        last = -99
        for k in range(8, len(line) - 8):
            a, b = line[k] - line[k - 8], line[k + 8] - line[k]
            turn = np.arctan2(a[0] * b[1] - a[1] * b[0], a @ b)
            if abs(turn) < 0.36 or k - last < 6:
                continue
            ahead = (line[k + 1] - line[k - 1]) / np.linalg.norm(line[k + 1] - line[k - 1])
            out = np.array([ahead[1], -ahead[0]]) * np.sign(turn)
            if town.put("chevron", *(line[k] + out * (road["width"] / 2 + 1.75)), facing(-out), PAVEMENT, margin=0, check="street"):
                last = k


# Metres the ground may rise inside a building above the ground at its door. Those with an open floor bear less.
RISE = {"garageRow": 0.28, "tyreShop": 0.28, "scrapyard": 0.12}


def put_building(town, kind, point, way, margin):
    """Builds only where the ground suits it, and keeps the way to its door free."""
    x0, x1, z0, z1 = town.bounds[kind]
    (x, z), turn = point + way * (z1 + FRONT), facing(-way)
    if town.name != "industry":
        return town.put(kind, x, z, turn, margin=margin)
    ground = town.height(town.grid(town.corners(np.array((x0, x1, z0, z1)), x, z, turn, 0)))
    door = town.corners(np.array((x0, x1, z1 - 0.4, z1)), x, z, turn, 0)
    level = town.height(town.corners(np.array((0, 0, z1, z1)), x, z, turn, 0))[0]
    if ground.max() - level > RISE.get(kind, 1.2) or ground.min() - level < -3 or np.abs(town.height(door) - level).max() > 0.45:
        return False
    if not town.put(kind, x, z, turn, margin=margin):
        return False
    town.reserve(town.corners(np.array((x0, x1, z1 + 0.4, z1 + 3)), x, z, turn, 0))
    return True


def place_large(town, spots, backs):
    built = {}
    for kind, *wanted in LARGE:
        near = sorted(((np.hypot(*(point - wanted)), k, point, way) for k, (_, point, way) in enumerate(spots(backs, 2.5))), key=lambda c: c[:2])
        built[kind] = built.get(kind, 0) + any(put_building(town, kind, point, way, 0.5) for _, _, point, way in near[:30])
    return built


def place_railway(town, kerbs):
    """Wagons where the rails leave the road, with their own piece of track."""
    line = town.railway
    behind = np.flatnonzero(town.inside(town.on_pavement, line))[-1] + 1
    ahead = line[-1] - line[behind]
    ahead /= np.linalg.norm(ahead)
    along = 0.1
    for kind, length in (("openWagon", LENGTH), ("boxWagon", LENGTH), ("boxWagon", LENGTH), ("bufferStop", 5.0)):
        # The sleepers lie in the ground, so that the rails meet those in the pavement.
        if not town.put(kind, *(line[behind] + ahead * (along + length / 2)), facing(ahead), LAND - 0.15, margin=0):
            sys.exit(f"No room for {kind}")
        along += length + 0.03
    for wanted in CROSSINGS:
        point, way = min((at(value) for length, at in kerbs for value in np.arange(0, length, 1.0)), key=lambda spot: np.hypot(*(spot[0] - wanted)))
        town.put("crossingSign", *(point + way * 0.8), facing(-way), PAVEMENT, check="street", bounds=(-0.2, 0.2, -0.2, 0.2))


def beside(town, lot, spots, backs, step, start=0.0):
    """Points behind the pavement around a lot, and the way out of it."""
    x, z, width, depth = town.lots[lot][:4]
    for k, point, way in spots(backs, step, start):
        if abs(point[0] - x) < width / 2 + 5 and abs(point[1] - z) < depth / 2 + 5:
            yield k, point, way


def place_yards(town, spots, backs):
    """The middle of both yards stays free for drifting. Everything stands at their edges."""
    choices = sorted(((np.hypot(*(point - CRANE)), k, point, way) for k, (_, point, way) in enumerate(spots(backs, 1.6))), key=lambda c: c[:2])
    if not any(town.put("crane", *point, facing(-way), bounds=(-5.1, 5.1, -13, -0.7)) for _, _, point, way in choices[:20]):
        sys.exit("No room for the crane")
    for lot in ("containerYard", "yard"):
        for _, point, way in beside(town, lot, spots, backs, 34, 12):
            town.put("floodlight", *(point + way * 1.0), facing(-way), LAND, bounds=(-0.55, 0.55, -0.55, 0.55))
    kinds = ("containerStackB", "containerStackA", "containerStackC", "containerStackA", "containerStackC", "containerStackB", "containerStackA")
    for row in (0, 1):
        for k, point, way in beside(town, "containerYard", spots, backs, 6.35, 2):
            if row == 0 or k % 3:
                spot = point + way * (2.1 + row * 2.95)
                if town.steep(*spot, 2) < 0.12:
                    if town.put(kinds[(k + row * 3) % len(kinds)], *spot, facing(-way) + np.pi / 2, LAND, margin=0.02) and row == 0:
                        town.reserve(town.corners(np.array((-3.1, 3.1, 0, 0.7)), *point, facing(way), 0))
    for k, point, way in beside(town, "yard", spots, backs, 4.4, 1):
        if way[0] > 0.5 or way[1] > 0.5:
            if town.put(("truckA", "truckB")[k % 3 // 2], *(point + way * 7.6), facing(-way), LAND, margin=0.3):
                town.reserve(town.corners(np.array((-2.2, 2.2, 0, 0.7)), *point, facing(way), 0))


def fill_yards(town, rng, spots, backs):
    """Parked lorries, things that wait to be loaded, and wire fences between the buildings."""
    for k, point, way in spots(backs, 23, 9):
        along = facing(-way) + np.pi / 2 * rng.choice((1, -1))
        spot = point + way * rng.uniform(3.4, 4.4)
        if town.steep(*spot, 5) < 0.07:
            town.put(("truckA", "truckB")[k % 2], *spot, along, LAND, margin=0.6)
    things = ("pallets", "tyrePile", "drums", "crates", "tyrePile", "forklift", "pallets", "drums")
    for k, (_, point, way) in enumerate(spots(backs, 8.5, 3)):
        kind, spot = things[k % len(things)], point + way * rng.uniform(2.2, 9)
        if rng.random() < 0.6 and town.steep(*spot, 2) < 0.15:
            town.put(kind, *spot, facing(-way) + rng.uniform(-0.5, 0.5), LAND, margin=0.3)
    for k, point, way in spots(backs, 2.98):
        # Every now and then a gate is missing.
        if k % 9 < 7:
            town.put("wireFence", *(point + way * 0.6), facing(-way), LAND, margin=0, check="land", bounds=(-1.45, 1.45, -0.1, 0.1))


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
        put("teaMonument", x, z)
        for k in range(8):
            # Benches look at the fountain, with flowers between them.
            a = k / 8 * TAU + TAU / 16
            b = a + TAU / 16
            put("bench", x + np.sin(a) * 9.6, z + np.cos(a) * 9.6, a + np.pi, LAND)
            put("planter", x + np.sin(b) * 9.6, z + np.cos(b) * 9.6, b, LAND)
            if k % 2:
                put("smallLamp", x + np.sin(b) * 12.2, z + np.cos(b) * 12.2, b, LAND)
            else:
                put("treeA", x + np.sin(b) * 16.5, z + np.cos(b) * 16.5, a, LAND, bounds=(-1.5, 1.5, -1.5, 1.5))
            put("hedge", x + np.sin(a) * 18.5, z + np.cos(a) * 18.5, a, LAND)
        for a, thing in ((0.55, "simitCart"), (2.6, "kiosk"), (4.1, "teaSet"), (4.5, "teaSet"), (4.9, "teaSet")):
            put(thing, x + np.sin(a) * 13.6, z + np.cos(a) * 13.6, a + np.pi, LAND)

    for place, wanted in [(place, at) for place, found in PLACES[name].items() for at in (found if isinstance(found, list) else [found])]:
        choices = sorted(((np.hypot(*(point - wanted)), k, point, way) for k, (_, point, way) in enumerate(spots(backs, 1.6))), key=lambda c: c[:2])
        own = at_street(town, place) if place in OLD_TOWN and place not in ("mosque", "homeFlat", "streetFountain") else None
        if place == "oilShop":
            # Its back reaches to the border of the centre.
            x0, x1, z0, z1 = town.bounds[place]
            own = (x0, x1, z0 + 3, z1)
        if place == "fuelStation":
            # Its canopy reaches over the pavement.
            own = (*town.bounds[place][:3], CANOPY)
        depth = front_of(place) + GAP if place in OLD_TOWN and own else CANOPY + 0.4 if place == "fuelStation" else town.bounds[place][3] + 0.6
        for _, _, point, way in choices[:60]:
            if put(place, *(point + way * depth), facing(-way), margin=0 if own else 0.1 if place in HILL_WEST else 0.5, bounds=own):
                if own and name == "oldTown":
                    keep_door_free(town, place, *(point + way * depth), facing(-way))
                elif place == "lookout":
                    # No tree grows in the view over the town.
                    half, deep = LOOKOUT
                    ahead, side = way, np.array([-way[1], way[0]])
                    spot = point + way * depth
                    near, far = spot + ahead * (deep + 0.6), spot + ahead * VIEW[0]
                    town.reserve(np.array([near - side * half, near + side * half, far + side * VIEW[1], far - side * VIEW[1]]))
                    town.lookout = (spot, side)
                elif place == "viewTerrace":
                    # The town stays in sight here as well.
                    half, side = town.bounds[place][1], np.array([-way[1], way[0]])
                    near, far = point + way * (depth - town.bounds[place][2] + 0.6), point + way * SMALL_VIEW[0]
                    town.reserve(np.array([near - side * half, near + side * half, far + side * SMALL_VIEW[1], far - side * SMALL_VIEW[1]]))
                elif place == "fuelStation":
                    # No lamp stands before the pumps.
                    town.reserve(town.corners(np.array((*own[:2], CANOPY + 0.6, CANOPY + 5)), *(point + way * depth), facing(-way), 0))
                elif name == "industry":
                    x0, x1, _, z1 = town.bounds[place]
                    town.reserve(town.corners(np.array((x0, x1, z1 + 0.6, z1 + 2)), *(point + way * depth), facing(-way), 0))
                break
        else:
            sys.exit(f"No room for {place}")

    if name == "centre":
        place_signals(town)
    if name == "oldTown":
        place_washing(town)

    for _, point, way in spots(kerbs, plan["lamps"]):
        # In the canyon they stand behind the guard rail.
        put("lamp", *(point + way * (1.6 if name == "hill" else 0.75)), facing(-way), PAVEMENT, check="street", bounds=(-0.25, 0.25, -0.25, 0.25))

    if name == "hill":
        tries = [(MAST[0] + np.sin(a) * r, MAST[1] + np.cos(a) * r) for r in range(0, 40, 2) for a in np.arange(8) / 8 * TAU]
        if not any(town.steep(*at) < 0.14 and put("radioMast", *at, facing(np.array([0, 1])), LAND, margin=1) for at in tries):
            sys.exit("No room for the radio mast")
        place_canyon(town, rng, spots, kerbs)
        place_signs(town)
        show = MAP["carsOnShow"]
        if BRIDAL in show["vehicles"]:
            x, y, z, turn = map(float, show["at"][show["vehicles"].index(BRIDAL)].split())
            put("weddingRibbon", x, z, np.radians(turn), y, check=None)

    if name == "industry":
        large = place_large(town, spots, backs)
        place_railway(town, kerbs)
        place_yards(town, spots, backs)
        for kind, x, z in LANDMARKS:
            tries = [(x + np.sin(a) * r, z + np.cos(a) * r) for r in range(0, 80, 2) for a in np.arange(8) / 8 * TAU]
            if not any(town.steep(*at) < 0.12 and put(kind, *at, facing(np.array([-1, 0])), LAND, margin=1.5) for at in tries):
                sys.exit(f"No room for {kind}")

    # Buildings line the streets, turned towards them.
    built, count = large if name == "industry" else {}, 0
    for length, at in backs if plan["houses"] else ():
        steps = np.arange(0, length, 2.5)
        own = town.mine(np.array([at(value)[0] for value in steps]))[0]
        along, turn_ = 0.0, int(rng.integers(0, 6)) if name != "industry" else count
        while along < length - 6:
            if not own[min(int(along / 2.5), len(own) - 1)]:
                along += 2.5
                continue
            kinds = plan["houses"]
            for k in range(len(kinds)):
                kind = kinds[(turn_ + k) % len(kinds)]
                if built.get(kind, 0) >= MOST.get(kind, np.inf):
                    continue
                x0, x1 = town.bounds[kind][:2]
                middle, out = at(along + (x1 - x0) / 2)
                if name == "oldTown":
                    spot = middle + out * (front_of(kind) + GAP)
                    placed = put(kind, *spot, facing(-out), margin=0, bounds=at_street(town, kind))
                    if placed:
                        keep_door_free(town, kind, *spot, facing(-out))
                else:
                    placed = put_building(town, kind, middle, out, 0.35)
                if placed:
                    built[kind] = built.get(kind, 0) + 1
                    count += 1
                    along += x1 - x0 + plan["gap"] + rng.uniform(0, 1.5)
                    turn_ += k + 1
                    break
            else:
                along += 2.5

    if name == "industry":
        fill_yards(town, rng, spots, backs)

    # On the pavements.
    for _, point, way in spots(kerbs, plan["along"], 6) if plan["along"] else ():
        pick = rng.random()
        if name == "oldTown":
            # No trees here, the roofs lean over the pavement.
            thing, away = ("pots", 2.85) if pick < 0.4 else ("doorChairs", 2.7) if pick < 0.62 else ("bin", 0.9) if pick < 0.68 else ("powerBox", 2.75) if pick < 0.72 else (None, 0)
            if thing:
                put(thing, *(point + way * away), facing(-way), PAVEMENT, check="street", margin=0.05)
        elif name == "industry":
            thing, away = ("bin", 0.9) if pick < 0.35 else ("powerBox", 2.75) if pick < 0.7 else ("drums", 2.0) if pick < 0.85 else (None, 0)
            if thing:
                put(thing, *(point + way * away), facing(-way), PAVEMENT, check="street", margin=0.05)
        elif pick < 0.5:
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

    if name == "oldTown":
        # Garden walls close the gaps between the houses.
        kinds = ("gardenWall", "gardenWallCat", "gardenWall", "gardenWallTabby", "gardenWall")
        for k, point, way in spots(backs, 2.95):
            if rng.random() < 0.85:
                put(kinds[int(rng.integers(5))], *(point + way * 0.85), facing(-way), LAND, margin=0.01)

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
            if town.steep(x, z) > 0.45:
                continue
            put(kind, x, z, rng.uniform(0, TAU), LAND, rng.uniform(0.85, 1.2), margin=0.3 + max(0, near - 25) * 0.05, bounds=(-half, half, -half, half))
    points = rng.uniform(low, high, (int(area * plan["density"] * 0.7), 2))
    for chunk in np.array_split(points, max(1, len(points) // 500)):
        for (x, z), here, near in zip(chunk, *town.mine(chunk)):
            if here and 4 < near < 30 and town.steep(x, z) < 0.45:
                small = ("bouldersA", "bushA", "bouldersB", "bushB") if name == "hill" else ("bushA", "bushB", "bouldersB", "bushA") if name == "industry" else ("bushA", "bushB", "bushA", "flowers")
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
        materials = paint_materials(MAP["colors"])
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
