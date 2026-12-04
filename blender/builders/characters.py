"""
Realistic Stylized-PBR Character & Organic Larva Builders for 《出门打舞萌》:
- player.glb (Preserves exact articulated pivots: PlayerRoot, BodyPivot, HeadPivot,
  CapTailPivot, GasMaskPivot, Arm_L, Arm_R, Leg_L, Leg_R; adds natural fabric folds,
  casual urban daypack backpack, refined slippers/nightcap & matte rubber gas mask)
- npc_clerk.glb (Convenience store clerk with apron, waist ties, pockets, visor cap)
- worm_basic.glb, worm_fat.glb, worm_jumper.glb, worm_stink.glb (Organic asymmetric
  segmented larvae with inter-segment groove AO, oral mouth hooks & rear spiracular discs)
"""

import math
import random
import bmesh

from .core import (
    clear_scene,
    make_mat,
    create_mesh_obj,
    add_box,
    add_cylinder,
    add_uv_sphere,
    add_ico_sphere,
    add_capsule,
    add_lathe,
    add_elliptic_loft,
    add_tube,
    add_torus,
    add_empty,
    parent_keep_local,
    apply_vertex_weathering,
    join_objects,
    export_glb,
)


def _add_curved_hair_lock(name, pts, rads, mat, segs=10):
    return add_tube(name, pts, rads, segs=segs, mat=mat, smooth=True, cap_ends=True)


