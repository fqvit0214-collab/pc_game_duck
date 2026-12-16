const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const shell = path.join(root, 'electron-shell');
const manifest = path.join(root, 'evidence/build.json');

const hash = bytes => crypto.createHash('sha256').update(bytes).digest('hex');
const digest = entries => hash(JSON.stringify(entries));
function inventory(targets) {
  const entries = {};
  function visit(name) {
    const file = path.join(root, name);
    const stat = fs.statSync(file);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(file).sort()) visit(name + '/' + child);
    } else {
      assert(stat.isFile(), name);
      entries[name] = hash(fs.readFileSync(file));
    }
  }
  targets.forEach(visit);
  return entries;
}

function sources() {
  return inventory(['package.json', 'web-client/package.json', 'web-client/src', 'web-client/public',
    'web-client/index.html', 'web-client/vite.config.ts', 'web-client/tailwind.config.js',
    'web-client/postcss.config.js', 'web-client/tsconfig.json', 'game-server/package.json',
    'game-server/src', 'game-server/tsconfig.json', 'electron-shell/main.js',
    'electron-shell/preload.js', 'electron-shell/package.json', 'electron-shell/electron-builder.yml',
    'electron-shell/resources']);
}

function products() {
  return inventory(['electron-shell/renderer-dist', 'game-server/dist']);
}

function verify() {
  const proof = JSON.parse(fs.readFileSync(manifest, 'utf8'));
  assert.equal(digest(sources()), proof.sourceHash, 'Source changed. Rebuild before testing.');
  assert.equal(digest(products()), proof.productHash, 'Output differs from the verified build.');
  return proof;
}

if (require.main === module) {
  if (process.argv[2] === 'seal') {
    const sourceFiles = sources();
    const sourceHash = digest(sourceFiles);
    const version = require('../package.json').version;
    const id = version + '-dev.' + sourceHash.slice(0, 12);
    const index = path.join(shell, 'renderer-dist/index.html');
    const html = fs.readFileSync(index, 'utf8');
    assert(html.includes('</head>') && !html.includes('duck-build'), 'Run a clean web build first');
    fs.writeFileSync(index, html.replace('</head>', '  <meta name="duck-build" content="' + id + '">\n  </head>'));
    const files = products();
    const versions = {};
    for (const part of ['web-client','game-server','electron-shell']) {
      const pkg = require('../' + part + '/package.json');
      for (const lib of Object.keys({...pkg.dependencies, ...pkg.devDependencies}).sort()) {
        versions[part + '/' + lib] = require('../' + part + '/node_modules/' + lib + '/package.json').version;
      }
    }
    fs.mkdirSync(path.dirname(manifest), {recursive:true});
    fs.writeFileSync(manifest, JSON.stringify({id, version, node: process.version, versions,
      sourceHash, productHash:digest(files), sourceFiles, files}, null, 2));
  }
  console.log('Build verified:', verify().id);
}
module.exports = {shell, verify, hash};
