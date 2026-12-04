"""
High-craft indie-game Character & Creature builders for 《出门打舞萌》:
- player.glb (Expressive stylized protagonist in cozy striped pajamas, sculpted hair,
  plush floppy nightcap with dynamic tail, house slippers & tactical industrial gas mask)
- npc_clerk.glb (Friendly convenience store clerk with apron, name badge, visor & expressive face)
- worm_basic.glb, worm_fat.glb, worm_jumper.glb, worm_stink.glb (Organic wet-cuticle larvae)
"""

import math
import random
import bmesh
from mathutils import Vector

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
    join_objects,
    export_glb,
)


def _add_curved_hair_lock(name, pts, rads, mat, segs=10):
    return add_tube(name, pts, rads, segs=segs, mat=mat, smooth=True, cap_ends=True)


def generate_player():
    """
    Stylized indie-game protagonist (preserves exact articulated pivots:
    PlayerRoot, BodyPivot, HeadPivot, CapTailPivot, GasMaskPivot, Arm_L, Arm_R, Leg_L, Leg_R).
    """
    clear_scene()

    # Warm, cohesive stylized PBR palette
    m_skin = make_mat("Skin", (0.94, 0.79, 0.69), roughness=0.52, specular=0.4)
    m_blush = make_mat("SkinBlush", (0.92, 0.63, 0.57), roughness=0.58)
    m_lip = make_mat("Lip", (0.76, 0.45, 0.42), roughness=0.45)
    m_eye_w = make_mat("EyeWhite", (0.98, 0.98, 0.97), roughness=0.14, coat=0.6)
    m_iris = make_mat("EyeIris", (0.14, 0.22, 0.36), roughness=0.10, coat=0.85)
    m_pupil = make_mat("Pupil", (0.04, 0.05, 0.08), roughness=0.08, coat=0.9)
    m_glint = make_mat("EyeGlint", (1.0, 1.0, 1.0), roughness=0.05, emission=(1.0, 1.0, 1.0), emission_strength=0.9)
    m_hair = make_mat("Hair", (0.13, 0.12, 0.17), roughness=0.62, specular=0.6)
    m_hair_hi = make_mat("HairAccent", (0.19, 0.18, 0.25), roughness=0.55)

    # Cozy cotton pajamas (sky-blue with cream piping, navy accents, pearl buttons)
    m_pj_main = make_mat("PajamaBase", (0.50, 0.70, 0.87), roughness=0.84)
    m_pj_stripe = make_mat("PajamaStripe", (0.95, 0.96, 0.98), roughness=0.82)
    m_pj_trim = make_mat("PajamaTrim", (0.20, 0.36, 0.56), roughness=0.76)
    m_pj_inner = make_mat("PajamaInner", (0.92, 0.93, 0.95), roughness=0.88)
    m_button = make_mat("ButtonPearl", (0.98, 0.96, 0.90), roughness=0.26, coat=0.55)
    m_fluff = make_mat("CapFluff", (0.98, 0.97, 0.95), roughness=0.92)
    m_slipper = make_mat("SlipperWarm", (0.88, 0.54, 0.32), roughness=0.80)
    m_slip_in = make_mat("SlipperFleece", (0.96, 0.91, 0.82), roughness=0.92)
    m_sole = make_mat("SlipperSole", (0.22, 0.20, 0.22), roughness=0.86)
    m_sock = make_mat("SockCream", (0.95, 0.94, 0.90), roughness=0.88)

    # Tactical industrial gas mask
    m_gm_rubber = make_mat("GasMaskRubber", (0.12, 0.14, 0.16), roughness=0.54)
    m_gm_metal = make_mat("GasMaskMetal", (0.56, 0.60, 0.64), roughness=0.28, metallic=0.82)
    m_gm_lens = make_mat("GasMaskLens", (0.12, 0.42, 0.52), roughness=0.06, metallic=0.35, coat=0.95)
    m_gm_filter = make_mat("GasMaskFilter", (0.20, 0.30, 0.20), roughness=0.48, metallic=0.25)
    m_gm_accent = make_mat("GasMaskHazard", (0.95, 0.68, 0.10), roughness=0.36)

    root = add_empty("PlayerRoot", (0, 0, 0))
    body_pivot = add_empty("BodyPivot", (0, 0, 0.86))
    parent_keep_local(body_pivot, root)

    # --- Torso: Sculpted draped pajama shirt with natural hem folds & multi-material stripes ---
    torso_parts = []
    shirt_rings = [
        (0.00, 0.252, 0.152),
        (0.05, 0.244, 0.146),
        (0.14, 0.228, 0.138),
        (0.26, 0.222, 0.135),
        (0.38, 0.236, 0.140),
        (0.49, 0.244, 0.132),
        (0.55, 0.198, 0.106),
        (0.585, 0.098, 0.086),
    ]

    def shirt_ripple(idx, z, ang):
        if z < 0.16:
            fade = (0.16 - z) / 0.16
            return 1.0 + fade * (0.042 * math.sin(ang * 5.0 + 0.4) + 0.018 * math.cos(ang * 9.0))
        return 1.0 + 0.012 * math.sin(ang * 3.0 + z * 8.0)

    # Assign vertical stripes cleanly directly on the shirt polygons (no floating boxes!)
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
            # Every 4th column is a crisp woven white pajama stripe!
            f.material_index = 1 if (j % 4 == 1) else 0
    f_bot = bm_shirt.faces.new(list(reversed(t_rings[0])))
    f_bot.material_index = 0
    f_top = bm_shirt.faces.new(t_rings[-1])
    f_top.material_index = 0
    torso_parts.append(create_mesh_obj("PajamaShirt", bm_shirt, mat=[m_pj_main, m_pj_stripe], smooth=True))

    # Front placket & navy piping + pearl buttons
    torso_parts.append(add_box("Placket", (0.048, 0.022, 0.49), location=(0.0, -0.136, 0.255), mat=m_pj_stripe, bevel=0.006, smooth=True))
    torso_parts.append(add_box("PlacketPipe", (0.010, 0.025, 0.49), location=(0.024, -0.138, 0.255), mat=m_pj_trim, bevel=0.003))
    for bz in [0.095, 0.205, 0.315, 0.425]:
        torso_parts.append(add_cylinder(f"Btn_{bz}", 0.014, 0.014, 0.010, segments=14, location=(0.0, -0.150, bz), rotation=(math.pi / 2, 0, 0), mat=m_button, bevel=0.002))

    # Sculpted notched pajama lapels with crisp piping
    for sx in [-1, 1]:
        torso_parts.append(
            add_box(
                f"Collar_{sx}",
                (0.115, 0.028, 0.135),
                location=(sx * 0.072, -0.124, 0.505),
                rotation=(0.20, -sx * 0.42, -sx * 0.14),
                mat=m_pj_stripe,
                bevel=0.009,
                smooth=True,
            )
        )
        torso_parts.append(
            add_box(
                f"CollarPipe_{sx}",
                (0.118, 0.014, 0.014),
                location=(sx * 0.072, -0.136, 0.445),
                rotation=(0.20, -sx * 0.42, -sx * 0.14),
                mat=m_pj_trim,
                bevel=0.003,
            )
        )
    torso_parts.append(add_torus("CollarNeck", 0.098, 0.024, seg_maj=24, seg_min=10, location=(0, 0.005, 0.562), mat=m_pj_trim))

    # Chest pocket with folded top trim & tiny embroidered star/button accent
    torso_parts.append(add_box("Pocket", (0.098, 0.020, 0.108), location=(0.116, -0.136, 0.352), mat=m_pj_main, bevel=0.008, smooth=True))
    torso_parts.append(add_box("PocketTrim", (0.102, 0.023, 0.016), location=(0.116, -0.138, 0.402), mat=m_pj_trim, bevel=0.004))
    torso_parts.append(add_box("PocketStripe", (0.020, 0.022, 0.092), location=(0.116, -0.137, 0.348), mat=m_pj_stripe, bevel=0.003))

    # Bottom hem piping + soft looped waist drawstring bow
    torso_parts.append(add_torus("HemTrim", 0.228, 0.013, seg_maj=28, seg_min=8, location=(0, 0, 0.008), scale=(1.08, 0.65, 1.0), mat=m_pj_trim))
    torso_parts.append(add_tube("DrawL", [(0.0, -0.142, 0.02), (-0.024, -0.155, -0.02), (-0.042, -0.152, -0.095)], [0.009, 0.008, 0.007], segs=8, mat=m_pj_stripe))
    torso_parts.append(add_tube("DrawR", [(0.0, -0.142, 0.02), (0.026, -0.156, -0.025), (0.044, -0.150, -0.105)], [0.009, 0.008, 0.007], segs=8, mat=m_pj_stripe))
    torso_parts.append(add_uv_sphere("DrawKnot", 0.016, u_seg=10, v_seg=8, location=(0, -0.148, 0.018), mat=m_pj_stripe))

    # Inner V-neck undershirt + collarbone skin
    torso_parts.append(add_cylinder("InnerNeck", 0.072, 0.076, 0.09, segments=16, location=(0, -0.008, 0.555), mat=m_skin))
    torso_parts.append(add_torus("UnderTee", 0.080, 0.014, seg_maj=20, seg_min=8, location=(0, -0.008, 0.535), mat=m_pj_inner))

    torso = join_objects(torso_parts, "Torso")
    parent_keep_local(torso, body_pivot)

    # --- Head Pivot + Expressive Stylized Indie Face + Sculpted Bedhead Hair + Plush Nightcap ---
    head_pivot = add_empty("HeadPivot", (0, -0.01, 0.60))
    parent_keep_local(head_pivot, body_pivot)

    head_parts = []
    # Smooth tapered neck
    head_parts.append(add_cylinder("Neck", 0.064, 0.058, 0.11, segments=16, location=(0, 0.0, 0.036), mat=m_skin))
    # Stylized sculpted head (organic lofted cranium + soft cheeks & chin)
    head_rings = [
        (0.085, 0.052, 0.048, 0.0, -0.040),
        (0.110, 0.095, 0.095, 0.0, -0.030),
        (0.150, 0.138, 0.136, 0.0, -0.018),
        (0.195, 0.156, 0.154, 0.0, -0.008),
        (0.245, 0.162, 0.162, 0.0, 0.000),
        (0.295, 0.154, 0.156, 0.0, 0.004),
        (0.340, 0.128, 0.130, 0.0, 0.005),
        (0.375, 0.078, 0.080, 0.0, 0.005),
        (0.392, 0.025, 0.025, 0.0, 0.005),
    ]
    head_parts.append(add_elliptic_loft("HeadSculpt", head_rings, segs=28, mat=m_skin, smooth=True))

    # Soft rosy cheek blush pads & delicate sculpted nose
    for sx in [-1, 1]:
        head_parts.append(add_uv_sphere(f"Cheek_{sx}", 0.028, u_seg=12, v_seg=8, scale=(1.2, 0.35, 0.75), location=(sx * 0.086, -0.132, 0.178), mat=m_blush))
        # Sculpted ears with inner shell
        head_parts.append(add_uv_sphere(f"Ear_{sx}", 0.036, u_seg=14, v_seg=10, scale=(0.42, 0.76, 1.14), location=(sx * 0.156, 0.004, 0.205), mat=m_skin))
        head_parts.append(add_uv_sphere(f"EarIn_{sx}", 0.020, u_seg=10, v_seg=8, scale=(0.35, 0.55, 0.85), location=(sx * 0.161, -0.003, 0.203), mat=m_blush))
    head_parts.append(add_uv_sphere("Nose", 0.018, u_seg=12, v_seg=8, scale=(0.82, 1.25, 0.92), location=(0, -0.154, 0.188), mat=m_skin))

    # Expressive sleepy anime/indie eyes (sclera + deep blue iris + pupil + dual catchlights + curved lashes & sleepy eyelids)
    for sx in [-1, 1]:
        ex = sx * 0.056
        head_parts.append(add_uv_sphere(f"EyeW_{sx}", 0.031, u_seg=16, v_seg=12, scale=(1.08, 0.48, 0.92), location=(ex, -0.139, 0.220), mat=m_eye_w))
        head_parts.append(add_uv_sphere(f"Iris_{sx}", 0.021, u_seg=14, v_seg=10, scale=(1.0, 0.45, 1.05), location=(ex, -0.151, 0.217), mat=m_iris))
        head_parts.append(add_uv_sphere(f"Pupil_{sx}", 0.012, u_seg=12, v_seg=8, scale=(1.0, 0.45, 1.05), location=(ex, -0.156, 0.216), mat=m_pupil))
        head_parts.append(add_uv_sphere(f"Glint1_{sx}", 0.0055, u_seg=8, v_seg=6, location=(ex - 0.007, -0.161, 0.224), mat=m_glint))
        head_parts.append(add_uv_sphere(f"Glint2_{sx}", 0.0030, u_seg=8, v_seg=6, location=(ex + 0.007, -0.160, 0.210), mat=m_glint))
        # Curved sleepy upper eyelid & lash line
        head_parts.append(
            add_tube(
                f"Lash_{sx}",
                [(ex - 0.032, -0.142, 0.236), (ex, -0.154, 0.241), (ex + 0.032, -0.142, 0.235)],
                [0.004, 0.006, 0.004],
                segs=8,
                mat=m_hair,
            )
        )
        head_parts.append(
            add_box(
                f"Eyelid_{sx}",
                (0.062, 0.024, 0.020),
                location=(ex, -0.147, 0.244),
                rotation=(0.16, -sx * 0.08, 0),
                mat=m_skin,
                bevel=0.008,
                smooth=True,
            )
        )
        # Soft curved sleepy eyebrows
        head_parts.append(
            add_tube(
                f"Brow_{sx}",
                [(ex - 0.026, -0.145, 0.262), (ex, -0.153, 0.268), (ex + 0.026, -0.144, 0.261)],
                [0.0045, 0.006, 0.004],
                segs=8,
                mat=m_hair,
            )
        )

    # Subtle sleepy mouth curve
    head_parts.append(
        add_tube(
            "Mouth",
            [(-0.022, -0.138, 0.136), (0.0, -0.144, 0.133), (0.022, -0.138, 0.137)],
            [0.004, 0.0055, 0.004],
            segs=8,
            mat=m_lip,
        )
    )

    # Sculpted bedhead messy dark hair volume + curved strands peeking under the nightcap
    head_parts.append(add_uv_sphere("HairBack", 0.164, u_seg=22, v_seg=14, scale=(1.03, 0.94, 0.88), location=(0, 0.034, 0.240), mat=m_hair))
    head_parts.append(add_uv_sphere("HairNape", 0.125, u_seg=18, v_seg=10, scale=(1.08, 0.72, 0.75), location=(0, 0.075, 0.148), mat=m_hair))
    bang_curves = [
        ([(-0.095, -0.115, 0.305), (-0.110, -0.135, 0.268), (-0.102, -0.138, 0.230)], [0.028, 0.022, 0.005]),
        ([(-0.048, -0.135, 0.312), (-0.056, -0.156, 0.276), (-0.038, -0.158, 0.238)], [0.032, 0.024, 0.005]),
        ([(0.010, -0.142, 0.314), (0.006, -0.162, 0.278), (0.024, -0.160, 0.242)], [0.030, 0.022, 0.005]),
        ([(0.064, -0.132, 0.308), (0.078, -0.152, 0.272), (0.068, -0.152, 0.235)], [0.030, 0.022, 0.005]),
        ([(0.108, -0.106, 0.298), (0.124, -0.120, 0.260), (0.118, -0.118, 0.220)], [0.026, 0.020, 0.005]),
        ([(-0.140, -0.048, 0.285), (-0.155, -0.055, 0.235), (-0.142, -0.062, 0.185)], [0.028, 0.022, 0.006]),
        ([(0.140, -0.048, 0.285), (0.155, -0.055, 0.235), (0.142, -0.062, 0.185)], [0.028, 0.022, 0.006]),
    ]
    for idx, (pts, rads) in enumerate(bang_curves):
        head_parts.append(_add_curved_hair_lock(f"Bang_{idx}", pts, rads, m_hair if idx % 2 == 0 else m_hair_hi))

    # --- Plush Nightcap (睡帽) with puffy ribbed fleece brim & striped crown ---
    head_parts.append(add_torus("CapBrim", 0.164, 0.040, seg_maj=32, seg_min=14, location=(0, 0.012, 0.304), rotation=(-0.24, 0, 0), mat=m_fluff))
    head_parts.append(add_torus("CapBrimTrim", 0.162, 0.011, seg_maj=28, seg_min=8, location=(0, 0.018, 0.338), rotation=(-0.24, 0, 0), mat=m_pj_trim))
    cap_dome = add_lathe(
        "CapCrown",
        [
            (0.165, 0.00),
            (0.174, 0.055),
            (0.160, 0.115),
            (0.132, 0.175),
            (0.098, 0.228),
        ],
        segs=28,
        location=(0, 0.014, 0.304),
        rotation=(-0.24, 0, 0),
        mat=m_pj_main,
        cap_bottom=False,
        cap_top=True,
    )
    head_parts.append(cap_dome)
    head_parts.append(add_torus("CapStripe1", 0.166, 0.013, seg_maj=28, seg_min=8, location=(0, 0.028, 0.365), rotation=(-0.24, 0, 0), mat=m_pj_stripe))
    head_parts.append(add_torus("CapStripe2", 0.142, 0.011, seg_maj=24, seg_min=8, location=(0, 0.044, 0.435), rotation=(-0.24, 0, 0), mat=m_pj_stripe))

    head_mesh = join_objects(head_parts, "Head")
    parent_keep_local(head_mesh, head_pivot)

    # --- Articulated Nightcap Drooping Tail + Fluffy Pom-Pom ---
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
    tail_rads = [0.098, 0.080, 0.062, 0.044, 0.027, 0.014]
    tail_parts = [
        add_tube("CapTailTube", tail_pts, tail_rads, segs=18, mat=m_pj_main),
        add_torus("CapTailStripe", 0.064, 0.009, seg_maj=18, seg_min=8, location=(0.05, 0.19, 0.035), rotation=(1.2, 0.2, 0), mat=m_pj_stripe),
        add_ico_sphere("CapPomPom", 0.060, subdiv=2, location=(0.11, 0.32, -0.295), mat=m_fluff, smooth=True, noise_amp=0.14, noise_seed=7),
    ]
    tail_mesh = join_objects(tail_parts, "CapTail")
    parent_keep_local(tail_mesh, cap_tail_pivot)

    # --- Toggleable Detailed Tactical Gas Mask (防毒面具) ---
    mask_pivot = add_empty("GasMaskPivot", (0, -0.145, 0.195))
    parent_keep_local(mask_pivot, head_pivot)
    mask_parts = [
        add_uv_sphere("MaskBody", 0.110, u_seg=22, v_seg=14, scale=(1.06, 0.84, 1.14), location=(0, 0.005, -0.004), mat=m_gm_rubber),
        add_cylinder("MaskSnout", 0.050, 0.064, 0.090, segments=18, location=(0, -0.068, -0.038), rotation=(math.pi / 2 + 0.24, 0, 0), mat=m_gm_rubber, bevel=0.006),
        add_cylinder("ValveCap", 0.038, 0.034, 0.024, segments=16, location=(0, -0.114, -0.050), rotation=(math.pi / 2 + 0.24, 0, 0), mat=m_gm_metal, bevel=0.003),
        add_torus("ValveRing", 0.042, 0.006, seg_maj=16, seg_min=6, location=(0, -0.104, -0.048), rotation=(math.pi / 2 + 0.24, 0, 0), mat=m_gm_accent),
        # Dual steel-rimmed reflective goggle lenses
        add_cylinder("GoggleRimL", 0.048, 0.048, 0.038, segments=20, location=(-0.054, -0.046, 0.032), rotation=(math.pi / 2, 0, 0.22), mat=m_gm_metal, bevel=0.004),
        add_cylinder("GoggleLensL", 0.039, 0.039, 0.042, segments=20, location=(-0.054, -0.048, 0.032), rotation=(math.pi / 2, 0, 0.22), mat=m_gm_lens),
        add_cylinder("GoggleRimR", 0.048, 0.048, 0.038, segments=20, location=(0.054, -0.046, 0.032), rotation=(math.pi / 2, 0, -0.22), mat=m_gm_metal, bevel=0.004),
        add_cylinder("GoggleLensR", 0.039, 0.039, 0.042, segments=20, location=(0.054, -0.048, 0.032), rotation=(math.pi / 2, 0, -0.22), mat=m_gm_lens),
        # Twin side charcoal filter canisters with hazard bands & steel intake grilles
        add_cylinder("FilterL", 0.047, 0.047, 0.076, segments=18, location=(-0.094, -0.072, -0.058), rotation=(math.pi / 2 + 0.2, 0.48, 0.55), mat=m_gm_filter, bevel=0.004),
        add_cylinder("FilterBandL", 0.049, 0.049, 0.015, segments=18, location=(-0.097, -0.076, -0.060), rotation=(math.pi / 2 + 0.2, 0.48, 0.55), mat=m_gm_accent),
        add_cylinder("FilterR", 0.047, 0.047, 0.076, segments=18, location=(0.094, -0.072, -0.058), rotation=(math.pi / 2 + 0.2, -0.48, -0.55), mat=m_gm_filter, bevel=0.004),
        add_cylinder("FilterBandR", 0.049, 0.049, 0.015, segments=18, location=(0.097, -0.076, -0.060), rotation=(math.pi / 2 + 0.2, -0.48, -0.55), mat=m_gm_accent),
        add_torus("MaskStrap", 0.164, 0.012, seg_maj=24, seg_min=6, location=(0, 0.142, 0.025), mat=m_gm_rubber),
    ]
    mask_mesh = join_objects(mask_parts, "GasMask_Mesh")
    parent_keep_local(mask_mesh, mask_pivot)

    # --- Arms (Left & Right, sculpted loose sleeves with fabric gathers, rolled cuffs & expressive hands) ---
    for side_name, sx in [("Arm_L", -0.285), ("Arm_R", 0.285)]:
        arm_pivot = add_empty(side_name, (sx, 0.0, 0.495))
        parent_keep_local(arm_pivot, body_pivot)
        sleeve_profile = [
            (0.072, -0.43),
            (0.068, -0.34),
            (0.076, -0.22),
            (0.084, -0.10),
            (0.088, -0.02),
            (0.065, 0.04),
        ]
        arm_parts = [
            add_uv_sphere(f"ShoulderPuff_{side_name}", 0.088, u_seg=18, v_seg=12, location=(0, 0, -0.02), mat=m_pj_main),
            add_lathe(f"Sleeve_{side_name}", sleeve_profile, segs=20, mat=m_pj_main, smooth=True),
            add_cylinder(f"Cuff_{side_name}", 0.074, 0.074, 0.065, segments=18, location=(0, 0, -0.445), mat=m_pj_stripe, bevel=0.006),
            add_torus(f"CuffTrim_{side_name}", 0.074, 0.009, seg_maj=18, seg_min=8, location=(0, 0, -0.415), mat=m_pj_trim),
            add_cylinder(f"Wrist_{side_name}", 0.040, 0.044, 0.052, segments=14, location=(0, 0, -0.488), mat=m_skin),
            add_uv_sphere(f"Palm_{side_name}", 0.050, u_seg=16, v_seg=12, scale=(0.82, 0.90, 1.15), location=(0, -0.006, -0.538), mat=m_skin),
            add_capsule(f"Thumb_{side_name}", 0.016, 0.054, segs=10, rings=4, location=(-0.036 if sx > 0 else 0.036, -0.026, -0.532), rotation=(0.35, 0, 0.32 if sx < 0 else -0.32), mat=m_skin),
            # Soft stylized curled fingers mass
            add_capsule(f"Fingers_{side_name}", 0.022, 0.064, segs=10, rings=4, location=(0.006 if sx > 0 else -0.006, -0.016, -0.585), rotation=(0.18, 0, 0), mat=m_skin),
        ]
        arm_mesh = join_objects(arm_parts, f"{side_name}_Mesh")
        parent_keep_local(arm_mesh, arm_pivot)

    # --- Legs (Left & Right, draped pajama trousers + ankle socks + plush house slippers!) ---
    for side_name, sx in [("Leg_L", -0.118), ("Leg_R", 0.118)]:
        leg_pivot = add_empty(side_name, (sx, 0.0, 0.84))
        parent_keep_local(leg_pivot, root)
        pant_profile = [
            (0.094, -0.68),
            (0.088, -0.54),
            (0.096, -0.36),
            (0.104, -0.18),
            (0.108, -0.02),
            (0.080, 0.05),
        ]
        leg_parts = [
            add_lathe(f"Pant_{side_name}", pant_profile, segs=20, mat=m_pj_main, smooth=True),
            add_box(f"PantStripe_{side_name}", (0.014, 0.024, 0.64), location=(0.096 if sx > 0 else -0.096, 0, -0.35), mat=m_pj_stripe, bevel=0.004),
            add_cylinder(f"PantCuff_{side_name}", 0.096, 0.096, 0.056, segments=18, location=(0, 0, -0.692), mat=m_pj_stripe, bevel=0.006),
            add_torus(f"PantTrim_{side_name}", 0.096, 0.009, seg_maj=18, seg_min=8, location=(0, 0, -0.665), mat=m_pj_trim),
            # Cozy ribbed ankle sock
            add_cylinder(f"Ankle_{side_name}", 0.052, 0.056, 0.10, segments=14, location=(0, 0, -0.745), mat=m_sock),
            add_uv_sphere(f"FootToe_{side_name}", 0.058, u_seg=14, v_seg=10, scale=(1.02, 1.55, 0.65), location=(0, -0.075, -0.785), mat=m_sock),
            # Plush house slipper: thick rubber outsole + fleece footbed + quilted curved band!
            add_box(f"SlipSole_{side_name}", (0.150, 0.305, 0.036), location=(0, -0.058, -0.822), mat=m_sole, bevel=0.015, smooth=True),
            add_box(f"SlipFootbed_{side_name}", (0.136, 0.285, 0.020), location=(0, -0.056, -0.798), mat=m_slip_in, bevel=0.008, smooth=True),
            add_torus(f"SlipBand_{side_name}", 0.072, 0.028, seg_maj=20, seg_min=10, location=(0, -0.088, -0.786), rotation=(0, 0, 0), arc_start=0.0, arc_end=math.pi, scale=(1.02, 1.65, 1.0), mat=m_slipper),
            add_box(f"SlipArch_{side_name}", (0.146, 0.125, 0.072), location=(0, -0.092, -0.768), mat=m_slipper, bevel=0.028, smooth=True),
        ]
        leg_mesh = join_objects(leg_parts, f"{side_name}_Mesh")
        parent_keep_local(leg_mesh, leg_pivot)

    export_glb("player.glb")


