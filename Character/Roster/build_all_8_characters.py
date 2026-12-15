import bpy
import bmesh
import math
import os
from mathutils import Vector, Matrix, Euler

# ==============================================================================
# OUTPUT DIRECTORY
# ==============================================================================
OUT_DIR = os.path.expanduser("~/Desktop/Games/MazeCombat/Character/Roster")


# ==============================================================================
# COLOR & MATERIAL HELPERS (Blender 4.x / 5.x Safe Principled BSDF)
# ==============================================================================
def hex_to_linear(hex_str):
    h = hex_str.lstrip('#')
    srgb = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return tuple(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in srgb)


def make_material(name, hex_or_rgb, roughness=0.70, specular=0.18, metallic=0.0,
                  transmission=0.0, alpha=1.0):
    mat = bpy.data.materials.get(name)
    if mat is None:
        mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        nt.nodes.clear()
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])

    rgb = hex_to_linear(hex_or_rgb) if isinstance(hex_or_rgb, str) else hex_or_rgb
    bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic

    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = specular
    elif 'Specular' in bsdf.inputs:
        bsdf.inputs['Specular'].default_value = specular

    if transmission > 0.0 and 'Transmission Weight' in bsdf.inputs:
        bsdf.inputs['Transmission Weight'].default_value = transmission
    if alpha < 1.0 and 'Alpha' in bsdf.inputs:
        bsdf.inputs['Alpha'].default_value = alpha

    mat.diffuse_color = (*rgb, 1.0)
    return mat


def clear_all_scene_data():
    if bpy.context.view_layer.objects.active and bpy.context.view_layer.objects.active.mode != 'OBJECT':
        bpy.ops.object.mode_set(mode='OBJECT')
    for obj in list(bpy.data.objects):
        if obj.type not in ('CAMERA', 'LIGHT'):
            bpy.data.objects.remove(obj, do_unlink=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for mesh in list(bpy.data.meshes):
        if mesh.users == 0:
            bpy.data.meshes.remove(mesh)
    for arm in list(bpy.data.armatures):
        if arm.users == 0:
            bpy.data.armatures.remove(arm)
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)


# ==============================================================================
# LOW-POLY BMESH BUILDER
# ==============================================================================
class MeshBuilder:
    def __init__(self, name):
        self.name = name
        self.bm = bmesh.new()
        self.materials = []
        self.mat_index_map = {}

    def get_mat_index(self, mat):
        if mat.name not in self.mat_index_map:
            idx = len(self.materials)
            self.materials.append(mat)
            self.mat_index_map[mat.name] = idx
        return self.mat_index_map[mat.name]

    def _assign_faces(self, verts, mat, smooth=True):
        mat_idx = self.get_mat_index(mat)
        vert_set = {v for v in verts if v.is_valid}
        seen = set()
        for v in vert_set:
            for f in v.link_faces:
                if f not in seen and all(fv in vert_set for fv in f.verts):
                    seen.add(f)
                    f.material_index = mat_idx
                    f.smooth = smooth

    def add_ellipsoid(self, center, radii, mat, rot_euler=(0, 0, 0),
                      segments=10, rings=6, smooth=True, deform_fn=None):
        ret = bmesh.ops.create_uvsphere(
            self.bm, u_segments=segments, v_segments=rings, radius=1.0
        )
        verts = ret['verts']
        rx, ry, rz = radii
        rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
        c = Vector(center)
        for v in verts:
            p = Vector((v.co.x * rx, v.co.y * ry, v.co.z * rz))
            if deform_fn is not None:
                p = deform_fn(p)
            v.co = c + (rot_mat @ p)
        self._assign_faces(verts, mat, smooth=smooth)
        return verts

    def add_cylinder(self, p0, p1, r0, r1, mat, segments=8, cap_ends=True, smooth=True):
        v0, v1 = Vector(p0), Vector(p1)
        axis = v1 - v0
        length = axis.length
        if length < 1e-6:
            return []
        mid = (v0 + v1) * 0.5
        rot = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix().to_4x4()
        ret = bmesh.ops.create_cone(
            self.bm, cap_ends=cap_ends, cap_tris=False,
            segments=segments, radius1=r0, radius2=r1, depth=length,
        )
        verts = ret['verts']
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(mid) @ rot, verts=verts)
        self._assign_faces(verts, mat, smooth=smooth)
        return verts

    def add_capsule(self, p0, p1, r0, r1, mat, segments=8, rings=1, smooth=True):
        v0, v1 = Vector(p0), Vector(p1)
        axis = v1 - v0
        length = axis.length
        rot = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix().to_4x4()

        profile = []
        for i in range(1, rings + 1):
            ang = -math.pi * 0.5 + (math.pi * 0.5) * (i / rings)
            profile.append((-length * 0.5 + math.sin(ang) * r0, math.cos(ang) * r0))
        for i in range(0, rings):
            ang = (math.pi * 0.5) * (i / rings)
            profile.append((length * 0.5 + math.sin(ang) * r1, math.cos(ang) * r1))

        ring_verts, all_verts = [], []
        for z, rad in profile:
            ring = []
            for s in range(segments):
                th = (2.0 * math.pi * s) / segments
                v = self.bm.verts.new((math.cos(th) * rad, math.sin(th) * rad, z))
                ring.append(v)
                all_verts.append(v)
            ring_verts.append(ring)

        v_bot = self.bm.verts.new((0.0, 0.0, -length * 0.5 - r0))
        v_top = self.bm.verts.new((0.0, 0.0, length * 0.5 + r1))
        all_verts.extend([v_bot, v_top])
        mat_idx = self.get_mat_index(mat)

        for r_idx in range(len(ring_verts) - 1):
            ra, rb = ring_verts[r_idx], ring_verts[r_idx + 1]
            for s in range(segments):
                sn = (s + 1) % segments
                f = self.bm.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
                f.material_index = mat_idx
                f.smooth = smooth

        first_ring, last_ring = ring_verts[0], ring_verts[-1]
        for s in range(segments):
            sn = (s + 1) % segments
            fb = self.bm.faces.new((v_bot, first_ring[sn], first_ring[s]))
            fb.material_index = mat_idx
            fb.smooth = smooth
            ft = self.bm.faces.new((v_top, last_ring[s], last_ring[sn]))
            ft.material_index = mat_idx
            ft.smooth = smooth

        mid = (v0 + v1) * 0.5
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(mid) @ rot, verts=all_verts)
        return all_verts

    def add_rounded_box(self, center, size, mat, rot_euler=(0, 0, 0),
                        bevel=0.014, segments=1, smooth=True):
        ret = bmesh.ops.create_cube(self.bm, size=1.0)
        verts = ret['verts']
        sx, sy, sz = size
        for v in verts:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz
        edges = list({e for v in verts for e in v.link_edges})
        if bevel > 0.0:
            bev = bmesh.ops.bevel(
                self.bm, geom=edges, offset=bevel, offset_type='OFFSET',
                segments=segments, profile=0.5, affect='EDGES', clamp_overlap=True,
            )
            verts = [v for v in (set(verts) | set(bev.get('verts', []))) if v.is_valid]
        rot_mat = Euler(rot_euler, 'XYZ').to_matrix().to_4x4()
        bmesh.ops.transform(self.bm, matrix=Matrix.Translation(Vector(center)) @ rot_mat, verts=verts)
        self._assign_faces(verts, mat, smooth=smooth)
        return verts

    def add_curved_tube(self, points, radii, mat, sides=5, smooth=True):
        pts = [Vector(p) for p in points]
        rings, all_verts = [], []
        n = len(pts)
        for i, pt in enumerate(pts):
            if i == 0:
                tangent = (pts[1] - pts[0]).normalized()
            elif i == n - 1:
                tangent = (pts[-1] - pts[-2]).normalized()
            else:
                tangent = (pts[i + 1] - pts[i - 1]).normalized()
            up_ref = Vector((0, 0, 1)) if abs(tangent.z) < 0.9 else Vector((0, 1, 0))
            side = tangent.cross(up_ref).normalized()
            up = side.cross(tangent).normalized()

            r = radii[i] if isinstance(radii, (list, tuple)) else radii
            ring = []
            for k in range(sides):
                ang = (2.0 * math.pi * k) / sides
                v = self.bm.verts.new(pt + side * (math.cos(ang) * r) + up * (math.sin(ang) * r))
                ring.append(v)
                all_verts.append(v)
            rings.append(ring)

        mat_idx = self.get_mat_index(mat)
        for i in range(n - 1):
            ra, rb = rings[i], rings[i + 1]
            for k in range(sides):
                kn = (k + 1) % sides
                f = self.bm.faces.new((ra[k], ra[kn], rb[kn], rb[k]))
                f.material_index = mat_idx
                f.smooth = smooth
        f0 = self.bm.faces.new(list(reversed(rings[0])))
        f0.material_index = mat_idx
        f0.smooth = smooth
        f1 = self.bm.faces.new(rings[-1])
        f1.material_index = mat_idx
        f1.smooth = smooth
        return all_verts

    def add_hair_tuft(self, base, tip, mid_offset, width, thickness, mat,
                      sides=4, smooth=True):
        p0, p2 = Vector(base), Vector(tip)
        p1 = (p0 + p2) * 0.5 + Vector(mid_offset)
        pts = [(p0, width * 0.88, thickness * 0.88), (p1, width * 0.95, thickness * 0.95)]
        rings, all_verts = [], []
        for idx, (pt, w, t) in enumerate(pts):
            tangent = (p1 - p0).normalized() if idx == 0 else (p2 - p0).normalized()
            up_ref = Vector((0, 0, 1)) if abs(tangent.z) < 0.92 else Vector((0, 1, 0))
            side = tangent.cross(up_ref).normalized()
            up = side.cross(tangent).normalized()
            ring = []
            for k in range(sides):
                ang = (2.0 * math.pi * k) / sides
                v = self.bm.verts.new(pt + side * (math.cos(ang) * w) + up * (math.sin(ang) * t))
                ring.append(v)
                all_verts.append(v)
            rings.append(ring)

        v_tip = self.bm.verts.new(p2)
        all_verts.append(v_tip)
        mat_idx = self.get_mat_index(mat)
        f_base = self.bm.faces.new(list(reversed(rings[0])))
        f_base.material_index = mat_idx
        f_base.smooth = smooth
        ra, rb = rings[0], rings[1]
        for k in range(sides):
            kn = (k + 1) % sides
            f = self.bm.faces.new((ra[k], ra[kn], rb[kn], rb[k]))
            f.material_index = mat_idx
            f.smooth = smooth
            ft = self.bm.faces.new((rb[k], rb[kn], v_tip))
            ft.material_index = mat_idx
            ft.smooth = smooth
        return all_verts

    def add_cap_brim(self, matrix, mat_top, mat_bot, inner_r=0.196, outer_r=0.355,
                     angle_span_deg=114.0, thickness=0.018, u_segs=6, v_segs=2,
                     direction_sign=1.0):
        half_ang = math.radians(angle_span_deg * 0.5)
        top_grid, bot_grid, all_verts = [], [], []
        for iv in range(v_segs + 1):
            tv = iv / v_segs
            row_top, row_bot = [], []
            for iu in range(u_segs + 1):
                tu = iu / u_segs
                ang = -half_ang + tu * (2.0 * half_ang)
                edge_taper = math.cos(ang / half_ang * math.pi * 0.46)
                r = inner_r + (outer_r - inner_r) * tv * (0.45 + 0.55 * edge_taper)
                x = math.sin(ang) * r
                y = direction_sign * math.cos(ang) * r
                arch_z = -0.024 * ((tu - 0.5) * 2.0) ** 2
                slope_z = -0.044 * tv
                z_mid = arch_z + slope_z
                thick = thickness * (1.0 - 0.30 * tv)
                vt = self.bm.verts.new(matrix @ Vector((x, y, z_mid + thick * 0.5)))
                vb = self.bm.verts.new(matrix @ Vector((x, y, z_mid - thick * 0.5)))
                row_top.append(vt)
                row_bot.append(vb)
                all_verts.extend([vt, vb])
            top_grid.append(row_top)
            bot_grid.append(row_bot)

        m_top = self.get_mat_index(mat_top)
        m_bot = self.get_mat_index(mat_bot)
        for iv in range(v_segs):
            for iu in range(u_segs):
                f1 = self.bm.faces.new((top_grid[iv][iu], top_grid[iv][iu + 1],
                                        top_grid[iv + 1][iu + 1], top_grid[iv + 1][iu]))
                f1.material_index = m_top
                f1.smooth = True
                f2 = self.bm.faces.new((bot_grid[iv][iu], bot_grid[iv + 1][iu],
                                        bot_grid[iv + 1][iu + 1], bot_grid[iv][iu + 1]))
                f2.material_index = m_bot
                f2.smooth = True
        for iu in range(u_segs):
            for a, b, c, d in (
                (top_grid[v_segs][iu], top_grid[v_segs][iu + 1], bot_grid[v_segs][iu + 1], bot_grid[v_segs][iu]),
                (top_grid[0][iu + 1], top_grid[0][iu], bot_grid[0][iu], bot_grid[0][iu + 1]),
            ):
                f = self.bm.faces.new((a, b, c, d))
                f.material_index = m_top
                f.smooth = True
        for iv in range(v_segs):
            for a, b, c, d in (
                (top_grid[iv + 1][0], top_grid[iv][0], bot_grid[iv][0], bot_grid[iv + 1][0]),
                (top_grid[iv][u_segs], top_grid[iv + 1][u_segs], bot_grid[iv + 1][u_segs], bot_grid[iv][u_segs]),
            ):
                f = self.bm.faces.new((a, b, c, d))
                f.material_index = m_top
                f.smooth = True
        return all_verts

    def add_surface_disc(self, surface_fn, cx, cz, rx, rz, mat,
                         segments=10, offset=0.004, angle_deg=0.0, smooth=True):
        ang_r = math.radians(angle_deg)
        ca, sa = math.cos(ang_r), math.sin(ang_r)
        v_center = self.bm.verts.new(surface_fn(cx, cz, offset))
        ring = []
        for s in range(segments):
            th = (2.0 * math.pi * s) / segments
            lx, lz = math.cos(th) * rx, math.sin(th) * rz
            ring.append(self.bm.verts.new(surface_fn(cx + lx * ca - lz * sa, cz + lx * sa + lz * ca, offset)))
        mat_idx = self.get_mat_index(mat)
        for s in range(segments):
            sn = (s + 1) % segments
            f = self.bm.faces.new((v_center, ring[sn], ring[s]))
            f.material_index = mat_idx
            f.smooth = smooth
        return [v_center] + ring

    def add_surface_eye(self, surface_fn, ex, ez, side, mat_out, mat_white, mat_iris,
                        mat_pupil, mat_hl, scale=1.0, segments=10, sclera_color_mode=True):
        ix_off = -side * 0.004 * scale
        iz_off = -0.002 * scale
        r_pupil = (ex + ix_off, ez + iz_off, 0.015 * scale, 0.018 * scale)
        r_iris = (ex + ix_off, ez + iz_off, 0.028 * scale, 0.033 * scale)
        r_sclera = (ex, ez - 0.001, 0.042 * scale, 0.046 * scale)
        r_outline = (ex, ez + 0.002, 0.048 * scale, 0.054 * scale)

        base_off = 0.0045
        rings = []
        for (cx, cz, rx, rz) in (r_pupil, r_iris, r_sclera, r_outline):
            ring = []
            for s in range(segments):
                th = (2.0 * math.pi * s) / segments
                ring.append(self.bm.verts.new(surface_fn(cx + math.cos(th) * rx, cz + math.sin(th) * rz, base_off)))
            rings.append(ring)

        v_center = self.bm.verts.new(surface_fn(r_pupil[0], r_pupil[1], base_off + 0.0005))
        m_pupil = self.get_mat_index(mat_pupil)
        m_iris = self.get_mat_index(mat_iris)
        m_white = self.get_mat_index(mat_white if sclera_color_mode else mat_iris)
        m_out = self.get_mat_index(mat_out)

        for s in range(segments):
            sn = (s + 1) % segments
            f = self.bm.faces.new((v_center, rings[0][sn], rings[0][s]))
            f.material_index = m_pupil
            f.smooth = True

        for r_idx, mat_idx in ((0, m_iris), (1, m_white), (2, m_out)):
            ra, rb = rings[r_idx], rings[r_idx + 1]
            for s in range(segments):
                sn = (s + 1) % segments
                f = self.bm.faces.new((ra[s], ra[sn], rb[sn], rb[s]))
                f.material_index = mat_idx
                f.smooth = True

        self.add_surface_disc(
            surface_fn, ex + ix_off - 0.010 * scale, ez + iz_off + 0.012 * scale,
            0.009 * scale, 0.0105 * scale, mat_hl, segments=6, offset=base_off + 0.0022
        )
        self.add_surface_disc(
            surface_fn, ex + ix_off + 0.009 * scale, ez + iz_off - 0.011 * scale,
            0.004 * scale, 0.0045 * scale, mat_hl, segments=5, offset=base_off + 0.0022
        )

    def add_surface_ribbon(self, surface_fn, pts_xz, half_widths, mat, offset=0.0048, smooth=True):
        n = len(pts_xz)
        top_verts, bot_verts = [], []
        for i in range(n):
            x, z = pts_xz[i]
            if i == 0:
                tx, tz = pts_xz[1][0] - x, pts_xz[1][1] - z
            elif i == n - 1:
                tx, tz = x - pts_xz[-2][0], z - pts_xz[-2][1]
            else:
                tx, tz = pts_xz[i + 1][0] - pts_xz[i - 1][0], pts_xz[i + 1][1] - pts_xz[i - 1][1]
            ln = math.hypot(tx, tz) + 1e-8
            nx, nz = -tz / ln, tx / ln
            hw = half_widths[i] if isinstance(half_widths, (list, tuple)) else half_widths
            top_verts.append(self.bm.verts.new(surface_fn(x + nx * hw, z + nz * hw, offset)))
            bot_verts.append(self.bm.verts.new(surface_fn(x - nx * hw, z - nz * hw, offset)))
        mat_idx = self.get_mat_index(mat)
        for i in range(n - 1):
            f = self.bm.faces.new((bot_verts[i], bot_verts[i + 1], top_verts[i + 1], top_verts[i]))
            f.material_index = mat_idx
            f.smooth = smooth
        return top_verts + bot_verts

    def to_object(self, collection):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name + "_Data")
        self.bm.to_mesh(mesh)
        self.bm.free()
        for mat in self.materials:
            mesh.materials.append(mat)
        obj = bpy.data.objects.new(self.name, mesh)
        collection.objects.link(obj)
        return obj


