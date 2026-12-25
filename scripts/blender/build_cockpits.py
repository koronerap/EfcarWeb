"""Creates the first version of the inside of the vehicles, such as art/cockpit_sedan.blend.

blender --background --python scripts/blender/build_cockpits.py -- sedan

The parts are in cockpit_kit.py and each vehicle has a design of its own in
cockpit_designs.py. A file that exists may hold manual work and is never replaced
without --replace.

Objects the game moves: wheel, lever, handbrake, wiper<n>, charm and the needles.
It draws on `dialRevs`, `dialSpeed` or `screenDials`. The hands go to `rim`, to
`leverKnob` or `leverGrip` and to `handbrakeGrip`, whose y axis runs along the grip."""
import json
import sys
from pathlib import Path

import bpy

sys.path.insert(0, str(Path(__file__).parent))
from build_character import paint_materials  # noqa: E402
from cockpit_designs import DESIGNS  # noqa: E402
from cockpit_kit import Cockpit, occlude  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]


def read(name):
    return json.loads((ROOT / f"src/data/{name}.json").read_text(encoding="utf-8"))


def build(name):
    look = read("interiors")[name]
    paint = read("vehicles")[name].get("colors", {}).get("paint", read("car")["colors"]["paint"])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    materials = paint_materials({**read("cockpit")["colors"], "paint": paint, **look["colors"]})
    cockpit = Cockpit(name, look["eyes"], materials)
    DESIGNS[name](cockpit, materials)
    cockpit.panes()
    cockpit.wipers(**cockpit.blades)
    cockpit.ledge()
    cockpit.close()
    occlude()
    bpy.ops.outliner.orphans_purge(do_recursive=True)


if __name__ == "__main__":
    arguments = sys.argv[sys.argv.index("--") + 1 :]
    for name in [word for word in arguments if not word.startswith("--")] or DESIGNS:
        target = ROOT / "art" / f"cockpit_{name}.blend"
        if target.exists() and "--replace" not in arguments:
            sys.exit(f"{target} exists and may hold manual work. Use --replace to start over.")
        build(name)
        bpy.ops.wm.save_as_mainfile(filepath=str(target))
        count = 0
        for item in bpy.data.objects:
            if item.type == "MESH":
                item.data.calc_loop_triangles()
                count += len(item.data.loop_triangles)
        print("BUILT", name, count, "triangles")
