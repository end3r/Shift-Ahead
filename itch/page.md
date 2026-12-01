# Shift Ahead: itch.io page kit

Everything for https://itch.io/game/new, field by field. Files in this folder:

| File | Use |
|---|---|
| `shift-ahead-web.zip` | The HTML5 upload (built by `./itch/build.sh`; `index.html` sits at the zip root). |
| `cover.png` | Cover image, 630 × 500 (itch.io recommends 630 × 500, minimum 315 × 250). |
| `screenshot-1.png` … | In-game screenshots at the game's native 480 × 900. |
| `build.sh` | Rebuilds the zip: `./itch/build.sh` |
| `shots.sh` | Re-shoots the screenshots and cover from the running dev server: `./itch/shots.sh` |

> **Deadline:** Game Off 2026 submissions close **1 December 2026, 13:37 PST** (22:37 CET).
> **Repo:** Game Off requires a **public** GitHub repository, and the submission form asks for its URL.
> `end3r/shift-ahead` is currently **private**, and most of the game is uncommitted: `git status` shows `src/menu.js`, `src/screens.js`, `src/ui.js`, `src/themes/`, `public/` and others as untracked. Commit and push the game, then make the repo public.

---

## 1. Basics

**Title**
```
Shift Ahead
```

**Project URL**: `https://<your-itch-username>.itch.io/shift-ahead`. The slug is:
```
shift-ahead
```

**Short description or tagline** (shown in listings and link previews):
```
Move the road, not the car. Slide road pieces into line, jump roadblocks and drive through 5 worlds to the golden trophy.
```

**Classification**: `Games`

**Kind of project**: `HTML` (you play it in the browser)

**Release status**: suggest `Released`. Pick `In development` if you plan to keep adding worlds after the jam.

**Pricing**: suggest `No payments`. The Game Off FAQ recommends free games so everyone can play and rate. `$0 or donate` also works if you'd like a tip jar. itch.io only takes donations for HTML5 games anyway.

---

## 2. Uploads

1. Click **Upload files** and choose `itch/shift-ahead-web.zip`.
2. Tick **This file will be played in the browser**.

The zip has 7 files: 1.9 MB unpacked, about 780 KB zipped. itch.io's limits are 1,000 files, 500 MB unpacked, 200 MB per file, ZIP only, `index.html` at the root and relative paths only. The build uses `--base=./`, so all asset URLs are relative. It was checked from a sub-folder URL: the logo, the menu and lazily loaded world modules all load.

---

## 3. Embed options

| Setting | Value | Why |
|---|---|---|
| How should your project be run in your page? | **Embed in page** | Players start right on the page. |
| Viewport dimensions | **400 × 750 px** | This is exactly the game's 480:900 (8:15) shape at 83%, so there are no black bars. It also fits most laptop screens without page scrolling. Use **480 × 900** for pixel-exact size if your audience is mostly on desktop monitors. Any size works because the game scales to fit and letterboxes. |
| Mobile friendly | **On**, Orientation: **Portrait** | Touch controls are built in. On phones itch.io always launches HTML5 games full screen. |
| Automatically start on page load | **Off** (click to play) | Browsers need a click before playing audio, and the page loads faster. |
| Fullscreen button | **On** | Gives desktop players a bigger portrait view. |
| Enable scrollbars | **Off** | The game never needs to scroll. |
| SharedArrayBuffer support | **Off** | Not used. |

---

## 4. Details

### Description

Paste this into the **Description** box. itch.io uses a rich-text editor, so formatting carries over if you copy from a rendered view: open this file in a Markdown preview (VS Code: `Cmd+Shift+V`) and copy from there. Add a screenshot or two between sections with the editor's image button if you like.

---

**Move the road, not the car.**

Your little red car drives on its own and never steers. The road ahead is broken into pieces that don't line up. **Swipe to slide the road under your car left or right** so it connects with the next piece before you reach the end. Hop over roadblocks, grab magnets, chain perfect shifts into combos and see how far you can go.

Made in November for **GitHub Game Off 2026**, theme **SHIFT**.

### How to play

- **Shift the road**: swipe left or right, tap the left or right side of the screen, or press **← / →** (or **A / D**). Each shift moves the road by one lane.
- **Jump**: tap the middle of the screen, or press **↑**, **W** or **Space** to hop over roadblocks.
- **Pause**: the pause button in the top-left corner, or **P** / **Esc**.
- On the map, scroll with a swipe, the mouse wheel or **↑ / ↓**, tap a world to pick it and press **PLAY** (or **Enter / Space**).

If the road isn't lined up when you reach the end of a piece, you've *missed the turn*. Hit a roadblock on the ground and the run is over too.

### Features

