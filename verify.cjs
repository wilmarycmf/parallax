// Real browser acceptance test. Run after npm install and npm run build.
const { chromium } = require('playwright');
const {spawn}=require('node:child_process');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const http=require('node:http');
const path=require('node:path');
(async()=>{
 const root=path.resolve('dist');
 const server=http.createServer((req,res)=>{const p=path.join(root,req.url==='/'?'index.html':req.url.split('?')[0]);if(!p.startsWith(root+path.sep)||!fs.existsSync(p)){res.writeHead(404).end();return;}res.setHeader('Content-Type',p.endsWith('.js')?'application/javascript':p.endsWith('.css')?'text/css':'text/html');fs.createReadStream(p).pipe(res);});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 let browser;try{
 browser=await chromium.launch({headless:true,args:['--no-sandbox']});
 const ctx=await browser.newContext({viewport:{width:1280,height:1000},acceptDownloads:true});const page=await ctx.newPage();const errors=[];page.on('pageerror',e=>errors.push(e.message));
 // Count actual WASM instantiations, rather than checking API existence alone.
 await page.addInitScript(()=>{window.wasmStarts=0;for(const name of ['instantiate','instantiateStreaming']){const original=WebAssembly[name];if(original)WebAssembly[name]=function(...args){window.wasmStarts++;return original.apply(this,args);};}});
 await page.goto('http://127.0.0.1:'+server.address().port+'/');
 await page.waitForFunction(()=>window.evaluation && document.querySelector('#runtime').textContent.includes('runtime ready'),{},{timeout:120000});
 assert.ok(await page.evaluate(()=>window.wasmStarts>0),'No real WebAssembly instantiation observed');
 const result=await page.evaluate(()=>window.evaluation);assert.equal(result.rows.length,30);assert.ok(result.totals.exact>=0&&result.totals.exact<=30);assert.ok(await page.locator('.failure').count()>=2);
 fs.writeFileSync('browser-evaluation.json',JSON.stringify(result,null,2));
 for(let i=0;i<3;i++){await page.click('#run');await page.waitForSelector('#pipeline canvas');assert.equal(await page.locator('#pipeline canvas').count(),3);await page.click('#next');}
 await page.click('#run');await page.locator('#threshold').fill('50');
 await page.click('#saveLocal');await page.waitForFunction(()=>document.querySelector('#storageStatus').textContent.includes('Saved locally'));
 await page.reload();await page.waitForFunction(()=>window.evaluation,{},{timeout:120000});await page.click('#restoreLocal');await page.waitForFunction(()=>document.querySelector('#storageStatus').textContent.includes('Restored'));
 const downloadPromise=page.waitForEvent('download');await page.click('#export');await (await downloadPromise).saveAs('test-export.png');
 // Upload two independently constructed PNGs through the actual input elements.
 const images=await page.evaluate(()=>[false,true].map(mod=>{const c=document.createElement('canvas');c.width=100;c.height=100;const g=c.getContext('2d');g.fillStyle='white';g.fillRect(0,0,100,100);if(mod){g.fillStyle='black';g.fillRect(20,20,30,30);}return c.toDataURL().split(',')[1];}));
 await page.locator('details').first().evaluate(e=>e.open=true);for(const [i,key] of ['A','B'].entries())await page.locator('#upload'+key).setInputFiles({name:key+'.png',mimeType:'image/png',buffer:Buffer.from(images[i],'base64')});
 await page.waitForFunction(()=>document.querySelector('#round').textContent==='Custom images');await page.click('#run');await page.waitForFunction(()=>document.querySelector('#arenaResult').textContent.includes('Detected regions'));assert.ok((await page.locator('#arenaResult strong').first().textContent())==='1');
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>navigator.serviceWorker.controller!==null);await ctx.setOffline(true);await page.reload();await page.waitForFunction(()=>window.evaluation,{},{timeout:120000});await ctx.setOffline(false);
 await page.screenshot({path:'browser-screenshot.png',fullPage:true});await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1),'Horizontal overflow');assert.deepEqual(errors,[]);console.log('PASS: WebAssembly, 30 pairs, game, upload, threshold, IndexedDB, export, offline, layout.');
 }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
