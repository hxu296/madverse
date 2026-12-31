// The footprint every passenger car shares, in metres. Three circles in a
// row stand in for the body wherever it has to block or be blocked.
export const CAR={half:2.23,width:.954,wheelbase:2.7};
const SOLID_AT=[-1.31,0,1.31],SOLID_RADIUS=.929;
// The driver sits on the left. Eye line above the ground, and metres ahead
// of the middle of the car.
const SEAT={left:.361,ahead:.057,eye:1.204,tallRoof:.077};

export const isTall=seed=>seed%3===0;
export const seatOf=car=>({
  left:SEAT.left,ahead:SEAT.ahead,eye:SEAT.eye+(isTall(car.seed)?SEAT.tallRoof:0)
});
/** A point beside a car: metres to its left and ahead of its middle. */
export const beside=({x,z,dx,dz},left,ahead)=>({x:x+dz*left+dx*ahead,z:z-dx*left+dz*ahead});
export const bodyCircles=car=>SOLID_AT.map(d=>({...beside(car,0,d),radius:SOLID_RADIUS}));
export const blockBody=(world,car)=>bodyCircles(car).map(({x,z,radius})=>world.circle(x,z,radius,'furniture'));
/** Contact only stops a move that brings the two closer, so anyone a car
 * has reached can always step or back away. */
export function runsInto(car,to,from,r){
  const gap=gapTo(car,to);
  if(gap>=r)return false;
  const before=gapTo(car,from);
  return gap||before?gap<before:Math.hypot(to.x-car.x,to.z-car.z)<Math.hypot(from.x-car.x,from.z-car.z)
}
/** Whether two cars come closer than a margin, whatever way they face. */
export function overlaps(a,b,margin=0){
  const x=b.x-a.x,z=b.z-a.z,along=Math.abs(a.dx*b.dx+a.dz*b.dz),across=Math.abs(a.dx*b.dz-a.dz*b.dx);
  const apart=(p,q)=>Math.abs(x*p.dx+z*p.dz)>p.half+q.half*along+q.width*across+margin||
    Math.abs(z*p.dx-x*p.dz)>p.width+q.half*across+q.width*along+margin;
  return !apart(a,b)&&!apart(b,a)
}
/** Metres from a point to the side of a car. Zero inside it. */
export function gapTo({x,z,dx,dz,half,width},p){
  const u=p.x-x,v=p.z-z;
  return Math.hypot(Math.max(0,Math.abs(u*dx+v*dz)-half),Math.max(0,Math.abs(v*dx-u*dz)-width))
}
