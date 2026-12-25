"""The places and props of the second chapter. build_set.py calls them.

A lying character sits on the anchor `patient` in the pose `recline`: the hips
are there, the legs point to +z and the raised backrest is behind."""
import bpy
import numpy as np
from shapes import *

HIP_HEIGHT = 0.77  # From the soles of a standing character to the seat.
BACK_ANGLE = np.radians(38)  # Of the raised backrest, away from upright.


def anchor(name, at):
    item = bpy.data.objects.new(name, None)
    item.empty_display_size = 0.05
    bpy.context.scene.collection.objects.link(item)
    item.location = (at[0], -at[2], at[1])
    return item


def flat(items, name, degrees=30):
    return shade(join(items, name), degrees)


def rod(start, end, radius, material, sides=8):
    return along([start, np.add(start, end) / 2, end], [radius] * 3, material, sides)


def bent(points, radius, material, rounds=2, sides=8):
    """A tube through the points with soft corners."""
    path = [np.asarray(p, float) for p in points]
    for _ in range(rounds):
        path = [path[0]] + [p for a, b in zip(path[:-1], path[1:]) for p in (a * 0.75 + b * 0.25, a * 0.25 + b * 0.75)] + [path[-1]]
    return along(path, [radius] * len(path), material, sides)


def tilted(item, hinge):
    """Turns a part modelled upright around the hinge of the backrest."""
    c, s = np.cos(BACK_ANGLE), np.sin(BACK_ANGLE)

    def change(p):
        y, z = p[:, 1], p[:, 2]
        return np.stack([p[:, 0], hinge[0] + y * c + z * s, hinge[1] - y * s + z * c], 1)

    return move(item, change)


def display(m, name, material, width, height, at):
    """A flat surface looking to +z that the game draws on."""
    w, h = width / 2, height / 2
    item = make([(-w, -h, 0), (w, -h, 0), (w, h, 0), (-w, h, 0)], [(0, 1, 2, 3)], m[material])
    uv = item.data.uv_layers.new(name="UVMap").data
    for loop in item.data.loops:
        x, _, y = item.data.vertices[loop.vertex_index].co
        uv[loop.index].uv = (x / width + 0.5, y / height + 0.5)
    if item.data.polygons[0].normal.y > 0:
        item.data.flip_normals()
    item.name = name
    return move(item, lambda p: p + at)


def castor(m, x, z, radius=0.06):
    parts = [
        shade(move(loft([[-0.014, radius * 0.9, radius * 0.9], [-0.011, radius, radius], [0.011, radius, radius], [0.014, radius * 0.9, radius * 0.9]], m["trim"], 20), lambda p: np.stack([p[:, 1], p[:, 0], p[:, 2]], 1)), 40),
        box([0, radius + 0.035, 0.0], [0.046, radius * 1.3, 0.05], m["steel"], 0.008),
    ]
    move(parts[0], lambda p: p + [0, radius, 0])
    return [move(part, lambda p: p + [x, 0, z]) for part in parts]


def cover(m, top, half, start, end, material, drop=0.16, seed=1):
    """A sheet over two legs, with the feet standing up at its end."""
    xs = np.linspace(-1, 1, 41)
    zs = np.linspace(start, end, 44)
    rows = []
    for z in zs:
        t = (z - start) / (end - start)
        across = xs * (half + drop)
        over = np.maximum(0, np.abs(across) - half)
        x = np.sign(across) * np.minimum(np.abs(across), half + 0.012)
        legs = np.interp(z, [start, start + 0.3, 0.55, 0.66, 0.74, 0.82, 0.9, end], [0.265, 0.24, 0.175, 0.215, 0.31, 0.32, 0.2, 0.02])
        apart = 0.1 + 0.035 * t
        wide = np.interp(z, [0.5, 0.72], [0.088, 0.105])
        ridge = np.maximum(np.exp(-(((x - apart) / wide) ** 4)), np.exp(-(((x + apart) / wide) ** 4)))
        sag = np.maximum(ridge, 0.86 * np.exp(-((x / 0.13) ** 4)))
        # Over the lap the clothes underneath are one round shape.
        sag = np.maximum(sag, smoothstep(start + 0.62, start + 0.3, z) * np.exp(-((x / 0.25) ** 6)))
        y = top + 0.012 + legs * sag * smoothstep(half, half - 0.08, np.abs(x)) - over
        rows.append(np.stack([x, y, np.full(len(xs), z)], 1))
    grid = np.array(rows)
    points = grid.reshape(-1, 3)
    fold = wrinkle(points, (9, 5, 7), seed) * 0.016 + wrinkle(points, (22, 6, 5), seed + 4) * 0.006
    points[:, 1] += np.maximum(fold, -0.004) * (points[:, 1] > top)
    n = len(xs)
    faces = [(i * n + j, i * n + j + 1, (i + 1) * n + j + 1, (i + 1) * n + j) for i in range(len(zs) - 1) for j in range(n - 1)]
    item = make(points, faces, material)
    smooth(item, 2)
    # The outside faces up, the thickness grows inward.
    if sum(polygon.normal.z for polygon in item.data.polygons) < 0:
        item.data.flip_normals()
    modify(item, "SOLIDIFY", thickness=0.008, offset=-1)
    return shade(item, 60)


