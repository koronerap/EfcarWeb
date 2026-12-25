"""The inside of every vehicle, each with a character of its own. The parts are in
cockpit_kit.py. Distances count from the eyes of the driver: `x` toward the middle
of the car, below, ahead. On the dashboard `x` counts from the middle of the car."""
import numpy as np

from cockpit_kit import *


def turned_to_driver(depth=0.045, start=0.0, end=-0.3):
    """The passenger's side of the dashboard stands further away."""
    return lambda x: depth * smoothstep(start, end, np.asarray(x, float))


def curved(depth):
    """Both ends come closer, like in a bus."""
    return lambda x: -depth * np.asarray(x, float) ** 2


def lid(c, material, width=0.38, height=0.1, down=0.1, handle=True, x=None):
    """The glove box."""
    x = -c.eyes[0] - 0.02 if x is None else x
    c.on(plate(width, height, 0.012, material, 0.01, 0.004, -0.004), x, down)
    if handle:
        c.on(plate(0.06, 0.013, 0.012, c.m["metal"], 0.004, 0.003, 0.004), x, down - height * 0.3)


def tissues(c, x, ahead):
    """No family car is without a box of tissues."""
    m = c.m
    y = c.deck + 0.028
    c.parts.append(box([x, y, c.eyes[2] + ahead], [0.17, 0.05, 0.085], m["accent"], 0.006))
    c.parts.append(box([x, y + 0.0255, c.eyes[2] + ahead], [0.08, 0.002, 0.026], m["ivory"], 0))
    rows = [[0.0, 0.03, 0.007], [0.018, 0.026, 0.011], [0.036, 0.034, 0.006], [0.05, 0.016, 0.003]]
    tissue = shade(loft(rows, m["ivory"], 18), 180)
    c.parts.append(move(tissue, lambda p: p * [1 + 0.0, 1, 1] + np.stack([0.012 * np.sin(p[:, 1] * 90), 0 * p[:, 0], 0.006 * np.sin(p[:, 0] * 160)], 1) + [x, y + 0.026, c.eyes[2] + ahead]))


def coupe(c, m):
    c.shell()
    c.dashboard(m["dash"], 0.655, "soft", bow=turned_to_driver())
    c.panel(m["trim"], 0.3, 0.26)
    c.cowl(0, 0.327, 0.612, 0.292, 0.148)
    for name, x in (("Revs", -0.064), ("Speed", 0.064)):
        c.dial(name, x, 0.33, 0.053)
    # Three more gauges for those who tuned the engine.
    for x, angle in ((0.062, -30), (0.0, 25), (-0.062, 60)):
        c.on(c.gauge(0.0225, angle), x, 0.026, turn=-0.2)
    c.on(c.radio(0.186, 0.05), 0, 0.09)
    for x in (0.058, 0, -0.058):
        c.on(c.knob(0.0155, m["dash"]), x, 0.146)
    for x in (0.68, 0.13, -0.13, -0.68):
        c.on(c.round_vent(0.031), x, 0.035)
    lid(c, m["dash"])
    c.strip(m["metal"], 0.03, 0.006, left=-0.18, right=-0.62)
    c.wheel(mark=m["stitch"], badge=m["stitch"], spokes=(3, 177, 270))
    c.column()
    c.lever("pear", ring=m["stitch"])
    c.brake_stick()
    c.console()
    c.doors(grille=True)
    c.seats("bucket", m["leather"], m["cloth"])
    c.mirror(0.25, 0.058)
    c.visors()


def sedan(c, m):
    c.shell()
    c.dashboard(m["dash"], 0.64, "thick", bow=turned_to_driver(0.06, 0.02, -0.26))
    c.panel(m["dash"], 0.3, 0.2)
    c.strip(m["wood"], 0.022, 0.04, 0.007, left=0.13)
    c.strip(m["metal"], 0.0435, 0.0035, 0.0085, left=0.13)
    c.cowl(0, 0.332, 0.6, 0.37, 0.136, power=5)
    for name, x in (("Speed", -0.056), ("Revs", 0.056)):
        c.dial(name, x, 0.333, 0.05)
    for x, angle in ((-0.137, 40), (0.137, -20)):
        c.inside(c.gauge(0.021, angle), x, 0.343)
    c.on(c.vent(0.086, 0.044, 4), 0.053, -0.052, 0.014, turn=-0.16)
    c.on(c.vent(0.086, 0.044, 4), -0.053, -0.052, 0.014, turn=-0.16)
    c.on(c.vent(0.1, 0.044, 4), 0.645, -0.05, 0.014)
    c.on(c.vent(0.1, 0.044, 4), -0.645, -0.05, 0.014)
    c.on(c.radio(0.18, 0.052, 0.6, True, 5), 0, 0.082, turn=-0.12)
    c.on(c.buttons(6, 2, 0.024, 0.014, lit=((1, 0), (4, 1))), 0, 0.142, turn=-0.12)
    lid(c, m["dash"], 0.4, 0.115, 0.11)
    c.wheel(radius=0.186, tube=0.0162, spokes=(18, 162, 222, 318), spoke="wide", spoke_material=m["trim"], hub=0.052, hub_shape=(0.15, 0.1), badge=m["metal"])
    c.column()
    c.lever("cap", material=m["wood"])
    c.brake_stick(material=m["trim"], ring=m["metal"])
    c.console(m["dash"], 0.22, edge=0.03)
    c.doors(m["dash"], m["leather"], m["dash"], rest=m["leather"])
    c.seats("comfort")
    c.mirror(0.21, 0.062)
    c.visors()


