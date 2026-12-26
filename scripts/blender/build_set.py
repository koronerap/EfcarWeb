"""Creates the first version of the places and props of the story.

blender --background --python scripts/blender/build_set.py -- cafe

Like the characters, an existing .blend file is never replaced by accident."""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
from cat import PLACES as CAT  # noqa: E402
from hospital import PLACES  # noqa: E402
from moving import PLACES as MOVING
from office import PLACES as OFFICE  # noqa: E402
from server_flat import PLACES as SERVERS  # noqa: E402
from shapes import *  # noqa: E402,F403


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


def chair(m, at, turn):
    parts = [
        loft([[0.45, 0.19, 0.19], [0.455, 0.2, 0.2], [0.475, 0.2, 0.2], [0.48, 0.19, 0.19]], m["wood"], 20, 3),
    ]
    for x in (-0.15, 0.15):
        parts.append(along([[x * 1.2, 0, 0.19], [x, 0.45, 0.15]], [0.011, 0.011], m["metal"], 8))
        parts.append(along([[x * 1.2, 0, -0.21], [x, 0.45, -0.16], [x * 1.05, 0.7, -0.2], [x * 0.9, 0.86, -0.23]], [0.011] * 4, m["metal"], 8))
    parts.append(along([[x, 0.82 + 0.05 * np.cos(x / 0.16 * np.pi / 2), -0.225] for x in np.linspace(-0.15, 0.15, 9)], [0.032] * 9, m["wood"], 8, 0.3))
    parts.append(rod([-0.155, 0.66, -0.193], [0.155, 0.66, -0.193], 0.009, m["metal"]))
    item = flat(parts, "chair")
    c, s = np.cos(turn), np.sin(turn)
    return move(item, lambda p: np.stack([p[:, 0] * c + p[:, 2] * s, p[:, 1], -p[:, 0] * s + p[:, 2] * c], 1) + at)


def bush(m, center, size, seed):
    rng = np.random.default_rng(seed)
    balls = [ball(center + rng.uniform(-1, 1, 3) * size * [0.6, 0.35, 0.5], size * rng.uniform(0.42, 0.62), None, 10, 7) for _ in range(9)]
    item = fuse(balls, 0.03, m["leaves"], 1)
    return shade(lighten(item, 420), 5)


DECK = 0.15


