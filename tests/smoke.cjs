// Optional dev-only smoke tests: npm install playwright in a separate test environment.
// Run from the parent folder using a static server at BASE_URL (default below).
const {chromium}=require(process.env.PLAYWRIGHT_PATH||'playwright');
const assert=require('node:assert/strict');
const path=require('node:path');
const fs=require('node:fs');
const base=process.env.BASE_URL||'http://127.0.0.1:8000/astral-exhibit/';
const screenshots=process.env.SCREENSHOT_DIR;
const log=t=>console.log('PASS',t);
const snap=async(page,name)=>{if(screenshots){fs.mkdirSync(screenshots,{recursive:true});await page.screenshot({path:path.join(screenshots,name+'.png')});}};
const start=async(page)=>{
 await page.goto(base);await page.waitForFunction(()=>!document.querySelector('#enter').disabled);
};
const enter=async(page)=>{
 await page.locator('#enter').click();
 await page.waitForFunction(()=>document.querySelector('#room-loading').hidden&&!document.querySelector('#room').hidden);
 await page.waitForTimeout(250);
};
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||undefined,headless:true,args:['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']});
 try{
 const page=await browser.newPage({viewport:{width:1440,height:900}});
 const errors=[];const failed=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)failed.push(r.url());});
 await start(page);await snap(page,'entrance');log('Subpath entry and configuration');
 const manifest=await (await page.request.get(new URL('data/exhibition.json',base).href)).json();
 assert.equal(manifest.artworks.length,12,'This full-room smoke test expects a 12-photo fixture.');
 const bytes=await page.evaluate(()=>performance.getEntriesByType('resource').reduce((n,e)=>n+e.encodedBodySize,0));console.log('Entrance resource bytes',bytes);
 await enter(page);await snap(page,'room');
 assert.equal(await page.locator('canvas').count(),1);log('WebGL room opens');
 // From the specified spawn point the first left-back artwork is centered near x=437, y=450.
 await page.mouse.click(435,450);await page.locator('dialog').waitFor({state:'visible'});
 assert.equal(await page.locator('#art-title').textContent(),manifest.artworks[4].title);await page.locator('#art-image').evaluate(i=>i.decode());
 await snap(page,'inspection');await page.click('#next-art');assert.equal(await page.locator('#art-title').textContent(),manifest.artworks[5].title);
 await page.click('#prev-art');assert.equal(await page.locator('#art-title').textContent(),manifest.artworks[4].title);
 await page.keyboard.press('Escape');assert.equal(await page.locator('dialog').isVisible(),false);
 assert.equal(await page.evaluate(()=>document.activeElement.tagName),'CANVAS');log('3D raycast, dialog, previous/next, Escape and focus restore');
 const before=await page.screenshot();
 await page.keyboard.down('KeyW');await page.waitForTimeout(900);await page.keyboard.up('KeyW');
 await page.waitForTimeout(150);const after=await page.screenshot();assert.notDeepEqual(before,after);log('Keyboard walking changes the rendered view');
 await page.mouse.move(720,440);await page.mouse.down();await page.mouse.move(1060,440,{steps:12});await page.mouse.up();await page.waitForTimeout(100);
 assert.equal(await page.locator('dialog').isVisible(),false);
 assert.notDeepEqual(after,await page.screenshot());log('Drag-look changes view without opening dialog');
 await page.keyboard.down('KeyQ');await page.waitForTimeout(400);await page.keyboard.up('KeyQ');log('Keyboard turn control');
 await page.click('#show-flat');assert.equal(await page.locator('.art-card').count(),12);
 await snap(page,'flat');
 await page.locator('.art-card').nth(1).click();await page.locator('#art-image').evaluate(i=>i.decode());
 const bounds=await page.evaluate(()=>{const im=document.querySelector('#art-image').getBoundingClientRect(),box=document.querySelector('.inspection-image').getBoundingClientRect(),footer=document.querySelector('.inspection-footer').getBoundingClientRect();return {inside:im.bottom<=box.bottom+1&&im.top>=box.top-1&&im.bottom<=footer.top};});
 assert.equal(bounds.inside,true);
 await snap(page,'portrait-inspection');await page.keyboard.press('Escape');log('12 card 2D gallery and non-overlapping portrait inspection');
 await page.click('#flat-room');await page.waitForFunction(()=>document.querySelector('#room-loading').hidden);
 await page.click('#exit-room');assert.equal(await page.locator('#entrance').isVisible(),true);log('2D/3D switching and exit');
 assert.deepEqual(errors,[]);assert.deepEqual(failed,[]);log('No page errors or HTTP errors on standard path');
 console.log('Loaded resource bytes',await page.evaluate(()=>performance.getEntriesByType('resource').reduce((n,e)=>n+e.encodedBodySize,0)));
 // Direct exercise of control module using its actual camera mathematics (no production debug API).
 const collision=await page.evaluate(async(root)=>{
   const THREE=await import(root+'vendor/three.module.js'),{createControls}=await import(root+'js/controls.js');
   const c=document.createElement('canvas');c.tabIndex=0;document.body.append(c);c.focus();
   const camera=new THREE.PerspectiveCamera();camera.position.set(0,1.65,2);
   const ctl=createControls({camera,canvas:c,room:{width:14,depth:14,speed:1.5},blockers:[{minX:-1.45,maxX:1.45,minZ:-.415,maxZ:.415}],isActive:()=>true,onSelect:()=>{}});
   const key=(code,kind='keydown')=>window.dispatchEvent(new KeyboardEvent(kind,{code,bubbles:true}));
   const step=(n)=>{for(let i=0;i<n;i++)ctl.update(.05);};
   key('KeyW');step(100);key('KeyW','keyup');const bench=camera.position.z;
   key('KeyD');step(200);key('KeyD','keyup');const edge=camera.position.x;
   key('KeyW');step(200);key('KeyW','keyup');const front=camera.position.z;
   key('KeyS');window.dispatchEvent(new Event('blur'));step(50);const paused=camera.position.z;
   ctl.dispose();c.remove();return {bench,edge,front,paused};
 },base);
 assert.ok(collision.bench>=.695&&collision.bench<.8);assert.ok(Math.abs(collision.edge-6.72)<.001);assert.ok(Math.abs(collision.front+6.72)<.001);assert.equal(collision.paused,collision.front);
 log('Bench and perimeter collision, blur input reset');
 const mobile=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2});
 await start(mobile);await snap(mobile,'mobile-entrance');await enter(mobile);await snap(mobile,'mobile-room');
 assert.equal(await mobile.locator('.move-pad').isVisible(),true);
 const old=await mobile.screenshot();const b=await mobile.locator('[data-move=forward]').boundingBox();
 const cdp=await mobile.context().newCDPSession(mobile);
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
 await mobile.waitForTimeout(900);await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await mobile.waitForTimeout(150);
 assert.notDeepEqual(old,await mobile.screenshot());log('Emulated touch movement pad');
 const swipeStart=await mobile.screenshot();
 await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:190,y:390}]});
 for(let i=1;i<=8;i++)await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:190+i*14,y:390}]});
 await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.equal(await mobile.locator('dialog').isVisible(),false);await mobile.waitForTimeout(200);assert.notDeepEqual(swipeStart,await mobile.screenshot());log('Mobile swipe-look separates drag and tap');
 await mobile.setViewportSize({width:844,height:390});await mobile.waitForTimeout(250);await snap(mobile,'mobile-landscape');
 const size=await mobile.locator('canvas').evaluate(c=>[c.clientWidth,c.clientHeight]);assert.deepEqual(size,[844,390]);log('Mobile landscape resize');
 await mobile.click('#show-flat');assert.equal(await mobile.locator('.art-card').count(),12);log('Mobile 2D gallery');
 const fallback=await browser.newPage();
 await fallback.addInitScript(()=>{const old=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(/^webgl|experimental-webgl/.test(type))return null;return old.call(this,type,...args);};});
 await start(fallback);await fallback.click('#enter');await fallback.locator('#flat').waitFor({state:'visible'});assert.equal(await fallback.locator('.art-card').count(),12);assert.match(await fallback.locator('#flat-status').textContent(),/unavailable/);log('WebGL unavailable automatically falls back to complete 2D gallery');
 const edited=await browser.newPage();
 await edited.route('**/data/exhibition.json',async route=>{const response=await route.fetch();const json=await response.json();json.artworks[0].title='Test title';json.artworks[0].artist='Test artist';json.artworks[0].image=json.artworks[1].image;json.artworks[2].image='assets/photographs/missing-test.webp';await route.fulfill({response,json});});
 await start(edited);await edited.click('#enter-flat');await edited.locator('.art-card').first().click();
 assert.equal(await edited.locator('#art-title').textContent(),'Test title');assert.equal(await edited.locator('#art-image').getAttribute('src'),new URL(manifest.artworks[1].image,base).href);
 assert.equal(await edited.locator('#art-credit').textContent(),'Test artist');
 await edited.keyboard.press('Escape');await edited.locator('.art-card').nth(2).click();await edited.locator('#art-error').waitFor({state:'visible'});log('JSON-only artwork edit and missing image fallback');
 const embed=await browser.newPage({viewport:{width:1100,height:800}});
 await embed.setContent(`<iframe title="exhibit" sandbox="allow-scripts allow-same-origin allow-popups" src="${base}" style="width:100%;height:750px;border:0"></iframe>`);
 const frame=embed.frameLocator('iframe');await frame.locator('#enter').click();await frame.locator('#room-loading').waitFor({state:'hidden'});
 assert.equal(await frame.locator('#room').isVisible(),true);await frame.locator('#show-flat').click();assert.equal(await frame.locator('.art-card').count(),12);log('Local sandboxed iframe room and flat gallery');
 await browser.close();
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1)});

