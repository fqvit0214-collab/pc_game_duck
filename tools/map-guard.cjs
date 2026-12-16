// Materialize world constants from the client, without running the renderer.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const ts = require('../web-client/node_modules/typescript');
const root = path.resolve(__dirname, '../web-client/src');
const file = path.resolve(__dirname, '../evidence/map-anchors.json');
function load(name, deps = {}, selection) {
  let src = fs.readFileSync(path.join(root, name + '.ts'), 'utf8');
  if (selection) {
    const ast = ts.createSourceFile(name + '.ts', src, ts.ScriptTarget.Latest, true);
    const vars = ast.statements.filter(ts.isVariableStatement)
      .flatMap(node => [...node.declarationList.declarations])
      .filter(node => selection.includes(node.name.getText()));
    assert.equal(vars.length, selection.length);
    src = vars.map(v => 'export const ' + v.name.getText() + ' = ' + v.initializer.getText()).join(';');
  }
  const js = ts.transpileModule(src, {compilerOptions:{module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022}}).outputText;
  const exports = {};
  vm.runInNewContext(js, {exports, require(id) {
    assert(Object.hasOwn(deps, id), name + ': ' + id);
    return deps[id];
  }}, {filename:name});
  return exports;
}
const catalog = load('constants/catalog');
const nav = load('game/pathfinding', {'../constants/catalog':catalog});
const {NPC_DEFS} = load('game/three3d/actors/npcs3d', {}, ['NPC_DEFS']);
const {TOWN_WATER_ZONES} = load('game/three3d/coords3d', {}, ['TOWN_WATER_ZONES']);
const data = load('game/maps/regions');
const config = load('game/maps/mapConfigs', {'./regions':data});
const places = load('game/maps/places', {'./regions':data, '../../constants/catalog':catalog, './mapConfigs':config});
const maps = config.MAP_DEFS.map(m => {
  const region = data.regions[m.id];
  const town = m.id === 'town';
  const npcs = town ? NPC_DEFS : m.npcs;
  const obstacles = town ? nav.TOWN_OBSTACLES : m.obstacles;
  nav.rebuildWorldObstacles(obstacles, region?.ground);
  assert(nav.isWalkableWorld(m.spawn.x, m.spawn.y), 'spawn ' + m.id);
  for (const p of m.portals) assert(config.MAP_DEFS.some(map => map.id === p.to), p.to);
  return {id:m.id, name:m.name, unlockLevel:m.unlockLevel, spawn:m.spawn, portals:m.portals,
    teleports:places.placesForMap(m.id), obstacles, water:m.water, ground:region?.ground,
    buildings:town ? catalog.BUILDINGS_CONFIG : m.buildings, props:m.props,
    npcs:npcs.map(({id,name,x,y})=>({id,name,x,y})), stations:region?.stops || []};
});
assert.equal(new Set(maps.map(m=>m.id)).size, 10);
const state = {initialSpawn:catalog.DEFAULT_SPAWN, townWaterMetres:TOWN_WATER_ZONES,
  farmDeck:config.FARM_DECK, farmCanal:config.FARM_CANAL, maps};
const contents = JSON.stringify(state, null, 2);
if (process.argv.includes('--record')) fs.writeFileSync(file, contents, {flag:'wx'});
assert.deepEqual(JSON.parse(fs.readFileSync(file, 'utf8')), JSON.parse(contents), 'Protected map data changed');
const outing = fs.readFileSync(path.join(root, 'game/maps/outing.ts'), 'utf8');
const anchors = [...outing.matchAll(/const\s+(\w+)\s*=\s*groupAt\(this\.root,\s*(\d+),\s*(\d+)\)/g)]
  .map(([,name,x,y]) => [name,Number(x),Number(y)]);
assert.deepEqual(anchors, [['target',1200,866],['tea',1265,536],['basket',1308,882]],
  'Check portrait, rain picnic and letter anchors');
console.log('10 maps,', maps.flatMap(m=>m.portals).length, 'portals,', maps.flatMap(m=>m.stations).length, 'stations verified');
