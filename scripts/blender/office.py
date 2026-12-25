"""The office of the fifth chapter and the things in it. build_set.py calls them.

The window is at -z, the lift in the wall at -x and the manager's room behind glass
at +x. The desk in the middle was Efe's."""
import numpy as np
from hospital import anchor, bent, castor, display, flat, rod
from shapes import *

LEFT, RIGHT, BACK, FRONT = -4.4, 4.4, -3.2, 3.6
TALL = 2.8
ROOM_X, ROOM_Z = 1.7, -0.45  # The corner of the manager's room.
LIFT_Z = 1.3
SILL, LINTEL = 0.42, 2.52  # Of the long window.


def rows_of(start, end, size):
    count = max(1, round((end - start) / size))
    step = (end - start) / count
    return [start + (k + 0.5) * step for k in range(count)], step


def shell(m):
    xs, sx = rows_of(LEFT, RIGHT, 0.8)
    zs, sz = rows_of(BACK, FRONT, 0.8)
    parts = [box([0, -0.05, (BACK + FRONT) / 2], [RIGHT - LEFT, 0.06, FRONT - BACK], m["trim"], 0)]
    for i, x in enumerate(xs):
        for k, z in enumerate(zs):
            parts.append(box([x, -0.02, z], [sx - 0.004, 0.04, sz - 0.004], m["carpet"] if (i + k) % 2 else m["carpetDark"], 0.002))
    # A ceiling of panels with lamps in it.
    parts.append(box([0, TALL + 0.06, (BACK + FRONT) / 2], [RIGHT - LEFT + 0.2, 0.08, FRONT - BACK + 0.2], m["steel"], 0))
    lamps = {(i, k) for i in (1, 4, 7, 9) for k in (2, 4, 6)}
    for i, x in enumerate(xs):
        for k, z in enumerate(zs):
            lit = (i, k) in lamps
            parts.append(box([x, TALL + (0.012 if lit else 0.005), z], [sx - 0.018, 0.03, sz - 0.018], m["panel"] if lit else m["ceiling"], 0.002))
    # The side walls. A gap is left for the lift.
    for z0, z1, y0, y1 in ((BACK - 0.2, LIFT_Z - 0.62, 0, TALL), (LIFT_Z + 0.62, FRONT + 0.1, 0, TALL), (LIFT_Z - 0.62, LIFT_Z + 0.62, 2.14, TALL)):
        parts.append(box([LEFT - 0.06, (y0 + y1) / 2, (z0 + z1) / 2], [0.12, y1 - y0, z1 - z0], m["plaster"], 0))
    parts.append(box([RIGHT + 0.06, TALL / 2, (BACK + FRONT) / 2], [0.12, TALL, FRONT - BACK + 0.4], m["accentWall"], 0))
    parts.append(box([0, TALL / 2, FRONT + 0.06], [RIGHT - LEFT, TALL, 0.12], m["plaster"], 0))
    for z0, z1 in ((BACK, LIFT_Z - 0.7), (LIFT_Z + 0.7, FRONT)):
        parts.append(box([LEFT + 0.008, 0.05, (z0 + z1) / 2], [0.02, 0.1, z1 - z0], m["trim"], 0.004))
    parts.append(box([RIGHT - 0.008, 0.05, (BACK + FRONT) / 2], [0.02, 0.1, FRONT - BACK], m["trim"], 0.004))
    # Under and above the long window.
    parts.append(box([0, SILL / 2, BACK - 0.1], [RIGHT - LEFT, SILL, 0.2], m["plaster"], 0))
    parts.append(box([0, (LINTEL + TALL) / 2, BACK - 0.1], [RIGHT - LEFT, TALL - LINTEL, 0.2], m["plaster"], 0))
    parts.append(box([0, SILL + 0.015, BACK - 0.06], [RIGHT - LEFT - 0.01, 0.03, 0.34], m["linen"], 0.006))
    flat(parts, "office")

    frame = []
    for y in (SILL + 0.055, LINTEL - 0.025):
        frame.append(box([0, y, BACK - 0.12], [RIGHT - LEFT, 0.05, 0.07], m["trim"], 0.006))
    for x in np.linspace(LEFT + 0.03, RIGHT - 0.03, 7):
        frame.append(box([x, (SILL + LINTEL) / 2 + 0.015, BACK - 0.12], [0.06, LINTEL - SILL - 0.13, 0.09], m["trim"], 0.006))
    # The heater below it.
    for x in (-3.0, -0.4, 3.0):
        frame.append(box([x, 0.21, BACK + 0.05], [1.5, 0.26, 0.05], m["linen"], 0.008))
        for k in range(18):
            frame.append(box([x - 0.68 + k * 0.08, 0.21, BACK + 0.079], [0.03, 0.22, 0.014], m["linen"], 0.004))
    flat(frame, "window")


