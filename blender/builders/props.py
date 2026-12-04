"""
Detailed Street Furniture, Trees, E-Scooter, Chinese Park Pavilion,
Traffic Signals, Bedroom & Convenience Store Interior Prop Builders.
"""

import math
import random
from .core import (
    clear_scene,
    make_mat,
    add_box,
    add_cylinder,
    add_uv_sphere,
    add_ico_sphere,
    add_capsule,
    add_tube,
    add_torus,
    join_objects,
    export_glb,
)


def generate_traffic_light():
    """Preserves exact named meshes: LampRed, LampYellow, LampGreen."""
    clear_scene()
    m_pole = make_mat("SignalPole", (0.24, 0.27, 0.31), roughness=0.38, metallic=0.76)
    m_housing = make_mat("SignalBox", (0.10, 0.11, 0.13), roughness=0.48)
    m_border = make_mat("SignalBorder", (0.94, 0.80, 0.12), roughness=0.38)
    m_red = make_mat("SigRed", (0.96, 0.14, 0.12), roughness=0.16, emission=(0.96, 0.12, 0.10), emission_strength=2.5)
    m_yel = make_mat("SigYellow", (0.98, 0.76, 0.08), roughness=0.16, emission=(0.98, 0.74, 0.06), emission_strength=2.5)
    m_grn = make_mat("SigGreen", (0.10, 0.94, 0.44), roughness=0.16, emission=(0.08, 0.94, 0.42), emission_strength=2.5)

    struct_parts = [
        add_cylinder("Flange", 0.30, 0.28, 0.12, segments=14, location=(0, 0, 0.06), mat=m_pole),
        add_cylinder("Base", 0.24, 0.19, 0.55, segments=14, location=(0, 0, 0.36), mat=m_pole),
        add_cylinder("Post", 0.14, 0.10, 5.85, segments=14, location=(0, 0, 3.2), mat=m_pole),
        add_box("CtrlCabinet", (0.34, 0.26, 0.52), location=(-0.22, 0.0, 1.55), mat=m_pole, bevel=0.02),
        add_cylinder("Arm", 0.088, 0.065, 5.2, segments=12, location=(2.6, 0, 5.85), rotation=(0, math.pi / 2, 0), mat=m_pole),
        add_box("ArmBracket", (0.62, 0.22, 0.52), location=(0.28, 0, 5.65), mat=m_pole, bevel=0.02),
        add_box("Backplate", (1.82, 0.06, 0.66), location=(3.65, 0.10, 5.55), mat=m_border, bevel=0.02),
        add_box("SignalHead", (1.70, 0.34, 0.54), location=(3.65, -0.05, 5.55), mat=m_housing, bevel=0.04),
        add_box("SideHead", (0.42, 0.30, 1.18), location=(0.35, -0.05, 3.85), mat=m_housing, bevel=0.03),
    ]
    for lx in [3.15, 3.65, 4.15]:
        struct_parts.append(add_cylinder(f"Visor_{lx}", 0.19, 0.19, 0.22, segments=16, location=(lx, -0.26, 5.62), rotation=(math.pi / 2, 0, 0), mat=m_housing))
    join_objects(struct_parts, "SignalStructure")

    join_objects([
        add_cylinder("LampRed_Top", 0.16, 0.16, 0.06, segments=18, location=(3.15, -0.22, 5.55), rotation=(math.pi / 2, 0, 0), mat=m_red),
        add_cylinder("LampRed_Side", 0.12, 0.12, 0.06, segments=14, location=(0.35, -0.20, 4.18), rotation=(math.pi / 2, 0, 0), mat=m_red),
    ], "LampRed")
    join_objects([
        add_cylinder("LampYel_Top", 0.16, 0.16, 0.06, segments=18, location=(3.65, -0.22, 5.55), rotation=(math.pi / 2, 0, 0), mat=m_yel),
        add_cylinder("LampYel_Side", 0.12, 0.12, 0.06, segments=14, location=(0.35, -0.20, 3.85), rotation=(math.pi / 2, 0, 0), mat=m_yel),
    ], "LampYellow")
    join_objects([
        add_cylinder("LampGrn_Top", 0.16, 0.16, 0.06, segments=18, location=(4.15, -0.22, 5.55), rotation=(math.pi / 2, 0, 0), mat=m_grn),
        add_cylinder("LampGrn_Side", 0.12, 0.12, 0.06, segments=14, location=(0.35, -0.20, 3.52), rotation=(math.pi / 2, 0, 0), mat=m_grn),
    ], "LampGreen")

    export_glb("prop_traffic_light.glb")


def generate_ped_signal():
    """Preserves exact named meshes: PedRed, PedGreen."""
    clear_scene()
    m_pole = make_mat("PedPole", (0.24, 0.27, 0.31), roughness=0.40, metallic=0.72)
    m_box = make_mat("PedBox", (0.11, 0.12, 0.14), roughness=0.50)
    m_red = make_mat("PedRedM", (0.98, 0.16, 0.14), roughness=0.16, emission=(0.98, 0.14, 0.12), emission_strength=2.2)
    m_grn = make_mat("PedGrnM", (0.12, 0.94, 0.44), roughness=0.16, emission=(0.10, 0.94, 0.42), emission_strength=2.2)

    parts = [
        add_cylinder("Base", 0.15, 0.11, 0.32, segments=12, location=(0, 0, 0.16), mat=m_pole),
        add_cylinder("Post", 0.065, 0.055, 2.75, segments=12, location=(0, 0, 1.52), mat=m_pole),
        add_box("Housing", (0.34, 0.24, 0.72), location=(0, -0.04, 2.75), mat=m_box, bevel=0.03),
        add_box("VisorTop", (0.30, 0.18, 0.03), location=(0, -0.20, 3.07), mat=m_box),
        add_box("VisorMid", (0.30, 0.16, 0.03), location=(0, -0.19, 2.74), mat=m_box),
    ]
    join_objects(parts, "PedStructure")
    add_box("PedRed", (0.22, 0.05, 0.24), location=(0, -0.16, 2.92), mat=m_red, bevel=0.01)
    add_box("PedGreen", (0.22, 0.05, 0.24), location=(0, -0.16, 2.58), mat=m_grn, bevel=0.01)
    export_glb("prop_ped_signal.glb")