# ==============================================================================
# SHARED SURFACE PROJECTION + BODY / ARMATURE / RIGGING HELPERS
# ==============================================================================
def make_head_surface_fn(head_center, hrx, hry, hrz, deform_fn):
    def fn(world_x, world_z, offset=0.0045):
        lx = world_x - head_center.x
        lz = world_z - head_center.z
        uz_raw = lz if lz >= -0.145 else -0.145 + (lz + 0.145) / 0.72
        uz = max(-0.96, min(0.96, uz_raw / hrz))
        cf = 1.0 + 0.08 * math.exp(-((lz + 0.048) / 0.075) ** 2) if lz < 0.0 else 1.0
        ux = max(-0.96, min(0.96, lx / (hrx * cf)))
        rem = max(0.02, 1.0 - ux * ux - uz * uz)
        uy = -math.sqrt(rem)
        p = deform_fn(Vector((ux * hrx, uy * hry, uz * hrz)))
        nrm = Vector((p.x / (hrx * hrx), p.y / (hry * hry), p.z / (hrz * hrz))).normalized()
        return head_center + p + nrm * offset
    return fn


def default_chibi_head_deform(p):
    if p.z < 0.0:
        cf = 1.0 + 0.08 * math.exp(-((p.z + 0.048) / 0.075) ** 2)
        p.x *= cf
        if p.y < 0.0:
            p.y *= 1.02
    if p.z < -0.145:
        p.z = -0.145 + (p.z + 0.145) * 0.72
    return p


def build_shared_armature(prefix, col):
    arm_data = bpy.data.armatures.new(f"{prefix}_Armature_Data")
    arm_obj = bpy.data.objects.new(f"{prefix}_Armature", arm_data)
    col.objects.link(arm_obj)

    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode='EDIT')
    eb = arm_data.edit_bones

    def add_bone(name, head, tail, parent=None, connected=False, deform=True):
        b = eb.new(name)
        b.head = Vector(head)
        b.tail = Vector(tail)
        b.use_deform = deform
        if parent is not None:
            b.parent = parent
            b.use_connect = connected
        return b

    arm_angle = math.radians(42.0)
    dx, dz = math.cos(arm_angle), -math.sin(arm_angle)

    b_root = add_bone("Root", (0.0, 0.0, 0.0), (0.0, 0.0, 0.16), parent=None, deform=False)
    b_pelvis = add_bone("Pelvis", (0.0, 0.0, 0.36), (0.0, 0.0, 0.45), parent=b_root)
    b_spine = add_bone("Spine", (0.0, 0.0, 0.45), (0.0, 0.0, 0.70), parent=b_pelvis, connected=True)
    add_bone("Head", (0.0, 0.0, 0.70), (0.0, 0.0, 1.15), parent=b_spine, connected=True)

    for suffix, side in (("L", 1), ("R", -1)):
        sh = Vector((side * 0.148, 0.0, 0.642))
        el = sh + Vector((side * dx, 0.0, dz)) * 0.132
        wr = el + Vector((side * dx, 0.0, dz)) * 0.172
        b_ua = add_bone(f"UpperArm_{suffix}", sh, el, parent=b_spine, connected=False)
        add_bone(f"Forearm_{suffix}", el, wr, parent=b_ua, connected=True)

    for suffix, side in (("L", 1), ("R", -1)):
        sx = side * 0.094
        b_th = add_bone(f"Thigh_{suffix}", (sx, 0.0, 0.36), (sx, -0.01, 0.19), parent=b_pelvis, connected=False)
        add_bone(f"Shin_{suffix}", (sx, -0.01, 0.19), (sx, -0.02, 0.02), parent=b_th, connected=True)

    bpy.ops.object.mode_set(mode='OBJECT')
    arm_obj.show_in_front = False
    arm_data.display_type = 'OCTAHEDRAL'
    return arm_obj