def cafe(m):
    rng = np.random.default_rng(4)
    # Wooden terrace.
    planks = [box([rng.uniform(-0.01, 0.01), DECK - 0.02, z], [9, 0.04, 0.285], m["wood"] if i % 3 else m["woodDark"], 0.006) for i, z in enumerate(np.arange(-2.85, 2.9, 0.3))]
    planks.append(box([0, 0.055, 0], [8.9, 0.11, 5.86], m["trim"], 0))
    planks.append(box([0, 0.045, 3.22], [2.2, 0.09, 0.36], m["wood"], 0.008))
    flat(planks, "deck")

    # Harbour wall between the land and the sea.
    blocks = [box([x, 0.2, -3.42 + rng.uniform(-0.015, 0.015)], [1.46, 0.4 + rng.uniform(-0.02, 0.02), 0.5], m["stone"], 0.03) for x in np.arange(-60, 60.1, 1.5)]
    flat(blocks, "harbour")

    rail = []
    for x in np.linspace(-4.35, 4.35, 7):
        rail.append(box([x, DECK + 0.48, -2.83], [0.07, 0.96, 0.07], m["woodDark"], 0.008))
        rail.append(ball([x, DECK + 1.0, -2.83], 0.05, m["metal"], 10, 6))
    rail.append(box([0, DECK + 0.9, -2.83], [8.75, 0.05, 0.09], m["wood"], 0.008))
    for y in (0.3, 0.6):
        for a, b in zip(np.linspace(-4.35, 4.35, 7)[:-1], np.linspace(-4.35, 4.35, 7)[1:]):
            t = np.linspace(0, 1, 7)
            rail.append(along(np.stack([a + (b - a) * t, DECK + y - 0.05 * np.sin(np.pi * t), np.full(7, -2.83)], 1), [0.012] * 7, m["rope"], 6))
    flat(rail, "railing")

    # Light strings between four poles.
    tops = [np.array([x, 3.0, z]) for x, z in ((-4.3, -2.7), (4.3, -2.7), (4.3, 2.7), (-4.3, 2.7))]
    poles, bulbs = [], []
    for top in tops:
        poles.append(rod([top[0], DECK, top[2]], top + [0, 0.06, 0], 0.035, m["metal"]))
        poles.append(ball(top + [0, 0.08, 0], 0.05, m["metal"], 10, 6))
    for a, b, sag in ((0, 1, 0.45), (1, 2, 0.35), (2, 3, 0.45), (3, 0, 0.35), (0, 2, 0.55), (1, 3, 0.7)):
        t = np.linspace(0, 1, 25)
        line = tops[a] + (tops[b] - tops[a]) * t[:, None] - np.array([0, 1, 0]) * (4 * sag * t * (1 - t))[:, None]
        poles.append(along(line, [0.007] * 25, m["trim"], 5))
        for k in range(2, 24, 2):
            poles.append(ball(line[k] - [0, 0.025, 0], [0.013, 0.022, 0.013], m["trim"], 8, 4))
            bulbs.append(ball(line[k] - [0, 0.068, 0], [0.028, 0.036, 0.028], m["bulb"], 10, 7))
    flat(poles, "poles")
    shade(join(bulbs, "bulbs"), 180)

    # Table for two, already set.
    table = [
        loft([[DECK + 0.7, 0.4, 0.4], [DECK + 0.705, 0.42, 0.42], [DECK + 0.735, 0.42, 0.42], [DECK + 0.74, 0.41, 0.41]], m["wood"], 28),
        loft([[DECK, 0.24, 0.24], [DECK + 0.03, 0.22, 0.22], [DECK + 0.05, 0.04, 0.04], [DECK + 0.69, 0.035, 0.035], [DECK + 0.7, 0.12, 0.12]], m["metal"], 20),
    ]
    top = DECK + 0.741
    for x, z in ((-0.2, 0.1), (0.21, -0.08)):
        table.append(loft([[top, 0.05, 0.05], [top + 0.004, 0.075, 0.075], [top + 0.012, 0.08, 0.08], [top + 0.0125, 0.05, 0.05]], m["china"], 20))
        cup = loft([[top + 0.014, 0.026, 0.026], [top + 0.03, 0.036, 0.036], [top + 0.075, 0.042, 0.042]], m["china"], 18, top=False)
        table += [cup, loft([[top + 0.0145, 0.02, 0.02], [top + 0.066, 0.0385, 0.0385]], m["coffee"], 18)]
        table.append(along([[x_ + 0.036, y_ + top, 0] for x_, y_ in ((0, 0.062), (0.016, 0.066), (0.026, 0.05), (0.018, 0.034), (-0.003, 0.03))], [0.005] * 5, m["china"], 6))
        for part in table[-4:]:
            move(part, lambda p, x=x, z=z: p + [x, 0, z])
    table.append(loft([[top, 0.03, 0.03], [top + 0.05, 0.034, 0.034]], m["china"], 14))
    table.append(ball([0.0, top + 0.066, 0.0], [0.008, 0.017, 0.008], m["bulb"], 8, 6))
    move(flat(table, "table", 40), lambda p: p + [0, 0, 0.1])
    chair(m, [0.86, DECK, 0.3], -np.pi / 2 - 0.5)
    chair(m, [-0.88, DECK, 0.25], np.pi / 2 + 0.35)

    # Kiosk with a striped awning.
    kiosk = [
        box([3.62, DECK + 0.52, -0.8], [0.5, 1.04, 2.6], m["paint"], 0.015), box([3.6, DECK + 1.07, -0.8], [0.66, 0.06, 2.75], m["wood"], 0.012),
        box([4.32, DECK + 1.2, -0.8], [0.12, 2.4, 2.7], m["paint"], 0.015), box([4.17, DECK + 1.45, -0.8], [0.22, 0.03, 2.4], m["wood"], 0.005), box([4.17, DECK + 1.85, -0.8], [0.22, 0.03, 2.4], m["wood"], 0.005),
    ]
    for z in np.linspace(-1.85, 0.25, 8):
        kiosk.append(box([3.365, DECK + 0.52, z], [0.02, 0.86, 0.2], m["woodDark"], 0.004))
    for shelf in (1.466, 1.866):
        for z in np.arange(-1.85, 0.3, 0.17):
            h = rng.uniform(0.14, 0.24)
            r = rng.uniform(0.028, 0.042)
            color = m[["bottleA", "bottleB", "china"][rng.integers(3)]]
            y = DECK + shelf
            kiosk.append(move(loft([[y, r, r], [y + h * 0.6, r, r], [y + h * 0.78, r * 0.38, r * 0.38], [y + h, r * 0.4, r * 0.4]], color, 10), lambda p, z=z: p + [4.17, 0, z + rng.uniform(-0.02, 0.02)]))
    for i, z in enumerate(np.linspace(-2.1, 0.5, 13)):
        z0, z1 = z - 0.108, z + 0.108
        path = [[4.36, DECK + 2.52, 0], [3.9, DECK + 2.42, 0], [3.2, DECK + 2.14, 0], [3.17, DECK + 1.96, 0]]
        rows = [[np.array(p) + [0, d, e] for p in path] for d, e in ((0, z0), (0, z1), (-0.02, z1), (-0.02, z0))]
        kiosk.append(tube([np.array([rows[k][j] for k in range(4)]) for j in range(4)], m["awningA"] if i % 2 else m["awningB"]))
    kiosk += [rod([3.25, DECK, z], [3.25, DECK + 2.12, z], 0.022, m["metal"]) for z in (-2.12, 0.52)]
    kiosk.append(loft([[DECK + 1.1, 0.13, 0.2], [DECK + 1.42, 0.13, 0.2], [DECK + 1.46, 0.1, 0.17]], m["metal"], 12, 4))
    move(kiosk[-1], lambda p: p + [3.6, 0, -1.6])
    flat(kiosk, "kiosk")

    for i, (x, z) in enumerate(((-3.7, 2.55), (3.7, 2.55), (-4.0, -2.2))):
        flat([box([x, DECK + 0.19, z], [0.95, 0.38, 0.4], m["woodDark"], 0.015)], "planter")
        bush(m, np.array([x, DECK + 0.5, z]), np.array([0.62, 0.42, 0.3]), i)

    # Presentation easel. The pages are drawn by the game and hang from the anchor.
    e = np.array([-0.35, DECK, -1.62])
    hinge = 1.78
    easel = [
        rod(e + [-0.4, 0, 0.1], e + [-0.1, 1.86, -0.19], 0.016, m["metal"]), rod(e + [0.4, 0, 0.1], e + [0.1, 1.86, -0.19], 0.016, m["metal"]), rod(e + [0, 0, -0.65], e + [0, 1.8, -0.2], 0.016, m["metal"]),
        box(e + [0, 1.72, -0.1], [0.3, 0.03, 0.17], m["metal"], 0.006),
        box(e + [0, 1.36, 0.0], [1.06, 0.84, 0.018], m["wood"], 0.004), box(e + [0, hinge - 0.01, 0.0], [1.08, 0.05, 0.05], m["metal"], 0.008), box(e + [0, 0.935, 0.03], [1.0, 0.02, 0.07], m["metal"], 0.004),
    ]
    flat(easel, "easel")
    anchor("pages", e + [0, hinge - 0.036, 0.013])


