// The motorcycle seen from outside.
//   const shop=new Motorcycles(light), bike=shop.create();
//   scene.add(bike.root);            // origin on the road between the wheels
//   bike.detail(2);                  // 2 close by, 1 across the street, 0 far
//   bike.pose(travel);               // metres ridden, turns the wheels
// dispose() both when done.
import * as T from 'three';
import {machine,glazing,joints} from './motorcycle-body.js';
import {machineFinish} from './motorcycle-surface.js';
import {about} from './motorcycle-front.js';
import {wheels} from './motorcycle-shape.js';

const spin=new T.Quaternion(),X=new T.Vector3(1,0,0);

export class Motorcycle{
  constructor(shop,level){
    this.shop=shop;this.level=-1;
    this.moves=Array.from({length:4},()=>new T.Matrix4());
    this.uniforms={moves:{value:this.moves},dye:{value:new T.Color(0xe9e7e1)}};
    this.finish=machineFinish(shop.light,this.uniforms);
    this.root=new T.Group();this.root.name='Motorcycle';
    this.solid=new T.Mesh(undefined,this.finish[0]);
    this.glass=new T.Mesh(undefined,this.finish[1]);
    // The clear screen comes last, over people and the rest of the bike.
    this.glass.renderOrder=12;
    this.root.add(this.solid,this.glass);this.detail(level);this.pose()
  }
  detail(level){
    if(this.level===level)return;
    this.level=level;[this.solid.geometry,this.glass.geometry]=this.shop.parts(level);
    this.glass.visible=level>0
  }
  pose(travel=0){
    for(const [name,{y,z,r}] of Object.entries(wheels))
      about(this.moves[joints[name]],new T.Vector3(0,y,z),spin.setFromAxisAngle(X,travel/r))
  }
  dispose(){this.root.removeFromParent();for(const m of this.finish)m.dispose()}
}
// Every motorcycle shares three sets of geometry, built on first use.
export class Motorcycles{
  levels=[];helmet=null;
  constructor(light){this.light=light}
  parts(level){return this.levels[level]??=[machine(level),glazing(level)]}
  create(level=0){return new Motorcycle(this,level)}
  dispose(){for(const set of [...this.levels,this.helmet])for(const g of set??[])g.dispose();this.levels=[];this.helmet=null}
}
