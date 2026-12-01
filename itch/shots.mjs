// Regenerates the itch.io screenshots and cover from the running Vite dev server.
//   node itch/shots.mjs            screenshots + cover
//   node itch/shots.mjs shots      screenshots only
//   node itch/shots.mjs art        cover.png only (built from the existing screenshots)
//   node itch/shots.mjs probe "play=beach&auto" "worlds=all"   quick look, writes itch/probe-N.png
// Env: BASE (default http://127.0.0.1:5173/), CHROME (Chrome binary), CONCURRENCY (default 2), PUPPETEER_DIR.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const BASE = process.env.BASE || 'http://127.0.0.1:5173/';
const CHROME = process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const CONCURRENCY = Number(process.env.CONCURRENCY || 2);
const W = 480;
const H = 900;

// puppeteer-core is not a game dependency, so also look for it next to the repo (the sibling shot/ tool).
function loadPuppeteer() {
  const bases = [process.env.PUPPETEER_DIR, DIR, path.join(DIR, '..'), path.join(DIR, '../../shot')];
  for (const b of bases) {
    if (!b) continue;
    try { return createRequire(path.join(b, 'noop.js'))('puppeteer-core'); } catch { /* try the next one */ }
  }
  console.error('puppeteer-core not found. Run `npm i --no-save puppeteer-core` in itch/ or set PUPPETEER_DIR.');
  process.exit(1);
}
const puppeteer = loadPuppeteer();

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// One browser per job: tabs sharing a window count as hidden, and the game pauses itself when hidden.
async function withPage(viewport, fn) {
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    protocolTimeout: 120000,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', `--window-size=${viewport.width},${viewport.height}`,
      '--autoplay-policy=no-user-gesture-required', '--mute-audio', '--allow-file-access-from-files'],
    defaultViewport: viewport,
  });
  try {
    const [page] = await browser.pages();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e)));
    page.on('console', (m) => { if (m.type() === 'error' && !m.text().includes('404')) errs.push(m.text()); });
    await fn(page);
    return errs;
  } finally {
    await browser.close();
  }
}

async function pool(items, fn) {
  const queue = items.slice();
  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

// Each job: query string, distance (m) to reach before the shot, extra wait, seeded localStorage, in-page action.
// `theme` jobs are skipped while src/themes/<theme>.js doesn't exist (the game would fall back to Beach).
const crash = { after: 2800, run: () => window.__scene && window.__scene.crash('Missed the turn') };
const SHOTS = [
  { q: 'play=beach&auto&dusk=0.05', meters: 120 },
  { q: 'worlds=all', wait: 20000, store: { 'shift-ahead-world': '1', 'shift-ahead-best-1': '386' } },
  { q: 'play=jungle&auto&dusk=0.85', meters: 150 },
  { q: 'play=desert&auto&dusk=0.3', meters: 120, theme: 'desert' },
  { q: 'play=lava&auto&dusk=0.4', meters: 90, theme: 'lava' },
  { q: 'play=winter&auto&total=2100&dusk=0.2', meters: 140, theme: 'winter', action: crash },
].filter((j) => {
  if (!j.theme || fs.existsSync(path.join(DIR, '../src/themes', `${j.theme}.js`))) return true;
  console.log(`skipping ${j.q}: src/themes/${j.theme}.js not found`);
  return false;
}).map((j, i) => ({ ...j, out: `screenshot-${i + 1}.png` }));

async function shootOnce({ out, q, wait = 0, meters, store, action }) {
  const file = path.join(DIR, out);
  const errs = await withPage({ width: W, height: H }, async (page) => {
    if (store) await page.evaluateOnNewDocument((s) => { for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v); }, store);
    await page.goto(`${BASE}?${q}`, { waitUntil: 'load' });
    if (meters) {
      await page.waitForFunction((m) => window.__scene && window.__scene.ready && window.__scene.meters() >= m,
        { timeout: 90000, polling: 100 }, meters);
    }
    await sleep(wait);
    if (action) {
      await page.evaluate(action.run);
      await sleep(action.after);
    }
    await page.screenshot({ path: file });
  });
  console.log(path.relative(process.cwd(), file), q, errs.length ? `ERRORS: ${errs.slice(0, 3).join(' | ')}` : 'ok');
}

// Headless Chrome under load sometimes times out a screenshot; one retry is enough in practice.
async function shoot(job, tries = 2) {
  try {
    await shootOnce(job);
  } catch (e) {
    if (tries <= 1) throw e;
    console.log(`retrying ${job.out}: ${String(e.message).split('\n')[0]}`);
    await shoot(job, tries - 1);
  }
}

// Renders a local HTML composition to PNG at its exact size.
async function render(html, out, width, height) {
  const file = path.join(DIR, out);
  const errs = await withPage({ width, height }, async (page) => {
    await page.goto(pathToFileURL(path.join(DIR, html)).href, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    await sleep(300);
    await page.screenshot({ path: file });
  });
  console.log(path.relative(process.cwd(), file), errs.length ? `ERRORS: ${errs.join(' | ')}` : 'ok');
}

const [mode = 'all', ...rest] = process.argv.slice(2);
if (mode === 'probe') {
  await pool(rest.map((q, i) => ({ out: `probe-${i}.png`, q, wait: Number(process.env.WAIT || 8000) })), (j) => shoot(j));
} else {
  if (mode === 'all' || mode === 'shots') {
    for (const f of fs.readdirSync(DIR)) if (/^screenshot-\d+\.png$/.test(f)) fs.rmSync(path.join(DIR, f));
    await pool(SHOTS, (j) => shoot(j));
  }
  if (mode === 'all' || mode === 'art') await render('cover.html', 'cover.png', 630, 500);
}
