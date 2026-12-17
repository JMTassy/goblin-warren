/* galeries-pixel-check.js — is the GALERIES board drawn pixel-perfect?
   Opens the page at several phone/desktop sizes and pixel densities and checks
   that one game pixel always covers a WHOLE number of real screen pixels, that
   the canvas is not smoothed, and that the board fits the screen.
     node galeries-pixel-check.js
   authority=false · claim=NO_CLAIM · a witness script, not part of the game. */
const { chromium } = require('playwright');
const path = require('path');
const URL = 'file://' + path.join(__dirname, 'galeries.html');
const CASES = [[390, 844, 3], [390, 844, 2], [360, 640, 2.625], [412, 915, 3.5], [768, 1024, 2], [1280, 720, 1], [1920, 1080, 1.25], [844, 390, 3]];
(async () => {
  const b = await chromium.launch();
  let pass = 0, fail = 0;
  for (const [w, h, dpr] of CASES) {
    const page = await (await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr })).newPage();
    await page.goto(URL); await page.waitForTimeout(250);
    const r = await page.evaluate(() => {
      const c = document.getElementById('c'), box = c.getBoundingClientRect(), st = document.getElementById('stage').getBoundingClientRect();
      return { css: box.width, cssH: box.height, dpr: window.devicePixelRatio, render: getComputedStyle(c).imageRendering,
               fits: st.left >= 0 && st.top >= 0 && st.right <= window.innerWidth && st.bottom <= window.innerHeight };
    });
    const k = r.css * r.dpr / 208, whole = Math.abs(k - Math.round(k)) < 0.01 && Math.abs(r.css - r.cssH) < 0.01;
    const ok = whole && k >= 1 && r.fits && /pixelated|crisp-edges/.test(r.render);
    ok ? pass++ : fail++;
    console.log((ok ? 'PASS ' : 'FAIL ') + w + 'x' + h + ' @' + dpr + ' — one game pixel = ' + k.toFixed(3) + ' screen pixels, fits=' + r.fits + ', rendering=' + r.render);
    await page.close();
  }
  await b.close();
  console.log('\ngaleries pixel check: ' + pass + ' passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('HARNESS ERROR:', e); process.exit(1); });
