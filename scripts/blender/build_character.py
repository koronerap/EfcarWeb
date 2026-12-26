"""Creates the first version of a character as art/<name>.blend.

blender --background --python scripts/blender/build_character.py -- efe

After that the .blend file is the original: open it in Blender, edit it by hand
and run export_models.py. This script refuses to touch an existing file, unless
--add asks it for the `extras` of the character that the file lacks."""
import json
import sys
from pathlib import Path

import bpy
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(Path(__file__).parent))
from body import BONES, HEAD_JOINT, create_body, joints  # noqa: E402
from extras import EXTRAS  # noqa: E402
from head import EYE, HAIR, HEAD, BROW_Y, brow, create_face, earrings, eye, flat_cap, glasses, lid, moustache, sweat  # noqa: E402
from shapes import *  # noqa: E402,F403

LOOKS = {
    "efe": {
        "head": 1.14, "shoulders": 1.06, "waist": 1.0, "hips": 0.97, "bust": 0.0, "sleeve": 1.06, "leg": 1.0, "hand": 1.0,
        "jacket": "bomber", "trouserFolds": 1.0, "laces": True, "hair": "messy", "scalp": (0.17, -0.055),
        "nose": 1.15, "jaw": 1.0, "chin": 1.0, "stubble": 0.55, "blush": 0.12, "lipSize": 0.72, "eyeSize": 1.0, "lashes": 0.1, "brows": 1.3, "glasses": False,
    },
    "tolga": {
        "head": 1.1, "shoulders": 0.98, "waist": 0.9, "hips": 0.92, "bust": 0.0, "sleeve": 0.98, "leg": 0.92, "hand": 1.02, "faceScale": (0.95, 1.06, 1.0),
        "jacket": "waiter", "trouserFolds": 0.6, "laces": False, "hair": "slick", "scalp": (0.17, -0.055),
        "nose": 1.32, "jaw": 0.2, "chin": 1.3, "stubble": 0.12, "blush": 0.2, "lipSize": 0.7, "eyeSize": 0.94, "lashes": 0.1, "brows": 1.0, "glasses": False, "moustache": 1.0,
    },
    "ferdi": {
        "head": 1.15, "shoulders": 1.13, "waist": 1.1, "hips": 1.04, "bust": 0.0, "belly": 0.026, "neck": 1.2, "sleeve": 1.16, "leg": 1.04, "hand": 1.08, "faceScale": (1.02, 1.0, 1.0),
        "jacket": "camp", "trouserFolds": 0.9, "laces": True, "hair": "cropped", "scalp": (0.17, -0.055),
        "nose": 1.24, "jaw": 1.6, "chin": 1.2, "stubble": 1.25, "blush": 0.2, "lipSize": 0.74, "eyeSize": 0.96, "lashes": 0.1, "brows": 1.75, "glasses": False, "extras": ("tear",),
    },
    "angryMan": {
        "head": 1.13, "shoulders": 1.03, "waist": 1.0, "hips": 0.98, "bust": 0.0, "belly": 0.012, "neck": 1.05, "sleeve": 1.04, "leg": 0.98, "hand": 1.04, "faceScale": (0.96, 1.05, 1.0),
        "jacket": "blazer", "trouserFolds": 0.7, "laces": False, "hair": "receding", "scalp": (0.17, -0.055),
        "nose": 1.36, "jaw": 0.9, "chin": 1.35, "stubble": 0.7, "blush": 0.5, "lipSize": 0.6, "eyeSize": 0.95, "lashes": 0.0, "brows": 2.1, "glasses": False, "extras": ("watch", "bandage"),
    },
    "boss": {
        "head": 1.14, "shoulders": 1.1, "waist": 1.12, "hips": 1.05, "bust": 0.0, "belly": 0.038, "neck": 1.18, "sleeve": 1.08, "leg": 1.0, "hand": 1.04, "faceScale": (1.05, 0.98, 1.0),
        "jacket": "blazer", "tie": True, "trouserFolds": 0.6, "laces": False, "hair": "swept", "scalp": (0.17, -0.055),
        "nose": 1.18, "jaw": 1.5, "chin": 1.5, "stubble": 0.0, "blush": 0.45, "lipSize": 0.8, "eyeSize": 0.94, "lashes": 0.0, "brows": 1.7, "glasses": False,
    },
    "landlord": {
        "head": 1.13, "shoulders": 0.97, "waist": 1.04, "hips": 1.0, "bust": 0.0, "belly": 0.03, "neck": 1.02, "sleeve": 1.0, "leg": 0.94, "hand": 1.02, "faceScale": (0.95, 1.07, 1.0),
        "jacket": "slipover", "slippers": True, "trouserFolds": 1.1, "laces": False, "hair": "receding", "scalp": (0.17, -0.055),
        "nose": 1.6, "jaw": 0.5, "chin": 1.0, "stubble": 0.2, "blush": 0.4, "lipSize": 0.62, "eyeSize": 0.94, "lashes": 0.0, "brows": 1.9, "glasses": True, "moustache": 1.35, "extras": ("keys",),
    },
    "queueUncle": {
        "head": 1.13, "shoulders": 1.04, "waist": 1.18, "hips": 1.1, "bust": 0.0, "belly": 0.055, "neck": 1.2, "sleeve": 1.1, "leg": 1.02, "hand": 1.05, "faceScale": (1.05, 0.96, 1.0),
        "jacket": "camp", "trouserFolds": 1.0, "laces": False, "hair": "balding", "scalp": (9, 9), "hat": True,
        "nose": 1.5, "jaw": 1.8, "chin": 0.6, "stubble": 0.4, "blush": 0.5, "lipSize": 0.7, "eyeSize": 0.92, "lashes": 0.0, "brows": 2.0, "glasses": False, "moustache": 1.7,
    },
    "queueWoman": {
        "head": 1.13, "shoulders": 0.92, "waist": 0.93, "hips": 1.06, "bust": 0.016, "sleeve": 0.9, "leg": 0.9, "hand": 0.9, "faceScale": (1.03, 0.97, 1.0),
        "jacket": "blazer", "trouserFolds": 0.7, "laces": False, "hair": "bun", "scalp": (0.15, -0.045),
        "nose": 0.88, "jaw": -0.5, "chin": 0.4, "stubble": 0.0, "blush": 0.5, "lipSize": 1.18, "eyeSize": 1.1, "lashes": 0.26, "brows": 0.8, "glasses": False,
    },
    "queueBoy": {
        "head": 1.16, "shoulders": 0.95, "waist": 0.88, "hips": 0.92, "bust": 0.0, "sleeve": 1.0, "leg": 0.92, "hand": 0.98, "faceScale": (0.97, 1.02, 1.0),
        "jacket": "bomber", "trouserFolds": 1.1, "laces": True, "hair": "messy", "scalp": (0.17, -0.055),
        "nose": 0.95, "jaw": 0.0, "chin": 0.6, "stubble": 0.0, "blush": 0.3, "lipSize": 0.8, "eyeSize": 1.05, "lashes": 0.12, "brows": 1.1, "glasses": True,
    },
    "nazim": {
        "head": 1.13, "shoulders": 1.08, "waist": 1.16, "hips": 1.1, "bust": 0.0, "belly": 0.05, "neck": 1.24, "sleeve": 1.12, "leg": 1.04, "hand": 1.08, "faceScale": (1.03, 0.98, 1.0),
        "jacket": "workwear", "trouserFolds": 0.9, "laces": False, "hair": "balding", "scalp": (9, 9),
        "nose": 1.42, "jaw": 1.7, "chin": 0.8, "stubble": 0.3, "blush": 0.45, "lipSize": 0.7, "eyeSize": 0.95, "lashes": 0.0, "brows": 2.2, "glasses": False, "moustache": 2.2, "extras": ("plaster",),
    },
    "mother": {
        "head": 1.14, "shoulders": 0.96, "waist": 1.18, "hips": 1.2, "bust": 0.028, "belly": 0.028, "neck": 1.1, "sleeve": 1.06, "leg": 1.04, "hand": 0.92, "faceScale": (1.1, 0.94, 1.0),
        "jacket": "cardigan", "trouserFolds": 0.6, "laces": False, "hair": "curly", "scalp": (0.15, -0.045),
        "nose": 1.0, "jaw": 1.1, "chin": 0.2, "stubble": 0.0, "blush": 0.95, "lipSize": 0.95, "eyeSize": 1.0, "lashes": 0.2, "brows": 0.72, "glasses": False, "earrings": True,
    },
    "rifat": {
        "head": 1.12, "shoulders": 1.03, "waist": 0.98, "hips": 0.96, "bust": 0.0, "belly": 0.014, "neck": 1.06, "sleeve": 1.0, "leg": 0.94, "hand": 1.02, "faceScale": (0.94, 1.05, 1.0),
        "jacket": "camp", "trouserFolds": 0.7, "laces": False, "hair": "slick", "scalp": (0.17, -0.055),
        "nose": 1.18, "jaw": 0.9, "chin": 1.7, "stubble": 0.15, "blush": 0.3, "lipSize": 0.8, "eyeSize": 0.95, "lashes": 0.12, "brows": 1.5, "glasses": False, "moustache": 0.72, "extras": ("watch",),
    },
    "derya": {
        "head": 1.13, "shoulders": 0.88, "waist": 0.8, "hips": 1.0, "bust": 0.012, "sleeve": 0.84, "leg": 0.86, "hand": 0.88,
        "jacket": "blazer", "trouserFolds": 0.6, "laces": False, "hair": "bob", "scalp": (0.15, -0.045),
        "nose": 0.82, "jaw": -0.7, "chin": 0.3, "stubble": 0.0, "blush": 0.4, "lipSize": 1.12, "eyeSize": 1.1, "lashes": 0.24, "brows": 0.78, "glasses": True,
    },
}
# The same people in other clothes.
LOOKS["nazimGown"] = {**LOOKS["nazim"], "jacket": "gown", "trouserFolds": 0.0, "extras": ()}
LOOKS["landlordWarm"] = {**LOOKS["landlord"], "jacket": "camp", "sweat": True, "extras": ()}
LOOKS["tolgaPorter"] = {**LOOKS["tolga"], "jacket": "scrubs"}


