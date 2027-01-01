// Small floor plan, drawn once from the same tables and walls the player
// walks around. Only the player and waypoint layer changes while moving.
const scale=4;
// A building of any height draws its own floors and walls for one level.
function outline(c,{floors,solids},[x0,z0]){
  const ring=points=>{points.forEach(([x,z],i)=>c[i?'lineTo':'moveTo']((x-x0)*scale,(z-z0)*scale));c.closePath()};
  c.fillStyle='#f5e3bf';
  for(const rings of floors){c.beginPath();rings.forEach(ring);c.fill('evenodd')}
  c.fillStyle='#614536';
  for(const b of solids){
    c.beginPath();
    if(b.r)c.arc((b.x-x0)*scale,(b.z-z0)*scale,b.r*scale,0,Math.PI*2);else ring(b);
    c.fill()
  }
}
function floorplan(room,foot,level){
  const [x0,z0,x1,z1]=room.bounds;
  const w=Math.ceil((x1-x0)*scale),h=Math.ceil((z1-z0)*scale);
  const sheet=document.createElement('canvas');
  sheet.width=w;sheet.height=h;
  const c=sheet.getContext('2d');
  if(room.outline){outline(c,room.outline(level),room.bounds);return sheet}
  c.fillStyle='#f5e3bf';
  for(let j=0;j<h;j++){
    let start=-1;
    for(let i=0;i<=w;i++){
      const free=i<w&&!room.blocked(x0+(i+.5)/scale,z0+(j+.5)/scale,.064,foot);
      if(free&&start<0)start=i;
      else if(!free&&start>=0){c.fillRect(start,j,i-start,1);start=-1}
    }
  }
  return sheet
}
export class IndoorMap{
  constructor(room){
    this.room=room;
    // Two connected levels, or as many as the building lists.
    this.levels=room.levels||[room.floor,...room.upper?[room.upper]:[]].map((y,i)=>({name:i+1+'F',y}));
    this.flights=room.flights||(!room.upper?[]:room.stairways||(room.stairs?.length?[room.stairs]:[])).map(path=>({from:0,to:1,path}));
    this.sheets=this.levels.map((l,i)=>room.outline?null:floorplan(room,l.y,i))
  }
  level(foot){
    let pick=0;
    this.levels.forEach((l,i)=>{if(i&&foot>=(this.levels[i-1].y+l.y)*.5)pick=i});
    return pick
  }
  draw(canvas,s,peers){
    const size=canvas.clientWidth;
    if(!size)return;
    const width=Math.round(size*Math.min(devicePixelRatio||1,2.5));
    const {room}=this,level=this.level(s.foot),up=level>0;
    const signature=[s.x,s.z,s.yaw,level,width,...peers.flatMap(p=>[p.id,p.x,p.z])].join('/');
    if(this.last===signature)return;
    this.last=signature;
    if(canvas.width!==width||canvas.height!==width)canvas.width=canvas.height=width;
    const c=canvas.getContext('2d');
    const sheet=this.sheets[level]??=floorplan(room,this.levels[level].y,level),[x,z]=room.bounds;
    const m=width/2,k=width/(size>110?39:33);
    const point=(p,r)=>[m+(p.x-s.x)*k,m+(p.z-s.z)*k,r];
    c.setTransform(1,0,0,1,0,0);
    c.fillStyle='#614536';c.fillRect(0,0,width,width);
    c.drawImage(sheet,m+(x-s.x)*k,m+(z-s.z)*k,sheet.width*k/scale,sheet.height*k/scale);
    const dot=(x,y,r,color,edge='#fff7de')=>{
      c.fillStyle=color;c.strokeStyle=edge;c.lineWidth=width*.012;
      c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill();c.stroke()
    };
    // A building with its own levels may have doors on any of them.
    const here=p=>room.levels&&Number.isFinite(p.y)?this.level(p.y)===level:!up;
    for(const p of room.exits)if(here(p))dot(...point(p,width*.033),'#21635c');
    for(const p of room.counters)if(here(p)){
      const [u,v,r]=point(p,width*.038);
      dot(u,v,r,'#f4ae2a','#673516');
      dot(u,v,r*.28,'#663a19','#663a19')
    }
    for(const p of room.elevators||[])if(Math.abs(p.y-s.foot)<1){
      const [u,v]=point(p),e=width*.034;
      c.fillStyle='#392f23';c.fillRect(u-e,v-e,e*2,e*2);
      c.fillStyle='#fffaeb';c.beginPath();
      for(const [a,b] of [[-.55,-.12],[0,-.72],[.55,-.12]])c.lineTo(u+a*e,v+b*e);c.fill();c.beginPath();
      for(const [a,b] of [[-.55,.12],[0,.72],[.55,.12]])c.lineTo(u+a*e,v+b*e);c.fill()
    }
    if(this.levels.length>1){
      // Follow the return stair up from 1F or down from 2F. Draw the
      // full switchback so the two halves remain legible on the landing.
      // Between two flights, show the way up and mark only the top down.
      const up=this.flights.filter(f=>f.from===level);
      for(const f of up.length?up:this.flights.filter(f=>f.to===level)){
        const steps=(f.from===level?f.path:[...f.path].reverse()).map(p=>point(p));
        c.save();c.lineJoin='round';c.lineCap='round';
        const [endX,endZ]=steps.at(-1),[turnX,turnZ]=steps.at(-2);
        c.beginPath();
        for(const [u,v] of steps)c.lineTo(u,v);
        c.translate(endX,endZ);c.rotate(Math.atan2(endZ-turnZ,endX-turnX));
        for(const sign of [-1,1]){
          c.moveTo(-1.62*k,k*1.05*sign);c.lineTo(0,0)
        }
        c.strokeStyle='#fffaeb';c.lineWidth=width*.042;c.stroke();
        c.strokeStyle='#893816';c.lineWidth=width*.021;c.stroke();c.restore()
      }
      c.fillStyle='#392f23';c.fillRect(.41*width,.76*width,.18*width,.126*width);
      c.fillStyle='white';c.textAlign='center';c.textBaseline='middle';
      c.font='bold '+Math.floor(.099*width)+'px sans-serif';
      c.fillText(this.levels[level].name,m,width*.835)
    }
    for(const p of peers)dot(...point(p,width*.039),p.color);
    dot(m,width*.091,width*.069,'#392f23');
    c.fillStyle='white';c.font='bold '+Math.floor(.083*width)+'px sans-serif';
    c.textAlign='center';c.textBaseline='middle';
    c.fillText('N',m,width*.095);
    c.save();c.translate(m,m);c.rotate(s.yaw*Math.PI/180);c.scale(width,width);
    c.fillStyle='#b51f31';c.strokeStyle='#fff';c.lineWidth=.014;c.lineJoin='round';
    c.beginPath();c.moveTo(0,-.105);c.lineTo(.068,.061);c.lineTo(0,.031);c.lineTo(-.068,.061);
    c.closePath();c.fill();c.stroke();c.restore()
  }
}
