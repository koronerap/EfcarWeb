"""The old flat of Efe after Klod moved in: the living room full of servers, and what the
street sees of it. build_set.py calls them.

The room looks to +z, its origin is the middle of the floor. The lights of the servers
are three objects that the game can blink one after the other, and every fan is an object
that turns around its own middle."""
import numpy as np
from hospital import anchor, flat, rod
from moving import put, sofa
from shapes import *

WIDE, DEEP, HIGH = 5.4, 4.4, 2.62
RACK = (0.62, 0.74)
UNIT = 0.094


def facing(turn, at):
    """Turns points around the upright axis and moves them."""
    c, s = np.cos(turn), np.sin(turn)
    return lambda p: np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], -p[:, 0] * s + p[:, 2] * c], 1) + at


def shell(m):
    w, d, h, t = WIDE / 2, DEEP / 2, HIGH, 0.12
    parts = [box([0, -0.06, 0], [WIDE + t * 2, 0.12, DEEP + t * 2], m["woodDark"], 0)]
    # Boards with a gap between them.
    rng = np.random.default_rng(4)
    edges = np.linspace(-d, d, 23)
    for low, high in zip(edges, edges[1:]):
        cut = rng.uniform(-w + 1, w - 1)
        for a, b in ((-w, cut), (cut, w)):
            parts.append(box([(a + b) / 2, 0.004, (low + high) / 2], [b - a - 0.006, 0.016, high - low - 0.006], m["wood"], 0.002))
    flat(parts, "floor", 30)
    flat([box([0, h + 0.06, 0], [WIDE + t * 2, 0.12, DEEP + t * 2], m["ceiling"], 0)], "ceiling", 30)
    # The window is in the wall behind, the door in the one on the right.
    wx, wy, ww, wh = 1.55, 1.52, 1.3, 1.2
    back = -d - t / 2
    walls = [box([(-w - t + wx - ww / 2) / 2, h / 2, back], [wx - ww / 2 + w + t, h, t], m["accentWall"], 0), box([(w + t + wx + ww / 2) / 2, h / 2, back], [w + t - wx - ww / 2, h, t], m["accentWall"], 0)]
    walls += [box([wx, (wy - wh / 2) / 2, back], [ww, wy - wh / 2, t], m["accentWall"], 0), box([wx, (h + wy + wh / 2) / 2, back], [ww, h - wy - wh / 2, t], m["accentWall"], 0)]
    walls.append(box([-w - t / 2, h / 2, 0], [t, h, DEEP], m["plaster"], 0))
    walls.append(box([0, h / 2, d + t / 2], [WIDE + t * 2, h, t], m["plaster"], 0))
    dz, dw, dh = 1.2, 0.96, 2.1
    right = w + t / 2
    walls += [box([right, h / 2, (-d + dz - dw / 2) / 2], [t, h, dz - dw / 2 + d], m["plaster"], 0), box([right, h / 2, (d + dz + dw / 2) / 2], [t, h, d - dz - dw / 2], m["plaster"], 0), box([right, (h + dh) / 2, dz], [t, h - dh, dw], m["plaster"], 0)]
    flat(walls, "walls", 30)
    trim = []
    for s in (1, -1):
        trim.append(box([right - 0.01, dh / 2, dz + s * (dw / 2 + 0.03)], [t + 0.05, dh, 0.07], m["linen"], 0.006))
    trim.append(box([right - 0.01, dh + 0.035, dz], [t + 0.05, 0.07, dw + 0.13], m["linen"], 0.006))
    # Skirting along every wall, open at the door.
    trim += [box([0, 0.055, -d + 0.009], [WIDE - 0.05, 0.09, 0.018], m["linen"], 0.004), box([0, 0.055, d - 0.009], [WIDE - 0.05, 0.09, 0.018], m["linen"], 0.004), box([-w + 0.009, 0.055, 0], [0.018, 0.09, DEEP - 0.05], m["linen"], 0.004)]
    trim += [box([w - 0.009, 0.055, (-d + dz - dw / 2 - 0.09) / 2], [0.018, 0.09, dz - dw / 2 - 0.09 + d], m["linen"], 0.004), box([w - 0.009, 0.055, (d + dz + dw / 2 + 0.09) / 2], [0.018, 0.09, d - dz - dw / 2 - 0.09], m["linen"], 0.004)]
    # The dark stairs behind the door, and the night behind the window.
    trim += [box([w + 0.5, 1.05, dz], [0.02, 2.4, 1.8], m["trim"], 0), box([wx, wy, -d - 0.3], [ww + 0.6, wh + 0.5, 0.02], m["skylineDark"], 0)]
    for s in (1, -1):
        trim.append(box([wx + s * (ww / 2 - 0.025), wy, -d - 0.05], [0.05, wh, 0.07], m["linen"], 0.004))
    for y in (wy - wh / 2 + 0.025, wy + wh / 2 - 0.025):
        trim.append(box([wx, y, -d - 0.05], [ww - 0.1, 0.05, 0.068], m["linen"], 0.004))
    trim += [box([wx, wy, -d - 0.05], [0.045, wh - 0.1, 0.064], m["linen"], 0.004), box([wx, wy - wh / 2 - 0.02, -d + 0.03], [ww + 0.16, 0.04, 0.12], m["linen"], 0.006)]
    # The hose of the cooler goes out through a board in the open half.
    trim.append(box([wx + 0.3, wy - 0.33, -d - 0.05], [0.53, 0.42, 0.016], m["cardboard"], 0.002))
    # Paler wall where the pictures of Efe were, each with its nail.
    for x, y, z, a, b in ((-w, 1.62, 1.42, 0.42, 0.56), (-w, 1.7, 1.86, 0.28, 0.38)):
        trim.append(box([x + 0.001, y, z], [0.004, b, a], m["sheet"], 0))
        trim.append(rod([x, y + b / 2 - 0.04, z], [x + 0.022, y + b / 2 - 0.034, z], 0.004, m["steel"], 8))
    # Two lamps without a shade hang from their cables.
    for x, z in ((-0.7, 0.35), (1.5, 0.35)):
        trim += [rod([x, h - 0.36, z], [x, h, z], 0.006, m["plastic"]), loft([[h - 0.03, 0.05, 0.05], [h - 0.004, 0.055, 0.055]], m["linen"], 18), loft([[h - 0.42, 0.018, 0.018], [h - 0.35, 0.02, 0.02], [h - 0.34, 0.01, 0.01]], m["plastic"], 14), ball([x, h - 0.45, z], [0.036, 0.042, 0.036], m["panel"], 16, 10)]
        for part in trim[-3:-1]:
            move(part, lambda p: p + [x, 0, z])
    flat(trim, "trims", 35)


