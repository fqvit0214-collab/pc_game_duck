import * as THREE from 'three';
import { disposeObjectTree } from '../sceneWorld3d';
import { world2DTo3D } from '../coords3d';
import { modelCache3D } from '../modelLoader3d';
import { groundHeightAt3D } from '../world/ground3d';
import { createNameplateSprite, createSpeechBubbleSprite, ParticleSystem3D } from './particles3d';
import type { AvatarRig3D } from '../modelLoader3d';

export interface NpcTopic {
  label: string;
  reply: string;
  emote?: 'wave' | 'hearts';
  dynamic?: 'weather';
}

export interface NpcDef {
  id: string;
  name: string;
  title: string;
  avatarId: string;
  x: number;
  y: number;
  greeting: string;
  topics: NpcTopic[];
}

export const NPC_DEFS: NpcDef[] = [
  {
    id: 'npc_shopkeeper',
    name: '贝雷帽店长',
    title: '商业街杂货铺',
    avatarId: 'avatar_05_beret',
    x: 1230,
    y: 470,
    greeting: '欢迎光临！今天想聊点什么？',
    topics: [
      { label: '店里有什么好货？', reply: '刚到的蜂蜜饼干和鸭鸭雨衣，下雨天最畅销啦！', emote: 'hearts' },
      { label: '生意怎么样？', reply: '托小镇居民的福，还不错！你常来我就给你留新品。', emote: 'wave' },
      { label: '打个招呼', reply: '你好呀！祝你今天捡到亮闪闪的金币！', emote: 'wave' },
    ],
  },
  {
    id: 'npc_granny',
    name: '草莓奶奶',
    title: '广场讲故事的人',
    avatarId: 'avatar_04_strawberry',
    x: 1140,
    y: 900,
    greeting: '呵呵呵，小家伙，来听奶奶讲小镇的故事吗？',
    topics: [
      { label: '小镇的来历', reply: '很久以前，一群鸭子顺着喷泉的水声找到了这里，于是有了鸭鸭小镇。', emote: 'hearts' },
      { label: '喷泉的传说', reply: '传说对着喷泉许愿，领队鸭会替你记住愿望哦。', emote: 'wave' },
      { label: '给您捶捶背', reply: '哎哟真舒服！谢谢你，好孩子，奶奶送你一个微笑。', emote: 'hearts' },
    ],
  },
  {
    id: 'npc_sailor',
    name: '小水手',
    title: '鸭池守望者',
    avatarId: 'avatar_06_sailor',
    x: 575,
    y: 1000,
    greeting: '哟！来看鸭子游泳吗？我对这片水可熟了。',
    topics: [
      { label: '今天天气如何？', reply: '', dynamic: 'weather' },
      { label: '鸭子会游泳吗？', reply: '当然！领队鸭一下水就扑腾，跟着一串的小鸭也会在岸边练泳姿。', emote: 'wave' },
      { label: '一起看水花', reply: '看！喷泉溅起来的时候，像不像撒了一把珍珠？', emote: 'hearts' },
    ],
  },
  {
    id: 'npc_postman',
    name: 'Sunny 邮差',
    title: '阳光信使',
    avatarId: 'avatar_03_sunny',
    x: 1260,
    y: 960,
    greeting: '有你的一封信！……开玩笑的，先聊两句？',
    topics: [
      { label: '看看脚印', reply: '这封信怎么有一排小脚印？跟着走，看看是谁先到水里啦。', emote: 'wave' },
      { label: '有我的信吗？', reply: '今天没有，不过明天说不定有远方鸭鸭寄来的明信片！', emote: 'wave' },
      { label: '送信累不累？', reply: '跑遍小镇是值得的！每次看到收件人的笑脸就不累啦。', emote: 'hearts' },
      { label: '击个掌', reply: '啪！好响亮的击掌，今天也要元气满满！', emote: 'wave' },
    ],
  },
];

export const WEATHER_NPC_LINE: Record<string, string> = {
  clear: '晴空万里！最适合带鸭子出门散步啦。',
  rain: '下着小雨呢，记得给鸭鸭带上小雨衣，水洼里可好玩了。',
  snow: '下雪啦！鸭子踩在雪上会留下小枫叶一样的脚印。',
  storm: '雷暴天！快躲到屋檐下，等闪电过去了再出门。',
};

interface NpcRuntime {
  def: NpcDef;
  nameplate: THREE.Sprite;
  rig: AvatarRig3D;
  hitbox: THREE.Mesh;
  bubble: THREE.Sprite | null;
  bubbleUntil: number;
  waveUntil: number;
  phase: number;
}

const registry = new Map<string, NpcRuntime>();

export function waveNpc(id: string): void {
  const npc = registry.get(id);
  if (npc) npc.waveUntil = performance.now() / 1000 + 1.6;
}