def generate_street_props():
    # 1. Modern Sculpted Streetlamp
    clear_scene()
    m_pole = make_mat("LampPole", (0.20, 0.23, 0.28), roughness=0.36, metallic=0.78)
    m_trim = make_mat("LampTrim", (0.34, 0.38, 0.44), roughness=0.30, metallic=0.84)
    m_glow = make_mat("LampGlow", (1.0, 0.93, 0.76), roughness=0.12, emission=(1.0, 0.90, 0.68), emission_strength=2.4)
    parts = [
        add_cylinder("Flange", 0.25, 0.24, 0.08, segments=14, location=(0, 0, 0.04), mat=m_trim),
        add_cylinder("Base", 0.21, 0.14, 0.68, segments=14, location=(0, 0, 0.38), mat=m_pole),
        add_torus("BaseCollar", 0.145, 0.022, seg_maj=16, seg_min=8, location=(0, 0, 0.72), mat=m_trim),
        add_cylinder("Shaft", 0.095, 0.062, 5.35, segments=14, location=(0, 0, 3.30), mat=m_pole),
        add_tube(
            "LampArm",
            [(0, 0, 5.72), (0.32, 0, 6.08), (0.98, 0, 6.24), (1.58, 0, 6.20)],
            [0.058, 0.050, 0.044, 0.038],
            segs=12,
            mat=m_pole,
        ),
        add_box("LampHead", (0.68, 0.30, 0.13), location=(1.70, 0, 6.19), mat=m_pole, bevel=0.04, smooth=True),
        add_box("LampFin1", (0.50, 0.24, 0.04), location=(1.70, 0, 6.26), mat=m_trim, bevel=0.01),
        add_box("LampLens", (0.52, 0.22, 0.05), location=(1.70, 0, 6.12), mat=m_glow, bevel=0.015),
    ]
    join_objects(parts, "Streetlamp")
    export_glb("prop_streetlamp.glb")

    # 2. Lush Stylized Indie Street Tree (gnarled curved branches + 14 multi-tone foliage puffs + granite planter)
    clear_scene()
    m_stone = make_mat("TreeStone", (0.66, 0.67, 0.69), roughness=0.80)
    m_soil = make_mat("TreeSoil", (0.24, 0.18, 0.13), roughness=0.95)
    m_bark = make_mat("TreeBark", (0.34, 0.23, 0.16), roughness=0.88)
    m_leaf_deep = make_mat("LeafDeep", (0.14, 0.39, 0.20), roughness=0.76)
    m_leaf_mid = make_mat("LeafMid", (0.23, 0.54, 0.27), roughness=0.72)
    m_leaf_sun = make_mat("LeafSun", (0.36, 0.67, 0.31), roughness=0.68)
    m_leaf_hi = make_mat("LeafHi", (0.48, 0.74, 0.34), roughness=0.65)

    parts = [
        # Beveled 4-piece granite planter border + dark soil bed
        add_box("PlanterN", (1.72, 0.20, 0.26), location=(0, 0.76, 0.13), mat=m_stone, bevel=0.03),
        add_box("PlanterS", (1.72, 0.20, 0.26), location=(0, -0.76, 0.13), mat=m_stone, bevel=0.03),
        add_box("PlanterW", (0.20, 1.32, 0.26), location=(-0.76, 0, 0.13), mat=m_stone, bevel=0.03),
        add_box("PlanterE", (0.20, 1.32, 0.26), location=(0.76, 0, 0.13), mat=m_stone, bevel=0.03),
        add_box("Soil", (1.36, 1.36, 0.18), location=(0, 0, 0.12), mat=m_soil),
        # Organic curved trunk with root flare
        add_tube(
            "TrunkMain",
            [(0.0, 0.0, 0.18), (0.04, -0.02, 0.85), (-0.05, 0.03, 1.75), (0.02, -0.02, 2.75), (0.0, 0.0, 3.25)],
            [0.27, 0.20, 0.17, 0.14, 0.10],
            segs=12,
            mat=m_bark,
        ),
        # 4 organic curved main boughs
        add_tube("Bough1", [(0.0, 0.0, 2.35), (0.42, 0.22, 2.85), (0.82, 0.38, 3.32)], [0.12, 0.085, 0.045], segs=10, mat=m_bark),
        add_tube("Bough2", [(0.0, 0.0, 2.25), (-0.45, -0.24, 2.78), (-0.84, -0.40, 3.22)], [0.12, 0.085, 0.045], segs=10, mat=m_bark),
        add_tube("Bough3", [(0.0, 0.0, 2.55), (-0.25, 0.45, 3.12), (-0.48, 0.78, 3.62)], [0.10, 0.072, 0.040], segs=8, mat=m_bark),
        add_tube("Bough4", [(0.0, 0.0, 2.50), (0.32, -0.40, 3.05), (0.58, -0.72, 3.55)], [0.10, 0.072, 0.040], segs=8, mat=m_bark),
    ]
    # 13 layered stylized foliage clusters (deep shaded core -> sunlit crown highlights)
    canopy_specs = [
        (0.00, 0.00, 3.55, 1.22, (1.12, 1.08, 0.80), m_leaf_deep, 1),
        (0.86, 0.40, 3.45, 0.90, (1.06, 0.96, 0.82), m_leaf_mid, 2),
        (-0.88, -0.36, 3.38, 0.92, (1.02, 1.08, 0.80), m_leaf_mid, 3),
        (-0.52, 0.78, 3.68, 0.86, (1.05, 0.98, 0.84), m_leaf_mid, 4),
        (0.62, -0.76, 3.62, 0.84, (0.98, 1.06, 0.82), m_leaf_mid, 5),
        (-0.92, 0.35, 3.82, 0.72, (1.05, 0.95, 0.84), m_leaf_sun, 6),
        (0.90, -0.25, 3.88, 0.74, (1.02, 1.02, 0.84), m_leaf_sun, 7),
        (0.18, 0.72, 4.18, 0.76, (1.08, 0.96, 0.82), m_leaf_sun, 8),
        (-0.22, -0.68, 4.12, 0.74, (0.96, 1.08, 0.82), m_leaf_sun, 9),
        (0.05, 0.08, 4.48, 0.82, (1.12, 1.08, 0.78), m_leaf_hi, 10),
        (0.45, 0.32, 4.36, 0.62, (1.04, 0.96, 0.80), m_leaf_hi, 11),
        (-0.46, -0.20, 4.30, 0.60, (1.00, 1.04, 0.80), m_leaf_hi, 12),
    ]
    for idx, (cx, cy, cz, cr, sc, mat, seed) in enumerate(canopy_specs):
        parts.append(add_ico_sphere(f"Leaf_{idx}", cr, subdiv=2, scale=sc, location=(cx, cy, cz), mat=mat, smooth=True, noise_amp=0.14, noise_seed=seed))
    join_objects(parts, "StreetTree")
    export_glb("prop_tree.glb")

    # 3. Architectural Bus Stop Shelter
    clear_scene()
    m_frame = make_mat("BusStopMetal", (0.18, 0.22, 0.27), roughness=0.34, metallic=0.78)
    m_roof = make_mat("BusStopRoof", (0.24, 0.30, 0.38), roughness=0.40, metallic=0.55)
    m_glass = make_mat("BusStopGlass", (0.68, 0.86, 0.94), roughness=0.08, alpha=0.34, coat=0.9)
    m_ad = make_mat("BusStopAd", (0.95, 0.97, 1.0), roughness=0.18, emission=(0.76, 0.88, 0.98), emission_strength=0.85)
    m_wood = make_mat("BusStopWood", (0.60, 0.38, 0.21), roughness=0.68)
    m_sign = make_mat("BusStopBlue", (0.10, 0.44, 0.80), roughness=0.32)

    parts = [
        add_box("Canopy", (4.86, 1.72, 0.14), location=(0, 0.15, 2.76), mat=m_roof, bevel=0.035),
        add_box("CanopyFascia", (4.90, 0.06, 0.16), location=(0, -0.70, 2.76), mat=m_sign, bevel=0.015),
        add_box("BackPostL", (0.14, 0.14, 2.76), location=(-2.18, 0.76, 1.38), mat=m_frame, bevel=0.015),
        add_box("BackPostR", (0.14, 0.14, 2.76), location=(2.18, 0.76, 1.38), mat=m_frame, bevel=0.015),
        add_box("BackGlass", (1.60, 0.05, 1.95), location=(1.30, 0.76, 1.56), mat=m_glass),
        add_box("AdBoxFrame", (2.64, 0.24, 1.76), location=(-0.65, 0.76, 1.50), mat=m_frame, bevel=0.035),
        add_box("AdPoster", (2.40, 0.27, 1.52), location=(-0.65, 0.76, 1.50), mat=m_ad),
        # Slatted waiting bench
        add_box("BenchSlat1", (2.20, 0.14, 0.05), location=(0.65, 0.24, 0.48), mat=m_wood, bevel=0.01),
        add_box("BenchSlat2", (2.20, 0.14, 0.05), location=(0.65, 0.42, 0.48), mat=m_wood, bevel=0.01),
        add_box("BenchLegL", (0.08, 0.40, 0.46), location=(-0.25, 0.34, 0.23), mat=m_frame),
        add_box("BenchLegR", (0.08, 0.40, 0.46), location=(1.55, 0.34, 0.23), mat=m_frame),
        # Bus route sign pole
        add_cylinder("SignPost", 0.058, 0.058, 2.55, segments=12, location=(2.85, 0.20, 1.275), mat=m_frame),
        add_box("SignBoard", (0.72, 0.12, 1.00), location=(2.85, 0.20, 1.98), mat=m_sign, bevel=0.025),
        add_box("SignRoutes", (0.58, 0.14, 0.68), location=(2.85, 0.20, 1.92), mat=m_ad),
    ]
    join_objects(parts, "BusStop")
    export_glb("prop_bus_stop.glb")

    # 4. Sculpted Park Bench
    clear_scene()
    m_iron = make_mat("BenchIron", (0.15, 0.17, 0.20), roughness=0.40, metallic=0.78)
    m_wood = make_mat("BenchWood", (0.62, 0.38, 0.20), roughness=0.68)
    parts = []
    for sx in [-0.78, 0.78]:
        parts.extend([
            add_box(f"Leg_{sx}", (0.09, 0.56, 0.44), location=(sx, 0, 0.22), mat=m_iron, bevel=0.02),
            add_box(f"BackArm_{sx}", (0.075, 0.08, 0.50), location=(sx, 0.24, 0.65), rotation=(-0.18, 0, 0), mat=m_iron, bevel=0.015),
            add_box(f"Armrest_{sx}", (0.085, 0.44, 0.055), location=(sx, 0.02, 0.62), mat=m_iron, bevel=0.02),
        ])
    for sy in [-0.19, -0.02, 0.15]:
        parts.append(add_box(f"Seat_{sy}", (1.90, 0.135, 0.045), location=(0, sy, 0.46), mat=m_wood, bevel=0.01))
    for sz in [0.64, 0.80]:
        parts.append(add_box(f"Back_{sz}", (1.90, 0.045, 0.135), location=(0, 0.24 + (sz - 0.64) * 0.18, sz), rotation=(-0.18, 0, 0), mat=m_wood, bevel=0.01))
    join_objects(parts, "ParkBench")
    export_glb("prop_bench.glb")

    # 5. Authentic Chinese Street E-Scooter (街头小电驴!)
    clear_scene()
    m_body = make_mat("ScooterBody", (0.95, 0.94, 0.90), roughness=0.22, coat=0.72)
    m_accent = make_mat("ScooterAccent", (0.18, 0.70, 0.60), roughness=0.24, coat=0.68)
    m_dark = make_mat("ScooterDark", (0.10, 0.11, 0.12), roughness=0.72)
    m_chrome = make_mat("ScooterChrome", (0.82, 0.84, 0.88), roughness=0.18, metallic=0.90)
    m_seat = make_mat("ScooterSeat", (0.28, 0.18, 0.13), roughness=0.62)
    m_lamp = make_mat("ScooterLamp", (1.0, 0.97, 0.86), roughness=0.10, emission=(1.0, 0.94, 0.78), emission_strength=1.4)
    m_tail = make_mat("ScooterTail", (0.94, 0.12, 0.10), roughness=0.16, emission=(0.92, 0.10, 0.08), emission_strength=1.2)
    parts = [
        # Front & rear wheels with hub motors
        add_cylinder("WheelF", 0.23, 0.23, 0.10, segments=20, location=(0, -0.56, 0.23), rotation=(0, math.pi / 2, 0), mat=m_dark, bevel=0.018),
        add_cylinder("HubF", 0.13, 0.13, 0.12, segments=16, location=(0, -0.56, 0.23), rotation=(0, math.pi / 2, 0), mat=m_chrome),
        add_cylinder("WheelR", 0.23, 0.23, 0.11, segments=20, location=(0, 0.54, 0.23), rotation=(0, math.pi / 2, 0), mat=m_dark, bevel=0.018),
        add_cylinder("HubR", 0.14, 0.14, 0.13, segments=16, location=(0, 0.54, 0.23), rotation=(0, math.pi / 2, 0), mat=m_chrome),
        # Fork, front fender & floorboard
        add_cylinder("ForkL", 0.024, 0.024, 0.42, segments=10, location=(-0.08, -0.51, 0.42), rotation=(0.24, 0, 0), mat=m_chrome),
        add_cylinder("ForkR", 0.024, 0.024, 0.42, segments=10, location=(0.08, -0.51, 0.42), rotation=(0.24, 0, 0), mat=m_chrome),
        add_torus("FenderF", 0.255, 0.032, seg_maj=14, seg_min=6, location=(0, -0.56, 0.24), rotation=(0, math.pi / 2, 0), arc_start=math.pi + 0.35, arc_end=math.pi + 2.35, mat=m_accent),
        add_box("Floorboard", (0.40, 0.68, 0.11), location=(0, -0.02, 0.26), mat=m_dark, bevel=0.025),
        # Sculpted rear hull + stitched leather saddle + rear backrest & taillight
        add_box("RearHull", (0.42, 0.74, 0.40), location=(0, 0.42, 0.54), mat=m_accent, bevel=0.08, bevel_segs=3, smooth=True),
        add_box("Seat", (0.36, 0.62, 0.14), location=(0, 0.36, 0.79), mat=m_seat, bevel=0.05, smooth=True),
        add_box("Backrest", (0.28, 0.08, 0.22), location=(0, 0.74, 0.92), rotation=(-0.18, 0, 0), mat=m_seat, bevel=0.03, smooth=True),
        add_box("Taillight", (0.18, 0.06, 0.09), location=(0, 0.80, 0.64), mat=m_tail, bevel=0.015),
        # Front fairing shield, round chrome headlight, handlebar, grips, mirrors & front basket
        add_box("FrontShield", (0.42, 0.24, 0.68), location=(0, -0.44, 0.62), rotation=(0.18, 0, 0), mat=m_body, bevel=0.07, bevel_segs=3, smooth=True),
        add_cylinder("HeadRim", 0.095, 0.095, 0.07, segments=18, location=(0, -0.57, 0.86), rotation=(math.pi / 2, 0, 0), mat=m_chrome),
        add_cylinder("Headlight", 0.076, 0.076, 0.085, segments=18, location=(0, -0.58, 0.86), rotation=(math.pi / 2, 0, 0), mat=m_lamp),
        add_cylinder("Handlebar", 0.022, 0.022, 0.64, segments=12, location=(0, -0.40, 1.00), rotation=(0, math.pi / 2, 0), mat=m_chrome),
        add_cylinder("GripL", 0.030, 0.030, 0.14, segments=12, location=(-0.28, -0.40, 1.00), rotation=(0, math.pi / 2, 0), mat=m_dark),
        add_cylinder("GripR", 0.030, 0.030, 0.14, segments=12, location=(0.28, -0.40, 1.00), rotation=(0, math.pi / 2, 0), mat=m_dark),
        add_cylinder("MirStemL", 0.010, 0.010, 0.18, segments=8, location=(-0.22, -0.40, 1.09), rotation=(0, -0.22, 0), mat=m_chrome),
        add_cylinder("MirStemR", 0.010, 0.010, 0.18, segments=8, location=(0.22, -0.40, 1.09), rotation=(0, 0.22, 0), mat=m_chrome),
        add_uv_sphere("MirHeadL", 0.052, scale=(1.2, 0.45, 0.85), location=(-0.25, -0.40, 1.18), mat=m_dark),
        add_uv_sphere("MirHeadR", 0.052, scale=(1.2, 0.45, 0.85), location=(0.25, -0.40, 1.18), mat=m_dark),
        add_box("Basket", (0.34, 0.24, 0.22), location=(0, -0.66, 0.68), mat=m_dark, bevel=0.02),
        add_cylinder("Kickstand", 0.015, 0.012, 0.30, segments=8, location=(-0.22, 0.08, 0.14), rotation=(0.2, 0.4, 0), mat=m_dark),
    ]
    join_objects(parts, "Scooter")
    export_glb("prop_scooter.glb")

    # 6. Dual Urban Recycling/Trash Bin
    clear_scene()
    m_bin_l = make_mat("BinBlue", (0.14, 0.46, 0.78), roughness=0.40, coat=0.35)
    m_bin_r = make_mat("BinGrey", (0.30, 0.34, 0.38), roughness=0.44)
    m_dark = make_mat("BinDark", (0.10, 0.11, 0.12), roughness=0.60)
    m_steel = make_mat("BinSteel", (0.78, 0.80, 0.84), roughness=0.26, metallic=0.84)
    parts = [
        add_box("BasePlinth", (1.02, 0.50, 0.08), location=(0, 0, 0.04), mat=m_dark, bevel=0.015),
        add_box("BinL", (0.46, 0.44, 0.94), location=(-0.26, 0, 0.52), mat=m_bin_l, bevel=0.035),
        add_box("BinR", (0.46, 0.44, 0.94), location=(0.26, 0, 0.52), mat=m_bin_r, bevel=0.035),
        add_box("Roof", (1.10, 0.58, 0.09), location=(0, 0, 1.14), mat=m_dark, bevel=0.025),
        add_box("PostL", (0.05, 0.05, 0.18), location=(-0.48, 0, 1.04), mat=m_steel),
        add_box("PostR", (0.05, 0.05, 0.18), location=(0.48, 0, 1.04), mat=m_steel),
        add_box("SlotL", (0.30, 0.08, 0.14), location=(-0.26, -0.21, 0.82), mat=m_dark, bevel=0.015),
        add_box("SlotR", (0.30, 0.08, 0.14), location=(0.26, -0.21, 0.82), mat=m_dark, bevel=0.015),
        add_box("BadgeL", (0.20, 0.02, 0.20), location=(-0.26, -0.225, 0.50), mat=m_steel, bevel=0.006),
        add_box("BadgeR", (0.20, 0.02, 0.20), location=(0.26, -0.225, 0.50), mat=m_steel, bevel=0.006),
    ]
    join_objects(parts, "TrashBin")
    export_glb("prop_trash_bin.glb")

    # 7. Authentic Chinese Octagonal Park Pavilion (中式八角凉亭 — 柱础/美人靠/双层飞檐/宝顶/红灯笼!)
    clear_scene()
    m_stone = make_mat("PavStone", (0.78, 0.77, 0.74), roughness=0.80)
    m_pillar = make_mat("PavCrimson", (0.58, 0.16, 0.13), roughness=0.45, coat=0.40)
    m_gold = make_mat("PavGold", (0.92, 0.74, 0.22), roughness=0.28, metallic=0.80)
    m_tile = make_mat("PavRoof", (0.22, 0.26, 0.32), roughness=0.66)
    m_lantern = make_mat("PavLantern", (0.98, 0.20, 0.12), roughness=0.25, emission=(1.0, 0.28, 0.10), emission_strength=1.45)

    parts = [
        # 2-tier octagonal stone plinth
        add_cylinder("PlinthBase", 4.10, 4.00, 0.18, segments=8, location=(0, 0, 0.09), mat=m_stone, smooth=False),
        add_cylinder("PlinthTop", 3.65, 3.60, 0.18, segments=8, location=(0, 0, 0.27), mat=m_stone, smooth=False),
        # Lower & upper pagoda roof tiers + golden finial (宝顶)
        add_cylinder("RoofLower", 4.55, 1.80, 1.20, segments=8, location=(0, 0, 3.82), mat=m_tile, smooth=False),
        add_cylinder("RoofEaveRim", 4.62, 4.45, 0.14, segments=8, location=(0, 0, 3.22), mat=m_pillar, smooth=False),
        add_cylinder("RoofUpper", 2.10, 0.22, 1.05, segments=8, location=(0, 0, 4.92), mat=m_tile, smooth=False),
        add_uv_sphere("Finial", 0.24, u_seg=14, v_seg=10, scale=(1.0, 1.0, 1.45), location=(0, 0, 5.56), mat=m_gold),
        # Hanging festive red palace lantern
        add_cylinder("LanternCord", 0.018, 0.018, 0.55, segments=8, location=(0, 0, 3.20), mat=m_gold),
        add_uv_sphere("LanternBody", 0.28, u_seg=16, v_seg=12, scale=(1.0, 1.0, 1.25), location=(0, 0, 2.75), mat=m_lantern),
        add_cylinder("LanternCapT", 0.16, 0.16, 0.06, segments=12, location=(0, 0, 3.08), mat=m_gold),
        add_cylinder("LanternCapB", 0.15, 0.15, 0.06, segments=12, location=(0, 0, 2.42), mat=m_gold),
    ]
    # 6 crimson columns with carved stone drum bases & perimeter wooden benches (leave front entrance open!)
    for k in range(6):
        a = (k / 6.0) * math.pi * 2.0 + math.pi / 6.0
        px, py = math.cos(a) * 2.85, math.sin(a) * 2.85
        parts.append(add_cylinder(f"DrumBase_{k}", 0.24, 0.20, 0.24, segments=14, location=(px, py, 0.46), mat=m_stone))
        parts.append(add_cylinder(f"Col_{k}", 0.145, 0.135, 2.90, segments=14, location=(px, py, 1.95), mat=m_pillar))
        # Connect adjacent columns with wooden rail/bench (skip front opening k==4)
        if k != 4:
            a2 = ((k + 1) / 6.0) * math.pi * 2.0 + math.pi / 6.0
            mx, my = (px + math.cos(a2) * 2.85) * 0.5, (py + math.sin(a2) * 2.85) * 0.5
            seg_ang = math.atan2(math.sin(a2) * 2.85 - py, math.cos(a2) * 2.85 - px)
            parts.append(add_box(f"Bench_{k}", (2.60, 0.40, 0.08), location=(mx, my, 0.72), rotation=(0, 0, seg_ang), mat=m_pillar, bevel=0.015))
            parts.append(add_box(f"Rail_{k}", (2.60, 0.08, 0.10), location=(mx, my, 1.15), rotation=(0, 0, seg_ang), mat=m_pillar, bevel=0.015))
    join_objects(parts, "ParkPavilion")
    export_glb("prop_park_pavilion.glb")


