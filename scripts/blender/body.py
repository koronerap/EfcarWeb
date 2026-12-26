"""Clothes, hands and shoes, modelled in a relaxed rest pose with the limbs
spread so that nothing melts together. Also the bones and their weights."""
import numpy as np
from mathutils import Vector
from shapes import *

ARM_OUT = np.radians(50)
LEG_OUT = np.radians(11)
SPINE = 0.96
NECK = np.array([0, 1.435, -0.008])
HEAD_JOINT = np.array([0, 1.455, 0.0])
UPPER_ARM, FOREARM, KNUCKLES = 0.27, 0.245, 0.07
THIGH, SHIN = 0.4, 0.385
BONES = ["hips", "spine", "chest", "neck", "head"] + [part + side for side in "LR" for part in ("upperArm", "foreArm", "hand", "fingers", "thigh", "shin", "foot")]


def swing(points, angle, joint):
    """Turns a limb modelled hanging straight down outward and hangs it on its joint."""
    x, y, z = np.asarray(points, float).T
    return np.stack([x * np.cos(angle) - y * np.sin(angle), x * np.sin(angle) + y * np.cos(angle), z], 1) + joint


def hang(points, angle, joint):
    x, y, z = (points - joint).T
    return np.stack([x * np.cos(angle) + y * np.sin(angle), -x * np.sin(angle) + y * np.cos(angle), z], 1)


def shoulder_of(look):
    return np.array([0.172 * look["shoulders"], 1.315, -0.004])


def hip_of(look):
    return np.array([0.084 * look["hips"], 0.85, 0])


def arm_weights(points, look):
    weights = np.zeros((len(points), len(BONES)))
    y = points[:, 1]
    hips = 1 - smoothstep(0.86, 1.0, y)
    chest = smoothstep(1.04, 1.2, y)
    neck = smoothstep(1.405, 1.46, y)
    weights[:, 0], weights[:, 1], weights[:, 2] = hips, (1 - hips) * (1 - chest), chest * (1 - neck)
    weights[:, 3] = neck
    for side, letter in ((1, "L"), (-1, "R")):
        local = hang(points * [side, 1, 1], ARM_OUT, shoulder_of(look))
        s = -local[:, 1]
        aside = np.hypot(local[:, 0], local[:, 2])
        arm = smoothstep(-0.045, 0.06, s) * smoothstep(0.135, 0.09, aside)
        fore = smoothstep(UPPER_ARM - 0.045, UPPER_ARM + 0.045, s)
        weights *= (1 - arm)[:, None]
        weights[:, BONES.index("upperArm" + letter)] += arm * (1 - fore)
        weights[:, BONES.index("foreArm" + letter)] += arm * fore
    return weights


def torso_weights(points):
    weights = np.zeros((len(points), len(BONES)))
    hips, chest = 1 - smoothstep(0.86, 1.0, points[:, 1]), smoothstep(1.04, 1.2, points[:, 1])
    neck = smoothstep(1.405, 1.46, points[:, 1])
    weights[:, 0], weights[:, 1], weights[:, 2], weights[:, 3] = hips, (1 - hips) * (1 - chest), chest * (1 - neck), neck
    return weights


def hand_weights(points, look, side):
    weights = np.zeros((len(points), len(BONES)))
    letter = "L" if side > 0 else "R"
    s = -hang(points * [side, 1, 1], ARM_OUT, shoulder_of(look))[:, 1] - UPPER_ARM - FOREARM
    fore = 1 - smoothstep(-0.02, 0.01, s)
    fingers = smoothstep(KNUCKLES - 0.014, KNUCKLES + 0.012, s)
    weights[:, BONES.index("foreArm" + letter)] = fore
    weights[:, BONES.index("hand" + letter)] = (1 - fore) * (1 - fingers)
    weights[:, BONES.index("fingers" + letter)] = fingers
    return weights


def leg_weights(points, look):
    weights = np.zeros((len(points), len(BONES)))
    weights[:, 0] = 1
    for side, letter in ((1, "L"), (-1, "R")):
        s = -hang(points * [side, 1, 1], LEG_OUT, hip_of(look))[:, 1]
        leg = smoothstep(-0.03, 0.1, s) * smoothstep(-0.012, 0.03, points[:, 0] * side)
        shin = smoothstep(THIGH - 0.05, THIGH + 0.05, s)
        weights *= (1 - leg)[:, None]
        weights[:, BONES.index("thigh" + letter)] += leg * (1 - shin)
        weights[:, BONES.index("shin" + letter)] += leg * shin
    return weights


def foot_weights(points, side):
    weights = np.zeros((len(points), len(BONES)))
    weights[:, BONES.index("foot" + ("L" if side > 0 else "R"))] = 1
    return weights


def neck_weights(points):
    weights = np.zeros((len(points), len(BONES)))
    head = smoothstep(1.43, 1.49, points[:, 1])
    weights[:, 3], weights[:, 4] = 1 - head, head
    return weights


def torso_surface(look, grow=0.0):
    s, w, h = look["shoulders"], look["waist"], look["hips"]
    rings = [
        [-0.17, 0.176 * h, 0.128], [-0.1, 0.172 * max(w, h * 0.97), 0.125], [-0.03, 0.163 * max(w, h * 0.92), 0.118], [0.06, 0.155 * w, 0.11],
        [0.18, 0.172 * (w + s) / 2, 0.12, 0.004], [0.27, 0.183 * s, 0.123 + look["bust"], 0.004 + look["bust"]], [0.34, 0.17 * s, 0.108, 0], [0.395, 0.13 * s, 0.086, -0.006],
        [0.43, 0.085, 0.068, -0.009], [0.455, 0.062, 0.058, -0.01],
    ]
    # A belly grows forward and leaves the back where it is.
    for ring, share in zip(rings, (0.35, 0.65, 0.95, 1.0, 0.6, 0.2)):
        grown = look.get("belly", 0) * share
        ring[2] += grown
        ring[3:] = [(ring[3] if len(ring) > 3 else 0) + grown]
    return Surface([[y + SPINE, a + grow, b + grow, *z] for y, a, b, *z in rings], 2.35)


def on_front(item, x, y, outward=0.0):
    """The point where a straight look from the front meets the object."""
    hit, place, normal, _ = item.ray_cast(Vector((x, -1, y)), Vector((0, 1, 0)))
    if not hit:
        raise ValueError(f"nothing at {x}, {y}")
    place = place + normal * outward
    return np.array([place.x, place.z, -place.y])


def ribbed(surface, low, high, columns, thickness, material):
    a = circle(columns)
    groove = 0.0022 * np.abs(np.sin(a * columns / 4))
    rows = [surface.point(a, low + (high - low) * t, thickness * bulge + (groove if bulge == 1 else 0)) for t, bulge in ((0, -0.3), (0, 0.6), (0.18, 1), (0.82, 1), (1, 0.6), (1, -0.3))]
    return shade(tube(rows, material), 30)


