/** University Avenue Corridor Realism Pass:
 * Authentic stepped building massing, masonry articulation, and recognizable
 * UW–Madison student storefronts from Charter/Park St and East Campus Mall
 * through Lake St, Hawthorne Ct, Frances St, Gilman St, and Bassett/Gorham.
 *
 * Strictly stays off State Street 600–300 blocks and the Frances/State corner.
 * Every awning/canopy maintains >= 2.65 m clear pedestrian headroom above the
 * highest sidewalk grade along its span and sits strictly below the sign fascia
 * (awningTop <= signBot - 0.05 m) so zero letters are ever occluded.
 * Uses only existing Batch material tiles for 100% WebGPU + WebGL 2 parity. */
import {shade} from './mesh.js';
import {streetBuilding,entrance,lettering,address,course,bladeSign,signLamps} from './street-kit.js';
import {facade,face,blade,belt,glazing,recess,doors,shelf,threshold} from './landmark-corridor-kit.js';
import {leafDoor} from './landmark-kit.js';
import {streetFrontages} from './building-reveals.js';
import {academicDoors} from './directory-doors.js';
import {rises} from './district-roofs.js';
import {upperFloors} from './district-rises.js';
import {finishes,paint} from './street-finishes.js';
import {
  STREET_BRICK,CUT_STONE,ENAMEL,GLASS,IRON_SASH,PAINTED_SASH,
  BRONZE,OAK,MILK_GLASS,PANELS,SIDING,GRANITE,DENTIL
} from './landmark-surfaces.js';

const B=STREET_BRICK,S=CUT_STONE,P=PANELS,W=PAINTED_SASH,I=IRON_SASH,SI=SIDING;
const WALL_TILES={brick:B,fieldstone:9,stone:S,concrete:S,panel:P,stucco:SI,clapboard:SI,shingle:SI};

const ink=0x222528,charcoal=0x31353a,cream=0xf5eee0,ivory=0xe6ddc8;
const limestone=0xd5c9b0,stone=0xc6b89c,granite=0x6f6b64,oak=0x825738;
const warmGlow=0xffe4ad,amberGlow=0xffcf7a,brass=0xc89a52;

const bay=(p,w,h=1.55,y=.86,o)=>({p,w,h,y,...o});

/** Exact surveyed finish tile + tint for buildings listed in street-finishes.js. */
function finWall(id,fallbackTile,fallbackTint){
  const seen=finishes.get(id);
  if(!seen)return [fallbackTile,fallbackTint];
  return [WALL_TILES[seen.wall],paint(id,seen.wall,seen.color)]
}

/** Maximum sidewalk grade across [l, r] on the current wall (relative to b[3]). */
function spanGrade(level,l,r){
  return Math.max(level(l),level((l+r)/2),level(r))
}

/** Record awning/canopy/sign clearance metrics when requested by verification tests. */
function recordClearance(m,entry){
  if(m.uaveMetrics)m.uaveMetrics.push(entry)
}

/** Warm architectural recessed window soffit strip (no comical window props). */
function soffitGlow(m,l,r,head,back,tint=warmGlow){
  if(m.buildingLod===2||r-l<.6)return;
  const z=m.buildingLod?back+.015:back+.06;
  m.panel((l+r)/2,head-.065,z,Math.max(.3,r-l-.24),.085,tint,MILK_GLASS)
}

/** Sleek cantilevered metal storefront canopy strictly below the sign band. */
function flatCanopy(m,l,r,gMax,signBot,depth,tint,accent,meta){
  if(r-l<.9)return null;
  const thick=.20;
  const bottom=Math.max(gMax+2.72,Math.min(signBot-.08-thick,gMax+2.82));
  const top=bottom+thick;
  if(top>signBot-.05)return null;
  if(m.buildingLod<2){
    m.box((l+r)/2,(bottom+top)/2,depth/2+.02,r-l,thick,depth,tint,ENAMEL);
    if(accent)face(m,l+.02,r-.02,bottom+.025,top-.025,accent,ENAMEL,depth+.032);
    if(!m.buildingLod){
      // Subtle recessed warm soffit downlights.
      const n=Math.max(1,Math.min(4,Math.round((r-l)/2.5)));
      for(let i=0;i<n;i++){
        const u=l+(r-l)*(i+.5)/n;
        shelf(m,u-.11,u+.11,bottom-.008,depth*.34,depth*.66,warmGlow,false,MILK_GLASS)
      }
    }
  }
  recordClearance(m,{kind:'canopy',l,r,gMax,bottom,top,signBot,...meta});
  return {bottom,top}
}

/** Sloped architectural fabric awning guaranteed >= 2.68 m clear and below signBot. */
function slopedAwning(m,l,r,gMax,signBot,depth,c1,c2,meta){
  if(r-l<1.1)return null;
  const hem=.18,rise=.34;
  const bottom=Math.max(gMax+2.70,Math.min(signBot-.09-hem-rise,gMax+2.76));
  const low=bottom+hem,high=low+rise;
  if(high>signBot-.05)return null;
  const lod=m.buildingLod;
  if(lod<2){
    const n=c2&&c2!==c1?Math.max(4,Math.min(16,Math.round((r-l)/.34))):1;
    for(let i=0;i<n;i++){
      const a=l+(r-l)*i/n,b=l+(r-l)*(i+1)/n,co=i%2&&c2?c2:c1;
      m.quad([a,low,depth],[b,low,depth],[b,high,.04],[a,high,.04],co,ENAMEL);
      face(m,a,b,bottom,low,shade(co,.92),ENAMEL,depth)
    }
    if(!lod){
      m.tri([l,low,.04],[l,low,depth],[l,high,.04],shade(c1,.82),ENAMEL);
      m.tri([r,low,depth],[r,low,.04],[r,high,.04],shade(c1,.82),ENAMEL);
      m.quad([l,bottom,.04],[l,bottom,depth],[l,low,depth],[l,low,.04],shade(c1,.76),ENAMEL);
      m.quad([r,bottom,depth],[r,bottom,.04],[r,low,.04],[r,low,depth],shade(c1,.76),ENAMEL);
      shelf(m,l,r,bottom+.015,.04,depth,shade(c1,.48),false,ENAMEL)
    }
  }
  recordClearance(m,{kind:'awning',l,r,gMax,bottom,top:high,signBot,...meta});
  return {bottom,top:high}
}

