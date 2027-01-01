// Where the Nicholas Recreation Center stands, and the ways into it. Small,
// because the start page needs it. u runs about east from the gym block, v
// about south from the glass on West Dayton Street, y up from Level 1.
// https://recwell.wisc.edu/locations/nick/
export const origin={x:81.45,z:685.7},angle=.018623,floor=6.46;
// Floor heights are printed on the city drawings of 2017 in feet and inches:
// https://madison.legistar.com/LegislationDetail.aspx?ID=2804768&GUID=487423D5-482A-45B1-B4E0-9648E909150E
export const heights=[-4.775,0,5.486,10.973,16.459],street=-.711;
const C=Math.cos(angle),S=Math.sin(angle);
const pose=(u,v,yaw,level,pitch=-2,y=0)=>({x:origin.x+u*C-v*S,z:origin.z+u*S+v*C,y:floor+heights[level]+y,yaw:(yaw+angle*180/Math.PI+360)%360,pitch});
export const inside=(x,z)=>[(x-origin.x)*C+(z-origin.z)*S,(z-origin.z)*C-(x-origin.x)*S];

export const arrivals=[
  {id:'lobby',...pose(4.1,10,120,1,0,street)},
  {id:'power-house',...pose(25.8,22,215,0)},
  {id:'revolution',...pose(29.4,35.2,35,0)},
  {id:'pool',...pose(38.6,26.2,120,0)},
  {id:'fitness',...pose(40,10.5,95,1)},
  {id:'pool-stands',...pose(43,18.2,120,1)},
  {id:'courts-1-2',...pose(20.7,27,170,1)},
  {id:'level-2',...pose(36,11,75,2)},
  {id:'momentum',...pose(104,8.2,125,2)},
  {id:'level-3',...pose(36,12.5,80,3)},
  {id:'turf',...pose(26.5,9,280,3)},
  {id:'courts-3-6',...pose(50,27,125,3)},
  {id:'courts-7-8',...pose(35.2,30,225,3)},
  {id:'spark',...pose(99.5,17.5,120,3)},
  {id:'balance',...pose(82.3,4.6,110,3)},
  {id:'track',...pose(39.4,30,170,4)},
  {id:'racquetball',...pose(61.3,10.6,60,4)},
  {id:'elevation',...pose(26.6,10.3,255,4)}
];
// The middle of Court 7, where badminton starts.
export const court7=pose(27.88,41.03,180,3);
