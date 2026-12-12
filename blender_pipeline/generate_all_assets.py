#!/usr/bin/env python3
"""
《鸭鸭小镇 / Duck Town》3D 资产无头生成管线（Blender 4.x）
运行方式：
    blender --background --python blender_pipeline/generate_all_assets.py

功能：
- 读取 ../asset_specs.json 中的 10 只柯尔鸭、6 套小朋友、4 栋建筑配置
- 使用程序化低多边形童话风建模与柔和马卡龙 PBR 材质
- 严格归一化高度并将模型底部对齐地面（Blender Z=0 -> glTF Y=0），正脸朝向 glTF +Z
- 导出全部 20 个 .glb 到 ../web-client/public/assets/models/
"""

import json
import math
import os
import sys

try:
    import bpy
    from mathutils import Vector
except ImportError:
    print("请在 Blender 环境中运行：blender --background --python blender_pipeline/generate_all_assets.py")
    sys.exit(1)

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SPECS_PATH = os.path.join(PROJECT_ROOT, "asset_specs.json")
OUTPUT_DIR = os.path.join(PROJECT_ROOT, "web-client", "public", "assets", "models")


def hex_to_rgba(hex_str):
    h = hex_str.lstrip("#")
    r = int(h[0:2], 16) / 255.0
    g = int(h[2:4], 16) / 255.0
    b = int(h[4:6], 16) / 255.0
    # sRGB -> Linear approximation for Principled BSDF
    return (r ** 2.2, g ** 2.2, b ** 2.2, 1.0)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, hex_color, roughness=0.72, metallic=0.0, emission=0.0):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    rgba = hex_to_rgba(hex_color)
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if emission > 0.0 and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = rgba
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def assign_mat(obj, mat):
    if obj.data.materials:
        obj.data.materials[0] = mat
    else:
        obj.data.materials.append(mat)


def add_sphere(name, loc, scale, mat, segs=18, rings=12):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=segs, ring_count=rings, radius=1.0, location=loc)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    bpy.ops.object.shade_smooth()
    assign_mat(obj, mat)
    return obj


def add_box(name, loc, scale, mat, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = scale
    assign_mat(obj, mat)
    return obj


def add_cyl(name, loc, radius, depth, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts, radius=radius, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.shade_smooth()
    assign_mat(obj, mat)
    return obj


def add_cone(name, loc, r1, r2, depth, mat, rot=(0, 0, 0), verts=16):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r1, radius2=r2, depth=depth, location=loc, rotation=rot)
    obj = bpy.context.active_object
    obj.name = name
    bpy.ops.object.shade_smooth()
    assign_mat(obj, mat)
    return obj


def normalize_and_export(root_name, target_height, output_path):
    """
    将场景中所有网格统一归拢到 Root 空物体下，
    按目标高度缩放、将最低点对齐 Z=0（导出 glTF Y-Up 后即 Y=0），并导出 .glb。
    注意：在 Blender 中 -Y 方向导出到 glTF (+Y Up) 会映射为 +Z（正前方）。
    """
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not mesh_objs:
        raise RuntimeError(f"{root_name} 没有网格对象")

    bpy.context.view_layer.update()

    # 计算整体世界包围盒
    min_x = min_y = min_z = float("inf")
    max_x = max_y = max_z = float("-inf")
    for obj in mesh_objs:
        for corner in obj.bound_box:
            wc = obj.matrix_world @ Vector(corner)
            min_x = min(min_x, wc.x)
            min_y = min(min_y, wc.y)
            min_z = min(min_z, wc.z)
            max_x = max(max_x, wc.x)
            max_y = max(max_y, wc.y)
            max_z = max(max_z, wc.z)

    current_h = max(max_z - min_z, 1e-4)
    scale_factor = target_height / current_h
    center_x = (min_x + max_x) * 0.5
    center_y = (min_y + max_y) * 0.5

    root = bpy.data.objects.new(root_name, None)
    bpy.context.scene.collection.objects.link(root)

    for obj in mesh_objs:
        obj.parent = root

    # 平移居中并贴地，再等比缩放
    root.location = (-center_x * scale_factor, -center_y * scale_factor, -min_z * scale_factor)
    root.scale = (scale_factor, scale_factor, scale_factor)

    bpy.context.view_layer.update()
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=output_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
    )
    print(f"[EXPORTED] {output_path} (targetHeight={target_height:.2f}m)")


