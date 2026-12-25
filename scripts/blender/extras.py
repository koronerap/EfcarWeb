"""Things that a character wears only in some shots. Each is an object of its own
that follows the bones like the clothes do. The game hides them by their names."""
import numpy as np
from body import FOREARM, UPPER_ARM, arm_weights, hand_weights, limb_part, on_front
from shapes import *


def around_hand(look, side, rows, material):
    """Rings of points of a hand that hangs straight down, with its wrist at zero."""
    item = tube([np.asarray(row) * look["hand"] + [0, -UPPER_ARM - FOREARM, 0] for row in rows], material)
    return limb_part(item, look, side)


def oval(y, across, deep, out=0.0, shift=0.0, sides=28):
    a = circle(sides)
    return np.stack([np.cos(a) * (across + out), np.full(sides, y), np.sin(a) * (deep + out) + shift], 1)


def tear(look, body, m):
    """A small slit in the shirt. The vest shows in it."""
    x, y, turn = -0.088 * look["waist"], 1.075, np.radians(28)
    def lens(half, tall, out, wild=0.0):
        points = []
        for k, a in enumerate(circle(26)):
            u, v = np.cos(a) * half, np.sign(np.sin(a)) * abs(np.sin(a)) ** 1.5 * tall * (1 + wild * (-1) ** k)
            points.append(on_front(body, x + u * np.cos(turn) - v * np.sin(turn), y + u * np.sin(turn) + v * np.cos(turn), 0) + [0, 0, out])
        return np.array(points)
    cloth = tube([lens(0.034, 0.0135, -0.004), lens(0.034, 0.0135, 0.0018, 0.14), lens(0.028, 0.0085, 0.0052, 0.1), lens(0.0255, 0.0065, 0.0032, 0.1)], m["cuffs"], top=False)
    inside = tube([lens(0.026, 0.007, -0.004), lens(0.026, 0.007, 0.0022)], m["shirt"])
    item = join([shade(cloth, 30), shade(inside, 30)], "tear")
    return item, arm_weights(coords(item), look)


def bandage(look, _, m):
    """Wound around the right hand and all its fingers. Only the thumb looks out."""
    low = -0.148
    rows = [oval(0.03, 0.0255, 0.0265)]
    for k, y in enumerate(np.linspace(0.028, low, 34)):
        across = np.interp(y, [low, -0.12, -0.06, -0.03, 0.0, 0.028], [0.013, 0.0175, 0.0195, 0.0225, 0.0265, 0.0265])
        deep = np.interp(y, [low, -0.12, -0.06, -0.035, 0.0, 0.028], [0.027, 0.0385, 0.0415, 0.0405, 0.0315, 0.0275])
        # Every turn lies on the one before it, and the fingers bend a little.
        ring = oval(y, across, deep, 0.0036 - 0.0016 * (k % 3), 0.001)
        rows.append(ring - [np.interp(y, [low, -0.07], [0.018, 0.0]), 0, 0])
    rows.append(oval(low - 0.004, 0.008, 0.018) - [0.0185, 0, 0])
    item = join([shade(around_hand(look, -1, rows, m["bandage"]), 50)], "bandage")
    return item, hand_weights(coords(item), look, -1)


def watch(look, _, m):
    """On the left wrist, just below the sleeve."""
    strap = around_hand(look, 1, [oval(0.004, 0.0262, 0.0268), oval(0.004, 0.0262, 0.0268, 0.0028), oval(-0.011, 0.0262, 0.0278, 0.0028), oval(-0.011, 0.0262, 0.0278)], m["watchStrap"])
    a = circle(24)
    disc = lambda r, out: np.stack([np.full(24, out), np.sin(a) * r - 0.0035, np.cos(a) * r], 1)
    case = around_hand(look, 1, [disc(0.0165, 0.0255), disc(0.0165, 0.0335), disc(0.0145, 0.0345)], m["watchCase"])
    face = around_hand(look, 1, [disc(0.0132, 0.0338), disc(0.0132, 0.0352)], m["watchFace"])
    item = join([shade(strap, 40), shade(case, 40), shade(face, 40)], "watch")
    return item, hand_weights(coords(item), look, 1)


EXTRAS = {"tear": tear, "bandage": bandage, "watch": watch}
