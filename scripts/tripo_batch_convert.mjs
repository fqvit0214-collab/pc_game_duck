/**
 * Tripo3D 真 3D 绑骨动画全自动管线（Image-to-3D -> Auto-Rig -> Multi-Animation Retarget -> .glb）
 *
 * 用法：
 *   1) 先测试单个角色（推荐，约 1~2 分钟）：
 *      TRIPO_API_KEY="tsk_xxx" node scripts/tripo_batch_convert.mjs --only avatar_02_strawhat
 *   2) 批量生成全部 6 个人物 + 10 只鸭鸭：
 *      TRIPO_API_KEY="tsk_xxx" node scripts/tripo_batch_convert.mjs
 *   3) 跳过已生成的真 3D 模型（大于 200KB）：
 *      TRIPO_API_KEY="tsk_xxx" node scripts/tripo_batch_convert.mjs --skip-existing
 */

import fs from "fs";
import path from "path";

const API_KEY = process.env.TRIPO_API_KEY;
const API_BASE = "https://api.tripo3d.ai/v2/openapi";

const args = process.argv.slice(2);
const onlyIdx = args.indexOf("--only");
const ONLY_ID = onlyIdx >= 0 ? args[onlyIdx + 1] : null;
const SKIP_EXISTING = args.includes("--skip-existing");
const NO_RIG = args.includes("--no-rig");

const SRC_ROOT = path.resolve("web-client/public/assets");
const OUT_DIR = path.resolve("web-client/public/assets/models");

if (!API_KEY) {
  console.log("未检测到 TRIPO_API_KEY。");
  console.log("请先在 https://www.tripo3d.ai/ 获取 API Key，然后执行：");
  console.log('  TRIPO_API_KEY="tsk_你的key" node scripts/tripo_batch_convert.mjs --only avatar_02_strawhat');
  process.exit(1);
}

async function postTask(payload, label) {
  const res = await fetch(`${API_BASE}/task`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });
  const json = await res.json();
  const taskId = json?.data?.task_id;
  if (!res.ok || !taskId) {
    throw new Error(`[${label}] 创建任务失败: ${JSON.stringify(json)}`);
  }
  console.log(`[Tripo] ${label} -> task_id=${taskId}`);

  while (true) {
    await new Promise((r) => setTimeout(r, 5000));
    const pollRes = await fetch(`${API_BASE}/task/${taskId}`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    const poll = await pollRes.json();
    const status = poll?.data?.status;
    if (status === "success") {
      return {
        taskId,
        output: poll.data.output || {},
      };
    }
    if (status === "failed" || status === "cancelled") {
      throw new Error(`[${label}] 任务失败: ${JSON.stringify(poll)}`);
    }
  }
}

async function uploadImage(filePath) {
  const form = new FormData();
  const buf = fs.readFileSync(filePath);
  form.append("file", new Blob([buf], { type: "image/png" }), path.basename(filePath));
  const res = await fetch(`${API_BASE}/upload`, {
    method: "POST",
    headers: { Authorization: `Bearer ${API_KEY}` },
    body: form,
  });
  const json = await res.json();
  if (!res.ok || !json?.data?.image_token) {
    throw new Error(`上传图片失败(${filePath}): ${JSON.stringify(json)}`);
  }
  return json.data.image_token;
}

async function processAsset(filePath, id, isAvatar) {
  const outGlb = path.join(OUT_DIR, `${id}.glb`);
  if (SKIP_EXISTING && fs.existsSync(outGlb) && fs.statSync(outGlb).size > 200 * 1024) {
    console.log(`[跳过已存在真 3D 模型] ${outGlb}`);
    return;
  }

  console.log(`\n=== 开始生成真 3D 绑骨模型: ${id} ===`);
  const token = await uploadImage(filePath);

  // Step 1: Image-to-3D (带 PBR 贴图)
  const gen = await postTask(
    {
      type: "image_to_model",
      file: { type: "png", file_token: token },
      model_version: "v2.5-20250123",
      texture: true,
      pbr: true,
    },
    `${id}:image_to_model`
  );

  let finalUrl = gen.output.pbr_model || gen.output.model;

  if (!NO_RIG) {
    try {
      // Step 2: Auto-Rig (自动骨骼绑定)
      const rig = await postTask(
        {
          type: "animate_rig",
          original_model_task_id: gen.taskId,
          out_format: "glb",
          rig_type: isAvatar ? "biped" : "avian",
          spec: "tripo",
        },
        `${id}:animate_rig`
      );
      if (rig.output.model) finalUrl = rig.output.model;

      // Step 3: Multi-Animation Retarget (把待机/走路/跳跃打包进同一个 .glb，且原地播放防漂移)
      const anim = await postTask(
        {
          type: "animate_retarget",
          original_model_task_id: rig.taskId,
          animations: isAvatar
            ? ["preset:idle", "preset:walk", "preset:jump"]
            : ["preset:idle", "preset:walk"],
          animate_in_place: true,
          out_format: "glb",
        },
        `${id}:animate_retarget`
      );
      if (anim.output.model) finalUrl = anim.output.model;
    } catch (rigErr) {
      console.warn(`[警告] ${id} 自动绑骨/动作重定向失败，回退保存带贴图静态 3D 模型:`, rigErr.message);
    }
  }

  if (!finalUrl) {
    throw new Error(`${id} 未返回有效的 .glb 下载地址`);
  }

  const glbBuf = Buffer.from(await (await fetch(finalUrl)).arrayBuffer());
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(outGlb, glbBuf);
  console.log(`[完成] 已写入 ${outGlb} (${(glbBuf.length / 1024).toFixed(0)} KB)`);
}

async function main() {
  const jobs = [];
  for (const sub of ["avatars", "ducks"]) {
    const dir = path.join(SRC_ROOT, sub);
    if (!fs.existsSync(dir)) continue;
    const files = fs.readdirSync(dir).filter((f) => /\.png$/i.test(f)).sort();
    for (const file of files) {
      const id = file.replace(/\.png$/i, "");
      if (ONLY_ID && id !== ONLY_ID) continue;
      jobs.push({ filePath: path.join(dir, file), id, isAvatar: sub === "avatars" });
    }
  }

  if (jobs.length === 0) {
    console.log(`未找到匹配素材 (ONLY_ID=${ONLY_ID || "全部"})。`);
    process.exit(0);
  }

  console.log(`准备处理 ${jobs.length} 个角色/鸭鸭素材 -> 输出到 ${OUT_DIR}`);
  for (const job of jobs) {
    await processAsset(job.filePath, job.id, job.isAvatar);
  }
  console.log("\n全部完成！回到游戏窗口按 Cmd+R 刷新，即可自动切换为真 3D 绑骨动画角色。");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