def skyline(m):
    """The town at night, far below and behind the window."""
    rng = np.random.default_rng(21)
    parts = []
    for z, count, low, high in ((-13, 9, -3.5, 1.2), (-21, 12, -1.0, 4.6), (-31, 15, 0.5, 8.0)):
        reach = 5.0 - z * 0.95
        for k in range(count):
            wide = reach * 2 / count
            x = -reach + (k + 0.5) * wide + rng.uniform(-0.1, 0.1) * wide
            w, d, top = wide * rng.uniform(0.62, 0.86), rng.uniform(2.2, 3.4), rng.uniform(low, high)
            tone = m["skyline"] if rng.random() < 0.6 else m["skylineDark"]
            parts.append(box([x, (top - 16) / 2, z], [w, top + 16, d], tone, 0))
            if rng.random() < 0.5:
                parts.append(box([x + w * rng.uniform(-0.2, 0.2), top + 0.35, z], [w * 0.3, 0.7, d * 0.4], tone, 0))
            columns = max(2, int(w / 0.75))
            for column in range(columns):
                for level in range(11):
                    if rng.random() < 0.4:
                        at = [x - w / 2 + (column + 0.5) * w / columns, top - 0.7 - level * 0.95, z + d / 2 + 0.03]
                        parts.append(box(at, [w / columns * 0.5, 0.46, 0.06], m["skylineLit"], 0))
    flat(parts, "skyline")


def lift(m):
    x = LEFT
    parts = [box([x - 0.06, 2.1, LIFT_Z], [0.2, 0.08, 1.24], m["steel"], 0.006)]
    for side in (1, -1):
        parts.append(box([x - 0.06, 1.03, LIFT_Z + side * 0.585], [0.2, 2.06, 0.07], m["steel"], 0.006))
    parts.append(box([x - 0.1, 0.004, LIFT_Z], [0.26, 0.014, 1.1], m["metal"], 0.002))
    # The cabin, seen when the doors are open.
    parts.append(box([x - 1.35, 1.06, LIFT_Z], [0.06, 2.12, 1.3], m["steel"], 0))
    for side in (1, -1):
        parts.append(box([x - 0.76, 1.06, LIFT_Z + side * 0.64], [1.14, 2.12, 0.04], m["steel"], 0))
    parts += [box([x - 0.76, -0.02, LIFT_Z], [1.14, 0.04, 1.24], m["carpetDark"], 0), box([x - 0.76, 2.14, LIFT_Z], [1.14, 0.04, 1.24], m["panel"], 0)]
    # Buttons and the floor above the door.
    parts.append(box([x + 0.01, 1.12, LIFT_Z + 0.78], [0.024, 0.2, 0.09], m["steel"], 0.004))
    for y in (1.16, 1.08):
        parts.append(ball([x + 0.023, y, LIFT_Z + 0.78], [0.007, 0.018, 0.018], m["screen"], 12, 8))
    parts.append(box([x + 0.012, 2.25, LIFT_Z], [0.028, 0.12, 0.3], m["trim"], 0.004))
    for k in range(3):
        parts.append(box([x + 0.028, 2.25, LIFT_Z + (k - 1) * 0.07], [0.006, 0.05, 0.03], m["screen"], 0.002))
    flat(parts, "lift")
    # The game slides the two halves along z.
    for name, side in (("liftNear", 1), ("liftFar", -1)):
        half = [box([0, 1.045, side * 0.2745], [0.035, 2.07, 0.549], m["steel"], 0), box([0.0185, 1.03, side * 0.52], [0.008, 1.9, 0.02], m["metal"], 0.002)]
        item = flat(half, name)
        item.location = (x - 0.085, -LIFT_Z, 0)


def monitor(m, at, turn=0.0, lit="glassDark"):
    parts = [
        box([0, 0.012, 0], [0.24, 0.02, 0.17], m["plastic"], 0.006), box([0, 0.12, -0.025], [0.05, 0.22, 0.03], m["plastic"], 0.006),
        box([0, 0.32, 0], [0.56, 0.35, 0.035], m["plastic"], 0.008), box([0, 0.327, 0.0185], [0.525, 0.3, 0.006], m[lit], 0.001),
    ]
    c, s = np.cos(turn), np.sin(turn)
    return [move(part, lambda p: np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], -p[:, 0] * s + p[:, 2] * c], 1) + at) for part in parts]


DESK = 0.745


def desk(m, x, z, wide=1.6, deep=0.78, top="deskTop"):
    """People sit at its +z side."""
    parts = [box([x, DESK - 0.018, z], [wide, 0.036, deep], m[top], 0.008)]
    for side in (1, -1):
        leg = x + side * (wide / 2 - 0.09)
        parts += [box([leg, 0.365, z], [0.05, 0.68, 0.07], m["steel"], 0.006), box([leg, 0.02, z], [0.06, 0.036, deep - 0.08], m["steel"], 0.008), box([leg, 0.697, z], [0.052, 0.022, deep - 0.16], m["steel"], 0.004)]
    parts.append(box([x, 0.5, z - deep / 2 + 0.05], [wide - 0.26, 0.34, 0.018], m["steel"], 0.004))
    return parts