def paint_materials(colors):
    """One material per part, named after its colour in the data files."""
    materials = {}
    for part, color in colors.items():
        material = bpy.data.materials.new(part)
        rgb = [int(color[i : i + 2], 16) / 255 for i in (1, 3, 5)]
        linear = [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]
        material.diffuse_color = (*linear, 1)
        material.use_nodes = True
        shader = next(node for node in material.node_tree.nodes if node.type == "BSDF_PRINCIPLED")
        shader.inputs["Base Color"].default_value = (*linear, 1)
        shader.inputs["Roughness"].default_value = 0.8
        materials[part] = material
    return materials


def create_materials(name):
    data = json.loads((ROOT / "src/data/characters.json").read_text(encoding="utf-8"))
    look = data["cast"][name]
    return paint_materials({**data["shared"], **data["cast"].get(look.get("as"), {"colors": {}})["colors"], **look["colors"]})


def place(item, parent, at=(0, 0, 0), turn=0.0, scale=(1, 1, 1)):
    item.parent = parent
    item.location = (at[0], -at[2], at[1])
    item.rotation_euler = (0, 0, turn)
    item.scale = (scale[0], scale[2], scale[1])
    return item


def empty(name):
    item = bpy.data.objects.new(name, None)
    item.empty_display_size = 0.03
    bpy.context.scene.collection.objects.link(item)
    return item