def add_common_body(body, rigid, mats, cfg):
    """
    Builds shared clean A-pose chibi body (sneakers/boots, calves, shorts/skirt,
    hoodie/vest/dress torso, sleeves/arms, hands, neck) customized via cfg.
    """
    skin_m = mats["skin"]
    leg_m = mats.get("leg_skin", skin_m)
    hand_m = mats.get("hand_skin", skin_m)
    shoe_m = mats["shoe_main"]
    sole_m = mats["sole"]
    shorts_m = mats["shorts"]
    shorts_d = mats["shorts_dark"]
    top_m = mats["team_main"]
    trim_m = mats["team_trim"]
    top_d = mats["team_dark"]
    tee_m = mats["tee"]

    # 1. Sneakers or Boots (exact bottom at Z = 0.000)
    is_boot = cfg.get("boots", False)
    for suffix, side in (("R", -1), ("L", 1)):
        sx = side * 0.098
        body.add_rounded_box((sx, -0.022, 0.017), (0.116, 0.195, 0.034), sole_m, bevel=0.009)
        body.add_rounded_box((sx, -0.010, 0.068), (0.104, 0.160, 0.078), shoe_m, bevel=0.022)
        if not is_boot:
            body.add_ellipsoid((sx, -0.080, 0.050), (0.050, 0.046, 0.030), sole_m, segments=7, rings=4)
            body.add_cylinder((sx, 0.002, 0.095), (sx, 0.002, 0.114), 0.050, 0.049, mats["white"], segments=8)
            for lz, ly in ((0.072, -0.065), (0.090, -0.054)):
                rigid[f"Shin_{suffix}"].add_rounded_box(
                    (sx, ly, lz), (0.054, 0.013, 0.010), sole_m,
                    rot_euler=(math.radians(24), 0.0, 0.0), bevel=0.0, smooth=False
                )
        else:
            # Slime translucent-look taller boots
            body.add_cylinder((sx, 0.000, 0.080), (sx, 0.000, 0.172), 0.056, 0.052, shoe_m, segments=8)

        # Lower legs / calves
        body.add_capsule((sx, 0.0, 0.120), (sx, 0.0, 0.228), 0.042, 0.047, leg_m, segments=8, rings=1)

    # 2. Shorts or Princess Skirt
    if cfg.get("skirt", False):
        body.add_cylinder((0.0, 0.0, 0.230), (0.0, 0.0, 0.430), 0.185, 0.132, shorts_m, segments=12)
        rigid["Pelvis"].add_cylinder((0.0, 0.0, 0.215), (0.0, 0.0, 0.245), 0.194, 0.185, trim_m, segments=12)
        # Small legs underneath skirt
        for side in (-1, 1):
            body.add_capsule((side * 0.092, 0.0, 0.215), (side * 0.092, 0.0, 0.340), 0.048, 0.052, leg_m, segments=7, rings=1)
    else:
        body.add_ellipsoid((0.0, 0.0, 0.365), (0.146, 0.106, 0.082), shorts_m, segments=9, rings=5)
        for suffix, side in (("R", -1), ("L", 1)):
            sx = side * 0.090
            body.add_cylinder((sx, 0.0, 0.225), (sx, 0.0, 0.375), 0.074, 0.080, shorts_m, segments=8)
            body.add_cylinder((sx, 0.0, 0.212), (sx, 0.0, 0.244), 0.079, 0.079, shorts_d, segments=8)
            if cfg.get("cargo_pockets", True):
                rigid[f"Thigh_{suffix}"].add_rounded_box((sx + side * 0.066, -0.004, 0.292), (0.022, 0.072, 0.064), shorts_m, bevel=0.004)
                rigid[f"Thigh_{suffix}"].add_rounded_box((sx + side * 0.072, -0.004, 0.320), (0.016, 0.074, 0.018), shorts_d, bevel=0.0, smooth=False)

    # 3. Torso: Pullover Hoodie vs Open Zip Jacket/Vest vs Royal Dress
    torso_style = cfg.get("torso_style", "open_hoodie")
    if torso_style == "pullover":
        body.add_capsule((0.0, 0.0, 0.495), (0.0, 0.0, 0.635), 0.146, 0.132, top_m, segments=10, rings=2)
        rigid["Spine"].add_cylinder((0.0, 0.004, 0.410), (0.0, 0.004, 0.448), 0.146, 0.150, trim_m, segments=9)
        body.add_ellipsoid((0.0, 0.004, 0.672), (0.118, 0.110, 0.044), top_m, segments=9, rings=4)
        # Kangaroo pocket + white drawstrings
        rigid["Spine"].add_rounded_box((0.0, -0.132, 0.492), (0.135, 0.030, 0.070), trim_m, bevel=0.008)
        for side in (-1, 1):
            rigid["Spine"].add_cylinder((side * 0.036, -0.132, 0.585), (side * 0.040, -0.126, 0.658), 0.006, 0.006, mats["white"], segments=4)
    elif torso_style == "princess":
        body.add_capsule((0.0, 0.0, 0.495), (0.0, 0.0, 0.635), 0.136, 0.122, tee_m, segments=10, rings=2)
        body.add_ellipsoid((0.0, 0.004, 0.670), (0.122, 0.114, 0.040), top_m, segments=10, rings=4)
        # Flowing royal pink cape draped behind shoulders & down to knees!
        sp = rigid["Spine"]
        sp.add_rounded_box((0.0, 0.138, 0.485), (0.280, 0.036, 0.370), top_m, rot_euler=(math.radians(11), 0.0, 0.0), bevel=0.014)
        sp.add_rounded_box((0.0, 0.150, 0.308), (0.290, 0.026, 0.028), trim_m, rot_euler=(math.radians(11), 0.0, 0.0), bevel=0.0, smooth=False)
        # Golden front cape clasp & ribbon bow
        sp.add_ellipsoid((0.0, -0.128, 0.648), (0.026, 0.016, 0.026), trim_m, segments=7, rings=4)
        for side in (-1, 1):
            sp.add_rounded_box((side * 0.056, -0.120, 0.560), (0.042, 0.022, 0.160), top_m, bevel=0.008)
    else:
        # Open Zip-Up Hoodie or Tactical Vest over inner tee
        body.add_capsule((0.0, -0.008, 0.486), (0.0, -0.006, 0.620), 0.112, 0.104, tee_m, segments=9, rings=1)
        body.add_ellipsoid((0.0, 0.018, 0.552), (0.148, 0.104, 0.136), top_m, segments=9, rings=5)
        for side in (-1, 1):
            body.add_rounded_box((side * 0.084, -0.048, 0.552), (0.104, 0.102, 0.220), top_m, rot_euler=(0.0, 0.0, side * 0.14), bevel=0.020)
            rigid["Spine"].add_rounded_box((side * 0.044, -0.102, 0.548), (0.010, 0.010, 0.205), top_d, bevel=0.0, smooth=False)
            rigid["Spine"].add_rounded_box((side * 0.094, -0.094, 0.484), (0.058, 0.016, 0.054), top_d, rot_euler=(0.0, 0.0, side * 0.20), bevel=0.0, smooth=False)
        body.add_cylinder((0.0, 0.004, 0.410), (0.0, 0.004, 0.448), 0.146, 0.150, trim_m, segments=9)
        body.add_ellipsoid((0.0, 0.004, 0.672), (0.118, 0.110, 0.044), top_m, segments=9, rings=4)

    # Optional Backpack (Tommy, Barkley, Bunny)
    if cfg.get("backpack", False):
        sp = rigid["Spine"]
        bp_m = mats["backpack"]
        bp_d = mats["backpack_dark"]
        sp.add_rounded_box((0.0, 0.168, 0.556), (0.205, 0.115, 0.225), bp_m, rot_euler=(math.radians(3), 0, 0), bevel=0.032)
        sp.add_rounded_box((0.0, 0.174, 0.638), (0.198, 0.122, 0.062), bp_m, rot_euler=(math.radians(8), 0, 0), bevel=0.018)
        sp.add_rounded_box((0.0, 0.224, 0.506), (0.145, 0.048, 0.088), bp_m, bevel=0.012)
        for side in (-1, 1):
            sp.add_curved_tube(
                [(side * 0.088, 0.112, 0.636), (side * 0.096, 0.022, 0.660),
                 (side * 0.104, -0.074, 0.612), (side * 0.106, -0.072, 0.486)],
                radii=0.016, mat=bp_d, sides=4
            )

    # 4. Arms in clean A-pose (~42 deg down)
    arm_angle = math.radians(42.0)
    dx, dz = math.cos(arm_angle), -math.sin(arm_angle)
    sleeve_mode = cfg.get("sleeve_mode", "rolled")  # "rolled", "full", "short_tee"
    upper_sleeve_m = tee_m if sleeve_mode == "short_tee" else top_m
    forearm_m = top_m if sleeve_mode == "full" else hand_m

    for suffix, side in (("R", -1), ("L", 1)):
        sh = Vector((side * 0.148, 0.0, 0.642))
        el = sh + Vector((side * dx, 0.0, dz)) * 0.132
        cuff_end = el + Vector((side * dx, 0.0, dz)) * 0.036
        wr = el + Vector((side * dx, 0.0, dz)) * 0.130
        hand_c = wr + Vector((side * dx, -0.012, dz)) * 0.044

        body.add_ellipsoid(sh, (0.056, 0.056, 0.054), upper_sleeve_m, segments=7, rings=4)
        body.add_capsule(sh, el, 0.049, 0.047, upper_sleeve_m, segments=7, rings=1)
        if sleeve_mode == "rolled":
            rigid[f"Forearm_{suffix}"].add_cylinder(el.lerp(cuff_end, -0.20), cuff_end, 0.055, 0.053, trim_m, segments=7)
            body.add_capsule(cuff_end, wr, 0.036, 0.032, hand_m, segments=7, rings=1)
        elif sleeve_mode == "full":
            body.add_capsule(el, wr, 0.046, 0.042, forearm_m, segments=7, rings=1)
            rigid[f"Forearm_{suffix}"].add_cylinder(el.lerp(wr, 0.78), wr, 0.047, 0.045, trim_m, segments=7)
        else:  # short_tee (Rex dino)
            body.add_capsule(el, wr, 0.039, 0.036, hand_m, segments=7, rings=1)

        body.add_ellipsoid(hand_c, (0.043, 0.036, 0.035), hand_m, rot_euler=(0.0, side * arm_angle, 0.0), segments=7, rings=4)
        body.add_ellipsoid(hand_c + Vector((-side * 0.016, -0.030, 0.014)), (0.017, 0.023, 0.016),
                           hand_m, rot_euler=(0.25, 0.0, side * 0.35), segments=5, rings=3)

    # 5. Neck
    body.add_cylinder((0.0, 0.0, 0.680), (0.0, 0.0, 0.755), 0.054, 0.050, skin_m, segments=8)