def build_duck(spec):
    clear_scene()
    m_body = make_mat("DuckBody", spec["bodyColor"], roughness=0.72)
    m_belly = make_mat("DuckBelly", spec["bellyColor"], roughness=0.76)
    m_beak = make_mat("DuckBeak", spec["beakColor"], roughness=0.55)
    m_eye = make_mat("DuckEye", "#1E1E24", roughness=0.2)
    m_acc = make_mat("DuckAcc", spec["accessoryColor"], roughness=0.6)

    # 在 Blender 中令正脸朝 -Y（导出 glTF Y-Up 后自动朝 +Z）
    add_sphere("Body", (0, 0.04, 0.22), (0.20, 0.25, 0.18), m_body)
    add_sphere("Belly", (0, -0.04, 0.18), (0.15, 0.17, 0.13), m_belly)
    add_sphere("Head", (0, -0.10, 0.42), (0.16, 0.16, 0.15), m_body)
    add_sphere("Beak", (0, -0.25, 0.39), (0.075, 0.065, 0.038), m_beak)

    # 眼睛
    add_sphere("EyeLeft", (0.085, -0.21, 0.45), (0.025, 0.022, 0.025), m_eye)
    add_sphere("EyeRight", (-0.085, -0.21, 0.45), (0.025, 0.022, 0.025), m_eye)

    # 翅膀与尾巴
    add_sphere("LeftWing", (0.19, 0.03, 0.23), (0.06, 0.14, 0.10), m_body)
    add_sphere("RightWing", (-0.19, 0.03, 0.23), (0.06, 0.14, 0.10), m_body)
    add_cone("Tail", (0, 0.27, 0.27), 0.06, 0.01, 0.11, m_body, rot=(math.radians(-60), 0, 0))

    # 鸭掌
    add_box("FootLeft", (0.075, -0.02, 0.03), (0.08, 0.12, 0.04), m_beak)
    add_box("FootRight", (-0.075, -0.02, 0.03), (0.08, 0.12, 0.04), m_beak)

    # 专属配饰
    acc = spec["accessory"]
    if acc == "yellow_scarf":
        add_cyl("Scarf", (0, -0.07, 0.31), 0.14, 0.05, m_acc)
    elif acc == "cheek_blush":
        add_sphere("BlushL", (0.12, -0.19, 0.41), (0.032, 0.018, 0.022), m_acc)
        add_sphere("BlushR", (-0.12, -0.19, 0.41), (0.032, 0.018, 0.022), m_acc)
    elif acc == "red_bowtie":
        add_box("BowL", (0.05, -0.21, 0.31), (0.07, 0.03, 0.05), m_acc, rot=(0, 0, math.radians(15)))
        add_box("BowR", (-0.05, -0.21, 0.31), (0.07, 0.03, 0.05), m_acc, rot=(0, 0, math.radians(-15)))
    elif acc == "sakura_flower":
        for i in range(5):
            ang = i * (2 * math.pi / 5)
            add_sphere(f"Petal{i}", (math.cos(ang)*0.045, -0.10 + math.sin(ang)*0.045, 0.57), (0.032, 0.032, 0.014), m_acc)
    elif acc == "sailor_hat":
        add_cyl("SailorBrim", (0, -0.10, 0.56), 0.12, 0.03, m_body)
        add_cyl("SailorBand", (0, -0.10, 0.59), 0.09, 0.05, m_acc)
    elif acc == "sprout_leaf":
        add_cyl("Stem", (0, -0.10, 0.58), 0.012, 0.08, m_acc)
        add_sphere("LeafL", (0.04, -0.10, 0.62), (0.045, 0.02, 0.02), m_acc)
        add_sphere("LeafR", (-0.04, -0.10, 0.62), (0.045, 0.02, 0.02), m_acc)
    elif acc == "panda_ears":
        add_sphere("EarL", (0.11, -0.09, 0.54), (0.048, 0.035, 0.048), m_acc)
        add_sphere("EarR", (-0.11, -0.09, 0.54), (0.048, 0.035, 0.048), m_acc)
    elif acc == "bee_stripes_antennae":
        add_cyl("Stripe1", (0, 0.04, 0.22), 0.205, 0.05, m_acc, rot=(math.radians(90), 0, 0))
        add_cyl("AntL", (0.05, -0.12, 0.58), 0.01, 0.08, m_acc, rot=(0, math.radians(20), 0))
        add_cyl("AntR", (-0.05, -0.12, 0.58), 0.01, 0.08, m_acc, rot=(0, math.radians(-20), 0))
    elif acc == "glowing_stars":
        m_star = make_mat("StarGlow", spec["accessoryColor"], roughness=0.3, emission=1.5)
        add_sphere("StarTop", (0, -0.10, 0.59), (0.045, 0.045, 0.045), m_star)
        add_sphere("StarSide", (0.16, 0.05, 0.30), (0.03, 0.03, 0.03), m_star)
    elif acc == "gold_crown":
        m_gold = make_mat("GoldCrown", spec["accessoryColor"], roughness=0.35, metallic=0.6)
        add_cyl("CrownBase", (0, -0.10, 0.57), 0.08, 0.05, m_gold, verts=8)
        for i in range(4):
            ang = i * (math.pi / 2)
            add_cone(f"CrownTip{i}", (math.cos(ang)*0.06, -0.10 + math.sin(ang)*0.06, 0.62), 0.025, 0.004, 0.05, m_gold)

    out_path = os.path.join(OUTPUT_DIR, f"{spec['id']}.glb")
    normalize_and_export(spec["id"], spec["targetHeight"], out_path)