def folds(item, look, amount):
    """Creases around the elbows, over the cuffs and at the hem."""
    points = coords(item)
    normals = np.empty(len(points) * 3)
    item.data.vertices.foreach_get("normal", normals)
    normals = to_game(normals.reshape(-1, 3))
    change = wrinkle(points, (9, 14, 9), 3) * 0.35 * smoothstep(1.32, 1.1, points[:, 1])
    for side in (1, -1):
        local = hang(points * [side, 1, 1], ARM_OUT, shoulder_of(look))
        s = -local[:, 1]
        arm = smoothstep(0.08, 0.14, s) * (np.hypot(local[:, 0], local[:, 2]) < 0.09)
        crease = wrinkle(np.stack([local[:, 0], s + local[:, 2] * 0.5 * side, local[:, 2]], 1), (8, 34, 8), side * 5)
        place = 0.35 + np.exp(-(((s - UPPER_ARM) / 0.06) ** 2)) + np.exp(-(((s - 0.46) / 0.05) ** 2))
        change = np.where(arm > 0, change * (1 - arm) + crease * place * arm, change)
    set_coords(item, points + normals * (change * amount)[:, None])
    return item


def sleeve(look, side, end, cuffed):
    f = look["sleeve"]
    rings = [
        [-end, 0.036 * f], [-end + 0.012, 0.045 * f], [-end + 0.05, 0.053 * f if cuffed else 0.046 * f], [-0.39, 0.055 * f], [-0.29, 0.054 * f], [-0.24, 0.056 * f],
        [-0.12, 0.062 * f], [-0.03, 0.067 * f], [0.03, 0.06 * f], [0.07, 0.03 * f],
    ]
    part = loft([[y, r, r] for y, r in rings], sides=20)
    set_coords(part, swing(coords(part), ARM_OUT, shoulder_of(look)) * [side, 1, 1])
    if side < 0:
        part.data.flip_normals()
    return part


def limb_part(item, look, side, angle=ARM_OUT, joint=None):
    set_coords(item, swing(coords(item), angle, shoulder_of(look) if joint is None else joint) * [side, 1, 1])
    if side < 0:
        item.data.flip_normals()
    return item


def wedge(bottom, top, half_width, back):
    ys = np.linspace(bottom, top, 24)
    return prism([(half_width(y), y) for y in ys] + [(-half_width(y), y) for y in ys[::-1]], back, 0.4)


def prism(outline, back, front):
    """An outline seen from the front, stretched from back to front."""
    n = len(outline)
    points = [(x, y, z) for z in (back, front) for x, y in outline]
    faces = [(j, (j + 1) % n, n + (j + 1) % n, n + j) for j in range(n)] + [tuple(range(n)), tuple(range(n, 2 * n))]
    return make(points, faces)


def trim_neck(item, height):
    """Ends a jacket under its collar."""
    cut(item, wedge(height, height + 0.2, lambda y: 0.2, -0.3))


def arc_band(surface, low, high, start, thickness, lean, material, ribs=0):
    """A collar: a rounded band around the neck, open at the front by `start`."""
    a = np.linspace(start, np.pi * 2 - start, 72) + np.pi / 2
    rows = []
    for i, angle in enumerate(a):
        # Rounded ends that stay rooted in the jacket. A closed band has none.
        end = np.sin(min(1, (min(i, 71 - i) + 1.5) / 7) * np.pi / 2) if start else 1
        groove = 0.0016 * (i % 2) * ribs
        tall = (high - low) / 2 * end
        middle = low + tall
        section = [(-1, 0), (-0.55, 1), (0.55, 1), (1, 0.5), (1, -0.6), (0.4, -1), (-0.6, -1)]
        rows.append(np.concatenate([surface.point(np.array([angle]), middle + v * tall, thickness * h + (groove if h == 1 else 0) + lean * (v + 1), middle) for h, v in section]))
    return shade(tube(rows, material), 35)


def bomber(look, m):
    jacket = torso_surface(look, 0.012)
    y0 = SPINE - 0.075
    ys = [y0, y0 + 0.012, y0 + 0.05, SPINE + 0.06, SPINE + 0.15, SPINE + 0.24, SPINE + 0.31, SPINE + 0.36, SPINE + 0.4, SPINE + 0.43, SPINE + 0.45]
    puff = [-0.006, 0.006, 0.013, 0.011, 0.006, 0, 0, 0, 0, 0, 0]
    hull = tube([jacket.point(circle(40), y, p) for y, p in zip(ys, puff)])
    body = fuse([hull, sleeve(look, 1, 0.485, True), sleeve(look, -1, 0.485, True)], 0.0085, m["jacket"], 5)
    folds(body, look, 0.0085)
    opening = lambda y: float(np.interp(y, [SPINE - 0.1, SPINE + 0.2, SPINE + 0.38, SPINE + 0.47], [0.034, 0.047, 0.066, 0.07]))
    cut(body, wedge(SPINE - 0.14, SPINE + 0.5, opening, 0.03))
    trim_neck(body, 1.388)
    lighten(body, 6500)
    parts = [body]
    for side in (1, -1):
        edge = [on_front(body, side * (opening(y) + 0.0045), y, -0.001) for y in np.linspace(SPINE - 0.068, 1.38, 22)]
        parts.append(shade(along(edge, [0.0042] * 22, m["cuffs"], 6), 30))
        pocket = [on_front(body, side * x, y, 0) for x, y in zip(np.linspace(0.118, 0.092, 8), np.linspace(SPINE + 0.0, SPINE + 0.095, 8))]
        parts.append(shade(along(pocket, [0.0055] * 8, m["cuffs"], 6), 30))
        wrist = Surface([[-0.52, 0.036 * look["sleeve"], 0.036 * look["sleeve"]], [-0.47, 0.044 * look["sleeve"], 0.044 * look["sleeve"]]])
        parts.append(limb_part(ribbed(wrist, -0.52, -0.474, 64, 0.0045, m["cuffs"]), look, side))
    hem = ribbed(jacket, SPINE - 0.118, SPINE - 0.066, 144, 0.004, m["cuffs"])
    cut(hem, wedge(SPINE - 0.2, SPINE, lambda y: 0.033, 0.03))
    parts.append(shade(hem, 30))
    neck_line = Surface([[1.3, 0.1, 0.092, -0.008], [1.36, 0.082, 0.077, -0.011], [1.4, 0.075, 0.072, -0.013], [1.45, 0.074, 0.072, -0.014]])
    parts.append(arc_band(neck_line, 1.362, 1.428, 0.98, 0.0075, 0.002, m["collar"], 1))
    return parts


