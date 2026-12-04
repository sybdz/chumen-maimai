"""
Core Blender 3.4+ / 4.0+ procedural modeling toolkit for 《出门打舞萌》.
Provides indie-release-grade geometry builders, smooth organic lofting,
beveled automotive/architectural extrusions, and PBR material helpers.
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

SCRIPT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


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
    specular=0.5,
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

    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = specular
    elif 'Specular' in bsdf.inputs:
        bsdf.inputs['Specular'].default_value = specular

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
            if 'Emission Strength' in bsdf.inputs:
                bsdf.inputs['Emission Strength'].default_value = emission_strength

    if alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        mat.blend_method = 'BLEND'

    return mat


def set_smooth(obj, smooth=True, auto_smooth_angle=None):
    if obj.type != 'MESH':
        return
    for p in obj.data.polygons:
        p.use_smooth = smooth
    if auto_smooth_angle is not None and hasattr(obj.data, 'use_auto_smooth'):
        obj.data.use_auto_smooth = True
        obj.data.auto_smooth_angle = auto_smooth_angle


def create_mesh_obj(
    name,
    bm,
    mat=None,
    smooth=False,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    auto_smooth=None,
):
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
    set_smooth(obj, smooth, auto_smooth_angle=auto_smooth)
    return obj


def add_box(
    name,
    size,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    bevel=0.0,
    bevel_segs=2,
    smooth=False,
):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    sx, sy, sz = size
    bmesh.ops.scale(bm, vec=(sx, sy, sz), verts=bm.verts)
    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=bevel_segs,
            affect='EDGES',
            clamp_overlap=True,
        )
    return create_mesh_obj(
        name,
        bm,
        mat=mat,
        smooth=smooth,
        location=location,
        rotation=rotation,
        auto_smooth=math.radians(42) if smooth else None,
    )


def add_cylinder(
    name,
    radius1,
    radius2,
    depth,
    segments=18,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    smooth=True,
    bevel=0.0,
):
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
    if bevel > 0.0:
        cap_edges = [e for e in bm.edges if abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        if cap_edges:
            bmesh.ops.bevel(
                bm,
                geom=cap_edges,
                offset=bevel,
                segments=2,
                affect='EDGES',
                clamp_overlap=True,
            )
    return create_mesh_obj(
        name,
        bm,
        mat=mat,
        smooth=smooth,
        location=location,
        rotation=rotation,
        auto_smooth=math.radians(38) if smooth else None,
    )


def add_uv_sphere(
    name,
    radius,
    u_seg=20,
    v_seg=14,
    scale=(1, 1, 1),
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    smooth=True,
):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=u_seg, v_segments=v_seg, radius=radius)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_ico_sphere(
    name,
    radius,
    subdiv=2,
    scale=(1, 1, 1),
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    smooth=False,
    noise_amp=0.0,
    noise_seed=0,
):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdiv, radius=radius)
    if noise_amp > 0.0:
        for v in bm.verts:
            p = v.co
            n = (
                math.sin(p.x * 5.7 + noise_seed) * math.cos(p.y * 6.3 - noise_seed * 0.7)
                + 0.5 * math.sin(p.z * 7.1 + p.x * 4.2 + noise_seed * 1.3)
            )
            v.co = p * (1.0 + noise_amp * n)
    if scale != (1, 1, 1):
        bmesh.ops.scale(bm, vec=scale, verts=bm.verts)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_capsule(
    name,
    radius,
    height,
    segs=16,
    rings=6,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    smooth=True,
):
    bm = bmesh.new()
    cyl_h = max(0.002, height - 2.0 * radius)
    half_c = cyl_h * 0.5
    profile = []
    for i in range(rings + 1):
        a = -math.pi * 0.5 + (i / rings) * (math.pi * 0.5)
        r = max(0.0005, math.cos(a) * radius)
        z = -half_c + math.sin(a) * radius
        profile.append((r, z))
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

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0008)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_lathe(
    name,
    profile_rz,
    segs=24,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    smooth=True,
    cap_bottom=True,
    cap_top=True,
    scale_xy=(1.0, 1.0),
):
    """Revolves list of (radius, z) around Z axis, with optional elliptical XY scaling."""
    bm = bmesh.new()
    rings = []
    sx, sy = scale_xy
    for r, z in profile_rz:
        rv = []
        rr = max(0.0004, r)
        for j in range(segs):
            ang = (j / segs) * math.pi * 2.0
            rv.append(bm.verts.new((math.cos(ang) * rr * sx, math.sin(ang) * rr * sy, z)))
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

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0006)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_elliptic_loft(
    name,
    rings_spec,
    segs=24,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    smooth=True,
    cap_bottom=True,
    cap_top=True,
    ripple_fn=None,
):
    """
    Lofts elliptical cross-sections along Z.
    rings_spec: list of (z, rx, ry) or (z, rx, ry, cx, cy)
    """
    bm = bmesh.new()
    rings = []
    for idx, spec in enumerate(rings_spec):
        if len(spec) == 3:
            z, rx, ry = spec
            cx, cy = 0.0, 0.0
        else:
            z, rx, ry, cx, cy = spec
        rv = []
        for j in range(segs):
            ang = (j / segs) * math.pi * 2.0
            mult = ripple_fn(idx, z, ang) if ripple_fn is not None else 1.0
            rv.append(bm.verts.new((cx + math.cos(ang) * rx * mult, cy + math.sin(ang) * ry * mult, z)))
        rings.append(rv)

    for i in range(len(rings) - 1):
        r0, r1 = rings[i], rings[i + 1]
        for j in range(segs):
            jn = (j + 1) % segs
            bm.faces.new((r0[j], r0[jn], r1[jn], r1[j]))

    if cap_bottom:
        bm.faces.new(list(reversed(rings[0])))
    if cap_top:
        bm.faces.new(rings[-1])

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.0005)
    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_tube(name, points, radii, segs=14, mat=None, smooth=True, cap_ends=True):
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


def add_torus(
    name,
    r_major,
    r_minor,
    seg_maj=32,
    seg_min=12,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    smooth=True,
    arc_start=0.0,
    arc_end=math.pi * 2.0,
    scale=(1, 1, 1),
):
    bm = bmesh.new()
    full = abs((arc_end - arc_start) - math.pi * 2.0) < 1e-4
    rings = []
    steps = seg_maj if full else seg_maj + 1
    for i in range(steps):
        t = i / seg_maj
        a = arc_start + t * (arc_end - arc_start)
        ca, sa = math.cos(a), math.sin(a)
        rv = []
        for j in range(seg_min):
            b = (j / seg_min) * math.pi * 2.0
            rr = r_major + r_minor * math.cos(b)
            z = r_minor * math.sin(b)
            rv.append(bm.verts.new((rr * ca * scale[0], rr * sa * scale[1], z * scale[2])))
        rings.append(rv)

    ring_pairs = seg_maj if full else seg_maj
    for i in range(ring_pairs):
        inext = (i + 1) % len(rings)
        r0, r1 = rings[i], rings[inext]
        for j in range(seg_min):
            jnext = (j + 1) % seg_min
            bm.faces.new((r0[j], r1[j], r1[jnext], r0[jnext]))

    if not full:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])

    return create_mesh_obj(name, bm, mat=mat, smooth=smooth, location=location, rotation=rotation)


def add_profile_extrude_x(name, width, pts_yz, mat, bevel=0.05, bevel_segs=2, smooth=True, location=(0, 0, 0)):
    """Extrudes a 2D side profile (y, z) along X of total width `width`."""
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
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=bevel_segs,
            affect='EDGES',
            clamp_overlap=True,
        )
    return create_mesh_obj(
        name,
        bm,
        mat=mat,
        smooth=smooth,
        location=location,
        auto_smooth=math.radians(40) if smooth else None,
    )


def add_ring_wedge(
    name,
    r_inner,
    r_outer,
    thickness,
    ang_start,
    ang_end,
    segs=8,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
    bevel=0.008,
):
    """Builds a curved trapezoidal arc-button (ideal for maimai DX ring buttons!)."""
    bm = bmesh.new()
    hz = thickness * 0.5
    bot_in, bot_out, top_in, top_out = [], [], [], []
    for i in range(segs + 1):
        a = ang_start + (i / segs) * (ang_end - ang_start)
        ca, sa = math.cos(a), math.sin(a)
        bot_in.append(bm.verts.new((ca * r_inner, sa * r_inner, -hz)))
        bot_out.append(bm.verts.new((ca * r_outer, sa * r_outer, -hz)))
        top_in.append(bm.verts.new((ca * r_inner, sa * r_inner, hz)))
        top_out.append(bm.verts.new((ca * r_outer, sa * r_outer, hz)))

    for i in range(segs):
        bm.faces.new((top_in[i], top_out[i], top_out[i + 1], top_in[i + 1]))
        bm.faces.new((bot_in[i + 1], bot_out[i + 1], bot_out[i], bot_in[i]))
        bm.faces.new((bot_out[i], bot_out[i + 1], top_out[i + 1], top_out[i]))
        bm.faces.new((bot_in[i + 1], bot_in[i], top_in[i], top_in[i + 1]))

    bm.faces.new((bot_in[0], bot_out[0], top_out[0], top_in[0]))
    bm.faces.new((bot_out[-1], bot_in[-1], top_in[-1], top_out[-1]))

    if bevel > 0.0:
        bmesh.ops.bevel(
            bm,
            geom=list(bm.edges),
            offset=bevel,
            segments=2,
            affect='EDGES',
            clamp_overlap=True,
        )
    return create_mesh_obj(
        name,
        bm,
        mat=mat,
        smooth=True,
        location=location,
        rotation=rotation,
        auto_smooth=math.radians(40),
    )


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
    objs = [o for o in objs if o is not None]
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