def bedding(m, top, half, hip, foot, thick, sheet):
    """Mattress, raised backrest, pillow and cover. Returns the hinge of the back."""
    hinge = (top - thick, hip - 0.13)
    lower = box([0, top - thick / 2, (hip - 0.11 + foot) / 2], [half * 2, thick, foot - hip + 0.11], m["mattress"], 0.03)
    length = 0.82
    upper = tilted(box([0, length / 2, thick / 2], [half * 2, length, thick], m["mattress"], 0.03), hinge)
    linen = tilted(box([0, length / 2 + 0.02, thick + 0.004], [half * 2 - 0.05, length - 0.1, 0.014], m["linen"], 0.006), hinge)
    pillow = box([0, 0, 0], [0.46, 0.27, 0.12], None, 0.05)
    pillow = shade(lighten(fuse([pillow], 0.013, m["linen"], 9), 900), 180)
    move(pillow, lambda p: p * np.stack([np.ones(len(p)), np.ones(len(p)), 1 - 0.35 * np.clip(np.abs(p[:, 0]) / 0.23, 0, 1) ** 3], 1) + [0, length - 0.17, thick + 0.062])
    tilted(pillow, hinge)
    join([shade(lower, 40), shade(upper, 40), shade(linen, 40), pillow], "mattress")
    legs = cover(m, top, half, hip + 0.02, foot + 0.01, sheet)
    legs.name = "cover"
    anchor("patient", [0, top - HIP_HEIGHT, hip])
    return hinge


def stretcher(m):
    """Rolls along with the patient: +z is the foot end."""
    top, half, hip = 0.84, 0.31, -0.18
    hinge = bedding(m, top, half, hip, 0.88, 0.09, m["linen"])
    frame = [box([0, top - 0.115, 0.0], [half * 2 + 0.03, 0.035, 1.78], m["steel"], 0.01)]
    for side in (1, -1):
        x = side * (half - 0.03)
        # Crossed legs like those of an ambulance stretcher.
        frame.append(rod([x, top - 0.13, 0.68], [x, 0.2, -0.62], 0.016, m["steel"]))
        frame.append(rod([x - side * 0.045, top - 0.13, -0.68], [x - side * 0.045, 0.2, 0.62], 0.016, m["steel"]))
        frame.append(rod([x - side * 0.02, 0.19, -0.74], [x - side * 0.02, 0.19, 0.74], 0.018, m["steel"]))
        for z in (-0.72, 0.72):
            frame += castor(m, x - side * 0.02, z, 0.068)
        rail_x = side * (half + 0.035)
        frame.append(bent([[rail_x, top - 0.12, -0.02], [rail_x, top + 0.17, -0.02], [rail_x, top + 0.17, 0.62], [rail_x, top - 0.12, 0.62]], 0.012, m["steel"], 2))
        for z in (0.2, 0.41):
            frame.append(rod([rail_x, top - 0.11, z], [rail_x, top + 0.165, z], 0.008, m["steel"]))
        # The backrest leans on a strut.
        frame.append(rod([side * 0.2, top - 0.12, -0.72], [side * 0.2, hinge[0] + 0.42 * np.cos(BACK_ANGLE) - 0.01, hinge[1] - 0.42 * np.sin(BACK_ANGLE) - 0.02], 0.011, m["steel"]))
    for z in (-0.6, 0.6):
        frame.append(rod([-half + 0.05, 0.19, z], [half - 0.05, 0.19, z], 0.014, m["steel"]))
    # Handles at both ends.
    frame.append(bent([[-0.24, top - 0.11, 0.86], [-0.24, top - 0.06, 1.04], [0.24, top - 0.06, 1.04], [0.24, top - 0.11, 0.86]], 0.014, m["trim"], 2))
    frame.append(bent([[-0.24, top - 0.11, -0.86], [-0.24, top + 0.06, -1.06], [0.24, top + 0.06, -1.06], [0.24, top - 0.11, -0.86]], 0.014, m["trim"], 2))
    flat(frame, "frame")
    anchor("handleLeft", [0.17, top + 0.06, -1.05])
    anchor("handleRight", [-0.17, top + 0.06, -1.05])