def blazer(look, m):
    jacket = torso_surface(look, 0.009)
    ys = np.array([-0.165, -0.155, -0.1, -0.03, 0.06, 0.15, 0.22, 0.27, 0.31, 0.36, 0.4, 0.43, 0.45]) + SPINE
    hull = tube([jacket.point(circle(40), y, p) for y, p in zip(ys, [0, 0.008, 0.007, 0.002] + [0] * 9)])
    body = fuse([hull, sleeve(look, 1, 0.5, False), sleeve(look, -1, 0.5, False)], 0.008, m["jacket"], 5)
    folds(body, look, 0.006)
    button_y = SPINE + 0.075
    opening = lambda y: float(np.interp(y, [button_y, SPINE + 0.2, SPINE + 0.36, SPINE + 0.47], [0.0005, 0.03, 0.058, 0.064]))
    cut(body, wedge(button_y, SPINE + 0.5, opening, 0.03))
    trim_neck(body, 1.385)
    # Below the button the two halves part in a small tail.
    tail = lambda y: float(np.interp(y, [SPINE - 0.2, button_y - 0.03], [0.022, 0.0006]))
    cut(body, wedge(SPINE - 0.21, button_y - 0.03, tail, 0.085))
    lighten(body, 6500)
    parts = [body]
    for side in (1, -1):
        rows = []
        for y in np.linspace(button_y + 0.012, SPINE + 0.385, 16):
            t = (y - button_y) / (SPINE + 0.385 - button_y)
            width = np.interp(t, [0, 0.35, 0.66, 0.7, 0.76, 1], [0.004, 0.03, 0.047, 0.026, 0.036, 0.03])
            xs = opening(y) + 0.001 + width * np.linspace(0, 1, 5)
            top = np.array([on_front(body, side * x, y, 0) for x in xs])
            out = np.array([0.0025, 0.0085, 0.0085, 0.0075, 0.0055])[:, None] * [0, 0, 1]
            rows.append(np.concatenate([top + out, top[::-1] - [0, 0, 0.004]]))
        parts.append(shade(tube(rows, m["cuffs"]), 30))
        flap_xs = np.linspace(0.075, 0.128, 7)
        flap = np.concatenate([[on_front(body, side * x * look["hips"], y - x * 0.12, d) for x in flap_xs] for y, d in ((SPINE - 0.036, 0.0015), (SPINE - 0.036, 0.0065), (SPINE - 0.064, 0.0065), (SPINE - 0.064, 0.0015))])
        faces = [(i * 7 + j, i * 7 + j + 1, ((i + 1) % 4) * 7 + j + 1, ((i + 1) % 4) * 7 + j) for i in range(4) for j in range(6)] + [(0, 7, 14, 21), (6, 13, 20, 27)]
        parts.append(shade(make(flap, faces, m["cuffs"]), 30))
    parts.append(shade(ball(on_front(body, 0.002, button_y - 0.012, 0.001), [0.0085, 0.0085, 0.004], m["glasses"], 14, 8), 180))
    roll = Surface([[1.3, 0.066, 0.064, -0.01], [1.38, 0.058, 0.058, -0.011], [1.42, 0.053, 0.054, -0.009], [1.5, 0.052, 0.055, -0.004]])
    if look.get("tie"):
        return parts + shirt_and_tie(look, m, button_y)
    a = circle(32)
    turtleneck = tube([roll.point(a, y, o) for y, o in ((1.33, 0.006), (1.37, 0.003), (1.392, 0.004), (1.396, 0.0105), (1.42, 0.0125), (1.452, 0.0105), (1.46, 0.006), (1.456, 0.0005), (1.42, -0.001))], m["collar"], bottom=False, top=False)
    parts.append(shade(turtleneck, 60))
    collar = Surface([[1.3, 0.1, 0.09, -0.008], [1.37, 0.078, 0.076, -0.012], [1.44, 0.068, 0.068, -0.012]])
    parts.append(arc_band(collar, 1.345, 1.412, 0.95, 0.0055, 0.002, m["cuffs"]))
    return parts


def shirt_and_tie(look, m, low):
    """What shows in the opening of a suit."""
    collar = Surface([[1.3, 0.074, 0.074, -0.009], [1.37, 0.0615, 0.063, -0.011], [1.44, 0.0575, 0.06, -0.009]])
    parts = [arc_band(collar, 1.362, 1.42, 0.2, 0.0055, 0.0015, m["shirt"])]
    chest = torso_surface(look, -0.004)
    # The two points of the collar lie on the chest.
    for side in (1, -1):
        rows = []
        for t in np.linspace(0, 1, 9):
            inner, outer = np.interp(t, [0, 1], [0.0125, 0.044]), np.interp(t, [0, 1], [0.061, 0.048])
            y = 1.412 - 0.078 * t
            xs = np.linspace(inner, outer, 5)
            tall = y - 0.012 * (xs - inner) / 0.05 * (1 - t)
            z = np.maximum(chest.front(xs, tall), collar.front(xs, tall)) + 0.0065
            top = np.stack([side * xs, tall, z], 1)
            rows.append(np.concatenate([top + [0, 0, 0.0035], top[::-1] - [0, 0, 0.002]]))
        parts.append(shade(tube(rows, m["shirt"]), 40))
    knot_y = 1.374
    knot = collar.point(np.array([FRONT]), knot_y, 0.015)[0]
    top = knot[1] - 0.012
    ys = np.linspace(top, low - 0.01, 16)
    rows = []
    for y in ys:
        t = (top - y) / (top - ys[-1])
        half = np.interp(t, [0, 0.2, 1], [0.0095, 0.015, 0.03])
        # From the knot down to the chest, and a little fuller in the middle.
        z = max(float(chest.front(half, y)) + 0.0075, knot[2] - 0.001 - 0.1 * (top - y))
        rows.append(np.array([[-half, y, z - 0.003], [half, y, z - 0.003], [half, y, z + 0.001], [0, y, z + 0.0045], [-half, y, z + 0.001]]))
    parts.append(shade(tube(rows, m["tie"]), 30))
    # Two stripes near the end.
    for k in (9, 11):
        stripe = [rows[k][[4, 3, 2]] * [1.01, 1, 1] + [0, d, o] for d, o in ((-0.006, -0.001), (-0.006, 0.0012), (0.006, 0.0012), (0.006, -0.001))]
        slope = [row + np.outer(row[:, 0] / 0.03, [0, 0.008, 0]) for row in stripe]
        parts.append(shade(tube(slope, m["stripe"]), 30))
    lump = loft([[-0.0165, 0.0095, 0.0075], [-0.013, 0.0115, 0.0095], [0.012, 0.0155, 0.0115], [0.0165, 0.013, 0.0095]], m["tie"], 16, 2.6)
    parts.append(shade(move(lump, lambda p: p + knot), 50))
    return parts


def waiter(look, m):
    """A white shirt, a waistcoat, a bow tie and a long apron."""
    torso = torso_surface(look, 0.002)
    ys = np.array([-0.12, -0.05, 0.03, 0.1, 0.18, 0.25, 0.31, 0.36, 0.4, 0.43, 0.45]) + SPINE
    body = fuse([tube([torso.point(circle(40), y) for y in ys]), sleeve(look, 1, 0.495, True), sleeve(look, -1, 0.495, True)], 0.008, m["jacket"], 5)
    folds(body, look, 0.007)
    trim_neck(body, 1.385)
    # The waistcoat follows the shirt with all its folds, and ends at the armholes.
    vest = smooth(push_out(copy(body, m["vest"]), 0.008), 3)
    for side in (1, -1):
        armhole = [(0.128, 1.5), (0.128, 1.32), (0.132, 1.285), (0.144, 1.245), (0.166, 1.21), (0.2, 1.185), (0.2, 0.7), (0.9, 0.7), (0.9, 1.5)]
        cut(vest, prism([(side * x, y) for x, y in armhole], -0.4, 0.4))
    parts = [lighten(body, 5200)]
    for side in (1, -1):
        wrist = Surface([[-0.52, 0.038 * look["sleeve"], 0.038 * look["sleeve"]], [-0.47, 0.044 * look["sleeve"], 0.044 * look["sleeve"]]])
        a = circle(28)
        cuff = tube([wrist.point(a, y, o) for y, o in ((-0.519, -0.001), (-0.519, 0.006), (-0.472, 0.0075), (-0.468, 0))], m["jacket"])
        parts.append(limb_part(shade(cuff, 40), look, side))
    opening = lambda y: float(np.interp(y, [SPINE + 0.1, SPINE + 0.2, SPINE + 0.4], [0.0005, 0.038, 0.078]))
    cut(vest, wedge(SPINE + 0.1, SPINE + 0.5, opening, 0.02))
    parts.append(shade(lighten(vest, 2600), 35))
    for y in (0.075, 0.03, -0.015):
        parts.append(shade(ball(on_front(parts[-1] if y == 0.075 else vest, 0.0, SPINE + y, 0.001), [0.0065, 0.0065, 0.0035], m["jacket"], 12, 6), 180))
    collar = Surface([[1.3, 0.075, 0.073, -0.009], [1.37, 0.063, 0.063, -0.011], [1.44, 0.056, 0.058, -0.009]])
    parts.append(arc_band(collar, 1.366, 1.418, 0.22, 0.005, 0.0015, m["jacket"]))
    tie = collar.point(np.array([FRONT]), 1.372, 0.012)[0]
    for side in (1, -1):
        wing = along([tie, tie + [side * 0.012, 0, 0.002], tie + [side * 0.042, 0, -0.003], tie + [side * 0.047, 0, -0.005]], [0.006, 0.009, 0.021, 0.018], m["bow"], 8, 0.42)
        parts.append(shade(wing, 35))
    parts.append(shade(ball(tie + [0, 0, 0.002], [0.0085, 0.0095, 0.0085], m["bow"], 12, 8), 60))
    return parts


