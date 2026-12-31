/**
 * Optional offline light for the second floor of College Library, solved
 * like the first floor. See docs/college-visit.md for tools.
 */
import {source,generate} from './college-bake.mjs';
import {upperModel,glow} from '../src/college-upper.js';
import {ceiling} from '../src/college-upper-plan.js';
import {fileURLToPath} from 'node:url';
import {mkdirSync,mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

const array=rows=>'{'+rows.map(row=>'{'+row.join(',')+'}').join(',\n')+'}';
// In the order of the six cells that the surface shader picks from.
export const probes=[[-33.5,1.6,12.4],[-33.5,1.6,26.1],[-32.4,1.6,42.6],[-44.6,1.6,31.9],[-44.6,1.6,6.4],[-20.4,1.6,18.6]];
export const shots=[
  ['lobby',-19.95,19.3,277,0],['photoA',-25.1,17.9,321,-3],['photoC',-28.15,30.9,43,-3],['photoD',-25.5,6,122,-8],
  ['photoE',-23.6,5.9,47,-5],['photoF',-23.2,3.1,29,-6],['photoG',-30.6,31.7,261,-4],['photoH',-40.6,12.4,318,-4],
  ['alcove',-44.9,9.6,20,-4],['south',-33,43.3,190,-3],['bay',-41.6,34,250,-4],['gate',-23.4,19.2,95,-2]
];
export function upperSource(){
  let text=source();
  for(const [from,to] of [
    // All glass faces north or west. The wing beyond the elevators and the
    // closed blinds along the court keep out the morning sun.
    ['if(p.x> -32.f&&p.x<34.f&&p.z<55.f&&!(abs(p.x)<5.f&&p.z>27.f))return 0;','if(p.x> -19.f)return 0;'],
    ['if((d.x<0&&p.x> -32.f)||(d.x>0&&p.x<34.f&&p.z<55.f&&!(abs(p.x)<5.f&&p.z>27.f)))return 0;','if(d.x>0)return 0;'],
    // One storey up the bank across the street hides less of the evening
    // sun. The middle bay still shades the windows beside it.
    ['float hill=7.47f-','float hill=3.31f-'],
    ['V end=q+d*((-46.72f-q.x)/d.x);\n      if(end.z>=51.87f)return 0;',
      'V end=q+d*((-46.2f-q.x)/d.x);\n      if(end.z>=51.87f||(q.z<23.35f&&end.z>23.35f))return 0;'],
    // Lower ceiling, longer and narrower fixtures.
    ['if(l.p.y>3.16f){','if(l.p.y>2.74f){'],
    ['l.radius<.5f?.584f:.313f','.3f'],
    ['l.radius<.5f?1.524f:1.32f',glow+'f'],
    ['(f.kind==4||f.kind==5||f.kind==28)?1.214f','(f.kind==4||f.kind==42)?1.214f'],
    // The fixtures shine straight down. Read the last inches of a wall a
    // little lower, or a black line would follow the ceiling.
    ['+normal*.0041f;','+normal*.0041f;\n      if(fabsf(normal.y)<.3f)p.y=min(p.y,'+(ceiling-.22)+'f);'],
    // Blinds, letters and frosted glass receive light and block none.
    ['if(int(f.luminous())==k)','if((f.kind<45||f.kind>47)&&int(f.luminous())==k)'],
    [/const V probes\[\]=[\s\S]+?;/,'const V probes[]='+array(probes)+';'],
    [/const float views\[\]\[6\]=[\s\S]+?;/,'const float views[][6]='+
      array(shots.map(([,x,z,yaw,pitch])=>[x,1.65,z,yaw,pitch,68]))+';']
  ]){
    const next=text.replace(from,to);
    if(next===text)throw Error('Update the shared light transport hook for '+from);
    text=next
  }
  return text
}

if(resolve(process.argv[1]||'.')===fileURLToPath(import.meta.url)){
  const {env}=process,write=process.argv.includes('--write'),inspect=process.argv.includes('--inspect');
  if(write)mkdirSync('public/inside',{recursive:true});
  if(write||inspect)generate({write,inspect,room:upperModel(true),program:upperSource(),stem:'hcw-2f-',
    folder:env.HCW_OUT||mkdtempSync(join(tmpdir(),'white-hall-2f-')),samples:Number(env.SAMPLES||448)});
  else console.log('Use --write to rebuild the second floor light textures.')
}