def fan(m, name, at, radius, blades=5):
    """Only what turns. It looks to +z."""
    parts = [move(loft([[-0.012, radius * 0.24, radius * 0.24], [0.012, radius * 0.24, radius * 0.24], [0.018, radius * 0.16, radius * 0.16]], m["plastic"], 18), lambda p: np.stack([p[:, 0], p[:, 2], p[:, 1]], 1))]
    for k in range(blades):
        a = k / blades * np.pi * 2
        rows = []
        for u in np.linspace(0.2, 0.94, 6):
            half = radius * (0.16 + 0.2 * u)
            sweep = a + u * 0.35
            out = np.array([np.cos(sweep), np.sin(sweep), 0]) * radius * u
            across = np.array([-np.sin(sweep), np.cos(sweep), 0]) * half
            lean = np.array([0, 0, radius * 0.1])
            rows.append(np.array([out + across + lean, out - across - lean, out - across - lean + [0, 0, 0.003], out + across + lean + [0, 0, 0.003]]))
        parts.append(tube(rows, m["glassPane"]))
    item = flat(parts, name, 40)
    return put(item, at)


def grille(m, at, radius, material, rings=4):
    """Wire rings and spokes in front of a fan."""
    a = np.append(circle(28), circle(28)[:2])
    parts = [along(np.stack([np.cos(a) * r, np.sin(a) * r, np.full(30, 0.0)], 1) + at, [0.0032] * 30, material, 6) for r in np.linspace(radius * 0.28, radius, rings)]
    for k in range(6):
        t = k / 6 * np.pi
        way = np.array([np.cos(t), np.sin(t), 0]) * radius
        parts.append(rod(at - way + [0, 0, -0.004], at + way + [0, 0, -0.004], 0.0026, material, 6))
    return parts


