import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const srcAssets = path.join(root, 'web-client', 'public', 'assets');
const dstAssets = path.join(root, 'wechat-miniprogram', 'assets');
const wxRoot = path.join(root, 'wechat-miniprogram');

const KEEP_DIRS = ['ducks', 'avatars', 'buildings', 'props', 'items', 'tiles', 'audio'];

fs.rmSync(dstAssets, { recursive: true, force: true });
fs.mkdirSync(dstAssets, { recursive: true });

for (const sub of KEEP_DIRS) {
  const from = path.join(srcAssets, sub);
  const to = path.join(dstAssets, sub);
  if (fs.existsSync(from)) {
    fs.cpSync(from, to, { recursive: true });
  }
}

const dirManifestSrc = path.join(srcAssets, 'directions_manifest.json');
if (fs.existsSync(dirManifestSrc)) {
  fs.cpSync(dirManifestSrc, path.join(dstAssets, 'directions_manifest.json'));
}

function folderBytes(dir) {
  let total = 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fp = path.join(dir, entry.name);
    if (entry.isDirectory()) total += folderBytes(fp);
    else total += fs.statSync(fp).size;
  }
  return total;
}

const sheetsSrc = path.join(srcAssets, 'spritesheets_4dir');
if (fs.existsSync(sheetsSrc) && fs.readdirSync(sheetsSrc).length > 0) {
  const sheetsSize = folderBytes(sheetsSrc);
  const baseBytes = folderBytes(wxRoot);
  if (baseBytes + sheetsSize < 1980 * 1024) {
    fs.cpSync(sheetsSrc, path.join(dstAssets, 'spritesheets_4dir'), { recursive: true });
    console.log(`Included spritesheets_4dir in WeChat bundle (+${(sheetsSize / 1024).toFixed(1)} KB)`);
  } else {
    console.log(`Skipped spritesheets_4dir in WeChat bundle to stay within 2MB limit (would add ${(sheetsSize / 1024).toFixed(1)} KB); using single-frame fallback.`);
  }
}

const totalBytes = folderBytes(wxRoot);
const totalKB = (totalBytes / 1024).toFixed(1);
console.log(`Synced WeChat Mini Program assets (${KEEP_DIRS.join(', ')}), total package size = ${totalKB} KB (limit: 2048 KB)`);
if (totalBytes >= 2 * 1024 * 1024) {
  console.error('ERROR: WeChat Mini Program main package exceeds 2MB limit!');
  process.exit(1);
}