def generate_npc_clerk():
    """Friendly convenience store clerk with sculpted face, apron, name badge & visor cap."""
    clear_scene()
    m_skin = make_mat("ClerkSkin", (0.93, 0.78, 0.68), roughness=0.54)
    m_blush = make_mat("ClerkBlush", (0.90, 0.64, 0.58), roughness=0.60)
    m_hair = make_mat("ClerkHair", (0.14, 0.12, 0.14), roughness=0.66)
    m_vest = make_mat("ClerkVest", (0.12, 0.56, 0.44), roughness=0.72)
    m_vest_trim = make_mat("ClerkTrim", (0.96, 0.58, 0.14), roughness=0.65)
    m_shirt = make_mat("ClerkShirt", (0.96, 0.97, 0.98), roughness=0.74)
    m_pants = make_mat("ClerkPants", (0.18, 0.21, 0.26), roughness=0.78)
    m_shoe = make_mat("ClerkShoe", (0.14, 0.14, 0.16), roughness=0.62)
    m_eye = make_mat("ClerkEye", (0.06, 0.07, 0.10), roughness=0.14, coat=0.7)
    m_glint = make_mat("ClerkGlint", (1.0, 1.0, 1.0), roughness=0.1, emission=(1.0, 1.0, 1.0), emission_strength=0.8)
    m_badge = make_mat("ClerkBadge", (0.98, 0.96, 0.88), roughness=0.35)

    parts = [
        # Legs & shoes
        add_cylinder("LegL", 0.080, 0.095, 0.80, segments=14, location=(-0.105, 0, 0.42), mat=m_pants),
        add_cylinder("LegR", 0.080, 0.095, 0.80, segments=14, location=(0.105, 0, 0.42), mat=m_pants),
        add_box("ShoeL", (0.12, 0.24, 0.08), location=(-0.105, -0.04, 0.04), mat=m_shoe, bevel=0.025, smooth=True),
        add_box("ShoeR", (0.12, 0.24, 0.08), location=(0.105, -0.04, 0.04), mat=m_shoe, bevel=0.025, smooth=True),
        # Sculpted torso with convenience store green smock + orange stripe + front apron
        add_elliptic_loft(
            "Torso",
            [(0.82, 0.22, 0.135), (1.06, 0.215, 0.13), (1.30, 0.23, 0.135), (1.42, 0.10, 0.085)],
            segs=24,
            mat=m_vest,
            smooth=True,
        ),
        add_box("VestStripe", (0.45, 0.28, 0.045), location=(0, 0, 1.18), mat=m_vest_trim, bevel=0.008),
        add_box("ShirtFront", (0.15, 0.06, 0.30), location=(0, -0.125, 1.24), mat=m_shirt, bevel=0.008),
        add_box("NameBadge", (0.085, 0.015, 0.052), location=(0.105, -0.145, 1.27), mat=m_badge, bevel=0.004),
        # Arms & hands
        add_capsule("ArmL", 0.062, 0.46, location=(-0.275, -0.02, 1.14), rotation=(0.18, 0, -0.12), mat=m_shirt),
        add_capsule("ArmR", 0.062, 0.46, location=(0.275, -0.02, 1.14), rotation=(0.18, 0, 0.12), mat=m_shirt),
        add_uv_sphere("HandL", 0.046, location=(-0.30, -0.07, 0.90), mat=m_skin),
        add_uv_sphere("HandR", 0.046, location=(0.30, -0.07, 0.90), mat=m_skin),
        # Head, cheerful eyes, smile & visor cap
        add_cylinder("Neck", 0.058, 0.056, 0.10, segments=14, location=(0, 0, 1.45), mat=m_skin),
        add_uv_sphere("Head", 0.156, u_seg=22, v_seg=16, scale=(0.95, 0.96, 1.06), location=(0, 0, 1.63), mat=m_skin),
        add_uv_sphere("Hair", 0.164, u_seg=20, v_seg=14, scale=(1.02, 1.0, 0.86), location=(0, 0.022, 1.68), mat=m_hair),
        add_uv_sphere("CheekL", 0.024, scale=(1.2, 0.3, 0.7), location=(-0.082, -0.132, 1.59), mat=m_blush),
        add_uv_sphere("CheekR", 0.024, scale=(1.2, 0.3, 0.7), location=(0.082, -0.132, 1.59), mat=m_blush),
        add_uv_sphere("EyeL", 0.018, location=(-0.054, -0.145, 1.64), mat=m_eye),
        add_uv_sphere("EyeR", 0.018, location=(0.054, -0.145, 1.64), mat=m_eye),
        add_uv_sphere("GlintL", 0.006, location=(-0.059, -0.160, 1.647), mat=m_glint),
        add_uv_sphere("GlintR", 0.006, location=(0.049, -0.160, 1.647), mat=m_glint),
        add_tube("Smile", [(-0.026, -0.142, 1.568), (0, -0.148, 1.558), (0.026, -0.142, 1.568)], [0.004, 0.005, 0.004], segs=8, mat=m_blush),
        add_lathe("CapCrown", [(0.160, 0.0), (0.156, 0.06), (0.125, 0.11), (0.04, 0.13)], segs=20, location=(0, 0.005, 1.71), mat=m_vest),
        add_box("CapPeak", (0.24, 0.17, 0.026), location=(0, -0.15, 1.73), rotation=(0.14, 0, 0), mat=m_vest, bevel=0.010, smooth=True),
        add_box("CapStripe", (0.10, 0.015, 0.045), location=(0, -0.156, 1.76), mat=m_vest_trim, bevel=0.004),
    ]
    join_objects(parts, "ShopClerk")
    export_glb("npc_clerk.glb")


