#!/usr/bin/env python3
"""
《鸭鸭小镇 / Duck Town》3D 资产标准 glTF 2.0 (.glb) 管线生成器（纯 Python 3 零外部依赖）
与 blender_pipeline/generate_all_assets.py 保持 1:1 资产规格与节点层级一致：
- 读取 ../asset_specs.json 中的 10 只柯尔鸭、6 套小朋友、4 栋建筑配置
- 生成平滑法线低多边形童话马卡龙 PBR 网格（金属度/粗糙度/自发光）
- 严格遵守 1 unit = 1 meter、Y-Up (+Y 朝上)、正脸朝 +Z、脚底/底座精确贴合 Y=0
- 导出全部 20 个标准 .glb 至 ../web-client/public/assets/models/
"""

import json
import math
import os
import struct

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SPECS_PATH = os.path.join(PROJECT_ROOT, "asset_specs.json")
OUTPUT_DIR = os.path.join(PROJECT_ROOT, "web-client", "public", "assets", "models")


def hex_to_linear_rgb(hex_str: str):
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0

    def to_lin(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return [to_lin(r), to_lin(g), to_lin(b)]


def rot_matrix_xyz(rx=0.0, ry=0.0, rz=0.0):
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)
    # R = Rz * Ry * Rx
    return (
        (cy * cz, cz * sx * sy - cx * sz, cx * cz * sy + sx * sz),
        (cy * sz, cx * cz + sx * sy * sz, cx * sy * sz - cz * sx),
        (-sy, cy * sx, cx * cy),
    )


def mat_mul_vec(m, v):
    x, y, z = v
    return (
        m[0][0] * x + m[0][1] * y + m[0][2] * z,
        m[1][0] * x + m[1][1] * y + m[1][2] * z,
        m[2][0] * x + m[2][1] * y + m[2][2] * z,
    )


def transform_mesh(verts, normals, scale=(1, 1, 1), rot=(0, 0, 0), loc=(0, 0, 0)):
    sx, sy, sz = scale
    lx, ly, lz = loc
    R = rot_matrix_xyz(*rot)
    isx = 1.0 / (sx if abs(sx) > 1e-6 else 1e-6)
    isy = 1.0 / (sy if abs(sy) > 1e-6 else 1e-6)
    isz = 1.0 / (sz if abs(sz) > 1e-6 else 1e-6)

    out_v = []
    out_n = []
    for (vx, vy, vz), (nx, ny, nz) in zip(verts, normals):
        rx, ry, rz = mat_mul_vec(R, (vx * sx, vy * sy, vz * sz))
        out_v.append((rx + lx, ry + ly, rz + lz))
        rnx, rny, rnz = mat_mul_vec(R, (nx * isx, ny * isy, nz * isz))
        ln = math.sqrt(rnx * rnx + rny * rny + rnz * rnz) or 1.0
        out_n.append((rnx / ln, rny / ln, rnz / ln))
    return out_v, out_n


def prim_sphere(segs=16, rings=10):
    verts, norms, indices = [], [], []
    for r in range(rings + 1):
        theta = math.pi * r / rings
        st, ct = math.sin(theta), math.cos(theta)
        for s in range(segs + 1):
            phi = 2.0 * math.pi * s / segs
            x = st * math.cos(phi)
            y = ct
            z = st * math.sin(phi)
            verts.append((x, y, z))
            norms.append((x, y, z))
    stride = segs + 1
    for r in range(rings):
        for s in range(segs):
            i0 = r * stride + s
            i1 = i0 + 1
            i2 = (r + 1) * stride + s
            i3 = i2 + 1
            if r != 0:
                indices.extend([i0, i2, i1])
            if r != rings - 1:
                indices.extend([i1, i2, i3])
    return verts, norms, indices