def slipover(look, m):
    """A long-sleeved shirt under a knitted slipover with a row of diamonds."""
    torso = torso_surface(look, 0.002)
    ys = np.array([-0.14, -0.1, -0.05, 0.03, 0.1, 0.18, 0.25, 0.31, 0.36, 0.4, 0.43, 0.45]) + SPINE
    body = fuse([tube([torso.point(circle(40), y) for y in ys]), sleeve(look, 1, 0.495, True), sleeve(look, -1, 0.495, True)], 0.008, m["jacket"], 5)
    folds(body, look, 0.007)
    trim_neck(body, 1.385)
    knit = smooth(push_out(copy(body, m["vest"]), 0.0095), 5)
    for side in (1, -1):
        armhole = [(0.136, 1.5), (0.136, 1.32), (0.14, 1.285), (0.15, 1.245), (0.17, 1.21), (0.2, 1.185), (0.2, 0.7), (0.9, 0.7), (0.9, 1.5)]
        cut(knit, prism([(side * x * look["shoulders"], y) for x, y in armhole], -0.4, 0.4))
    parts = [lighten(body, 5200)]
    for side in (1, -1):
        wrist = Surface([[-0.52, 0.038 * look["sleeve"], 0.038 * look["sleeve"]], [-0.47, 0.044 * look["sleeve"], 0.044 * look["sleeve"]]])
        cuff = tube([wrist.point(circle(28), y, o) for y, o in ((-0.519, -0.001), (-0.519, 0.006), (-0.472, 0.0075), (-0.468, 0))], m["jacket"])
        parts.append(limb_part(shade(cuff, 40), look, side))
    low = SPINE + 0.215
    opening = lambda y: float(np.interp(y, [low, SPINE + 0.4], [0.0005, 0.07]))
    cut(knit, wedge(low, SPINE + 0.5, opening, 0.02))
    parts.append(shade(lighten(knit, 3600), 35))
    # Ribbed edges along the neck and the hem.
    for side in (1, -1):
        edge = [on_front(knit, side * (opening(y) + 0.0055), y, 0.0005) for y in np.linspace(low + 0.004, SPINE + 0.385, 14)]
        parts.append(shade(along(edge, [0.0062] * 14, m["cuffs"], 7, 0.7), 40))
    parts.append(ribbed(torso_surface(look, 0.009), SPINE - 0.146, SPINE - 0.098, 160, 0.0085, m["cuffs"]))
    half, tall = 0.03, 0.043
    for k in range(-2, 3):
        rows = []
        for v in np.linspace(-1, 1, 9):
            top = np.array([on_front(knit, k * 0.062 + u * half * (1 - abs(v)) + 0.0004 * u, SPINE + 0.07 + v * tall, 0) for u in np.linspace(-1, 1, 7)])
            rows.append(np.concatenate([top + [0, 0, 0.0024], top[::-1] - [0, 0, 0.004]]))
        parts.append(shade(tube(rows, m["stripe"]), 40))
    collar = Surface([[1.3, 0.085, 0.08, -0.009], [1.37, 0.067, 0.066, -0.011], [1.44, 0.057, 0.059, -0.009]])
    parts.append(arc_band(collar, 1.362, 1.42, 0.3, 0.0055, 0.002, m["jacket"]))
    for y in (1.355, 1.31, 1.265):
        parts.append(shade(ball(on_front(body, 0.0, y, 0.001), [0.006, 0.006, 0.0034], m["buttons"], 12, 6), 180))
    return parts


def apron(look, m):
    hips = torso_surface(look, 0)
    angles_ = np.linspace(-1.85, 1.85, 49) + FRONT
    rows = []
    for y in (1.0, 0.985, 0.94, 0.86, 0.76, 0.64, 0.52, 0.5):
        out = 0.021 + 0.035 * smoothstep(0.95, 0.5, y)
        wave = 0.007 * smoothstep(0.9, 0.55, y) * np.sin(angles_ * 7)
        rows.append(hips.point(angles_, y, out + wave, max(y, 0.86)))
    outer = np.array(rows)
    inner = outer - hips.point(angles_, 0.9, 0.0045) * [1, 0, 1] / 40
    loops = [np.concatenate([outer[:, i], inner[::-1, i]]) for i in range(len(angles_))]
    parts = [shade(tube(loops, m["apron"]), 50)]
    a = circle(48)
    band = tube([hips.point(a, y, o) for y, o in ((0.975, 0.008), (0.977, 0.0275), (1.003, 0.0275), (1.005, 0.008))], m["apron"])
    parts.append(shade(band, 40))
    return join(parts, "apron")


def apron_weights(points):
    weights = np.zeros((len(points), len(BONES)))
    legs = 0.55 * smoothstep(0.86, 0.55, points[:, 1])
    weights[:, 0] = 1 - legs
    for bone in ("thighL", "thighR"):
        weights[:, BONES.index(bone)] = legs / 2
    return weights


