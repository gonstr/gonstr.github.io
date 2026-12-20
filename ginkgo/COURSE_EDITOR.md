# Local course editor

From the repository root, start the development server.

```sh
cd ginkgo
HOST=127.0.0.1 PORT=3000 npm start
```

Open [the editor](http://127.0.0.1:3000/editor/) on the same computer. The editor and the project save endpoint are available only in development on loopback.

## Edit a course

- Choose Täby or Homeward. Use the hole list and arrows to focus a hole. **Full course** brings back the overview. Scroll to zoom and Shift-drag to pan.
- Use **Select** to drag a tee, basket, tree or rock. Täby 8A and 8B share one tee. Moving a tee leaves the trees in place.
- Choose **Tree**, **Boulder**, **Outcrop** or **Elevation**, adjust the dimensions and click to place. Negative elevation makes a hollow. Overlapping elevation edits add together. Return to **Select** to move, resize, reset or delete an object.
- Use **Undo** and **Redo** while editing. **Test hole** starts a playable preview with the current draft. **Back to editor** returns to the editor. Previews leave regular scores and the saved hole alone.

Täby uses a shared elevation grid. Homeward’s nine valleys have independent terrain and appear in a grid. The map assigns new items to the nearest fairway. The 3D view uses the active hole. Keep Homeward objects in their own valley when dragging.

## Edit in 3D

Choose a hole or select an object on the map, then click **3D**. This loads the playable area around that hole. Use the hole list to move to another part of the course.

- Right-drag to look around, Shift-drag to pan and scroll toward or away from the pointer.
- Fly with **W A S D**, descend with **Q** and rise with **E**. Hold Shift to fly faster.
- **Tee view**, **Basket view** and **Selection** jump to those locations. **Focus hole** resets the camera.
- Use **Select** and drag an object to reposition it. Escape cancels a drag. Use the same tools as the map to add objects or sculpt the ground. Terrain updates when you release the pointer.

Both views share the same draft and undo history.

## Save and publish

The browser stores a draft per course. **Export** downloads a JSON backup and **Import** loads a backup for the selected course. **Revert** restores the saved project version.

**Save to project** writes changes to `src/courseEdits/taby.json` or `src/courseEdits/homeward.json`. Reload [the local game](http://127.0.0.1:3000/discgolf/) to test saved changes. Check nearby holes and any affected story or challenge throws.

Commit the edited JSON with the game and publish through the usual Pages deployment. Deploy the multiplayer Worker with the same revision when moving tees or baskets so online scoring uses the updated targets. Saving locally never publishes.
