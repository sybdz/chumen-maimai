"""
Indie-Release-Grade 3D Asset Generator for 《出门打舞萌》
Runs headless in Blender 3.4+ / 4.0+:
    blender -b -P blender/generate_assets.py

Coordinate convention:
    Blender Z-up -> glTF Y-up (export_yup=True)
    Blender +X -> Three.js +X
    Blender +Z -> Three.js +Y (Up)
    Blender -Y -> Three.js +Z (Forward at Three.js rotation.y = 0)
"""

import os
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
if SCRIPT_DIR not in sys.path:
    sys.path.insert(0, SCRIPT_DIR)

from builders.core import OUT_DIR
from builders.characters import generate_player, generate_npc_clerk, generate_maggots
from builders.vehicles import generate_vehicles
from builders.arcades import generate_arcade_maimai, generate_other_arcades
from builders.props import (
    generate_traffic_light,
    generate_ped_signal,
    generate_street_props,
    generate_home_and_shop_props,
)
from builders.buildings import generate_city_buildings


def clean_old_glbs():
    for fname in os.listdir(OUT_DIR):
        if fname.endswith(".glb"):
            try:
                os.remove(os.path.join(OUT_DIR, fname))
            except OSError:
                pass


def main():
    print("=== Generating Indie-Release-Grade 3D GLB Assets via Blender ===")
    clean_old_glbs()
    generate_player()
    generate_npc_clerk()
    generate_maggots()
    generate_vehicles()
    generate_traffic_light()
    generate_ped_signal()
    generate_street_props()
    generate_home_and_shop_props()
    generate_arcade_maimai()
    generate_other_arcades()
    generate_city_buildings()
    print("=== All 34 assets exported successfully! ===")


if __name__ == "__main__":
    main()