/** Render mixed letters & digits cleanly on one baseline (never dropping digits like A8 or 602). */
function mixedText(m,text,cx,cy,z,maxW,h,tint){
  if(m.buildingLod===2||!text)return;
  const clean=text.toUpperCase().replace(/[^A-Z0-9' ]/g,'').trim();
  if(!clean)return;
  if(!/\d/.test(clean)){lettering(m,clean,cx,cy,z,maxW,h,tint);return}
  const tokens=clean.match(/[0-9]+|[ ]+|[^0-9 ]+/g)||[];
  const widths=tokens.map(t=>/^[ ]+$/.test(t)?t.length*h*.42:/\d/.test(t)?t.length*h*.78:t.length*h*.66);
  const rawW=widths.reduce((a,b)=>a+b,0);
  const scale=rawW>maxW?maxW/rawW:1;
  const effH=h*scale;
  let x=cx-(rawW*scale)/2;
  for(let i=0;i<tokens.length;i++){
    const t=tokens[i],w=widths[i]*scale;
    if(/\d/.test(t))address(m,t,x+w/2,cy,z,effH,tint);
    else if(!/^[ ]+$/.test(t))lettering(m,t,x+w/2,cy,z,w*.96,effH,tint);
    x+=w
  }
}

/** Framed storefront fascia sign cabinet with crisp unobstructed lettering. */
function fasciaSign(m,l,r,bot,top,bg,inkColor,text,sub,frameColor,glow=false,meta={}){
  const w=r-l,h=top-bot,cx=(l+r)/2,cy=(bot+top)/2;
  if(w<1.2||h<.42)return;
  belt(m,l,r,bot,top,.15,frameColor??ink,ENAMEL);
  if(m.buildingLod<2){
    const pad=.08;
    m.panel(cx,cy,.162,w-pad*2,h-pad*2,bg,glow?MILK_GLASS:ENAMEL);
    if(text){
      const mainY=sub?cy+h*.14:cy;
      const mainH=Math.min(sub?h*.36:h*.50,.36);
      mixedText(m,text,cx,mainY,.184,(w-.36)*.92,mainH,inkColor);
      if(sub)mixedText(m,sub,cx,cy-h*.24,.184,(w-.48)*.86,Math.min(h*.19,.145),shade(inkColor,.92))
    }
  }
  recordClearance(m,{kind:'sign',l,r,signBot:bot,signTop:top,text,...meta})
}

/** Raised stepped commercial parapet pediment on 1–2 story storefronts. */
function parapetCrown(m,l,r,top,rise,tile,tint,capTint=limestone){
  if(r-l<2.4)return;
  const cx=(l+r)/2,w=r-l;
  // Stepped masonry crown + cap along the street edge, backed to avoid thin sheets.
  face(m,l,r,top-.02,top+rise,tint,tile,.02);
  face(m,l,r,top-.02,top+rise,shade(tint,.8),tile,-.34);
  if(m.buildingLod<2){
    belt(m,l-.06,r+.06,top+rise-.12,top+rise+.10,.14,capTint,CUT_STONE,-.38);
    // Flanking stepped shoulders
    const shoulder=Math.min(.9,w*.18);
    for(const [a,b] of [[l-shoulder,l],[r,r+shoulder]]){
      face(m,a,b,top-.02,top+rise*.55,tint,tile,.02);
      belt(m,a-.04,b+.04,top+rise*.55-.10,top+rise*.55+.08,.12,capTint,CUT_STONE,-.32)
    }
  }
}

/** Compact low stone planter or bench tucked tight (< 0.48 m) against the storefront. */
function wallPlanter(m,x,g,w=1.35){
  if(m.buildingLod)return;
  m.box(x,g+.26,.25,w,.52,.38,stone,CUT_STONE);
  m.box(x,g+.54,.25,w+.06,.06,.44,limestone,CUT_STONE);
  m.box(x,g+.58,.25,w-.16,.06,.24,0x3f5e38,ENAMEL)
}
function wallBench(m,x,g,w=1.45,wood=oak){
  if(m.buildingLod)return;
  m.box(x,g+.43,.28,w,.055,.36,wood,OAK);
  m.box(x,g+.72,.12,w,.26,.045,wood,OAK);
  for(const s of [-1,1]){
    const u=x+s*(w/2-.14);
    m.box(u,g+.21,.15,.05,.42,.05,ink,ENAMEL);
    m.box(u,g+.21,.42,.05,.42,.05,ink,ENAMEL)
  }
}

/** Reusable realistic ground-floor multi-bay retail elevation.
 * Computes exact sidewalk grade per bay and strictly separates canopies/awnings
 * from sign fascias. Zero comical window cubes — uses real recessed mullions
 * and warm interior lighting strips. */
function drawRetailStrip(m,e,top,level,foot,cfg){
  const L=e.len,near=!m.buildingLod,lod=m.buildingLod,back=near?-.38:0;
  const [wallTile,wallTint]=cfg.wall;
  const pierW=cfg.pierW??.42,pierTile=cfg.pierTile??wallTile,pierTint=cfg.pierTint??wallTint;
  const bays=cfg.bays;
  const count=bays.length,usable=L-pierW*(count+1),bayW=usable/count;
  // End and intermediate masonry pilasters with stone plinths (no full-span z=0 wall covering recessed glass!).
  for(let i=0;i<=count;i++){
    const px=pierW/2+i*(bayW+pierW);
    blade(m,px,pierW,foot,top,.12,pierTint,pierTile);
    if(near){
      const pg=level(px);
      blade(m,px,pierW+.05,foot,pg+.56,.15,cfg.plinthTint??granite,GRANITE)
    }
  }
  for(let i=0;i<count;i++){
    const shop=bays[i];
    const l=pierW+i*(bayW+pierW),r=l+bayW,cx=(l+r)/2;
    const gMax=spanGrade(level,l,r),gMid=level(cx);
    // Strict vertical layout guaranteeing awning bottom >= gMax+2.70 and gap >= 0.08 m below signBot.
    const signTop=Math.min(top-.06,Math.max(gMax+3.98,top-.12));
    const signH=Math.min(.84,Math.max(.60,signTop-(gMax+3.18)));
    const signBot=signTop-signH;
    const head=Math.min(signBot-.10,Math.max(gMax+2.70,signBot-.36));
    const sill=gMid+(shop.sill??.52);
    const frame=shop.frame??ink;

    // Header band above the window opening (never occludes recessed glazing below head!).
    face(m,l,r,head,top,wallTint,wallTile);
    // Kickplate bulkhead below display glazing (split cleanly around the recessed doorway below).
    const hasDoor=shop.door!==false&&bayW>=2.9;
    const doorW=bayW>=4.6?1.924:1.36;
    const doorSide=shop.doorAt??(i%2===0?'left':'right');
    const doorX=doorSide==='mid'?cx:doorSide==='left'?l+doorW/2+.22:r-doorW/2-.22;
    const dl=doorX-doorW/2,dr=doorX+doorW/2;

    const drawPane=(a,b)=>{
      if(b-a<.32)return;
      face(m,a,b,foot,sill,shop.base??shade(wallTint,.65),shop.baseTile??CUT_STONE,.02);
      if(near)belt(m,a,b,sill-.07,sill+.01,.08,shop.trim??limestone,CUT_STONE);
      recess(m,a,b,sill,head,-back,frame,ENAMEL);
      const cols=Math.max(1,Math.round((b-a)/1.28));
      glazing(m,a,b,sill,head,back,cols,1,shop.glass??0xc8d4d6,shop.sash??IRON_SASH);
      soffitGlow(m,a,b,head,back,shop.glow??warmGlow);
      if(near){
        // Horizontal transom mullion bar at 2.34 m above sidewalk for real commercial scale.
        const ty=gMid+2.34;
        if(ty<head-.20)belt(m,a,b,ty-.035,ty+.035,back+.06,frame,ENAMEL,back)
      }
    };

    if(hasDoor){
      const dBack=near?-.50:0;
      const gDoor=level(doorX);
      entrance(m,shop.name||'',doorX,gDoor,dBack);
      face(m,dl,dr,foot,gDoor+.01,stone,CUT_STONE);
      recess(m,dl,dr,gDoor,head,-dBack,frame,ENAMEL);
      if(near)threshold(m,level,dl,dr,dBack,.30,gDoor);
      if(doorW>=1.9)doors(m,doorX,gDoor,dBack,1,shop.doorColor??frame,0xe6ebe6);
      else{
        // Single glazed shop door with bronze bar and transom.
        face(m,dl+.04,dr-.04,gDoor,gDoor+2.30,shop.doorColor??frame,ENAMEL,dBack+.04);
        glazing(m,dl+.16,dr-.16,gDoor+.30,gDoor+2.14,dBack+.06,1,1,0xe2e8e4,GLASS);
        if(near)m.box(doorX+.32,gDoor+1.05,dBack+.11,.04,.46,.05,brass,BRONZE)
      }
      if(head>gDoor+2.36){
        glazing(m,dl,dr,gDoor+2.34,head,dBack+.04,2,1,0xd8e2e0,IRON_SASH);
        soffitGlow(m,dl,dr,head,dBack,shop.glow??warmGlow)
      }
      if(near&&shop.num)address(m,shop.num,doorX,gDoor+2.24,dBack+.09,.13,cream);
      if(dl-l<.36)face(m,l,dl,foot,head,frame,ENAMEL);
      else drawPane(l,dl-.04);
      if(r-dr<.36)face(m,dr,r,foot,head,frame,ENAMEL);
      else drawPane(dr+.04,r);
      for(const x of [dl,dr])blade(m,x,.08,foot,head,.06,frame,ENAMEL,dBack)
    }else{
      drawPane(l,r)
    }

    // Storefront awning or sleek metal canopy — strictly below signBot with >= 2.70 m clearance!
    const meta={building:cfg.id,wall:e.index,shop:shop.name||''};
    if(shop.awning){
      slopedAwning(m,l+.04,r-.04,gMax,signBot,shop.depth??1.02,shop.awning[0],shop.awning[1],meta)
    }else if(shop.canopy!==false){
      flatCanopy(m,l+.04,r-.04,gMax,signBot,shop.depth??.98,shop.canopy?.[0]??frame,shop.canopy?.[1]??brass,meta)
    }

    // Crisp unobstructed fascia sign cabinet seated cleanly above the awning/canopy.
    fasciaSign(m,l+.04,r-.04,signBot,signTop,shop.signBg??frame,shop.ink??cream,shop.name||'',shop.sub||'',shop.frameBg??ink,!!shop.lit,meta);

    if(near&&shop.lamps)signLamps(m,l+.25,r-.25,signTop+.07);
    if(lod<2&&shop.blade){
      // Mount blade sign on the masonry pier above the sign fascia so it NEVER blocks letters from oblique angles.
      const bx=shop.blade.at==='right'?r+pierW*.48:l-pierW*.48;
      bladeSign(m,bx,signTop+.44,shop.blade.bg??shop.signBg??frame,shop.blade.ink??shop.ink??cream,shop.blade.text,!!shop.blade.glow)
    }
    if(near&&shop.planter&&bayW>4.4){
      const px=doorSide==='left'?r-.95:l+.95;
      wallPlanter(m,px,level(px),1.25)
    }else if(near&&shop.bench&&bayW>4.8){
      const px=doorSide==='left'?r-1.15:l+1.15;
      wallBench(m,px,level(px),1.40)
    }
  }
}

/* ============================================================================
 * 1. VARSITY CAMPUS APARTMENTS — 654–668 University Ave (OSM 102376944)
 *    4-story buff-brick mixed-use corner at N Lake St & University Ave.
 *    Sidewalk grade on University Ave is +0.84 m above b[3], so ground-floor
 *    retail rises cleanly to 5.20 m with unobstructed canopies and signage.
 * ============================================================================ */
function varsityApartments(m,b,w,lod){
  const id=b[0],shopH=5.20,brick=[B,0xa68968],darkBrick=[B,0x6a5544];
  const upper={
    wall:brick,n:3,sash:W,sill:limestone,lintel:0xc9b99a,
    bays:[bay(3.3,1.55,1.55,.85,{c:2,r:2}),bay(3.7,2.15,1.55,.85,{c:3,r:2})],
    belt:limestone,beltDepth:.14
  };
  const drawUnivBay=(shop)=>((m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:darkBrick,pierW:.36,bays:[shop]
  }));
  const drawLake=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:darkBrick,pierW:.48,bays:[
      {name:'THE VARSITY',sub:'APARTMENTS',num:'640',signBg:0x1d3449,ink:cream,canopy:[0x1d3449,brass],doorAt:'mid',planter:true},
      {name:'ASSOCIATED BANK',sub:'CAMPUS BRANCH',signBg:0x194238,ink:cream,canopy:[0x194238,limestone],doorAt:'left'},
      {name:'VARSITY COFFEE',sub:'ESPRESSO  PASTRY',signBg:0x36241d,ink:0xf5dba0,awning:[0x2e4c3f,cream],doorAt:'right',bench:true}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===11?1:e.index===7?2:e.index===12?3:0,
    zones:[
      [{h:shopH,wall:darkBrick,belt:limestone,beltDepth:.22},upper],
      [{h:shopH,wall:darkBrick,draw:drawUnivBay({name:'VARSITY COFFEE',sub:'ROASTERS',num:'668',signBg:0x233e34,ink:0xf6e2b4,awning:[0x234a3c,cream],doorAt:'mid',lamps:true,blade:{text:'COFFEE',bg:0x233e34,ink:0xf6e2b4}}),belt:limestone,beltDepth:.22},upper],
      [{h:shopH,wall:darkBrick,draw:drawUnivBay({name:'CAMPUS NOODLES',sub:'RAMEN  DUMPLINGS',num:'654',signBg:0x7c2026,ink:cream,canopy:[0x2a2626,0xc83a32],doorAt:'mid',lamps:true}),belt:limestone,beltDepth:.22},upper],
      [{h:shopH,wall:darkBrick,draw:drawLake,belt:limestone,beltDepth:.22},upper]
    ],
    crown:{type:'cornice',tint:limestone,d:.52},plant:0x8a7c6c
  })
}

