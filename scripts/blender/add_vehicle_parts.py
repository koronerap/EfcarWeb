"""Adds the parts a vehicle file lacks and leaves everything already in it alone.

blender --background --python scripts/blender/add_vehicle_parts.py -- sedan

A part that exists is never touched. To make one again, delete it in the file
or name it: add_vehicle_parts.py -- sedan --again hood_ram"""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
from shapes import *  # noqa: E402,F403
import build_car as coupe  # noqa: E402
from build_character import paint_materials  # noqa: E402
from build_vehicles import SPECS, Vehicle, make_parts, recipes  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
COUPE_SPEC = dict(
    width=coupe.HALF_WIDTH, length=coupe.HALF_LENGTH, axles=coupe.AXLES, wheel=coupe.WHEEL_RADIUS,
    top=[], bottom=[], plan=[], side=[], crease=coupe.CREASE, corner=(0.085, 0.075, 0.1), nose=(0.2, 0.13), tail=(0.11, 0), step=0, arch_bulge=0.034,
    cabin=dict(low=coupe.CABIN_LOW, high=coupe.CABIN_HIGH, front=[], rear=[], half=0.765, lean=0.2, narrow=0.13, bend=0.11, corner=()),
    pillars=[], pillar_rear=0, doors=[coupe.DOOR], handles=[], hood=[(-0.6, 0.86), (-0.5, 1.93), (0.5, 1.93), (0.6, 0.86)], hood_mid=1.33,
    trunk=("y", [(-0.56, -4), (-0.56, -1.5), (0.56, -1.5), (0.56, -4)], 0.63),
    front=dict(openings=[], rounds=[], signals=[], bars=[]), rear=dict(openings=[], lights=[], signals=[], reverse=[]), moulding=None, plate=0.46, wing_base="trunk",
)


class Coupe(Vehicle):
    """The car of the story has a shape of its own, so only what stands on it is shared."""

    def __init__(self, m):
        flat = [(-1, 1), (0, 1), (1, 1)]
        super().__init__({**COUPE_SPEC, **{key: flat for key in ("top", "bottom", "plan", "side")}, "cabin": {**COUPE_SPEC["cabin"], "front": flat, "rear": flat}}, m)
        self.regions = dict(front=coupe.BUMPER_FRONT, rear=coupe.BUMPER_REAR, skirt=coupe.SKIRT)

    def __getattribute__(self, name):
        shared = {"top": coupe.TOP, "bottom": coupe.BOTTOM, "plan": coupe.PLAN, "side": coupe.SIDE, "roof_front": coupe.ROOF_FRONT, "roof_rear": coupe.ROOF_REAR}
        return shared[name] if name in shared else super().__getattribute__(name)

    def shape(self, material):
        return coupe.body_shape(material)

    def cabin(self, material, grow=0.0):
        return coupe.cabin_shape(material, grow)

    def cabin_half(self, v):
        return 0.765 - 0.2 * v + 0.028 * np.sin(np.pi * np.clip(v, 0, 1))

    def wells(self, material, extra=0.0):
        return coupe.wells(material, extra)

    def hood(self, name, kind):
        item = coupe.Car.hood(self, name, kind in ("vented", "carbonVented"))
        extras = self.hood_extras(kind)
        for i, material in enumerate(item.data.materials):
            if kind == "carbonVented" and material == self.m["paint"]:
                item.data.materials[i] = self.m["carbon"]
        return join([item, *extras], name)


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    again = arguments[arguments.index("--again") + 1 :] if "--again" in arguments else []
    vehicle = arguments[0]
    target = ROOT / f"art/{vehicle}.blend"
    bpy.ops.wm.open_mainfile(filepath=str(target))
    materials = {material.name: material for material in bpy.data.materials}
    colors = json.loads((ROOT / "src/data/car.json").read_text(encoding="utf-8"))["colors"]
    materials |= paint_materials({part: color for part, color in colors.items() if color.startswith("#") and part not in materials})
    for name in again:
        remove(bpy.data.objects[name])
    kept = {item.name for item in bpy.data.objects}
    car = Coupe(materials) if vehicle == "car" else Vehicle(SPECS[vehicle], materials)
    wanted = [name for name in (car.extra_recipes() if vehicle == "car" else recipes(car)) if name not in kept]
    if vehicle == "car":
        wanted += [name for name in ("hood_carbonVented",) if name not in kept]
        # The coupe came with these before the others had them.
        wanted = [name for name in wanted if name != "frontBumper_rally"]
    make_parts(car, wanted)
    remove(car.shell)
    left = {item.name for item in bpy.data.objects} - kept
    if left != set(wanted):
        raise RuntimeError(f"Left over: {left ^ set(wanted)}")
    print("ADDED", vehicle, sorted(left))
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