def phone(m):
    """Held at the origin. The screen looks to +z and is drawn by the game."""
    parts = [box([0, 0, 0], [0.076, 0.158, 0.0092], m["trim"], 0.0035)]
    parts.append(box([0.021, 0.055, -0.0052], [0.026, 0.03, 0.0026], m["metal"], 0.001))
    for y in (0.062, 0.048):
        parts.append(move(loft([[0, 0.0045, 0.0045], [0.0012, 0.004, 0.004]], m["glassDark"], 12), lambda p, y=y: np.stack([p[:, 0] + 0.021, p[:, 2] + y, -0.0065 - p[:, 1]], 1)))
    flat(parts, "case", 40)
    display(m, "phoneScreen", "glassDark", 0.069, 0.149, [0, 0, 0.0064])


WIDE = 1.55  # Half the corridor.
TALL = 2.75


def floor(m, x0, x1, z0, z1, size=0.62):
    tiles = []
    nx, nz = round((x1 - x0) / size), round((z1 - z0) / size)
    sx, sz = (x1 - x0) / nx, (z1 - z0) / nz
    for i in range(nx):
        for k in range(nz):
            tiles.append(box([x0 + (i + 0.5) * sx, -0.02, z0 + (k + 0.5) * sz], [sx - 0.006, 0.04, sz - 0.006], m["tile"] if (i + k) % 2 else m["tileDark"], 0.003))
    tiles.append(box([(x0 + x1) / 2, -0.035, (z0 + z1) / 2], [x1 - x0, 0.05, z1 - z0], m["metal"], 0))
    return tiles


def lamp(m, x, z, wide, long):
    return [box([x, TALL - 0.02, z], [wide + 0.08, 0.05, long + 0.08], m["steel"], 0.008), box([x, TALL - 0.047, z], [wide, 0.012, long], m["panel"], 0.002)]


def wall_z(m, x, side, z0, z1):
    """A side wall with a coloured band and a handrail. `side` points into the room."""
    middle, long = (z0 + z1) / 2, z1 - z0
    parts = [box([x - side * 0.05, TALL / 2, middle], [0.1, TALL, long], m["wall"], 0)]
    parts.append(box([x + side * 0.004, 0.6, middle], [0.012, 0.9, long], m["wallBand"], 0))
    parts.append(box([x + side * 0.008, 0.07, middle], [0.02, 0.14, long], m["trim"], 0.004))
    parts.append(box([x + side * 0.007, 1.07, middle], [0.018, 0.04, long], m["steel"], 0.004))
    return parts


def handrail(m, x, side, z0, z1):
    parts = [rod([x + side * 0.085, 0.93, z0], [x + side * 0.085, 0.93, z1], 0.021, m["wood"], 12)]
    for z in np.linspace(z0 + 0.15, z1 - 0.15, max(2, round((z1 - z0) / 1.1))):
        parts.append(rod([x + side * 0.005, 0.9, z], [x + side * 0.085, 0.925, z], 0.009, m["steel"]))
    return parts


def side_door(m, x, side, z, number):
    """A closed room door in a side wall."""
    parts = [box([x + side * 0.014, 1.05, z], [0.032, 2.1, 1.0], m["steel"], 0.006), box([x + side * 0.024, 1.035, z], [0.04, 2.03, 0.88], m["door"], 0.006)]
    parts.append(box([x + side * 0.043, 1.5, z + 0.2], [0.008, 0.6, 0.16], m["glassDark"], 0.003))
    parts.append(rod([x + side * 0.045, 1.0, z - 0.33], [x + side * 0.095, 1.0, z - 0.33], 0.011, m["steel"]))
    parts.append(rod([x + side * 0.092, 1.0, z - 0.345], [x + side * 0.092, 1.0, z - 0.2], 0.011, m["steel"]))
    parts.append(box([x + side * 0.02, 1.62, z + 0.68], [0.012, 0.16, 0.2], m["wallBand"], 0.003))
    # The room number as dots, readable in every language.
    for k in range(number):
        parts.append(ball([x + side * 0.027, 1.62, z + 0.68 - (k - (number - 1) / 2) * 0.05], [0.004, 0.014, 0.014], m["linen"], 10, 6))
    return parts


