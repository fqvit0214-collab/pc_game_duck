#!/usr/bin/env python3
"""
《鸭鸭小镇》3D 资产自动化校验脚本（纯 Python，无需额外依赖）
严格校验门禁 1 全部标准：
1. asset_specs.json 中全部 20 个 .glb 文件是否存在
2. 文件头是否为合法 glTF 2.0 二进制 (.glb) 且包含有效 JSON + BIN Chunk
3. 单模型体积是否符合集成显卡流畅运行限制（角色/宠物 < 2MB，建筑 < 5MB）
4. Y 轴包围盒：minY 落在 [-0.05, 0.05]（零悬空、零陷地），且高度在 targetHeight ±15% 内
"""

import json
import os
import struct
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SPECS_PATH = os.path.join(PROJECT_ROOT, "asset_specs.json")
MODELS_DIR = os.path.join(PROJECT_ROOT, "web-client", "public", "assets", "models")


def parse_glb_json(filepath):
    with open(filepath, "rb") as f:
        header = f.read(12)
        if len(header) < 12:
            return None, "文件过短，无法读取 GLB 头"
        magic, version, total_len = struct.unpack("<4sII", header)
        if magic != b"glTF" or version != 2:
            return None, f"非法 GLB 头: magic={magic}, version={version}"
        chunk_header = f.read(8)
        if len(chunk_header) < 8:
            return None, "缺少 JSON Chunk 头"
        chunk_len, chunk_type = struct.unpack("<I4s", chunk_header)
        if chunk_type != b"JSON":
            return None, f"首个 Chunk 不是 JSON: {chunk_type}"
        json_bytes = f.read(chunk_len)
        bin_header = f.read(8)
        if len(bin_header) < 8:
            return None, "缺少 BIN Chunk 头"
        bin_len, bin_type = struct.unpack("<I4s", bin_header)
        if bin_type != b"BIN\x00" or bin_len == 0:
            return None, f"无效 BIN Chunk: type={bin_type}, len={bin_len}"
        return json.loads(json_bytes.decode("utf-8")), None


def check_asset(asset_id, target_height, max_size_mb):
    path = os.path.join(MODELS_DIR, f"{asset_id}.glb")
    if not os.path.exists(path):
        return False, f"缺失文件: {path}"

    size_mb = os.path.getsize(path) / (1024 * 1024)
    if size_mb > max_size_mb:
        return False, f"体积超标: {size_mb:.2f} MB > {max_size_mb:.2f} MB"

    gltf, err = parse_glb_json(path)
    if err:
        return False, err

    meshes = gltf.get("meshes", [])
    accessors = gltf.get("accessors", [])
    if not meshes or not accessors:
        return False, "模型不包含有效网格或顶点数据"

    min_y = float("inf")
    max_y = float("-inf")
    for acc in accessors:
        if acc.get("type") == "VEC3" and "min" in acc and "max" in acc:
            if len(acc["min"]) == 3 and len(acc["max"]) == 3:
                min_y = min(min_y, acc["min"][1])
                max_y = max(max_y, acc["max"][1])

    if min_y == float("inf"):
        return False, "缺少 POSITION 包围盒 min/max 数据"

    height = max_y - min_y
    if not (-0.05 <= min_y <= 0.05):
        return False, f"底面未贴地: minY={min_y:.3f} (要求 [-0.05, 0.05])"

    rel_err = abs(height - target_height) / max(target_height, 1e-4)
    if rel_err > 0.15:
        return False, f"高度偏差超标: height={height:.3f}m vs target={target_height:.2f}m ({rel_err*100:.1f}%)"

    return True, (
        f"PASS ({size_mb*1024:.1f} KB, 网格数={len(meshes)}, "
        f"Y=[{min_y:.2f}, {max_y:.2f}], 高={height:.2f}m / 目标={target_height:.2f}m)"
    )


def main():
    with open(SPECS_PATH, "r", encoding="utf-8") as f:
        specs = json.load(f)

    items = []
    for d in specs["ducks"]:
        items.append((d["id"], d["targetHeight"], 2.0))
    for a in specs["avatars"]:
        items.append((a["id"], a["targetHeight"], 2.0))
    for b in specs["buildings"]:
        items.append((b["id"], b["targetHeight"], 5.0))

    failed = 0
    print(f"=== 校验《鸭鸭小镇》20 个 3D 资产 ({MODELS_DIR}) ===")
    for asset_id, target_h, max_mb in items:
        ok, msg = check_asset(asset_id, target_h, max_mb)
        status = "OK" if ok else "FAIL"
        print(f"[{status:4s}] {asset_id:24s} -> {msg}")
        if not ok:
            failed += 1

    print(f"\n汇总：{len(items) - failed}/{len(items)} 通过")
    sys.exit(1 if failed else 0)


if __name__ == "__main__":
    main()
