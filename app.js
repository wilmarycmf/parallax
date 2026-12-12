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
  const changedPercent=100*mask.data.reduce((n,v)=>n+(v>0),0)/(w*h);
  return {w,h,changedPercent,diff:Uint8Array.from(diff.data),filtered:Uint8Array.from(filtered.data),mask:Uint8Array.from(mask.data),regions,ms:performance.now()-t};
 }finally{for(const x of owned.reverse())x.delete();}
}
function iou(a,b){let x=Math.max(a.x,b.x),y=Math.max(a.y,b.y),r=Math.min(a.x+a.w,b.x+b.w),s=Math.min(a.y+a.h,b.y+b.h),i=Math.max(0,r-x)*Math.max(0,s-y);return i/(a.w*a.h+b.w*b.h-i||1);}
function score(regions,truth){let used=new Set(),tp=0;for(const r of regions){let best=-1,v=.3;truth.forEach((g,i)=>{let n=iou(r,g);if(!used.has(i)&&n>=v){v=n;best=i;}});if(best>=0){used.add(best);tp++;}}return {tp,fp:regions.length-tp,fn:truth.length-tp,exact:tp===truth.length&&tp===regions.length};}

const W=480,H=320;
function canvas(w=W,h=H){let c=document.createElement('canvas');c.width=w;c.height=h;return c;}
// Controlled visual changes in five original website-style fixtures.
function makeCase(id){
 const k=id%5,group=Math.floor(id/5),a=canvas(),b=canvas(),g=a.getContext('2d'),h=b.getContext('2d');
 g.drawImage(testBases[k],0,0,W,H);h.drawImage(a,0,0);
 const type=['Button appearance','Missing control','Moved button','Subtle color change','Global theme shift','No change'][group];
 let truth=[];
 if(group===0){const x=30,y=116,w=92,hh=22;h.fillStyle='#c44755';h.fillRect(x,y,w,hh);truth=[{x,y,w,h:hh}];}
 if(group===1){const x=319,y=249,w=114,hh=24;h.fillStyle='#ffffff';h.fillRect(x,y,w,hh);truth=[{x,y,w,h:hh}];}
 if(group===2){const x=29,y=114,w=96,hh=26;h.fillStyle='#ffffff';h.fillRect(x,y,w,hh);h.drawImage(a,x,y,w,hh,x+12,y+34,w,hh);truth=[{x,y,w,h:hh},{x:x+12,y:y+34,w,h:hh}];}
 if(group===3||group===4){const x=30,y=116,w=92,hh=22,d=h.getImageData(0,0,W,H);for(let yy=0;yy<H;yy++)for(let xx=0;xx<W;xx++){const inside=xx>=x&&xx<x+w&&yy>=y&&yy<y+hh;const delta=group===3?(inside?8:0):(inside?-95:-45);if(delta)for(let c=0;c<3;c++)d.data[(yy*W+xx)*4+c]+=delta;}h.putImageData(d,0,0);truth=[{x,y,w,h:hh}];}
 return {id,type,source:testNames[k],a,b,truth};
}
let samplePair,testBases;
const testNames=['Studio','Northstar','Fieldnotes','Forma','Atlas'];
const testPaths=testNames.map((_,i)=>`./test-ui-${i}.webp`);
async function fetchSample(path){
 const response=await fetch(path);
 if(!response.ok)throw Error('Unable to load the sample image.');
 return load(await response.blob());
}
function pixels(c){return c.getContext('2d').getImageData(0,0,c.width,c.height);}

