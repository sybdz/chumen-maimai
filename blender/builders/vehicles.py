"""
Realistic Industrial-Detail PBR Vehicle Builders for 《出门打舞萌》:
- car_sedan.glb, car_taxi.glb, car_suv.glb, car_bus.glb, car_van.glb
Exact footprints, orientation (Front = Blender -Y -> Three.js +Z), and
CarPaint material naming (for TrafficSystem.ts dynamic recoloring) preserved.
"""

import math
from .core import (
    clear_scene,
    make_mat,
    add_box,
    add_cylinder,
    add_torus,
    add_profile_extrude_x,
    apply_vertex_weathering,
    join_objects,
    export_glb,
)


def build_alloy_wheel(prefix, radius, width, loc, m_tire, m_rim, m_dark, m_rotor, m_caliper=None, spokes=5):
    """Multi-spoke alloy wheel with sidewall bevel, rim lip, ventilated brake rotor, caliper & lug hub."""
    lx, ly, lz = loc
    side_sign = -1.0 if lx < 0 else 1.0
    face_x = lx + side_sign * (width * 0.44)
    parts = [
        # Tire tread & beveled rubber sidewall
        add_cylinder(
            f"{prefix}_Tire", radius, radius, width,
            segments=18, location=loc, rotation=(0, math.pi / 2, 0),
            mat=m_tire, bevel=radius * 0.085,
        ),
        # Outer machined alloy rim lip
        add_torus(
            f"{prefix}_Lip", radius * 0.64, radius * 0.048,
            seg_maj=18, seg_min=6, location=(face_x, ly, lz),
            rotation=(0, math.pi / 2, 0), mat=m_rim,
        ),
        # Inner recessed dark wheel barrel
        add_cylinder(
            f"{prefix}_Barrel", radius * 0.61, radius * 0.61, width * 0.88,
            segments=18, location=loc, rotation=(0, math.pi / 2, 0), mat=m_dark,
        ),
        # Brushed steel brake rotor disc behind spokes
        add_cylinder(
            f"{prefix}_Rotor", radius * 0.46, radius * 0.46, 0.032,
            segments=18, location=(face_x - side_sign * 0.065, ly, lz),
            rotation=(0, math.pi / 2, 0), mat=m_rotor,
        ),
        # Center hub cap + recessed lug ring
        add_cylinder(
            f"{prefix}_Hub", radius * 0.17, radius * 0.15, width * 0.96,
            segments=12, location=loc, rotation=(0, math.pi / 2, 0), mat=m_rim,
        ),
    ]
    # Twin-split or 5/6-spoke alloy design
    for k in range(spokes):
        ang = (k / float(spokes)) * math.pi * 2.0
        for sub_off in (-0.11, 0.11):
            a2 = ang + sub_off
            sy = ly + math.cos(a2) * (radius * 0.36)
            sz = lz + math.sin(a2) * (radius * 0.36)
            parts.append(
                add_box(
                    f"{prefix}_Spoke_{k}_{sub_off:.2f}",
                    (0.028, radius * 0.44, radius * 0.062),
                    location=(face_x - side_sign * 0.018, sy, sz),
                    rotation=(a2, 0, 0),
                    mat=m_rim,
                    bevel=0.0,
                )
            )
    if m_caliper is not None:
        parts.append(
            add_box(
                f"{prefix}_Cal",
                (0.055, radius * 0.18, radius * 0.28),
                location=(face_x - side_sign * 0.065, ly - radius * 0.30, lz + radius * 0.08),
                mat=m_caliper,
                bevel=0.0,
            )
        )
    return parts


def _build_wheel_well_and_arch(prefix, radius, width, loc, m_trim, m_well):
    """Recessed dark wheel-well cavity liner + matte engineering-plastic fender flare."""
    lx, ly, lz = loc
    side_sign = -1.0 if lx < 0 else 1.0
    return [
        # Recessed dark inner fender cavity behind wheel
        add_cylinder(
            f"{prefix}_Well", radius + 0.055, radius + 0.055, width * 1.12,
            segments=18, location=(lx - side_sign * 0.03, ly, lz + 0.01),
            rotation=(0, math.pi / 2, 0), mat=m_well,
        ),
        # Sculpted wheel arch lip flare
        add_torus(
            f"{prefix}_Arch", radius + 0.062, 0.038,
            seg_maj=14, seg_min=6,
            location=(lx + side_sign * (width * 0.40), ly, lz + 0.015),
            rotation=(0, math.pi / 2, 0),
            arc_start=-math.pi * 0.04, arc_end=math.pi * 1.04,
            mat=m_trim,
        ),
    ]