- 🛣️ **A one-of-a-kind driving mechanic**: you never steer the car, you shift the world under it.
- 🧲 **Magnets** snap the road into line for you.
- 🔥 **Combos**: line up pieces without wasted swipes and the car starts to glow gold.
- 😅 **"CLOSE!"**: shift at the very last moment or land just past a roadblock.
- 🌅 **A day-to-dusk lighting cycle** while you drive, and speed that keeps climbing.
- 🗺️ **A scrollable world map** with your **best distance** saved for every world.
- 🏆 **Five worlds and a golden trophy** to unlock.
- 📱 **Plays anywhere**: portrait, touch-first, and fully playable with a keyboard or mouse.

### Worlds

🏖️ **Beach**, 🌴 **Jungle**, 🏜️ **Desert**, ❄️ **Winter**, 🌋 **Lava Caldera**, then the 🏆 **Golden Trophy**.

### Progression

Every metre you drive, in any world, counts towards your total distance. Unlock **Jungle** after a couple of runs. Each next world needs a little more, and the **Golden Trophy** waits at 5,800 m, about 12 minutes of driving. The results screen shows how close you are to the next unlock. Progress is saved in your browser.

### The theme: SHIFT

Most driving games have you steer the car. In Shift Ahead the car is stubborn and only goes straight, so **you shift the road instead**. Every piece of road is a little sliding puzzle you solve at speed.

### Credits

- **Game, art & audio**: Enclave Games ([enclavegames.com](https://enclavegames.com))
- **Made with** [Phaser 4](https://phaser.io) and [Vite](https://vite.dev)
- **Source code**: [github.com/end3r/shift-ahead](https://github.com/end3r/shift-ahead)
- Made for [GitHub Game Off 2026](https://itch.io/jam/game-off-2026)

---

### Genre
`Action` (`Racing` is the closest alternative, but there are no opponents)

### Tags (up to 10)
```
arcade, endless-runner, driving, cars, top-down, casual, mobile, phaser, game-jam, score-attack
```

### App store links
None.

### Custom noun
Leave empty. Or use `game`.

### Community
`Comments`. Jam players leave feedback there.

### Visibility & access
Save as `Draft` first. Check the page and play the embedded game once, then switch to `Public` before you submit to the jam.

### Extra metadata (optional, under "More information")
- **Made with**: Phaser
- **Inputs**: Keyboard, Mouse, Touchscreen
- **Average session**: A few minutes
- **Languages**: English
- **Generative AI disclosure**: Game Off allows AI but asks you to disclose it. itch.io asks per type: Graphics, Sound, Text & Dialog, Code. For this project: the logo image was AI-generated, the code was written with GitHub Copilot agents, and this page copy was drafted by Copilot. Tick what applies; your call.

---

## 5. Images

- **Cover image**: `cover.png` (630 × 500).
- **Screenshots**: upload in this order:
  1. `screenshot-1.png`: Beach gameplay with a combo running.
  2. `screenshot-2.png`: the world map menu (Jungle selected).
  3. `screenshot-3.png`: Jungle at dusk.
  4. `screenshot-4.png`: Desert.
  5. `screenshot-5.png`: Lava Caldera.
  6. `screenshot-6.png`: the results screen over Winter, with the next-world progress bar.
- **Gameplay video or trailer**: optional, YouTube/Vimeo URL.

---

## 6. Theme ("Edit theme" on the project page)

| itch.io theme setting | Colour | Game palette |
|---|---|---|
| Background | `#1c1f26` | dark |
| Inner background | `#262a33` | panel |
| Text | `#fff4e0` | cream |
| Link | `#22c7d6` | cyan |
| Button | `#ffd23f`, button text `#2a2420` | gold / ink |
| Border / accents | `#22c7d6` | cyan |

- **Fonts**: pick the boldest heading font in the list to match the chunky Arial Black / Impact titles; keep the default body font.
- **Banner**: none needed; the title and cover carry the look. The embed's click-to-play background can use `screenshot-1.png`, or a gradient from `#1c1f26` to `#262a33`.

---

## 7. Checklist

1. [ ] Commit and push the game to `end3r/shift-ahead`, then make the repo **public** (GitHub → Settings → General → Danger Zone → Change visibility).
2. [ ] Run `./itch/build.sh` so the zip contains the latest game.
3. [ ] Go to https://itch.io/game/new and fill in sections 1–4 above.
4. [ ] Upload `shift-ahead-web.zip`, tick *played in the browser*, and set the embed options (400 × 750, mobile friendly in portrait, fullscreen button).
5. [ ] Upload `cover.png` and the screenshots.
6. [ ] Save as Draft → **View page** → play a run in the embed (check sound, swipes and keys).
7. [ ] Edit theme colours (section 6).
8. [ ] Set visibility to **Public** and save.
9. [ ] Open https://itch.io/jam/game-off-2026 → **Submit your project** → pick Shift Ahead → fill in the GitHub repo URL and the AI disclosure → submit **before 13:37 PST (22:37 CET) on 1 December 2026**.
10. [ ] After voting starts, change the game only for critical bug fixes, and note what changed (Game Off rule).