def hatch(c, m):
    c.shell()
    c.dashboard(m["dash"], 0.65, "sharp", stitch=False, soft=20)
    c.panel(m["trim"], 0.3, 0.14, soft=20)
    c.strip(m["paint"], 0.03, 0.013, left=-0.13)
    c.cowl(0, 0.325, 0.6, 0.33, 0.142, power=9, slant=0.018)
    for name, x in (("Revs", -0.072), ("Speed", 0.072)):
        c.dial(name, x, 0.33, 0.054, rim=m["trim"])
    # Boost, for the driver only.
    c.pod(0.21, 0.255, 0.61, 0.026, lean=0.25, turn=-0.32, rim=m["stitch"])
    c.add(c.gauge(0.024, 70, m["trim"]), 0.21, 0.255, 0.612, 0.25, -0.32)
    for x in (0.056, -0.056):
        c.on(c.vent(0.06, 0.078, 3, upright=True, corner=0.002), x, 0.045)
    for x in (0.665, -0.665):
        c.on(c.vent(0.062, 0.078, 3, upright=True, corner=0.002), x, 0.045)
    c.on(c.radio(0.178, 0.05, 0.5, False, 6), 0, 0.122)
    for x in (0.055, 0, -0.055):
        c.on(c.knob(0.0165, m["dash"]), x, 0.178)
    lid(c, m["dash"], 0.4, 0.13, 0.125, handle=False)
    c.on(plate(0.4, 0.022, 0.03, m["dash"], 0.002, 0.003), -c.eyes[0] - 0.02, 0.062)
    c.wheel(radius=0.178, tube=0.0168, spokes=(356, 184, 270), spoke="wide", spoke_material=m["trim"], hub=0.046, hub_shape=(0.12, 0.086), badge=m["stitch"], mark=m["stitch"])
    c.column()
    c.lever("ball", material=m["ivory"], ring=m["stitch"])
    c.brake_stick(material=m["trim"])
    c.console(m["trim"], 0.2, edge=0.008)
    c.doors(m["dash"], m["cloth"], m["dash"], rest=m["trim"], grille=True, soft=25)
    c.seats("bucket", m["trim"], m["cloth"])
    c.mirror(0.25, 0.056)
    c.visors()


def muscle(c, m):
    c.shell()
    c.dashboard(m["dash"], 0.612, "thin", crown=0.006, stitch=False)
    c.panel(m["dash"], 0.28, 0.06)
    c.strip(m["metal"], 0.068, 0.082, 0.006)
    c.strip(m["trim"], 0.068, 0.07, 0.0075)
    c.strip(m["metal"], 0.0235, 0.004, 0.01)
    c.strip(m["metal"], 0.1125, 0.004, 0.01)
    # Deep openings for the dials, and a large rev counter bolted on top.
    c.cowl(-0.066, 0.332, 0.588, 0.126, 0.126, m["metal"], power=4, depth=0.1, slant=0.008, wall=0.006, face=0.12)
    c.cowl(0.066, 0.332, 0.588, 0.126, 0.126, m["metal"], power=4, depth=0.1, slant=0.008, wall=0.006, face=0.12)
    c.dial("Speed", -0.066, 0.332, 0.052)
    c.inside(c.gauge(0.024, 30), 0.066 - 0.026, 0.306)
    c.inside(c.gauge(0.024, -40), 0.066 + 0.026, 0.306)
    c.inside(c.gauge(0.024, 75), 0.066, 0.352)
    c.pod(0.215, 0.215, 0.6, 0.053, m["trim"], 0.09, 0.12, turn=-0.36)
    c.dial("Revs", 0.215, 0.215, 0.0515, 0.598, 0.12, False, turn=-0.36)
    c.add(turned_part([(-0.1, 0.012), (0.0, 0.012)], m["metal"], 16), 0.225, 0.262, 0.66, np.pi / 2)
    c.on(c.radio(0.17, 0.046, 0.6, True, 5), 0, 0.068, 0.006)
    for x in (0.18, -0.18):
        c.on(c.round_vent(0.027), x, 0.068, 0.006)
    for x in (0.7, -0.7):
        c.on(c.round_vent(0.027), x, 0.068, 0.006)
    lid(c, m["dash"], 0.36, 0.1, 0.175)
    c.wheel(radius=0.187, tube=0.0138, rim=m["wood"], spokes=(0, 180, 270), spoke="holes", hub=0.04, badge=m["metal"], dish=0.045, below=0.392, ahead=0.465)
    c.column(1, m["trim"], straight=True)
    c.lever("pistol", material=m["wood"], boot=m["trim"], below=0.395)
    c.brake_stick(material=m["trim"], ring=m["metal"])
    c.console(m["dash"], 0.2, edge=0.012)
    c.doors(m["dash"], m["leather"], m["dash"], crank=True)
    c.seats("plain")
    c.mirror(0.2, 0.056, m["metal"], stem="glass", ahead=0.34)
    c.visors()