def drawers(m, x, z):
    parts = [box([x, 0.3, z], [0.4, 0.5, 0.5], m["linen"], 0.01)]
    for y in (0.46, 0.31, 0.145):
        tall = 0.13 if y > 0.2 else 0.17
        parts += [box([x, y, z + 0.252], [0.37, tall, 0.014], m["linen"], 0.004), box([x, y + 0.03, z + 0.265], [0.12, 0.012, 0.016], m["steel"], 0.003)]
    for dx in (0.15, -0.15):
        for dz in (0.19, -0.19):
            parts += castor(m, x + dx, z + dz, 0.022)
    return parts


def keyboard(m, x, z):
    parts = [box([x, DESK + 0.009, z], [0.42, 0.016, 0.14], m["plastic"], 0.004)]
    for row in range(4):
        parts.append(box([x, DESK + 0.0195, z - 0.045 + row * 0.03], [0.39, 0.007, 0.022], m["metal"], 0.002))
    parts.append(shade(ball([x + 0.3, DESK + 0.012, z], [0.03, 0.022, 0.05], m["plastic"], 16, 8), 180))
    return parts


def mug(m, x, z, color, turn=0.0):
    cup = loft([[0.0, 0.034, 0.034], [0.008, 0.039, 0.039], [0.095, 0.041, 0.041], [0.095, 0.036, 0.036], [0.078, 0.035, 0.035]], m[color], 22)
    handle = bent([[0.036, 0.075, 0], [0.068, 0.075, 0], [0.068, 0.028, 0], [0.036, 0.028, 0]], 0.0062, m[color], 2)
    c, s = np.cos(turn), np.sin(turn)
    return [shade(move(part, lambda p: np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1] + DESK, -p[:, 0] * s + p[:, 2] * c], 1) + [x, 0, z]), 40) for part in (cup, handle)]


def papers(m, x, y, z, count, seed):
    rng = np.random.default_rng(seed)
    return [box([x + rng.uniform(-0.006, 0.006), y + 0.004 + k * 0.0075, z + rng.uniform(-0.006, 0.006)], [0.21, 0.007, 0.297], m["sheet"], 0, rng.uniform(-0.08, 0.08)) for k in range(count)]


def office_chair(m, at, turn, name, cloth="carpetDark", big=False):
    """Sits at `at`, looks to +z before the turn. Its origin is the axis it spins on."""
    wide, high = (0.29, 0.86) if big else (0.235, 0.56)
    base = []
    for a in np.arange(5) / 5 * np.pi * 2:
        foot = np.array([np.sin(a) * 0.27, 0.075, np.cos(a) * 0.27])
        base.append(rod([0, 0.115, 0], foot, 0.018, m["steel" if big else "plastic"]))
        base += castor(m, foot[0], foot[2], 0.027)
    base += [rod([0, 0.09, 0], [0, 0.4, 0], 0.024, m["steel"], 12), box([0, 0.405, 0], [0.24, 0.03, 0.22], m["plastic"], 0.006)]
    seat = loft([[0.42, wide - 0.03, 0.22, 0.02], [0.44, wide, 0.245, 0.02], [0.485, wide, 0.245, 0.02], [0.515, wide - 0.03, 0.215, 0.02]], m[cloth], 28, 3.4)
    base.append(shade(seat, 50))
    # The back leans away a little and is thickest where it carries.
    back = loft([[0.0, wide - 0.05, 0.03], [0.03, wide - 0.015, 0.045], [high * 0.5, wide, 0.055 if big else 0.04], [high - 0.05, wide - 0.03, 0.045], [high, wide - 0.075, 0.025]], m[cloth], 28, 3.4)
    base.append(shade(move(back, lambda p: np.stack([p[:, 0], p[:, 1] + 0.56, p[:, 2] - 0.245 - p[:, 1] * 0.13 + 0.05 * (p[:, 0] / wide) ** 2], 1)), 50))
    base.append(bent([[0, 0.4, -0.1], [0, 0.4, -0.31], [0, 0.72, -0.335]], 0.02, m["plastic"], 2))
    if big:
        # Seams across the leather.
        for y in (0.22, 0.44, 0.64):
            line = [[u * (wide - 0.02), 0.56 + y, -0.245 - y * 0.13 + 0.05 * u * u + 0.049 * (1 - abs(u) ** 3.4) ** 0.29] for u in np.linspace(-0.9, 0.9, 13)]
            base.append(along(line, [0.006] * 13, m["trim"], 6))
    for side in (1, -1):
        x = side * (wide + 0.035)
        base.append(bent([[side * 0.1, 0.405, 0.02], [x, 0.42, 0.02], [x, 0.66, 0.02]], 0.014, m["steel" if big else "plastic"], 2))
        base.append(box([x, 0.675, 0.02], [0.055, 0.032, 0.27], m["plastic"], 0.012))
    item = flat(base, name, 40)
    item.location = (at[0], -at[2], at[1])
    item.rotation_euler.z = turn
    return item


