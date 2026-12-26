"""What Efe owns in the sixth chapter, his flat on the pavement and the open door of his
father. build_set.py calls them.

Every thing stands on its own origin the way it stands in a room. The game turns it for
the roof of the car, and bends the mattress over it."""
import numpy as np
from hospital import anchor, flat, rod
from office import potted_plant
from shapes import *


def colored(item, materials, pick):
    """Gives every face one of the materials. `pick` gets the middles of the faces."""
    item.data.materials.clear()
    for material in materials:
        item.data.materials.append(material)
    middles = to_game(np.array([polygon.center[:] for polygon in item.data.polygons]))
    for polygon, index in zip(item.data.polygons, pick(middles)):
        polygon.material_index = int(index)
    return item


def put(item, at, turn=0.0):
    """Stands an object somewhere without changing its own coordinates."""
    item.location = (at[0], -at[2], at[1])
    item.rotation_euler = (0, 0, turn)
    return item


MATTRESS = (1.1, 0.16, 1.55)


def mattress(m, name="mattress"):
    w, h, l = MATTRESS
    # Around the cross-section, rounded at its corners.
    xs = np.linspace(-w / 2 + 0.035, w / 2 - 0.035, 23)
    side = [(0.012, 0.035), (0.0, 0.055), (-0.004, h / 2), (0.0, h - 0.055), (0.012, h - 0.035)]
    section = [(x, 0.0) for x in xs] + [(w / 2 - d, y) for d, y in side] + [(x, h) for x in xs[::-1]] + [(-w / 2 + d, y) for d, y in side[::-1]]
    section = np.array(section)
    rows = []
    zs = np.concatenate([[-l / 2 + 0.004, -l / 2 + 0.03], np.linspace(-l / 2 + 0.07, l / 2 - 0.07, 33), [l / 2 - 0.03, l / 2 - 0.004]])
    for k, z in enumerate(zs):
        end = min(k, len(zs) - 1 - k)
        tall, wide = (0.6, 0.985) if end == 0 else (0.9, 0.996) if end == 1 else (1, 1)
        y = h / 2 + (section[:, 1] - h / 2) * tall
        # Pressed in where the buttons are.
        dip = np.zeros(len(section))
        for bx in (-0.33, 0.0, 0.33):
            for bz in (-0.52, -0.175, 0.175, 0.52):
                dip += 0.02 * np.exp(-(((section[:, 0] - bx) / 0.06) ** 2 + ((z - bz) / 0.06) ** 2))
        y = y - dip * np.sign(y - h / 2) * (np.abs(y - h / 2) > h * 0.3)
        rows.append(np.stack([section[:, 0] * wide, y, np.full(len(section), z)], 1))
    body = tube(rows)
    colored(body, [m["linen"], m["stripeBlue"]], lambda p: (np.abs(p[:, 0]) < w / 2 - 0.03) & (np.floor((p[:, 0] + w / 2 - 0.035) / (w - 0.07) * 22 + 0.01).astype(int) % 4 == 1))
    parts = [shade(body, 50)]
    # Piping along all four edges of both faces.
    corner = lambda x, z, r=0.05: [(x * (w / 2 - 0.012) - np.sign(x) * r * (1 - np.cos(a)), z * (l / 2 - 0.018) - np.sign(z) * r * (1 - np.sin(a))) for a in np.linspace(0, np.pi / 2, 4)]
    loop = corner(1, -1)[:0]
    straight = np.linspace(-1, 1, 25)[1:-1]
    right = [(w / 2 - 0.012, z * (l / 2 - 0.07)) for z in straight]
    left = [(-x, -z) for x, z in right]
    top = corner(1, 1)
    loop = right + top + [(-x, z) for x, z in top[::-1]] + left + [(-x, -z) for x, z in top] + [(x, -z) for x, z in top[::-1]]
    for y in (0.027, h - 0.027):
        path = [(x, y, z) for x, z in loop + loop[:2]]
        parts.append(shade(along(path, [0.0085] * len(path), m["stripeBlue"], 6), 60))
    for bx in (-0.33, 0.0, 0.33):
        for bz in (-0.52, -0.175, 0.175, 0.52):
            parts.append(shade(ball([bx, h - 0.0165, bz], [0.014, 0.006, 0.014], m["stripeBlue"], 10, 6), 180))
    return join(parts, name)