def prim_box():
    faces = [
        ((0, 0, 1), [(-0.5, -0.5, 0.5), (0.5, -0.5, 0.5), (0.5, 0.5, 0.5), (-0.5, 0.5, 0.5)]),
        ((0, 0, -1), [(0.5, -0.5, -0.5), (-0.5, -0.5, -0.5), (-0.5, 0.5, -0.5), (0.5, 0.5, -0.5)]),
        ((1, 0, 0), [(0.5, -0.5, 0.5), (0.5, -0.5, -0.5), (0.5, 0.5, -0.5), (0.5, 0.5, 0.5)]),
        ((-1, 0, 0), [(-0.5, -0.5, -0.5), (-0.5, -0.5, 0.5), (-0.5, 0.5, 0.5), (-0.5, 0.5, -0.5)]),
        ((0, 1, 0), [(-0.5, 0.5, 0.5), (0.5, 0.5, 0.5), (0.5, 0.5, -0.5), (-0.5, 0.5, -0.5)]),
        ((0, -1, 0), [(-0.5, -0.5, -0.5), (0.5, -0.5, -0.5), (0.5, -0.5, 0.5), (-0.5, -0.5, 0.5)]),
    ]
    verts, norms, indices = [], [], []
    for n, quad in faces:
        base = len(verts)
        for p in quad:
            verts.append(p)
            norms.append(n)
        indices.extend([base, base + 1, base + 2, base, base + 2, base + 3])
    return verts, norms, indices


def prim_frustum(r_bottom=1.0, r_top=1.0, height=1.0, segs=14):
    hh = height * 0.5
    verts, norms, indices = [], [], []
    slope_y = (r_bottom - r_top) / max(height, 1e-6)
    flat_side = segs <= 6

    if flat_side:
        for i in range(segs):
            a0 = 2.0 * math.pi * i / segs
            a1 = 2.0 * math.pi * (i + 1) / segs
            am = 0.5 * (a0 + a1)
            nx, nz = math.cos(am), math.sin(am)
            ny = slope_y
            ln = math.sqrt(nx * nx + ny * ny + nz * nz) or 1.0
            n = (nx / ln, ny / ln, nz / ln)
            b0 = (r_bottom * math.cos(a0), -hh, r_bottom * math.sin(a0))
            b1 = (r_bottom * math.cos(a1), -hh, r_bottom * math.sin(a1))
            t0 = (r_top * math.cos(a0), hh, r_top * math.sin(a0))
            t1 = (r_top * math.cos(a1), hh, r_top * math.sin(a1))
            base = len(verts)
            verts.extend([b0, b1, t1, t0])
            norms.extend([n, n, n, n])
            indices.extend([base, base + 2, base + 1, base, base + 3, base + 2])
    else:
        base_side = len(verts)
        for i in range(segs + 1):
            a = 2.0 * math.pi * i / segs
            ca, sa = math.cos(a), math.sin(a)
            ln = math.sqrt(1.0 + slope_y * slope_y)
            n = (ca / ln, slope_y / ln, sa / ln)
            verts.append((r_bottom * ca, -hh, r_bottom * sa))
            norms.append(n)
            verts.append((r_top * ca, hh, r_top * sa))
            norms.append(n)
        for i in range(segs):
            b0 = base_side + i * 2
            t0 = b0 + 1
            b1 = b0 + 2
            t1 = b0 + 3
            indices.extend([b0, t1, b1, b0, t0, t1])

    if r_top > 1e-5:
        c_idx = len(verts)
        verts.append((0.0, hh, 0.0))
        norms.append((0.0, 1.0, 0.0))
        ring_start = len(verts)
        for i in range(segs + 1):
            a = 2.0 * math.pi * i / segs
            verts.append((r_top * math.cos(a), hh, r_top * math.sin(a)))
            norms.append((0.0, 1.0, 0.0))
        for i in range(segs):
            indices.extend([c_idx, ring_start + i + 1, ring_start + i])

    if r_bottom > 1e-5:
        c_idx = len(verts)
        verts.append((0.0, -hh, 0.0))
        norms.append((0.0, -1.0, 0.0))
        ring_start = len(verts)
        for i in range(segs + 1):
            a = 2.0 * math.pi * i / segs
            verts.append((r_bottom * math.cos(a), -hh, r_bottom * math.sin(a)))
            norms.append((0.0, -1.0, 0.0))
        for i in range(segs):
            indices.extend([c_idx, ring_start + i, ring_start + i + 1])

    return verts, norms, indices


