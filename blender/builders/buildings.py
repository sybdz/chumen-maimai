"""
4-Sided Architectural Urban Building Builders for 《出门打舞萌》:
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
    join_objects,
    export_glb,
)


def _add_ac_unit(prefix, loc, m_ac, m_fan):
    x, y, z = loc
    return [
        add_box(f"{prefix}_Box", (0.76, 0.34, 0.54), location=(x, y, z), mat=m_ac, bevel=0.02),
        add_cylinder(f"{prefix}_Fan", 0.19, 0.19, 0.04, segments=14, location=(x - 0.12, y - 0.17, z), rotation=(math.pi / 2, 0, 0), mat=m_fan),
    ]


def generate_city_buildings():
    # 1. Classic 6-Story Chinese Residential Block (经典小区多层住宅楼 — 4面细节/阳台栏杆/空调外机/太阳能/底商雨棚)
    clear_scene()
    m_wall = make_mat("ResWallA", (0.86, 0.79, 0.69), roughness=0.84)
    m_band = make_mat("ResBandA", (0.76, 0.67, 0.56), roughness=0.82)
    m_base = make_mat("ResBaseA", (0.54, 0.52, 0.50), roughness=0.86)
    m_roof = make_mat("ResRoofA", (0.34, 0.36, 0.40), roughness=0.86)
    m_win = make_mat("ResWin", (0.16, 0.25, 0.34), roughness=0.14, metallic=0.32, coat=0.6)
    m_lit = make_mat("ResWinLit", (1.0, 0.88, 0.58), roughness=0.16, emission=(1.0, 0.84, 0.50), emission_strength=0.75)
    m_frame = make_mat("ResFrame", (0.20, 0.28, 0.32), roughness=0.48, metallic=0.4)
    m_ac = make_mat("ResAC", (0.88, 0.89, 0.88), roughness=0.52)
    m_fan = make_mat("ResACFan", (0.16, 0.18, 0.20), roughness=0.65)
    m_awn = make_mat("ResAwn", (0.78, 0.26, 0.20), roughness=0.62)
    m_solar = make_mat("ResSolar", (0.14, 0.22, 0.36), roughness=0.22, metallic=0.55)
    m_tank = make_mat("ResTank", (0.84, 0.86, 0.88), roughness=0.25, metallic=0.80)

    w, d, h = 15.0, 10.5, 19.0
    parts = [
        add_box("Mass", (w, d, h), location=(0, 0, h * 0.5), mat=m_wall, bevel=0.06),
        add_box("BasePlinth", (w + 0.32, d + 0.32, 3.45), location=(0, 0, 1.725), mat=m_base, bevel=0.04),
        add_box("FloorCornice", (w + 0.42, d + 0.42, 0.28), location=(0, 0, 3.55), mat=m_band),
        add_box("RoofCornice", (w + 0.56, d + 0.56, 0.55), location=(0, 0, h + 0.20), mat=m_roof, bevel=0.04),
        add_box("ParapetN", (w, 0.30, 0.90), location=(0, d * 0.5 - 0.15, h + 0.85), mat=m_wall),
        add_box("ParapetS", (w, 0.30, 0.90), location=(0, -d * 0.5 + 0.15, h + 0.85), mat=m_wall),
        add_box("StairPenthouse", (3.8, 3.2, 2.6), location=(0, 1.2, h + 1.5), mat=m_wall, bevel=0.05),
        add_box("PentRoof", (4.1, 3.5, 0.24), location=(0, 1.2, h + 2.85), mat=m_roof),
        # Rooftop solar water heater!
        add_box("SolarPanel", (2.4, 1.5, 0.10), location=(-4.2, 0.4, h + 0.95), rotation=(0.45, 0, 0), mat=m_solar),
        add_cylinder("SolarTank", 0.32, 0.32, 2.3, segments=14, location=(-4.2, 1.0, h + 1.48), rotation=(0, math.pi / 2, 0), mat=m_tank),
        # Ground-floor shopfront awning + illuminated glass bays + pilasters
        add_box("ShopAwning", (w - 1.0, 1.42, 0.24), location=(0, -d * 0.5 - 0.62, 3.35), rotation=(0.20, 0, 0), mat=m_awn, bevel=0.03),
        add_box("ShopGlass", (w - 2.0, 0.16, 2.55), location=(0, -d * 0.5 - 0.16, 1.58), mat=m_lit),
    ]
    for px in [-5.8, -1.9, 1.9, 5.8]:
        parts.append(add_box(f"ShopCol_{px}", (0.34, 0.28, 3.20), location=(px, -d * 0.5 - 0.18, 1.60), mat=m_base))

    # Front & Back 5 floors of windows, balconies with spindle railings & AC units
    for f in range(5):
        wz = 5.0 + f * 2.95
        for side_sign in [-1, 1]:
            sy = side_sign * (d * 0.5)
            for c, wx in enumerate([-5.0, -1.65, 1.65, 5.0]):
                lit = ((f * 5 + c + (1 if side_sign > 0 else 0)) % 4 == 1)
                parts.append(add_box(f"WF_{side_sign}_{f}_{c}", (2.15, 0.20, 1.68), location=(wx, sy + side_sign * 0.05, wz), mat=m_frame))
                parts.append(add_box(f"WG_{side_sign}_{f}_{c}", (1.88, 0.14, 1.42), location=(wx, sy + side_sign * 0.10, wz), mat=m_lit if lit else m_win))
                parts.append(add_box(f"Sill_{side_sign}_{f}_{c}", (2.28, 0.24, 0.12), location=(wx, sy + side_sign * 0.12, wz - 0.84), mat=m_band))
                if side_sign == -1:
                    if c in (0, 3):
                        parts.append(add_box(f"Balc_{f}_{c}", (2.68, 0.98, 0.18), location=(wx, sy - 0.46, wz - 0.92), mat=m_base, bevel=0.02))
                        parts.append(add_box(f"RailTop_{f}_{c}", (2.68, 0.08, 0.08), location=(wx, sy - 0.90, wz - 0.04), mat=m_frame))
                        for sp in [-1.15, -0.58, 0.0, 0.58, 1.15]:
                            parts.append(add_box(f"Spindle_{f}_{c}_{sp}", (0.05, 0.05, 0.84), location=(wx + sp, sy - 0.90, wz - 0.46), mat=m_frame))
                    else:
                        parts.extend(_add_ac_unit(f"AC_{f}_{c}", (wx + 1.25, sy - 0.20, wz - 0.52), m_ac, m_fan))
        # Side facade windows (left & right walls no longer blank!)
        for sx in [-w * 0.5, w * 0.5]:
            s_dir = -1 if sx < 0 else 1
            for wy in [-2.4, 2.4]:
                lit = ((f + (1 if wy > 0 else 0)) % 3 == 0)
                parts.append(add_box(f"SWF_{sx}_{f}_{wy}", (0.20, 1.75, 1.50), location=(sx + s_dir * 0.05, wy, wz), mat=m_frame))
                parts.append(add_box(f"SWG_{sx}_{f}_{wy}", (0.14, 1.50, 1.26), location=(sx + s_dir * 0.10, wy, wz), mat=m_lit if lit else m_win))
    join_objects(parts, "BldgResA")
    export_glb("bldg_res_a.glb")

    # 2. Modern High-Rise Apartment (现代高层住宅楼)
    clear_scene()
    m_wall = make_mat("ResWallB", (0.80, 0.82, 0.85), roughness=0.74)
    m_accent = make_mat("ResAccB", (0.40, 0.44, 0.50), roughness=0.64)
    m_warm = make_mat("ResWarmB", (0.68, 0.58, 0.48), roughness=0.72)
    m_win = make_mat("ResWinB", (0.16, 0.28, 0.38), roughness=0.12, metallic=0.38, coat=0.65)
    m_lit = make_mat("ResLitB", (1.0, 0.92, 0.72), roughness=0.16, emission=(0.96, 0.86, 0.62), emission_strength=0.65)
    w, d, h = 16.0, 12.0, 28.0
    parts = [
        add_box("Mass", (w, d, h), location=(0, 0, h * 0.5), mat=m_wall, bevel=0.08),
        add_box("CoreVert", (4.2, d + 0.52, h + 1.5), location=(0, 0, h * 0.5 + 0.75), mat=m_accent, bevel=0.05),
        add_box("RoofCap", (w + 0.46, d + 0.46, 0.72), location=(0, 0, h + 0.36), mat=m_accent, bevel=0.04),
        add_box("EntryCanopy", (5.4, 2.2, 0.28), location=(0, -d * 0.5 - 1.0, 3.8), mat=m_accent, bevel=0.03),
        add_box("LobbyGlass", (4.2, 0.16, 3.2), location=(0, -d * 0.5 - 0.18, 1.7), mat=m_lit),
    ]
    for f in range(8):
        wz = 3.2 + f * 3.1
        for side_y in [-d * 0.5 - 0.06, d * 0.5 + 0.06]:
            s_dir = -1 if side_y < 0 else 1
            for wx in [-5.2, 5.2]:
                lit = ((f + (1 if wx > 0 else 0)) % 3 == 0)
                parts.append(add_box(f"GW_{f}_{wx}_{side_y}", (3.9, 0.16, 1.90), location=(wx, side_y, wz), mat=m_lit if lit else m_win))
                parts.append(add_box(f"Slab_{f}_{wx}_{side_y}", (4.3, 0.80, 0.20), location=(wx, side_y + s_dir * 0.36, wz - 1.0), mat=m_warm))
                parts.append(add_box(f"BalcGlass_{f}_{wx}_{side_y}", (4.1, 0.06, 0.72), location=(wx, side_y + s_dir * 0.72, wz - 0.56), mat=m_win))
        for sx in [-w * 0.5 - 0.06, w * 0.5 + 0.06]:
            parts.append(add_box(f"SideWin_{f}_{sx}", (0.16, 3.4, 1.75), location=(sx, 0, wz), mat=m_win))
    join_objects(parts, "BldgResB")
    export_glb("bldg_res_b.glb")

    # 3. Commercial Retail + Office Mid-Rise (临街商铺+写字楼)
    clear_scene()
    m_stone = make_mat("ComStone", (0.74, 0.72, 0.68), roughness=0.68)
    m_glass = make_mat("ComGlass", (0.14, 0.34, 0.48), roughness=0.10, metallic=0.45, coat=0.78)
    m_lit = make_mat("ComLit", (0.98, 0.90, 0.68), roughness=0.16, emission=(0.95, 0.86, 0.58), emission_strength=0.78)
    m_frame = make_mat("ComFrame", (0.18, 0.20, 0.25), roughness=0.38, metallic=0.70)
    m_sign1 = make_mat("ComSign1", (0.14, 0.62, 0.70), roughness=0.28, emission=(0.14, 0.64, 0.74), emission_strength=0.85)
    m_sign2 = make_mat("ComSign2", (0.90, 0.42, 0.18), roughness=0.28, emission=(0.90, 0.40, 0.16), emission_strength=0.85)

    w, d, h = 18.0, 12.0, 20.5
    parts = [
        add_box("Podium", (w, d, 4.6), location=(0, 0, 2.3), mat=m_frame, bevel=0.05),
        add_box("StoreGlass", (w - 1.4, 0.18, 3.35), location=(0, -d * 0.5 - 0.05, 1.85), mat=m_lit),
        add_box("SignLeft", (7.4, 0.30, 0.98), location=(-4.4, -d * 0.5 - 0.18, 4.15), mat=m_sign1, bevel=0.04),
        add_box("SignRight", (7.4, 0.30, 0.98), location=(4.4, -d * 0.5 - 0.18, 4.15), mat=m_sign2, bevel=0.04),
        add_box("UpperTower", (w - 1.2, d - 1.0, h - 4.6), location=(0, 0.3, 4.6 + (h - 4.6) * 0.5), mat=m_stone, bevel=0.06),
        add_box("RoofParapet", (w - 0.8, d - 0.6, 0.65), location=(0, 0.3, h + 0.32), mat=m_frame, bevel=0.04),
        add_box("RoofHVAC", (4.6, 3.5, 1.65), location=(3.0, 0.8, h + 0.85), mat=m_frame, bevel=0.05),
        add_cylinder("HVACFan1", 0.72, 0.72, 0.25, segments=14, location=(2.0, 0.8, h + 1.75), mat=m_stone),
        add_cylinder("HVACFan2", 0.72, 0.72, 0.25, segments=14, location=(4.0, 0.8, h + 1.75), mat=m_stone),
    ]
    for f in range(4):
        wz = 6.8 + f * 3.3
        parts.append(add_box(f"RibbonF_{f}", (w - 1.8, 0.20, 1.98), location=(0, -d * 0.5 + 0.44, wz), mat=m_glass))
        parts.append(add_box(f"RibbonB_{f}", (w - 1.8, 0.20, 1.98), location=(0, d * 0.5 + 0.06, wz), mat=m_glass))
        parts.append(add_box(f"RibbonL_{f}", (0.20, d - 2.0, 1.98), location=(-w * 0.5 + 0.55, 0.3, wz), mat=m_glass))
        parts.append(add_box(f"RibbonR_{f}", (0.20, d - 2.0, 1.98), location=(w * 0.5 - 0.55, 0.3, wz), mat=m_glass))
    for px in [-6.0, -2.0, 2.0, 6.0]:
        parts.append(add_box(f"Pilaster_{px}", (0.36, 0.28, h - 5.0), location=(px, -d * 0.5 + 0.40, 12.6), mat=m_stone))
    join_objects(parts, "BldgComA")
    export_glb("bldg_com_a.glb")

    # 4. Glass Curtain-Wall Business Skyscraper (玻璃幕墙商务大厦)
    clear_scene()
    m_steel = make_mat("OffSteel", (0.16, 0.20, 0.26), roughness=0.30, metallic=0.78)
    m_glass = make_mat("OffCurtain", (0.18, 0.42, 0.60), roughness=0.08, metallic=0.52, coat=0.90)
    m_lit = make_mat("OffLit", (0.86, 0.95, 1.0), roughness=0.12, emission=(0.64, 0.86, 0.98), emission_strength=0.72)
    m_beacon = make_mat("OffBeacon", (1.0, 0.20, 0.16), roughness=0.1, emission=(1.0, 0.18, 0.14), emission_strength=2.5)
    w, d, h = 16.5, 14.0, 36.0
    parts = [
        add_box("GlassCore", (w, d, h), location=(0, 0, h * 0.5), mat=m_glass, bevel=0.08),
        add_box("Crown", (w - 2.4, d - 2.2, 3.2), location=(0, 0, h + 1.6), mat=m_steel, bevel=0.06),
        add_box("CrownGlow", (w - 2.2, d - 2.0, 0.35), location=(0, 0, h + 2.85), mat=m_lit),
        add_cylinder("Spire", 0.18, 0.04, 6.0, segments=10, location=(0, 0, h + 6.0), mat=m_steel),
        add_box("SpireBeacon", (0.18, 0.18, 0.22), location=(0, 0, h + 9.05), mat=m_beacon),
        add_box("Canopy", (8.0, 2.9, 0.36), location=(0, -d * 0.5 - 1.38, 4.2), mat=m_steel, bevel=0.04),
        add_cylinder("CanopyColL", 0.16, 0.16, 4.1, segments=12, location=(-3.4, -d * 0.5 - 2.4, 2.05), mat=m_steel),
        add_cylinder("CanopyColR", 0.16, 0.16, 4.1, segments=12, location=(3.4, -d * 0.5 - 2.4, 2.05), mat=m_steel),
        add_box("LobbyGlass", (6.8, 0.22, 3.85), location=(0, -d * 0.5 - 0.06, 1.95), mat=m_lit),
    ]
    for fz in range(4, int(h), 4):
        parts.append(add_box(f"Band_{fz}", (w + 0.26, d + 0.26, 0.34), location=(0, 0, fz), mat=m_steel))
    for rx in [-6.0, -2.0, 2.0, 6.0]:
        parts.append(add_box(f"MullionX_{rx}", (0.28, d + 0.32, h), location=(rx, 0, h * 0.5), mat=m_steel))
    for ry in [-4.5, 0.0, 4.5]:
        parts.append(add_box(f"MullionY_{ry}", (w + 0.32, 0.28, h), location=(0, ry, h * 0.5), mat=m_steel))
    join_objects(parts, "BldgComB")
    export_glb("bldg_com_b.glb")