def table(m, name="table"):
    """A small kitchen table."""
    parts = [box([0, 0.645, 0], [0.6, 0.03, 0.86], m["wood"], 0.008)]
    for s in (1, -1):
        parts.append(box([s * 0.243, 0.59, 0], [0.022, 0.08, 0.7], m["woodDark"], 0.004))
        parts.append(box([0, 0.59, s * 0.373], [0.44, 0.08, 0.022], m["woodDark"], 0.004))
        for t in (1, -1):
            leg = loft([[0, 0.015, 0.015], [0.06, 0.017, 0.017], [0.45, 0.025, 0.025], [0.63, 0.026, 0.026]], m["woodDark"], 12, 3)
            parts.append(move(leg, lambda p, s=s, t=t: p + [s * 0.248, 0, t * 0.378]))
    # A small drawer that never closes.
    parts += [box([0, 0.59, 0.392], [0.26, 0.062, 0.03], m["wood"], 0.004), ball([0, 0.59, 0.415], 0.012, m["brass"], 10, 6)]
    return flat(parts, name, 35)


def chair(m, name="chair"):
    parts = [box([0, 0.435, 0], [0.37, 0.026, 0.36], m["woodDark"], 0.008), box([0, 0.452, 0.0], [0.315, 0.018, 0.305], m["rope"], 0.007)]
    # The seat is woven.
    for k in range(9):
        parts.append(box([-0.136 + k * 0.034, 0.462, 0], [0.015, 0.0045, 0.29], m["wood"], 0.001))
    for s in (1, -1):
        parts.append(rod([s * 0.165, 0, 0.155], [s * 0.155, 0.43, 0.145], 0.015, m["woodDark"], 10))
        parts.append(along([[s * 0.165, 0, -0.175], [s * 0.158, 0.43, -0.155], [s * 0.155, 0.68, -0.175], [s * 0.15, 0.9, -0.215]], [0.015, 0.0165, 0.015, 0.012], m["woodDark"], 10))
        parts.append(rod([s * 0.163, 0.2, 0.15], [s * 0.163, 0.2, -0.166], 0.009, m["wood"]))
    parts += [rod([-0.162, 0.26, 0.15], [0.162, 0.26, 0.15], 0.009, m["wood"]), rod([-0.162, 0.26, -0.163], [0.162, 0.26, -0.163], 0.009, m["wood"])]
    for y, z in ((0.6, -0.167), (0.72, -0.182), (0.84, -0.2035)):
        parts.append(along([[x, y + 0.012 * np.cos(x / 0.152 * np.pi / 2), z - 0.012 * np.cos(x / 0.152 * np.pi / 2)] for x in np.linspace(-0.152, 0.152, 9)], [0.024] * 9, m["wood"], 8, 0.3))
    return flat(parts, name, 40)


def lamp(m, name="lamp", lit=False):
    parts = [
        loft([[0, 0.125, 0.125], [0.012, 0.13, 0.13], [0.022, 0.125, 0.125], [0.035, 0.04, 0.04], [0.06, 0.016, 0.016]], m["brass"], 28),
        loft([[0.05, 0.0105, 0.0105], [0.6, 0.0105, 0.0105], [0.61, 0.018, 0.018], [0.64, 0.018, 0.018], [0.65, 0.0105, 0.0105], [1.12, 0.0105, 0.0105], [1.125, 0.02, 0.02], [1.165, 0.02, 0.02]], m["brass"], 14),
        ball([0, 1.2, 0], [0.027, 0.036, 0.027], m["bulb" if lit else "linen"], 14, 9),
    ]
    a = circle(36)
    wave = 1 + 0.012 * np.cos(a * 18)
    ring = lambda y, r: np.stack([np.cos(a) * r * wave, np.full(36, y), np.sin(a) * r * wave], 1)
    parts.append(tube([ring(1.085, 0.172), ring(1.085, 0.176), ring(1.325, 0.112), ring(1.325, 0.108), ring(1.085, 0.172)], m["lampLit" if lit else "sheet"], bottom=False, top=False))
    for y, r in ((1.088, 0.177), (1.322, 0.1145)):
        path = np.stack([np.cos(np.append(a, a[:2])) * r, np.full(38, y), np.sin(np.append(a, a[:2])) * r], 1)
        parts.append(along(path, [0.0055] * 38, m["kilimA"], 6))
    # What holds the shade, and the chain that switches it on.
    parts += [rod([-0.108, 1.3, 0], [0.108, 1.3, 0], 0.003, m["brass"], 6), rod([0, 1.3, -0.108], [0, 1.3, 0.108], 0.003, m["brass"], 6), rod([0, 1.235, 0], [0, 1.3, 0], 0.003, m["brass"], 6)]
    parts += [rod([0.05, 1.0, 0], [0.05, 1.14, 0], 0.0018, m["brass"], 5), rod([0.015, 1.14, 0], [0.05, 1.14, 0], 0.0025, m["brass"], 5), ball([0.05, 0.995, 0], 0.009, m["brass"], 10, 6)]
    return flat(parts, name, 40)


