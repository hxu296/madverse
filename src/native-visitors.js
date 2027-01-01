// Per-person facial controls share the model's four vehicle slots. Dye,
// racing stripes, hand grip and seated/cup adjustments follow the bones.
export function writeVisitor(renderer,data,k,m){
  const u=m.uniforms;
  const slot=renderer.bones;
  const records=u.cockpit?4:3;
  if(slot+records>renderer.skin.length/16)return false;
  const skin=renderer.skin,offset=slot*16;
  const dye=u.coat.value.elements;
  skin.fill(0,offset,offset+48);
  for(let j=0;j<3;j++){
    for(let i=0;i<3;i++)skin[offset+j*4+i]=dye[j*3+i];
    u.jacket?.value[j]?.toArray(skin,offset+16+j*4)
  }
  u.knuckle.value.toArray(skin,offset+32);
  u.grasp.value.toArray(skin,offset+36);
  skin[offset+38]=u.seatedScale.value;skin[offset+39]=u.seatHeight.value;
  u.cup.value.toArray(skin,offset+40);
  u.gear.value.toArray(skin,offset+44);
  u.cuff?.value.toArray(skin,offset+46);
  u.cockpit?.value.toArray(skin,offset+48);
  data[k+27]=+!!u.cockpit;
  data[k+24]=slot;data[k+25]=+!!u.jacket;
  data[k+26]=m.defines?.HERO_VISITOR?2:+!!m.defines?.LEGACY_VISITOR;
  u.focus.value.toArray(data,k+32);
  u.eye.value.toArray(data,k+36);data[k+39]=u.hipY.value;
  u.expression.value.toArray(data,k+40);
  data[k+42]=u.alpha.value;data[k+43]=+!!m.defines?.INDOOR_VISITOR;
  data[k+44]=u.coatY.value;data[k+45]=u.apron.value;
  data[k+46]=u.motion.value.y;data[k+47]=u.motion.value.z;
  renderer.bones+=records;
  return true
}