def generate_home_and_shop_props():
    # 1. Cozy Bedroom Bed (slatted headboard, draped quilt, folded blanket & plump pillows)
    clear_scene()
    m_wood = make_mat("BedWood", (0.56, 0.37, 0.22), roughness=0.58)
    m_wood_d = make_mat("BedWoodDark", (0.42, 0.27, 0.16), roughness=0.64)
    m_sheet = make_mat("BedSheet", (0.96, 0.95, 0.92), roughness=0.86)
    m_quilt = make_mat("BedQuilt", (0.46, 0.64, 0.80), roughness=0.88)
    m_quilt_in = make_mat("BedQuiltIn", (0.94, 0.92, 0.86), roughness=0.88)
    m_pillow = make_mat("BedPillow", (0.98, 0.98, 0.96), roughness=0.84)

    parts = [
        add_box("Frame", (1.88, 2.24, 0.24), location=(0, 0, 0.34), mat=m_wood, bevel=0.025),
        add_box("HeadboardTop", (1.94, 0.12, 0.14), location=(0, 1.12, 1.12), mat=m_wood_d, bevel=0.025),
        add_box("HeadboardPostL", (0.12, 0.12, 1.18), location=(-0.90, 1.12, 0.59), mat=m_wood_d, bevel=0.02),
        add_box("HeadboardPostR", (0.12, 0.12, 1.18), location=(0.90, 1.12, 0.59), mat=m_wood_d, bevel=0.02),
        add_box("Footboard", (1.92, 0.10, 0.56), location=(0, -1.12, 0.36), mat=m_wood, bevel=0.025),
        add_box("Mattress", (1.76, 2.08, 0.26), location=(0, 0, 0.56), mat=m_sheet, bevel=0.07, bevel_segs=3, smooth=True),
        add_box("QuiltMain", (1.84, 1.50, 0.15), location=(0, -0.26, 0.70), mat=m_quilt, bevel=0.06, bevel_segs=3, smooth=True),
        add_box("QuiltFold", (1.78, 0.36, 0.13), location=(0.06, 0.44, 0.73), rotation=(0.15, 0.06, 0.14), mat=m_quilt_in, bevel=0.05, smooth=True),
        add_box("PillowL", (0.68, 0.42, 0.19), location=(-0.42, 0.80, 0.76), rotation=(0.24, 0, 0.06), mat=m_pillow, bevel=0.08, bevel_segs=3, smooth=True),
        add_box("PillowR", (0.68, 0.42, 0.19), location=(0.42, 0.80, 0.76), rotation=(0.22, 0, -0.08), mat=m_pillow, bevel=0.08, bevel_segs=3, smooth=True),
    ]
    for sx in [-0.62, -0.31, 0.0, 0.31, 0.62]:
        parts.append(add_box(f"HeadSlat_{sx}", (0.18, 0.06, 0.76), location=(sx, 1.12, 0.72), mat=m_wood, bevel=0.01))
    for lx in [-0.84, 0.84]:
        for ly in [-1.02, 1.02]:
            parts.append(add_box(f"Leg_{lx}_{ly}", (0.10, 0.10, 0.24), location=(lx, ly, 0.12), mat=m_wood_d, bevel=0.01))
    join_objects(parts, "Bed")
    export_glb("prop_bed.glb")

    # 2. Nightstand + Warm Bedside Lamp + Twin-Bell Alarm Clock
    clear_scene()
    m_wood = make_mat("NSWood", (0.54, 0.35, 0.21), roughness=0.58)
    m_metal = make_mat("NSMetal", (0.82, 0.76, 0.54), roughness=0.24, metallic=0.86)
    m_shade = make_mat("LampShade", (0.99, 0.91, 0.74), roughness=0.45, emission=(1.0, 0.84, 0.50), emission_strength=1.15)
    m_clk = make_mat("ClkBody", (0.86, 0.20, 0.16), roughness=0.28, coat=0.55)
    m_face = make_mat("ClkFace", (0.98, 0.97, 0.94), roughness=0.2)
    m_dark = make_mat("ClkHand", (0.10, 0.10, 0.12), roughness=0.4)
    parts = [
        add_box("Cabinet", (0.62, 0.50, 0.58), location=(0, 0, 0.36), mat=m_wood, bevel=0.025),
        add_box("Drawer1", (0.54, 0.04, 0.22), location=(0, -0.25, 0.48), mat=m_wood, bevel=0.012),
        add_box("Drawer2", (0.54, 0.04, 0.22), location=(0, -0.25, 0.22), mat=m_wood, bevel=0.012),
        add_uv_sphere("Knob1", 0.022, location=(0, -0.28, 0.48), mat=m_metal),
        add_uv_sphere("Knob2", 0.022, location=(0, -0.28, 0.22), mat=m_metal),
        # Bedside Lamp
        add_cylinder("LampBase", 0.09, 0.065, 0.05, segments=16, location=(-0.12, 0.04, 0.675), mat=m_metal),
        add_cylinder("LampStem", 0.018, 0.018, 0.24, segments=12, location=(-0.12, 0.04, 0.80), mat=m_metal),
        add_cylinder("LampShade", 0.15, 0.095, 0.21, segments=20, location=(-0.12, 0.04, 0.96), mat=m_shade),
        # Classic Twin-Bell Alarm Clock!
        add_cylinder("Clock", 0.065, 0.065, 0.048, segments=18, location=(0.15, -0.06, 0.72), rotation=(math.pi / 2, 0, -0.25), mat=m_clk),
        add_cylinder("ClockFace", 0.054, 0.054, 0.052, segments=18, location=(0.15, -0.06, 0.72), rotation=(math.pi / 2, 0, -0.25), mat=m_face),
        add_uv_sphere("BellL", 0.026, location=(0.10, -0.05, 0.785), mat=m_metal),
        add_uv_sphere("BellR", 0.026, location=(0.20, -0.07, 0.785), mat=m_metal),
        add_box("Hand1", (0.008, 0.01, 0.036), location=(0.15, -0.09, 0.735), mat=m_dark),
    ]
    for lx in [-0.24, 0.24]:
        for ly in [-0.18, 0.18]:
            parts.append(add_cylinder(f"NSLeg_{lx}_{ly}", 0.025, 0.018, 0.08, segments=10, location=(lx, ly, 0.04), mat=m_wood))
    join_objects(parts, "Nightstand")
    export_glb("prop_nightstand.glb")

    # 3. Rhythm-Gamer Bedroom PC Desk & Ergonomic Chair
    clear_scene()
    m_wood = make_mat("DeskWood", (0.66, 0.50, 0.34), roughness=0.52)
    m_leg = make_mat("DeskSteel", (0.16, 0.18, 0.22), roughness=0.38, metallic=0.68)
    m_scr = make_mat("ScreenGlow", (0.24, 0.62, 0.88), roughness=0.10, emission=(0.20, 0.56, 0.86), emission_strength=0.95)
    m_rgb = make_mat("PC_RGB", (0.94, 0.30, 0.74), roughness=0.15, emission=(0.94, 0.28, 0.72), emission_strength=1.5)
    m_chair = make_mat("ChairFab", (0.26, 0.32, 0.42), roughness=0.78)
    m_mug = make_mat("DeskMug", (0.95, 0.94, 0.90), roughness=0.25, coat=0.5)
    parts = [
        add_box("Top", (1.52, 0.76, 0.06), location=(0, 0, 0.76), mat=m_wood, bevel=0.018),
        add_box("LegL", (0.06, 0.66, 0.74), location=(-0.68, 0, 0.37), mat=m_leg, bevel=0.01),
        add_box("LegR", (0.06, 0.66, 0.74), location=(0.68, 0, 0.37), mat=m_leg, bevel=0.01),
        add_box("DeskMat", (0.76, 0.34, 0.01), location=(-0.06, -0.10, 0.795), mat=m_leg),
        # Widescreen Monitor + RGB Keyboard + Mouse + Coffee Mug + RGB Gaming PC Tower
        add_box("MonBase", (0.26, 0.18, 0.03), location=(0, 0.18, 0.805), mat=m_leg, bevel=0.008),
        add_box("MonNeck", (0.06, 0.06, 0.18), location=(0, 0.22, 0.90), mat=m_leg),
        add_box("MonFrame", (0.76, 0.045, 0.45), location=(0, 0.20, 1.14), mat=m_leg, bevel=0.012),
        add_box("MonDisplay", (0.70, 0.05, 0.39), location=(0, 0.194, 1.14), mat=m_scr),
        add_box("Keyboard", (0.44, 0.15, 0.026), location=(-0.10, -0.10, 0.808), mat=m_leg, bevel=0.006),
        add_box("KeyRGB", (0.40, 0.11, 0.012), location=(-0.10, -0.10, 0.822), mat=m_rgb),
        add_box("Mouse", (0.065, 0.11, 0.032), location=(0.22, -0.10, 0.812), mat=m_leg, bevel=0.015, smooth=True),
        add_cylinder("Mug", 0.042, 0.038, 0.10, segments=14, location=(-0.54, -0.12, 0.84), mat=m_mug),
        add_box("Tower", (0.24, 0.46, 0.48), location=(0.52, 0.04, 1.03), mat=m_leg, bevel=0.018),
        add_torus("PCFan1", 0.065, 0.012, seg_maj=16, seg_min=6, location=(0.40, -0.06, 1.12), rotation=(0, math.pi / 2, 0), mat=m_rgb),
        add_torus("PCFan2", 0.065, 0.012, seg_maj=16, seg_min=6, location=(0.40, -0.06, 0.94), rotation=(0, math.pi / 2, 0), mat=m_scr),
        # Ergonomic Chair with armrests
        add_box("ChairSeat", (0.50, 0.48, 0.09), location=(-0.05, -0.62, 0.46), mat=m_chair, bevel=0.035, smooth=True),
        add_box("ChairBack", (0.48, 0.09, 0.58), location=(-0.05, -0.84, 0.77), rotation=(-0.10, 0, 0), mat=m_chair, bevel=0.035, smooth=True),
        add_box("ArmL", (0.06, 0.34, 0.05), location=(-0.31, -0.64, 0.64), mat=m_leg, bevel=0.015),
        add_box("ArmR", (0.06, 0.34, 0.05), location=(0.21, -0.64, 0.64), mat=m_leg, bevel=0.015),
        add_cylinder("ChairPost", 0.04, 0.04, 0.36, segments=12, location=(-0.05, -0.62, 0.24), mat=m_leg),
        add_cylinder("ChairBase", 0.28, 0.28, 0.05, segments=5, location=(-0.05, -0.62, 0.05), mat=m_leg),
    ]
    join_objects(parts, "BedroomDesk")
    export_glb("prop_desk.glb")

    # 4. Paneled Wardrobe
    clear_scene()
    m_wood = make_mat("WardWood", (0.58, 0.42, 0.28), roughness=0.58)
    m_trim = make_mat("WardTrim", (0.42, 0.28, 0.18), roughness=0.62)
    m_metal = make_mat("WardMetal", (0.80, 0.76, 0.66), roughness=0.26, metallic=0.86)
    parts = [
        add_box("Body", (1.60, 0.64, 2.18), location=(0, 0, 1.10), mat=m_wood, bevel=0.025),
        add_box("DoorL", (0.74, 0.04, 2.00), location=(-0.39, -0.32, 1.10), mat=m_wood, bevel=0.012),
        add_box("DoorR", (0.74, 0.04, 2.00), location=(0.39, -0.32, 1.10), mat=m_wood, bevel=0.012),
        add_box("Crown", (1.70, 0.72, 0.09), location=(0, 0, 2.22), mat=m_trim, bevel=0.02),
        add_box("BaseTrim", (1.66, 0.68, 0.08), location=(0, 0, 0.04), mat=m_trim, bevel=0.015),
        add_cylinder("HandleL", 0.014, 0.014, 0.20, segments=10, location=(-0.08, -0.36, 1.12), mat=m_metal),
        add_cylinder("HandleR", 0.014, 0.014, 0.20, segments=10, location=(0.08, -0.36, 1.12), mat=m_metal),
    ]
    join_objects(parts, "Wardrobe")
    export_glb("prop_wardrobe.glb")

    # 5. Stocked Convenience Store Snack Shelf
    clear_scene()
    m_steel = make_mat("ShelfSteel", (0.90, 0.91, 0.92), roughness=0.40, metallic=0.38)
    m_trim = make_mat("ShelfTag", (0.95, 0.36, 0.14), roughness=0.38)
    snack_mats = [
        make_mat("SnackRed", (0.88, 0.20, 0.18), roughness=0.32, coat=0.35),
        make_mat("SnackYellow", (0.96, 0.78, 0.14), roughness=0.32, coat=0.35),
        make_mat("SnackBlue", (0.18, 0.58, 0.90), roughness=0.32, coat=0.35),
        make_mat("SnackGreen", (0.18, 0.74, 0.38), roughness=0.32, coat=0.35),
        make_mat("SnackOrange", (0.96, 0.50, 0.12), roughness=0.32, coat=0.35),
    ]
    parts = [
        add_box("BackPanel", (2.40, 0.08, 1.85), location=(0, 0.24, 0.925), mat=m_steel),
        add_box("BaseDeck", (2.40, 0.62, 0.16), location=(0, 0, 0.08), mat=m_steel, bevel=0.015),
    ]
    rng = random.Random(101)
    for row_idx, sz in enumerate([0.48, 0.92, 1.36, 1.76]):
        parts.append(add_box(f"Deck_{row_idx}", (2.38, 0.54, 0.045), location=(0, 0.02, sz), mat=m_steel))
        parts.append(add_box(f"PriceStrip_{row_idx}", (2.38, 0.03, 0.048), location=(0, -0.25, sz), mat=m_trim))
        for c in range(9):
            px = -1.00 + c * 0.25
            mat_s = snack_mats[(row_idx * 3 + c) % len(snack_mats)]
            if row_idx % 2 == 0:
                parts.append(add_box(f"Bag_{row_idx}_{c}", (0.17, 0.14, 0.24 + rng.uniform(0, 0.06)), location=(px, -0.04, sz + 0.15), mat=mat_s, bevel=0.03, smooth=True))
            else:
                parts.append(add_cylinder(f"Btl_{row_idx}_{c}", 0.045, 0.042, 0.22, segments=12, location=(px - 0.045, -0.05, sz + 0.13), mat=mat_s))
                parts.append(add_cylinder(f"Btl2_{row_idx}_{c}", 0.045, 0.042, 0.22, segments=12, location=(px + 0.045, -0.05, sz + 0.13), mat=mat_s))
    join_objects(parts, "ShopShelf")
    export_glb("prop_shelf.glb")

    # 6. Illuminated Beverage Fridge
    clear_scene()
    m_body = make_mat("FridgeBody", (0.18, 0.22, 0.26), roughness=0.32, metallic=0.45)
    m_in = make_mat("FridgeLight", (0.92, 0.97, 1.0), roughness=0.18, emission=(0.78, 0.92, 1.0), emission_strength=1.1)
    can_mats = [
        make_mat("DrinkTea", (0.88, 0.42, 0.12), roughness=0.22, coat=0.45),
        make_mat("DrinkCola", (0.84, 0.12, 0.14), roughness=0.22, coat=0.45),
        make_mat("DrinkWater", (0.20, 0.72, 0.96), roughness=0.18, coat=0.50),
        make_mat("DrinkGreen", (0.20, 0.80, 0.36), roughness=0.22, coat=0.45),
    ]
    parts = [
        add_box("Cabinet", (2.20, 0.84, 2.25), location=(0, 0, 1.125), mat=m_body, bevel=0.04),
        add_box("LightBack", (2.00, 0.08, 1.65), location=(0, 0.24, 1.28), mat=m_in),
        add_box("DoorFrameL", (0.08, 0.08, 1.72), location=(-1.04, -0.40, 1.28), mat=m_body),
        add_box("DoorFrameM", (0.08, 0.08, 1.72), location=(0.0, -0.40, 1.28), mat=m_body),
        add_box("DoorFrameR", (0.08, 0.08, 1.72), location=(1.04, -0.40, 1.28), mat=m_body),
    ]
    for r, rz in enumerate([0.64, 1.04, 1.44, 1.84]):
        parts.append(add_box(f"Rack_{r}", (1.96, 0.50, 0.03), location=(0, 0.0, rz), mat=m_body))
        for c in range(8):
            parts.append(add_cylinder(f"Drink_{r}_{c}", 0.045, 0.042, 0.22, segments=12, location=(-0.82 + c * 0.23, -0.06, rz + 0.13), mat=can_mats[(r + c) % 4]))
    join_objects(parts, "ShopFridge")
    export_glb("prop_fridge.glb")

    # 7. Convenience Store Checkout Counter + POS + Sausage Roller Grill + Gas Mask Display
    clear_scene()
    m_base = make_mat("CntWood", (0.76, 0.64, 0.48), roughness=0.55)
    m_top = make_mat("CntTop", (0.95, 0.95, 0.93), roughness=0.28, coat=0.35)
    m_dark = make_mat("CntDark", (0.14, 0.16, 0.18), roughness=0.44)
    m_screen = make_mat("POSScreen", (0.26, 0.80, 0.98), roughness=0.12, emission=(0.22, 0.76, 0.96), emission_strength=1.1)
    m_steel = make_mat("OdenSteel", (0.80, 0.82, 0.86), roughness=0.20, metallic=0.90)
    m_sausage = make_mat("Sausage", (0.80, 0.24, 0.13), roughness=0.22, coat=0.72)
    m_gm = make_mat("DispMask", (0.16, 0.20, 0.19), roughness=0.48)
    m_gm_acc = make_mat("DispMaskAcc", (0.92, 0.68, 0.12), roughness=0.36)

    parts = [
        add_box("CounterBody", (3.40, 0.86, 0.98), location=(0, 0, 0.49), mat=m_base, bevel=0.035),
        add_box("CounterTop", (3.50, 0.94, 0.07), location=(0, 0, 1.01), mat=m_top, bevel=0.025),
        add_box("POSBase", (0.44, 0.36, 0.12), location=(-0.75, 0.0, 1.10), mat=m_dark, bevel=0.018),
        add_box("POSMonitor", (0.42, 0.06, 0.32), location=(-0.75, 0.06, 1.34), rotation=(-0.22, 0, 0), mat=m_dark, bevel=0.012),
        add_box("POSScreen", (0.36, 0.07, 0.26), location=(-0.75, 0.055, 1.34), rotation=(-0.22, 0, 0), mat=m_screen),
        add_box("GrillBase", (0.58, 0.44, 0.16), location=(0.25, -0.05, 1.12), mat=m_steel, bevel=0.02),
        add_box("GrillHood", (0.56, 0.42, 0.24), location=(0.25, -0.05, 1.32), mat=m_steel, bevel=0.025),
        add_box("MaskPedestal", (0.42, 0.36, 0.10), location=(1.15, -0.06, 1.09), mat=m_dark, bevel=0.015),
        add_uv_sphere("DispMaskFace", 0.12, u_seg=16, v_seg=12, location=(1.15, -0.06, 1.26), mat=m_gm),
        add_cylinder("DispFilterL", 0.048, 0.048, 0.07, segments=14, location=(1.05, -0.14, 1.20), rotation=(math.pi / 2, 0.4, 0.4), mat=m_gm_acc),
        add_cylinder("DispFilterR", 0.048, 0.048, 0.07, segments=14, location=(1.25, -0.14, 1.20), rotation=(math.pi / 2, -0.4, -0.4), mat=m_gm_acc),
    ]
    for si in range(5):
        parts.append(add_capsule(f"Sausage_{si}", 0.024, 0.18, segs=12, rings=4, location=(0.06 + si * 0.095, -0.05, 1.22), rotation=(math.pi / 2, 0, 0), mat=m_sausage))
    join_objects(parts, "ShopCounter")
    export_glb("prop_counter.glb")
