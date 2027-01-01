# Inside the Nicholas Recreation Center

Walk in from West Dayton Street and press **Enter** at the glass doors under the sign, or at the second pair of doors a little farther east. Both lead into the lobby, and the two halves of the lobby doors lead back out to them. The doors on Lake Street stay closed. Five levels are open, joined by the main stair and by the elevator beside it. At the elevator press the number of a floor, or **0** for the Lower Level.

A link can open a room directly: [the lobby](https://odysa.github.io/madverse/?inside=nick), [the pool](https://odysa.github.io/madverse/?inside=nick&start=pool) or [the track](https://odysa.github.io/madverse/?inside=nick&start=track). The other names are `power-house`, `revolution`, `fitness`, `pool-stands`, `courts-1-2`, `level-2`, `momentum`, `level-3`, `turf`, `courts-3-6`, `courts-7-8`, `spark`, `balance`, `racquetball` and `elevation`.

## What you can visit

| Level | Open |
| --- | --- |
| Lower Level | Soderholm Family Aquatic Center with the 50 m pool and diving well, Power House, Revolution Studio |
| 1 | Lobby and welcome desk, fitness floor, pool stands, Courts 1 and 2 |
| 2 | Cardio floor, Flex Deck, Momentum Studio |
| 3 | Strength floor, turf and sprint ramp, Courts 3 to 8, Spark and Balance studios |
| 4 | Running track, two racquetball courts, Elevation Studio |

Press **X** beside an empty bench, sofa or bleacher to sit down. On Courts 7 and 8 press **L** for badminton. Locker rooms, restrooms, offices, the two Wellbeing rooms and the exit stairs stay behind closed doors. You can walk on the pool deck, not swim. People, team colors on the walls and the scores on the boards are made up. Donor names, photos of athletes and logos are left out.

## What is measured and what is an estimate

| Part | In the game | Basis |
| --- | --- | --- |
| Walls, columns, stairs, openings | The architects’ plans of July 2021 | Checked against the official floor map. They fit the building’s outline on OpenStreetMap to about 0.5 m, 1.1 m at worst |
| Height of the floors | 4.78 m below Level 1, then 5.49 m from floor to floor | Printed on the city’s drawings of 2017, which are design drawings |
| Street doors | 0.71 m below Level 1, level with the sidewalk in the game | City drawings. Where the floor slopes up is an estimate. The plans show one pair of doors into the lobby, the outside of the game two |
| Courts | 84 by 50 feet, eight of them | Plans. Only the groups 1 and 2, 3 to 6 and 7 and 8 are published, so single numbers in 3 to 6 are not shown |
| Power House | 12 racks and 6 cable machines | Stated by Rec Well. The list may be older than the renovation of 2025 |
| Level 3 | 9 racks, 4 cable machines, 4 adjustable benches | Stated by Rec Well |
| Flex Deck | 4 adjustable benches, 2 arm cranks, a stretching cage | Stated by Rec Well |
| Other machines, bikes, lockers, seats | Kind and color from photos | Numbers and places are estimates |
| Ceilings and lamps | 3.9 to 4.1 m above most floors, about 9 m clear over the large courts | Estimates from photos |
| Diving platforms and boards | Tower with platforms at 3, 5, 7.5 and 10 m, springboards of 1 and 3 m | From a pool directory read in a search index. Shapes are estimates |

The outside ([#336](https://github.com/odysa/madverse/issues/336)) is lower than the city’s drawings. Its three metal bands run about where Levels 2, 3 and 4 begin. The main roof follows right above the third, about 6 m below the real one, and the raised roof over the west courts ends about 2.5 m below it. So there is more of Level 4 inside than you see from the street. Solid and glass parts of the front do not always match the windows inside, which follow the plans. The view through the windows is a simple drawing of the surroundings.

## Sources

Read on January 1, 2027.

- [Official floor maps](https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/06/Nick-Floor-Maps.pdf), June 1, 2021.
- [Donor page with room sizes](https://recwell.wisc.edu/givetothenick/) and the architects’ plans of July 2021: [Lower Level](https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/07/DonorSpaces-Nick_LowerLevel.png), [1](https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/07/DonorSpaces-Nick_Level-1.png), [2](https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/07/DonorSpaces-Nick_Level-2.png), [3](https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/07/DonorSpaces-Nick_Level-3.png), [4](https://recwell.wisc.edu/wp-content/uploads/sites/659/2021/07/DonorSpaces-Nick_Level-4.png).
- [City of Madison file 43950](https://madison.legistar.com/LegislationDetail.aspx?ID=2804768&GUID=487423D5-482A-45B1-B4E0-9648E909150E), December 2016 to April 2017, for the heights.
- [Rec Well on the Nick](https://recwell.wisc.edu/locations/nick/), [accessible equipment](https://recwell.wisc.edu/accessibility/) and [the renovated Power House](https://recwell.wisc.edu/2025/08/28/all-about-the-new-powerhouse/) of August 28, 2025.
- Photos for materials and furniture: [UW news](https://news.wisc.edu/new-recreation-center-is-known-by-its-nick-name/) of November 11, 2020, [the grand opening](https://news.wisc.edu/nick-grand-opening-makes-it-official/) of September 17, 2021, [On Wisconsin](https://onwisconsin.uwalumni.com/welcome-to-the-nick/) of spring 2021 and [the architects](https://www.hok.com/projects/view/university-of-wisconsin-madison-nicholas-recreation-center/).
- Outline: [OpenStreetMap way 1000383053](https://www.openstreetmap.org/way/1000383053), © OpenStreetMap contributors under the [ODbL](https://www.openstreetmap.org/copyright).

The game contains no copy of these photos, plans or signs.

## Change the building

`src/nick-plan.js` holds rooms, walls, stairs and lamps, `src/nick-gear.js` the equipment and the people, `src/nick-signs.js` the desks, doors and names. The light is computed once and stored in `public/inside/nick.bin`. Any change to walls or equipment needs a new file:

```sh
node scripts/venue-bake.mjs src/nick-room.js public/inside/nick.bin
node tests/nick-inside.mjs
```

The first command takes one to two minutes. The test says so when the file does not belong to the building. It also walks to every open room, climbs the stairs, and looks for blocked seats and people who run into something.