def kilim(p, w, l):
    """The pattern of the rug: stepped diamonds in a border. Returns 0 red, 1 blue, 2 cream."""
    x, z = np.abs(p[:, 0]), p[:, 2]
    out = np.zeros(len(p))
    inner = (w / 2 - x > 0.13) & (l / 2 - np.abs(z) > 0.13)
    around = np.minimum(w / 2 - x, l / 2 - np.abs(z))
    out[around > 0.05] = 1
    out[(around > 0.05) & (np.floor((p[:, 0] + z) / 0.05 + 0.01).astype(int) % 3 == 0)] = 2
    out[inner] = 0
    step = l / 3.4
    diamond = x * 1.15 + np.abs((z + step / 2) % step - step / 2)
    out[inner & (diamond < 0.24)] = 2
    out[inner & (diamond < 0.19)] = 1
    out[inner & (diamond < 0.09)] = 0
    return out


def rug(m, name="rugFlat"):
    w, l, t, cell = 1.3, 1.9, 0.012, 0.025
    nx, nz = int(round(w / cell)), int(round(l / cell))
    xs, zs = np.linspace(-w / 2, w / 2, nx + 1), np.linspace(-l / 2, l / 2, nz + 1)
    points = [(x, t, z) for z in zs for x in xs]
    faces = [(i * (nx + 1) + j, (i + 1) * (nx + 1) + j, (i + 1) * (nx + 1) + j + 1, i * (nx + 1) + j + 1) for i in range(nz) for j in range(nx)]
    top = make(points, faces)
    colored(top, [m["kilimA"], m["kilimB"], m["kilimC"]], lambda p: kilim(p, w, l))
    edge = make([(sx * w / 2, y, sz * l / 2) for y in (0, t) for sx, sz in ((1, 1), (1, -1), (-1, -1), (-1, 1))], [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)], m["kilimA"])
    parts = [top, edge]
    rng = np.random.default_rng(6)
    for s in (1, -1):
        for x in np.linspace(-w / 2 + 0.015, w / 2 - 0.015, 44):
            tip = [x + rng.uniform(-0.012, 0.012), 0.0035, s * (l / 2 + rng.uniform(0.045, 0.06))]
            parts.append(along([[x, t * 0.6, s * (l / 2 - 0.002)], [x, 0.005, s * (l / 2 + 0.02)], tip], [0.0036, 0.0036, 0.0022], m["kilimC"], 5, 0.7))
    return flat(parts, name, 30)


ROLL = 0.085  # Half the thickness of the rolled rug.