class GlbAssetBuilder:
    def __init__(self, root_name: str):
        self.root_name = root_name
        self.materials = []
        self.mat_index = {}
        self.parts = []

    def make_mat(self, name: str, hex_color: str, roughness=0.72, metallic=0.0, emission=0.0):
        key = (name, hex_color, roughness, metallic, emission)
        if key in self.mat_index:
            return self.mat_index[key]
        rgb = hex_to_linear_rgb(hex_color)
        mat = {
            "name": name,
            "pbrMetallicRoughness": {
                "baseColorFactor": [rgb[0], rgb[1], rgb[2], 1.0],
                "metallicFactor": float(metallic),
                "roughnessFactor": float(roughness),
            },
            "doubleSided": True,
        }
        if emission > 0.0:
            mat["emissiveFactor"] = [
                min(1.0, rgb[0] * emission),
                min(1.0, rgb[1] * emission),
                min(1.0, rgb[2] * emission),
            ]
        idx = len(self.materials)
        self.materials.append(mat)
        self.mat_index[key] = idx
        return idx

    def _add(self, name, v, n, idx, mat_idx, loc=(0, 0, 0), scale=(1, 1, 1), rot=(0, 0, 0)):
        tv, tn = transform_mesh(v, n, scale=scale, rot=rot, loc=loc)
        self.parts.append((name, tv, tn, idx, mat_idx))

    def add_sphere(self, name, loc, scale, mat_idx, segs=16, rings=10, rot=(0, 0, 0)):
        v, n, idx = prim_sphere(segs=segs, rings=rings)
        self._add(name, v, n, idx, mat_idx, loc=loc, scale=scale, rot=rot)

    def add_box(self, name, loc, scale, mat_idx, rot=(0, 0, 0)):
        v, n, idx = prim_box()
        self._add(name, v, n, idx, mat_idx, loc=loc, scale=scale, rot=rot)

    def add_cyl(self, name, loc, radius, height, mat_idx, rot=(0, 0, 0), segs=14):
        v, n, idx = prim_frustum(radius, radius, height, segs=segs)
        self._add(name, v, n, idx, mat_idx, loc=loc, scale=(1, 1, 1), rot=rot)

    def add_cone(self, name, loc, r_bottom, r_top, height, mat_idx, rot=(0, 0, 0), segs=14):
        v, n, idx = prim_frustum(r_bottom, r_top, height, segs=segs)
        self._add(name, v, n, idx, mat_idx, loc=loc, scale=(1, 1, 1), rot=rot)

    def export_glb(self, target_height: float, output_path: str):
        min_x = min_y = min_z = float("inf")
        max_x = max_y = max_z = float("-inf")
        for _, tv, _, _, _ in self.parts:
            for x, y, z in tv:
                if x < min_x: min_x = x
                if y < min_y: min_y = y
                if z < min_z: min_z = z
                if x > max_x: max_x = x
                if y > max_y: max_y = y
                if z > max_z: max_z = z

        raw_h = max(max_y - min_y, 1e-5)
        scale_f = float(target_height) / raw_h
        cx = 0.5 * (min_x + max_x)
        cz = 0.5 * (min_z + max_z)

        bin_chunks = bytearray()
        buffer_views = []
        accessors = []
        meshes = []
        nodes = []
        child_indices = []
        total_tris = 0

        def append_bytes(raw: bytes, target=None):
            while len(bin_chunks) % 4 != 0:
                bin_chunks.append(0)
            offset = len(bin_chunks)
            bin_chunks.extend(raw)
            bv = {"buffer": 0, "byteOffset": offset, "byteLength": len(raw)}
            if target is not None:
                bv["target"] = target
            bv_idx = len(buffer_views)
            buffer_views.append(bv)
            return bv_idx

        for name, tv, tn, idx, mat_idx in self.parts:
            nv = []
            pmn = [float("inf"), float("inf"), float("inf")]
            pmx = [float("-inf"), float("-inf"), float("-inf")]
            pos_buf = bytearray()
            for x, y, z in tv:
                nx = (x - cx) * scale_f
                ny = (y - min_y) * scale_f
                nz = (z - cz) * scale_f
                if abs(ny) < 1e-6:
                    ny = 0.0
                nv.append((nx, ny, nz))
                pos_buf.extend(struct.pack("<fff", nx, ny, nz))
                if nx < pmn[0]: pmn[0] = nx
                if ny < pmn[1]: pmn[1] = ny
                if nz < pmn[2]: pmn[2] = nz
                if nx > pmx[0]: pmx[0] = nx
                if ny > pmx[1]: pmx[1] = ny
                if nz > pmx[2]: pmx[2] = nz

            nrm_buf = bytearray()
            for nx, ny, nz in tn:
                nrm_buf.extend(struct.pack("<fff", nx, ny, nz))

            idx_buf = bytearray()
            min_i, max_i = idx[0], idx[0]
            for ii in idx:
                idx_buf.extend(struct.pack("<H", ii))
                if ii < min_i: min_i = ii
                if ii > max_i: max_i = ii

            bv_pos = append_bytes(bytes(pos_buf), target=34962)
            acc_pos = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_pos,
                    "componentType": 5126,
                    "count": len(nv),
                    "type": "VEC3",
                    "min": pmn,
                    "max": pmx,
                }
            )

            bv_nrm = append_bytes(bytes(nrm_buf), target=34962)
            acc_nrm = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_nrm,
                    "componentType": 5126,
                    "count": len(tn),
                    "type": "VEC3",
                }
            )

            bv_idx = append_bytes(bytes(idx_buf), target=34963)
            acc_idx = len(accessors)
            accessors.append(
                {
                    "bufferView": bv_idx,
                    "componentType": 5123,
                    "count": len(idx),
                    "type": "SCALAR",
                    "min": [int(min_i)],
                    "max": [int(max_i)],
                }
            )
            total_tris += len(idx) // 3

            mesh_idx = len(meshes)
            meshes.append(
                {
                    "name": name,
                    "primitives": [
                        {
                            "attributes": {"POSITION": acc_pos, "NORMAL": acc_nrm},
                            "indices": acc_idx,
                            "material": mat_idx,
                            "mode": 4,
                        }
                    ],
                }
            )

            node_idx = len(nodes)
            nodes.append({"name": name, "mesh": mesh_idx})
            child_indices.append(node_idx)

        root_node_idx = len(nodes)
        nodes.append({"name": self.root_name, "children": child_indices})

        while len(bin_chunks) % 4 != 0:
            bin_chunks.append(0)

        gltf = {
            "asset": {
                "version": "2.0",
                "generator": "DuckTown-3D-AssetPipeline-2.0",
            },
            "scene": 0,
            "scenes": [{"name": self.root_name, "nodes": [root_node_idx]}],
            "nodes": nodes,
            "meshes": meshes,
            "materials": self.materials,
            "accessors": accessors,
            "bufferViews": buffer_views,
            "buffers": [{"byteLength": len(bin_chunks)}],
        }

        json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(json_bytes) % 4 != 0:
            json_bytes += b" "

        total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
        os.makedirs(os.path.dirname(output_path), exist_ok=True)
        with open(output_path, "wb") as f:
            f.write(struct.pack("<4sII", b"glTF", 2, total_length))
            f.write(struct.pack("<I4s", len(json_bytes), b"JSON"))
            f.write(json_bytes)
            f.write(struct.pack("<I4s", len(bin_chunks), b"BIN\x00"))
            f.write(bin_chunks)

        return total_tris, total_length


