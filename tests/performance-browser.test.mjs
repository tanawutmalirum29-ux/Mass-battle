import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import {createServer} from 'node:http';
import {resolve,extname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {chromium,webkit} from 'playwright';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const [name,type] of [['Chromium',chromium],['WebKit',webkit]]){
  test(name+' mobile diagnostics show measured values, stop and stay outside capture',{timeout:90000},async t=>{
    const server=createServer(async(req,res)=>{try{const file=resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));if(!file.startsWith(root)||!(await stat(file)).isFile())throw Error();res.setHeader('Content-Type',{'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css'}[extname(file)]||'application/octet-stream');res.end(await readFile(file));}catch{res.writeHead(404);res.end();}});
    await new Promise(r=>server.listen(0,'127.0.0.1',r));t.after(()=>new Promise(r=>server.close(r)));
    const browser=await type.launch({headless:true,...(name==='Chromium'?{args:['--enable-unsafe-swiftshader'],...(process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})}:{})});t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true}),errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl2'?null:get.call(this,type,...args);};});
    await page.goto('http://127.0.0.1:'+server.address().port+'/game/index.html');
    await page.locator('#openBattle').click();await page.locator('#perfToggle').click();
    await page.waitForFunction(()=>massPerf.snapshot().samples>=3);
    const s=await page.evaluate(()=>massPerf.snapshot());
    assert.ok(s.callbackFps>0);assert.ok(s.counts.battleCanvas>0);assert.ok(s.canvasBytes>0);
    assert.match(await page.locator('#perfOutput').textContent(),/Callback FPS/);
    const before=await page.evaluate(()=>({n:sim.n,time:sim.time}));
    await page.evaluate(()=>setCaptureClean(true));assert.equal(await page.locator('#perfPanel').isVisible(),false);
    await page.evaluate(()=>setCaptureClean(false));assert.equal(await page.locator('#perfPanel').isVisible(),true);
    assert.deepEqual(await page.evaluate(()=>({n:sim.n,time:sim.time})),before);
    await page.locator('#perfToggle').click();assert.equal(await page.locator('#perfPanel').isVisible(),false);
    await page.evaluate(()=>selectWorkspace('home'));
    const sweep=await page.evaluate(async()=>{
      const preview=document.createElement('canvas');document.body.append(preview);
      const original=sim.n;
      try{const r=await massPerf.runFilmSuite({backend:'canvas',width:240,height:426,preview,progress:(done)=>{if(done>=1)massPerf.stop();}});return {scenes:r.completedScenes,total:r.expectedScenes,aborted:r.aborted,errors:r.errors,army:sim.n,original};}finally{preview.remove();}
    });
    assert.equal(sweep.scenes,1);assert.equal(sweep.total,140);assert.equal(sweep.aborted,true);assert.deepEqual(sweep.errors,[]);assert.equal(sweep.army,sweep.original);assert.deepEqual(errors,[]);
    await page.locator('#openLibrary').click();
    await page.getByRole('button',{name:/ประตูแห่งรุ่งอรุณ.*12 ตอน/}).click();
    await page.getByRole('button',{name:/ตอนที่ 1 · ชามใบบิ่น/}).click();
    await page.evaluate(()=>{canvas.width=480;canvas.height=600;seekStoryFilm(49.65);});
    for(const viewport of [{width:420,height:525},{width:320,height:568},{width:568,height:320}]){
      await page.setViewportSize(viewport);
      const toggle=page.locator('#perfToggle');
      if(await toggle.getAttribute('aria-expanded')!=='true')await toggle.click();
      const [stage,panel]=await Promise.all([page.locator('#stage').boundingBox(),page.locator('#perfPanel').boundingBox()]);
      assert.ok(stage&&panel&&panel.y>=stage.y&&panel.y+panel.height<=stage.y+stage.height,
        'film FPS panel stays inside the preview at '+JSON.stringify(viewport));
      await page.locator('#storyVideoOpen').click({trial:true,timeout:5000});
      await page.locator('#storyPlay').click({trial:true,timeout:5000});
    }
    assert.deepEqual(errors,[]);
    await page.close();
  });
}
