/**
 * End-to-end interaction check for the built film.
 * Drives the installed Chrome with Playwright Core. Usage: node tools/e2e.mjs
 */
import { chromium } from 'playwright-core';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'tmp', 'final');
await fs.mkdir(outDir, { recursive: true });
const URL = process.env.PELICAN_URL || 'http://127.0.0.1:4173/?quality=high';
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader', '--enable-webgl', '--disable-gpu-sandbox', '--autoplay-policy=no-user-gesture-required', '--hide-scrollbars'],
});
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
const consoleErrors = [];
page.on('console', (m) => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', (e) => consoleErrors.push(`pageerror: ${e.stack || e.message}`));
page.on('requestfailed', (req) => consoleErrors.push(`requestfailed: ${req.url()} ${req.failure()?.errorText}`));

const check = (name, cond, extra = '') => {
  if (!cond) throw new Error(`CHECK FAILED: ${name} ${extra}`);
  console.log(`PASS  ${name}${extra ? ' — ' + extra : ''}`);
};
const shot = async (name) => {
  const file = path.join(outDir, `${name}.png`);
  await page.screenshot({ path: file });
  console.log('shot', path.relative(root, file));
};
const snap = () => page.evaluate(() => {
  const p = window.__pelican; const tr = p.app.transition;
  return {
    phase: p.app.phase, style: p.app.style, bikeCam: p.app.bikeCam, carCam: p.app.carCam, auto: p.app.auto,
    quality: p.app.quality, soundOn: p.app.soundOn, paused: p.app.paused,
    bike: { z: +p.bike.root.position.z.toFixed(2), kmh: +(p.app.bike.speed * 3.6).toFixed(1), pitch: +p.app.bike.pitch.toFixed(3), cadence: +p.app.bike.cadence.toFixed(1), modelX: +p.bike.root.position.x.toFixed(2) },
    car: { x: +p.car.x.toFixed(2), z: +p.car.z.toFixed(2), kmh: +(p.car.speed * 3.6).toFixed(1), speed: +p.car.speed.toFixed(2), heading: +p.car.heading.toFixed(3), cruise: +p.car.cruiseSpeed.toFixed(1), boost: +p.car.boost.toFixed(2) },
    director: { view: p.director.view, userAz: +p.director.userAz.toFixed(3), userEl: +p.director.userEl.toFixed(3), userZoom: +p.director.userZoom.toFixed(2), az: +p.director.currentSph.az.toFixed(3) },
    camera: p.camera.position.toArray().map((v) => +v.toFixed(2)),
    transition: tr ? { t: +tr.t.toFixed(2), shot: tr.shot, entered: tr.entered, engine: tr.engineStarted, tCut: +tr.tCut.toFixed(2), shot3Start: +tr.shot3Start.toFixed(2), enterAt: +tr.enterAt.toFixed(2), engineAt: +tr.engineAt.toFixed(2) } : null,
    pelicanParent: p.pelican.root.parent === p.scene ? 'scene' : (p.pelican.root.parent === p.car.root ? 'car' : 'other'),
  };
});
const drag = async (dx, dy, x = 800, y = 300) => {
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 10 });
  await page.mouse.up();
  await page.waitForTimeout(200);
};
const resetDrag = async (x = 800, y = 300) => {
  await page.mouse.dblclick(x, y);
  await page.waitForTimeout(250);
};

