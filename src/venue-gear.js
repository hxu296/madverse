// Gym equipment and furniture for the big halls, from rows of plain data:
// {type:'treadmill',u,v,yaw,level,zone,n:8,pitch:1.1,act:{fraction:.4,seed:3}}.
// u and v are the middle of the row. yaw is where the user looks, or where the
// front of a desk, locker or hoop faces. Every piece is modeled around its own
// middle: x to the right, y up, z ahead. People come from the same rows, so
// hands and feet meet the machines (FIT in venue-motion.js).
import {FIT,glide} from './venue-motion.js';

const RAD=Math.PI/180,TAU=2*Math.PI,pair=[-1,1],none=[];
const C={frame:0x2c2f35,pad:0x1b1c20,belt:0x131416,gray:0x5d626a,steel:0xaeb3b9,white:0xeeeeea,red:0xa81d2a,wood:0xb98550,screen:0x16324a,lit:0x7fc6e8,orange:0xc8642b,leaf:0x3f6f38,net:0xe4e6e4};
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i));
// n places side by side on a length w, as offsets from its middle.
const spread=(n,w,f)=>{for(let i=0;i<n;i++)f(w*((i+.5)/n-.5),i)};
const chance=(seed,i)=>{let t=Math.imul(seed*7919+i*104729+11^0x6d2b79f5,1597334677);t^=t>>>15;t=Math.imul(t,2246822519);return ((t^t>>>13)>>>0)/4294967296};

// Draws one piece with the builder, in the piece's own axes.
class Pen{
  constructor(b){this.b=b}
  set(p,y){const a=p.yaw*RAD;Object.assign(this,p,{c:Math.cos(a),s:Math.sin(a),base:y});return this}
  at(x,y,z){return [this.u+x*this.c+z*this.s,this.base+y,this.v+x*this.s-z*this.c]}
  // Sides: n ahead, s back, e right, w left, + top, - bottom.
  box(paint,x,y,z,w,h,d,o={}){this.b.box(paint,...this.at(x,y,z),w,h,d,{...o,turn:this.yaw+(o.turn||0)})}
  // A box whose far end is raised by deg. Its sides are e ahead and w back.
  tip(paint,x,y,z,w,h,d,deg,o={}){this.b.box(paint,...this.at(x,y,z),d,h,w,{...o,turn:this.yaw-90,tilt:deg})}
  rod(paint,a,b,r,o){this.b.rod(paint,this.at(...a),this.at(...b),r,{n:5,...o})}
  // A tall post, cut once so light can change on the way up.
  post(paint,x,z,w,d,y0,y1){const n=Math.ceil((y1-y0)/1.3),h=(y1-y0)/n;for(let i=0;i<n;i++)this.box(paint,x,y0+h*(i+.5),z,w,h,d,{sides:'news'})}
  path(paint,list,r,o){for(let i=1;i<list.length;i++)this.rod(paint,list[i-1],list[i],r,o)}
  // A wheel or plate, its axle from left to right.
  disc(paint,x,y,z,r,w,n=14){this.rod(paint,[x-w/2,y,z],[x+w/2,y,z],r,{n,caps:true})}
  ball(paint,x,y,z,r,{n=8,rows=4,flat=1}={}){
    const {b}=this,part=b.part('paint'),c=b.rgb(paint),p=this.at(x,y,z),first=part.xyz.length/3;
    for(let j=0;j<=rows;j++)for(let i=0;i<=n;i++){
      const q=i/n*TAU,a=j/rows*Math.PI,m=[Math.sin(a)*Math.cos(q),-Math.cos(a),Math.sin(a)*Math.sin(q)];
      b.vertex(part,[p[0]+m[0]*r,p[1]+m[1]*r*flat,p[2]+m[2]*r],m,0,0,c)
    }
    for(let j=0;j<rows;j++)for(let i=0;i<n;i++){
      const k=first+j*(n+1)+i;
      if(j<rows-1)part.idx.push(k,k+n+1,k+n+2);
      if(j)part.idx.push(k,k+n+2,k+1)
    }
  }
  glow(k,draw){this.b.glow=k;draw();this.b.glow=0}
  // A lit display that faces the user, or ahead.
  display(x,y,z,w,h,ahead,bars=3){
    const s=ahead?1:-1,sides=ahead?'n':'s';
    this.glow(1.1,()=>{
      this.box(C.screen,x,y,z,w,h,.004,{sides});
      for(let i=0;i<bars;i++)this.box(i?C.lit:C.white,x+w*(.34*(i%2)-.17),y+h*(.28-.28*i),z+s*.003,w*(i%2?.3:.42),h*.11,.002,{sides})
    })
  }
  pane(x,y,z,w,h,tint){const [p,q]=[this.at(x-w/2,y-h/2,z),this.at(x+w/2,y-h/2,z)];this.b.pane(p,q.map((n,i)=>(n-p[i])/w),[0,1,0],w,h,tint)}
  sign(x,y,z,w,h,o){this.b.sign(...this.at(x,y,z),w,h,this.yaw,o)}
}

// Plates on a bar at x, for both of its ends.
const plates=(g,x,y,z,list)=>{for(const [dx,r,w,paint=C.pad] of list)for(const s of pair)g.disc(paint,s*(x+dx),y,z,r,w,10)};
const bar=(g,y,z,accent,long=2.2)=>{
  g.rod(C.steel,[-long/2,y,z],[long/2,y,z],.016);
  plates(g,long/2-.4,y,z,[[0,.225,.045],[.05,.2,.035,accent]])
};
const wide=(o,w)=>o.w??w,deep=(o,d)=>o.d??d,high=(o,h)=>o.h??h;

