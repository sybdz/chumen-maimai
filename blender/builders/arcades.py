"""
Hero Arcade Cabinet Builders for 《出门打舞萌》:
- arcade_maimai.glb (STAR ASSET: Ultra-detailed maimai DX "洗衣机" cabinet with
  curved pod shell, 8 contoured arc-buttons, multi-layer rhythm screen, Aime reader,
  headphone jack, side neon wings & luminous DX Prism marquee!)
- arcade_claw.glb (Pastel claw machine with 3-prong mechanical claw & cute sculpted plushies)
- arcade_racer.glb (Seated arcade racer with bucket seat, steering wheel, shifter, pedals & spoiler)
- arcade_rhythm.glb (Taiko rhythm arcade cabinet with rimmed drums, bachi sticks & festive lanterns)
"""

import math
from .core import (
    clear_scene,
    make_mat,
    add_box,
    add_cylinder,
    add_uv_sphere,
    add_capsule,
    add_torus,
    add_ring_wedge,
    join_objects,
    export_glb,
)


def generate_arcade_maimai():
    clear_scene()
    m_white = make_mat("MaiWhite", (0.96, 0.98, 1.0), roughness=0.14, coat=0.88)
    m_pearl = make_mat("MaiPearl", (0.90, 0.94, 0.99), roughness=0.18, coat=0.75)
    m_cyan = make_mat("MaiCyan", (0.14, 0.78, 0.99), roughness=0.18, coat=0.78)
    m_blue = make_mat("MaiBlue", (0.12, 0.44, 0.88), roughness=0.22, coat=0.70)
    m_pink = make_mat("MaiPink", (1.0, 0.32, 0.68), roughness=0.20, emission=(1.0, 0.30, 0.66), emission_strength=1.45)
    m_gold = make_mat("MaiGold", (1.0, 0.82, 0.16), roughness=0.18, emission=(1.0, 0.78, 0.12), emission_strength=1.55)
    m_dark = make_mat("MaiDark", (0.12, 0.14, 0.20), roughness=0.45)
    m_metal = make_mat("MaiMetal", (0.76, 0.80, 0.86), roughness=0.22, metallic=0.88)
    m_screen = make_mat("MaiScreen", (0.08, 0.18, 0.36), roughness=0.06, emission=(0.14, 0.38, 0.72), emission_strength=1.45, coat=0.95)
    m_ring_led = make_mat("MaiRingLED", (0.34, 0.94, 1.0), roughness=0.10, emission=(0.28, 0.94, 1.0), emission_strength=2.6)
    m_btn = make_mat("MaiBtn", (0.97, 0.99, 1.0), roughness=0.12, emission=(0.74, 0.95, 1.0), emission_strength=1.25, coat=0.85)
    m_marquee = make_mat("MaiMarquee", (0.24, 0.84, 1.0), roughness=0.14, emission=(0.34, 0.88, 1.0), emission_strength=2.1)
    m_pad = make_mat("MaiFootPad", (0.18, 0.20, 0.26), roughness=0.76)

    parts = [
        # Non-slip foot platform with beveled border & glowing cyan/pink underglow strips
        add_box("FootPlatform", (1.20, 0.66, 0.08), location=(0, -0.68, 0.04), mat=m_pad, bevel=0.025),
        add_box("FootInnerMat", (1.02, 0.48, 0.02), location=(0, -0.66, 0.082), mat=m_dark, bevel=0.008),
        add_box("FootEdgeLED", (1.16, 0.05, 0.036), location=(0, -1.00, 0.048), mat=m_ring_led),
        add_box("FootSideLEDL", (0.04, 0.56, 0.036), location=(-0.60, -0.68, 0.048), mat=m_pink),
        add_box("FootSideLEDR", (0.04, 0.56, 0.036), location=(0.60, -0.68, 0.048), mat=m_pink),

        # Lower pedestal with recessed maintenance door & cyan aero accent
        add_box("LowerPedestal", (1.16, 0.94, 0.78), location=(0, 0.06, 0.40), mat=m_white, bevel=0.09, bevel_segs=3, smooth=True),
        add_box("LowerAccent", (1.20, 0.20, 0.58), location=(0, -0.36, 0.40), mat=m_cyan, bevel=0.05, smooth=True),
        add_box("LowerServiceDoor", (0.58, 0.04, 0.46), location=(0, -0.45, 0.36), mat=m_pearl, bevel=0.015),
        add_cylinder("ServiceLock", 0.018, 0.018, 0.03, segments=10, location=(0.20, -0.47, 0.42), rotation=(math.pi / 2, 0, 0), mat=m_metal),

        # Iconic rounded glossy "washing machine" upper cabinet pod
        add_box("UpperCabinet", (1.26, 0.98, 1.30), location=(0, 0.08, 1.38), mat=m_white, bevel=0.22, bevel_segs=4, smooth=True),
        add_box("RearVentPack", (0.96, 0.14, 0.92), location=(0, 0.56, 1.32), mat=m_dark, bevel=0.04),

        # Sculpted cyan aero side wings + vertical glowing LED lightbars
        add_box("SideWingL", (0.12, 0.84, 1.24), location=(-0.61, 0.02, 1.38), mat=m_cyan, bevel=0.055, smooth=True),
        add_box("SideWingR", (0.12, 0.84, 1.24), location=(0.61, 0.02, 1.38), mat=m_cyan, bevel=0.055, smooth=True),
        add_box("SideLEDL", (0.045, 0.06, 0.96), location=(-0.64, -0.36, 1.38), mat=m_ring_led, bevel=0.01),
        add_box("SideLEDR", (0.045, 0.06, 0.96), location=(0.64, -0.36, 1.38), mat=m_ring_led, bevel=0.01),

        # Tilted Circular Washing-Machine Bezel Assembly (facing -Y)
        add_cylinder("OuterBezel", 0.56, 0.58, 0.19, segments=40, location=(0, -0.40, 1.40), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_white, bevel=0.025),
        add_cylinder("InnerBezelDark", 0.505, 0.505, 0.16, segments=40, location=(0, -0.425, 1.402), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_dark),
        add_torus("BezelOuterNeon", 0.535, 0.016, seg_maj=40, seg_min=10, location=(0, -0.488, 1.407), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_ring_led),
        add_torus("BezelInnerNeon", 0.435, 0.014, seg_maj=40, seg_min=10, location=(0, -0.496, 1.408), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_pink),

        # Glossy Circular Touch LCD Screen + Rich Rhythm Chart Graphics!
        add_cylinder("CircleScreen", 0.42, 0.42, 0.05, segments=40, location=(0, -0.478, 1.405), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_screen),
        add_torus("ScreenJudgeRing", 0.355, 0.011, seg_maj=40, seg_min=8, location=(0, -0.505, 1.408), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_gold),
        add_torus("ScreenInnerGuide", 0.15, 0.008, seg_maj=28, seg_min=8, location=(0, -0.505, 1.408), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_ring_led),
        # Pink TAP note, Cyan SLIDE star ring, Gold EX note right on screen!
        add_torus("NoteTap1", 0.055, 0.014, seg_maj=18, seg_min=8, location=(-0.15, -0.508, 1.56), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_pink),
        add_torus("NoteTap2", 0.055, 0.014, seg_maj=18, seg_min=8, location=(0.19, -0.506, 1.46), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_ring_led),
        add_torus("NoteBreak", 0.062, 0.016, seg_maj=18, seg_min=8, location=(-0.08, -0.504, 1.24), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_gold),
        add_torus("SlideArc", 0.25, 0.012, seg_maj=20, seg_min=6, location=(0, -0.506, 1.408), rotation=(math.pi / 2 + 0.10, 0, 0), arc_start=0.4, arc_end=2.1, mat=m_ring_led),

        # Front control console: Aime/QR Card Reader, Headphone Jack, Coin Slot & Return
        add_box("ControlShelf", (1.02, 0.26, 0.13), location=(0, -0.49, 0.81), mat=m_dark, bevel=0.03),
        add_box("CardReaderBase", (0.26, 0.19, 0.05), location=(0.24, -0.53, 0.89), rotation=(0.32, 0, 0), mat=m_blue, bevel=0.015),
        add_box("CardReaderPad", (0.20, 0.13, 0.025), location=(0.24, -0.54, 0.915), rotation=(0.32, 0, 0), mat=m_ring_led, bevel=0.008),
        add_cylinder("HeadphoneJack", 0.024, 0.024, 0.03, segments=12, location=(-0.02, -0.61, 0.82), rotation=(math.pi / 2, 0, 0), mat=m_metal),
        add_box("CoinMech", (0.16, 0.09, 0.18), location=(-0.29, -0.51, 0.72), mat=m_dark, bevel=0.015),
        add_box("CoinSlotGlow", (0.045, 0.10, 0.085), location=(-0.29, -0.52, 0.74), mat=m_gold),
        add_box("CoinReturn", (0.07, 0.08, 0.06), location=(-0.29, -0.51, 0.65), mat=m_metal, bevel=0.008),

        # Upper Camera Bar + Dual Sculpted Speaker Pods with Acoustic Grilles
        add_box("CameraBar", (0.50, 0.16, 0.11), location=(0, -0.43, 2.02), mat=m_dark, bevel=0.025),
        add_cylinder("CamRing", 0.044, 0.044, 0.05, segments=16, location=(0, -0.50, 2.02), rotation=(math.pi / 2, 0, 0), mat=m_metal),
        add_cylinder("CamLens", 0.028, 0.028, 0.06, segments=16, location=(0, -0.51, 2.02), rotation=(math.pi / 2, 0, 0), mat=m_ring_led),
        add_uv_sphere("SpkPodL", 0.13, u_seg=18, v_seg=12, location=(-0.45, -0.34, 1.98), mat=m_cyan),
        add_cylinder("SpkGrilleL", 0.095, 0.095, 0.04, segments=18, location=(-0.45, -0.45, 1.98), rotation=(math.pi / 2, 0, 0), mat=m_dark),
        add_uv_sphere("SpkPodR", 0.13, u_seg=18, v_seg=12, location=(0.45, -0.34, 1.98), mat=m_cyan),
        add_cylinder("SpkGrilleR", 0.095, 0.095, 0.04, segments=18, location=(0.45, -0.45, 1.98), rotation=(math.pi / 2, 0, 0), mat=m_dark),

        # Luminous DX Prism Marquee Header
        add_box("MarqueeFrame", (1.26, 0.26, 0.38), location=(0, -0.18, 2.25), mat=m_white, bevel=0.07, bevel_segs=3, smooth=True),
        add_box("MarqueeGlow", (1.10, 0.08, 0.25), location=(0, -0.30, 2.25), mat=m_marquee, bevel=0.02),
        add_box("MarqueePinkDX", (0.30, 0.095, 0.16), location=(0.32, -0.31, 2.25), mat=m_pink, bevel=0.025),
        add_box("MarqueeGoldStar", (0.14, 0.10, 0.14), location=(-0.38, -0.31, 2.25), rotation=(0, math.pi / 4, 0), mat=m_gold, bevel=0.015),
    ]

    # Exact 8 contoured curved trapezoidal arc-buttons hugging the bezel ring!
    tilt = 0.10
    center_y = -0.502
    center_z = 1.408
    for k in range(8):
        ang_center = math.radians(22.5 + k * 45.0)
        # Curved wedge in XY plane rotated onto the tilted screen plane
        parts.append(
            add_ring_wedge(
                f"MaiBtn_{k+1}",
                r_inner=0.448,
                r_outer=0.525,
                thickness=0.048,
                ang_start=ang_center - math.radians(15.5),
                ang_end=ang_center + math.radians(15.5),
                segs=8,
                location=(0, center_y, center_z),
                rotation=(math.pi / 2 + tilt, 0, 0),
                mat=m_btn,
                bevel=0.008,
            )
        )

    join_objects(parts, "ArcadeMaimaiDX")
    export_glb("arcade_maimai.glb")


