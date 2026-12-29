const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium, webkit, devices } = require('playwright');
const base = process.env.TOUCH_QA_URL || 'http://127.0.0.1:8765/';
const report = [];
const evidence=process.env.TOUCH_QA_REPORT?path.dirname(process.env.TOUCH_QA_REPORT):null;
const visualMetrics=[];
const wait = (page, ms=280) => page.waitForTimeout(ms);
const style = (locator, prop) => locator.evaluate((e,p)=>getComputedStyle(e)[p],prop);
const pressed = async (locator, expected='true') => assert.equal(await locator.getAttribute('aria-pressed'),expected);
async function check(label, action) {
  await action(); report.push(label); console.log('TOUCH PASS '+label);
}
async function setup(browser, options) {
  const context=await browser.newContext({locale:'ar-JO',reducedMotion:'reduce',...options});
  await context.route(/https?:\/\/([^/]+\.)?(clarity\.ms|sentry\.io|sentry-cdn\.com|cloudflareinsights\.com|google-analytics\.com|googletagmanager\.com|wa\.me|whatsapp\.com)(\/|$)/i,r=>r.abort());
  const page=await context.newPage();
  page.setDefaultTimeout(10000);
  await page.goto(base,{waitUntil:'domcontentloaded',timeout:30000});
  await page.locator('#filters [data-filter]').first().waitFor({state:'attached'});
  await page.waitForFunction(()=>document.readyState==='complete');
  return {context,page};
}
async function cssAudit(page) {
  const rules=await page.evaluate(()=>{
    const failures=[];let hover=0;
    function walk(list, guarded=false) {
      for(const rule of list) {
        const condition=rule.conditionText||'';
        const gate=guarded||(/(?:any-)?hover\s*:\s*hover/.test(condition)&&/(?:any-)?pointer\s*:\s*fine/.test(condition));
        if(rule.selectorText?.includes(':hover')){
          hover++;
          if(!gate||!rule.selectorText.includes(':where(:root:not([data-touch-pointer]))'))failures.push(rule.selectorText);
        }
        if(rule.cssRules)walk(rule.cssRules,gate);
      }
    }
    for(const sheet of document.styleSheets){try{walk(sheet.cssRules)}catch(_){}}
    return {hover,failures};
  });
  assert(rules.hover>=29,JSON.stringify(rules));
  assert.deepEqual(rules.failures,[]);
}
async function mobile(browser, name, options) {
  const {context,page}=await setup(browser,options);
  const $=s=>page.locator(s);
  const tap=async s=>{
    await $(s).first().tap();
    await page.waitForFunction(()=>document.querySelectorAll('button:active,a:active,summary:active').length===0,null,{timeout:450});
    await wait(page,80);
    assert.equal(await $('html').getAttribute('data-touch-pointer'),'');
    assert.equal(await $('button:active,a:active,summary:active').count(),0,'pressed state persisted after '+s);
  };
  const noRing=async s=>assert.equal(await style($(s).first(),'outlineStyle'),'none',s+' touch focus ring');
  const tapHighlight=async s=>{
    const v=await style($(s).first(),'webkitTapHighlightColor');
    if(name.startsWith('Android')||typeof v==='string')assert.match(v,/rgba\(0,\s*0,\s*0,\s*0\)|transparent/);
  };
  const showTab=async href=>{
    if(await $('#mobileNav').isVisible()){
      const s='#mobileNav a[href="'+href+'"]';
      await tap(s);
      assert.equal(await $(s).getAttribute('aria-current'),'page');
      await noRing(s);
    }
  };
  try {
    await check(name+' CSS guard and tap highlight',async()=>{
      await cssAudit(page);
      const broken=await page.evaluate(()=>[...document.images].filter(e=>e.complete&&!e.naturalWidth).map(e=>({id:e.id,src:e.getAttribute('src'),hidden:!e.getClientRects().length})));
      assert.deepEqual(broken,[],'Loaded image audit: '+JSON.stringify(broken));
      assert.equal(await $('#designThumb').count(),0,'inactive design has a sourceless thumbnail');
      assert.equal(await page.evaluate(()=>matchMedia('(pointer:coarse)').matches),true);
      for(const s of ['#lang','#mobileNav a'])await tapHighlight(s);
    });
    await check(name+' language and mobile navigation',async()=>{
      await tap('#lang');await page.waitForFunction(()=>document.documentElement.lang==='en');assert.equal(await $('html').getAttribute('lang'),'en');await noRing('#lang');
      await tap('#lang');await page.waitForFunction(()=>document.documentElement.lang==='ar');assert.equal(await $('html').getAttribute('lang'),'ar');
      await tap('#menu');assert.equal(await $('#menu').getAttribute('aria-expanded'),'true');
      await tap('#menu');await page.waitForFunction(()=>document.querySelector('#menu').getAttribute('aria-expanded')==='false');await noRing('#menu');
      assert.equal(await $('#mobileNav').isVisible(),true,'mobile bottom navigation bar should be visible');
      assert.equal(await $('#mobileNav a[href="#home"]').getAttribute('aria-current'),'page');
      for(const [href,screen] of [['#projects','projects'],['#materials','materials'],['#process','process'],['#quote','quote'],['#home','top']]){
        await showTab(href);
        assert.equal(await $('html').getAttribute('data-screen'),screen);
      }
    });
    await check(name+' gallery filters rapid changes and selection',async()=>{
      await showTab('#projects');
      for(const k of ['kitchen','wardrobe','furniture','all','kitchen','all']){
        const s='#filters [data-filter="'+k+'"]';await tap(s);await pressed($(s));await noRing(s);
        assert.equal(await $('#filters [aria-pressed=true]').count(),1);
      }
    });
    await check(name+' design dialog open close and focus restoration',async()=>{
      await showTab('#projects');
      for(let i=0;i<2;i++){
        await $('.card-action').nth(1).scrollIntoViewIfNeeded();
        const before=await page.evaluate(()=>scrollY);
        await tap('.card-action >> nth=1');await $('#detail').waitFor({state:'visible'});await noRing('#detail .dialog-close');
        assert.equal(await $('#mobileNav').isVisible(),false,'bottom nav should hide when design detail opens');
        const photo=$('.detail-photo');assert.equal(await photo.getAttribute('aria-pressed'),'false');
        await tap('.detail-photo');assert.equal(await photo.getAttribute('aria-pressed'),'true');
        const zoom=await photo.evaluate(e=>({frame:e.clientWidth,image:e.querySelector('img').getBoundingClientRect().width,scroll:e.scrollWidth}));
        assert(zoom.image>zoom.frame+2&&zoom.scroll>zoom.frame,'photo zoom must expose a pannable larger image');
        await tap('.detail-photo');assert.equal(await photo.getAttribute('aria-pressed'),'false');
        assert.equal(await page.evaluate(()=>document.body.style.position),'fixed');
        if(i===0) await tap('#detail .dialog-close');else await page.goBack();
        await $('#detail').waitFor({state:'hidden'});await noRing('.card-action >> nth=1');
        assert.equal(await $('#mobileNav').isVisible(),true,'bottom nav should return after detail closes');
        assert.equal(await page.evaluate(()=>document.body.style.position),'');
        assert(Math.abs(await page.evaluate(()=>scrollY)-before)<4,'modal close moved the page');
      }
      await tap('.card-action');await $('#designQuote').waitFor();
      const keyboardPhoto=$('.detail-photo');await keyboardPhoto.focus();await page.keyboard.press('Enter');assert.equal(await keyboardPhoto.getAttribute('aria-pressed'),'true');
      await page.keyboard.press('Space');assert.equal(await keyboardPhoto.getAttribute('aria-pressed'),'false');
      await tap('#designQuote');await $('#detail').waitFor({state:'hidden'});
      await page.waitForFunction(()=>document.documentElement.dataset.screen==='quote');
      assert.equal(await $('html').getAttribute('data-screen'),'quote');
      await $('#removeDesign').waitFor();
      await $('#designThumb').waitFor();await page.waitForFunction(()=>document.querySelector('#designThumb')?.naturalWidth>0);
      const savedName=await $('#designName').textContent(),oldType=await $('#type').inputValue();
      const otherType=oldType==='kitchen'?'wardrobe':'kitchen',otherButton='#typeChoices [data-choice="'+otherType+'"]';
      await tap(otherButton);await $('#projectChangeDialog').waitFor();
      assert.equal(await $('#mobileNav').isVisible(),false,'bottom nav should hide when confirmation dialog opens');
      assert((await $('#projectChangeText').textContent()).includes(savedName));assert.equal(await $('#type').inputValue(),oldType);
      await tap('#cancelProjectChange');await $('#projectChangeDialog').waitFor({state:'hidden'});
      assert.equal(await $('#mobileNav').isVisible(),true);
      assert.equal(await $('#designName').textContent(),savedName);assert.equal(await $('#type').inputValue(),oldType);
      await tap(otherButton);await $('#projectChangeDialog').waitFor();await page.goBack();await $('#projectChangeDialog').waitFor({state:'hidden'});assert.equal(await $('#type').inputValue(),oldType);
      await tap(otherButton);await $('#projectChangeDialog').waitFor();await tap('#confirmProjectChange');await $('#projectChangeDialog').waitFor({state:'hidden'});
      await page.waitForFunction(k=>document.querySelector('#type').value===k,otherType);
      assert.equal(await $('#designSelection').isVisible(),false);await pressed($(otherButton));
      assert.equal(await $('#designThumb').count(),0);
    });
    await check(name+' swatches finishes saved selection and repeat tap',async()=>{
      await showTab('#quote');
      await $('[data-quote-finish="gloss"]').tap({force:true});await wait(page,100);
      assert.equal(await $('[data-quote-finish="gloss"]').getAttribute('aria-disabled'),'true');
      assert(await $('#quoteFinishHint').evaluate(e=>e.classList.contains('hint-attention')),'disabled finish tap should animate its guidance');
      await noRing('[data-quote-finish="gloss"]');
      await showTab('#materials');
      await tapHighlight('#materialQuote');
      await tap('[data-wood="1"]');await pressed($('[data-wood="1"]'));await noRing('[data-wood="1"]');
      await tap('#finishes [data-finish="satin"]');await pressed($('#finishes [data-finish="satin"]'));await noRing('#finishes [data-finish="satin"]');
      await tap('#materialQuote');assert.equal(await $('#materialQuote').getAttribute('data-saved'),'true');
      await wait(page,350);
      assert.equal(await $('html').getAttribute('data-screen'),'quote');
      await showTab('#materials');
      assert.equal(await $('#dockQuoteBadge').textContent(),'1');
      const saved=await style($('#materialQuote'),'backgroundColor');
      assert.equal(saved,'rgb(226, 233, 216)');
      for(let i=0;i<3;i++){
        await showTab('#materials');
        await tap('#materialQuote');await wait(page,350);
        assert.equal(await style($('#materialQuote'),'backgroundColor'),saved);
        assert.equal(await $('html').getAttribute('data-screen'),'quote');
      }
      await pressed($('#quoteWoods [data-quote-wood="1"]'));
      await tap('[data-quote-wood="0"]');await pressed($('[data-quote-wood="0"]'));
      await pressed($('[data-quote-wood="1"]'),'false');
      await noRing('[data-quote-wood="0"]');
      await tap('[data-quote-finish="gloss"]');await pressed($('[data-quote-finish="gloss"]'));await noRing('[data-quote-finish="gloss"]');
      await tap('[data-quote-wood="0"]');await pressed($('[data-quote-wood="0"]'),'false');
    });
    await check(name+' FAQ and extra details retain true open state',async()=>{
      await showTab('#process');
      await tapHighlight('#faq summary');
      const faqClosed=await style($('#faq details').first(),'backgroundColor');
      await tap('#faq details:nth-child(1) summary');assert.notEqual(await style($('#faq details').first(),'backgroundColor'),faqClosed);assert.equal(await $('#faq details:nth-child(1)').getAttribute('open'),'');await noRing('#faq details:nth-child(1) summary');
      await tap('#faq details:nth-child(2) summary');assert.equal(await $('#faq details:nth-child(2)').getAttribute('open'),'');assert.equal(await $('#faq details:nth-child(1)').getAttribute('open'),null);assert.equal(await style($('#faq details').first(),'backgroundColor'),faqClosed);
      await tap('#faq details:nth-child(2) summary');assert.equal(await $('#faq details:nth-child(2)').getAttribute('open'),null);
      await showTab('#quote');
      for(const s of ['#extraDetails summary','#notes'])await tapHighlight(s);
      await tap('#extraDetails summary');assert.equal(await $('#extraDetails').getAttribute('open'),'');await noRing('#extraDetails summary');
      await tap('#notes');await $('#notes').fill('QA example only');assert.equal(await $('#notes').inputValue(),'QA example only');
      await tap('#extraDetails summary');
    });
    await check(name+' quote choices and local WhatsApp preview',async()=>{
      await showTab('#quote');
      // Location is removed and dimensions are optional: test the actual remaining constraints.
      await $('#dimensionPreset').selectOption('');
      await tap('#form button[type=submit]');await $('#result').waitFor({state:'visible'});
      assert.equal(await $('#mobileNav').isVisible(),false,'bottom nav should hide when quote preview modal opens');
      assert(!/المحافظة|Governorate|Project location/i.test(await $('#message').inputValue()));
      await tap('#closeRequest');await $('#result').waitFor({state:'hidden'});
      assert.equal(await $('#mobileNav').isVisible(),true);
      await $('#dimensionPreset').selectOption('custom');
      await $('#dimensions').fill('0');await $('#dimensionWidth').fill('4');
      await tap('#form button[type=submit]');
      assert.equal(await $('#result').isVisible(),false);
      assert.equal(await $('#dimensions').getAttribute('aria-invalid'),'true');
      await $('#dimensionPreset').selectOption('');
      for(const k of ['visit','estimate']){const s='#requestChoices [data-choice="'+k+'"]';await tap(s);await pressed($(s));await noRing(s)}
      await tap('#typeChoices [data-choice="other"]');await $('#otherProject').fill('QA only');
      await tap('#typeChoices [data-choice="kitchen"]');await pressed($('#typeChoices [data-choice="kitchen"]'));await noRing('#typeChoices [data-choice="kitchen"]');
      assert.equal(await $('#area').count(),0);
      await $('#dimensionPreset').selectOption('custom');await $('#dimensions').fill('3.5');await $('#dimensionWidth').fill('4');
      await tap('#lang');await page.waitForFunction(()=>document.documentElement.lang==='en');assert.equal(await $('html').getAttribute('lang'),'en');
      assert.equal(await $('html').getAttribute('dir'),'ltr');
      assert.equal(await $('#dimensions').inputValue(),'3.5');await pressed($('#typeChoices [data-choice="kitchen"]'));
      await tap('#lang');await page.waitForFunction(()=>document.documentElement.dir==='rtl');assert.equal(await $('html').getAttribute('dir'),'rtl');
      const sessionEntries=await page.evaluate(()=>JSON.stringify(Object.entries(sessionStorage)));
      const draftPage=await context.newPage();
      await draftPage.addInitScript(entries=>{for(const [key,value] of JSON.parse(entries))sessionStorage.setItem(key,value)},sessionEntries);
      const quoteUrl=new URL(base);quoteUrl.hash='quote';
      await draftPage.goto(quoteUrl.href,{waitUntil:'domcontentloaded',timeout:30000});
      await draftPage.locator('#typeChoices [data-choice="kitchen"]').waitFor();
      assert.equal(await draftPage.locator('#dimensions').inputValue(),'3.5');
      await draftPage.close();
      await tap('#form button[type=submit]');await $('#result').waitFor({state:'visible'});await noRing('#closeRequest');
      assert((await $('#message').inputValue()).length>10);assert(!/المحافظة|Governorate|Project location/i.test(await $('#message').inputValue()));
      assert.match(await $('#wa').getAttribute('href'),/wa\.me|whatsapp\.com/);
      const original=await $('#message').inputValue();
      assert.equal(await style($('#message'),'fontSize'),'16px');
      await $('#message').fill(Array.from({length:35},(_,i)=>'QA line '+i+' — تجربة نص طويل').join('\n'));
      assert(await $('#message').evaluate(e=>e.scrollHeight>e.clientHeight),'long message is not scrollable');
      await $('#message').evaluate(e=>{e.scrollTop=0});
      await $('#message').scrollIntoViewIfNeeded();
      // CDP touch swipe on Chromium. Mobile WebKit lacks wheel/swipe API; verify scroll range without claiming a native gesture.
      const box=await $('#message').boundingBox();
      if(name.startsWith('Android')){
        const cdp=await context.newCDPSession(page),x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height*.7);
        await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
        for(let d=12;d<=72;d+=12){await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y-d}]});await wait(page,16)}
        await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      }else{
        await $('#message').evaluate(e=>{e.scrollTop=Math.min(120,e.scrollHeight-e.clientHeight)});
      }
      await wait(page,450);
      assert(await $('#message').evaluate(e=>e.scrollTop>0),'long message did not scroll');
      assert.equal(await page.evaluate(()=>document.body.style.position),'fixed');
      await $('#message').fill('');assert.equal(await $('#wa').getAttribute('aria-disabled'),'true');
      await $('#message').fill(original);assert.equal(await $('#wa').getAttribute('aria-disabled'),null);
      await tap('#editRequest');await $('#result').waitFor({state:'hidden'});await noRing('#form button[type=submit]');
      await tap('#form button[type=submit]');await $('#result').waitFor({state:'visible'});await tap('#closeRequest');await $('#result').waitFor({state:'hidden'});
    });
    await check(name+' responsive overflow and touch targets in both languages',async()=>{
      for(let i=0;i<2;i++){
        for(const href of ['#home','#projects','#quote','#materials','#process']){
          await showTab(href);
          const metrics=await page.evaluate(()=>({screen:document.documentElement.dataset.screen,width:innerWidth,scroll:document.documentElement.scrollWidth,
            undersize:[...document.querySelectorAll('button:not([disabled]),#mobileNav a,#faq summary,#extraDetails summary')].filter(e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility==='visible'&&(r.width<24||r.height<24)}).map(e=>e.id||e.className||e.getAttribute('href'))}));
          assert(metrics.scroll<=metrics.width+1,JSON.stringify(metrics));assert.deepEqual(metrics.undersize,[]);
        }
        await tap('#lang');
      }
    });
    await check(name+' keyboard recovery after touch',async()=>{
      await tap('#lang');await page.keyboard.press('Tab');
      assert.equal(await $('html').getAttribute('data-touch-focus'),null);
      assert(await page.evaluate(()=>document.activeElement.matches(':focus-visible')));
      assert.notEqual(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'none');
    });
  } finally {await context.close()}
}
async function desktop(browser) {
  const {context,page}=await setup(browser,{viewport:{width:1440,height:900}});
  try {
    await check('desktop mouse hover and keyboard focus',async()=>{
      await cssAudit(page);
      assert(await page.evaluate(()=>matchMedia('(hover:hover) and (pointer:fine)').matches));
      const b=page.locator('#materialQuote');await b.click();await b.scrollIntoViewIfNeeded();await page.mouse.move(0,0);await wait(page,350);
      assert.equal(await style(b,'backgroundColor'),'rgb(226, 233, 216)');
      await b.hover();await wait(page,350);assert.equal(await style(b,'backgroundColor'),'rgb(241, 244, 233)');
      await page.mouse.move(0,0);await wait(page,350);assert.equal(await style(b,'backgroundColor'),'rgb(226, 233, 216)');
      await page.locator('#lang').focus();await page.keyboard.press('Tab');
      assert(await page.evaluate(()=>document.activeElement.matches(':focus-visible')));
      assert.notEqual(await page.evaluate(()=>getComputedStyle(document.activeElement).outlineStyle),'none');
    });
  }finally{await context.close()}
}
async function hybrid(browser) {
  const {context,page}=await setup(browser,{viewport:{width:1440,height:900},hasTouch:true});
  try {
    await check('hybrid touch, mouse recovery and cancel/scroll',async()=>{
      const root=page.locator('html'),b=page.locator('#lang');
      await b.tap();assert.equal(await root.getAttribute('data-touch-pointer'),'');
      await page.evaluate(()=>document.dispatchEvent(new PointerEvent('pointermove',{pointerType:'mouse',clientX:12,clientY:12,bubbles:true})));
      assert.equal(await root.getAttribute('data-touch-pointer'),'','compatibility mouse movement restored hover');
      await wait(page,450);await page.mouse.move(100,120);assert.equal(await root.getAttribute('data-touch-pointer'),null);
      await b.tap();assert.equal(await root.getAttribute('data-touch-pointer'),'');
      await page.keyboard.press('Tab');assert.equal(await root.getAttribute('data-touch-focus'),null);assert.equal(await root.getAttribute('data-touch-pointer'),'');
      const cdp=await context.newCDPSession(page),target=page.locator('#filters [data-filter="kitchen"]');
      await target.scrollIntoViewIfNeeded();const box=await target.boundingBox();assert(box);
      const x=Math.round(box.x+box.width/2),y=Math.round(box.y+box.height/2);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y:y+45}]});
      await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]});
      await wait(page,350);
      assert.equal(await page.locator('button:active,a:active,summary:active').count(),0);
      assert.equal(await target.getAttribute('aria-pressed'),'false','cancel changed selection');
      await target.tap();await pressed(target);
    });
  }finally{await context.close()}
}