def build_duck(spec):
    b = GlbAssetBuilder(spec["id"])
    m_body = b.make_mat("DuckBody", spec["bodyColor"], roughness=0.72)
    m_belly = b.make_mat("DuckBelly", spec["bellyColor"], roughness=0.76)
    m_beak = b.make_mat("DuckBeak", spec["beakColor"], roughness=0.55)
    m_eye = b.make_mat("DuckEye", "#1E1E24", roughness=0.20)
    m_eye_hi = b.make_mat("DuckEyeHighlight", "#FFFFFF", roughness=0.15)
    m_acc = b.make_mat("DuckAcc", spec["accessoryColor"], roughness=0.60)
    m_blush = b.make_mat("DuckBlush", "#FF9AA2", roughness=0.75)

    # Coordinate convention: Y-Up (+Y up, +Z forward)
    b.add_sphere("Body", (0, 0.22, -0.04), (0.20, 0.18, 0.25), m_body)
    b.add_sphere("Belly", (0, 0.18, 0.04), (0.15, 0.13, 0.17), m_belly)
    b.add_sphere("Head", (0, 0.42, 0.10), (0.16, 0.15, 0.16), m_body)
    b.add_sphere("Beak", (0, 0.39, 0.25), (0.078, 0.038, 0.068), m_beak, segs=12, rings=8)

    b.add_sphere("EyeLeft", (0.085, 0.45, 0.21), (0.025, 0.025, 0.022), m_eye, segs=10, rings=8)
    b.add_sphere("EyeRight", (-0.085, 0.45, 0.21), (0.025, 0.025, 0.022), m_eye, segs=10, rings=8)
    b.add_sphere("EyeHiL", (0.092, 0.458, 0.228), (0.008, 0.008, 0.008), m_eye_hi, segs=8, rings=6)
    b.add_sphere("EyeHiR", (-0.078, 0.458, 0.228), (0.008, 0.008, 0.008), m_eye_hi, segs=8, rings=6)

    b.add_sphere("CheekL", (0.118, 0.41, 0.188), (0.026, 0.016, 0.014), m_blush, segs=8, rings=6)
    b.add_sphere("CheekR", (-0.118, 0.41, 0.188), (0.026, 0.016, 0.014), m_blush, segs=8, rings=6)

    b.add_sphere("LeftWing", (0.19, 0.23, -0.03), (0.06, 0.10, 0.14), m_body, segs=12, rings=8)
    b.add_sphere("RightWing", (-0.19, 0.23, -0.03), (0.06, 0.10, 0.14), m_body, segs=12, rings=8)
    b.add_cone("Tail", (0, 0.27, -0.26), 0.06, 0.01, 0.11, m_body, rot=(math.radians(-60), 0, 0), segs=10)

    b.add_box("FootLeft", (0.075, 0.025, 0.02), (0.08, 0.04, 0.12), m_beak)
    b.add_box("FootRight", (-0.075, 0.025, 0.02), (0.08, 0.04, 0.12), m_beak)

    acc = spec["accessory"]
    if acc == "yellow_scarf":
        b.add_cyl("Scarf", (0, 0.31, 0.07), 0.145, 0.05, m_acc)
        b.add_box("ScarfTail", (0.08, 0.26, 0.16), (0.055, 0.09, 0.03), m_acc, rot=(0, 0, math.radians(-18)))
    elif acc == "cheek_blush":
        b.add_sphere("BlushL", (0.122, 0.41, 0.195), (0.036, 0.024, 0.018), m_acc, segs=10, rings=8)
        b.add_sphere("BlushR", (-0.122, 0.41, 0.195), (0.036, 0.024, 0.018), m_acc, segs=10, rings=8)
    elif acc == "red_bowtie":
        b.add_box("BowL", (0.052, 0.31, 0.205), (0.07, 0.05, 0.03), m_acc, rot=(0, 0, math.radians(15)))
        b.add_box("BowR", (-0.052, 0.31, 0.205), (0.07, 0.05, 0.03), m_acc, rot=(0, 0, math.radians(-15)))
        b.add_sphere("BowKnot", (0, 0.31, 0.212), (0.024, 0.024, 0.024), m_acc, segs=8, rings=6)
    elif acc == "sakura_flower":
        for i in range(5):
            ang = i * (2.0 * math.pi / 5.0)
            b.add_sphere(
                f"Petal{i}",
                (math.cos(ang) * 0.045, 0.565, 0.10 + math.sin(ang) * 0.045),
                (0.032, 0.014, 0.032),
                m_acc,
                segs=8,
                rings=6,
            )
        m_pollen = b.make_mat("Pollen", "#FFE066", roughness=0.5)
        b.add_sphere("FlowerCenter", (0, 0.574, 0.10), (0.02, 0.015, 0.02), m_pollen, segs=8, rings=6)
    elif acc == "sailor_hat":
        b.add_cyl("SailorBrim", (0, 0.555, 0.10), 0.12, 0.03, m_body)
        b.add_cyl("SailorBand", (0, 0.585, 0.10), 0.09, 0.05, m_acc)
    elif acc == "sprout_leaf":
        b.add_cyl("Stem", (0, 0.575, 0.10), 0.012, 0.07, m_acc, segs=8)
        b.add_sphere("LeafL", (0.042, 0.61, 0.10), (0.045, 0.018, 0.022), m_acc, segs=8, rings=6)
        b.add_sphere("LeafR", (-0.042, 0.61, 0.10), (0.045, 0.018, 0.022), m_acc, segs=8, rings=6)
    elif acc == "panda_ears":
        b.add_sphere("EarL", (0.11, 0.535, 0.09), (0.048, 0.048, 0.035), m_acc, segs=10, rings=8)
        b.add_sphere("EarR", (-0.11, 0.535, 0.09), (0.048, 0.048, 0.035), m_acc, segs=10, rings=8)
        b.add_sphere("PatchL", (0.085, 0.445, 0.196), (0.044, 0.038, 0.018), m_acc, segs=8, rings=6)
        b.add_sphere("PatchR", (-0.085, 0.445, 0.196), (0.044, 0.038, 0.018), m_acc, segs=8, rings=6)
    elif acc == "bee_stripes_antennae":
        b.add_cyl("Stripe1", (0, 0.22, -0.04), 0.205, 0.055, m_acc, rot=(math.radians(90), 0, 0))
        b.add_cyl("Stripe2", (0, 0.22, -0.14), 0.185, 0.045, m_acc, rot=(math.radians(90), 0, 0))
        b.add_cyl("AntL", (0.05, 0.575, 0.12), 0.01, 0.075, m_acc, rot=(0, 0, math.radians(-20)), segs=8)
        b.add_cyl("AntR", (-0.05, 0.575, 0.12), 0.01, 0.075, m_acc, rot=(0, 0, math.radians(20)), segs=8)
        b.add_sphere("AntTipL", (0.065, 0.615, 0.12), (0.022, 0.022, 0.022), m_acc, segs=8, rings=6)
        b.add_sphere("AntTipR", (-0.065, 0.615, 0.12), (0.022, 0.022, 0.022), m_acc, segs=8, rings=6)
    elif acc == "glowing_stars":
        m_star = b.make_mat("StarGlow", spec["accessoryColor"], roughness=0.28, emission=0.85)
        b.add_sphere("StarTop", (0, 0.585, 0.10), (0.045, 0.045, 0.045), m_star, segs=8, rings=6)
        b.add_sphere("StarSideL", (0.16, 0.30, -0.05), (0.028, 0.028, 0.028), m_star, segs=8, rings=6)
        b.add_sphere("StarSideR", (-0.16, 0.30, -0.05), (0.028, 0.028, 0.028), m_star, segs=8, rings=6)
    elif acc == "gold_crown":
        m_gold = b.make_mat("GoldCrown", spec["accessoryColor"], roughness=0.35, metallic=0.6)
        b.add_cyl("CrownBase", (0, 0.565, 0.10), 0.08, 0.045, m_gold, segs=8)
        for i in range(4):
            ang = i * (math.pi * 0.5)
            b.add_cone(
                f"CrownTip{i}",
                (math.cos(ang) * 0.058, 0.61, 0.10 + math.sin(ang) * 0.058),
                0.025,
                0.004,
                0.05,
                m_gold,
                segs=6,
            )

    out_path = os.path.join(OUTPUT_DIR, f"{spec['id']}.glb")
    tris, size = b.export_glb(spec["targetHeight"], out_path)
    print(f"[EXPORTED] {spec['id']:22s} -> {size/1024:6.1f} KB, {tris:4d} tris, targetH={spec['targetHeight']:.2f}m")


