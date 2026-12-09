const {chromium,webkit,devices}=require('playwright');
const assert=require('node:assert/strict');
const base=process.env.FOCUSED_QA_URL||'http://127.0.0.1:8765/';
async function run(browser,label,options){
  const context=await browser.newContext({...options,reducedMotion:'no-preference'});
  await context.route(/https?:\/\/([^/]+\.)?(clarity\.ms|sentry\.io|cloudflareinsights\.com|wa\.me|whatsapp\.com)(\/|$)/i,r=>r.abort());
  const page=await context.newPage();page.setDefaultTimeout(15000);
  const $=s=>page.locator(s),errors=[];page.on('pageerror',e=>errors.push(e.message));
  const y=()=>page.evaluate(()=>scrollY);
  const restore=async(expected)=>{try{await page.waitForFunction(n=>Math.abs(scrollY-n)<5,expected);await page.waitForTimeout(300);assert(Math.abs(await y()-expected)<5,'unexpected reload position')}catch(e){console.error('RELOAD POSITION',label,expected,await page.evaluate(()=>({y:scrollY,state:history.state,hash:location.hash})));throw e}};
  try{
    await page.goto(base,{waitUntil:'domcontentloaded',timeout:30000});await $('.card-action').first().waitFor();
    // The hash intentionally stays at projects when the visitor manually returns to the top.
    await page.evaluate(()=>{history.pushState(null,'','#projects');scrollTo({top:0,behavior:'instant'})});
    await page.reload({waitUntil:'domcontentloaded',timeout:30000});await $('.card-action').first().waitFor();await restore(0);
    await $('.card-action').first().scrollIntoViewIfNeeded();const before=await y();assert(before>100);
    await page.reload({waitUntil:'domcontentloaded',timeout:30000});await $('.card-action').first().waitFor();await restore(before);
    await $('.card-action').first().click();await $('#detail').waitFor();await page.waitForTimeout(650);
    const modalOrigin=await page.evaluate(()=>-parseFloat(document.body.style.top));assert(Number.isFinite(modalOrigin)&&modalOrigin>100,'missing background lock');
    await page.reload({waitUntil:'domcontentloaded',timeout:30000});await $('.card-action').first().waitFor();await restore(modalOrigin);assert.equal(await $('#detail').count(),0);
    console.log('FOCUSED PASS '+label+' reload top, gallery, open modal');
    for(const locale of ['ar','en']){
      if(await $('html').getAttribute('lang')!==locale){await $('#lang').click();await page.waitForFunction(l=>document.documentElement.lang===l,locale);await page.waitForTimeout(400)}
      await $('.card-action').first().click();await $('#detail').waitFor();await page.waitForFunction(()=>document.querySelector('#detail img')?.naturalWidth>0);await page.waitForTimeout(650);
      const frame=$('#detail .detail-photo'),img=frame.locator('img');
      const position=async(x,y)=>{const b=await img.boundingBox();await img[options.hasTouch?'tap':'click']({position:{x:b.width*x,y:b.height*y}});assert.equal(await frame.getAttribute('aria-pressed'),'true');return await frame.evaluate(e=>({x:e.scrollLeft,y:e.scrollTop,w:e.scrollWidth-e.clientWidth,h:e.scrollHeight-e.clientHeight}))};
      const first=await position(.12,.12);await frame.press('Enter');
      const last=await position(.88,.88);assert(last.x>first.x+10&&last.y>first.y+10,JSON.stringify({first,last}));assert(last.w>0&&last.h>0);await frame.press('Enter');
      await $('#designQuote').click();await $('#detail').waitFor({state:'hidden'});
      const previous=await $('#type').inputValue(),next=previous==='kitchen'?'wardrobe':'kitchen';
      await $('#typeChoices [data-choice="'+next+'"]').click();await $('#confirmProjectChange').click();
      await Promise.all([page.waitForFunction(()=>document.querySelector('#designSelection')?.getAnimations().some(a=>a.playState==='running')),page.waitForFunction(()=>document.querySelector('#designChangeNotice')?.getAnimations().some(a=>a.id==='notice-entry'&&a.playState==='running'))]);
      await $('#designSelection').waitFor({state:'hidden'});assert.equal(await $('#designThumb').count(),0);assert.equal(await $('#type').inputValue(),next);
      assert.equal(await $('#designChangeNotice .notice-ring').count(),1);
      console.log('FOCUSED PASS '+label+' '+locale+' point zoom and animated design removal');
    }
    await page.evaluate(()=>{refreshJourney();document.querySelector('#process').scrollIntoView({behavior:'instant'})});
    const markers=$('#steps .step-num');await page.waitForFunction(()=>[...document.querySelectorAll('#steps .step-num')].some(e=>e.getAnimations().some(a=>a.playState==='running')));
    const checks=await markers.evaluateAll(es=>es.map(e=>({transform:getComputedStyle(e).transform,frames:e.getAnimations().flatMap(a=>a.effect.getKeyframes())})));
    assert(checks.every(e=>e.transform==='none'&&e.frames.every(f=>!('transform' in f))));assert(checks.some(e=>e.frames.some(f=>String(f.boxShadow).includes('12px'))));
    assert.deepEqual(errors,[]);console.log('FOCUSED PASS '+label+' border-only journey and no runtime errors');
  }finally{await context.close()}
}
(async()=>{for(const [engine,label,options] of [[chromium,'desktop',{viewport:{width:1440,height:900}}],[chromium,'Android emulation',{...devices['Galaxy S9+'],viewport:{width:360,height:780}}],[webkit,'iPhone emulation',devices['iPhone 13']]]){const browser=await engine.launch();try{await run(browser,label,options)}finally{await browser.close()}}})().catch(e=>{console.error(e);process.exitCode=1});