def plant(m, x, z, tall, seed, name):
    rng = np.random.default_rng(seed)
    pot = loft([[0.0, 0.13, 0.13], [0.02, 0.145, 0.145], [0.3, 0.18, 0.18], [0.33, 0.185, 0.185], [0.33, 0.16, 0.16], [0.29, 0.155, 0.155]], m["linen"], 26)
    parts = [shade(pot, 40), box([0, 0.285, 0], [0.2, 0.02, 0.2], m["coffee"], 0.004)]
    for k in range(15):
        a, up = k * 2.4 + rng.uniform(-0.2, 0.2), 0.45 + 0.55 * (k / 14)
        out = 0.42 * (1.15 - up * 0.72)
        start = np.array([0, 0.29, 0])
        tip = np.array([np.cos(a) * out, 0.3 + tall * up, np.sin(a) * out])
        knee = start * 0.25 + tip * 0.75 + [0, 0.1, 0]
        parts.append(along([start, start * 0.5 + knee * 0.5 + [0, 0.05, 0], knee], [0.008, 0.007, 0.005], m["leaves"], 6))
        blade = []
        for t in np.linspace(0, 1, 7):
            spot = knee * (1 - t) ** 2 + (knee + tip + [0, 0.07, 0]) * t * (1 - t) + tip * t**2 - [0, 0.09 * t * t, 0]
            half = 0.062 * np.sin(np.pi * min(1, 0.1 + t * 0.9)) ** 0.8 + 0.002
            across = np.array([-np.sin(a), 0, np.cos(a)]) * half
            blade.append(np.array([spot + across, spot + [0, 0.012, 0], spot - across, spot + [0, 0.004, 0]]))
        parts.append(tube(blade, m["leaves"]))
    return move(flat(parts, name, 25), lambda p: p + [x, 0, z])


def desks(m):
    """Two colleagues who went home, and the empty desk of Efe."""
    for k, x in enumerate((-3.3, -1.25)):
        z = -2.35
        parts = desk(m, x, z) + monitor(m, [x - 0.05, DESK, z - 0.16], 0.08 - 0.2 * k) + keyboard(m, x - 0.08, z + 0.17)
        parts += drawers(m, x + 0.5, z - 0.02) + mug(m, x + 0.46, z + 0.14, ("ribbon", "label")[k], 2.2 + k)
        parts += papers(m, x - 0.6, DESK, z + 0.05, 3 + 3 * k, k)
        if k == 0:
            parts += [box([x + 0.55, DESK + 0.085, z - 0.24], [0.16, 0.17, 0.012], m["wood"], 0.004, -0.35), box([x + 0.552, DESK + 0.085, z - 0.232], [0.13, 0.14, 0.006], m["wallBand"], 0.001, -0.35)]
        flat(parts, f"desk{k}")
        office_chair(m, [x + 0.05 - 0.2 * k, 0, z + 0.78], np.pi + 0.5 - 1.1 * k, f"chair{k}")
    x, z = -0.2, -0.75
    parts = desk(m, x, z) + drawers(m, x + 0.5, z - 0.02)
    # Only a ring of coffee and the cable of the old screen are left on it.
    ring = tube([np.stack([np.cos(circle(28)) * r, np.full(28, y), np.sin(circle(28)) * r], 1) for r, y in ((0.034, 0), (0.034, 0.0012), (0.04, 0.0012), (0.04, 0))], m["coffee"], bottom=False, top=False)
    parts.append(move(ring, lambda p: p + [x + 0.52, DESK, z + 0.16]))
    parts.append(bent([[x - 0.62, DESK - 0.3, z - 0.42], [x - 0.62, DESK + 0.035, z - 0.415], [x - 0.6, DESK + 0.008, z - 0.3], [x - 0.5, DESK + 0.0065, z - 0.12], [x - 0.66, DESK + 0.0065, z - 0.02], [x - 0.7, DESK + 0.0065, z - 0.16]], 0.006, m["plastic"], 3))
    flat(parts, "efeDesk")
    anchor("klodPlace", [x - 0.05, DESK, z - 0.05])
    anchor("boxPlace", [x + 0.5, DESK, z + 0.05])