export function showNpcBubble(id: string, text: string): void {
  const npc = registry.get(id);
  if (!npc) return;
  if (npc.bubble) {
    npc.rig.root.remove(npc.bubble);
    npc.bubble.material.dispose();
    npc.bubble = null;
  }
  const sprite = createSpeechBubbleSprite(text);
  sprite.position.set(0, 2.15, 0);
  npc.rig.root.add(sprite);
  npc.bubble = sprite;
  npc.bubbleUntil = performance.now() / 1000 + 4;
}

export interface Npcs3DResult {
  hitboxes: THREE.Mesh[];
  update: (elapsedSec: number, dt: number, playerX: number, playerZ: number, posing?: boolean) => void;
  dispose: () => void;
}

export function buildNpcs3D(scene: THREE.Scene, particles: ParticleSystem3D, defs: NpcDef[] = NPC_DEFS): Npcs3DResult {
  const group = new THREE.Group();
  group.name = 'DuckTownNpcs';
  scene.add(group);
  const hitboxes: THREE.Mesh[] = [];
  const runtimes: NpcRuntime[] = [];

  for (const def of defs) {
    const rig = modelCache3D.createAvatarRigSync(def.avatarId);
    const p3 = world2DTo3D(def.x, def.y);
    rig.root.position.set(p3.x, groundHeightAt3D(p3.x, p3.z), p3.z);
    rig.root.rotation.y = Math.PI * 0.15;
    const nameplate = createNameplateSprite(def.name + '·' + def.title, false);
    nameplate.position.set(0, 1.95, 0);
    rig.root.add(nameplate);
    const hitbox = new THREE.Mesh(
      new THREE.CylinderGeometry(0.55, 0.55, 1.6, 8),
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
    );
    hitbox.position.y = 0.8;
    hitbox.userData = { npcId: def.id, npcX2D: def.x, npcY2D: def.y };
    rig.root.add(hitbox);
    group.add(rig.root);
    hitboxes.push(hitbox);
    const runtime: NpcRuntime = { def, rig, nameplate, hitbox, bubble: null, bubbleUntil: 0, waveUntil: 0, phase: Math.random() * 6 };
    runtimes.push(runtime);
    registry.set(def.id, runtime);
  }

  let disposed = false;
  const update = (elapsedSec: number, dt: number, playerX: number, playerZ: number, posing = false): void => {
    if (disposed) return;
    const now = performance.now() / 1000;
    for (const npc of runtimes) {
      const rig = npc.rig;
      npc.nameplate.visible = !posing;
      if (npc.bubble) npc.bubble.visible = !posing;
      const dx = playerX - rig.root.position.x;
      const dz = playerZ - rig.root.position.z;
      const dist = Math.hypot(dx, dz);
      const breathing = Math.sin(elapsedSec * 2.2 + npc.phase) * 0.013;
      rig.bodyGroup.scale.y = 1 + breathing * .42;
      const lookYaw = dist < 7 ? Math.atan2(dx, dz) : Math.sin(elapsedSec * 0.3 + npc.phase) * 0.35 + Math.PI * 0.15;
      rig.headPivot.rotation.y += (lookYaw - rig.headPivot.rotation.y) * Math.min(1, dt * 4);
      rig.headPivot.rotation.x = Math.sin(elapsedSec * 1.4 + npc.phase) * 0.025;
      if (now < npc.waveUntil) {
        rig.rightArmPivot.rotation.z = -2.3 + Math.sin(elapsedSec * 14) * 0.35;
        rig.rightArmPivot.rotation.x = 0;
      } else {
        rig.rightArmPivot.rotation.z += (0.06 - rig.rightArmPivot.rotation.z) * Math.min(1, dt * 6);
        rig.leftArmPivot.rotation.z += (-0.06 - rig.leftArmPivot.rotation.z) * Math.min(1, dt * 6);
        rig.rightArmPivot.rotation.x *= 1 - Math.min(1, dt * 6);
        rig.leftArmPivot.rotation.x = Math.sin(elapsedSec * 1.1 + npc.phase) * 0.04;
      }
      const blinkPhase = (elapsedSec + npc.phase) % 4.4;
      const closed = blinkPhase > 3.86 && blinkPhase < 4.02 ? 0.14 : 1;
      for (const target of rig.blinkTargets ?? []) {
        const data = target.userData as { blinkBaseScaleY?: number };
        if (data.blinkBaseScaleY === undefined) data.blinkBaseScaleY = target.scale.y;
        target.scale.y = data.blinkBaseScaleY * closed;
      }
      rig.root.traverse((object) => {
        if (object.userData.blinkHide) object.visible = closed === 1;
      });
      if (npc.bubble && now > npc.bubbleUntil) {
        rig.root.remove(npc.bubble);
        npc.bubble.material.map?.dispose();
        npc.bubble.material.dispose();
        npc.bubble = null;
      }
      if (now < npc.waveUntil && Math.random() < dt * 2) {
        particles.burst(rig.root.position.x, 1.3, rig.root.position.z, 'hearts', 2);
      }
    }
  };

  const dispose = (): void => {
    if (disposed) return;
    disposed = true;
    for (const npc of runtimes) registry.delete(npc.def.id);
    scene.remove(group);
    disposeObjectTree(group);
  };

  return { hitboxes, update, dispose };
}