def build_avatar(spec):
    clear_scene()
    m_skin = make_mat("Skin", spec["skinColor"], roughness=0.75)
    m_hair = make_mat("Hair", spec["hairColor"], roughness=0.78)
    m_shirt = make_mat("Shirt", spec["shirtColor"], roughness=0.8)
    m_outfit = make_mat("Outfit", spec["outfitColor"], roughness=0.78)
    m_hat = make_mat("Hat", spec["hatColor"], roughness=0.7)
    m_eye = make_mat("Eye", "#1E1E24", roughness=0.2)
    m_shoe = make_mat("Shoe", "#FFFFFF", roughness=0.65)

    # 腿与鞋
    add_cyl("LeftLeg", (0.10, 0, 0.22), 0.065, 0.36, m_outfit)
    add_cyl("RightLeg", (-0.10, 0, 0.22), 0.065, 0.36, m_outfit)
    add_sphere("ShoeLeft", (0.10, -0.03, 0.05), (0.075, 0.11, 0.055), m_shoe)
    add_sphere("ShoeRight", (-0.10, -0.03, 0.05), (0.075, 0.11, 0.055), m_shoe)

    # 躯干（Q版大头身比）
    add_cyl("Body", (0, 0, 0.56), 0.19, 0.42, m_outfit)
    add_cyl("ShirtTop", (0, 0, 0.69), 0.18, 0.18, m_shirt)

    # 双臂
    add_cyl("LeftArm", (0.24, 0, 0.58), 0.055, 0.32, m_shirt, rot=(0, math.radians(-18), 0))
    add_cyl("RightArm", (-0.24, 0, 0.58), 0.055, 0.32, m_shirt, rot=(0, math.radians(18), 0))
    add_sphere("HandLeft", (0.28, 0, 0.42), (0.055, 0.055, 0.055), m_skin)
    add_sphere("HandRight", (-0.28, 0, 0.42), (0.055, 0.055, 0.055), m_skin)

    # 大头 + 头发 + 眼睛
    add_sphere("Head", (0, 0, 1.02), (0.26, 0.25, 0.25), m_skin)
    add_sphere("HairCap", (0, 0.04, 1.07), (0.275, 0.26, 0.24), m_hair)
    add_sphere("EyeLeft", (0.095, -0.22, 1.01), (0.032, 0.025, 0.035), m_eye)
    add_sphere("EyeRight", (-0.095, -0.22, 1.01), (0.032, 0.025, 0.035), m_eye)

    # 帽子配饰
    hat = spec["hatType"]
    if hat == "straw_hat":
        add_cyl("HatBrim", (0, 0, 1.24), 0.38, 0.035, m_hat)
        add_cyl("HatTop", (0, 0, 1.31), 0.22, 0.12, m_hat)
    elif hat == "cap":
        add_sphere("CapDome", (0, 0, 1.18), (0.26, 0.26, 0.16), m_hat)
        add_box("CapVisor", (0, -0.24, 1.17), (0.24, 0.18, 0.03), m_hat)
    elif hat == "bow":
        add_sphere("BowL", (0.10, -0.02, 1.27), (0.09, 0.05, 0.06), m_hat)
        add_sphere("BowR", (-0.10, -0.02, 1.27), (0.09, 0.05, 0.06), m_hat)
    elif hat == "beret":
        add_sphere("Beret", (0.04, 0.02, 1.26), (0.28, 0.26, 0.09), m_hat)
    elif hat == "sailor_cap":
        add_cyl("SailorCap", (0, 0, 1.26), 0.21, 0.10, m_shirt)
        add_cyl("SailorRibbon", (0, 0, 1.23), 0.22, 0.035, m_hat)

    out_path = os.path.join(OUTPUT_DIR, f"{spec['id']}.glb")
    normalize_and_export(spec["id"], spec["targetHeight"], out_path)