# ---------------------------------------------------------------------------
# 2. DETAILED ORGANIC MAGGOT MODELS (4 Distinct Sculpted Cuticle Types)
# ---------------------------------------------------------------------------

def build_segmented_maggot_mesh(
    name,
    length=0.58,
    max_radius=0.115,
    segments=11,
    ring_steps=6,
    radial_segs=20,
    bulge_depth=0.28,
    arch_height=0.0,
    rear_swell=0.0,
    lumpy_seed=None,
    lumpy_amp=0.0,
    dorsal_ridge=0.05,
    mat=None,
):
    """High-resolution organic segmented larva aligned along Blender Y (head -Y, tail +Y), bottom at Z=0."""
    bm = bmesh.new()
    rng = random.Random(lumpy_seed) if lumpy_seed is not None else None
    total_rings = segments * ring_steps + 1
    lump_phases = []
    if rng is not None and lumpy_amp > 0:
        for _ in range(7):
            lump_phases.append((rng.uniform(0, 6.28), rng.uniform(1.8, 5.2), rng.uniform(1.0, 3.5)))

    ring_specs = []
    min_z = 999.0
    for i in range(total_rings):
        t = i / (total_rings - 1)
        y = (t - 0.5) * length
        if t < 0.16:
            taper = math.pow(math.sin((t / 0.16) * (math.pi * 0.5)), 0.70)
            taper = max(0.08, taper * 0.88)
        elif t > 0.86:
            taper = math.cos(((t - 0.86) / 0.14) * (math.pi * 0.5))
            taper = max(0.11, taper * 0.94)
        else:
            mid = 0.86 + 0.16 * math.sin(t * math.pi)
            swell = rear_swell * math.pow(max(0.0, (t - 0.28) / 0.72), 1.25)
            taper = mid + swell

        seg_u = t * segments
        seg_frac = seg_u - math.floor(seg_u)
        # Sharper organic inter-segment crease + plump mid-segment bulge
        crease = 1.0 - bulge_depth * math.pow(abs(math.cos(seg_frac * math.pi)), 2.6)
        if i == 0 or i == total_rings - 1:
            crease = 0.40

        r_base = max_radius * taper * crease
        arch_z = arch_height * math.sin(t * math.pi) if arch_height > 0 else 0.0
        z_center = r_base * 0.86 + arch_z
        ring_specs.append((t, y, r_base, z_center, seg_frac))
        if z_center - r_base * 0.84 < min_z:
            min_z = z_center - r_base * 0.84

    z_offset = -min_z
    head_tip = bm.verts.new((0.0, -length * 0.515, ring_specs[0][3] + z_offset))
    tail_tip = bm.verts.new((0.0, length * 0.515, ring_specs[-1][3] + z_offset))

    rings = []
    for t, y, r_base, z_center, seg_frac in ring_specs:
        rv = []
        for j in range(radial_segs):
            ang = (j / radial_segs) * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            rx = r_base * 1.08
            rz = r_base * (0.78 if sa < 0 else 0.98)
            # Subtle lateral crawling welt & dorsal ridge
            ridge = 1.0 + dorsal_ridge * max(0.0, sa) * math.sin(seg_frac * math.pi)
            lateral_pad = 1.0 + 0.045 * math.pow(abs(ca), 3.0) * math.sin(seg_frac * math.pi)
            lump_scale = ridge * lateral_pad
            if lump_phases and 0.08 < t < 0.92:
                for ph, fy, fa in lump_phases:
                    lump_scale += lumpy_amp * 0.22 * math.sin(t * fy * math.pi * 2.0 + ang * fa + ph)
            vx = ca * rx * lump_scale
            vz = max(0.002, z_center + sa * rz * lump_scale + z_offset)
            rv.append(bm.verts.new((vx, y, vz)))
        rings.append(rv)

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

    return create_mesh_obj(name, bm, mat=mat, smooth=True)