def rolled_rug(m, name="rug"):
    """The same rug as a roll that lies along z on the ground."""
    l, t = 1.3, 0.011
    a = np.linspace(0, np.pi * 2 * 4.6, 92)
    r = np.interp(a, [0, a[-1]], [0.02, ROLL - t])
    # The loose end lies against the roll.
    inner = np.stack([np.cos(a - a[-1] - 0.4) * r, np.sin(a - a[-1] - 0.4) * r], 1)
    outer = inner * ((r + t) / r)[:, None]
    section = np.concatenate([inner, outer[::-1]]) + [0, ROLL]
    n, k = len(a), len(section)
    zs = np.linspace(-l / 2, l / 2, 27)
    points = np.concatenate([np.column_stack([section, np.full(k, z)]) for z in zs])
    faces = [(i * k + j, i * k + (j + 1) % k, (i + 1) * k + (j + 1) % k, (i + 1) * k + j) for i in range(len(zs) - 1) for j in range(k)]
    # The two ends show the spiral.
    for i, flip in ((0, False), (len(zs) - 1, True)):
        for j in range(n - 1):
            quad = (i * k + j, i * k + j + 1, i * k + k - 2 - j, i * k + k - 1 - j)
            faces.append(quad[::-1] if flip else quad)
    body = make(points, faces)
    def pick(p):
        band = l / 2 - np.abs(p[:, 2])
        out = np.where(np.floor((p[:, 2] + l / 2) / 0.05).astype(int) % 6 == 3, 1, 0)
        out = np.where(np.floor((p[:, 2] + l / 2) / 0.05).astype(int) % 6 == 0, 2, out)
        return np.where(band < 0.001, 2, out)
    parts = [shade(colored(body, [m["kilimA"], m["kilimB"], m["kilimC"]], pick), 45)]
    b = np.append(circle(28), circle(28)[:2])
    for z in (-0.36, 0.36):
        path = np.stack([np.cos(b) * (ROLL + 0.003), np.sin(b) * (ROLL + 0.003) + ROLL, np.full(30, z)], 1)
        parts.append(shade(along(path, [0.006] * 30, m["rope"], 6), 60))
    return join(parts, name)


SEAT = 0.43


def cushion(center, size, material, soft=0.05):
    """A block with round edges and a full middle."""
    x, y, z = np.array(size) / 2
    rings = [[-y, x - soft, z - soft], [-y + soft * 0.35, x - soft * 0.3, z - soft * 0.3], [-y + soft, x, z], [y - soft, x, z], [y - soft * 0.35, x - soft * 0.3, z - soft * 0.3], [y, x - soft, z - soft], [y + soft * 0.28, x * 0.5, z * 0.5]]
    item = loft(rings, material, 36, 7)
    return shade(move(item, lambda p: p + center), 60)


def sofa(m, name="sofa"):
    """Three seats, mustard, older than the landlord admits."""
    w, d = 2.0, 0.86
    parts = [box([0, 0.2, 0], [w - 0.16, 0.18, d - 0.06], m["sofaDark"], 0.02)]
    for k in (-1, 0, 1):
        parts.append(cushion([k * 0.545, SEAT - 0.075, 0.06], [0.535, 0.15, 0.68], m["sofa"]))
        back = cushion([0, 0.235, 0], [0.535, 0.44, 0.17], m["sofa"])
        lean = 0.2
        parts.append(move(back, lambda p, k=k: np.stack([p[:, 0] + k * 0.545, SEAT - 0.012 + p[:, 1] * np.cos(lean) - p[:, 2] * np.sin(lean) * 0, -0.21 - p[:, 1] * np.sin(lean) + p[:, 2]], 1)))
    lean = 0.2
    frame = box([0, 0.36, 0], [w - 0.18, 0.72, 0.09], m["sofaDark"], 0.03)
    parts.append(move(frame, lambda p: np.stack([p[:, 0], 0.13 + p[:, 1], -0.29 - p[:, 1] * np.sin(lean) * 0.72 + p[:, 2]], 1)))
    for s in (1, -1):
        x = s * (w / 2 - 0.085)
        parts.append(box([x, 0.33, 0.0], [0.165, 0.44, d], m["sofa"], 0.03))
        roll = loft([[-d / 2 - 0.005, 0.088, 0.07], [-d / 2 + 0.02, 0.1, 0.082], [d / 2 - 0.01, 0.1, 0.082], [d / 2 + 0.015, 0.088, 0.07]], m["sofa"], 24)
        parts.append(shade(move(roll, lambda p, x=x: np.stack([p[:, 0] + x, p[:, 2] + 0.575, p[:, 1]], 1)), 50))
        parts.append(move(loft([[0, 0.05, 0.04], [0.006, 0.05, 0.04]], m["woodDark"], 18), lambda p, x=x: np.stack([p[:, 0] + x, p[:, 2] + 0.575, p[:, 1] + d / 2 + 0.013], 1)))
        for z in (-0.32, 0.34):
            foot = loft([[0, 0.02, 0.02], [0.11, 0.032, 0.032], [0.13, 0.032, 0.032]], m["woodDark"], 12)
            parts.append(move(foot, lambda p, s=s, z=z: p + [s * 0.84, 0, z]))
    return join([part if part.data.polygons[0].use_smooth else shade(part, 35) for part in parts], name)


