# The Sunday Three

Run `npm run friends` in `ginkgo` after installing the website dependencies.
The output is `sundaythree.html` in the repository root. Only that file is needed.
The build embeds the game code, Rapier, the Täby elevation data and notices.
The production build also publishes it at `/sundaythree.html` on GitHub Pages.

Open the saved HTML in a desktop browser with WebGL 2. Choose David, Maxi, Tom,
Kevin or Paul McBeth to play all 18 holes. Kevin and Paul each take Tom’s spot
against David and Maxi. Kevin can slip on 10% of tee shots. Paul gets a longer
perfect release window and favorable tree kicks with Champ Luck. The other two use the same physics engine. Every
player tees off, then the farthest remaining player throws. Lower scores
start the next hole. Ties preserve the previous order.

The wind arrow points where the breeze is blowing relative to your aim.

Drag to aim. A and D adjust lean, F switches stance, B opens the bag and
V toggles the guide. Hold and release the mouse or Space for power.
Within 18 m (21 m for Maxi, 23 m for Kevin, 25 m for Paul), click once as the dot crosses the centre. Space skips a computer
throw or animation. Press C on your turn to see the scorecard.

With Kevin’s short guide, V activates Director’s Cut for the next throw.
It shows the full flight path three times per round. Uncheck Short guide
before starting to toggle the flight path freely instead.

David gets two free rethrows per round. When playing as David, check the
indicator under the scores. Click Rethrow or press M after a miss and before
your next throw. A computer throw already in progress finishes first.
A prompt appears only when both the tree hit and the final lie are within
half the projected throw distance.
Computer David judges each throw by the distance left and any tree hits.

Progress resumes at the tee if the browser permits local storage for files.
Opening in another browser or moving the file can start a separate save.
The game does not transmit scores. Save results from the final scorecard.
