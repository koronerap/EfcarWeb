"""The places of the story in the industry and what stands around its yards: the shop
of the oil dealer Rifat, the garage of Master Nazim across the road, walls of
containers, the crane, floodlights and the old railway. build_regions.py places them.

The rules of town_kit.py hold here as well."""
import bmesh
import bpy
import numpy as np

from centre_kit import pane
from industry_kit import drum, emblem, hazard, raised, rim, shutter, steel_door, wall_lamp
from town_kit import TAU, Model, container, sign, tea_set, tyre

DROP = [[(np.sin(t) * 0.36 * (1 if np.cos(t) < 0.3 else 0.86), -0.16 - np.cos(t) * 0.36) for t in np.linspace(-2.2, 2.2, 13)] + [(0, 0.56)]]


def text(b, body, x, y, z, size, material, deep=0.05):
    """Letters that stand on the board at `z`. They are the names of shops, as on any sign."""
    curve = bpy.data.curves.new("sign", "FONT")
    curve.body, curve.align_x, curve.align_y, curve.size, curve.extrude = body, "CENTER", "CENTER", size, deep
    curve.resolution_u, curve.offset = 2, size * 0.006
    letters = bpy.data.objects.new("sign", curve)
    bpy.context.scene.collection.objects.link(letters)
    mesh = bpy.data.meshes.new_from_object(letters.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    # The front and the sides are separate pieces. Joined, their normals can point outwards.
    build = bmesh.new()
    build.from_mesh(mesh)
    bmesh.ops.remove_doubles(build, verts=build.verts, dist=1e-5)
    build.to_mesh(mesh)
    build.free()
    points = np.array([v.co[:] for v in mesh.vertices])
    b.add(points + [x, y, z + deep * 0.6], [p.vertices[:] for p in mesh.polygons], material)
    bpy.data.objects.remove(letters)
    bpy.data.curves.remove(curve)
    bpy.data.meshes.remove(mesh)


def tin(b, x, y, z, color, turn=0.0, label=True):
    """A square tin of five litres, drawn a little too large, as Rifat likes it."""
    part = Model()
    part.box([0, 0.3, 0], [0.5, 0.6, 0.34], color)
    part.box([0, 0.605, 0], [0.44, 0.03, 0.28], "yellow")
    part.round([[0.6, 0.05], [0.67, 0.05]], "red", (0.13, 0, 0), 8)
    if label:
        part.box([0, 0.3, 0.165], [0.36, 0.38, 0.03], "white")
        emblem(part, DROP, 0, 0.3, 0.175, 0.3, "red" if color != "red" else "dark")
    b.model(part, (x, y, z), turn)


def tin_tower(b, x, z, low):
    """The pride of the shop: a tower of tins that no customer may touch."""
    colors = ("yellow", "red", "clothC")
    levels = (4, 4, 3, 3, 2, 2, 1)
    b.box([x, low + 0.12, z], [2.7, 0.3, 2.3], "red")
    for level, count in enumerate(levels):
        y = low + 0.26 + level * 0.62
        for i in range(count):
            for k in range(count):
                if count > 2 and 0 < i < count - 1 and 0 < k < count - 1:
                    continue
                tin(b, x + (i - (count - 1) / 2) * 0.58, y, z + (k - (count - 1) / 2) * 0.46, colors[(level + i + k) % 3], 0.05 * np.sin(level * 5 + i * 3 + k), k == count - 1)
    top = low + 0.26 + len(levels) * 0.62
    b.rod([[x, top + 0.02, z], [x, top + 0.6, z]], 0.03, "metal", 6)
    emblem(b, DROP, x, top + 0.95, z, 0.75, "neonA")


def oil_shop():
    """Rifat sells oil that is far too cheap, and nobody in the street can miss it."""
    b = Model()
    w, d, h = 16.0, 10.0, 4.6
    f, floor = d / 2, 0.24
    b.box([1.6, -0.1, 0.6], [w + 3.4, 0.68, d + 1.4], "concrete")
    b.box([0, 0.2, 0], [w - 0.5, 0.14, d - 0.4], "stoneWarm")
    b.box([0, h / 2, -f + 0.18], [w - 0.03, h, 0.36], "plaster")
    for s in (1, -1):
        b.box([s * (w / 2 - 0.18), h / 2 - 0.01, 0.1], [0.36, h - 0.02, d - 0.24], "plaster")
    b.box([2.9, 2.2, f - 0.2], [0.5, 4.3, 0.44], "red")
    b.box([-w / 2 + 0.24, 2.2, f - 0.19], [0.54, 4.3, 0.46], "red")
    b.box([w / 2 - 0.24, 2.2, f - 0.19], [0.54, 4.3, 0.46], "red")
    b.box([0, 4.02, f - 0.18], [w - 0.02, 1.2, 0.5], "red")
    b.box([0, 3.46, f + 0.04], [w - 0.1, 0.1, 0.14], "neonA")
    b.box([0, h + 0.1, 0], [w + 0.6, 0.26, d + 0.6], "trim")
    b.box([0, h - 0.16, 0], [w - 0.6, 0.12, d - 0.7], "white")
    # The banner hangs a little crooked over the open half.
    b.rows([np.array([[-7.2, 3.62 + dy, z], [2.4, 3.72 + dy, z], [2.4, 4.52 + dy, z], [-7.2, 4.42 + dy, z]]) for z, dy in ((f + 0.06, 0), (f + 0.13, 0))], "yellow")
    text(b, "İNDİRİM  %50", -2.4, 4.07, f + 0.13, 0.82, "red")
    # The window with a small pyramid behind it.
    b.box([5.3, 0.62, f - 0.24], [4.5, 0.8, 0.3], "red")
    for x in (3.2, 5.3, 7.4):
        b.box([x, 2.22, f - 0.24], [0.1, 2.5, 0.16], "metal")
    b.box([5.3, 1.06, f - 0.24], [4.46, 0.1, 0.33], "metal")
    b.box([5.3, 1.0, f - 1.1], [4.2, 0.1, 1.3], "wood")
    b.box([5.3, 0.6, f - 1.1], [4.0, 0.74, 1.1], "woodDark")
    for level, count in enumerate((5, 4, 3)):
        for k in range(count):
            tin(b, 5.3 + (k - (count - 1) / 2) * 0.58, 1.045 + level * 0.622, f - 1.0, ("yellow", "red")[(k + level) % 2])
    # Shelves full of oil along the back wall.
    b.box([-1.0, 1.9, -f + 0.42], [11.4, 3.3, 0.12], "woodDark")
    bottles = ("bottleB", "yellow", "red", "clothC", "fruitC", "dark")
    for level in range(4):
        y = 0.62 + level * 0.82
        b.box([-1.0, y, -f + 0.68], [11.36, 0.07, 0.56], "wood")
        for k in range(26):
            color = bottles[(k // 4 + level * 2) % 6]
            x = -6.45 + k * 0.436
            if (k // 4 + level) % 3 == 0:
                b.box([x, y + 0.24, -f + 0.68], [0.32, 0.44, 0.24], color)
                b.box([x + 0.08, y + 0.48, -f + 0.68], [0.09, 0.07, 0.09], "white")
            else:
                b.round([[y + 0.02, 0.12], [y + 0.34, 0.12], [y + 0.42, 0.04], [y + 0.5, 0.04]], color, (x, 0, -f + 0.68), 7)
    for x in (-6.8, -1.0, 4.8):
        b.box([x, 1.92, -f + 0.7], [0.1, 3.36, 0.62], "woodDark")
    # A price list that only knows one price, and more tins in the corner.
    b.box([6.6, 2.35, -f + 0.4], [2.0, 1.5, 0.12], "dark")
    for k in range(4):
        b.box([6.35, 2.8 - k * 0.3, -f + 0.47], [1.1, 0.08, 0.05], "awningB")
        b.box([7.2, 2.8 - k * 0.3, -f + 0.47], [0.34, 0.12, 0.05], "red")
    for x, z, high in ((5.6, -3.6, 3), (6.25, -3.5, 2), (6.9, -3.7, 4), (6.5, -2.9, 1)):
        for k in range(high):
            tin(b, x, floor + 0.02 + k * 0.622, z, ("red", "yellow", "clothC")[(k + high) % 3], 0.1 * np.sin(x * 3 + k))
    # The counter, with room behind it for Rifat and in front of it for a customer.
    b.box([-1.6, 0.76, -1.5], [6.0, 1.06, 0.9], "red")
    b.box([-1.6, 1.33, -1.5], [6.3, 0.1, 1.1], "wood")
    for y in (0.5, 1.02):
        b.box([-1.6, y, -1.03], [5.9, 0.08, 0.06], "yellow")
    emblem(b, DROP, -1.6, 0.78, -1.03, 0.5, "white")
    b.box([0.4, 1.5, -1.55], [0.5, 0.26, 0.44], "dark")
    b.box([0.4, 1.68, -1.68], [0.44, 0.2, 0.12], "panel", lean=-0.3)
    tin(b, -3.9, 1.37, -1.5, "yellow", 0.2)
    b.round([[1.37, 0.13], [1.39, 0.13]], "white", (-2.2, 0, -1.3), 10)
    b.round([[1.385, 0.045], [1.5, 0.055]], "tea", (-2.2, 0, -1.3), 8)
    # His chair is larger than it has to be.
    b.box([-1.4, 0.72, -3.2], [1.1, 0.3, 0.9], "dark")
    b.box([-1.4, 1.35, -3.62], [1.1, 1.3, 0.24], "dark")
    for s in (1, -1):
        b.box([-1.4 + s * 0.56, 0.92, -3.25], [0.2, 0.42, 0.86], "woodDark")
    b.box([-1.4, 0.4, -3.25], [0.5, 0.42, 0.5], "metal")
    # Oil from the barrel, for friends.
    for k, color in enumerate(("clothC", "dark", "clothC")):
        drum(b, -7.0, -2.0 + k * 0.72, color, floor + 0.01)
    b.rod([[-7.0, 1.1, -0.56], [-7.0, 1.6, -0.56], [-6.7, 1.7, -0.56], [-6.55, 1.5, -0.56]], 0.035, "metal", 6)
    for x in (-5.4, -1.0, 3.0, 6.2):
        b.box([x, h - 0.27, 0.8], [1.7, 0.12, 0.3], "panel")
    # On the roof.
    b.box([0, h + 1.7, f - 1.2], [12.4, 2.1, 0.3], "dark")
    for x in (-5, 0, 5):
        b.box([x, h + 0.9, f - 1.5], [0.16, 1.6, 0.16], "metal")
        b.rod([[x, h + 0.2, f - 3.2], [x, h + 2.2, f - 1.44]], 0.05, "metal", 6)
    text(b, "YAĞCI RIFAT", 0.9, h + 1.66, f - 1.05, 1.36, "bulb")
    emblem(b, DROP, -5.0, h + 1.72, f - 1.05, 1.5, "neonA")
    for y in (h + 0.72, h + 2.68):
        b.box([0, y, f - 1.2], [12.6, 0.1, 0.4], "neonA")
    for s in (1, -1):
        b.box([s * 6.24, h + 1.7, f - 1.2], [0.1, 1.9, 0.4], "neonA")
    tin_tower(b, w / 2 + 1.75, f - 1.35, floor)
    # A string of lamps from the sign to the tower.
    x = np.linspace(6.3, w / 2 + 1.7, 9)
    t = np.linspace(0, 1, 9)
    line = np.stack([x, h + 2.7 - 1.3 * t - 0.9 * np.sin(t * np.pi) * 0.6, np.linspace(f - 1.2, f - 1.35, 9)], 1)
    b.rod(line, 0.014, "dark", 4)
    for p in line[1:-1]:
        b.ball(p - [0, 0.09, 0], [0.06, 0.08, 0.06], "bulb", 6, 4)
    for k, color in enumerate(("clothC", "yellow", "red")):
        drum(b, -w / 2 + 0.6 + k * 0.68, f + 0.6, color, floor - 0.01)
    return b


def old_car(b, x, y, z, color):
    """A tired saloon, only seen inside the garage."""
    part = Model()
    part.extrude([(-2.05, 0.34), (2.05, 0.34), (2.1, 0.72), (1.95, 0.86), (0.95, 0.96), (-1.35, 0.98), (-2.1, 0.92), (-2.12, 0.5)], -0.8, 0.8, color)
    part.extrude([(0.98, 0.9), (0.4, 1.4), (-0.95, 1.42), (-1.5, 0.92)], -0.7, 0.7, "glassDark")
    part.extrude([(0.42, 1.38), (0.36, 1.45), (-0.9, 1.47), (-0.98, 1.4)], -0.72, 0.72, color)
    for s in (1, -1):
        part.box([s * 0.56, 0.68, 2.08], [0.34, 0.17, 0.08], "white")
        part.box([s * 0.6, 0.72, -2.11], [0.3, 0.17, 0.08], "red")
        for at in (1.3, -1.3):
            rim(part, (s * 0.74, 0.3, at), 0.31)
    part.box([0, 0.47, 2.12], [1.62, 0.16, 0.1], "metal")
    b.model(part, (x, y, z))


def repair_shop():
    """Where Master Nazim mends what the oil from across the road has done."""
    b = Model()
    w, d, h = 17.0, 9.6, 4.8
    f = d / 2
    b.box([0, 0, 0.02], [w + 0.1, 0.2, d + 0.06], "concrete")
    b.box([0, h / 2, -f + 0.18], [w - 0.03, h, 0.36], "brick")
    for x in (-w / 2 + 0.2, 3.2, w / 2 - 0.2):
        b.box([x, h / 2 - 0.01, 0.1], [0.4, h - 0.02, d - 0.3], "brick")
    b.box([-2.65, 2.1, f - 0.2], [0.5, 4.1, 0.45], "brick")
    b.box([0, 4.16, f - 0.2], [w - 0.02, 1.12, 0.42], "brick")
    b.extrude([(-f - 0.45, h + 0.75), (f + 0.7, h - 0.02), (f + 0.7, h + 0.16), (-f - 0.45, h + 0.95)], -w / 2 - 0.4, w / 2 + 0.4, "tin")
    for s in (1, -1):
        b.rows([np.array([[x, h - 0.05, -f + 0.02], [x, h - 0.05, f - 0.02], [x, h + 0.02, f - 0.02], [x, h + 0.76, -f + 0.02]]) for x in (s * (w / 2 - 0.02), s * (w / 2 - 0.38))], "brick")
    b.box([0, h + 0.33, -f + 0.19], [w - 0.8, 0.74, 0.3], "brick")
    # One bay is open, and the light in the other one is still on.
    b.rod([[-8.0, 3.5, f - 0.5], [-3.0, 3.5, f - 0.5]], 0.2, "sheetD", 10)
    shutter(b, 0.28, 0.08, 4.9, 3.36, f - 0.2, "shutter", True)
    b.box([5.9, 1.95, f - 0.24], [5.1, 3.74, 0.3], "brick")
    steel_door(b, 4.6, f - 0.1, "awningD", 0.1)
    pane(b, 6.8, 2.1, f - 0.09, 1.9, 1.2, bars=2)
    # The lift with its patient, and what it has lost.
    x = -5.5
    for s in (1, -1):
        b.box([x + s * 1.35, 1.7, 0.2], [0.26, 3.2, 0.34], "clothC")
        b.box([x + s * 1.35, 0.15, 0.2], [0.56, 0.12, 0.9], "clothC")
        for z in (-0.55, 0.95):
            b.box([x + s * 0.92, 1.62, z], [0.84, 0.1, 0.12], "dark")
    old_car(b, x, 1.4, 0.2, "clothB")
    b.round([[0.09, 0.42], [0.22, 0.46]], "metal", (x, 0, 1.0), 14)
    b.round([[0.2, 0.4], [0.225, 0.4]], "dark", (x, 0, 1.0), 14)
    b.box([x, h - 0.22, -0.2], [2.0, 0.09, 0.3], "panel")
    b.box([x + 0.2, 0.98, -f + 0.85], [4.2, 0.1, 0.86], "wood")
    for s in (1, -1):
        b.box([x + 0.2 + s * 1.85, 0.53, -f + 0.85], [0.12, 0.86, 0.72], "metal")
    b.box([x + 0.2, 2.1, -f + 0.4], [4.0, 1.2, 0.1], "cork")
    for n in range(8):
        b.box([x - 1.5 + n * 0.48, 2.12 + 0.12 * (n % 3), -f + 0.47], [0.08, 0.5 + 0.1 * (n % 2), 0.06], "metal" if n % 3 else "red")
    # His sign was painted by hand, long before anybody thought of neon.
    b.box([-2.2, 4.2, f + 0.1], [7.4, 0.96, 0.18], "awningB")
    for y in (3.78, 4.62):
        b.box([-2.2, y, f + 0.14], [7.5, 0.09, 0.2], "wood")
    text(b, "NAZIM USTA", -1.7, 4.19, f + 0.18, 0.72, "boatB", 0.02)
    sign(b, "wrench", -5.1, 4.2, f + 0.19, 0.42, "red")
    wall_lamp(b, 4.6, 3.1, f - 0.08)
    # Two stools and tea, with a good view across the road.
    b.model(tea_set(False), (6.9, 0.05, f + 1.1), 0.4, 0.95)
    for k, color in enumerate(("clothC", "rust")):
        drum(b, 2.95 + k * 0.05, f + 0.35 + k * 0.7, color, 0.05)
    for n in range(4):
        tyre(b, -w / 2 + 0.7, 0.05 + n * 0.235, f + 0.5)
    for n in range(2):
        tyre(b, -w / 2 + 1.42, 0.05 + n * 0.235, f + 0.62)
    b.rod([[w / 2 - 1.6, h + 0.2, -1.6], [w / 2 - 1.6, h + 1.9, -1.6]], 0.13, "rust", 8)
    b.round([[h + 1.86, 0.25], [h + 2.0, 0.23], [h + 2.12, 0.05]], "rust", (w / 2 - 1.6, 0, -1.6), 8)
    return raised(b, w, d, 1.75)


# Yards ------------------------------------------------------------------------

def stack(seeds, shifts):
    """Containers on each other. Two of them beside each other make a wall."""
    b = Model()
    b.box([0, -0.42, 0], [2.7, 0.96, 6.2], "concrete")
    for level, (seed, shift) in enumerate(zip(seeds, shifts)):
        b.model(container(seed), (shift, 0.05 + level * 2.63, shift * 1.5), np.pi if seed % 2 else 0)
    return b


def crane():
    """It reaches from its legs behind the pavement far over the yard."""
    b = Model()
    top = 14.0
    back, front = -12.0, -1.6
    for x in (-4.2, 4.2):
        for z in (back, front):
            b.box([x, 0.2, z], [1.5, 1.3, 1.7], "concrete")
            b.box([x, top / 2 + 0.4, z], [0.62, top - 0.2, 0.62], "yellow")
            hazard(b, x, 1.6, z + 0.34, 0.66, 0.9)
        b.box([x, 4.6, (back + front) / 2], [0.4, 0.5, front - back], "yellow")
        b.rod([[x, 4.8, back + 0.2], [x, top - 0.3, front - 0.2]], 0.12, "yellow", 6)
        b.box([x, top + 0.5, 4.4], [0.7, 1.0, 38.12], "yellow")
        for k in range(18):
            b.box([x, top + 1.45, -13.6 + k * 2.12], [0.07, 1.0, 0.07], "metal")
        b.box([x, top + 1.94, 4.4], [0.09, 0.09, 36.2], "metal")
    for z in (back, front, 12.0, 23.1):
        b.box([0, top + 0.42, z], [7.9, 0.62, 0.6], "yellow")
    # Masts and stays that carry the arm.
    for x in (-4.2, 4.2):
        b.rod([[x, top + 0.9, front], [x * 0.5, top + 7.0, front]], 0.22, "yellow", 6)
        for z in (12.0, 22.6, -13.8):
            b.rod([[x * 0.5, top + 6.8, front], [x, top + 0.95, z]], 0.05, "metal", 5)
    b.box([0, top + 7.0, front], [4.8, 0.4, 0.5], "yellow")
    b.ball([0, top + 7.35, front], 0.17, "signalRed", 8, 5)
    # The trolley with a container on its ropes.
    at = 9.0
    b.box([0, top + 1.1, at], [9.2, 0.5, 2.6], "metal")
    b.box([-2.9, top - 0.75, at + 2.4], [1.9, 2.0, 2.0], "white")
    b.box([-2.9, top - 0.6, at + 3.4], [1.6, 1.1, 0.08], "glassDark")
    b.box([-2.9, top - 0.62, at + 1.45], [0.3, 2.6, 0.3], "metal")
    for x in (-1.0, 1.0):
        for z in (-1.0, 1.0):
            b.rod([[x, top + 0.95, at + z], [x, 9.7, at + z]], 0.03, "dark", 5)
    b.box([0, 9.62, at], [2.5, 0.26, 5.9], "yellow")
    b.model(container(1), (0, 6.88, at), 0)
    for x in (-4.2, 4.2):
        for z in (6.0, 18.0):
            b.box([x, top - 0.1, z], [0.8, 0.26, 0.5], "bulb")
    b.box([4.2, 1.6, front - 1.6], [0.9, 2.0, 1.0], "metal")
    return b


def floodlight():
    """Four strong lamps on a mast that lean over the yard."""
    b = Model()
    high = 12.5
    b.box([0, 0.1, 0], [1.0, 1.0, 1.0], "concrete")
    b.rod([[0, 0.5, 0], [0, high, 0]], [0.17, 0.1], "metal", 8)
    b.box([0, high - 0.1, 0.1], [2.7, 0.14, 0.14], "metal")
    for k in range(4):
        x = (k - 1.5) * 0.68
        b.box([x, high + 0.16, 0.24], [0.56, 0.48, 0.26], "dark", lean=0.6)
        b.box([x, high + 0.08, 0.36], [0.48, 0.4, 0.05], "bulb", lean=0.6)
    for k in range(20):
        b.box([0, 1.2 + k * 0.5, -0.2], [0.36, 0.04, 0.04], "metal")
    for s in (0.17, -0.17):
        b.rod([[s, 1.0, -0.2], [s, 11.0, -0.2]], 0.018, "metal", 5)
    return b


# Railway ----------------------------------------------------------------------

GAUGE = 1.44
LENGTH = 10.6  # Metres of track below every wagon.


def track(b, length=LENGTH):
    b.extrude([(-length / 2, -0.7), (length / 2, -0.7), (length / 2, 0.1), (-length / 2, 0.1)], -1.75, 1.75, "gravelBed")
    count = round(length / 0.66)
    for k in range(count):
        b.box([0, 0.12, (k + 0.5) * length / count - length / 2], [2.5, 0.14, 0.24], "woodDark")
    for s in (1, -1):
        b.box([s * GAUGE / 2, 0.27, 0], [0.07, 0.17, length + 0.02], "rust")


def bogie(b, z):
    for at in (-0.85, 0.85):
        for s in (1, -1):
            a = np.arange(16) / 16 * TAU
            b.rows([np.stack([np.full(16, s * GAUGE / 2 + dx), 0.78 + np.cos(a) * r, z + at + np.sin(a) * r], 1) for dx, r in ((-0.07, 0.42), (0.07, 0.42))], "metal", True)
        b.rod([[-0.9, 0.78, z + at], [0.9, 0.78, z + at]], 0.07, "dark", 8)
    for s in (1, -1):
        b.box([s * 0.95, 0.78, z], [0.14, 0.32, 2.5], "dark")


def frame(b):
    for z in (-2.9, 2.9):
        bogie(b, z)
    b.box([0, 1.2, 0], [2.2, 0.3, 9.3], "dark")
    for s in (1, -1):
        for x in (-0.75, 0.75):
            b.rod([[x, 1.2, s * 4.6], [x, 1.2, s * 5.0]], 0.09, "metal", 8)
            b.box([x, 1.2, s * 5.02], [0.36, 0.36, 0.07], "metal")


def box_wagon():
    """A closed wagon. Its door has been stuck since the last train."""
    b = Model()
    track(b)
    frame(b)
    b.box([0, 2.5, 0], [2.66, 2.4, 9.0], "rust")
    for s in (1, -1):
        for k in range(10):
            z = -4.2 + k * 0.933
            if abs(z) > 1.2:
                b.box([s * 1.34, 2.5, z], [0.1, 2.36, 0.12], "sheetB")
        b.box([s * 1.36, 2.42, 0.35], [0.1, 2.1, 2.1], "sheetB")
        for y in (1.44, 3.5):
            b.box([s * 1.4, y, 0], [0.09, 0.1, 4.6], "metal")
        b.box([s * 1.43, 2.4, 1.2], [0.06, 0.4, 0.09], "metal")
        b.box([s * 1.345, 3.05, -3.2], [0.06, 0.5, 1.0], "awningB")
    b.rows([np.array([[-1.42, 3.62, z], [1.42, 3.62, z], [1.36, 3.78, z], [0.7, 4.02, z], [-0.7, 4.02, z], [-1.36, 3.78, z]]) for z in (-4.6, 4.6)], "tin")
    return b


def open_wagon():
    """An open wagon. Bushes have taken the best seats."""
    b = Model()
    track(b)
    frame(b)
    b.box([0, 1.42, 0], [2.6, 0.2, 8.96], "rust")
    for s in (1, -1):
        b.box([s * 1.28, 2.1, 0], [0.09, 1.3, 9.0], "sheetB")
        b.box([0, 2.1, s * 4.48], [2.5, 1.28, 0.09], "sheetB")
        b.box([s * 1.3, 2.76, 0], [0.18, 0.1, 9.14], "rust")
        b.box([0, 2.755, s * 4.5], [2.5, 0.1, 0.18], "rust")
        for k in range(8):
            b.box([s * 1.35, 2.1, -4.2 + k * 1.2], [0.1, 1.24, 0.14], "rust")
    b.box([0, 1.75, 0], [2.5, 0.6, 8.9], "soil")
    for x, z, r, color in ((0.3, -2.6, 0.75, "leafB"), (-0.4, -1.3, 0.6, "leafA"), (0.2, 1.8, 0.85, "leafB"), (-0.3, 3.2, 0.55, "leafA")):
        b.ball([x, 2.1 + r * 0.5, z], [r, r * 0.8, r], color, 8, 5)
    return b


def buffer_stop():
    b = Model()
    track(b, 5.0)
    for s in (1, -1):
        b.box([s * GAUGE / 2, 0.95, 0.4], [0.2, 1.5, 0.24], "rust")
        b.rod([[s * GAUGE / 2, 1.4, 0.4], [s * GAUGE / 2, 0.3, 1.9]], 0.09, "rust", 6)
    b.box([0, 1.25, 0.24], [2.4, 0.5, 0.2], "red")
    for x in (-0.8, 0, 0.8):
        b.box([x, 1.25, 0.14], [0.36, 0.46, 0.06], "white")
    return b


def crossing_sign():
    """The cross that warns of trains, though none has come for years."""
    b = Model()
    b.rod([[0, -0.3, 0], [0, 3.0, 0]], 0.05, "metal", 8)
    for k, s in enumerate((1, -1)):
        c, q = np.cos(s * 0.62), np.sin(s * 0.62)
        for length, wide, z, color in ((1.7, 0.24, 0.06 + k * 0.05, "red"), (1.3, 0.13, 0.075 + k * 0.05, "white")):
            corners = [(-length / 2, -wide / 2), (length / 2, -wide / 2), (length / 2, wide / 2), (-length / 2, wide / 2)]
            b.rows([np.array([[x * c - y * q, 2.6 + x * q + y * c, dz] for x, y in corners]) for dz in (z, z + 0.035)], color)
    return b


YARDS = {
    "oilShop": oil_shop,
    "repairShop": repair_shop,
    "containerStackA": lambda: stack((0, 1), (0, 0.06)),
    "containerStackB": lambda: stack((1, 2, 0), (0, -0.05, 0.08)),
    "containerStackC": lambda: stack((2, 0, 1), (0, 0.09, 0.02)),
    "crane": crane,
    "floodlight": floodlight,
    "boxWagon": box_wagon,
    "openWagon": open_wagon,
    "bufferStop": buffer_stop,
    "crossingSign": crossing_sign,
}