def _build_plushie(prefix, loc, mat_body, mat_snout, mat_eye):
    px, py, pz = loc
    return [
        add_uv_sphere(f"{prefix}_Body", 0.11, u_seg=14, v_seg=10, scale=(1.0, 0.92, 1.08), location=(px, py, pz), mat=mat_body),
        add_uv_sphere(f"{prefix}_EarL", 0.042, u_seg=10, v_seg=8, location=(px - 0.075, py, pz + 0.09), mat=mat_body),
        add_uv_sphere(f"{prefix}_EarR", 0.042, u_seg=10, v_seg=8, location=(px + 0.075, py, pz + 0.09), mat=mat_body),
        add_uv_sphere(f"{prefix}_Snout", 0.040, u_seg=10, v_seg=8, scale=(1.1, 0.7, 0.85), location=(px, py - 0.095, pz - 0.01), mat=mat_snout),
        add_uv_sphere(f"{prefix}_EyeL", 0.014, u_seg=8, v_seg=6, location=(px - 0.042, py - 0.095, pz + 0.03), mat=mat_eye),
        add_uv_sphere(f"{prefix}_EyeR", 0.014, u_seg=8, v_seg=6, location=(px + 0.042, py - 0.095, pz + 0.03), mat=mat_eye),
    ]


