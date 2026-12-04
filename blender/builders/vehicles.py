"""
Detailed Stylized-PBR Vehicle Builders for 《出门打舞萌》:
- car_sedan.glb, car_taxi.glb, car_suv.glb, car_bus.glb, car_van.glb
Exact footprints & orientation preserved (Front = Blender -Y -> Three.js +Z).
"""

import math
from .core import (
    clear_scene,
    make_mat,
    add_box,
    add_cylinder,
    add_torus,
    add_profile_extrude_x,
    join_objects,
    export_glb,
)


def build_alloy_wheel(prefix, radius, width, loc, m_tire, m_rim, m_dark, m_caliper=None):
    """5-spoke alloy wheel with rounded tire sidewall, rim lip, brake rotor & hub."""
    lx, ly, lz = loc
    side_sign = -1.0 if lx < 0 else 1.0
    face_x = lx + side_sign * (width * 0.44)
    parts = [
        # Rounded tire tread & sidewall
        add_cylinder(f"{prefix}_Tire", radius, radius, width, segments=24, location=loc, rotation=(0, math.pi / 2, 0), mat=m_tire, bevel=radius * 0.08),
        # Outer metallic rim lip
        add_torus(f"{prefix}_Lip", radius * 0.63, radius * 0.055, seg_maj=22, seg_min=8, location=(face_x, ly, lz), rotation=(0, math.pi / 2, 0), mat=m_rim),
        # Inner dark wheel barrel
        add_cylinder(f"{prefix}_Barrel", radius * 0.60, radius * 0.60, width * 0.90, segments=18, location=loc, rotation=(0, math.pi / 2, 0), mat=m_dark),
        # Center hub cap
        add_cylinder(f"{prefix}_Hub", radius * 0.19, radius * 0.17, width + 0.036, segments=12, location=loc, rotation=(0, math.pi / 2, 0), mat=m_rim),
    ]
    # 5 alloy spokes
    for k in range(5):
        ang = (k / 5.0) * math.pi * 2.0
        sy = ly + math.cos(ang) * (radius * 0.34)
        sz = lz + math.sin(ang) * (radius * 0.34)
        parts.append(
            add_box(
                f"{prefix}_Spoke_{k}",
                (0.035, radius * 0.46, radius * 0.11),
                location=(face_x - side_sign * 0.015, sy, sz),
                rotation=(ang, 0, 0),
                mat=m_rim,
                bevel=0.006,
            )
        )
    if m_caliper is not None:
        parts.append(
            add_box(
                f"{prefix}_Cal",
                (0.05, radius * 0.22, radius * 0.26),
                location=(face_x - side_sign * 0.05, ly - radius * 0.28, lz + radius * 0.08),
                mat=m_caliper,
                bevel=0.008,
            )
        )
    return parts


def _build_fender_arch(prefix, radius, loc, m_trim):
    """Half-torus wheel arch flare over each wheel."""
    lx, ly, lz = loc
    return add_torus(
        prefix,
        radius + 0.055,
        0.042,
        seg_maj=16,
        seg_min=8,
        location=(lx, ly, lz + 0.02),
        rotation=(0, math.pi / 2, 0),
        arc_start=-math.pi * 0.05,
        arc_end=math.pi * 1.05,
        mat=m_trim,
    )