def flower(center, direction, radius, material, rng):
    direction = np.array(direction, float) / np.linalg.norm(direction)
    side = np.cross(direction, [0.3, 0.2, 1])
    side /= np.linalg.norm(side)
    other = np.cross(direction, side)
    parts = [ball(center, radius * 0.5, material, 8, 6)]
    for ring, (count, out, up, size) in enumerate(((3, 0.34, 0.28, 0.46), (5, 0.62, 0.12, 0.56), (6, 0.9, -0.16, 0.58))):
        for k in range(count):
            a = k / count * np.pi * 2 + ring * 0.6
            spoke = np.cos(a) * side + np.sin(a) * other
            tangent = -np.sin(a) * side + np.cos(a) * other
            petal = ball([0, 0, 0], 1, material, 8, 5)
            tilt = direction * (0.9 - ring * 0.25) + spoke * (0.3 + ring * 0.25)
            tilt /= np.linalg.norm(tilt)
            thin = np.cross(tangent, tilt)
            basis = np.stack([tangent * size, tilt * size * 1.05, thin * 0.16]) * radius
            parts.append(move(petal, lambda p, b=basis, c=center + (spoke * out + direction * up) * radius: p @ b + c))
    return parts


def bouquet(m):
    """Held at the origin, the flowers point up."""
    rng = np.random.default_rng(3)
    a = circle(40)
    rows = []
    for y, r, wave in ((-0.13, 0.02, 0), (-0.1, 0.028, 0.002), (0.0, 0.026, 0.002), (0.06, 0.05, 0.004), (0.15, 0.1, 0.008), (0.215, 0.135, 0.016)):
        radius = r + wave * np.sin(a * 9)
        rows.append(np.stack([np.cos(a) * radius, y + wave * 1.2 * np.sin(a * 5 + 1), np.sin(a) * radius], 1))
    inner = [row * [0.955, 1, 0.955] for row in rows[::-1][:-1]]
    parts = [shade(tube(rows + inner, m["paper"]), 25)]
    parts.append(shade(loft([[-0.02, 0.026, 0.026], [-0.018, 0.033, 0.033], [0.016, 0.034, 0.034], [0.018, 0.027, 0.027]], m["ribbon"], 20), 30))
    for side in (1, -1):
        parts.append(shade(along([[0, 0, 0.033], [side * 0.03, 0.022, 0.045], [side * 0.055, 0.004, 0.04], [side * 0.03, -0.01, 0.042], [0, 0, 0.034]], [0.005, 0.012, 0.013, 0.01, 0.004], m["ribbon"], 8, 0.35), 40))
    spots = [(0, 0.235, 0)] + [(np.cos(t) * 0.062, 0.222, np.sin(t) * 0.062) for t in np.arange(5) / 5 * np.pi * 2] + [(np.cos(t) * 0.112, 0.196, np.sin(t) * 0.112) for t in np.arange(8) / 8 * np.pi * 2 + 0.3]
    for i, (x, y, z) in enumerate(spots):
        flowers = flower(np.array([x, y + rng.uniform(-0.008, 0.012), z]), [x * 4, 1, z * 4], 0.035, m[["flowerA", "flowerB", "flowerC"][i % 3]], rng)
        parts.append(shade(join(flowers), 60))
    for t in np.arange(9) / 9 * np.pi * 2:
        out = np.array([np.cos(t), 0, np.sin(t)])
        parts.append(shade(along([out * 0.06 + [0, 0.15, 0], out * 0.12 + [0, 0.21, 0], out * 0.165 + [0, 0.24, 0]], [0.012, 0.022, 0.003], m["leaves"], 6, 0.2), 30))
    join(parts, "bouquet")