def generate_other_arcades():
    # 1. Detailed Claw Machine (抓娃娃机)
    clear_scene()
    m_pink = make_mat("ClawPink", (0.96, 0.44, 0.64), roughness=0.24, coat=0.68)
    m_white = make_mat("ClawWhite", (0.96, 0.97, 0.99), roughness=0.20, coat=0.60)
    m_glow = make_mat("ClawGlow", (1.0, 0.95, 0.84), roughness=0.14, emission=(1.0, 0.92, 0.76), emission_strength=1.4)
    m_neon = make_mat("ClawNeon", (1.0, 0.40, 0.76), roughness=0.14, emission=(1.0, 0.36, 0.74), emission_strength=1.8)
    m_dark = make_mat("ClawDark", (0.14, 0.15, 0.18), roughness=0.48)
    m_steel = make_mat("ClawSteel", (0.82, 0.84, 0.88), roughness=0.20, metallic=0.90)
    m_cream = make_mat("PlushSnout", (0.98, 0.95, 0.88), roughness=0.88)
    m_eye = make_mat("PlushEye", (0.08, 0.08, 0.10), roughness=0.15)
    plush_mats = [
        make_mat("PlushYellow", (0.98, 0.82, 0.30), roughness=0.88),
        make_mat("PlushSky", (0.40, 0.82, 0.98), roughness=0.88),
        make_mat("PlushPeach", (0.98, 0.58, 0.68), roughness=0.88),
    ]
    parts = [
        add_box("Lower", (0.96, 0.92, 0.92), location=(0, 0, 0.46), mat=m_pink, bevel=0.04, smooth=True),
        add_box("LowerTrim", (0.98, 0.94, 0.07), location=(0, 0, 0.92), mat=m_white, bevel=0.02),
        add_box("TopCap", (0.98, 0.94, 0.26), location=(0, 0, 2.04), mat=m_pink, bevel=0.04, smooth=True),
        add_box("TopLight", (0.86, 0.08, 0.15), location=(0, -0.46, 2.04), mat=m_glow, bevel=0.02),
        add_box("TopNeon", (0.90, 0.05, 0.03), location=(0, -0.47, 1.92), mat=m_neon),
        # 4 corner frames + backlit mirror back wall
        add_box("PostFL", (0.075, 0.075, 1.04), location=(-0.44, -0.42, 1.43), mat=m_white, bevel=0.015),
        add_box("PostFR", (0.075, 0.075, 1.04), location=(0.44, -0.42, 1.43), mat=m_white, bevel=0.015),
        add_box("PostBL", (0.075, 0.075, 1.04), location=(-0.44, 0.42, 1.43), mat=m_white, bevel=0.015),
        add_box("PostBR", (0.075, 0.075, 1.04), location=(0.44, 0.42, 1.43), mat=m_white, bevel=0.015),
        add_box("BackWall", (0.86, 0.05, 1.02), location=(0, 0.42, 1.43), mat=m_glow),
        # Gantry rails + 3-prong mechanical claw
        add_cylinder("RailX", 0.016, 0.016, 0.82, segments=10, location=(0, 0, 1.86), rotation=(0, math.pi / 2, 0), mat=m_steel),
        add_box("Trolley", (0.14, 0.14, 0.08), location=(0.05, 0, 1.85), mat=m_steel, bevel=0.015),
        add_cylinder("ClawRod", 0.018, 0.018, 0.30, segments=10, location=(0.05, 0, 1.68), mat=m_steel),
        add_uv_sphere("ClawHub", 0.055, location=(0.05, 0, 1.53), mat=m_steel),
        # Control console + joystick + drop button + prize chute
        add_box("CtrlBox", (0.94, 0.26, 0.12), location=(0, -0.53, 0.92), mat=m_white, bevel=0.025),
        add_cylinder("JoyStem", 0.012, 0.012, 0.10, segments=8, location=(-0.18, -0.54, 1.00), mat=m_steel),
        add_uv_sphere("JoyBall", 0.038, location=(-0.18, -0.54, 1.06), mat=m_pink),
        add_cylinder("DropBtn", 0.036, 0.036, 0.035, segments=14, location=(0.14, -0.54, 0.99), mat=m_neon),
        add_box("PrizeChute", (0.36, 0.09, 0.38), location=(-0.22, -0.45, 0.40), mat=m_dark, bevel=0.02),
        add_box("ChuteFlap", (0.30, 0.03, 0.30), location=(-0.22, -0.48, 0.40), mat=m_steel, bevel=0.01),
    ]
    for k in range(3):
        a = (k / 3.0) * math.pi * 2.0
        parts.append(
            add_capsule(
                f"Prong_{k}",
                0.012,
                0.15,
                segs=8,
                location=(0.05 + math.cos(a) * 0.055, math.sin(a) * 0.055, 1.44),
                rotation=(math.sin(a) * 0.45, -math.cos(a) * 0.45, 0),
                mat=m_steel,
            )
        )
    for i, pos in enumerate([(-0.20, 0.06, 1.04), (0.17, 0.12, 1.05), (0.0, -0.10, 1.04), (0.24, -0.12, 1.04), (-0.06, 0.16, 1.18)]):
        parts.extend(_build_plushie(f"Plush_{i}", pos, plush_mats[i % 3], m_cream, m_eye))
    join_objects(parts, "ArcadeClaw")
    export_glb("arcade_claw.glb")

    # 2. Seated Arcade Racer (坐式赛车街机)
    clear_scene()
    m_red = make_mat("RacerRed", (0.90, 0.16, 0.16), roughness=0.20, metallic=0.25, coat=0.80)
    m_dark = make_mat("RacerDark", (0.11, 0.12, 0.15), roughness=0.48)
    m_steel = make_mat("RacerSteel", (0.78, 0.80, 0.84), roughness=0.22, metallic=0.88)
    m_scr = make_mat("RacerScr", (0.98, 0.56, 0.16), roughness=0.10, emission=(0.98, 0.52, 0.14), emission_strength=1.45)
    m_neon = make_mat("RacerNeon", (0.14, 0.90, 1.0), roughness=0.12, emission=(0.14, 0.90, 1.0), emission_strength=2.1)
    parts = [
        add_box("BaseDeck", (1.08, 2.06, 0.14), location=(0, 0, 0.07), mat=m_dark, bevel=0.025),
        add_box("DeckLEDL", (0.04, 1.94, 0.04), location=(-0.54, 0, 0.08), mat=m_neon),
        add_box("DeckLEDR", (0.04, 1.94, 0.04), location=(0.54, 0, 0.08), mat=m_neon),
        add_box("FrontCab", (1.04, 0.94, 1.72), location=(0, 0.56, 0.98), mat=m_red, bevel=0.09, bevel_segs=3, smooth=True),
        add_box("ScreenBezel", (0.94, 0.08, 0.64), location=(0, 0.09, 1.24), mat=m_dark, bevel=0.02),
        add_box("Screen", (0.86, 0.06, 0.56), location=(0, 0.07, 1.24), mat=m_scr),
        add_box("Marquee", (0.98, 0.18, 0.24), location=(0, 0.14, 1.92), mat=m_neon, bevel=0.03),
        add_box("Dash", (0.94, 0.38, 0.34), location=(0, -0.02, 0.78), mat=m_dark, bevel=0.04),
        # Steering wheel + spokes + gear shifter + pedals
        add_torus("Wheel", 0.16, 0.026, seg_maj=20, seg_min=8, location=(0, -0.22, 0.92), rotation=(math.pi / 2 - 0.35, 0, 0), mat=m_dark),
        add_cylinder("WheelHub", 0.045, 0.045, 0.05, segments=12, location=(0, -0.22, 0.92), rotation=(math.pi / 2 - 0.35, 0, 0), mat=m_red),
        add_cylinder("ShifterRod", 0.014, 0.014, 0.20, segments=8, location=(0.32, -0.22, 0.84), rotation=(0.15, 0, 0), mat=m_steel),
        add_uv_sphere("ShiftKnob", 0.035, location=(0.32, -0.24, 0.95), mat=m_red),
        add_box("PedalGas", (0.08, 0.04, 0.18), location=(0.14, 0.02, 0.26), rotation=(-0.45, 0, 0), mat=m_steel),
        add_box("PedalBrake", (0.10, 0.04, 0.14), location=(-0.06, 0.02, 0.26), rotation=(-0.45, 0, 0), mat=m_steel),
        # Bolstered bucket racing seat + rear wing
        add_box("SeatBase", (0.60, 0.56, 0.22), location=(0, -0.68, 0.34), mat=m_dark, bevel=0.045),
        add_box("SeatBack", (0.58, 0.16, 0.86), location=(0, -0.92, 0.82), rotation=(-0.18, 0, 0), mat=m_red, bevel=0.055, smooth=True),
        add_box("SeatBolsterL", (0.12, 0.24, 0.68), location=(-0.28, -0.84, 0.78), rotation=(-0.18, 0, 0), mat=m_dark, bevel=0.04),
        add_box("SeatBolsterR", (0.12, 0.24, 0.68), location=(0.28, -0.84, 0.78), rotation=(-0.18, 0, 0), mat=m_dark, bevel=0.04),
        add_box("RearSpoiler", (0.92, 0.18, 0.05), location=(0, -1.04, 1.32), mat=m_red, bevel=0.015),
    ]
    join_objects(parts, "ArcadeRacer")
    export_glb("arcade_racer.glb")

    # 3. Taiko Rhythm Cabinet (太鼓达人音游框体)
    clear_scene()
    m_yel = make_mat("RhyYellow", (0.98, 0.74, 0.12), roughness=0.24, coat=0.60)
    m_red = make_mat("RhyRed", (0.92, 0.22, 0.18), roughness=0.26, coat=0.60)
    m_dark = make_mat("RhyDark", (0.14, 0.14, 0.18), roughness=0.52)
    m_drum = make_mat("DrumSkin", (0.97, 0.93, 0.84), roughness=0.42)
    m_wood = make_mat("BachiWood", (0.82, 0.66, 0.42), roughness=0.55)
    m_scr = make_mat("RhyScr", (0.22, 0.84, 0.98), roughness=0.10, emission=(0.22, 0.80, 0.98), emission_strength=1.45)
    m_lantern = make_mat("RhyLantern", (1.0, 0.42, 0.22), roughness=0.22, emission=(1.0, 0.36, 0.16), emission_strength=1.5)
    parts = [
        add_box("Body", (1.28, 0.88, 1.98), location=(0, 0.10, 0.99), mat=m_yel, bevel=0.07, smooth=True),
        add_box("Header", (1.34, 0.30, 0.34), location=(0, -0.18, 2.08), mat=m_red, bevel=0.05, smooth=True),
        add_uv_sphere("LanternL", 0.13, u_seg=14, v_seg=10, scale=(1.0, 1.0, 1.2), location=(-0.56, -0.34, 2.08), mat=m_lantern),
        add_uv_sphere("LanternR", 0.13, u_seg=14, v_seg=10, scale=(1.0, 1.0, 1.2), location=(0.56, -0.34, 2.08), mat=m_lantern),
        add_box("ScreenBezel", (1.10, 0.08, 0.70), location=(0, -0.34, 1.44), mat=m_dark, bevel=0.02),
        add_box("Screen", (1.02, 0.06, 0.62), location=(0, -0.36, 1.44), mat=m_scr),
        add_box("DrumStand", (1.20, 0.58, 0.74), location=(0, -0.52, 0.37), mat=m_red, bevel=0.05, smooth=True),
    ]
    for sx in [-0.32, 0.32]:
        parts.append(add_cylinder(f"DrumRim_{sx}", 0.265, 0.265, 0.18, segments=24, location=(sx, -0.56, 0.87), rotation=(0.45, 0, 0), mat=m_red))
        parts.append(add_cylinder(f"DrumSkin_{sx}", 0.235, 0.235, 0.21, segments=24, location=(sx, -0.56, 0.88), rotation=(0.45, 0, 0), mat=m_drum))
        # Pair of wooden bachi drumsticks!
        parts.append(add_cylinder(f"Bachi1_{sx}", 0.014, 0.011, 0.34, segments=10, location=(sx - 0.16, -0.78, 0.72), rotation=(0.2, 0.25, 0), mat=m_wood))
        parts.append(add_cylinder(f"Bachi2_{sx}", 0.014, 0.011, 0.34, segments=10, location=(sx + 0.16, -0.78, 0.72), rotation=(0.2, -0.25, 0), mat=m_wood))
    join_objects(parts, "ArcadeRhythm")
    export_glb("arcade_rhythm.glb")
