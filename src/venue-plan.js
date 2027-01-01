// Walking in a big building of any number of levels, from plain plan data.
// Plans use meters in the axes of the building: u to the right, v toward the
// viewer and y up from the ground floor. Everything public takes and returns
// campus coordinates, like the other rooms.
const RAD=Math.PI/180;
// A visitor steps over anything lower than STEP and under anything above HEAD.
const STEP=.3,HEAD=1.9;
const size=2.5,bin=x=>Math.floor(x/size),key=(a,b)=>(a+4096)*8192+b+4096;
const none=[];

export const arc=(x,z,r,from,to,n=16)=>Array.from({length:n+1},(_,i)=>{
  const a=(from+(to-from)*i/n)*RAD;return [x+r*Math.cos(a),z+r*Math.sin(a)]
});
export const rect=(a,b,c,d)=>[[a,b],[c,b],[c,d],[a,d]];
export function bounds(points){
  const box=[Infinity,Infinity,-Infinity,-Infinity];
  for(const [x,z] of points){
    box[0]=Math.min(box[0],x);box[1]=Math.min(box[1],z);
    box[2]=Math.max(box[2],x);box[3]=Math.max(box[3],z)
  }
  return box
}
export function within(poly,x,z){
  let hit=false;
  for(let i=0,j=poly.length-1;i<poly.length;j=i++){
    const [a,b]=poly[i],[c,d]=poly[j];
    if(b>z!==d>z&&x<(c-a)*(z-b)/(d-b)+a)hit=!hit
  }
  return hit
}
export const covers=(s,x,z)=>within(s.poly,x,z)&&!s.holes?.some(h=>within(h,x,z));
export const spans=w=>w.path.slice(0,w.closed?undefined:-1).map((a,i)=>{
  const b=w.path[(i+1)%w.path.length],length=Math.hypot(b[0]-a[0],b[1]-a[1]);
  const d=[(b[0]-a[0])/length,(b[1]-a[1])/length];
  return {a,b,length,d,open:(w.open||none).filter(o=>(o.span||0)===i)}
});

export class VenuePlan{
  constructor(plan){
    this.plan=plan;
    const {origin,angle=0,floor=0,levels}=plan;
    this.cos=Math.cos(angle);this.sin=Math.sin(angle);
    this.origin=origin;this.angle=angle;this.floor=floor;
    this.levels=levels.map((l,i)=>({name:l.name||i+1+'F',title:l.title||'Floor '+(i+1),mark:l.mark??i+1,y:floor+l.y}));
    this.surfaces=[];this.solids=[];this.bins=new Map();
    for(const f of plan.floors)if(f.walk!==false)this.deck({...f,y:this.height(f)});
    for(const s of plan.stairs||none)this.stair(s);
    for(const w of plan.walls||none)this.wall(w);
    for(const r of plan.rails||none){
      const y=this.height(r);
      for(const s of spans(r))this.beam(s.a,s.b,.08,y,y+(r.h||1.07))
    }
    for(const c of plan.columns||none){
      const y=this.height(c);
      this.solid({...c,y,h:c.h??this.rise(c.level)})
    }
    for(const s of plan.solids||none)this.solid({...s,y:this.height(s)});
    this.elevators=this.rides(plan.elevators||none)
  }
  height(p){return (this.plan.levels[p.level||0].y)+(p.y||0)}
  rise(i=0){const l=this.plan.levels;return l[i].h??(l[i+1]?l[i+1].y-l[i].y:4)}
  inside(x,z){
    const u=x-this.origin.x,v=z-this.origin.z,{cos:c,sin:s}=this;
    return [u*c+v*s,v*c-u*s]
  }
  point(u,v){
    const {cos:c,sin:s}=this;
    return {x:this.origin.x+u*c-v*s,z:this.origin.z+u*s+v*c}
  }
  pose(u,v,yaw,pitch=0,level=0,y=0){
    return {...this.point(u,v),y:this.levels[level].y+y,yaw:(yaw+this.angle/RAD+360)%360,pitch}
  }