def build_themed_shotgun(prefix, col, mats, style="classic"):
    """Builds each character's signature chunky stylized shotgun prop."""
    gun = MeshBuilder(f"{prefix}_Weapon")
    arm_angle = math.radians(42.0)
    dx, dz = math.cos(arm_angle), -math.sin(arm_angle)
    r_hand = Vector((-0.148, 0.0, 0.642)) + Vector((-dx, 0.0, dz)) * 0.262 + Vector((-dx, -0.012, dz)) * 0.044

    if style == "carrot":
        # Bunny's adorable CARROT shotgun!
        gun.add_rounded_box((0.0, 0.014, -0.014), (0.040, 0.068, 0.068), mats["gun_wood"], rot_euler=(math.radians(24), 0, 0), bevel=0.010)
        gun.add_cylinder((0.0, -0.020, 0.042), (0.0, -0.255, 0.046), 0.042, 0.028, mats["gun_accent"], segments=8)
        gun.add_cylinder((0.0, -0.230, 0.052), (0.0, -0.350, 0.052), 0.022, 0.024, mats["gun_metal"], segments=7)
        gun.add_cylinder((0.0, -0.348, 0.052), (0.0, -0.354, 0.052), 0.014, 0.014, mats["gun_bore"], segments=6)
        # Cute green carrot leafy crest on top!
        for lx, rz in ((-0.018, 0.25), (0.0, 0.0), (0.018, -0.25)):
            gun.add_hair_tuft((lx, -0.060, 0.072), (lx * 2.0, -0.095, 0.148), (0, -0.01, 0.01), 0.018, 0.012, mats["carrot_leaf"], sides=4)
    elif style == "slime_blaster":
        # Slime's aqua flared goo-blaster shotgun!
        gun.add_rounded_box((0.0, 0.014, -0.014), (0.040, 0.068, 0.068), mats["gun_accent"], rot_euler=(math.radians(24), 0, 0), bevel=0.010)
        gun.add_rounded_box((0.0, -0.068, 0.042), (0.060, 0.145, 0.072), mats["gun_body"], bevel=0.014)
        gun.add_cylinder((0.0, -0.130, 0.050), (0.0, -0.315, 0.050), 0.028, 0.024, mats["gun_body"], segments=8)
        gun.add_cylinder((0.0, -0.305, 0.050), (0.0, -0.362, 0.050), 0.026, 0.046, mats["gun_accent"], segments=8)
        gun.add_cylinder((0.0, -0.360, 0.050), (0.0, -0.366, 0.050), 0.024, 0.024, mats["gun_bore"], segments=6)
    elif style == "royal":
        # Princess Sophie's pink & gold blunderbuss shotgun!
        gun.add_rounded_box((0.0, 0.014, -0.014), (0.040, 0.068, 0.068), mats["gun_body"], rot_euler=(math.radians(24), 0, 0), bevel=0.010)
        gun.add_rounded_box((0.0, 0.105, 0.008), (0.046, 0.130, 0.082), mats["gun_body"], rot_euler=(math.radians(10), 0, 0), bevel=0.012)
        gun.add_rounded_box((0.0, -0.068, 0.042), (0.060, 0.148, 0.072), mats["gun_accent"], bevel=0.010)
        gun.add_cylinder((0.0, -0.135, 0.054), (0.0, -0.335, 0.054), 0.028, 0.032, mats["gun_body"], segments=8)
        gun.add_cylinder((0.0, -0.320, 0.054), (0.0, -0.362, 0.054), 0.036, 0.042, mats["gun_accent"], segments=8)
        gun.add_cylinder((0.0, -0.360, 0.054), (0.0, -0.366, 0.054), 0.022, 0.022, mats["gun_bore"], segments=6)
    else:
        # Classic chunky twin-barrel stylized shotgun (color-themed per character!)
        gun.add_rounded_box((0.0, 0.014, -0.014), (0.040, 0.068, 0.068), mats["gun_wood"], rot_euler=(math.radians(24), 0, 0), bevel=0.010)
        gun.add_rounded_box((0.0, 0.114, 0.008), (0.046, 0.142, 0.084), mats["gun_wood"], rot_euler=(math.radians(10), 0, 0), bevel=0.012)
        gun.add_rounded_box((0.0, 0.186, 0.016), (0.048, 0.016, 0.086), mats["gun_steel"], rot_euler=(math.radians(10), 0, 0), bevel=0.0, smooth=False)
        gun.add_rounded_box((0.0, -0.068, 0.042), (0.060, 0.150, 0.072), mats["gun_body"], bevel=0.010)
        gun.add_rounded_box((0.0, -0.048, -0.008), (0.022, 0.062, 0.026), mats["gun_steel"], bevel=0.0, smooth=False)
        for bx in (-0.018, 0.018):
            gun.add_cylinder((bx, -0.135, 0.056), (bx, -0.352, 0.056), 0.020, 0.021, mats["gun_metal"], segments=7)
            gun.add_cylinder((bx, -0.351, 0.056), (bx, -0.356, 0.056), 0.014, 0.014, mats["gun_bore"], segments=6)
        gun.add_rounded_box((0.0, -0.220, 0.028), (0.060, 0.125, 0.042), mats["gun_wood"], bevel=0.009)

    gun_obj = gun.to_object(col)
    gun_obj.location = r_hand + Vector((-0.010, -0.010, -0.004))
    gun_obj.rotation_euler = Euler((math.radians(4.0), math.radians(-8.0), math.radians(10.0)), 'XYZ')
    return gun_obj


def rig_and_finalize(prefix, body_obj, rigid_objs, arm_obj, gun_obj):
    bpy.ops.object.select_all(action='DESELECT')
    body_obj.scale = (10.0, 10.0, 10.0)
    arm_obj.scale = (10.0, 10.0, 10.0)
    body_obj.select_set(True)
    arm_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.parent_set(type='ARMATURE_AUTO')

    bpy.ops.object.select_all(action='DESELECT')
    arm_obj.scale = (0.1, 0.1, 0.1)
    arm_obj.select_set(True)
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)

    deform_bones = [b for b in arm_obj.data.bones if b.use_deform]
    vg_by_name = {vg.name: vg for vg in body_obj.vertex_groups}
    for v in body_obj.data.vertices:
        if sum(g.weight for g in v.groups) < 1e-4:
            best_b = min(deform_bones, key=lambda b: (v.co - (b.head_local + b.tail_local) * 0.5).length)
            vg = vg_by_name.get(best_b.name) or body_obj.vertex_groups.new(name=best_b.name)
            vg_by_name[best_b.name] = vg
            vg.add([v.index], 1.0, 'REPLACE')

    valid_rigids = []
    for bone_name, robj in rigid_objs.items():
        if len(robj.data.vertices) == 0:
            bpy.data.objects.remove(robj, do_unlink=True)
            continue
        vg = robj.vertex_groups.new(name=bone_name)
        vg.add([v.index for v in robj.data.vertices], 1.0, 'REPLACE')
        valid_rigids.append(robj)

    bpy.ops.object.select_all(action='DESELECT')
    for robj in valid_rigids:
        robj.select_set(True)
    body_obj.select_set(True)
    bpy.context.view_layer.objects.active = body_obj
    bpy.ops.object.join()
    body_obj.name = f"{prefix}_Mesh"
    body_obj.data.name = f"{prefix}_Mesh_Data"
    body_obj.data.validate(clean_customdata=True)

    # Exact floor contact at Z = 0.000
    min_z = min(v.co.z for v in body_obj.data.vertices)
    if abs(min_z) > 1e-5:
        for v in body_obj.data.vertices:
            v.co.z -= min_z
        body_obj.data.update()

    # Bone-parent weapon to Forearm_R
    wmat = gun_obj.matrix_world.copy()
    gun_obj.parent = arm_obj
    gun_obj.parent_type = 'BONE'
    gun_obj.parent_bone = 'Forearm_R'
    gun_obj.matrix_world = wmat
    return body_obj


# ==============================================================================
# 8 CHARACTER HEAD & SIGNATURE ACCESSORY BUILDERS
# ==============================================================================
def add_human_face(hd, surface_fn, mats, iris_mat, blush_hex="#EA867C", bandaid=False, eyelash=False):
    for side in (-1, 1):
        ex, ez = side * 0.084, 0.910
        hd.add_surface_eye(surface_fn, ex, ez, side, mats["eye_outline"], mats["eye_white"],
                           iris_mat, mats["eye_pupil"], mats["eye_highlight"], segments=10)
        brow_pts = [
            (ex - side * 0.034, ez + 0.056),
            (ex - side * 0.008, ez + 0.064),
            (ex + side * 0.015, ez + 0.064),
            (ex + side * 0.036, ez + 0.055),
        ]
        if side == -1:
            brow_pts = list(reversed(brow_pts))
        hd.add_surface_ribbon(surface_fn, brow_pts, (0.005, 0.0085, 0.0085, 0.005), mats["hair"], offset=0.0052)
        hd.add_surface_disc(surface_fn, side * 0.130, 0.848, 0.032, 0.017, mats["blush"], segments=8, offset=0.0034)
        if eyelash:
            lash_pts = [(ex + side * 0.036, ez + 0.018), (ex + side * 0.054, ez + 0.028)]
            if side == -1:
                lash_pts = list(reversed(lash_pts))
            hd.add_surface_ribbon(surface_fn, lash_pts, (0.004, 0.002), mats["eye_outline"], offset=0.0056)

    if bandaid:
        ba_pts = [(-0.156, 0.864), (-0.132, 0.849), (-0.108, 0.834)]
        hd.add_surface_ribbon(surface_fn, ba_pts, (0.014, 0.015, 0.014), mats["backpack_dark"], offset=0.0048)
        hd.add_surface_ribbon(surface_fn, ba_pts, (0.012, 0.013, 0.012), mats["bandaid"], offset=0.0058)
        hd.add_surface_ribbon(surface_fn, [(-0.141, 0.854), (-0.123, 0.844)], (0.010, 0.010), mats["bandaid_pad"], offset=0.0068)

    nose_pos = surface_fn(0.0, 0.868, offset=0.008)
    hd.add_ellipsoid(nose_pos, (0.018, 0.016, 0.013), mats["skin_nose"], segments=6, rings=4)
    smile_pts = [(-0.052, 0.834), (-0.026, 0.824), (0.0, 0.821), (0.026, 0.824), (0.052, 0.834)]
    hd.add_surface_ribbon(surface_fn, smile_pts, (0.0028, 0.0048, 0.0052, 0.0048, 0.0028), mats["mouth"], offset=0.0054)

    for side in (-1, 1):
        hd.add_ellipsoid((side * 0.224, 0.010, 0.892), (0.034, 0.032, 0.044), mats["skin"], rot_euler=(0, 0, -side * 0.15), segments=6, rings=4)