async function visualAudit(browser){
  const {context,page}=await setup(browser,{...devices['Galaxy S9+'],viewport:{width:360,height:649},deviceScaleFactor:1,reducedMotion:'no-preference'});
  const $=s=>page.locator(s);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  try{
    await check('normal-motion mobile visual review, narrow widths and both languages',async()=>{
      for(const [width,height] of [[320,568],[360,649],[430,932]]){
        await page.setViewportSize({width,height});
        for(const lang of ['ar','en']){
          if(await $('html').getAttribute('lang')!==lang)await $('#lang').tap();
          await page.waitForFunction(l=>document.documentElement.lang===l,lang);
          await wait(page,1200);
          const m=await page.evaluate(()=>({lang:document.documentElement.lang,width:innerWidth,height:innerHeight,scroll:document.documentElement.scrollWidth,h1:document.querySelector('h1').getBoundingClientRect().toJSON(),cta:[...document.querySelectorAll('.hero .btn')].map(e=>e.getBoundingClientRect().toJSON())}));
          assert(m.scroll<=m.width+1,JSON.stringify(m));assert(m.h1.width<=m.width&&m.h1.height>0);
          visualMetrics.push({lang,width,height,heroHeight:m.h1.height,ctaBottom:m.cta.map(r=>Math.round(r.bottom)),overflow:m.scroll-m.width});
        }
      }
      await page.setViewportSize({width:360,height:649});
      for(const lang of ['ar','en']){
        if(await $('html').getAttribute('lang')!==lang)await $('#lang').tap();
        await page.waitForFunction(l=>document.documentElement.lang===l,lang);
        await $('#mobileNav a[href="#projects"]').tap();await wait(page,200);
        // Trigger lazy images and let normal reveal animations settle.
        for(const img of await page.locator('#cards img').all())await img.scrollIntoViewIfNeeded();
        await page.waitForFunction(()=>[...document.querySelectorAll('#cards img')].every(i=>i.complete&&i.naturalWidth>0));
        for(const href of ['#process','#materials','#quote','#home']){await $('#mobileNav a[href="'+href+'"]').tap();await wait(page,350)}
        await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}));await wait(page,600);
        if(evidence)await page.screenshot({path:path.join(evidence,'mobile-'+lang+'-full.png'),fullPage:true,scale:'css'});
      }
      assert.deepEqual(errors,[]);
    });
    await check('centered journey and animated optional notes',async()=>{
      await $('#mobileNav a[href="#process"]').tap();await wait(page,250);
      const alignment=await page.evaluate(()=>[...document.querySelectorAll('#steps .step')].map(e=>{const n=e.querySelector('.step-num').getBoundingClientRect(),c=e.querySelector('.step-content').getBoundingClientRect();return Math.abs(n.y+n.height/2-c.y-c.height/2)}));
      assert(alignment.every(x=>x<2),JSON.stringify(alignment));
      const menu=await $('#menu').evaluate(e=>({width:e.getBoundingClientRect().width,text:e.textContent.trim(),label:e.getAttribute('aria-label')}));
      const lang=await $('#lang').evaluate(e=>({border:getComputedStyle(e).borderTopWidth,radius:getComputedStyle(e).borderTopLeftRadius,bg:getComputedStyle(e).backgroundColor,width:e.getBoundingClientRect().width}));
      assert.equal(lang.border,'0px');assert.equal(lang.radius,'0px');assert.equal(lang.bg,'rgba(0, 0, 0, 0)');assert(lang.width>=44);
      assert.equal(await $('#heroImage').evaluate(e=>getComputedStyle(e).animationName),'none');
      assert.equal(menu.text,'');assert(menu.width>=44);assert(menu.label);
      await $('#mobileNav a[href="#quote"]').tap();await wait(page,250);
      const panel=$('#extraDetails');await panel.scrollIntoViewIfNeeded();
      if(await panel.getAttribute('open')!==null){await $('#extraDetails summary').tap();await page.waitForFunction(()=>!document.querySelector('#extraDetails').open)}
      const initial=await panel.evaluate(e=>e.getBoundingClientRect().height);
      await $('#extraDetails summary').tap();await page.waitForFunction(()=>document.querySelector('#extraDetails').getAnimations().some(a=>a.playState==='running'));
      await wait(page,450);assert(await panel.evaluate(e=>e.getBoundingClientRect().height)>initial);
      await $('#extraDetails summary').tap();await wait(page,450);assert.equal(await panel.getAttribute('open'),null);
      assert(Math.abs(await panel.evaluate(e=>e.getBoundingClientRect().height)-initial)<2);
    });
    await check('normal-motion modal and scroll restoration',async()=>{
      await $('#mobileNav a[href="#projects"]').tap();await wait(page,250);
      const card=$('.card-action').nth(1);await card.scrollIntoViewIfNeeded();await wait(page,200);
      const before=await page.evaluate(()=>scrollY);
      await card.tap();await $('#detail').waitFor();await wait(page,650);
      assert.equal(await page.evaluate(()=>document.body.style.position),'fixed');
      assert.equal(await $('#mobileNav').isVisible(),false);
      if(evidence)await page.screenshot({path:path.join(evidence,'mobile-design-dialog.png'),scale:'css'});
      await $('#detail .dialog-close').tap();await $('#detail').waitFor({state:'hidden'});await wait(page,500);
      assert.equal(await $('#mobileNav').isVisible(),true);
      assert(Math.abs(await page.evaluate(()=>scrollY)-before)<5,'normal-motion modal changed scroll position');
    });
    await check('offline interaction after load and online draft recovery',async()=>{
      await context.setOffline(true);
      await $('#mobileNav a[href="#projects"]').tap();
      await $('#filters [data-filter="kitchen"]').tap();await pressed($('#filters [data-filter="kitchen"]'));
      await $('#mobileNav a[href="#quote"]').tap();
      await $('#requestChoices [data-choice="estimate"]').tap();await pressed($('#requestChoices [data-choice="estimate"]'));
      await context.setOffline(false);
      await page.reload({waitUntil:'domcontentloaded'});await pressed($('#requestChoices [data-choice="estimate"]'));
    });
  }finally{await context.setOffline(false);await context.close()}
}