def generate_player():
    """
    Refined protagonist (preserves exact articulated pivots:
    PlayerRoot, BodyPivot, HeadPivot, CapTailPivot, GasMaskPivot, Arm_L, Arm_R, Leg_L, Leg_R).
    """
    clear_scene()

    # Desaturated, grounded natural PBR palette (no glossy plastic)
    m_skin = make_mat("Skin", (0.86, 0.72, 0.63), roughness=0.58, specular=0.38)
    m_blush = make_mat("SkinBlush", (0.82, 0.58, 0.52), roughness=0.64)
    m_lip = make_mat("Lip", (0.70, 0.44, 0.41), roughness=0.50)
    m_eye_w = make_mat("EyeWhite", (0.94, 0.94, 0.92), roughness=0.18, coat=0.55)
    m_iris = make_mat("EyeIris", (0.14, 0.20, 0.30), roughness=0.12, coat=0.80)
    m_pupil = make_mat("Pupil", (0.04, 0.05, 0.07), roughness=0.08, coat=0.88)
    m_glint = make_mat("EyeGlint", (0.98, 0.98, 0.98), roughness=0.06, emission=(0.95, 0.95, 0.95), emission_strength=0.65)
    m_hair = make_mat("Hair", (0.12, 0.11, 0.14), roughness=0.70, specular=0.45)
    m_hair_hi = make_mat("HairAccent", (0.17, 0.16, 0.20), roughness=0.64)

    # Natural matte cotton pajamas (dusty slate-blue + warm off-white stripes + navy piping)
    m_pj_main = make_mat(
        "PajamaBase", (0.42, 0.55, 0.68), roughness=0.88,
        tex_kind='fabric', tex_scale=6.0, bump_strength=0.16, rough_var=0.08, albedo_var=0.06,
    )
    m_pj_stripe = make_mat(
        "PajamaStripe", (0.86, 0.85, 0.82), roughness=0.86,
        tex_kind='fabric', tex_scale=6.0, bump_strength=0.14, rough_var=0.08,
    )
    m_pj_trim = make_mat("PajamaTrim", (0.18, 0.28, 0.42), roughness=0.82)
    m_pj_inner = make_mat("PajamaInner", (0.84, 0.83, 0.80), roughness=0.90)
    m_button = make_mat("ButtonPearl", (0.88, 0.85, 0.78), roughness=0.34, coat=0.35)
    m_fluff = make_mat(
        "CapFluff", (0.88, 0.86, 0.83), roughness=0.94,
        tex_kind='fabric', tex_scale=8.0, bump_strength=0.20, rough_var=0.08,
    )
    m_slipper = make_mat(
        "SlipperWarm", (0.64, 0.42, 0.28), roughness=0.84,
        tex_kind='fabric', tex_scale=6.0, bump_strength=0.16, rough_var=0.08,
    )
    m_slip_in = make_mat("SlipperFleece", (0.86, 0.82, 0.74), roughness=0.94)
    m_sole = make_mat("SlipperSole", (0.18, 0.17, 0.18), roughness=0.88, tex_kind='plastic_matte', tex_scale=8.0, bump_strength=0.14)
    m_sock = make_mat("SockCream", (0.84, 0.82, 0.78), roughness=0.90)

    # Casual urban canvas daypack backpack (charcoal-olive canvas + leather patch + matte buckles)
    m_bag_main = make_mat(
        "BagCanvas", (0.24, 0.27, 0.25), roughness=0.86,
        tex_kind='fabric', tex_scale=5.0, bump_strength=0.20, rough_var=0.10, albedo_var=0.08,
    )
    m_bag_acc = make_mat("BagLeather", (0.42, 0.29, 0.18), roughness=0.68, tex_kind='organic', tex_scale=4.0, bump_strength=0.12)
    m_bag_metal = make_mat("BagZipper", (0.64, 0.66, 0.68), roughness=0.32, metallic=0.84)

    # Tactical industrial gas mask (matte vulcanized rubber + brushed steel + tinted polycarbonate)
    m_gm_rubber = make_mat(
        "GasMaskRubber", (0.11, 0.12, 0.13), roughness=0.66,
        tex_kind='plastic_matte', tex_scale=8.0, bump_strength=0.14, rough_var=0.08,
    )
    m_gm_metal = make_mat("GasMaskMetal", (0.48, 0.51, 0.54), roughness=0.32, metallic=0.82)
    m_gm_lens = make_mat("GasMaskLens", (0.10, 0.28, 0.34), roughness=0.06, metallic=0.28, coat=0.95, alpha=0.86)
    m_gm_filter = make_mat("GasMaskFilter", (0.18, 0.24, 0.18), roughness=0.56, metallic=0.22)
    m_gm_accent = make_mat("GasMaskHazard", (0.76, 0.54, 0.14), roughness=0.44)

    root = add_empty("PlayerRoot", (0, 0, 0))
    body_pivot = add_empty("BodyPivot", (0, 0, 0.86))
    parent_keep_local(body_pivot, root)

    # --- Torso: Draped pajama shirt with realistic hem/waist fabric folds & stripes ---
    torso_parts = []
    shirt_rings = [
        (0.00, 0.248, 0.150),
        (0.05, 0.240, 0.144),
        (0.14, 0.224, 0.136),
        (0.26, 0.218, 0.132),
        (0.38, 0.232, 0.138),
        (0.49, 0.238, 0.130),
        (0.55, 0.194, 0.104),
        (0.585, 0.096, 0.084),
    ]

    def shirt_ripple(idx, z, ang):
        # Asymmetric natural cloth drape folds around hem and waist
        if z < 0.18:
            fade = (0.18 - z) / 0.18
            return 1.0 + fade * (0.048 * math.sin(ang * 5.0 + 0.5) + 0.022 * math.cos(ang * 8.0 - 0.3))
        return 1.0 + 0.016 * math.sin(ang * 3.0 + z * 9.0) + 0.008 * math.cos(ang * 6.0 - z * 5.0)

    bm_shirt = bmesh.new()
    t_segs = 32
    t_rings = []
    for idx, (rz, rx, ry) in enumerate(shirt_rings):
        rv = []
        for j in range(t_segs):
            ang = (j / t_segs) * math.pi * 2.0
            mult = shirt_ripple(idx, rz, ang)
            rv.append(bm_shirt.verts.new((math.cos(ang) * rx * mult, math.sin(ang) * ry * mult, rz)))
        t_rings.append(rv)
    for i in range(len(t_rings) - 1):
        r0, r1 = t_rings[i], t_rings[i + 1]
        for j in range(t_segs):
            jn = (j + 1) % t_segs
            f = bm_shirt.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
            f.material_index = 1 if (j % 4 == 1) else 0
    f_bot = bm_shirt.faces.new(list(reversed(t_rings[0])))
    f_bot.material_index = 0
    f_top = bm_shirt.faces.new(t_rings[-1])
    f_top.material_index = 0
    torso_parts.append(create_mesh_obj("PajamaShirt", bm_shirt, mat=[m_pj_main, m_pj_stripe], smooth=True))

    # Front placket, piping & pearl buttons
    torso_parts.append(add_box("Placket", (0.046, 0.020, 0.49), location=(0.0, -0.133, 0.255), mat=m_pj_stripe, bevel=0.005, smooth=True))
    torso_parts.append(add_box("PlacketPipe", (0.009, 0.023, 0.49), location=(0.023, -0.135, 0.255), mat=m_pj_trim, bevel=0.002))
    for bz in [0.095, 0.205, 0.315, 0.425]:
        torso_parts.append(add_cylinder(f"Btn_{bz}", 0.013, 0.013, 0.009, segments=12, location=(0.0, -0.147, bz), rotation=(math.pi / 2, 0, 0), mat=m_button, bevel=0.002))

    # Sculpted notched pajama lapels with piping
    for sx in [-1, 1]:
        torso_parts.append(
            add_box(
                f"Collar_{sx}", (0.112, 0.026, 0.132),
                location=(sx * 0.070, -0.121, 0.505),
                rotation=(0.20, -sx * 0.42, -sx * 0.14),
                mat=m_pj_stripe, bevel=0.008, smooth=True,
            )
        )
        torso_parts.append(
            add_box(
                f"CollarPipe_{sx}", (0.115, 0.013, 0.013),
                location=(sx * 0.070, -0.133, 0.445),
                rotation=(0.20, -sx * 0.42, -sx * 0.14),
                mat=m_pj_trim, bevel=0.003,
            )
        )
    torso_parts.append(add_torus("CollarNeck", 0.096, 0.022, seg_maj=24, seg_min=10, location=(0, 0.005, 0.562), mat=m_pj_trim))

    # Chest pocket
    torso_parts.append(add_box("Pocket", (0.096, 0.018, 0.106), location=(0.114, -0.134, 0.352), mat=m_pj_main, bevel=0.007, smooth=True))
    torso_parts.append(add_box("PocketTrim", (0.100, 0.021, 0.015), location=(0.114, -0.136, 0.401), mat=m_pj_trim, bevel=0.003))
    torso_parts.append(add_box("PocketStripe", (0.018, 0.020, 0.090), location=(0.114, -0.135, 0.348), mat=m_pj_stripe, bevel=0.003))

    # Bottom hem piping + waist drawstring
    torso_parts.append(add_torus("HemTrim", 0.224, 0.012, seg_maj=28, seg_min=8, location=(0, 0, 0.008), scale=(1.08, 0.65, 1.0), mat=m_pj_trim))
    torso_parts.append(add_tube("DrawL", [(0.0, -0.140, 0.02), (-0.024, -0.153, -0.02), (-0.042, -0.148, -0.092)], [0.008, 0.007, 0.006], segs=8, mat=m_pj_stripe))
    torso_parts.append(add_tube("DrawR", [(0.0, -0.140, 0.02), (0.026, -0.154, -0.025), (0.044, -0.148, -0.102)], [0.008, 0.007, 0.006], segs=8, mat=m_pj_stripe))
    torso_parts.append(add_uv_sphere("DrawKnot", 0.014, u_seg=10, v_seg=8, location=(0, -0.146, 0.018), mat=m_pj_stripe))

    # Inner collar & neck base
    torso_parts.append(add_cylinder("InnerNeck", 0.070, 0.074, 0.09, segments=16, location=(0, -0.008, 0.555), mat=m_skin))
    torso_parts.append(add_torus("UnderTee", 0.078, 0.013, seg_maj=20, seg_min=8, location=(0, -0.008, 0.535), mat=m_pj_inner))

    # Compact Urban Daypack Backpack (for maimai gloves, coins & water bottle!)
    torso_parts.extend([
        add_box("BagBody", (0.28, 0.14, 0.36), location=(0, 0.195, 0.29), mat=m_bag_main, bevel=0.042, bevel_segs=3, smooth=True),
        add_box("BagFrontPocket", (0.22, 0.055, 0.16), location=(0, 0.268, 0.20), mat=m_bag_main, bevel=0.022, smooth=True),
        add_box("BagZipMain", (0.24, 0.012, 0.012), location=(0, 0.258, 0.43), mat=m_bag_metal),
        add_box("BagZipPocket", (0.19, 0.012, 0.012), location=(0, 0.296, 0.265), mat=m_bag_metal),
        add_box("BagPatch", (0.058, 0.012, 0.042), location=(0, 0.266, 0.36), mat=m_bag_acc, bevel=0.004),
        add_box("BagBaseLeather", (0.285, 0.145, 0.065), location=(0, 0.195, 0.135), mat=m_bag_acc, bevel=0.02, smooth=True),
        add_torus("BagHandle", 0.042, 0.010, seg_maj=14, seg_min=6, location=(0, 0.185, 0.475), rotation=(math.pi / 2, 0, 0), arc_start=0.0, arc_end=math.pi, mat=m_bag_main),
    ])
    # Padded shoulder straps curving over shoulders
    for sx in [-1, 1]:
        torso_parts.append(
            add_tube(
                f"BagStrap_{sx}",
                [
                    (sx * 0.13, 0.15, 0.46),
                    (sx * 0.155, 0.02, 0.525),
                    (sx * 0.165, -0.125, 0.44),
                    (sx * 0.185, -0.135, 0.24),
                    (sx * 0.16, 0.12, 0.14),
                ],
                [0.020, 0.022, 0.022, 0.018, 0.016],
                segs=8,
                mat=m_bag_main,
            )
        )
        torso_parts.append(add_box(f"BagBuckle_{sx}", (0.032, 0.018, 0.036), location=(sx * 0.175, -0.142, 0.29), mat=m_bag_metal, bevel=0.004))

    torso = join_objects(torso_parts, "Torso")
    apply_vertex_weathering(torso, ground_darken=0.06, ground_height=0.15, crevice_darken=0.10, top_lift=0.02)
    parent_keep_local(torso, body_pivot)

    # --- Head Pivot + Expressive Face + Bedhead Hair + Plush Nightcap ---
    head_pivot = add_empty("HeadPivot", (0, -0.01, 0.60))
    parent_keep_local(head_pivot, body_pivot)

    head_parts = []
    head_parts.append(add_cylinder("Neck", 0.062, 0.056, 0.11, segments=16, location=(0, 0.0, 0.036), mat=m_skin))
    head_rings = [
        (0.085, 0.050, 0.046, 0.0, -0.038),
        (0.110, 0.092, 0.092, 0.0, -0.028),
        (0.150, 0.134, 0.132, 0.0, -0.016),
        (0.195, 0.152, 0.150, 0.0, -0.008),
        (0.245, 0.158, 0.158, 0.0, 0.000),
        (0.295, 0.150, 0.152, 0.0, 0.004),
        (0.340, 0.125, 0.128, 0.0, 0.005),
        (0.375, 0.076, 0.078, 0.0, 0.005),
        (0.390, 0.024, 0.024, 0.0, 0.005),
    ]
    head_parts.append(add_elliptic_loft("HeadSculpt", head_rings, segs=28, mat=m_skin, smooth=True))

    for sx in [-1, 1]:
        head_parts.append(add_uv_sphere(f"Cheek_{sx}", 0.026, u_seg=12, v_seg=8, scale=(1.2, 0.32, 0.72), location=(sx * 0.084, -0.128, 0.178), mat=m_blush))
        head_parts.append(add_uv_sphere(f"Ear_{sx}", 0.034, u_seg=14, v_seg=10, scale=(0.40, 0.74, 1.12), location=(sx * 0.152, 0.004, 0.205), mat=m_skin))
        head_parts.append(add_uv_sphere(f"EarIn_{sx}", 0.018, u_seg=10, v_seg=8, scale=(0.32, 0.52, 0.82), location=(sx * 0.157, -0.003, 0.203), mat=m_blush))
    head_parts.append(add_uv_sphere("Nose", 0.017, u_seg=12, v_seg=8, scale=(0.80, 1.22, 0.90), location=(0, -0.150, 0.188), mat=m_skin))

    for sx in [-1, 1]:
        ex = sx * 0.055
        head_parts.append(add_uv_sphere(f"EyeW_{sx}", 0.029, u_seg=16, v_seg=12, scale=(1.08, 0.46, 0.90), location=(ex, -0.135, 0.220), mat=m_eye_w))
        head_parts.append(add_uv_sphere(f"Iris_{sx}", 0.020, u_seg=14, v_seg=10, scale=(1.0, 0.44, 1.04), location=(ex, -0.146, 0.217), mat=m_iris))
        head_parts.append(add_uv_sphere(f"Pupil_{sx}", 0.011, u_seg=12, v_seg=8, scale=(1.0, 0.44, 1.04), location=(ex, -0.151, 0.216), mat=m_pupil))
        head_parts.append(add_uv_sphere(f"Glint1_{sx}", 0.005, u_seg=8, v_seg=6, location=(ex - 0.006, -0.156, 0.223), mat=m_glint))
        head_parts.append(
            add_tube(
                f"Lash_{sx}",
                [(ex - 0.030, -0.138, 0.236), (ex, -0.150, 0.240), (ex + 0.030, -0.138, 0.235)],
                [0.004, 0.0055, 0.004], segs=8, mat=m_hair,
            )
        )
        head_parts.append(
            add_box(
                f"Eyelid_{sx}", (0.060, 0.022, 0.018),
                location=(ex, -0.143, 0.243), rotation=(0.16, -sx * 0.08, 0),
                mat=m_skin, bevel=0.007, smooth=True,
            )
        )
        head_parts.append(
            add_tube(
                f"Brow_{sx}",
                [(ex - 0.025, -0.141, 0.261), (ex, -0.149, 0.267), (ex + 0.025, -0.140, 0.260)],
                [0.004, 0.0055, 0.0038], segs=8, mat=m_hair,
            )
        )

    head_parts.append(
        add_tube(
            "Mouth",
            [(-0.021, -0.134, 0.136), (0.0, -0.140, 0.133), (0.021, -0.134, 0.137)],
            [0.0038, 0.005, 0.0038], segs=8, mat=m_lip,
        )
    )

    # Sculpted messy dark bedhead hair
    head_parts.append(add_uv_sphere("HairBack", 0.160, u_seg=22, v_seg=14, scale=(1.03, 0.94, 0.88), location=(0, 0.034, 0.240), mat=m_hair))
    head_parts.append(add_uv_sphere("HairNape", 0.122, u_seg=18, v_seg=10, scale=(1.08, 0.72, 0.75), location=(0, 0.074, 0.148), mat=m_hair))
    bang_curves = [
        ([(-0.094, -0.112, 0.305), (-0.108, -0.132, 0.268), (-0.100, -0.135, 0.230)], [0.026, 0.020, 0.005]),
        ([(-0.046, -0.132, 0.312), (-0.054, -0.152, 0.276), (-0.036, -0.154, 0.238)], [0.030, 0.022, 0.005]),
        ([(0.010, -0.138, 0.314), (0.006, -0.158, 0.278), (0.024, -0.156, 0.242)], [0.028, 0.020, 0.005]),
        ([(0.062, -0.128, 0.308), (0.076, -0.148, 0.272), (0.066, -0.148, 0.235)], [0.028, 0.020, 0.005]),
        ([(0.106, -0.104, 0.298), (0.122, -0.118, 0.260), (0.116, -0.116, 0.220)], [0.024, 0.018, 0.005]),
        ([(-0.138, -0.046, 0.285), (-0.152, -0.053, 0.235), (-0.140, -0.060, 0.185)], [0.026, 0.020, 0.006]),
        ([(0.138, -0.046, 0.285), (0.152, -0.053, 0.235), (0.140, -0.060, 0.185)], [0.026, 0.020, 0.006]),
    ]
    for idx, (pts, rads) in enumerate(bang_curves):
        head_parts.append(_add_curved_hair_lock(f"Bang_{idx}", pts, rads, m_hair if idx % 2 == 0 else m_hair_hi))

    # Plush Nightcap (睡帽) with ribbed fleece brim & cloth crown folds
    head_parts.append(add_torus("CapBrim", 0.160, 0.038, seg_maj=32, seg_min=14, location=(0, 0.012, 0.304), rotation=(-0.24, 0, 0), mat=m_fluff))
    head_parts.append(add_torus("CapBrimTrim", 0.158, 0.010, seg_maj=28, seg_min=8, location=(0, 0.018, 0.336), rotation=(-0.24, 0, 0), mat=m_pj_trim))
    cap_dome = add_lathe(
        "CapCrown",
        [(0.162, 0.00), (0.170, 0.055), (0.156, 0.115), (0.128, 0.175), (0.095, 0.228)],
        segs=28, location=(0, 0.014, 0.304), rotation=(-0.24, 0, 0),
        mat=m_pj_main, cap_bottom=False, cap_top=True,
    )
    head_parts.append(cap_dome)
    head_parts.append(add_torus("CapStripe1", 0.162, 0.012, seg_maj=28, seg_min=8, location=(0, 0.028, 0.365), rotation=(-0.24, 0, 0), mat=m_pj_stripe))
    head_parts.append(add_torus("CapStripe2", 0.138, 0.010, seg_maj=24, seg_min=8, location=(0, 0.044, 0.435), rotation=(-0.24, 0, 0), mat=m_pj_stripe))

    head_mesh = join_objects(head_parts, "Head")
    apply_vertex_weathering(head_mesh, ground_darken=0.0, ground_height=0.0, crevice_darken=0.08, top_lift=0.02)
    parent_keep_local(head_mesh, head_pivot)

    # --- Articulated Nightcap Drooping Tail + Pom-Pom ---
    cap_tail_pivot = add_empty("CapTailPivot", (0, 0.068, 0.505))
    parent_keep_local(cap_tail_pivot, head_pivot)
    tail_pts = [
        (0.00, 0.00, 0.00),
        (0.02, 0.09, 0.055),
        (0.05, 0.19, 0.035),
        (0.08, 0.27, -0.055),
        (0.10, 0.31, -0.175),
        (0.11, 0.32, -0.265),
    ]
    tail_rads = [0.095, 0.078, 0.060, 0.042, 0.026, 0.014]
    tail_parts = [
        add_tube("CapTailTube", tail_pts, tail_rads, segs=18, mat=m_pj_main),
        add_torus("CapTailStripe", 0.062, 0.008, seg_maj=18, seg_min=8, location=(0.05, 0.19, 0.035), rotation=(1.2, 0.2, 0), mat=m_pj_stripe),
        add_ico_sphere("CapPomPom", 0.056, subdiv=2, location=(0.11, 0.32, -0.295), mat=m_fluff, smooth=True, noise_amp=0.14, noise_seed=7),
    ]
    tail_mesh = join_objects(tail_parts, "CapTail")
    parent_keep_local(tail_mesh, cap_tail_pivot)

    # --- Toggleable Industrial Gas Mask (防毒面具) ---
    mask_pivot = add_empty("GasMaskPivot", (0, -0.145, 0.195))
    parent_keep_local(mask_pivot, head_pivot)
    mask_parts = [
        add_uv_sphere("MaskBody", 0.108, u_seg=22, v_seg=14, scale=(1.06, 0.84, 1.14), location=(0, 0.005, -0.004), mat=m_gm_rubber),
        add_cylinder("MaskSnout", 0.048, 0.062, 0.090, segments=18, location=(0, -0.068, -0.038), rotation=(math.pi / 2 + 0.24, 0, 0), mat=m_gm_rubber, bevel=0.006),
        add_cylinder("ValveCap", 0.036, 0.032, 0.024, segments=16, location=(0, -0.114, -0.050), rotation=(math.pi / 2 + 0.24, 0, 0), mat=m_gm_metal, bevel=0.003),
        add_torus("ValveRing", 0.040, 0.0055, seg_maj=16, seg_min=6, location=(0, -0.104, -0.048), rotation=(math.pi / 2 + 0.24, 0, 0), mat=m_gm_accent),
        add_cylinder("GoggleRimL", 0.047, 0.047, 0.036, segments=20, location=(-0.053, -0.046, 0.032), rotation=(math.pi / 2, 0, 0.22), mat=m_gm_metal, bevel=0.004),
        add_cylinder("GoggleLensL", 0.038, 0.038, 0.040, segments=20, location=(-0.053, -0.048, 0.032), rotation=(math.pi / 2, 0, 0.22), mat=m_gm_lens),
        add_cylinder("GoggleRimR", 0.047, 0.047, 0.036, segments=20, location=(0.053, -0.046, 0.032), rotation=(math.pi / 2, 0, -0.22), mat=m_gm_metal, bevel=0.004),
        add_cylinder("GoggleLensR", 0.038, 0.038, 0.040, segments=20, location=(0.053, -0.048, 0.032), rotation=(math.pi / 2, 0, -0.22), mat=m_gm_lens),
        add_cylinder("FilterL", 0.046, 0.046, 0.074, segments=18, location=(-0.094, -0.072, -0.058), rotation=(math.pi / 2 + 0.2, 0.48, 0.55), mat=m_gm_filter, bevel=0.004),
        add_cylinder("FilterBandL", 0.048, 0.048, 0.014, segments=18, location=(-0.097, -0.076, -0.060), rotation=(math.pi / 2 + 0.2, 0.48, 0.55), mat=m_gm_accent),
        add_cylinder("FilterR", 0.046, 0.046, 0.074, segments=18, location=(0.094, -0.072, -0.058), rotation=(math.pi / 2 + 0.2, -0.48, -0.55), mat=m_gm_filter, bevel=0.004),
        add_cylinder("FilterBandR", 0.048, 0.048, 0.014, segments=18, location=(0.097, -0.076, -0.060), rotation=(math.pi / 2 + 0.2, -0.48, -0.55), mat=m_gm_accent),
        add_torus("MaskStrap", 0.160, 0.011, seg_maj=24, seg_min=6, location=(0, 0.142, 0.025), mat=m_gm_rubber),
    ]
    mask_mesh = join_objects(mask_parts, "GasMask_Mesh")
    parent_keep_local(mask_mesh, mask_pivot)

    # --- Arms (Left & Right, with elbow cloth creases & rolled cuffs) ---
    for side_name, sx in [("Arm_L", -0.280), ("Arm_R", 0.280)]:
        arm_pivot = add_empty(side_name, (sx, 0.0, 0.495))
        parent_keep_local(arm_pivot, body_pivot)
        sleeve_profile = [
            (0.070, -0.43),
            (0.074, -0.37),
            (0.064, -0.30),
            (0.078, -0.22),
            (0.070, -0.15),
            (0.082, -0.08),
            (0.086, -0.02),
            (0.064, 0.04),
        ]
        arm_parts = [
            add_uv_sphere(f"ShoulderPuff_{side_name}", 0.084, u_seg=18, v_seg=12, location=(0, 0, -0.02), mat=m_pj_main),
            add_lathe(f"Sleeve_{side_name}", sleeve_profile, segs=20, mat=m_pj_main, smooth=True),
            add_cylinder(f"Cuff_{side_name}", 0.072, 0.072, 0.064, segments=18, location=(0, 0, -0.445), mat=m_pj_stripe, bevel=0.006),
            add_torus(f"CuffTrim_{side_name}", 0.072, 0.0085, seg_maj=18, seg_min=8, location=(0, 0, -0.415), mat=m_pj_trim),
            add_cylinder(f"Wrist_{side_name}", 0.038, 0.042, 0.052, segments=14, location=(0, 0, -0.488), mat=m_skin),
            add_uv_sphere(f"Palm_{side_name}", 0.048, u_seg=16, v_seg=12, scale=(0.82, 0.90, 1.15), location=(0, -0.006, -0.538), mat=m_skin),
            add_capsule(f"Thumb_{side_name}", 0.015, 0.052, segs=10, rings=4, location=(-0.034 if sx > 0 else 0.034, -0.025, -0.532), rotation=(0.35, 0, 0.32 if sx < 0 else -0.32), mat=m_skin),
            add_capsule(f"Fingers_{side_name}", 0.021, 0.062, segs=10, rings=4, location=(0.006 if sx > 0 else -0.006, -0.016, -0.584), rotation=(0.18, 0, 0), mat=m_skin),
        ]
        arm_mesh = join_objects(arm_parts, f"{side_name}_Mesh")
        parent_keep_local(arm_mesh, arm_pivot)

    # --- Legs (Left & Right, knee fabric gathers + ribbed socks + textured slippers) ---
    for side_name, sx in [("Leg_L", -0.116), ("Leg_R", 0.116)]:
        leg_pivot = add_empty(side_name, (sx, 0.0, 0.84))
        parent_keep_local(leg_pivot, root)
        pant_profile = [
            (0.092, -0.68),
            (0.096, -0.60),
            (0.084, -0.50),
            (0.098, -0.38),
            (0.090, -0.28),
            (0.104, -0.16),
            (0.106, -0.02),
            (0.078, 0.05),
        ]
        leg_parts = [
            add_lathe(f"Pant_{side_name}", pant_profile, segs=20, mat=m_pj_main, smooth=True),
            add_box(f"PantStripe_{side_name}", (0.013, 0.022, 0.64), location=(0.094 if sx > 0 else -0.094, 0, -0.35), mat=m_pj_stripe, bevel=0.004),
            add_cylinder(f"PantCuff_{side_name}", 0.094, 0.094, 0.056, segments=18, location=(0, 0, -0.692), mat=m_pj_stripe, bevel=0.006),
            add_torus(f"PantTrim_{side_name}", 0.094, 0.0085, seg_maj=18, seg_min=8, location=(0, 0, -0.665), mat=m_pj_trim),
            add_cylinder(f"Ankle_{side_name}", 0.050, 0.054, 0.10, segments=14, location=(0, 0, -0.745), mat=m_sock),
            add_uv_sphere(f"FootToe_{side_name}", 0.056, u_seg=14, v_seg=10, scale=(1.02, 1.55, 0.64), location=(0, -0.075, -0.785), mat=m_sock),
            add_box(f"SlipSole_{side_name}", (0.146, 0.300, 0.036), location=(0, -0.058, -0.822), mat=m_sole, bevel=0.014, smooth=True),
            add_box(f"SlipFootbed_{side_name}", (0.132, 0.280, 0.018), location=(0, -0.056, -0.798), mat=m_slip_in, bevel=0.007, smooth=True),
            add_torus(f"SlipBand_{side_name}", 0.070, 0.026, seg_maj=20, seg_min=10, location=(0, -0.088, -0.786), arc_start=0.0, arc_end=math.pi, scale=(1.02, 1.62, 1.0), mat=m_slipper),
            add_box(f"SlipArch_{side_name}", (0.142, 0.122, 0.068), location=(0, -0.092, -0.768), mat=m_slipper, bevel=0.026, smooth=True),
        ]
        leg_mesh = join_objects(leg_parts, f"{side_name}_Mesh")
        apply_vertex_weathering(leg_mesh, ground_darken=0.14, ground_height=0.22, crevice_darken=0.08, top_lift=0.02, z_min=-0.84)
        parent_keep_local(leg_mesh, leg_pivot)

    export_glb("player.glb")


