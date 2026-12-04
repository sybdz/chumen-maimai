"""
Core Blender 4.5+ procedural modeling & realistic PBR material toolkit for 《出门打舞萌》.
Provides:
- Realistic PBR material system with procedural micro-roughness, tangent-space normal maps,
  subtle architectural/organic albedo weathering, clearcoat, and desaturated urban palettes
- Automatic box-projected UVs for clean texture mapping on all procedural geometry
- Vertex-color Ambient Occlusion (crevice darkening + ground-contact grime + sky lift)
- Reusable mechanical, architectural, and organic geometry builders
"""

import bpy
import bmesh
import math
import os
from mathutils import Vector

SCRIPT_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PROJECT_DIR = os.path.dirname(SCRIPT_DIR)
OUT_DIR = os.path.join(PROJECT_DIR, "public", "models")
os.makedirs(OUT_DIR, exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


# ---------------------------------------------------------------------------
# Procedural Tileable Texture Generators (Compact 64x64 / 96x96 packed maps)
# ---------------------------------------------------------------------------

def _hash2(ix, iy, seed=0):
    n = (ix * 374761393 + iy * 668265263 + seed * 1442695041) & 0xFFFFFFFF
    n = ((n ^ (n >> 13)) * 1274126177) & 0xFFFFFFFF
    return ((n ^ (n >> 16)) & 0xFFFF) / 65535.0


def _tile_value_noise(u, v, freq, seed=0):
    """Smooth tileable 2D value noise in [0, 1]."""
    x = (u * freq) % freq
    y = (v * freq) % freq
    ix = int(math.floor(x)) % freq
    iy = int(math.floor(y)) % freq
    ix1 = (ix + 1) % freq
    iy1 = (iy + 1) % freq
    fx = x - math.floor(x)
    fy = y - math.floor(y)
    sx = fx * fx * (3.0 - 2.0 * fx)
    sy = fy * fy * (3.0 - 2.0 * fy)
    v00 = _hash2(ix, iy, seed)
    v10 = _hash2(ix1, iy, seed)
    v01 = _hash2(ix, iy1, seed)
    v11 = _hash2(ix1, iy1, seed)
    nx0 = v00 + (v10 - v00) * sx
    nx1 = v01 + (v11 - v01) * sx
    return nx0 + (nx1 - nx0) * sy


def _fbm_tile(u, v, base_freq=4, octaves=3, seed=0):
    val = 0.0
    amp = 0.5
    norm = 0.0
    freq = base_freq
    for o in range(octaves):
        val += amp * _tile_value_noise(u, v, freq, seed + o * 17)
        norm += amp
        amp *= 0.5
        freq *= 2
    return val / max(1e-6, norm)


def _compute_height_field(kind, size):
    """Computes a tileable [0, 1] height field for a given surface kind."""
    h = [0.5] * (size * size)
    for y in range(size):
        v = y / size
        for x in range(size):
            u = x / size
            if kind == 'concrete':
                n = _fbm_tile(u, v, 4, 3, 11)
                fine = _tile_value_noise(u, v, 16, 29)
                streak = _tile_value_noise(u, v * 0.25, 8, 41)
                val = 0.52 * n + 0.28 * fine + 0.20 * streak
            elif kind == 'tile_wall':
                # Authentic Chinese urban exterior small ceramic facade tiles + weathering
                tx = (u * 8.0) % 1.0
                ty = (v * 16.0) % 1.0
                grout = 1.0 if (tx < 0.08 or ty < 0.12) else 0.0
                tile_var = _hash2(int(u * 8), int(v * 16), 53) * 0.16
                weath = _fbm_tile(u, v, 4, 2, 71)
                val = (0.18 if grout > 0.5 else (0.72 + tile_var)) * (0.82 + 0.28 * weath)
            elif kind == 'stone':
                bx = (u * 4.0) % 1.0
                by = (v * 6.0) % 1.0
                seam = 1.0 if (bx < 0.05 or by < 0.06) else 0.0
                grain = _fbm_tile(u, v, 6, 3, 83)
                val = 0.22 if seam > 0.5 else (0.55 + 0.40 * grain)
            elif kind == 'fabric':
                warp = 0.5 + 0.5 * math.sin(u * math.pi * 32.0)
                weft = 0.5 + 0.5 * math.sin(v * math.pi * 32.0)
                weave = 0.5 * (warp * 0.6 + weft * 0.6)
                soft = _fbm_tile(u, v, 4, 2, 19)
                val = 0.62 * weave + 0.38 * soft
            elif kind == 'bark':
                # Vertical bark furrows
                ridge = _fbm_tile(u, v * 0.5, 8, 3, 97)
                furrow = 0.5 + 0.5 * math.sin(u * math.pi * 16.0 + ridge * 4.5)
                val = 0.55 * furrow + 0.45 * ridge
            elif kind == 'organic':
                # Subtle moist organic skin pores & micro-wrinkles
                wrinkle = 0.5 + 0.5 * math.sin(v * math.pi * 12.0 + _fbm_tile(u, v, 4, 2, 31) * 3.0)
                cell = _fbm_tile(u, v, 8, 3, 61)
                val = 0.45 * wrinkle + 0.55 * cell
            elif kind == 'metal_brushed':
                streak = _tile_value_noise(u * 0.5, v, 16, 107)
                fine = _tile_value_noise(u, v, 32, 113)
                val = 0.72 * streak + 0.28 * fine
            elif kind == 'plastic_matte':
                grain = _tile_value_noise(u, v, 24, 131)
                n = _fbm_tile(u, v, 8, 2, 137)
                val = 0.60 * grain + 0.40 * n
            elif kind == 'wood':
                grain = 0.5 + 0.5 * math.sin((u * 10.0 + _fbm_tile(u, v, 4, 2, 149) * 2.2) * math.pi)
                fine = _tile_value_noise(u, v, 16, 151)
                val = 0.68 * grain + 0.32 * fine
            else:
                val = _fbm_tile(u, v, 6, 3, 7)
            h[y * size + x] = max(0.0, min(1.0, val))
    return h


def _get_or_create_normal_image(kind, strength=1.6, size=48):
    img_name = f"TexNorm_{kind}_{int(strength * 10)}"
    img = bpy.data.images.get(img_name)
    if img is not None:
        return img

    h = _compute_height_field(kind, size)
    pixels = [0.0] * (size * size * 4)
    for y in range(size):
        ym = (y - 1) % size
        yp = (y + 1) % size
        for x in range(size):
            xm = (x - 1) % size
            xp = (x + 1) % size
            dx = (h[y * size + xp] - h[y * size + xm]) * strength
            dy = (h[yp * size + x] - h[ym * size + x]) * strength
            nx, ny, nz = -dx, -dy, 1.0
            inv_len = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            idx = (y * size + x) * 4
            pixels[idx] = nx * inv_len * 0.5 + 0.5
            pixels[idx + 1] = ny * inv_len * 0.5 + 0.5
            pixels[idx + 2] = nz * inv_len * 0.5 + 0.5
            pixels[idx + 3] = 1.0

    img = bpy.data.images.new(img_name, width=size, height=size, alpha=False)
    img.pixels.foreach_set(pixels)
    img.colorspace_settings.name = 'Non-Color'
    img.pack()
    return img


def _get_or_create_rough_metal_image(kind, base_rough, rough_var, metallic, size=48):
    """Creates a glTF-ready packed Roughness(G) + Metallic(B) texture."""
    key = f"TexMR_{kind}_{int(base_rough * 100)}_{int(rough_var * 100)}_{int(metallic * 100)}"
    img = bpy.data.images.get(key)
    if img is not None:
        return img

    h = _compute_height_field(kind, size)
    pixels = [0.0] * (size * size * 4)
    for i in range(size * size):
        # Darker crevices (lower h) are slightly rougher
        r_val = max(0.04, min(0.98, base_rough + (0.5 - h[i]) * rough_var * 2.0))
        idx = i * 4
        pixels[idx] = 1.0       # R (unused/AO)
        pixels[idx + 1] = r_val # G (Roughness)
        pixels[idx + 2] = metallic # B (Metallic)
        pixels[idx + 3] = 1.0

    img = bpy.data.images.new(key, width=size, height=size, alpha=False)
    img.pixels.foreach_set(pixels)
    img.colorspace_settings.name = 'Non-Color'
    img.pack()
    return img


def _get_or_create_albedo_image(name_key, color, kind, var_strength=0.14, size=48):
    """Creates a subtle weathered tileable albedo texture tinted to `color`."""
    img_name = f"TexAlb_{name_key}"
    img = bpy.data.images.get(img_name)
    if img is not None:
        return img

    h = _compute_height_field(kind, size)
    r0, g0, b0 = color
    pixels = [0.0] * (size * size * 4)
    for i in range(size * size):
        delta = (h[i] - 0.5) * var_strength * 2.0
        # Slight warm/cool dirt shift in crevices
        stain = max(0.0, 0.45 - h[i]) * var_strength * 0.4
        idx = i * 4
        pixels[idx] = max(0.0, min(1.0, r0 * (1.0 + delta) - stain * 0.08))
        pixels[idx + 1] = max(0.0, min(1.0, g0 * (1.0 + delta) - stain * 0.09))
        pixels[idx + 2] = max(0.0, min(1.0, b0 * (1.0 + delta) - stain * 0.12))
        pixels[idx + 3] = 1.0

    img = bpy.data.images.new(img_name, width=size, height=size, alpha=False)
    img.pixels.foreach_set(pixels)
    img.colorspace_settings.name = 'sRGB'
    img.pack()
    return img


# ---------------------------------------------------------------------------
# Realistic PBR Material Builder
# ---------------------------------------------------------------------------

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
    coat_roughness=0.08,
    ior=1.5,
    tex_kind=None,
    tex_scale=1.0,
    bump_strength=0.22,
    rough_var=0.10,
    albedo_var=0.0,
):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out_node = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs['BSDF'], out_node.inputs['Surface'])

    r, g, b = color
    bsdf.inputs['Base Color'].default_value = (r, g, b, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic

    if 'IOR' in bsdf.inputs:
        bsdf.inputs['IOR'].default_value = ior

    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = specular
    elif 'Specular' in bsdf.inputs:
        bsdf.inputs['Specular'].default_value = specular

    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = coat
    elif 'Clearcoat' in bsdf.inputs:
        bsdf.inputs['Clearcoat'].default_value = coat

    if 'Coat Roughness' in bsdf.inputs:
        bsdf.inputs['Coat Roughness'].default_value = coat_roughness
    elif 'Clearcoat Roughness' in bsdf.inputs:
        bsdf.inputs['Clearcoat Roughness'].default_value = coat_roughness

    # Optional glTF-compatible procedural surface micro-detail textures
    if tex_kind is not None:
        uv_node = nt.nodes.new('ShaderNodeTexCoord')
        mapping = nt.nodes.new('ShaderNodeMapping')
        mapping.inputs['Scale'].default_value = (tex_scale, tex_scale, tex_scale)
        nt.links.new(uv_node.outputs['UV'], mapping.inputs['Vector'])

        if bump_strength > 0.0:
            norm_img = _get_or_create_normal_image(tex_kind, strength=1.8, size=48)
            tex_norm = nt.nodes.new('ShaderNodeTexImage')
            tex_norm.image = norm_img
            nt.links.new(mapping.outputs['Vector'], tex_norm.inputs['Vector'])
            norm_map = nt.nodes.new('ShaderNodeNormalMap')
            norm_map.inputs['Strength'].default_value = bump_strength
            nt.links.new(tex_norm.outputs['Color'], norm_map.inputs['Color'])
            nt.links.new(norm_map.outputs['Normal'], bsdf.inputs['Normal'])

        if rough_var > 0.0:
            mr_img = _get_or_create_rough_metal_image(tex_kind, roughness, rough_var, metallic, size=48)
            tex_mr = nt.nodes.new('ShaderNodeTexImage')
            tex_mr.image = mr_img
            nt.links.new(mapping.outputs['Vector'], tex_mr.inputs['Vector'])
            sep = nt.nodes.new('ShaderNodeSeparateColor')
            nt.links.new(tex_mr.outputs['Color'], sep.inputs['Color'])
            nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])
            if metallic > 0.0:
                nt.links.new(sep.outputs['Blue'], bsdf.inputs['Metallic'])

        if albedo_var > 0.0:
            alb_img = _get_or_create_albedo_image(name, color, tex_kind, var_strength=albedo_var, size=48)
            tex_alb = nt.nodes.new('ShaderNodeTexImage')
            tex_alb.image = alb_img
            nt.links.new(mapping.outputs['Vector'], tex_alb.inputs['Vector'])
            nt.links.new(tex_alb.outputs['Color'], bsdf.inputs['Base Color'])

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
        if hasattr(mat, 'blend_method'):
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


