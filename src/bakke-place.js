// Where the Bakke stands, for the map, for links and for its door. The plan
// itself loads with the first visitor who walks in.
// Measured on the Rec Well floor maps and the architects' plans, see
// docs/bakke.md. Floors are 31 steps apart, 18 ft is the best fit.
export const origin={x:-1654.616,z:21.367},angle=.53*Math.PI/180,floor=1.99;
export const LEVELS=[0,5.486,10.972,16.458];
const cos=Math.cos(angle),sin=Math.sin(angle);
// u to the east, v to the south, yaw 0 looks north. level counts from 0.
export const pose=(u,v,yaw=0,pitch=0,level=0)=>({x:origin.x+u*cos-v*sin,z:origin.z+u*sin+v*cos,
  y:floor+LEVELS[level],yaw:(yaw+.53+360)%360,pitch});
export const door=pose(-.94,1.1,0,5);
// ?inside=bakke&start=bakke-rink and so on. Leaving leads to the front door.
export const arrivals=Object.entries({
  'bakke-gates':[-1.9,-16.5,358,4],'bakke-rink':[23.6,-6.5,78,2],'bakke-court-1':[-18,-4,282,3],
  'bakke-court-3':[60.2,-36.4,40,3],'bakke-pool':[29.8,-41.5,310,-3],'bakke-strength':[-16,-30,340,6],
  'bakke-gallery':[-15.2,-27.6,15,-4,1],'bakke-fitness':[-20.9,-41.6,300,2,2],'bakke-turf':[-37.5,-8.5,62,7,2],
  'bakke-halo':[-27.15,-15.6,0,6,2],'bakke-climbing':[-44.6,-38.2,263,10,2],'bakke-court-5':[20.6,-35.2,40,3,2],
  'bakke-track':[3.2,-60.5,215,-2,3],'bakke-orbit':[-27.15,-15.6,0,4,3],'bakke-lake':[9,-68.6,335,-3,3]
}).map(([id,at])=>({id,stop:'bakke',...pose(...at)}));
// https://recwell.wisc.edu/locations/bakke/
export const bakke={id:'bakke',name:'Bakke Recreation & Wellbeing Center',shortName:'The Bakke',icon:'Dumbbell',
  category:'academic',type:'Student services',radius:2.4,x:door.x,z:door.z,yaw:door.yaw,pitch:door.pitch,
  address:'1976 Observatory Drive',rooms:[],departments:[],
  aliases:['Bakke','Rec Well','RecWell','Gym','Fitness center','Ice rink','Ice skating','Skating','Hockey','Sub-Zero Ice Center',
    'Climbing','Climbing wall','Bouldering','Mt. Mendota','Swimming','Swimming pool','Cove Pool','Running track','Basketball','Volleyball',
    'Weights','Shake Smart','Smoothies','Halo Studio','Orbit','Natatorium','The Nat'],
  note:'The front door is open'};