def workwear(look, m):
    """The buttoned jacket of a mechanic, with two chest pockets."""
    jacket = torso_surface(look, 0.013)
    ys = np.array([-0.18, -0.17, -0.1, -0.03, 0.06, 0.15, 0.22, 0.27, 0.31, 0.36, 0.4, 0.43, 0.45]) + SPINE
    hull = tube([jacket.point(circle(40), y, p) for y, p in zip(ys, [0.004, 0.012, 0.009, 0.004] + [0] * 9)])
    body = fuse([hull, sleeve(look, 1, 0.5, False), sleeve(look, -1, 0.5, False)], 0.0085, m["jacket"], 5)
    folds(body, look, 0.0085)
    opening = lambda y: float(np.interp(y, [SPINE + 0.26, SPINE + 0.38, SPINE + 0.47], [0.0008, 0.05, 0.066]))
    cut(body, wedge(SPINE + 0.26, SPINE + 0.5, opening, 0.03))
    trim_neck(body, 1.388)
    lighten(body, 6500)
    parts = [body]
    placket = [on_front(body, 0, y, 0.001) for y in np.linspace(SPINE - 0.15, SPINE + 0.255, 22)]
    parts.append(shade(along(placket, [0.017] * 22, m["cuffs"], 8, 0.22), 30))
    for y in np.linspace(SPINE - 0.1, SPINE + 0.225, 5):
        parts.append(shade(ball(on_front(body, 0, y, 0.0055), [0.0075, 0.0075, 0.0035], m["buttons"], 12, 6), 180))
    for side in (1, -1):
        parts.append(patch(body, side * 0.085 * look["shoulders"], SPINE + 0.2, 0.034, 0.075, m["jacket"]))
        parts.append(patch(body, side * 0.085 * look["shoulders"], SPINE + 0.268, 0.037, 0.022, m["cuffs"], 0.0035))
        wrist = Surface([[-0.52, 0.04 * look["sleeve"], 0.04 * look["sleeve"]], [-0.47, 0.047 * look["sleeve"], 0.047 * look["sleeve"]]])
        cuff = tube([wrist.point(circle(28), y, o) for y, o in ((-0.516, -0.001), (-0.516, 0.006), (-0.48, 0.0065), (-0.476, 0))], m["cuffs"])
        parts.append(limb_part(shade(cuff, 40), look, side))
    neck_line = Surface([[1.3, 0.1, 0.092, -0.008], [1.36, 0.084, 0.079, -0.011], [1.4, 0.077, 0.074, -0.013], [1.45, 0.076, 0.074, -0.014]])
    parts.append(arc_band(neck_line, 1.358, 1.425, 0.8, 0.0065, 0.0035, m["collar"]))
    return parts


def cardigan(look, m):
    """A buttoned knitted jacket with a deep neck, over a blouse."""
    knit = torso_surface(look, 0.013)
    ys = np.array([-0.13, -0.118, -0.06, 0.0, 0.06, 0.15, 0.22, 0.27, 0.31, 0.36, 0.4, 0.43, 0.45]) + SPINE
    hull = tube([knit.point(circle(40), y, p) for y, p in zip(ys, [-0.002, 0.008, 0.012, 0.008, 0.003] + [0] * 8)])
    body = fuse([hull, sleeve(look, 1, 0.485, True), sleeve(look, -1, 0.485, True)], 0.0085, m["jacket"], 5)
    folds(body, look, 0.007)
    low = SPINE + 0.17
    opening = lambda y: float(np.interp(y, [low, SPINE + 0.3, SPINE + 0.38, SPINE + 0.47], [0.0008, 0.044, 0.06, 0.07]))
    cut(body, wedge(low, SPINE + 0.5, opening, 0.03))
    trim_neck(body, 1.388)
    lighten(body, 6500)
    parts = [body]
    # One ribbed band runs down the front and splits into the two sides of the neck.
    placket = [on_front(body, 0, y, 0.0005) for y in np.linspace(SPINE - 0.075, low - 0.002, 22)]
    parts.append(shade(along(placket, [0.014] * 22, m["cuffs"], 8, 0.3), 30))
    for side in (1, -1):
        edge = [on_front(body, side * (opening(y) + 0.006), y, 0) for y in np.linspace(low + 0.002, 1.38, 22)]
        parts.append(shade(along(edge, [0.0078] * 22, m["cuffs"], 8, 0.65), 40))
        parts.append(patch(body, side * 0.092 * look["waist"], SPINE + 0.02, 0.036, 0.062, m["jacket"]))
        parts.append(patch(body, side * 0.092 * look["waist"], SPINE + 0.026, 0.0375, 0.014, m["cuffs"], 0.003))
        wrist = Surface([[-0.52, 0.036 * look["sleeve"], 0.036 * look["sleeve"]], [-0.47, 0.044 * look["sleeve"], 0.044 * look["sleeve"]]])
        parts.append(limb_part(ribbed(wrist, -0.52, -0.474, 64, 0.0045, m["cuffs"]), look, side))
    for y in np.linspace(SPINE - 0.05, low - 0.02, 5):
        parts.append(shade(ball(on_front(body, 0, y, 0.0045), [0.0078, 0.0078, 0.0036], m["buttons"], 14, 6), 180))
    parts.append(shade(ribbed(knit, SPINE - 0.15, SPINE - 0.1, 160, 0.009, m["cuffs"]), 30))
    # The round collar of the blouse lies on the neck of the cardigan.
    neck_line = Surface([[1.3, 0.088, 0.083, -0.009], [1.37, 0.07, 0.069, -0.011], [1.44, 0.06, 0.062, -0.009]])
    parts.append(arc_band(neck_line, 1.358, 1.408, 0.32, 0.0055, 0.003, m["collar"]))
    return parts


def patch(body, x, y, half, tall, material, out=0.0):
    """A flat piece of cloth sewn on the front, with its upper edge at `y`."""
    rows = []
    for v in np.linspace(0, 1, 6):
        across = np.linspace(-1, 1, 7) * half * (1 if v < 0.8 else 0.93)
        rows.append(np.array([on_front(body, x + u, y - v * tall, 0) for u in across]))
    top = np.array(rows)
    outer, inner = top + [0, 0, 0.0055 + out], top - [0, 0, 0.004]
    loops = [np.concatenate([a, b[::-1]]) for a, b in zip(outer, inner)]
    return shade(tube(loops, material), 40)


def bare_arms(look, m, start=0.1):
    f = look["sleeve"]
    rings = [[-0.52, 0.0225 * look["hand"]], [-0.505, 0.0243 * look["hand"]], [-0.485, 0.0252 * look["hand"]], [-0.42, 0.034 * f], [-0.34, 0.041 * f], [-0.27, 0.039 * f], [-0.2, 0.043 * f], [-start, 0.045 * f]]
    return [limb_part(shade(loft([[y, r, r] for y, r in rings], m["skin"], 18), 180), look, side) for side in (1, -1)]


def short_sleeve(look, side, end, wide):
    f = look["sleeve"]
    part = loft([[y, r * f, r * f] for y, r in ((-end, 0.064 * wide), (-end + 0.01, 0.07 * wide), (-0.1, 0.07 * (wide + 1) / 2), (-0.03, 0.068), (0.03, 0.06), (0.07, 0.03))], sides=20)
    return limb_part(part, look, side)


def open_sleeves(body, look, end, wide):
    """Hollows the ends, so that the arms come out of the sleeves."""
    f = look["sleeve"]
    for side in (1, -1):
        cut(body, limb_part(loft([[y, r, r] for y, r in ((-end - 0.03, 0.06 * f * wide), (-end + 0.05, 0.058 * f * wide), (-end + 0.055, 0.03 * f))], sides=20), look, side))