def tea_glass_parts(m):
    shape = [[0.004, 0.0165], [0.012, 0.0205], [0.03, 0.0185], [0.048, 0.0155], [0.068, 0.0195], [0.076, 0.0215]]
    parts = [
        loft([[0, 0.022, 0.022], [0.003, 0.034, 0.034], [0.0085, 0.043, 0.043], [0.0095, 0.042, 0.042], [0.0045, 0.022, 0.022]], m["china"], 24),
        move(loft([[y, r, r] for y, r in shape[:-1]], m["tea"], 20), lambda p: p + [0, 0.004, 0]),
        move(loft([[0.0685, 0.0201, 0.0201], [0.0765, 0.0221, 0.0221], [0.0765, 0.021, 0.021], [0.0725, 0.0195, 0.0195]], m["glassPane"], 20), lambda p: p + [0, 0.004, 0]),
    ]
    parts.append(along([[0.03, 0.0125, 0.012], [0.0, 0.0145, 0.03], [-0.032, 0.0125, 0.02]], [0.0032, 0.0016, 0.0016], m["steel"], 6))
    return parts


def tea_glass(m, name="teaGlass"):
    return flat(tea_glass_parts(m), name, 40)


def tea_tray(m):
    """A round tray with three teas. A flat hand carries it at the origin."""
    a = circle(40)
    ring = lambda y, r: np.stack([np.cos(a) * r, np.full(40, y), np.sin(a) * r], 1)
    # Its rim folds back inwards, so the rings do not simply go up.
    parts = [tube([ring(y, r) for y, r in ((0, 0.13), (0.002, 0.15), (0.02, 0.172), (0.023, 0.178), (0.0245, 0.176), (0.021, 0.169), (0.0045, 0.147))], m["steel"])]
    for k in range(3):
        a = k * np.pi * 2 / 3 + 0.4
        for part in tea_glass_parts(m):
            parts.append(move(part, lambda p: p + [np.cos(a) * 0.082, 0.005, np.sin(a) * 0.082]))
    return flat(parts, "teaTray", 40)


def home_load(m):
    """Everything that travels on the roof."""
    mattress(m), table(m), chair(m), rolled_rug(m), lamp(m)
    flat(potted_plant(m, np.array([0, 0.118, 0])), "plant", 30)


def living_room(m):
    """The flat as it stands on the pavement. The house is behind it, the street in front."""
    put(rug(m), [0, 0, 0.62], np.pi / 2)
    put(sofa(m), [0, 0, -0.45])
    # The mattress stands on its long side behind the sofa, like a wall.
    wall = mattress(m)
    w, h, l = MATTRESS
    lean = 0.1
    move(wall, lambda p: np.stack([p[:, 2], (p[:, 0] + w / 2) * np.cos(lean) + p[:, 1] * np.sin(lean), -(p[:, 0] + w / 2) * np.sin(lean) + p[:, 1] * np.cos(lean)], 1))
    put(wall, [0.05, 0, -1.02 - h])
    put(lamp(m, "lamp", True), [-1.3, 0, -0.5])
    put(table(m), [1.5, 0, -0.35], 0.04)
    put(tea_glass(m), [1.44, 0.66, -0.12])
    put(chair(m), [1.12, 0, 1.12], np.pi * 1.22)
    put(flat(potted_plant(m, np.array([0, 0.118, 0])), "plant", 30), [1.55, 0.66, -0.52])
    for name, at in (("landlord", [-0.545, SEAT, 0]), ("guest", [0.545, SEAT, 0]), ("lampLight", [-1.3, 1.2, -0.5])):
        anchor(name, at)