def add_backwards_cap(hd, cap_mat, trim_mat, dark_mat):
    cap_origin = Vector((0.0, 0.006, 0.996))
    cap_rot = Euler((math.radians(-4.0), 0.0, 0.0), 'XYZ')
    cap_mat4 = Matrix.Translation(cap_origin) @ cap_rot.to_matrix().to_4x4()
    ret = bmesh.ops.create_uvsphere(hd.bm, u_segments=12, v_segments=5, radius=1.0)
    verts = ret['verts']
    for v in verts:
        p = Vector((v.co.x * 0.238, v.co.y * 0.234, v.co.z * 0.165))
        if p.z < 0.0:
            p.z *= 0.22
        if p.y < -0.13 and abs(p.x) < 0.112 and p.z < 0.095:
            p.y += 0.044 * (1.0 - abs(p.x) / 0.122)
        v.co = cap_mat4 @ p
    hd._assign_faces(verts, cap_mat, smooth=True)
    hd.add_ellipsoid(cap_mat4 @ Vector((0, 0, 0.168)), (0.022, 0.022, 0.012), cap_mat, rot_euler=cap_rot, segments=6, rings=3)
    strap_pts = [
        cap_mat4 @ Vector((-0.114, -0.194, 0.038)),
        cap_mat4 @ Vector((-0.057, -0.222, 0.044)),
        cap_mat4 @ Vector((0.0, -0.230, 0.046)),
        cap_mat4 @ Vector((0.057, -0.222, 0.044)),
        cap_mat4 @ Vector((0.114, -0.194, 0.038)),
    ]
    hd.add_curved_tube(strap_pts, 0.014, trim_mat, sides=4)
    for sxl in (-0.044, -0.015, 0.015, 0.044):
        hd.add_rounded_box(cap_mat4 @ Vector((sxl, -0.241 + abs(sxl) * 0.16, 0.046)), (0.009, 0.007, 0.009), dark_mat, bevel=0.0, smooth=False)
    hd.add_cap_brim(cap_mat4 @ Matrix.Translation((0, 0, 0.008)), cap_mat, dark_mat, inner_r=0.192, outer_r=0.355, direction_sign=1.0)