def waiting_chairs(m, x, side, z, count):
    parts = [rod([x + side * 0.36, 0.36, z - 0.3], [x + side * 0.36, 0.36, z + (count - 1) * 0.56 + 0.3], 0.02, m["steel"])]
    for k in range(count):
        at = z + k * 0.56
        seat = [[0.13, 0.86], [0.16, 0.62], [0.19, 0.46], [0.26, 0.425], [0.42, 0.42], [0.58, 0.44], [0.62, 0.42]]
        rows = [np.array([[x + side * d, y, at + w] for d, y in seat] + [[x + side * (d + 0.004), y - 0.022, at + w] for d, y in seat[::-1]]) for w in np.linspace(-0.24, 0.24, 7)]
        parts.append(shade(tube(rows, m["seat"]), 50))
    for at in (z - 0.12, z + (count - 1) * 0.56 + 0.12):
        parts.append(rod([x + side * 0.36, 0.36, at], [x + side * 0.36, 0.02, at], 0.018, m["steel"]))
        parts.append(rod([x + side * 0.14, 0.018, at], [x + side * 0.6, 0.018, at], 0.016, m["steel"]))
    return parts


def leaf(m, name, hinge_x, side, z):
    """One half of the swing doors, turned by the game around its hinge."""
    wide, tall = 1.02, 2.12
    parts = [box([side * wide / 2, tall / 2 + 0.01, 0], [wide - 0.012, tall, 0.05], m["door"], 0.006)]
    for face in (0.029, -0.029):
        parts.append(box([side * wide / 2, 0.28, face], [wide - 0.08, 0.42, 0.006], m["steel"], 0.002))
        parts.append(box([side * wide / 2, 1.03, face], [wide - 0.08, 0.14, 0.006], m["steel"], 0.002))
        parts.append(move(shade(loft([[-0.004, 0.17, 0.17], [0.004, 0.17, 0.17]], m["steel"], 28), 40), lambda p, f=face: np.stack([p[:, 0] + side * wide * 0.55, p[:, 2] + 1.55, p[:, 1] + f], 1)))
        parts.append(move(shade(loft([[-0.002, 0.143, 0.143], [0.002, 0.143, 0.143]], m["glassPane"], 28), 40), lambda p, f=face: np.stack([p[:, 0] + side * wide * 0.55, p[:, 2] + 1.55, p[:, 1] + f * 1.18], 1)))
    item = flat(parts, name)
    item.location = (hinge_x, -z, 0)
    return item