def rope_coil(m):
    """Wound up in the hand. The origin is where the hand holds it."""
    rng = np.random.default_rng(3)
    turns = 7
    a = np.linspace(0, np.pi * 2 * turns, turns * 26)
    radius = 0.115 + 0.012 * np.sin(a / 7.3 + 1)
    path = np.stack([np.sin(a) * radius * 0.8, np.cos(a) * radius - 0.115, np.interp(a, [0, a[-1]], [-0.03, 0.03]) + 0.006 * np.sin(a * 0.5)], 1)
    parts = [shade(along(path, [0.0065] * len(path), m["rope"], 7), 60)]
    # Tied together in the middle, with a loose end.
    b = np.linspace(0, np.pi * 2 * 3, 60)
    knot = np.stack([np.cos(b) * 0.02, np.interp(b, [0, b[-1]], [-0.012, 0.012]) + 0.004, np.sin(b) * 0.046], 1)
    parts.append(shade(along(knot, [0.0065] * 60, m["rope"], 7), 60))
    end = path[-1] + np.array([[0, 0, 0], [0.03, -0.03, 0.012], [0.035, -0.13, 0.016], [0.028, -0.26, 0.012], [0.04, -0.34, 0.01]])
    t = np.linspace(0, 4, 18)
    parts.append(shade(along(np.stack([np.interp(t, range(5), end[:, k]) for k in range(3)], 1), [0.0065] * 18, m["rope"], 7), 60))
    return join(parts, "ropeCoil")


def father_home(m):
    """The open door and the open window of the father's house, a stoneHouseA of the old
    town. They lie on the closed ones, so everything keeps clear of what is under it."""
    front, x = 3.8, -1.7
    parts = [box([x, 1.36, front + 0.218], [1.12, 2.34, 0.016], m["hallLit"], 0)]
    for s in (1, -1):
        parts.append(box([x + s * 0.6, 1.375, front + 0.17], [0.085, 2.41, 0.2], m["wood"], 0.008))
    parts.append(box([x, 2.565, front + 0.17], [1.285, 0.085, 0.2], m["wood"], 0.008))
    parts.append(box([x, 0.215, front + 0.232], [1.1, 0.05, 0.04], m["woodDark"], 0.004))
    # What can be seen of the hall: a rail with a coat and a cap, and a mirror.
    z = front + 0.232
    parts += [box([x - 0.27, 1.92, z], [0.42, 0.05, 0.016], m["woodDark"], 0.003), box([x + 0.27, 1.75, z], [0.34, 0.5, 0.014], m["woodDark"], 0.004), box([x + 0.27, 1.75, z + 0.009], [0.28, 0.44, 0.006], m["glassPane"], 0)]
    coat = loft([[0.98, 0.17, 0.014], [1.3, 0.15, 0.016], [1.62, 0.145, 0.018], [1.76, 0.15, 0.018], [1.83, 0.11, 0.016], [1.89, 0.035, 0.012]], m["cork"], 18, 3)
    parts.append(shade(move(coat, lambda p: p + [x - 0.31, 0, z + 0.018]), 40))
    for s in (1, -1):
        parts.append(shade(along([[x - 0.31 + s * 0.125, 1.77, z + 0.03], [x - 0.31 + s * 0.155, 1.5, z + 0.036], [x - 0.31 + s * 0.15, 1.2, z + 0.034]], [0.034, 0.036, 0.032], m["cork"], 10, 0.5), 50))
    parts.append(ball([x - 0.13, 1.93, z + 0.02], [0.075, 0.035, 0.022], m["blanket"], 14, 8))
    # The door itself is swung out to the wall side.
    hinge, open_ = x - 0.545, np.radians(112)
    leaf = [box([0.54, 1.36, 0], [1.06, 2.3, 0.05], m["fatherDoor"], 0.006)]
    for px in (0.28, 0.8):
        for y, high in ((0.86, 0.9), (1.86, 0.72)):
            leaf += [box([px, y, s * 0.028], [0.36, high, 0.018], m["woodDark"], 0.004) for s in (1, -1)]
    leaf += [ball([0.98, 1.38, s * 0.055], 0.032, m["brass"], 12, 8) for s in (1, -1)]
    c, s_ = np.cos(open_), np.sin(open_)
    for part in leaf:
        move(part, lambda p: np.stack([hinge + p[:, 0] * c - p[:, 2] * s_, p[:, 1], front + 0.305 + p[:, 0] * s_ + p[:, 2] * c], 1))
    flat(parts + leaf, "door", 35)

    x, y = -1.6, 5.0
    parts = [box([x, y, front + 0.122], [0.82, 1.2, 0.012], m["windowLit"], 0)]
    for s in (1, -1):
        parts.append(box([x + s * 0.44, y, front + 0.12], [0.06, 1.3, 0.05], m["linen"], 0.004))
        # A curtain at each side.
        folds = np.linspace(0, 1, 15)
        rows = [np.array([[x + s * (0.4 - 0.13 * f * k), y + v, front + 0.142 + 0.009 * np.cos(f * 21)] for f in folds] + [[x + s * (0.4 - 0.13 * f * k), y + v, front + 0.138 + 0.009 * np.cos(f * 21)] for f in folds[::-1]]) for v, k in ((-0.58, 1.0), (-0.1, 0.8), (0.58, 1.5))]
        parts.append(shade(tube(rows if s > 0 else rows[::-1], m["linen"]), 60))
        # The wings are opened into the street, above the flowers.
        for v in (-0.32, 0.15, 0.6):
            parts.append(box([x + s * 0.452, y + v, front + 0.36], [0.032, 0.045, 0.4], m["linen"], 0.004))
        for z in (0.18, 0.54):
            parts.append(box([x + s * 0.452, y + 0.14, front + z], [0.032, 0.875, 0.045], m["linen"], 0.004))
        parts.append(box([x + s * 0.452, y + 0.14, front + 0.36], [0.008, 0.88, 0.33], m["glassPane"], 0))
    parts.append(box([x, y + 0.62, front + 0.12], [0.94, 0.06, 0.05], m["linen"], 0.004))
    flat(parts, "window", 35)
    # Where someone stands at the door and in the window: on the step, and behind the sill.
    anchor("doorPlace", [-1.7, 0, front + 1.15])
    anchor("windowPlace", [-1.6, 3.46, front - 0.2])


