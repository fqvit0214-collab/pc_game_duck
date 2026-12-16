const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
function run(cwd, program, ...args) {
  execFileSync(process.execPath, [program, ...args], {cwd:path.join(root,cwd), stdio:'inherit'});
}
run('.', 'tools/map-guard.cjs');
run('.', 'qa/nav.cjs', '.');
run('web-client','node_modules/typescript/bin/tsc','--noEmit');
run('game-server','node_modules/typescript/bin/tsc','--noEmit');
run('game-server','node_modules/typescript/bin/tsc','-p','tsconfig.json');
// Vite writes to this copy's production entry directly. Keep unrelated directories intact.
run('web-client','node_modules/vite/bin/vite.js','build','--configLoader','runner',
    '--outDir','../electron-shell/renderer-dist');
run('.', 'tools/build-id.cjs', 'seal');