def scrubs(look, m):
    """The short-sleeved tunic of a hospital porter, with his name badge."""
    tunic = torso_surface(look, 0.009)
    ys = np.array([-0.19, -0.18, -0.1, -0.03, 0.06, 0.15, 0.22, 0.27, 0.31, 0.36, 0.4, 0.43, 0.45]) + SPINE
    hull = tube([tunic.point(circle(40), y, p) for y, p in zip(ys, [0.01, 0.017, 0.012, 0.006, 0.003] + [0] * 8)])
    body = fuse([hull, short_sleeve(look, 1, 0.21, 1.0), short_sleeve(look, -1, 0.21, 1.0)], 0.008, m["jacket"], 4)
    folds(body, look, 0.006)
    opening = lambda y: float(np.interp(y, [SPINE + 0.27, SPINE + 0.38, SPINE + 0.47], [0.0008, 0.05, 0.066]))
    trim_neck(body, 1.388)
    cut(body, wedge(SPINE + 0.27, SPINE + 0.5, opening, 0.03))
    open_sleeves(body, look, 0.21, 1.0)
    lighten(body, 6000)
    parts = [body]
    for side in (1, -1):
        edge = [on_front(body, side * (opening(y) + 0.0045), y, 0) for y in np.linspace(SPINE + 0.275, 1.375, 12)]
        parts.append(shade(along(edge, [0.0055] * 12, m["cuffs"], 6), 30))
    parts.append(patch(body, 0.075, SPINE + 0.2, 0.034, 0.075, m["jacket"]))
    for x, material in ((0.062, "bow"), (0.074, "badge")):
        at = on_front(body, x, SPINE + 0.195, 0.004)
        parts.append(shade(along([at - [0, 0.03, 0], at + [0, 0.012, 0], at + [0, 0.022, 0]], [0.0035] * 3, m[material], 8), 40))
    at = on_front(body, -0.075, SPINE + 0.185, 0.006)
    parts.append(shade(box(at, [0.052, 0.034, 0.004], m["badge"], 0.0015), 30))
    parts.append(shade(box(at + [0, 0.011, 0.0022], [0.05, 0.009, 0.0022], m["bow"], 0.0005), 30))
    parts.append(shade(box(at + [0, 0.022, 0.0005], [0.012, 0.014, 0.006], m["soles"], 0.001), 30))
    parts += bare_arms(look, m)
    collar = Surface([[1.3, 0.1, 0.09, -0.008], [1.37, 0.082, 0.08, -0.012], [1.44, 0.074, 0.072, -0.012]])
    parts.append(arc_band(collar, 1.362, 1.4, 0.85, 0.005, 0.002, m["cuffs"]))
    # Nobody could make him take off the bow tie.
    tie = Surface([[1.3, 0.075, 0.073, -0.009], [1.37, 0.063, 0.063, -0.011], [1.44, 0.056, 0.058, -0.009]]).point(np.array([FRONT]), 1.374, 0.01)[0]
    for side in (1, -1):
        parts.append(shade(along([tie, tie + [side * 0.012, 0, 0.002], tie + [side * 0.042, 0, -0.003], tie + [side * 0.047, 0, -0.005]], [0.006, 0.009, 0.021, 0.018], m["bow"], 8, 0.42), 35))
    parts.append(shade(ball(tie + [0, 0, 0.002], [0.0085, 0.0095, 0.0085], m["bow"], 12, 8), 60))
    return parts


def camp(look, m):
    """A short-sleeved shirt worn open at the neck, with a gold chain below it."""
    shirt = torso_surface(look, 0.01)
    ys = np.array([-0.19, -0.18, -0.1, -0.03, 0.06, 0.15, 0.22, 0.27, 0.31, 0.36, 0.4, 0.43, 0.45]) + SPINE
    hull = tube([shirt.point(circle(40), y, p) for y, p in zip(ys, [0.01, 0.017, 0.012, 0.006, 0.003] + [0] * 8)])
    body = fuse([hull, short_sleeve(look, 1, 0.23, 1.08), short_sleeve(look, -1, 0.23, 1.08)], 0.008, m["jacket"], 4)
    folds(body, look, 0.007)
    low = SPINE + 0.25
    opening = lambda y: float(np.interp(y, [low, SPINE + 0.38, SPINE + 0.47], [0.0008, 0.058, 0.072]))
    trim_neck(body, 1.388)
    cut(body, wedge(low, SPINE + 0.5, opening, 0.03))
    open_sleeves(body, look, 0.23, 1.06)
    lighten(body, 6500)
    parts = [body]
    # The seam with its buttons, and a pocket.
    seam = [on_front(body, 0.012, y, 0.0004) for y in np.linspace(SPINE - 0.165, low - 0.004, 16)]
    parts.append(shade(along(seam, [0.0024] * 16, m["cuffs"], 6), 30))
    for y in (-0.12, -0.03, 0.06, 0.15, 0.225):
        parts.append(shade(ball(on_front(body, 0.0, SPINE + y, 0.001), [0.0062, 0.0062, 0.0034], m["buttons"], 12, 6), 180))
    if "stripe" in m:
        # A broad stripe on both sides, from the hem up to the collar.
        for side in (1, -1):
            rows = []
            for y in np.linspace(SPINE - 0.172, low + 0.07, 26):
                top = np.array([on_front(body, side * x, y, 0) for x in np.linspace(0.05, 0.084, 6)])
                rows.append(np.concatenate([top + [0, 0, 0.0028], top[::-1] - [0, 0, 0.004]]))
            parts.append(shade(tube(rows, m["stripe"]), 40))
    else:
        parts.append(patch(body, 0.088 * look["shoulders"], SPINE + 0.2, 0.034, 0.07, m["jacket"]))
        parts.append(patch(body, 0.088 * look["shoulders"], SPINE + 0.262, 0.036, 0.012, m["cuffs"], 0.003))
    # The collar lies open on the chest and goes around the neck.
    for side in (1, -1):
        rows = []
        for y in np.linspace(low + 0.012, SPINE + 0.392, 14):
            t = (y - low) / (SPINE + 0.392 - low)
            width = np.interp(t, [0, 0.42, 0.56, 1], [0.004, 0.044, 0.05, 0.03])
            top = np.array([on_front(body, side * (opening(y) + 0.001 + width * u), y, 0) for u in np.linspace(0, 1, 5)])
            out = np.array([0.0025, 0.0085, 0.0085, 0.0075, 0.0055])[:, None] * [0, 0, 1]
            rows.append(np.concatenate([top + out, top[::-1] - [0, 0, 0.004]]))
        parts.append(shade(tube(rows, m["collar"]), 30))
    parts += bare_arms(look, m)
    collar = Surface([[1.3, 0.106, 0.096, -0.008], [1.37, 0.092, 0.088, -0.012], [1.44, 0.07, 0.069, -0.012]])
    parts.append(arc_band(collar, 1.352, 1.398, 0.9, 0.0055, 0.0, m["collar"]))
    return parts


def neck_chain(shirt, m):
    """Lies on the shirt. Its ends go under the collar."""
    x = np.linspace(-0.058, 0.058, 60)
    path = [on_front(shirt, u, 1.31 + 0.06 * (abs(u) / 0.058) ** 1.7, 0.0022) for u in x]
    return shade(along(path, [0.0024 + 0.001 * (k % 2) for k in range(60)], m["chain"], 6), 60)


GOWN_HEM = 0.5