def manager_room(m):
    frame = []
    # Glass walls: only the frames and a frosted band show.
    for y in (0.035, 1.0, 2.2, TALL - 0.03):
        frame.append(box([(ROOM_X + RIGHT) / 2, y, ROOM_Z], [RIGHT - ROOM_X, 0.05, 0.05], m["trim"], 0.005))
    for x in (ROOM_X, 2.6, 3.5, RIGHT - 0.025):
        frame.append(box([x, TALL / 2, ROOM_Z], [0.05, TALL - 0.02, 0.06], m["trim"], 0.005))
    for x0, x1 in ((ROOM_X, 2.6), (2.6, 3.5), (3.5, RIGHT - 0.025)):
        frame.append(box([(x0 + x1) / 2, 0.52, ROOM_Z], [x1 - x0 - 0.05, 0.91, 0.016], m["frosted"], 0))
    z1 = BACK + 1.05  # The door is open, between the window and here.
    for y in (0.035, 1.0, 2.2, TALL - 0.03):
        frame.append(box([ROOM_X, y, (z1 + ROOM_Z) / 2], [0.05, 0.05, ROOM_Z - z1 - 0.06], m["trim"], 0.005))
    frame += [box([ROOM_X, TALL / 2, z1], [0.06, TALL - 0.02, 0.05], m["trim"], 0.005), box([ROOM_X, 0.52, (z1 + ROOM_Z) / 2], [0.016, 0.91, ROOM_Z - z1 - 0.06], m["frosted"], 0)]
    frame.append(box([ROOM_X, 2.2, (BACK + z1) / 2], [0.05, 0.05, z1 - BACK - 0.03], m["trim"], 0.005))
    flat(frame, "partition")

    x, z = 3.05, -1.55
    parts = [box([x, 0.76, z], [1.7, 0.05, 0.85], m["woodDark"], 0.012), box([x, 0.4, z + 0.33], [1.5, 0.66, 0.04], m["woodDark"], 0.008)]
    for side in (1, -1):
        parts.append(box([x + side * 0.72, 0.37, z - 0.03], [0.05, 0.73, 0.66], m["woodDark"], 0.008))
    for part in papers(m, x + 0.5, 0.785, z, 2, 9):
        parts.append(part)
    # A small golf cup and a lamp.
    cup = loft([[0.785, 0.045, 0.045], [0.8, 0.045, 0.045], [0.81, 0.012, 0.012], [0.86, 0.012, 0.012], [0.885, 0.045, 0.045], [0.96, 0.058, 0.058], [0.96, 0.05, 0.05], [0.9, 0.035, 0.035]], m["brass"], 22)
    parts.append(shade(move(cup, lambda p: p + [x - 0.62, 0, z + 0.12]), 40))
    parts += [box([x - 0.62, 0.8, z - 0.25], [0.15, 0.03, 0.15], m["brass"], 0.008), rod([x - 0.62, 0.81, z - 0.25], [x - 0.62, 1.12, z - 0.25], 0.009, m["brass"])]
    shade_ = loft([[1.06, 0.12, 0.12], [1.2, 0.08, 0.08], [1.2, 0.074, 0.074], [1.06, 0.114, 0.114]], m["accentWall"], 24, bottom=False, top=False)
    parts += [shade(move(shade_, lambda p: p + [x - 0.62, 0, z - 0.25]), 40), shade(ball([x - 0.62, 1.12, z - 0.25], 0.03, m["bulb"], 14, 9), 180)]
    flat(parts, "managerDesk")
    # The game turns it, first with the manager in it.
    office_chair(m, [x + 0.05, 0, z - 0.72], 0.0, "bossChair", "leather", True)
    anchor("bossSeat", [x + 0.05, 0.515, z - 0.72])

    shelf = [box([RIGHT - 0.19, y, -2.3], [0.34, 0.03, 1.2], m["woodDark"], 0.005) for y in (0.3, 0.75, 1.2, 1.65, 2.05)]
    for z in (-2.915, -1.685):
        shelf.append(box([RIGHT - 0.19, 1.03, z], [0.35, 2.06, 0.03], m["woodDark"], 0.005))
    rng = np.random.default_rng(3)
    for y, z0, z1 in ((0.317, -2.85, -2.2), (0.767, -2.55, -1.75), (1.217, -2.85, -2.35), (1.667, -2.3, -1.75)):
        at = z0
        while at < z1:
            wide, tall = rng.uniform(0.035, 0.06), rng.uniform(0.25, 0.33)
            shelf.append(box([RIGHT - 0.2, y + tall / 2, at + wide / 2], [0.22, tall, wide - 0.003], m[("file", "accentWall", "label", "plastic", "wallBand")[int(rng.integers(5))]], 0.003))
            at += wide
    for y, z, size in ((1.217, -1.95, 1.0), (0.317, -1.9, 1.25), (1.667, -2.62, 0.9)):
        trophy = loft([[0, 0.05, 0.05], [0.02, 0.05, 0.05], [0.03, 0.014, 0.014], [0.09, 0.014, 0.014], [0.12, 0.045, 0.045], [0.2, 0.06, 0.06], [0.2, 0.052, 0.052], [0.13, 0.035, 0.035]], m["brass"], 20)
        shelf.append(shade(move(trophy, lambda p: p * size + [RIGHT - 0.2, y, z]), 40))
    flat(shelf, "shelf")