// draw(g,o): o is the row. g.busy: somebody is using it. g.gap: the distance
// to the next piece across. solid: [x,z,w,d,h,y] boxes. act: who uses it.
const TYPES={
  treadmill:{solid:()=>[[0,0,.94,2.18,1.66]],act:{act:'treadmill',z:0},draw(g,o){
    const {accent,frame}=g,curved=o.curved;
    g.box(frame,0,.08,-.1,.84,.1,1.94,{sides:'news+'});
    if(curved)for(const [z,y,t] of [[-.85,.24,-20],[.5,.24,20]])g.tip(C.belt,0,y-.04,z,.52,.04,.5,t);
    g.box(C.belt,0,.145,-.2,.52,.05,1.7,{sides:'ns+'});
    for(const s of pair){
      g.box(C.gray,s*.345,.15,-.2,.15,.06,1.7,{sides:'news+'});
      g.rod(frame,[s*.41,.2,.98],[s*.41,1.2,.8],.045,{n:4});
      g.path(C.gray,[[s*.41,1.13,.8],[s*.42,1.03,.55],[s*.42,.98,.3]],.022);
      g.box(accent,s*.425,.3,.86,.012,.1,.36,{sides:s>0?'e':'w'})
    }
    if(!curved){g.box(frame,0,.21,.86,.84,.27,.42,{sides:'news+'});g.box(accent,0,.35,.74,.84,.015,.07,{sides:'news+'})}
    g.tip(frame,0,1.21,.78,.88,.07,.26,24);
    g.tip(accent,0,1.256,.77,.16,.012,.07,24,{sides:'nsew+'});
    for(const s of pair)g.tip(C.pad,s*.3,1.26,.78,.16,.02,.15,24,{sides:'nsew+'});
    g.box(frame,0,1.47,.93,.6,.36,.045);g.display(0,1.47,.903,.54,.3)
  }},
  elliptical:{solid:()=>[[0,0,.78,2.0,1.72]],act:{act:'elliptical',z:-.15},draw(g){
    const {accent,frame}=g;
    for(const z of [-.9,.9])g.box(frame,0,.05,z,.6,.08,.1);
    g.box(frame,0,.1,0,.12,.1,1.8);
    g.box(frame,0,.42,.66,.16,.6,.5);
    for(const s of pair){g.disc(C.gray,s*.1,.45,.66,.29,.04,14);g.disc(accent,s*.125,.45,.66,.1,.02,10)}
    g.rod(frame,[0,.6,.7],[0,1.36,.7],.05,{n:6});
    g.box(frame,0,1.47,.7,.46,.3,.05);g.display(0,1.47,.672,.4,.24);
    if(!g.busy)for(const s of pair){
      const {link:l,x,pole:p}=FIT.elliptical,k=glide(s*.9),z=k.z-.15,turn=k.slope,b=p.z-.15,end=(q)=>[s*p.x,p.y+q*Math.cos(k.pole),b+q*Math.sin(k.pole)];
      g.rod(C.steel,[s*x,k.y,z],[s*x,k.y-l*Math.sin(turn),z-l*Math.cos(turn)],.022);
      g.tip(C.pad,s*x,k.pedal[0]-.022,k.pedal[1]-.15,.17,.045,.38,turn/RAD);
      g.rod(frame,end(0),end(p.long),.021);g.rod(C.pad,end(p.long-.3),end(p.long),.027)
    }
    g.path(C.gray,[[-.17,1.2,.5],[-.17,1.16,.68],[.17,1.16,.68],[.17,1.2,.5]],.018)
  }},
  // Saddle, crank and grips where FIT.bike wants them, .1 ahead of the middle.
  bike:{solid:()=>[[0,0,.66,1.36,1.5]],act:{act:'bike',z:-.1},draw(g,o){
    const {accent,frame}=g,{seat,crank:k,bar:b}=FIT.bike,z=-.1;
    for(const e of [-.58,.58])g.box(frame,0,.05,e,.54,.07,.09);
    g.box(frame,0,.11,0,.1,.06,1.12);
    g.disc(C.gray,0,.37,.43,.24,.05,18);g.disc(accent,0,.37,.43,.13,.07,12);
    g.rod(frame,[0,.12,.5],[0,1.12,b.z+z-.02],.042,{n:6});
    g.rod(frame,[0,.3,k.z+z],[0,.62,.4],.04,{n:6});
    g.rod(frame,[0,.14,-.2],[0,.6,-.24],.045,{n:6});g.rod(C.steel,[0,.6,-.24],[0,seat-.05,-.3],.026,{n:6});
    g.box(C.pad,0,seat-.035,-.37,.22,.07,.16);g.box(C.pad,0,seat-.035,-.21,.1,.07,.2);
    if(!g.busy){
      g.disc(C.gray,0,k.y,k.z+z,.055,.03,12);
      for(const s of pair){g.box(C.steel,s*.055,k.y-s*k.r/2,k.z+z,.018,k.r,.03);g.box(C.pad,s*.115,k.y-s*k.r,k.z+z,.1,.022,.09)}
    }
    g.rod(C.pad,[-b.x-.05,b.y,b.z+z],[b.x+.05,b.y,b.z+z],.02);
    for(const s of pair)g.rod(C.pad,[s*b.x,b.y,b.z+z],[s*(b.x-.02),b.y+.03,b.z+z+.17],.02);
    if(!o.spin){g.box(frame,0,b.y+.18,b.z+z+.08,.34,.24,.04);g.display(0,b.y+.18,b.z+z+.056,.29,.19)}
  }},
  rower:{solid:()=>[[0,0,.66,2.46,1.12]],act:{act:'row',z:-.1},draw(g){
    const {accent,frame}=g;
    g.box(C.steel,0,.37,-.3,.07,.08,1.84);g.box(frame,0,.05,-1.15,.5,.06,.07);
    g.rod(frame,[0,.05,-1.15],[0,.36,-1.13],.03);
    g.disc(frame,0,.4,.86,.29,.13,18);g.disc(C.gray,0,.4,.86,.2,.145,14);g.disc(accent,0,.4,.86,.07,.16,10);
    for(const s of pair)g.rod(frame,[s*.06,.35,.7],[s*.28,.03,.98],.026);
    g.path(frame,[[0,.64,.78],[0,1.0,.55]],.024);g.box(frame,0,1.0,.52,.22,.17,.035);g.display(0,1.0,.5,.18,.13);
    for(const s of pair){g.tip(C.pad,s*.12,.33,.42,.13,.03,.32,48);g.tip(accent,s*.12,.375,.41,.14,.02,.05,48)}
    if(!g.busy){g.box(C.pad,0,.455,-.1,.32,.05,.24);g.rod(C.pad,[-.24,.52,.6],[.24,.52,.6],.017)}
  }},
  stepper:{solid:()=>[[0,-.05,.92,1.66,2.2]],act:{act:'step',z:-.2},draw(g){
    const {accent,frame}=g;
    for(const s of pair){
      g.box(frame,s*.36,.45,.16,.1,.84,1.16);g.box(frame,s*.36,.2,-.61,.1,.36,.46);
      g.box(accent,s*.415,.62,.2,.012,.1,.9,{sides:s>0?'e':'w'});
      g.path(C.gray,[[s*.38,.86,-.5],[s*.38,1.36,-.36],[s*.38,1.5,.45]],.026);
      g.rod(frame,[s*.38,.85,.6],[s*.34,1.9,.56],.045,{n:4})
    }
    // Four steps of the endless stair.
    if(!g.busy)range(4,i=>{const y=.2+.2*i,z=-.52+.25*i;g.box(C.gray,0,y,z,.6,.03,.25);g.box(C.belt,0,y-.1,z-.11,.6,.17,.02,{sides:'s'});g.box(accent,0,y+.002,z-.115,.6,.032,.02,{sides:'s+'})});
    g.box(C.belt,0,.5,.68,.64,.9,.1);
    g.tip(frame,0,1.86,.54,.8,.07,.28,28);g.box(frame,0,2.04,.66,.5,.32,.045);g.display(0,2.04,.632,.45,.27)
  }},
  // A cage with the bar on its hooks. The lifter stands inside or, for a
  // press, on the platform behind it.
  rack:{solid(o){const z=o.platform===false?0:.6;return [[0,z+.07,2.24,1.5,2.4],...o.platform===false?none:[[0,0,2.44,2.54,.05]]]},
    act:(o,i)=>{const z=o.platform===false?0:.6,move=o.act.move??(o.platform!==false&&chance(o.act.seed||1,i+40)<.3?'press':'squat');return {act:'lift',move,z:move==='squat'?z-.05:-.55,apart:2.25,out:move!=='squat'}},
    draw(g,o){
      const {accent,frame}=g,flat=o.platform!==false,Z=flat?.6:0,h=2.34,w=Math.min(2.4,g.gap-.05);
      if(flat){
        g.box(C.wood,0,.02,0,Math.min(1.2,w),.04,2.5,{sides:'news+'});
        for(const s of pair)g.box(C.pad,s*(.6+(w-1.2)/4),.02,0,(w-1.2)/2,.042,2.5,{sides:'news+'})
      }
      for(const s of pair){
        for(const z of [-.55,.55])g.post(frame,s*.61,Z+z,.075,.075,0,h);
        g.box(frame,s*.61,h-.04,Z,.07,.07,1.03);g.box(frame,s*.61,.08,Z,.07,.07,1.03);
        g.box(accent,s*.61,.82,Z,.05,.06,1.03);
        // Spare plates on the far posts.
        for(const [y,r,paint] of [[.55,.225,C.pad],[1.1,.19,accent]])g.disc(paint,s*.7,y,Z+.55,r,.05,10);
        if(!g.busy||g.busy.move!=='squat')g.box(C.steel,s*.61,1.33,Z-.46,.05,.1,.12)
      }
      g.box(accent,0,h-.05,Z-.55,1.15,.09,.075);g.box(frame,0,h-.05,Z+.55,1.15,.09,.075);
      g.rod(C.steel,[-.57,h-.12,Z-.2],[.57,h-.12,Z-.2],.017);
      if(o.smith)for(const s of pair)g.rod(C.steel,[s*.52,.1,Z-.42],[s*.52,h-.1,Z-.42],.018);
      if(!g.busy)bar(g,1.4,Z-.44,accent,Math.min(2.2,g.gap-.04))
  }},
  // Flat bench with a bar. tilt:true raises the back and has none.
  bench:{solid:o=>[[0,-.02,.62,1.42,o.tilt?1.15:.5],...o.tilt?none:[[0,-.42,2.24,.56,1.3]]],
    act:o=>o.tilt?{act:'lift',move:'curl',z:1.0,turn:180,out:true}:{act:'bench',z:.3,apart:2.25},draw(g,o){
    const {accent,frame}=g,top=FIT.bench.top;
    if(o.tilt){g.tip(C.pad,0,.75,-.3,.28,.08,.8,-52);g.rod(C.steel,[0,.28,-.48],[0,.78,-.4],.025);g.box(C.pad,0,top-.04,.2,.3,.08,.42)}
    else{g.box(C.pad,0,top-.04,-.035,.28,.08,1.23);g.box(accent,0,top-.09,-.035,.24,.03,1.16)}
    g.box(frame,0,.27,-.03,.07,.07,1.1);
    for(const z of [-.52,.48]){g.box(frame,0,.18,z,.07,.26,.07);g.box(frame,0,.045,z,.56,.06,.08)}
    if(!o.tilt){
      for(const s of pair){
        g.box(frame,s*.57,.56,-.42,.07,1.06,.07);g.box(frame,s*.57,.04,-.42,.08,.06,.5);
        g.box(accent,s*.57,1.0,-.36,.06,.05,.09);g.box(accent,s*.57,1.07,-.32,.06,.12,.025);
        g.rod(C.steel,[s*.6,.55,-.5],[s*.74,.55,-.5],.02);g.disc(C.pad,s*.66,.55,-.5,.17,.05,10)
      }
      g.box(frame,0,.3,-.42,1.1,.06,.06);
      if(!g.busy)bar(g,1.045,-.355,accent,Math.min(2.2,g.gap-.04))
    }
  }},
  cable:{solid:()=>[[0,.1,1.72,.86,2.3]],act:{act:'lift',move:'curl',z:-.75,out:true},draw(g){
    const {accent,frame}=g,x=.6;
    for(const s of pair){
      g.box(frame,s*x,.05,.1,.46,.08,.82);
      g.box(frame,s*x,1.13,.38,.44,2.14,.1);
      // The weight stack behind its open front.
      for(const q of pair)g.box(frame,s*x+q*.17,1.13,.2,.05,2.08,.28);
      g.box(C.gray,s*x,.56,.2,.25,.86,.16,{sides:'s+'});
      range(6,i=>g.box(C.pad,s*x,.2+.145*i,.117,.25,.012,.01,{sides:'s'}));
      g.box(accent,s*x,1.02,.2,.25,.05,.17,{sides:'s+'});
      g.rod(C.steel,[s*x,1.04,.2],[s*x,2.1,.2],.01,{n:3});
      g.box(frame,s*x,2.2,.1,.44,.09,.68);
      // Column with a carriage, pulley and handle.
      const y=g.i%2?1.5:.95,cx=s*(x-.06);
      g.rod(C.steel,[cx,.1,-.2],[cx,2.16,-.2],.03,{n:6});
      g.box(accent,cx,y,-.2,.1,.17,.1);g.disc(C.pad,cx,y,-.29,.05,.03,10);
      g.rod(C.pad,[cx,y-.05,-.3],[cx,y-.3,-.3],.006,{n:3});
      g.rod(C.pad,[cx-.07,y-.34,-.3],[cx+.07,y-.34,-.3],.016);
      for(const q of pair)g.rod(C.gray,[cx+q*.06,y-.34,-.3],[cx,y-.28,-.3],.006,{n:3})
    }
    g.box(frame,0,2.2,.36,.82,.09,.08);g.rod(C.steel,[-.36,2.08,.3],[.36,2.08,.3],.018);g.box(frame,0,.05,.44,.82,.07,.07)
  }},
  // Three looks take turns: chest press, lat pulldown, leg extension.
  machine:{solid:()=>[[0,0,1.16,1.66,2.1]],draw(g){
    const {accent,frame}=g,kind=g.i%3,tall=kind===1?2.02:1.56;
    // Stack beside the seat, in a shroud.
    g.box(frame,-.42,tall/2,-.3,.26,tall-.06,.44);
    g.box(C.gray,-.42,.52,-.07,.18,.8,.02,{sides:'n'});range(5,i=>g.box(C.pad,-.42,.2+.16*i,-.058,.18,.012,.01,{sides:'n'}));
    g.box(accent,-.42,tall-.16,-.07,.2,.14,.02,{sides:'n'});
    g.box(frame,0,.05,-.05,.1,.08,1.5);g.box(frame,-.1,.05,-.62,.9,.08,.1);g.box(frame,.05,.05,.6,.7,.08,.1);
    g.box(frame,.05,.27,-.1,.08,.4,.1);g.box(C.pad,.05,.5,-.02,.42,.09,.44);
    if(kind!==1){g.tip(C.pad,.05,.9,-.31,.36,.09,.7,-80);g.rod(frame,[.05,.1,-.5],[.05,1.3,-.42],.04,{n:4})}
    if(kind===0){
      g.rod(frame,[-.3,1.46,-.3],[.42,1.46,-.3],.035);
      for(const s of pair){g.path(accent,[[.05+s*.34,1.46,-.3],[.05+s*.38,1.1,.02],[.05+s*.34,.98,.2]],.028);g.rod(C.pad,[.05+s*.34,.98,.2],[.05+s*.16,.98,.2],.022)}
      g.rod(frame,[.05,1.28,-.42],[.05,1.46,-.3],.035)
    }else if(kind===1){
      g.post(frame,.05,-.55,.1,.1,.02,1.98);g.box(frame,.05,1.98,-.2,.09,.09,.8);g.box(frame,-.2,1.98,-.5,.5,.08,.08);
      g.disc(C.gray,.05,1.9,.14,.07,.03,12);g.rod(C.pad,[.05,1.84,.18],[.05,1.68,.18],.006,{n:3});
      g.path(accent,[[-.5,1.58,.18],[-.36,1.68,.18],[.46,1.68,.18],[.6-.04,1.58,.18]],.016);
      g.rod(frame,[.05,.3,.3],[.05,.72,.3],.03);g.rod(C.pad,[-.18,.72,.26],[.28,.72,.26],.06,{n:7,caps:true})
    }else{
      g.rod(frame,[.3,.5,.22],[.3,.5,.3],.06,{n:8,caps:true});g.path(accent,[[.3,.5,.27],[.3,.2,.5],[.2,.2,.5]],.028);
      g.rod(C.pad,[-.14,.2,.52],[.24,.2,.52],.06,{n:7,caps:true});
      for(const s of pair)g.rod(C.pad,[.05+s*.26,.5,-.14],[.05+s*.26,.62,0],.022)
    }
    g.box(C.white,-.42,tall*.72,-.07,.14,.18,.02,{sides:'n'})
  }},
  // Plate-loaded press with lever arms.
  leverage:{solid:()=>[[0,0,1.44,1.66,1.8]],draw(g){
    const {accent,frame}=g;
    for(const s of pair){
      g.box(frame,s*.42,.05,0,.09,.08,1.6);g.rod(frame,[s*.42,.06,-.72],[s*.3,1.6,-.42],.045,{n:4});
      g.path(accent,[[s*.3,1.58,-.42],[s*.5,1.3,-.06],[s*.38,1.0,.3]],.036,{n:4});
      g.rod(C.pad,[s*.38,1.0,.3],[s*.16,1.0,.3],.022);
      g.rod(C.steel,[s*.44,1.34,-.1],[s*.7,1.34,-.1],.024);
      g.disc(C.pad,s*.54,1.34,-.1,.225,.05);g.disc(g.i%2?accent:C.gray,s*.6,1.34,-.1,.18,.04,12);
      g.rod(C.steel,[s*.44,.4,-.62],[s*.62,.4,-.62],.022);g.disc(C.pad,s*.53,.4,-.62,.2,.05,12)
    }
    g.rod(frame,[-.34,1.58,-.42],[.34,1.58,-.42],.045,{n:4});g.box(frame,0,.05,-.72,.8,.08,.09);g.box(frame,0,.05,.5,.8,.08,.09);
    g.box(frame,0,.26,-.05,.09,.38,.1);g.box(C.pad,0,.5,.02,.42,.09,.42);g.tip(C.pad,0,.92,-.28,.34,.09,.74,-72);
    g.rod(frame,[0,.3,-.2],[0,1.1,-.5],.035,{n:4})
  }},
  dumbbells:{solid:o=>[[0,0,wide(o,2.2)+.04,.66,1.1]],act:{act:'lift',move:'curl',z:1.05,turn:180,out:true},draw(g,o){
    const {accent,frame}=g,w=wide(o,2.2),n=Math.round(w/.25);
    for(const x of [-w/2+.05,...w>3?[0]:none,w/2-.05]){
      g.tip(frame,x,.5,-.1,.07,.07,1.0,-72);g.box(frame,x,.045,0,.07,.07,.62)
    }
    for(const [y,z,h] of [[.42,.13,.066],[.84,-.05,.056]]){
      g.tip(frame,0,y,z,w,.03,.34,-18);g.tip(accent,0,y-.06,z+.16,w,.05,.02,-18,{sides:'e'});
      spread(n,w-.12,(x,i)=>{
        const r=h+.014*(i/n),s=Math.cos(18*RAD),q=Math.sin(18*RAD);
        for(const k of pair)g.tip(C.pad,x,y+.018+r-k*.09*q,z+k*.09*s,2*r,2*r,.085,-18,{sides:k>0?'ens+':'ns+'});
        g.tip(C.gray,x,y+.018+r-.136*q,z+.135*s,1.15*r,1.15*r,.006,-18,{sides:'e'})
      })
    }
  }},
  kettlebells:{solid:o=>[[0,0,wide(o,1.5)+.04,.52,1.02]],act:{act:'lift',move:'curl',z:.95,turn:180,out:true},draw(g,o){
    const {accent,frame}=g,w=wide(o,1.5),n=Math.round(w/.3);
    for(const s of pair)g.box(frame,s*(w/2-.03),.42,-.04,.06,.84,.44);
    for(const [y,k] of [[.3,1],[.72,.86]]){
      g.box(frame,0,y,0,w,.04,.42);g.box(accent,0,y,.215,w,.05,.012,{sides:'n'});
      spread(n,w-.1,(x,i)=>{
        const r=.1*k*(.86+.2*i/n);
        g.ball(i%2?C.pad:C.gray,x,y+.02+r*.92,0,r,{n:7,rows:3,flat:.95});
        g.path(C.pad,[[x-r*.6,y+.02+r*1.5,0],[x-r*.55,y+r*2.5,0],[x+r*.55,y+r*2.5,0],[x+r*.6,y+.02+r*1.5,0]],.013,{n:3})
      })
    }
  }},
  // A tree of weight plates.
  plates:{solid:()=>[[0,0,.66,.72,1.3]],draw(g){
    const {accent,frame}=g;
    g.box(frame,0,.05,0,.5,.07,.6);g.box(frame,0,.64,0,.08,1.2,.08);
    for(const s of pair)for(const [y,r,t] of [[.38,.225,.09],[.84,.18,.07],[1.15,.12,.05]]){
      g.rod(C.steel,[s*.04,y,0],[s*.26,y,0],.024);
      g.disc(C.pad,s*(.06+t/2),y,0,r,t,14);if(y<1)g.disc(s>0?accent:C.gray,s*(.08+t*1.25),y,0,r*.9,t*.5,14)
    }
  }},
  mat:{solid:o=>[[0,0,wide(o,.66),deep(o,1.86),high(o,.03)]],act:{act:'stretch',z:-.42,out:true},draw(g,o){
    const w=wide(o,.62),d=deep(o,1.8),h=high(o,FIT.mat.top);
    g.box(o.paint??(g.i%2?0x3d5f7c:C.pad),0,h/2,0,w,h,d,{sides:'news+'});
    if(!o.d)for(const s of pair)g.box(g.accent,0,h+.001,s*.84,w,.003,.03,{sides:'+'})
  }},
  ballrack:{solid:()=>[[0,0,1.5,.52,1.36]],draw(g,o){
    const {frame}=g;
    for(const s of pair){g.rod(frame,[s*.7,.03,-.2],[s*.7,1.3,-.05],.024);g.rod(frame,[s*.7,.03,.2],[s*.7,1.3,-.02],.024);g.rod(frame,[s*.7,.06,-.22],[s*.7,.06,.22],.024)}
    for(const y of [.3,.72,1.14]){
      for(const z of [-.085,.085])g.rod(frame,[-.7,y-.09,z],[.7,y-.09,z],.012,{n:4,long:3});
      spread(4,1.36,(x,i)=>g.ball(o.paint??(y<.5&&i%2?C.white:C.orange),x,y+.02,0,.12,{n:7,rows:4}))
    }
  }},
  // u, v is the middle of the rim. back: meters to the wall, or top: height
  // of the ceiling it hangs from, reach how far its braces lean back.
  hoop:{solid:()=>[],act:{act:'shoot',out:true},draw(g,o){
    const {frame}=g,Y=FIT.hoop.height,z=-.38,rim=0xd0501f,back=-(o.back??1.5),ring=(i,r,y,n=14)=>[r*Math.sin(i/n*TAU),y,r*Math.cos(i/n*TAU)];
    range(14,i=>g.rod(rim,ring(i,.235,Y),ring(i+1,.235,Y),.011,{n:4}));
    g.box(rim,0,Y-.01,-.3,.16,.05,.14);
    // Strings cross from the rim to a narrower mouth.
    range(10,i=>{for(const s of pair)g.path(C.net,[ring(i,.228,Y-.01,10),ring(i+s*.7,.165,Y-.22,10),ring(i+s*1.2,.14,Y-.42,10)],.0045,{n:3})});
    const box=(w,h,y,t)=>{for(const s of pair){g.box(C.white,0,y+s*(h-t)/2,z-.01,w,t,.03);g.box(C.white,s*(w-t)/2,y,z-.01,t,h-2*t,.03)}};
    box(1.83,1.07,3.45,.05);box(.61,.46,3.31,.045);
    if(o.board==='white')g.box(0xdedfdc,0,3.45,z-.016,1.74,.98,.014);else for(const q of [0,.02])g.pane(0,3.45,z-q,1.74,.98);
    g.box(frame,0,2.92,z-.02,1.83,.07,.06);
    if(o.top){
      for(const s of pair){g.rod(frame,[s*.45,3.0,z-.08],[s*.45,o.top,-1.1],.045,{n:5,long:2});g.rod(frame,[s*.45,3.3,z-.15],[s*.45,o.top,-(o.reach??3.2)],.03,{n:4,long:2})}
      for(const y of [3.0,3.9])g.rod(frame,[-.45,y,z-.08-.12*(y-3)],[.45,y,z-.08-.12*(y-3)],.035)
    }else{
      for(const s of pair){g.rod(frame,[s*.5,3.1,z-.05],[s*.5,3.1,back],.03);g.rod(frame,[s*.5,3.85,z-.05],[s*.5,3.85,back],.03);g.rod(frame,[s*.5,3.1,back],[s*.5,3.85,z-.05],.02,{n:4})}
      g.box(frame,0,3.45,back+.02,1.2,1.0,.04)
    }
  }},
  // rows, w length, d and h in all. Spectators look along yaw. aisles: number of stairs.
  bleacher:{solid(o){const n=o.rows||5;return [[0,0,wide(o,8)+.02,deep(o,n*.66)+.02,high(o,n*.38)+.42]]},draw(g,o){
    const n=o.rows||5,w=wide(o,8),D=deep(o,n*.66),H=high(o,n*.38),t=D/n,u=H/n,paint=g.accent,base=o.frame??C.gray;
    const aisles=range(o.aisles??Math.floor(w/9),i=>w*((i+.5)/Math.max(1,o.aisles??Math.floor(w/9))-.5)),seats=[];
    let from=-w/2;for(const a of [...aisles,1e3]){const to=Math.min(w/2,a-.6);if(to>from)seats.push([(from+to)/2,to-from-.04]);from=a+.6}
    for(let i=0;i<n;i++){
      const y=u*(i+1)-.38*(u>.3),z=D/2-t*(i+.5),low=Math.max(.1,y);
      // Foot boards, the seat above them and dark gaps below it.
      g.box(0x9a9ea3,0,low-.04,z,w,.08,t,{sides:'n+'});g.box(base,0,low/2-.04,z+t/2-.02,w,Math.max(.02,low-.08),.02,{sides:'n'});
      for(const [x,l] of seats){g.box(paint,x,low+.4,z-t/2+.2,l,.06,.36,{sides:'news+'});g.box(C.pad,x,low+.18,z-t/2+.12,l,.36,.03,{sides:'n'})}
      for(const a of aisles)if(i<n-1){g.box(C.gray,a,low+u/4,z-t/2+.14,1.1,u/2,.28,{sides:'news+'});g.box(0xe6c34a,a,low+u/2+.002,z-t/2+.27,1.1,.004,.03,{sides:'+'})}
      for(const s of pair)g.box(base,s*(w/2-.01),low/2,z,.02,low,t,{sides:'ew'})
    }
    g.box(base,0,(H+.3)/2,-D/2+.02,w,H+.3,.03,{sides:'ns'});
    if(o.rail!==false)for(const s of pair)g.path(C.steel,[[s*(w/2-.04),.1+H*.1,D/2-.1],[s*(w/2-.04),Math.min(H+.35,1.6+H*.1),D/2-.1],[s*(w/2-.04),H+.4,-D/2+.06]],.02)
  }},
  // y is the middle of the board. text, sub, or the score of a game.
  scoreboard:{y:4.5,solid:()=>[],draw(g,o){
    const w=wide(o,3),h=high(o,1.5),red='#ff4a38',amber='#ffc24a';
    g.box(C.pad,0,0,-.08,w+.1,h+.1,.16,{sides:'news+-'});
    g.glow(1,()=>g.sign(0,0,.006,w,h,o.text?{bg:'#131417',...o}:{bg:'#131417',px:120,draw(c,W,H){
      const put=(text,x,y,size,color,font='700')=>{c.fillStyle=color;c.font=`${font} ${size*H}px "DM Sans Variable",sans-serif`;c.textAlign='center';c.textBaseline='middle';c.fillText(text,x*W,y*H,W*.3)};
      put('HOME',.2,.17,.15,'#ffffff');put('GUEST',.8,.17,.15,'#ffffff');put(o.score?.[0]??'42',.2,.48,.42,red);put(o.score?.[1]??'38',.8,.48,.42,red);
      put(o.time??'7:25',.5,.3,.3,amber);put('PERIOD',.5,.6,.11,'#ffffff');put(o.period??'2',.5,.8,.24,amber);
      c.fillStyle='#a81d2a';c.fillRect(0,H*.95,W,H*.05)
    }}))
  }},
  // A counter. look:'wood' or 'white'. tall:true is a bar.
  desk:{solid:o=>[[0,0,wide(o,2.4)+.1,deep(o,.8)+.1,high(o,1.08)+(o.screens===0?0:.42)]],act:{act:'talk',z:-.95,out:true},draw(g,o){
    const w=wide(o,2.4),d=deep(o,.8),h=high(o,1.08),mat=o.look==='white'?undefined:'wood';
    g.box(C.pad,0,.05,-.03,w-.1,.1,d-.12,{sides:'news'});
    g.box(mat?C.wood+0x282018:C.white,0,(h+.06)/2,0,w,h-.14,d,{mat,sides:'news'});
    g.box(g.accent,0,h-.12,d/2+.004,w,.06,.012,{sides:'n+-'});
    g.box(C.white,0,h-.025,0,w+.08,.05,d+.08);
    const n=o.screens??Math.max(1,Math.round(w/3));
    spread(n,w,x=>{g.box(C.pad,x,h+.01,-.12,.22,.015,.16);g.box(C.pad,x,h+.08,-.1,.04,.14,.03);g.box(C.pad,x,h+.25,-.1,.52,.32,.03);g.display(x,h+.25,-.12,.48,.28)})
  }},
  // A post of an entrance. The wings between two posts stand open, so visitors
  // pass. The row runs across the way.
  gate:{solid:()=>[[0,0,.2,1.36,1.06]],draw(g){
    const {accent}=g;
    g.box(C.steel,0,.5,0,.14,.9,1.3);g.box(C.pad,0,.975,0,.16,.05,1.32);g.box(C.pad,0,.03,0,.18,.06,1.34);
    g.glow(1.2,()=>{g.box(0x58d68a,0,1.002,.48,.07,.004,.16,{sides:'+'});for(const s of pair)g.box(0x58d68a,0,.7,s*.652,.03,.2,.004,{sides:s>0?'n':'s'})});
    g.box(accent,0,1.003,-.35,.1,.005,.2,{sides:'+'});
    for(const s of pair)if(s<0?g.i:g.i<g.n-1)g.box(0xb9d3d8,s*.078,.62,0,.012,.7,.5,{sides:'news+'})
  }},
  // cols doors across and tiers high.
  locker:{solid:o=>[[0,0,wide(o,1.8)+.02,deep(o,.45)+.04,high(o,1.8)+.02]],draw(g,o){
    const w=wide(o,1.8),d=deep(o,.45),h=high(o,1.8),tiers=o.tiers??2,cols=o.cols??Math.max(1,Math.round(w/(tiers>2?.38:.3))),cw=w/cols,ch=(h-.1)/tiers,paint=o.paint??C.frame;
    g.box(C.pad,0,h/2,-.01,w,h,d-.02);
    spread(cols,w,x=>{for(let j=0;j<tiers;j++){
      const y=.08+ch*(j+.5);
      g.box(paint,x,y,d/2-.006,cw-.018,ch-.018,.022,{sides:'news+'});
      g.box(C.steel,x+cw*.32,y,d/2+.01,.02,.09,.014,{sides:'new+'});
      if(tiers<3)g.box(C.pad,x,y+ch*.36,d/2+.006,cw*.5,.012,.004,{sides:'n'})
    }});
    g.box(g.accent,0,h-.012,d/2-.004,w,.024,.02,{sides:'n+'})
  }},
  // A bench to sit on.
  seat:{solid:o=>[[0,0,wide(o,1.5)+.02,deep(o,.42)+.02,.5]],draw(g,o){
    const w=wide(o,1.5),d=deep(o,.4);
    for(let i=0;i<3;i++)g.box(o.paint??C.wood,0,.43,d*((i+.5)/3-.5),w,.05,d/3-.015);
    for(const x of [-w/2+.2,...w>2.4?[0]:none,w/2-.2]){g.box(C.frame,x,.385,0,.06,.04,d-.04);for(const s of pair)g.box(C.frame,x,.19,s*(d/2-.06),.05,.36,.05)}
  }},
  sofa:{solid:o=>[[0,0,wide(o,1.9)+.02,.88,.84]],draw(g,o){
    const w=wide(o,1.9),n=Math.max(1,Math.round((w-.3)/.75)),paint=o.paint??0x6b7078,soft=o.soft??0x7f858d;
    g.box(paint,0,.24,0,w,.24,.84);g.box(paint,0,.55,-.34,w,.52,.17);
    for(const s of pair){g.box(paint,s*(w/2-.07),.43,.03,.14,.38,.78);for(const z of pair)g.box(C.pad,s*(w/2-.12),.06,z*.34,.05,.12,.05)}
    spread(n,w-.3,x=>{const c=(w-.3)/n-.015;g.box(soft,x,.42,.07,c,.13,.66,{sides:'news+'});g.tip(soft,x,.64,-.2,c,.13,.38,-76)});
    g.box(g.accent,w/2-.38,.6,-.08,.36,.34,.1,{turn:12})
  }},
  lounge:{solid:()=>[[0,0,.84,.84,.9]],draw(g,o){
    const paint=o.paint??(g.i%2?g.accent:0x6b7078);
    g.box(paint,0,.36,.04,.56,.16,.62);g.tip(paint,0,.62,-.27,.56,.13,.56,-74);
    for(const s of pair){
      g.box(paint,s*.34,.42,0,.1,.34,.72);g.box(C.wood,s*.34,.605,.02,.1,.03,.7);
      for(const z of [-.3,.32])g.rod(C.wood,[s*.3,.28,z*.9],[s*.34,0,z*1.1],.022,{r2:.014})
    }
  }},
  // Round table with 2 to 4 chairs.
  cafe:{solid:o=>{const n=o.chairs??3;return [[0,0,.84,.84,.78],...range(n,i=>{const a=TAU*(i+.5)/n;return [.74*Math.sin(a),.74*Math.cos(a),.56,.56,.88]})]},draw(g,o){
    const n=o.chairs??3;
    g.rod(C.white,[0,.72,0],[0,.75,0],.4,{n:20,caps:true});g.rod(C.frame,[0,.03,0],[0,.72,0],.035,{n:6});g.rod(C.frame,[0,0,0],[0,.03,0],.24,{n:14,caps:true});
    range(n,i=>{
      const a=TAU*(i+.5)/n,s=Math.sin(a),c=Math.cos(a),turn=a/RAD,p=(x,y,z)=>[.74*s+x*c+z*s,y,.74*c-x*s+z*c],paint=o.paint??g.accent;
      g.box(paint,...p(0,.45,0),.4,.04,.4,{turn});g.box(paint,...p(0,.7,.19),.38,.28,.025,{turn});
      for(const x of pair){g.rod(C.steel,p(x*.17,.43,-.16),p(x*.2,0,-.19),.012,{n:4});g.rod(C.steel,p(x*.17,.84,.2),p(x*.19,0,.19),.012,{n:4})}
    })
  }},
  // Trash and recycling side by side.
  bin:{solid:()=>[[0,0,1.0,.54,1.12]],draw(g){
    for(const [s,paint] of [[-1,C.gray],[1,0x1f5f9e]]){
      const x=s*.245;
      g.box(C.frame,x,.45,0,.46,.9,.48);g.box(paint,x,.93,0,.47,.07,.49);
      g.rod(C.belt,[x,.966,0],[x,.968,0],.11,{n:12,caps:true});
      g.box(paint,x,.55,.242,.34,.5,.006,{sides:'n'});g.box(C.white,x,.66,.247,.16,.16,.004,{sides:'n'});
      g.box(paint,x,.66,.25,.08,.08,.004,{sides:'n'})
    }
  }},
  // Drinking fountain with a bottle filler. Its back is against the wall.
  fountain:{solid:()=>[[0,0,1.02,.5,1.6]],draw(g){
    g.box(C.steel,0,1.0,-.2,.5,1.1,.08);g.box(C.pad,0,1.22,-.155,.3,.36,.012,{sides:'n'});
    g.glow(1.1,()=>g.box(0x58c8e6,.0,1.47,-.155,.16,.05,.01,{sides:'n'}));
    for(const [x,y] of [[-.26,.86],[.26,.76]]){
      g.box(C.steel,x,y-.08,.0,.46,.16,.42);g.box(C.gray,x,y+.002,.02,.36,.006,.3,{sides:'+'});
      g.path(C.white,[[x-.12,y,-.08],[x-.12,y+.06,-.06],[x-.09,y+.07,-.02]],.012);
      g.box(C.pad,x,y-.08,.213,.14,.05,.008,{sides:'n'});g.box(C.gray,x,y-.28,-.08,.3,.26,.26)
    }
  }},
  // look:'tall' for upright leaves. w makes it a long planter.
  plant:{solid:o=>[[0,0,wide(o,.84)+.06,deep(o,.84)+.06,1.75]],draw(g,o){
    const w=wide(o,.44),d=deep(o,.44),h=high(o,.46),top=1.2,long=w>.9,round=!o.w&&!o.d,n=round?16:Math.min(60,Math.round(w*14));
    if(round){g.rod(o.paint??C.frame,[0,0,0],[0,h,0],.16,{n:12,r2:.22});g.rod(0x2b2018,[0,h-.05,0],[0,h-.04,0],.21,{n:12,caps:true})}
    else{g.box(o.paint??C.frame,0,h/2,0,w,h,d);g.box(0x2b2018,0,h+.004,0,w-.06,.008,d-.06,{sides:'+'})}
    range(n,i=>{
      const a=i*2.399,r=.05+.1*chance(5,i),x=round?r*Math.sin(a):w*((i+.5)/n-.5)*.9,z=round?r*Math.cos(a):(chance(7,i)-.5)*(d-.16);
      const tall=(top-h*.2)*(.6+.5*chance(9,i))*.9,lean=(o.look==='tall'||!round?.07:.2)*(1+chance(3,i)),q=[x+lean*.4*Math.sin(a),h-.04+tall*.6,z+lean*.4*Math.cos(a)],e=[x+lean*Math.sin(a),h-.04+tall*(o.look==='tall'?1:.86),z+lean*Math.cos(a)];
      const paint=[C.leaf,0x578a45,0x2f5a31,0x6c9a4c][i%4];
      g.rod(paint,[x,h-.04,z],q,.012,{n:3,r2:.034});g.rod(paint,q,e,.034,{n:3,r2:.002})
    })
  }},
  // Hockey goal: u, v is the middle of the goal line. w, h, d for others.
  goal:{solid(o){const w=wide(o,1.83)+.14,d=deep(o,1.1);return [[0,-d/2,w,d+.12,Math.min(2.5,high(o,1.22)+.06)]]},draw(g,o){
    const w=wide(o,1.83),h=high(o,1.22),d=deep(o,1.1),x=w/2,t=d*.5,r=.03,paint=o.paint??0xc62430,N=[C.net,{n:3,long:9}];
    g.path(paint,[[-x,0,0],[-x,h,0],[x,h,0],[x,0,0]],r,{n:6});
    for(const s of pair)g.path(paint,[[s*x,h,0],[s*x*.9,h-.05,-t],[s*x*.8,.03,-d],[s*x,.03,0]],r*.7);
    g.rod(paint,[-x*.8,.03,-d],[x*.8,.03,-d],r*.7);g.rod(C.white,[-x*.9,h-.05,-t],[x*.9,h-.05,-t],.02);
    const back=(u,k)=>[u*x*(.9-.1*k),h-.05-(h-.08)*k,-t-(d-t)*k];
    const m=Math.round(w/.16),l=Math.round(h/.16);
    range(m+1,i=>{const u=2*i/m-1;g.rod(N[0],back(u,0),back(u,1),.005,N[1]);if(i%2)g.rod(N[0],[u*x,h,0],[u*x*.9,h-.05,-t],.005,N[1])});
    for(let j=1;j<l;j++){const k=j/l;g.rod(N[0],back(-1,k),back(1,k),.005,N[1]);for(const s of pair)g.rod(N[0],back(s,k),[s*x,h*(1-k),0],.005,N[1])}
    for(const s of pair)for(const q of [.33,.66])g.rod(N[0],[s*x*(1-.1*q),h-.05*q,-t*q],[s*x*(1-.2*q),.03,-d*q],.005,N[1]);
    for(const q of [.35,.7])g.rod(N[0],[-x*(1-.1*q),h-.05*q,-t*q],[x*(1-.1*q),h-.05*q,-t*q],.005,N[1])
  }},
  // At the edge of a pool. Swimmers climb out against yaw.
  ladder:{solid:()=>[[0,-.16,.66,.62,1.0]],draw(g){
    for(const s of pair)g.path(C.steel,[[s*.26,0,-.42],[s*.26,.72,-.36],[s*.26,.9,-.2],[s*.26,.9,0],[s*.26,.66,.1],[s*.26,-1.3,.12]],.022,{n:7});
    for(const y of [-.25,-.55,-.85,-1.15])g.box(C.white,0,y,.12,.5,.03,.09)
  }},
  // The swimmer dives along yaw. text is the lane number.
  block:{solid:()=>[[0,-.05,.66,.94,.94]],draw(g,o){
    const {accent}=g;
    g.box(C.white,0,.3,-.06,.46,.58,.5);g.tip(accent,0,.66,0,.6,.07,.76,-9);g.tip(C.pad,0,.703,0,.54,.01,.66,-9);
    g.tip(C.pad,0,.79,-.24,.5,.05,.14,24);g.box(C.gray,0,.2,-.38,.44,.05,.2);for(const s of pair)g.box(C.gray,s*.2,.1,-.38,.04,.2,.18);
    g.rod(C.steel,[-.22,.52,.26],[.22,.52,.26],.016);for(const s of pair)g.rod(C.steel,[s*.22,.52,.26],[s*.22,.6,.16],.016);
    g.box(accent,0,.3,.194,.26,.3,.006,{sides:'n'});range(1+((o.first??1)+g.i-1)%4,i=>g.box(C.white,-.09+.06*i,.3,.199,.025,.18,.004,{sides:'n'}))
  }},
  guard:{solid:()=>[[0,0,.96,1.3,2.5]],draw(g){
    const {accent}=g;
    for(const s of pair){
      g.rod(C.white,[s*.42,0,.55],[s*.34,1.55,.2],.03,{n:6});g.rod(C.white,[s*.42,0,-.58],[s*.34,1.55,-.3],.03,{n:6});
      g.rod(C.white,[s*.39,.5,.43],[s*.39,.5,-.5],.022);g.path(C.white,[[s*.34,1.55,.2],[s*.34,1.82,.2],[s*.34,1.85,-.28]],.024);
    }
    for(const [y,z] of [[.35,.47],[.7,.39],[1.05,.31]])g.box(C.gray,0,y,z,.74,.035,.12);
    g.box(accent,0,1.55,-.05,.62,.06,.5);g.tip(accent,0,1.95,-.34,.62,.05,.7,-80);g.box(C.gray,0,1.18,.38,.66,.03,.22);
    g.box(C.white,0,2.06,-.29,.2,.06,.012,{sides:'n'});g.box(C.white,0,2.06,-.289,.06,.2,.012,{sides:'n'});
    for(const s of pair)g.rod(C.white,[s*.28,1.5,-.3],[s*.28,2.3,-.42],.02);
    g.rod(0xd33a2c,[-.3,1.4,.33],[.3,1.4,.33],.06,{n:8,caps:true})
  }},
  bag:{solid:()=>[[0,0,.44,.44,1.9]],draw(g,o){
    g.rod(C.pad,[0,.5,0],[0,1.75,0],.18,{n:12,caps:true});g.rod(g.accent,[0,1.35,0],[0,1.5,0],.184,{n:12});g.rod(g.accent,[0,.5,0],[0,.6,0],.184,{n:12});
    range(4,i=>g.rod(C.steel,[.16*Math.cos(i*TAU/4),1.75,.16*Math.sin(i*TAU/4)],[0,2.1,0],.008,{n:3}));
    g.rod(C.steel,[0,2.1,0],[0,o.top??2.9,0],.012,{n:4});g.box(C.frame,0,(o.top??2.9)-.04,0,Math.min(2.4,g.gap),.09,.09)
  }},
  // Frame of bars to stretch on.
  cage:{solid:()=>[[0,0,1.5,1.5,2.2]],draw(g){
    for(const a of pair)for(const b of pair)g.rod(g.frame,[a*.7,0,b*.7],[a*.45,2.1,b*.45],.035,{n:6});
    for(const [y,k] of [[.35,.66],[.75,.61],[1.15,.56],[1.55,.52],[1.95,.47]])for(const s of pair){g.rod(y>1?g.accent:C.gray,[-k,y,s*k],[k,y,s*k],.022);g.rod(C.gray,[s*k,y+.1,-k],[s*k,y+.1,k],.022)}
    g.box(C.pad,0,.45,0,.6,.06,.34);g.box(C.pad,0,1.2,.3,.5,.3,.06)
  }},
  sled:{solid:()=>[[0,0,.84,1.3,1.16]],draw(g){
    for(const s of pair){g.box(g.frame,s*.34,.05,0,.08,.07,1.2);g.rod(C.steel,[s*.3,.1,.42],[s*.3,1.12,.42],.028,{n:6});g.rod(C.steel,[s*.3,.1,-.42],[s*.3,.8,-.42],.028,{n:6})}
    for(const z of [-.42,.1,.42])g.box(g.frame,0,.11,z,.68,.06,.08);
    g.rod(C.steel,[0,.1,.1],[0,.6,.1],.024);for(const [y,r,p] of [[.17,.225,C.pad],[.23,.225,g.accent],[.29,.18,C.pad]])g.rod(p,[0,y-.025,.1],[0,y+.025,.1],r,{n:14,caps:true})
  }},
  // Seat that lowers someone into the pool, over the edge ahead.
  lift:{solid:()=>[[0,0,.8,1.3,1.6]],draw(g){
    g.box(C.white,0,.12,-.3,.56,.22,.6);g.rod(C.white,[0,.2,-.3],[0,1.3,-.3],.05,{n:8});g.rod(C.white,[0,1.3,-.3],[0,1.5,.3],.04,{n:6});
    g.rod(C.steel,[0,1.5,.3],[0,.95,.36],.022);g.box(g.accent,0,.5,.34,.44,.06,.42);g.box(g.accent,0,.78,.14,.44,.5,.05);
    for(const s of pair){g.rod(C.steel,[s*.24,.7,.16],[s*.24,.7,.5],.016);g.rod(C.steel,[s*.18,.48,.5],[s*.18,.12,.58],.014)}
    g.box(C.white,0,.1,.58,.42,.03,.14);g.box(C.pad,0,1.05,-.22,.2,.3,.1)
  }},
  // w across, d along yaw toward the water, its tip at the far end.
  springboard:{solid:o=>[[0,0,.96,deep(o,4.8)+.1,1.96]],draw(g,o){
    const d=deep(o,4.8),y=o.h??1;
    g.box(0xd8ecf2,0,y,0,.5,.05,d);g.box(C.white,0,y+.027,.2,.44,.004,d-.8,{sides:'+'});
    g.box(C.white,0,(y-.1)/2,-d*.42,.6,y-.1,.5);g.box(C.white,0,(y-.14)/2,-d*.1,.6,y-.14,.6);g.rod(g.accent,[-.34,y-.07,-d*.1],[.34,y-.07,-d*.1],.07,{n:10,caps:true});
    for(const s of pair){g.path(C.steel,[[s*.4,0,-d/2+.1],[s*.4,y+.9,-d/2+.1],[s*.4,y+.9,-.1],[s*.4,0,-.1]],.022,{n:6});g.rod(C.steel,[s*.4,y+.45,-d/2+.1],[s*.4,y+.45,-.1],.016)}
    for(let k=1;k<y/.25;k++)g.box(C.gray,0,k*.25,-d/2+.07,.7,.03,.12)
  }},
  // Lifting platform.
  platform:{solid:o=>[[0,0,wide(o,2.4),deep(o,2.4),.06]],draw(g,o){
    const w=wide(o,2.4),d=deep(o,2.4),s=Math.min(.6,w/4);
    g.box(C.wood,0,.025,0,w-2*s,.05,d);for(const q of pair)g.box(C.pad,q*(w-s)/2,.026,0,s,.052,d)
  }},
  // Boards at 5, 7.5 and 10 m. They reach along yaw over the water.
  tower:{solid:o=>[[0,-deep(o,8)/4,wide(o,7),deep(o,8)/2,high(o,10)]],draw(g,o){
    const w=wide(o,7),d=deep(o,8),h=high(o,10),deck=[[h,0,2.8],[h*.75,-w/2+1.1,2],[h*.5,w/2-1.1,2]];
    for(const x of [-1.5,1.5])for(const z of [-d/2+.4,-.4])g.box(C.white,x,h/2,z,.5,h,.5,{sides:'news'});
    for(const [y,x,b] of deck){
      g.box(C.white,x,y-.14,0,b,.28,d);g.box(g.accent,x,y-.14,d/2+.005,b,.28,.01,{sides:'n'});
      for(const s of pair)for(const k of [.5,1.05])g.rod(C.steel,[x+s*(b/2-.05),y+k,-d/2],[x+s*(b/2-.05),y+k,d/2-.8],.025,{long:3});
      if(x)g.box(C.white,x/2,y-.3,-d/4,Math.abs(x),.3,1.4)
    }
    g.box(g.accent,0,h/2,-d/2+.1,2.6,h,.08)
  }},
  // Net between courts: w long, h high, across yaw.
  curtain:{solid:o=>[[0,0,wide(o,8),.12,high(o,6)]],draw(g,o){
    const w=wide(o,8),h=high(o,6),low=Math.min(2.4,h*.4);
    g.box(o.paint??0x7c8188,0,low/2+.03,0,w,low-.02,.03);g.pane(0,(h+low)/2,0,w,h-low,0xffffff);
    spread(Math.round(w/.5),w,x=>g.rod(C.net,[x,low,0],[x,h,0],.005,{n:3,long:9}));
    range(Math.round((h-low)/.5),i=>g.rod(C.net,[-w/2,low+.5*(i+1),0],[w/2,low+.5*(i+1),0],.005,{n:3,long:9}));
    g.rod(C.frame,[-w/2,h,0],[w/2,h,0],.04,{n:6,long:3})
  }},
  // Wall pads and a mirror: flat things of w by h.
  pads:{solid:o=>[[0,0,wide(o,6),.1,high(o,2)+.06]],draw(g,o){
    const w=wide(o,6),h=high(o,1.9);spread(Math.round(w/.6),w,x=>g.box(o.paint??g.accent,x,h/2+.1,0,w/Math.round(w/.6)-.015,h-.08,.07,{sides:'news+'}))
  }},
  mirror:{solid:o=>[[0,0,wide(o,3),.06,high(o,2)+.3]],draw(g,o){
    const w=wide(o,3),h=high(o,2),n=Math.max(1,Math.round(w/1.2));
    g.box(C.frame,0,.2+h/2,-.005,w,h,.02);spread(n,w,x=>{g.box(0xb9c4c8,x,.2+h/2,.008,w/n-.02,h-.03,.006,{sides:'n'})})
  }}
};
// Kinds of the same machine.
const ALIAS={'spin-bike':['bike',{spin:true}],'curved-treadmill':['treadmill',{curved:true}],smith:['rack',{smith:true,platform:false}],
  crank:['rower'],fitbench:['bench',{tilt:true}]};