  file(item,list,[a,b,c,d]){
    for(let i=bin(a);i<=bin(c);i++)for(let j=bin(b);j<=bin(d);j++){
      const k=key(i,j);
      let cell=this.bins.get(k);
      if(!cell)this.bins.set(k,cell={surfaces:[],solids:[]});
      cell[list].push(item)
    }
  }
  deck(s){
    this.surfaces.push(s);this.file(s,'surfaces',bounds(s.poly))
  }
  // ramp:true makes each run a slope without steps. rail:1 or -1 is one side.
  stair({runs,landings=none,w=1.8,rail=true,area='Stairs',zone,ramp}){
    for(const {a,b,y0,y1} of runs){
      const length=Math.hypot(b[0]-a[0],b[1]-a[1]),d=[(b[0]-a[0])/length,(b[1]-a[1])/length];
      const side=t=>[a[0]-d[1]*t,a[1]+d[0]*t,b[0]-d[1]*t,b[1]+d[0]*t];
      const [p,q,r,s]=side(w/2),[t,u,v,o]=side(-w/2);
      this.deck({poly:[[t,u],[v,o],[r,s],[p,q]],area,zone,a,d,length,y:y0,slope:(y1-y0)/length,stair:!ramp});
      // Short pieces follow the slope, so there is room to pass beneath.
      const n=Math.ceil(length/.4);
      if(rail)for(const k of rail===1||rail===-1?[rail]:[-1,1])for(let i=0;i<n;i++){
        const at=j=>[a[0]-d[1]*k*(w/2+.03)+d[0]*length*j/n,a[1]+d[0]*k*(w/2+.03)+d[1]*length*j/n];
        const low=y0+(y1-y0)*i/n;
        this.beam(at(i),at(i+1),.06,low-.1,low+1)
      }
    }
    for(const l of landings)this.deck({...l,area,zone,stair:true})
  }
  wall(w){
    const y=this.height(w),h=w.h??this.rise(w.level),t=w.t??.2;
    for(const {a,length,d,open} of spans(w)){
      const piece=(from,to,low,high)=>to-from>.01&&high-low>.01&&this.beam(
        [a[0]+d[0]*from,a[1]+d[1]*from],[a[0]+d[0]*to,a[1]+d[1]*to],t,y+low,y+high);
      let at=0;
      for(const o of [...open].sort((p,q)=>p.at-q.at)){
        const l=o.at-o.w/2,r=o.at+o.w/2,low=o.y0||0,high=o.y1??h;
        piece(at,l,0,h);piece(l,r,0,low);piece(l,r,high,h);
        // Glass and closed doors stop a visitor, an open way does not.
        if(o.kind)piece(l,r,low,high);
        at=r
      }
      piece(at,length,0,h)
    }
  }
  beam(a,b,t,y0,y1){
    const length=Math.hypot(b[0]-a[0],b[1]-a[1]);
    this.add({x:(a[0]+b[0])/2,z:(a[1]+b[1])/2,c:(b[0]-a[0])/length,s:(b[1]-a[1])/length,
      u:length/2,v:t/2,r:0,y0,y1})
  }
  // {u,v,w,d,turn} is a box, {u,v,r} a circle. y is above its level.
  solid({u,v,w=0,d=0,r=0,turn=0,y=0,h=1}){
    const a=turn*RAD;
    this.add({x:u,z:v,c:Math.cos(a),s:Math.sin(a),u:w/2,v:d/2,r,y0:y,y1:y+h})
  }
  add(b){
    this.solids.push(b);
    const w=Math.abs(b.c*b.u)+Math.abs(b.s*b.v)+b.r+.501,d=Math.abs(b.s*b.u)+Math.abs(b.c*b.v)+b.r+.501;
    this.file(b,'solids',[b.x-w,b.z-d,b.x+w,b.z+d])
  }

