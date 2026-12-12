import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const src = path.join(root, 'web-client', 'dist');
const dst = path.join(root, 'electron-shell', 'renderer-dist');

if (!fs.existsSync(src)) {
  console.error('web-client/dist not found, run npm run build:web first.');
  process.exit(1);
}
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true });
console.log(`Synced renderer bundle: ${src} -> ${dst}`);