def hospital(m):
    """The corridor: the stretcher comes from +z and leaves through the swing doors at -z."""
    z0, z1 = -7.0, 5.0
    shell = floor(m, -WIDE, WIDE, z0 - 3.1, z1)
    shell += wall_z(m, WIDE, -1, z0 - 3.1, z1) + wall_z(m, -WIDE, 1, z0 - 3.1, z1)
    shell.append(box([0, TALL + 0.05, (z0 - 3.1 + z1) / 2], [WIDE * 2 + 0.2, 0.1, z1 - z0 + 3.1], m["ceiling"], 0))
    for z in np.arange(z0 + 1.2, z1, 2.4):
        shell += lamp(m, 0, z, 0.5, 1.25)
    shell += lamp(m, 0, z0 - 1.7, 0.5, 1.25)
    for z in (z1 + 0.05, z0 - 3.15):
        shell.append(box([0, TALL / 2, z], [WIDE * 2 + 0.2, TALL, 0.1], m["wall"], 0))
    # The frame of the swing doors.
    for side in (1, -1):
        shell.append(box([side * (WIDE + 1.05) / 2, TALL / 2, z0], [WIDE - 1.05, TALL, 0.16], m["wall"], 0))
        shell.append(box([side * 1.06, 1.08, z0], [0.05, 2.16, 0.2], m["steel"], 0.006))
    shell.append(box([0, (TALL + 2.18) / 2, z0], [2.1, TALL - 2.18, 0.16], m["wall"], 0))
    shell.append(box([0, 2.165, z0], [2.2, 0.05, 0.21], m["steel"], 0.006))
    flat(shell, "corridor")
    leaf(m, "doorLeft", 1.033, -1, z0)
    leaf(m, "doorRight", -1.033, 1, z0)

    # The words are written by the game in the language of the player.
    flat([box([0, 2.45, z0 + 0.12], [1.3, 0.3, 0.09], m["trim"], 0.01)], "signCase")
    display(m, "sign", "alarm", 1.22, 0.22, [0, 2.45, z0 + 0.171])

    things = []
    things += handrail(m, WIDE, -1, -6.4, -3.75) + handrail(m, WIDE, -1, -2.05, 0.0)
    things += handrail(m, -WIDE, 1, -6.4, -5.15) + handrail(m, -WIDE, 1, -3.45, -0.9)
    things += side_door(m, WIDE, -1, -2.9, 1) + side_door(m, -WIDE, 1, -4.3, 2) + side_door(m, -WIDE, 1, 3.6, 3)
    things += waiting_chairs(m, WIDE, -1, 0.75, 4)
    # Noticeboard, clock, sanitiser and a fire extinguisher.
    things += [box([-WIDE + 0.02, 1.62, 1.1], [0.04, 0.8, 1.2], m["wood"], 0.008), box([-WIDE + 0.043, 1.62, 1.1], [0.008, 0.72, 1.12], m["cork"], 0.002)]
    rng = np.random.default_rng(5)
    for z, y, w, h, color in ((0.72, 1.75, 0.2, 0.28, "linen"), (1.0, 1.68, 0.24, 0.32, "wallBand"), (1.31, 1.78, 0.2, 0.26, "linen"), (1.33, 1.43, 0.26, 0.18, "awningA"), (0.8, 1.42, 0.24, 0.17, "paper")):
        things.append(box([-WIDE + 0.0495, y, z], [0.003, h, w], m[color], 0))
        things.append(ball([-WIDE + 0.053, y + h * 0.42, z + rng.uniform(-0.02, 0.02)], 0.008, m["alarm"], 8, 5))
    clock = [loft([[0, 0.16, 0.16], [0.03, 0.16, 0.16], [0.035, 0.15, 0.15]], m["trim"], 28), loft([[0.034, 0.14, 0.14], [0.037, 0.14, 0.14]], m["linen"], 28)]
    clock += [box([0, 0.04, 0.045], [0.012, 0.004, 0.09], m["trim"], 0), box([0.035, 0.0445, 0], [0.07, 0.004, 0.014], m["trim"], 0)]
    for part in clock:
        things.append(move(part, lambda p: np.stack([WIDE - p[:, 1], p[:, 2] + 2.2, p[:, 0] + 1.6], 1)))
    things += [box([WIDE - 0.05, 1.25, -1.5], [0.1, 0.24, 0.12], m["linen"], 0.015), box([WIDE - 0.075, 1.1, -1.5], [0.05, 0.05, 0.07], m["steel"], 0.008)]
    body = loft([[0.32, 0.066, 0.066], [0.33, 0.075, 0.075], [0.68, 0.075, 0.075], [0.75, 0.045, 0.045], [0.78, 0.025, 0.025]], m["alarm"], 18)
    things.append(shade(move(body, lambda p: p + [-WIDE + 0.13, 0, 2.3]), 45))
    things += [box([-WIDE + 0.13, 0.81, 2.3], [0.03, 0.05, 0.11], m["trim"], 0.005), box([-WIDE + 0.035, 0.6, 2.3], [0.045, 0.1, 0.12], m["steel"], 0.004)]
    things.append(bent([[-WIDE + 0.13, 0.79, 2.34], [-WIDE + 0.17, 0.72, 2.42], [-WIDE + 0.17, 0.5, 2.41]], 0.011, m["trim"], 2))
    flat(things, "fittings")