def wagon(c, m):
    c.shell()
    c.dashboard(m["dash"], 0.63, "thick", crown=0.012, bow=curved(0.12))
    c.panel(m["leather"], 0.3, 0.12)
    c.strip(m["wood"], 0.018, 0.03)
    c.cowl(0, 0.335, 0.596, 0.36, 0.145, power=2.5, slant=0.04)
    c.dial("Speed", 0, 0.328, 0.058)
    c.dial("Revs", -0.108, 0.338, 0.04)
    c.inside(c.gauge(0.02, 35), 0.092, 0.322)
    c.inside(c.gauge(0.02, -45), 0.128, 0.352)
    for x in (0.062, -0.062):
        c.on(c.vent(0.1, 0.036, 3, corner=0.016), x, -0.044, 0.012)
    for x in (0.655, -0.655):
        c.on(c.vent(0.1, 0.036, 3, corner=0.016), x, -0.044, 0.012)
    c.on(c.radio(0.19, 0.056, 0.5, True, 6), -0.03, 0.075)
    for x in (0.028, -0.03, -0.088):
        c.on(c.knob(0.0175, m["dash"], 0.016), x, 0.142)
    lid(c, m["leather"], 0.4, 0.12, 0.105)
    tissues(c, -0.42, 0.76)
    c.wheel(radius=0.19, tube=0.0145, rim=m["dash"], spokes=(12, 168, 235, 305), spoke_material=m["dash"], hub=0.055, hub_shape=(0.17, 0.095), hub_material=m["dash"], badge=m["metal"])
    c.column()
    c.lever("egg", x=0.37, material=m["wood"], boot=m["dash"])
    c.brake_handle(0.25, 0.44)
    c.console(m["dash"], 0.2, edge=0.04)
    c.doors(m["dash"], m["cloth"], m["leather"], rest=m["dash"], crank=True)
    c.seats("comfort", m["leather"], m["cloth"])
    c.mirror(0.21, 0.064)
    c.visors()


def pickup(c, m):
    c.shell(m["lining"], m["paint"])
    c.dashboard(m["trim"], 0.62, "thin", deck=0.03, stitch=False)
    c.panel(m["paint"], 0.25, 0.04)
    c.strip(m["metal"], 0.012, 0.005)
    c.strip(m["metal"], 0.158, 0.005)
    c.cowl(0, 0.355, 0.594, 0.38, 0.13, m["metal"], power=6, depth=0.1, slant=0.006, wall=0.007, face=0.15)
    c.dial("Speed", 0, 0.355, 0.056)
    c.dial("Revs", -0.115, 0.355, 0.042)
    c.inside(c.gauge(0.021, 45), 0.096, 0.336)
    c.inside(c.gauge(0.021, -35), 0.143, 0.336)
    c.inside(c.gauge(0.021, 5), 0.12, 0.377)
    for x in (0.04, -0.1):
        c.on(c.knob(0.017, m["ivory"], 0.022, False), x, 0.118)
    c.on(c.knob(0.014, m["ivory"], 0.022, False), -0.03, 0.118)
    c.on(c.radio(0.18, 0.05, 0.6, True, 5), -0.03, 0.055)
    lid(c, m["paint"], 0.4, 0.11, 0.085)
    # The radio of the road, with its microphone on a curly wire.
    c.on([plate(0.17, 0.052, 0.1, m["trim"], 0.006, 0.003), plate(0.07, 0.02, 0.002, m["screen"], 0.002, 0.0005, 0.1)], -0.16, 0.205, 0.0)
    c.on([piece for x in (-0.055, 0.055) for piece in [move(p, lambda q, x=x: q + [x, 0, 0.1]) for p in c.knob(0.011, mark=False)]], -0.16, 0.205)
    mic = c.eyes + [-0.74, -0.42, 0.56]
    c.parts.append(placed(pillow([0.026, 0.038, 0.014], 0.011, m["trim"]), mic, lean_of(0.1)))
    turns = np.linspace(0, 1, 121)
    wire = np.outer(1 - turns, mic + [0, -0.04, 0.01]) + np.outer(turns, [-0.23, c.front[0] - 0.22, c.front[1] - 0.07]) - np.outer(np.sin(np.pi * turns) * 0.07, [0, 1, 0])
    wire += np.stack([0 * turns, np.cos(turns * 150) * 0.006, np.sin(turns * 150) * 0.006], 1)
    c.parts.append(shade(along(wire, [0.0017] * 121, m["trim"], 6), 180))
    c.wheel(radius=0.202, tube=0.0128, rim=m["trim"], spokes=(200, 340), spoke_material=m["trim"], hub=0.052, badge=m["metal"], lean=30, below=0.41, ahead=0.465)
    c.column(1)
    c.lever("ball", x=0.37, foot=0.52, material=m["trim"], boot=m["trim"], back=0.07)
    c.brake_handle(0.26, 0.465)
    c.console(m["trim"], 0.2, top=0.99, edge=0.05)
    c.doors(m["paint"], m["leather"], m["paint"], rest=m["trim"], crank=True, stitch=False)
    c.seats("bench")
    c.mirror(0.22, 0.066, m["metal"], stem="glass")
    c.visors()


