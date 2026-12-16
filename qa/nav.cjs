// Read-only check of candidate level layouts with the game's original navigation functions.
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const root = path.resolve(process.argv[2] || ".", "web-client");
const ts = require(path.join(root,"node_modules/typescript/lib/typescript.js"));
function load(file,deps={}) {
 const src=fs.readFileSync(path.join(root,'src',file),'utf8');
 const js=ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText;
 const out={};
 vm.runInNewContext(js,{exports:out,require:key=>{if(!(key in deps))throw Error(key);return deps[key]}},{filename:file});
 return out;
}
const {regions}=load('game/maps/regions.ts');
const nav=load('game/pathfinding.ts',{'../constants/catalog':load('constants/catalog.ts')});
const checks=require('./routes.json');
function measure(nav,from,to) {
  const steps=nav.findSmoothPath(...from,...to);
  const path=[from];
  let length=0, block=null;
  let [x,y]=from;
  for(const end of steps) {
    const dx=end.x-x, dy=end.y-y;
    const distance=Math.hypot(dx,dy);
    length+=distance;
    const samples=Math.max(1,Math.ceil(distance/2));
    for(let j=0;j<=samples;j++) {
      const p=[x+dx*j/samples,y+dy*j/samples];
      if(!nav.isWalkableWorld(...p)) block=p;
    }
    x=end.x;
    y=end.y;
    path.push([x,y]);
  }
  const ok=!block && x===to[0] && y===to[1];
  return {ok,from,to,length,path,...(block?{block}:{})};
}

const failures=[];
let routes=0,probes=0;
function check(id,from,to) {
  routes++;
  const leg=measure(nav,from,to);
  if(!leg.ok)failures.push({id,from,to,block:leg.block});
}
for(const r of Object.values(regions)) {
 nav.rebuildWorldObstacles(r.obstacles,r.ground);
 const points=r.stops.map(v=>[v.x,v.y]).concat([r.back,r.next]);
 for(const p of points){check(r.id,r.spawn,p);check(r.id,p,r.spawn);}
 const tour=points.slice(0,4).concat([r.back]);
 for(let i=1;i<tour.length;i++){check(r.id,tour[i-1],tour[i]);check(r.id,tour[i],tour[i-1]);}
 const ref=checks.maps.find(m=>m.id===r.id);
 for(const [ok,positions] of [[true,ref.open||[]],[false,ref.closed]]){
   for(const xy of positions){probes++;if(nav.isWalkableWorld(...xy)!==ok)failures.push([r.id,xy])}
 }
}
console.log({routes,probes,failures});
if(failures.length||routes!==242||probes!==25)process.exitCode=1;
