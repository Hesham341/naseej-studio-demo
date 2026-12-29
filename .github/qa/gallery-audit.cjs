const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.AUDIT_QA_URL||'http://127.0.0.1:8765/';
const output=process.env.AUDIT_QA_OUTPUT;
if(output)fs.mkdirSync(output,{recursive:true});
const designs=['warm-kitchen','modern-kitchen','walk-in','blue-storage','sideboard','white-console'];
const filters=['all','kitchen','wardrobe','furniture'];
const url=hash=>{const u=new URL(base);u.hash=hash;return u.href};
async function run(browser,label,options){
 const context=await browser.newContext({...options,reducedMotion:'reduce'});
 await context.route(/https?:\/\/([^/]+\.)?(clarity\.ms|sentry\.io|cloudflareinsights\.com|wa\.me|whatsapp\.com)(\/|$)/i,r=>r.abort());
 try{
 for(const locale of ['ar','en']){
  for(const [i,id] of designs.entries()){
   const p=await context.newPage();p.setDefaultTimeout(10000);
   try{
    await p.addInitScript(({locale,i})=>{try{localStorage.setItem('naseej-lang',locale);sessionStorage.setItem('naseej-gallery-filter-v1',i%2?'furniture':'all')}catch(_){}},{locale,i});
    await p.goto(url('design/'+id),{waitUntil:'domcontentloaded',timeout:30000});
    const dialog=p.locator('#modal-root > #detailOverlay #detail');
    await dialog.waitFor({state:'visible'});assert.equal(await p.locator('body.modal-open').count(),1);assert.equal(await p.locator('#home[inert]').count(),1);
    const title=await p.locator('#cards [data-design="'+id+'"] .card-title').textContent();
    assert.equal(await dialog.locator('#detailTitle').textContent(),title);
    const method=['close button','Escape','history back'][i%3];console.log('AUDIT CASE '+label+' '+locale+' '+id+' '+method);
    await p.waitForFunction(()=>history.state?.naseejModal===true);
    if(i%3===0)await dialog.locator('.dialog-close').click();
    else if(i%3===1){await dialog.locator('.dialog-close').focus();await p.keyboard.press('Escape')}
    else{
      // Establish a real user activation first: Chromium may skip entries created before user activation on UI Back.
      await dialog.locator('#detailTitle').click();
      await p.goBack({waitUntil:'domcontentloaded'});
    }
    await dialog.waitFor({state:'hidden'});assert.equal(await p.locator('body.modal-open,#home[inert]').count(),0);
    await p.waitForFunction(id=>document.activeElement?.dataset.design===id,id);
    assert.equal(await p.evaluate(()=>location.hash),'#projects');
    await p.locator('#cards [data-design="'+id+'"]').click();await dialog.waitFor({state:'visible'});await dialog.locator('.dialog-close').click();await dialog.waitFor({state:'hidden'});
   }catch(e){console.error('DIRECT LINK FAILURE',label,locale,id,await p.evaluate(()=>({hash:location.hash,history:history.state,length:history.length,active:document.activeElement?.outerHTML.slice(0,180),modal:document.body.classList.contains('modal-open'),activation:navigator.userActivation?.hasBeenActive})).catch(()=>null));throw e}finally{await p.close()}
  }
  const p=await context.newPage();p.setDefaultTimeout(12000);
  try{
   await p.addInitScript(locale=>{try{localStorage.setItem('naseej-lang',locale)}catch(_){}},locale);
   await p.goto(url('design/not-a-design'),{waitUntil:'domcontentloaded',timeout:30000});
   await p.locator('#filters [data-filter]').first().waitFor();assert.equal(await p.locator('body.modal-open,#home[inert]').count(),0);assert.equal(await p.evaluate(()=>location.hash),'#projects');
   assert.equal(await p.locator('#filters [aria-pressed=true]').getAttribute('data-filter'),'all');
   await p.locator('#filters [data-filter="wardrobe"]')[options.hasTouch?'tap':'click']();
   await p.locator('#cards [data-design="blue-storage"]').scrollIntoViewIfNeeded();
   const scroll=await p.evaluate(()=>scrollY);assert(scroll>100);
   const ids=await p.locator('#cards [data-design]').evaluateAll(es=>es.map(e=>e.dataset.design));
   assert.deepEqual(ids,['walk-in','blue-storage']);
   await p.waitForTimeout(250);
   await p.reload({waitUntil:'domcontentloaded',timeout:30000});await p.locator('#filters [data-filter="wardrobe"][aria-pressed=true]').waitFor();
   await p.waitForFunction(n=>Math.abs(scrollY-n)<5,scroll);assert.deepEqual(await p.locator('#cards [data-design]').evaluateAll(es=>es.map(e=>e.dataset.design)),ids);
   await p.locator('#lang').click();await p.waitForFunction(l=>document.documentElement.lang!==l,locale);
   assert.equal(await p.locator('#filters [aria-pressed=true]').getAttribute('data-filter'),'wardrobe');
   await p.locator('#filters [data-filter="all"]').click();assert.equal(await p.locator('#cards [data-design]').count(),6);
   assert.equal(await p.evaluate(()=>sessionStorage.getItem('naseej-gallery-filter-v1')),'all');
  }finally{await p.close()}
  console.log('AUDIT PASS '+label+' '+locale+' 6 direct links, close/reopen, invalid link, filter reload and locale switch');
 }
 const p=await context.newPage();
 try{
  await p.goto(url('projects'),{waitUntil:'domcontentloaded',timeout:30000});await p.locator('#filters [data-filter]').first().waitFor();
  for(const locale of ['ar','en']){
   if(await p.locator('html').getAttribute('lang')!==locale){await p.locator('#lang').click();await p.waitForFunction(l=>document.documentElement.lang===l,locale)}
   for(const width of [320,360,393,430,480,481,768,1440]){
    await p.setViewportSize({width,height:820});
    const data=await p.locator('#filters').evaluate(el=>({grid:getComputedStyle(el).display,rects:[...el.children].map(e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,sw:e.scrollWidth,cw:e.clientWidth}}),overflow:Math.max(0,document.documentElement.scrollWidth-document.documentElement.clientWidth)}));
    assert.equal(data.overflow,0,JSON.stringify({label,locale,width,data}));assert(data.rects.every(r=>r.h>=44&&r.w>=44&&r.sw<=r.cw+1),JSON.stringify(data));
    if(width<=480){
     const [a,b,c,d]=data.rects;assert.equal(data.grid,'grid');assert(Math.abs(a.y-b.y)<1&&Math.abs(c.y-d.y)<1&&c.y>a.y);assert(Math.abs(a.w-b.w)<1&&Math.abs(c.w-d.w)<1&&Math.abs(a.w-c.w)<1);assert(Math.abs(a.x-c.x)<1&&Math.abs(b.x-d.x)<1);
     if(output&&width===360)await p.locator('#filters').screenshot({path:output+'/'+label+'-'+locale+'-filters.png'});
    }else assert.equal(data.grid,'flex');
   }
   console.log('AUDIT PASS '+label+' '+locale+' filter grid at 8 widths; 44px targets and no overflow');
  }
 }finally{await p.close()}
 }finally{await context.close()}
}
(async()=>{for(const [engine,label,opts] of [[chromium,'desktop',{viewport:{width:1440,height:900}}],[chromium,'android',{...devices['Galaxy S9+'],viewport:{width:360,height:780}}],[webkit,'iphone',devices['iPhone 13']]]){const b=await engine.launch();try{await run(b,label,opts)}finally{await b.close()}}})().catch(e=>{console.error(e);process.exitCode=1});