/* ============================================================================
 * 2. 648–652 UNIVERSITY AVE (OSM 1428213579 — finishes: stone / tan)
 *    3-story warm limestone commercial block beside Varsity. Sidewalk grade
 *    on e2 (University Ave) is +0.91 m above b[3], so ground-floor retail
 *    reaches 5.18 m with stepped stone attic parapet above the cornice.
 * ============================================================================ */
function univ650(m,b,w,lod){
  const id=b[0],shopH=5.18,mainWall=finWall(id,S,0xc9b898);
  const drawFront=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.42,pierTint:mainWall[1],bays:[
      {name:'KUNG FU TEA',sub:'BUBBLE TEA',num:'652',signBg:0x232426,ink:0xf5eee0,canopy:[0x232426,0xc9312a],doorAt:'left',lamps:true,blade:{text:'TEA',bg:0x9c2222,ink:cream}},
      {name:'CAMPUS BOOKS',sub:'TEXTBOOKS  PRINT',num:'648',signBg:0x1f4538,ink:0xf4d898,awning:[0x1f4c3d,cream],doorAt:'right',lamps:true}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>!e.ring&&e.index===2?1:0,
    zones:[
      [{h:shopH,wall:mainWall,belt:limestone,beltDepth:.20},
        {wall:mainWall,n:2,sash:W,sill:0xe2d8c2,lintel:0xe2d8c2,bays:[bay(3.4,1.65,1.6,.75,{c:2,r:2})]}],
      [{h:shopH,wall:mainWall,draw:drawFront,belt:limestone,beltDepth:.20},
        {wall:mainWall,n:2,sash:W,sill:0xe2d8c2,lintel:0xe2d8c2,bays:[bay(3.4,1.65,1.6,.75,{c:2,r:2})]}]
    ],
    crown:{type:'cornice',tint:0xded4be,d:.46},
    extra(m,b,plan){
      const e=plan.walls.find(x=>!x.ring&&x.index===2);
      if(!e)return;
      m.at(e.x,b[3],e.z,e.angle);
      parapetCrown(m,e.len*.22,e.len*.78,b[4],.72,mainWall[0],mainWall[1],limestone)
    }
  })
}

/* ============================================================================
 * 3. 624–644 UNIVERSITY AVE — LIQUID / RETAIL COURT (OSM 102376950 — finishes: brick / tan)
 *    Distinctive recessed angled entry court on University Ave & long brick
 *    Hawthorne Ct elevation. Sidewalk grade along Univ Ave is +0.02..+0.42 m.
 * ============================================================================ */
function univ636Liquid(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,B,0xb79a75),h=b[4];
  const drawCourt=(name,sub,bg,accent,door=true)=>((m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.34,bays:[{name,sub,signBg:bg,ink:cream,canopy:[ink,accent],door,doorAt:'mid',lamps:true}]
  }));
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===9?1:e.index===6?2:e.index===5?3:e.index===4?4:0,
    zones:[
      [{h,wall:mainWall,bays:[bay(4.4,2.1,1.6,.9,{c:2})]}],
      [{h,wall:mainWall,draw:drawCourt('LIQUID MADISON','LIVE MUSIC  EVENTS',0x181c28,0x3a84c6,true)}],
      [{h,wall:mainWall,draw:drawCourt('624 UNIVERSITY','ENTERTAINMENT',0x1e2028,0xd49a3c,true)}],
      [{h,wall:mainWall,draw:drawCourt('HAWTHORNE MARKET','SNACKS  DRINKS',0x22463a,limestone,true)}],
      [{h,wall:mainWall,bays:[bay(4.6,2.2,1.7,.95,{c:2,r:1})]}]
    ],
    crown:{type:'coping',tint:limestone,h:.34,d:.14,tile:S},
    extra(m,b,plan){
      for(const idx of [9,6,5]){
        const e=plan.walls.find(x=>!x.ring&&x.index===idx);
        if(!e)continue;
        m.at(e.x,b[3],e.z,e.angle);
        parapetCrown(m,e.len*.15,e.len*.85,h,.55,mainWall[0],mainWall[1],limestone)
      }
    }
  })
}

/* ============================================================================
 * 4. ESTACION INKA — 616 University Ave (OSM 875584141 — finishes: panel / darkred)
 *    Beloved Peruvian rotisserie restaurant at Hawthorne Ct & University Ave.
 * ============================================================================ */
function estacionInka(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,P,0x8a5048),h=b[4];
  const drawFront=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.40,bays:[
      {name:'ESTACION INKA',sub:'PERUVIAN ROTISSERIE',num:'616',signBg:0x73201e,ink:0xf8e8c8,
        canopy:[0x2a2220,0xd69a3c],doorAt:'left',lamps:true,bench:true,
        blade:{text:'INKA',bg:0x73201e,ink:0xf8e8c8}},
      {name:'POLLO A LA BRASA',sub:'LOMO SALTADO',signBg:0x2b2422,ink:0xf5d68a,
        canopy:[0x2a2220,0xd69a3c],door:false,lamps:true,planter:true}
    ]
  });
  const drawWest=(m,e,top,level,foot)=>{
    const L=e.len,near=!m.buildingLod;
    face(m,0,L,foot,top,mainWall[1],mainWall[0]);
    if(m.buildingLod<2){
      for(let x=2.6;x<L-2.2;x+=4.2){
        const g=level(x),sill=Math.max(g+.85,.6),head=Math.min(top-.9,sill+1.65);
        if(head>sill+.7){
          glazing(m,x-1.1,x+1.1,sill,head,.03,2,1,0xc6cfd0,IRON_SASH);
          if(near)belt(m,x-1.18,x+1.18,sill-.08,sill,.09,limestone,CUT_STONE)
        }
      }
    }
  };
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===0?1:e.index===1?2:0,
    zones:[
      [{h,wall:mainWall}],
      [{h,wall:mainWall,draw:drawFront}],
      [{h,wall:mainWall,draw:drawWest}]
    ],
    crown:{type:'coping',tint:limestone,h:.28,d:.14,tile:S},
    extra(m,b,plan){
      const e=plan.walls.find(x=>!x.ring&&x.index===0);
      if(!e)return;
      m.at(e.x,b[3],e.z,e.angle);
      parapetCrown(m,e.len*.18,e.len*.82,h,.62,mainWall[0],mainWall[1],limestone)
    }
  })
}