def generate_maggots():
    # 1. Basic White Maggot (普通白蛆 — glossy wet creamy cuticle + paired dark mouth hooks + rear spiracles)
    clear_scene()
    m_flesh = make_mat("MaggotFlesh", (0.96, 0.92, 0.80), roughness=0.16, coat=0.80)
    m_hook = make_mat("MaggotMouthHook", (0.16, 0.09, 0.08), roughness=0.26, coat=0.5)
    m_spir = make_mat("MaggotSpiracle", (0.52, 0.30, 0.22), roughness=0.28)
    build_segmented_maggot_mesh("MaggotBasic", length=0.56, max_radius=0.115, segments=11, bulge_depth=0.28, mat=m_flesh)
    # Paired curved chitinous mouth hooks
    for sx in [-1, 1]:
        add_tube(
            f"MouthHook_{sx}",
            [(sx * 0.012, -0.275, 0.062), (sx * 0.018, -0.300, 0.056), (sx * 0.010, -0.312, 0.042)],
            [0.010, 0.007, 0.002],
            segs=8,
            mat=m_hook,
        )
        add_uv_sphere(f"Spir_{sx}", 0.017, u_seg=10, v_seg=8, location=(sx * 0.025, 0.278, 0.070), mat=m_spir)
    export_glb("worm_basic.glb")

    # 2. Fat Plump Maggot (肥蛆 — heavy glistening folds & fleshy creases)
    clear_scene()
    m_fat = make_mat("FatMaggot", (0.94, 0.84, 0.72), roughness=0.18, coat=0.72)
    m_crease = make_mat("FatSpots", (0.76, 0.62, 0.52), roughness=0.24, coat=0.55)
    m_fat_hook = make_mat("FatHookMat", (0.16, 0.09, 0.08), roughness=0.28)
    build_segmented_maggot_mesh("MaggotFat", length=0.78, max_radius=0.215, segments=9, bulge_depth=0.32, rear_swell=0.24, lumpy_seed=19, lumpy_amp=0.26, mat=m_fat)
    for sx in [-1, 1]:
        add_tube(
            f"FatHook_{sx}",
            [(sx * 0.020, -0.382, 0.102), (sx * 0.028, -0.415, 0.092), (sx * 0.016, -0.430, 0.070)],
            [0.015, 0.010, 0.003],
            segs=8,
            mat=m_fat_hook,
        )
    for idx, (px, py, pz, pr) in enumerate([
        (0.125, -0.05, 0.24, 0.062),
        (-0.135, 0.14, 0.25, 0.068),
        (0.065, 0.22, 0.285, 0.056),
        (-0.080, -0.14, 0.22, 0.050),
    ]):
        add_uv_sphere(f"FatFold_{idx}", pr, u_seg=12, v_seg=8, scale=(1.22, 1.0, 0.72), location=(px, py, pz), mat=m_crease)
    export_glb("worm_fat.glb")

    # 3. Jumper Maggot (跳蛆 — high-energy arched springy larva with amber chitin stripes)
    clear_scene()
    m_jump = make_mat("JumpMaggot", (0.95, 0.88, 0.46), roughness=0.16, coat=0.80)
    m_stripe = make_mat("JumpStripe", (0.78, 0.42, 0.10), roughness=0.24, coat=0.65)
    m_jhook = make_mat("JumpHook", (0.18, 0.10, 0.06), roughness=0.25)
    build_segmented_maggot_mesh("MaggotJump", length=0.64, max_radius=0.105, segments=12, bulge_depth=0.30, arch_height=0.15, mat=m_jump)
    for k in range(5):
        t = 0.20 + k * 0.15
        y = (t - 0.5) * 0.64
        z = 0.11 + 0.15 * math.sin(t * math.pi)
        add_torus(f"JBand_{k}", 0.088, 0.016, seg_maj=16, seg_min=8, location=(0, y, z), rotation=(math.pi / 2, 0, 0), mat=m_stripe)
    for sx in [-1, 1]:
        add_tube(f"JHook_{sx}", [(sx * 0.012, -0.315, 0.06), (sx * 0.018, -0.345, 0.05)], [0.009, 0.003], segs=8, mat=m_jhook)
    export_glb("worm_jumper.glb")

    # 4. Stink Maggot (臭蛆 — toxic bioluminescent pustules with dark rim rings)
    clear_scene()
    m_stink = make_mat("StinkBody", (0.58, 0.74, 0.44), roughness=0.15, coat=0.85)
    m_sac = make_mat("StinkSac", (0.44, 0.94, 0.22), roughness=0.10, emission=(0.38, 0.90, 0.16), emission_strength=0.95, coat=0.92)
    m_rim = make_mat("StinkRim", (0.30, 0.44, 0.22), roughness=0.32)
    build_segmented_maggot_mesh("MaggotStink", length=0.68, max_radius=0.14, segments=10, bulge_depth=0.26, rear_swell=0.46, mat=m_stink)
    sac_specs = [
        (0.00, 0.10, 0.34, 0.095),
        (-0.15, 0.06, 0.27, 0.072),
        (0.15, 0.14, 0.28, 0.076),
        (0.02, -0.10, 0.27, 0.062),
        (-0.08, 0.22, 0.31, 0.060),
    ]
    sacs = []
    for idx, (sx, sy, sz, sr) in enumerate(sac_specs):
        sacs.append(add_uv_sphere(f"StinkSac_{idx}", sr, u_seg=14, v_seg=10, location=(sx, sy, sz), mat=m_sac))
        sacs.append(add_torus(f"StinkRim_{idx}", sr * 0.85, sr * 0.16, seg_maj=14, seg_min=6, location=(sx, sy, sz - sr * 0.45), mat=m_rim))
    join_objects(sacs, "StinkSacs")
    export_glb("worm_stink.glb")