const $=id=>document.getElementById(id);
let current={a:null,b:null},lastResult=null,ready=false,exampleLoaded=false;
const versions={A:0,B:0};
function show(dest,src,regions=[]){
 dest.width=src.width;dest.height=src.height;const g=dest.getContext('2d');g.drawImage(src,0,0);g.lineWidth=4;g.strokeStyle='#57b8ff';
 for(const r of regions){g.strokeRect(Math.max(2,r.x-2),Math.max(2,r.y-2),Math.min(dest.width-4,r.w+4),Math.min(dest.height-4,r.h+4));}
}
function metric(label,value){return `<div><small>${label}</small><strong>${value}</strong></div>`;}
function setPreview(key,source){
 const c=$(key.toLowerCase()),empty=$('empty'+key);c.hidden=!source;empty.hidden=!!source;
 if(source)show(c,source);
}
function clearResult(message){
 lastResult=null;$('visualTools').hidden=true;$('arenaResult').textContent=message;
}
function syncInputs(){
 setPreview('A',current.a);setPreview('B',current.b);
 const both=current.a&&current.b;
 const identical=both&&current.a.sourceWidth===current.b.sourceWidth&&current.a.sourceHeight===current.b.sourceHeight;
 $('run').disabled=!ready||!identical;
 clearResult(!both?'Choose two images to get started.':!identical?'Choose images with identical original dimensions.':'Images ready. Select Compare images.');
}
function resetUploads(){versions.A++;versions.B++;$('uploadA').value=$('uploadB').value='';}
function loadExample(){
 resetUploads();const c=samplePair;
 current={a:c.a,b:c.b};exampleLoaded=true;$('uploadStatus').textContent='Website sample · before and after an update.';syncInputs();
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
  const r=analyze(pixels(current.a),pixels(current.b),{threshold:28});
  lastResult=r;show($('b'),current.b,$('showBoxes').checked?r.regions:[]);$('visualTools').hidden=false;renderWipe();
  $('arenaResult').innerHTML=metric('Changed areas',r.regions.length)+metric('Changed pixels',r.changedPercent.toFixed(1)+'%')+metric('Processing time',r.ms.toFixed(1)+' ms')+`<p class="result-explanation">${r.regions.length?`Detected ${r.regions.filter(v=>v.w*v.h/(r.w*r.h)<.01).length} small and ${r.regions.filter(v=>v.w*v.h/(r.w*r.h)>=.01).length} larger regions (1% bounding-box cutoff).`:r.diff.some(v=>v>0)?'No regions met the detection threshold.':'No RGB pixel differences. The images match.'}</p>`;
 }catch(e){clearResult(e.message);}
}
function renderWipe(){
 if(!lastResult)return;
 const c=$('wipeCanvas'),w=current.a.width,h=current.a.height;c.width=w;c.height=h;
 const g=c.getContext('2d'),x=Math.round(w*Number($('wipeRange').value)/100);
 g.drawImage(current.b,0,0);
 if($('showBoxes').checked){g.strokeStyle='#1689c9';g.lineWidth=3;for(const r of lastResult.regions){g.strokeRect(r.x-1,r.y-1,r.w+2,r.h+2);}}
 g.save();g.beginPath();g.rect(0,0,x,h);g.clip();g.drawImage(current.a,0,0);g.restore();
 if(x>0&&x<w){g.strokeStyle='#ffffff';g.lineWidth=3;g.beginPath();g.moveTo(x,0);g.lineTo(x,h);g.stroke();g.fillStyle='#ffffff';g.strokeStyle='#18212a';g.lineWidth=1;g.beginPath();g.arc(x,h/2,12,0,Math.PI*2);g.fill();g.stroke();g.fillStyle='#18212a';g.font='12px sans-serif';g.textAlign='center';g.textBaseline='middle';g.fillText('↔',x,h/2);}
}
$('wipeRange').oninput=renderWipe;
const wipe=$('wipeCanvas');
function dragWipe(e){const r=wipe.getBoundingClientRect();$('wipeRange').value=Math.max(0,Math.min(100,100*(e.clientX-r.left)/r.width));renderWipe();}
wipe.addEventListener('pointerdown',e=>{wipe.setPointerCapture(e.pointerId);dragWipe(e);});
wipe.addEventListener('pointermove',e=>{if(wipe.hasPointerCapture(e.pointerId))dragWipe(e);});
$('showBoxes').onchange=()=>{if(lastResult){show($('b'),current.b,$('showBoxes').checked?lastResult.regions:[]);renderWipe();}};
$('run').onclick=detect;
$('example').onclick=()=>{loadExample();detect();};
function benchmark(){let rows=[],failures=[];for(let i=0;i<30;i++){let c=makeCase(i),r=analyze(pixels(c.a),pixels(c.b)),s=score(r.regions,c.truth);rows.push({id:i+1,type:c.type,source:c.source,expected:c.truth.length,detected:r.regions.length,...s,ms:r.ms,truth:c.truth,regions:r.regions});if(!s.exact)failures.push({c,r,s});}let totals=rows.reduce((a,r)=>({tp:a.tp+r.tp,fp:a.fp+r.fp,fn:a.fn+r.fn,exact:a.exact+Number(r.exact)}),{tp:0,fp:0,fn:0,exact:0});totals.meanMs=rows.reduce((sum,r)=>sum+r.ms,0)/rows.length;let {tp,fp,fn,exact}=totals;let result=$('evalResult');result.innerHTML=`<div class="results">${metric('Exact pairs',`${exact}/30 (${(100*exact/30).toFixed(1)}%)`)}${metric('Precision',(100*tp/(tp+fp||1)).toFixed(1)+'%')}${metric('Recall',(100*tp/(tp+fn||1)).toFixed(1)+'%')}</div><p>${tp} true detections · ${fp} false alarms · ${fn} missed changes · Mean algorithm time: ${totals.meanMs.toFixed(2)} ms (excludes startup and rendering)</p><details><summary>All 30 test cases</summary><table><thead><tr><th>Case</th><th>Type</th><th>Expected</th><th>Detected</th><th>Exact</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${r.id}</td><td>${r.source} · ${r.type}</td><td>${r.expected}</td><td>${r.detected}</td><td>${r.exact?'Yes':'No'}</td></tr>`).join('')}</tbody></table></details><h2>Where it gets it wrong</h2>`;for(let {c,r,s} of [...new Set([failures.find(f=>f.c.id===15),failures.find(f=>f.c.id===20),...failures].filter(Boolean))].slice(0,2)){let block=document.createElement('article');block.className='failure';let h=document.createElement('h3');h.textContent=`Case ${c.id+1}: ${c.type}`;let pair=document.createElement('div');pair.className='pair';let a=canvas(),b=canvas();show(a,c.a);show(b,c.b,r.regions);for(const [image,label] of [[a,'Original'],[b,'Updated / detected regions']]){const fig=document.createElement('figure'),caption=document.createElement('figcaption');caption.textContent=label;fig.append(caption,image);pair.append(fig);}let p=document.createElement('p');p.textContent=`Expected ${c.truth.length}; detected ${r.regions.length}. ${c.type==='Subtle color change'?'An eight-level RGB change is below the fixed threshold.':c.type==='Global theme shift'?'A global theme/brightness shift creates widespread differences rather than isolating the intended local change.':'The predicted region did not match the expected region at the required overlap.'}`;block.append(h,pair,p);result.append(block);}window.evaluation={runtime:'OpenCV.js 4.10.0 / WebAssembly',parameters:{threshold:28,minArea:18,gaussianKernel:[3,3],iou:.3},rows,totals};return window.evaluation;}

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
  const a=canvas(32,32),b=canvas(32,32);b.getContext('2d').fillStyle='white';b.getContext('2d').fillRect(4,4,24,24);const checked=analyze(pixels(a),pixels(b));
  if(!checked.regions.length)throw Error('OpenCV smoke test did not detect a known change.');
  ready=true;status.textContent='Ready to compare';
  for(const el of document.querySelectorAll('button,input'))el.disabled=false;
  $('example').disabled=true;$('evaluate').disabled=true;syncInputs();
  try{const [a,b]=await Promise.all([fetchSample('./sample-original.webp'),fetchSample('./sample-updated.webp')]);samplePair={a,b};$('example').disabled=false;}catch(e){status.textContent='Ready to compare · sample unavailable';}
  try{testBases=await Promise.all(testPaths.map(fetchSample));$('evaluate').disabled=false;$('evaluate').onclick=benchmark;benchmark();}catch(e){$('evalResult').textContent='Benchmark assets unavailable. Uploads still work.';}
  if('serviceWorker'in navigator)navigator.serviceWorker.register('./sw.js').catch(e=>console.warn(e));
 }catch(e){
  ready=false;for(const el of document.querySelectorAll('button,input'))el.disabled=true;
  status.textContent='Unable to start OpenCV: '+e.message+' Reload after checking the library installation.';console.error(e);
 }
}
document.querySelector('header a[href="#works"]').addEventListener('click',()=>document.querySelector('#works > details.course-details').open=true);
window.addEventListener('DOMContentLoaded',startApp);
