#!/usr/bin/env python3
"""
鸭鸭小镇 · 四向角色与10款柯尔鸭自动切图、边缘泛洪去背、镜像与拼表脚本
用法：
  1. 将 4 张四向母图放入 raw_4dir/ 目录：
     - raw_4dir/avatars_1_3_3dir.jpg
     - raw_4dir/avatars_4_6_3dir.jpg
     - raw_4dir/ducks_1_5_3dir.jpg
     - raw_4dir/ducks_6_10_3dir.jpg
  2. 运行：python3 slice_4dir_sprites.py --out web-client/public/assets
"""
import argparse
import json
from collections import deque
from pathlib import Path

import numpy as np
from PIL import Image


def remove_white_bg_floodfill(pil_img: Image.Image, thresh: int = 238, soft_band: int = 16) -> Image.Image:
    rgba = pil_img.convert("RGBA")
    arr = np.array(rgba, dtype=np.uint8)
    h, w, _ = arr.shape
    r, g, b = arr[:, :, 0].astype(np.int16), arr[:, :, 1].astype(np.int16), arr[:, :, 2].astype(np.int16)
    is_bg_cand = (r >= thresh) & (g >= thresh) & (b >= thresh)

    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if is_bg_cand[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg_cand[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg_cand[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg_cand[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and not visited[ny, nx] and is_bg_cand[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))

    arr[visited, 3] = 0
    fringe = np.zeros((h, w), dtype=bool)
    fringe[1:, :] |= visited[:-1, :]
    fringe[:-1, :] |= visited[1:, :]
    fringe[:, 1:] |= visited[:, :-1]
    fringe[:, :-1] |= visited[:, 1:]
    fringe &= ~visited
    lum = (r + g + b) / 3.0
    soft_mask = fringe & (lum >= (thresh - soft_band))
    arr[soft_mask, 3] = np.clip(((thresh - lum[soft_mask]) / max(1, soft_band)) * 255, 0, 255).astype(np.uint8)

    out = Image.fromarray(arr, mode="RGBA")
    bbox = out.getbbox()
    if bbox:
        pad = 4
        out = out.crop((max(0, bbox[0] - pad), max(0, bbox[1] - pad), min(w, bbox[2] + pad), min(h, bbox[3] + pad)))
    return out


def fit_frame(im: Image.Image, size: int = 192, bottom_margin: int = 10) -> Image.Image:
    canvas = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    copy = im.copy()
    max_s = size - bottom_margin * 2
    copy.thumbnail((max_s, max_s), Image.Resampling.LANCZOS)
    px = (size - copy.width) // 2
    py = size - bottom_margin - copy.height
    canvas.paste(copy, (px, py), copy)
    return canvas


def resolve_raw_image(raw_dir: Path, fname: str) -> Path:
    direct = raw_dir / fname
    if direct.exists():
        return direct
    stem = Path(fname).stem
    for ext in (".png", ".jpeg", ".webp", ".JPG", ".PNG"):
        cand = raw_dir / f"{stem}{ext}"
        if cand.exists():
            return cand
    return direct


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--raw", default="raw_4dir", help="4张四向母图所在目录")
    parser.add_argument("--out", default="output_4dir", help="输出目录（如 web-client/public/assets）")
    parser.add_argument("--frame-size", type=int, default=192)
    args = parser.parse_args()

    raw_dir = Path(args.raw)
    out_dir = Path(args.out)
    for sub in ("avatars_4dir", "ducks_4dir", "spritesheets_4dir"):
        (out_dir / sub).mkdir(parents=True, exist_ok=True)

    manifest = {
        "version": "1.0.0",
        "frame_size": args.frame_size,
        "frame_order": {"down": 0, "up": 1, "left": 2, "right": 3},
        "avatars": [],
        "ducks": [],
    }

    def export_entity(category, key, label, img_down, img_up, img_right):
        subdir = "avatars_4dir" if category == "avatars" else "ducks_4dir"
        f_down = fit_frame(img_down, args.frame_size)
        f_up = fit_frame(img_up, args.frame_size)
        f_right = fit_frame(img_right, args.frame_size)
        f_left = f_right.transpose(Image.Transpose.FLIP_LEFT_RIGHT)

        files = {}
        for dname, fim in (("down", f_down), ("up", f_up), ("left", f_left), ("right", f_right)):
            fname = f"{key}_{dname}.png"
            fim.save(out_dir / subdir / fname, "PNG", optimize=True)
            files[dname] = f"{subdir}/{fname}"

        sheet = Image.new("RGBA", (args.frame_size * 4, args.frame_size), (0, 0, 0, 0))
        for i, fim in enumerate((f_down, f_up, f_left, f_right)):
            sheet.paste(fim, (i * args.frame_size, 0), fim)
        sheet_rel = f"spritesheets_4dir/{key}_4dir.png"
        sheet.save(out_dir / sheet_rel, "PNG", optimize=True)
        manifest[category].append({"key": key, "label": label, "spritesheet": sheet_rel, "frames": files})

    avatar_cfg = [
        ("avatars_1_3_3dir.jpg", [("avatar_01_overalls", "背带裤元气少年"), ("avatar_02_strawhat", "草帽双马尾少女"), ("avatar_03_sunny", "向日葵夹克少年")]),
        ("avatars_4_6_3dir.jpg", [("avatar_04_strawberry", "草莓裙鸭鸭发箍少女"), ("avatar_05_beret", "红贝雷帽毛衣少年"), ("avatar_06_sailor", "晴空水手服少年")]),
    ]
    for fname, items in avatar_cfg:
        p = resolve_raw_image(raw_dir, fname)
        if not p.exists():
            print(f"[SKIP] 未找到 {p}")
            continue
        im = Image.open(p).convert("RGBA")
        W, H = im.size
        cw, ch = W / 3, H / 3
        for r_idx, (key, label) in enumerate(items):
            c_down = remove_white_bg_floodfill(im.crop((0, int(r_idx * ch), int(cw), int((r_idx + 1) * ch))))
            c_up = remove_white_bg_floodfill(im.crop((int(cw), int(r_idx * ch), int(2 * cw), int((r_idx + 1) * ch))))
            c_right = remove_white_bg_floodfill(im.crop((int(2 * cw), int(r_idx * ch), W, int((r_idx + 1) * ch))))
            export_entity("avatars", key, label, c_down, c_up, c_right)

    duck_cfg = [
        ("ducks_1_5_3dir.jpg", [("duck_01_snow", "经典纯白"), ("duck_02_butter", "奶油黄"), ("duck_03_caramel", "焦糖奶茶"), ("duck_04_sakura", "樱花粉"), ("duck_05_sailor", "晴空水手")]),
        ("ducks_6_10_3dir.jpg", [("duck_06_matcha", "抹茶薄荷"), ("duck_07_panda", "熊猫黑白"), ("duck_08_bee", "蜜蜂条纹"), ("duck_09_starry", "星空紫"), ("duck_10_crown", "金冠鸭")]),
    ]
    for fname, items in duck_cfg:
        p = resolve_raw_image(raw_dir, fname)
        if not p.exists():
            print(f"[SKIP] 未找到 {p}")
            continue
        im = Image.open(p).convert("RGBA")
        W, H = im.size
        cw, ch = W / 5, H / 3
        for c_idx, (key, label) in enumerate(items):
            c_down = remove_white_bg_floodfill(im.crop((int(c_idx * cw), 0, int((c_idx + 1) * cw), int(ch))))
            c_up = remove_white_bg_floodfill(im.crop((int(c_idx * cw), int(ch), int((c_idx + 1) * cw), int(2 * ch))))
            c_right = remove_white_bg_floodfill(im.crop((int(c_idx * cw), int(2 * ch), int((c_idx + 1) * cw), H)))
            export_entity("ducks", key, label, c_down, c_up, c_right)

    (out_dir / "directions_manifest.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"DONE: avatars={len(manifest['avatars'])}, ducks={len(manifest['ducks'])} -> {out_dir}")


if __name__ == "__main__":
    main()