export const GEAR=[...Object.keys(TYPES),...Object.keys(ALIAS)];

// Alias and defaults filled in. Plain numbers of a plan (size) work too.
function read(row){
  const [type,more]=ALIAS[row.type]||[row.type],T=TYPES[type];
  if(!T)throw Error('Unknown gear '+row.type);
  return {...more,...row,type,T,y:row.y??T.y??0}
}
/** Every piece of a row: {u,v,yaw,i,n,gap}. items:[[u,v,yaw],...] places them one by one. */
export function gearPlaces(row){
  const {u=0,v=0,yaw=0,n=1,pitch=1.2,along,items}=row,a=yaw*RAD,d=along?[Math.sin(a),-Math.cos(a)]:[Math.cos(a),Math.sin(a)];
  const list=items?items.map(([u,v,turn=yaw])=>({u,v,yaw:turn})):range(n,i=>({u:u+d[0]*pitch*(i-(n-1)/2),v:v+d[1]*pitch*(i-(n-1)/2),yaw}));
  return list.map((p,i)=>{
    const near=[i-1,i+1].map(j=>list[j]).filter(Boolean).map(q=>Math.hypot(q.u-p.u,q.v-p.v));
    return {...p,i,n:list.length,gap:along&&!items||!near.length?9:Math.min(...near)}
  })
}
// Who uses which piece. The same for the picture, the solids and the people.
function users(o,list){
  const out=new Map(),{act,T}=o;
  if(!act||!T.act)return out;
  const {fraction=.4,seed=1}=act,rule=i=>typeof T.act==='function'?T.act(o,i):T.act;
  const order=list.map((_,i)=>i).sort((a,b)=>chance(seed,a)-chance(seed,b)),want=Math.round(fraction*list.length);
  for(const i of order){
    if(out.size>=want)break;
    const r=rule(i);
    // Two long bars side by side need a free rack between them.
    if(r.apart&&[...out.keys()].some(j=>Math.hypot(list[j].u-list[i].u,list[j].v-list[i].v)<r.apart))continue;
    out.set(i,r)
  }
  return out
}
const local=(p,x,z)=>{const a=p.yaw*RAD;return [p.u+x*Math.cos(a)+z*Math.sin(a),p.v+x*Math.sin(a)-z*Math.cos(a)]};
// Where the user stands, and where they look.
function spot(o,p,r){
  if(o.type!=='hoop')return {at:local(p,0,r.z),yaw:p.yaw+(r.turn||0)};
  // Shooters spread in front of the rim.
  const turn=70*(chance(o.act.seed||1,p.i+90)-.5),a=turn*RAD,d=FIT.hoop.ahead;
  return {at:local(p,d*Math.sin(a),d*Math.cos(a)),yaw:p.yaw+turn+180}
}

