"""Writes everything in art/ as models the game loads, or only the named files.
Vehicles, cockpits and a few large sets have so many parts that their shapes are stored compressed.

blender --background --python scripts/blender/export_models.py -- efe cafe"""
import json
import sys
from pathlib import Path

import bpy

ROOT = Path(__file__).resolve().parents[2]
VEHICLES = json.loads((ROOT / "src/data/vehicles.json").read_text(encoding="utf-8"))
PACKED = {vehicle["model"] for vehicle in VEHICLES.values()} | {f"cockpit_{name}" for name in VEHICLES} | {"cat", "serverRoom"}
CAST = json.loads((ROOT / "src/data/characters.json").read_text(encoding="utf-8"))["cast"]


def stand_in_for_links():
    """Models that come from another file are loaded there once, so only their
    places are written here, each with a tiny mesh of the same name."""
    for mesh in [mesh for mesh in bpy.data.meshes if mesh.library]:
        small = bpy.data.meshes.new("standIn")
        small.from_pydata([(0, 0, 0), (0.01, 0, 0), (0, 0.01, 0)], [], [(0, 1, 2)])
        small.materials.append(mesh.materials[0])
        name = mesh.name
        mesh.user_remap(small)
        small.name = name


wanted = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
for source in sorted((ROOT / "art").glob("*.blend")):
    if wanted and source.stem not in wanted:
        continue
    bpy.ops.wm.open_mainfile(filepath=str(source))
    folder = "characters" if source.stem in CAST else "sets"
    stand_in_for_links()
    target = ROOT / "src/assets" / folder / f"{source.stem}.glb"
    target.parent.mkdir(parents=True, exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=str(target), export_format="GLB", export_animations=False, export_morph=True, export_morph_normal=True,
        use_active_scene=True, export_skins=True, export_vertex_color="ACTIVE", export_yup=True, export_def_bones=False, export_extras=True,
        export_draco_mesh_compression_enable=source.stem in PACKED, export_draco_mesh_compression_level=6,
        export_draco_position_quantization=16, export_draco_normal_quantization=12,
    )
    print("EXPORTED", target.name, target.stat().st_size // 1024, "KB")