def generate_vehicles():
    # 1 & 2. Detailed Sedan & Chinese Urban Taxi
    def make_sedan_or_taxi(filename, paint_col, is_taxi=False):
        clear_scene()
        m_paint = make_mat("CarPaint", paint_col, roughness=0.18, metallic=0.32, coat=0.88)
        m_paint2 = make_mat("CarLower", (0.95, 0.96, 0.97) if is_taxi else paint_col, roughness=0.22, metallic=0.20, coat=0.75)
        m_glass = make_mat("CarGlass", (0.10, 0.17, 0.24), roughness=0.06, metallic=0.35, coat=0.95)
        m_dark = make_mat("CarTrim", (0.10, 0.11, 0.13), roughness=0.62)
        m_chrome = make_mat("CarChrome", (0.86, 0.88, 0.91), roughness=0.16, metallic=0.92)
        m_tire = make_mat("CarTire", (0.07, 0.075, 0.085), roughness=0.84)
        m_rim = make_mat("CarRim", (0.82, 0.84, 0.88), roughness=0.18, metallic=0.90)
        m_caliper = make_mat("CarCaliper", (0.86, 0.18, 0.16), roughness=0.35, metallic=0.4)
        m_head = make_mat("Headlight", (1.0, 0.97, 0.88), roughness=0.08, emission=(1.0, 0.96, 0.85), emission_strength=2.2)
        m_drl = make_mat("HeadDRL", (0.92, 0.98, 1.0), roughness=0.08, emission=(0.90, 0.98, 1.0), emission_strength=2.6)
        m_tail = make_mat("Taillight", (0.96, 0.10, 0.08), roughness=0.12, emission=(0.96, 0.10, 0.08), emission_strength=1.8)
        m_amber = make_mat("TurnAmber", (0.98, 0.56, 0.06), roughness=0.18, emission=(0.98, 0.52, 0.04), emission_strength=1.1)
        m_plate = make_mat("Plate", (0.10, 0.36, 0.84), roughness=0.32)
        m_taxi_sign = make_mat("TaxiSign", (1.0, 0.82, 0.14), roughness=0.16, emission=(1.0, 0.80, 0.12), emission_strength=2.0)

        parts = []
        # Sculpted lower chassis body
        lower_pts = [
            (-2.24, 0.30),
            (-2.30, 0.54),
            (-2.14, 0.78),
            (-1.12, 0.88),
            (1.38, 0.91),
            (2.20, 0.85),
            (2.28, 0.52),
            (2.18, 0.30),
        ]
        parts.append(add_profile_extrude_x("LowerBody", 1.84, lower_pts, m_paint, bevel=0.065, bevel_segs=3))

        # Sculpted hood power dome & side character crease
        parts.append(add_box("HoodCrease", (1.28, 0.88, 0.05), location=(0, -1.56, 0.815), rotation=(0.07, 0, 0), mat=m_paint, bevel=0.022, smooth=True))
        if is_taxi:
            parts.append(add_box("TaxiSkirt", (1.88, 4.30, 0.25), location=(0, 0, 0.44), mat=m_paint2, bevel=0.03))
            parts.append(add_box("TaxiStripe", (1.89, 4.26, 0.045), location=(0, 0, 0.58), mat=m_taxi_sign))

        # Aerodynamic upper greenhouse cabin
        cabin_pts = [
            (-1.08, 0.84),
            (-0.52, 1.44),
            (0.76, 1.44),
            (1.42, 0.86),
        ]
        parts.append(add_profile_extrude_x("Cabin", 1.60, cabin_pts, m_paint, bevel=0.055, bevel_segs=3))

        # Tinted flush windshields + chrome window beltline trim + pillars
        parts.append(add_box("WindshieldF", (1.46, 0.06, 0.72), location=(0, -0.82, 1.15), rotation=(-0.74, 0, 0), mat=m_glass, bevel=0.015))
        parts.append(add_box("WindshieldR", (1.44, 0.06, 0.70), location=(0, 1.09, 1.16), rotation=(0.82, 0, 0), mat=m_glass, bevel=0.015))
        parts.append(add_box("SideGlass", (1.64, 1.66, 0.44), location=(0, 0.12, 1.16), mat=m_glass, bevel=0.015))
        parts.append(add_box("BeltTrim", (1.68, 1.88, 0.032), location=(0, 0.12, 0.93), mat=m_chrome))
        parts.append(add_box("BPillar", (1.66, 0.09, 0.48), location=(0, 0.06, 1.16), mat=m_dark))
        # Wipers & shark-fin antenna
        parts.append(add_box("WiperL", (0.46, 0.03, 0.025), location=(-0.32, -1.06, 0.90), rotation=(0, 0, 0.12), mat=m_dark))
        parts.append(add_box("WiperR", (0.46, 0.03, 0.025), location=(0.24, -1.06, 0.90), rotation=(0, 0, 0.12), mat=m_dark))
        parts.append(add_box("SharkFin", (0.045, 0.22, 0.09), location=(0, 0.56, 1.48), rotation=(0.25, 0, 0), mat=m_paint, bevel=0.015))

        # Front bumper, lower splitter, slatted chrome grille & badge
        parts.append(add_box("FrontBumper", (1.88, 0.18, 0.24), location=(0, -2.24, 0.39), mat=m_dark, bevel=0.04))
        parts.append(add_box("RearBumper", (1.88, 0.18, 0.24), location=(0, 2.24, 0.39), mat=m_dark, bevel=0.04))
        parts.append(add_box("GrilleFrame", (0.94, 0.09, 0.23), location=(0, -2.26, 0.61), mat=m_chrome, bevel=0.02))
        parts.append(add_box("GrilleCore", (0.86, 0.10, 0.18), location=(0, -2.27, 0.61), mat=m_dark, bevel=0.01))
        for gz in [0.56, 0.61, 0.66]:
            parts.append(add_box(f"GrilleSlat_{gz}", (0.84, 0.03, 0.016), location=(0, -2.315, gz), mat=m_chrome))
        parts.append(add_cylinder("FrontBadge", 0.048, 0.048, 0.025, segments=14, location=(0, -2.31, 0.62), rotation=(math.pi / 2, 0, 0), mat=m_chrome))

        # Rear trunk lip spoiler & full-width taillight bar + dual exhaust tips
        parts.append(add_box("TrunkSpoiler", (1.56, 0.12, 0.045), location=(0, 2.15, 0.87), mat=m_dark, bevel=0.012))
        parts.append(add_box("TailLightBar", (1.68, 0.06, 0.055), location=(0, 2.26, 0.70), mat=m_tail, bevel=0.01))

        for sx in [-1, 1]:
            # Headlight housing + DRL strip + amber corner
            parts.append(add_box(f"HeadHouse_{sx}", (0.40, 0.13, 0.18), location=(sx * 0.68, -2.22, 0.66), mat=m_dark, bevel=0.03))
            parts.append(add_box(f"HeadLens_{sx}", (0.34, 0.11, 0.12), location=(sx * 0.68, -2.25, 0.67), mat=m_head, bevel=0.02))
            parts.append(add_box(f"HeadDRL_{sx}", (0.36, 0.06, 0.028), location=(sx * 0.68, -2.29, 0.60), mat=m_drl))
            # Taillights & amber indicator
            parts.append(add_box(f"TailL_{sx}", (0.42, 0.10, 0.16), location=(sx * 0.66, 2.24, 0.69), mat=m_tail, bevel=0.02))
            parts.append(add_box(f"TurnR_{sx}", (0.12, 0.11, 0.05), location=(sx * 0.82, 2.24, 0.62), mat=m_amber))
            # Exhaust tips
            parts.append(add_cylinder(f"Exhaust_{sx}", 0.048, 0.048, 0.14, segments=12, location=(sx * 0.56, 2.28, 0.30), rotation=(math.pi / 2, 0, 0), mat=m_chrome))
            # Wing mirrors with stem
            parts.append(add_box(f"MirStem_{sx}", (0.12, 0.06, 0.045), location=(sx * 0.88, -0.78, 0.94), mat=m_dark))
            parts.append(add_box(f"Mirror_{sx}", (0.20, 0.13, 0.11), location=(sx * 0.99, -0.78, 0.97), mat=m_paint, bevel=0.028, smooth=True))
            # Chrome door handles & side skirt
            parts.append(add_box(f"HandleF_{sx}", (0.045, 0.16, 0.038), location=(sx * 0.93, -0.18, 0.78), mat=m_chrome, bevel=0.008))
            parts.append(add_box(f"HandleR_{sx}", (0.045, 0.16, 0.038), location=(sx * 0.93, 0.66, 0.78), mat=m_chrome, bevel=0.008))
            parts.append(add_box(f"SideSkirt_{sx}", (0.08, 2.05, 0.10), location=(sx * 0.92, 0.0, 0.31), mat=m_dark, bevel=0.02))

        # License plates
        parts.append(add_box("PlateF", (0.44, 0.03, 0.13), location=(0, -2.33, 0.40), mat=m_plate, bevel=0.006))
        parts.append(add_box("PlateR", (0.44, 0.03, 0.13), location=(0, 2.33, 0.54), mat=m_plate, bevel=0.006))

        if is_taxi:
            parts.append(add_box("TaxiRoofBase", (0.60, 0.24, 0.06), location=(0, 0.05, 1.47), mat=m_dark, bevel=0.015))
            parts.append(add_box("TaxiRoofLight", (0.54, 0.18, 0.18), location=(0, 0.05, 1.57), mat=m_taxi_sign, bevel=0.035, smooth=True))

        # 4 Alloy wheels + fender arch flares
        wheel_coords = [(-0.88, -1.36, 0.34), (0.88, -1.36, 0.34), (-0.88, 1.36, 0.34), (0.88, 1.36, 0.34)]
        for i, wc in enumerate(wheel_coords):
            parts.extend(build_alloy_wheel(f"W{i}", 0.34, 0.24, wc, m_tire, m_rim, m_dark, m_caliper))
            parts.append(_build_fender_arch(f"Arch{i}", 0.34, (wc[0] * 1.03, wc[1], wc[2]), m_dark))

        join_objects(parts, "VehicleBody")
        export_glb(filename)

    make_sedan_or_taxi("car_sedan.glb", (0.76, 0.80, 0.86), is_taxi=False)
    make_sedan_or_taxi("car_taxi.glb", (0.14, 0.64, 0.56), is_taxi=True)

    # 3. Urban EV SUV (深蓝灰城市新能源 SUV)
    clear_scene()
    m_paint = make_mat("SUVPaint", (0.16, 0.25, 0.38), roughness=0.20, metallic=0.35, coat=0.85)
    m_glass = make_mat("SUVGlass", (0.10, 0.16, 0.24), roughness=0.06, metallic=0.35, coat=0.95)
    m_dark = make_mat("SUVTrim", (0.10, 0.11, 0.13), roughness=0.66)
    m_chrome = make_mat("SUVChrome", (0.84, 0.86, 0.90), roughness=0.18, metallic=0.90)
    m_tire = make_mat("SUVTire", (0.07, 0.075, 0.085), roughness=0.84)
    m_rim = make_mat("SUVRim", (0.82, 0.84, 0.88), roughness=0.18, metallic=0.90)
    m_head = make_mat("SUVHead", (1.0, 0.97, 0.90), roughness=0.08, emission=(1.0, 0.96, 0.88), emission_strength=2.2)
    m_tail = make_mat("SUVTail", (0.96, 0.10, 0.08), roughness=0.12, emission=(0.96, 0.10, 0.08), emission_strength=1.8)
    m_plate = make_mat("SUVPlate", (0.12, 0.72, 0.40), roughness=0.32)

    parts = []
    suv_lower = [(-2.30, 0.38), (-2.36, 0.72), (-2.18, 1.02), (-1.14, 1.09), (2.22, 1.09), (2.30, 0.70), (2.24, 0.38)]
    parts.append(add_profile_extrude_x("SUVLower", 2.00, suv_lower, m_paint, bevel=0.065, bevel_segs=3))
    suv_cab = [(-1.12, 1.02), (-0.60, 1.73), (1.78, 1.73), (2.14, 1.04)]
    parts.append(add_profile_extrude_x("SUVCab", 1.82, suv_cab, m_paint, bevel=0.055, bevel_segs=3))
    parts.append(add_box("SUVWindF", (1.66, 0.06, 0.78), location=(0, -0.87, 1.38), rotation=(-0.62, 0, 0), mat=m_glass, bevel=0.015))
    parts.append(add_box("SUVWindR", (1.62, 0.06, 0.68), location=(0, 1.96, 1.40), rotation=(0.48, 0, 0), mat=m_glass, bevel=0.015))
    parts.append(add_box("SUVSideGlass", (1.86, 2.38, 0.50), location=(0, 0.52, 1.40), mat=m_glass, bevel=0.015))
    parts.append(add_box("SUVBelt", (1.90, 2.50, 0.035), location=(0, 0.52, 1.14), mat=m_chrome))
    parts.append(add_box("SUVPillarB", (1.88, 0.10, 0.54), location=(0, 0.18, 1.40), mat=m_dark))
    parts.append(add_box("SUVPillarC", (1.88, 0.12, 0.54), location=(0, 1.18, 1.40), mat=m_dark))
    parts.append(add_box("SUVSpoiler", (1.74, 0.22, 0.07), location=(0, 1.84, 1.72), mat=m_dark, bevel=0.02))
    parts.append(add_box("SUVTailBar", (1.84, 0.08, 0.07), location=(0, 2.28, 0.89), mat=m_tail, bevel=0.01))
    parts.append(add_box("SUVLightBarF", (1.76, 0.08, 0.055), location=(0, -2.33, 0.87), mat=m_head, bevel=0.01))

    for sx in [-1, 1]:
        parts.append(add_box(f"Rail_{sx}", (0.06, 2.08, 0.065), location=(sx * 0.74, 0.56, 1.78), mat=m_chrome, bevel=0.018))
        parts.append(add_box(f"SUVHead_{sx}", (0.40, 0.12, 0.16), location=(sx * 0.70, -2.30, 0.82), mat=m_head, bevel=0.03))
        parts.append(add_box(f"SUVTail_{sx}", (0.46, 0.10, 0.18), location=(sx * 0.70, 2.28, 0.89), mat=m_tail, bevel=0.02))
        parts.append(add_box(f"SUVMirror_{sx}", (0.22, 0.14, 0.13), location=(sx * 1.06, -0.84, 1.18), mat=m_paint, bevel=0.028, smooth=True))
        parts.append(add_box(f"SUVStep_{sx}", (0.12, 2.15, 0.08), location=(sx * 1.01, 0.0, 0.36), mat=m_dark, bevel=0.02))
    parts.append(add_box("SUVBumperF", (2.04, 0.20, 0.30), location=(0, -2.30, 0.46), mat=m_dark, bevel=0.04))
    parts.append(add_box("SUVSkidF", (1.18, 0.10, 0.12), location=(0, -2.36, 0.36), mat=m_chrome, bevel=0.02))
    parts.append(add_box("SUVBumperR", (2.04, 0.20, 0.30), location=(0, 2.28, 0.46), mat=m_dark, bevel=0.04))
    parts.append(add_box("SUVGrille", (1.08, 0.08, 0.28), location=(0, -2.34, 0.72), mat=m_dark, bevel=0.02))
    parts.append(add_box("SUVPlateF", (0.46, 0.03, 0.13), location=(0, -2.41, 0.48), mat=m_plate))
    parts.append(add_box("SUVPlateR", (0.46, 0.03, 0.13), location=(0, 2.39, 0.66), mat=m_plate))
    for i, wc in enumerate([(-0.96, -1.44, 0.41), (0.96, -1.44, 0.41), (-0.96, 1.44, 0.41), (0.96, 1.44, 0.41)]):
        parts.extend(build_alloy_wheel(f"SUVW{i}", 0.41, 0.28, wc, m_tire, m_rim, m_dark))
        parts.append(_build_fender_arch(f"SUVArch{i}", 0.41, (wc[0] * 1.02, wc[1], wc[2]), m_dark))
    join_objects(parts, "SUVBody")
    export_glb("car_suv.glb")

    # 4. City Electric Transit Bus (城市新能源公交车)
    clear_scene()
    m_bus_w = make_mat("BusWhite", (0.94, 0.95, 0.96), roughness=0.26, coat=0.65)
    m_bus_accent = make_mat("BusBlue", (0.12, 0.48, 0.80), roughness=0.24, coat=0.65)
    m_bus_teal = make_mat("BusTeal", (0.16, 0.72, 0.66), roughness=0.26, coat=0.60)
    m_glass = make_mat("BusGlass", (0.10, 0.16, 0.22), roughness=0.06, metallic=0.35, coat=0.95)
    m_dark = make_mat("BusTrim", (0.11, 0.12, 0.14), roughness=0.62)
    m_tire = make_mat("BusTire", (0.07, 0.075, 0.085), roughness=0.84)
    m_rim = make_mat("BusRim", (0.76, 0.78, 0.82), roughness=0.24, metallic=0.85)
    m_led = make_mat("BusLED", (1.0, 0.62, 0.08), roughness=0.16, emission=(1.0, 0.60, 0.06), emission_strength=2.2)
    m_head = make_mat("BusHead", (1.0, 0.97, 0.88), roughness=0.08, emission=(1.0, 0.95, 0.86), emission_strength=2.0)
    m_tail = make_mat("BusTail", (0.96, 0.10, 0.08), roughness=0.12, emission=(0.96, 0.10, 0.08), emission_strength=1.6)

    parts = [
        add_box("BusShell", (2.48, 9.40, 2.68), location=(0, 0, 1.72), mat=m_bus_w, bevel=0.14, bevel_segs=3, smooth=True),
        add_box("BusStripe", (2.52, 9.34, 0.82), location=(0, 0, 0.82), mat=m_bus_accent, bevel=0.04),
        add_box("BusTealBand", (2.53, 9.32, 0.14), location=(0, 0, 1.26), mat=m_bus_teal),
        # Aerodynamic roof battery & HVAC pods
        add_box("BusAC1", (1.76, 2.40, 0.36), location=(0, -1.4, 3.20), mat=m_bus_w, bevel=0.10, smooth=True),
        add_box("BusAC2", (1.68, 2.10, 0.32), location=(0, 2.0, 3.18), mat=m_bus_w, bevel=0.10, smooth=True),
        add_box("BusRoofTrim", (1.84, 5.80, 0.10), location=(0, 0.3, 3.08), mat=m_bus_accent, bevel=0.03),
        # Front panoramic windshield + amber route LED display
        add_box("BusWindF", (2.30, 0.08, 1.44), location=(0, -4.69, 1.98), mat=m_glass, bevel=0.02),
        add_box("BusLEDBox", (1.66, 0.10, 0.32), location=(0, -4.68, 2.78), mat=m_dark, bevel=0.02),
        add_box("BusLEDSign", (1.50, 0.11, 0.22), location=(0, -4.70, 2.78), mat=m_led),
        add_box("BusWindR", (2.10, 0.08, 0.96), location=(0, 4.69, 2.24), mat=m_glass, bevel=0.02),
        # Continuous flush tinted side windows + folding passenger door frames
        add_box("BusSideWin", (2.53, 8.64, 1.06), location=(0, 0.05, 2.08), mat=m_glass),
        add_box("BusDoorFront", (0.08, 1.12, 2.18), location=(1.25, -3.55, 1.54), mat=m_glass, bevel=0.015),
        add_box("BusDoorMid", (0.08, 1.24, 2.18), location=(1.25, 0.15, 1.54), mat=m_glass, bevel=0.015),
        # Front & rear heavy bumpers + rear engine louvers
        add_box("BusBumpF", (2.52, 0.22, 0.36), location=(0, -4.72, 0.56), mat=m_dark, bevel=0.05),
        add_box("BusBumpR", (2.52, 0.22, 0.36), location=(0, 4.72, 0.56), mat=m_dark, bevel=0.05),
    ]
    for vz in [1.02, 1.18, 1.34, 1.50]:
        parts.append(add_box(f"RearVent_{vz}", (1.50, 0.06, 0.05), location=(0, 4.72, vz), mat=m_dark))
    for py in [-3.4, -2.0, -0.6, 0.8, 2.2, 3.6]:
        parts.append(add_box(f"BusPillar_{py}", (2.56, 0.11, 1.10), location=(0, py, 2.08), mat=m_dark))
    for sx in [-1, 1]:
        parts.append(add_box(f"BusHead_{sx}", (0.40, 0.10, 0.18), location=(sx * 0.94, -4.72, 0.94), mat=m_head, bevel=0.02))
        parts.append(add_box(f"BusTail_{sx}", (0.24, 0.10, 0.46), location=(sx * 0.94, 4.72, 1.06), mat=m_tail, bevel=0.02))
        parts.append(add_box(f"BusMirArm_{sx}", (0.34, 0.06, 0.06), location=(sx * 1.36, -4.74, 2.35), mat=m_dark))
        parts.append(add_box(f"BusMirror_{sx}", (0.12, 0.14, 0.38), location=(sx * 1.52, -4.78, 2.18), mat=m_dark, bevel=0.02))
    for i, wc in enumerate([(-1.14, -2.85, 0.48), (1.14, -2.85, 0.48), (-1.14, 2.75, 0.48), (1.14, 2.75, 0.48)]):
        parts.extend(build_alloy_wheel(f"BusW{i}", 0.48, 0.34, wc, m_tire, m_rim, m_dark))
        parts.append(_build_fender_arch(f"BusArch{i}", 0.48, (wc[0] * 1.08, wc[1], wc[2]), m_dark))
    join_objects(parts, "CityBus")
    export_glb("car_bus.glb")

    # 5. Delivery Box Van (快递/城配厢式货车)
    clear_scene()
    m_cab = make_mat("VanCab", (0.95, 0.95, 0.93), roughness=0.26, coat=0.60)
    m_box = make_mat("VanBox", (0.96, 0.96, 0.95), roughness=0.40)
    m_alu = make_mat("VanAlu", (0.76, 0.78, 0.82), roughness=0.30, metallic=0.80)
    m_stripe = make_mat("VanStripe", (0.94, 0.42, 0.10), roughness=0.34)
    m_glass = make_mat("VanGlass", (0.12, 0.18, 0.26), roughness=0.08, metallic=0.30, coat=0.90)
    m_dark = make_mat("VanDark", (0.11, 0.12, 0.14), roughness=0.66)
    m_tire = make_mat("VanTire", (0.07, 0.075, 0.085), roughness=0.84)
    m_rim = make_mat("VanRim", (0.76, 0.78, 0.82), roughness=0.24, metallic=0.84)
    m_head = make_mat("VanHead", (1.0, 0.96, 0.86), roughness=0.1, emission=(1.0, 0.95, 0.84), emission_strength=1.9)
    m_tail = make_mat("VanTail", (0.96, 0.10, 0.08), roughness=0.14, emission=(0.96, 0.10, 0.08), emission_strength=1.6)

    parts = [
        add_box("VanCab", (1.94, 1.78, 1.66), location=(0, -1.78, 1.24), mat=m_cab, bevel=0.10, bevel_segs=3, smooth=True),
        add_box("VanWindDeflect", (1.76, 0.56, 0.36), location=(0, -1.25, 2.22), rotation=(0.35, 0, 0), mat=m_cab, bevel=0.05, smooth=True),
        add_box("VanWindF", (1.76, 0.08, 0.80), location=(0, -2.66, 1.54), rotation=(-0.18, 0, 0), mat=m_glass, bevel=0.015),
        add_box("VanSideWin", (1.98, 1.06, 0.68), location=(0, -1.78, 1.54), mat=m_glass),
        add_box("VanGrille", (1.20, 0.08, 0.24), location=(0, -2.68, 0.98), mat=m_dark, bevel=0.02),
        # Corrugated cargo box with aluminum edge rails
        add_box("CargoBox", (2.12, 3.65, 2.08), location=(0, 0.98, 1.62), mat=m_box, bevel=0.05),
        add_box("CargoStripe", (2.15, 3.55, 0.30), location=(0, 0.98, 1.52), mat=m_stripe),
        add_box("CargoRoofTrim", (2.16, 3.69, 0.08), location=(0, 0.98, 2.64), mat=m_alu),
        add_box("CargoBaseTrim", (2.16, 3.69, 0.08), location=(0, 0.98, 0.60), mat=m_alu),
        add_box("RearDoorSeam", (0.04, 0.06, 1.94), location=(0, 2.81, 1.62), mat=m_dark),
        add_box("ChassisRail", (1.72, 4.95, 0.24), location=(0, 0.0, 0.48), mat=m_dark),
        add_box("VanBumpF", (1.98, 0.20, 0.28), location=(0, -2.68, 0.52), mat=m_dark, bevel=0.03),
        add_box("VanBumpR", (2.06, 0.18, 0.22), location=(0, 2.82, 0.50), mat=m_dark, bevel=0.02),
    ]
    for ry in [-0.4, 0.3, 1.0, 1.7, 2.4]:
        parts.append(add_box(f"CargoRib_{ry}", (2.15, 0.045, 1.92), location=(0, ry, 1.62), mat=m_alu))
    for sx in [-1, 1]:
        parts.append(add_box(f"VanHead_{sx}", (0.34, 0.10, 0.16), location=(sx * 0.72, -2.67, 0.86), mat=m_head, bevel=0.02))
        parts.append(add_box(f"VanTail_{sx}", (0.30, 0.10, 0.18), location=(sx * 0.72, 2.82, 0.74), mat=m_tail, bevel=0.02))
        parts.append(add_box(f"VanMirArm_{sx}", (0.20, 0.04, 0.04), location=(sx * 1.04, -2.35, 1.56), mat=m_dark))
        parts.append(add_box(f"VanMir_{sx}", (0.14, 0.12, 0.28), location=(sx * 1.14, -2.35, 1.48), mat=m_dark, bevel=0.02))
    for i, wc in enumerate([(-0.92, -1.75, 0.40), (0.92, -1.75, 0.40), (-0.92, 1.55, 0.40), (0.92, 1.55, 0.40)]):
        parts.extend(build_alloy_wheel(f"VanW{i}", 0.40, 0.28, wc, m_tire, m_rim, m_dark))
    join_objects(parts, "DeliveryVan")
    export_glb("car_van.glb")