try {
  await page.goto(URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForFunction(() => window.__pelican && window.__pelican.app.phase === 'bike', null, { timeout: 60000 });
  await page.waitForTimeout(4300);
  let s = await snap();
  console.log('initial', JSON.stringify(s));

  // ---------- initial state & visibility ----------
  check('starts in bike phase', s.phase === 'bike');
  check('high quality via query pin', s.quality === 'high');
  check('CTA says 骑车', (await page.locator('#ride-car-btn').innerText()).includes('骑车'));
  check('bike panel visible', await page.locator('#panel-bike').isVisible());
  check('car panel hidden in bike phase', !(await page.locator('#panel-car').isVisible()));
  check('pelican is on the world bike', s.pelicanParent === 'scene');
  await shot('final-01-bike-orbit');

  // ---------- ride styles via keyboard + clicks ----------
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(1500);
  s = await snap();
  check('key 2 selects sprint', s.style === 'sprint');
  check('sprint speed climbs above 30 km/h', s.bike.kmh > 30, `${s.bike.kmh} km/h`);
  await shot('final-02-sprint');

  await page.keyboard.press('Digit3');
  await page.waitForTimeout(1500);
  s = await snap();
  check('key 3 selects wheelie', s.style === 'wheelie');
  check('wheelie lifts the front wheel', s.bike.pitch > 0.15, `pitch ${s.bike.pitch}`);
  await shot('final-03-wheelie');

  await page.keyboard.press('Digit4');
  await page.waitForTimeout(1400);
  s = await snap();
  check('key 4 selects coast', s.style === 'coast');
  check('coast freewheels (cadence near 0)', s.bike.cadence < 3, `cadence ${s.bike.cadence}`);
  await shot('final-04-coast');

  await page.click('button[data-style="cruise"]');
  await page.waitForTimeout(500);
  s = await snap();
  check('click cruise selects cruise', s.style === 'cruise');
  check('style button reflects active state', (await page.locator('button[data-style="cruise"]').getAttribute('aria-pressed')) === 'true');

  // ---------- bike cameras, drag, zoom, double click reset ----------
  await page.click('button[data-bike-cam="hero"]');
  await page.waitForTimeout(1100);
  s = await snap();
  check('hero camera active', s.bikeCam === 'hero' && s.director.view === 'hero');
  await shot('final-05-hero');

  await drag(140, -30);
  s = await snap();
  check('dragging moves the hero camera (userAz)', Math.abs(s.director.userAz) > 0.2, `userAz ${s.director.userAz}`);
  await resetDrag();
  s = await snap();
  check('double-click resets hero camera offset', Math.abs(s.director.userAz) < 0.02, `userAz ${s.director.userAz}`);

  await page.mouse.move(800, 300);
  await page.mouse.wheel(0, -360);
  await page.waitForTimeout(250);
  s = await snap();
  check('wheel zooms in', s.director.userZoom > 1.05, `zoom ${s.director.userZoom}`);
  await resetDrag();
  s = await snap();
  check('double-click resets zoom', Math.abs(s.director.userZoom - 1) < 0.02);

  await page.click('button[data-bike-cam="chase"]');
  await page.waitForTimeout(900);
  await shot('final-06-chase');
  await page.click('button[data-bike-cam="free"]');
  await page.waitForTimeout(600);
  const azBefore = (await snap()).director.az;
  await drag(-160, 20);
  const azAfter = (await snap()).director.az;
  check('free camera orbits with drag', Math.abs(azAfter - azBefore) > 0.2, `${azBefore} -> ${azAfter}`);
  await shot('final-07-free');
  await page.click('button[data-bike-cam="orbit"]');
  await page.waitForTimeout(700);

  // ---------- sound, modal, quality, immersive, bars ----------
  await page.click('#btn-sound');
  await page.waitForTimeout(500);
  check('sound toggle turns on', await page.locator('#btn-sound').getAttribute('aria-pressed') === 'true');
  await page.click('#btn-sound');
  await page.waitForTimeout(300);
  check('sound toggle turns off', await page.locator('#btn-sound').getAttribute('aria-pressed') === 'false');

  await page.click('#btn-help');
  await page.waitForTimeout(350);
  check('help modal opens', await page.locator('#help-modal').getAttribute('aria-hidden') === 'false');
  check('simulation pauses while reading', (await snap()).paused === true);
  await shot('final-08-help');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(350);
  check('Escape closes help', await page.locator('#help-modal').getAttribute('aria-hidden') === 'true');

  await page.click('#btn-quality');
  await page.waitForTimeout(350);
  s = await snap();
  check('quality cycles from high to balanced', s.quality === 'balanced');
  await page.click('#btn-quality'); await page.waitForTimeout(250);
  s = await snap();
  check('quality cycles to low', s.quality === 'low');
  await page.click('#btn-quality'); await page.waitForTimeout(350);
  s = await snap();
  check('quality cycles back to high', s.quality === 'high');

  await page.keyboard.press('KeyH');
  await page.waitForTimeout(250);
  check('H enters immersive mode', await page.evaluate(() => document.body.classList.contains('ui-hidden')));
  check('restore button is available in immersive mode', await page.locator('#ui-restore').isVisible());
  await page.click('#ui-restore');
  await page.waitForTimeout(250);
  check('restore button brings UI back', await page.evaluate(() => !document.body.classList.contains('ui-hidden')));

  await page.keyboard.press('KeyB');
  await page.waitForTimeout(200);
  check('B hides cinema bars', await page.evaluate(() => document.body.classList.contains('no-bars')));
  await page.keyboard.press('KeyB');
  await page.waitForTimeout(200);
  check('B restores cinema bars', await page.evaluate(() => !document.body.classList.contains('no-bars')));

  // ---------- the ride button! ----------
  await shot('final-09-before-ride');
  await page.click('#ride-car-btn');
  await page.waitForFunction(() => window.__pelican.app.phase === 'transition', null, { timeout: 5000 });
  check('ride button starts the transfer movie', true);
  await page.waitForFunction(() => { const tr = window.__pelican.app.transition; return tr && tr.shot === 2 && tr.t > tr.walkStart + 0.1; }, null, { timeout: 20000 });
  await shot('final-10-walk');
  await page.waitForFunction(() => { const tr = window.__pelican.app.transition; return tr && tr.shot === 3 && tr.t > tr.shot3Start + 0.18; }, null, { timeout: 20000 });
  await shot('final-11-door');
  await page.waitForFunction(() => { const tr = window.__pelican.app.transition; return tr && tr.entered && tr.engineStarted; }, null, { timeout: 20000 });
  await page.waitForTimeout(350);
  await shot('final-12-ignition');
  await page.waitForFunction(() => window.__pelican.app.phase === 'car', null, { timeout: 20000 });
  await page.waitForTimeout(600);
  s = await snap();
  check('transfer finishes in car phase', s.phase === 'car');
  check('autopilot is engaged after the movie', s.auto === true);
  check('pelican is parented to the car', s.pelicanParent === 'car');
  check('car begins accelerating automatically', s.car.speed > 0.5, `${s.car.kmh} km/h`);
  check('body reflects car phase', (await page.evaluate(() => document.body.dataset.phase)) === 'car');
  check('car panel visible', await page.locator('#panel-car').isVisible());
  check('bike panel hidden', !(await page.locator('#panel-bike').isVisible()));
  check('drive mode HUD visible', await page.locator('#drive-mode').isVisible());
  check('speedometer HUD visible', await page.locator('#speedo-hud').isVisible());
  await page.waitForTimeout(3500);
  await shot('final-13-cockpit');

  // ---------- cruise presets ----------
  await page.click('button[data-cruise="blaze"]');
  await page.waitForTimeout(2600);
  s = await snap();
  check('blaze preset drives at ~140 km/h target', s.car.cruise === 39 && s.car.kmh > 60, `${s.car.kmh} km/h`);
  await page.click('button[data-cruise="breeze"]');
  await page.waitForTimeout(2600);
  s = await snap();
  check('breeze preset slows toward 60 km/h', s.car.cruise === 17 && s.car.kmh < 95, `${s.car.kmh} km/h`);
  await page.click('button[data-cruise="cruise"]');
  await page.waitForTimeout(500);

  // ---------- car cameras (interior + exterior) ----------
  for (const cam of ['chase', 'cinematic', 'low', 'cabin', 'cockpit']) {
    await page.click(`button[data-car-cam="${cam}"]`);
    await page.waitForTimeout(1150);
    s = await snap();
    check(`car camera switches to ${cam}`, s.carCam === cam && s.director.view === cam);
    await shot(`final-14-car-${cam}`);
  }

  // cockpit look-around via drag + reset
  await drag(160, 20);
  s = await snap();
  check('dragging in cockpit looks around', Math.abs(s.director.userAz) > 0.2, `userAz ${s.director.userAz}`);
  await shot('final-15-cockpit-look');
  await resetDrag();
  s = await snap();
  check('double-click recenters cockpit view', Math.abs(s.director.userAz) < 0.02);

  // exterior orbit drag on the chase camera
  await page.click('button[data-car-cam="chase"]');
  await page.waitForTimeout(900);
  await drag(140, 10);
  s = await snap();
  check('dragging orbits the exterior chase camera', Math.abs(s.director.userAz) > 0.2, `userAz ${s.director.userAz}`);
  await shot('final-16-chase-drag');
  await resetDrag();
  await page.mouse.move(800, 300); await page.mouse.wheel(0, -300); await page.waitForTimeout(200);
  s = await snap();
  check('wheel zooms exterior camera', s.director.userZoom > 1.05, `zoom ${s.director.userZoom}`);
  await resetDrag();

  // ---------- autopilot takeover via button + keys ----------
  await page.click('#mode-manual');
  await page.waitForTimeout(700);
  s = await snap();
  check('manual button switches to manual mode', s.auto === false);
  check('body data-auto is false', (await page.evaluate(() => document.body.dataset.auto)) === 'false');
  check('drive pad appears', await page.locator('#drive-pad').isVisible());
  check('auto banner hides', !(await page.locator('#auto-banner').isVisible()));
  check('cruise preset buttons disabled in manual', await page.locator('button[data-cruise="blaze"]').isDisabled());
  const z0 = s.car.z;
  const kmh0 = s.car.kmh;
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1300);
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(900);
  await page.keyboard.up('KeyA');
  s = await snap();
  await page.keyboard.up('KeyW');
  check('W + A accelerates and steers left', s.car.kmh > kmh0 + 3 && s.car.heading > 0.02 && s.car.x > -8.2, `kmh ${s.car.kmh} heading ${s.car.heading} x ${s.car.x}`);
  await shot('final-17-manual');

  // on-screen throttle button (pointer / touch input path)
  const throttleBtn = page.locator('button[data-pad="throttle"]');
  const box = await throttleBtn.boundingBox();
  check('virtual throttle button is visible', !!box && box.width > 20);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(700);
  const padState = await page.evaluate(() => ({ pad: window.__pelican.app.pads.throttle, input: +window.__pelican.car.throttleInput.toFixed(2), pressedClass: document.querySelector('button[data-pad="throttle"]').classList.contains('is-pressed') }));
  await page.mouse.up();
  await page.waitForTimeout(250);
  const padStateUp = await page.evaluate(() => ({ pad: window.__pelican.app.pads.throttle, pressedClass: document.querySelector('button[data-pad="throttle"]').classList.contains('is-pressed') }));
  check('holding the virtual throttle applies throttle', padState.pad === true && padState.input > 0.1 && padState.pressedClass, JSON.stringify(padState));
  check('releasing the virtual throttle stops input', padStateUp.pad === false && padStateUp.pressedClass === false);

  // brake
  const kmhBeforeBrake = (await snap()).car.kmh;
  await page.keyboard.down('KeyS');
  await page.waitForTimeout(1100);
  await page.keyboard.up('KeyS');
  s = await snap();
  check('S brakes the car', s.car.kmh < kmhBeforeBrake - 5, `${kmhBeforeBrake} -> ${s.car.kmh}`);

  // boost
  await page.keyboard.down('ShiftLeft');
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1500);
  s = await snap();
  await shot('final-18-boost');
  await page.keyboard.up('KeyW');
  await page.keyboard.up('ShiftLeft');
  check('Shift boost engages', s.car.boost > 0.4, `boost ${s.car.boost}`);

  // steer further into the inner lane, then hand back to autopilot and check no teleport
  await page.keyboard.down('KeyW');
  await page.keyboard.down('KeyA');
  await page.waitForTimeout(1600);
  await page.keyboard.up('KeyA');
  await page.keyboard.up('KeyW');
  await page.waitForTimeout(250);
  const beforeAuto = await snap();
  await page.keyboard.press('KeyF');
  await page.waitForTimeout(120);
  const afterAuto = await snap();
  check('F returns to autopilot', afterAuto.auto === true);
  check('autopilot hand-back does not teleport the car', Math.abs(afterAuto.car.x - beforeAuto.car.x) < 0.6, `${beforeAuto.car.x} -> ${afterAuto.car.x}`);
  await page.waitForTimeout(4200);
  s = await snap();
  check('autopilot gently returns towards the outer lane', s.car.x < beforeAuto.car.x + 0.5, `x ${s.car.x}`);
  check('drive pad disappears under autopilot', !(await page.locator('#drive-pad').isVisible()));

  // keyboard camera shortcut + auto/manual button
  await page.keyboard.press('Digit2');
  await page.waitForTimeout(900);
  s = await snap();
  check('number key selects cinematic camera', s.carCam === 'cinematic');
  await page.keyboard.press('KeyC');
  await page.waitForTimeout(500);
  s = await snap();
  check('C cycles car camera', s.carCam !== 'cinematic');
  await page.keyboard.press('Digit4');
  await page.waitForTimeout(800);
  await page.click('#mode-manual');
  await page.waitForTimeout(200);
  await page.click('#mode-auto');
  await page.waitForTimeout(250);
  check('mode buttons hand control back and forth', (await snap()).auto === true);

  // take over by simply pressing a drive key
  await page.keyboard.press('Digit1');
  await page.waitForTimeout(500);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(350);
  const autoTake = await snap();
  await page.keyboard.up('KeyW');
  check('pressing W while in autopilot takes over immediately', autoTake.auto === false);
  await page.click('#mode-auto');
  await page.waitForTimeout(300);

  // back to cockpit for final screenshots + resize checks
  await page.click('button[data-car-cam="cockpit"]');
  await page.waitForTimeout(900);
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.waitForTimeout(700);
  await shot('final-19-1280x720');
  const overflow720 = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, sh: document.documentElement.scrollHeight, ch: document.documentElement.clientHeight }));
  check('no page overflow at 1280x720', overflow720.sw <= overflow720.cw + 1 && overflow720.sh <= overflow720.ch + 1, JSON.stringify(overflow720));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(700);
  await shot('final-20-mobile');
  const overflowMobile = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }));
  check('no horizontal page overflow at 390x844', overflowMobile.sw <= overflowMobile.cw + 1, JSON.stringify(overflowMobile));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(500);

  // pause check in help modal while driving
  await page.click('#btn-help');
  await page.waitForTimeout(300);
  const pausedZ0 = (await snap()).car.z;
  await page.waitForTimeout(600);
  const pausedZ1 = (await snap()).car.z;
  check('help modal pauses the drive', Math.abs(pausedZ1 - pausedZ0) < 0.05, `${pausedZ0} -> ${pausedZ1}`);
  await page.click('#btn-close-help');
  await page.waitForTimeout(350);
  const resumedZ0 = (await snap()).car.z;
  await page.waitForTimeout(500);
  const resumedZ1 = (await snap()).car.z;
  check('closing help resumes the drive', resumedZ1 > resumedZ0 + 0.05, `${resumedZ0} -> ${resumedZ1}`);

  check('no console errors during the whole session', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' | '));
  console.log('ALL CHECKS PASSED');
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify({ passed: true, errors: consoleErrors, finishedAt: new Date().toISOString() }, null, 2));
} catch (err) {
  console.error(String(err && err.stack || err));
  console.error('console errors:', consoleErrors.slice(0, 10));
  try { await shot('zz-failure'); } catch { /* ignore */ }
  await fs.writeFile(path.join(outDir, 'report.json'), JSON.stringify({ passed: false, error: String(err), errors: consoleErrors }, null, 2));
  process.exitCode = 1;
} finally {
  await browser.close();
}