def generate_npc_clerk():
    """Convenience store clerk with textured uniform vest, apron pockets, waist ties & visor cap."""
    clear_scene()
    m_skin = make_mat("ClerkSkin", (0.86, 0.72, 0.63), roughness=0.58)
    m_blush = make_mat("ClerkBlush", (0.82, 0.58, 0.52), roughness=0.64)
    m_hair = make_mat("ClerkHair", (0.13, 0.12, 0.13), roughness=0.70)
    m_vest = make_mat(
        "ClerkVest", (0.16, 0.38, 0.34), roughness=0.82,
        tex_kind='fabric', tex_scale=5.0, bump_strength=0.16, rough_var=0.08,
    )
    m_vest_trim = make_mat("ClerkTrim", (0.76, 0.44, 0.16), roughness=0.74)
    m_shirt = make_mat(
        "ClerkShirt", (0.86, 0.87, 0.86), roughness=0.84,
        tex_kind='fabric', tex_scale=6.0, bump_strength=0.12, rough_var=0.08,
    )
    m_pants = make_mat(
        "ClerkPants", (0.17, 0.19, 0.22), roughness=0.86,
        tex_kind='fabric', tex_scale=5.0, bump_strength=0.14, rough_var=0.08,
    )
    m_shoe = make_mat("ClerkShoe", (0.13, 0.13, 0.15), roughness=0.66)
    m_eye = make_mat("ClerkEye", (0.06, 0.07, 0.09), roughness=0.14, coat=0.7)
    m_glint = make_mat("ClerkGlint", (0.96, 0.96, 0.96), roughness=0.1, emission=(0.95, 0.95, 0.95), emission_strength=0.6)
    m_badge = make_mat("ClerkBadge", (0.88, 0.86, 0.80), roughness=0.38)

    parts = [
        # Legs with subtle trouser cuff & practical work sneakers
        add_lathe("LegL", [(0.074, 0.04), (0.078, 0.12), (0.072, 0.38), (0.088, 0.62), (0.094, 0.84)], segs=16, location=(-0.105, 0, 0), mat=m_pants),
        add_lathe("LegR", [(0.074, 0.04), (0.078, 0.12), (0.072, 0.38), (0.088, 0.62), (0.094, 0.84)], segs=16, location=(0.105, 0, 0), mat=m_pants),
        add_box("ShoeL", (0.12, 0.25, 0.085), location=(-0.105, -0.04, 0.042), mat=m_shoe, bevel=0.025, smooth=True),
        add_box("ShoeR", (0.12, 0.25, 0.085), location=(0.105, -0.04, 0.042), mat=m_shoe, bevel=0.025, smooth=True),
        # Sculpted torso with convenience store smock, front apron pockets & waist tie
        add_elliptic_loft(
            "Torso",
            [(0.78, 0.228, 0.140), (0.94, 0.218, 0.134), (1.12, 0.214, 0.130), (1.30, 0.232, 0.134), (1.42, 0.098, 0.084)],
            segs=24, mat=m_vest, smooth=True,
        ),
        add_box("VestStripe", (0.45, 0.275, 0.040), location=(0, 0, 1.18), mat=m_vest_trim, bevel=0.008),
        add_box("ApronPocketL", (0.12, 0.024, 0.12), location=(-0.095, -0.142, 0.94), mat=m_vest, bevel=0.008, smooth=True),
        add_box("ApronPocketR", (0.12, 0.024, 0.12), location=(0.095, -0.142, 0.94), mat=m_vest, bevel=0.008, smooth=True),
        add_box("ShirtFront", (0.15, 0.055, 0.30), location=(0, -0.124, 1.24), mat=m_shirt, bevel=0.008),
        add_torus("ShirtCollar", 0.088, 0.018, seg_maj=20, seg_min=8, location=(0, 0, 1.40), mat=m_shirt),
        add_box("NameBadge", (0.085, 0.015, 0.050), location=(0.105, -0.144, 1.27), mat=m_badge, bevel=0.004),
        # Arms with folded short sleeves + forearms + hands
        add_capsule("ArmL", 0.060, 0.28, location=(-0.268, -0.015, 1.24), rotation=(0.14, 0, -0.12), mat=m_shirt),
        add_capsule("ArmR", 0.060, 0.28, location=(0.268, -0.015, 1.24), rotation=(0.14, 0, 0.12), mat=m_shirt),
        add_capsule("ForearmL", 0.044, 0.26, location=(-0.295, -0.055, 1.02), rotation=(0.22, 0, -0.08), mat=m_skin),
        add_capsule("ForearmR", 0.044, 0.26, location=(0.295, -0.055, 1.02), rotation=(0.22, 0, 0.08), mat=m_skin),
        add_uv_sphere("HandL", 0.044, location=(-0.305, -0.085, 0.89), mat=m_skin),
        add_uv_sphere("HandR", 0.044, location=(0.305, -0.085, 0.89), mat=m_skin),
        # Head, face & visor cap
        add_cylinder("Neck", 0.056, 0.054, 0.10, segments=14, location=(0, 0, 1.45), mat=m_skin),
        add_uv_sphere("Head", 0.152, u_seg=22, v_seg=16, scale=(0.95, 0.96, 1.06), location=(0, 0, 1.63), mat=m_skin),
        add_uv_sphere("Hair", 0.160, u_seg=20, v_seg=14, scale=(1.02, 1.0, 0.86), location=(0, 0.022, 1.68), mat=m_hair),
        add_uv_sphere("CheekL", 0.022, scale=(1.2, 0.3, 0.7), location=(-0.080, -0.130, 1.59), mat=m_blush),
        add_uv_sphere("CheekR", 0.022, scale=(1.2, 0.3, 0.7), location=(0.080, -0.130, 1.59), mat=m_blush),
        add_uv_sphere("EyeL", 0.017, location=(-0.053, -0.143, 1.64), mat=m_eye),
        add_uv_sphere("EyeR", 0.017, location=(0.053, -0.143, 1.64), mat=m_eye),
        add_uv_sphere("GlintL", 0.0055, location=(-0.058, -0.158, 1.646), mat=m_glint),
        add_uv_sphere("GlintR", 0.0055, location=(0.048, -0.158, 1.646), mat=m_glint),
        add_tube("Smile", [(-0.024, -0.139, 1.568), (0, -0.145, 1.559), (0.024, -0.139, 1.568)], [0.0038, 0.0048, 0.0038], segs=8, mat=m_blush),
        add_lathe("CapCrown", [(0.158, 0.0), (0.154, 0.06), (0.122, 0.11), (0.04, 0.13)], segs=20, location=(0, 0.005, 1.71), mat=m_vest),
        add_box("CapPeak", (0.24, 0.17, 0.024), location=(0, -0.15, 1.73), rotation=(0.14, 0, 0), mat=m_vest, bevel=0.010, smooth=True),
        add_box("CapStripe", (0.10, 0.015, 0.042), location=(0, -0.156, 1.76), mat=m_vest_trim, bevel=0.004),
    ]
    clerk = join_objects(parts, "ShopClerk")
    apply_vertex_weathering(clerk, ground_darken=0.12, ground_height=0.35, crevice_darken=0.09, top_lift=0.02, z_min=0.0)
    export_glb("npc_clerk.glb")


