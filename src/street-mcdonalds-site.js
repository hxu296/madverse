// McDonald’s, 1102 Regent Street. Kept apart from the model so that the
// street furniture can reserve the sign post without loading the facade.
export const mcdonaldsId=102755350;
/** The post of the corner sign, in the planted island at Mills Street. */
export const pylon=[-345.4,1020.6],pylonRadius=.2;
/** Concrete walk around the walls. The map left a strip of grass here. */
export function mcdonaldsGround(w,apron){
  if(w.buildings.some(b=>b[0]===mcdonaldsId))
    apron([-382.7,983,-359,983,-359,1010.8,-382.7,1010.8])
}
export function postMcdonalds(w){
  if(w.buildings.some(b=>b[0]===mcdonaldsId))w.circle(...pylon,pylonRadius,'furniture')
}