def ward(m):
    """A room with one bed. The head end is at -z, the window on the right."""
    x0, x1, z0, z1 = -2.6, 2.4, -1.75, 3.1
    shell = floor(m, x0, x1, z0, z1)
    shell += [box([(x0 + x1) / 2, TALL / 2, z0 - 0.05], [x1 - x0 + 0.2, TALL, 0.1], m["wall"], 0), box([(x0 + x1) / 2, 0.6, z0 + 0.004], [x1 - x0, 0.9, 0.012], m["wallBand"], 0)]
    shell += [box([(x0 + x1) / 2, 0.07, z0 + 0.008], [x1 - x0, 0.14, 0.02], m["trim"], 0.004), box([(x0 + x1) / 2, 1.07, z0 + 0.007], [x1 - x0, 0.04, 0.018], m["steel"], 0.004)]
    shell += wall_z(m, x1, -1, z0, z1)
    # The wall with the window.
    w0, w1, low, high = -0.6, 1.5, 1.12, 2.3
    for y0, y1, a, b in ((0, low, z0, z1), (high, TALL, z0, z1), (low, high, z0, w0), (low, high, w1, z1)):
        shell.append(box([x0 - 0.05, (y0 + y1) / 2, (a + b) / 2], [0.1, y1 - y0, b - a], m["wall"], 0))
    shell += [box([x0 + 0.004, 0.6, (z0 + z1) / 2], [0.012, 0.9, z1 - z0], m["wallBand"], 0), box([x0 + 0.008, 0.07, (z0 + z1) / 2], [0.02, 0.14, z1 - z0], m["trim"], 0.004)]
    shell += [box([(x0 + x1) / 2, TALL + 0.05, (z0 + z1) / 2], [x1 - x0 + 0.2, 0.1, z1 - z0], m["ceiling"], 0)]
    shell += lamp(m, 0, 0.7, 1.25, 0.5)
    flat(shell, "room")

    window = [box([x0 - 0.03, (low + high) / 2, (w0 + w1) / 2], [0.012, high - low, w1 - w0], m["glassDark"], 0)]
    for y in (low, high):
        window.append(box([x0 - 0.01, y, (w0 + w1) / 2], [0.09, 0.05, w1 - w0 + 0.1], m["steel"], 0.006))
    for z in (w0, (w0 + w1) / 2, w1):
        window.append(box([x0 - 0.01, (low + high) / 2, z], [0.07, high - low, 0.05], m["steel"], 0.006))
    window.append(box([x0 + 0.075, low - 0.045, (w0 + w1) / 2], [0.15, 0.03, w1 - w0 + 0.2], m["wood"], 0.006))
    # Half open blinds.
    for y in np.arange(1.78, high, 0.055):
        slat = box([0, 0, 0], [0.045, 0.003, w1 - w0 + 0.02], m["linen"], 0)
        window.append(move(slat, lambda p, y=y: np.stack([p[:, 0] * 0.75 - p[:, 1] + x0 + 0.075, p[:, 0] * 0.66 + p[:, 1] + y, p[:, 2] + (w0 + w1) / 2], 1)))
    window.append(box([x0 + 0.075, high + 0.03, (w0 + w1) / 2], [0.06, 0.05, w1 - w0 + 0.06], m["steel"], 0.006))
    flat(window, "window")

    top, half, hip = 0.66, 0.44, -0.35
    hinge = bedding(m, top, half, hip, 0.92, 0.14, m["blanket"])
    bed = [box([0, top - 0.175, -0.12], [half * 2 + 0.04, 0.05, 2.14], m["steel"], 0.012)]
    for z, tall in ((-1.24, 1.12), (1.0, 0.86)):
        bed.append(box([0, tall - 0.2, z], [half * 2 - 0.02, 0.4, 0.024], m["door"], 0.01))
        bed.append(bent([[-half, 0.14, z], [-half, tall + 0.03, z], [half, tall + 0.03, z], [half, 0.14, z]], 0.019, m["steel"], 2, 10))
        for side in (1, -1):
            bed += castor(m, side * half, z, 0.06)
    for side in (1, -1):
        x = side * (half + 0.045)
        bed.append(bent([[x, top - 0.18, 0.02], [x, top + 0.2, 0.02], [x, top + 0.2, 0.66], [x, top - 0.18, 0.66]], 0.013, m["steel"], 2))
        bed.append(rod([x, top + 0.04, 0.03], [x, top + 0.04, 0.65], 0.009, m["steel"]))
        bed.append(rod([side * 0.26, top - 0.18, -0.98], [side * 0.26, hinge[0] + 0.5 * np.cos(BACK_ANGLE) - 0.012, hinge[1] - 0.5 * np.sin(BACK_ANGLE) - 0.02], 0.013, m["steel"]))
    flat(bed, "bed")

    # Monitor on a stand. The curve is drawn by the game on `monitorScreen`.
    at = np.array([1.05, 0, -1.2])
    stand = [rod(at + [0, 0.1, 0], at + [0, 1.32, 0], 0.018, m["steel"], 12), box(at + [0, 1.52, 0.02], [0.46, 0.36, 0.09], m["linen"], 0.02), box(at + [0, 1.535, 0.066], [0.39, 0.27, 0.006], m["trim"], 0.003)]
    for a in np.arange(5) / 5 * np.pi * 2:
        foot = at + [np.sin(a) * 0.25, 0.09, np.cos(a) * 0.25]
        stand.append(rod(at + [0, 0.12, 0], foot, 0.013, m["steel"]))
        stand += castor(m, foot[0], foot[2], 0.035)
    for k in range(4):
        stand.append(ball(at + [-0.12 + k * 0.05, 1.372, 0.066], [0.011, 0.011, 0.006], m["alarm"] if k == 0 else m["steel"], 10, 6))
    flat(stand, "monitor")
    display(m, "monitorScreen", "glassDark", 0.36, 0.24, at + [0, 1.535, 0.071])

    # Drip stand.
    at = np.array([-0.98, 0, -0.95])
    drip = [rod(at + [0, 0.08, 0], at + [0, 1.95, 0], 0.011, m["steel"], 10), bent([at + [-0.12, 1.99, 0], at + [-0.12, 1.93, 0], at + [0.12, 1.93, 0], at + [0.12, 1.99, 0]], 0.007, m["steel"], 2)]
    for a in np.arange(5) / 5 * np.pi * 2 + 0.3:
        foot = at + [np.sin(a) * 0.23, 0.075, np.cos(a) * 0.23]
        drip.append(rod(at + [0, 0.1, 0], foot, 0.01, m["steel"]))
        drip += castor(m, foot[0], foot[2], 0.028)
    bag = loft([[1.6, 0.012, 0.01], [1.63, 0.05, 0.016], [1.68, 0.06, 0.022], [1.82, 0.058, 0.02], [1.87, 0.045, 0.008]], m["fluid"], 20, 3)
    drip.append(shade(move(bag, lambda p: p + at + [0.12, 0, 0]), 50))
    drip.append(rod(at + [0.12, 1.865, 0], at + [0.12, 1.94, 0], 0.004, m["steel"]))
    drip.append(bent([at + [0.12, 1.6, 0], at + [0.13, 1.1, 0.05], at + [0.3, 0.92, 0.2], at + [0.44, 0.98, 0.44]], 0.004, m["fluid"], 3, 6))
    flat(drip, "drip")

    # Bedside cabinet with a vase that still waits for flowers.
    x, z = 0.98, -0.42
    cabinet = [box([x, 0.4, z], [0.46, 0.68, 0.44], m["linen"], 0.012), box([x, 0.755, z], [0.5, 0.03, 0.48], m["wood"], 0.008)]
    for y in (0.62, 0.4, 0.18):
        cabinet += [box([x, y, z + 0.222], [0.42, 0.19, 0.012], m["door"], 0.005), box([x, y + 0.045, z + 0.237], [0.13, 0.014, 0.02], m["steel"], 0.004)]
    cabinet += [part for dx in (0.18, -0.18) for dz in (0.17, -0.17) for part in castor(m, x + dx, z + dz, 0.025)]
    vase = loft([[0.771, 0.034, 0.034], [0.79, 0.046, 0.046], [0.85, 0.052, 0.052], [0.92, 0.034, 0.034], [0.96, 0.03, 0.03], [0.985, 0.038, 0.038]], m["bottleA"], 22, top=False)
    modify(vase, "SOLIDIFY", thickness=0.004, offset=-1)
    cabinet.append(shade(move(vase, lambda p: p + [x - 0.12, 0, z + 0.05]), 60))
    glass = loft([[0.771, 0.026, 0.026], [0.86, 0.031, 0.031]], m["fluid"], 18)
    cabinet.append(shade(move(glass, lambda p: p + [x + 0.13, 0, z + 0.1]), 50))
    flat(cabinet, "cabinet")
    anchor("vase", [x - 0.12, 0.83, z + 0.05])
    flat(waiting_chairs(m, x1, -1, 1.1, 2), "chairs")