def offroad(c, m):
    c.blades = dict(count=3)
    c.shell()
    c.dashboard(m["dash"], 0.625, "sharp", deck=0.045, stitch=False, soft=20)
    c.panel(m["dash"], 0.27, 0.0, soft=20)
    c.strip(m["trim"], 0.055, 0.085, 0.004)
    for name, x in (("Speed", -0.064), ("Revs", 0.064)):
        c.pod(x, 0.332, 0.6, 0.053, m["trim"], 0.12, 0.18)
        c.dial(name, x, 0.332, 0.0515, 0.602, 0.18, False)
    for x, angle in ((0.025, -25), (-0.03, 30), (-0.085, 70)):
        c.on(c.gauge(0.0215, angle), x, 0.055, 0.004)
    for k in range(5):
        c.on(c.toggle(m["accent"] if k == 0 else None), 0.04 - k * 0.035, 0.118)
    c.on(c.radio(0.17, 0.046, 0.5, True), -0.03, 0.165)
    # Screws that nobody bothered to hide.
    for x in np.arange(-0.7, 0.71, 0.1):
        for down in (0.0235, 0.0875):
            c.on(turned_part([(0.0, 0.0055), (0.0025, 0.005), (0.0032, 0.003)], m["metal"], 10), x, down, 0.0035)
    # Something to hold on to.
    x0, (y, z, _) = -c.eyes[0] - 0.02, c.front
    path = [[x0 + 0.17, y - 0.055, z + 0.01], [x0 + 0.165, y - 0.055, z - 0.045], [x0 + 0.13, y - 0.055, z - 0.062], [x0, y - 0.055, z - 0.064], [x0 - 0.13, y - 0.055, z - 0.062], [x0 - 0.165, y - 0.055, z - 0.045], [x0 - 0.17, y - 0.055, z + 0.01]]
    c.parts.append(shade(along(path, [0.0125] * 7, m["accent"], 14), 60))
    lid(c, m["trim"], 0.42, 0.1, 0.17)
    for x in (0.66, -0.66):
        c.on(c.round_vent(0.03, m["trim"]), x, 0.055, 0.004)
    # A compass on the dashboard.
    at = np.array([0.0, c.deck + 0.03, c.eyes[2] + 0.71])
    c.parts += [shade(ball(at, 0.028, m["glassDark"], 24, 16), 180), shade(move(loft([[-0.034, 0.03, 0.03], [-0.03, 0.03, 0.03], [-0.012, 0.0285, 0.0285]], m["trim"], 24), lambda p: p + at), 40), shade(move(loft([[-0.003, 0.0286, 0.0286], [0.003, 0.0286, 0.0286]], m["accent"], 24), lambda p: p + at), 40)]
    c.wheel(radius=0.198, tube=0.0155, rim=m["trim"], spokes=(0, 180, 270), spoke_material=m["trim"], hub=0.05, hub_shape=(0.11, 0.075), badge=m["accent"], lean=26, below=0.405, ahead=0.465)
    c.column()
    c.lever("ball", x=0.37, material=m["trim"], foot=0.52, boot=m["trim"], back=0.07)
    # The short lever beside it is for the mountains.
    knob = c.at(0.46, 0.52, 0.56)
    c.parts += [shade(along([knob + [0.0, -0.34, 0.04], knob], [0.009, 0.0075], m["metal"], 12), 60), shade(ball(knob, 0.021, m["accent"], 18, 12), 180)]
    c.brake_handle(0.25, 0.44, material=m["accent"])
    c.console(m["trim"], 0.24, edge=0.01)
    c.doors(m["dash"], m["dash"], m["dash"], rest=m["trim"], crank=True, stitch=False, soft=25, bar=True)
    c.seats("plain", m["leather"], m["cloth"])
    c.mirror(0.21, 0.06)
    c.visors()


