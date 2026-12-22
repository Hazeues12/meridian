// Browser regression: keyboard focus, real touch controls, settings and menu layout.
import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import puppeteer from 'puppeteer-core';
const target=process.argv[2]||'dist/meridian.html',url=/^https?:/.test(target)?target:pathToFileURL(resolve(target)).href;
const args=['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'];
if(process.env.TEST_PROXY)args.push('--proxy-server='+process.env.TEST_PROXY,'--ignore-certificate-errors');
const browser=await puppeteer.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args});
try {
  for(const touch of [false,true]){
    const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setViewport(touch?{width:390,height:844,isMobile:true,hasTouch:true}:{width:1280,height:800});
    const ready=async()=>{await page.waitForFunction('window.__meridian?.ui && window.__meridian.buildings.count>0',{timeout:120000});await page.evaluate(()=>{const g=window.__meridian;cancelAnimationFrame(g._raf);g.skipRender=true;g.director.nextSpawn=1e9;g.kits.apply({archetype:'paragon',created:true});});};
    const step=()=>page.evaluate(()=>window.__meridian.step(.05));
    const state=()=>page.evaluate(()=>{const g=window.__meridian;return {open:g.ui.open,paused:g.paused,focus:document.activeElement?.textContent,inside:g.ui.menuO.contains(document.activeElement)||g.ui.mapO.contains(document.activeElement),menuTab:document.activeElement?.dataset.menuTab,keys:g.input.keys.size,edges:g.input.edges.size,mouse:g.input.mouse.buttons,muted:g.audio.muted,big:!!g.state.flags.bigText};});
    const openMenu=async()=>{if(touch)await page.tap('#mtouch .side b:first-child');else await page.keyboard.press('Tab');await step();};
    const pick=async(id)=>page.locator('[data-menu-tab="'+id+'"]').click();
    await page.goto(url);await ready();
    // Existing held controls are cancelled by menu entry.
    await page.evaluate(()=>{const g=window.__meridian;g.input.hold('KeyW');g.input.mouse.buttons=1;});
    await openMenu();
    let s=await state();assert.equal(s.open,'menu');assert.equal(s.paused,true);assert.equal(s.inside,true);assert.equal(s.keys,0);assert.equal(s.mouse,0);
    const dialog=await page.evaluate(()=>{const el=window.__meridian.ui.menuO;return [el.getAttribute('role'),el.getAttribute('aria-modal')]});assert.deepEqual(dialog,['dialog','true']);
    if(!touch){
      await page.keyboard.down('Shift');await page.keyboard.press('Tab');await page.keyboard.up('Shift');assert.equal((await state()).inside,true);
      await page.keyboard.press('Tab');assert.match((await state()).focus,/Resume/);
      await page.keyboard.press('Tab');assert.equal((await state()).menuTab,'dispatch');
      for(let k=0;k<5;k++)await page.keyboard.press('Tab');
      assert.equal((await state()).inside,true);
    }
    await pick('controls');
    assert.equal((await state()).menuTab,'controls');
    const ctrl=await page.evaluate(()=>window.__meridian.ui.menuIn.textContent);
    assert.match(ctrl,/Learn your hero/);
    if(touch)assert.match(ctrl,/Your on-screen buttons/);
    await pick('options');
    assert.equal(await page.$eval('#larger-text',e=>e.checked),false);
    await page.locator('#larger-text').click();assert.equal((await state()).big,true);
    assert.equal(await page.$eval('#larger-text',e=>e.checked),true);
    await pick('status');await pick('options');assert.equal(await page.$eval('#larger-text',e=>e.checked),true);
    if(touch){
      const tabs=await page.$$eval('[data-menu-tab]',els=>els.map(e=>e.dataset.menuTab));
      const overflow=[];
      for(const tab of tabs){
        await pick(tab);
        const size=await page.evaluate(()=>{const o=window.__meridian.ui.menuO;return[o.scrollWidth,o.clientWidth]});
        if(size[0]>size[1]+1)overflow.push([tab,...size]);
      }
      console.log('Phone menu widths:',JSON.stringify(overflow));
      assert.deepEqual(overflow,[]);
      await pick('options');
    }
    const muted=(await state()).muted;
    await page.locator('textarea[aria-label="Save code"]').fill('New test');await page.keyboard.press('n');await step();assert.equal((await state()).muted,muted);
    if(touch){
      const sizes=await page.evaluate(()=>{const o=window.__meridian.ui.menuO;return {w:o.clientWidth,sw:o.scrollWidth,small:[...o.querySelectorAll('button')].filter(e=>e.getBoundingClientRect().height<43&&e.getClientRects().length).length};});
      assert.ok(sizes.sw<=sizes.w+1,JSON.stringify(sizes));assert.equal(sizes.small,0);
      await page.screenshot({path:'/tmp/meridian-menu-phone.png'});
      await page.locator('.mov[aria-label="Meridian menu"] .in > div:first-child button').click();
    }else{
      await page.keyboard.press('Escape');
    }
    assert.equal((await state()).open,null);assert.equal((await state()).paused,false);
    // World map retains text entry and closing it does not open another menu.
    if(touch)await page.tap('#mtouch .side b:nth-child(2)');else await page.keyboard.press('m');await step();
    assert.equal((await state()).open,'map');
    await page.locator('input[aria-label="Find a place or coordinates"]').fill('New York');await step();
    assert.equal((await state()).open,'map');assert.equal((await state()).keys,0);
    if(touch){await page.locator('.mov[aria-label="World map"] .in > div:first-child button').click();}
    else await page.keyboard.press('Escape');
    assert.equal((await state()).open,null);
    await page.reload({waitUntil:'domcontentloaded'});await ready();await openMenu();await pick('options');
    assert.equal(await page.$eval('#larger-text',e=>e.checked),true);
    await page.locator('#larger-text').click();assert.equal((await state()).big,false);
    assert.deepEqual(errors,[]);
    console.log('✓ '+(touch?'390×844 touch':'desktop keyboard')+' menu entry, focus, controls, larger-text persistence, typing, map and resume');
    await page.close();
  }
} finally {await browser.close();}