def entrance(m):
    """The front of the hospital, looking to +z. The road ends before it."""
    rng = np.random.default_rng(9)
    half, tall, deep = 13.0, 9.6, 7.0
    front = 0.0
    house = [box([0, tall / 2, front - deep / 2], [half * 2, tall, deep], m["facade"], 0.03), box([0, tall + 0.15, front - deep / 2], [half * 2 + 0.4, 0.3, deep + 0.4], m["facadeDark"], 0.03)]
    house.append(box([0, 0.2, front - deep / 2 + 0.05], [half * 2 + 0.06, 0.6, deep], m["facadeDark"], 0.02))
    for x in np.arange(-half, half + 0.1, 3.25):
        low = 3.9 if abs(x) < 1 else 0.05  # The middle one ends above the canopy.
        house.append(box([x, (tall - 0.01 + low) / 2, front + 0.06], [0.32, tall - 0.01 - low, 0.16], m["facadeDark"], 0.02))
    for floor_ in (3.75, 6.75):
        house.append(box([0, floor_, front + 0.05], [half * 2, 0.26, 0.14], m["facadeDark"], 0.02))
    flat(house, "house")
    windows = []
    for y in (2.2, 5.25, 8.2):
        for k in range(8):
            x = -half + 1.625 + k * 3.25
            if y < 3 and abs(x) < 3.3:
                continue
            for dx in (-0.67, 0.67):
                lit = rng.random() < 0.42
                windows.append(box([x + dx, y, front + 0.012], [1.2, 1.55, 0.05], m["windowLit"] if lit else m["glassDark"], 0))
                if lit and rng.random() < 0.6:
                    windows.append(box([x + dx, y + 0.45, front + 0.041], [1.18, 0.62, 0.012], m["linen"], 0))
            windows.append(box([x, y, front + 0.05], [0.09, 1.62, 0.09], m["steel"], 0.01))
            windows.append(box([x, y - 0.81, front + 0.09], [2.7, 0.08, 0.18], m["steel"], 0.01))
    flat(windows, "windows")

    # The lit hall behind the glass doors.
    hall = [box([0, 1.55, front + 0.02], [5.6, 3.0, 0.06], m["windowLit"], 0)]
    for x in (-2.8, -1.4, 0.0, 1.4, 2.8):
        hall.append(box([x, 1.55, front + 0.09], [0.09, 3.0, 0.1], m["steel"], 0.01))
    hall += [box([0, 3.05, front + 0.09], [5.7, 0.12, 0.12], m["steel"], 0.01), box([0, 2.3, front + 0.085], [5.6, 0.07, 0.08], m["steel"], 0.01)]
    for x in (-0.16, 0.16):
        hall.append(rod([x, 0.8, front + 0.17], [x, 1.5, front + 0.17], 0.02, m["steel"]))
    flat(hall, "hall")

    canopy = [box([0, 3.72, front + 3.1], [9.0, 0.42, 6.0], m["facade"], 0.04), box([0, 3.5, front + 3.1], [8.7, 0.03, 5.7], m["facadeDark"], 0.005)]
    for x in (-4.0, 4.0):
        canopy.append(move(loft([[0.13, 0.17, 0.17], [3.5, 0.17, 0.17]], m["steel"], 20), lambda p, x=x: p + [x, 0, front + 5.4]))
        canopy.append(box([x, 0.2, front + 5.4], [0.62, 0.4, 0.62], m["stone"], 0.03))
    for x in (-2.4, 0, 2.4):
        for z in (1.6, 4.4):
            canopy.append(box([x, 3.478, front + z], [1.1, 0.02, 0.34], m["panel"], 0.002))
    canopy += [box([0, 0.06, front + 1.5], [9.0, 0.12, 3.0], m["stone"], 0.03)]
    flat(canopy, "canopy")
    # The word on it is written by the game in the language of the player.
    board = [box([0, 4.36, front + 6.02], [5.2, 0.86, 0.16], m["trim"], 0.02)]
    flat(board, "board")
    display(m, "entranceSign", "alarm", 5.0, 0.7, [0, 4.36, front + 6.108])

    planters = []
    for side in (1, -1):
        for x in (6.4, 9.6):
            planters.append(box([side * x, 0.24, front + 1.3], [2.6, 0.48, 0.8], m["stone"], 0.03))
    flat(planters, "planters")
    for i, x in enumerate((-9.6, -6.4, 6.4, 9.6)):
        r = np.random.default_rng(i + 20)
        balls = [ball(np.array([x, 0.72, front + 1.3]) + r.uniform(-1, 1, 3) * [0.85, 0.12, 0.12], r.uniform(0.26, 0.38), None, 10, 7) for _ in range(11)]
        bush = shade(lighten(fuse(balls, 0.06, m["leaves"], 1), 600), 5)
        bush.name = f"bush{i}"


PLACES = {"stretcher": stretcher, "phone": phone, "hospital": hospital, "ward": ward, "entrance": entrance}