/** Obstacles for plan.solids: every piece, and whoever stands beside one. */
export function gearSolids(rows){
  return rows.flatMap(row=>{
    const o=read(row),list=gearPlaces(o),busy=users(o,list),{level=0}=o;
    return list.flatMap(p=>{
      const out=o.T.solid(o).map(([x,z,w,d,h,y=0])=>{const [u,v]=local(p,x,z);return {u,v,w,d,h,turn:p.yaw,level,y:o.y+y}}),r=busy.get(p.i);
      if(r?.out){const {at:[u,v],yaw}=spot(o,p,r);out.push(r.act==='stretch'?{u:p.u,v:p.v,w:.6,d:1.7,h:1,turn:yaw,level,y:o.y}:{u,v,w:r.move?1:.6,d:.6,h:1.8,turn:yaw,level,y:o.y})}
      return out
    })
  })
}
/** Call it in furnish(b). Everything joins the meshes of its zone. */
export function drawGear(b,rows){
  const g=new Pen(b);
  for(const row of rows){
    const o=read(row),list=gearPlaces(o),busy=users(o,list);
    b.in(o.zone,o.level);
    Object.assign(g,{accent:o.accent??C.red,frame:o.frame??C.frame});
    for(const p of list){g.busy=busy.get(p.i);o.T.draw(g.set(p,o.y),o)}
  }
}
/** People on the machines: pass them through onPlan(walk,...) of venue-people.js. */
export function gearMovers(rows){
  return rows.flatMap((row,k)=>{
    const o=read(row),list=gearPlaces(o);
    return [...users(o,list)].sort((a,b)=>a[0]-b[0]).map(([i,r])=>{
      const {act,move}=r;
      return {act,...move&&{move},...spot(o,list[i],r),level:o.level||0,seed:(o.act.seed||1)*37+k*11+i*5}
    })
  })
}

