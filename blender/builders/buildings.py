"""
Authentic Chinese Urban Architectural Building Builders for 《出门打舞萌》:
- bldg_res_a.glb (15 x 10.5 x 19m — Classic Chinese neighborhood residential block)
- bldg_res_b.glb (16 x 12 x 28m — Modern high-rise apartment tower)
- bldg_com_a.glb (18 x 12 x 20.5m — Commercial retail podium + office mid-rise)
- bldg_com_b.glb (16.5 x 14 x 36m — Glass curtain-wall business skyscraper)
Preserves exact bounding footprints so DestructibleBuilding colliders stay exact.
"""

import math
from .core import (
    clear_scene,
    make_mat,
    add_box,
    add_cylinder,
    apply_vertex_weathering,
    join_objects,
    export_glb,
)


def _add_ac_unit(prefix, loc, m_ac, m_fan, m_steel, side_dir=-1):
    """Detailed residential AC outdoor unit on L-brackets with fan grille, louvers & refrigerant pipe."""
    x, y, z = loc
    sy = side_dir
    return [
        add_box(f"{prefix}_Box", (0.78, 0.34, 0.54), location=(x, y, z), mat=m_ac, bevel=0.018),
        add_cylinder(
            f"{prefix}_FanRing", 0.21, 0.21, 0.04, segments=14,
            location=(x - 0.12, y + sy * 0.16, z), rotation=(math.pi / 2, 0, 0), mat=m_steel,
        ),
        add_cylinder(
            f"{prefix}_Fan", 0.18, 0.18, 0.045, segments=14,
            location=(x - 0.12, y + sy * 0.165, z), rotation=(math.pi / 2, 0, 0), mat=m_fan,
        ),
        # L-shaped steel mounting brackets underneath
        add_box(f"{prefix}_BrkL", (0.04, 0.38, 0.04), location=(x - 0.28, y - sy * 0.04, z - 0.29), mat=m_steel),
        add_box(f"{prefix}_BrkR", (0.04, 0.38, 0.04), location=(x + 0.28, y - sy * 0.04, z - 0.29), mat=m_steel),
        # Insulated copper conduit pipe entering wall
        add_box(f"{prefix}_Pipe", (0.06, 0.22, 0.06), location=(x + 0.36, y - sy * 0.12, z - 0.16), mat=m_fan),
    ]


