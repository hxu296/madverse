// Photograph every character for the picker, using the running game.
// Needs a dev server and Chrome.
// CHROME=<path> URL=http://localhost:5173/ node scripts/portraits.mjs [character IDs]
import {mkdirSync,statSync,writeFileSync} from 'node:fs';
import {chromium} from 'playwright';
import {CHARACTERS,isCharacter} from '../src/characters.js';

const DIR='public/art/characters',WIDTH=300,HEIGHT=380,YAW=Number(process.env.YAW)||215;
const requested=process.argv.slice(2);
if(requested.some(id=>!isCharacter(id)))throw Error('Unknown character ID');
const characters=requested.length?CHARACTERS.filter(({id})=>requested.includes(id)):CHARACTERS;
mkdirSync(DIR,{recursive:true});
const browser=await chromium.launch({executablePath:process.env.CHROME,args:['--use-angle=metal','--ignore-gpu-blocklist']});
const page=await browser.newPage({viewport:{width:WIDTH*3,height:HEIGHT*2}});
await page.goto(process.env.URL||'http://localhost:5173/');
await page.click('#play');
await page.waitForFunction(()=>window.tour?.view()==='game',null,{timeout:90000});
await page.evaluate(yaw=>{tour.state.yaw=yaw},YAW);
await page.keyboard.press('u');
await page.waitForTimeout(1500);
await page.addStyleTag({content:'body>:not(canvas):not(:has(canvas)){visibility:hidden!important}'});
let total=0;
for(const {id} of characters){
  await page.evaluate(id=>{
    const {game,state,player}=tour,{drone,pilot}=game;
    game.settings.character=id;
    // Arms at rest, without the drone controller.
    const {company}=pilot;
    if(!company.portrait){
      const draw=company.draw.bind(company);
      company.portrait=true;
      company.remove(pilot.id);
      company.draw=(peer,pose,...rest)=>draw(peer,{...pose,piloting:undefined},...rest)
    }
    drone.takeoff=null;
    const turn=state.yaw*Math.PI/180,away=1.75;
    drone.x=state.x+Math.sin(turn)*away;drone.z=state.z-Math.cos(turn)*away;
    drone.y=player.eye-.16;drone.pitch=-3;drone.yaw=state.yaw+180
  },id);
  await page.waitForTimeout(700);
  const png=await page.screenshot({clip:{x:WIDTH,y:HEIGHT*.55,width:WIDTH,height:HEIGHT}});
  const file=`${DIR}/${id}.webp`;
  const webp=await page.evaluate(async data=>{
    const image=new Image();image.src='data:image/png;base64,'+data;await image.decode();
    const canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    canvas.getContext('2d').drawImage(image,0,0);
    return canvas.toDataURL('image/webp',.8).split(',')[1]
  },png.toString('base64'));
  writeFileSync(file,Buffer.from(webp,'base64'));
  total+=statSync(file).size
}
await browser.close();
console.log(`${characters.length} portraits, ${total} bytes`);