(async()=>{
  // A live test must be against this checkout, not an older cached deployment.
  if(process.env.TOUCH_QA_URL && process.env.TOUCH_QA_SOURCE){
    const source=fs.readFileSync(process.env.TOUCH_QA_SOURCE,'utf8').match(/<style>([\s\S]*?)<\/style>/)[1];
    let matched=false;
    for(let i=0;i<18;i++){
      try{
        const response=await fetch(base,{cache:'no-store'});const html=await response.text();
        matched=response.ok&&html.includes(source)&&html.includes("root.setAttribute('data-touch-pointer', '')");
      }catch(_){}
      if(matched)break;
      await new Promise(r=>setTimeout(r,5000));
    }
    assert(matched,'Production did not serve expected checkout CSS and modality script');
  }
  const c=await chromium.launch();
  try{
    await mobile(c,'Android Chromium (Galaxy-size emulation)',{...devices['Galaxy S9+'],viewport:{width:360,height:780}});
    await desktop(c);
    await hybrid(c);
    await visualAudit(c);
  }finally{await c.close()}
  const w=await webkit.launch();
  try{await mobile(w,'iOS WebKit (iPhone 13 emulation)',devices['iPhone 13'])}finally{await w.close()}
  })().catch(e=>{console.error('TOUCH FAIL',e);process.exitCode=1}).finally(()=>{
  if(process.env.TOUCH_QA_REPORT)fs.writeFileSync(process.env.TOUCH_QA_REPORT,JSON.stringify({url:base,passed:report,visualMetrics,status:process.exitCode?'failed':'passed'},null,2));
});
