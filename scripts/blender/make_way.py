"""Clears the coast where the streets of the other regions meet it. Nothing is
deleted: what stands on a new street moves to the scene "Made way" of the same
file, and comes back when the streets of src/data/map.json leave its place again.

blender --background --python scripts/blender/make_way.py"""
import sys
from pathlib import Path

import bpy
import numpy as np

sys.path.append(str(Path(__file__).parent))
from build_coast import PAVEMENT, TARGET, TREES, Town, crossings, distance

NEAR = 45  # Metres to a new street or lot. Everything else stays as it is.


def in_the_way(town, item, lines):
    """The rules of build_coast.py: furniture may stand on the pavement."""
    x, z, y = item.location.x, -item.location.y, item.location.z
    name = item.data.name
    if min(np.hypot(line[:, 0] - x, line[:, 1] - z).min() for line in lines) > NEAR:
        return False
    half = TREES.get(name)
    street = abs(y - PAVEMENT) < 0.005
    if street and half:
        half = 0.4
    own = np.array((-half, half, -half, half) if half else town.bounds[name]) * item.scale.x
    if name == "lamp":
        own = np.array((-0.25, 0.25, -0.25, 0.25))
    box = town.corners(own, x, z, item.rotation_euler.z, 0)
    grid = np.array([box[0] + (box[1] - box[0]) * u + (box[3] - box[0]) * v for u in np.linspace(0, 1, 7) for v in np.linspace(0, 1, 5)])
    if street:
        return bool(crossings(grid, town.edge_parts).any() or distance(np.array([[x, z]]), town.edge_parts)[0] < 0.45)
    return bool(crossings(grid, town.pavement_parts).any())


if __name__ == "__main__":
    bpy.ops.wm.open_mainfile(filepath=str(TARGET))
    bpy.context.preferences.filepaths.save_version = 0
    main = bpy.context.scene
    away = bpy.data.scenes.get("Made way") or bpy.data.scenes.new("Made way")
    town = Town({mesh.name: mesh for mesh in bpy.data.meshes if mesh.users})
    lines = [np.array(road["samples"]) for road in town.roads if road["region"] != "coast"]
    moved, back = {}, {}
    for item in list(away.collection.objects):
        if in_the_way(town, item, lines):
            continue
        away.collection.objects.unlink(item)
        bpy.data.collections[item.data.name].objects.link(item)
        back[item.data.name] = back.get(item.data.name, 0) + 1
    for item in [item for item in main.objects if item.type == "MESH"]:
        if not in_the_way(town, item, lines):
            continue
        for folder in list(item.users_collection):
            folder.objects.unlink(item)
        away.collection.objects.link(item)
        moved[item.data.name] = moved.get(item.data.name, 0) + 1
    bpy.ops.wm.save_as_mainfile(filepath=str(TARGET))
    print("MADE WAY", sum(moved.values()), moved)
    print("CAME BACK", sum(back.values()), back)
    print("LEFT", len(main.objects), "AWAY", len(away.collection.objects))