def fittings(m):
    """A chart of a shrinking team, the printer, water, a clock and plants."""
    wall = RIGHT
    parts = [box([wall - 0.02, 1.55, 1.35], [0.03, 1.05, 1.7], m["steel"], 0.006), box([wall - 0.038, 1.55, 1.35], [0.01, 0.97, 1.62], m["linen"], 0.002)]
    parts.append(box([wall - 0.06, 1.02, 1.35], [0.08, 0.018, 1.2], m["steel"], 0.004))
    # Seen from the room, left is at +z here for someone who looks to +x: the bars fall to the right.
    for k, tall in enumerate((0.62, 0.47, 0.34, 0.21, 0.1)):
        parts.append(box([wall - 0.0455, 1.2 + tall / 2, 0.85 + k * 0.25], [0.007, tall, 0.15], m["wallBand"] if k < 4 else m["ribbon"], 0))
    parts.append(box([wall - 0.0455, 1.19, 1.35], [0.007, 0.012, 1.35], m["plastic"], 0))
    path = [[wall - 0.05, 1.92 - 0.55 * t, 0.8 + 1.12 * t] for t in np.linspace(0, 1, 5)]
    parts.append(along(path, [0.009] * 5, m["ribbon"], 6))
    tip = np.array(path[-1])
    for turn in (2.35, -2.35):
        way = np.array([0, -0.55 * np.cos(turn) - 1.12 * np.sin(turn), 1.12 * np.cos(turn) - 0.55 * np.sin(turn)]) / 1.25
        parts.append(along([tip, tip + way * 0.06, tip + way * 0.12], [0.009] * 3, m["ribbon"], 6))
    for k in range(3):
        parts.append(box([wall - 0.066, 1.038, 1.1 + k * 0.17], [0.02, 0.018, 0.12], m[("ribbon", "wallBand", "plastic")[k]], 0.006))
    # Printer on a cabinet.
    z = 2.85
    parts += [box([wall - 0.3, 0.36, z], [0.52, 0.72, 0.72], m["linen"], 0.01), box([wall - 0.3, 0.92, z], [0.46, 0.4, 0.56], m["ceiling"], 0.03), box([wall - 0.3, 1.14, z], [0.42, 0.05, 0.5], m["plastic"], 0.012)]
    parts += [box([wall - 0.545, 0.9, z], [0.03, 0.06, 0.4], m["plastic"], 0.004), box([wall - 0.535, 1.06, z + 0.17], [0.02, 0.05, 0.12], m["screen"], 0.003), box([wall - 0.62, 0.86, z], [0.2, 0.012, 0.32], m["plastic"], 0.004)]
    for y in (0.54, 0.2):
        parts += [box([wall - 0.565, y, z], [0.014, 0.3, 0.68], m["linen"], 0.004), box([wall - 0.58, y + 0.11, z], [0.016, 0.014, 0.2], m["steel"], 0.003)]
    # Water by the lift.
    x, z = LEFT + 0.24, 2.6
    parts += [box([x, 0.5, z], [0.32, 1.0, 0.32], m["linen"], 0.02), box([x + 0.162, 0.78, z], [0.02, 0.24, 0.24], m["plastic"], 0.006)]
    for dz, tap in ((-0.05, "ribbon"), (0.05, "wallBand")):
        parts.append(box([x + 0.185, 0.84, z + dz], [0.04, 0.035, 0.03], m[tap], 0.006))
    bottle = loft([[1.0, 0.05, 0.05], [1.05, 0.06, 0.06], [1.1, 0.13, 0.13], [1.18, 0.14, 0.14], [1.22, 0.134, 0.134], [1.26, 0.14, 0.14], [1.38, 0.14, 0.14], [1.43, 0.11, 0.11]], m["fluid"], 26)
    parts.append(shade(move(bottle, lambda p: p + [x, 0, z]), 40))
    # A clock above the desks by the lift. It is long after work.
    clock = [loft([[0, 0.17, 0.17], [0.03, 0.17, 0.17], [0.036, 0.158, 0.158]], m["trim"], 30), loft([[0.035, 0.15, 0.15], [0.039, 0.15, 0.15]], m["linen"], 30)]
    clock += [box([0.03, 0.042, 0.03], [0.012, 0.004, 0.1], m["trim"], 0, 0.8), box([0.0, 0.0465, 0.055], [0.008, 0.004, 0.12], m["trim"], 0)]
    for part in clock:
        parts.append(move(part, lambda p: np.stack([LEFT + p[:, 1], p[:, 2] + 2.05, -p[:, 0] - 0.6], 1)))
    flat(parts, "fittings")
    plant(m, LEFT + 0.45, 0.15, 1.25, 4, "plant0")
    plant(m, 1.25, -2.75, 1.05, 8, "plant1")
    plant(m, RIGHT - 0.5, 0.1, 1.2, 12, "plant2")


def office(m):
    shell(m)
    skyline(m)
    lift(m)
    desks(m)
    manager_room(m)
    fittings(m)


