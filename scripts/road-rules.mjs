// Find the streets a motorcycle may use, and their speed limits, in OpenStreetMap.
//
// Save the answer of this Overpass query, for example from https://overpass-turbo.eu
//   [out:json][timeout:180];way[highway](43.0650,-89.4445,43.0936,-89.3870);out body geom;
// and run
//   node scripts/road-rules.mjs ../scratch/sources/streets.json > src/road-rules.js
//
// The shipped file comes from the map of 28 December 2026, 18:39 UTC. Any other elements in the
// download are ignored. The same download always gives the same file.
// © OpenStreetMap contributors, ODbL 1.0, https://www.openstreetmap.org/copyright
//
// Each street of the game is matched to one OpenStreetMap way by position. Its tags decide whether
// it is open and how fast it is. The corrections below are single facts with a link to each source.
// No data layer of the City of Madison is copied. Which way traffic runs is in src/oneway.js.
import {readFileSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
import {Campus,Grid} from '../src/geo.js';
import {oneWay} from '../src/oneway.js';

// Posted signs. An ordinance limit counts once its signs are up, see 12.57(2).
const signs='https://maps.cityofmadison.com/arcgis/rest/services/Public/OPEN_DATA_TE/MapServer/30';
const ordinance='https://library.municode.com/wi/madison/codes/code_of_ordinances?nodeId=COORMAWIVOIICH11--19_CH12VECO_SPRE_12.57MOSTSPLICEST';
const speedway='https://www.cityofmadison.com/news/2026-10-12/designing-safer-streets-2026-vision-zero-and-speed-management-projects';
const campus='https://transportation.wisc.edu/traffic-navigation/';
const regional='https://maps.cityofmadison.com/arcgis/rest/services/Public/OPEN_DATA_TRANS/MapServer/16';

// Street, mph and source. x and z limit a correction to part of a street, in meters of the game's
// map. toward is the direction of travel on a divided street. Where sources disagree, this is the
// lowest limit. A stretch of a few meters at a crossing keeps the limit of its street.
const corrections=[
  ['North Park Street',25,signs,{z:[412,1040]}],
  ['South Park Street',25,signs],
  ['Regent Street',25,signs,{x:[-2952,400]}],
  ['Speedway Road',25,speedway],
  ['North Frances Street',20,signs,{z:[554,860]}],
  ['University Avenue',30,signs,{x:[-3560,-2950]}],
  ['University Avenue',30,signs,{x:[-2950,-2779],toward:'W'}],
  ['Campus Drive',35,signs,{x:[-2760,-1286]}],
  ['Campus Drive',35,signs,{x:[-1286,-1159],toward:'W'}],
  ['Campus Drive',30,ordinance,{x:[-1286,-1059],toward:'E'}],
  ['Campus Drive',25,signs,{x:[-1159,-700],toward:'W'}],
  ['Campus Drive',25,regional,{x:[-1059,-963],toward:'E'}],
  ['Campus Drive',25,signs,{x:[-963,-700],toward:'E'}],
  ['South Spooner Street',15,ordinance,{z:[1100,1215]}],
  ['South Spooner Street',25,regional],
  ['Lake Mendota Drive',20,signs,{x:[-3700,-3441]}],
  ['Lake Mendota Drive',25,signs,{x:[-3441,-2700]}],
  ['Langdon Street',25,signs],
  ['Farley Avenue',25,signs],
  // The 20 mph signs stand on the side streets. These through streets kept 25.
  ['North Allen Street',25,regional],
  ['South Allen Street',25,regional],
  ['Commonwealth Avenue',25,regional],
  ['South Randall Avenue',25,regional],
  ['North Bedford Street',25,regional],
  ['South Bedford Street',25,regional],
  ['North Henry Street',25,regional,{x:[820,1100]}],
  // "Most UW campus streets have a 20 mph speed limit." OpenStreetMap still says 25 on parts of them.
  ['Linden Drive',20,campus],
  ['Walnut Street',20,campus,{z:[-2000,400]}],
  ['Babcock Drive',20,campus],
  ['Elm Drive',20,campus],
  ['Observatory Drive',20,campus,{x:[-2357,-40]}],
  ['Marsh Lane',20,campus,{x:[-2484,-2040]}],
  ['',20,campus,{x:[-2067,-2022],z:[22,67]}], // the circle at Walnut and Observatory
  ['North Charter Street',20,campus,{z:[95,406]}],
  ['University Bay Drive',20,campus,{x:[-3030,-2740],z:[-771,300]}],
  ['Eagle Heights Drive',15,regional],
  ['Lathrop Drive',10,regional],
  ['Haight Road',10,regional],
  ['North Orchard Street',15,regional,{z:[400,530]}],
  ['Colwood Drive',15,regional],
  ['Gerry Court',15,regional],
  ['Gifford Pinchot Drive',15,regional],
  ['Herrick Drive',15,regional],
  ['Kronshage Drive',15,regional],
  ['Swarthmore Court',15,regional,{z:[-9,122]}],
  ['Purdue Street',15,regional,{x:[-3472,-3382]}],
  ['Columbia Road',15,regional,{z:[-43,97]}],
  ['Grand Avenue',20,regional],
  ['Madison Street',20,regional],
  ['Little Street',20,regional,{toward:'W'}],
  ['West Washington Avenue',25,regional],
  ['Proudfit Street',25,regional,{x:[380,413]}],
];
// Public by its own tags, but reached only through a private stretch.
const closed=[['Gifford Pinchot Drive','https://www.openstreetmap.org/way/738294904',{x:[-2200,-2170],z:[0,266]}]];

const load=name=>gunzipSync(readFileSync(new URL('../public/world/'+name+'.gz',import.meta.url)));
const height=load('height');
const world=new Campus(JSON.parse(load('campus')),new Int16Array(height.buffer.slice(height.byteOffset,height.byteOffset+height.byteLength)));
// Paths and plazas cross the drives. If a street turns into one, its match below fails.
const onFoot=/^(footway|path|cycleway|pedestrian|steps|corridor|platform|elevator)/;
const ways=JSON.parse(readFileSync(process.argv[2]||'../scratch/sources/streets.json')).elements
  .filter(e=>e.type==='way'&&e.geometry&&e.tags?.highway&&!onFoot.test(e.tags.highway));
const index=new Grid(16);
for(const way of ways)for(let i=1;i<way.geometry.length;i++){
  const [a,b,c,d]=[way.geometry[i-1],way.geometry[i]].flatMap(p=>[(p.lon+89.4)*81440,(43.077-p.lat)*111100]);
  const length=Math.hypot(c-a,d-b);
  if(length)index.insert({way,a,b,length,u:(c-a)/length,v:(d-b)/length},Math.min(a,c)-2,Math.min(b,d)-2,Math.max(a,c)+2,Math.max(b,d)+2)
}

// A point every meter, at the middle of its step.
function*walk(p){
  let s=0;
  for(let i=2;i<p.length;i+=2){
    const dx=p[i]-p[i-2],dz=p[i+1]-p[i-1],length=Math.hypot(dx,dz),n=Math.ceil(length);
    for(let j=0;j<n;j++){
      const t=(j+.5)/n;
      yield {s:s+t*length,x:p[i-2]+t*dx,z:p[i-1]+t*dz,u:dx/length,v:dz/length}
    }
    s+=length
  }
}
function match([,,,name,p]){
  const votes=new Map();let total=0;
  for(const {x,z,u,v} of walk(p)){
    let best,least=1.5;
    for(const q of index.get(x,z)){
      const f=(x-q.a)*q.u+(z-q.b)*q.v,turn=u*q.u+v*q.v;
      if(Math.abs(turn)<.94)continue;
      const d=Math.abs((x-q.a)*q.v-(z-q.b)*q.u)+2*Math.max(0,-f,f-q.length)+((q.way.tags.name||'')===name?0:.4);
      if(d<least){least=d;best=q.way}
    }
    total++;
    if(best)votes.set(best,(votes.get(best)||0)+1)
  }
  const first=[...votes].sort((a,b)=>b[1]-a[1])[0];
  if(!first||first[1]<total*.9)throw new Error(`No single way matches ${name||'the road'} at ${p.slice(0,2)}`);
  return first[0].tags
}

const street=/^(primary|secondary|tertiary|unclassified|residential|living_street)(_link)?$/;
const barred=new Set(['private','no','customers','delivery','permit','destination','emergency','agricultural','forestry']);
const open=t=>!barred.has(t.motorcycle??t.motor_vehicle??t.vehicle??t.access)&&(street.test(t.highway)||t.highway==='service'&&t.service==='alley');
const within=({x,z},area={})=>(!area.x||x>=area.x[0]&&x<=area.x[1])&&(!area.z||z>=area.z[0]&&z<=area.z[1]);
// Without a sign or a tag: 15 in an alley, 25 on a main street and 20 on a side street.
function limit(name,tags,at,toward){
  for(const [street,mph,,area={}] of corrections)if(street===name&&within(at,area)&&(!area.toward||area.toward===toward))
    return mph;
  return tags.highway==='service'?15:parseInt(tags.maxspeed)||(/_link|primary|secondary|tertiary/.test(tags.highway)?25:20)
}

const at=(p,i)=>Math.round(p.at(i)*10)+Math.round(p.at(i+1)*10)*131072;
const key=p=>5*at(p,0)+at(p,2)+3*at(p,-2);
const taken=new Map();
for(const road of world.roads)taken.set(key(road[4]),(taken.get(key(road[4]))||0)+1);
const groups=new Map(),changes=[];let metres=0;
for(const road of world.roads){
  const [kind,,,name,p]=road;
  if(kind<1||kind>3)continue;
  const tags=match(road),points=[...walk(p)];
  if(!open(tags)||closed.some(([street,,area])=>street===name&&within(points[points.length>>1],area)))continue;
  if(taken.get(key(p))>1)throw new Error(`Ambiguous road at ${p.slice(0,2)}`);
  const toward=(p.at(-2)-p[0])*(oneWay(road)||1)>0?'E':'W';
  // A long road can pass a sign. Keep a change unless it is only the rounding of a junction.
  const runs=[];
  for(const spot of points){
    const mph=limit(name,tags,spot,toward),last=runs.at(-1);
    if(last?.mph===mph)last.n++;else runs.push({mph,n:1,from:Math.round(spot.s)})
  }
  const main=runs.reduce((a,b)=>b.n>a.n?b:a),long=runs.filter(r=>r===main||r.n>15);
  metres+=points.length;
  const {mph}=long[0];
  if(!groups.has(mph))groups.set(mph,[]);
  groups.get(mph).push(key(p));
  for(const r of long.slice(1))changes.push([key(p),r.from,r.mph])
}
const list=keys=>{
  const lines=[];keys.sort((a,b)=>a-b);
  for(let i=0;i<keys.length;i+=9)lines.push('  '+keys.slice(i,i+9).join(','));
  return lines.join(',\n')
};
console.error((metres/1000).toFixed(1)+' km open, '+[...groups.values()].flat().length+' roads');
console.log(`// Streets a motorcycle may use, with their speed limits in mph. Any road that is not listed is closed to it.
// © OpenStreetMap contributors, ODbL 1.0. Generated by scripts/road-rules.mjs, where each correction
// names its source. For play only, not for real navigation.
// Each group is a limit and its roads. Which way traffic runs is in oneway.js.
const groups=[
${[...groups].sort((a,b)=>a[0]-b[0]).map(([mph,keys])=>`[${mph},[\n${list(keys)}]]`).join(',\n')}];
// Limits that change along a road: road, meters from its first point, limit.
const changes=${JSON.stringify(changes)};
const rules=new Map(groups.flatMap(([mph,keys])=>keys.map(k=>[k,[{from:0,mph}]])));
for(const [k,from,mph] of changes)rules.get(k).push({from,mph});
// First, second and last point. The two ends alone are shared by some roads.
const at=(p,i)=>Math.round(p.at(i)*10)+Math.round(p.at(i+1)*10)*131072;
export const roadKey=p=>5*at(p,0)+at(p,2)+3*at(p,-2);
/** The limits of a road of \`world.roads\`, from its first point on, or null where it is closed. */
export const roadRule=road=>rules.get(roadKey(road[4]))??null;
export const roadKeys=()=>[...rules.keys()];`);
