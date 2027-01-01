# A walk through the Bakke

Enter from the court on Observatory Drive. The ice rink is on the right, Courts 1 and 2 are on the left. Both are open to everybody in the game. Behind the gates are the atrium with the strength floor, the white stair, the pool and Courts 3 and 4. The stair and the elevator lead to the gallery on floor 2, to the fitness floor, Halo, the turf, the climbing wall and Courts 5 to 8 on floor 3, and to the track, Orbit and the lake windows on floor 4.

This is a reconstruction from public sources. It does not describe current access, opening hours or accessible routes. Offices, locker rooms, the kitchen and the roof terrace stay closed.

## Sources

| What | Where it comes from |
| --- | --- |
| Rooms, walls, holes in the floors, stairs | [Floor maps of April 2024](https://recwell.wisc.edu/wp-content/uploads/sites/659/2024/04/Bakke-Floor-Maps-04262024.pdf) and the [floor plans shown to donors in 2021](https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/06/DonorSpaces-Nat_Level-1.png). Where they differ, the newer map counts. |
| Colors and materials | Photos by [the architects](https://www.kahlerslater.com/expertise/sports-and-recreation/university-of-wisconsin-madison-recreation-wellbeing-center) and [Rec Well](https://recwell.wisc.edu/locations/bakke/) |
| Ice, pool and climbing wall | Rec Well on the [rink](https://recwell.wisc.edu/locations/icerink/), the [pool](https://recwell.wisc.edu/pools/pool-cove/) and [climbing](https://recwell.wisc.edu/locations/climbing/) |

The scale comes from basketball courts of 84 by 50 feet. With it the ice measures 200 feet and the short track an eighth of a mile, as published.

Pages and photos were read in December 2026.

## Estimates

- All heights. Plans and a photo show 31 steps per floor, which fits 18 feet. The outer walls of the game are lower. Nobody sees both at once.
- The number and place of machines, racks, tables and seats. Kinds and colors follow the photos. The red stand by the rink is 26 meters long, as on the map. [RINK magazine](https://read.uberflip.com/i/1504285-july-august-2023/17) of July 2023 gives room for 270 people, and the game draws it as benches without single seats.
- Everybody in the building is made up, and so are the score, the clock times and the pictures on the walls.
- The place and size of the climbing walls within their area, the shoe lockers beside them, the boards and glass of the rink, lamps and roof beams.
- The hoops of Courts 1 to 4. Photos show only those of Courts 5 to 8, which hang from the roof on white frames.
- The north door of Courts 1 and 2 is shut, so the way to the members' floors leads through the gates.

## Working on it

`src/bakke-shape.js` holds the outlines, `src/bakke-plan.js` floors, walls, glass, rails, stairs and lamps, `src/bakke-gear.js` the equipment, `src/bakke-climb.js` the climbing walls, `src/bakke-signs.js` the signs, `src/bakke-people.js` who is there and `src/bakke-fixtures.js` what else is drawn by hand. u runs east and v south, in meters from the front door. After a change run `node scripts/venue-bake.mjs src/bakke-room.js public/inside/bakke.bin` and `node tests/bakke.mjs`. Look at it with both renderers and run `node tests/renderer-parity.mjs`.

The test walks to every area and seat, climbs the stairs both ways and keeps the bake under 700 KB. Aim for at most 60 draw calls and 400,000 triangles in a view. Moving people does not change the bake, moving anything else does.
