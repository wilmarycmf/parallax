/* OpenCV.js / WebAssembly; no server-side image processing. */
let CV;
function analyze(a,b,{threshold=28,minArea=18,blur=1}={}){
 const t=performance.now(),w=a.width,h=a.height;
 if(w!==b.width||h!==b.height)throw Error('Images must have identical dimensions');
 const cv=CV, owned=[];const own=x=>{owned.push(x);return x;};const mat=()=>own(new cv.Mat());
 try {
  const A=own(cv.matFromImageData(a)),B=own(cv.matFromImageData(b)),rgb=mat(),channels=own(new cv.MatVector()),diff=mat(),temp=mat(),filtered=mat(),mask=mat(),contours=own(new cv.MatVector()),hierarchy=mat();
  // Lab 01: maximum absolute difference across RGB channels (ignore alpha).
  cv.absdiff(A,B,rgb);cv.split(rgb,channels);
  const r=own(channels.get(0)),g=own(channels.get(1)),blue=own(channels.get(2));
  cv.max(r,g,temp);cv.max(temp,blue,diff);
  // Lab 08: Gaussian filtering. Lab 02: binary threshold.
  if(blur)cv.GaussianBlur(diff,filtered,new cv.Size(3,3),0,0,cv.BORDER_REPLICATE);else diff.copyTo(filtered);
  cv.threshold(filtered,mask,threshold-1,255,cv.THRESH_BINARY);
  const contourInput=own(mask.clone());
  // Lab 05: external contours, contour area, bounding rectangles.
  cv.findContours(contourInput,contours,hierarchy,cv.RETR_EXTERNAL,cv.CHAIN_APPROX_SIMPLE);
  const regions=[];
  for(let i=0;i<contours.size();i++){const c=own(contours.get(i)),area=cv.contourArea(c,false);if(area>=minArea){const rect=cv.boundingRect(c);regions.push({x:rect.x,y:rect.y,w:rect.width,h:rect.height,area});}}
  regions.sort((a,b)=>a.y-b.y||a.x-b.x);
  return {w,h,diff:Uint8Array.from(diff.data),filtered:Uint8Array.from(filtered.data),mask:Uint8Array.from(mask.data),regions,ms:performance.now()-t};
 }finally{for(const x of owned.reverse())x.delete();}
}
function iou(a,b){let x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),r=Math.min(a.x+a.w,b.x+b.w),s=Math.min(a.y+a.h,b.y+b.h),i=Math.max(0,r-x)*Math.max(0,s-y);return i/(a.w*a.h+b.w*b.h-i||1);}
function score(regions,truth){let used=new Set(),tp=0;for(const r of regions){let best=-1,v=.3;truth.forEach((g,i)=>{let n=iou(r,g);if(!used.has(i)&&n>=v){v=n;best=i;}});if(best>=0){used.add(best);tp++;}}return {tp,fp:regions.length-tp,fn:truth.length-tp,exact:tp===truth.length&&tp===regions.length};}

const W=480,H=320;
const colors=['#edba62','#67c7b7','#e78da4','#9b9ae8','#e9e2cc','#80abd9'];
function rng(seed){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};}
function canvas(w=W,h=H){let c=document.createElement('canvas');c.width=w;c.height=h;return c;}
function makeCase(id){let a=canvas(),b=canvas(),r=rng(id+99),type=['Color shift','Missing object','Added object','Position shift','Degraded image','No change'][Math.floor(id/5)],truth=[],target=(id*7)%12;let slots=Array.from({length:12},(_,i)=>({x:28+(i%4)*113,y:24+Math.floor(i/4)*100,w:56,h:56,color:colors[Math.floor(r()*colors.length)],shape:i%3}));
 function paint(c,modified){let g=c.getContext('2d');g.fillStyle='#192537';g.fillRect(0,0,W,H);for(let i=0;i<12;i++){let s=slots[i];g.fillStyle='#24364a';g.fillRect(s.x-8,s.y-8,89,78);if(type==='Added object'&&i===target&&!modified||type==='Missing object'&&i===target&&modified)continue;let x=s.x,y=s.y,col=s.color;if(modified&&i===target){if(type==='Color shift')col=id===4?adjust(col,8):'#fa5533';if(type==='Position shift')x+=17;if(type==='Degraded image')col='#fa5533';}g.fillStyle=col;g.beginPath();if(s.shape===0)g.rect(x,y,56,56);else if(s.shape===1)g.arc(x+28,y+28,28,0,Math.PI*2);else {g.moveTo(x+28,y);g.lineTo(x+56,y+56);g.lineTo(x,y+56);g.closePath();}g.fill();}if(modified&&type==='Degraded image'){let data=g.getImageData(0,0,W,H),random=rng(id+800);for(let i=0;i<data.data.length;i+=4){let n=(random()-.5)*(id===24?160:34);for(let k=0;k<3;k++)data.data[i+k]+=n+(id===23?45:0);}g.putImageData(data,0,0);}}
 function adjust(hex,d){return '#'+[1,3,5].map(i=>Math.min(255,parseInt(hex.slice(i,i+2),16)+d).toString(16).padStart(2,'0')).join('');}
 paint(a,false);paint(b,true);if(type!=='No change'){let s=slots[target];truth.push({x:s.x,y:s.y,w:s.w+(type==='Position shift'?17:0),h:s.h});}return {id,type,a,b,truth};}
