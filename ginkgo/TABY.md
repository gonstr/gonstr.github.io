# Täby Discgolfbana, Erikslund

Press **H** in the game and select **Täby Discgolfbana**. The 18-hole Free Play route is 1,528 m, par 58. It uses 8B. Selecting 8A substitutes a shorter par 3 for the eighth hole, then continues to hole 9. The two baskets have separate personal bests. First Flight keeps its own Free Play and Challenge sessions.

## Playing together

Finish hole 2 to meet David and accept or decline a five-hole match on 3–7. You tee off first on 3. David follows with a high backhand hyzer over the trees. David announces and takes one free rethrow per match, on either 4 or 6. On 7 he always misses right and gets no replay. Press **C** for the match scorecard. After the high five on 7, play 8B solo.

Finish 8B to meet the golfer on the crest. Accept to play holes 9 through 18 together, or decline to continue solo. Tom starts on 9. After both tee shots, whoever is farther from the basket plays next. Equal distances switch the turn. The lower score tees off next and ties keep the same starter. Restarting resets both lies. Personal bests count only the human player's throws. Reopening the game in the same browser restores the last course, mode and hole at the tee. Paired holes also remember Tom, who starts and whether she has the flower.

Short scenes play between throws or when both players finish a hole. Press **Space**, **Escape** or **Skip** to move on. The flower from hole 11 stays in her hair for the rest of the paired round, even if you skip the scene. On 16 Tom returns the disc she finished with.

Tom uses suggested lines for familiar landing zones and compares simulated flights when recovering from trouble. Aim, power and putt errors vary. Both players throw through the same physics world. After both finish 18, review the match result and choose Continue. David joins Anna and Tom for the walk back. Anna and Tom take hands on the path. The camera settles as the round summary appears, and the three continue behind the tennis hall toward the parking lot.

For a putt on either course, click or press Space once as the moving dot crosses the centre of the figure eight. Both axes use the dot's visible position. Longer putts have a smaller target and faster sweep. Off-centre contact can deflect off the chains.

## Reconstruction

The distances, bends, par values, paths and key trees follow the photographed tee signs and the [course overview](https://udisc.com/courses/taeby-discgolfbana-UsMm/photos). The layout uses the [club's revised 75 m ninth](https://tabydiscgolfklubb.se/taby-discgolfbana/) in place of the 125 m sign. The 10 m island and marked tree at 15 are visual landmarks. Free Play counts throws without tournament penalties. The Swedish hole names are descriptive names for the game.

Coordinates are estimates. The 1296 × 887 satellite screenshot was aligned against nearby streets, the football pitch and buildings using [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Positions in the layout table are image pixels, with north up. The map transform in `src/taby.js` converts the midpoint to a grid position, rotates each local frame to the tee-to-basket bearing and fits the centreline to the signed length. It keeps one metre of terrain per metre of play. The tees and small areas around the pins are levelled. The shared eighth tee uses one frame for both baskets. The ninth tee is fitted to the hilltop rather than the overlapping map symbols.

Each hole is a separate scene. Tree gates are local offsets in metres from the fairway centre at the specified downrange distance. Individual tree positions, species, heights, rock outlines, undergrowth, trail edges and stream locations are interpretations of the signs and photos. Forest infill uses a repeatable seed. The display and Rapier use the same tree, boulder and brush records, ground mesh and surface classifier. Crowns and bushes slow discs. Solid branches, trunks and stones deflect them. The flight preview shows free air and ground, so it can extend beyond an obstacle.

## Erikslund surroundings

The path lines and simplified building footprints in `src/erikslund.json` are adapted from [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Path rows contain a type and successive pixel pairs. Building rows give a type or name, centre, width, depth and clockwise angle from east in degrees. Brinkskolan is represented by three wings. The two pitches and surrounding tree belts use the same overview coordinates in `src/erikslund.js`.

Paths affect ground contact. Buildings use simple box colliders and cycleway lamps use cylinders. The sports equipment, distant tree belts, fences and architectural details are scenery. Building heights, colours, pitch furniture and lighting are artistic estimates.

## Terrain

Adapted from [Markhöjdmodell Nedladdning](https://geotorget.lantmateriet.se/geodataprodukter/markhojdmodell-nedladdning-api), © Lantmäteriet, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The 1 m source tile is `m659_67.tif` (EPSG 5845). The 1,000 × 700 sample crop starts at the north-west corner E 672450, N 6595700. Samples are row-major little-endian unsigned 16-bit centimetres. The site serves this local crop without requiring a login. To regenerate it with Python, numpy and rasterio from the ginkgo directory, run

```sh
python3 tools/taby_terrain.py ~/Downloads/m659_67.tif
```

Keep raw photos, satellite images and the full TIFF outside the site.

## Verification

Run `CI=true npm test -- --watchAll=false --runInBand`. The Täby test plays every route in Rapier, using the real terrain, reachable power values, half-degree aim increments and centered putts. It probes the individually placed trunks, tests distances and checks the shared eighth tee. The original challenge tests cover First Flight.