# ==============================================================================
# BUILD INDIVIDUAL CHARACTERS (P1 - P8)
# ==============================================================================
def build_character(char_id, char_col, weapon_col):
    head_c = Vector((0.0, 0.0, 0.916))
    hrx, hry, hrz = 0.224, 0.210, 0.196

    # Common base materials shared by every character
    mats = {
        "white": make_material(f"{char_id}_White", "#F4F4F4", roughness=0.72),
        "sole": make_material(f"{char_id}_Sole", "#F4F4F4", roughness=0.76),
        "eye_outline": make_material(f"{char_id}_EyeOut", "#22130D", roughness=0.50),
        "eye_white": make_material(f"{char_id}_EyeWhite", "#FCFCFC", roughness=0.42),
        "eye_pupil": make_material(f"{char_id}_EyePupil", "#140B08", roughness=0.32),
        "eye_highlight": make_material(f"{char_id}_EyeHL", "#FFFFFF", roughness=0.08),
        "mouth": make_material(f"{char_id}_Mouth", "#4A2218", roughness=0.65),
        "blush": make_material(f"{char_id}_Blush", "#EA867C", roughness=0.78),
        "backpack": make_material(f"{char_id}_Backpack", "#B08A4E", roughness=0.76),
        "backpack_dark": make_material(f"{char_id}_BackpackDark", "#845330", roughness=0.78),
        "gun_wood": make_material(f"{char_id}_GunWood", "#845330", roughness=0.66),
        "gun_metal": make_material(f"{char_id}_GunMetal", "#454D56", roughness=0.44, metallic=0.55),
        "gun_steel": make_material(f"{char_id}_GunSteel", "#8A949E", roughness=0.38, metallic=0.60),
        "gun_bore": make_material(f"{char_id}_GunBore", "#14171A", roughness=0.85),
    }

    body = MeshBuilder(f"{char_id}_Body")
    rigid = {bn: MeshBuilder(f"{char_id}_{bn}") for bn in ("Spine", "Pelvis", "Thigh_L", "Thigh_R", "Shin_L", "Shin_R", "Forearm_L", "Forearm_R", "Head")}
    hd = rigid["Head"]
    sp = rigid["Spine"]
    pv = rigid["Pelvis"]

    # ------------------------------------------------------------------
    # P1 - TOMMY (LITTLE BOY)
    # ------------------------------------------------------------------
    if char_id == "P1_Tommy":
        mats.update({
            "team_main": make_material("TeamColor_Main", "#E15243", roughness=0.70),
            "team_trim": make_material("P1_Trim", "#F08C80", roughness=0.74),
            "team_dark": make_material("P1_Dark", "#B63A2E", roughness=0.76),
            "skin": make_material("P1_Skin", "#F6C6A4", roughness=0.68),
            "skin_nose": make_material("P1_Nose", "#EBA884", roughness=0.66),
            "hair": make_material("P1_Hair", "#653D2A", roughness=0.72),
            "iris": make_material("P1_Iris", "#653D2A", roughness=0.40),
            "tee": make_material("P1_Tee", "#F4F4F4", roughness=0.74),
            "shorts": make_material("P1_Shorts", "#4A6D88", roughness=0.80),
            "shorts_dark": make_material("P1_ShortsD", "#355168", roughness=0.82),
            "shoe_main": make_material("P1_Shoe", "#E15243", roughness=0.70),
            "bandaid": make_material("P1_BandAid", "#E6B98A", roughness=0.78),
            "bandaid_pad": make_material("P1_BandAidPad", "#F5DEC2", roughness=0.80),
            "gun_body": make_material("P1_GunBrass", "#C89D46", roughness=0.38, metallic=0.60),
        })
        add_common_body(body, rigid, mats, {"torso_style": "open_hoodie", "backpack": True, "sleeve_mode": "rolled"})
        body.add_ellipsoid(head_c, (hrx, hry, hrz), mats["skin"], segments=14, rings=9, deform_fn=default_chibi_head_deform)
        sfn = make_head_surface_fn(head_c, hrx, hry, hrz, default_chibi_head_deform)
        add_human_face(hd, sfn, mats, mats["iris"], bandaid=True)
        # Hair + spiky crest + backwards red cap
        hd.add_ellipsoid((0, 0.024, 0.944), (0.232, 0.212, 0.184), mats["hair"], segments=10, rings=5)
        for b, t, m, w, th in (
            ((-0.022, -0.142, 1.036), (-0.054, -0.162, 1.196), (-0.014, -0.022, 0.032), 0.052, 0.034),
            ((0.026, -0.145, 1.036), (0.060, -0.160, 1.174), (0.014, -0.020, 0.026), 0.042, 0.028),
            ((-0.142, -0.118, 1.020), (-0.186, -0.156, 0.958), (-0.012, -0.018, 0.004), 0.038, 0.024),
            ((-0.072, -0.155, 1.026), (-0.102, -0.200, 0.972), (-0.008, -0.020, 0.005), 0.044, 0.025),
            ((0.004, -0.162, 1.028), (-0.016, -0.210, 0.974), (0.002, -0.022, 0.005), 0.046, 0.025),
            ((0.080, -0.152, 1.024), (0.110, -0.198, 0.970), (0.010, -0.020, 0.004), 0.042, 0.024),
            ((0.146, -0.116, 1.018), (0.188, -0.154, 0.956), (0.012, -0.018, 0.004), 0.036, 0.022),
        ):
            hd.add_hair_tuft(b, t, m, w, th, mats["hair"])
        for bx in (-0.125, -0.062, 0.0, 0.062, 0.125):
            hd.add_hair_tuft((bx, 0.168, 0.896), (bx * 1.06, 0.212, 0.816), (0, 0.02, 0.004), 0.042, 0.026, mats["hair"])
        add_backwards_cap(hd, mats["team_main"], mats["team_trim"], mats["team_dark"])
        gun_style = "classic"

    # ------------------------------------------------------------------
    # P2 - LILY (LITTLE GIRL)
    # ------------------------------------------------------------------
    elif char_id == "P2_Lily":
        mats.update({
            "team_main": make_material("P2_TeamColor_Main", "#7BD5C2", roughness=0.72),
            "team_trim": make_material("P2_Trim", "#5CBAA7", roughness=0.75),
            "team_dark": make_material("P2_Dark", "#429686", roughness=0.76),
            "cap_yellow": make_material("P2_CapYellow", "#F5C23D", roughness=0.68),
            "cap_trim": make_material("P2_CapTrim", "#FAD66B", roughness=0.72),
            "cap_dark": make_material("P2_CapDark", "#C9961E", roughness=0.74),
            "skin": make_material("P2_Skin", "#F9CEB2", roughness=0.68),
            "skin_nose": make_material("P2_Nose", "#EEB192", roughness=0.66),
            "hair": make_material("P2_Hair", "#7A4A2A", roughness=0.70),
            "iris": make_material("P2_Iris", "#6B3E22", roughness=0.40),
            "tee": make_material("P2_Tee", "#F4F4F4", roughness=0.74),
            "shorts": make_material("P2_Shorts", "#5F88AD", roughness=0.80),
            "shorts_dark": make_material("P2_ShortsD", "#466B8C", roughness=0.82),
            "shoe_main": make_material("P2_Shoe", "#F5C23D", roughness=0.70),
            "gun_body": make_material("P2_GunYellow", "#E6B435", roughness=0.42, metallic=0.45),
        })
        add_common_body(body, rigid, mats, {"torso_style": "pullover", "backpack": False, "sleeve_mode": "full", "cargo_pockets": False})
        # Cute little white cat badge on Lily's hoodie chest
        sp.add_ellipsoid((0.064, -0.132, 0.596), (0.022, 0.008, 0.020), mats["white"], segments=6, rings=3)
        body.add_ellipsoid(head_c, (hrx, hry, hrz), mats["skin"], segments=14, rings=9, deform_fn=default_chibi_head_deform)
        sfn = make_head_surface_fn(head_c, hrx, hry, hrz, default_chibi_head_deform)
        add_human_face(hd, sfn, mats, mats["iris"], eyelash=True)
        # Cute brown hair + twin low pigtails with yellow ties!
        hd.add_ellipsoid((0, 0.022, 0.946), (0.232, 0.214, 0.186), mats["hair"], segments=10, rings=5)
        for b, t, m, w, th in (
            ((-0.145, -0.115, 1.022), (-0.195, -0.145, 0.925), (-0.014, -0.018, 0.004), 0.040, 0.024),
            ((-0.070, -0.158, 1.028), (-0.100, -0.202, 0.968), (-0.008, -0.020, 0.005), 0.048, 0.025),
            ((0.005, -0.164, 1.028), (-0.012, -0.210, 0.970), (0.002, -0.022, 0.005), 0.050, 0.025),
            ((0.080, -0.155, 1.026), (0.112, -0.198, 0.966), (0.010, -0.020, 0.004), 0.046, 0.025),
            ((0.148, -0.115, 1.020), (0.196, -0.145, 0.925), (0.014, -0.018, 0.004), 0.040, 0.024),
        ):
            hd.add_hair_tuft(b, t, m, w, th, mats["hair"])
        # Twin bouncy pigtails behind the ears!
        for side in (-1, 1):
            hd.add_ellipsoid((side * 0.215, 0.062, 0.855), (0.026, 0.026, 0.026), mats["cap_yellow"], segments=6, rings=3)
            hd.add_hair_tuft((side * 0.225, 0.068, 0.850), (side * 0.345, 0.095, 0.720), (side * 0.035, 0.012, 0.020), 0.062, 0.048, mats["hair"], sides=5)
            hd.add_hair_tuft((side * 0.228, 0.080, 0.840), (side * 0.315, 0.135, 0.700), (side * 0.025, 0.022, 0.015), 0.048, 0.038, mats["hair"], sides=4)
        add_backwards_cap(hd, mats["cap_yellow"], mats["cap_trim"], mats["cap_dark"])
        gun_style = "classic"

    # ------------------------------------------------------------------
    # P3 - PRINCESS SOPHIE
    # ------------------------------------------------------------------
    elif char_id == "P3_PrincessSophie":
        mats.update({
            "team_main": make_material("P3_TeamColor_Main", "#E86694", roughness=0.68),
            "team_trim": make_material("P3_GoldTrim", "#F4C430", roughness=0.35, metallic=0.60),
            "team_dark": make_material("P3_Dark", "#B8426E", roughness=0.74),
            "skin": make_material("P3_Skin", "#FAD2BA", roughness=0.68),
            "skin_nose": make_material("P3_Nose", "#F0B69A", roughness=0.66),
            "leg_skin": make_material("P3_Tights", "#F7F4F6", roughness=0.72),
            "hand_skin": make_material("P3_HandSkin", "#FAD2BA", roughness=0.68),
            "hair": make_material("P3_Blonde", "#F5CE56", roughness=0.66),
            "iris": make_material("P3_BlueEye", "#3D9BE9", roughness=0.38),
            "tee": make_material("P3_DressCream", "#FAF2E4", roughness=0.74),
            "shorts": make_material("P3_SkirtCream", "#FAF2E4", roughness=0.74),
            "shorts_dark": make_material("P3_SkirtPink", "#E86694", roughness=0.72),
            "shoe_main": make_material("P3_ShoePink", "#E86694", roughness=0.68),
            "gem_pink": make_material("P3_CrownGem", "#EC3B7B", roughness=0.18, specular=0.60),
            "gun_body": make_material("P3_GunPink", "#EA7CA4", roughness=0.55),
            "gun_accent": make_material("P3_GunGold", "#F4C430", roughness=0.35, metallic=0.60),
        })
        add_common_body(body, rigid, mats, {"torso_style": "princess", "skirt": True, "sleeve_mode": "full"})
        body.add_ellipsoid(head_c, (hrx, hry, hrz), mats["skin"], segments=14, rings=9, deform_fn=default_chibi_head_deform)
        sfn = make_head_surface_fn(head_c, hrx, hry, hrz, default_chibi_head_deform)
        add_human_face(hd, sfn, mats, mats["iris"], eyelash=True)
        # Lush wavy golden-blonde princess hair!
        hd.add_ellipsoid((0, 0.015, 0.975), (0.246, 0.228, 0.205), mats["hair"], segments=11, rings=6)
        # Fluffy side curls cascading past shoulders
        for side in (-1, 1):
            hd.add_curved_tube(
                [(side * 0.215, -0.020, 0.990), (side * 0.258, 0.020, 0.875),
                 (side * 0.255, 0.055, 0.760), (side * 0.275, 0.065, 0.675)],
                radii=(0.068, 0.072, 0.068, 0.052), mat=mats["hair"], sides=6
            )
            hd.add_hair_tuft((side * 0.110, -0.152, 1.065), (side * 0.208, -0.145, 0.945), (side * 0.024, -0.022, 0.012), 0.056, 0.032, mats["hair"])
        # Sweeping front bangs
        hd.add_hair_tuft((-0.025, -0.168, 1.072), (-0.115, -0.208, 0.975), (-0.012, -0.024, 0.008), 0.060, 0.030, mats["hair"])
        hd.add_hair_tuft((0.035, -0.168, 1.072), (0.115, -0.206, 0.975), (0.012, -0.024, 0.008), 0.060, 0.030, mats["hair"])
        # Back flowing hair mass
        hd.add_ellipsoid((0.0, 0.145, 0.825), (0.215, 0.105, 0.165), mats["hair"], segments=9, rings=5)
        # Jaunty golden royal crown tilted slightly on top-left of head!
        crown_m = Matrix.Translation((-0.075, -0.025, 1.158)) @ Euler((0.06, math.radians(-18), 0.0), 'XYZ').to_matrix().to_4x4()
        # Crown band + 5 golden spikes + pink center ruby
        ret_cr = bmesh.ops.create_cone(hd.bm, cap_ends=True, cap_tris=False, segments=10, radius1=0.068, radius2=0.082, depth=0.055)
        bmesh.ops.transform(hd.bm, matrix=crown_m, verts=ret_cr['verts'])
        hd._assign_faces(ret_cr['verts'], mats["team_trim"], smooth=True)
        for k in range(5):
            ang = (2.0 * math.pi * k) / 5.0 - math.pi * 0.5
            p_base = crown_m @ Vector((math.cos(ang) * 0.074, math.sin(ang) * 0.074, 0.022))
            p_tip = crown_m @ Vector((math.cos(ang) * 0.082, math.sin(ang) * 0.082, 0.098))
            hd.add_cylinder(p_base, p_tip, 0.020, 0.004, mats["team_trim"], segments=5)
            hd.add_ellipsoid(p_tip, (0.012, 0.012, 0.012), mats["team_trim"], segments=5, rings=3)
        hd.add_ellipsoid(crown_m @ Vector((0.0, -0.076, 0.004)), (0.016, 0.010, 0.020), mats["gem_pink"], segments=6, rings=3)
        gun_style = "royal"

    # ------------------------------------------------------------------
    # P4 - REX (DINO MONSTER)
    # ------------------------------------------------------------------
    elif char_id == "P4_Rex":
        mats.update({
            "team_main": make_material("P4_TeamColor_Main", "#4C6B32", roughness=0.76),
            "team_trim": make_material("P4_Trim", "#3B5526", roughness=0.78),
            "team_dark": make_material("P4_Dark", "#2E431D", roughness=0.80),
            "skin": make_material("P4_DinoGreen", "#5C9B3A", roughness=0.68),
            "dino_belly": make_material("P4_DinoLight", "#A7D16A", roughness=0.72),
            "dino_spike": make_material("P4_SpikeCream", "#EFE2B8", roughness=0.68),
            "dino_mouth": make_material("P4_MouthRed", "#7D2428", roughness=0.60),
            "iris": make_material("P4_EyeGold", "#F5C42F", roughness=0.35),
            "tee": make_material("P4_OrangeTee", "#F27E2C", roughness=0.72),
            "shorts": make_material("P4_ShortsKhaki", "#8B6744", roughness=0.80),
            "shorts_dark": make_material("P4_ShortsD", "#694B30", roughness=0.82),
            "shoe_main": make_material("P4_ShoeGreen", "#528B34", roughness=0.72),
            "gun_body": make_material("P4_GunMetal", "#565E66", roughness=0.42, metallic=0.55),
        })
        add_common_body(body, rigid, mats, {"torso_style": "open_hoodie", "backpack": False, "sleeve_mode": "short_tee"})
        # Chunky dino tail curving behind Rex (weighted to Pelvis)
        pv.add_curved_tube(
            [(0.0, 0.085, 0.340), (0.035, 0.220, 0.300), (0.145, 0.310, 0.285), (0.280, 0.335, 0.320)],
            radii=(0.082, 0.068, 0.048, 0.020), mat=mats["skin"], sides=6
        )
        # Dino dorsal tail spikes
        for p_sp in ((0.03, 0.20, 0.365), (0.14, 0.29, 0.335), (0.23, 0.32, 0.345)):
            pv.add_cylinder(p_sp, (p_sp[0], p_sp[1], p_sp[2] + 0.045), 0.018, 0.003, mats["dino_spike"], segments=5)
        # Big cute T-Rex cranium + protruding snout + lower jaw!
        body.add_ellipsoid((0.0, 0.020, 0.955), (0.205, 0.200, 0.185), mats["skin"], segments=12, rings=8)
        hd.add_ellipsoid((0.0, -0.135, 0.945), (0.155, 0.135, 0.095), mats["skin"], segments=10, rings=6)
        hd.add_ellipsoid((0.0, -0.115, 0.810), (0.145, 0.125, 0.062), mats["dino_belly"], segments=10, rings=5)
        # Open happy dino mouth interior + bold white zig-zag teeth!
        hd.add_ellipsoid((0.0, -0.152, 0.865), (0.132, 0.095, 0.058), mats["dino_mouth"], segments=10, rings=5)
        for tx in (-0.096, -0.058, -0.020, 0.020, 0.058, 0.096):
            ty = -0.232 + abs(tx) * 0.45
            hd.add_cylinder((tx, ty, 0.900), (tx, ty - 0.005, 0.854), 0.018, 0.003, mats["white"], segments=4)
            hd.add_cylinder((tx * 0.88, ty + 0.008, 0.830), (tx * 0.88, ty + 0.003, 0.862), 0.014, 0.003, mats["white"], segments=4)
        # Cute brow ridges + bigger golden dino eyes + nostrils
        for side in (-1, 1):
            hd.add_ellipsoid((side * 0.106, -0.118, 1.044), (0.056, 0.062, 0.042), mats["skin"], segments=8, rings=4)
            hd.add_ellipsoid((side * 0.108, -0.158, 0.994), (0.042, 0.024, 0.048), mats["iris"], rot_euler=(0, 0, -side * 0.32), segments=8, rings=4)
            hd.add_ellipsoid((side * 0.108, -0.174, 0.994), (0.018, 0.012, 0.030), mats["eye_pupil"], rot_euler=(0, 0, -side * 0.32), segments=6, rings=3)
            hd.add_ellipsoid((side * 0.100, -0.182, 1.008), (0.009, 0.006, 0.010), mats["eye_highlight"], segments=5, rings=3)
            hd.add_ellipsoid((side * 0.048, -0.252, 0.962), (0.014, 0.010, 0.012), mats["team_dark"], segments=5, rings=3)
        # 3 cream head crest spikes!
        for sz, sy, sh in ((1.125, -0.020, 0.088), (1.105, 0.085, 0.072), (1.035, 0.165, 0.062)):
            hd.add_cylinder((0.0, sy, sz), (0.0, sy + 0.018, sz + sh), 0.030, 0.004, mats["dino_spike"], segments=5)
        gun_style = "classic"

    # ------------------------------------------------------------------
    # P5 - BARKLEY (PUPPY BOY)
    # ------------------------------------------------------------------
    elif char_id == "P5_Barkley":
        mats.update({
            "team_main": make_material("P5_TeamColor_Main", "#3A86D9", roughness=0.70),
            "team_trim": make_material("P5_Trim", "#64A7ED", roughness=0.74),
            "team_dark": make_material("P5_Dark", "#255FA1", roughness=0.76),
            "skin": make_material("P5_FurGold", "#E8B56B", roughness=0.74),
            "fur_light": make_material("P5_FurCream", "#F8E2BC", roughness=0.74),
            "fur_ear": make_material("P5_EarGold", "#D39648", roughness=0.74),
            "iris": make_material("P5_Iris", "#3E2212", roughness=0.38),
            "tongue": make_material("P5_Tongue", "#EE6A7C", roughness=0.58),
            "tee": make_material("P5_Tee", "#F4F4F4", roughness=0.74),
            "shorts": make_material("P5_Shorts", "#355582", roughness=0.80),
            "shorts_dark": make_material("P5_ShortsD", "#253D61", roughness=0.82),
            "shoe_main": make_material("P5_ShoeRed", "#E04A3F", roughness=0.70),
            "gun_body": make_material("P5_GunSilver", "#9AA3AC", roughness=0.38, metallic=0.55),
        })
        add_common_body(body, rigid, mats, {"torso_style": "open_hoodie", "backpack": True, "sleeve_mode": "full", "cargo_pockets": False})
        # Fluffy puppy tail wagging behind Pelvis
        pv.add_curved_tube(
            [(0.0, 0.095, 0.345), (0.025, 0.200, 0.385), (0.065, 0.265, 0.460)],
            radii=(0.048, 0.045, 0.026), mat=mats["skin"], sides=6
        )
        # Cute Golden Retriever puppy head + plump cream snout + floppy golden ears!
        body.add_ellipsoid(head_c, (0.222, 0.205, 0.192), mats["skin"], segments=14, rings=9, deform_fn=default_chibi_head_deform)
        sfn = make_head_surface_fn(head_c, 0.222, 0.205, 0.192, default_chibi_head_deform)
        # Cream snout & cheeks + dark puppy button nose + happy open mouth & pink tongue
        hd.add_ellipsoid((0.0, -0.188, 0.858), (0.105, 0.072, 0.066), mats["fur_light"], segments=10, rings=5)
        hd.add_ellipsoid((0.0, -0.252, 0.888), (0.032, 0.022, 0.022), mats["eye_pupil"], segments=7, rings=4)
        hd.add_ellipsoid((0.0, -0.222, 0.826), (0.048, 0.026, 0.028), mats["mouth"], segments=7, rings=4)
        hd.add_ellipsoid((0.0, -0.236, 0.808), (0.026, 0.018, 0.022), mats["tongue"], segments=6, rings=3)
        # Big happy dark puppy eyes + expressive light eyebrows
        for side in (-1, 1):
            ex, ez = side * 0.082, 0.940
            hd.add_surface_eye(sfn, ex, ez, side, mats["eye_outline"], mats["eye_white"],
                               mats["iris"], mats["eye_pupil"], mats["eye_highlight"], scale=0.95, segments=10)
            hd.add_surface_disc(sfn, ex, ez + 0.064, 0.026, 0.014, mats["fur_ear"], segments=7, offset=0.0052)
            # Big adorable floppy Golden Retriever ears!
            hd.add_curved_tube(
                [(side * 0.175, 0.005, 1.030), (side * 0.268, -0.010, 0.965),
                 (side * 0.282, -0.018, 0.865), (side * 0.252, -0.015, 0.780)],
                radii=(0.048, 0.062, 0.058, 0.036), mat=mats["fur_ear"], sides=6
            )
        # Fluffy puppy head tuft on top
        hd.add_hair_tuft((-0.015, -0.030, 1.095), (-0.035, -0.055, 1.158), (0, -0.01, 0.01), 0.034, 0.022, mats["skin"])
        hd.add_hair_tuft((0.020, -0.030, 1.095), (0.040, -0.050, 1.148), (0, -0.01, 0.01), 0.028, 0.020, mats["skin"])
        gun_style = "classic"

    # ------------------------------------------------------------------
    # P6 - FELIX (CAT BOY)
    # ------------------------------------------------------------------
    elif char_id == "P6_Felix":
        mats.update({
            "team_main": make_material("P6_TeamColor_Main", "#7C43B8", roughness=0.70),
            "team_trim": make_material("P6_Trim", "#2E2B36", roughness=0.74),
            "team_dark": make_material("P6_Dark", "#201D26", roughness=0.76),
            "skin": make_material("P6_CatCream", "#F7F1E8", roughness=0.72),
            "cat_ginger": make_material("P6_CatGinger", "#D97C36", roughness=0.74),
            "cat_dark": make_material("P6_CatDark", "#453B36", roughness=0.74),
            "cat_pink": make_material("P6_CatPink", "#EF99AA", roughness=0.72),
            "iris": make_material("P6_EyeAmber", "#F0A824", roughness=0.35),
            "tee": make_material("P6_TeeDark", "#302C38", roughness=0.76),
            "shorts": make_material("P6_ShortsDark", "#2E2B36", roughness=0.78),
            "shorts_dark": make_material("P6_ShortsPurp", "#7C43B8", roughness=0.74),
            "shoe_main": make_material("P6_ShoeWhite", "#EAE8EC", roughness=0.72),
            "gun_body": make_material("P6_GunMetal", "#5D646E", roughness=0.40, metallic=0.60),
        })
        add_common_body(body, rigid, mats, {"torso_style": "open_hoodie", "backpack": False, "sleeve_mode": "full", "cargo_pockets": False})
        # Curled orange cat tail behind Pelvis
        pv.add_curved_tube(
            [(0.0, 0.095, 0.345), (0.090, 0.205, 0.330), (0.215, 0.215, 0.355), (0.275, 0.170, 0.425)],
            radii=(0.036, 0.034, 0.032, 0.026), mat=mats["cat_ginger"], sides=6
        )
        # Cute slightly-wider feline chibi head
        body.add_ellipsoid(head_c, (0.236, 0.202, 0.186), mats["skin"], segments=14, rings=9, deform_fn=default_chibi_head_deform)
        sfn = make_head_surface_fn(head_c, 0.236, 0.202, 0.186, default_chibi_head_deform)
        # Calico forehead patches (cleanly tucked above brow line)
        hd.add_ellipsoid((-0.102, 0.008, 1.022), (0.138, 0.178, 0.106), mats["cat_dark"], segments=9, rings=5)
        hd.add_ellipsoid((0.106, 0.008, 1.018), (0.136, 0.176, 0.104), mats["cat_ginger"], segments=9, rings=5)
        # Tall pointed cat ears with pink inner triangles
        for side, ear_m in ((-1, mats["cat_dark"]), (1, mats["cat_ginger"])):
            hd.add_hair_tuft((side * 0.138, 0.005, 1.055), (side * 0.205, -0.008, 1.245), (side * 0.005, 0.0, 0.01), 0.072, 0.044, ear_m, sides=4)
            hd.add_hair_tuft((side * 0.136, -0.022, 1.062), (side * 0.192, -0.026, 1.210), (side * 0.004, 0.0, 0.005), 0.042, 0.018, mats["cat_pink"], sides=4)
            # Cheek fur tufts
            hd.add_hair_tuft((side * 0.210, -0.010, 0.875), (side * 0.278, -0.018, 0.865), (0, 0, 0), 0.026, 0.022, mats["skin"], sides=4)
        # Expressive golden cat eyes + pink triangle nose + cute 'w' cat smile + whiskers!
        for side in (-1, 1):
            hd.add_surface_eye(sfn, side * 0.088, 0.916, side, mats["eye_outline"], mats["eye_white"],
                               mats["iris"], mats["eye_pupil"], mats["eye_highlight"], scale=1.02, segments=10)
            for wz, ang in ((0.876, 0.08), (0.854, -0.08)):
                hd.add_cylinder((side * 0.168, -0.145, wz), (side * 0.275, -0.125, wz + ang * 0.10), 0.004, 0.003, mats["eye_outline"], segments=4)
        hd.add_ellipsoid(sfn(0.0, 0.876, offset=0.008), (0.020, 0.014, 0.014), mats["cat_pink"], segments=6, rings=3)
        w_pts = [(-0.044, 0.848), (-0.022, 0.836), (0.0, 0.852), (0.022, 0.836), (0.044, 0.848)]
        hd.add_surface_ribbon(sfn, w_pts, 0.0045, mats["mouth"], offset=0.0054)
        gun_style = "classic"

    # ------------------------------------------------------------------
    # P7 - SLIME (MONSTER BOY)
    # ------------------------------------------------------------------
    elif char_id == "P7_Slime":
        mats.update({
            "team_main": make_material("P7_TeamColor_Main", "#F5C736", roughness=0.68),
            "team_trim": make_material("P7_Trim", "#D8A51E", roughness=0.72),
            "team_dark": make_material("P7_Dark", "#B88914", roughness=0.74),
            "skin": make_material("P7_SlimeCyan", "#48C8EA", roughness=0.16, specular=0.65),
            "slime_hi": make_material("P7_SlimeGloss", "#C8F5FF", roughness=0.08, specular=0.80),
            "leg_skin": make_material("P7_SlimeLeg", "#3DB8DF", roughness=0.18, specular=0.65),
            "hand_skin": make_material("P7_SlimeHand", "#48C8EA", roughness=0.18, specular=0.65),
            "iris": make_material("P7_EyeLime", "#BBE834", roughness=0.25),
            "slime_mouth": make_material("P7_MouthBlue", "#1D5E8C", roughness=0.45),
            "tee": make_material("P7_TeeBlue", "#5BB4D6", roughness=0.65),
            "shorts": make_material("P7_ShortsBlue", "#3E6B8F", roughness=0.78),
            "shorts_dark": make_material("P7_ShortsD", "#2B4E6B", roughness=0.80),
            "shoe_main": make_material("P7_SlimeBoot", "#32A8D4", roughness=0.18, specular=0.65),
            "sole": make_material("P7_BootSole", "#2486AD", roughness=0.25, specular=0.55),
            "gun_body": make_material("P7_GunCyan", "#42B5DC", roughness=0.35, specular=0.50),
            "gun_accent": make_material("P7_GunLight", "#84E2F8", roughness=0.28, specular=0.60),
        })
        add_common_body(body, rigid, mats, {"torso_style": "open_hoodie", "boots": True, "sleeve_mode": "full", "cargo_pockets": False})
        # Plump, glossy rounded aqua slime head + bouncy antenna stalks + jelly specular bubbles!
        body.add_ellipsoid(head_c, (0.228, 0.214, 0.205), mats["skin"], segments=16, rings=10, deform_fn=default_chibi_head_deform)
        sfn = make_head_surface_fn(head_c, 0.228, 0.214, 0.205, default_chibi_head_deform)
        # Bouncy slime antennae with round bulbs on top!
        for side in (-1, 1):
            hd.add_curved_tube(
                [(side * 0.105, 0.0, 1.095), (side * 0.145, 0.0, 1.165), (side * 0.182, 0.0, 1.215)],
                radii=(0.026, 0.018, 0.016), mat=mats["skin"], sides=6
            )
            hd.add_ellipsoid((side * 0.192, 0.0, 1.228), (0.038, 0.036, 0.036), mats["skin"], segments=8, rings=5)
            # Glowing lime-yellow monster eyes!
            hd.add_surface_eye(sfn, side * 0.086, 0.932, side, mats["slime_mouth"], mats["iris"],
                               mats["iris"], mats["eye_pupil"], mats["eye_highlight"], scale=1.05, segments=10, sclera_color_mode=False)
        # Big happy dark-blue slime grin + cute glossy white jelly highlight bubbles
        hd.add_surface_disc(sfn, 0.0, 0.854, 0.072, 0.032, mats["slime_mouth"], segments=10, offset=0.0052)
        hd.add_surface_disc(sfn, -0.024, 0.874, 0.014, 0.012, mats["white"], segments=6, offset=0.0064)
        hd.add_surface_disc(sfn, 0.024, 0.874, 0.014, 0.012, mats["white"], segments=6, offset=0.0064)
        hd.add_surface_disc(sfn, -0.105, 1.028, 0.032, 0.018, mats["slime_hi"], segments=7, offset=0.0050, angle_deg=28)
        hd.add_surface_disc(sfn, 0.125, 1.005, 0.016, 0.016, mats["slime_hi"], segments=6, offset=0.0050)
        gun_style = "slime_blaster"

    # ------------------------------------------------------------------
    # P8 - BUNNY (RABBIT GIRL)
    # ------------------------------------------------------------------
    else:  # "P8_Bunny"
        mats.update({
            "team_main": make_material("P8_TeamColor_Main", "#EE86B3", roughness=0.70),
            "team_trim": make_material("P8_Trim", "#A77BD6", roughness=0.72),
            "team_dark": make_material("P8_Dark", "#8359B3", roughness=0.76),
            "skin": make_material("P8_BunnyWhite", "#F7F3F0", roughness=0.74),
            "bunny_pink": make_material("P8_BunnyPink", "#F2A0B8", roughness=0.72),
            "iris": make_material("P8_EyeBerry", "#5C2A3E", roughness=0.38),
            "tee": make_material("P8_TeeWhite", "#FFFFFF", roughness=0.72),
            "shorts": make_material("P8_ShortsPurp", "#9A74C9", roughness=0.78),
            "shorts_dark": make_material("P8_ShortsWhite", "#F2ECF8", roughness=0.76),
            "shoe_main": make_material("P8_ShoePink", "#EE86B3", roughness=0.70),
            "gun_accent": make_material("P8_CarrotOrange", "#F47A20", roughness=0.58),
            "carrot_leaf": make_material("P8_CarrotGreen", "#58B847", roughness=0.68),
        })
        add_common_body(body, rigid, mats, {"torso_style": "open_hoodie", "backpack": True, "sleeve_mode": "full", "cargo_pockets": False})
        # Fluffy round white cotton-tail behind Pelvis
        pv.add_ellipsoid((0.0, 0.140, 0.345), (0.068, 0.065, 0.065), mats["skin"], segments=8, rings=5)
        # Cute snowy-white rabbit head + fluffy cheek tufts
        body.add_ellipsoid(head_c, (0.228, 0.205, 0.190), mats["skin"], segments=14, rings=9, deform_fn=default_chibi_head_deform)
        sfn = make_head_surface_fn(head_c, 0.228, 0.205, 0.190, default_chibi_head_deform)
        # Two TALL upright bunny ears with soft pink inner ears!
        for side in (-1, 1):
            ear_rot = Euler((math.radians(-6), side * math.radians(-10), 0.0), 'XYZ')
            hd.add_ellipsoid((side * 0.118, 0.010, 1.245), (0.066, 0.038, 0.205), mats["skin"], rot_euler=ear_rot, segments=10, rings=6)
            hd.add_ellipsoid((side * 0.116, -0.018, 1.240), (0.036, 0.016, 0.155), mats["bunny_pink"], rot_euler=ear_rot, segments=8, rings=5)
            # Cheek fur tufts + whiskers
            hd.add_hair_tuft((side * 0.206, -0.012, 0.870), (side * 0.272, -0.020, 0.858), (0, 0, 0), 0.028, 0.022, mats["skin"], sides=4)
            for wz, ang in ((0.876, 0.08), (0.854, -0.08)):
                hd.add_cylinder((side * 0.165, -0.145, wz), (side * 0.268, -0.125, wz + ang * 0.09), 0.004, 0.003, mats["eye_outline"], segments=4)
            # Sweet big berry eyes + rosy blush
            hd.add_surface_eye(sfn, side * 0.084, 0.918, side, mats["eye_outline"], mats["eye_white"],
                               mats["iris"], mats["eye_pupil"], mats["eye_highlight"], scale=1.02, segments=10)
            hd.add_surface_disc(sfn, side * 0.132, 0.856, 0.032, 0.018, mats["bunny_pink"], segments=7, offset=0.0036)
        # Cute pink bunny nose + happy buck-tooth smile!
        hd.add_ellipsoid(sfn(0.0, 0.878, offset=0.008), (0.022, 0.016, 0.015), mats["bunny_pink"], segments=6, rings=3)
        hd.add_surface_disc(sfn, 0.0, 0.834, 0.044, 0.024, mats["mouth"], segments=8, offset=0.0050)
        hd.add_surface_disc(sfn, -0.011, 0.844, 0.010, 0.012, mats["white"], segments=6, offset=0.0062)
        hd.add_surface_disc(sfn, 0.011, 0.844, 0.010, 0.012, mats["white"], segments=6, offset=0.0062)
        gun_style = "carrot"

    body_obj = body.to_object(char_col)
    rigid_objs = {bn: b.to_object(char_col) for bn, b in rigid.items()}
    gun_obj = build_themed_shotgun(char_id, weapon_col, mats, style=gun_style)
    arm_obj = build_shared_armature(char_id, char_col)
    char_obj = rig_and_finalize(char_id, body_obj, rigid_objs, arm_obj, gun_obj)
    return arm_obj, char_obj, gun_obj