# ---------------------------------------------------------------------------
# 2. REALISTIC ORGANIC MAGGOT MODELS (4 Distinct Wet-Cuticle Larva Types)
# ---------------------------------------------------------------------------

def build_segmented_maggot_mesh(
    name,
    length=0.58,
    max_radius=0.115,
    segments=12,
    ring_steps=6,
    radial_segs=20,
    bulge_depth=0.32,
    arch_height=0.0,
    rear_swell=0.0,
    lumpy_seed=None,
    lumpy_amp=0.08,
    dorsal_ridge=0.07,
    asym_bend=0.018,
    crease_tint=(0.76, 0.70, 0.62),
    mat=None,
):
    """
    Organic segmented larva aligned along Blender Y (head -Y, tail +Y), bottom at Z=0.
    Includes asymmetric annular folds, ventral creeping welts, beveled posterior spiracular disc,
    and per-corner vertex-color groove darkening for wet semi-translucent biological realism.
    Single-material mesh for clean compatibility with AssetLoader.ts extractMaggotParts.
    """
    bm = bmesh.new()
    rng = random.Random(lumpy_seed if lumpy_seed is not None else 42)
    total_rings = segments * ring_steps + 1
    lump_phases = [
        (rng.uniform(0, 6.28), rng.uniform(1.6, 4.8), rng.uniform(1.0, 3.2))
        for _ in range(7)
    ]

    ring_specs = []
    min_z = 999.0
    for i in range(total_rings):
        t = i / (total_rings - 1)
        y = (t - 0.5) * length
        # Realistic dipteran larva profile: pointed tapered anterior head (-Y), blunt beveled posterior (+Y)
        if t < 0.18:
            taper = math.pow(math.sin((t / 0.18) * (math.pi * 0.5)), 0.76)
            taper = max(0.08, taper * 0.86)
        elif t > 0.88:
            # Slightly blunt truncated posterior spiracular disc
            u_tail = (t - 0.88) / 0.12
            taper = max(0.32, (0.94 + rear_swell * 0.7) * math.cos(u_tail * math.pi * 0.36))
        else:
            mid = 0.84 + 0.18 * math.sin(t * math.pi)
            swell = rear_swell * math.pow(max(0.0, (t - 0.25) / 0.75), 1.2)
            taper = mid + swell

        seg_u = t * segments
        seg_frac = seg_u - math.floor(seg_u)
        # Asymmetric fleshy fold: steeper groove on anterior edge, fuller overhanging roll behind
        fold_wave = math.sin(seg_frac * math.pi)
        asymmetry = 1.0 + 0.08 * math.sin(seg_frac * math.pi * 2.0)
        crease = (1.0 - bulge_depth * math.pow(1.0 - fold_wave, 1.8)) * asymmetry
        if i == 0:
            crease = 0.42
        elif i == total_rings - 1:
            crease = 0.78

        r_base = max_radius * taper * crease
        arch_z = arch_height * math.sin(t * math.pi) if arch_height > 0 else 0.0
        # Subtle organic S-curve lateral asymmetry
        bend_x = asym_bend * math.sin(t * math.pi * 2.0)
        z_center = r_base * 0.84 + arch_z
        ring_specs.append((t, y, r_base, z_center, seg_frac, fold_wave, bend_x))
        if z_center - r_base * 0.82 < min_z:
            min_z = z_center - r_base * 0.82

    z_offset = -min_z
    head_tip = bm.verts.new((ring_specs[0][6], -length * 0.518, ring_specs[0][3] + z_offset - max_radius * 0.06))
    # Slightly recessed posterior spiracular disc center
    tail_tip = bm.verts.new((ring_specs[-1][6], length * 0.492, ring_specs[-1][3] + z_offset + max_radius * 0.04))

    rings = []
    ring_fold_waves = []
    for t, y, r_base, z_center, seg_frac, fold_wave, bend_x in ring_specs:
        rv = []
        for j in range(radial_segs):
            ang = (j / radial_segs) * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            rx = r_base * 1.10
            # Flattened ventral belly + rounded dorsal back
            rz = r_base * (0.72 if sa < 0 else 1.00)
            ridge = 1.0 + dorsal_ridge * max(0.0, sa) * fold_wave
            # Lateral crawling welts & ventral creeping pads (腹面肉垫)
            lateral_pad = 1.0 + 0.065 * math.pow(abs(ca), 2.8) * fold_wave
            ventral_welt = 1.0 + (0.075 * fold_wave if sa < -0.45 else 0.0)
            lump_scale = ridge * lateral_pad * ventral_welt
            if 0.06 < t < 0.94 and lumpy_amp > 0:
                for ph, fy, fa in lump_phases:
                    lump_scale += lumpy_amp * 0.16 * math.sin(t * fy * math.pi * 2.0 + ang * fa + ph)
            vx = bend_x + ca * rx * lump_scale
            vz = max(0.002, z_center + sa * rz * lump_scale + z_offset)
            rv.append(bm.verts.new((vx, y, vz)))
        rings.append(rv)
        ring_fold_waves.append((fold_wave, t))

    for j in range(radial_segs):
        jn = (j + 1) % radial_segs
        bm.faces.new((head_tip, rings[0][jn], rings[0][j]))
    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(radial_segs):
            jn = (j + 1) % radial_segs
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    for j in range(radial_segs):
        jn = (j + 1) % radial_segs
        bm.faces.new((tail_tip, rings[-1][j], rings[-1][jn]))

    # Bake inter-segmental groove darkening & moist translucency shading into vertex colors
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    color_layer = bm.loops.layers.color.verify()
    vert_fold = {head_tip: (0.25, 0.0), tail_tip: (0.20, 1.0)}
    for i, rv in enumerate(rings):
        fw, t = ring_fold_waves[i]
        for v in rv:
            vert_fold[v] = (fw, t)

    ct_r, ct_g, ct_b = crease_tint
    for f in bm.faces:
        fn = f.normal
        for loop in f.loops:
            v = loop.vert
            fw, t = vert_fold.get(v, (0.5, 0.5))
            # Creases (fw near 0) darken toward crease_tint; plump dorsal ridges stay brighter
            groove = (1.0 - fw) ** 1.6
            ventral_ao = max(0.0, -fn.z) * 0.22
            # Subtle anterior/posterior darkening near mouth & spiracle disc
            end_shade = 0.14 if (t < 0.08 or t > 0.92) else 0.0
            k = min(0.65, groove * 0.42 + ventral_ao + end_shade)
            r = 1.0 * (1.0 - k) + ct_r * k
            g = 1.0 * (1.0 - k) + ct_g * k
            b = 1.0 * (1.0 - k) + ct_b * k
            loop[color_layer] = (max(0.0, min(1.0, r)), max(0.0, min(1.0, g)), max(0.0, min(1.0, b)), 1.0)

    return create_mesh_obj(name, bm, mat=mat, smooth=True, uv_scale=3.0)


