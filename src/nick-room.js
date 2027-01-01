// Walk through the Nicholas Recreation Center: courts, fitness floors, studios,
// pool and track. After a change here, in the plan or in the gear, bake the
// light again: node scripts/venue-bake.mjs src/nick-room.js public/inside/nick.bin
import {openVenue} from './venue-visit.js';
import {drawGear} from './venue-gear.js';
import {onPlan} from './venue-people.js';
import {plan as shell} from './nick-plan.js';
import {furnish as paint} from './nick-shell.js';
import {counters,gear,people,seats,solids} from './nick-gear.js';
import {dress} from './nick-signs.js';

export const plan={...shell,solids};
export const furnish=b=>{paint(b);dress(b);drawGear(b,gear)};
// Seats, people and staff in the axes of the campus.
export function company(walk){
  const chairs=seats.map(({u,v,y,foot,yaw,level,type})=>{
    const p=walk.pose(u,v,yaw,0,level,y);
    return {...p,foot:walk.levels[level].y+foot,tableY:p.y+.27,back:type!=='seat'}
  });
  return {movers:onPlan(walk,people),seats:chairs,
    staff:counters.map(({u,v,yaw,y,top,wear:[character,dye]})=>({look:{character,dye},...walk.pose(u,v,yaw,0,1,y),tableY:walk.floor+y+top,reach:.42})),attendants:counters.map(()=>7)}
}
export const createNick=options=>openVenue({plan,furnish},{...options,bake:'inside/nick.bin',extra:({walk})=>company(walk)});