// Places to sit, [x, height, z] in the axes of a piece. Where a visitor can
// reach the front, a seat lies near its edge.
const SEATS={
  sofa:o=>{const w=wide(o,1.9),n=Math.max(1,Math.round((w-.3)/.75));return range(n,i=>[(w-.3)*((i+.5)/n-.5),.485,.2])},
  lounge:()=>[[0,.44,.16]],
  seat:o=>{const w=wide(o,1.5),n=Math.max(1,Math.floor(w/.62));return range(n,i=>[w*((i+.5)/n-.5),.455,0])},
  // Turned to the middle of the table. The fourth number is that turn.
  cafe:o=>{const n=o.chairs??3;return range(n,i=>{const a=TAU*(i+.5)/n;return [.74*Math.sin(a),.47,.74*Math.cos(a),a/RAD+180]})},
  // The first row, clear of the stairs.
  bleacher:o=>{
    const w=wide(o,8),n=o.rows||5,t=deep(o,n*.66)/n,y=Math.max(.1,high(o,n*.38)/n-.38*(high(o,n*.38)/n>.3))+.43,k=o.aisles??Math.floor(w/9);
    return range(Math.floor(w/.7),i=>[w*((i+.5)/Math.floor(w/.7)-.5),y,deep(o,n*.66)/2-Math.min(.3,t/2)]).filter(([x])=>!range(k,i=>w*((i+.5)/k-.5)).some(a=>Math.abs(x-a)<.95))
  }
};
/** Every place to sit in these rows: {u,v,y,yaw,level,type}. y counts from the floor of its level. */
export function gearSeats(rows){
  return rows.flatMap(row=>{
    const o=read(row);
    return SEATS[o.type]?gearPlaces(o).flatMap(p=>SEATS[o.type](o).map(([x,y,z,turn=0])=>{const [u,v]=local(p,x,z);return {u,v,y:o.y+y,foot:o.y,yaw:p.yaw+turn,level:o.level||0,type:o.type}})):[]
  })
}
