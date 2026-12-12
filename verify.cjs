// Real browser acceptance test. Install pinned packages and build before running.
const { chromium } = require('playwright');
const assert=require('node:assert/strict'), fs=require('node:fs'), http=require('node:http'), path=require('node:path');
(async()=>{
 const root=path.resolve('dist');
 const server=http.createServer((req,res)=>{const p=path.join(root,req.url==='/'?'index.html':req.url.split('?')[0]);if(!p.startsWith(root+path.sep)||!fs.existsSync(p)){res.writeHead(404).end();return;}res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':p.endsWith('.webp')?'image/webp':'text/html');fs.createReadStream(p).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const url='http://127.0.0.1:'+server.address().port+'/';
 let browser;const checks=[];const pass=name=>{checks.push(name);console.log('PASS: '+name);};
 try{
  browser=await chromium.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROMIUM_EXECUTABLE?{executablePath:process.env.CHROMIUM_EXECUTABLE}:{})});
  const ctx=await browser.newContext({viewport:{width:1280,height:1000},acceptDownloads:true});
  const page=await ctx.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{window.wasmStarts=0;for(const name of ['instantiate','instantiateStreaming']){const original=WebAssembly[name];if(original)WebAssembly[name]=function(...args){window.wasmStarts++;return original.apply(this,args);};}});
  const ready=p=>p.waitForFunction(()=>window.evaluation&&document.querySelector('#runtime').textContent.includes('Ready to compare'),{},{timeout:120000});
  const count=p=>p.locator('#arenaResult strong').first().textContent();
  await page.goto(url);await ready(page);
  assert.ok(await page.evaluate(()=>window.wasmStarts>0),'No actual WebAssembly instantiation observed');
  pass('Actual WebAssembly runtime and known-change startup smoke test');
  const result=await page.evaluate(()=>window.evaluation);
  assert.equal(result.rows.length,30);assert.equal(result.rows.filter(r=>r.expected===0).length,5);
  assert.ok(result.rows.filter(r=>r.expected===0).every(r=>r.exact));
  assert.equal(new Set(result.rows.map(r=>r.source)).size,5);
  for(const source of new Set(result.rows.map(r=>r.source)))assert.equal(result.rows.filter(r=>r.source===source).length,6);
  assert.equal(result.rows[15].detected,0);assert.ok(await page.locator('.failure').count()>=2);
  assert.equal(result.totals.tp+result.totals.fn,30);
  fs.writeFileSync('browser-evaluation.json',JSON.stringify(result,null,2));
  pass('30 labeled pairs, known controls, known failures and numeric results');
  assert.ok(await page.locator('#run').isDisabled());assert.ok(await page.locator('#a').isHidden());assert.ok(await page.locator('#b').isHidden());assert.ok(!(await page.locator('#showBoxes').isChecked()));await page.click('#example');const sampleCount=await count(page);assert.ok(Number(sampleCount)>0);
  assert.equal(await page.locator('#a').evaluate(c=>c.width),800);assert.equal(await page.locator('#a').evaluate(c=>c.height),533);
  await page.click('#example');assert.equal(await count(page),sampleCount);assert.ok(await page.locator('#b').isVisible());
  await page.locator('#showBoxes').uncheck();
  const wipeEquals=target=>page.evaluate(t=>document.querySelector('#wipeCanvas').toDataURL()===document.querySelector(t).toDataURL(),target);
  await page.locator('#wipeRange').fill('0');assert.ok(await wipeEquals('#b'));
  await page.locator('#wipeRange').fill('100');assert.ok(await wipeEquals('#a'));
  await page.locator('#wipeRange').fill('50');assert.ok(!await wipeEquals('#a')&&!await wipeEquals('#b'));
  await page.locator('#wipeRange').fill('0');const rawWipe=await page.locator('#wipeCanvas').evaluate(c=>c.toDataURL());
  await page.locator('#showBoxes').check();assert.notEqual(await page.locator('#wipeCanvas').evaluate(c=>c.toDataURL()),rawWipe);
  await page.locator('#wipeRange').fill('50');pass('Slider endpoints, middle and highlight toggle');
  await page.locator('header a[href="#works"]').click();assert.ok(await page.locator('#works > details.course-details').evaluate(e=>e.open));
  const missed=page.locator('.failure[data-case="31"]'),wide=page.locator('.failure[data-case="32"]');
  assert.equal(await missed.count(),1);assert.equal(await wide.count(),1);
  assert.equal(result.rows[15].fn,1);assert.equal(result.rows[15].tp,0);assert.equal(result.rows[15].fp,0);
  assert.equal(result.rows[20].tp,0);assert.equal(result.rows[20].fp,1);assert.equal(result.rows[20].fn,1);
  assert.equal(result.stressTests[0].detected,0);assert.equal(result.stressTests[0].fn,1);assert.ok(result.stressTests[0].maskPixels>0);assert.equal(result.stressTests[1].tp,1);assert.ok(result.stressTests[1].fp>0);assert.ok((await missed.innerText()).includes('no regions'));assert.ok((await wide.innerText()).includes('extra alerts'));
  for(const card of [missed,wide]){assert.equal(await card.locator('canvas').count(),4);assert.equal(await card.locator('.failure-pair canvas').count(),2);assert.notEqual(await card.locator('.failure-pair canvas').nth(0).evaluate(c=>c.toDataURL()),await card.locator('.failure-pair canvas').nth(1).evaluate(c=>c.toDataURL()));assert.notEqual(await card.locator('.failure-zoom canvas').nth(0).evaluate(c=>c.toDataURL()),await card.locator('.failure-zoom canvas').nth(1).evaluate(c=>c.toDataURL()));}
  await page.click('#evaluate');assert.equal(await page.locator('.failure').count(),2);assert.deepEqual(await page.evaluate(()=>window.evaluation.rows.map(({ms,...r})=>r)),result.rows.map(({ms,...r})=>r));
  pass('Failure evidence: known edits versus detector output, zoomed actual pixels, matching counts and repeatable benchmark');
  await page.locator('#works').screenshot({path:'benchmark-screenshot.png'});await page.locator('#works > details.course-details').evaluate(e=>e.open=false);pass('How it works navigation and failure evidence');
  await page.screenshot({path:'browser-screenshot.png',fullPage:true});
  pass('Working example, preview and count');
  const requests=[];page.on('request',r=>requests.push({method:r.method(),url:r.url()}));
  // Distinct PNG inputs with a known strong color difference.
  const images=await page.evaluate(()=>[false,true].map(changed=>{
   const c=document.createElement('canvas');c.width=100;c.height=100;const g=c.getContext('2d');g.fillStyle='rgb(120,120,120)';g.fillRect(0,0,100,100);
   if(changed){g.fillStyle='rgb(220,220,220)';g.fillRect(20,20,30,30);}
   return c.toDataURL().split(',')[1];
  }));
  for(const [i,key] of ['A','B'].entries())await page.locator('#upload'+key).setInputFiles({name:key+'.png',mimeType:'image/png',buffer:Buffer.from(images[i],'base64')});
  await page.waitForFunction(()=>document.querySelector('#uploadStatus').textContent==='Both images selected.');
  await page.click('#run');assert.equal(await count(page),'1');assert.ok(parseFloat(await page.locator('#arenaResult strong').nth(1).textContent())>0);
  assert.ok(requests.every(r=>r.method==='GET'&&(r.url.startsWith(url)||r.url.startsWith('data:'))));
  pass('Own image uploads and no external or upload requests');
  const wrong=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=101;c.height=100;return c.toDataURL().split(',')[1];});
  await page.locator('#uploadB').setInputFiles({name:'wrong.png',mimeType:'image/png',buffer:Buffer.from(wrong,'base64')});
  await page.waitForFunction(()=>document.querySelector('#uploadStatus').textContent.includes('sizes do not match'));assert.ok(await page.locator('#run').isDisabled());
  await page.locator('#uploadB').setInputFiles({name:'broken.png',mimeType:'image/png',buffer:Buffer.from('invalid')});
  await page.waitForFunction(()=>document.querySelector('#uploadStatus').textContent.includes('Unable to read'));assert.ok(await page.locator('#run').isDisabled());pass('Dimension mismatch and invalid file handling');
  const jpeg=await page.evaluate(()=>{const c=document.createElement('canvas');c.width=c.height=100;return c.toDataURL('image/jpeg').split(',')[1];});
  for(const key of ['A','B'])await page.locator('#upload'+key).setInputFiles({name:key+'.jpg',mimeType:'image/jpeg',buffer:Buffer.from(jpeg,'base64')});
  await page.waitForFunction(()=>document.querySelector('#uploadStatus').textContent==='Both images selected.');await page.click('#run');assert.equal(await count(page),'0');assert.ok((await page.locator('#arenaResult').textContent()).includes('No RGB pixel differences'));pass('Identical custom JPEG controls and clear result');
  await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);
  await ctx.setOffline(true);await page.reload();await ready(page);await page.click('#example');assert.equal(await count(page),sampleCount);await ctx.setOffline(false);
  pass('Service worker offline reload and real example processing');
  const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  const mp=await mobile.newPage();mp.on('pageerror',e=>errors.push(e.message));await mp.goto(url);await ready(mp);
  assert.ok(await mp.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow');
  await mp.locator('#example').tap();assert.ok(Number(await count(mp))>0);
  await mp.screenshot({path:'browser-mobile.png',fullPage:true});await mobile.close();pass('Fresh 390px touch viewport and working example');
  assert.deepEqual(errors,[]);pass('No uncaught desktop or mobile page errors');
  fs.writeFileSync('verification-report.json',JSON.stringify({passed:checks,evaluation:result.totals,wasm:true},null,2));
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
