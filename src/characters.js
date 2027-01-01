// Everyone a player can be. The first four are the defaults for the seats
// in a friend room.
// `style` sets the build and stance. These styles carry no backpack.
export const CHARACTERS=[
  {id:'f09',name:'Blue parka',style:3},
  {id:'m11',name:'Green plaid shirt',style:7},
  {id:'m07',name:'Red flannel',style:16},
  {id:'m16',name:'Madison shirt',style:21},
  {id:'f04',name:'Russet fleece',style:3},
  {id:'f05',name:'Red puffer and scarf',style:13},
  {id:'f07',name:'Green blazer',style:3},
  {id:'f14',name:'Wisconsin sweatshirt',style:13},
  {id:'m04',name:'Navy jacket',style:21},
  {id:'m06',name:'Red henley',style:7},
  {id:'m09',name:'Blue sweatshirt',style:21},
  {id:'m17',name:'Track jacket and cap',style:7},
  {id:'m20',name:'Mendota hoodie',style:21}
];
const DEFAULTS=4;
export const isCharacter=id=>CHARACTERS.some(c=>c.id===id);
export const characterStyle=id=>CHARACTERS.find(c=>c.id===id).style;
export const defaultCharacter=seat=>CHARACTERS[(seat??0)%DEFAULTS].id;
