# Shift Ahead

**Move the road, not the car.**

A top-down arcade runner made with [Phaser 4](https://phaser.io) for [GitHub Game Off 2026](https://itch.io/jam/game-off-2026) (theme: **SHIFT**).

Swipe the highlighted **next road piece** toward the current road's exit. A piece on the right needs a left swipe, and vice versa; the road beneath the car stays put. Tap to jump over roadblocks. Every meter you drive counts towards unlocking the next world: Beach, Jungle, Desert, Winter and Lava Caldera, with a golden trophy at the end.

## Controls

- **Swipe left/right**, **Left/Right arrows** or **A/D**: shift the next road piece in that direction
- **Tap the left/right side**: shift the next piece left/right
- **Tap the middle of the screen**, **Up arrow**, **W** or **Space**: jump
- **P** or **Esc**: pause

## Run locally

```bash
npm install
npm run dev
```

Build for itch.io: `sh itch/build.sh` (creates `itch/shift-ahead-web.zip`).

## GitHub Pages

The Pages workflow builds and deploys `main` (and the initial deployment branch) to `shift.enclavegames.com`. In this repository's Settings > Pages, select **GitHub Actions** as the source and set the custom domain to `shift.enclavegames.com`. Its DNS CNAME should point to `end3r.github.io`. Once GitHub provisions the certificate, enable **Enforce HTTPS**.

The production build minifies and mangles JavaScript identifiers without publishing source maps. This is lightweight obfuscation, not security: the game runs in the browser and its source is public.