export const visitorWGSL=`
fn visitorTurn(p:vec3f,a:vec3f,angle:f32)->vec3f{
  return cos(angle)*p+sin(angle)*cross(a,p)+(1.-cos(angle))*dot(a,p)*a;
}
fn visitorVertex(v:Vertex,model:mat4x4f)->Vary{
  let pair=vec2u(v.hinge.xy);
  let index=u32(obj.fade.y)-1u;
  let joint=pair.x%16u;
  let rig=poses[index+joint]*v.coat.r+poses[index+pair.x/16u]*v.coat.g+
          poses[index+pair.y%16u]*v.coat.b+poses[index+pair.y/16u]*v.hinge.z;
  let fitting=poses[u32(obj.extra.x)+2u];
  let eye=obj.shape.xyz;
  let hip=obj.shape.w;
  let focus=obj.ride;
  let expression=obj.coach.xy;
  let motion=obj.bend.zw;
  let legacy=obj.extra.z>.5&&obj.extra.z<1.5;
  let hero=obj.extra.z>1.5;
  let distToCam=distance(model[3].xyz,frame.eyeTime.xyz);
  let detail=1.-smoothstep(select(5.81,13.5,hero),select(10.84,19.5,hero),distToCam);
  let packed=vec2f(v.n.w,v.hinge.w);
  let mimic=vec4f(packed.x%32.,floor(packed.x/32.),packed.y%32.,floor(packed.y/32.))/31.;
  var p=v.p;
  var n=v.n.xyz;
  var piece=v.coat.w;
  var tint=vec3f(1.,1.,0.);
  var st=v.uv;
  if(joint==13u||joint==14u){
    let grip=select(fitting[1].y,fitting[1].x,joint==13u);
    let bend=grip*max(detail,smoothstep(.42,.78,grip));
    let help=vec3f(-sign(p.x),1.,1.);
    let pivot=fitting[0].xyz;
    var q=p*help-pivot;
    let hinge=normalize(vec3f(.068,.175,.982));
    let along=normalize(vec3f(-.511,-.827,.224));
    let reach=dot(q,along);
    let a=smoothstep(-.004,.019,reach)*bend;
    let b=smoothstep(.031,.051,reach)*bend*.62;
    q=visitorTurn(q-along*.033,hinge,b)+along*.033;
    p=(pivot+visitorTurn(q,hinge,a))*help;
    n=visitorTurn(n*help,hinge,a+b)*help;
  }
  if(piece<-.5){
    tint=mimic.rgb;
    if(obj.bend.y>1.5){
      if(piece< -4.5){var hidden:Vary;hidden.pos=vec4f(2.,2.,2.,1.);return hidden;}
      p=vec3f(.846*p.x,p.y-.006,.848*p.z-.006);
      piece=-1.;
      tint=vec3f(.662,.609,.526)*(.361+2.26*mimic.g);
    }
  }else if(piece<.5){
    st=vec2f(st.x,(1.+2.*st.y)/3.);
    var dye=mimic.x;
    tint.z=saturate(mimic.w*2.65625);
    if(legacy){
      let hem=select(fitting[3].w,fitting[3].z,p.x<0.);
      let arm=smoothstep(.273,.342,abs(p.x))*(1.-smoothstep(hem-.012,hem+.012,p.y));
      let neck=smoothstep(eye.y-.246,eye.y-.19,p.y)*(1.-smoothstep(.092,.117,abs(p.x)));
      tint.z=max(max(arm,neck),select(0.,1.,joint==13u||joint==14u));
      dye=1.-tint.z;
    }
    tint.x=dye*smoothstep(-.08,.022,p.y-obj.bend.x);
    if(hero){
      // Encode body sub-material class cleanly inside piece in [0.0, 0.44]:
      // 0.0 = exposed skin, (0.04..0.25) = Charlie cloth sheen, ~0.42 = athletic leather/sneaker.
      piece=select(0.25*mimic.y+0.42*mimic.z,0.,tint.z>.5);
    }
    let strap=fitting[3].y;
    if(strap>0.&&joint==1u){
      let band=strap+.029*(1.-smoothstep(.26,.401,p.y-hip));
      tint.y-=.219*(1.-smoothstep(.013,.057,abs(abs(p.x)-band)))*smoothstep(.22,.302,p.y-hip)*detail;
    }
  }else{
    let tile=clamp(st,vec2f(.001),vec2f(.999));
    st=vec2f((piece-1.+tile.x)*.5,tile.y/3.);
    let iris=sign(p.x);
    let center=vec3f(iris*eye.x,eye.yz);
    let delta=p-center;
    if(piece<1.5&&detail>0.){
      let restLid=select(
        clamp(.122-.315*focus.y+.047*expression.y+.017*motion.y,.052,.253),
        clamp(.015-.09*focus.y+.02*expression.y,0.,.06),
        hero
      );
      let blink=mix(restLid,1.,expression.x)*detail;
      let cornea=select(mimic.z>.99&&mimic.w>.99,v.uv.y<.36&&length(delta)<.022,legacy);
      if(cornea){
        tint.z=1.;
        let angle=(focus.xy*vec2f(.737,.827)+vec2f(-iris*(.012+.012*expression.y),.023))*detail;
        let axis=normalize(vec3f(-angle.y,angle.x,.00001));
        p=center+visitorTurn(delta,axis,length(angle));
        p.z-=.000169+.00117*blink;
        n=visitorTurn(n,axis,length(angle));
      }else if(delta.y>=-.022){
        p.y+=blink*dot(mimic.xy,vec2f(-.0145,.0052));
        p.z+=blink*.00161*mimic.x;
        p.y+=mimic.w*(.00186*focus.z+.00137*motion.y*iris)*detail;
      }else{
        let smile=expression.y*detail;
        let talk=focus.z*detail;
        let wide=mimic.x*(1.+.102*motion.y*iris)*smile;
        p.x+=iris*(.00458*wide+.00152*mimic.w*smile-.00112*mimic.x*talk);
        p.y+=.00814*wide+.00351*mimic.w*smile+(.00117*mimic.y-.00393*mimic.z)*talk;
        p.z+=-.00163*wide+.00254*mimic.w*smile+(.00183*mimic.y-.00114*mimic.z)*talk;
      }
    }
    if(piece>1.5){
      let mass=normalize((p-vec3f(0.,eye.y+.022,eye.z-.068))*vec3f(1.,.776,1.));
      let cardKeep=select(.163,.36,hero);
      n=normalize(mass+v.n.xyz*select(cardKeep,-cardKeep,dot(n,mass)<0.));
      let tip=smoothstep(.05,.16,length((p-vec3f(0.,eye.y+.022,eye.z-.068))*vec3f(.44,1.,.47)));
      p.x+=tip*detail*(motion.x*.0012+motion.y*.00085);
    }
  }
  if(joint==1u&&p.y>hip+.113&&abs(p.x)<.28){
    let breath=smoothstep(.118,.422,p.y-hip)*(1.-smoothstep(.177,.29,abs(p.x)))*motion.x*detail;
    p.y+=.0031*breath;p.z+=.0051*breath*smoothstep(-.061,.082,p.z);
    p.x*=1.+.009*breath;
  }
  var posed=rig*vec4f(p,1.);
  // Half-precision weights add up to a little less than one. Left in w, the
  // rest would pull each vertex toward the map's origin, far more than its share.
  posed/=posed.w;
  let cup=fitting[2].xyz;
  if(cup.y>0.&&joint==13u){
    let d=posed.xz-cup.xz;
    let q=cup.xz+d*max(1.,(.039+.087*(posed.y-cup.y))/max(.001,length(d)));
    posed.x=q.x;posed.z=q.y;
  }
  let scale=fitting[1].z;
  if(scale>0.&&v.p.y>hip-.402&&v.p.y<hip+.112){
    posed.y+=max(0.,(fitting[1].w-.002)/scale-posed.y)*(1.-smoothstep(.183,.266,length(posed.xz)*scale));
  }
  let world=(model*posed).xyz;
  let normal=normalize((model*rig*vec4f(n,0.)).xyz);
  if(obj.extra.w>.5){
    // The cockpit camera positions sleeves relative to the eye. Keep that
    // projection and reconstruct world space for surface light and shade.
    let camera=poses[u32(obj.extra.x)+3u];
    return Vary(project(world),(camera*vec4f(world,1.)).xyz,(camera*vec4f(normal,0.)).xyz,st,tint,piece,v.p);
  }
  return Vary(project(world),world,normal,st,tint,piece,v.p);
}

struct VisitorSample {
  normal: vec3f,
  rough: f32,
  ao: f32,
  strandShift: f32,
}

fn visitorColor(i:Vary)->vec3f{
  let albedo=textureSample(detailSheet,clamped,i.uv);
  let hero=obj.extra.z>1.5;
  let alphaCut=select(.426,.38,hero);
  if((i.tile>1.5&&albedo.a<alphaCut)||(obj.coach.z<.998&&campusHash(floor(i.pos.xy))>obj.coach.z)){discard;}
  let p=i.local;
  var color=albedo.rgb;
  let body=abs(i.tile)<.5;
  let coat=select(select(0.,1.,i.tile>=-3.5),i.tint.x,body);
  if(i.tile<-.5){
    let weave=i.uv.x*714.+.283*sin(i.uv.y*755.);
    color=i.tint*(1.+.068*cos(weave)*(1.-smoothstep(1.782,4.661,fwidth(weave))));
  }else if(body){
    let dye=poses[u32(obj.extra.x)];
    color=mix(color,(dye*vec4f(color,0.)).xyz,i.tint.x)*i.tint.y;
    if(obj.bend.y>.5){
      let x=abs(p.x);
      let y=obj.shape.y-p.y;
      let front=smoothstep(.011,.046,p.z-obj.shape.z+.053)*(1.-smoothstep(.175,.192,x));
      let high=.314+.011*cos(17.*x);
      let edge=.123+.048*smoothstep(.34,.506,y);
      let panel=smoothstep(high-.002,high+.002,y)*(1.-smoothstep(edge-.002,edge+.002,x));
      let strap=abs(x-(.084+.021*smoothstep(.079,.31,y)));
      let strapWeight=(1.-smoothstep(.009,.011,strap))*smoothstep(.095,.147,y)*(1.-smoothstep(.332,.344,y));
      let stock=select(vec3f(.162,.195,.206),vec3f(.252,.148,.132),obj.bend.y>1.5);
      let cloth=mix(stock,vec3f(.381,.241,.146),strapWeight);
      color=mix(color,cloth,front*max(panel,strapWeight));
    }
  }
  if(obj.extra.y>.5&&i.tile<.5){
    let dyes=poses[u32(obj.extra.x)+1u];
    let q=vec2f(abs(p.x),obj.shape.y-p.y);
    let along=dot(q,vec2f(.74,.67));
    let arm=smoothstep(-.14,-.13,dot(q,vec2f(.67,-.74)));
    let wrist=1.47*obj.shape.y-1.637;
    let e=clamp((along-vec4f(.405,.45,.458,.468))/max(fwidth(along),.001)+.5,vec4f(0.),vec4f(1.));
    let cloth=dyes[0].xyz+.1*dot(color,vec3f(.30,.55,.15));
    let band=mix(mix(cloth,dyes[1].xyz,arm*(e.x-e.y)),dyes[2].xyz,arm*(e.z-e.w));
    color=mix(color,band,max(coat,arm*step(.36,along)*step(along,wrist)));
    if(body&&along>wrist){color=mix(color,vec3f(.036),arm);}
  }
  return color*(.755+.245*smoothstep(-.012,.057,p.y));
}

fn visitorSurface(i:Vary,n:vec3f,range:f32)->VisitorSample{
  let hero=obj.extra.z>1.5;
  let detail=1.-smoothstep(select(1.73,4.5,hero),select(10.813,19.5,hero),range);
  if(detail<=0.||i.tile<-.5){return VisitorSample(n,.81,1.,0.);}
  let info=textureSample(roomLight,clamped,i.uv);
  let a=cross(dpdy(i.world),n);
  let b=cross(n,dpdx(i.world));
  let s=dpdx(i.uv);
  let t=dpdy(i.uv);
  let tangent=a*s.x+b*t.x;
  let bitangent=a*s.y+b*t.y;
  let unit=sign(dot(a,dpdx(i.world)))*inverseSqrt(max(1e-14,max(dot(tangent,tangent),dot(bitangent,bitangent))));
  let isCornea=i.tile>.5&&i.tile<1.5&&i.tint.z>.5;
  let isHair=i.tile>1.5;
  let isHeadSkin=i.tile>.5&&i.tile<1.5&&i.tint.z<.5;
  let baseStrength=mix(.241,.839,detail);
  let strength=baseStrength*select(1.,select(.09,.28,hero),isHair)*select(1.,0.,isCornea)*select(1.,select(1.,.48,hero),isHeadSkin);
  let tilt=strength*(2.*info.xy-1.);
  let mapped=normalize(n+unit*(tilt.x*tangent+tilt.y*bitangent));
  let minRough=select(.316,.035,hero&&isCornea);
  let ao=select(1.,mix(1.,info.a,detail),hero);
  return VisitorSample(mapped,max(minRough,info.b),ao,(info.g-.5)*detail);
}

// Charlie microfiber NDF (Estevez & Kulla 2017) + Neubelt visibility for cloth sheen
fn visitorCharlieD(roughness:f32,ndh:f32)->f32{
  let invR=1./max(.12,roughness);
  let sin2h=max(1.-ndh*ndh,.0078125);
  return (2.+invR)*pow(sin2h,invR*.5)*.15915494;
}

fn visitorGGX(ndh:f32,nl:f32,nv:f32,rough:f32)->f32{
  let a2=max(.0012,rough*rough*rough*rough);
  let d=ndh*ndh*(a2-1.)+1.;
  let D=a2/(3.14159265*d*d);
  let V=1./(.24+3.6*max(nl,nv));
  return D*V;
}

// Cinema Human PBR Shader (WebGPU):
//   1. Dual-lobe pre-integrated Skin SSS + dual GGX sebum/lipid specular + thin-tissue backlight
//   2. Glossy wet Cornea + concave Iris caustic + orbital upper-lid Eye AO + catchlights
//   3. Anisotropic Marschner / Kajiya-Kay dual-lobe (R + TRT) Hair sheen + golden backlit scatter
//   4. Charlie microfiber Cloth sheen (hoodie fleece / campus jacket / denim) vs crisp sneaker leather
fn visitorCinemaShade(
  i:Vary, base:vec3f, lin:vec3f, n:vec3f, geoN:vec3f, view:vec3f, sunDir:vec3f,
  sh:f32, rough:f32, ao:f32, strandShift:f32,
  envFill:vec3f, key:vec3f, localCol:vec3f, skyBounce:vec3f, day:f32
)->vec3f{
  let hero=obj.extra.z>1.5;
  let body=abs(i.tile)<.5;
  let head=step(.5,i.tile);
  let cutout=step(1.5,i.tile);
  let face=head-cutout;
  let cornea=face*i.tint.z;
  let p=i.local;
  let eye=obj.shape.xyz;

  // Material classification (exact vertex flags for hero avatars, chroma heuristic for crowd Rocketbox)
  let exposed=select(0.,i.tint.z,body);
  let pigment=smoothstep(.024,.124,base.r-base.b)*smoothstep(-.014,.032,base.g-base.b);
  let crowdCheek=face*(1.-cornea)*smoothstep(eye.z-.108,eye.z-.042,p.z);
  let skin=select(
    max(crowdCheek,exposed)*pigment*smoothstep(.124,.291,base.r),
    max(face*(1.-cornea),exposed),
    hero
  );
  let hair=select(
    max(cutout,face*max(smoothstep(eye.y+.047,eye.y+.084,p.y),(1.-pigment)*(1.-crowdCheek)*(1.-cornea))),
    cutout,
    hero
  );
  let isShoe=select(0.,smoothstep(.32,.40,i.tile)*(1.-exposed),hero&&body);
  let clothSheen=select(
    select(0.,i.tint.x*.55,body)*(1.-exposed),
    clamp(i.tile/.25,0.,1.)*(1.-isShoe)*(1.-exposed),
    hero&&body
  );

  let nv=saturate(dot(n,view));
  let ndl=dot(n,sunDir);
  let nl=saturate(ndl);
  let h=normalize(view+sunDir);
  let ndh=saturate(dot(n,h));
  let vdh=saturate(dot(view,h));
  let refl=reflect(-view,n);
  let skyEnv=campusSky(refl);
  let envLin=skyEnv*skyEnv*(day+.067);
  let fresRim=pow(1.-nv,3.);

  // Soft neckline cavity darkening where collar meets neck
  let neckCavity=(1.-smoothstep(.075,.145,abs(p.x)))*(1.-smoothstep(.001,.052,abs(p.y-eye.y+.168)));
  let totalAO=ao*(1.-.10*neckCavity);

  // ------------------------------------------------------------------
  // 1. SKIN: Dual-Lobe Pre-Integrated SSS + Dual GGX Specular
  // ------------------------------------------------------------------
  if(skin>.5){
    // Soften normal for dermal scatter while keeping crisp mapped normal for epidermal specular
    let nSoft=normalize(mix(geoN,n,.35));
    let ndlSoft=dot(nSoft,sunDir);
    // Pre-integrated RGB wavelength wrap-diffuse (R scatters deepest in hemoglobin, B shallowest)
    let wrapDiff=vec3f(
      saturate((ndlSoft+.46)/1.46),
      saturate((ndlSoft+.25)/1.25),
      saturate((ndlSoft+.13)/1.13)
    );
    // Warm crimson/peach dermal scatter peaking along the shadow terminator
    let termCurve=exp(-pow((ndlSoft-.08)/.34,2.));
    let sssTerminator=vec3f(.30,.085,.032)*termCurve*sh*select(.45,1.,hero);
    // Thin-tissue backlit scatter (ears, nose bridge, fingertips in golden hour / low sun)
    let backLobe=pow(saturate(dot(view,-sunDir+geoN*.32)),3.2)*sh;
    let sssBack=vec3f(.38,.10,.038)*backLobe*(.35+.65*fresRim)*select(.4,1.,hero);
    // Soft ambient fill with gentle dermal warmth in shadow
    let skinFill=envFill*(totalAO*vec3f(1.03,.99,.96))+vec3f(.016,.007,.004)*(1.-sh)*totalAO;
    var lit=lin*(skinFill+key*(wrapDiff*sh+sssTerminator+sssBack)+localCol)+skyBounce;

    // Natural subtle lip sheen (lower roughness along lip band on hero face)
    let lipMask=select(0.,
      (1.-smoothstep(.022,.038,abs(p.x)))*
      (1.-smoothstep(.010,.022,abs(p.y-(eye.y-.072))))*
      smoothstep(eye.z-.018,eye.z+.012,p.z),
      hero&&face>.5
    );
    let r1=mix(clamp(rough,.36,.56),.24,lipMask);
    let r2=max(.14,r1*.40);
    let f0=mix(.028,.038,lipMask);
    let fres=f0+(1.-f0)*pow(1.-vdh,5.);
    // Dual-lobe GGX specular (78% primary skin lipid + 22% tight micro-oil pore sheen)
    let spec1=visitorGGX(ndh,nl,nv,r1)*.78;
    let spec2=visitorGGX(ndh,nl,nv,r2)*.22;
    let skinSpec=key*(spec1+spec2)*fres*nl*select(.65,1.,hero);
    // Soft sky environment reflection + grazing vellus-hair ("peach fuzz") rim
    let envSpec=envLin*fres*(.16+.28*lipMask)*totalAO;
    let peachFuzz=pow(1.-nv,4.2)*(.045+.06*select(.3,1.,hero))*(envFill+key*.45)*vec3f(1.05,.96,.88)*totalAO;
    lit+=min(vec3f(1.8),skinSpec)+envSpec+peachFuzz;
    return lit;
  }

  // ------------------------------------------------------------------
  // 2. EYES: Glossy Wet Cornea + Iris Refraction/Caustic + Orbital AO
  // ------------------------------------------------------------------
  if(cornea>.5){
    let irisSign=sign(p.x);
    let eyeCenter=vec3f(irisSign*eye.x,eye.y,eye.z);
    let localDir=normalize(p-eyeCenter);
    let wet=1.-obj.coach.x;
    // Upper eyelid + brow ridge orbital shadow across top of sclera/iris
    let lidAO=smoothstep(-.005,.007,p.y-eye.y+obj.ride.y*.012);
    let cornerAO=.82+.18*smoothstep(.003,.011,abs(p.x-eyeCenter.x)*-.7+.012);
    let eyeAO=totalAO*cornerAO*(1.-.34*wet*lidAO);

    // Detect iris disc vs white sclera for concave iris caustic illumination
    let lum=dot(base,vec3f(.299,.587,.114));
    let isIris=1.-smoothstep(.42,.66,lum);
    // Concave iris caustic: refracted sunlight focuses on the opposite side of the iris disc
    let causticN=normalize(mix(geoN,normalize(vec3f(-localDir.x,-localDir.y,max(.25,localDir.z))),.55*isIris));
    let irisNL=saturate(dot(causticN,sunDir));
    let scleraNL=saturate((dot(geoN,sunDir)+.22)/1.22);
    let eyeDiff=mix(scleraNL,irisNL*1.35+.12,isIris);
    var lit=lin*(envFill*1.08+key*(eyeDiff*sh)+localCol)*eyeAO+skyBounce;
    // Subtle warm golden caustic glow inside illuminated iris
    lit+=lin*isIris*key*sh*vec3f(.42,.30,.16)*irisNL*eyeAO;

    // Ultra-glossy wet cornea specular catchlight + crisp sky dome reflection
    let hEye=normalize(view+sunDir);
    let ndhEye=saturate(dot(geoN,hEye));
    let nvEye=saturate(dot(geoN,view));
    let fresEye=.026+.974*pow(1.-nvEye,5.);
    let catchlight=key*visitorGGX(ndhEye,saturate(dot(geoN,sunDir)),nvEye,.038)*fresEye*sh*wet;
    let skyRefl=campusSky(reflect(-view,geoN));
    let corneaEnv=skyRefl*skyRefl*(day+.09)*(.16+.68*fresEye)*wet*eyeAO;
    // Secondary crisp window/horizon catchlight so eyes sparkle even in open shade
    let horizonDot=saturate(dot(reflect(-view,geoN),normalize(vec3f(-.28,.64,.71))));
    let softCatch=vec3f(.26,.28,.30)*pow(horizonDot,48.)*(day+.12)*wet*eyeAO;
    lit+=min(vec3f(3.5),catchlight)+corneaEnv+softCatch;
    return lit;
  }

  // ------------------------------------------------------------------
  // 3. HAIR: Anisotropic Marschner / Kajiya-Kay Dual-Lobe (R + TRT)
  // ------------------------------------------------------------------
  if(hair>.5){
    // Reconstruct strand tangent T along UV V (root -> tip) via screen-space derivatives
    let dp1=dpdx(i.world);
    let dp2=dpdy(i.world);
    let duv1=dpdx(i.uv);
    let duv2=dpdy(i.uv);
    let det=duv1.x*duv2.y-duv1.y*duv2.x;
    let rawT=select(vec3f(0.,-1.,0.),(dp2*duv1.x-dp1*duv2.x)*sign(det),abs(det)>1e-10);
    let tLen=length(rawT);
    let baseT=select(vec3f(0.,-1.,0.),rawT/max(1e-5,tLen),tLen>1e-5);
    let T=normalize(baseT-n*dot(baseT,n));

    // Kajiya-Kay / Marschner dual shifted tangents
    let shift1=-.07+strandShift*.22;
    let shift2=.13+strandShift*.28;
    let T1=normalize(T+n*shift1);
    let T2=normalize(T+n*shift2);
    let dotTH1=dot(T1,h);
    let dotTH2=dot(T2,h);
    let sinTH1=sqrt(max(0.,1.-dotTH1*dotTH1));
    let sinTH2=sqrt(max(0.,1.-dotTH2*dotTH2));

    // Primary R-lobe (tight silky cuticle reflection) + Secondary TRT-lobe (warm pigment-tinted internal bounce)
    let wrapHair=saturate((ndl+.36)/1.36);
    let specAtten=smoothstep(-.15,.28,ndl)*sh;
    let lobeR=pow(sinTH1,116.)*.13*vec3f(1.,.96,.90)*specAtten;
    let lobeTRT=pow(sinTH2,26.)*(lin*2.8+vec3f(.045,.026,.016))*.44*specAtten;
    // Backlit golden hair rim scatter
    let backHair=pow(1.-nv,3.0)*(.22+.78*pow(saturate(dot(view,-sunDir)*.5+.5),2.))*sh;
    let rimScatter=(lin*1.6+vec3f(.05,.034,.020))*key*backHair*.42;

    var lit=lin*(envFill*totalAO+key*(wrapHair*sh)+localCol)+skyBounce;
    lit+=key*(lobeR+lobeTRT)*totalAO+rimScatter+envLin*(.008+.022*fresRim)*(lin*4.+vec3f(.06))*totalAO;
    return lit;
  }

  // ------------------------------------------------------------------
  // 4. CLOTH & FOOTWEAR: Charlie Microfiber Cloth Sheen vs Sneaker PBR
  // ------------------------------------------------------------------
  let direct=key*pow(nl,.78)*sh;
  var lit=lin*(envFill*totalAO+direct+localCol)+skyBounce;
  if(clothSheen>.02){
    // Estevez & Kulla (2017) Charlie microfiber sheen + Neubelt visibility
    let sheenRough=mix(.78,.56,clothSheen);
    let D=visitorCharlieD(sheenRough,ndh);
    let V=1./max(.15,4.*(nl+nv-nl*nv));
    let sheenTint=mix(vec3f(.72),sqrt(max(lin,vec3f(.002)))*1.12,.68);
    let sheenDirect=key*D*V*nl*sh*sheenTint*(.22*clothSheen);
    // Soft ambient velvet grazing lift on cotton fleece, knit, and denim
    let sheenEnv=pow(1.-nv,3.2)*sheenTint*envFill*(.15*clothSheen)*totalAO;
    lit+=min(vec3f(.65),sheenDirect)+sheenEnv;
  }else{
    // Athletic sneaker leather / molded rubber / hardware dielectric GGX
    let rShoe=clamp(rough,.28,.72);
    let fres=.04+.96*pow(1.-vdh,5.);
    let spec=key*visitorGGX(ndh,nl,nv,rShoe)*fres*nl*sh;
    lit+=min(vec3f(2.),spec)+envLin*fres*(.18*(1.-rShoe))*totalAO;
  }
  return lit;
}

fn portrait(i:Vary,base:vec3f,n:vec3f,v:vec3f,rough:f32,ao:f32)->vec3f{
  let hero=obj.extra.z>1.5;
  let key=normalize(vec3f(.47,.83,.32));
  let fill=normalize(vec3f(-.22,.31,-1.));
  let diffuse=saturate(dot(n,key));
  let reflected=saturate(dot(n,fill));
  let under=.724+.276*smoothstep(-.817,.361,n.y);
  let light=vec3f(.687,.601,.527)*under+vec3f(.427,.344,.266)*diffuse+vec3f(.273,.311,.357)*reflected;
  let highlight=pow(saturate(dot(n,normalize(v+fill))),mix(61.,17.,rough));
  let sheen=pow(saturate(dot(n,normalize(v+key))),36.);
  let face=select(0.,1.,i.tile>.5&&i.tile<1.5);
  let iris=face*i.tint.z;
  let cheek=face*(1.-iris)*smoothstep(obj.shape.z-.108,obj.shape.z-.042,i.local.z);
  let pigment=smoothstep(.024,.124,base.r-base.b)*smoothstep(-.014,.032,base.g-base.b);
  let exposed=select(0.,i.tint.z,abs(i.tile)<.5);
  let skin=select(max(cheek,exposed)*pigment*smoothstep(.124,.291,base.r),max(face*(1.-iris),exposed),hero);
  let hair=select(max(step(1.5,i.tile),face*smoothstep(obj.shape.y+.047,obj.shape.y+.084,i.local.y)),step(1.5,i.tile),hero);
  let rim=pow(1.-saturate(dot(n,v)),3.);
  let gloss=mix(.062+.064*face,.154,skin);
  var color=base*(light+vec3f(.085,.042,.020)*skin)*ao;
  color+=gloss*(.34*highlight+.16*sheen)+vec3f(.075,.048,.032)*rim*hair;
  if(iris>0.){
    let ray=reflect(-v,n);
    let window=saturate(dot(ray,normalize(vec3f(-.28,.317,.793))));
    let sky=smoothstep(.016,.94,ray.y);
    let wet=iris*(1.-obj.coach.x);
    let shade=smoothstep(-.004,.006,i.local.y-obj.shape.y+obj.ride.y*.012);
    color*=1.-.26*wet*shade;
    color+=wet*(vec3f(.48,.43,.36)*pow(window,42.)+.24*highlight+vec3f(.085,.105,.12)*sky);
  }
  return color*color;
}
`;