def rack(m, at, turn, units, seed, lights, open_top=False):
    """A cabinet with an open front. It stands on the floor and looks to +z before the turn."""
    rng = np.random.default_rng(seed)
    w, d = RACK
    base, high = 0.07, 0.07 + units * UNIT + 0.06
    parts = [box([0, high / 2 + 0.025, -d / 2 + 0.012], [w - 0.02, high - 0.08, 0.024], m["trim"], 0)]
    for s in (1, -1):
        parts.append(box([s * (w / 2 - 0.0125), high / 2 + 0.02, 0], [0.025, high - 0.06, d - 0.01], m["trim"], 0.004))
        parts.append(box([s * (w / 2 - 0.047), high / 2 + 0.02, d / 2 - 0.025], [0.046, high - 0.09, 0.02], m["metal"], 0.002))
        for z in (-d / 2 + 0.07, d / 2 - 0.07):
            parts.append(loft([[0.012, 0.026, 0.026], [0.03, 0.026, 0.026], [0.052, 0.014, 0.014]], m["plastic"], 14))
            move(parts[-1], lambda p: p + [s * (w / 2 - 0.07), 0, z])
    parts += [box([0, base - 0.012, 0], [w, 0.045, d], m["trim"], 0.006), box([0, high, 0], [w, 0.045, d], m["trim"], 0.008)]
    if not open_top:
        for k in range(5):
            parts.append(box([0, high + 0.0225, -0.2 + k * 0.09], [0.4, 0.008, 0.035], m["metal"], 0.002))
    face = d / 2 - 0.03
    inner = w - 0.14
    k = 0
    while k < units:
        tall = int(rng.choice([1, 1, 2, 2, 3])) if units - k >= 3 else 1
        y = base + 0.018 + (k + tall / 2) * UNIT
        h = tall * UNIT - 0.007
        parts.append(box([0, y, face - 0.3], [inner, h, 0.6], m["plastic" if rng.random() < 0.65 else "metal"], 0.004))
        front = face + 0.0
        for s in (1, -1):
            parts.append(rod([s * (inner / 2 - 0.018), y - h * 0.32, front + 0.012], [s * (inner / 2 - 0.018), y + h * 0.32, front + 0.012], 0.004, m["steel"], 8))
        style = rng.integers(3)
        if style == 0 or tall == 1:
            # Drives side by side.
            for x in np.linspace(-inner / 2 + 0.075, inner / 2 - 0.12, 6):
                parts.append(box([x, y, front + 0.003], [0.054, h * 0.74, 0.014], m["trim"], 0.002))
                lights[rng.integers(3)].append(box([x + 0.017, y - h * 0.24, front + 0.011], [0.009, 0.009, 0.005], m[LEDS[rng.choice(3, p=[0.62, 0.3, 0.08])]], 0))
        else:
            for n in range(int(h / 0.018)):
                parts.append(box([-0.025, y - h / 2 + 0.013 + n * 0.018, front + 0.002], [inner - 0.17, 0.007, 0.01], m["trim"], 0))
        for n in range(3):
            lights[rng.integers(3)].append(box([inner / 2 - 0.052, y - h * 0.3 + n * 0.02, front + 0.003], [0.012, 0.009, 0.012], m[LEDS[n]], 0))
        # A bar of light on the larger ones.
        if tall == 3:
            lights[rng.integers(3)].append(box([-0.025, y + h * 0.44, front + 0.003], [inner - 0.17, 0.007, 0.012], m["ledBlue"], 0))
        k += tall
    change = facing(turn, at)
    for part in parts:
        move(part, change)
    for group in lights:
        for part in group[getattr(rack, "done", {}).get(id(group), 0) :]:
            move(part, change)
    rack.done = {id(group): len(group) for group in lights}
    return parts, high + 0.0225


LEDS = ("ledBlue", "ledGreen", "ledAmber")