def interior(m):
    """The inside of the car, in the car's own coordinates: +z is forward and the
    driver sits on the left, +x."""
    def seat(x):
        parts = [box([x, 0.34, -0.08], [0.47, 0.16, 0.5], None, 0.05)]
        for side in (1, -1):
            parts.append(box([x + side * 0.215, 0.39, -0.06], [0.085, 0.15, 0.48], None, 0.03))
            bolster = box([side * 0.205, 0.3, 0.035], [0.08, 0.46, 0.13], None, 0.03)
            parts.append(move(bolster, lambda p: lean(p, x)))
        parts.append(move(box([0, 0.33, 0], [0.44, 0.62, 0.12], None, 0.04), lambda p: lean(p, x)))
        parts.append(move(box([0, 0.72, 0.01], [0.25, 0.16, 0.1], None, 0.04), lambda p: lean(p, x)))
        item = fuse(parts, 0.012, m["leather"], 6)
        for k in range(1, 5):
            # Stitched channels across the backrest.
            y = 0.12 + k * 0.105
            stitch = along([[u, y, 0.063 + 0.004] for u in np.linspace(-0.14, 0.14, 7)], [0.005] * 7, m["stitch"], 6)
            move(stitch, lambda p: lean(p, x))
            seams.append(shade(stitch, 60))
        return shade(lighten(item, 2600), 180)

    def lean(p, x):
        t = np.radians(-14)
        y, z = p[:, 1], p[:, 2]
        return np.stack([p[:, 0] + x, 0.4 + y * np.cos(t) - z * np.sin(t) * -1 * -1, -0.3 + y * np.sin(t) + z * np.cos(t)], 1)

    seams = []
    join([seat(0.36), seat(-0.36), *seams], "seats")

    cabin = []
    profile = [(0.55, 0.42), (0.5, 0.62), (0.52, 0.76), (0.6, 0.84), (0.95, 0.86), (0.98, 0.42)]
    cabin.append(tube([np.array([[x, y, z] for z, y in profile]) for x in np.linspace(-0.76, 0.76, 9)], m["dash"]))
    cabin.append(box([-0.36, 0.64, 0.505], [0.42, 0.14, 0.02], m["trim"], 0.008))
    cabin.append(box([-0.36, 0.69, 0.492], [0.1, 0.014, 0.012], m["metal"], 0.003))
    cabin.append(box([0.0, 0.42, 0.12], [0.2, 0.2, 0.9], m["dash"], 0.03))
    cabin.append(rod([0, 0.5, 0.2], [0, 0.63, 0.22], 0.01, m["metal"]))
    cabin.append(ball([0, 0.65, 0.222], 0.03, m["leather"], 14, 8))
    cabin.append(along([[0.36, 0.87, 0.58], [0.36, 0.89, 0.64], [0.36, 0.86, 0.74]], [0.15, 0.17, 0.12], m["dash"], 16, 0.35))
    for side in (1, -1):
        cabin.append(box([side * 0.79, 0.62, -0.05], [0.06, 0.48, 1.9], m["dash"], 0.02))
        cabin.append(box([side * 0.745, 0.68, 0.0], [0.06, 0.05, 0.5], m["leather"], 0.015))
        # Pillars and roof edge.
        cabin.append(rod([side * 0.76, 0.84, 0.92], [side * 0.6, 1.3, 0.12], 0.03, m["paint"]))
        cabin.append(rod([side * 0.6, 1.3, 0.12], [side * 0.6, 1.3, -0.85], 0.03, m["paint"]))
        cabin.append(rod([side * 0.6, 1.3, -0.62], [side * 0.77, 0.84, -0.72], 0.04, m["paint"]))
        cabin.append(rod([side * 0.6, 1.3, -0.85], [side * 0.74, 0.86, -1.6], 0.035, m["paint"]))
    cabin.append(box([0, 1.325, -0.37], [1.22, 0.03, 1.02], m["lining"], 0.01))
    cabin.append(rod([-0.6, 1.3, 0.12], [0.6, 1.3, 0.12], 0.028, m["paint"]))
    cabin.append(box([0, 0.72, -1.28], [1.5, 0.3, 0.66], m["dash"], 0.03))
    cabin.append(box([0, 0.5, -0.78], [1.46, 0.6, 0.06], m["dash"], 0.02))
    hood = tube([np.array([[x, 0.8, z], [x, 0.84 + 0.02 * (1 - (x / 0.8) ** 2) - (z - 1) * 0.13, z]]) for x in np.linspace(-0.82, 0.82, 2) for z in (1.0,)][:0] or [np.array([[-0.84, 0.83 - (z - 1) * 0.13, z], [0, 0.86 - (z - 1) * 0.13, z], [0.84, 0.83 - (z - 1) * 0.13, z], [0.84, 0.5, z], [-0.84, 0.5, z]]) for z in (0.98, 1.5, 2.05)], m["paint"])
    cabin.append(hood)
    cabin.append(rod([0.36, 0.76, 0.22], [0.36, 0.7, 0.54], 0.03, m["trim"]))
    flat(cabin, "cabin")

    radio = [box([0, 0.7, 0.505], [0.19, 0.07, 0.012], m["trim"], 0.004), box([0, 0.704, 0.497], [0.11, 0.03, 0.006], m["screen"], 0.002)]
    radio += [move(loft([[0, 0.012, 0.012], [0.016, 0.01, 0.01]], m["metal"], 12), lambda p, x=x: np.stack([p[:, 0] + x, p[:, 2] + 0.704, 0.499 - p[:, 1]], 1)) for x in (-0.076, 0.076)]
    flat(radio, "radio", 40)

    # Steering wheel, turned by the game around its own axis.
    a = np.linspace(0, np.pi * 2, 41)
    wheel = [shade(along([[np.cos(t) * 0.165, np.sin(t) * 0.165, 0] for t in a], [0.0145] * 41, m["leather"], 10), 180)]
    wheel.append(shade(move(loft([[-0.02, 0.05, 0.05], [0, 0.052, 0.052], [0.012, 0.04, 0.04]], m["trim"], 20), lambda p: np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1)), 40))
    for t in (0.1, np.pi - 0.1, -np.pi / 2):
        wheel.append(shade(along([[np.cos(t) * r, np.sin(t) * r, 0] for r in (0.03, 0.1, 0.16)], [0.02, 0.014, 0.014], m["metal"], 8, 0.4), 40))
    wheel = join(wheel, "wheel")
    wheel.location = (0.36, -0.2, 0.77)
    wheel.rotation_euler = (np.radians(24), 0, 0)  # Looks up at the driver.

    # The seat belt goes around the flowers.
    belt = [[-0.69, 1.08, -0.655], [-0.55, 0.9, -0.22], [-0.49, 0.8, -0.075], [-0.43, 0.71, -0.01], [-0.36, 0.62, -0.015], [-0.25, 0.53, -0.06], [-0.125, 0.455, -0.14]]
    lap = [[-0.61, 0.42, -0.2], [-0.52, 0.47, -0.09], [-0.42, 0.525, -0.055], [-0.32, 0.525, -0.055], [-0.21, 0.485, -0.09], [-0.125, 0.45, -0.14]]
    straps = [shade(along(path, [0.023] * len(path), m["belt"], 8, 0.09), 40) for path in (belt, lap)]
    straps.append(box([-0.118, 0.445, -0.145], [0.045, 0.07, 0.03], m["trim"], 0.006))
    straps.append(box([-0.118, 0.468, -0.128], [0.028, 0.02, 0.006], m["ribbon"], 0.002))
    join(straps, "belt")
    anchor("seatedFlowers", [-0.36, 0.56, -0.15])
    for add in INTERIOR_EXTRAS.values():
        add(m)