def _add_recessed_window(prefix, loc, w, h, side_dir, m_frame, m_glass, m_sill, m_lintel, axis='y', add_cage=False, m_cage=None):
    """Architectural window with deep outer surround, recessed glass, mullion crossbar, sill & lintel."""
    x, y, z = loc
    parts = []
    if axis == 'y':
        d = side_dir
        # Outer frame surround (4 crisp members creating real depth recess!)
        ft = 0.085
        fd = 0.18
        parts.extend([
            add_box(f"{prefix}_Top", (w, fd, ft), location=(x, y + d * 0.06, z + h * 0.5 - ft * 0.5), mat=m_frame),
            add_box(f"{prefix}_Bot", (w, fd, ft), location=(x, y + d * 0.06, z - h * 0.5 + ft * 0.5), mat=m_frame),
            add_box(f"{prefix}_L", (ft, fd, h), location=(x - w * 0.5 + ft * 0.5, y + d * 0.06, z), mat=m_frame),
            add_box(f"{prefix}_R", (ft, fd, h), location=(x + w * 0.5 - ft * 0.5, y + d * 0.06, z), mat=m_frame),
            # Vertical & horizontal mullions
            add_box(f"{prefix}_MulV", (0.055, 0.10, h - ft * 2), location=(x, y + d * 0.05, z), mat=m_frame),
            add_box(f"{prefix}_MulH", (w - ft * 2, 0.10, 0.05), location=(x, y + d * 0.05, z + h * 0.18), mat=m_frame),
            # Recessed glass pane
            add_box(f"{prefix}_Glass", (w - ft * 1.4, 0.06, h - ft * 1.4), location=(x, y + d * 0.015, z), mat=m_glass),
            # Protruding concrete sill & drip lintel
            add_box(f"{prefix}_Sill", (w + 0.22, 0.26, 0.12), location=(x, y + d * 0.12, z - h * 0.5 - 0.05), mat=m_sill),
            add_box(f"{prefix}_Lintel", (w + 0.16, 0.18, 0.10), location=(x, y + d * 0.09, z + h * 0.5 + 0.05), mat=m_lintel),
        ])
        if add_cage and m_cage is not None:
            # Authentic Chinese residential stainless/iron anti-theft window cage (防盗窗)
            cd = 0.28
            parts.extend([
                add_box(f"{prefix}_CageT", (w + 0.08, cd, 0.03), location=(x, y + d * (cd * 0.5 + 0.06), z + h * 0.48), mat=m_cage),
                add_box(f"{prefix}_CageB", (w + 0.08, cd, 0.03), location=(x, y + d * (cd * 0.5 + 0.06), z - h * 0.48), mat=m_cage),
            ])
            for bi in range(5):
                bx = x - w * 0.42 + bi * (w * 0.84 / 4.0)
                parts.append(add_box(f"{prefix}_Bar_{bi}", (0.022, 0.022, h * 0.96), location=(bx, y + d * (cd + 0.04), z), mat=m_cage))
    else:
        d = side_dir
        ft = 0.08
        fd = 0.16
        parts.extend([
            add_box(f"{prefix}_Top", (fd, w, ft), location=(x + d * 0.06, y, z + h * 0.5 - ft * 0.5), mat=m_frame),
            add_box(f"{prefix}_Bot", (fd, w, ft), location=(x + d * 0.06, y, z - h * 0.5 + ft * 0.5), mat=m_frame),
            add_box(f"{prefix}_L", (fd, ft, h), location=(x + d * 0.06, y - w * 0.5 + ft * 0.5, z), mat=m_frame),
            add_box(f"{prefix}_R", (fd, ft, h), location=(x + d * 0.06, y + w * 0.5 - ft * 0.5, z), mat=m_frame),
            add_box(f"{prefix}_MulV", (0.09, 0.05, h - ft * 2), location=(x + d * 0.05, y, z), mat=m_frame),
            add_box(f"{prefix}_Glass", (0.06, w - ft * 1.4, h - ft * 1.4), location=(x + d * 0.015, y, z), mat=m_glass),
            add_box(f"{prefix}_Sill", (0.22, w + 0.18, 0.11), location=(x + d * 0.11, y, z - h * 0.5 - 0.05), mat=m_sill),
        ])
    return parts


def _add_cooling_tower(prefix, loc, m_shell, m_dark, m_metal):
    """Rooftop industrial cooling tower / HVAC chiller unit."""
    x, y, z = loc
    return [
        add_box(f"{prefix}_Base", (2.6, 2.2, 1.45), location=(x, y, z + 0.725), mat=m_shell, bevel=0.04),
        add_box(f"{prefix}_LouverF", (2.2, 0.06, 0.72), location=(x, y - 1.10, z + 0.65), mat=m_dark),
        add_box(f"{prefix}_LouverB", (2.2, 0.06, 0.72), location=(x, y + 1.10, z + 0.65), mat=m_dark),
        add_cylinder(f"{prefix}_Shroud", 0.78, 0.66, 0.42, segments=16, location=(x, y, z + 1.62), mat=m_metal),
        add_cylinder(f"{prefix}_Fan", 0.62, 0.62, 0.08, segments=14, location=(x, y, z + 1.56), mat=m_dark),
    ]