/* ============================================================================
 * 5. 612–614 UNIVERSITY AVE — SUSHI EXPRESS & UNIVERSITY BAKERY (OSM 875584140)
 *    3-story warm red-brick walk-up with twin ground-floor student eateries.
 * ============================================================================ */
function univ612(m,b,w,lod){
  const id=b[0],shopH=4.30,brick=[B,0x8c4a3b],baseWall=[S,0xd4cab6];
  const upper={
    wall:brick,n:2,sash:W,sill:limestone,lintel:0xd8c8a8,
    bays:[bay(3.2,1.5,1.65,.75,{c:2,r:2})]
  };
  const drawFront=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:baseWall,pierW:.40,bays:[
      {name:'SUSHI EXPRESS',sub:'JAPANESE BISTRO',num:'614',signBg:0x232426,ink:0xf7efe0,
        canopy:[0x232426,0xc8322c],doorAt:'left',lamps:true,blade:{text:'SUSHI',bg:0xa42222,ink:cream}},
      {name:'CAMPUS TEA HOUSE',sub:'BENTO  BOBA',num:'612',signBg:0x6e2a3c,ink:cream,
        awning:[0x782c42,cream],doorAt:'right',lamps:true}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>!e.ring&&e.index===0?1:0,
    zones:[
      [{h:shopH,wall:baseWall,belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:baseWall,draw:drawFront,belt:limestone,beltDepth:.18},upper]
    ],
    crown:{type:'cornice',tint:limestone,d:.46}
  })
}

/* ============================================================================
 * 6. A8 CHINA — 608–610 University Ave (OSM 875584139 — finishes: stucco / pink)
 *    Classic 1-story student Chinese eatery between 612 and 604 University Ave.
 * ============================================================================ */
function a8China(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,SI,0xdab9b0),h=b[4];
  const drawFront=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.32,bays:[
      {name:'A8 CHINA',sub:'CHINESE CUISINE',num:'610',signBg:0x8e1e24,ink:0xfbe496,
        canopy:[0x2a1f1f,0xc92c28],doorAt:'left',lamps:true,
        blade:{text:'CHINA',bg:0x8e1e24,ink:0xfbe496}}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>!e.ring&&e.index===0?1:0,
    zones:[
      [{h,wall:mainWall}],
      [{h,wall:mainWall,draw:drawFront}]
    ],
    crown:{type:'coping',tint:limestone,h:.24,d:.12,tile:S},
    extra(m,b,plan){
      const e=plan.walls.find(x=>!x.ring&&x.index===0);
      if(!e)return;
      m.at(e.x,b[3],e.z,e.angle);
      parapetCrown(m,e.len*.16,e.len*.84,h,.58,mainWall[0],mainWall[1],limestone)
    }
  })
}

/* ============================================================================
 * 7. 604–606 UNIVERSITY AVE — HAIR FORUM & RAMEN STATION (OSM 875584138)
 *    3-story dark heritage brown-brick walk-up beside Wando's Bar & Grill.
 * ============================================================================ */
function univ604(m,b,w,lod){
  const id=b[0],shopH=4.30,brick=[B,0x764f3e],baseWall=[B,0x44322b];
  const upper={
    wall:brick,n:2,sash:W,sill:0xc5b293,lintel:0xc5b293,
    bays:[bay(3.5,1.8,1.65,.75,{c:2,r:2})]
  };
  const drawFront=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:baseWall,pierW:.40,bays:[
      {name:'HAIR FORUM',sub:'CAMPUS SALON',num:'606',signBg:0x241e1b,ink:cream,
        canopy:[0x241e1b,brass],doorAt:'left',lamps:true},
      {name:'RAMEN STATION',sub:'NOODLES  BAO',num:'604',signBg:0x1f2b36,ink:0xf4d484,
        awning:[0x23384a,cream],doorAt:'right',lamps:true,blade:{text:'RAMEN',bg:0x1f2b36,ink:0xf4d484,at:'right'}}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>!e.ring&&e.index===0?1:0,
    zones:[
      [{h:shopH,wall:baseWall,belt:0xc5b293,beltDepth:.18},upper],
      [{h:shopH,wall:baseWall,draw:drawFront,belt:0xc5b293,beltDepth:.18},upper]
    ],
    crown:{type:'cornice',tint:0xb8966a,d:.50}
  })
}

/* ============================================================================
 * 8. WANDO'S BAR & GRILL — 602 University Ave (OSM 875584137 — finishes: brick / brown)
 *    Iconic 3-story UW–Madison corner tavern at University Ave & N Frances St.
 *    Features emerald-green & gold marquee fascias wrapping University Ave and
 *    N Frances St, projecting vertical WANDO'S blade sign, recessed pub doors,
 *    warm amber tavern windows, and stepped brick parapet cornice.
 * ============================================================================ */
function wandosBar(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,B,0x775745),shopH=4.30;
  const pubGreen=0x164a32,pubGold=0xf2cf6e,pubDark=0x1c2b23;
  const upper={
    wall:mainWall,n:2,sash:W,sill:limestone,lintel:limestone,
    bays:[bay(2.6,1.25,1.65,.75,{c:2,r:2})]
  };
  const drawWandoBay=(text,sub,hasDoor,useAwning,num='')=>((m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:[B,0x49352b],pierW:.26,bays:[{
      name:text,sub,num,signBg:pubGreen,ink:pubGold,glow:amberGlow,
      awning:useAwning?[pubGreen,cream]:null,
      canopy:useAwning?null:[pubDark,pubGold],
      door:hasDoor,doorAt:'mid',doorColor:pubGreen,lamps:true
    }]
  }));
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===14?1:e.index===11?2:e.index===7?3:e.index===3?4:0,
    zones:[
      [{h:shopH,wall:[B,0x49352b],belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:[B,0x49352b],draw:drawWandoBay("WANDO'S",'602 UNIV',false,false),belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:[B,0x49352b],draw:drawWandoBay("WANDO'S",'BAR  GRILL',true,false,'602'),belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:[B,0x49352b],draw:drawWandoBay("WANDO'S BAR",'THREE FLOORS',true,true),belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:[B,0x49352b],draw:drawWandoBay('FREE BACON','FISHBOWLS',false,true),belt:limestone,beltDepth:.18},upper]
    ],
    crown:{type:'cornice',tint:limestone,d:.48},
    extra(m,b,plan,lod){
      // Iconic projecting vertical WANDO'S corner blade sign on the SE Frances/Univ corner.
      if(lod===2)return;
      const e=plan.walls.find(x=>!x.ring&&x.index===11);
      if(!e)return;
      m.at(e.x,b[3],e.z,e.angle);
      const sx=.28,y0=4.85,y1=8.65,mid=(y0+y1)/2,h=y1-y0,d=.88,w=.20;
      for(const y of [y0+.3,y1-.3])m.box(sx,y,.46,.07,.07,.92,ink,ENAMEL);
      m.box(sx,mid,.54,w,h,d,pubGreen,ENAMEL);
      const {x:ox,y:oy,z:oz,cos,sin}=m,ang=Math.atan2(sin,cos);
      const [px,,pz]=m.point(sx,0,.54);
      for(const s of [-1,1]){
        m.at(px,oy,pz,ang-s*Math.PI/2);
        m.panel(0,mid,w/2+.008,d-.10,h-.10,pubGreen,ENAMEL);
        m.panel(0,y1-.14,w/2+.014,d-.10,.08,pubGold,MILK_GLASS);
        m.panel(0,y0+.14,w/2+.014,d-.10,.08,pubGold,MILK_GLASS);
        [...'WANDOS'].forEach((ch,i)=>lettering(m,ch,0,y1-.55-i*.52,w/2+.02,.46,.38,pubGold))
      }
      Object.assign(m,{x:ox,y:oy,z:oz,cos,sin})
    }
  })
}

/* ============================================================================
 * 9. FLUNO CENTER — 601 University Ave (OSM 103242254)
 *    Frank Lloyd Wright Prairie-Style executive conference center & hotel.
 *    Deep cantilevered eaves, limestone water-table and broad precast frieze,
 *    warm terracotta/buff brick piers, ribbon windows, executive University Ave
 *    entrance canopy, and EXACT preserved directory door + stone landing at e17
 *    so tests/district-geometry.mjs (checkLanding + GLASS) passes 100%.
 * ============================================================================ */