GLASS = np.radians(29.9)  # The windscreen leans back this far from lying flat.


def wiper(m, name, x):
    """Lies along +x at the foot of the windscreen. The game turns it around its
    own upward axis, which stands square on the glass."""
    blade = [box([0.27, 0.012, 0.0], [0.4, 0.012, 0.008], m["trim"], 0.002), rod([0, 0.026, 0.02], [0.27, 0.026, 0.004], 0.006, m["trim"])]
    blade.append(box([0.27, 0.02, 0.002], [0.05, 0.018, 0.014], m["trim"], 0.003))
    blade.append(shade(loft([[0, 0.016, 0.016], [0.03, 0.014, 0.014], [0.036, 0.008, 0.008]], m["trim"], 12), 40))
    item = join(blade, name)
    item.location = (x, -0.93, 0.874)
    item.rotation_euler = (GLASS, 0, 0)


def phone_holder(m):
    """A cradle on the dashboard. The phone goes on the anchor `phoneSeat`."""
    turn = np.radians(-160)  # Toward the driver.
    lean = np.radians(-12)

    def place(p):
        y, z = p[:, 1] * np.cos(lean) - p[:, 2] * np.sin(lean), p[:, 1] * np.sin(lean) + p[:, 2] * np.cos(lean)
        x = p[:, 0]
        return np.stack([x * np.cos(turn) + z * np.sin(turn), y + 0.93, -x * np.sin(turn) + z * np.cos(turn) + 0.53], 1)

    # Behind and below the phone, which is 8 cm wide and 16 cm tall.
    parts = [move(box(at, size, m["trim"], 0.003), place) for at, size in (([0, -0.042, -0.017], [0.06, 0.098, 0.016]), ([0, -0.088, -0.004], [0.05, 0.012, 0.034]), ([0, -0.081, 0.0145], [0.05, 0.02, 0.006]))]
    parts.append(rod([-0.006, 0.9, 0.55], [-0.012, 0.8, 0.6], 0.011, m["trim"]))
    parts.append(move(loft([[-0.012, 0.03, 0.03], [0.006, 0.026, 0.026]], m["trim"], 16), lambda p: np.stack([p[:, 0] - 0.012, p[:, 1] * 0.7 + p[:, 2] * 0.7 + 0.822, p[:, 2] * 0.7 - p[:, 1] * 0.7 + 0.584], 1)))
    flat(parts, "phoneHolder", 40)
    seat = anchor("phoneSeat", [0, 0.93, 0.53])
    seat.rotation_euler = (lean, 0, turn)
    seat.rotation_mode = "XYZ"


