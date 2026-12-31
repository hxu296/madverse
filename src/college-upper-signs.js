// Signs of the second floor, lettered in the browser. The sheet holds only
// the strokes. The colour, the surface behind them and the baked light
// come from the model. Arial or its metric twin is on every device.
const face='Arial,"Helvetica Neue","Liberation Sans",Roboto,sans-serif';
// Metres wide and high, pixels per metre, then rows of text: capital
// height, distance of its middle from the top, left edge unless centred.
const number=text=>[.64,.17,330,[[text,.115,.085]]];
const tablet=(text,seats)=>[.19,.12,800,[[text,.034,.032],['Study room',.0125,.071],[seats+' seats',.0125,.094]]];
const signs={
  room2191:[1.5,.2,330,[['Room 2191',.13,.1]]],
  reflection:[1.35,.27,330,[['REFLECTION SPACE',.092,.135]]],
  '2191A':number('2191A'),'2191B':number('2191B'),'2191C':number('2191C'),
  '2191D':number('2191D'),'2191E':number('2191E'),'2191G':number('2191G'),
  tabletA:tablet('2191A',4),tabletB:tablet('2191B',4),tabletC:tablet('2191C',4),tabletD:tablet('2191D',6),
  floor2:[.1,.11,800,[['2',.08,.055]]],
  notice:[.216,.279,900,[['Prayer and',.0125,.04],['Reflection Space',.0125,.063],['A quiet corner, open to all.',.0062,.105],
    ['Please turn off your devices.',.0062,.125],['Share it when others come.',.0062,.145],['Study at the tables outside.',.0062,.165]]],
  // One board beside the elevator doors on each floor.
  up:[.78,.52,540,[['Elevator',.05,.07,.05],['2',.05,.185,.05],['Room 2191',.036,.178,.15],['Quiet study',.024,.231,.15],
    ['Study rooms A–D',.024,.279,.15],['Prayer and Reflection Space',.024,.327,.15],['1',.05,.437,.05],['You are here',.03,.437,.15]]],
  down:[.78,.52,540,[['Elevator',.05,.07,.05],['2',.05,.185,.05],['You are here',.03,.185,.15],
    ['1',.05,.3,.05],['Exit',.036,.293,.15],['Check Out and Information',.024,.346,.15],['Open Book Café',.024,.394,.15],['Books, computers, group study',.024,.442,.15]]]
};
export const sheetSize=[1024,1024];
export const spots={};
let x=4,y=4,row=0;
for(const [name,[w,h,k]] of Object.entries(signs)){
  if(name==='up')continue;
  const W=Math.round(w*k),H=Math.round(h*k);
  if(x+W+4>sheetSize[0]){x=4;y+=row+6;row=0}
  spots[name]=[x,y,W,H];x+=W+6;row=Math.max(row,H)
}
export const signSize=name=>signs[name].slice(0,2);
export function signUV(name){
  const [x,y,w,h]=spots[name],[W,H]=sheetSize;
  return [x/W,(y+h)/H,w/W,-h/H]
}
function write(c,name,x,y){
  const [w,,k,rows]=signs[name];
  for(const [text,cap,middle,left] of rows){
    c.font=`bold ${(cap*k/.716).toFixed(2)}px ${face}`;
    c.textAlign=left?'left':'center';
    c.fillText(text,x+(left||w*.5)*k,y+(middle+cap*.5)*k,(w-(left?left+.03:.04))*k)
  }
}
export function drawSigns(canvas){
  [canvas.width,canvas.height]=sheetSize;
  const c=canvas.getContext('2d');
  c.fillStyle='#000';c.fillRect(0,0,...sheetSize);
  c.fillStyle='#fff';
  for(const [name,[x,y]] of Object.entries(spots))write(c,name,x,y);
  return canvas
}
// The board downstairs is a picture of its own, because the first floor
// and its light are finished.
export function drawBoard(canvas,name){
  const [w,h,k]=signs[name],W=canvas.width=Math.round(w*k),H=canvas.height=Math.round(h*k);
  const c=canvas.getContext('2d');
  c.fillStyle='#24344a';c.fillRect(0,0,W,H);
  c.fillStyle='#c29a5e';c.fillRect(0,0,.012*k,H);
  c.fillStyle='#4d5a6c';c.fillRect(.05*k,.122*k,W-.1*k,1.5);c.fillRect(.05*k,.38*k,W-.1*k,1.5);
  c.fillStyle='#eeece4';write(c,name,0,0);
  return canvas
}
