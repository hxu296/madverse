// node tests/road-rules.mjs [the OpenStreetMap download named in scripts/road-rules.mjs]
// With the download it also checks that the script writes exactly the shipped file.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Campus,closest} from '../src/geo.js';
import {oneWay} from '../src/oneway.js';
import {roadKey,roadKeys,roadRule} from '../src/road-rules.js';

const load=name=>gunzipSync(readFileSync('public/world/'+name+'.gz'));
const w=new Campus(JSON.parse(load('campus')),new Int16Array(load('height').buffer));

// Every rule belongs to exactly one road of the game.
const owners=new Map();
for(const road of w.roads){const k=roadKey(road[4]);owners.set(k,[...owners.get(k)||[],road])}
for(const k of roadKeys())assert.equal(owners.get(k)?.length,1,'rule without its own road: '+k);
const open=w.roads.filter(roadRule);
assert.equal(open.length,roadKeys().length);
assert.equal(open.length,810);

const at=(name,x,z)=>open.filter(r=>r[3]===name&&closest(r[4],x,z).dist<=r[1]/2+.1);
const onStreet=(x,z)=>open.some(r=>closest(r[4],x,z).dist<r[1]/2);
// Paths, stairs, rails and crossings stay closed, and so do the drives and parking lots.
assert.ok(open.every(([kind])=>kind>=1&&kind<=3));
assert.ok(w.roads.filter(([kind,,,name])=>kind===3&&!name).length>1000);
assert.equal(open.filter(([kind])=>kind===3).length,35);
// Cross streets are open, the mall itself is not.
for(const name of ['State Street','East Campus Mall']){
  let checked=0;
  for(const [,,,road,p] of w.roads)if(road===name)for(let i=2;i<p.length;i+=2){
    const x=(p[i]+p[i-2])/2,z=(p[i+1]+p[i-1])/2;
    if(z>940||Math.hypot(p[i]-p[i-2],p[i+1]-p[i-1])<30)continue;
    checked++;assert.ok(!onStreet(x,z),`${name} is open at ${x},${z}`)
  }
  assert.ok(checked>3,name+' was not checked')
}
assert.ok(!open.some(r=>r[3]==='State Street'));
const mall=open.filter(r=>r[3]==='East Campus Mall');
assert.ok(mall.length&&mall.every(r=>r[4].every((v,i)=>i%2===0||v>940)),'East Campus Mall is open beyond Regent Street');
assert.equal(at('Gifford Pinchot Drive',-2184.4,120).length,0,'the private end is open');
assert.equal(at('Gifford Pinchot Drive',-2100,267.2).length,1);

// Posted limits. Where sources disagree, the lower one.
const limit=(road,x,z)=>{
  const limits=roadRule(road),p=road[4];let run=0,best=Infinity,along=0;
  for(let i=2;i<p.length;i+=2){
    const u=p[i]-p[i-2],v=p[i+1]-p[i-1],l=Math.hypot(u,v),f=Math.max(0,Math.min(l,((x-p[i-2])*u+(z-p[i-1])*v)/l));
    const d=Math.hypot(x-p[i-2]-u*f/l,z-p[i-1]-v*f/l);
    if(d<best){best=d;along=run+f}
    run+=l
  }
  return limits.findLast(l=>l.from<=along).mph
};
for(const [name,x,z,want] of [
  ['North Park Street',-75,600,25],['University Avenue',-200,409,25],['Langdon Street',199,131,25],
  ['University Avenue',-3207,220,30],['Linden Drive',-700,209,20],['Observatory Drive',-1800,54,20],['Observatory Drive',-1000,63,20],
  ['Eagle Heights Drive',-2740,-1023,15],['Lathrop Drive',-200,328,10],
  ['South Spooner Street',-1370,1180,15],['South Spooner Street',-1368,1240,25],
  ['Campus Drive',-1174,323,30],['Campus Drive',-1030,394,25],['Little Street',-991,969,20],['Little Street',-1022,997,25],
  ['Colwood Drive',-1638,100,15],['Gerry Court',-264,810,15],['Herrick Drive',-1845,210,15],['Gifford Pinchot Drive',-2100,267,15],
  ['Kronshage Drive',-1054,-95,15],['Swarthmore Court',-3381,84,15],['Purdue Street',-3437,109,15],['Columbia Road',-3469,30,15],
  ['Grand Avenue',-2548,483,20],['Madison Street',-1038,1149,20],['Proudfit Street',392,1116,25],['West Washington Avenue',390,1108,25]]){
  const roads=open.filter(r=>r[3]===name).map(r=>[closest(r[4],x,z).dist,r]).sort((a,b)=>a[0]-b[0]);
  assert.ok(roads[0][0]<2,name+' is not here');
  const p=closest(roads[0][1][4],x,z);
  assert.equal(limit(roads[0][1],p.x??x,p.z??z),want,name)
}
// Eastbound on Campus Drive the sign stands at x -1286, partway along one mapped road.
const drive=open.find(r=>r[3]==='Campus Drive'&&roadRule(r).length>1),limits=roadRule(drive);
assert.equal(oneWay(drive),1);assert.ok(drive[4].at(-2)>drive[4][0]);
assert.deepEqual(limits.map(l=>l.mph),[35,30]);
let run=0,x;
for(let i=2;i<drive[4].length;i+=2){
  const l=Math.hypot(drive[4][i]-drive[4][i-2],drive[4][i+1]-drive[4][i-1]);
  if(run<=limits[1].from&&run+l>=limits[1].from)x=drive[4][i-2]+(drive[4][i]-drive[4][i-2])*(limits[1].from-run)/l;
  run+=l
}
assert.ok(Math.abs(x+1286)<1.5,'30 mph starts at '+x);

const credits=readFileSync('public/credits.txt','utf8');
assert.ok(credits.includes('src/road-rules.js'));
if(process.argv[2]){
  const fresh=execFileSync(process.execPath,['scripts/road-rules.mjs',process.argv[2]],{encoding:'utf8',stdio:['ignore','pipe','ignore']});
  assert.equal(fresh,readFileSync('src/road-rules.js','utf8'))
}
console.log({open:open.length,oneWay:open.filter(oneWay).length,compared:!!process.argv[2]});