def part_box(m):
    """A small parcel. It stands on the origin."""
    parts = [box([0, 0.06, 0], [0.2, 0.12, 0.15], m["cardboard"], 0.004)]
    # The tape goes around it, a little proud of the cardboard.
    parts.append(box([0, 0.06, 0], [0.034, 0.123, 0.153], m["tape"], 0.003))
    parts.append(box([0.062, 0.1205, 0.02], [0.052, 0.003, 0.07], m["label"], 0.001))
    flat(parts, "partBox", 35)


def file(m):
    """An open folder with papers, seen by whoever stands behind -z. Held at the origin."""
    parts = []
    for side in (1, -1):
        turn = side * np.radians(9)
        lean = lambda p, t=turn: np.stack([p[:, 0] * np.cos(t), p[:, 1] + np.abs(p[:, 0]) * np.sin(abs(t)), p[:, 2]], 1)
        parts.append(move(box([side * 0.115, 0.0, 0.0], [0.224, 0.005, 0.31], m["file"], 0.002), lean))
        parts.append(move(box([side * 0.112, 0.006, 0.0], [0.2, 0.006, 0.285], m["sheet"], 0.001), lean))
    parts.append(box([0, -0.001, 0], [0.012, 0.007, 0.31], m["file"], 0.002))
    flat(parts, "file", 35)


