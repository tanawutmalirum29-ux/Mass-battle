import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {chromium,webkit} from 'playwright';

const css=await readFile(new URL('../game/style.css',import.meta.url),'utf8');
const fontRule=css.split('\n')[0];
const player=await readFile(new URL('../game/js/story-player.js',import.meta.url),'utf8');
// Exercise the actual game functions, not a separate imitation of the caption.
const source=player.slice(player.indexOf('const storyWords ='),player.indexOf('function drawStoryFallback('));
assert.ok(source.includes('function drawStoryCaptions('));
for(const [name,type] of [['Chromium',chromium],['WebKit',webkit]]){
  test(name+' renders actual Thai stacked marks and capture captions', {timeout:60000},async t=>{
    const browser=await type.launch({headless:true});t.after(()=>browser.close());
    const page=await browser.newPage({viewport:{width:1024,height:768}});
    await page.setContent('<!doctype html><html lang="th"><style>'+fontRule+'</style><canvas id="game" width="1920" height="1080"></canvas></html>');
    const result=await page.evaluate(async source=>{
      const canvas=document.querySelector('#game'),ctx=canvas.getContext('2d',{willReadFrequently:true});
      const sample='นี้ นั้น ที่ ตั้ง ขึ้น น้ำ พื้นที่';
      const fonts=await Promise.all([400,500,650,700].map(w=>document.fonts.load(w+' 100px "Story Thai"',sample)));
      await document.fonts.ready;
      const storyPlayer={captions:true,story:{duration:336}};
      const storyCast=()=>({name:'ราชินีมาลินี'});
      const render=new Function('ctx','storyPlayer','storyCast',source+';return {drawStoryCaptions,storyWrapText,storyClusters};')(ctx,storyPlayer,storyCast);
      function ink(text,weight){
        ctx.clearRect(0,0,canvas.width,canvas.height);ctx.font=weight+' 100px "Story Thai"';
        ctx.textBaseline='alphabetic';ctx.textAlign='left';ctx.fillStyle='white';ctx.fillText(text,20,155);
        const {data}=ctx.getImageData(0,0,240,190);
        let top=190,bottom=-1,above=0;
        for(let y=0;y<190;y++)for(let x=0;x<240;x++)if(data[(y*240+x)*4+3]>96){top=Math.min(top,y);bottom=Math.max(bottom,y);}
        return {top,bottom,width:ctx.measureText(text).width};
      }
      const stacks=[];
      for(const weight of [500,650])for(const [plain,marked] of [['นี','นี้'],['นั','นั้'],['ที','ที่'],['ขึ','ขึ้'],['พื','พื้']]){
        const base=ink(plain,weight),stack=ink(marked,weight);
        stacks.push({plain,marked,weight,lift:base.top-stack.top,widthDelta:Math.abs(base.width-stack.width),base,stack});
      }
      const fallback=render.storyClusters('นี้ นั้น ที่ ขึ้น',null);
      const wraps=render.storyWrapText(ctx,'นี้นั้นที่ตั้งขึ้นพื้นที่',ctx.measureText('นี้').width+1);
      const captionText='ข้าจะให้เขาเว้นทางตรงนี้ไว้ ตั้งพื้นที่นั้นขึ้นใหม่';
      const layout=[];
      for(const [w,h] of [[1920,1080],[1280,720],[1080,1920]]){
        canvas.width=w;canvas.height=h;
        const lines=[],panels=[];const fill=ctx.fillText,rect=ctx.roundRect;
        try{
          ctx.roundRect=function(x,y,width,height,...rest){panels.push({x,y,width,height});return rect.call(this,x,y,width,height,...rest);};
          ctx.fillText=function(text,x,y,maxWidth){
            const m=this.measureText(text);lines.push({text,x,y,maxWidth,width:m.width,top:y-m.actualBoundingBoxAscent,bottom:y+m.actualBoundingBoxDescent});return fill.call(this,text,x,y,maxWidth);
          };
          render.drawStoryCaptions({time:68,subtitle:{speaker:'queen',text:captionText},finished:false},w,h);
        }finally{ctx.fillText=fill;ctx.roundRect=rect;}
        const panel=panels[0],small=document.createElement('canvas');small.width=426;small.height=240;
        const sg=small.getContext('2d');sg.drawImage(canvas,0,0,426,240);
        const rgba=sg.getImageData(0,0,426,240).data;let bright=0;
        for(let i=0;i<rgba.length;i+=4)if(rgba[i]>160&&rgba[i+1]>150&&rgba[i+2]>120&&rgba[i+3]>100)bright++;
        layout.push({w,h,panel,lines,bright});
      }
      return {loaded:fonts.every(x=>x.some(f=>f.family==='Story Thai'&&f.status==='loaded')),stacks,fallback,wraps,captionText,layout};
    },source);
    assert.ok(result.loaded,'embedded variable font loaded at all requested weights');
    for(const stack of result.stacks){
      assert.ok(stack.lift>=4,'tone ink must rise above the vowel: '+JSON.stringify(stack));
      assert.ok(stack.widthDelta<=1,'combining mark must not consume extra advance: '+JSON.stringify(stack));
    }
    assert.deepEqual(result.fallback,['นี้',' ','นั้','น',' ','ที่',' ','ขึ้','น']);
    assert.equal(result.wraps.join(''),'นี้นั้นที่ตั้งขึ้นพื้นที่');
    assert.ok(result.wraps.every(s=>!/^\p{M}/u.test(s)));
    for(const {panel,lines,bright} of result.layout){
      assert.equal(lines.slice(1).map(l=>l.text).join('').replace(/\s/g,''),result.captionText.replace(/\s/g,''));
      assert.ok(lines.every(l=>l.top>=panel.y&&l.bottom<=panel.y+panel.height&&l.x>=panel.x&&l.x+l.width<=panel.x+panel.width),'all ink remains inside the caption panel');
      assert.ok(lines.slice(1).every((l,i)=>l.top>=lines[i].bottom),'speaker and dialogue/stacked marks do not overlap');
      assert.ok(bright>15,'caption survives downscaling to 240p');
    }
  });
}