def generate_vehicles():
    # -----------------------------------------------------------------------
    # 1 & 2. Realistic Urban Sedan & Chinese City Taxi
    # -----------------------------------------------------------------------
    def make_sedan_or_taxi(filename, paint_col, is_taxi=False):
        clear_scene()
        # Keep 'CarPaint' in name so TrafficSystem.ts can dynamically recolor traffic sedans!
        m_paint = make_mat(
            "CarPaint", paint_col, roughness=0.20, metallic=0.42,
            coat=1.0, coat_roughness=0.04, specular=0.58,
        )
        m_paint2 = make_mat(
            "CarLower", (0.85, 0.86, 0.84) if is_taxi else paint_col,
            roughness=0.24, metallic=0.22, coat=0.88, coat_roughness=0.06,
        )
        m_glass = make_mat(
            "CarGlass", (0.06, 0.10, 0.14), roughness=0.04, metallic=0.18,
            coat=1.0, coat_roughness=0.02, alpha=0.84, ior=1.52,
        )
        m_interior = make_mat("CarInterior", (0.08, 0.085, 0.095), roughness=0.88)
        m_dark = make_mat(
            "CarTrim", (0.09, 0.095, 0.105), roughness=0.72,
            tex_kind='plastic_matte', tex_scale=6.0, bump_strength=0.12, rough_var=0.08,
        )
        m_well = make_mat("CarWell", (0.04, 0.042, 0.048), roughness=0.92)
        m_chrome = make_mat(
            "CarChrome", (0.80, 0.82, 0.85), roughness=0.16, metallic=0.94,
            tex_kind='metal_brushed', tex_scale=4.0, bump_strength=0.05, rough_var=0.05,
        )
        m_rotor = make_mat(
            "BrakeRotor", (0.58, 0.60, 0.62), roughness=0.34, metallic=0.88,
            tex_kind='metal_brushed', tex_scale=8.0, bump_strength=0.10, rough_var=0.08,
        )
        m_tire = make_mat(
            "CarTire", (0.065, 0.068, 0.074), roughness=0.86,
            tex_kind='plastic_matte', tex_scale=10.0, bump_strength=0.20, rough_var=0.08,
        )
        m_rim = make_mat("CarRim", (0.76, 0.78, 0.82), roughness=0.20, metallic=0.90)
        m_caliper = make_mat("CarCaliper", (0.64, 0.15, 0.14), roughness=0.36, metallic=0.45)
        m_head = make_mat("Headlight", (0.98, 0.95, 0.86), roughness=0.06, emission=(0.98, 0.94, 0.82), emission_strength=1.8, coat=1.0)
        m_drl = make_mat("HeadDRL", (0.90, 0.96, 1.0), roughness=0.06, emission=(0.88, 0.95, 1.0), emission_strength=2.2)
        m_tail = make_mat("Taillight", (0.78, 0.08, 0.07), roughness=0.10, emission=(0.86, 0.09, 0.07), emission_strength=1.4, coat=0.95)
        m_rev = make_mat("ReverseLight", (0.90, 0.92, 0.94), roughness=0.12, coat=0.9)
        m_amber = make_mat("TurnAmber", (0.86, 0.46, 0.08), roughness=0.16, emission=(0.88, 0.44, 0.06), emission_strength=0.9)
        m_plate = make_mat("Plate", (0.10, 0.30, 0.66), roughness=0.36, coat=0.35)
        m_taxi_sign = make_mat("TaxiSign", (0.94, 0.74, 0.16), roughness=0.18, emission=(0.94, 0.72, 0.14), emission_strength=1.6)

        parts = []
        # Sculpted lower chassis body with crisp bumper overhangs and beltline
        lower_pts = [
            (-2.22, 0.28),
            (-2.30, 0.48),
            (-2.24, 0.70),
            (-2.06, 0.80),
            (-1.14, 0.88),
            (1.36, 0.92),
            (2.16, 0.87),
            (2.26, 0.70),
            (2.28, 0.48),
            (2.16, 0.28),
        ]
        parts.append(add_profile_extrude_x("LowerBody", 1.82, lower_pts, m_paint, bevel=0.055, bevel_segs=2))

        # Sculpted hood power dome & shoulder character waistlines
        parts.append(add_box("HoodDome", (1.22, 0.90, 0.045), location=(0, -1.58, 0.825), rotation=(0.075, 0, 0), mat=m_paint, bevel=0.02, smooth=True))
        for sx in [-1, 1]:
            # Subtle upper shoulder crease line along doors
            parts.append(add_box(f"WaistLine_{sx}", (0.045, 3.60, 0.07), location=(sx * 0.915, 0.04, 0.82), mat=m_paint, bevel=0.015, smooth=True))
            # Lower door scuff recess & matte rocker skirt
            parts.append(add_box(f"SideSkirt_{sx}", (0.085, 2.02, 0.10), location=(sx * 0.91, 0.0, 0.30), mat=m_dark, bevel=0.02))
            # Door shut-lines (front door, B-pillar seam, rear door)
            for dy in [-0.72, 0.08, 0.94]:
                parts.append(add_box(f"DoorSeam_{sx}_{dy}", (0.014, 0.012, 0.50), location=(sx * 0.915, dy, 0.60), mat=m_well))
            # Sculpted door handles with recessed dark cup
            for hy in [-0.14, 0.68]:
                parts.append(add_box(f"HandleCup_{sx}_{hy}", (0.02, 0.15, 0.055), location=(sx * 0.912, hy, 0.78), mat=m_well))
                parts.append(add_box(f"Handle_{sx}_{hy}", (0.042, 0.15, 0.032), location=(sx * 0.932, hy, 0.78), mat=m_chrome, bevel=0.007))
            # Wing mirror: matte stem + body-colored housing + amber turn strip + dark glass
            parts.append(add_box(f"MirStem_{sx}", (0.11, 0.055, 0.042), location=(sx * 0.87, -0.78, 0.94), mat=m_dark, bevel=0.008))
            parts.append(add_box(f"Mirror_{sx}", (0.19, 0.12, 0.105), location=(sx * 0.98, -0.78, 0.97), mat=m_paint, bevel=0.026, smooth=True))
            parts.append(add_box(f"MirTurn_{sx}", (0.14, 0.02, 0.016), location=(sx * 0.98, -0.84, 0.97), mat=m_amber))
            parts.append(add_box(f"MirGlass_{sx}", (0.16, 0.015, 0.082), location=(sx * 0.98, -0.715, 0.97), mat=m_chrome))

        if is_taxi:
            parts.append(add_box("TaxiSkirt", (1.86, 4.26, 0.24), location=(0, 0, 0.43), mat=m_paint2, bevel=0.025))
            parts.append(add_box("TaxiStripe", (1.87, 4.22, 0.042), location=(0, 0, 0.565), mat=m_taxi_sign))

        # Aerodynamic upper greenhouse cabin + dark interior core behind semi-transparent glass
        cabin_pts = [
            (-1.06, 0.85),
            (-0.50, 1.43),
            (0.74, 1.43),
            (1.40, 0.87),
        ]
        parts.append(add_profile_extrude_x("CabinRoof", 1.56, cabin_pts, m_paint, bevel=0.05, bevel_segs=2))
        parts.append(add_box("InteriorCore", (1.36, 1.50, 0.40), location=(0, 0.10, 1.12), mat=m_interior))
        # Subtle front seat headrests visible inside cabin
        for sx in [-0.34, 0.34]:
            parts.append(add_box(f"Headrest_{sx}", (0.22, 0.10, 0.18), location=(sx, -0.05, 1.24), mat=m_interior, bevel=0.03))

        # Flush tinted windshields & side windows + A/B/C pillars + chrome beltline
        parts.append(add_box("WindshieldF", (1.44, 0.04, 0.72), location=(0, -0.80, 1.15), rotation=(-0.74, 0, 0), mat=m_glass, bevel=0.012))
        parts.append(add_box("WindshieldR", (1.42, 0.04, 0.70), location=(0, 1.07, 1.16), rotation=(0.82, 0, 0), mat=m_glass, bevel=0.012))
        parts.append(add_box("SideGlass", (1.60, 1.66, 0.42), location=(0, 0.12, 1.16), mat=m_glass, bevel=0.012))
        parts.append(add_box("BeltTrim", (1.64, 1.90, 0.028), location=(0, 0.12, 0.935), mat=m_chrome))
        # Crisp A/B/C pillars
        for sx in [-1, 1]:
            parts.append(add_box(f"APillar_{sx}", (0.06, 0.06, 0.72), location=(sx * 0.74, -0.78, 1.15), rotation=(-0.74, 0, 0), mat=m_paint, bevel=0.012))
            parts.append(add_box(f"CPillar_{sx}", (0.07, 0.16, 0.68), location=(sx * 0.74, 1.04, 1.16), rotation=(0.80, 0, 0), mat=m_paint, bevel=0.015))
        parts.append(add_box("BPillar", (1.63, 0.085, 0.45), location=(0, 0.08, 1.16), mat=m_dark))
        # Wipers with pivot arm & blade + shark-fin antenna
        for wx, ox in [(-0.34, -0.10), (0.24, 0.04)]:
            parts.append(add_box(f"WiperArm_{wx}", (0.44, 0.022, 0.018), location=(wx, -1.04, 0.90), rotation=(0, 0, 0.14), mat=m_dark))
            parts.append(add_cylinder(f"WiperBase_{wx}", 0.016, 0.016, 0.03, segments=8, location=(wx + ox, -1.07, 0.89), mat=m_dark))
        parts.append(add_box("SharkFin", (0.04, 0.21, 0.085), location=(0, 0.56, 1.47), rotation=(0.24, 0, 0), mat=m_paint, bevel=0.012))

        # Front bumper, lower splitter lip, layered slatted grille, fog light housings
        parts.append(add_box("FrontBumper", (1.86, 0.17, 0.22), location=(0, -2.24, 0.38), mat=m_dark, bevel=0.035))
        parts.append(add_box("FrontSplitter", (1.82, 0.12, 0.04), location=(0, -2.30, 0.27), mat=m_dark, bevel=0.01))
        parts.append(add_box("LowerIntake", (1.02, 0.06, 0.11), location=(0, -2.31, 0.38), mat=m_well))
        parts.append(add_box("GrilleFrame", (0.94, 0.08, 0.23), location=(0, -2.26, 0.61), mat=m_chrome, bevel=0.018))
        parts.append(add_box("GrilleCore", (0.86, 0.09, 0.18), location=(0, -2.275, 0.61), mat=m_well, bevel=0.008))
        for gz in [0.555, 0.61, 0.665]:
            parts.append(add_box(f"GrilleSlat_{gz}", (0.84, 0.026, 0.014), location=(0, -2.318, gz), mat=m_chrome))
        parts.append(add_cylinder("FrontBadge", 0.045, 0.045, 0.022, segments=14, location=(0, -2.32, 0.62), rotation=(math.pi / 2, 0, 0), mat=m_chrome))

        # Rear bumper, diffuser fins, trunk lip spoiler, layered taillight cluster & dual exhausts
        parts.append(add_box("RearBumper", (1.86, 0.17, 0.22), location=(0, 2.24, 0.38), mat=m_dark, bevel=0.035))
        for fx in [-0.30, -0.10, 0.10, 0.30]:
            parts.append(add_box(f"DiffFin_{fx}", (0.024, 0.08, 0.09), location=(fx, 2.31, 0.31), mat=m_dark))
        parts.append(add_box("TrunkSpoiler", (1.54, 0.11, 0.04), location=(0, 2.15, 0.885), mat=m_dark, bevel=0.01))
        parts.append(add_box("TailLightBar", (1.66, 0.055, 0.048), location=(0, 2.26, 0.71), mat=m_tail, bevel=0.01))

        for sx in [-1, 1]:
            # Headlight housing + projector lens + DRL + fog lamp recess
            parts.append(add_box(f"HeadHouse_{sx}", (0.40, 0.12, 0.17), location=(sx * 0.68, -2.22, 0.66), mat=m_well, bevel=0.025))
            parts.append(add_box(f"HeadLens_{sx}", (0.33, 0.09, 0.11), location=(sx * 0.68, -2.255, 0.67), mat=m_head, bevel=0.018))
            parts.append(add_box(f"HeadDRL_{sx}", (0.36, 0.05, 0.024), location=(sx * 0.68, -2.295, 0.60), mat=m_drl))
            parts.append(add_box(f"FogHouse_{sx}", (0.20, 0.06, 0.09), location=(sx * 0.70, -2.30, 0.40), mat=m_well, bevel=0.01))
            parts.append(add_cylinder(f"FogLens_{sx}", 0.032, 0.032, 0.03, segments=12, location=(sx * 0.70, -2.32, 0.40), rotation=(math.pi / 2, 0, 0), mat=m_head))
            # Taillights: housing + red brake + amber turn + white reverse
            parts.append(add_box(f"TailHouse_{sx}", (0.44, 0.09, 0.17), location=(sx * 0.66, 2.23, 0.69), mat=m_well, bevel=0.018))
            parts.append(add_box(f"TailL_{sx}", (0.40, 0.08, 0.11), location=(sx * 0.66, 2.25, 0.72), mat=m_tail, bevel=0.015))
            parts.append(add_box(f"TurnR_{sx}", (0.14, 0.085, 0.042), location=(sx * 0.79, 2.25, 0.64), mat=m_amber))
            parts.append(add_box(f"RevR_{sx}", (0.14, 0.085, 0.042), location=(sx * 0.54, 2.25, 0.64), mat=m_rev))
            # Dual exhaust tips with dark inner bore
            parts.append(add_cylinder(f"Exhaust_{sx}", 0.046, 0.046, 0.14, segments=12, location=(sx * 0.56, 2.28, 0.30), rotation=(math.pi / 2, 0, 0), mat=m_chrome))
            parts.append(add_cylinder(f"ExhaustBore_{sx}", 0.035, 0.035, 0.04, segments=12, location=(sx * 0.56, 2.34, 0.30), rotation=(math.pi / 2, 0, 0), mat=m_well))

        # License plates with dark surround frames
        parts.append(add_box("PlateFrameF", (0.48, 0.025, 0.16), location=(0, -2.325, 0.40), mat=m_dark, bevel=0.005))
        parts.append(add_box("PlateF", (0.44, 0.03, 0.13), location=(0, -2.332, 0.40), mat=m_plate, bevel=0.004))
        parts.append(add_box("PlateFrameR", (0.48, 0.025, 0.16), location=(0, 2.325, 0.54), mat=m_dark, bevel=0.005))
        parts.append(add_box("PlateR", (0.44, 0.03, 0.13), location=(0, 2.332, 0.54), mat=m_plate, bevel=0.004))

        if is_taxi:
            parts.append(add_box("TaxiRoofBase", (0.58, 0.24, 0.055), location=(0, 0.05, 1.46), mat=m_dark, bevel=0.012))
            parts.append(add_box("TaxiRoofLight", (0.52, 0.17, 0.17), location=(0, 0.05, 1.56), mat=m_taxi_sign, bevel=0.03, smooth=True))

        # 4 Alloy wheels + recessed wheel wells & fender flares
        wheel_coords = [(-0.88, -1.36, 0.34), (0.88, -1.36, 0.34), (-0.88, 1.36, 0.34), (0.88, 1.36, 0.34)]
        for i, wc in enumerate(wheel_coords):
            parts.extend(build_alloy_wheel(f"W{i}", 0.34, 0.24, wc, m_tire, m_rim, m_dark, m_rotor, m_caliper, spokes=5))
            parts.extend(_build_wheel_well_and_arch(f"Arch{i}", 0.34, 0.24, wc, m_dark, m_well))

        body = join_objects(parts, "VehicleBody")
        apply_vertex_weathering(body, ground_darken=0.14, ground_height=0.55, crevice_darken=0.10, top_lift=0.03, z_min=0.0)
        export_glb(filename)

    make_sedan_or_taxi("car_sedan.glb", (0.60, 0.63, 0.67), is_taxi=False)
    make_sedan_or_taxi("car_taxi.glb", (0.14, 0.44, 0.40), is_taxi=True)

    # -----------------------------------------------------------------------
    # 3. Urban EV SUV (深蓝灰城市新能源 SUV)
    # -----------------------------------------------------------------------
    clear_scene()
    m_paint = make_mat("SUVPaint", (0.15, 0.21, 0.30), roughness=0.20, metallic=0.42, coat=1.0, coat_roughness=0.04)
    m_glass = make_mat("SUVGlass", (0.06, 0.10, 0.14), roughness=0.04, metallic=0.18, coat=1.0, coat_roughness=0.02, alpha=0.84)
    m_interior = make_mat("SUVInterior", (0.08, 0.085, 0.095), roughness=0.88)
    m_dark = make_mat("SUVTrim", (0.09, 0.095, 0.105), roughness=0.72, tex_kind='plastic_matte', tex_scale=6.0, bump_strength=0.12, rough_var=0.08)
    m_well = make_mat("SUVWell", (0.04, 0.042, 0.048), roughness=0.92)
    m_chrome = make_mat("SUVChrome", (0.78, 0.80, 0.84), roughness=0.18, metallic=0.92)
    m_rotor = make_mat("SUVRotor", (0.58, 0.60, 0.62), roughness=0.34, metallic=0.88)
    m_caliper = make_mat("SUVCaliper", (0.62, 0.16, 0.14), roughness=0.36, metallic=0.45)
    m_tire = make_mat("SUVTire", (0.065, 0.068, 0.074), roughness=0.86, tex_kind='plastic_matte', tex_scale=10.0, bump_strength=0.20, rough_var=0.08)
    m_rim = make_mat("SUVRim", (0.76, 0.78, 0.82), roughness=0.20, metallic=0.90)
    m_head = make_mat("SUVHead", (0.98, 0.95, 0.88), roughness=0.06, emission=(0.98, 0.94, 0.86), emission_strength=1.8, coat=1.0)
    m_tail = make_mat("SUVTail", (0.78, 0.08, 0.07), roughness=0.10, emission=(0.86, 0.09, 0.07), emission_strength=1.4, coat=0.95)
    m_plate = make_mat("SUVPlate", (0.14, 0.56, 0.34), roughness=0.36, coat=0.35)

    parts = []
    suv_lower = [(-2.30, 0.36), (-2.36, 0.70), (-2.18, 1.02), (-1.14, 1.09), (2.22, 1.09), (2.30, 0.70), (2.24, 0.36)]
    parts.append(add_profile_extrude_x("SUVLower", 1.98, suv_lower, m_paint, bevel=0.06, bevel_segs=2))
    suv_cab = [(-1.10, 1.02), (-0.58, 1.72), (1.76, 1.72), (2.12, 1.04)]
    parts.append(add_profile_extrude_x("SUVCab", 1.80, suv_cab, m_paint, bevel=0.05, bevel_segs=2))
    parts.append(add_box("SUVInterior", (1.58, 2.20, 0.44), location=(0, 0.50, 1.36), mat=m_interior))
    parts.append(add_box("SUVWindF", (1.64, 0.045, 0.78), location=(0, -0.86, 1.38), rotation=(-0.62, 0, 0), mat=m_glass, bevel=0.012))
    parts.append(add_box("SUVWindR", (1.60, 0.045, 0.68), location=(0, 1.95, 1.40), rotation=(0.48, 0, 0), mat=m_glass, bevel=0.012))
    parts.append(add_box("SUVSideGlass", (1.84, 2.36, 0.48), location=(0, 0.52, 1.40), mat=m_glass, bevel=0.012))
    parts.append(add_box("SUVBelt", (1.88, 2.48, 0.032), location=(0, 0.52, 1.14), mat=m_chrome))
    parts.append(add_box("SUVPillarB", (1.86, 0.095, 0.52), location=(0, 0.18, 1.40), mat=m_dark))
    parts.append(add_box("SUVPillarC", (1.86, 0.12, 0.52), location=(0, 1.18, 1.40), mat=m_dark))
    parts.append(add_box("SUVSpoiler", (1.72, 0.22, 0.065), location=(0, 1.84, 1.72), mat=m_dark, bevel=0.018))
    parts.append(add_box("SUVTailBar", (1.82, 0.07, 0.065), location=(0, 2.28, 0.89), mat=m_tail, bevel=0.01))
    parts.append(add_box("SUVLightBarF", (1.74, 0.07, 0.05), location=(0, -2.33, 0.87), mat=m_head, bevel=0.01))
    # Wipers
    for wx in [-0.36, 0.28]:
        parts.append(add_box(f"SUVWiper_{wx}", (0.48, 0.024, 0.02), location=(wx, -1.08, 1.12), rotation=(0, 0, 0.12), mat=m_dark))

    for sx in [-1, 1]:
        parts.append(add_box(f"Rail_{sx}", (0.055, 2.08, 0.06), location=(sx * 0.74, 0.56, 1.78), mat=m_chrome, bevel=0.015))
        parts.append(add_box(f"SUVHeadHouse_{sx}", (0.42, 0.12, 0.17), location=(sx * 0.70, -2.29, 0.82), mat=m_well, bevel=0.025))
        parts.append(add_box(f"SUVHead_{sx}", (0.36, 0.10, 0.12), location=(sx * 0.70, -2.31, 0.82), mat=m_head, bevel=0.02))
        parts.append(add_box(f"SUVTail_{sx}", (0.44, 0.09, 0.16), location=(sx * 0.70, 2.28, 0.89), mat=m_tail, bevel=0.018))
        parts.append(add_box(f"SUVMirStem_{sx}", (0.12, 0.055, 0.045), location=(sx * 0.94, -0.84, 1.15), mat=m_dark))
        parts.append(add_box(f"SUVMirror_{sx}", (0.21, 0.13, 0.12), location=(sx * 1.06, -0.84, 1.18), mat=m_paint, bevel=0.026, smooth=True))
        parts.append(add_box(f"SUVStep_{sx}", (0.12, 2.12, 0.075), location=(sx * 1.00, 0.0, 0.36), mat=m_dark, bevel=0.018))
        for hy in [-0.12, 0.76]:
            parts.append(add_box(f"SUVHandle_{sx}_{hy}", (0.04, 0.16, 0.035), location=(sx * 1.00, hy, 0.96), mat=m_chrome, bevel=0.008))
        for dy in [-0.74, 0.16, 1.08]:
            parts.append(add_box(f"SUVSeam_{sx}_{dy}", (0.014, 0.012, 0.62), location=(sx * 0.995, dy, 0.72), mat=m_well))

    parts.append(add_box("SUVBumperF", (2.02, 0.19, 0.28), location=(0, -2.30, 0.46), mat=m_dark, bevel=0.038))
    parts.append(add_box("SUVSkidF", (1.18, 0.10, 0.12), location=(0, -2.36, 0.36), mat=m_chrome, bevel=0.02))
    parts.append(add_box("SUVBumperR", (2.02, 0.19, 0.28), location=(0, 2.28, 0.46), mat=m_dark, bevel=0.038))
    parts.append(add_box("SUVSkidR", (1.18, 0.10, 0.12), location=(0, 2.34, 0.36), mat=m_chrome, bevel=0.02))
    parts.append(add_box("SUVGrilleFrame", (1.10, 0.08, 0.28), location=(0, -2.33, 0.72), mat=m_chrome, bevel=0.018))
    parts.append(add_box("SUVGrilleCore", (1.02, 0.09, 0.22), location=(0, -2.345, 0.72), mat=m_well))
    for gz in [0.66, 0.72, 0.78]:
        parts.append(add_box(f"SUVSlat_{gz}", (1.00, 0.025, 0.016), location=(0, -2.385, gz), mat=m_chrome))
    parts.append(add_box("SUVPlateFrameF", (0.50, 0.025, 0.16), location=(0, -2.405, 0.48), mat=m_dark))
    parts.append(add_box("SUVPlateF", (0.46, 0.03, 0.13), location=(0, -2.412, 0.48), mat=m_plate))
    parts.append(add_box("SUVPlateFrameR", (0.50, 0.025, 0.16), location=(0, 2.385, 0.66), mat=m_dark))
    parts.append(add_box("SUVPlateR", (0.46, 0.03, 0.13), location=(0, 2.392, 0.66), mat=m_plate))

    for i, wc in enumerate([(-0.96, -1.44, 0.41), (0.96, -1.44, 0.41), (-0.96, 1.44, 0.41), (0.96, 1.44, 0.41)]):
        parts.extend(build_alloy_wheel(f"SUVW{i}", 0.41, 0.28, wc, m_tire, m_rim, m_dark, m_rotor, m_caliper, spokes=5))
        parts.extend(_build_wheel_well_and_arch(f"SUVArch{i}", 0.41, 0.28, wc, m_dark, m_well))

    body = join_objects(parts, "SUVBody")
    apply_vertex_weathering(body, ground_darken=0.14, ground_height=0.60, crevice_darken=0.10, top_lift=0.03, z_min=0.0)
    export_glb("car_suv.glb")

    # -----------------------------------------------------------------------
    # 4. City Electric Transit Bus (城市新能源公交车)
    # -----------------------------------------------------------------------
    clear_scene()
    m_bus_w = make_mat("BusWhite", (0.86, 0.87, 0.86), roughness=0.28, coat=0.72, coat_roughness=0.08)
    m_bus_accent = make_mat("BusBlue", (0.14, 0.34, 0.56), roughness=0.26, coat=0.72, coat_roughness=0.08)
    m_bus_teal = make_mat("BusTeal", (0.18, 0.48, 0.46), roughness=0.28, coat=0.65)
    m_glass = make_mat("BusGlass", (0.06, 0.10, 0.14), roughness=0.04, metallic=0.20, coat=1.0, alpha=0.84)
    m_interior = make_mat("BusInterior", (0.10, 0.11, 0.12), roughness=0.88)
    m_dark = make_mat("BusTrim", (0.09, 0.095, 0.105), roughness=0.70, tex_kind='plastic_matte', tex_scale=6.0, bump_strength=0.12, rough_var=0.08)
    m_well = make_mat("BusWell", (0.04, 0.042, 0.048), roughness=0.92)
    m_tire = make_mat("BusTire", (0.065, 0.068, 0.074), roughness=0.86, tex_kind='plastic_matte', tex_scale=10.0, bump_strength=0.20, rough_var=0.08)
    m_rim = make_mat("BusRim", (0.72, 0.74, 0.78), roughness=0.26, metallic=0.86)
    m_rotor = make_mat("BusRotor", (0.52, 0.54, 0.56), roughness=0.38, metallic=0.84)
    m_led = make_mat("BusLED", (0.96, 0.56, 0.08), roughness=0.16, emission=(0.96, 0.54, 0.06), emission_strength=1.9)
    m_head = make_mat("BusHead", (0.98, 0.95, 0.86), roughness=0.08, emission=(0.98, 0.93, 0.84), emission_strength=1.7)
    m_tail = make_mat("BusTail", (0.80, 0.09, 0.07), roughness=0.12, emission=(0.86, 0.09, 0.07), emission_strength=1.4)
    m_plate = make_mat("BusPlate", (0.14, 0.56, 0.34), roughness=0.36)

    parts = [
        add_box("BusShell", (2.46, 9.38, 2.66), location=(0, 0, 1.72), mat=m_bus_w, bevel=0.12, bevel_segs=2, smooth=True),
        add_box("BusInterior", (2.18, 8.60, 1.00), location=(0, 0.05, 2.04), mat=m_interior),
        add_box("BusStripe", (2.50, 9.32, 0.80), location=(0, 0, 0.82), mat=m_bus_accent, bevel=0.035),
        add_box("BusTealBand", (2.51, 9.30, 0.13), location=(0, 0, 1.25), mat=m_bus_teal),
        # Aerodynamic roof battery & HVAC pods with cooling louvers
        add_box("BusAC1", (1.76, 2.40, 0.35), location=(0, -1.4, 3.20), mat=m_bus_w, bevel=0.09, smooth=True),
        add_box("BusAC1Grille", (1.40, 1.80, 0.04), location=(0, -1.4, 3.38), mat=m_dark),
        add_box("BusAC2", (1.68, 2.10, 0.32), location=(0, 2.0, 3.18), mat=m_bus_w, bevel=0.09, smooth=True),
        add_box("BusAC2Grille", (1.32, 1.50, 0.04), location=(0, 2.0, 3.35), mat=m_dark),
        add_box("BusRoofTrim", (1.84, 5.80, 0.09), location=(0, 0.3, 3.07), mat=m_bus_accent, bevel=0.025),
        # Front panoramic windshield + amber route LED display + wipers
        add_box("BusWindF", (2.28, 0.07, 1.44), location=(0, -4.69, 1.98), mat=m_glass, bevel=0.018),
        add_box("BusWiperL", (0.76, 0.03, 0.025), location=(-0.55, -4.74, 1.32), rotation=(0, 0, 0.08), mat=m_dark),
        add_box("BusWiperR", (0.76, 0.03, 0.025), location=(0.55, -4.74, 1.32), rotation=(0, 0, -0.08), mat=m_dark),
        add_box("BusLEDBox", (1.66, 0.09, 0.32), location=(0, -4.68, 2.78), mat=m_dark, bevel=0.018),
        add_box("BusLEDSign", (1.50, 0.10, 0.22), location=(0, -4.70, 2.78), mat=m_led),
        add_box("BusWindR", (2.08, 0.07, 0.96), location=(0, 4.69, 2.24), mat=m_glass, bevel=0.018),
        # Continuous flush tinted side windows + dual-leaf passenger doors with rubber center seals
        add_box("BusSideWin", (2.51, 8.62, 1.06), location=(0, 0.05, 2.08), mat=m_glass),
        add_box("BusDoorFront", (0.07, 1.12, 2.18), location=(1.24, -3.55, 1.54), mat=m_glass, bevel=0.015),
        add_box("BusDoorFrontSeal", (0.09, 0.04, 2.18), location=(1.25, -3.55, 1.54), mat=m_dark),
        add_box("BusDoorMid", (0.07, 1.24, 2.18), location=(1.24, 0.15, 1.54), mat=m_glass, bevel=0.015),
        add_box("BusDoorMidSeal", (0.09, 0.04, 2.18), location=(1.25, 0.15, 1.54), mat=m_dark),
        # Front & rear heavy bumpers + plates
        add_box("BusBumpF", (2.50, 0.22, 0.36), location=(0, -4.72, 0.56), mat=m_dark, bevel=0.045),
        add_box("BusBumpR", (2.50, 0.22, 0.36), location=(0, 4.72, 0.56), mat=m_dark, bevel=0.045),
        add_box("BusPlateF", (0.48, 0.03, 0.14), location=(0, -4.83, 0.56), mat=m_plate),
        add_box("BusPlateR", (0.48, 0.03, 0.14), location=(0, 4.83, 0.62), mat=m_plate),
    ]
    for vz in [1.02, 1.16, 1.30, 1.44, 1.58]:
        parts.append(add_box(f"RearVent_{vz}", (1.52, 0.055, 0.045), location=(0, 4.71, vz), mat=m_dark))
    for py in [-3.4, -2.0, -0.6, 0.8, 2.2, 3.6]:
        parts.append(add_box(f"BusPillar_{py}", (2.54, 0.10, 1.10), location=(0, py, 2.08), mat=m_dark))
    for sx in [-1, 1]:
        parts.append(add_box(f"BusHeadHouse_{sx}", (0.44, 0.10, 0.20), location=(sx * 0.94, -4.71, 0.94), mat=m_well, bevel=0.02))
        parts.append(add_box(f"BusHead_{sx}", (0.38, 0.09, 0.15), location=(sx * 0.94, -4.73, 0.94), mat=m_head, bevel=0.015))
        parts.append(add_box(f"BusTail_{sx}", (0.24, 0.09, 0.46), location=(sx * 0.94, 4.72, 1.06), mat=m_tail, bevel=0.018))
        parts.append(add_box(f"BusMirArm_{sx}", (0.34, 0.055, 0.055), location=(sx * 1.36, -4.74, 2.35), mat=m_dark))
        parts.append(add_box(f"BusMirror_{sx}", (0.12, 0.14, 0.38), location=(sx * 1.52, -4.78, 2.18), mat=m_dark, bevel=0.02))
    for i, wc in enumerate([(-1.14, -2.85, 0.48), (1.14, -2.85, 0.48), (-1.14, 2.75, 0.48), (1.14, 2.75, 0.48)]):
        parts.extend(build_alloy_wheel(f"BusW{i}", 0.48, 0.34, wc, m_tire, m_rim, m_dark, m_rotor, spokes=6))
        parts.extend(_build_wheel_well_and_arch(f"BusArch{i}", 0.48, 0.34, wc, m_dark, m_well))

    body = join_objects(parts, "CityBus")
    apply_vertex_weathering(body, ground_darken=0.16, ground_height=0.80, crevice_darken=0.10, top_lift=0.03, z_min=0.0)
    export_glb("car_bus.glb")

    # -----------------------------------------------------------------------
    # 5. Delivery Box Van (快递/城配厢式货车)
    # -----------------------------------------------------------------------
    clear_scene()
    m_cab = make_mat("VanCab", (0.86, 0.86, 0.84), roughness=0.28, coat=0.65, coat_roughness=0.08)
    m_box = make_mat("VanBox", (0.85, 0.85, 0.83), roughness=0.46, tex_kind='metal_brushed', tex_scale=2.0, bump_strength=0.08, rough_var=0.08)
    m_alu = make_mat("VanAlu", (0.70, 0.72, 0.76), roughness=0.32, metallic=0.84, tex_kind='metal_brushed', tex_scale=4.0, bump_strength=0.08, rough_var=0.06)
    m_stripe = make_mat("VanStripe", (0.74, 0.32, 0.14), roughness=0.38)
    m_glass = make_mat("VanGlass", (0.07, 0.11, 0.16), roughness=0.05, metallic=0.22, coat=0.95, alpha=0.84)
    m_dark = make_mat("VanDark", (0.09, 0.095, 0.105), roughness=0.72, tex_kind='plastic_matte', tex_scale=6.0, bump_strength=0.14, rough_var=0.08)
    m_well = make_mat("VanWell", (0.04, 0.042, 0.048), roughness=0.92)
    m_tire = make_mat("VanTire", (0.065, 0.068, 0.074), roughness=0.86, tex_kind='plastic_matte', tex_scale=10.0, bump_strength=0.20, rough_var=0.08)
    m_rim = make_mat("VanRim", (0.72, 0.74, 0.78), roughness=0.26, metallic=0.86)
    m_rotor = make_mat("VanRotor", (0.54, 0.56, 0.58), roughness=0.36, metallic=0.84)
    m_head = make_mat("VanHead", (0.98, 0.94, 0.84), roughness=0.08, emission=(0.98, 0.93, 0.82), emission_strength=1.7)
    m_tail = make_mat("VanTail", (0.80, 0.09, 0.07), roughness=0.14, emission=(0.84, 0.09, 0.07), emission_strength=1.4)
    m_plate = make_mat("VanPlate", (0.10, 0.30, 0.66), roughness=0.36)

    parts = [
        add_box("VanCab", (1.92, 1.76, 1.66), location=(0, -1.78, 1.24), mat=m_cab, bevel=0.09, bevel_segs=2, smooth=True),
        add_box("VanWindDeflect", (1.76, 0.56, 0.36), location=(0, -1.25, 2.22), rotation=(0.35, 0, 0), mat=m_cab, bevel=0.045, smooth=True),
        add_box("VanWindF", (1.74, 0.07, 0.80), location=(0, -2.65, 1.54), rotation=(-0.18, 0, 0), mat=m_glass, bevel=0.012),
        add_box("VanWiperL", (0.56, 0.024, 0.02), location=(-0.38, -2.72, 1.18), rotation=(0, 0, 0.08), mat=m_dark),
        add_box("VanWiperR", (0.56, 0.024, 0.02), location=(0.38, -2.72, 1.18), rotation=(0, 0, -0.08), mat=m_dark),
        add_box("VanSideWin", (1.96, 1.06, 0.68), location=(0, -1.78, 1.54), mat=m_glass),
        add_box("VanGrilleFrame", (1.22, 0.08, 0.25), location=(0, -2.67, 0.98), mat=m_dark, bevel=0.018),
        # Corrugated cargo box with aluminum corner rails, rear door locking rods & underride bar
        add_box("CargoBox", (2.10, 3.64, 2.08), location=(0, 0.98, 1.62), mat=m_box, bevel=0.045),
        add_box("CargoStripe", (2.13, 3.54, 0.28), location=(0, 0.98, 1.52), mat=m_stripe),
        add_box("CargoRoofTrim", (2.15, 3.68, 0.08), location=(0, 0.98, 2.64), mat=m_alu),
        add_box("CargoBaseTrim", (2.15, 3.68, 0.08), location=(0, 0.98, 0.60), mat=m_alu),
        add_box("RearDoorSeam", (0.035, 0.05, 1.94), location=(0, 2.81, 1.62), mat=m_well),
        add_cylinder("LockRodL", 0.016, 0.016, 1.88, segments=8, location=(-0.22, 2.83, 1.62), mat=m_alu),
        add_cylinder("LockRodR", 0.016, 0.016, 1.88, segments=8, location=(0.22, 2.83, 1.62), mat=m_alu),
        add_box("ChassisRail", (1.72, 4.95, 0.24), location=(0, 0.0, 0.48), mat=m_dark),
        add_box("VanBumpF", (1.96, 0.20, 0.28), location=(0, -2.68, 0.52), mat=m_dark, bevel=0.03),
        add_box("VanBumpR", (2.06, 0.18, 0.20), location=(0, 2.82, 0.48), mat=m_dark, bevel=0.02),
        add_box("VanPlateF", (0.44, 0.03, 0.13), location=(0, -2.79, 0.52), mat=m_plate),
        add_box("VanPlateR", (0.44, 0.03, 0.13), location=(0, 2.91, 0.50), mat=m_plate),
    ]
    for gz in [0.92, 0.98, 1.04]:
        parts.append(add_box(f"VanSlat_{gz}", (1.14, 0.025, 0.016), location=(0, -2.715, gz), mat=m_alu))
    for ry in [-0.4, 0.3, 1.0, 1.7, 2.4]:
        parts.append(add_box(f"CargoRib_{ry}", (2.13, 0.042, 1.92), location=(0, ry, 1.62), mat=m_alu))
    for sx in [-1, 1]:
        parts.append(add_box(f"VanHeadHouse_{sx}", (0.36, 0.10, 0.18), location=(sx * 0.72, -2.66, 0.86), mat=m_well, bevel=0.018))
        parts.append(add_box(f"VanHead_{sx}", (0.32, 0.09, 0.14), location=(sx * 0.72, -2.68, 0.86), mat=m_head, bevel=0.015))
        parts.append(add_box(f"VanTail_{sx}", (0.30, 0.09, 0.16), location=(sx * 0.72, 2.82, 0.72), mat=m_tail, bevel=0.018))
        parts.append(add_box(f"VanMirArm_{sx}", (0.20, 0.038, 0.038), location=(sx * 1.04, -2.35, 1.56), mat=m_dark))
        parts.append(add_box(f"VanMir_{sx}", (0.14, 0.12, 0.28), location=(sx * 1.14, -2.35, 1.48), mat=m_dark, bevel=0.02))
        parts.append(add_box(f"VanHandle_{sx}", (0.04, 0.14, 0.038), location=(sx * 0.97, -1.42, 1.12), mat=m_dark, bevel=0.008))
        # Rear mudflaps behind rear wheels
        parts.append(add_box(f"Mudflap_{sx}", (0.30, 0.025, 0.28), location=(sx * 0.92, 1.98, 0.34), mat=m_dark))
    for i, wc in enumerate([(-0.92, -1.75, 0.40), (0.92, -1.75, 0.40), (-0.92, 1.55, 0.40), (0.92, 1.55, 0.40)]):
        parts.extend(build_alloy_wheel(f"VanW{i}", 0.40, 0.28, wc, m_tire, m_rim, m_dark, m_rotor, spokes=6))
        parts.extend(_build_wheel_well_and_arch(f"VanArch{i}", 0.40, 0.28, wc, m_dark, m_well))

    body = join_objects(parts, "DeliveryVan")
    apply_vertex_weathering(body, ground_darken=0.16, ground_height=0.65, crevice_darken=0.10, top_lift=0.03, z_min=0.0)
    export_glb("car_van.glb")