def bind(item, weights, skeleton):
    """Makes an object follow the bones."""
    weights[weights < 0.01] = 0
    weights /= weights.sum(1, keepdims=True)
    for k, bone in enumerate(BONES):
        group = item.vertex_groups.new(name=bone)
        for i in np.nonzero(weights[:, k])[0]:
            group.add([int(i)], float(weights[i, k]), "REPLACE")
    item.parent = skeleton
    item.modifiers.new("Skeleton", "ARMATURE").object = skeleton


def add_extras(name, materials):
    """The things worn only in some shots, as far as they are missing."""
    skeleton, body = bpy.data.objects[name], bpy.data.objects["body"]
    for extra in LOOKS[name].get("extras", ()):
        if extra not in bpy.data.objects:
            item, weights = EXTRAS[extra](LOOKS[name], body, materials)
            bind(item, weights, skeleton)


def build(name, target):
    look = LOOKS[name]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials = create_materials(name)

    skeleton = bpy.data.objects.new(name, bpy.data.armatures.new(name))
    bpy.context.scene.collection.objects.link(skeleton)
    bpy.context.view_layer.objects.active = skeleton
    bpy.ops.object.mode_set(mode="EDIT")
    for bone, (start, end, parent) in joints(look).items():
        edit = skeleton.data.edit_bones.new(bone)
        edit.head, edit.tail = to_blender([start, end]).tolist()
        if parent:
            edit.parent = skeleton.data.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")

    body, weights = create_body(look, materials)
    bind(body, weights, skeleton)
    add_extras(name, materials)

    # Everything on the head moves with it as whole pieces.
    face = empty("head-parts")
    face.parent, face.parent_type, face.parent_bone = skeleton, "BONE", "head"
    bpy.context.view_layer.update()
    from mathutils import Matrix

    face.matrix_world = Matrix.LocRotScale(to_blender([HEAD_JOINT])[0], None, [look["head"] * k for k in (lambda x, y, z: (x, z, y))(*look.get("faceScale", (1, 1, 1)))])
    place(create_face(look, materials), face)
    hair = HAIR[look["hair"]](materials["hair"])
    hair.name = "hair"
    place(hair, face)
    radius = EYE["radius"] * look["eyeSize"]
    for side, letter in ((1, "L"), (-1, "R")):
        socket = place(empty("socket" + letter), face, (side * EYE["x"], EYE["y"], HEAD.front(EYE["x"], EYE["y"]) - 0.0045), side * 0.16, (1.05, 1.12, 0.62))
        ball_ = place(eye(radius, materials), socket)
        ball_.name = "eye" + letter
        for part, tilt in (("lidUpper", -0.72), ("lidLower", np.pi + 1.05)):
            item = place(lid(radius * 1.12, look["lashes"] if part == "lidUpper" else 0, materials), socket)
            item.name = part + letter
            item.rotation_euler.x = tilt
        item = place(brow(look["brows"], side, materials["brows"]), face, (side * EYE["x"], BROW_Y, HEAD.front(EYE["x"], BROW_Y) + 0.002))
        item.name = "brow" + letter
    if look.get("moustache"):
        place(moustache(materials["brows"], look["moustache"]), face)
    if look.get("sweat"):
        place(sweat(materials["sweat"]), face)
    if look.get("hat"):
        place(flat_cap(materials["hat"]), face)
    if look.get("earrings"):
        place(earrings(materials["chain"]), face)
    if look["glasses"]:
        place(glasses(materials["glasses"]), face)

    target.parent.mkdir(exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=str(target))
    for item in bpy.data.objects:
        if item.type == "MESH":
            item.data.calc_loop_triangles()
            print("PART", item.name, len(item.data.loop_triangles))


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :]
    target = ROOT / "art" / f"{arguments[0]}.blend"
    if "--add" in arguments:
        bpy.ops.wm.open_mainfile(filepath=str(target))
        known = {material.name: material for material in bpy.data.materials}
        add_extras(arguments[0], {**create_materials(arguments[0]), **known})
        bpy.ops.outliner.orphans_purge(do_recursive=True)
        bpy.ops.wm.save_as_mainfile(filepath=str(target))
        sys.exit()
    if target.exists() and "--replace" not in arguments:
        sys.exit(f"{target} exists and may hold manual work. Use --add for missing extras or --replace to start over.")
    build(arguments[0], target)
