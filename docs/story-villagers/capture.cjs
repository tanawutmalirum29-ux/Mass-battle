const { chromium } = require('playwright');
const { writeFileSync } = require('node:fs');
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,headless:true,args:['--enable-unsafe-swiftshader']});
  try{
    const page=await browser.newPage({viewport:{width:1280,height:800}});
    page.on('pageerror',e=>console.log('PAGE ERROR',e.message));
    await page.goto('http://127.0.0.1:3000/');
    await page.locator('#openLibrary').click();
    await page.getByRole('button',{name:/ประตูแห่งรุ่งอรุณ/}).click();
    await page.locator('[data-film="gate-of-dawn"]').click();
    await page.waitForFunction(()=>storyPlayer.frame&&filmMode);
    const images=await page.evaluate(()=>{
      const shots=[];
      for(const t of [6.1,16.2,52,93,275,309]){
        seekStoryFilm(t);
        const out=document.createElement('canvas');out.width=512;out.height=288;
        out.getContext('2d').drawImage(canvas,0,0,out.width,out.height);shots.push(out);
      }
      const portraits=[];
      for(const id of ['town-0','town-1','town-2','town-3','town-4','town-5','town-6','town-7','citizen-1','citizen-2']){
        const actor={...storyPlayer.film.sample(42).actors.find(a=>a.id===id),x:0,y:0,z:0,heading:-.45,action:'idle',moving:false,gazeTarget:null,lookAt:null,previousAction:null,speaking:false};
        const s=actor.scale;
        const f={time:2,portrait:true,mood:'peace',actors:[actor],camera:{eye:[3.34*s,-.62*s,1.56*s],target:[0,0,1.12*s],fov:39}};
        storyPlayer.stage.render(f,240,260);
        const out=document.createElement('canvas');out.width=240;out.height=260;
        out.getContext('2d').drawImage(storyPlayer.stage.canvas,0,0,out.width,out.height);portraits.push(out);
      }
      function sheet(items,columns){
        const first=items[0],out=document.createElement('canvas');out.width=columns*first.width;out.height=Math.ceil(items.length/columns)*first.height;
        const g=out.getContext('2d');
        items.forEach((item,i)=>g.drawImage(item,i%columns*first.width,Math.floor(i/columns)*first.height));
        return out.toDataURL('image/png').split(',')[1];
      }
      return [sheet(shots,2),sheet(portraits,5)];
    });
    for(const [i,name] of ['scenes','cast'].entries())writeFileSync(process.argv[2]+'-'+name+'.png',Buffer.from(images[i],'base64'));
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