def build_avatar(spec):
    b = GlbAssetBuilder(spec["id"])
    m_skin = b.make_mat("Skin", spec["skinColor"], roughness=0.75)
    m_hair = b.make_mat("Hair", spec["hairColor"], roughness=0.78)
    m_shirt = b.make_mat("Shirt", spec["shirtColor"], roughness=0.80)
    m_outfit = b.make_mat("Outfit", spec["outfitColor"], roughness=0.78)
    m_hat = b.make_mat("Hat", spec["hatColor"], roughness=0.70)
    m_eye = b.make_mat("Eye", "#1E1E24", roughness=0.20)
    m_blush = b.make_mat("Blush", "#FF9AA2", roughness=0.75)
    m_shoe = b.make_mat("Shoe", "#FFFFFF", roughness=0.65)

    b.add_cyl("LeftLeg", (0.10, 0.22, 0.0), 0.068, 0.36, m_outfit, segs=12)
    b.add_cyl("RightLeg", (-0.10, 0.22, 0.0), 0.068, 0.36, m_outfit, segs=12)
    b.add_sphere("ShoeLeft", (0.10, 0.052, 0.03), (0.075, 0.055, 0.11), m_shoe, segs=10, rings=8)
    b.add_sphere("ShoeRight", (-0.10, 0.052, 0.03), (0.075, 0.055, 0.11), m_shoe, segs=10, rings=8)

    b.add_cone("Body", (0, 0.56, 0.0), 0.21, 0.18, 0.42, m_outfit, segs=14)
    b.add_cyl("ShirtTop", (0, 0.69, 0.0), 0.185, 0.18, m_shirt, segs=14)

    b.add_cyl("LeftArm", (0.24, 0.58, 0.0), 0.056, 0.32, m_shirt, rot=(0, 0, math.radians(16)), segs=10)
    b.add_cyl("RightArm", (-0.24, 0.58, 0.0), 0.056, 0.32, m_shirt, rot=(0, 0, math.radians(-16)), segs=10)
    b.add_sphere("HandLeft", (0.28, 0.43, 0.0), (0.056, 0.056, 0.056), m_skin, segs=10, rings=8)
    b.add_sphere("HandRight", (-0.28, 0.43, 0.0), (0.056, 0.056, 0.056), m_skin, segs=10, rings=8)

    b.add_sphere("Head", (0, 1.02, 0.0), (0.26, 0.25, 0.25), m_skin, segs=16, rings=12)
    b.add_sphere("HairCap", (0, 1.08, -0.04), (0.275, 0.24, 0.26), m_hair, segs=16, rings=10)
    b.add_sphere("EyeLeft", (0.095, 1.01, 0.22), (0.032, 0.035, 0.025), m_eye, segs=10, rings=8)
    b.add_sphere("EyeRight", (-0.095, 1.01, 0.22), (0.032, 0.035, 0.025), m_eye, segs=10, rings=8)
    b.add_sphere("CheekL", (0.155, 0.96, 0.195), (0.038, 0.022, 0.018), m_blush, segs=8, rings=6)
    b.add_sphere("CheekR", (-0.155, 0.96, 0.195), (0.038, 0.022, 0.018), m_blush, segs=8, rings=6)

    hat = spec["hatType"]
    if hat == "straw_hat":
        b.add_cyl("HatBrim", (0, 1.24, 0.0), 0.38, 0.035, m_hat, segs=16)
        b.add_cyl("HatTop", (0, 1.31, 0.0), 0.22, 0.12, m_hat, segs=16)
    elif hat == "cap":
        b.add_sphere("CapDome", (0, 1.19, 0.0), (0.265, 0.15, 0.265), m_hat, segs=14, rings=8)
        b.add_box("CapVisor", (0, 1.17, 0.24), (0.24, 0.032, 0.18), m_hat)
    elif hat == "bow":
        b.add_sphere("BowL", (0.10, 1.27, 0.02), (0.09, 0.06, 0.05), m_hat, segs=10, rings=8)
        b.add_sphere("BowR", (-0.10, 1.27, 0.02), (0.09, 0.06, 0.05), m_hat, segs=10, rings=8)
        b.add_sphere("BowCenter", (0, 1.27, 0.03), (0.035, 0.035, 0.035), m_hat, segs=8, rings=6)
    elif hat == "beret":
        b.add_sphere("Beret", (0.04, 1.26, -0.02), (0.28, 0.09, 0.26), m_hat, segs=14, rings=8)
        b.add_cyl("BeretStem", (0.04, 1.35, -0.02), 0.016, 0.04, m_hat, segs=8)
    elif hat == "sailor_cap":
        b.add_cyl("SailorCap", (0, 1.27, 0.0), 0.21, 0.10, m_shirt, segs=14)
        b.add_cyl("SailorRibbon", (0, 1.23, 0.0), 0.22, 0.035, m_hat, segs=14)

    out_path = os.path.join(OUTPUT_DIR, f"{spec['id']}.glb")
    tris, size = b.export_glb(spec["targetHeight"], out_path)
    print(f"[EXPORTED] {spec['id']:22s} -> {size/1024:6.1f} KB, {tris:4d} tris, targetH={spec['targetHeight']:.2f}m")