def build_building(spec):
    clear_scene()
    m_wall = make_mat("Wall", spec["wallColor"], roughness=0.82)
    m_roof = make_mat("Roof", spec["roofColor"], roughness=0.72)
    m_accent = make_mat("Accent", spec["accentColor"], roughness=0.65)
    m_glass = make_mat("Glass", "#B8E8FF", roughness=0.18)
    m_door = make_mat("Door", "#8D5524", roughness=0.75)

    # 主体建筑
    add_box("MainWall", (0, 0, 1.9), (6.4, 5.2, 3.8), m_wall)
    # 屋顶（圆锥/四棱锥童话屋顶）
    add_cone("Roof", (0, 0, 4.95), 4.9, 0.6, 2.4, m_roof, rot=(0, 0, math.radians(45)), verts=4)
    # 门口雨棚
    add_box("Awning", (0, -2.95, 2.45), (3.4, 1.1, 0.22), m_accent, rot=(math.radians(15), 0, 0))
    # 大门与橱窗
    add_box("Door", (0, -2.62, 1.1), (1.45, 0.15, 2.2), m_door)
    add_box("WindowL", (2.0, -2.62, 1.75), (1.3, 0.14, 1.15), m_glass)
    add_box("WindowR", (-2.0, -2.62, 1.75), (1.3, 0.14, 1.15), m_glass)
    # 屋顶装饰招牌底座
    add_box("SignBoard", (0, -2.75, 3.35), (2.8, 0.25, 0.72), m_accent)

    out_path = os.path.join(OUTPUT_DIR, f"{spec['id']}.glb")
    normalize_and_export(spec["id"], spec["targetHeight"], out_path)


def main():
    with open(SPECS_PATH, "r", encoding="utf-8") as f:
        specs = json.load(f)

    for duck in specs["ducks"]:
        build_duck(duck)
    for avatar in specs["avatars"]:
        build_avatar(avatar)
    for building in specs["buildings"]:
        build_building(building)

    print(f"\n全部 20 个 3D 模型生成完成 -> {OUTPUT_DIR}")


if __name__ == "__main__":
    main()