function flunoCenter(m,b,w,lod){
  const id=b[0],base=b[3],rise=rises[id],eaveH=rise?.[0]??b[4],near=!lod;
  const brickBase=0xa66b52,brickUpper=0xc48f6c,frieze=0xd8cab0,soffit=0x7d4c34;
  const groundH=4.45,friezeTop=groundH+.68,back=near?-.36:0;
  m.buildingLod=lod;
  // Lower roof at 3DEP-surveyed eaveH + overhanging Prairie cantilevered eave!
  m.at().flat(b[6],base+eaveH,0x857f76,10,4.2);
  if(near){
    course(m,b[6][0],base+eaveH-.04,base+eaveH+.28,.86,frieze,ENAMEL,soffit);
    course(m,b[6][0],base+groundH,base+friezeTop,.22,frieze,S)
  }

  const ring=b[6][0],edges=ring.length/2;
  for(let i=0;i<edges;i++){
    const wall=facade(m,b,w,i),L=wall.len,{level,foot}=wall;
    if(L<.05)continue;
    if(!near){
      // Clean lightweight elevation for LOD 1/2 matching Prairie massing.
      face(m,0,L,foot,groundH,brickBase,7);
      face(m,0,L,groundH,friezeTop,frieze,S);
      face(m,0,L,friezeTop,eaveH,brickUpper,7);
      if(lod===1&&i===10){
        glazing(m,.6,L-.6,friezeTop+.65,Math.min(eaveH-.55,friezeTop+2.65),.03,24,2,0x8da6bc,IRON_SASH);
        glazing(m,.6,L-.6,.85,3.25,.03,24,2,0xb4c4cc,IRON_SASH)
      }
      continue
    }
    // Broad Prairie limestone frieze + upper brick band with punched ribbon windows.
    face(m,0,L,groundH,friezeTop,frieze,S);
    if(L>=3.2){
      const span=Math.max(1,Math.round(L/5.6)),u=L/span;
      const wy0=friezeTop+.65,wy1=Math.min(eaveH-.55,friezeTop+2.65);
      face(m,0,L,friezeTop,wy0,brickUpper,7);
      face(m,0,L,wy1,eaveH,brickUpper,7);
      let cursor=0;
      for(let k=0;k<span;k++){
        const wl=k*u+.55,wr=(k+1)*u-.55;
        if(wr-wl<1.1)continue;
        face(m,cursor,wl,wy0,wy1,brickUpper,7);
        recess(m,wl,wr,wy0,wy1,.18,frieze,S);
        glazing(m,wl,wr,wy0,wy1,-.18,Math.max(2,Math.round((wr-wl)/1.1)),2,0x8da6bc,IRON_SASH);
        belt(m,wl-.05,wr+.05,wy0-.08,wy0,.09,frieze,S);
        cursor=wr
      }
      face(m,cursor,L,wy0,wy1,brickUpper,7)
    }else{
      face(m,0,L,friezeTop,eaveH,brickUpper,7)
    }

    // Ground floor treatment per elevation (punched openings — never draw solid wall over recessed glass!).
    if(i===10){
      // 56.8 m University Avenue frontage: Prairie brick piers, lobby & Smitty's Study Pub.
      const n=8,dx=L/n;
      for(let k=0;k<=n;k++){
        const pw=k===0||k===n?1.0:1.10;
        const px=k===0?pw/2:k===n?L-pw/2:k*dx;
        blade(m,px,pw,foot,groundH,.18,brickBase,7)
      }
      for(let k=0;k<n;k++){
        const l=k*dx+.55,r=(k+1)*dx-.55,cx=(l+r)/2,g=level(cx),sill=g+.78,head=g+3.08;
        face(m,l,r,head,groundH,brickBase,7);
        if(k===3){
          const gMax=spanGrade(level,l,r);
          face(m,l,r,foot,g+.02,frieze,S);
          entrance(m,'Fluno Center',cx,g,back);
          recess(m,l,r,g,head,-back,0x3d3630,ENAMEL);
          threshold(m,level,l,r,back,.40,g);
          doors(m,cx,g,back,1,0x3d3630,0xe8ece6);
          glazing(m,l,cx-1.05,g+.5,head,back,1,1,0xd0dce0,IRON_SASH);
          glazing(m,cx+1.05,r,g+.5,head,back,1,1,0xd0dce0,IRON_SASH);
          soffitGlow(m,l,r,head,back,warmGlow);
          wallPlanter(m,l-1.2,level(l-1.2),1.4);
          flatCanopy(m,l-.25,r+.25,gMax,3.62,1.25,0x3b3530,brass,{building:id,wall:i,shop:'Fluno Center'});
          fasciaSign(m,l-.20,r+.20,3.64,4.34,0x332d28,0xf4ebd6,'FLUNO CENTER','601 UNIVERSITY AVE',0x544a40,false,{building:id,wall:i})
        }else{
          face(m,l,r,foot,sill,frieze,S,.03);
          recess(m,l,r,sill,head,-back,0x463d36,ENAMEL);
          glazing(m,l,r,sill,head,back,4,2,0xb4c4cc,IRON_SASH);
          soffitGlow(m,l,r,head,back,k===6?amberGlow:warmGlow);
          belt(m,l-.06,r+.06,sill-.09,sill,.10,frieze,S);
          if(k===6){
            const gMax=spanGrade(level,l,r);
            flatCanopy(m,l+.1,r-.1,gMax,3.62,.95,0x2e2926,brass,{building:id,wall:i,shop:"Smitty's Study Pub"});
            fasciaSign(m,l+.1,r-.1,3.64,4.30,0x2a2420,0xf2d488,"SMITTY'S STUDY PUB",'FLUNO DINING',0x4c423a,false,{building:id,wall:i})
          }
        }
      }
    }else if(i===14||i===15||i===16){
      // Octagonal corner rotunda approaching N Frances St.
      const l=.55,r=L-.55,g=level(L/2),sill=g+.75,head=Math.min(groundH-.65,g+3.05);
      if(r-l>1.8&&head>sill+.5){
        face(m,0,l,foot,groundH,brickBase,7);
        face(m,r,L,foot,groundH,brickBase,7);
        face(m,l,r,foot,sill,frieze,S,.03);
        face(m,l,r,head,groundH,brickBase,7);
        recess(m,l,r,sill,head,.28,0x423a34,ENAMEL);
        glazing(m,l,r,sill,head,-.28,3,2,0xbfd0d8,IRON_SASH);
        soffitGlow(m,l,r,head,-.28,warmGlow)
      }else{
        face(m,0,L,foot,groundH,brickBase,7)
      }
    }else{
      face(m,0,L,foot,groundH,brickBase,7);
      if(near&&L>=4.0&&i!==17){
        const span=Math.max(1,Math.round(L/6.2)),u=L/span;
        for(let k=0;k<span;k++){
          const wl=k*u+.75,wr=(k+1)*u-.75,g=level((wl+wr)/2);
          if(wr-wl<1.2||groundH-g<2.0)continue;
          glazing(m,wl,wr,g+.85,Math.min(groundH-.55,g+2.85),.03,3,2,0xaab8c0,IRON_SASH)
        }
      }
    }
  }
  // Authentic 3DEP-measured stepped upper hotel tower wings above the Prairie base.
  if(rise)upperFloors(m,b,rise,lod);
  // Preserve the EXACT directory-anchored entrance + stone landing at e17
  // required by tests/district-geometry.mjs (checkLanding + GLASS check).
  if(!lod){
    const portal=academicDoors[id];
    const {front}=streetFrontages(b[6][0],w,portal);
    if(front){
      const [cx,cz,ang,len,t]=front;
      const y=w.altitude(cx,cz);
      const width=Math.min(3.28,2*Math.min(t,len-t)-1.1),height=2.82;
      m.at(cx,y-.07,cz,ang);
      m.box(0,height*.5,.087,width+.55,height+.47,.23,0xb7a484,CUT_STONE);
      leafDoor(m,0,0,.215,width,height,width<2.6?2:3,0x323733);
      m.box(0,height+.27,.48,width+.94,.219,1.42,0xddd0b8,CUT_STONE);
      m.panel(0,height+.316,1.201,width+.969,.14,0x826a55,ENAMEL);
      m.panel(0,height+.204,1.202,width+.934,.044,0x514a3d);
      m.box(0,.1145-.187*.5,.36,width+.94,.187,.81,0xbfb3a0,CUT_STONE)
    }
  }
  m.at()
}

/* ============================================================================
 * 10. LAKE STREET RAMP PAVILION (OSM 1175818241, 3.3m x 3.3m corner kiosk)
 *     Replaces a bleak solid stone cube right in front of Fluno Center with a
 *     crisp architectural limestone & dark-bronze glazed stairwell pavilion.
 * ============================================================================ */
