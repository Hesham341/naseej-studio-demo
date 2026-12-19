const {chromium,webkit}=require('playwright');
const assert=require('node:assert/strict');
(async()=>{
 const url=process.env.TOUCH_QA_URL||'http://127.0.0.1:8765/';
 for(const [engine,width,height] of [[chromium,320,650],[chromium,768,1024],[webkit,390,844],[chromium,1440,900]]){
  const b=await engine.launch();
  try{
   const p=await b.newPage({viewport:{width,height},hasTouch:true,isMobile:width<800,reducedMotion:'reduce'});
   const errors=[];
   p.on('pageerror',err=>errors.push(err.message));
   await p.addInitScript(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}));
   await p.route('**/*',r=>{
    const u=new URL(r.request().url());
    if(r.request().method()==='GET'&&u.origin===new URL(url).origin)return r.continue();
    if(!u.hostname.startsWith('fonts.'))errors.push('unexpected outbound request');
    return r.abort();
   });
   await p.goto(url,{waitUntil:'domcontentloaded'});
   const seen=new Set();
   for(const room of ['kitchen','wardrobe','furniture']){
    const button=p.locator('[data-room='+room+']');
    await button.tap();
    assert.equal(await button.getAttribute('aria-pressed'),'true');
    for(let n=0;n<2;n++){
     if(n)await p.tap('#otherDesign');
     const title=await p.textContent('#studio-name');
     await p.locator('#heroImage').evaluate(i=>i.decode());
     assert.equal(await p.getAttribute('#heroImage','alt'),title);
     assert.equal(await p.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
     seen.add(title);
    }
   }
   assert.equal(seen.size,6);
   await p.tap('[data-room=wardrobe]');
   await p.tap('#lang');
   await p.waitForSelector('html[lang=en]');
   assert.equal(await p.textContent('#studio-name'),'Modern wardrobe and shelves');
   await p.focus('#studioDetail');
   await p.keyboard.press('Enter');
   await p.waitForSelector('#designQuote');
   assert.equal(await p.textContent('#detailTitle'),await p.textContent('#studio-name'));
   await p.goBack();
   await p.waitForSelector('#designQuote',{state:'hidden'});
   await p.tap('#studioDetail');
   await p.tap('#designQuote');
   await p.waitForSelector('#designQuote',{state:'hidden'});
   assert.equal(await p.inputValue('#type'),'wardrobe');
   await p.tap('#requestChoices [data-choice="estimate"]');
   await p.tap('#form button[type="submit"]');
   await p.waitForSelector('#message');
   assert.match(await p.inputValue('#message'),/Modern wardrobe and shelves/);
   await p.tap('#wa');
   assert.equal(await p.evaluate(()=>window.copied),await p.inputValue('#message'));
   assert.match(await p.textContent('#copyFeedback'),/copied/);
   assert.deepEqual(errors,[]);
   console.log('PASS',engine.name(),width,height,'six choices, language, keyboard, Back, quote, clipboard stub, no outbound handoff');
  }finally{await b.close()}
 }
})().catch(e=>{console.error(e);process.exitCode=1});
