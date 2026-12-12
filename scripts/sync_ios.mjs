import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, '..');
const src = path.join(root, 'web-client', 'dist');
const wwwDst = path.join(root, 'ios-app', 'www');
const iosPublicDst = path.join(root, 'ios-app', 'ios', 'App', 'App', 'public');

if (!fs.existsSync(src)) {
  console.error('web-client/dist not found, run npm run build:web first.');
  process.exit(1);
}

for (const dst of [wwwDst, iosPublicDst]) {
  fs.rmSync(dst, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.cpSync(src, dst, { recursive: true });
}
console.log(`Synced iOS bundle -> ${wwwDst} & ${iosPublicDst}`);