# ==============================================================================
# BUILD ALL 8, EXPORT INDIVIDUAL DRACO GLBs, AND ARRANGE SIDE-BY-SIDE LINEUP
# ==============================================================================
ROSTER = [
    "P1_Tommy",
    "P2_Lily",
    "P3_PrincessSophie",
    "P4_Rex",
    "P5_Barkley",
    "P6_Felix",
    "P7_Slime",
    "P8_Bunny",
]


def build_and_export_all():
    os.makedirs(OUT_DIR, exist_ok=True)
    clear_all_scene_data()

    results = []
    spacing = 1.05
    start_x = -spacing * (len(ROSTER) - 1) * 0.5

    for idx, cid in enumerate(ROSTER):
        char_col = bpy.data.collections.new(cid)
        bpy.context.scene.collection.children.link(char_col)
        wpn_col = bpy.data.collections.new(f"{cid}_Weapon")
        char_col.children.link(wpn_col)

        arm_obj, char_obj, gun_obj = build_character(cid, char_col, wpn_col)

        # Export individual character at exact world origin (0,0,0) as Draco-compressed .glb!
        glb_path = os.path.join(OUT_DIR, f"{cid}.glb")
        bpy.ops.object.select_all(action='DESELECT')
        arm_obj.select_set(True)
        char_obj.select_set(True)
        gun_obj.select_set(True)
        bpy.context.view_layer.objects.active = arm_obj
        bpy.ops.export_scene.gltf(
            filepath=glb_path,
            export_format='GLB',
            use_selection=True,
            export_yup=True,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
        )

        # Stats
        char_obj.data.calc_loop_triangles()
        gun_obj.data.calc_loop_triangles()
        c_tris = len(char_obj.data.loop_triangles)
        g_tris = len(gun_obj.data.loop_triangles)
        zs = [v.co.z for v in char_obj.data.vertices]
        kb = os.path.getsize(glb_path) / 1024.0
        results.append((cid, c_tris + g_tris, max(zs), kb))

        # Position cleanly along X for the 8-character lineup showcase in Blender!
        arm_obj.location.x = start_x + idx * spacing

    # Save complete 8-character lineup .blend
    blend_path = os.path.join(OUT_DIR, "All_8_Characters.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend_path)

    print("=" * 72)
    print(f"ALL 8 PLAYABLE CHARACTERS BUILT & EXPORTED TO: {OUT_DIR}")
    for cid, tris, h, kb in results:
        print(f"  {cid:18s} | {tris:4d} tris | H={h:.3f}m | {kb:5.1f} KB (.glb)")
    print(f"Saved lineup blend: {blend_path}")
    print("=" * 72)


build_and_export_all()