def durum(m):
    """A wrap with one bite taken out of it. The hand holds it at the origin."""
    a = circle(20)
    ring = lambda y, r, bump=0.0: np.stack([np.cos(a) * r, np.full(20, y) + bump, np.sin(a) * r], 1)
    # The paper ends in a torn edge and is twisted together at the bottom.
    torn = 0.006 * np.sin(a * 5) + 0.003 * np.sin(a * 9 + 1)
    paper = tube([ring(-0.105, 0.007), ring(-0.092, 0.006), ring(-0.078, 0.018), ring(-0.04, 0.0245), ring(0.02, 0.0285), ring(0.052, 0.0298, torn), ring(0.05, 0.0268, torn), ring(0.02, 0.0262)], m["wrapPaper"])
    bitten = -0.016 * np.exp(-((np.cos(a) - 0.6) ** 2 + (np.sin(a) - 0.6) ** 2) / 0.5)
    bread = tube([ring(-0.02, 0.024), ring(0.05, 0.0262), ring(0.1, 0.0272, bitten), ring(0.104, 0.0255, bitten), ring(0.098, 0.0222, bitten), ring(0.09, 0.02, bitten)], m["wrapBread"])
    parts = [shade(paper, 40), shade(bread, 60)]
    rng = np.random.default_rng(5)
    for k in range(17):
        t, r = k * 2.4, 0.0042 * np.sqrt(k)
        at = np.array([np.cos(t) * r, 0.098 - 0.55 * max(0, np.cos(t) * r + np.sin(t) * r) + rng.uniform(0, 0.005), np.sin(t) * r])
        parts.append(shade(ball(at, rng.uniform(0.005, 0.0075, 3), m[("wrapMeat", "wrapMeat", "wrapSalad", "wrapTomato")[k % 4]], 8, 6), 60))
    for y in (-0.03, 0.0):
        band = [ring(y + d, np.interp(y + d, [-0.04, 0.02, 0.052], [0.0245, 0.0285, 0.0298]) + o) for d, o in ((-0.004, 0.0003), (-0.004, 0.0012), (0.004, 0.0012), (0.004, 0.0003))]
        parts.append(shade(tube(band, m["ribbon"]), 40))
    flat(parts, "durum", 40)


def doner_knife(m):
    """The long knife of the kebab man. The hand holds it at the origin, the tip is at +z."""
    blade_x = 0.0011
    outline = [(0.055, 0.012), (0.2, 0.013), (0.33, 0.011), (0.375, 0.002), (0.385, -0.006), (0.34, -0.0145), (0.2, -0.017), (0.055, -0.017)]
    rows = []
    for z in np.linspace(0.055, 0.384, 28):
        top = np.interp(z, [p[0] for p in outline[:5]], [p[1] for p in outline[:5]])
        low = np.interp(z, [p[0] for p in outline[:3:-1]], [p[1] for p in outline[:3:-1]])
        # The back is thick, the edge sharp.
        rows.append(np.array([[-blade_x, top, z], [blade_x, top, z], [blade_x, (top + low) / 2, z], [0.0002, low, z], [-0.0002, low, z], [-blade_x, (top + low) / 2, z]]))
    parts = [shade(tube(rows, m["steel"]), 25)]
    grip = [[-0.062, 0.0085, 0.013], [-0.058, 0.0115, 0.017], [-0.03, 0.0105, 0.0145], [0.01, 0.0112, 0.0155], [0.045, 0.0105, 0.015], [0.052, 0.0085, 0.012]]
    parts.append(move(loft(grip, m["wood"], 16, 2.6), lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], 1)))
    parts.append(box([0, -0.0015, 0.054], [0.019, 0.033, 0.006], m["metal"], 0.002))
    for z in (-0.035, 0.0, 0.032):
        parts.append(move(loft([[-0.0118, 0.0032, 0.0032], [0.0118, 0.0032, 0.0032]], m["metal"], 10), lambda p, z=z: np.stack([p[:, 1], p[:, 0], p[:, 2] + z], 1)))
    flat(parts, "donerKnife", 35)


