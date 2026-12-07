'use strict';
(function(){
  const limit=600,now=()=>performance.now();
  function stats(values){
    const v=values.filter(x=>Number.isFinite(x)&&x>=0).sort((a,b)=>a-b);
    if(!v.length)return null;
    const mean=v.reduce((a,b)=>a+b,0)/v.length;
    return {n:v.length,mean,p50:v[Math.floor((v.length-1)*.5)],p95:v[Math.ceil(v.length*.95)-1],max:v[v.length-1]};
  }
  function summarize(rows){
    const interval=stats(rows.map(r=>r.interval)),cpu=stats(rows.map(r=>r.cpu)),phases={},counts={};
    for(const r of rows){for(const [k,v] of Object.entries(r.phases)) (phases[k]??=[]).push(v);for(const [k,v] of Object.entries(r.counts))counts[k]=(counts[k]||0)+v;}
    const detail=Object.fromEntries(Object.entries(phases).map(([k,v])=>[k,stats(v)]));
    const elapsed=rows.reduce((a,r)=>a+(Number.isFinite(r.interval)?r.interval:0),0);
    return {samples:rows.length,interval,cpu,callbackFps:interval?.mean>0?1000/interval.mean:null,slowFrames:rows.filter(r=>r.interval>33.4).length,longFrames:rows.filter(r=>r.interval>50).length,phases:detail,counts,measuredSeconds:elapsed/1000,
      pictureFps:elapsed>0?1000*((counts.storyWebGL||0)+(counts.canvasRebuild||0)+(counts.storyBoard||0)+(counts.battleWebGL||0)+(counts.battleCanvas||0))/elapsed:null};
  }
  const state={enabled:false,current:null,rows:[],last:NaN,signature:'',updated:0,report:null,busy:false,cancel:false};
  const perf={
    stats,summarize,
    enable(value=true){state.enabled=!!value;state.rows=[];state.last=NaN;state.signature='';state.current=null;return state.enabled;},
    begin(timestamp){
      if(!state.enabled||state.busy||document.hidden||menuPage){state.last=NaN;return;}
      const signature=[filmMode?storyPlayer.story.id:displayMode,running?'playing':'paused',canvas.width,canvas.height,quality,low,captureClean,filmMode?Boolean(storyVideo.local||storyVideo.active):sim.n].join('|');
      if(signature!==state.signature){state.signature=signature;state.rows=[];state.last=NaN;}
      state.current={start:now(),interval:Number.isFinite(state.last)?timestamp-state.last:null,phases:{},counts:{}};state.last=timestamp;
    },
    stamp(){return state.current?now():undefined;},
    mark(name,start){if(state.current&&Number.isFinite(start))state.current.phases[name]=(state.current.phases[name]||0)+now()-start;},
    count(name,n=1){if(state.current)state.current.counts[name]=(state.current.counts[name]||0)+n;},
    finish(){
      if(!state.current||state.busy)return;
      const row=state.current;state.current=null;row.cpu=now()-row.start;
      if(Number.isFinite(row.interval)&&row.interval>0){state.rows.push(row);if(state.rows.length>limit)state.rows.shift();}
      if(now()-state.updated>=500){state.updated=now();updatePanel();}
    },
    snapshot(){return {mode:state.signature,...summarize(state.rows),heapBytes:performance.memory?.usedJSHeapSize??null,canvasBytes:typeof canvas==='undefined'?null:canvas.width*canvas.height*4};},
    liveReport(){return {schema:1,kind:'live',at:new Date().toISOString(),device:deviceInfo(),summary:perf.snapshot(),frames:state.rows.slice()};},
    stop(){state.cancel=true;},
    get busy(){return state.busy;},
    get report(){return state.report;},
    async runFilmSuite(options={}){
      if(state.busy)throw Error('Benchmark is already running');
      if(!menuPage||running||recordingPrepared||storyVideo.local||storyVideo.active)throw Error('Return to the home or library menu before benchmarking');
      const backend=options.backend||'webgl',width=Number(options.width||720),height=Number(options.height||1280);
      if(!['webgl','canvas'].includes(backend)||!Number.isInteger(width)||!Number.isInteger(height)||width<1||height<1||Math.max(width,height)>1920)throw Error('Invalid benchmark profile');
      const preview=options.preview||document.createElement('canvas');preview.width=width;preview.height=height;
      const g=preview.getContext('2d',{alpha:false}),cache={world:null,drama:new Map(),canvas:document.createElement('canvas'),key:null};
      let gpu=null;const results=[],errors=[],total=filmLibrary.reduce((n,e)=>n+e.shots.length,0);
      state.busy=true;state.cancel=false;state.current=null;state.report=null;state.last=NaN;
      try{
        if(backend==='webgl'){gpu=createStoryStage();if(!gpu.ready)throw Error('WebGL unavailable; choose Canvas');}
        for(const entry of filmLibrary){
          if(state.cancel||document.hidden||!menuPage)break;
          const film=entry.create();
          for(let i=0;i<entry.shots.length;i++){
            if(state.cancel||document.hidden||!menuPage)break;
            const shot=entry.shots[i],samples=[];
            for(const phase of [.15,.50,.85]){
              if(state.cancel||document.hidden||!menuPage)break;
              const tick=await nextFrame();
              if(state.cancel||document.hidden||!menuPage)break;
              state.current={start:now(),interval:null,phases:{},counts:{}};
              try{
                const t=shot.start+(shot.end-shot.start)*phase;
                let begin=perf.stamp();const frame=film.sample(t);perf.mark('timeline',begin);
                begin=perf.stamp();
                if(frame.board){drawStoryboardCard(g,frame,width,height);perf.count('storyBoard');}
                else if(backend==='webgl'){
                  if(!gpu.render(frame,width,height,'high'))throw Error('WebGL render failed');
                  g.drawImage(gpu.canvas,0,0,width,height);perf.count('storyWebGL');
                }else {if(!drawStorySoftware(g,frame,width,height,cache))throw Error('Canvas render failed');perf.count('storyCanvas');}
                perf.mark('render',begin);
                begin=perf.stamp();drawStoryCaptions(frame,width,height,g,entry.story,true);perf.mark('captions',begin);
                const row=state.current;row.cpu=now()-row.start;state.current=null;
                const end=await nextFrame();row.interval=end-tick;
                samples.push({time:t,actors:frame.actors?.length||0,...row});
              }catch(error){state.current=null;errors.push({story:entry.story.id,shot:i+1,error:String(error)});break;}
            }
            if(samples.length)results.push({story:entry.story.id,episode:entry.story.episode,shot:i+1,label:shot.label||shot.title||'',samples,summary:summarize(samples)});
            options.progress?.(results.length,total);
            if(errors.length)break;
          }
          if(errors.length)break;
        }
        const rows=results.flatMap(r=>r.samples);
        state.report={schema:1,kind:'scene-sweep',at:new Date().toISOString(),backend,width,height,quality:'high',device:deviceInfo(),expectedScenes:total,completedScenes:results.filter(r=>r.samples.length===3).length,aborted:state.cancel||document.hidden||!menuPage,errors,summary:summarize(rows),scenes:results};
        return state.report;
      }finally{state.current=null;state.busy=false;state.last=NaN;gpu?.dispose();updatePanel();}
    },
    setup(){
      if(document.getElementById('perfToggle'))return;
      const button=document.createElement('button');button.id='perfToggle';button.type='button';button.textContent='FPS';button.setAttribute('aria-expanded','false');
      const panel=document.createElement('section');panel.id='perfPanel';panel.hidden=true;panel.setAttribute('aria-label','Performance diagnostics');
      panel.innerHTML='<strong>Performance · เครื่องนี้</strong><output id="perfOutput">เปิดการวัดขณะเล่น</output><small>Callback FPS ไม่เท่ากับภาพใหม่เสมอไป · heap อาจไม่มีบน Safari</small><button type="button" id="perfExport">ส่งออก FPS สด</button><hr><strong>ทดสอบทุกฉาก (หน้าแรก)</strong><select id="perfBackend" aria-label="Renderer"><option value="webgl">WebGL</option><option value="canvas">Canvas</option></select><button type="button" id="perfRun">เริ่มทดสอบ</button><button type="button" id="perfCancel" disabled>หยุด</button><button type="button" id="perfExportSweep" disabled>ส่งออก Benchmark</button><output id="perfProgress" aria-live="polite"></output><canvas id="perfPreview" hidden></canvas><small>วัดสามจุดเวลาต่อฉาก ไม่ใช่ FPS ต่อเนื่อง ไม่เปลี่ยนเวลาหนังหรือกองทัพ</small>';
      document.getElementById('stage').append(button,panel);
      button.onclick=()=>{panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));if(panel.hidden&&state.busy)perf.stop();if(!state.busy)perf.enable(!panel.hidden);else if(panel.hidden)state.enabled=false;updatePanel();};
      document.getElementById('perfExport').onclick=()=>download(perf.liveReport());
      document.getElementById('perfExportSweep').onclick=()=>{if(state.report)download(state.report);};
      document.getElementById('perfCancel').onclick=()=>perf.stop();
      document.getElementById('perfRun').onclick=async()=>{
        const progress=document.getElementById('perfProgress'),preview=document.getElementById('perfPreview'),run=document.getElementById('perfRun'),cancel=document.getElementById('perfCancel'),exp=document.getElementById('perfExportSweep');
        run.disabled=true;cancel.disabled=false;exp.disabled=true;preview.hidden=false;progress.textContent='กำลังเริ่ม…';
        try{const tall=innerHeight>innerWidth;const report=await perf.runFilmSuite({backend:document.getElementById('perfBackend').value,width:tall?720:1280,height:tall?1280:720,preview,progress:(done,total)=>{progress.textContent=done+'/'+total+' ฉาก';}});
          progress.textContent=report.completedScenes+'/'+report.expectedScenes+' ฉาก · '+(report.errors.length?'มีข้อผิดพลาด':report.aborted?'หยุดแล้ว':'เสร็จแล้ว');
        }catch(error){progress.textContent=String(error);}finally{run.disabled=false;cancel.disabled=true;exp.disabled=!state.report;}
      };
    }
  };
  function nextFrame(){return new Promise(resolve=>requestAnimationFrame(resolve));}
  function deviceInfo(){return {userAgent:navigator.userAgent,viewport:[innerWidth,innerHeight],dpr:devicePixelRatio,hardwareConcurrency:navigator.hardwareConcurrency??null,deviceMemoryGB:navigator.deviceMemory??null};}
  function download(report){const url=URL.createObjectURL(new Blob([JSON.stringify(report,null,2)],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='mass-battle-performance.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  const f=n=>Number.isFinite(n)?n.toFixed(1):'—';
  function updatePanel(){
    const out=document.getElementById('perfOutput');if(!out||document.getElementById('perfPanel').hidden)return;
    if(state.busy){out.textContent='กำลังวัดฉาก · ไม่รวมกับ FPS สด';return;}
    const s=perf.snapshot(),b=Object.entries(s.phases).filter(([k])=>!['canvasSetup','geometry','projection','raster'].includes(k)).sort((a,b)=>b[1].mean-a[1].mean)[0];
    out.textContent='Callback FPS: '+f(s.callbackFps)+'\nภาพใหม่/วินาที: '+f(s.pictureFps)+'\nFrame p95: '+f(s.interval?.p95)+' ms · CPU p95: '+f(s.cpu?.p95)+' ms\n>33 ms: '+s.slowFrames+' · >50 ms: '+s.longFrames+'\n'+(b?'งาน CPU สูงสุด: '+b[0]+' '+f(b[1].mean)+' ms\n':'')+'JS heap: '+(s.heapBytes===null?'ไม่รองรับ':f(s.heapBytes/1048576)+' MiB')+' · samples '+s.samples;
  }
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',()=>{state.last=NaN;if(document.hidden&&state.busy)state.cancel=true;});
  globalThis.massPerf=perf;
})();