def build_building(spec):
    b = GlbAssetBuilder(spec["id"])
    m_wall = b.make_mat("Wall", spec["wallColor"], roughness=0.82)
    m_roof = b.make_mat("Roof", spec["roofColor"], roughness=0.72)
    m_accent = b.make_mat("Accent", spec["accentColor"], roughness=0.65)
    m_glass = b.make_mat("Glass", "#B8E8FF", roughness=0.18, metallic=0.1)
    m_door = b.make_mat("Door", "#8D5524", roughness=0.75)
    m_trim = b.make_mat("Trim", "#FFFFFF", roughness=0.75)

    b.add_box("BasePlinth", (0, 0.15, 0.0), (6.7, 0.30, 5.5), m_trim)
    b.add_box("MainWall", (0, 2.05, 0.0), (6.4, 3.6, 5.2), m_wall)
    b.add_cone("Roof", (0, 5.0, 0.0), 4.9, 0.55, 2.4, m_roof, rot=(0, math.radians(45), 0), segs=4)
    b.add_box("Awning", (0, 2.55, 2.95), (3.4, 0.22, 1.1), m_accent, rot=(math.radians(15), 0, 0))
    b.add_box("Door", (0, 1.25, 2.62), (1.45, 2.2, 0.16), m_door)
    b.add_box("WindowL", (2.0, 1.85, 2.62), (1.3, 1.15, 0.15), m_glass)
    b.add_box("WindowR", (-2.0, 1.85, 2.62), (1.3, 1.15, 0.15), m_glass)
    b.add_box("SignBoard", (0, 3.45, 2.75), (2.9, 0.72, 0.25), m_accent)

    icon = spec.get("signIcon", "")
    if icon == "croissant":
        m_gold = b.make_mat("SignIcon", "#F59E0B", roughness=0.55)
        b.add_sphere("EmblemCenter", (0, 3.45, 2.95), (0.36, 0.22, 0.18), m_gold, segs=10, rings=8)
        b.add_sphere("EmblemL", (0.30, 3.38, 2.93), (0.20, 0.16, 0.15), m_gold, segs=8, rings=6)
        b.add_sphere("EmblemR", (-0.30, 3.38, 2.93), (0.20, 0.16, 0.15), m_gold, segs=8, rings=6)
    elif icon == "star":
        m_star = b.make_mat("SignIcon", "#FFE066", roughness=0.35, emission=0.35)
        b.add_cone("EmblemStarTop", (0, 6.45, 0), 0.35, 0.02, 0.55, m_star, segs=5)
        b.add_sphere("EmblemBadge", (0, 3.45, 2.95), (0.28, 0.28, 0.16), m_star, segs=10, rings=8)
    elif icon == "duck":
        m_duck = b.make_mat("SignIcon", "#FFFDF7", roughness=0.65)
        b.add_sphere("EmblemDuckHead", (0, 3.45, 2.95), (0.26, 0.24, 0.22), m_duck, segs=10, rings=8)
    elif icon == "gamepad":
        m_pad = b.make_mat("SignIcon", "#38BDF8", roughness=0.45, emission=0.25)
        b.add_box("EmblemPad", (0, 3.45, 2.95), (0.85, 0.34, 0.16), m_pad)

    out_path = os.path.join(OUTPUT_DIR, f"{spec['id']}.glb")
    tris, size = b.export_glb(spec["targetHeight"], out_path)
    print(f"[EXPORTED] {spec['id']:22s} -> {size/1024:6.1f} KB, {tris:4d} tris, targetH={spec['targetHeight']:.2f}m")


def main():
    with open(SPECS_PATH, "r", encoding="utf-8") as f:
        specs = json.load(f)

    os.makedirs(OUTPUT_DIR, exist_ok=True)
    for duck in specs["ducks"]:
        build_duck(duck)
    for avatar in specs["avatars"]:
        build_avatar(avatar)
    for building in specs["buildings"]:
        build_building(building)

    print(f"\n全部 20 个标准化 3D 模型 (.glb) 已生成至 -> {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