def generate_city_buildings():
    # -----------------------------------------------------------------------
    # 1. Classic 6-Story Chinese Residential Block (老小区多层住宅楼)
    # -----------------------------------------------------------------------
    clear_scene()
    m_wall = make_mat(
        "ResWallA", (0.68, 0.64, 0.58), roughness=0.84,
        tex_kind='tile_wall', tex_scale=0.65, bump_strength=0.22, rough_var=0.12, albedo_var=0.12,
    )
    m_band = make_mat(
        "ResBandA", (0.58, 0.54, 0.48), roughness=0.86,
        tex_kind='concrete', tex_scale=0.45, bump_strength=0.18, rough_var=0.10, albedo_var=0.10,
    )
    m_base = make_mat(
        "ResBaseA", (0.43, 0.42, 0.40), roughness=0.88,
        tex_kind='stone', tex_scale=0.5, bump_strength=0.24, rough_var=0.12, albedo_var=0.12,
    )
    m_roof = make_mat(
        "ResRoofA", (0.30, 0.31, 0.33), roughness=0.88,
        tex_kind='concrete', tex_scale=0.4, bump_strength=0.20, rough_var=0.10,
    )
    m_win = make_mat("ResWin", (0.12, 0.18, 0.24), roughness=0.10, metallic=0.28, coat=0.85)
    m_lit = make_mat("ResWinLit", (0.94, 0.80, 0.52), roughness=0.18, emission=(0.92, 0.76, 0.44), emission_strength=0.65)
    m_frame = make_mat("ResFrame", (0.20, 0.23, 0.26), roughness=0.46, metallic=0.48)
    m_cage = make_mat("ResCage", (0.56, 0.58, 0.60), roughness=0.34, metallic=0.78)
    m_ac = make_mat("ResAC", (0.78, 0.78, 0.75), roughness=0.56, tex_kind='metal_brushed', tex_scale=3.0, bump_strength=0.08, rough_var=0.08)
    m_fan = make_mat("ResACFan", (0.14, 0.15, 0.17), roughness=0.68)
    m_awn = make_mat("ResAwn", (0.58, 0.22, 0.18), roughness=0.68, tex_kind='fabric', tex_scale=2.0, bump_strength=0.14, rough_var=0.10)
    m_solar = make_mat("ResSolar", (0.10, 0.16, 0.26), roughness=0.18, metallic=0.55, coat=0.7)
    m_tank = make_mat("ResTank", (0.74, 0.76, 0.78), roughness=0.28, metallic=0.84)

    w, d, h = 15.0, 10.5, 19.0
    parts = [
        add_box("Mass", (w, d, h), location=(0, 0, h * 0.5), mat=m_wall, bevel=0.05),
        add_box("BasePlinth", (w + 0.28, d + 0.28, 3.45), location=(0, 0, 1.725), mat=m_base, bevel=0.03),
        add_box("FloorCornice", (w + 0.44, d + 0.44, 0.26), location=(0, 0, 3.55), mat=m_band, bevel=0.02),
        # Parapet walls with coping caps (女儿墙压顶) on all 4 sides
        add_box("RoofCornice", (w + 0.52, d + 0.52, 0.44), location=(0, 0, h + 0.16), mat=m_roof, bevel=0.03),
        add_box("ParapetN", (w, 0.28, 0.92), location=(0, d * 0.5 - 0.14, h + 0.82), mat=m_wall),
        add_box("ParapetS", (w, 0.28, 0.92), location=(0, -d * 0.5 + 0.14, h + 0.82), mat=m_wall),
        add_box("ParapetW", (0.28, d - 0.56, 0.92), location=(-w * 0.5 + 0.14, 0, h + 0.82), mat=m_wall),
        add_box("ParapetE", (0.28, d - 0.56, 0.92), location=(w * 0.5 - 0.14, 0, h + 0.82), mat=m_wall),
        add_box("CopingN", (w + 0.14, 0.40, 0.12), location=(0, d * 0.5 - 0.14, h + 1.32), mat=m_roof),
        add_box("CopingS", (w + 0.14, 0.40, 0.12), location=(0, -d * 0.5 + 0.14, h + 1.32), mat=m_roof),
        # Stairwell penthouse + steel access door + rooftop water tank + solar water heater
        add_box("StairPenthouse", (3.8, 3.2, 2.7), location=(0, 1.2, h + 1.55), mat=m_wall, bevel=0.04),
        add_box("PentRoof", (4.15, 3.55, 0.24), location=(0, 1.2, h + 2.95), mat=m_roof, bevel=0.02),
        add_box("PentDoor", (0.95, 0.08, 2.05), location=(0, -0.42, h + 1.35), mat=m_frame),
        add_cylinder("WaterTank", 0.95, 0.95, 1.65, segments=16, location=(4.2, 1.2, h + 1.45), mat=m_tank),
        add_box("TankStand", (1.6, 1.6, 0.65), location=(4.2, 1.2, h + 0.45), mat=m_frame),
        # Rooftop solar water heater with collector panel + insulated cylinder + struts
        add_box("SolarPanel", (2.4, 1.5, 0.09), location=(-4.2, 0.4, h + 0.95), rotation=(0.45, 0, 0), mat=m_solar),
        add_cylinder("SolarTank", 0.30, 0.30, 2.3, segments=14, location=(-4.2, 1.0, h + 1.48), rotation=(0, math.pi / 2, 0), mat=m_tank),
        add_box("SolarLegL", (0.08, 0.08, 1.2), location=(-5.1, 1.0, h + 0.85), mat=m_frame),
        add_box("SolarLegR", (0.08, 0.08, 1.2), location=(-3.3, 1.0, h + 0.85), mat=m_frame),
        # Ground-floor shopfront: awning, fascia, recessed glass, piers
        add_box("ShopAwning", (w - 0.8, 1.45, 0.16), location=(0, -d * 0.5 - 0.64, 3.30), rotation=(0.18, 0, 0), mat=m_awn, bevel=0.02),
        add_box("ShopFascia", (w - 0.8, 0.18, 0.55), location=(0, -d * 0.5 - 0.16, 3.05), mat=m_frame),
        add_box("ShopGlass", (w - 1.8, 0.10, 2.48), location=(0, -d * 0.5 - 0.08, 1.48), mat=m_lit),
    ]
    for px in [-6.2, -2.1, 2.1, 6.2]:
        parts.append(add_box(f"ShopCol_{px}", (0.38, 0.32, 3.25), location=(px, -d * 0.5 - 0.18, 1.62), mat=m_base))
    # Vertical rainwater downpipes along corners
    for dx in [-w * 0.5 + 0.25, w * 0.5 - 0.25]:
        parts.append(add_cylinder(f"Downpipe_{dx}", 0.065, 0.065, h - 0.4, segments=10, location=(dx, -d * 0.5 - 0.10, h * 0.5), mat=m_frame))

    # Front & Back 5 floors: recessed windows, balconies with half-wall + railing, security cages & AC units
    for f in range(5):
        wz = 5.0 + f * 2.95
        for side_sign in [-1, 1]:
            sy = side_sign * (d * 0.5)
            for c, wx in enumerate([-5.0, -1.65, 1.65, 5.0]):
                lit = ((f * 5 + c + (1 if side_sign > 0 else 0)) % 4 == 1)
                has_cage = (side_sign == -1 and c in (1, 2) and f in (0, 1, 3)) or (side_sign == 1 and f == 0)
                parts.extend(
                    _add_recessed_window(
                        f"W_{side_sign}_{f}_{c}", (wx, sy, wz), 2.12, 1.64, side_sign,
                        m_frame, m_lit if lit else m_win, m_band, m_band,
                        axis='y', add_cage=has_cage, m_cage=m_cage,
                    )
                )
                if side_sign == -1:
                    if c in (0, 3):
                        # Balcony slab + low masonry knee wall + steel railing
                        parts.append(add_box(f"BalcSlab_{f}_{c}", (2.72, 1.02, 0.18), location=(wx, sy - 0.48, wz - 0.92), mat=m_base))
                        parts.append(add_box(f"BalcKnee_{f}_{c}", (2.68, 0.12, 0.38), location=(wx, sy - 0.92, wz - 0.66), mat=m_band))
                        parts.append(add_box(f"RailTop_{f}_{c}", (2.70, 0.07, 0.06), location=(wx, sy - 0.92, wz - 0.02), mat=m_frame))
                        for sp in [-1.22, -0.61, 0.0, 0.61, 1.22]:
                            parts.append(add_box(f"Spindle_{f}_{c}_{sp}", (0.04, 0.04, 0.56), location=(wx + sp, sy - 0.92, wz - 0.30), mat=m_frame))
                    else:
                        parts.extend(_add_ac_unit(f"AC_{f}_{c}", (wx + 1.28, sy - 0.22, wz - 0.50), m_ac, m_fan, m_frame, side_dir=-1))
        # Side facade recessed windows
        for sx in [-w * 0.5, w * 0.5]:
            s_dir = -1 if sx < 0 else 1
            for wy in [-2.4, 2.4]:
                lit = ((f + (1 if wy > 0 else 0)) % 3 == 0)
                parts.extend(
                    _add_recessed_window(
                        f"SW_{sx}_{f}_{wy}", (sx, wy, wz), 1.72, 1.48, s_dir,
                        m_frame, m_lit if lit else m_win, m_band, m_band, axis='x',
                    )
                )

    bldg = join_objects(parts, "BldgResA")
    apply_vertex_weathering(bldg, ground_darken=0.22, ground_height=3.6, crevice_darken=0.12, top_lift=0.03, z_min=0.0)
    export_glb("bldg_res_a.glb")

    # -----------------------------------------------------------------------
    # 2. Modern High-Rise Apartment Tower (现代高层住宅楼)
    # -----------------------------------------------------------------------
    clear_scene()
    m_wall = make_mat(
        "ResWallB", (0.68, 0.69, 0.71), roughness=0.78,
        tex_kind='concrete', tex_scale=0.45, bump_strength=0.16, rough_var=0.10, albedo_var=0.09,
    )
    m_accent = make_mat(
        "ResAccB", (0.30, 0.33, 0.37), roughness=0.68,
        tex_kind='concrete', tex_scale=0.5, bump_strength=0.14, rough_var=0.10,
    )
    m_warm = make_mat(
        "ResWarmB", (0.56, 0.49, 0.42), roughness=0.76,
        tex_kind='stone', tex_scale=0.5, bump_strength=0.16, rough_var=0.10, albedo_var=0.08,
    )
    m_frame = make_mat("ResFrameB", (0.18, 0.20, 0.24), roughness=0.42, metallic=0.65)
    m_win = make_mat("ResWinB", (0.12, 0.20, 0.28), roughness=0.08, metallic=0.35, coat=0.88)
    m_balc_glass = make_mat("ResBalcGlassB", (0.16, 0.26, 0.34), roughness=0.06, metallic=0.25, coat=0.90, alpha=0.68)
    m_lit = make_mat("ResLitB", (0.94, 0.84, 0.62), roughness=0.18, emission=(0.90, 0.78, 0.52), emission_strength=0.58)
    m_louver = make_mat("ResLouverB", (0.24, 0.26, 0.30), roughness=0.52, metallic=0.55)

    w, d, h = 16.0, 12.0, 28.0
    parts = [
        add_box("Mass", (w, d, h), location=(0, 0, h * 0.5), mat=m_wall, bevel=0.06),
        add_box("BaseStone", (w + 0.24, d + 0.24, 3.6), location=(0, 0, 1.8), mat=m_warm, bevel=0.03),
        add_box("CoreVert", (4.0, d + 0.48, h + 2.2), location=(0, 0, h * 0.5 + 1.1), mat=m_accent, bevel=0.05),
        # Rooftop parapet + coping + elevator machine room + safety rail
        add_box("RoofCap", (w + 0.44, d + 0.44, 0.65), location=(0, 0, h + 0.32), mat=m_accent, bevel=0.03),
        add_box("ElevRoom", (5.2, 4.4, 3.0), location=(0, 0.6, h + 1.8), mat=m_accent, bevel=0.05),
        add_box("ElevRoof", (5.6, 4.8, 0.24), location=(0, 0.6, h + 3.35), mat=m_frame),
        # Entrance rain canopy with steel columns + recessed lobby glass
        add_box("EntryCanopy", (5.6, 2.3, 0.24), location=(0, -d * 0.5 - 1.05, 3.75), mat=m_frame, bevel=0.025),
        add_cylinder("CanopyColL", 0.14, 0.14, 3.65, segments=12, location=(-2.4, -d * 0.5 - 1.9, 1.825), mat=m_frame),
        add_cylinder("CanopyColR", 0.14, 0.14, 3.65, segments=12, location=(2.4, -d * 0.5 - 1.9, 1.825), mat=m_frame),
        add_box("LobbyFrame", (4.4, 0.20, 3.35), location=(0, -d * 0.5 - 0.14, 1.72), mat=m_frame),
        add_box("LobbyGlass", (4.0, 0.12, 3.15), location=(0, -d * 0.5 - 0.18, 1.72), mat=m_lit),
    ]
    parts.extend(_add_cooling_tower("ResB_HVAC", (-4.8, 0.5, h + 0.65), m_wall, m_louver, m_frame))

    for f in range(8):
        wz = 4.6 + f * 2.95
        for side_y, s_dir in [(-d * 0.5, -1), (d * 0.5, 1)]:
            for wx in [-5.2, 5.2]:
                lit = ((f + (1 if wx > 0 else 0)) % 3 == 0)
                parts.extend(
                    _add_recessed_window(
                        f"GW_{f}_{wx}_{s_dir}", (wx, side_y, wz), 3.8, 1.88, s_dir,
                        m_frame, m_lit if lit else m_win, m_warm, m_accent, axis='y',
                    )
                )
                # Cantilevered balcony slab + translucent glass balustrade + top handrail
                parts.append(add_box(f"Slab_{f}_{wx}_{s_dir}", (4.2, 0.84, 0.18), location=(wx, side_y + s_dir * 0.40, wz - 0.98), mat=m_warm))
                parts.append(add_box(f"BalcGlass_{f}_{wx}_{s_dir}", (4.0, 0.05, 0.72), location=(wx, side_y + s_dir * 0.78, wz - 0.54), mat=m_balc_glass))
                parts.append(add_box(f"BalcRail_{f}_{wx}_{s_dir}", (4.1, 0.08, 0.06), location=(wx, side_y + s_dir * 0.78, wz - 0.16), mat=m_frame))
            # Recessed AC equipment louver bay on central core
            parts.append(add_box(f"ACLouver_{f}_{s_dir}", (1.6, 0.14, 1.10), location=(0, side_y + s_dir * 0.24, wz), mat=m_louver))
        # Side windows with mullions
        for sx, s_dir in [(-w * 0.5, -1), (w * 0.5, 1)]:
            parts.extend(
                _add_recessed_window(
                    f"SideW_{f}_{s_dir}", (sx, 0, wz), 3.4, 1.72, s_dir,
                    m_frame, m_win, m_warm, m_accent, axis='x',
                )
            )

    bldg = join_objects(parts, "BldgResB")
    apply_vertex_weathering(bldg, ground_darken=0.20, ground_height=4.0, crevice_darken=0.11, top_lift=0.03, z_min=0.0)
    export_glb("bldg_res_b.glb")

    # -----------------------------------------------------------------------
    # 3. Commercial Retail Podium + Office Mid-Rise (临街商铺+写字楼)
    # -----------------------------------------------------------------------
    clear_scene()
    m_stone = make_mat(
        "ComStone", (0.64, 0.62, 0.58), roughness=0.72,
        tex_kind='stone', tex_scale=0.45, bump_strength=0.18, rough_var=0.12, albedo_var=0.10,
    )
    m_podium = make_mat(
        "ComPodium", (0.28, 0.30, 0.33), roughness=0.62,
        tex_kind='stone', tex_scale=0.5, bump_strength=0.16, rough_var=0.10,
    )
    m_glass = make_mat("ComGlass", (0.12, 0.24, 0.34), roughness=0.08, metallic=0.42, coat=0.90)
    m_lit = make_mat("ComLit", (0.94, 0.85, 0.64), roughness=0.16, emission=(0.90, 0.78, 0.52), emission_strength=0.68)
    m_frame = make_mat("ComFrame", (0.16, 0.18, 0.22), roughness=0.38, metallic=0.74)
    m_sign1 = make_mat("ComSign1", (0.16, 0.44, 0.52), roughness=0.32, emission=(0.14, 0.42, 0.50), emission_strength=0.55)
    m_sign2 = make_mat("ComSign2", (0.68, 0.34, 0.18), roughness=0.32, emission=(0.66, 0.32, 0.16), emission_strength=0.55)

    w, d, h = 18.0, 12.0, 20.5
    parts = [
        add_box("Podium", (w, d, 4.6), location=(0, 0, 2.3), mat=m_podium, bevel=0.04),
        add_box("StoreGlass", (w - 1.6, 0.12, 3.35), location=(0, -d * 0.5 - 0.02, 1.85), mat=m_lit),
        # Ground-floor colonnade piers + cantilevered glass/steel entrance canopy
        add_box("StoreCanopy", (w - 0.6, 1.65, 0.16), location=(0, -d * 0.5 - 0.80, 3.55), mat=m_frame, bevel=0.02),
        add_box("SignLeft", (7.2, 0.26, 0.90), location=(-4.4, -d * 0.5 - 0.16, 4.18), mat=m_sign1, bevel=0.03),
        add_box("SignRight", (7.2, 0.26, 0.90), location=(4.4, -d * 0.5 - 0.16, 4.18), mat=m_sign2, bevel=0.03),
        add_box("UpperTower", (w - 1.2, d - 1.0, h - 4.6), location=(0, 0.3, 4.6 + (h - 4.6) * 0.5), mat=m_stone, bevel=0.05),
        # Parapet + coping cap
        add_box("RoofParapet", (w - 0.8, d - 0.6, 0.65), location=(0, 0.3, h + 0.32), mat=m_frame, bevel=0.03),
        add_box("RoofPent", (4.6, 3.4, 2.1), location=(-3.6, 0.8, h + 1.05), mat=m_stone, bevel=0.04),
        add_box("RoofPentCap", (4.9, 3.7, 0.20), location=(-3.6, 0.8, h + 2.15), mat=m_frame),
    ]
    # Twin rooftop industrial cooling towers
    parts.extend(_add_cooling_tower("ComHVAC1", (2.4, 0.8, h + 0.1), m_podium, m_frame, m_stone))
    parts.extend(_add_cooling_tower("ComHVAC2", (5.4, 0.8, h + 0.1), m_podium, m_frame, m_stone))

    # Ground-floor retail pilasters
    for px in [-7.6, -3.8, 0.0, 3.8, 7.6]:
        parts.append(add_box(f"RetailCol_{px}", (0.42, 0.42, 3.60), location=(px, -d * 0.5 - 0.22, 1.80), mat=m_stone, bevel=0.02))
        parts.append(add_box(f"CanopyRod_{px}", (0.04, 1.20, 0.04), location=(px, -d * 0.5 - 0.65, 4.05), rotation=(0.45, 0, 0), mat=m_frame))

    # Recessed ribbon windows with vertical aluminum curtain-wall mullions & sill bands
    for f in range(4):
        wz = 6.8 + f * 3.3
        parts.extend([
            add_box(f"RibbonF_{f}", (w - 1.8, 0.16, 1.96), location=(0, -d * 0.5 + 0.45, wz), mat=m_glass),
            add_box(f"RibbonB_{f}", (w - 1.8, 0.16, 1.96), location=(0, d * 0.5 + 0.05, wz), mat=m_glass),
            add_box(f"RibbonL_{f}", (0.16, d - 2.0, 1.96), location=(-w * 0.5 + 0.55, 0.3, wz), mat=m_glass),
            add_box(f"RibbonR_{f}", (0.16, d - 2.0, 1.96), location=(w * 0.5 - 0.55, 0.3, wz), mat=m_glass),
            # Horizontal spandrel ledge
            add_box(f"Spandrel_{f}", (w - 0.9, d - 0.7, 0.22), location=(0, 0.3, wz - 1.05), mat=m_frame),
        ])
    # Vertical curtain-wall mullions & stone pilasters
    for px in [-6.0, -4.0, -2.0, 0.0, 2.0, 4.0, 6.0]:
        is_pil = abs(px) in (2.0, 6.0)
        parts.append(
            add_box(
                f"MullF_{px}", (0.34 if is_pil else 0.10, 0.28 if is_pil else 0.18, h - 5.0),
                location=(px, -d * 0.5 + 0.40, 12.6), mat=m_stone if is_pil else m_frame,
            )
        )
        parts.append(
            add_box(
                f"MullB_{px}", (0.34 if is_pil else 0.10, 0.28 if is_pil else 0.18, h - 5.0),
                location=(px, d * 0.5 + 0.10, 12.6), mat=m_stone if is_pil else m_frame,
            )
        )

    bldg = join_objects(parts, "BldgComA")
    apply_vertex_weathering(bldg, ground_darken=0.20, ground_height=3.8, crevice_darken=0.12, top_lift=0.03, z_min=0.0)
    export_glb("bldg_com_a.glb")

    # -----------------------------------------------------------------------
    # 4. Glass Curtain-Wall Business Skyscraper (玻璃幕墙商务大厦)
    # -----------------------------------------------------------------------
    clear_scene()
    m_steel = make_mat(
        "OffSteel", (0.17, 0.20, 0.24), roughness=0.34, metallic=0.80,
        tex_kind='metal_brushed', tex_scale=1.5, bump_strength=0.08, rough_var=0.08,
    )
    m_alu = make_mat("OffAlu", (0.42, 0.45, 0.49), roughness=0.30, metallic=0.84)
    m_glass = make_mat("OffCurtain", (0.14, 0.28, 0.40), roughness=0.06, metallic=0.48, coat=0.95)
    m_spandrel = make_mat("OffSpandrel", (0.09, 0.15, 0.22), roughness=0.18, metallic=0.45)
    m_lit = make_mat("OffLit", (0.86, 0.90, 0.94), roughness=0.14, emission=(0.66, 0.78, 0.88), emission_strength=0.55)
    m_beacon = make_mat("OffBeacon", (0.94, 0.18, 0.14), roughness=0.12, emission=(0.96, 0.16, 0.12), emission_strength=2.2)

    w, d, h = 16.5, 14.0, 36.0
    parts = [
        add_box("GlassCore", (w, d, h), location=(0, 0, h * 0.5), mat=m_glass, bevel=0.06),
        # Stepped architectural crown + louvered mechanical screen + spire
        add_box("Crown", (w - 2.0, d - 1.8, 3.4), location=(0, 0, h + 1.7), mat=m_steel, bevel=0.05),
        add_box("CrownLouver", (w - 2.4, d - 2.2, 1.8), location=(0, 0, h + 1.9), mat=m_alu),
        add_box("CrownGlow", (w - 1.8, d - 1.6, 0.26), location=(0, 0, h + 3.15), mat=m_lit),
        add_cylinder("Spire", 0.18, 0.04, 6.0, segments=10, location=(0, 0, h + 6.3), mat=m_steel),
        add_box("SpireBeacon", (0.18, 0.18, 0.22), location=(0, 0, h + 9.35), mat=m_beacon),
        # Ground-floor double-height lobby + cantilevered canopy + steel columns
        add_box("Canopy", (8.4, 3.0, 0.30), location=(0, -d * 0.5 - 1.42, 4.35), mat=m_steel, bevel=0.03),
        add_box("CanopyGlass", (7.8, 2.4, 0.08), location=(0, -d * 0.5 - 1.42, 4.50), mat=m_glass),
        add_cylinder("CanopyColL", 0.18, 0.18, 4.25, segments=12, location=(-3.6, -d * 0.5 - 2.45, 2.125), mat=m_alu),
        add_cylinder("CanopyColR", 0.18, 0.18, 4.25, segments=12, location=(3.6, -d * 0.5 - 2.45, 2.125), mat=m_alu),
        add_box("LobbyGlass", (7.2, 0.18, 4.05), location=(0, -d * 0.5 - 0.05, 2.05), mat=m_lit),
        add_box("LobbyDoorFrame", (2.6, 0.24, 2.8), location=(0, -d * 0.5 - 0.12, 1.4), mat=m_steel),
        # Mid-tower mechanical refuge floor band (避难层百叶带)
        add_box("RefugeFloor", (w + 0.18, d + 0.18, 1.45), location=(0, 0, 20.0), mat=m_steel),
    ]
    # Horizontal floor spandrel bands & transoms
    for fz in range(4, int(h), 4):
        parts.append(add_box(f"Band_{fz}", (w + 0.24, d + 0.24, 0.38), location=(0, 0, fz), mat=m_spandrel))
        parts.append(add_box(f"Transom_{fz}", (w + 0.32, d + 0.32, 0.12), location=(0, 0, fz + 0.22), mat=m_alu))
    # Finer vertical curtain-wall mullions (竖梃)
    for rx in [-7.2, -4.8, -2.4, 0.0, 2.4, 4.8, 7.2]:
        is_main = abs(rx) in (2.4, 7.2)
        parts.append(add_box(f"MullionX_{rx}", (0.24 if is_main else 0.12, d + 0.34, h), location=(rx, 0, h * 0.5), mat=m_steel if is_main else m_alu))
    for ry in [-5.4, -2.7, 0.0, 2.7, 5.4]:
        is_main = abs(ry) == 5.4
        parts.append(add_box(f"MullionY_{ry}", (w + 0.34, 0.24 if is_main else 0.12, h), location=(0, ry, h * 0.5), mat=m_steel if is_main else m_alu))

    bldg = join_objects(parts, "BldgComB")
    apply_vertex_weathering(bldg, ground_darken=0.18, ground_height=4.5, crevice_darken=0.10, top_lift=0.03, z_min=0.0)
    export_glb("bldg_com_b.glb")