def plant_pot(m):
    """The plant on its own, for the seat beside Efe. It stands on its origin."""
    flat(potted_plant(m, np.array([0, 0.118, 0])), "pottedPlant", 30)


def tea_pair(m):
    """Two teas on the table of the lookout, one for each chair. The origin is the middle of the table."""
    parts = []
    for x, z in ((-0.25, 0.06), (0.24, -0.05)):
        for part in tea_glass_parts(m):
            parts.append(move(part, lambda p: p + [x, 0, z]))
    flat(parts, "teaPair", 40)


def oil_tin(m):
    """One tin of Rifat's tower, the size of the others in his window. It stands on its origin."""
    parts = [
        box([0, 0.3, 0], [0.5, 0.6, 0.34], m["tinYellow"], 0.012),
        box([0, 0.606, 0], [0.44, 0.03, 0.28], m["tinRed"], 0.006),
        loft([[0.6, 0.05, 0.05], [0.664, 0.05, 0.05], [0.67, 0.044, 0.044]], m["tinRed"], 18),
    ]
    for side in (1, -1):
        parts.append(box([0, 0.3, side * 0.171], [0.36, 0.38, 0.018], m["label"], 0.004))
        t = np.linspace(-2.2, 2.2, 15)
        drop = np.array([(np.sin(a) * 0.36 * (1 if np.cos(a) < 0.3 else 0.86), -0.16 - np.cos(a) * 0.36) for a in t] + [(0, 0.56)]) * 0.3
        rows = [np.stack([drop[:, 0] * side, drop[:, 1] + 0.3, np.full(16, z * side)], 1) for z in (0.172, 0.19)]
        parts.append(tube(rows, m["tinRed"]))
    flat(parts, "oilTin", 35)


def oil_stain(m):
    """What the car of Efe leaves behind: a flat drop with two small ones beside it."""
    rng = np.random.default_rng(8)
    parts = []
    for x, z, size in ((0, 0, 0.2), (0.27, 0.1, 0.045), (0.2, -0.17, 0.028)):
        a = circle(36)
        edge = 1 + 0.13 * np.sin(a * 2 + rng.uniform(0, 6)) + 0.06 * np.sin(a * 5 + rng.uniform(0, 6))
        rows = [np.stack([np.cos(a) * edge * size * r + x, np.full(36, y), np.sin(a) * edge * size * r * 0.8 + z], 1) for y, r in ((-0.02, 1.0), (0.008, 1.0), (0.012, 0.93), (0.0135, 0.5))]
        parts.append(tube(rows, m["oil"]))
    flat(parts, "oilStain", 60)


PLACES = {"teaPair": tea_pair, "oilTin": oil_tin, "oilStain": oil_stain, "teaTray": tea_tray, "pottedPlant": plant_pot, "homeLoad": home_load, "livingRoom": living_room, "ropeCoil": rope_coil, "fatherHome": father_home}