function lakeRampPavilion(m,b,w,lod){
  const h=b[4],near=!lod,trim=0xd5c9b0,bronze=0x33302c;
  m.at().flat(b[6],b[3]+h,0x7c7872,10,3);
  course(m,b[6][0],b[3]+h-.24,b[3]+h+.12,.22,trim,S);
  for(let i=0;i<b[6][0].length/2;i++){
    const wall=facade(m,b,w,i),L=wall.len,g=wall.level(L/2);
    face(m,0,L,wall.foot,g+.58,granite,GRANITE);
    for(const x of [.26,L-.26])blade(m,x,.52,wall.foot,h,.08,trim,S);
    if(lod<2){
      face(m,.52,L-.52,h-.55,h,trim,S);
      recess(m,.52,L-.52,g+.58,h-.55,near?.22:0,bronze,ENAMEL);
      glazing(m,.52,L-.52,g+.58,h-.55,near?-.22:.02,2,2,0xaac0ca,IRON_SASH);
      soffitGlow(m,.52,L-.52,h-.55,near?-.22:0,warmGlow)
    }else{
      face(m,.52,L-.52,g+.58,h,trim,S)
    }
  }
  m.at()
}

/* ============================================================================
 * 11. VINTAGE SPIRITS & GRILL — 529 University Ave (OSM 102744374 — finishes: stucco / navy)
 *     Iconic 1927 UW–Madison gastropub & brewpub on the south side of the 500
 *     block. Rich slate-navy stucco with cream Art-Deco stepped parapet crown,
 *     warm brass/oak pub windows, recessed main entry, and prominent backlit
 *     VINTAGE SPIRITS & GRILL signage + projecting VINTAGE blade sign.
 * ============================================================================ */
function vintageSpirits(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,SI,0x55657e),h=b[4];
  const pubNavy=0x1e2c42,pubGold=0xf2cf78,pubWood=0x5c3b28;
  const drawNorthBay=(name,sub,hasDoor,num='',bladeCfg=null)=>((m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.38,bays:[{
      name,sub,num,signBg:pubNavy,ink:pubGold,glow:amberGlow,
      base:pubWood,baseTile:OAK,
      canopy:[0x1c222b,pubGold],door:hasDoor,doorAt:'mid',doorColor:pubWood,
      lamps:true,bench:hasDoor,blade:bladeCfg
    }]
  }));
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===6?1:e.index===4?2:e.index===2?3:e.index===5?5:e.index===7?4:0,
    zones:[
      [{h,wall:mainWall}],
      [{h,wall:mainWall,draw:drawNorthBay('VINTAGE SPIRITS','AND GRILL',true,'529',{text:'VINTAGE',bg:pubNavy,ink:pubGold})}],
      [{h,wall:mainWall,draw:drawNorthBay('VINTAGE BREWING','CRAFT BEER  BURGERS',true,'',{text:'GRILL',bg:pubNavy,ink:pubGold,at:'right'})}],
      [{h,wall:mainWall,draw:drawNorthBay('529 UNIVERSITY','PATIO  TAPROOM',false)}],
      [{h,wall:mainWall,bays:[bay(4.4,2.1,1.6,.95,{c:2,r:1,glass:0xbcc6cc})]}],
      [{h,wall:mainWall,draw:drawNorthBay('VINTAGE','EST 1927',false)}]
    ],
    crown:{type:'coping',tint:cream,h:.30,d:.14,tile:S},
    extra(m,b,plan){
      for(const idx of [6,4]){
        const e=plan.walls.find(x=>!x.ring&&x.index===idx);
        if(!e)continue;
        m.at(e.x,b[3],e.z,e.angle);
        parapetCrown(m,e.len*.16,e.len*.84,h,.66,mainWall[0],mainWall[1],cream)
      }
    }
  })
}

/* ============================================================================
 * 12. THE ELEANOR — 536–550 University Ave (OSM 102291502)
 *     3-story historic red-brick flatiron corner block at N Frances St &
 *     University Ave / W Gilman St. Houses Poke It Up (540 Univ Ave),
 *     Bill's Key Shop (536 Univ Ave), and Campus Espresso along the corner.
 * ============================================================================ */
function eleanorBlock(m,b,w,lod){
  const id=b[0],shopH=4.35,brick=[B,0x88493b],baseWall=[B,0x52362d];
  const upper={
    wall:brick,n:2,sash:W,sill:limestone,lintel:0xd8cab0,
    bays:[bay(3.6,2.1,1.65,.75,{c:3,r:2}),bay(2.9,1.25,1.65,.75,{c:2,r:2})]
  };
  const drawUniv=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:baseWall,pierW:.46,bays:[
      {name:'POKE IT UP',sub:'POKE BOWLS  SUSHI',num:'540',signBg:0x165258,ink:cream,
        awning:[0x18666e,cream],doorAt:'left',lamps:true,blade:{text:'POKE',bg:0x165258,ink:cream}},
      {name:"BILL'S KEY SHOP",sub:'LOCKSMITH  EST 1948',num:'536',signBg:0x1f3554,ink:0xf4d47c,
        canopy:[0x1f3554,0xf4d47c],doorAt:'mid',lamps:true},
      {name:'ELEANOR ESPRESSO',sub:'COFFEE  BAKERY',num:'548',signBg:0x38251e,ink:0xf5e2be,
        awning:[0x4c2d22,cream],doorAt:'right',lamps:true,bench:true}
    ]
  });
  const drawFrances=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:baseWall,pierW:.52,bays:[
      {name:'THE ELEANOR',sub:'RESIDENCES',signBg:0x2b2523,ink:0xf0d8a8,canopy:[0x2b2523,brass],doorAt:'mid',planter:true},
      {name:'UNIVERSITY TAILOR',sub:'ALTERATIONS',signBg:0x223b32,ink:cream,canopy:[0x223b32,limestone],doorAt:'left'},
      {name:'CAMPUS CLEANERS',sub:'DRY CLEANING',signBg:0x2b3648,ink:cream,canopy:[0x2b3648,limestone],doorAt:'right'},
      {name:'FRANCES ST CAFE',sub:'BREAKFAST',signBg:0x6e2a26,ink:cream,awning:[0x7e2f2a,cream],doorAt:'mid'}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===11?1:e.index===0?2:0,
    zones:[
      [{h:shopH,wall:baseWall,belt:limestone,beltDepth:.20},upper],
      [{h:shopH,wall:baseWall,draw:drawUniv,belt:limestone,beltDepth:.20},upper],
      [{h:shopH,wall:baseWall,draw:drawFrances,belt:limestone,beltDepth:.20},upper]
    ],
    crown:{type:'cornice',tint:0xddd1ba,d:.54}
  })
}

/* ============================================================================
 * 13. 524–528 UNIVERSITY AVE — FLATIRON PROW (OSM 682541526 — finishes: stucco / white)
 *     Centerpiece 2-story white stucco prow where W Gilman St splits off
 *     University Ave. Crisp bronze-framed cafe & campus barbershop storefronts.
 * ============================================================================ */
function univ528Prow(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,SI,0xe8e5dc),shopH=3.95;
  const upper={
    wall:mainWall,n:1,sash:I,sill:charcoal,
    bays:[bay(2.8,1.35,1.25,.55,{c:2,r:1})]
  };
  const drawUniv=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.32,pierTint:0x3c4044,bays:[
      {name:'GILMAN CORNER CAFE',sub:'COFFEE  SANDWICHES',num:'528',signBg:0x1f493c,ink:cream,
        canopy:[0x1f493c,brass],doorAt:'mid',lamps:true,blade:{text:'CAFE',bg:0x1f493c,ink:0xf2d488}}
    ]
  });
  const drawProw=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.36,pierTint:0x3c4044,bays:[
      {name:'UNIVERSITY BARBER',sub:'WALK INS WELCOME',num:'526',signBg:0x242830,ink:cream,
        awning:[0x1f4c3d,cream],doorAt:'left',lamps:true},
      {name:'CAMPUS ROASTERY',sub:'ESPRESSO',signBg:0x3b261e,ink:0xf5dba2,
        canopy:[0x2c2420,brass],doorAt:'right',lamps:true}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===2?1:e.index===3?2:0,
    zones:[
      [{h:shopH,wall:mainWall,belt:charcoal,beltTile:ENAMEL,beltDepth:.16},upper],
      [{h:shopH,wall:mainWall,draw:drawUniv,belt:charcoal,beltTile:ENAMEL,beltDepth:.16},upper],
      [{h:shopH,wall:mainWall,draw:drawProw,belt:charcoal,beltTile:ENAMEL,beltDepth:.16},upper]
    ],
    crown:{type:'cornice',tint:0x383c40,d:.42}
  })
}

/* ============================================================================
 * 14. 518–522 UNIVERSITY AVE (OSM 682541525 — finishes: brick / tan)
 *     2-story warm tan-brick townhouse retail immediately east of the prow.
 * ============================================================================ */