def generate_maggots():
    # -----------------------------------------------------------------------
    # 1. Basic Bone-White Maggot (写实骨白湿润蛆虫)
    # -----------------------------------------------------------------------
    clear_scene()
    m_flesh = make_mat(
        "MaggotFlesh", (0.76, 0.72, 0.62), roughness=0.20, coat=0.90, coat_roughness=0.06,
        tex_kind='organic', tex_scale=4.0, bump_strength=0.24, rough_var=0.10, albedo_var=0.10,
    )
    m_hook = make_mat("MaggotMouthHook", (0.14, 0.08, 0.06), roughness=0.28, coat=0.55)
    m_spir = make_mat("MaggotSpiracle", (0.36, 0.20, 0.14), roughness=0.34, coat=0.45)

    build_segmented_maggot_mesh(
        "MaggotBasic", length=0.56, max_radius=0.115, segments=12, bulge_depth=0.32,
        lumpy_seed=11, lumpy_amp=0.10, asym_bend=0.016, crease_tint=(0.58, 0.50, 0.40), mat=m_flesh,
    )
    # Paired curved chitinous mouth hooks + posterior spiracular plates & fleshy tubercles
    hooks = []
    spirs = []
    for sx in [-1, 1]:
        hooks.append(
            add_tube(
                f"MouthHook_{sx}",
                [(sx * 0.010, -0.272, 0.058), (sx * 0.018, -0.298, 0.052), (sx * 0.008, -0.314, 0.036)],
                [0.009, 0.0065, 0.002], segs=8, mat=m_hook,
            )
        )
        spirs.append(add_cylinder(f"Spir_{sx}", 0.018, 0.015, 0.016, segments=12, location=(sx * 0.024, 0.278, 0.072), rotation=(math.pi / 2, 0, 0), mat=m_spir))
    join_objects(hooks, "MaggotHooks")
    join_objects(spirs, "MaggotSpiracles")
    export_glb("worm_basic.glb")

    # -----------------------------------------------------------------------
    # 2. Fat Plump Maggot (肥硕淡褐肉褶蛆)
    # -----------------------------------------------------------------------
    clear_scene()
    m_fat = make_mat(
        "FatMaggot", (0.72, 0.63, 0.53), roughness=0.22, coat=0.84, coat_roughness=0.08,
        tex_kind='organic', tex_scale=3.5, bump_strength=0.28, rough_var=0.12, albedo_var=0.12,
    )
    m_crease = make_mat(
        "FatSpots", (0.54, 0.44, 0.36), roughness=0.28, coat=0.62,
        tex_kind='organic', tex_scale=4.0, bump_strength=0.20, rough_var=0.10,
    )
    m_fat_hook = make_mat("FatHookMat", (0.14, 0.08, 0.06), roughness=0.30, coat=0.5)

    build_segmented_maggot_mesh(
        "MaggotFat", length=0.78, max_radius=0.215, segments=10, bulge_depth=0.36,
        rear_swell=0.26, lumpy_seed=19, lumpy_amp=0.28, asym_bend=0.026,
        crease_tint=(0.48, 0.38, 0.30), mat=m_fat,
    )
    hooks = []
    for sx in [-1, 1]:
        hooks.append(
            add_tube(
                f"FatHook_{sx}",
                [(sx * 0.018, -0.382, 0.098), (sx * 0.028, -0.415, 0.088), (sx * 0.014, -0.432, 0.064)],
                [0.014, 0.009, 0.003], segs=8, mat=m_fat_hook,
            )
        )
        hooks.append(add_cylinder(f"FatSpir_{sx}", 0.028, 0.024, 0.02, segments=12, location=(sx * 0.044, 0.382, 0.140), rotation=(math.pi / 2, 0, 0), mat=m_fat_hook))
    join_objects(hooks, "FatHooksAndSpirs")

    folds = []
    for idx, (px, py, pz, pr) in enumerate([
        (0.128, -0.05, 0.23, 0.060),
        (-0.138, 0.14, 0.24, 0.066),
        (0.068, 0.22, 0.275, 0.054),
        (-0.082, -0.14, 0.21, 0.048),
        (0.020, 0.04, 0.285, 0.046),
    ]):
        folds.append(add_ico_sphere(f"FatFold_{idx}", pr, subdiv=2, scale=(1.25, 1.0, 0.68), location=(px, py, pz), mat=m_crease, smooth=True, noise_amp=0.14, noise_seed=idx + 5))
    join_objects(folds, "FatFolds")
    export_glb("worm_fat.glb")

    # -----------------------------------------------------------------------
    # 3. Jumper Maggot (弹跳褐黄甲壳纹蛆)
    # -----------------------------------------------------------------------
    clear_scene()
    m_jump = make_mat(
        "JumpMaggot", (0.68, 0.60, 0.38), roughness=0.20, coat=0.86, coat_roughness=0.06,
        tex_kind='organic', tex_scale=4.5, bump_strength=0.24, rough_var=0.10, albedo_var=0.10,
    )
    m_stripe = make_mat("JumpStripe", (0.36, 0.24, 0.12), roughness=0.30, coat=0.65)
    m_jhook = make_mat("JumpHook", (0.14, 0.08, 0.05), roughness=0.26)

    build_segmented_maggot_mesh(
        "MaggotJump", length=0.64, max_radius=0.105, segments=13, bulge_depth=0.34,
        arch_height=0.15, lumpy_seed=33, lumpy_amp=0.10, asym_bend=0.015,
        crease_tint=(0.44, 0.34, 0.18), mat=m_jump,
    )
    bands = []
    for k in range(5):
        t = 0.20 + k * 0.15
        y = (t - 0.5) * 0.64
        z = 0.108 + 0.15 * math.sin(t * math.pi)
        bands.append(add_torus(f"JBand_{k}", 0.088, 0.015, seg_maj=16, seg_min=8, location=(0, y, z), rotation=(math.pi / 2, 0, 0), mat=m_stripe))
    join_objects(bands, "JumpBands")

    jhooks = []
    for sx in [-1, 1]:
        jhooks.append(add_tube(f"JHook_{sx}", [(sx * 0.012, -0.312, 0.058), (sx * 0.018, -0.344, 0.046)], [0.009, 0.0025], segs=8, mat=m_jhook))
        jhooks.append(add_cylinder(f"JSpir_{sx}", 0.016, 0.014, 0.016, segments=10, location=(sx * 0.022, 0.312, 0.068), rotation=(math.pi / 2, 0, 0), mat=m_jhook))
    join_objects(jhooks, "JumpHooks")
    export_glb("worm_jumper.glb")

    # -----------------------------------------------------------------------
    # 4. Stink Maggot (病态绿褐毒囊臭蛆)
    # -----------------------------------------------------------------------
    clear_scene()
    m_stink = make_mat(
        "StinkBody", (0.44, 0.50, 0.34), roughness=0.18, coat=0.90, coat_roughness=0.06,
        tex_kind='organic', tex_scale=4.0, bump_strength=0.28, rough_var=0.12, albedo_var=0.14,
    )
    m_sac = make_mat(
        "StinkSac", (0.48, 0.64, 0.22), roughness=0.12,
        emission=(0.34, 0.54, 0.14), emission_strength=0.48, coat=0.96, coat_roughness=0.04,
    )
    m_rim = make_mat("StinkRim", (0.26, 0.32, 0.18), roughness=0.38)
    m_shook = make_mat("StinkHook", (0.14, 0.10, 0.07), roughness=0.28)

    build_segmented_maggot_mesh(
        "MaggotStink", length=0.68, max_radius=0.14, segments=11, bulge_depth=0.30,
        rear_swell=0.46, lumpy_seed=57, lumpy_amp=0.18, asym_bend=0.022,
        crease_tint=(0.24, 0.28, 0.16), mat=m_stink,
    )
    sac_specs = [
        (0.00, 0.10, 0.33, 0.092),
        (-0.145, 0.06, 0.265, 0.070),
        (0.148, 0.14, 0.275, 0.074),
        (0.02, -0.10, 0.265, 0.058),
        (-0.08, 0.22, 0.305, 0.058),
    ]
    sacs = []
    rims = []
    for idx, (sx, sy, sz, sr) in enumerate(sac_specs):
        sacs.append(add_ico_sphere(f"StinkSac_{idx}", sr, subdiv=2, location=(sx, sy, sz), mat=m_sac, smooth=True, noise_amp=0.10, noise_seed=idx + 13))
        rims.append(add_torus(f"StinkRim_{idx}", sr * 0.84, sr * 0.15, seg_maj=14, seg_min=6, location=(sx, sy, sz - sr * 0.44), mat=m_rim))
    join_objects(sacs, "StinkSacs")
    join_objects(rims, "StinkRims")

    shooks = []
    for sx in [-1, 1]:
        shooks.append(add_tube(f"SHook_{sx}", [(sx * 0.014, -0.334, 0.068), (sx * 0.020, -0.364, 0.054)], [0.010, 0.003], segs=8, mat=m_shook))
        shooks.append(add_cylinder(f"SSpir_{sx}", 0.022, 0.018, 0.018, segments=10, location=(sx * 0.036, 0.336, 0.115), rotation=(math.pi / 2, 0, 0), mat=m_shook))
    join_objects(shooks, "StinkHooks")
    export_glb("worm_stink.glb")