def gown(look, m):
    """A wide hospital gown over bare legs."""
    torso = torso_surface(look, 0.016)
    hips = Surface([[GOWN_HEM, 0.248, 0.21, 0.02], [0.7, 0.238, 0.198, 0.024], [0.88, 0.226, 0.184, 0.026]])
    a = circle(48)
    rows = []
    for y in (GOWN_HEM, GOWN_HEM + 0.012, 0.6, 0.7, 0.78):
        wave = 0.007 * smoothstep(0.85, 0.5, y) * np.sin(a * 9 + 0.6)
        rows.append(hips.point(a, y, wave - (0.006 if y == GOWN_HEM else 0)))
    rows += [torso.point(a, SPINE + y, p) for y, p in ((-0.08, 0.022), (0.0, 0.014), (0.08, 0.008), (0.16, 0.005), (0.24, 0.002), (0.31, 0), (0.36, 0), (0.4, 0), (0.43, 0), (0.45, 0))]
    body = fuse([tube(rows), short_sleeve(look, 1, 0.24, 1.18), short_sleeve(look, -1, 0.24, 1.18)], 0.0085, m["jacket"], 4)
    folds(body, look, 0.007)
    open_sleeves(body, look, 0.24, 1.15)
    cut(body, loft([[GOWN_HEM - 0.05, 0.237, 0.199, 0.02], [0.7, 0.226, 0.186, 0.024], [0.8, 0.2, 0.16, 0.026]], sides=48, power=2.0))
    trim_neck(body, 1.385)
    lighten(body, 7000)
    neck_line = Surface([[1.3, 0.1, 0.092, -0.008], [1.36, 0.086, 0.08, -0.011], [1.4, 0.078, 0.075, -0.013], [1.45, 0.076, 0.074, -0.014]])
    return [body, arc_band(neck_line, 1.366, 1.392, 0.0, 0.005, 0, m["collar"]), *bare_arms(look, m)]


def gown_weights(points, look):
    """The skirt is carried by the thighs, the rest moves like a jacket."""
    weights = arm_weights(points, look)
    legs = 0.92 * smoothstep(0.92, 0.72, points[:, 1])
    left = smoothstep(-0.07, 0.07, points[:, 0])
    weights *= (1 - legs)[:, None]
    weights[:, BONES.index("thighL")] += legs * left
    weights[:, BONES.index("thighR")] += legs * (1 - left)
    return weights


FRONT = np.pi / 2
JACKETS = {"bomber": bomber, "blazer": blazer, "waiter": waiter, "slipover": slipover, "workwear": workwear, "scrubs": scrubs, "camp": camp, "gown": gown, "cardigan": cardigan}


def hand(look, side, material):
    size = look["hand"]
    parts = [ball([0, -0.038, 0], [0.0155, 0.043, 0.036], None, 16, 10), along([[0, 0.03, 0], [0, 0.0, 0], [0, -0.03, 0]], [0.0225, 0.0235, 0.024], None, 12, 0.85)]
    for z, length, start in ((0.0265, 0.062, 0.066), (0.0088, 0.071, 0.071), (-0.009, 0.066, 0.069), (-0.0262, 0.05, 0.062)):
        path = [[0, -start + 0.02, z * 0.92], [-0.001, -start, z], [-0.005, -start - length * 0.45, z * 1.02], [-0.014, -start - length * 0.82, z * 1.0], [-0.021, -start - length, z * 0.98]]
        parts.append(along(path, [0.0088, 0.0093, 0.0088, 0.0078, 0.0045], None, 10))
        parts.append(ball(path[3], 0.0078, None, 10, 6))
    parts.append(along([[-0.002, -0.012, 0.018], [-0.006, -0.03, 0.036], [-0.01, -0.052, 0.05], [-0.013, -0.074, 0.055], [-0.014, -0.082, 0.056]], [0.012, 0.0125, 0.0105, 0.009, 0.005], None, 10))
    item = fuse(parts, 0.0031, material, 3)
    lighten(item, 2400)
    move(item, lambda p: p * size + [0, -UPPER_ARM - FOREARM, 0])
    return shade(limb_part(item, look, side), 180)


def trousers(look, m):
    h = look["hips"]
    pelvis = loft([[0.79, 0.09 * h, 0.075], [0.83, 0.142 * h, 0.108], [0.88, 0.158 * h, 0.116], [0.94, 0.15 * h, 0.108], [1.0, 0.14 * h * look["waist"], 0.1]], None, 32, 2.3)
    parts = [pelvis]
    f = look["leg"]
    rings = [[-0.755, 0.05 * f], [-0.74, 0.056 * f], [-0.68, 0.055 * f], [-0.55, 0.056 * f], [-0.42, 0.058 * f], [-0.36, 0.06 * f], [-0.18, 0.071 * (f + h) / 2], [-0.05, 0.078 * h], [0.03, 0.07 * h]]
    for side in (1, -1):
        parts.append(limb_part(loft([[y, r, r * 1.04] for y, r in rings], None, 20), look, side, LEG_OUT, hip_of(look)))
    item = fuse(parts, 0.0085, m["trousers"], 5)
    points = coords(item)
    normals = np.empty(len(points) * 3)
    item.data.vertices.foreach_get("normal", normals)
    normals = to_game(normals.reshape(-1, 3))
    change = np.zeros(len(points))
    for side in (1, -1):
        local = hang(points * [side, 1, 1], LEG_OUT, hip_of(look))
        s = -local[:, 1]
        crease = wrinkle(np.stack([local[:, 0], s + local[:, 2] * 0.4, local[:, 2]], 1), (8, 30, 8), 11 + side)
        place = np.exp(-(((s - 0.7) / 0.07) ** 2)) + 0.6 * np.exp(-(((s - THIGH) / 0.06) ** 2)) + 0.5 * np.exp(-(((s - 0.02) / 0.05) ** 2))
        change += np.where(points[:, 0] * side > 0, crease * place, 0)
    set_coords(item, points + normals * (change * 0.009 * look["trouserFolds"])[:, None])
    return shade(lighten(item, 4200), 38)


def slipper(look, side, m):
    """A sock in a felt slipper that is open at the heel."""
    ankle = THIGH + SHIN
    sock = loft([[-0.05, 0.036, 0.1, 0.036], [-0.03, 0.039, 0.106, 0.036], [-0.008, 0.037, 0.09, 0.022], [0.015, 0.036, 0.062, 0.002], [0.045, 0.036, 0.047, -0.01], [0.075, 0.036, 0.042, -0.012]], None, 28, 2.3)
    sock = fuse([sock], 0.0055, m["socks"], 3)
    felt = loft([[-0.053, 0.047, 0.122, 0.043], [-0.03, 0.0485, 0.121, 0.042], [-0.004, 0.0455, 0.107, 0.033], [0.012, 0.038, 0.08, 0.026], [0.02, 0.022, 0.05, 0.03]], None, 32, 2.3)
    felt = fuse([felt], 0.0055, m["shoes"], 3)
    # Only the front of the foot is covered.
    cut(felt, box([0, 0, -0.06], [0.3, 0.3, 0.2], None, 0))
    lighten(sock, 900), lighten(felt, 1100)
    sole = loft([[-0.065, 0.047, 0.123, 0.044], [-0.061, 0.0505, 0.1275, 0.044], [-0.05, 0.0505, 0.1275, 0.044], [-0.046, 0.048, 0.125, 0.043]], m["soles"], 36, 2.4)
    item = join([shade(sock, 40), shade(felt, 40), shade(sole, 35)])
    move(item, lambda p: p + [0, -ankle, 0])
    return limb_part(item, look, side, LEG_OUT, hip_of(look))