function univ522(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,B,0xb79a75),shopH=4.20;
  const upper={
    wall:mainWall,n:1,sash:W,sill:limestone,lintel:limestone,
    bays:[bay(2.8,1.35,1.65,.85,{c:2,r:2})]
  };
  const drawUniv=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.36,bays:[
      {name:'UNIVERSITY NOODLE',sub:'HOT POT  DUMPLINGS',num:'522',signBg:0x7c2026,ink:0xf8ebd0,
        canopy:[0x2a2424,0xc83a30],doorAt:'mid',lamps:true,blade:{text:'NOODLE',bg:0x7c2026,ink:cream}}
    ]
  });
  const drawGilman=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.36,bays:[
      {name:'GILMAN PRINT',sub:'COPY  DESIGN',signBg:0x223852,ink:cream,
        canopy:[0x223852,limestone],doorAt:'mid'}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===4?1:e.index===1?2:0,
    zones:[
      [{h:shopH,wall:mainWall,belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:mainWall,draw:drawUniv,belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:mainWall,draw:drawGilman,belt:limestone,beltDepth:.18},upper]
    ],
    crown:{type:'cornice',tint:limestone,d:.44}
  })
}

/* ============================================================================
 * 15. GILMAN PLAZA — 504–520 University Ave (OSM 102381301 — finishes: brick / tan)
 *     3-story stepped tan-brick commercial plaza bridging University Ave and
 *     W Gilman St. Houses Muse Styling, Gilman Plaza offices, and street-level
 *     student cafes along its chamfered University Ave arcade.
 * ============================================================================ */
function gilmanPlaza(m,b,w,lod){
  const id=b[0],mainWall=finWall(id,B,0xb79a75),shopH=4.45;
  const upper={
    wall:mainWall,n:2,sash:W,sill:limestone,lintel:limestone,
    bays:[bay(3.6,2.15,1.65,.78,{c:3,r:2})]
  };
  const drawChamfer=(name,sub,bg,num='')=>((m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.32,bays:[{name,sub,num,signBg:bg,ink:cream,canopy:[ink,brass],doorAt:'mid',lamps:true}]
  }));
  const drawGilman=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:mainWall,pierW:.46,bays:[
      {name:'GILMAN PLAZA',sub:'520 UNIVERSITY AVE',num:'520',signBg:0x223648,ink:0xf5e8c8,canopy:[0x223648,brass],doorAt:'mid',planter:true},
      {name:'MUSE STYLING',sub:'HAIR  STUDIO',signBg:0x2d282c,ink:0xf2d698,canopy:[0x2d282c,brass],doorAt:'left'},
      {name:'PLAZA MARKET',sub:'DELI  COFFEE',signBg:0x214a3b,ink:cream,awning:[0x214a3b,cream],doorAt:'right'}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===6?1:e.index===5?2:e.index===3?3:e.index===2?4:0,
    zones:[
      [{h:shopH,wall:mainWall,belt:limestone,beltDepth:.20},upper],
      [{h:shopH,wall:mainWall,draw:drawChamfer('GILMAN PLAZA','520 UNIV AVE',0x223648,'520'),belt:limestone,beltDepth:.20},upper],
      [{h:shopH,wall:mainWall,draw:drawChamfer('MUSE STYLING','SALON',0x2e282d),belt:limestone,beltDepth:.20},upper],
      [{h:shopH,wall:mainWall,draw:drawChamfer('CAMPUS GRIND','ESPRESSO',0x3c2720),belt:limestone,beltDepth:.20},upper],
      [{h:shopH,wall:mainWall,draw:drawGilman,belt:limestone,beltDepth:.20},upper]
    ],
    crown:{type:'cornice',tint:limestone,d:.48}
  })
}

/* ============================================================================
 * 16. CHEBA HUT — 453 W Gilman St at University Ave (OSM 102381303)
 *     Iconic toasted-sub shop right at the University Ave / Gilman corner.
 *     Warm brick & cream upper story over vibrant forest-green & gold sub-shop
 *     frontages with striped awning, recessed diner glazing, and projecting sign.
 * ============================================================================ */
function chebaHut(m,b,w,lod){
  const id=b[0],shopH=4.20,hutGreen=0x1b5236,hutGold=0xf2c64c,brick=[B,0x8f4e3c];
  const upper={
    wall:brick,n:1,sash:W,sill:limestone,lintel:limestone,
    bays:[bay(3.1,1.45,1.55,.78,{c:2,r:2})]
  };
  const drawEnd=(text,sub,num,door=true)=>((m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:[B,0x48382e],pierW:.36,bays:[{
      name:text,sub,num,signBg:hutGreen,ink:hutGold,glow:amberGlow,
      awning:[hutGreen,cream],door,doorAt:'mid',doorColor:hutGreen,lamps:true,
      blade:{text:'SUBS',bg:hutGreen,ink:hutGold}
    }]
  }));
  const drawSide=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:[B,0x48382e],pierW:.48,bays:[
      {name:'CHEBA HUT',sub:'TOASTED SUBS',num:'453',signBg:hutGreen,ink:hutGold,glow:amberGlow,awning:[hutGreen,cream],doorAt:'left',lamps:true,bench:true},
      {name:'TOASTED SUBS',sub:'FULL BAR  CRAFT BEER',signBg:0x243a2e,ink:cream,glow:amberGlow,canopy:[hutGreen,hutGold],door:false,lamps:true},
      {name:'GILMAN SUB SHOP',sub:'LATE NIGHT',signBg:hutGreen,ink:hutGold,glow:amberGlow,awning:[hutGreen,cream],doorAt:'right',lamps:true}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>e.ring?0:e.index===0?1:e.index===3?2:e.index===1?3:0,
    zones:[
      [{h:shopH,wall:[B,0x48382e],belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:[B,0x48382e],draw:drawSide,belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:[B,0x48382e],draw:drawEnd('CHEBA HUT','TOASTED SUBS','453',true),belt:limestone,beltDepth:.18},upper],
      [{h:shopH,wall:[B,0x48382e],draw:drawEnd('CHEBA HUT','453 W GILMAN','',false),belt:limestone,beltDepth:.18},upper]
    ],
    crown:{type:'cornice',tint:limestone,d:.44}
  })
}

/* ============================================================================
 * 17. THE JAMES GROUND-FLOOR RETAIL UPGRADE — 432 W Gorham / Univ Ave (OSM 422842901)
 *     Preserves the iconic 12-story red-brick & charcoal tower + rooftop steel
 *     frames while upgrading the currently blank black University Ave podium
 *     into an illuminated modern retail arcade with crisp backlit signage.
 * ============================================================================ */
function jamesSpanFrames(m,b,plan){
  const e=plan.walls.find(x=>x.index===7&&!x.ring);
  if(!e||m.buildingLod===2)return;
  m.at(e.x,b[3]+b[4],e.z,e.angle);
  for(const x of [6.2,16.1,28.6]){
    for(const u of [-2.3,2.3])for(const d of [.75,-3.1])m.box(x+u,-.35,d,.17,4.6,.17,ink,ENAMEL);
    for(const y of [-2.55,1.92]){
      for(const d of [.75,-3.1])m.box(x,y,d,4.77,.19,.19,ink,ENAMEL);
      for(const u of [-2.3,2.3])m.box(x+u,y,-1.17,.17,.17,3.7,ink,ENAMEL)
    }
    m.box(x,-2.62,.3,4.6,.12,1.1,ink,ENAMEL)
  }
}
function theJames(m,b,w,lod){
  const id=b[0],podiumH=5.20,black=0x232527;
  const drawUnivPodium=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:[P,black],pierW:.55,pierTint:0x2b2f33,bays:[
      {name:'THE JAMES',sub:'432 RESIDENCES',num:'432',signBg:0x1b1d20,ink:0xf2d99a,canopy:[0x2e3236,brass],doorAt:'mid',planter:true},
      {name:'GORHAM COFFEE',sub:'ESPRESSO BAR',signBg:0x1f3c34,ink:cream,canopy:[0x2e3236,0xc9b48a],doorAt:'left',lamps:true},
      {name:'CAMPUS FITNESS',sub:'STUDIO  WELLNESS',signBg:0x222a38,ink:cream,canopy:[0x2e3236,0x7da4c4],doorAt:'right',lamps:true},
      {name:'UNIVERSITY MARKET',sub:'GRAB AND GO',signBg:0x2a2422,ink:0xf6e6c2,canopy:[0x2e3236,brass],doorAt:'mid',lamps:true}
    ]
  });
  const drawCornerBay=(name,sub)=>((m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:[P,black],pierW:.45,pierTint:0x2b2f33,bays:[{name,sub,signBg:0x1c1e22,ink:cream,canopy:[0x2e3236,brass],doorAt:'mid',lamps:true}]
  }));
  const southUpper=[
    {h:6.4,wall:[P,0x3a3e42],strip:[P,black],bays:[bay(4.2,2.7),bay(2.6,1.1,1.7,.7,{c:1})],belt:black,beltDepth:.3},
    {wall:[B,0xa65a3e],strip:[P,0x33373b],pier:.16,margin:.4,bays:[bay(3.5,2.6,2,.55,{c:3}),bay(2.05,.95,1.6,.7,{c:1})],belt:black,beltDepth:.24},
    {h:6.2,wall:[P,0x55595d],strip:[P,black],bays:[bay(3.5,2.6,2,.55,{c:3}),bay(2.05,.95,1.6,.7,{c:1})]}
  ];
  const northUpper=[
    {h:6.4,wall:[P,0x3a3e42],strip:[P,black],bays:[bay(4.2,2.7),bay(2.6,1.1,1.7,.7,{c:1})]},
    {wall:[P,0xa9adae],strip:[P,0x5a5f64],bays:[bay(3.6,2.1),bay(2.3,.95,1.55,.86,{c:1}),{p:4,w:2.6,h:2.25,y:.1,c:2,balcony:{d:1.5,w:3.4,tint:0x9da2a4,rail:'glass'}}]}
  ];
  streetBuilding(m,b,w,lod,{
    pick:e=>{
      if(e.ring)return 3;
      if(e.index===7)return 0;
      if(e.index===5||e.index===4)return 1;
      if(e.index===2)return 2;
      return e.nz>.55||e.nz>.2&&Math.abs(e.nx)>.5?4:3
    },
    zones:[
      [{h:podiumH,wall:[P,black],draw:drawUnivPodium,belt:black,beltDepth:.5},...southUpper],
      [{h:podiumH,wall:[P,black],draw:drawCornerBay('THE JAMES','UNIVERSITY AVE'),belt:black,beltDepth:.5},...southUpper],
      [{h:podiumH,wall:[P,black],draw:drawCornerBay('GORHAM RETAIL','432 W GORHAM'),belt:black,beltDepth:.5},...southUpper],
      [{h:podiumH,type:'shop',wall:[P,black],unit:7.4,band:1.1,shops:[{sign:black},{sign:black}]},...northUpper],
      [{h:podiumH,type:'shop',wall:[P,black],unit:7.4,band:1.1,shops:[{sign:black},{sign:black},{sign:black}],belt:black,beltDepth:.5},...southUpper]
    ],
    crown:{type:'eave',tint:black,d:.7},plant:0x46494c,extra:jamesSpanFrames
  })
}

