# Samurai Simulator

Procedural cutting system for a mobile game, with blocks that use real rigid-body physics.

- Swipe through any block to slice it along your swipe line. Pieces can be cut again and again.
- Blocks stand on the ground by friction, so they stay put until cut, then slide, tip and fall.
- Scenes: bamboo grove, torii gate, stone wall, crate tower, pyramid.

## Deploy

1. Create a GitHub repo and push these files to `main`.
2. In **Settings > Pages**, set **Source** to **GitHub Actions**.
3. Open `https://<your-user>.github.io/<repo>/`.

## Install as an app

- Android (Chrome): tap **Install app** on the start screen, or Menu > Install app.
- iPhone (Safari): Share > Add to Home Screen.

## Your icon

Replace `icons/source.png` with your icon (square, 1024x1024 recommended). On each deploy the workflow
generates the 192, 512, maskable and Apple icons from it.

## Code map

- `src/physics.js` rigid-body engine for convex polygons (collisions, friction, stacking)
- `src/cut.js` slicing: stroke vs. body test, convex polygon split, new bodies inherit velocity
- `src/scenes.js` block scenes
- `src/main.js` rendering, input, UI