def shoe(look, side, m):
    if look.get("slippers"):
        return slipper(look, side, m)
    ankle = THIGH + SHIN
    narrow = lambda p: np.stack([p[:, 0] * np.interp(p[:, 2], [-0.08, -0.02, 0.09, 0.16], [0.82, 0.8, 1.04, 0.9]) + np.interp(p[:, 2], [0, 0.17], [0, -0.008]), p[:, 1], p[:, 2]], 1)
    upper = loft([[-0.052, 0.046, 0.121, 0.043], [-0.03, 0.047, 0.12, 0.042], [-0.008, 0.043, 0.1, 0.026], [0.015, 0.038, 0.068, 0.004], [0.045, 0.036, 0.047, -0.01], [0.075, 0.034, 0.04, -0.012]], None, 32, 2.3)
    move(upper, narrow)
    upper = fuse([upper], 0.0055, m["shoes"], 4)
    lighten(upper, 1300)
    sole = loft([[-0.065, 0.045, 0.121, 0.044], [-0.061, 0.0485, 0.1255, 0.044], [-0.036, 0.0495, 0.1265, 0.044], [-0.032, 0.046, 0.122, 0.043]], m["soles"], 36, 2.4)
    parts = [shade(upper, 40), shade(move(sole, narrow), 35)]
    if look["laces"]:
        for z, y in ((0.062, 0.0), (0.08, -0.008), (0.098, -0.016)):
            path = [[x, 0, 0] for x in np.linspace(-0.024, 0.024, 7)]
            line = [on_front_down(parts[0], x, z) + [0, 0.001, 0] for x, _, _ in path]
            parts.append(shade(along(line, [0.0032] * 7, m["soles"], 6), 60))
    item = join(parts)
    move(item, lambda p: p + [0, -ankle, 0])
    return limb_part(item, look, side, LEG_OUT, hip_of(look))


def on_front_down(item, x, z):
    hit, place, _, _ = item.ray_cast(Vector((x, -z, 1)), Vector((0, 0, -1)))
    if not hit:
        raise ValueError(f"no shoe at {x}, {z}")
    return np.array([place.x, place.z, -place.y])


def create_body(look, m):
    """Returns one object with all clothes and hands, and its bone weights."""
    parts = []
    if look["jacket"] in ("waiter", "slipover"):
        jacket_parts = JACKETS[look["jacket"]](look, m)
        shade(jacket_parts[0], 32)
        parts += [(item, "arm") for item in jacket_parts]
        return finish_body(look, m, parts)
    if look["jacket"] == "gown":
        parts = [(item, "gown") for item in gown(look, m)]
        shade(parts[0][0], 32)
        return finish_body(look, {**m, "trousers": m["skin"]}, parts)
    shirt_surface = torso_surface(look, -0.004)
    shirt = tube([shirt_surface.point(circle(40), y) for y in np.linspace(SPINE - 0.12, SPINE + (0.44 if look["jacket"] == "blazer" else 0.418), 26)], m["shirt"])
    if look["jacket"] in ("bomber", "workwear", "scrubs", "camp", "cardigan"):
        move(shirt, lambda p: p + np.stack([np.zeros(len(p)), np.zeros(len(p)), 0.004 * wrinkle(p, (12, 16, 6), 2) * smoothstep(1.36, 1.25, p[:, 1])], 1))
        band = Surface([[1.36, 0.066, 0.064, -0.01], [1.4, 0.0585, 0.058, -0.011]])
        neckband = arc_band(band, 1.372, 1.391, 0.0, 0.004, 0, m["shirt"])
        parts.append((neckband, "arm"))
    # Narrow shoulders keep the shirt inside the jacket when an arm is raised.
    move(shirt, lambda p: p * np.stack([1 - 0.24 * smoothstep(0.98, 1.08, p[:, 1]) * smoothstep(1.4, 1.34, p[:, 1]), np.ones(len(p)), np.ones(len(p))], 1))
    if look["jacket"] in ("workwear", "scrubs", "camp"):
        # Only the part behind the open neck shows. Keep the rest away from the armpits.
        move(shirt, lambda p: p * np.stack([1 - 0.36 * smoothstep(1.35, 1.28, p[:, 1]), np.ones(len(p)), np.ones(len(p))], 1))
    parts.append((shade(shirt, 180), "torso"))
    chain = [(neck_chain(shirt, m), "torso")] if "chain" in m else []
    for item in JACKETS[look["jacket"]](look, m):
        parts.append((item, "arm"))
    shade(parts[-len(parts) + (1 if look["jacket"] == "blazer" else 2)][0], 32)
    return finish_body(look, m, parts + chain)


def finish_body(look, m, parts):
    """Adds what every character has and weighs everything."""
    parts.append((trousers(look, m), "leg"))
    if look["jacket"] == "waiter":
        parts.append((apron(look, m), "apron"))
    n = look.get("neck", 1)
    neck = loft([[1.33, 0.054 * n, 0.054 * n, -0.012], [1.4, 0.047 * n, 0.049 * n, -0.01], [1.45, 0.045 * n, 0.05 * n, -0.006], [1.5, 0.047 * n, 0.055, 0.0]], m["skin"], 24)
    parts.append((shade(neck, 180), "neck"))
    for side in (1, -1):
        parts.append((hand(look, side, m["skin"]), ("hand", side)))
        parts.append((shoe(look, side, m), ("foot", side)))
    weights = []
    for item, kind in parts:
        p = coords(item)
        if kind == "arm":
            weights.append(spread(edges_of(item), arm_weights(p, look), 5 if len(p) > 1500 else 0, 0.6))
        elif kind == "gown":
            weights.append(spread(edges_of(item), gown_weights(p, look), 5 if len(p) > 1500 else 0, 0.6))
        elif kind == "torso":
            weights.append(torso_weights(p))
        elif kind == "leg":
            weights.append(leg_weights(p, look))
        elif kind == "apron":
            weights.append(apron_weights(p))
        elif kind == "neck":
            weights.append(neck_weights(p))
        elif kind[0] == "hand":
            weights.append(hand_weights(p, look, kind[1]))
        else:
            weights.append(foot_weights(p, kind[1]))
    return join([item for item, _ in parts], "body"), np.concatenate(weights)


def joints(look):
    """Start, end and parent of every bone."""
    bones = {
        "hips": ([0, 0.9, 0], [0, 0.96, 0], None), "spine": ([0, 0.96, 0], [0, 1.14, 0], "hips"), "chest": ([0, 1.14, 0], NECK, "spine"),
        "neck": (NECK, HEAD_JOINT, "chest"), "head": (HEAD_JOINT, HEAD_JOINT + [0, 0.2, 0], "neck"),
    }
    for side, letter in ((1, "L"), (-1, "R")):
        arm = lambda s: swing([[0, -s, 0]], ARM_OUT, shoulder_of(look))[0] * [side, 1, 1]
        leg = lambda s: swing([[0, -s, 0]], LEG_OUT, hip_of(look))[0] * [side, 1, 1]
        wrist = UPPER_ARM + FOREARM
        bones["upperArm" + letter] = (arm(0), arm(UPPER_ARM), "chest")
        bones["foreArm" + letter] = (arm(UPPER_ARM), arm(wrist), "upperArm" + letter)
        bones["hand" + letter] = (arm(wrist), arm(wrist + KNUCKLES), "foreArm" + letter)
        bones["fingers" + letter] = (arm(wrist + KNUCKLES), arm(wrist + KNUCKLES + 0.07), "hand" + letter)
        bones["thigh" + letter] = (leg(0), leg(THIGH), "hips")
        bones["shin" + letter] = (leg(THIGH), leg(THIGH + SHIN), "thigh" + letter)
        bones["foot" + letter] = (leg(THIGH + SHIN), leg(THIGH + SHIN + 0.06), "shin" + letter)
    return bones