/* ============================================================================
 * 18. THE CROSSING — 1127 University Ave (OSM 159531184, corner of Charter St)
 *     Warm brick & limestone multifaith campus student center replacing a
 *     generic campus box along the south academic corridor.
 * ============================================================================ */
function theCrossing(m,b,w,lod){
  const id=b[0],brick=[B,0x945943],stoneBase=[S,0xd4c8b0],baseH=3.90;
  const upper={
    wall:brick,n:2,sash:W,sill:limestone,lintel:limestone,
    bays:[bay(3.6,1.65,1.85,.72,{c:2,r:2,arch:limestone}),bay(2.8,1.15,1.75,.78,{c:1,r:2})]
  };
  const drawEntry=(m,e,top,level,foot)=>drawRetailStrip(m,e,top,level,foot,{
    id,wall:stoneBase,pierW:.48,pierTint:limestone,bays:[
      {name:'THE CROSSING',sub:'1127 UNIVERSITY AVE',num:'1127',signBg:0x2b3e4c,ink:cream,
        canopy:[0x2b3e4c,limestone],doorAt:'mid',planter:true}
    ]
  });
  streetBuilding(m,b,w,lod,{
    pick:e=>!e.ring&&(e.index===3||e.index===7)?1:0,
    zones:[
      [{h:baseH,wall:stoneBase,n:1,bays:[bay(4.0,2.1,2.0,.75,{c:2,r:2,glass:0xbcc8ce})],belt:limestone,beltDepth:.20},upper],
      [{h:baseH,wall:stoneBase,draw:drawEntry,belt:limestone,beltDepth:.20},upper]
    ],
    crown:{type:'cornice',tint:limestone,d:.46}
  })
}

/* ============================================================================
 * 19. ST. FRANCIS HOUSE EPISCOPAL STUDENT CENTER — 1001 University Ave (OSM 153640715)
 *     Preserved 1929 Collegiate Gothic red-brick & limestone chapel relocated
 *     beside X01 along University Ave.
 * ============================================================================ */
function stFrancisHouse(m,b,w,lod){
  const id=b[0],brick=[B,0x854336],trim=0xd8ccb4,h=b[4];
  const drawChapelFront=(m,e,top,level,foot)=>{
    const L=e.len,near=!m.buildingLod,g=level(L/2),cx=L/2;
    // Flanking Gothic stone buttress pilasters.
    for(const x of [.30,L-.30])blade(m,x,.55,foot,top,.18,trim,S);
    if(e.index===6){
      // Gabled north chapel portal facing University Ave (punched portal — no wall over recessed door!).
      const back=near?-.36:0;
      face(m,0,cx-.90,foot,top,brick[1],B);
      face(m,cx+.90,L,foot,top,brick[1],B);
      face(m,cx-.90,cx+.90,g+2.50,top,brick[1],B);
      face(m,0,cx-.90,foot,g+.62,trim,S,.03);
      face(m,cx+.90,L,foot,g+.62,trim,S,.03);
      entrance(m,'St. Francis House',cx,g,back);
      recess(m,cx-.90,cx+.90,g,g+2.50,-back,trim,S);
      doors(m,cx,g,back,1,0x4c2d20,0xe6e4da);
      if(m.buildingLod<2){
        glazing(m,cx-.85,cx+.85,g+3.95,top-1.25,.04,2,3,0xb6c8d2,PAINTED_SASH);
        belt(m,cx-.95,cx+.95,g+3.82,g+3.95,.12,trim,S);
        fasciaSign(m,cx-1.95,cx+1.95,g+2.76,g+3.46,0x2e2926,cream,'ST FRANCIS HOUSE','1001 UNIV AVE',trim,false,{building:id,wall:e.index})
      }
    }else{
      // Tall Gothic lancet chapel windows punched into e0 (10.7m University Ave wing).
      const n=3,span=(L-1.8)/n,wy0=g+1.25,wy1=top-1.45;
      face(m,0,L,foot,g+.62,trim,S,.03);
      face(m,0,L,g+.62,wy0,brick[1],B);
      face(m,0,L,wy1,top,brick[1],B);
      let cursor=0;
      for(let i=0;i<n;i++){
        const x=.9+span*(i+.5),wl=x-.68,wr=x+.68;
        face(m,cursor,wl,wy0,wy1,brick[1],B);
        recess(m,wl,wr,wy0,wy1,near?.18:0,trim,S);
        glazing(m,wl,wr,wy0,wy1,near?-.18:.03,2,3,0xc0d0d8,PAINTED_SASH);
        soffitGlow(m,wl,wr,wy1,near?-.18:0,amberGlow);
        if(near)belt(m,wl-.08,wr+.08,wy0-.11,wy0,.12,trim,S);
        cursor=wr
      }
      face(m,cursor,L,wy0,wy1,brick[1],B)
    }
  };
  streetBuilding(m,b,w,lod,{
    pick:e=>!e.ring&&(e.index===6||e.index===0)?1:0,
    zones:[
      [{h,wall:brick,n:2,sash:W,sill:trim,bays:[bay(3.4,1.35,1.8,.85,{c:2,r:2,arch:trim})]}],
      [{h,wall:brick,draw:drawChapelFront}]
    ],
    crown:{type:'coping',tint:trim,h:.34,d:.14,tile:S},
    extra(m,b,plan,lod){
      if(lod===2)return;
      const e=plan.walls.find(x=>!x.ring&&x.index===6);
      if(!e)return;
      m.at(e.x,b[3],e.z,e.angle);
      const w=e.len,c=w/2,rise=2.25;
      m.tri([0,h,.04],[w,h,.04],[c,h+rise,.04],brick[1],B);
      m.tri([w,h,-.35],[0,h,-.35],[c,h+rise,-.35],shade(brick[1],.8),B);
      for(const s of [-1,1])m.tube([c+s*(w/2+.08),h-.04,-.12],[c,h+rise+.10,-.12],.18,.18,trim,5,S)
    }
  })
}

const streetWrap=fn=>(m,b,w,lod)=>{
  const start=m.tile.length;
  fn(m,b,w,lod);
  if(lod===1)(m.street||=[]).push([start,m.tile.length])
};

export const universityAveModels=new Map([
  [102376944,varsityApartments],
  [1428213579,univ650],
  [102376950,univ636Liquid],
  [875584141,estacionInka],
  [875584140,univ612],
  [875584139,a8China],
  [875584138,univ604],
  [875584137,wandosBar],
  [103242254,flunoCenter],
  [1175818241,lakeRampPavilion],
  [102744374,vintageSpirits],
  [102291502,eleanorBlock],
  [682541526,univ528Prow],
  [682541525,univ522],
  [102381301,gilmanPlaza],
  [102381303,chebaHut],
  [422842901,theJames],
  [159531184,theCrossing],
  [153640715,stFrancisHouse],
].map(([id,fn])=>[id,streetWrap(fn)]));

export const UNIVERSITY_AVE_IDS=[...universityAveModels.keys(),153063316];