def rounded(width, height, radius, steps=7):
    """The outline of a rounded rectangle."""
    points = []
    for cx, cy, start in ((1, 1, 0), (-1, 1, 1), (-1, -1, 2), (1, -1, 3)):
        for a in (start + np.linspace(0, 1, steps)) * np.pi / 2:
            points.append((cx * (width / 2 - radius) + np.cos(a) * radius, cy * (height / 2 - radius) + np.sin(a) * radius))
    return np.array(points)


def slab(layers, material, center=(0, 0, 0)):
    """Rounded outlines of [z, width, height, radius], one behind the other."""
    return tube([np.concatenate([rounded(w, h, r), np.full((28, 1), z)], 1) + center for z, w, h, r in layers], material)


SCREEN_Y = 0.335


def klod(m):
    """Stands on a desk and looks to +z. The game draws the face on `klodFace`."""
    base = loft([[0, 0.1, 0.085], [0.006, 0.112, 0.097], [0.018, 0.112, 0.097], [0.032, 0.07, 0.06], [0.04, 0.03, 0.03]], m["klodShell"], 32)
    neck = loft([[0.035, 0.026, 0.026], [0.09, 0.02, 0.02], [0.17, 0.024, 0.024]], m["klodTrim"], 20)
    parts = [shade(base, 40), shade(neck, 60)]
    body = slab([[-0.075, 0.2, 0.15, 0.05], [-0.07, 0.24, 0.18, 0.06], [-0.035, 0.42, 0.31, 0.07], [0.0, 0.46, 0.35, 0.07], [0.03, 0.46, 0.35, 0.07], [0.036, 0.448, 0.338, 0.065], [0.036, 0.41, 0.3, 0.05], [0.027, 0.4, 0.29, 0.046]], m["klodShell"], [0, SCREEN_Y, 0])
    parts.append(shade(body, 35))
    for k in range(5):
        parts.append(box([0, SCREEN_Y - 0.04 + k * 0.02, -0.0755], [0.12, 0.007, 0.004], m["klodTrim"], 0.001))
    # An eye that watches the room, and one light.
    parts.append(shade(move(loft([[-0.004, 0.011, 0.011], [0.012, 0.011, 0.011], [0.016, 0.008, 0.008]], m["klodTrim"], 18), lambda p: np.stack([p[:, 0], p[:, 2] + SCREEN_Y + 0.186, p[:, 1] + 0.002], 1)), 40))
    parts.append(box([0, SCREEN_Y + 0.181, 0.0], [0.034, 0.026, 0.02], m["klodShell"], 0.006))
    flat(parts, "klod", 35)
    display(m, "klodFace", "glassDark", 0.396, 0.286, [0, SCREEN_Y, 0.0285])

    # The badge of Efe, clipped to the corner of the frame.
    x, top = 0.17, SCREEN_Y - 0.158
    badge = [box([x, top + 0.004, 0.0395], [0.018, 0.03, 0.008], m["steel"], 0.002), box([x, top - 0.02, 0.0412], [0.008, 0.03, 0.003], m["ribbon"], 0.001)]
    card = slab([[0.0, 0.062, 0.086, 0.006], [0.003, 0.062, 0.086, 0.006]], m["label"], [x, top - 0.073, 0.0385])
    badge += [card, box([x, top - 0.041, 0.0422], [0.056, 0.014, 0.0016], m["file"], 0)]
    face = [x, top - 0.071, 0.0424]
    badge.append(ball(face, [0.0105, 0.0125, 0.002], m["badgeSkin"], 16, 8))
    badge.append(ball(np.add(face, [0.001, 0.0105, 0.0006]), [0.0125, 0.007, 0.0022], m["badgeHair"], 14, 8))
    badge.append(box(np.add(face, [0, -0.0185, -0.0002]), [0.03, 0.013, 0.0024], m["leaves"], 0.001))
    badge += [box([x, top - 0.1 - k * 0.007, 0.0422], [0.04 - k * 0.012, 0.0028, 0.0016], m["plastic"], 0) for k in range(2)]
    flat(badge, "badge", 40)


def cart(m):
    """Somebody pushes it to +z."""
    top, wide, deep = 0.74, 0.62, 0.46
    parts = []
    for y in (top, 0.24):
        parts.append(box([0, y - 0.012, 0], [wide - 0.03, 0.02, deep - 0.03], m["deskTop"], 0.004))
        for z in (deep / 2, -deep / 2):
            parts.append(box([0, y - 0.008, z], [wide - 0.02, 0.05, 0.014], m["steel"], 0.004))
        for x in (wide / 2, -wide / 2):
            parts.append(box([x, y - 0.008, 0], [0.014, 0.05, deep - 0.02], m["steel"], 0.004))
    for x in (wide / 2, -wide / 2):
        parts.append(rod([x, 0.09, deep / 2], [x, top + 0.02, deep / 2], 0.014, m["steel"], 12))
        for z in (deep / 2, -deep / 2):
            parts += castor(m, x, z, 0.045)
    # One bent tube is both back legs and the handle.
    parts.append(bent([[wide / 2, 0.09, -deep / 2], [wide / 2, 0.94, -deep / 2], [wide / 2, 0.98, -deep / 2 - 0.1], [-wide / 2, 0.98, -deep / 2 - 0.1], [-wide / 2, 0.94, -deep / 2], [-wide / 2, 0.09, -deep / 2]], 0.014, m["steel"], 3, 12))
    flat(parts, "cart", 40)
    anchor("cartTop", [0, top, 0])
    anchor("handleLeft", [0.17, 0.975, -deep / 2 - 0.095])
    anchor("handleRight", [-0.17, 0.975, -deep / 2 - 0.095])


