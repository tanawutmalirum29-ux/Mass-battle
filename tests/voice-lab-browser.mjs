import {chromium} from 'playwright';
import {createServer} from 'node:http';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,extname,sep} from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const root=resolve(import.meta.dirname,'../voice-lab'),out=resolve(import.meta.dirname,'../dist/voice-samples');
await mkdir(out,{recursive:true});
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.wasm':'application/wasm','.json':'application/json'};
const server=createServer(async(req,res)=>{
  try{const path=resolve(root,'.'+new URL(req.url,'http://localhost').pathname);
    if(!path.startsWith(root+sep))throw Error('invalid path');
    res.writeHead(200,{'Content-Type':mime[extname(path)]||'application/octet-stream'});res.end(await readFile(path));
  }catch{res.end();} 
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const base='http://127.0.0.1:'+server.address().port;
let browser;const report=[];
try{
  browser=await chromium.launch({headless:true});const page=await browser.newPage();
  await page.route('**/*',route=>route.request().url().startsWith(base+'/')?route.continue():route.abort());
  await page.goto(base+'/index.html');await page.waitForFunction(()=>!!window.voiceLab,{timeout:30000});
  for(const engine of ['makham','pizza']){
    try{
      const result=await page.evaluate(async engine=>{
        const lab=window.voiceLab,load=await lab.loadEngine(engine);
        const cues=lab.episodes[0].lines;
        const output=[];
        for(let i=0;i<3;i++){
          const cue=cues[i],speaker=load.speakers[i%load.speakers.length],audio=await lab.synthesize(cue.text,speaker);
          output.push({speaker,text:cue.text,seconds:audio.seconds,ms:audio.ms,rms:audio.rms,peak:audio.peak,wav:Array.from(lab.wav(audio))});
        }
        // Generate an actual whole-premiere pack with the model that has
        // multiple speakers. Also compare all its voices on the same words.
        const audition=[];
        if(engine==='pizza'){
          for(const speaker of load.speakers){
            const audio=await lab.synthesize(cues[2].text,speaker);
            audition.push({speaker,seconds:audio.seconds,ms:audio.ms,wav:Array.from(lab.wav(audio))});
          }
        }
        const pack=engine==='pizza'?await lab.makePack(lab.episodes[0]):null;
        await lab.releaseEngine();return {load,output,audition,pack};
      },engine);
      assert.ok(result.load.speakers.length>=1);if(engine==='makham')assert.equal(result.load.speakers.length,1);
      for(const [i,sample] of result.output.entries()){
        assert.ok(sample.seconds>0&&sample.rms>0&&Number.isFinite(sample.ms));
        await writeFile(resolve(out,engine+'-'+(i+1)+'.wav'),Buffer.from(sample.wav));delete sample.wav;
      }
      if(result.pack){
        const context=vm.createContext({atob});
        for(const name of ['story-gait','story-props','story-film','story-season','story-voice'])
          vm.runInContext(await readFile(resolve(root,'../game/js/'+name+'.js'),'utf8'),context);
        context.pack=result.pack;
        const verified=vm.runInContext('({count:parseStoryVoicePack(pack,STORY_FILM).clips.length,total:storyVoiceLines(STORY_FILM).length})',context);
        assert.equal(verified.count,verified.total);
        const used=[...new Set(result.pack.lines.map(l=>l.voice))];
        await writeFile(resolve(out,'gate-of-dawn-pizza.json'),JSON.stringify(result.pack));
        result.pack={episodeId:result.pack.episodeId,lines:verified.count,speakers:used};
      }
      for(const sample of result.audition){
        assert.match(sample.speaker,/^[a-z0-9_-]+$/i);
        await writeFile(resolve(out,'pizza-audition-'+sample.speaker+'.wav'),Buffer.from(sample.wav));delete sample.wav;
      }
      report.push({engine,ok:true,...result});console.log(JSON.stringify(report.at(-1)));
    }catch(e){report.push({engine,ok:false,error:String(e)});console.error(engine,e);await page.evaluate(()=>window.voiceLab.releaseEngine()).catch(()=>{});}
  }
}finally{await writeFile(resolve(out,'benchmark.json'),JSON.stringify(report,null,2));await browser?.close();await new Promise(r=>server.close(r));}
assert.equal(report.filter(r=>r.ok).length,2,'both actual neural models must produce audible PCM');
