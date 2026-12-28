# popup-book-textmode

A pop-up book that opens and a Rapunzel tower that rises out of it, drawn in
textmode: the scene is built by sphere-tracing (SDF raymarching) one ray per
character cell, so every cell inside the silhouette carries a glyph. Below the
scene a code panel scrolls the source that produces it.

Open index.html (or the GitHub Pages link) and it plays on a loop.

- `src/engine.js`   glyph atlas, camera, rasteriser, bloom, background
- `src/scene.js`    point-cloud geometry (legacy path) + lantern layout
- `src/timeline.js` camera keys and the render timeline
- `src/ray.js`      the SDF raymarch renderer (the current default)
- `src/panel.js`    the code panel
- `src/listing.js`  the C++ listing shown in the panel
- `src/main.js`     canvas wiring, ?t= and ?bench= hooks
