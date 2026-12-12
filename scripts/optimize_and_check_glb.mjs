/**
 * 《鸭鸭小镇》路线 A：Tripo3D / CC0 .glb 资产批量压缩与完整性校验脚本
 * 用法：
 *   npm i -D @gltf-transform/cli
 *   node scripts/optimize_and_check_glb.mjs <modelsDir>
 * 示例：
 *   node scripts/optimize_and_check_glb.mjs ./public/assets/models
 */

import fs from "fs";
import path from "path";
import { execSync } from "child_process";

const MODELS_DIR = path.resolve(process.argv[2] || "./public/assets/models");

const REQUIRED_AVATARS = [
  "avatar_01_overalls.glb",
  "avatar_02_strawhat.glb",
  "avatar_03_sunny.glb",
  "avatar_04_strawberry.glb",
  "avatar_05_beret.glb",
  "avatar_06_sailor.glb",
];

const REQUIRED_DUCKS = [
  "duck_01_snow.glb",
  "duck_02_butter.glb",
  "duck_03_caramel.glb",
  "duck_04_sakura.glb",
  "duck_05_sailor.glb",
  "duck_06_matcha.glb",
  "duck_07_panda.glb",
  "duck_08_bee.glb",
  "duck_09_starry.glb",
  "duck_10_crown.glb",
];

function walkGlb(dir) {
  if (!fs.existsSync(dir)) return [];
  let res = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) res = res.concat(walkGlb(full));
    else if (entry.name.endsWith(".glb") && !entry.name.endsWith(".opt.glb")) res.push(full);
  }
  return res;
}

function checkMissing(subDir, list) {
  const missing = list.filter((f) => !fs.existsSync(path.join(MODELS_DIR, subDir, f)));
  console.log(`\n[${subDir}] 已就绪 ${list.length - missing.length}/${list.length}`);
  if (missing.length) console.log("  待放入:", missing.join(", "));
}

function main() {
  console.log(`扫描 3D 资产目录: ${MODELS_DIR}`);
  checkMissing("avatars", REQUIRED_AVATARS);
  checkMissing("ducks", REQUIRED_DUCKS);

  const files = walkGlb(MODELS_DIR);
  if (!files.length) {
    console.log("\n当前目录尚无 .glb 文件，请先将 Tripo3D 与 CC0 场景 .glb 放入对应子目录。");
    return;
  }

  let hasCli = true;
  try {
    execSync("npx --no-install gltf-transform --version", { stdio: "ignore" });
  } catch {
    hasCli = false;
    console.log("\n未检测到 @gltf-transform/cli，跳过压缩，仅输出体积体检报告。");
    console.log("如需自动把 Tripo 20MB 大模型压到 ~1MB，请先运行：npm i -D @gltf-transform/cli\n");
  }

  for (const file of files) {
    const beforeKB = fs.statSync(file).size / 1024;
    if (hasCli && beforeKB > 1200) {
      const tmp = file.replace(/\.glb$/, ".opt.glb");
      try {
        execSync(
          `npx --no-install gltf-transform optimize "${file}" "${tmp}" --compress meshopt --texture-compress webp --texture-size 1024`,
          { stdio: "ignore" }
        );
        fs.renameSync(tmp, file);
        const afterKB = fs.statSync(file).size / 1024;
        console.log(`[压缩成功] ${path.relative(MODELS_DIR, file)}: ${beforeKB.toFixed(0)}KB -> ${afterKB.toFixed(0)}KB`);
      } catch (e) {
        if (fs.existsSync(tmp)) fs.unlinkSync(tmp);
        console.warn(`[压缩跳过] ${path.relative(MODELS_DIR, file)} (${beforeKB.toFixed(0)}KB)`);
      }
    } else {
      console.log(`[体积正常] ${path.relative(MODELS_DIR, file)}: ${beforeKB.toFixed(0)}KB`);
    }
  }
}

main();