  // The highest surface a visitor can step on. Without a foot, the lowest.
  surface(u,v,foot){
    const cell=this.bins.get(key(bin(u),bin(v)));
    if(!cell)return null;
    let best=null,low=null,top=-Infinity,least=Infinity;
    for(const s of cell.surfaces){
      if(!covers(s,u,v))continue;
      const y=s.slope?s.y+s.slope*Math.max(0,Math.min(s.length,(u-s.a[0])*s.d[0]+(v-s.a[1])*s.d[1])):s.y;
      if(y<=foot+STEP&&y>top){top=y;best=s}
      if(y<least){least=y;low=s}
    }
    this.y=best?top:least;
    return best||low
  }
  // A visitor needs ground under every side. Nobody walks over an opening,
  // even where a plan has no rail.
  blocked(x,z,r=.34,foot){
    const [u,v]=this.inside(x,z);
    if(!Number.isFinite(u+v+r)||r<0)return true;
    if(!this.surface(u,v,foot==null?undefined:foot-this.floor))return true;
    const y=foot==null?this.y:foot-this.floor;
    if(Math.abs(this.y-y)>STEP)return true;
    const reach=Math.min(r,.3);
    for(let i=0;i<8;i++){
      const a=u+reach*Math.cos(i*Math.PI/4),b=v+reach*Math.sin(i*Math.PI/4);
      if(!this.surface(a,b,y)||Math.abs(this.y-y)>.5)return true;
      if(i%2===0&&this.low(a,b,y))return true
    }
    if(this.low(u,v,y))return true;
    const list=r>.5?this.solids:this.bins.get(key(bin(u),bin(v)))?.solids||none;
    for(const b of list){
      if(b.y1<=y+STEP||b.y0>=y+HEAD)continue;
      const a=u-b.x,d=v-b.z;
      const p=Math.max(0,Math.abs(a*b.c+d*b.s)-b.u),q=Math.max(0,Math.abs(d*b.c-a*b.s)-b.v);
      if(p*p+q*q<=(r+b.r)**2)return true
    }
    return false
  }
  // Under a stair there is less than standing height.
  low(u,v,foot){
    for(const s of this.bins.get(key(bin(u),bin(v)))?.surfaces||none){
      if(!s.stair&&!s.slope||!covers(s,u,v))continue;
      const y=s.slope?s.y+s.slope*((u-s.a[0])*s.d[0]+(v-s.a[1])*s.d[1]):s.y;
      if(y>foot+.5&&y<foot+HEAD+.25)return true
    }
    return false
  }
  floorAt(x,z,foot){
    const [u,v]=this.inside(x,z),y=foot==null?undefined:foot-this.floor;
    if(this.surface(u,v,y))return this.floor+this.y;
    return foot==null?this.floor:this.levels[this.levelAt(foot)].y
  }
  areaAt(x,z,foot){
    const [u,v]=this.inside(x,z);
    return this.surface(u,v,foot==null?undefined:foot-this.floor)?.area||this.plan.name
  }
  levelAt(foot){
    let pick=0;
    this.levels.forEach((l,i)=>{if(Math.abs(foot-l.y)<=Math.abs(foot-this.levels[pick].y))pick=i});
    return pick
  }

  // One stop for every floor an elevator reaches from every other floor. The
  // next floor up comes first, and down from the top.
  rides(list){
    const stops=[];
    for(const e of list){
      const on=e.levels||this.levels.map((_,i)=>i);
      for(const from of on){
        const others=on.filter(i=>i!==from).sort((a,b)=>(a<from)-(b<from)||Math.abs(a-from)-Math.abs(b-from));
        for(const to of others){
          const name=this.levels[to].title;
          stops.push({...this.pose(e.u,e.v,e.yaw,0,from),to:to+1,label:'Elevator to '+name[0].toLowerCase()+name.slice(1),
            arrive:{...this.pose(e.u,e.v,e.yaw+180,-1,to),name}})
        }
      }
    }
    return stops
  }
  // What the small map draws for one level, in campus coordinates.
  outline(i){
    const world=p=>{const {x,z}=this.point(...p);return [x,z]},y=this.plan.levels[i].y;
    const floors=this.surfaces.filter(s=>!s.stair&&Math.abs(s.y-y)<1)
      .map(s=>[s.poly,...s.holes||none].map(p=>p.map(world)));
    const solids=this.solids.filter(b=>b.y1>y+STEP&&b.y0<y+1.2&&(b.r||Math.max(b.u,b.v)>.2)).map(b=>{
      const at=(p,q)=>world([b.x+p*b.c-q*b.s,b.z+p*b.s+q*b.c]),{x,z}=this.point(b.x,b.z);
      return b.r&&!b.u?{x,z,r:b.r}:[at(-b.u,-b.v),at(b.u,-b.v),at(b.u,b.v),at(-b.u,b.v)]
    });
    return {floors,solids}
  }
  flights(){
    const nearest=y=>this.levelAt(this.floor+y);
    return (this.plan.stairs||none).filter(s=>!s.ramp).map(({runs})=>({from:nearest(runs[0].y0),to:nearest(runs.at(-1).y1),
      path:runs.flatMap(r=>[this.point(...r.a),this.point(...r.b)])}))
  }
  // The walking half of an interior, ready for src/indoors.js.
  visit(){
    const {plan,levels}=this,bind=n=>(...a)=>this[n](...a);
    const gaps=levels.slice(1).map((l,i)=>l.y-levels[i].y);
    const pose=p=>({...this.pose(p.u,p.v,p.yaw,p.pitch,p.level,p.y),...p.name&&{name:p.name}});
    return {floor:this.floor,levels,...gaps.length&&{upper:this.floor+Math.min(...gaps)},
      flights:this.flights(),elevators:this.elevators,outline:bind('outline'),
      spawn:pose(plan.spawn),exits:plan.exits.map(pose),
      blocked:bind('blocked'),floorAt:bind('floorAt'),areaAt:bind('areaAt')}
  }
}