def cable(m, points, material, radius=0.008):
    """A cable that bends softly through its points."""
    points = np.array(points, float)
    t = np.linspace(0, len(points) - 1, len(points) * 9)
    path = np.stack([np.interp(t, range(len(points)), points[:, k]) for k in range(3)], 1)
    for _ in range(14):
        path[1:-1] = (path[:-2] + path[2:]) / 2 * 0.6 + path[1:-1] * 0.4
    return shade(along(path, [radius] * len(path), m[material], 8), 60)


def server_room(m):
    shell(m)
    lights = [[], [], []]
    d, w = DEEP / 2, WIDE / 2
    parts = []
    back = -d + RACK[1] / 2 + 0.07
    for k, x in enumerate((-1.62, -0.94)):
        cabinet, top = rack(m, [x, 0.012, back], 0, 20, 10 + k, lights)
        parts += cabinet
    for k, z in enumerate((-0.62, 0.06, 0.74)):
        cabinet, top = rack(m, [-w + RACK[1] / 2 + 0.07, 0.012, z], np.pi / 2, 20, 20 + k, lights)
        parts += cabinet
    # The low one in the middle runs hottest. Nothing is on it but the cat.
    x = 0.12
    cabinet, low = rack(m, [x, 0.012, back + 0.06], 0, 11, 31, lights, True)
    parts += cabinet
    low += 0.012
    flat(parts, "racks", 35)
    for k, group in enumerate(lights):
        flat(group, f"serverLights{k + 1}", 30)
    anchor("catPlace", [x, low, back + 0.08])

    put(sofa(m), [w - 0.52, 0.012, -0.72], -np.pi / 2)
    anchor("klodPlace", [w - 0.6, 0.012 + 0.455, -0.72])

    # A cooler on wheels blows at the servers, its hose leaves through the window.
    cx, cz = 1.05, -1.78
    parts = [box([cx, 0.44, cz], [0.42, 0.74, 0.34], m["linen"], 0.03), box([cx, 0.69, cz + 0.171], [0.34, 0.16, 0.012], m["plastic"], 0.003)]
    parts += [box([cx, 0.64 + n * 0.026, cz + 0.18], [0.32, 0.006, 0.02], m["linen"], 0.001) for n in range(5)]
    parts += [box([cx, 0.3, cz + 0.17], [0.3, 0.3, 0.008], m["metal"], 0.002), box([cx, 0.815, cz + 0.03], [0.2, 0.01, 0.12], m["plastic"], 0.002)]
    parts += [move(loft([[0.014, 0.02, 0.02], [0.05, 0.026, 0.026], [0.08, 0.014, 0.014]], m["plastic"], 12), lambda p, sx=sx, sz=sz: p + [cx + sx * 0.16, 0, cz + sz * 0.12]) for sx in (1, -1) for sz in (1, -1)]
    lights_on = [box([cx - 0.06 + n * 0.04, 0.822, cz + 0.06], [0.014, 0.006, 0.014], m["ledBlue"], 0) for n in range(4)]
    parts += lights_on
    t = np.linspace(0, 1, 60)
    way = np.array([[cx, 0.6, cz - 0.15], [cx + 0.02, 0.75, cz - 0.27], [cx + 0.35, 1.0, cz - 0.27], [1.85, 1.19, -d + 0.06], [1.85, 1.19, -d - 0.07]])
    path = np.stack([np.interp(t * 4, range(5), way[:, k]) for k in range(3)], 1)
    for _ in range(10):
        path[1:-1] = (path[:-2] + path[2:]) / 2
    parts.append(shade(along(path, 0.062 + 0.006 * np.sin(np.arange(60) * np.pi), m["linen"], 16), 20))
    flat(parts, "cooler", 35)

    # The fan from the kitchen helps as well as it can.
    fx, fz, fy = -0.62, 0.62, 1.12
    parts = [loft([[0.012, 0.19, 0.19], [0.032, 0.19, 0.19], [0.045, 0.06, 0.06], [0.1, 0.018, 0.018]], m["linen"], 28), rod([0, 0.08, 0], [0, fy - 0.02, 0], 0.013, m["steel"], 12), move(loft([[-0.09, 0.045, 0.045], [-0.07, 0.07, 0.07], [0.05, 0.075, 0.075], [0.07, 0.03, 0.03]], m["linen"], 20), lambda p: np.stack([p[:, 0], p[:, 2] + fy, p[:, 1] - 0.02], 1))]
    parts += grille(m, np.array([0, fy, 0.11]), 0.21, m["steel"], 6) + grille(m, np.array([0, fy, 0.055]), 0.21, m["steel"], 3)
    turn = np.pi + 0.25
    stand = flat(parts, "standFan", 40)
    put(stand, [fx, 0, fz], turn)
    blades = fan(m, "fanBlades", [0, fy, 0.082], 0.185, 4)
    blades.parent = stand

    # Everything ends in the one socket of the living room.
    parts = []
    sx, sz = 0.72, -0.62
    for n, (px, pz, a) in enumerate(((sx, sz, 0.25), (sx + 0.06, sz + 0.24, -0.12), (sx - 0.08, sz + 0.46, 0.35))):
        strip = [box([0, 0.032, 0], [0.34, 0.036, 0.06], m["linen"], 0.006)]
        strip += [box([-0.12 + k * 0.06, 0.0515, 0], [0.036, 0.006, 0.036], m["plastic"], 0.002) for k in range(5)]
        strip += [box([-0.12 + k * 0.06, 0.071, 0], [0.028, 0.04, 0.03], m["trim"], 0.004) for k in range(n % 2, 5, 1 + n % 2)]
        parts += [move(part, facing(a, [px, 0, pz])) for part in strip]
    floor = 0.022
    colors = ("cableBlue", "cableYellow", "plastic", "cableBlue", "plastic", "cableYellow")
    rng = np.random.default_rng(12)
    for n in range(6):
        # A bundle runs past the racks to the strips, one cable beside the other.
        off = (n - 2.5) * 0.02
        end = [(sx - 0.17, sx - 0.12, sx - 0.24)[n // 2], floor + 0.012, (sz + 0.04, sz + 0.22, sz + 0.51)[n // 2] + 0.02 * (n % 2)]
        parts.append(cable(m, [[-2.2, floor, 0.3 + off], [-1.75, floor, 0.28 + off], [-1.35 + off, floor, 0.05 + off], [-1.0 + off, floor, -0.45 + off], [-0.3, floor, -0.7 + off * 1.3], [0.2, floor, -0.5 + off * 1.3], end], colors[n], 0.0085))
    # The racks hang together over their tops.
    for n in range(3):
        top = 0.012 + 0.07 + 20 * UNIT + 0.06 + 0.032
        parts.append(cable(m, [[-1.55 + n * 0.05, top - 0.02, -1.6], [-1.5 + n * 0.05, top + 0.12, -1.55], [-1.28, top + 0.1 - n * 0.03, -1.5 + n * 0.05], [-1.06 - n * 0.05, top + 0.12, -1.55], [-1.0 - n * 0.05, top - 0.02, -1.6]], colors[n], 0.011))
    flat(parts, "cables", 45)

    # What the servers came in, and those that found no room yet.
    parts = []
    for n, (x, y, z, a, b, c, turn) in enumerate(((-2.2, 0.012, 1.72, 0.66, 0.42, 0.56, 0.06), (-2.22, 0.432, 1.7, 0.6, 0.3, 0.5, -0.1), (-1.5, 0.012, 1.83, 0.56, 0.34, 0.5, 0.16))):
        parts.append(box([x, y + b / 2, z], [a, b, c], m["cardboard"], 0.004, turn))
        parts.append(box([x, y + b / 2 + 0.0, z], [a + 0.003, b + 0.003, 0.05], m["tape"], 0, turn))
        parts += [move(box([-a * 0.25, b * 0.36, -c / 2 - 0.002], [0.13, 0.09, 0.003], m["label"], 0), facing(turn, [x, y, z]))]
    top = 0.012 + 0.34
    for n in range(3):
        parts.append(move(box([0, n * 0.092 + 0.044, 0], [0.48, 0.084, 0.44], m["plastic" if n % 2 else "metal"], 0.004), facing(0.16 - 0.12 * n, [-1.5, top, 1.83])))
        for k in range(6):
            parts.append(move(box([-0.18 + k * 0.066, n * 0.092 + 0.044, -0.222], [0.054, 0.06, 0.012], m["trim"], 0.002), facing(0.16 - 0.12 * n, [-1.5, top, 1.83])))
    flat(parts, "boxes", 30)

    # It is warm. The mercury has left the scale.
    tx, ty = 0.62, 1.62
    parts = [box([tx, ty, -d + 0.008], [0.12, 0.46, 0.016], m["wood"], 0.004), box([tx, ty + 0.02, -d + 0.019], [0.07, 0.36, 0.006], m["label"], 0.001), rod([tx, ty - 0.13, -d + 0.026], [tx, ty + 0.19, -d + 0.026], 0.0065, m["alarm"], 10), ball([tx, ty - 0.14, -d + 0.027], 0.015, m["alarm"], 14, 10)]
    parts += [box([tx + 0.02, ty - 0.1 + k * 0.032, -d + 0.0228], [0.012 + 0.008 * (k % 2 == 0), 0.003, 0.0014], m["plastic"], 0) for k in range(9)]
    flat(parts, "thermometer", 40)


def flat_front(m):
    """The windows of Klod in the front of homeFlat, a model of the old town. They lie in
    front of the dark ones. The origin is that of the house."""
    front, level = 5.0, 3.5 + 2 * 3.0
    panes = []
    parts = []
    for x, y, w, h in ((-3.1, level + 1.3, 1.7, 2.1), (0, level + 1.62, 1.35, 1.5), (3.1, level + 1.3, 1.7, 2.1)):
        panes.append(box([x, y, front + 0.124], [w - 0.02, h - 0.02, 0.012], m["serverLit"], 0))
        for s in (1, -1):
            parts.append(box([x + s * (w / 2 + 0.02), y, front + 0.12], [0.07, h + 0.1, 0.06], m["linen"], 0.004))
            parts.append(box([x, y + s * (h / 2 + 0.02), front + 0.12], [w - 0.03, 0.07, 0.056], m["linen"], 0.004))
        parts.append(box([x, y, front + 0.13], [0.06, h - 0.04, 0.05], m["linen"], 0.004))
        # Racks stand right behind the glass.
        for s in (1, -1):
            parts.append(box([x + s * w * 0.25, y - h * 0.12, front + 0.133], [w * 0.36, h * 0.72, 0.008], m["trim"], 0))
            for k in range(7):
                parts.append(box([x + s * w * 0.25, y - h * 0.42 + k * h * 0.1, front + 0.139], [w * 0.28, 0.018, 0.006], m[LEDS[(k + (s > 0)) % 2]], 0))
    flat(panes, "serverWindows", 30)
    # Coolers side by side under the window in the middle.
    for s in (1, -1):
        x, y = s * 0.47, level + 0.4
        parts += [box([x, y, front + 0.25], [0.84, 0.54, 0.3], m["linen"], 0.02), box([x, y - 0.29, front + 0.2], [0.7, 0.04, 0.36], m["metal"], 0.004)]
        parts += grille(m, np.array([x - 0.12, y, front + 0.412]), 0.22, m["steel"], 5)
        parts.append(move(loft([[-0.012, 0.225, 0.225], [0.002, 0.225, 0.225]], m["trim"], 28), lambda p: np.stack([p[:, 0] + x - 0.12, p[:, 2] + y, p[:, 1] + front + 0.401], 1)))
    # The bundle that feeds them comes down to a box beside the door.
    for n, color in enumerate(("plastic", "cableBlue", "plastic", "cableYellow")):
        x = 1.36 + n * 0.045
        parts.append(cable(m, [[1.0 + n * 0.03, level + 0.3 + n * 0.05, front + 0.3], [x - 0.02, level + 0.1, front + 0.27], [x, level - 0.8, front + 0.25], [x, 6.0, front + 0.25], [x, 3.6, front + 0.25], [x, 1.9, front + 0.2]], color, 0.018))
    for y in (8.2, 6.9, 5.4, 4.2, 2.6):
        parts.append(box([1.4275, y, front + 0.235], [0.24, 0.035, 0.09], m["steel"], 0.003))
        parts.append(box([1.4275, y, front + 0.1], [0.05, 0.03, 0.22], m["steel"], 0.003))
    parts += [box([1.4275, 1.6, front + 0.14], [0.36, 0.62, 0.24], m["metal"], 0.01), box([1.4275, 1.6, front + 0.265], [0.3, 0.54, 0.02], m["steel"], 0.004), ball([1.54, 1.6, front + 0.28], 0.014, m["plastic"], 10, 8)]
    flat(parts, "serverFront", 35)


SEAT = 0.48  # Metres up to the seat of the chair.
VEIL_SIZE = 1.15  # It covers most of the seat.


def veil(m):
    """A forgotten veil that lies the way a white cat would, on a chair of the wedding hall.
    The chair stands on its origin."""
    rng = np.random.default_rng(2)
    parts = [ball([0, 0.07, 0], [0.17, 0.075, 0.125], None), ball([-0.05, 0.11, -0.02], [0.1, 0.075, 0.09], None), ball([0.12, 0.09, 0.05], [0.075, 0.07, 0.07], None)]
    # The comb holds up two corners.
    for x, lean in ((0.085, -0.2), (0.155, 0.22)):
        parts.append(move(loft([[0, 0.036, 0.024], [0.04, 0.022, 0.015], [0.066, 0.006, 0.006]], None, 14), lambda p: np.stack([p[:, 0] + x + p[:, 1] * lean, p[:, 1] + 0.125, p[:, 2] + 0.05], 1)))
    cloth = fuse(parts, 0.007, m["veil"], 3)
    points = coords(cloth)
    # Folds that fall down, no two alike.
    around = np.arctan2(points[:, 0], points[:, 2]) + 0.5 * wrinkle(points, (7, 12, 7), 5)
    low = np.clip(1.25 - points[:, 1] / 0.13, 0.12, 1)
    fold = low * (0.0045 * np.sin(around * 17) + 0.004 * np.sin(around * 7 + 1)) + 0.009 * wrinkle(points, (13, 10, 13), 3)
    normals = to_game(np.array([vertex.normal[:] for vertex in cloth.data.vertices]))
    points = points + normals * fold[:, None]
    points[:, 1] = np.maximum(points[:, 1], 0.001)
    set_coords(cloth, points)
    parts = [shade(lighten(cloth, 4200), 50)]
    # Its end lies around it like a tail, with an edge of lace.
    t = np.linspace(0, 1, 40)
    a = -1.0 - t * 2.2
    far = 0.13 + 0.1 * smoothstep(0, 0.45, t)
    middle = np.stack([np.sin(a) * far, np.full(40, 0.004), np.cos(a) * far * 0.86], 1)
    out = np.stack([np.sin(a), np.zeros(40), np.cos(a)], 1)
    rows = []
    for k in range(40):
        half = 0.042 * np.sin(np.pi * (0.1 + 0.86 * t[k])) + 0.006
        u = np.linspace(-1, 1, 9)
        top = middle[k] + out[k] * (u * half)[:, None] + np.stack([np.zeros(9), 0.011 + 0.0055 * np.sin(u * 5 + k * 0.22), np.zeros(9)], 1)
        rows.append(np.concatenate([top, (top - [0, 0.003, 0])[::-1]]))
    parts.append(shade(tube(rows, m["veil"]), 60))
    for k in range(12, 39, 2):
        half = 0.042 * np.sin(np.pi * (0.1 + 0.86 * t[k])) + 0.008
        parts.append(ball(middle[k] + out[k] * half + [0, 0.013, 0], [0.008, 0.003, 0.008], m["linen"], 8, 5))
    # Flowers of cloth on the comb.
    for k in range(6):
        at = np.array([0.09 + k * 0.013, 0.139 - 0.0022 * (k - 2.5) ** 2 + 0.003 * (k % 2), 0.105 - 0.002 * abs(k - 2.5)])
        parts.append(ball(at, 0.0085, m["label" if k % 2 else "flowerB"], 9, 6))
    lying = join(parts, "veil")
    set_coords(lying, coords(lying) * VEIL_SIZE + [0, SEAT, 0.03])
    # The chair in its white cover with a golden ribbon.
    box([0, SEAT / 2, 0], [0.46, SEAT, 0.46], m["linen"], 0.025)
    box([0, SEAT + 0.24, -0.205], [0.46, 0.56, 0.07], m["linen"], 0.025)
    box([0, SEAT + 0.2, -0.205], [0.475, 0.12, 0.088], m["brass"], 0.012)


TYRE_WIDTH = 0.225


def flat_tyre(m, y, x=0.0, z=0.0):
    """A tyre with its rim, lying on its side at height y."""
    rings = [[0, 0.285], [0.012, 0.312], [0.035, 0.33], [TYRE_WIDTH - 0.035, 0.33], [TYRE_WIDTH - 0.012, 0.312], [TYRE_WIDTH, 0.285], [TYRE_WIDTH, 0.2], [TYRE_WIDTH - 0.02, 0.192]]
    around = move(loft([[up, r, r] for up, r in rings], m["rubber"], 40), lambda p: p + [x, y, z])
    rim = move(loft([[TYRE_WIDTH - 0.03, 0.18, 0.18], [TYRE_WIDTH - 0.006, 0.18, 0.18], [TYRE_WIDTH - 0.006, 0.165, 0.165], [TYRE_WIDTH - 0.012, 0.155, 0.155]], m["steel"], 40), lambda p: p + [x, y, z])
    return [shade(around, 35), shade(rim, 35)]


def polishing_cloth(m):
    """A fluffy cloth for the bonnet, curled up with its loop hanging out like a tail. It lies
    on two old tyres that stand on its origin."""
    rng = np.random.default_rng(6)
    core = fuse([ball([0, 0.062, 0], [0.145, 0.06, 0.11], None), ball([-0.045, 0.095, -0.01], [0.085, 0.05, 0.075], None), ball([0.09, 0.08, 0.035], [0.066, 0.06, 0.06], None)], 0.009, m["cloth"], 3)
    points, normals = coords(core), to_game(np.array([vertex.normal[:] for vertex in core.data.vertices]))
    parts = [shade(lighten(core, 1200), 180)]
    # Tufts all over it.
    chosen = []
    for k in rng.permutation(len(points)):
        if points[k, 1] > 0.012 and all(np.sum((points[k] - points[j]) ** 2) > 0.0135**2 for j in chosen):
            chosen.append(k)
    for k in chosen:
        way = normals[k] + rng.uniform(-0.45, 0.45, 3) + [0, -0.25, 0]
        way /= np.linalg.norm(way)
        root = points[k] - normals[k] * 0.004
        tip = root + way * rng.uniform(0.017, 0.025)
        tip[1] = max(tip[1], 0.006)
        # Thick soft yarn, round at its end.
        parts.append(shade(along([root, root * 0.35 + tip * 0.65 + normals[k] * 0.003, tip, tip + way * 0.004], [0.0066, 0.0074, 0.0062, 0.003], m["cloth" if rng.random() < 0.8 else "clothPale"], 6), 180))
    loop = [[-0.12, 0.03, 0.03], [-0.19, 0.008, 0.06], [-0.2, 0.0075, 0.13], [-0.12, 0.0075, 0.165], [-0.03, 0.0075, 0.14], [-0.01, 0.03, 0.06]]
    t = np.linspace(0, 5, 40)
    path = np.stack([np.interp(t, range(6), np.array(loop)[:, k]) for k in range(3)], 1)
    for _ in range(12):
        path[1:-1] = (path[:-2] + path[2:]) / 2
    parts.append(shade(along(path, [0.0125] * 40, m["clothPale"], 8, 0.55), 60))
    lying = join(parts, "polishingCloth")
    set_coords(lying, coords(lying) + [0, TYRE_WIDTH * 2 + 0.002, 0])
    join(flat_tyre(m, 0) + flat_tyre(m, TYRE_WIDTH + 0.001, 0.02, -0.015), "clothTyres")


PLACES = {"veil": veil, "polishingCloth": polishing_cloth, "serverRoom": server_room, "flatFront": flat_front}