def potted_plant(m, at):
    """One small plant that has seen better weeks. The pot reaches 0.118 below `at`."""
    pot = loft([[-0.118, 0.042, 0.042], [0.0, 0.056, 0.056], [0.012, 0.062, 0.062], [0.032, 0.062, 0.062], [0.032, 0.052, 0.052], [0.018, 0.05, 0.05]], m["awningA"], 24)
    parts = [shade(move(pot, lambda p: p + at), 40), move(loft([[0.01, 0.05, 0.05], [0.022, 0.05, 0.05]], m["coffee"], 20), lambda p: p + at)]
    stem = np.array([[0, 0.015, 0], [0.004, 0.1, 0.004], [0.02, 0.18, 0.01], [0.055, 0.23, 0.016], [0.095, 0.222, 0.02]]) + at
    parts.append(shade(along(stem, [0.0055, 0.005, 0.0045, 0.0036, 0.0028], m["leaves"], 8), 60))
    for k, (t, a, long) in enumerate(((0.95, -2.7, 0.085), (1.7, 0.4, 0.095), (2.5, 2.3, 0.085), (3.2, -0.9, 0.08), (4.0, 0.15, 0.07))):
        root = np.array([np.interp(t, np.arange(5), stem[:, j]) for j in range(3)])
        way, across = np.array([np.cos(a), 0, np.sin(a)]), np.array([-np.sin(a), 0, np.cos(a)])
        rows = []
        for u in np.linspace(0, 1, 7):
            spot = root + way * long * (u - 0.35 * u**3) + [0, 0.028 * np.sin(u * np.pi * 0.7) - 0.075 * u**2.4, 0]
            half = 0.027 * np.sin(np.pi * min(1, 0.06 + u * 0.94)) ** 0.8 + 0.001
            rows.append(np.array([spot + across * half, spot + [0, 0.005, 0], spot - across * half, spot + [0, 0.0015, 0]]))
        parts.append(tube(rows, m["leaves" if k < 4 else "leafDry"]))
    return parts


def moving_box(m):
    """Everything Efe owned in the office. Its origin is the middle of the box."""
    w, h, d, wall = 0.38, 0.25, 0.29, 0.006
    parts = [box([0, -h / 2 + wall / 2, 0], [w, wall, d], m["cardboard"], 0)]
    for side in (1, -1):
        parts.append(box([side * (w - wall) / 2, wall / 2, 0], [wall, h - wall, d], m["cardboard"], 0))
        parts.append(box([0, wall / 2, side * (d - wall) / 2], [w - wall * 2, h - wall, wall], m["cardboard"], 0))
        # Open flaps that hang outward, and holes for the hands.
        lean = 0.55 + 0.12 * side
        flap = box([0, 0, 0], [0.13, wall * 0.8, d - 0.012], m["cardboard"], 0)
        parts.append(move(flap, lambda p, s=side: np.stack([s * (w / 2 + 0.001 + (p[:, 0] + 0.065) * np.cos(lean) - p[:, 1] * np.sin(lean)), h / 2 - 0.002 - (p[:, 0] + 0.065) * np.sin(lean) + p[:, 1], p[:, 2]], 1)))
        lean2 = 0.8 - 0.25 * side
        flap = box([0, 0, 0], [w - 0.02, wall * 0.8, 0.13], m["cardboard"], 0)
        parts.append(move(flap, lambda p, s=side: np.stack([p[:, 0], h / 2 - 0.002 - (p[:, 2] + 0.065) * np.sin(lean2) + p[:, 1], s * (d / 2 + 0.001 + (p[:, 2] + 0.065) * np.cos(lean2) - p[:, 1] * np.sin(lean2))], 1)))
    parts += [box([0, -0.02, d / 2 + 0.0012], [0.05, h - 0.045, 0.0024], m["tape"], 0), box([0.11, -0.05, d / 2 + 0.0015], [0.09, 0.06, 0.003], m["label"], 0)]
    parts += potted_plant(m, np.array([-0.05, 0, -0.01]))
    flat(parts, "movingBox", 30)


PLACES = {"office": office, "klod": klod, "cart": cart, "movingBox": moving_box}