def hunting_rifle(m):
    """The old gun of Rifat, with two barrels. The hand holds it at the origin, it points to +z."""
    along_z = lambda item, x=0.0, y=0.0: move(item, lambda p: np.stack([p[:, 0] + x, p[:, 2] + y, p[:, 1]], 1))
    parts = []
    for side in (1, -1):
        # Open at the end, so that one sees into the barrels.
        parts.append(shade(along_z(loft([[0.13, 0.0135, 0.0135], [0.3, 0.0125, 0.0125], [0.74, 0.0112, 0.0112], [0.742, 0.0125, 0.0125], [0.757, 0.0125, 0.0125], [0.757, 0.0088, 0.0088], [0.7, 0.0086, 0.0086]], m["gunSteel"], 20), side * 0.0125, 0.036), 35))
        parts.append(shade(along([[side * 0.009, 0.045, 0.045], [side * 0.0105, 0.06, 0.034], [side * 0.012, 0.066, 0.02]], [0.0042, 0.0036, 0.003], m["metal"], 8), 40))
    parts.append(box([0, 0.049, 0.4505], [0.006, 0.005, 0.609], m["gunSteel"], 0.001))
    parts.append(shade(along_z(loft([[0.742, 0.0032, 0.0032], [0.748, 0.0032, 0.0032]], m["brass"], 10), 0, 0.053), 40))
    parts.append(box([0, 0.026, 0.09], [0.047, 0.05, 0.1], m["metal"], 0.006))
    for side in (1, -1):
        parts.append(shade(move(loft([[0.0225, 0.006, 0.006], [0.0252, 0.006, 0.006]], m["brass"], 14), lambda p, s=side: np.stack([p[:, 1] * s, p[:, 0] * s + 0.028, p[:, 2] + 0.1], 1)), 40))
    # The wood under the barrels, and the stock: thin where the hand goes, high at the shoulder.
    parts.append(shade(along_z(loft([[0.139, 0.021, 0.015], [0.16, 0.0225, 0.0175], [0.3, 0.021, 0.016], [0.375, 0.017, 0.012], [0.385, 0.011, 0.007]], m["wood"], 22, 2.6), 0, 0.0145), 40))
    rows = []
    for z, half, middle, tall in ((0.044, 0.019, 0.022, 0.022), (0.03, 0.0185, 0.017, 0.0215), (0.0, 0.0165, 0.004, 0.0195), (-0.04, 0.0165, -0.009, 0.021), (-0.1, 0.0185, -0.024, 0.031), (-0.2, 0.0205, -0.043, 0.046), (-0.31, 0.0215, -0.057, 0.058)):
        a = circle(26)
        bend = lambda v: np.sign(v) * np.abs(v) ** 0.8
        rows.append(np.stack([bend(np.cos(a)) * half, bend(np.sin(a)) * tall + middle, np.full(26, z)], 1))
    parts.append(shade(tube(rows, m["wood"]), 40))
    pad = [rows[-1] * [s, 1, 1] * [1, 1, 0] + [0, 0, z] for s, z in ((1.03, -0.3095), (1.03, -0.323), (0.8, -0.327))]
    parts.append(shade(tube(pad, m["rubber"]), 40))
    guard = [[0, 0.004, 0.07], [0, -0.017, 0.062], [0, -0.029, 0.042], [0, -0.028, 0.018], [0, -0.016, 0.002]]
    parts.append(shade(along(guard, [0.0032] * 5, m["metal"], 8), 40))
    parts.append(shade(along([[0, 0.004, 0.046], [0, -0.01, 0.042], [0, -0.019, 0.045]], [0.0032, 0.0028, 0.0024], m["brass"], 8), 40))
    flat(parts, "huntingRifle", 35)


INTERIOR_EXTRAS = {"wiperLeft": lambda m: wiper(m, "wiperLeft", -0.02), "wiperRight": lambda m: wiper(m, "wiperRight", -0.6), "phoneHolder": phone_holder}
EXTRAS = {"interior": INTERIOR_EXTRAS}

SETS = {"cafe": cafe, "bouquet": bouquet, "interior": interior, "partBox": part_box, "file": file, "durum": durum, "donerKnife": doner_knife, "huntingRifle": hunting_rifle, **PLACES, **OFFICE, **MOVING, **CAT, **SERVERS}

if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :]
    name = arguments[0]
    target = ROOT / "art" / f"{name}.blend"
    from build_character import paint_materials

    colors = json.loads((ROOT / "src/data/story.json").read_text(encoding="utf-8"))["colors"]
    if "--add" in arguments:
        # Only the parts an existing file lacks. Everything in it stays as it is.
        bpy.ops.wm.open_mainfile(filepath=str(target))
        known = {material.name: material for material in bpy.data.materials}
        materials = {**paint_materials({part: color for part, color in colors.items() if part not in known}), **known}
        for part, add in EXTRAS[name].items():
            if part not in bpy.data.objects:
                add(materials)
    elif target.exists() and "--replace" not in arguments:
        sys.exit(f"{target} exists and may hold manual work. Use --add for missing parts or --replace to start over.")
    else:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        SETS[name](paint_materials(colors))
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
    for item in bpy.data.objects:
        if item.type == "MESH":
            item.data.calc_loop_triangles()
            print("PART", item.name, len(item.data.loop_triangles))
