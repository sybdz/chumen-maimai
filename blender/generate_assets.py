"""
Detailed 3D Asset Generator for 《出门打舞萌》
Runs headless in Blender 4.0+:
    blender -b -P blender/generate_assets.py

Coordinate convention:
    Blender Z-up -> glTF Y-up (export_yup=True)
    Blender +X -> Three.js +X
    Blender +Z -> Three.js +Y (Up)
    Blender -Y -> Three.js +Z (Forward at Three.js rotation.y = 0)
"""

import bpy
import bmesh
import math
import os
import random
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


# ---------------------------------------------------------------------------
# Core Scene, Material & Geometry Helpers
# ---------------------------------------------------------------------------

def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(
    name,
    color,
    roughness=0.55,
    metallic=0.0,
    emission=None,
    emission_strength=0.0,
    alpha=1.0,
    coat=0.0,
):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = None
    for node in nt.nodes:
        if node.type == 'BSDF_PRINCIPLED':
            bsdf = node
            break
    if bsdf is None:
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')

    r, g, b = color
    bsdf.inputs['Base Color'].default_value = (r, g, b, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic

    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = coat
    elif 'Clearcoat' in bsdf.inputs:
        bsdf.inputs['Clearcoat'].default_value = coat

    if emission is not None and emission_strength > 0.0:
        er, eg, eb = emission
        if 'Emission Color' in bsdf.inputs:
            bsdf.inputs['Emission Color'].default_value = (er, eg, eb, 1.0)
            bsdf.inputs['Emission Strength'].default_value = emission_strength
        elif 'Emission' in bsdf.inputs:
            bsdf.inputs['Emission'].default_value = (er, eg, eb, 1.0)

    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'

    return mat


def set_smooth(obj, smooth=True):
    if obj.type != 'MESH':
        return
    for p in obj.data.polygons:
        p.use_smooth = smooth


def create_mesh_obj(name, bm, mat=None, smooth=False, location=(0, 0, 0), rotation=(0, 0, 0)):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.location = location
    obj.rotation_euler = rotation
    if mat is not None:
        if isinstance(mat, list):
            for m in mat:
                obj.data.materials.append(m)
        else:
            obj.data.materials.append(mat)
    set_smooth(obj, smooth)
    return obj


def add_box(name, size, location=(0, 0, 0), rotation=(0, 0, 0), mat=None, bevel=0.0, bevel_segs=2, smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=bevel_segs, affect='EDGES', clamp_overlap=True)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_cylinder(name, radius1, radius2, depth, segments=16, location=(0, 0, 0), rotation=(0, 0, 0), mat=None, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=segments,
        radius1=radius1,
        radius2=radius2,
        depth=depth,
    )
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_uv_sphere(name, radius, u_seg=18, v_seg=12, scale=(1, 1, 1), location=(0, 0, 0), rotation=(0, 0, 0), mat=None, smooth=True):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_ico_sphere(name, radius, subdiv=2, scale=(1, 1, 1), location=(0, 0, 0), rotation=(0, 0, 0), mat=None, smooth=False):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_capsule(name, radius, height, segs=16, rings=6, location=(0, 0, 0), rotation=(0, 0, 0), mat=None, smooth=True):
    """Smooth rounded capsule along Z axis, total height = height (cylinder + 2 hemispheres)."""
    bm = bmesh.new()
    cyl_h = max(0.002, height - 2.0 * radius)
    half_c = cyl_h * 0.5
    profile = []
    # Bottom hemisphere
    for i in range(rings + 1):
        a = -math.pi * 0.5 + (i / rings) * (math.pi * 0.5)
        r = max(0.0005, math.cos(a) * radius)
        z = -half_c + math.sin(a) * radius
        profile.append((r, z))
    # Top hemisphere
    for i in range(rings + 1):
        a = (i / rings) * (math.pi * 0.5)
        r = max(0.0005, math.cos(a) * radius)
        z = half_c + math.sin(a) * radius
        profile.append((r, z))

    ring_verts = []
    for r, z in profile:
        rv = []
        for j in range(segs):
            ang = (j / segs) * math.pi * 2.0
            rv.append(bm.verts.new((math.cos(ang) * r, math.sin(ang) * r, z)))
        ring_verts.append(rv)

    for i in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[i], ring_verts[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_lathe(name, profile_rz, segs=20, location=(0, 0, 0), rotation=(0, 0, 0), mat=None, smooth=True, cap_bottom=True, cap_top=True):
    """Revolves list of (radius, z) around Z axis."""
    bm = bmesh.new()
    rings = []
    for r, z in profile_rz:
        rv = []
        rr = max(0.0004, r)
        for j in range(segs):
            ang = (j / segs) * math.pi * 2.0
            rv.append(bm.verts.new((math.cos(ang) * rr, math.sin(ang) * rr, z)))
        rings.append(rv)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    if cap_bottom and profile_rz[0][0] > 0.002:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top and profile_rz[-1][0] > 0.002:
        bm.faces.new(rings[-1])

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_tube(name, points, radii, segs=12, mat=None, smooth=True, cap_ends=True):
    """Lofts a smooth tubular mesh along a 3D polyline with per-point radii."""
    bm = bmesh.new()
    n = len(points)
    rings = []
    prev_up = Vector((0, 0, 1))
    for i in range(n):
        p = Vector(points[i])
        if i == 0:
            tangent = (Vector(points[1]) - p).normalized()
        elif i == n - 1:
            tangent = (p - Vector(points[n - 2])).normalized()
        else:
            tangent = (Vector(points[i + 1]) - Vector(points[i - 1])).normalized()
        if tangent.length < 1e-5:
            tangent = Vector((0, 0, 1))
        if abs(tangent.dot(prev_up)) > 0.96:
            ref = Vector((1, 0, 0)) if abs(tangent.x) < 0.8 else Vector((0, 1, 0))
        else:
            ref = prev_up
        side = tangent.cross(ref).normalized()
        up = side.cross(tangent).normalized()
        prev_up = up

        rad = radii[i] if isinstance(radii, (list, tuple)) else radii
        rv = []
        for j in range(segs):
            ang = (j / segs) * math.pi * 2.0
            offset = (side * math.cos(ang) + up * math.sin(ang)) * rad
            rv.append(bm.verts.new(p + offset))
        rings.append(rv)

    for i in range(n - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    if cap_ends:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    return create_mesh_obj(name, bm, mat=mat, smooth=smooth)


def add_torus(name, r_major, r_minor, seg_maj=28, seg_min=10, location=(0, 0, 0), rotation=(0, 0, 0), mat=None, smooth=True):
    bm = bmesh.new()
    rings = []
    for i in range(seg_maj):
        a = (i / seg_maj) * math.pi * 2.0
        ca, sa = math.cos(a), math.sin(a)
        rv = []
        for j in range(seg_min):
            b = (j / seg_min) * math.pi * 2.0
            rr = r_major + r_minor * math.cos(b)
            z = r_minor * math.sin(b)
            rv.append(bm.verts.new((rr * ca, rr * sa, z)))
        rings.append(rv)
    for i in range(seg_maj):
        inext = (i + 1) % seg_maj
        r0, r1 = rings[i], rings[inext]
        for j in range(seg_min):
            jnext = (j + 1) % seg_min
            bm.faces.new((r0[j], r1[j], r1[jnext], r0[jnext]))
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_empty(name, location=(0, 0, 0)):
    emp = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(emp)
    emp.location = location
    return emp


def parent_keep_local(child, parent, local_pos=None):
    child.parent = parent
    if local_pos is not None:
        child.location = local_pos


def join_objects(objs, new_name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    res = bpy.context.view_layer.objects.active
    res.name = new_name
    return res


def export_glb(filename):
    filepath = os.path.join(OUT_DIR, filename)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=True,
    )
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[EXPORTED] {filename} ({size_kb:.1f} KB)")


# ---------------------------------------------------------------------------
# 1. PROTAGONIST (Detailed Pajamas + Nightcap + Slippers + Toggleable Gas Mask)
# ---------------------------------------------------------------------------

def generate_player():
    clear_scene()

    # Materials: soft cotton striped pajamas, cozy nightcap, warm skin, slippers, industrial gas mask
    m_skin = make_mat("Skin", (0.91, 0.77, 0.67), roughness=0.56)
    m_blush = make_mat("SkinWarm", (0.86, 0.65, 0.58), roughness=0.62)
    m_eye_w = make_mat("EyeWhite", (0.96, 0.96, 0.95), roughness=0.2)
    m_pupil = make_mat("Pupil", (0.07, 0.08, 0.11), roughness=0.14)
    m_hair = make_mat("Hair", (0.12, 0.11, 0.14), roughness=0.72)

    m_pj_main = make_mat("PajamaBase", (0.56, 0.73, 0.87), roughness=0.84)
    m_pj_stripe = make_mat("PajamaStripe", (0.93, 0.95, 0.97), roughness=0.84)
    m_pj_trim = make_mat("PajamaTrim", (0.28, 0.44, 0.62), roughness=0.78)
    m_button = make_mat("Button", (0.96, 0.94, 0.88), roughness=0.35)
    m_fluff = make_mat("CapFluff", (0.96, 0.96, 0.94), roughness=0.92)
    m_slipper = make_mat("Slipper", (0.86, 0.58, 0.36), roughness=0.82)
    m_sole = make_mat("SlipperSole", (0.26, 0.24, 0.24), roughness=0.88)
    m_sock = make_mat("Sock", (0.93, 0.92, 0.88), roughness=0.88)

    # Gas Mask materials
    m_gm_rubber = make_mat("GasMaskRubber", (0.14, 0.16, 0.17), roughness=0.58)
    m_gm_metal = make_mat("GasMaskMetal", (0.48, 0.52, 0.54), roughness=0.35, metallic=0.72)
    m_gm_lens = make_mat("GasMaskLens", (0.16, 0.36, 0.42), roughness=0.08, metallic=0.35, coat=0.9)
    m_gm_filter = make_mat("GasMaskFilter", (0.24, 0.34, 0.22), roughness=0.52)
    m_gm_accent = make_mat("GasMaskAccent", (0.88, 0.66, 0.14), roughness=0.4)

    root = add_empty("PlayerRoot", (0, 0, 0))
    body_pivot = add_empty("BodyPivot", (0, 0, 0.86))
    parent_keep_local(body_pivot, root)

    # --- Torso: Soft draped cotton pajama shirt ---
    torso_parts = []
    # Main tapered shirt body (lathed elliptical torso for organic silhouette!)
    bm_t = bmesh.new()
    rings_spec = [
        (0.00, 0.245, 0.145),
        (0.08, 0.235, 0.138),
        (0.20, 0.220, 0.132),
        (0.36, 0.232, 0.136),
        (0.50, 0.240, 0.130),
        (0.56, 0.195, 0.105),
        (0.59, 0.095, 0.085),
    ]
    t_segs = 24
    t_rings = []
    for rz, rx, ry in rings_spec:
        rv = []
        for j in range(t_segs):
            ang = (j / t_segs) * math.pi * 2.0
            # Subtle fabric ripple near bottom hem
            ripple = 1.0 + (0.03 * math.sin(ang * 5.0) if rz < 0.12 else 0.0)
            rv.append(bm_t.verts.new((math.cos(ang) * rx * ripple, math.sin(ang) * ry * ripple, rz)))
        t_rings.append(rv)
    for i in range(len(t_rings) - 1):
        r0, r1 = t_rings[i], t_rings[i + 1]
        for j in range(t_segs):
            jn = (j + 1) % t_segs
            bm_t.faces.new((r0[j], r0[jn], r1[jn], r1[j]))
    bm_t.faces.new(list(reversed(t_rings[0])))
    bm_t.faces.new(t_rings[-1])
    torso_parts.append(create_mesh_obj("PajamaShirt", bm_t, mat=m_pj_main, smooth=True))

    # Crisp vertical white pajama stripes wrapping front & back
    for sx in [-0.16, -0.09, 0.09, 0.16]:
        torso_parts.append(add_box(f"StripeF_{sx}", (0.022, 0.014, 0.50), location=(sx, -0.133, 0.26), mat=m_pj_stripe, bevel=0.004))
        torso_parts.append(add_box(f"StripeB_{sx}", (0.022, 0.014, 0.50), location=(sx, 0.132, 0.26), mat=m_pj_stripe, bevel=0.004))

    # Front button placket & piping trim
    torso_parts.append(add_box("Placket", (0.044, 0.018, 0.48), location=(0.0, -0.138, 0.25), mat=m_pj_stripe, bevel=0.005))
    torso_parts.append(add_box("PlacketEdge", (0.009, 0.020, 0.48), location=(0.022, -0.140, 0.25), mat=m_pj_trim))
    for bz in [0.10, 0.21, 0.32, 0.43]:
        torso_parts.append(add_cylinder(f"Btn_{bz}", 0.013, 0.013, 0.010, segments=12, location=(0.0, -0.150, bz), rotation=(math.pi / 2, 0, 0), mat=m_button))

    # Classic notched pajama fold-over collar with dark piping
    torso_parts.append(add_box("CollarL", (0.11, 0.032, 0.13), location=(-0.068, -0.128, 0.505), rotation=(0.18, 0.42, 0.12), mat=m_pj_stripe, bevel=0.008))
    torso_parts.append(add_box("CollarR", (0.11, 0.032, 0.13), location=(0.068, -0.128, 0.505), rotation=(0.18, -0.42, -0.12), mat=m_pj_stripe, bevel=0.008))
    torso_parts.append(add_torus("CollarNeck", 0.098, 0.022, seg_maj=20, seg_min=8, location=(0, 0.005, 0.565), mat=m_pj_trim))

    # Left chest pocket with dark trim piping
    torso_parts.append(add_box("Pocket", (0.095, 0.018, 0.105), location=(0.115, -0.138, 0.355), mat=m_pj_main, bevel=0.006))
    torso_parts.append(add_box("PocketTrim", (0.098, 0.020, 0.014), location=(0.115, -0.140, 0.405), mat=m_pj_trim))

    # Bottom hem piping & waist drawstring bow
    torso_parts.append(add_torus("HemTrim", 0.21, 0.014, seg_maj=24, seg_min=8, location=(0, 0, 0.01), mat=m_pj_trim))
    torso_parts.append(add_cylinder("DrawL", 0.009, 0.007, 0.13, segments=8, location=(-0.028, -0.148, -0.02), rotation=(0.12, 0.25, 0), mat=m_pj_stripe))
    torso_parts.append(add_cylinder("DrawR", 0.009, 0.007, 0.13, segments=8, location=(0.028, -0.148, -0.02), rotation=(0.12, -0.25, 0), mat=m_pj_stripe))

    # Inner V-neck skin glimpse
    torso_parts.append(add_cylinder("InnerNeckBase", 0.068, 0.072, 0.10, segments=14, location=(0, -0.01, 0.56), mat=m_skin))

    torso = join_objects(torso_parts, "Torso")
    parent_keep_local(torso, body_pivot)

    # --- Head Pivot + Detailed Face + Floppy Nightcap + Toggleable Gas Mask ---
    head_pivot = add_empty("HeadPivot", (0, -0.01, 0.60))
    parent_keep_local(head_pivot, body_pivot)

    head_parts = []
    # Neck
    head_parts.append(add_cylinder("Neck", 0.066, 0.062, 0.11, segments=14, location=(0, 0.0, 0.035), mat=m_skin))
    # Smooth sculpted stylized head (egg-shaped cranium + softer jawline)
    head_parts.append(add_uv_sphere("Cranium", 0.162, u_seg=24, v_seg=18, scale=(0.96, 0.98, 1.08), location=(0, -0.005, 0.225), mat=m_skin))
    head_parts.append(add_uv_sphere("Jaw", 0.122, u_seg=18, v_seg=12, scale=(0.94, 0.92, 0.85), location=(0, -0.020, 0.145), mat=m_skin))
    # Ears with inner depression hint
    head_parts.append(add_uv_sphere("EarL", 0.036, u_seg=12, v_seg=10, scale=(0.45, 0.78, 1.12), location=(-0.156, 0.005, 0.205), mat=m_skin))
    head_parts.append(add_uv_sphere("EarR", 0.036, u_seg=12, v_seg=10, scale=(0.45, 0.78, 1.12), location=(0.156, 0.005, 0.205), mat=m_skin))
    # Nose
    head_parts.append(add_uv_sphere("Nose", 0.022, u_seg=10, v_seg=8, scale=(0.85, 1.25, 1.05), location=(0, -0.158, 0.188), mat=m_blush))
    # Sleepy half-lidded eyes
    for sx in [-1, 1]:
        ex = sx * 0.058
        head_parts.append(add_uv_sphere(f"EyeW_{sx}", 0.029, u_seg=14, v_seg=10, scale=(1.05, 0.55, 0.88), location=(ex, -0.142, 0.222), mat=m_eye_w))
        head_parts.append(add_uv_sphere(f"Pupil_{sx}", 0.014, u_seg=12, v_seg=8, location=(ex, -0.157, 0.219), mat=m_pupil))
        # Droopy sleepy upper eyelids
        head_parts.append(add_box(f"Eyelid_{sx}", (0.064, 0.028, 0.024), location=(ex, -0.149, 0.240), rotation=(0.12, sx * -0.08, 0), mat=m_skin, bevel=0.007, smooth=True))
        # Relaxed eyebrows
        head_parts.append(add_box(f"Brow_{sx}", (0.058, 0.016, 0.013), location=(ex, -0.152, 0.264), rotation=(0, sx * 0.10, 0), mat=m_hair, bevel=0.004))
    # Mouth
    head_parts.append(add_box("Mouth", (0.048, 0.014, 0.011), location=(0, -0.146, 0.132), mat=m_blush, bevel=0.004, smooth=True))

    # Bedhead messy dark hair tufts peeking from under the nightcap!
    head_parts.append(add_uv_sphere("HairBack", 0.155, u_seg=18, v_seg=12, scale=(1.02, 0.90, 0.85), location=(0, 0.032, 0.235), mat=m_hair))
    bang_specs = [
        (-0.085, -0.132, 0.278, (0.35, 0.28, 0.2)),
        (-0.025, -0.148, 0.285, (0.42, 0.05, 0.0)),
        (0.045, -0.144, 0.282, (0.38, -0.22, -0.1)),
        (0.098, -0.122, 0.274, (0.32, -0.38, -0.2)),
        (-0.138, -0.045, 0.242, (0.15, 0.55, 0.2)),
        (0.138, -0.045, 0.242, (0.15, -0.55, -0.2)),
    ]
    for idx, (bx, by, bz, brot) in enumerate(bang_specs):
        head_parts.append(add_cylinder(f"Bang_{idx}", 0.032, 0.005, 0.095, segments=8, location=(bx, by, bz), rotation=brot, mat=m_hair))

    # --- Nightcap (睡帽) base & fluffy folded brim ---
    # Plush white brim torus tilted slightly back on forehead
    head_parts.append(add_torus("CapBrim", 0.160, 0.036, seg_maj=28, seg_min=12, location=(0, 0.010, 0.305), rotation=(-0.22, 0, 0), mat=m_fluff))
    # Nightcap crown dome
    cap_dome = add_lathe(
        "CapCrown",
        [
            (0.162, 0.00),
            (0.168, 0.05),
            (0.152, 0.11),
            (0.125, 0.17),
            (0.095, 0.22),
        ],
        segs=24,
        location=(0, 0.012, 0.305),
        rotation=(-0.24, 0, 0),
        mat=m_pj_main,
        cap_bottom=False,
        cap_top=True,
    )
    head_parts.append(cap_dome)
    # White decorative band on cap
    head_parts.append(add_torus("CapStripe", 0.158, 0.012, seg_maj=24, seg_min=8, location=(0, 0.030, 0.375), rotation=(-0.24, 0, 0), mat=m_pj_stripe))

    head_mesh = join_objects(head_parts, "Head")
    parent_keep_local(head_mesh, head_pivot)

    # --- Articulated Nightcap Drooping Tail + Pom-Pom (bobs & sways when running!) ---
    cap_tail_pivot = add_empty("CapTailPivot", (0, 0.068, 0.505))
    parent_keep_local(cap_tail_pivot, head_pivot)
    tail_pts = [
        (0.0, 0.00, 0.00),
        (0.02, 0.09, 0.06),
        (0.05, 0.19, 0.04),
        (0.08, 0.27, -0.05),
        (0.10, 0.31, -0.17),
        (0.11, 0.32, -0.26),
    ]
    tail_rads = [0.098, 0.082, 0.064, 0.046, 0.028, 0.015]
    tail_parts = [
        add_tube("CapTailTube", tail_pts, tail_rads, segs=16, mat=m_pj_main),
        add_torus("CapTailStripe", 0.066, 0.009, seg_maj=16, seg_min=6, location=(0.05, 0.19, 0.04), rotation=(1.2, 0.2, 0), mat=m_pj_stripe),
        add_ico_sphere("CapPomPom", 0.056, subdiv=2, location=(0.11, 0.32, -0.29), mat=m_fluff, smooth=True),
    ]
    tail_mesh = join_objects(tail_parts, "CapTail")
    parent_keep_local(tail_mesh, cap_tail_pivot)

    # --- Toggleable Detailed Industrial Gas Mask (防毒面具) attached to HeadPivot! ---
    mask_pivot = add_empty("GasMaskPivot", (0, -0.145, 0.195))
    parent_keep_local(mask_pivot, head_pivot)
    mask_parts = [
        # Contoured rubber facepiece sealing over nose & mouth
        add_uv_sphere("MaskBody", 0.108, u_seg=18, v_seg=12, scale=(1.08, 0.85, 1.15), location=(0, 0.005, -0.005), mat=m_gm_rubber),
        # Central respirator snout & exhalation valve
        add_cylinder("MaskSnout", 0.052, 0.064, 0.085, segments=16, location=(0, -0.068, -0.038), rotation=(math.pi / 2 + 0.25, 0, 0), mat=m_gm_rubber),
        add_cylinder("ValveCap", 0.036, 0.036, 0.022, segments=14, location=(0, -0.112, -0.050), rotation=(math.pi / 2 + 0.25, 0, 0), mat=m_gm_metal),
        # Dual round goggle lenses with steel rims
        add_cylinder("GoggleRimL", 0.046, 0.046, 0.036, segments=18, location=(-0.054, -0.046, 0.032), rotation=(math.pi / 2, 0, 0.22), mat=m_gm_metal),
        add_cylinder("GoggleLensL", 0.038, 0.038, 0.040, segments=18, location=(-0.054, -0.048, 0.032), rotation=(math.pi / 2, 0, 0.22), mat=m_gm_lens),
        add_cylinder("GoggleRimR", 0.046, 0.046, 0.036, segments=18, location=(0.054, -0.046, 0.032), rotation=(math.pi / 2, 0, -0.22), mat=m_gm_metal),
        add_cylinder("GoggleLensR", 0.038, 0.038, 0.040, segments=18, location=(0.054, -0.048, 0.032), rotation=(math.pi / 2, 0, -0.22), mat=m_gm_lens),
        # Twin side charcoal filter canisters with yellow hazard band!
        add_cylinder("FilterL", 0.046, 0.046, 0.072, segments=16, location=(-0.092, -0.072, -0.058), rotation=(math.pi / 2 + 0.2, 0.48, 0.55), mat=m_gm_filter),
        add_cylinder("FilterBandL", 0.048, 0.048, 0.014, segments=16, location=(-0.095, -0.076, -0.060), rotation=(math.pi / 2 + 0.2, 0.48, 0.55), mat=m_gm_accent),
        add_cylinder("FilterR", 0.046, 0.046, 0.072, segments=16, location=(0.092, -0.072, -0.058), rotation=(math.pi / 2 + 0.2, -0.48, -0.55), mat=m_gm_filter),
        add_cylinder("FilterBandR", 0.048, 0.048, 0.014, segments=16, location=(0.095, -0.076, -0.060), rotation=(math.pi / 2 + 0.2, -0.48, -0.55), mat=m_gm_accent),
        # Elastic head harness strap wrapping around head
        add_torus("MaskStrap", 0.162, 0.012, seg_maj=24, seg_min=6, location=(0, 0.142, 0.025), mat=m_gm_rubber),
    ]
    mask_mesh = join_objects(mask_parts, "GasMask_Mesh")
    parent_keep_local(mask_mesh, mask_pivot)

    # --- Arms (Left & Right, soft loose pajama sleeves + cuffs + sculpted hands) ---
    for side_name, sx in [("Arm_L", -0.285), ("Arm_R", 0.285)]:
        arm_pivot = add_empty(side_name, (sx, 0.0, 0.495))
        parent_keep_local(arm_pivot, body_pivot)
        arm_parts = [
            # Shoulder puff
            add_uv_sphere(f"Shoulder_{side_name}", 0.088, u_seg=14, v_seg=10, location=(0, 0, -0.02), mat=m_pj_main),
            # Loose sleeve tapering gently down to cuff
            add_cylinder(f"Sleeve_{side_name}", 0.066, 0.082, 0.43, segments=16, location=(0, 0, -0.23), mat=m_pj_main),
            # Rolled white cuff with blue trim
            add_cylinder(f"Cuff_{side_name}", 0.070, 0.070, 0.065, segments=16, location=(0, 0, -0.445), mat=m_pj_stripe),
            add_torus(f"CuffTrim_{side_name}", 0.070, 0.008, seg_maj=16, seg_min=6, location=(0, 0, -0.415), mat=m_pj_trim),
            # Wrist & rounded palm + thumb
            add_cylinder(f"Wrist_{side_name}", 0.042, 0.046, 0.05, segments=12, location=(0, 0, -0.485), mat=m_skin),
            add_uv_sphere(f"Hand_{side_name}", 0.052, u_seg=14, v_seg=10, scale=(0.82, 0.92, 1.18), location=(0, -0.006, -0.535), mat=m_skin),
            add_capsule(f"Thumb_{side_name}", 0.017, 0.055, segs=10, rings=4, location=(-0.036 if sx > 0 else 0.036, -0.028, -0.53), rotation=(0.35, 0, 0.3 if sx < 0 else -0.3), mat=m_skin),
        ]
        arm_mesh = join_objects(arm_parts, f"{side_name}_Mesh")
        parent_keep_local(arm_mesh, arm_pivot)

    # --- Legs (Left & Right, relaxed pajama pants + ankle socks + cozy house slippers!) ---
    for side_name, sx in [("Leg_L", -0.118), ("Leg_R", 0.118)]:
        leg_pivot = add_empty(side_name, (sx, 0.0, 0.84))
        parent_keep_local(leg_pivot, root)
        leg_parts = [
            # Hip joint fill
            add_uv_sphere(f"Hip_{side_name}", 0.105, u_seg=14, v_seg=10, location=(0, 0, -0.02), mat=m_pj_main),
            # Loose pajama trouser leg
            add_cylinder(f"Pant_{side_name}", 0.088, 0.104, 0.68, segments=16, location=(0, 0, -0.36), mat=m_pj_main),
            # Stripe down outer pant seam
            add_box(f"PantStripe_{side_name}", (0.016, 0.024, 0.66), location=(0.095 if sx > 0 else -0.095, 0, -0.36), mat=m_pj_stripe, bevel=0.004),
            # Rolled pant cuff
            add_cylinder(f"PantCuff_{side_name}", 0.092, 0.092, 0.055, segments=16, location=(0, 0, -0.69), mat=m_pj_stripe),
            add_torus(f"PantTrim_{side_name}", 0.092, 0.008, seg_maj=16, seg_min=6, location=(0, 0, -0.665), mat=m_pj_trim),
            # Cozy white socked ankle & foot
            add_cylinder(f"Ankle_{side_name}", 0.052, 0.056, 0.10, segments=12, location=(0, 0, -0.745), mat=m_sock),
            add_uv_sphere(f"FootToe_{side_name}", 0.058, u_seg=14, v_seg=10, scale=(1.02, 1.55, 0.65), location=(0, -0.075, -0.785), mat=m_sock),
            # Cozy house slipper (thick dark rubber sole + soft plush orange-tan upper band!)
            add_box(f"SlipSole_{side_name}", (0.145, 0.295, 0.036), location=(0, -0.058, -0.822), mat=m_sole, bevel=0.014, smooth=True),
            add_box(f"SlipFootbed_{side_name}", (0.132, 0.275, 0.018), location=(0, -0.056, -0.798), mat=m_slipper, bevel=0.008, smooth=True),
            add_cylinder(f"SlipStrap_{side_name}", 0.074, 0.076, 0.125, segments=16, location=(0, -0.088, -0.775), rotation=(math.pi / 2, 0, 0), mat=m_slipper),
        ]
        leg_mesh = join_objects(leg_parts, f"{side_name}_Mesh")
        parent_keep_local(leg_mesh, leg_pivot)

    export_glb("player.glb")


# ---------------------------------------------------------------------------
# 2. DETAILED MAGGOT MODELS (4 Distinct Organic Types, Zero Corporate Clichés)
# ---------------------------------------------------------------------------

def build_segmented_maggot_mesh(
    name,
    length=0.58,
    max_radius=0.115,
    segments=11,
    ring_steps=5,
    radial_segs=16,
    bulge_depth=0.26,
    arch_height=0.0,
    rear_swell=0.0,
    lumpy_seed=None,
    lumpy_amp=0.0,
    mat=None,
):
    """Organic segmented larva body aligned along Blender Y (head -Y, tail +Y), bottom at Z=0."""
    bm = bmesh.new()
    rng = random.Random(lumpy_seed) if lumpy_seed is not None else None
    total_rings = segments * ring_steps + 1
    lump_phases = []
    if rng is not None and lumpy_amp > 0:
        for _ in range(6):
            lump_phases.append((rng.uniform(0, 6.28), rng.uniform(1.6, 4.8), rng.uniform(1.0, 3.0)))

    ring_specs = []
    min_z = 999.0
    for i in range(total_rings):
        t = i / (total_rings - 1)
        y = (t - 0.5) * length
        # Realistic maggot taper: pointed narrower mouth-end (t=0), plump body, blunt rounded rear (t=1)
        if t < 0.16:
            taper = math.pow(math.sin((t / 0.16) * (math.pi * 0.5)), 0.72)
            taper = max(0.08, taper * 0.88)
        elif t > 0.86:
            taper = math.cos(((t - 0.86) / 0.14) * (math.pi * 0.5))
            taper = max(0.10, taper * 0.92)
        else:
            mid = 0.86 + 0.16 * math.sin(t * math.pi)
            swell = rear_swell * math.pow(max(0.0, (t - 0.3) / 0.7), 1.3)
            taper = mid + swell

        seg_u = t * segments
        seg_frac = seg_u - math.floor(seg_u)
        crease = 1.0 - bulge_depth * math.pow(abs(math.cos(seg_frac * math.pi)), 2.2)
        if i == 0 or i == total_rings - 1:
            crease = 0.42

        r_base = max_radius * taper * crease
        arch_z = arch_height * math.sin(t * math.pi) if arch_height > 0 else 0.0
        z_center = r_base * 0.86 + arch_z
        ring_specs.append((t, y, r_base, z_center))
        if z_center - r_base * 0.84 < min_z:
            min_z = z_center - r_base * 0.84

    z_offset = -min_z
    head_tip = bm.verts.new((0.0, -length * 0.515, ring_specs[0][3] + z_offset))
    tail_tip = bm.verts.new((0.0, length * 0.515, ring_specs[-1][3] + z_offset))

    rings = []
    for t, y, r_base, z_center in ring_specs:
        rv = []
        for j in range(radial_segs):
            ang = (j / radial_segs) * math.pi * 2.0
            ca, sa = math.cos(ang), math.sin(ang)
            rx = r_base * 1.08
            rz = r_base * (0.80 if sa < 0 else 0.96)
            lump_scale = 1.0
            if lump_phases and 0.1 < t < 0.9:
                for ph, fy, fa in lump_phases:
                    lump_scale += lumpy_amp * 0.25 * math.sin(t * fy * math.pi * 2.0 + ang * fa + ph)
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
    # 1. Basic White Maggot (普通白蛆)
    clear_scene()
    m_flesh = make_mat("MaggotFlesh", (0.95, 0.91, 0.80), roughness=0.20, coat=0.65)
    m_hook = make_mat("MaggotMouthHook", (0.20, 0.12, 0.10), roughness=0.35)
    m_spir = make_mat("MaggotSpiracle", (0.58, 0.36, 0.28), roughness=0.32)
    build_segmented_maggot_mesh("MaggotBasic", length=0.56, max_radius=0.115, segments=11, bulge_depth=0.25, mat=m_flesh)
    # Mouth hooks at anterior tip & twin tiny rear spiracle spots
    add_uv_sphere("MouthHook", 0.022, u_seg=8, v_seg=6, scale=(0.9, 1.3, 0.8), location=(0, -0.292, 0.055), mat=m_hook)
    add_uv_sphere("SpirL", 0.016, u_seg=8, v_seg=6, location=(-0.024, 0.278, 0.068), mat=m_spir)
    add_uv_sphere("SpirR", 0.016, u_seg=8, v_seg=6, location=(0.024, 0.278, 0.068), mat=m_spir)
    export_glb("worm_basic.glb")

    # 2. Fat Plump Maggot (肥蛆)
    clear_scene()
    m_fat = make_mat("FatMaggot", (0.93, 0.84, 0.72), roughness=0.22, coat=0.58)
    m_crease = make_mat("FatSpots", (0.78, 0.65, 0.56), roughness=0.28, coat=0.45)
    m_fat_hook = make_mat("FatHookMat", (0.20, 0.12, 0.10), roughness=0.35)
    build_segmented_maggot_mesh("MaggotFat", length=0.78, max_radius=0.21, segments=9, bulge_depth=0.30, rear_swell=0.22, lumpy_seed=19, lumpy_amp=0.24, mat=m_fat)
    add_uv_sphere("FatHook", 0.032, u_seg=8, v_seg=6, location=(0, -0.40, 0.095), mat=m_fat_hook)
    for idx, (px, py, pz, pr) in enumerate([(0.12, -0.05, 0.24, 0.06), (-0.13, 0.14, 0.25, 0.065), (0.06, 0.22, 0.28, 0.055)]):
        add_uv_sphere(f"FatFold_{idx}", pr, u_seg=10, v_seg=8, scale=(1.2, 1.0, 0.75), location=(px, py, pz), mat=m_crease)
    export_glb("worm_fat.glb")

    # 3. Jumper Maggot (跳蛆 — arched agile springy larva)
    clear_scene()
    m_jump = make_mat("JumpMaggot", (0.92, 0.87, 0.52), roughness=0.20, coat=0.68)
    m_stripe = make_mat("JumpStripe", (0.76, 0.48, 0.16), roughness=0.30)
    build_segmented_maggot_mesh("MaggotJump", length=0.64, max_radius=0.105, segments=12, bulge_depth=0.28, arch_height=0.14, mat=m_jump)
    for k in range(4):
        t = 0.25 + k * 0.16
        y = (t - 0.5) * 0.64
        z = 0.12 + 0.14 * math.sin(t * math.pi)
        add_torus(f"JBand_{k}", 0.088, 0.015, seg_maj=14, seg_min=6, location=(0, y, z), rotation=(math.pi / 2, 0, 0), mat=m_stripe)
    export_glb("worm_jumper.glb")

    # 4. Stink Maggot (臭蛆 — toxic greenish translucent pustules, countered by Gas Mask!)
    clear_scene()
    m_stink = make_mat("StinkBody", (0.64, 0.76, 0.50), roughness=0.18, coat=0.72)
    m_sac = make_mat("StinkSac", (0.46, 0.88, 0.26), roughness=0.14, emission=(0.35, 0.82, 0.18), emission_strength=0.65, coat=0.82)
    build_segmented_maggot_mesh("MaggotStink", length=0.68, max_radius=0.14, segments=10, bulge_depth=0.24, rear_swell=0.45, mat=m_stink)
    sacs = [
        add_uv_sphere("StinkSac1", 0.095, u_seg=12, v_seg=10, location=(0.0, 0.12, 0.20), mat=m_sac),
        add_uv_sphere("StinkSac2", 0.068, u_seg=10, v_seg=8, location=(-0.10, 0.06, 0.16), mat=m_sac),
        add_uv_sphere("StinkSac3", 0.072, u_seg=10, v_seg=8, location=(0.10, 0.15, 0.17), mat=m_sac),
        add_uv_sphere("StinkSac4", 0.056, u_seg=10, v_seg=8, location=(0.02, -0.08, 0.17), mat=m_sac),
    ]
    join_objects(sacs, "StinkSacs")
    export_glb("worm_stink.glb")


# ---------------------------------------------------------------------------
# 3. DETAILED VEHICLES (Sedan, Taxi, SUV, City Bus, Delivery Van)
# ---------------------------------------------------------------------------

def build_wheel(prefix, radius, width, loc, m_tire, m_rim, m_hub):
    """Detailed wheel facing X-axis axle (rotated 90deg around Y)."""
    parts = [
        add_cylinder(f"{prefix}_Tire", radius, radius, width, segments=22, location=loc, rotation=(0, math.pi / 2, 0), mat=m_tire),
        add_cylinder(f"{prefix}_Rim", radius * 0.62, radius * 0.62, width + 0.02, segments=16, location=loc, rotation=(0, math.pi / 2, 0), mat=m_rim),
        add_cylinder(f"{prefix}_Hub", radius * 0.22, radius * 0.22, width + 0.036, segments=12, location=loc, rotation=(0, math.pi / 2, 0), mat=m_hub),
    ]
    return parts


def build_car_body_profile(name, width, pts_yz, mat, bevel=0.05):
    """Extrudes a 2D side profile (y, z) along X of width `width` for authentic automotive curves!"""
    bm = bmesh.new()
    hw = width * 0.5
    left_v = [bm.verts.new((-hw, y, z)) for (y, z) in pts_yz]
    right_v = [bm.verts.new((hw, y, z)) for (y, z) in pts_yz]
    n = len(pts_yz)
    bm.faces.new(list(reversed(left_v)))
    bm.faces.new(right_v)
    for i in range(n):
        inext = (i + 1) % n
        bm.faces.new((left_v[i], left_v[inext], right_v[inext], right_v[i]))
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    return create_mesh_obj(name, bm, mat=mat, smooth=True)


def generate_vehicles():
    # Shared vehicle helper generator for sedan / taxi
    def make_sedan_or_taxi(filename, paint_col, is_taxi=False):
        clear_scene()
        m_paint = make_mat("CarPaint", paint_col, roughness=0.22, metallic=0.28, coat=0.75)
        m_paint2 = make_mat("CarLower", (0.94, 0.95, 0.96) if is_taxi else paint_col, roughness=0.26, metallic=0.2, coat=0.65)
        m_glass = make_mat("CarGlass", (0.14, 0.22, 0.30), roughness=0.08, metallic=0.3, coat=0.9)
        m_dark = make_mat("CarTrim", (0.11, 0.12, 0.14), roughness=0.65)
        m_tire = make_mat("CarTire", (0.08, 0.08, 0.09), roughness=0.82)
        m_rim = make_mat("CarRim", (0.78, 0.80, 0.84), roughness=0.22, metallic=0.86)
        m_head = make_mat("Headlight", (1.0, 0.96, 0.84), roughness=0.1, emission=(1.0, 0.95, 0.82), emission_strength=1.8)
        m_tail = make_mat("Taillight", (0.95, 0.10, 0.08), roughness=0.15, emission=(0.95, 0.10, 0.08), emission_strength=1.4)
        m_plate = make_mat("Plate", (0.12, 0.38, 0.82), roughness=0.35)
        m_taxi_sign = make_mat("TaxiSign", (1.0, 0.82, 0.16), roughness=0.2, emission=(1.0, 0.78, 0.12), emission_strength=1.6)

        parts = []
        # Front is -Y (y = -2.25), Rear is +Y (y = +2.25)
        # Sleek lower chassis profile
        lower_pts = [
            (-2.22, 0.30),
            (-2.28, 0.56),
            (-2.12, 0.80),
            (-1.12, 0.88),
            (1.38, 0.90),
            (2.18, 0.84),
            (2.26, 0.52),
            (2.18, 0.30),
        ]
        parts.append(build_car_body_profile("LowerBody", 1.84, lower_pts, m_paint, bevel=0.06))

        # Two-tone lower skirt for taxi
        if is_taxi:
            parts.append(add_box("TaxiSkirt", (1.88, 4.32, 0.24), location=(0, 0, 0.44), mat=m_paint2, bevel=0.03))

        # Aerodynamic upper cabin greenhouse
        cabin_pts = [
            (-1.08, 0.84),
            (-0.54, 1.44),
            (0.76, 1.44),
            (1.42, 0.86),
        ]
        parts.append(build_car_body_profile("Cabin", 1.62, cabin_pts, m_paint, bevel=0.05))

        # Recessed tinted windows (front windshield, rear windshield, side windows)
        parts.append(add_box("WindshieldF", (1.48, 0.06, 0.68), location=(0, -0.82, 1.15), rotation=(0.76, 0, 0), mat=m_glass, bevel=0.015))
        parts.append(add_box("WindshieldR", (1.46, 0.06, 0.66), location=(0, 1.09, 1.16), rotation=(-0.82, 0, 0), mat=m_glass, bevel=0.015))
        parts.append(add_box("SideGlass", (1.66, 1.64, 0.44), location=(0, 0.12, 1.16), mat=m_glass, bevel=0.015))
        # B-pillar divider
        parts.append(add_box("BPillar", (1.68, 0.10, 0.48), location=(0, 0.06, 1.16), mat=m_dark))

        # Front grille, bumper, headlights, plate
        parts.append(add_box("FrontBumper", (1.88, 0.18, 0.26), location=(0, -2.23, 0.40), mat=m_dark, bevel=0.04))
        parts.append(add_box("RearBumper", (1.88, 0.18, 0.26), location=(0, 2.23, 0.40), mat=m_dark, bevel=0.04))
        parts.append(add_box("Grille", (0.88, 0.08, 0.20), location=(0, -2.26, 0.62), mat=m_dark, bevel=0.02))
        for sx in [-0.66, 0.66]:
            parts.append(add_box(f"HeadL_{sx}", (0.36, 0.12, 0.16), location=(sx, -2.23, 0.66), mat=m_head, bevel=0.03))
            parts.append(add_box(f"TailL_{sx}", (0.40, 0.10, 0.16), location=(sx, 2.24, 0.68), mat=m_tail, bevel=0.02))
            # Side mirrors
            parts.append(add_box(f"Mirror_{sx}", (0.20, 0.14, 0.11), location=(sx * 1.48, -0.78, 0.96), mat=m_paint, bevel=0.025))
            # Door handles
            parts.append(add_box(f"HandleF_{sx}", (0.04, 0.16, 0.04), location=(sx * 1.41, -0.18, 0.78), mat=m_rim))
            parts.append(add_box(f"HandleR_{sx}", (0.04, 0.16, 0.04), location=(sx * 1.41, 0.66, 0.78), mat=m_rim))

        parts.append(add_box("PlateF", (0.44, 0.03, 0.13), location=(0, -2.31, 0.42), mat=m_plate))
        parts.append(add_box("PlateR", (0.44, 0.03, 0.13), location=(0, 2.31, 0.56), mat=m_plate))

        if is_taxi:
            parts.append(add_box("TaxiRoofBase", (0.58, 0.24, 0.06), location=(0, 0.05, 1.47), mat=m_dark))
            parts.append(add_box("TaxiRoofLight", (0.52, 0.18, 0.18), location=(0, 0.05, 1.57), mat=m_taxi_sign, bevel=0.03))

        # 4 Wheels
        wheel_coords = [(-0.88, -1.36, 0.34), (0.88, -1.36, 0.34), (-0.88, 1.36, 0.34), (0.88, 1.36, 0.34)]
        for i, wc in enumerate(wheel_coords):
            parts.extend(build_wheel(f"W{i}", 0.34, 0.24, wc, m_tire, m_rim, m_dark))

        join_objects(parts, "VehicleBody")
        export_glb(filename)

    make_sedan_or_taxi("car_sedan.glb", (0.76, 0.79, 0.84), is_taxi=False)
    make_sedan_or_taxi("car_taxi.glb", (0.16, 0.64, 0.58), is_taxi=True)

    # 3. Urban SUV (深蓝灰城市 SUV)
    clear_scene()
    m_paint = make_mat("SUVPaint", (0.18, 0.26, 0.38), roughness=0.24, metallic=0.30, coat=0.72)
    m_glass = make_mat("SUVGlass", (0.12, 0.18, 0.25), roughness=0.08, metallic=0.3, coat=0.9)
    m_dark = make_mat("SUVTrim", (0.10, 0.11, 0.12), roughness=0.70)
    m_tire = make_mat("SUVTire", (0.08, 0.08, 0.09), roughness=0.84)
    m_rim = make_mat("SUVRim", (0.80, 0.82, 0.86), roughness=0.22, metallic=0.88)
    m_head = make_mat("SUVHead", (1.0, 0.97, 0.88), roughness=0.1, emission=(1.0, 0.96, 0.86), emission_strength=1.8)
    m_tail = make_mat("SUVTail", (0.95, 0.10, 0.08), roughness=0.15, emission=(0.95, 0.10, 0.08), emission_strength=1.4)
    m_plate = make_mat("SUVPlate", (0.14, 0.68, 0.38), roughness=0.35)  # green EV plate!

    parts = []
    suv_lower = [(-2.30, 0.36), (-2.34, 0.72), (-2.18, 1.02), (-1.15, 1.08), (2.22, 1.08), (2.30, 0.70), (2.24, 0.36)]
    parts.append(build_car_body_profile("SUVLower", 2.00, suv_lower, m_paint, bevel=0.06))
    suv_cab = [(-1.12, 1.02), (-0.62, 1.72), (1.76, 1.72), (2.14, 1.04)]
    parts.append(build_car_body_profile("SUVCab", 1.82, suv_cab, m_paint, bevel=0.05))
    parts.append(add_box("SUVWindF", (1.66, 0.06, 0.78), location=(0, -0.88, 1.38), rotation=(0.62, 0, 0), mat=m_glass, bevel=0.015))
    parts.append(add_box("SUVWindR", (1.62, 0.06, 0.68), location=(0, 1.96, 1.40), rotation=(-0.48, 0, 0), mat=m_glass, bevel=0.015))
    parts.append(add_box("SUVSideGlass", (1.86, 2.38, 0.50), location=(0, 0.52, 1.40), mat=m_glass, bevel=0.015))
    parts.append(add_box("SUVPillarB", (1.88, 0.11, 0.54), location=(0, 0.18, 1.40), mat=m_dark))
    parts.append(add_box("SUVPillarC", (1.88, 0.12, 0.54), location=(0, 1.18, 1.40), mat=m_dark))
    # Roof rails
    for sx in [-0.74, 0.74]:
        parts.append(add_box(f"Rail_{sx}", (0.06, 2.05, 0.06), location=(sx, 0.56, 1.77), mat=m_rim, bevel=0.015))
        parts.append(add_box(f"SUVHead_{sx}", (0.40, 0.12, 0.18), location=(sx * 0.95, -2.30, 0.84), mat=m_head, bevel=0.03))
        parts.append(add_box(f"SUVTail_{sx}", (0.46, 0.10, 0.18), location=(sx * 0.95, 2.28, 0.88), mat=m_tail, bevel=0.02))
        parts.append(add_box(f"SUVMirror_{sx}", (0.22, 0.15, 0.13), location=(sx * 1.42, -0.84, 1.18), mat=m_paint, bevel=0.025))
    parts.append(add_box("SUVBumperF", (2.04, 0.20, 0.30), location=(0, -2.30, 0.46), mat=m_dark, bevel=0.04))
    parts.append(add_box("SUVBumperR", (2.04, 0.20, 0.30), location=(0, 2.28, 0.46), mat=m_dark, bevel=0.04))
    parts.append(add_box("SUVGrille", (1.04, 0.08, 0.28), location=(0, -2.34, 0.78), mat=m_dark, bevel=0.02))
    parts.append(add_box("SUVPlateF", (0.46, 0.03, 0.13), location=(0, -2.40, 0.48), mat=m_plate))
    parts.append(add_box("SUVPlateR", (0.46, 0.03, 0.13), location=(0, 2.38, 0.66), mat=m_plate))
    for i, wc in enumerate([(-0.96, -1.44, 0.41), (0.96, -1.44, 0.41), (-0.96, 1.44, 0.41), (0.96, 1.44, 0.41)]):
        parts.extend(build_wheel(f"SUVW{i}", 0.41, 0.28, wc, m_tire, m_rim, m_dark))
    join_objects(parts, "SUVBody")
    export_glb("car_suv.glb")

    # 4. City Bus (城市新能源公交车 — realistic 9.6m long transit bus!)
    clear_scene()
    m_bus_w = make_mat("BusWhite", (0.92, 0.94, 0.95), roughness=0.30, coat=0.55)
    m_bus_accent = make_mat("BusBlue", (0.14, 0.48, 0.78), roughness=0.28, coat=0.55)
    m_glass = make_mat("BusGlass", (0.12, 0.18, 0.24), roughness=0.08, metallic=0.32, coat=0.9)
    m_dark = make_mat("BusTrim", (0.12, 0.13, 0.15), roughness=0.65)
    m_tire = make_mat("BusTire", (0.08, 0.08, 0.09), roughness=0.84)
    m_rim = make_mat("BusRim", (0.72, 0.74, 0.78), roughness=0.28, metallic=0.8)
    m_led = make_mat("BusLED", (1.0, 0.62, 0.08), roughness=0.2, emission=(1.0, 0.58, 0.05), emission_strength=1.9)
    m_head = make_mat("BusHead", (1.0, 0.96, 0.86), roughness=0.1, emission=(1.0, 0.95, 0.84), emission_strength=1.8)
    m_tail = make_mat("BusTail", (0.95, 0.10, 0.08), roughness=0.15, emission=(0.95, 0.10, 0.08), emission_strength=1.4)

    parts = [
        # Main elongated bus hull (W=2.48, L=9.4, H=2.75)
        add_box("BusShell", (2.48, 9.40, 2.68), location=(0, 0, 1.72), mat=m_bus_w, bevel=0.12, smooth=True),
        # Lower blue transit livery stripe wrapping hull
        add_box("BusStripe", (2.52, 9.36, 0.82), location=(0, 0, 0.82), mat=m_bus_accent, bevel=0.04),
        # Roof AC pods
        add_box("BusAC1", (1.65, 2.20, 0.34), location=(0, -1.2, 3.20), mat=m_bus_w, bevel=0.08),
        add_box("BusAC2", (1.55, 1.80, 0.30), location=(0, 2.1, 3.18), mat=m_bus_w, bevel=0.08),
        # Panoramic front windshield + LED route sign
        add_box("BusWindF", (2.28, 0.08, 1.38), location=(0, -4.69, 1.98), mat=m_glass, bevel=0.02),
        add_box("BusLEDSign", (1.52, 0.09, 0.24), location=(0, -4.70, 2.78), mat=m_led),
        add_box("BusWindR", (2.10, 0.08, 0.95), location=(0, 4.69, 2.22), mat=m_glass, bevel=0.02),
        # Continuous side tinted window ribbon + pillars
        add_box("BusSideWin", (2.53, 8.60, 1.05), location=(0, 0.05, 2.08), mat=m_glass),
        # Front & rear bumper
        add_box("BusBumpF", (2.52, 0.22, 0.34), location=(0, -4.72, 0.56), mat=m_dark, bevel=0.05),
        add_box("BusBumpR", (2.52, 0.22, 0.34), location=(0, 4.72, 0.56), mat=m_dark, bevel=0.05),
    ]
    # Window vertical mullions
    for py in [-3.4, -2.0, -0.6, 0.8, 2.2, 3.6]:
        parts.append(add_box(f"BusPillar_{py}", (2.56, 0.12, 1.08), location=(0, py, 2.08), mat=m_dark))
    # Headlights, taillights & big rabbit-ear bus mirrors
    for sx in [-0.94, 0.94]:
        parts.append(add_box(f"BusHead_{sx}", (0.38, 0.10, 0.18), location=(sx, -4.72, 0.94), mat=m_head, bevel=0.02))
        parts.append(add_box(f"BusTail_{sx}", (0.24, 0.10, 0.42), location=(sx, 4.72, 1.02), mat=m_tail, bevel=0.02))
        parts.append(add_box(f"BusMirArm_{sx}", (0.34, 0.06, 0.06), location=(sx * 1.44, -4.74, 2.35), mat=m_dark))
        parts.append(add_box(f"BusMirror_{sx}", (0.12, 0.14, 0.36), location=(sx * 1.60, -4.78, 2.18), mat=m_dark, bevel=0.02))
    # 4 heavy transit wheels
    for i, wc in enumerate([(-1.14, -2.85, 0.48), (1.14, -2.85, 0.48), (-1.14, 2.75, 0.48), (1.14, 2.75, 0.48)]):
        parts.extend(build_wheel(f"BusW{i}", 0.48, 0.34, wc, m_tire, m_rim, m_dark))
    join_objects(parts, "CityBus")
    export_glb("car_bus.glb")

    # 5. Delivery Box Van (快递/城配厢式货车)
    clear_scene()
    m_cab = make_mat("VanCab", (0.94, 0.94, 0.92), roughness=0.32, coat=0.5)
    m_box = make_mat("VanBox", (0.96, 0.96, 0.95), roughness=0.45)
    m_stripe = make_mat("VanStripe", (0.92, 0.42, 0.12), roughness=0.4)
    m_glass = make_mat("VanGlass", (0.14, 0.20, 0.28), roughness=0.1, metallic=0.25, coat=0.85)
    m_dark = make_mat("VanDark", (0.12, 0.13, 0.15), roughness=0.7)
    m_tire = make_mat("VanTire", (0.08, 0.08, 0.09), roughness=0.84)
    m_rim = make_mat("VanRim", (0.74, 0.76, 0.78), roughness=0.28, metallic=0.8)
    m_head = make_mat("VanHead", (1.0, 0.96, 0.85), roughness=0.1, emission=(1.0, 0.95, 0.84), emission_strength=1.7)
    m_tail = make_mat("VanTail", (0.95, 0.10, 0.08), roughness=0.15, emission=(0.95, 0.10, 0.08), emission_strength=1.4)

    parts = [
        # Cab
        add_box("VanCab", (1.94, 1.78, 1.66), location=(0, -1.78, 1.24), mat=m_cab, bevel=0.09, smooth=True),
        add_box("VanWindF", (1.76, 0.08, 0.78), location=(0, -2.66, 1.54), rotation=(0.20, 0, 0), mat=m_glass, bevel=0.015),
        add_box("VanSideWin", (1.98, 1.05, 0.68), location=(0, -1.78, 1.54), mat=m_glass),
        # Cargo box + orange logistics stripe
        add_box("CargoBox", (2.12, 3.65, 2.08), location=(0, 0.98, 1.62), mat=m_box, bevel=0.05),
        add_box("CargoStripe", (2.15, 3.55, 0.28), location=(0, 0.98, 1.52), mat=m_stripe),
        add_box("ChassisRail", (1.72, 4.95, 0.24), location=(0, 0.0, 0.48), mat=m_dark),
        add_box("VanBumpF", (1.98, 0.20, 0.28), location=(0, -2.68, 0.52), mat=m_dark, bevel=0.03),
    ]
    for sx in [-0.72, 0.72]:
        parts.append(add_box(f"VanHead_{sx}", (0.34, 0.10, 0.16), location=(sx, -2.67, 0.86), mat=m_head, bevel=0.02))
        parts.append(add_box(f"VanTail_{sx}", (0.28, 0.10, 0.18), location=(sx, 2.82, 0.74), mat=m_tail, bevel=0.02))
        parts.append(add_box(f"VanMir_{sx}", (0.16, 0.14, 0.24), location=(sx * 1.54, -2.35, 1.48), mat=m_dark, bevel=0.02))
    for i, wc in enumerate([(-0.92, -1.75, 0.40), (0.92, -1.75, 0.40), (-0.92, 1.55, 0.40), (0.92, 1.55, 0.40)]):
        parts.extend(build_wheel(f"VanW{i}", 0.40, 0.28, wc, m_tire, m_rim, m_dark))
    join_objects(parts, "DeliveryVan")
    export_glb("car_van.glb")


# ---------------------------------------------------------------------------
# 4. TRAFFIC SIGNALS, STREET PROPS & URBAN FURNITURE
# ---------------------------------------------------------------------------

def generate_traffic_light():
    """Cantilevered overhead road traffic signal with separately named LampRed/LampYellow/LampGreen!"""
    clear_scene()
    m_pole = make_mat("SignalPole", (0.24, 0.27, 0.31), roughness=0.40, metallic=0.72)
    m_housing = make_mat("SignalBox", (0.10, 0.11, 0.13), roughness=0.52)
    m_red = make_mat("SigRed", (0.95, 0.14, 0.12), roughness=0.2, emission=(0.95, 0.12, 0.10), emission_strength=2.2)
    m_yel = make_mat("SigYellow", (0.98, 0.76, 0.08), roughness=0.2, emission=(0.98, 0.74, 0.06), emission_strength=2.2)
    m_grn = make_mat("SigGreen", (0.10, 0.92, 0.42), roughness=0.2, emission=(0.08, 0.92, 0.40), emission_strength=2.2)

    struct_parts = [
        # Heavy concrete & steel flange base
        add_cylinder("Base", 0.26, 0.22, 0.55, segments=12, location=(0, 0, 0.275), mat=m_pole),
        add_cylinder("Post", 0.14, 0.10, 5.85, segments=12, location=(0, 0, 3.2), mat=m_pole),
        # Horizontal cantilever arm reaching out toward road (+X)
        add_cylinder("Arm", 0.085, 0.065, 5.2, segments=10, location=(2.6, 0, 5.85), rotation=(0, math.pi / 2, 0), mat=m_pole),
        add_box("ArmBracket", (0.55, 0.22, 0.45), location=(0.25, 0, 5.65), mat=m_pole),
        # Horizontal 3-aspect overhead signal head facing -Y (+Z in Three.js)
        add_box("SignalHead", (1.68, 0.34, 0.54), location=(3.65, -0.05, 5.55), mat=m_housing, bevel=0.04),
        # Vertical side signal head on the post itself
        add_box("SideHead", (0.42, 0.30, 1.18), location=(0.35, -0.05, 3.85), mat=m_housing, bevel=0.03),
    ]
    # Visor hoods over each lamp
    for lx in [3.15, 3.65, 4.15]:
        struct_parts.append(add_cylinder(f"Visor_{lx}", 0.19, 0.19, 0.20, segments=14, location=(lx, -0.26, 5.62), rotation=(math.pi / 2, 0, 0), mat=m_housing))
    join_objects(struct_parts, "SignalStructure")

    # Separate named lamp meshes so Three.js toggles them cleanly per intersection phase!
    red_l = [
        add_cylinder("LampRed_Top", 0.16, 0.16, 0.06, segments=16, location=(3.15, -0.22, 5.55), rotation=(math.pi / 2, 0, 0), mat=m_red),
        add_cylinder("LampRed_Side", 0.12, 0.12, 0.06, segments=14, location=(0.35, -0.20, 4.18), rotation=(math.pi / 2, 0, 0), mat=m_red),
    ]
    join_objects(red_l, "LampRed")

    yel_l = [
        add_cylinder("LampYel_Top", 0.16, 0.16, 0.06, segments=16, location=(3.65, -0.22, 5.55), rotation=(math.pi / 2, 0, 0), mat=m_yel),
        add_cylinder("LampYel_Side", 0.12, 0.12, 0.06, segments=14, location=(0.35, -0.20, 3.85), rotation=(math.pi / 2, 0, 0), mat=m_yel),
    ]
    join_objects(yel_l, "LampYellow")

    grn_l = [
        add_cylinder("LampGrn_Top", 0.16, 0.16, 0.06, segments=16, location=(4.15, -0.22, 5.55), rotation=(math.pi / 2, 0, 0), mat=m_grn),
        add_cylinder("LampGrn_Side", 0.12, 0.12, 0.06, segments=14, location=(0.35, -0.20, 3.52), rotation=(math.pi / 2, 0, 0), mat=m_grn),
    ]
    join_objects(grn_l, "LampGreen")

    export_glb("prop_traffic_light.glb")


def generate_ped_signal():
    """Pedestrian crosswalk signal pole with named PedRed / PedGreen faces."""
    clear_scene()
    m_pole = make_mat("PedPole", (0.24, 0.27, 0.31), roughness=0.42, metallic=0.68)
    m_box = make_mat("PedBox", (0.11, 0.12, 0.14), roughness=0.52)
    m_red = make_mat("PedRedM", (0.98, 0.16, 0.14), roughness=0.2, emission=(0.98, 0.14, 0.12), emission_strength=2.0)
    m_grn = make_mat("PedGrnM", (0.12, 0.94, 0.44), roughness=0.2, emission=(0.10, 0.94, 0.42), emission_strength=2.0)

    parts = [
        add_cylinder("Base", 0.14, 0.11, 0.32, segments=10, location=(0, 0, 0.16), mat=m_pole),
        add_cylinder("Post", 0.065, 0.055, 2.75, segments=10, location=(0, 0, 1.52), mat=m_pole),
        add_box("Housing", (0.34, 0.24, 0.72), location=(0, -0.04, 2.75), mat=m_box, bevel=0.03),
    ]
    join_objects(parts, "PedStructure")
    add_box("PedRed", (0.22, 0.05, 0.24), location=(0, -0.16, 2.92), mat=m_red, bevel=0.01)
    add_box("PedGreen", (0.22, 0.05, 0.24), location=(0, -0.16, 2.58), mat=m_grn, bevel=0.01)
    export_glb("prop_ped_signal.glb")


def generate_street_props():
    # 1. Streetlamp (modern graceful curved arm lamp)
    clear_scene()
    m_pole = make_mat("LampPole", (0.22, 0.24, 0.28), roughness=0.40, metallic=0.72)
    m_glow = make_mat("LampGlow", (1.0, 0.92, 0.74), roughness=0.15, emission=(1.0, 0.90, 0.70), emission_strength=1.9)
    parts = [
        add_cylinder("Base", 0.22, 0.15, 0.65, segments=12, location=(0, 0, 0.325), mat=m_pole),
        add_cylinder("Shaft", 0.095, 0.062, 5.4, segments=12, location=(0, 0, 3.25), mat=m_pole),
        add_tube("LampArm", [(0, 0, 5.75), (0.35, 0, 6.08), (1.05, 0, 6.22), (1.55, 0, 6.18)], [0.055, 0.048, 0.042, 0.038], segs=10, mat=m_pole),
        add_box("LampHead", (0.62, 0.28, 0.12), location=(1.68, 0, 6.18), mat=m_pole, bevel=0.03),
        add_box("LampLens", (0.50, 0.20, 0.05), location=(1.68, 0, 6.11), mat=m_glow),
    ]
    join_objects(parts, "Streetlamp")
    export_glb("prop_streetlamp.glb")

    # 2. Street Tree (multi-branch trunk + lush multi-cluster canopy + stone planter)
    clear_scene()
    m_stone = make_mat("TreeStone", (0.62, 0.63, 0.65), roughness=0.84)
    m_soil = make_mat("TreeSoil", (0.26, 0.20, 0.15), roughness=0.95)
    m_trunk = make_mat("TreeBark", (0.34, 0.24, 0.17), roughness=0.88)
    m_leaf1 = make_mat("LeafDark", (0.19, 0.46, 0.24), roughness=0.76)
    m_leaf2 = make_mat("LeafMid", (0.27, 0.58, 0.30), roughness=0.72)
    m_leaf3 = make_mat("LeafLight", (0.38, 0.68, 0.34), roughness=0.68)

    parts = [
        add_box("Planter", (1.65, 1.65, 0.24), location=(0, 0, 0.12), mat=m_stone, bevel=0.03),
        add_box("Soil", (1.38, 1.38, 0.20), location=(0, 0, 0.16), mat=m_soil),
        add_cylinder("Trunk", 0.21, 0.14, 2.6, segments=10, location=(0, 0, 1.45), mat=m_trunk, smooth=True),
        add_cylinder("Branch1", 0.11, 0.06, 1.35, segments=8, location=(0.35, 0.18, 2.85), rotation=(-0.35, 0.55, 0), mat=m_trunk),
        add_cylinder("Branch2", 0.10, 0.05, 1.25, segments=8, location=(-0.38, -0.22, 2.75), rotation=(0.42, -0.58, 0), mat=m_trunk),
        add_ico_sphere("Can1", 1.35, subdiv=2, scale=(1.1, 1.05, 0.85), location=(0, 0, 3.75), mat=m_leaf1),
        add_ico_sphere("Can2", 0.95, subdiv=2, scale=(1.05, 0.95, 0.88), location=(0.78, 0.35, 3.65), mat=m_leaf2),
        add_ico_sphere("Can3", 0.98, subdiv=2, scale=(1.0, 1.08, 0.86), location=(-0.75, -0.32, 3.55), mat=m_leaf2),
        add_ico_sphere("Can4", 0.88, subdiv=2, location=(-0.25, 0.62, 4.15), mat=m_leaf3),
        add_ico_sphere("Can5", 0.82, subdiv=2, location=(0.38, -0.55, 4.25), mat=m_leaf3),
    ]
    join_objects(parts, "StreetTree")
    export_glb("prop_tree.glb")

    # 3. Bus Stop Shelter (城市公交候车亭)
    clear_scene()
    m_frame = make_mat("BusStopMetal", (0.20, 0.24, 0.29), roughness=0.38, metallic=0.72)
    m_roof = make_mat("BusStopRoof", (0.26, 0.32, 0.38), roughness=0.45, metallic=0.5)
    m_ad = make_mat("BusStopAd", (0.94, 0.96, 0.98), roughness=0.22, emission=(0.76, 0.86, 0.96), emission_strength=0.65)
    m_wood = make_mat("BusStopWood", (0.58, 0.36, 0.20), roughness=0.70)
    m_sign = make_mat("BusStopBlue", (0.12, 0.44, 0.78), roughness=0.35)

    parts = [
        add_box("Canopy", (4.80, 1.65, 0.14), location=(0, 0.15, 2.75), mat=m_roof, bevel=0.03),
        add_box("BackPostL", (0.14, 0.14, 2.75), location=(-2.15, 0.75, 1.375), mat=m_frame),
        add_box("BackPostR", (0.14, 0.14, 2.75), location=(2.15, 0.75, 1.375), mat=m_frame),
        add_box("AdBoxFrame", (2.60, 0.22, 1.72), location=(-0.45, 0.75, 1.50), mat=m_frame, bevel=0.03),
        add_box("AdPoster", (2.38, 0.25, 1.50), location=(-0.45, 0.75, 1.50), mat=m_ad),
        # Wooden bench
        add_box("BenchTop", (2.20, 0.45, 0.08), location=(0.65, 0.35, 0.48), mat=m_wood, bevel=0.02),
        add_box("BenchLegL", (0.08, 0.38, 0.46), location=(-0.25, 0.35, 0.23), mat=m_frame),
        add_box("BenchLegR", (0.08, 0.38, 0.46), location=(1.55, 0.35, 0.23), mat=m_frame),
        # Bus route sign pole
        add_cylinder("SignPost", 0.055, 0.055, 2.5, segments=10, location=(2.85, 0.20, 1.25), mat=m_frame),
        add_box("SignBoard", (0.68, 0.10, 0.96), location=(2.85, 0.20, 1.98), mat=m_sign, bevel=0.02),
        add_box("SignRoutes", (0.56, 0.12, 0.64), location=(2.85, 0.20, 1.92), mat=m_ad),
    ]
    join_objects(parts, "BusStop")
    export_glb("prop_bus_stop.glb")

    # 4. Park Bench (木条铁艺长椅)
    clear_scene()
    m_iron = make_mat("BenchIron", (0.16, 0.18, 0.20), roughness=0.45, metallic=0.72)
    m_wood = make_mat("BenchWood", (0.60, 0.38, 0.22), roughness=0.72)
    parts = [
        add_box("LegL", (0.10, 0.56, 0.44), location=(-0.78, 0, 0.22), mat=m_iron, bevel=0.015),
        add_box("LegR", (0.10, 0.56, 0.44), location=(0.78, 0, 0.22), mat=m_iron, bevel=0.015),
        add_box("BackArmL", (0.08, 0.08, 0.48), location=(-0.78, 0.24, 0.64), rotation=(-0.18, 0, 0), mat=m_iron),
        add_box("BackArmR", (0.08, 0.08, 0.48), location=(0.78, 0.24, 0.64), rotation=(-0.18, 0, 0), mat=m_iron),
    ]
    for sy in [-0.18, -0.02, 0.14]:
        parts.append(add_box(f"Seat_{sy}", (1.88, 0.13, 0.045), location=(0, sy, 0.46), mat=m_wood, bevel=0.008))
    for sz in [0.64, 0.80]:
        parts.append(add_box(f"Back_{sz}", (1.88, 0.045, 0.13), location=(0, 0.24 + (sz - 0.64) * 0.18, sz), rotation=(-0.18, 0, 0), mat=m_wood, bevel=0.008))
    join_objects(parts, "ParkBench")
    export_glb("prop_bench.glb")

    # 5. Street Electric Scooter (街头小电驴 — quintessential Chinese street detail!)
    clear_scene()
    m_body = make_mat("ScooterBody", (0.94, 0.93, 0.90), roughness=0.28, coat=0.55)
    m_accent = make_mat("ScooterAccent", (0.20, 0.68, 0.58), roughness=0.32, coat=0.45)
    m_dark = make_mat("ScooterDark", (0.10, 0.11, 0.12), roughness=0.72)
    m_seat = make_mat("ScooterSeat", (0.26, 0.18, 0.14), roughness=0.68)
    m_lamp = make_mat("ScooterLamp", (0.98, 0.96, 0.88), roughness=0.15)
    parts = [
        add_cylinder("WheelF", 0.23, 0.23, 0.10, segments=16, location=(0, -0.56, 0.23), rotation=(0, math.pi / 2, 0), mat=m_dark),
        add_cylinder("WheelR", 0.23, 0.23, 0.10, segments=16, location=(0, 0.54, 0.23), rotation=(0, math.pi / 2, 0), mat=m_dark),
        add_box("Floorboard", (0.40, 0.68, 0.11), location=(0, -0.02, 0.26), mat=m_dark, bevel=0.02),
        add_box("RearHull", (0.42, 0.72, 0.40), location=(0, 0.42, 0.54), mat=m_accent, bevel=0.06, smooth=True),
        add_box("Seat", (0.36, 0.60, 0.13), location=(0, 0.36, 0.78), mat=m_seat, bevel=0.04, smooth=True),
        add_box("FrontShield", (0.42, 0.24, 0.68), location=(0, -0.44, 0.62), rotation=(0.18, 0, 0), mat=m_body, bevel=0.06, smooth=True),
        add_cylinder("Headlight", 0.08, 0.08, 0.08, segments=14, location=(0, -0.58, 0.86), rotation=(math.pi / 2, 0, 0), mat=m_lamp),
        add_cylinder("Handlebar", 0.022, 0.022, 0.64, segments=10, location=(0, -0.40, 1.00), rotation=(0, math.pi / 2, 0), mat=m_dark),
        add_box("Basket", (0.34, 0.24, 0.22), location=(0, -0.66, 0.70), mat=m_dark, bevel=0.015),
    ]
    join_objects(parts, "Scooter")
    export_glb("prop_scooter.glb")

    # 6. Dual Recycling/Trash Bin
    clear_scene()
    m_bin_l = make_mat("BinBlue", (0.16, 0.44, 0.72), roughness=0.45)
    m_bin_r = make_mat("BinGrey", (0.32, 0.35, 0.38), roughness=0.50)
    m_dark = make_mat("BinDark", (0.10, 0.11, 0.12), roughness=0.65)
    parts = [
        add_box("BinL", (0.46, 0.44, 0.96), location=(-0.26, 0, 0.48), mat=m_bin_l, bevel=0.03),
        add_box("BinR", (0.46, 0.44, 0.96), location=(0.26, 0, 0.48), mat=m_bin_r, bevel=0.03),
        add_box("Roof", (1.06, 0.54, 0.08), location=(0, 0, 1.12), mat=m_dark, bevel=0.02),
        add_box("SlotL", (0.30, 0.08, 0.14), location=(-0.26, -0.21, 0.80), mat=m_dark),
        add_box("SlotR", (0.30, 0.08, 0.14), location=(0.26, -0.21, 0.80), mat=m_dark),
    ]
    join_objects(parts, "TrashBin")
    export_glb("prop_trash_bin.glb")

    # 7. Park Gazebo Pavilion (街心公园凉亭)
    clear_scene()
    m_stone = make_mat("PavStone", (0.76, 0.75, 0.72), roughness=0.82)
    m_pillar = make_mat("PavWood", (0.46, 0.22, 0.16), roughness=0.64)
    m_tile = make_mat("PavRoof", (0.24, 0.28, 0.32), roughness=0.72)
    parts = [
        add_cylinder("Plinth", 3.6, 3.9, 0.32, segments=8, location=(0, 0, 0.16), mat=m_stone, smooth=False),
        add_cylinder("RoofLower", 4.4, 1.6, 1.25, segments=8, location=(0, 0, 3.85), mat=m_tile, smooth=False),
        add_cylinder("RoofUpper", 1.9, 0.18, 0.95, segments=8, location=(0, 0, 4.85), mat=m_tile, smooth=False),
    ]
    for k in range(6):
        a = (k / 6.0) * math.pi * 2.0 + math.pi / 6.0
        px, py = math.cos(a) * 2.85, math.sin(a) * 2.85
        parts.append(add_cylinder(f"Col_{k}", 0.14, 0.13, 3.1, segments=12, location=(px, py, 1.85), mat=m_pillar))
    join_objects(parts, "ParkPavilion")
    export_glb("prop_park_pavilion.glb")


# ---------------------------------------------------------------------------
# 5. HOME BEDROOM & CONVENIENCE STORE INTERIOR PROPS
# ---------------------------------------------------------------------------

def generate_home_and_shop_props():
    # 1. Detailed Bedroom Wooden Bed (睡醒的床!)
    clear_scene()
    m_wood = make_mat("BedWood", (0.54, 0.36, 0.22), roughness=0.62)
    m_sheet = make_mat("BedSheet", (0.94, 0.93, 0.90), roughness=0.86)
    m_quilt = make_mat("BedQuilt", (0.48, 0.64, 0.78), roughness=0.88)
    m_quilt_in = make_mat("BedQuiltIn", (0.92, 0.90, 0.84), roughness=0.88)
    m_pillow = make_mat("BedPillow", (0.96, 0.96, 0.95), roughness=0.85)

    parts = [
        # Bed wooden frame & 4 legs
        add_box("Frame", (1.88, 2.24, 0.24), location=(0, 0, 0.34), mat=m_wood, bevel=0.02),
        add_box("Headboard", (1.92, 0.12, 1.08), location=(0, 1.12, 0.64), mat=m_wood, bevel=0.03),
        add_box("Footboard", (1.92, 0.10, 0.56), location=(0, -1.12, 0.36), mat=m_wood, bevel=0.025),
        # Mattress
        add_box("Mattress", (1.76, 2.08, 0.26), location=(0, 0, 0.56), mat=m_sheet, bevel=0.06, smooth=True),
        # Cozy rumpled quilt (slightly pulled back where player just got up!)
        add_box("QuiltMain", (1.82, 1.48, 0.14), location=(0, -0.26, 0.70), mat=m_quilt, bevel=0.05, smooth=True),
        add_box("QuiltFold", (1.76, 0.34, 0.12), location=(0.06, 0.44, 0.73), rotation=(0.15, 0.06, 0.14), mat=m_quilt_in, bevel=0.04, smooth=True),
        # Two soft plump pillows
        add_box("PillowL", (0.68, 0.42, 0.18), location=(-0.42, 0.80, 0.75), rotation=(0.24, 0, 0.06), mat=m_pillow, bevel=0.07, smooth=True),
        add_box("PillowR", (0.68, 0.42, 0.18), location=(0.42, 0.80, 0.75), rotation=(0.22, 0, -0.08), mat=m_pillow, bevel=0.07, smooth=True),
    ]
    for lx in [-0.84, 0.84]:
        for ly in [-1.02, 1.02]:
            parts.append(add_box(f"Leg_{lx}_{ly}", (0.10, 0.10, 0.24), location=(lx, ly, 0.12), mat=m_wood))
    join_objects(parts, "Bed")
    export_glb("prop_bed.glb")

    # 2. Nightstand + Warm Bedside Lamp + Alarm Clock
    clear_scene()
    m_wood = make_mat("NSWood", (0.52, 0.34, 0.20), roughness=0.60)
    m_metal = make_mat("NSMetal", (0.76, 0.72, 0.56), roughness=0.30, metallic=0.8)
    m_shade = make_mat("LampShade", (0.98, 0.90, 0.72), roughness=0.5, emission=(1.0, 0.84, 0.52), emission_strength=0.95)
    m_clk = make_mat("ClkBody", (0.82, 0.22, 0.18), roughness=0.35)
    m_face = make_mat("ClkFace", (0.96, 0.96, 0.94), roughness=0.2)
    parts = [
        add_box("Cabinet", (0.62, 0.50, 0.62), location=(0, 0, 0.34), mat=m_wood, bevel=0.02),
        add_box("Drawer1", (0.54, 0.04, 0.22), location=(0, -0.25, 0.46), mat=m_wood, bevel=0.01),
        add_box("Drawer2", (0.54, 0.04, 0.22), location=(0, -0.25, 0.20), mat=m_wood, bevel=0.01),
        add_uv_sphere("Knob1", 0.022, location=(0, -0.28, 0.46), mat=m_metal),
        add_uv_sphere("Knob2", 0.022, location=(0, -0.28, 0.20), mat=m_metal),
        # Bedside lamp
        add_cylinder("LampBase", 0.085, 0.06, 0.05, segments=14, location=(-0.12, 0.04, 0.675), mat=m_metal),
        add_cylinder("LampStem", 0.018, 0.018, 0.24, segments=10, location=(-0.12, 0.04, 0.80), mat=m_metal),
        add_cylinder("LampShade", 0.14, 0.09, 0.20, segments=16, location=(-0.12, 0.04, 0.96), mat=m_shade),
        # Small alarm clock
        add_cylinder("Clock", 0.065, 0.065, 0.045, segments=14, location=(0.15, -0.06, 0.72), rotation=(math.pi / 2, 0, -0.25), mat=m_clk),
        add_cylinder("ClockFace", 0.052, 0.052, 0.050, segments=14, location=(0.15, -0.06, 0.72), rotation=(math.pi / 2, 0, -0.25), mat=m_face),
    ]
    join_objects(parts, "Nightstand")
    export_glb("prop_nightstand.glb")

    # 3. Bedroom PC Desk & Chair
    clear_scene()
    m_wood = make_mat("DeskWood", (0.64, 0.48, 0.32), roughness=0.58)
    m_leg = make_mat("DeskSteel", (0.18, 0.20, 0.22), roughness=0.45, metallic=0.6)
    m_scr = make_mat("ScreenGlow", (0.30, 0.56, 0.78), roughness=0.15, emission=(0.24, 0.48, 0.72), emission_strength=0.65)
    m_chair = make_mat("ChairFab", (0.28, 0.32, 0.40), roughness=0.80)
    parts = [
        add_box("Top", (1.50, 0.75, 0.06), location=(0, 0, 0.76), mat=m_wood, bevel=0.015),
        add_box("LegL", (0.06, 0.66, 0.74), location=(-0.68, 0, 0.37), mat=m_leg),
        add_box("LegR", (0.06, 0.66, 0.74), location=(0.68, 0, 0.37), mat=m_leg),
        # Monitor + Keyboard + PC Tower
        add_box("MonBase", (0.24, 0.18, 0.03), location=(0, 0.18, 0.805), mat=m_leg),
        add_box("MonNeck", (0.06, 0.06, 0.18), location=(0, 0.22, 0.90), mat=m_leg),
        add_box("MonFrame", (0.72, 0.04, 0.44), location=(0, 0.20, 1.14), mat=m_leg, bevel=0.01),
        add_box("MonDisplay", (0.66, 0.045, 0.38), location=(0, 0.195, 1.14), mat=m_scr),
        add_box("Keyboard", (0.44, 0.15, 0.025), location=(-0.06, -0.10, 0.805), mat=m_leg, bevel=0.005),
        add_box("Tower", (0.24, 0.46, 0.48), location=(0.50, 0.04, 1.03), mat=m_leg, bevel=0.015),
        # Chair tucked in front
        add_box("ChairSeat", (0.50, 0.48, 0.09), location=(-0.05, -0.62, 0.46), mat=m_chair, bevel=0.03),
        add_box("ChairBack", (0.48, 0.08, 0.56), location=(-0.05, -0.84, 0.76), rotation=(-0.10, 0, 0), mat=m_chair, bevel=0.03),
        add_cylinder("ChairPost", 0.04, 0.04, 0.36, segments=10, location=(-0.05, -0.62, 0.24), mat=m_leg),
        add_cylinder("ChairBase", 0.28, 0.28, 0.05, segments=5, location=(-0.05, -0.62, 0.05), mat=m_leg),
    ]
    join_objects(parts, "BedroomDesk")
    export_glb("prop_desk.glb")

    # 4. Wardrobe
    clear_scene()
    m_wood = make_mat("WardWood", (0.58, 0.42, 0.28), roughness=0.62)
    m_trim = make_mat("WardTrim", (0.42, 0.28, 0.18), roughness=0.65)
    m_metal = make_mat("WardMetal", (0.76, 0.74, 0.68), roughness=0.3, metallic=0.8)
    parts = [
        add_box("Body", (1.60, 0.64, 2.20), location=(0, 0, 1.10), mat=m_wood, bevel=0.025),
        add_box("DoorL", (0.74, 0.04, 2.02), location=(-0.39, -0.32, 1.10), mat=m_wood, bevel=0.01),
        add_box("DoorR", (0.74, 0.04, 2.02), location=(0.39, -0.32, 1.10), mat=m_wood, bevel=0.01),
        add_box("Crown", (1.68, 0.70, 0.08), location=(0, 0, 2.22), mat=m_trim),
        add_cylinder("HandleL", 0.014, 0.014, 0.18, segments=8, location=(-0.08, -0.36, 1.12), mat=m_metal),
        add_cylinder("HandleR", 0.014, 0.014, 0.18, segments=8, location=(0.08, -0.36, 1.12), mat=m_metal),
    ]
    join_objects(parts, "Wardrobe")
    export_glb("prop_wardrobe.glb")

    # 5. Convenience Store Snack Shelf (满载零食的便利店货架)
    clear_scene()
    m_steel = make_mat("ShelfSteel", (0.88, 0.89, 0.90), roughness=0.45, metallic=0.35)
    m_trim = make_mat("ShelfTag", (0.94, 0.36, 0.14), roughness=0.4)
    snack_mats = [
        make_mat("SnackRed", (0.86, 0.20, 0.18), roughness=0.38),
        make_mat("SnackYellow", (0.95, 0.76, 0.14), roughness=0.38),
        make_mat("SnackBlue", (0.18, 0.56, 0.88), roughness=0.38),
        make_mat("SnackGreen", (0.20, 0.72, 0.38), roughness=0.38),
        make_mat("SnackOrange", (0.94, 0.50, 0.12), roughness=0.38),
    ]
    parts = [
        add_box("BackPanel", (2.40, 0.08, 1.85), location=(0, 0.24, 0.925), mat=m_steel),
        add_box("BaseDeck", (2.40, 0.62, 0.16), location=(0, 0, 0.08), mat=m_steel),
    ]
    rng = random.Random(101)
    for row_idx, sz in enumerate([0.48, 0.92, 1.36, 1.76]):
        parts.append(add_box(f"Deck_{row_idx}", (2.38, 0.54, 0.045), location=(0, 0.02, sz), mat=m_steel))
        parts.append(add_box(f"PriceStrip_{row_idx}", (2.38, 0.03, 0.045), location=(0, -0.25, sz), mat=m_trim))
        # Populate colorful snack bags/boxes/bottles!
        for c in range(9):
            px = -1.00 + c * 0.25
            mat_s = snack_mats[(row_idx * 3 + c) % len(snack_mats)]
            if row_idx % 2 == 0:
                parts.append(add_box(f"Bag_{row_idx}_{c}", (0.17, 0.14, 0.24 + rng.uniform(0, 0.06)), location=(px, -0.04, sz + 0.15), mat=mat_s, bevel=0.025, smooth=True))
            else:
                parts.append(add_cylinder(f"Btl_{row_idx}_{c}", 0.045, 0.045, 0.22, segments=10, location=(px - 0.04, -0.05, sz + 0.13), mat=mat_s))
                parts.append(add_cylinder(f"Btl2_{row_idx}_{c}", 0.045, 0.045, 0.22, segments=10, location=(px + 0.05, -0.05, sz + 0.13), mat=mat_s))
    join_objects(parts, "ShopShelf")
    export_glb("prop_shelf.glb")

    # 6. Convenience Store Beverage Fridge (冷饮展示冰柜)
    clear_scene()
    m_body = make_mat("FridgeBody", (0.20, 0.24, 0.28), roughness=0.35, metallic=0.4)
    m_in = make_mat("FridgeLight", (0.90, 0.96, 1.0), roughness=0.2, emission=(0.76, 0.90, 1.0), emission_strength=0.95)
    m_glass = make_mat("FridgeGlass", (0.78, 0.92, 0.98), roughness=0.08, alpha=0.28)
    can_mats = [
        make_mat("DrinkTea", (0.86, 0.42, 0.12), roughness=0.25),
        make_mat("DrinkCola", (0.82, 0.12, 0.14), roughness=0.25),
        make_mat("DrinkWater", (0.22, 0.70, 0.94), roughness=0.20),
        make_mat("DrinkGreen", (0.22, 0.78, 0.36), roughness=0.25),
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
            parts.append(add_cylinder(f"Drink_{r}_{c}", 0.045, 0.045, 0.22, segments=10, location=(-0.82 + c * 0.23, -0.06, rz + 0.13), mat=can_mats[(r + c) % 4]))
    join_objects(parts, "ShopFridge")
    export_glb("prop_fridge.glb")

    # 7. Convenience Store Checkout Counter + Register + Oden Warmer + Gas Mask Display!
    clear_scene()
    m_base = make_mat("CntWood", (0.76, 0.64, 0.48), roughness=0.58)
    m_top = make_mat("CntTop", (0.94, 0.94, 0.92), roughness=0.32)
    m_dark = make_mat("CntDark", (0.14, 0.16, 0.18), roughness=0.45)
    m_screen = make_mat("POSScreen", (0.28, 0.78, 0.96), roughness=0.15, emission=(0.24, 0.74, 0.95), emission_strength=0.9)
    m_steel = make_mat("OdenSteel", (0.78, 0.80, 0.84), roughness=0.22, metallic=0.88)
    m_sausage = make_mat("Sausage", (0.78, 0.24, 0.14), roughness=0.28, coat=0.6)
    m_gm = make_mat("DispMask", (0.18, 0.22, 0.20), roughness=0.5)
    m_gm_acc = make_mat("DispMaskAcc", (0.88, 0.66, 0.14), roughness=0.4)

    parts = [
        add_box("CounterBody", (3.40, 0.86, 0.98), location=(0, 0, 0.49), mat=m_base, bevel=0.03),
        add_box("CounterTop", (3.50, 0.94, 0.07), location=(0, 0, 1.01), mat=m_top, bevel=0.02),
        # POS Cash Register
        add_box("POSBase", (0.44, 0.36, 0.12), location=(-0.75, 0.0, 1.10), mat=m_dark, bevel=0.015),
        add_box("POSMonitor", (0.42, 0.06, 0.32), location=(-0.75, 0.06, 1.34), rotation=(-0.22, 0, 0), mat=m_dark, bevel=0.01),
        add_box("POSScreen", (0.36, 0.07, 0.26), location=(-0.75, 0.055, 1.34), rotation=(-0.22, 0, 0), mat=m_screen),
        # Roasted Sausage Roller Grill (烤肠机!)
        add_box("GrillBase", (0.58, 0.44, 0.16), location=(0.25, -0.05, 1.12), mat=m_steel, bevel=0.02),
        add_box("GrillHood", (0.56, 0.42, 0.24), location=(0.25, -0.05, 1.32), mat=m_steel, bevel=0.02),
        # Display box with Gas Mask on display!
        add_box("MaskPedestal", (0.42, 0.36, 0.10), location=(1.15, -0.06, 1.09), mat=m_dark, bevel=0.015),
        add_uv_sphere("DispMaskFace", 0.12, u_seg=14, v_seg=10, location=(1.15, -0.06, 1.26), mat=m_gm),
        add_cylinder("DispFilterL", 0.048, 0.048, 0.07, segments=12, location=(1.05, -0.14, 1.20), rotation=(math.pi / 2, 0.4, 0.4), mat=m_gm_acc),
        add_cylinder("DispFilterR", 0.048, 0.048, 0.07, segments=12, location=(1.25, -0.14, 1.20), rotation=(math.pi / 2, -0.4, -0.4), mat=m_gm_acc),
    ]
    for si in range(5):
        parts.append(add_capsule(f"Sausage_{si}", 0.024, 0.18, segs=10, rings=4, location=(0.06 + si * 0.095, -0.05, 1.22), rotation=(math.pi / 2, 0, 0), mat=m_sausage))
    join_objects(parts, "ShopCounter")
    export_glb("prop_counter.glb")

    # 8. Shopkeeper NPC (friendly convenience store clerk behind counter!)
    clear_scene()
    m_skin = make_mat("ClerkSkin", (0.90, 0.76, 0.66), roughness=0.58)
    m_hair = make_mat("ClerkHair", (0.14, 0.12, 0.12), roughness=0.72)
    m_vest = make_mat("ClerkVest", (0.14, 0.56, 0.44), roughness=0.75)
    m_shirt = make_mat("ClerkShirt", (0.94, 0.95, 0.96), roughness=0.72)
    m_pants = make_mat("ClerkPants", (0.20, 0.22, 0.26), roughness=0.76)
    m_eye = make_mat("ClerkEye", (0.08, 0.08, 0.10), roughness=0.2)
    parts = [
        add_cylinder("Legs", 0.18, 0.20, 0.84, segments=14, location=(0, 0, 0.42), mat=m_pants),
        add_cylinder("Torso", 0.22, 0.20, 0.58, segments=16, location=(0, 0, 1.12), mat=m_vest),
        add_box("ShirtFront", (0.16, 0.06, 0.34), location=(0, -0.19, 1.22), mat=m_shirt),
        add_capsule("ArmL", 0.065, 0.46, location=(-0.27, -0.02, 1.14), rotation=(0.15, 0, -0.12), mat=m_shirt),
        add_capsule("ArmR", 0.065, 0.46, location=(0.27, -0.02, 1.14), rotation=(0.15, 0, 0.12), mat=m_shirt),
        add_cylinder("Neck", 0.06, 0.06, 0.10, segments=12, location=(0, 0, 1.44), mat=m_skin),
        add_uv_sphere("Head", 0.155, u_seg=18, v_seg=14, scale=(0.95, 0.96, 1.06), location=(0, 0, 1.62), mat=m_skin),
        add_uv_sphere("Hair", 0.162, u_seg=16, v_seg=12, scale=(1.0, 1.0, 0.85), location=(0, 0.02, 1.68), mat=m_hair),
        add_uv_sphere("EyeL", 0.016, location=(-0.055, -0.145, 1.63), mat=m_eye),
        add_uv_sphere("EyeR", 0.016, location=(0.055, -0.145, 1.63), mat=m_eye),
        # Visor cap
        add_box("CapPeak", (0.24, 0.16, 0.03), location=(0, -0.15, 1.73), rotation=(0.15, 0, 0), mat=m_vest, bevel=0.01),
    ]
    join_objects(parts, "ShopClerk")
    export_glb("npc_clerk.glb")


# ---------------------------------------------------------------------------
# 6. ARCADE CABINETS — STAR ASSET: MAIMAI DX (舞萌 DX) + CLAW + RACER + RHYTHM
# ---------------------------------------------------------------------------

def generate_arcade_maimai():
    """
    Signature maimai DX (舞萌 DX) Arcade Cabinet ("洗衣机")!
    Iconic glossy rounded white/sky-blue chassis, big circular display ring,
    8 glowing outer ring buttons at exact 45-degree spacing, center camera & card reader,
    coin slot, foot platform, and illuminated top marquee!
    """
    clear_scene()
    m_white = make_mat("MaiWhite", (0.95, 0.97, 0.99), roughness=0.18, coat=0.75)
    m_cyan = make_mat("MaiCyan", (0.18, 0.76, 0.98), roughness=0.22, coat=0.65)
    m_pink = make_mat("MaiPink", (0.98, 0.36, 0.68), roughness=0.24, emission=(0.98, 0.34, 0.66), emission_strength=1.15)
    m_gold = make_mat("MaiGold", (1.0, 0.82, 0.18), roughness=0.22, emission=(1.0, 0.78, 0.14), emission_strength=1.2)
    m_dark = make_mat("MaiDark", (0.14, 0.16, 0.22), roughness=0.52)
    m_screen = make_mat("MaiScreen", (0.12, 0.24, 0.42), roughness=0.08, emission=(0.18, 0.44, 0.78), emission_strength=1.35, coat=0.9)
    m_ring_led = make_mat("MaiRingLED", (0.36, 0.92, 1.0), roughness=0.12, emission=(0.30, 0.92, 1.0), emission_strength=2.2)
    m_btn = make_mat("MaiBtn", (0.96, 0.98, 1.0), roughness=0.15, emission=(0.76, 0.94, 1.0), emission_strength=1.15)
    m_marquee = make_mat("MaiMarquee", (0.28, 0.84, 1.0), roughness=0.18, emission=(0.36, 0.86, 1.0), emission_strength=1.85)
    m_pad = make_mat("MaiFootPad", (0.20, 0.22, 0.28), roughness=0.78)

    parts = [
        # Lower base pedestal & front player foot platform
        add_box("FootPlatform", (1.18, 0.62, 0.08), location=(0, -0.68, 0.04), mat=m_pad, bevel=0.02),
        add_box("FootEdgeLED", (1.14, 0.05, 0.04), location=(0, -0.98, 0.05), mat=m_ring_led),
        add_box("LowerPedestal", (1.14, 0.92, 0.78), location=(0, 0.05, 0.40), mat=m_white, bevel=0.08, smooth=True),
        add_box("LowerAccent", (1.18, 0.18, 0.56), location=(0, -0.36, 0.40), mat=m_cyan, bevel=0.04, smooth=True),

        # Iconic rounded washing-machine upper cabinet torso
        add_box("UpperCabinet", (1.24, 0.96, 1.28), location=(0, 0.08, 1.38), mat=m_white, bevel=0.18, smooth=True),
        # Side sculpted cyan trim wings
        add_box("SideWingL", (0.12, 0.82, 1.22), location=(-0.60, 0.02, 1.38), mat=m_cyan, bevel=0.05, smooth=True),
        add_box("SideWingR", (0.12, 0.82, 1.22), location=(0.60, 0.02, 1.38), mat=m_cyan, bevel=0.05, smooth=True),

        # Tilted circular "washing machine" display & button bezel assembly (facing -Y)
        add_cylinder("OuterBezel", 0.54, 0.56, 0.18, segments=32, location=(0, -0.40, 1.40), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_white),
        add_torus("BezelNeonRing", 0.46, 0.022, seg_maj=32, seg_min=10, location=(0, -0.495, 1.408), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_ring_led),
        # Main Circular LCD Display Screen!
        add_cylinder("CircleScreen", 0.42, 0.42, 0.05, segments=32, location=(0, -0.475, 1.405), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_screen),
        # Decorative vibrant maimai-style rings & note accents right on the screen face!
        add_torus("ScreenJudgeRing", 0.35, 0.012, seg_maj=32, seg_min=8, location=(0, -0.502, 1.408), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_gold),
        add_torus("ScreenNoteRing1", 0.18, 0.016, seg_maj=24, seg_min=8, location=(-0.08, -0.504, 1.44), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_pink),
        add_torus("ScreenNoteRing2", 0.10, 0.014, seg_maj=20, seg_min=8, location=(0.14, -0.504, 1.34), rotation=(math.pi / 2 + 0.10, 0, 0), mat=m_ring_led),

        # Coin slot & Aime/QR card reader right below the circle
        add_box("ControlShelf", (0.98, 0.24, 0.12), location=(0, -0.48, 0.82), mat=m_dark, bevel=0.025),
        add_box("CardReader", (0.22, 0.16, 0.04), location=(0.24, -0.52, 0.89), rotation=(0.35, 0, 0), mat=m_ring_led, bevel=0.01),
        add_box("CoinMech", (0.14, 0.08, 0.16), location=(-0.28, -0.50, 0.72), mat=m_dark, bevel=0.01),
        add_box("CoinSlotGlow", (0.04, 0.09, 0.08), location=(-0.28, -0.51, 0.74), mat=m_gold),

        # Upper camera bar & curved glowing DX Marquee Header!
        add_box("CameraBar", (0.48, 0.14, 0.10), location=(0, -0.42, 2.02), mat=m_dark, bevel=0.02),
        add_cylinder("CamLens", 0.032, 0.032, 0.06, segments=12, location=(0, -0.49, 2.02), rotation=(math.pi / 2, 0, 0), mat=m_ring_led),
        add_box("MarqueeFrame", (1.22, 0.24, 0.36), location=(0, -0.18, 2.24), mat=m_white, bevel=0.06, smooth=True),
        add_box("MarqueeGlow", (1.06, 0.08, 0.24), location=(0, -0.28, 2.24), mat=m_marquee, bevel=0.02),
        add_box("MarqueePinkBadge", (0.28, 0.09, 0.14), location=(0.32, -0.29, 2.24), mat=m_pink, bevel=0.02),
        # Overhead speaker domes
        add_uv_sphere("SpkL", 0.11, location=(-0.44, -0.34, 1.98), mat=m_cyan),
        add_uv_sphere("SpkR", 0.11, location=(0.44, -0.34, 1.98), mat=m_cyan),
    ]

    # Exact 8 physical glowing outer buttons around the ring (at 22.5 + k*45 degrees!)
    ring_r = 0.485
    tilt = 0.10
    for k in range(8):
        ang = math.radians(22.5 + k * 45.0)
        bx = math.sin(ang) * ring_r
        bz_off = math.cos(ang) * ring_r
        by = -0.495 - bz_off * math.sin(tilt)
        bz = 1.408 + bz_off * math.cos(tilt)
        parts.append(add_box(
            f"MaiBtn_{k+1}",
            (0.115, 0.055, 0.072),
            location=(bx, by, bz),
            rotation=(tilt, ang, 0),
            mat=m_btn,
            bevel=0.016,
            smooth=True,
        ))

    join_objects(parts, "ArcadeMaimaiDX")
    export_glb("arcade_maimai.glb")


def generate_other_arcades():
    # 1. Claw Machine (抓娃娃机)
    clear_scene()
    m_pink = make_mat("ClawPink", (0.94, 0.44, 0.62), roughness=0.30, coat=0.5)
    m_white = make_mat("ClawWhite", (0.95, 0.95, 0.97), roughness=0.25)
    m_glow = make_mat("ClawGlow", (1.0, 0.94, 0.82), roughness=0.15, emission=(1.0, 0.90, 0.72), emission_strength=1.1)
    m_dark = make_mat("ClawDark", (0.14, 0.15, 0.18), roughness=0.5)
    plush_mats = [
        make_mat("Plush1", (0.96, 0.82, 0.32), roughness=0.9),
        make_mat("Plush2", (0.42, 0.80, 0.96), roughness=0.9),
        make_mat("Plush3", (0.96, 0.56, 0.68), roughness=0.9),
    ]
    parts = [
        add_box("Lower", (0.96, 0.92, 0.92), location=(0, 0, 0.46), mat=m_pink, bevel=0.03),
        add_box("TopCap", (0.98, 0.94, 0.24), location=(0, 0, 2.02), mat=m_pink, bevel=0.03),
        add_box("TopLight", (0.86, 0.08, 0.14), location=(0, -0.45, 2.02), mat=m_glow),
        # 4 corner posts framing glass case
        add_box("PostFL", (0.08, 0.08, 1.02), location=(-0.44, -0.42, 1.42), mat=m_white),
        add_box("PostFR", (0.08, 0.08, 1.02), location=(0.44, -0.42, 1.42), mat=m_white),
        add_box("PostBL", (0.08, 0.08, 1.02), location=(-0.44, 0.42, 1.42), mat=m_white),
        add_box("PostBR", (0.08, 0.08, 1.02), location=(0.44, 0.42, 1.42), mat=m_white),
        add_box("BackWall", (0.88, 0.06, 1.02), location=(0, 0.42, 1.42), mat=m_glow),
        # Claw gantry + prongs
        add_cylinder("ClawRod", 0.02, 0.02, 0.34, segments=8, location=(0.05, 0, 1.72), mat=m_dark),
        add_uv_sphere("ClawHead", 0.065, location=(0.05, 0, 1.54), mat=m_white),
        # Joystick + prize chute
        add_box("CtrlBox", (0.92, 0.24, 0.12), location=(0, -0.52, 0.92), mat=m_white, bevel=0.02),
        add_uv_sphere("JoyBall", 0.04, location=(-0.18, -0.54, 1.04), mat=m_pink),
        add_box("PrizeChute", (0.34, 0.08, 0.38), location=(-0.22, -0.45, 0.42), mat=m_dark),
    ]
    # Cute plushies piled inside!
    for i, (px, py, pz) in enumerate([(-0.20, 0.05, 1.04), (0.16, 0.12, 1.06), (0.0, -0.10, 1.05), (0.24, -0.12, 1.04), (-0.08, 0.18, 1.18)]):
        parts.append(add_uv_sphere(f"Plush_{i}", 0.13, u_seg=10, v_seg=8, location=(px, py, pz), mat=plush_mats[i % 3]))
    join_objects(parts, "ArcadeClaw")
    export_glb("arcade_claw.glb")

    # 2. Seated Arcade Racer (坐式赛车街机)
    clear_scene()
    m_red = make_mat("RacerRed", (0.88, 0.18, 0.18), roughness=0.25, coat=0.65)
    m_dark = make_mat("RacerDark", (0.12, 0.13, 0.16), roughness=0.55)
    m_scr = make_mat("RacerScr", (0.98, 0.56, 0.16), roughness=0.12, emission=(0.98, 0.52, 0.14), emission_strength=1.2)
    m_neon = make_mat("RacerNeon", (0.16, 0.88, 1.0), roughness=0.15, emission=(0.14, 0.88, 1.0), emission_strength=1.7)
    parts = [
        add_box("BaseDeck", (1.06, 2.05, 0.14), location=(0, 0, 0.07), mat=m_dark, bevel=0.02),
        add_box("FrontCab", (1.02, 0.92, 1.72), location=(0, 0.56, 0.98), mat=m_red, bevel=0.08, smooth=True),
        add_box("Screen", (0.86, 0.06, 0.56), location=(0, 0.08, 1.24), mat=m_scr),
        add_box("Marquee", (0.96, 0.16, 0.24), location=(0, 0.14, 1.92), mat=m_neon, bevel=0.02),
        add_box("Dash", (0.92, 0.36, 0.34), location=(0, -0.02, 0.78), mat=m_dark, bevel=0.04),
        add_torus("Wheel", 0.16, 0.026, seg_maj=16, seg_min=8, location=(0, -0.22, 0.92), rotation=(math.pi / 2 - 0.35, 0, 0), mat=m_dark),
        # Bucket racing seat
        add_box("SeatBase", (0.58, 0.54, 0.22), location=(0, -0.68, 0.34), mat=m_dark, bevel=0.04),
        add_box("SeatBack", (0.56, 0.16, 0.84), location=(0, -0.92, 0.82), rotation=(-0.18, 0, 0), mat=m_red, bevel=0.05),
    ]
    join_objects(parts, "ArcadeRacer")
    export_glb("arcade_racer.glb")

    # 3. Taiko / Rhythm Arcade Cabinet (太鼓/音游框体)
    clear_scene()
    m_yel = make_mat("RhyYellow", (0.98, 0.74, 0.12), roughness=0.28, coat=0.5)
    m_red = make_mat("RhyRed", (0.92, 0.24, 0.20), roughness=0.30, coat=0.5)
    m_drum = make_mat("DrumSkin", (0.96, 0.92, 0.82), roughness=0.45)
    m_scr = make_mat("RhyScr", (0.24, 0.82, 0.96), roughness=0.12, emission=(0.24, 0.78, 0.96), emission_strength=1.2)
    parts = [
        add_box("Body", (1.28, 0.88, 1.98), location=(0, 0.10, 0.99), mat=m_yel, bevel=0.06),
        add_box("Header", (1.32, 0.28, 0.32), location=(0, -0.18, 2.08), mat=m_red, bevel=0.04),
        add_box("Screen", (1.02, 0.06, 0.62), location=(0, -0.35, 1.44), mat=m_scr),
        add_box("DrumStand", (1.18, 0.56, 0.74), location=(0, -0.52, 0.37), mat=m_red, bevel=0.04),
        add_cylinder("DrumL", 0.24, 0.24, 0.20, segments=20, location=(-0.32, -0.56, 0.88), rotation=(0.45, 0, 0), mat=m_drum),
        add_cylinder("DrumR", 0.24, 0.24, 0.20, segments=20, location=(0.32, -0.56, 0.88), rotation=(0.45, 0, 0), mat=m_drum),
    ]
    join_objects(parts, "ArcadeRhythm")
    export_glb("arcade_rhythm.glb")


# ---------------------------------------------------------------------------
# 7. DETAILED URBAN BUILDINGS (4 Distinct Multi-Story Architectural Styles)
# ---------------------------------------------------------------------------

def generate_city_buildings():
    # 1. Older 6-story Chinese Residential Block (经典小区多层住宅楼 — 阳台/空调外机/底商)
    clear_scene()
    m_wall = make_mat("ResWallA", (0.85, 0.78, 0.68), roughness=0.84)
    m_base = make_mat("ResBaseA", (0.56, 0.54, 0.52), roughness=0.86)
    m_roof = make_mat("ResRoofA", (0.34, 0.36, 0.40), roughness=0.88)
    m_win = make_mat("ResWin", (0.20, 0.28, 0.36), roughness=0.18, metallic=0.28)
    m_lit = make_mat("ResWinLit", (1.0, 0.88, 0.58), roughness=0.2, emission=(1.0, 0.84, 0.50), emission_strength=0.65)
    m_frame = make_mat("ResFrame", (0.22, 0.32, 0.36), roughness=0.55)
    m_ac = make_mat("ResAC", (0.86, 0.87, 0.86), roughness=0.58)
    m_awn = make_mat("ResAwn", (0.76, 0.28, 0.22), roughness=0.65)

    w, d, h = 15.0, 10.5, 19.0
    parts = [
        add_box("Mass", (w, d, h), location=(0, 0, h * 0.5), mat=m_wall, bevel=0.06),
        add_box("BasePlinth", (w + 0.3, d + 0.3, 3.4), location=(0, 0, 1.7), mat=m_base),
        add_box("RoofCornice", (w + 0.5, d + 0.5, 0.55), location=(0, 0, h + 0.2), mat=m_roof),
        add_box("StairPenthouse", (3.6, 3.2, 2.5), location=(0, 1.2, h + 1.5), mat=m_wall),
        add_box("ShopAwning", (w - 1.2, 1.35, 0.24), location=(0, -d * 0.5 - 0.60, 3.35), rotation=(0.20, 0, 0), mat=m_awn),
        add_box("ShopGlass", (w - 2.0, 0.16, 2.5), location=(0, -d * 0.5 - 0.16, 1.55), mat=m_lit),
    ]
    for f in range(5):
        wz = 5.0 + f * 2.95
        for c, wx in enumerate([-5.0, -1.65, 1.65, 5.0]):
            lit = ((f * 5 + c) % 4 == 1)
            parts.append(add_box(f"WF_{f}_{c}", (2.1, 0.18, 1.65), location=(wx, -d * 0.5 - 0.05, wz), mat=m_frame))
            parts.append(add_box(f"WG_{f}_{c}", (1.85, 0.12, 1.40), location=(wx, -d * 0.5 - 0.10, wz), mat=m_lit if lit else m_win))
            if c in (0, 3):
                # Protruding balcony slab + railing
                parts.append(add_box(f"Balc_{f}_{c}", (2.6, 0.95, 0.18), location=(wx, -d * 0.5 - 0.45, wz - 0.92), mat=m_base))
                parts.append(add_box(f"Rail_{f}_{c}", (2.6, 0.08, 0.85), location=(wx, -d * 0.5 - 0.88, wz - 0.45), mat=m_frame))
            else:
                parts.append(add_box(f"AC_{f}_{c}", (0.76, 0.36, 0.54), location=(wx + 1.25, -d * 0.5 - 0.20, wz - 0.55), mat=m_ac))
    join_objects(parts, "BldgResA")
    export_glb("bldg_res_a.glb")

    # 2. Modern High-Rise Apartment (现代高层住宅楼)
    clear_scene()
    m_wall = make_mat("ResWallB", (0.78, 0.80, 0.83), roughness=0.76)
    m_accent = make_mat("ResAccB", (0.44, 0.48, 0.54), roughness=0.68)
    m_win = make_mat("ResWinB", (0.18, 0.30, 0.40), roughness=0.14, metallic=0.35, coat=0.5)
    m_lit = make_mat("ResLitB", (1.0, 0.92, 0.72), roughness=0.18, emission=(0.95, 0.86, 0.62), emission_strength=0.55)
    w, d, h = 16.0, 12.0, 28.0
    parts = [
        add_box("Mass", (w, d, h), location=(0, 0, h * 0.5), mat=m_wall, bevel=0.08),
        add_box("CoreVert", (4.2, d + 0.5, h + 1.4), location=(0, 0, h * 0.5 + 0.7), mat=m_accent),
        add_box("RoofCap", (w + 0.4, d + 0.4, 0.7), location=(0, 0, h + 0.35), mat=m_accent),
    ]
    for f in range(8):
        wz = 3.2 + f * 3.1
        for side_y in [-d * 0.5 - 0.06, d * 0.5 + 0.06]:
            for wx in [-5.2, 5.2]:
                lit = ((f + (1 if wx > 0 else 0)) % 3 == 0)
                parts.append(add_box(f"GW_{f}_{wx}_{side_y}", (3.8, 0.14, 1.85), location=(wx, side_y, wz), mat=m_lit if lit else m_win))
                parts.append(add_box(f"Slab_{f}_{wx}_{side_y}", (4.2, 0.75, 0.20), location=(wx, side_y + (-0.34 if side_y < 0 else 0.34), wz - 1.0), mat=m_accent))
    join_objects(parts, "BldgResB")
    export_glb("bldg_res_b.glb")

    # 3. Commercial Retail + Office Mid-Rise (临街商铺+写字楼)
    clear_scene()
    m_stone = make_mat("ComStone", (0.72, 0.70, 0.67), roughness=0.72)
    m_glass = make_mat("ComGlass", (0.16, 0.34, 0.46), roughness=0.12, metallic=0.42, coat=0.7)
    m_lit = make_mat("ComLit", (0.98, 0.90, 0.68), roughness=0.18, emission=(0.95, 0.86, 0.58), emission_strength=0.7)
    m_frame = make_mat("ComFrame", (0.20, 0.22, 0.26), roughness=0.40, metallic=0.65)
    m_sign1 = make_mat("ComSign1", (0.18, 0.56, 0.62), roughness=0.35, emission=(0.18, 0.58, 0.66), emission_strength=0.5)
    m_sign2 = make_mat("ComSign2", (0.86, 0.42, 0.20), roughness=0.35, emission=(0.86, 0.40, 0.18), emission_strength=0.5)

    w, d, h = 18.0, 12.0, 20.5
    parts = [
        add_box("Podium", (w, d, 4.6), location=(0, 0, 2.3), mat=m_frame, bevel=0.05),
        add_box("StoreGlass", (w - 1.4, 0.18, 3.3), location=(0, -d * 0.5 - 0.05, 1.85), mat=m_lit),
        add_box("SignLeft", (7.4, 0.28, 0.95), location=(-4.4, -d * 0.5 - 0.16, 4.15), mat=m_sign1, bevel=0.03),
        add_box("SignRight", (7.4, 0.28, 0.95), location=(4.4, -d * 0.5 - 0.16, 4.15), mat=m_sign2, bevel=0.03),
        add_box("UpperTower", (w - 1.2, d - 1.0, h - 4.6), location=(0, 0.3, 4.6 + (h - 4.6) * 0.5), mat=m_stone, bevel=0.06),
        add_box("RoofHVAC", (4.5, 3.5, 1.6), location=(3.0, 0.8, h + 0.8), mat=m_frame),
    ]
    for f in range(4):
        wz = 6.8 + f * 3.3
        parts.append(add_box(f"RibbonF_{f}", (w - 1.8, 0.18, 1.95), location=(0, -d * 0.5 + 0.44, wz), mat=m_glass))
        parts.append(add_box(f"RibbonB_{f}", (w - 1.8, 0.18, 1.95), location=(0, d * 0.5 + 0.06, wz), mat=m_glass))
    join_objects(parts, "BldgComA")
    export_glb("bldg_com_a.glb")

    # 4. Glass Curtain-Wall Office Skyscraper (玻璃幕墙商务大厦)
    clear_scene()
    m_steel = make_mat("OffSteel", (0.18, 0.22, 0.28), roughness=0.35, metallic=0.72)
    m_glass = make_mat("OffCurtain", (0.20, 0.42, 0.58), roughness=0.10, metallic=0.48, coat=0.82)
    m_lit = make_mat("OffLit", (0.86, 0.94, 0.98), roughness=0.14, emission=(0.64, 0.84, 0.96), emission_strength=0.55)
    w, d, h = 16.5, 14.0, 36.0
    parts = [
        add_box("GlassCore", (w, d, h), location=(0, 0, h * 0.5), mat=m_glass, bevel=0.08),
        add_box("Crown", (w - 2.4, d - 2.2, 3.2), location=(0, 0, h + 1.6), mat=m_steel, bevel=0.06),
        add_cylinder("Spire", 0.18, 0.04, 6.0, segments=8, location=(0, 0, h + 6.0), mat=m_steel),
        add_box("Canopy", (7.8, 2.8, 0.35), location=(0, -d * 0.5 - 1.35, 4.2), mat=m_steel, bevel=0.04),
        add_box("LobbyGlass", (6.8, 0.22, 3.8), location=(0, -d * 0.5 - 0.06, 1.95), mat=m_lit),
    ]
    for fz in range(4, int(h), 4):
        parts.append(add_box(f"Band_{fz}", (w + 0.24, d + 0.24, 0.34), location=(0, 0, fz), mat=m_steel))
    for rx in [-6.0, -2.0, 2.0, 6.0]:
        parts.append(add_box(f"Mullion_{rx}", (0.28, d + 0.32, h), location=(rx, 0, h * 0.5), mat=m_steel))
    join_objects(parts, "BldgComB")
    export_glb("bldg_com_b.glb")


# ---------------------------------------------------------------------------
# Main Pipeline
# ---------------------------------------------------------------------------

def clean_old_glbs():
    for fname in os.listdir(OUT_DIR):
        if fname.endswith(".glb"):
            try:
                os.remove(os.path.join(OUT_DIR, fname))
            except OSError:
                pass


def main():
    print("=== Generating Detailed 3D GLB Assets via Blender 4.0 ===")
    clean_old_glbs()
    generate_player()
    generate_maggots()
    generate_vehicles()
    generate_traffic_light()
    generate_ped_signal()
    generate_street_props()
    generate_home_and_shop_props()
    generate_arcade_maimai()
    generate_other_arcades()
    generate_city_buildings()
    print("=== All assets exported successfully! ===")


if __name__ == "__main__":
    main()
