import Phaser from 'phaser';

interface ManifestAsset {
  key: string;
  path: string;
  category: string;
  label?: string;
}

interface AssetManifest {
  project: string;
  version: string;
  assets: ManifestAsset[];
}

interface DirectionSpriteEntry {
  key: string;
  label?: string;
  spritesheet: string;
  frames?: Record<string, string>;
}

interface DirectionsManifest {
  version?: string;
  frame_size?: number;
  avatars?: DirectionSpriteEntry[];
  ducks?: DirectionSpriteEntry[];
}

export class BootScene extends Phaser.Scene {
  private progressBar?: Phaser.GameObjects.Graphics;
  private progressText?: Phaser.GameObjects.Text;

  constructor() {
    super({ key: 'BootScene' });
  }

  preload(): void {
    const { width, height } = this.scale;

    this.cameras.main.setBackgroundColor('#a8dc88');

    const panel = this.add.graphics();
    panel.fillStyle(0xfffbf0, 0.94);
    panel.lineStyle(3, 0xd9b57d, 1);
    panel.fillRoundedRect(width / 2 - 190, height / 2 - 58, 380, 116, 24);
    panel.strokeRoundedRect(width / 2 - 190, height / 2 - 58, 380, 116, 24);

    this.add
      .text(width / 2, height / 2 - 26, '🦆 正在进入鸭鸭小镇...', {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: '#5c3a21',
      })
      .setOrigin(0.5);

    const barBg = this.add.graphics();
    barBg.fillStyle(0xf3e4c3, 1);
    barBg.fillRoundedRect(width / 2 - 140, height / 2 + 4, 280, 18, 9);

    this.progressBar = this.add.graphics();
    this.progressText = this.add
      .text(width / 2, height / 2 + 36, '加载小镇素材 0%', {
        fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
        fontSize: '12px',
        color: '#8b5e34',
      })
      .setOrigin(0.5);

    this.load.on('progress', (value: number) => {
      const pct = Math.round(value * 100);
      this.progressBar?.clear();
      this.progressBar?.fillStyle(0xfbbf24, 1);
      this.progressBar?.fillRoundedRect(
        width / 2 - 138,
        height / 2 + 6,
        Math.max(12, 276 * value),
        14,
        7
      );
      this.progressText?.setText(`加载小镇素材 ${pct}%`);
    });

    this.load.json('assets_manifest', 'assets/assets_manifest.json');
    this.load.json('directions_manifest', 'assets/directions_manifest.json');
    this.load.once(
      'filecomplete-json-assets_manifest',
      (_key: string, _type: string, data: AssetManifest) => {
        if (!data || !Array.isArray(data.assets)) return;
        for (const item of data.assets) {
          if (item.category === 'ui_designs') continue;
          const url = `assets/${item.path}`;
          if (item.category === 'audio') {
            this.load.audio(item.key, url);
          } else {
            this.load.image(item.key, url);
          }
        }
      }
    );
    this.load.once(
      'filecomplete-json-directions_manifest',
      (_key: string, _type: string, data: DirectionsManifest) => {
        if (!data) return;
        const frameSize = Number(data.frame_size) > 0 ? Number(data.frame_size) : 192;
        const entries = [
          ...(Array.isArray(data.avatars) ? data.avatars : []),
          ...(Array.isArray(data.ducks) ? data.ducks : []),
        ];
        for (const item of entries) {
          if (!item?.key || !item?.spritesheet) continue;
          this.load.spritesheet(`${item.key}_4dir`, `assets/${item.spritesheet}`, {
            frameWidth: frameSize,
            frameHeight: frameSize,
          });
        }
      }
    );
  }

  create(): void {
    this.scene.start('TownScene');
  }
}
