# Resonance

*Working title · Game design notes · Contains discovery and ending spoilers*

A first-person puzzle game about learning to see connections. You send a ripple across a shallow basin and watch a flower open. Hours later, standing on a hillside, you recognize the same arrangement in a garden you've walked through dozens of times. You try the same gesture. The garden answers.

**The central discovery is that the player has been learning what counts as a puzzle.**

[Play the 50-puzzle prototype](./resonance.html) · [Facets](./facets.html) · [Facets Lab](./facets-lab.html) · [Wave Field](./wave-field.html) · [Wave Regions](./wave-regions.html) · [The Witness Lab](./witness-lab.html) · [Jump to the chapter guide](#teaching-and-difficulty)

The standalone HTML prototype tests the puzzle mechanics. The 3D world, camera, environmental puzzles and story described here are design directions for the next stage.

## What we want to preserve

- **Resonance.** One gesture sends out a pulse. A handful of consistent rules lets a small action set off a chain of consequences.
- **Perspective.** Changing where you stand can reveal a playable arrangement among familiar objects. Give players the pleasure of finding that view themselves.
- **Interconnectedness.** Solving a puzzle changes the world. Much later, the player may understand what that change meant somewhere else.

The player progresses primarily through knowledge. Wherever possible, let a curious player make a discovery early. If they recognize a pattern on their first visit and try the right gesture, reward them.

## What the player does

Explore freely in first person. Follow a sound, notice an unusual arrangement, walk closer. Interact with a small installation and the camera gently settles into a useful position. Aim a pulse, release it and watch the response. Experiment, undo, try again. Leave the view at any time and return to where you were standing.

**There is no universal top-down puzzle view.** A basin might be easiest to read from above, a wall instrument face-on, a series of bells from an oblique angle across a courtyard. The objects stay in the world throughout. You might spot a solution before walking up to them.

Early on, the camera does the work of finding a good vantage point. Eventually the player does that work. Keep the pulse gesture available during ordinary exploration from the beginning. Avoid announcing the change with a new ability, tutorial or special prompt.

## The playable rules

Each board gives the player a limited number of drops. A drop creates a circular wave. Each object responds when the wave reaches its center. Let every echo finish before checking the result. All pearls and shells must be lit, with no shell broken.

| Object | What happens when a wave reaches it | Possible expression in the world |
| --- | --- | --- |
| Pearl | Toggles between lit and unlit on every hit. Some start lit. | A flower opens or closes |
| Diamond | Emits another wave from its own position. | A bell rings or a crystal hums |
| Segmented shell | Lights on the first hit and breaks on the second. | A delicate glass blossom |
| Split diamond | Stores one hit, then emits on the next. The charge can carry between drops. | A reservoir fills and spills |
| Remote diamond with a dashed thread | A hit at the inlet sends a wave from the distant outlet after a short delay. | Paired plants joined by visible roots |
| Fixed line or hollow box | Each edge blocks waves from either side. You can start a pulse inside a box. | A stone screen or a garden wall |
| Glass divider or hollow glass box | The blue outline becomes translucent on the first hit and fades away as it blocks the second. Hitting several sides with one pulse counts once. A third wave can pass through. | A frozen sheet of water |

Gold marks a resonator, turquoise marks a pearl, and red marks a broken shell. The white aiming preview shows where a player's drop will reach. Hovering highlights one step of the chain. The fine lines show which objects a wave can reach. The dashed thread connects a remote inlet to its outlet.

Each emitter can fire once per drop, keeping loops finite. Two waves reaching an ordinary pearl flip it twice, even if they arrive together. A charged diamond can receive both hits during one chain. Undo restores the state before the drop, including charges and broken shells.

Puzzles 1–10 use the same reach for the initial wave and its echoes. Puzzles 11–40 shrink the initial radius from 144 to 86 board units while echoes retain their original reach. In Chapter V, the player’s radius grows to 210. The chapter uses only pearls, shells and barriers, so every shadow comes from the player’s own pulse.

## Two kinds of progression

The player is learning how waves behave and where those rules apply. We can advance either idea while keeping the other familiar.

| Stage | What the player encounters | What they might conclude |
| --- | --- | --- |
| Instruments | Stone basins, wall pieces and small fountains with assisted views | “I can play these objects.” |
| Rooms | A viewing platform overlooking an entire greenhouse | “The whole room is the puzzle.” |
| Perspective | A tower where scattered plants and structures fall into a familiar arrangement, with no camera assistance | “I can find the view myself.” |
| Return | An overlook above several previously solved basins | “Those puzzles are pieces of another puzzle.” |
| Landscape | A summit overlooking regions connected by waterways and sound | “I've seen this arrangement before.” |

These are discovery beats, not mandatory gates. Plant the later discoveries in the scenery early. Leave room for players to find them in surprising orders.

### A moment worth building toward

Three basins in the starting garden glow softly after the player solves them. Each has already served a clear purpose. Water runs, a gate opens, a path becomes accessible.

Much later, a hillside path brings the player above the garden. From one stretch of that path, the three glowing basins form a configuration they remember from an early lesson. Nothing takes control of the camera. There's no prompt.

The player sends a pulse between them. The basins answer in familiar notes, now deep enough to carry across the valley. Water starts moving through a channel the player crossed hours ago.

Give this discovery a simple solution. **One pulse can be enough when recognizing the puzzle is the hard part.**

A possible ending takes this idea to its largest scale. From the summit, the first lesson appears again in the landscape. Design the opening arrangement and the distant view together so the resemblance is unmistakable in hindsight.

## Teaching and difficulty

Introduce each behavior through a small, readable experiment. Let a player try a plausible move, see why it failed, and test a new idea immediately. Keep shape, motion and sound recognizable across scales, even as a flower becomes a grove or a bell becomes a tower.

Each chapter uses ten boards to teach one idea. Start with a clear response, repeat it with a small change, then combine it with an earlier rule. The Roman numerals select chapters and the ten dots select boards within the current chapter.

| Chapter | What the player can discover | What to watch for in a playtest |
| --- | --- | --- |
| [I · Resonators, 1–10](./resonance.html#1) | A wave can start another wave. A pearl hit twice returns to its initial state. | Can the player explain why a pearl briefly lit up and went dark? |
| [II · Fragile pearls, 11–20](./resonance.html#11) | The segmented pearl must receive exactly one hit. On 12 and 13 one pearl changes its starting state. On 15 and 16 the same shell sits between two resonators. | Does the player start protecting the shell from both their own drop and later echoes? |
| [III · Charged resonators, 21–30](./resonance.html#21) | The split diamond counts arrivals. On 21–23 there are two drops. On 24–26 the same two hits must come from a single drop and its echoes. | Does the player recognize a half-filled diamond and predict which wave will fill it? |
| [IV · Remote resonators, 31–40](./resonance.html#31) | A wave starts at the far end of a thread. Practice each end separately before adding a charged diamond. | Can the player trace one remote effect before trying the two-link finale? |
| [V · Walls, 41–50](./resonance.html#41) | Explore shadows with one pulse on 41–43. Shelter lit pearls on 44. On 45, watch a blue divider fade over two hits and use the opening on the third pulse. Cover the perimeter of a hollow box on 46, then repeat the glass lesson across three lanes on 47. Overlap waves around parallel walls on 48 and through a gap on 49. On 50, use the hollow glass box to protect the surrounding shells until the last pulse. | Can the player predict the shape of the pulse and use both sides of the glass before it fades? |

**Difficulty target.** In the earlier 30-board playtest, a large board with independent groups was easier to understand than smaller boards with several long-range interactions. The former puzzle 25 is now puzzle 40, the only two-link board. Use it as the upper difficulty reference for now. Give players simpler discoveries again at the start of each chapter.

**Wall test.** For puzzles 41–44, 46 and 48–49, remove each wall segment or hollow box in turn and leave the drop budget unchanged. For 45 and 47, keep the fixed lanes in place and test the glass divider both absent and permanent. Run the same test on the glass box on 50. If a solution still exists, revise the layout. Also check with all barriers removed. On 45, removing both lines permits other solutions. The fixed partition isolates the final pair for the introductory exercise. The player should be able to use a shadow to achieve something that careful aiming alone cannot reproduce.

A solved board alone tells us little about understanding. Watch whether players can predict an outcome on the next variation. If they rely on repeated guesses, try a simpler pair of layouts that isolates the confusing interaction.

## Place, sound and story

Picture a quiet, abandoned botanical garden in early morning. Sunlit limestone, turquoise water, cypress trees, overgrown stairs and distant mountains in haze. A stylized, painterly 3D world with little visible interface. A trickle behind a wall invites exploration. Each pulse adds a note, and a distant answer can draw the player toward its source.

The gardens gradually give way to wild terrain. A geometric basin becomes an overgrown pond, then a lake. Familiar relationships survive as the edges of the puzzle disappear.

**Working story hypothesis.** At first, the instruments suggest that the people who lived here invented resonance. Their workshops contain experiments, unfinished models and carefully cultivated plants. Far beyond the gardens, the same behaviors occur in places untouched by construction. Perhaps the instruments were attempts to understand something already present in nature.

Let the player reach that conclusion through play. A tiny working model in a workshop could reproduce the behavior of a valley they will discover much later. Leave who built the gardens and why they left open for now.

## Next playable experiment

Build one small first-person courtyard in Three.js. Keep the existing HTML puzzles available for testing rules independently.

1. A path leads under an arch toward a shallow basin with one flower. The camera settles above the water when the player interacts.
2. Solving it sends water along a dry channel. Its sound leads to a second installation built into a wall, viewed face-on.
3. Solving the second opens a gate to a hillside path overlooking the courtyard.
4. From the path, the two installations and a third landmark form a familiar pattern. Let the player try a pulse freely, without a prompt or camera lock.

The experiment succeeds if players can read the same rules from different angles, follow a consequence through the space and feel that they discovered the overlook interaction themselves.

### Questions the courtyard should answer

- How does a player aim a pulse during free exploration using the same gesture they learned at an instrument?
- When objects sit at different depths, does reach follow their apparent spacing from the player's viewpoint or their physical distance? Test a layout where the two interpretations disagree.
- How much can the player move around the ideal viewpoint and still solve the puzzle? Give them enough room to feel clever without hunting for a precise pixel.
- How do we signal a successful large-scale pulse while preserving the solved state and open paths of its smaller components?

## Facets

[Start with Separation](./facets.html), [try Pairs](./facets.html#11), [Diamonds](./facets.html#21), [Shapes](./facets.html#31), [Neighbours](./facets.html#41), [Sprouts](./facets.html#51), [Mirrors](./facets.html#61), [Twins](./facets.html#71), [Exceptions](./facets.html#81) or [build a board in Facets Lab](./facets-lab.html#editor). Each cut follows a horizontal or vertical grid line across a single rectangular piece. Empty pieces are allowed.

- In puzzles 1–10, separate black dots from white dots. The first boards shift the dividing line away from the centre before changing its direction. The first four boards take one cut, the next four take two, and the last pair takes three and four.
- In puzzles 11–20, each star also needs exactly one other symbol of its colour in its piece. A second star or a dot can be its partner. Puzzles 14 and 15 swap only the stars, so separating the dots alone no longer picks the right cut. Pairs of different colours may share a piece.
- In puzzles 21–30, a cut must go through each gold diamond. A cut can reach several diamonds, but an earlier perpendicular cut can split the line into separate segments.
- In puzzles 31–40, a frame describes its piece. Square frames need equal dimensions. A wide frame needs more columns than rows, and a tall frame needs more rows than columns. The exact aspect ratio is free.
- In puzzles 41–50, matching rings belong in separate pieces sharing a stretch of edge. Contact at a corner is insufficient. Each colour has its own pair. Only dots and stars count towards star pairings.
- In puzzles 51–60, each piece must contain exactly one sprout. This constraint applies only to boards with sprouts. A cut that strands a piece without a sprout causes it to flash red and resets the puzzle.
- In puzzles 61–70, the lavender double seam reflects the preview and the cut. One move costs one tick even if it creates two seams. A cut that reflects onto itself happens once.
- In puzzles 71–80, the two equals signs must sit in separate rectangles of identical dimensions. A quarter turn is allowed. The rectangles can be far apart.
- In puzzles 81–90, each three-spoked mark must repair a conflict by cancelling one dot, star or frame in its piece. Separate multiple three-spoked marks. Diamonds, sprouts and paired symbols remain active.

Use puzzle 20, previously 18, as the current difficulty ceiling. Aim for small boards with a few plausible moves, repeated layouts with one meaningful change and at most four cuts. Reserve four cuts for the chapter finale.

Hover over a grid line to preview the segment. Click or tap to cut it. Press R to restart or Z to undo.

Triangles remain available for custom boards in the lab. Each triangle counts one side formed by a cut. The editor supports two to eight rows and columns and a limit of one to ten cuts. Only diamonds sit outside cell centres. In the version 2 JSON format, each entry in `dots` gives the zero-based column, row and symbol type (0 for a white dot, 1 for a black dot, 2 for a white star, 3 for a black star, 4–7 for one to four triangles, 8–10 for square, wide and tall frames, and 11–12 for blue and coral rings, 13 for a sprout, 14 for a twin and 15 for cancellation). Set `mirror` to `vertical` for left/right reflection, `horizontal` for top/bottom reflection or `null` for none. The optional `diamonds` array holds grid-edge midpoints. Exactly one coordinate must be a half-integer. The solver considers reflected pieces together. When a cut separates matching rings or twins, it remembers the geometry needed to test those pairs across the cut. Drafts and completed puzzles stay in local browser storage.

Run `node --test facets.test.cjs` to replay the 90 solutions, check the chapter difficulty limits and compare the solver with exhaustive search on small boards.

## Wave Field

[Play 15 rooms](./wave-field.html). Move one or two continuous sources to keep all the pearl rings green together. White pearls need vibration, gold pearls need stronger vibration, and black pearls need quiet. An amber diamond is a fixed source. Dashed outlines limit placement.

The simulation uses a damped wave equation with reflective stone and absorbing pool edges. Each pearl measures vibration across a full period. Every change allows the waves to travel before the puzzle checks for sustained success. The numbered rooms cover propagation, openings, reflection, interference and silence.

## Wave Regions

[Play 15 puzzles](./wave-regions.html#1) or [build a level](./wave-regions.html#editor).

Drop a wave anywhere. Its circle stays on the board. Two pearls share a region if exactly the same waves reached their centers. All untouched pearls share the outside region. A black pearl and a white pearl must have at least one wave that reached only one of the pair.

Puzzles 6–10 add gold rings that need at least one hit and coral crosses that must stay untouched. Puzzles 11–15 add lavender pearls that need exactly two hits.

The editor checks every whole-unit drop position and groups positions that reach the same pearls. It counts solutions using the fewest drops, ignoring drop order. This lets you check how many different strategies work while leaving room to aim. Copy a level to share it as JSON.

## The Witness Lab

[Build a level](./witness-lab.html#editor) or [play the 15 examples](./witness-lab.html#1). The Witness Lab is independent of the 50 original Resonance puzzles.

Drag from any gold start to any mint exit, connecting neighboring pegs horizontally or vertically. Keep dragging to chain steps. Tap any peg with Start to add or remove a starting point. Finish points stay on the rim. At least one of each must remain. Retrace a span to undo it. Each peg can be used once. There is no bend limit. **R** restarts a playtest and **Z** undoes one move or edit.

| Mark | Where it goes | Rule |
| --- | --- | --- |
| Black or white dot | Cell center | Each region may contain only one color. Keep the string clear of the dots. |
| White stroke | Edge midpoint | Trace the stroke along its axis, in either direction. |
| Gap | Edge midpoint | The string stops at the missing section. |

**Lines** follows the direction of the selected edge. **Gap** removes a section of the same length.

**Solvable?** checks the current board. **Show solution** numbers the pegs along one valid route. The checker reuses a verified solution if one exists. Otherwise it searches only the four neighboring pegs at each step. Large boards can take a long time to rule out. Stopping the search leaves the result unknown. Editing the board cancels the search and clears the route.

The editor keeps one local draft. **Test puzzle** plays the current board. Solving it records a route, which a later edit clears. **Copy level** exports compact JSON with an optional solution. **Import** reopens a level. Keep a copy of each board you want to save before starting another.

The format uses cell counts for columns and rows. Coordinates count right and down from the upper-left peg at `[0,0]`. Half steps indicate midpoints. Version 2 stores all starts and ends. Importing older drafts keeps compatible marks and removes diagonal requirements, crossings and obsolete solutions. This example requires a horizontal span and has a gap at the top.

```json
{"stringLab":2,"cols":2,"rows":2,"starts":[[0,1],[0,2]],"ends":[[2,1],[2,2]],"horizontal":[[1.5,1]],"gaps":[[1.5,0]]}
```