def _generate_box_uvs(bm, uv_scale=1.0):
    """Generates clean box-projected UVs on a bmesh so textures never stretch."""
    uv_layer = bm.loops.layers.uv.verify()
    for f in bm.faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x * uv_scale, co.y * uv_scale
            elif ax >= ay and ax >= az:
                u, v = co.y * uv_scale, co.z * uv_scale
            else:
                u, v = co.x * uv_scale, co.z * uv_scale
            loop[uv_layer].uv = (u, v)


def apply_vertex_weathering(
    obj,
    ground_darken=0.18,
    ground_height=2.0,
    crevice_darken=0.12,
    top_lift=0.03,
    z_min=None,
    warm_grime=True,
):
    """
    Bakes lightweight per-corner vertex color AO + ground-contact weathering.
    Exports natively to glTF COLOR_0 and blends with PBR Base Color in Three.js.
    """
    if obj is None or obj.type != 'MESH':
        return obj
    mesh = obj.data
    if len(mesh.vertices) == 0 or len(mesh.polygons) == 0:
        return obj

    bm = bmesh.new()
    bm.from_mesh(mesh)
    bm.verts.ensure_lookup_table()
    bm.faces.ensure_lookup_table()

    # Compute world-space Z bounds
    mat_w = obj.matrix_world
    zs = [(mat_w @ v.co).z for v in bm.verts]
    min_z = min(zs) if z_min is None else z_min

    # Estimate per-vertex concavity / crevice factor from adjacent face normals
    vert_crevice = {}
    for v in bm.verts:
        faces = v.link_faces
        if len(faces) < 2:
            vert_crevice[v.index] = 0.0
            continue
        # Measure angle dispersion & downward facing
        avg_n = Vector((0, 0, 0))
        for f in faces:
            avg_n += f.normal
        if avg_n.length > 1e-5:
            avg_n.normalize()
        # Check if adjacent edges are concave (crevice)
        concave_sum = 0.0
        for e in v.link_edges:
            if len(e.link_faces) == 2:
                f0, f1 = e.link_faces[0], e.link_faces[1]
                other_v = e.other_vert(v)
                edge_dir = (other_v.co - v.co)
                if edge_dir.length > 1e-6:
                    # Concave if face centers lie in direction of opposite face normal
                    c0 = f0.calc_center_median()
                    c1 = f1.calc_center_median()
                    if (c1 - c0).dot(f0.normal) > 0.001:
                        dot_n = max(-1.0, min(1.0, f0.normal.dot(f1.normal)))
                        concave_sum += (1.0 - dot_n) * 0.5
        vert_crevice[v.index] = min(1.0, concave_sum)

    # Compute per-vertex AO/weathering on POINT domain so shared vertices stay welded in glTF
    vert_colors = []
    for v in bm.verts:
        vn = v.normal
        hemi = vn.z * top_lift if vn.z > 0 else vn.z * (crevice_darken * 0.55)
        wz = (mat_w @ v.co).z
        g_t = 0.0
        if ground_height > 1e-4 and ground_darken > 0.0:
            dz = max(0.0, wz - min_z)
            if dz < ground_height:
                g_t = (1.0 - dz / ground_height) ** 1.6
        crev = vert_crevice.get(v.index, 0.0) * crevice_darken
        shade = max(0.55, min(1.05, 1.0 - g_t * ground_darken - crev + hemi))
        if warm_grime and g_t > 0.01:
            r = max(0.0, min(1.0, shade * (1.0 + g_t * 0.02)))
            g = max(0.0, min(1.0, shade))
            b = max(0.0, min(1.0, shade * (1.0 - g_t * 0.05)))
        else:
            r = g = b = max(0.0, min(1.0, shade))
        vert_colors.append((r, g, b, 1.0))

    bm.free()
    attr = mesh.color_attributes.get("Color")
    if attr is None:
        attr = mesh.color_attributes.new(name="Color", type='BYTE_COLOR', domain='POINT')
    mesh.color_attributes.active_color = attr
    for i, col in enumerate(vert_colors):
        attr.data[i].color = col
    return obj