function pixels(c){return c.getContext('2d').getImageData(0,0,c.width,c.height);}

const $=id=>document.getElementById(id);
let current={a:null,b:null},lastResult=null,ready=false,exampleLoaded=false;
const versions={A:0,B:0};
function show(dest,src,regions=[]){
 dest.width=src.width;dest.height=src.height;const g=dest.getContext('2d');g.drawImage(src,0,0);g.lineWidth=4;g.strokeStyle='#57b8ff';
 for(const r of regions){g.strokeRect(r.x-2,r.y-2,r.w+4,r.h+4);}
}
function metric(label,value){return `<div><small>${label}</small><strong>${value}</strong></div>`;}
function stages(el,r){
 el.replaceChildren();
 for(const [name,values] of [['RGB difference',r.diff],['Gaussian filtered',r.filtered],['Binary mask',r.mask]]){
  const f=document.createElement('figure'),cap=document.createElement('figcaption'),c=canvas(r.w,r.h),g=c.getContext('2d'),d=g.createImageData(r.w,r.h);
  cap.textContent=name;for(let i=0;i<values.length;i++){d.data[i*4]=d.data[i*4+1]=d.data[i*4+2]=values[i];d.data[i*4+3]=255;}g.putImageData(d,0,0);f.append(cap,c);el.append(f);
 }
}
function setPreview(key,source){
 const c=$(key.toLowerCase()),empty=$('empty'+key);c.hidden=!source;empty.hidden=!!source;
 if(source)show(c,source);
}
function clearResult(message){
 lastResult=null;$('visualTools').hidden=true;$('pipeline').replaceChildren();$('arenaResult').textContent=message;
 $('export').disabled=true;$('saveLocal').disabled=true;
}
function syncInputs(){
 setPreview('A',current.a);setPreview('B',current.b);
 const both=current.a&&current.b;
 const identical=both&&current.a.sourceWidth===current.b.sourceWidth&&current.a.sourceHeight===current.b.sourceHeight;
 $('run').disabled=!ready||!identical;
 clearResult(!both?'Choose two images to get started.':!identical?'Choose images with identical original dimensions.':'Images ready. Select Compare images.');
}
function resetUploads(){versions.A++;versions.B++;$('uploadA').value=$('uploadB').value='';}
function loadExample(index=0){
 resetUploads();const c=makeCase(index);for(const image of [c.a,c.b]){image.sourceWidth=image.width;image.sourceHeight=image.height;}
 current={a:c.a,b:c.b};exampleLoaded=true;$('uploadStatus').textContent='Example loaded.';syncInputs();
}
async function load(file){
 if(!file)throw Error('Choose an image file.');
 let decoded;try{decoded=await createImageBitmap(file);}catch{throw Error('Unable to read this image. Choose a valid PNG, JPEG or supported image file.');}
 try {
  const w=decoded.width,h=decoded.height,scale=Math.min(1,800/Math.max(w,h)),c=canvas(Math.max(1,Math.round(w*scale)),Math.max(1,Math.round(h*scale)));
  c.sourceWidth=w;c.sourceHeight=h;c.getContext('2d').drawImage(decoded,0,0,c.width,c.height);return c;
 }finally{decoded.close();}
}
for(const key of ['A','B'])$('upload'+key).onchange=async e=>{
 const version=++versions[key],k=key.toLowerCase();if(exampleLoaded){current={a:null,b:null};exampleLoaded=false;}current[k]=null;$('uploadStatus').textContent='Loading image…';syncInputs();
 try{const c=await load(e.target.files[0]);if(version!==versions[key])return;current[k]=c;syncInputs();$('uploadStatus').textContent=(current.a&&current.b)?($('run').disabled?'Image sizes do not match. Choose images with identical dimensions.':'Both images selected.'):'Choose the other image.';}
 catch(err){if(version===versions[key])$('uploadStatus').textContent=err.message||'Unable to read image.';}
};
function detect(){
 if($('run').disabled)return;
 try {
  const r=analyze(pixels(current.a),pixels(current.b),{threshold:Number($('threshold').value)});
  lastResult=r;show($('b'),current.b,$('showBoxes').checked?r.regions:[]);$('visualTools').hidden=false;renderWipe();
  $('arenaResult').innerHTML=metric('Changed areas',r.regions.length)+metric('Processing time',r.ms.toFixed(1)+' ms')+`<p class="result-explanation">${r.regions.length?'Blue outlines show where the images differ.':'No regions met the selected threshold. Small or subtle changes may still be present.'}</p>`;
  stages($('pipeline'),r);$('export').disabled=$('saveLocal').disabled=false;
 }catch(e){clearResult(e.message);}
}
function renderWipe(){
 if(!lastResult)return;
 const c=$('wipeCanvas'),w=current.a.width,h=current.a.height;c.width=w;c.height=h;
 const g=c.getContext('2d'),x=Math.round(w*Number($('wipeRange').value)/100);
 g.drawImage(current.b,0,0);
 document.querySelector('.before-tag').hidden=x===0;document.querySelector('.after-tag').hidden=x===w;
 if($('showBoxes').checked){g.strokeStyle='#1689c9';g.lineWidth=3;for(const r of lastResult.regions){g.strokeRect(r.x-1,r.y-1,r.w+2,r.h+2);}}
 g.save();g.beginPath();g.rect(0,0,x,h);g.clip();g.drawImage(current.a,0,0);g.restore();
 if(x>0&&x<w){g.strokeStyle='#ffffff';g.lineWidth=3;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();g.fillStyle='#ffffff';g.strokeStyle='#18212a';g.lineWidth=1;g.beginPath();g.arc(x,h/2,12,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#18212a';g.font='12px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('↔',x,h/2);}
}
$('wipeRange').oninput=renderWipe;
$('showBoxes').onchange=()=>{if(lastResult){show($('b'),current.b,$('showBoxes').checked?lastResult.regions:[]);renderWipe();}};
$('run').onclick=detect;
$('example').onclick=()=>{loadExample();detect();};
$('threshold').oninput=()=>{$('thresholdV').textContent=$('threshold').value;if(lastResult)detect();};
$('export').onclick=()=>{if(!lastResult)return;const a=document.createElement('a');a.download='parallax-result.png';const out=canvas(current.b.width,current.b.height);show(out,current.b,lastResult.regions);a.href=out.toDataURL('image/png');a.click();};
function resultDB(mode,action){
 return new Promise((resolve,reject)=>{
  const q=indexedDB.open('parallax-results',1);q.onupgradeneeded=()=>q.result.createObjectStore('results');q.onerror=()=>reject(q.error);
  q.onsuccess=()=>{const db=q.result,tx=db.transaction('results',mode),store=tx.objectStore('results'),r=action(store);
   tx.oncomplete=()=>{db.close();resolve(r.result);};tx.onerror=()=>{db.close();reject(tx.error);};tx.onabort=()=>{db.close();reject(tx.error);};
  };
 });
}
async function localAction(task){try{await task();}catch(e){$('storageStatus').textContent='Local storage unavailable: '+e.message;}}
$('saveLocal').onclick=()=>localAction(async()=>{
 if(!lastResult)return;
 await resultDB('readwrite',s=>s.put({a:current.a.toDataURL(),b:current.b.toDataURL(),threshold:Number($('threshold').value)},'latest'));
 $('storageStatus').textContent='Saved locally. Reload and restore to compare again.';
});
$('restoreLocal').onclick=()=>localAction(async()=>{
 const item=await resultDB('readonly',s=>s.get('latest'));if(!item){$('storageStatus').textContent='No saved result.';return;}
 const decode=async url=>load(await(await fetch(url)).blob()),a=await decode(item.a),b=await decode(item.b);
 resetUploads();current={a,b};exampleLoaded=false;$('threshold').value=item.threshold;$('thresholdV').textContent=item.threshold;$('uploadStatus').textContent='Saved images restored.';syncInputs();detect();$('storageStatus').textContent='Restored and analyzed locally.';
});
$('deleteLocal').onclick=()=>localAction(async()=>{await resultDB('readwrite',s=>s.delete('latest'));$('storageStatus').textContent='Saved result deleted.';});
function benchmark(){let rows=[],failures=[];for(let i=0;i<30;i++){let c=makeCase(i),r=analyze(pixels(c.a),pixels(c.b)),s=score(r.regions,c.truth);rows.push({id:i+1,type:c.type,expected:c.truth.length,detected:r.regions.length,...s,ms:r.ms,truth:c.truth,regions:r.regions});if(!s.exact)failures.push({c,r,s});}let totals=rows.reduce((a,r)=>({tp:a.tp+r.tp,fp:a.fp+r.fp,fn:a.fn+r.fn,exact:a.exact+Number(r.exact)}),{tp:0,fp:0,fn:0,exact:0});totals.meanMs=rows.reduce((sum,r)=>sum+r.ms,0)/rows.length;let {tp,fp,fn,exact}=totals;let result=$('evalResult');result.innerHTML=`<div class="results">${metric('Exact pairs',`${exact}/30 (${(100*exact/30).toFixed(1)}%)`)}${metric('Precision',(100*tp/(tp+fp||1)).toFixed(1)+'%')}${metric('Recall',(100*tp/(tp+fn||1)).toFixed(1)+'%')}</div><p>${tp} true detections · ${fp} false alarms · ${fn} missed changes · Mean algorithm time: ${totals.meanMs.toFixed(2)} ms (excludes startup and rendering)</p><details><summary>All 30 test cases</summary><table><thead><tr><th>Case</th><th>Type</th><th>Expected</th><th>Detected</th><th>Exact</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.id}</td><td>${r.type}</td><td>${r.expected}</td><td>${r.detected}</td><td>${r.exact?'Yes':'No'}</td></tr>`).join('')}</tbody></table></details><h2>Observed failure cases</h2>`;for(let {c,r,s} of [...new Set([failures.find(f=>f.c.id===4),failures.find(f=>f.c.id===23),...failures].filter(Boolean))].slice(0,2)){let block=document.createElement('article');block.className='failure';let h=document.createElement('h3');h.textContent=`Case ${c.id+1}: ${c.type}`;let pair=document.createElement('div');pair.className='pair';let a=canvas(),b=canvas();show(a,c.a);show(b,c.b,r.regions);for(const [image,label] of [[a,'Original'],[b,'Updated / detected regions']]){const fig=document.createElement('figure'),caption=document.createElement('figcaption');caption.textContent=label;fig.append(caption,image);pair.append(fig);}let p=document.createElement('p');p.textContent=`Expected ${c.truth.length}; detected ${r.regions.length}. ${c.id===4?'The eight-level RGB shift is below the default threshold.':c.type==='Position shift'?'A translated shape produces separate changed edges or a poorly overlapping bounding box.':c.type==='Degraded image'?'Image degradation creates pixel changes unrelated to the intended anomaly.':'The predicted region did not match the expected region at the required overlap.'}`;block.append(h,pair,p);result.append(block);}window.evaluation={runtime:'OpenCV.js 4.10.0 / WebAssembly',parameters:{threshold:28,minArea:18,gaussianKernel:[3,3],iou:.3},rows,totals};return window.evaluation;}

async function startApp(){
 const status=$('runtime');
 try{
  if(typeof WebAssembly==='undefined')throw Error('WebAssembly is unavailable.');
  const raw=window.cv;if(!raw)throw Error('OpenCV.js failed to load.');
  if(raw.Mat)CV=raw;
  else CV=(await new Promise((resolve,reject)=>{
   const timer=setTimeout(()=>reject(Error('OpenCV initialization timed out.')),60000);
   const done=module=>{if(!module?.Mat)return;clearTimeout(timer);resolve({module});};
   if(typeof raw.then==='function')raw.then(done,e=>{clearTimeout(timer);reject(e);});
   else raw.onRuntimeInitialized=()=>done(raw);
  })).module;
  if(!CV.Mat||!CV.findContours)throw Error('OpenCV build missing required functions.');
  const probe=new CV.Mat();probe.delete();
  const example=makeCase(0),checked=analyze(pixels(example.a),pixels(example.b));
  if(!checked.regions.length)throw Error('OpenCV smoke test did not detect a known change.');
  ready=true;status.textContent='Ready to compare';
  for(const el of document.querySelectorAll('button,input'))el.disabled=false;
  $('evaluate').onclick=benchmark;syncInputs();benchmark();
  if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>console.warn(e));
 }catch(e){
  ready=false;for(const el of document.querySelectorAll('button,input'))el.disabled=true;
  status.textContent='Unable to start OpenCV: '+e.message+' Reload after checking the library installation.';console.error(e);
 }
}
document.querySelector('header a[href="#works"]').addEventListener('click',()=>document.querySelector('#works details').open=true);
window.addEventListener('DOMContentLoaded',startApp);
