const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');

(async () => {
  const root = path.resolve('dist');

  const server = http.createServer((req, res) => {
    const p = path.join(
      root,
      req.url === '/' ? 'index.html' : req.url.split('?')[0]
    );

    if (!p.startsWith(root + path.sep) || !fs.existsSync(p)) {
      res.writeHead(404).end();
      return;
    }

    res.setHeader(
      'Content-Type',
      p.endsWith('.js') ? 'application/javascript' :
      p.endsWith('.css') ? 'text/css' :
      'text/html'
    );

    fs.createReadStream(p).pipe(res);
  });

  await new Promise(r => server.listen(0, '127.0.0.1', r));

  const url = 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  const checks = [];

  const pass = name => {
    checks.push(name);
    console.log('PASS: ' + name);
  };

  try {
    browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox'],
      ...(process.env.CHROMIUM_EXECUTABLE
        ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
        : {})
    });

    const ctx = await browser.newContext({
      viewport: { width: 1280, height: 1000 },
      acceptDownloads: true
    });

    const page = await ctx.newPage();
    const errors = [];

    page.on('pageerror', e => errors.push(e.message));

    await page.addInitScript(() => {
      window.wasmStarts = 0;

      for (const name of ['instantiate', 'instantiateStreaming']) {
        const original = WebAssembly[name];

        if (original) {
          WebAssembly[name] = function (...args) {
            window.wasmStarts++;
            return original.apply(this, args);
          };
        }
      }
    });

    const ready = p => p.waitForFunction(
      () => window.evaluation &&
        document.querySelector('#runtime').textContent.includes('Ready to compare'),
      {},
      { timeout: 120000 }
    );

    const count = p =>
      p.locator('#arenaResult strong').first().textContent();

    await page.goto(url);
    await ready(page);

    assert.ok(
      await page.evaluate(() => window.wasmStarts > 0),
      'No actual WebAssembly instantiation observed'
    );

    pass('Actual WebAssembly runtime and known-change startup smoke test');

    const result = await page.evaluate(() => window.evaluation);

    assert.equal(result.rows.length, 30);
    assert.equal(result.rows.filter(r => r.expected === 0).length, 5);
    assert.ok(result.rows.filter(r => r.expected === 0).every(r => r.exact));

    assert.ok(
      result.rows.filter(
        r => ['Added object', 'Missing object'].includes(r.type)
      ).every(r => r.exact)
    );

    assert.equal(result.rows[4].detected, 0);
    assert.ok(await page.locator('.failure').count() >= 2);
    assert.equal(result.totals.tp + result.totals.fn, 25);

    fs.writeFileSync(
      'browser-evaluation.json',
      JSON.stringify(result, null, 2)
    );

    pass('30 labeled pairs, known controls, known failures and numeric results');

    assert.ok(await page.locator('#run').isDisabled());

    await page.click('#example');

    assert.equal(await count(page), '1');
    assert.ok(await page.locator('#b').isVisible());
    assert.equal(await page.locator('#pipeline canvas').count(), 3);

    await page.locator('#showBoxes').uncheck();

    const wipeEquals = target => page.evaluate(
      t => document.querySelector('#wipeCanvas').toDataURL() ===
        document.querySelector(t).toDataURL(),
      target
    );

    await page.locator('#wipeRange').fill('0');
    assert.ok(await wipeEquals('#b'));

    await page.locator('#wipeRange').fill('100');
    assert.ok(await wipeEquals('#a'));

    await page.locator('#wipeRange').fill('50');
    assert.ok(!await wipeEquals('#a') && !await wipeEquals('#b'));

    await page.locator('#wipeRange').fill('0');

    const rawWipe = await page.locator('#wipeCanvas')
      .evaluate(c => c.toDataURL());

    await page.locator('#showBoxes').check();

    assert.notEqual(
      await page.locator('#wipeCanvas').evaluate(c => c.toDataURL()),
      rawWipe
    );

    await page.locator('#wipeRange').fill('50');

    pass('Slider endpoints, middle and highlight toggle');

    // Select the main explanation section, not nested benchmark details.
    const worksDetails = page.locator('#works > details.course-details');

    await page.locator('header a[href="#works"]').click();
    assert.ok(await worksDetails.evaluate(e => e.open));

    await page.locator('#works').screenshot({
      path: 'benchmark-screenshot.png'
    });

    await worksDetails.evaluate(e => e.open = false);

    pass('How it works navigation and failure evidence');

    await page.screenshot({
      path: 'browser-screenshot.png',
      fullPage: true
    });

    pass('Working example, preview, count and three analysis stages');

    const requests = [];

    page.on('request', r => {
      requests.push({ method: r.method(), url: r.url() });
    });

    const images = await page.evaluate(() =>
      [false, true].map(changed => {
        const c = document.createElement('canvas');
        c.width = 100;
        c.height = 100;

        const g = c.getContext('2d');

        g.fillStyle = 'rgb(120,120,120)';
        g.fillRect(0, 0, 100, 100);

        if (changed) {
          g.fillStyle = 'rgb(132,132,132)';
          g.fillRect(20, 20, 30, 30);
        }

        return c.toDataURL().split(',')[1];
      })
    );

    for (const [i, key] of ['A', 'B'].entries()) {
      await page.locator('#upload' + key).setInputFiles({
        name: key + '.png',
        mimeType: 'image/png',
        buffer: Buffer.from(images[i], 'base64')
      });
    }

    await page.waitForFunction(() =>
      document.querySelector('#uploadStatus').textContent ===
      'Both images selected.'
    );

    await page.click('#run');
    assert.equal(await count(page), '0');

    await page.locator('details').first().evaluate(e => e.open = true);

    await page.locator('#threshold').fill('5');
    assert.equal(await count(page), '1');

    await page.locator('#threshold').fill('28');
    assert.equal(await count(page), '0');

    await page.locator('#threshold').fill('5');
    assert.equal(await count(page), '1');

    assert.ok(
      requests.every(r =>
        r.method === 'GET' &&
        (r.url.startsWith(url) || r.url.startsWith('data:'))
      )
    );

    pass('Own image uploads, repeated threshold changes and no external or upload requests');

    const original = await page.locator('#a')
      .evaluate(c => c.toDataURL());

    await page.locator('details').nth(1).evaluate(e => e.open = true);

    await page.click('#saveLocal');

    await page.waitForFunction(() =>
      document.querySelector('#storageStatus').textContent.includes('Saved locally')
    );

    await page.reload();
    await ready(page);

    await page.locator('details').nth(1).evaluate(e => e.open = true);
    await page.click('#restoreLocal');

    await page.waitForFunction(() =>
      document.querySelector('#storageStatus').textContent.includes('Restored')
    );

    assert.equal(await page.locator('#threshold').inputValue(), '5');
    assert.equal(await count(page), '1');

    assert.equal(
      await page.locator('#a').evaluate(c => c.toDataURL()),
      original
    );

    pass('IndexedDB save, reload, restore with same pixels and threshold');

    const downloadPromise = page.waitForEvent('download');

    await page.click('#export');
    await (await downloadPromise).saveAs('test-export.png');

    assert.equal(
      fs.readFileSync('test-export.png').subarray(0, 8).toString('hex'),
      '89504e470d0a1a0a'
    );

    pass('Real PNG export');

    await page.click('#deleteLocal');

    await page.waitForFunction(() =>
      document.querySelector('#storageStatus').textContent.includes('deleted')
    );

    await page.click('#restoreLocal');

    await page.waitForFunction(() =>
      document.querySelector('#storageStatus').textContent.includes('No saved result')
    );

    pass('Local saved-result deletion');

    const wrong = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = 101;
      c.height = 100;
      return c.toDataURL().split(',')[1];
    });

    await page.locator('#uploadB').setInputFiles({
      name: 'wrong.png',
      mimeType: 'image/png',
      buffer: Buffer.from(wrong, 'base64')
    });

    await page.waitForFunction(() =>
      document.querySelector('#uploadStatus').textContent.includes('sizes do not match')
    );

    assert.ok(await page.locator('#run').isDisabled());

    await page.locator('#uploadB').setInputFiles({
      name: 'broken.png',
      mimeType: 'image/png',
      buffer: Buffer.from('invalid')
    });

    await page.waitForFunction(() =>
      document.querySelector('#uploadStatus').textContent.includes('Unable to read')
    );

    assert.ok(await page.locator('#run').isDisabled());

    pass('Dimension mismatch and invalid file handling');

    const jpeg = await page.evaluate(() => {
      const c = document.createElement('canvas');
      c.width = c.height = 100;
      return c.toDataURL('image/jpeg').split(',')[1];
    });

    for (const key of ['A', 'B']) {
      await page.locator('#upload' + key).setInputFiles({
        name: key + '.jpg',
        mimeType: 'image/jpeg',
        buffer: Buffer.from(jpeg, 'base64')
      });
    }

    await page.waitForFunction(() =>
      document.querySelector('#uploadStatus').textContent ===
      'Both images selected.'
    );

    await page.click('#run');
    assert.equal(await count(page), '0');

    pass('Identical custom JPEG controls');

    await page.evaluate(() => navigator.serviceWorker.ready);

    await page.waitForFunction(() =>
      navigator.serviceWorker.controller !== null
    );

    await ctx.setOffline(true);
    await page.reload();
    await ready(page);
    await page.click('#example');

    assert.equal(await count(page), '1');

    await ctx.setOffline(false);

    pass('Service worker offline reload and real example processing');

    const mobile = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2
    });

    const mp = await mobile.newPage();

    mp.on('pageerror', e => errors.push(e.message));

    await mp.goto(url);
    await ready(mp);

    assert.ok(
      await mp.evaluate(() =>
        document.documentElement.scrollWidth <= window.innerWidth + 1
      ),
      'Horizontal overflow'
    );

    await mp.locator('#example').tap();
    assert.equal(await count(mp), '1');

    await mp.screenshot({
      path: 'browser-mobile.png',
      fullPage: true
    });

    await mobile.close();

    pass('Fresh 390px touch viewport and working example');

    assert.deepEqual(errors, []);

    pass('No uncaught desktop or mobile page errors');

    fs.writeFileSync(
      'verification-report.json',
      JSON.stringify({
        passed: checks,
        evaluation: result.totals,
        wasm: true
      }, null, 2)
    );

  } finally {
    if (browser) await browser.close();
    server.close();
  }
})().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