# ---------------------------------------------------------------------------
# Geometry Builders
# ---------------------------------------------------------------------------

def create_mesh_obj(
    name,
    bm,
    mat=None,
    smooth=False,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    auto_smooth=None,
    uv_scale=0.5,
):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    _generate_box_uvs(bm, uv_scale=uv_scale)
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
    uv_scale=0.5,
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
        uv_scale=uv_scale,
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
    uv_scale=0.5,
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
        uv_scale=uv_scale,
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


def add_half_visor(
    name,
    radius,
    length,
    thickness=0.015,
    segs=12,
    location=(0, 0, 0),
    rotation=(0, 0, 0),
    mat=None,
):
    """Open half-cylinder sun-hood visor extending along -Y (top arch in +Z)."""
    bm = bmesh.new()
    r_in = max(0.01, radius - thickness)
    r_out = radius
    front_in, front_out, back_in, back_out = [], [], [], []
    for i in range(segs + 1):
        a = (i / segs) * math.pi  # 0 to pi (+X -> +Z -> -X)
        ca, sa = math.cos(a), math.sin(a)
        # Angled front rim: extends further at top (+Z) than sides
        y_front = -length * (0.55 + 0.45 * sa)
        back_in.append(bm.verts.new((ca * r_in, 0.0, sa * r_in)))
        back_out.append(bm.verts.new((ca * r_out, 0.0, sa * r_out)))
        front_in.append(bm.verts.new((ca * r_in, y_front, sa * r_in)))
        front_out.append(bm.verts.new((ca * r_out, y_front, sa * r_out)))

    for i in range(segs):
        bm.faces.new((back_out[i], back_out[i + 1], front_out[i + 1], front_out[i]))
        bm.faces.new((back_in[i + 1], back_in[i], front_in[i], front_in[i + 1]))
        bm.faces.new((front_out[i], front_out[i + 1], front_in[i + 1], front_in[i]))
        bm.faces.new((back_in[i], back_in[i + 1], back_out[i + 1], back_out[i]))
    bm.faces.new((back_in[0], back_out[0], front_out[0], front_in[0]))
    bm.faces.new((back_out[-1], back_in[-1], front_in[-1], front_out[-1]))
    return create_mesh_obj(name, bm, mat=mat, smooth=True, location=location, rotation=rotation)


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
    kwargs = dict(
        filepath=filepath,
        export_format='GLB',
        use_selection=True,
        export_yup=True,
        export_apply=True,
        export_materials='EXPORT',
        export_normals=True,
        export_texcoords=True,
    )
    # Blender 4.2+ needs export_vertex_color='ACTIVE' to export COLOR_0 without shader link
    try:
        bpy.ops.export_scene.gltf(**kwargs, export_vertex_color='ACTIVE')
    except TypeError:
        bpy.ops.export_scene.gltf(**kwargs)
    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"[EXPORTED] {filename} ({size_kb:.1f} KB)")