def minibus(c, m):
    c.shell()
    c.dashboard(m["dash"], 0.69, "thick", deck=0.075, crown=0.01, bow=curved(0.1), stitch=False)
    c.panel(m["dash"], 0.36, 0.1)
    c.strip(m["paint"], 0.012, 0.022)
    c.cowl(0, 0.36, 0.66, 0.34, 0.14, power=6, slant=0.03)
    c.dial("Speed", -0.062, 0.36, 0.056)
    c.dial("Revs", 0.062, 0.36, 0.056)
    c.on(c.radio(0.19, 0.056, 0.45, True, 5), 0.0, 0.075)
    c.on(c.buttons(7, 1, 0.02, 0.016, lit=((0, 0), (3, 0))), 0, 0.125)
    for x in (0.08, -0.08, 0.7, -0.7):
        c.on(c.round_vent(0.034, m["trim"]), x, -0.044, 0.014)
    lid(c, m["dash"], 0.46, 0.13, 0.115)
    # Small change for the passengers, sorted on a soft tray.
    tray = np.array([0.02, c.deck + 0.012, c.edge_z + 0.09])
    c.parts += [box(tray, [0.26, 0.018, 0.1], m["wood"], 0.006), box(tray + [0, 0.0095, 0], [0.236, 0.003, 0.078], m["accent"], 0)]
    rng = np.random.default_rng(5)
    for k in range(20):
        u, v = -0.098 + (k % 5) * 0.049, -0.024 + (k // 10) * 0.046
        height = 0.0115 + 0.0026 * (k // 5 % 2 + 1)
        coin = turned_part([(0, 0.0125), (0.0024, 0.0125)], m["metal"] if k % 5 < 3 else m["screenOff"], 18)
        c.parts.append(placed(coin, tray + [u + rng.uniform(-0.004, 0.004), height - 0.002, v + rng.uniform(-0.004, 0.004)], np.array([[1, 0, 0], [0, 0, 1], [0, -1, 0]], float).T))
    c.wheel(radius=0.215, tube=0.0145, rim=m["ivory"], spokes=(205, 335), spoke="wide", spoke_material=m["trim"], hub=0.06, badge=m["metal"], lean=40, below=0.43, ahead=0.465, dish=0.03)
    c.column(2, m["dash"])
    c.dash_lever(0.3, 0.385, 0.56, material=m["trim"])
    c.brake_handle(0.26, 0.5, 0.6)
    c.console(m["trim"], 0.3, top=0.95, edge=0.05)
    c.doors(m["dash"], m["leather"], m["dash"], rest=m["trim"], crank=True, stitch=False)
    c.seats("comfort", m["leather"], m["cloth"], low=0.72)
    c.mirror(0.34, 0.075, ahead=0.42, above=0.13)
    c.visors(width=0.42)
    # Tassels along the top of the windscreen.
    top = c.room.front_high - 0.004
    wide = c.room.front_half(top) - 0.03
    path = [c.windscreen(x, top)[0] - [0, 0, 0.055] for x in np.linspace(-wide, wide, 41)]
    c.parts.append(shade(along(path, [0.0125] * 41, m["accent"], 10, 0.8), 180))
    for k, x in enumerate(np.linspace(-wide, wide, 43)):
        at = c.windscreen(x, top)[0] - [0, 0.008, 0.055]
        c.parts.append(shade(along([at, at - [0, 0.014, 0], at - [0, 0.019, 0], at - [0, 0.048, 0]], [0.002, 0.0045, 0.0032, 0.0062], m["accent"] if k % 2 else m["ivory"], 8), 60))
    # The blue bead keeps envious looks away.
    axis = lambda item: move(item, lambda p: p)  # noqa: E731
    c.charm(lambda y: [axis(item) for item in (
        move(turned_part([(-0.006, 0.027), (0.0, 0.029), (0.006, 0.027)], m["bead"], 30, 60), lambda p: p * [1, 1, -1] + [0, y - 0.028, 0]),
        move(turned_part([(-0.0074, 0.0185), (0.0074, 0.0185)], m["ivory"], 26), lambda p: p + [0, y - 0.028, 0]),
        move(turned_part([(-0.0086, 0.0115), (0.0086, 0.0115)], m["beadLight"], 22), lambda p: p + [0, y - 0.028, 0]),
        move(turned_part([(-0.0097, 0.006), (0.0097, 0.006)], m["trim"], 18), lambda p: p + [0, y - 0.028, 0]),
    )])


def roadster(c, m):
    c.blades = dict(count=3)
    c.shell(m["lining"], m["paint"])
    c.dashboard(m["dash"], 0.63, "thin", crown=0.004)
    c.panel(m["paint"], 0.17, 0.12)
    c.strip(m["metal"], 0.006, 0.004)
    for name, x in (("Revs", -0.06), ("Speed", 0.06)):
        c.pod(x, 0.318, 0.6, 0.0515, m["dash"], 0.12, 0.28)
        c.dial(name, x, 0.318, 0.05, 0.602, 0.28, False)
    for x, angle in ((0.055, 10), (0.0, -40), (-0.055, 55)):
        c.on(c.gauge(0.0225, angle), x, 0.05, turn=-0.12)
    for x in (0.52, 0.125, -0.125, -0.52):
        c.on(c.round_vent(0.029), x, 0.055)
    c.on(c.radio(0.15, 0.036, 0.5), 0, 0.105)
    lid(c, m["paint"], 0.26, 0.085, 0.09)
    c.wheel(radius=0.172, tube=0.0135, rim=m["wood"], spokes=(0, 180, 270), spoke="holes", hub=0.036, badge=m["accent"], dish=0.03, below=0.372, ahead=0.465)
    c.column(straight=True)
    c.lever("ball", x=0.225, below=0.41, ahead=0.56, foot=0.3, material=m["wood"], back=0.03)
    c.brake_stick(x=0.315, below=0.4, ahead=0.615, foot=0.3, back=0.03, ring=m["metal"])
    c.console(m["leather"], 0.17, edge=0.035)
    c.doors(m["leather"], m["leather"], m["dash"], rest=m["leather"], pocket=False)
    c.seats("comfort", width=0.215)
    c.mirror(0.17, 0.05, m["metal"], stem="glass", ahead=0.33, above=0.045, shape=3.5)
    c.visors(width=0.26)


def supercar(c, m):
    c.shell()
    c.dashboard(m["cloth"], 0.7, "sharp", bow=turned_to_driver(0.09, 0.12, -0.2), soft=25)
    c.panel(m["carbon"], 0.26, 0.42, soft=25)
    c.strip(m["paint"], 0.006, 0.009, left=0.8)
    c.cowl(0, 0.32, 0.6, 0.27, 0.13, m["cloth"], power=4, slant=0.05, wall=0.006)
    c.display(0, 0.322, 0.226, 0.092)
    c.on([plate(0.2, 0.1, 0.012, m["trim"], 0.01, 0.003, -0.002), plate(0.176, 0.078, 0.002, m["screenOff"], 0.004, 0.0005, 0.0098)], 0.01, 0.085, turn=-0.2)
    for x in (0.075, 0.0, -0.075):  # Six corners, like everything in here.
        c.on([turned_part([(-0.01, 0.034), (0.008, 0.034), (0.012, 0.029), (0.0, 0.026)], m["trim"], 6, 20, top=False), turned_part([(-0.01, 0.031), (0.0005, 0.031)], m["dash"], 6), box([0, 0, 0.005], [0.05, 0.003, 0.008], m["metal"], 0), box([0, 0.013, 0.005], [0.038, 0.0022, 0.006], m["trim"], 0), box([0, -0.013, 0.005], [0.038, 0.0022, 0.006], m["trim"], 0)], x, 0.0, 0.01, turn=-0.2)
    for x in (0.665, -0.665):
        c.on([turned_part([(-0.01, 0.034), (0.008, 0.034), (0.012, 0.029), (0.0, 0.026)], m["trim"], 6, 20, top=False), turned_part([(-0.01, 0.031), (0.0005, 0.031)], m["dash"], 6), box([0, 0, 0.005], [0.05, 0.003, 0.008], m["metal"], 0)], x, 0.045)
    for k in range(4):
        c.on(c.toggle(m["stitch"] if k == 1 else None), 0.068 - k * 0.04, 0.165, turn=-0.2)
    c.wheel(radius=0.176, tube=0.0172, rim=m["cloth"], spokes=(352, 188, 270), spoke="wide", spoke_material=m["carbon"], hub=0.044, hub_shape=(0.1, 0.085), badge=m["paint"], flat=0.036, mark=m["paint"], below=0.375, ahead=0.475)
    c.column(2, m["carbon"], tip=m["trim"])
    c.lever("egg", material=m["metal"], boot=False, foot=0.2, back=0.02, below=0.395, ahead=0.56)
    c.brake_stick(material=m["cloth"], foot=0.22, back=0.02, shaft=m["trim"])
    # The open gate of the gear lever stands on a high tunnel.
    c.console(m["carbon"], 0.25, edge=0.02, front=0.75, step=0.04)
    gate = c.at(0.26, 0, 0) * [1, 0, 1] + [0, c.console_top, 0.58]
    c.parts.append(box(gate + [-0.02, 0.002, 0], [0.15, 0.007, 0.12], m["metal"], 0.003))
    for x in (0.02, -0.012, -0.044):
        c.parts.append(box(gate + [x, 0.0062, 0], [0.009, 0.001, 0.094], m["trim"], 0))
    c.parts.append(box(gate + [-0.012, 0.0062, 0], [0.066, 0.001, 0.009], m["trim"], 0))
    c.doors(m["cloth"], m["carbon"], m["cloth"], rest=m["cloth"], soft=30, handle=m["paint"])
    c.seats("bucket", m["cloth"], m["carbon"])
    c.mirror(0.18, 0.042, stem="glass", ahead=0.42, above=0.055, shape=4)
    c.blades = dict(single=True)


def classic(c, m):
    c.shell(m["lining"], m["paint"])
    c.dashboard(m["leather"], 0.62, "thin", stitch=False)
    c.panel(m["paint"], 0.2, 0.02)
    c.strip(m["metal"], 0.008, 0.005)
    c.strip(m["metal"], 0.122, 0.005)
    c.strip(m["metal"], 0.1365, 0.0025)
    c.cowl(0, 0.345, 0.602, 0.27, 0.128, m["metal"], power=2.6, depth=0.09, slant=0.004, wall=0.006, face=0.12)
    c.dial("Speed", -0.058, 0.345, 0.052)
    c.dial("Revs", 0.058, 0.345, 0.052)
    # Radio behind chrome bars.
    c.on([bezel(0.2, 0.062, 0.005, 0.008, m["metal"], 0.012), *[box([x, 0, 0.004], [0.0028, 0.05, 0.005], m["metal"], 0) for x in np.linspace(-0.088, -0.03, 8)], plate(0.09, 0.03, 0.003, m["screen"], 0.002, 0.0008), *[move(p, lambda q, x=x: q + [x, -0.0, 0.0]) for x in (0.066, 0.088) for p in c.knob(0.0085, m["ivory"], 0.016, False)]], 0, 0.06)
    for x in (0.2, -0.17):
        c.on(c.knob(0.0125, m["ivory"], 0.02, False), x, 0.06)
    lid(c, m["paint"], 0.34, 0.082, 0.066)
    c.on(turned_part([(0.002, 0.0175), (0.01, 0.0175), (0.0115, 0.0155)], m["metal"], 24), -c.eyes[0] - 0.02, 0.06, 0.0)
    c.wheel(radius=0.2, tube=0.0108, rim=m["ivory"], spokes=(8, 172), spoke="wires", hub=0.038, hub_material=m["ivory"], badge=m["metal"], ring=0.128, lean=24, below=0.4, ahead=0.465, dish=0.03)
    c.column(1, m["ivory"], straight=True, tip=m["ivory"])
    c.lever("ball", x=0.37, material=m["ivory"], foot=0.5, back=0.09, boot=m["trim"])
    c.brake_handle(0.26, 0.455, material=m["ivory"])
    c.console(m["trim"], 0.18, top=0.93, edge=0.06)
    c.doors(m["paint"], m["leather"], m["paint"], rest=m["leather"], crank=True, stitch=False)
    c.seats("plain", width=0.225)
    c.mirror(0.17, 0.055, m["metal"], shape=2.3, stem="glass", ahead=0.4)
    c.visors(m["leather"], 0.3)


def micro(c, m):
    c.shell()
    c.dashboard(m["leather"], 0.62, "thick", crown=0.01, bow=curved(0.08), stitch=False)
    c.panel(m["paint"], 0.24, 0.1)
    # One big face with a small one at its side.
    c.pod(0, 0.325, 0.594, 0.066, m["leather"], 0.12, 0.25)
    c.dial("Speed", 0, 0.325, 0.0645, 0.596, 0.25, False)
    c.pod(-0.106, 0.345, 0.598, 0.0375, m["leather"], 0.1, 0.25)
    c.dial("Revs", -0.106, 0.345, 0.036, 0.6, 0.25, False)
    for x in (0.062, -0.062, 0.6, -0.6):
        c.on(c.round_vent(0.036, m["ivory"], 3), x, 0.045)
    c.on(c.radio(0.16, 0.05, 0.6), -0.05, 0.12)
    for x in (-0.005, -0.05, -0.095):
        c.on(c.knob(0.0145, m["ivory"], 0.016), x, 0.172)
    lid(c, m["leather"], 0.3, 0.1, 0.08)
    # A flower for the road.
    at = np.array([-0.17, c.deck + 0.004, c.edge_z + 0.062])
    c.parts.append(shade(move(loft([[0, 0.011, 0.011], [0.022, 0.015, 0.015], [0.05, 0.0085, 0.0085], [0.062, 0.011, 0.011]], m["glassPale"], 20), lambda p: p + at), 60))
    stem = [at + [0, 0.04, 0], at + [0.006, 0.09, 0.002], at + [0.002, 0.125, -0.004]]
    c.parts.append(shade(along(stem, [0.0022] * 3, m["leaves"], 8), 180))
    for k in range(7):
        a = k / 7 * 2 * np.pi
        c.parts.append(shade(ball(stem[-1] + np.array([np.cos(a) * 0.0165, np.sin(a) * 0.0165, 0]), [0.0105, 0.0105, 0.004], m["ivory"], 12, 6), 180))
    c.parts.append(shade(ball(stem[-1] - [0, 0, 0.002], [0.0085, 0.0085, 0.0055], m["screen"], 14, 8), 180))
    c.wheel(radius=0.182, tube=0.0148, rim=m["ivory"], spokes=(0, 180, 270), spoke="wide", spoke_material=m["ivory"], hub=0.05, hub_material=m["ivory"], badge=m["paint"], lean=27, below=0.392, ahead=0.465)
    c.column(2, m["leather"])
    c.dash_lever(0.265, 0.35, 0.54, material=m["ivory"])
    c.brake_handle(0.25, 0.465, material=m["ivory"])
    c.console(m["leather"], 0.18, top=0.93, edge=0.06)
    c.doors(m["leather"], m["cloth"], m["leather"], rest=m["paint"], crank=True, stitch=False)
    c.seats("comfort", m["leather"], m["cloth"], width=0.225)
    c.mirror(0.16, 0.082, m["ivory"], shape=2.0)
    c.visors(width=0.28)

    # Furry dice, of course.
    def dice(y):
        parts = []
        for x, drop, spin in ((-0.017, 0.012, 0.5), (0.019, 0.034, -0.3)):
            cube = pillow([0.0165] * 3, 0.0055, m["cloth"])
            turn = np.array([[np.cos(spin), 0, np.sin(spin)], [0, 1, 0], [-np.sin(spin), 0, np.cos(spin)]])
            dots = [turned_part([(-0.001, 0.0034), (0.0008, 0.0034)], m["ivory"], 12) for _ in range(5)]
            spots = [(-0.008, 0.008), (0.008, -0.008), (0, 0), (0.008, 0.008), (-0.008, -0.008)]
            for dot, (u, v) in zip(dots, spots):
                parts.append(placed(move(dot, lambda p, u=u, v=v: p * [1, 1, -1] + [u, v, -0.0166]), [x, y - drop, 0], turn))
            parts.append(placed(cube, [x, y - drop, 0], turn))
            parts.append(shade(along([[0, y + 0.02, 0], [x, y - drop + 0.014, 0]], [0.0011] * 2, m["ivory"], 6), 180))
        return parts

    c.charm(dice)


def gt(c, m):
    c.blades = dict(count=3)
    c.shell(m["lining"], m["leather"])
    c.dashboard(m["leather"], 0.625, "soft", crown=0.005, bow=turned_to_driver(0.035))
    c.panel(m["dash"], 0.28, 0.24)
    c.strip(m["metal"], 0.075, 0.115, 0.005, left=0.115, right=-0.115)
    c.strip(m["leather"], 0.045, 0.06, 0.006, left=-0.13)
    # Two tall barrels in front of the driver.
    for name, x in (("Revs", -0.068), ("Speed", 0.068)):
        c.pod(x, 0.318, 0.585, 0.0575, m["leather"], 0.17, 0.24)
        c.dial(name, x, 0.318, 0.056, 0.587, 0.24, False)
    for x, angle in ((0.068, 25), (0.0, -15), (-0.068, 60)):
        c.on(c.gauge(0.026, angle), x, 0.045, 0.006)
    for k in range(6):
        c.on(c.toggle(), 0.0875 - k * 0.035, 0.108, 0.005)
    c.on(c.radio(0.19, 0.04, 0.55), 0, 0.16)
    for x in (0.66, 0.17, -0.17, -0.66):
        c.on(c.round_vent(0.027), x, 0.045)
    lid(c, m["leather"], 0.36, 0.095, 0.135)
    c.wheel(radius=0.18, tube=0.0162, rim=m["trim"], spokes=(2, 178, 270), spoke="holes", hub=0.04, badge=m["accent"], dish=0.024, mark=m["leather"])
    c.column(straight=True)
    c.lever("ball", material=m["metal"], boot=m["leather"])
    c.brake_stick(material=m["trim"], ring=m["metal"])
    c.console(m["leather"], 0.24, edge=0.05, step=0.03)
    c.doors(m["dash"], m["leather"], m["leather"], rest=m["leather"])
    c.seats("bucket")
    c.mirror(0.2, 0.052, stem="glass", shape=3)
    c.visors(m["leather"])


def liftback(c, m):
    c.shell()
    wedge = [(0.06, 0.0), (0.03, -0.004), (0.0, -0.034), (0.004, -0.06), (0.035, -0.066)]
    c.dashboard(m["dash"], 0.635, wedge, bow=turned_to_driver(0.055, 0.1, 0.06), stitch=False, soft=15)
    c.panel(m["trim"], 0.28, 0.3, soft=15)
    c.strip(m["accent"], 0.012, 0.005)
    c.cowl(0, 0.325, 0.6, 0.31, 0.124, power=14, slant=0.05, wall=0.007)
    c.display(0, 0.33, 0.252, 0.082)
    # Buttons on both sides of the dials, within reach of the fingers.
    for side, x in ((1, -0.187), (-1, 0.187)):
        c.add([plate(0.05, 0.1, 0.09, m["dash"], 0.004, 0.006, -0.085)], x, 0.332, 0.59, 0.2, side * 0.22)
        c.add([move(p, lambda q: q + [0, 0, 0.004]) for p in c.buttons(2, 4, 0.017, 0.016, 0.0045, lit=((0, 1), (1, 2)))], x, 0.332, 0.59, 0.2, side * 0.22)
    for x in (0.058, -0.058):
        c.on(c.vent(0.094, 0.03, 3, corner=0.001), x, 0.03)
    for x in (0.64, -0.64):
        c.on(c.vent(0.094, 0.03, 3, corner=0.001), x, 0.03)
    # Cassettes, and a row of sliders above them.
    c.on(c.radio(0.196, 0.044, 0.42, True, 5), 0, 0.082)
    c.on([plate(0.196, 0.046, 0.01, m["trim"], 0.002, 0.002, -0.002), plate(0.1, 0.011, 0.002, m["dash"], 0.001, 0.0005, 0.0078), *[box([x, 0, 0.009], [0.004, 0.03, 0.005], m["accent"] if k == 2 else m["metal"], 0.001) for k, x in enumerate(np.linspace(0.062, 0.088, 4))]], 0, 0.133)
    c.on(c.buttons(8, 1, 0.0185, 0.012, lit=((2, 0),)), 0, 0.177)
    lid(c, m["dash"], 0.4, 0.12, 0.125, handle=False)
    c.wheel(radius=0.182, tube=0.0158, rim=m["trim"], spokes=(350, 190), spoke="wide", spoke_material=m["dash"], hub=0.05, hub_shape=(0.17, 0.085), hub_material=m["dash"], badge=m["accent"])
    c.column()
    c.lever("cap", material=m["dash"], ring=m["accent"])
    c.brake_stick(material=m["trim"], ring=m["accent"])
    c.console(m["dash"], 0.22, edge=0.006, step=0.05)
    c.doors(m["dash"], m["cloth"], m["trim"], rest=m["dash"], soft=20, grille=True)
    c.seats("bucket", m["dash"], m["cloth"])
    c.mirror(0.22, 0.054)
    c.visors()


DESIGNS = dict(coupe=coupe, sedan=sedan, hatch=hatch, muscle=muscle, wagon=wagon, pickup=pickup, offroad=offroad, minibus=minibus, roadster=roadster, super=supercar, classic=classic, micro=micro, gt=gt, liftback=liftback)
