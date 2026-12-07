import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-stage','story-heads','story-villagers','story-actors'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const api=vm.runInContext('({StoryMesh,buildStorySet,storyStageFloorPieces,filmFrameAt,storyStageNear,storyStagePerspective,storyStageLookAt,storyStageMultiply})',context);
const mesh=new api.StoryMesh(),floors=api.buildStorySet(mesh);
const surfaceAt=(x,y)=>floors.filter(r=>x>r.x0+1e-7&&x<r.x1-1e-7&&y>r.y0+1e-7&&y<r.y1-1e-7);
const area=rects=>rects.reduce((total,r)=>total+(r.x1-r.x0)*(r.y1-r.y0),0);

test('the actual city floor mesh has a single surface at every road, paving and grass overlap',()=>{
  assert.ok(floors.length>500,'inspect the complete city, including individual paving stones');
  assert.ok(mesh.data.length/27<115000,'surface partitioning must preserve the city geometry budget');
  for(let i=0;i<floors.length;i++)for(let j=i+1;j<floors.length;j++) {
    const a=floors[i],b=floors[j];
    const width=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0);
    const depth=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0);
    assert.ok(width<=1e-7||depth<=1e-7,`floor ${i} at ${a.z} overlaps floor ${j} at ${b.z}`);
  }
  for(const [x,y,z,colour]of [
    [-43,12,.028,'#b4ac90'],[43,68,.028,'#b1aa90'],[43,36,.028,'#aaa48b'],
    [0,-70,.025,'#b6a88b'],[10,-70,0,'#738360'],
    [-4.8,-30,.032,'#c6bfa6'],[-4.8,-29.2,.025,'#bab39a'],
    [0,24.1,.049,'#3e6c77'],[22,6.7,.04,'#cdcbb6']
  ]) {
    const surfaces=surfaceAt(x,y);
    assert.equal(surfaces.length,1,`one exposed surface at ${x},${y}`);
    assert.equal(surfaces[0].z,z,`retain the physical walking elevation at ${x},${y}`);
    assert.equal(surfaces[0].colour,colour,`retain the exposed material at ${x},${y}`);
  }
});

test('floor partitioning conserves coverage, removes buried layers and resolves coplanar junctions',()=>{
  const layers=[
    {x0:0,x1:12,y0:0,y1:12,z:0,colour:'grass'},
    {x0:4,x1:8,y0:0,y1:12,z:.028,colour:'avenue'},
    {x0:0,x1:12,y0:4,y1:8,z:.028,colour:'cross street'},
    {x0:5,x1:7,y0:5,y1:7,z:.032,colour:'paving'},
    {x0:5.5,x1:6.5,y0:5.5,y1:6.5,z:.016,colour:'buried shadow'}
  ];
  const pieces=api.storyStageFloorPieces(layers);
  assert.equal(area(pieces),144,'cutouts must not leave holes or duplicate covered area');
  assert.equal(area(pieces.filter(p=>p.colour==='cross street')),44,'the later coplanar road owns the junction except for paving');
  assert.equal(area(pieces.filter(p=>p.colour==='avenue')),32);
  assert.equal(area(pieces.filter(p=>p.colour==='paving')),4);
  assert.equal(pieces.some(p=>p.colour==='buried shadow'),false);
  assert.equal(layers.length,5,'baking does not mutate the source surface list');
});

test('the software painter retains the same exposed materials without fragmented flat-fog seams',()=>{
  const sourceFloors=api.buildStorySet({quad(){},tri(){},box(){},cylinder(){},ellipsoid(){}},{partitionFloors:false});
  assert.ok(sourceFloors.length<610,'the painter uses the original broad polygons, not thousands of fog strips');
  assert.equal(sourceFloors.filter(f=>f.z===0).length,5,'the southern grass needs only four strips around the rut');
  for(const surfaces of [floors,sourceFloors]){
    assert.ok(!surfaces.some(r=>r.x0 < -1.2 && r.x1 > -1.2 && r.y0 < -61.85 && r.y1 > -61.85),
      'neither the road nor the underlying grass may fill the wheel rut');
  }
  for(let i=0;i<sourceFloors.length;i++)for(let j=i+1;j<sourceFloors.length;j++) {
    const a=sourceFloors[i],b=sourceFloors[j];
    if(a.z!==b.z)continue;
    const width=Math.min(a.x1,b.x1)-Math.max(a.x0,b.x0);
    const depth=Math.min(a.y1,b.y1)-Math.max(a.y0,b.y0);
    assert.ok(width<=1e-7||depth<=1e-7,'equal-height road intersections must not depend on painter depth order');
  }
  for(const floor of floors) {
    const x=(floor.x0+floor.x1)/2,y=(floor.y0+floor.y1)/2;
    const visible=sourceFloors.map((r,order)=>({...r,order}))
      .filter(r=>x>r.x0&&x<r.x1&&y>r.y0&&y<r.y1)
      .sort((a,b)=>b.z-a.z||b.order-a.order)[0];
    assert.ok(visible,'every partition has a source surface in the software renderer');
    assert.equal(floor.z,visible.z);
    assert.equal(floor.colour,visible.colour);
  }
});

test('the river bank is exposed and its land and water meet the real slope boundaries',()=>{
  assert.equal(surfaceAt(20,-43).length,0,'flat grass must not extend over the sloped south bank');
  assert.equal(surfaceAt(20,-44.1)[0].z,0);
  assert.equal(surfaceAt(20,-41.9)[0].z,-.68);
  assert.equal(surfaceAt(20,-34.1)[0].z,-.68);
  assert.equal(surfaceAt(20,-33).length,0,'the north bank also remains a slope');
  assert.equal(surfaceAt(20,-31.9)[0].z,0);
});

test('aerial depth precision separates water highlights through the opening camera move without clipping close shots',()=>{
  const levels=2**24-1;
  for(let i=0;i<150;i++) {
    const camera=api.filmFrameAt(i/30).camera,near=api.storyStageNear(camera);
    assert.ok(near>.9&&near<=2);
    const p=api.storyStageMultiply(api.storyStagePerspective(16/9,camera.fov,near),api.storyStageLookAt(camera.eye,camera.target));
    for(const x of [-110,-50,0,50,110]) {
      const depth=z=>.5+.5*(p[2]*x+p[6]*-38+p[10]*z+p[14])/(p[3]*x+p[7]*-38+p[11]*z+p[15]);
      assert.ok(Math.abs(depth(-.654)-depth(-.68))*levels>4,'water and highlight need multiple depth values, even between camera keyframes');
    }
  }
  for(const time of [6,10,20,27,38,61,68,130,231,238,242]) {
    const camera=api.filmFrameAt(time).camera;
    if(camera.eye[2]<44)assert.equal(api.storyStageNear(camera),.12,'street and interior views retain the close near plane');
  }
});

test('camera zoom and capture resolution do not change actor mesh tiers between frames',()=>{
  const actor={id:'mother',role:'civilian',x:0,y:0,z:0,scale:1};
  const crowd={...actor,id:'guard-3',role:'soldier'};
  const render=(distance,height)=>context.storyVisibleActors([actor,crowd],
    api.storyStageMultiply(api.storyStagePerspective(16/9,46),api.storyStageLookAt([distance,0,1.5],[0,0,1])),
    height*16/9,height,46).map(a=>a.detail);
  assert.deepEqual(Array.from(render(6,1080)),[1,0]);
  assert.deepEqual(Array.from(render(50,240)),[1,0]);
});

test('shot eight lowers the background mesh cost without culling the cast or downgrading the handoff',()=>{
  const focus=['store-guard','porter-1','porter-2','granary-keeper','queen','market-cook'];
  for(const t of [49.25,49.9,50.7,51.6,52.4,53.2,53.99]){
    const frame=api.filmFrameAt(t),camera=frame.camera;
    assert.equal(frame.shot.number,8);
    assert.deepEqual(Array.from(camera.foregroundCast),focus);
    for(const aspect of [16/9,9/16]){
      const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):camera.fov;
      const vp=api.storyStageMultiply(api.storyStagePerspective(aspect,fov),api.storyStageLookAt(camera.eye,camera.target));
      const old=context.storyVisibleActors(frame.actors,vp,900*aspect,900,fov);
      const next=context.storyVisibleActors(frame.actors,vp,900*aspect,900,fov,camera.foregroundCast);
      assert.deepEqual(Array.from(next,a=>a.id),Array.from(old,a=>a.id));
      assert.equal(next.find(a=>a.id==='store-guard').detail,1);
      assert.ok(next.filter(a=>focus.includes(a.id)).every(a=>a.detail===old.find(b=>b.id===a.id).detail));
      assert.ok(next.filter(a=>!focus.includes(a.id)).every(a=>a.detail===0));
      const dense=old.filter(a=>a.detail!==0).length,rich=next.filter(a=>a.detail!==0).length;
      assert.ok(rich<=focus.length&&dense>=2*rich,
        'keep the scripted foreground rich but reduce at least half of the rich models in this crowded composition');
    }
  }
  assert.equal(api.filmFrameAt(49.249).camera.foregroundCast,undefined);
  assert.equal(api.filmFrameAt(61).camera.foregroundCast,undefined);
});

test('the kitchen handoff keeps its foreground in full detail in both orientations without culling background walkers',()=>{
  const focus=['store-guard','porter-1','porter-2','granary-keeper','queen','market-cook'];
  for(let i=0;i<70;i++){
    const frame=api.filmFrameAt(54+i*.1),camera=frame.camera;
    assert.equal(frame.shot.number,9);assert.deepEqual(Array.from(camera.foregroundCast),focus);
    for(const aspect of [16/9,9/16]){
      const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):camera.fov;
      const vp=api.storyStageMultiply(api.storyStagePerspective(aspect,fov),api.storyStageLookAt(camera.eye,camera.target));
      const before=context.storyVisibleActors(frame.actors,vp,900*aspect,900,fov);
      const after=context.storyVisibleActors(frame.actors,vp,900*aspect,900,fov,camera.foregroundCast);
      assert.deepEqual(Array.from(after,a=>a.id),Array.from(before,a=>a.id));
      for(const a of after){
        if(focus.includes(a.id))assert.equal(a.detail,before.find(b=>b.id===a.id).detail);
        else assert.equal(a.detail,0);
      }
      assert.equal(after.find(a=>a.id==='store-guard').detail,1);
      assert.equal(after.find(a=>a.id==='market-cook').detail,1);
      assert.ok(after.filter(a=>a.detail===1).length<before.filter(a=>a.detail===1).length);
    }
  }
});
 
test('the flooded cart road has a continuous muddy shoulder and a deeper bed below the axle',()=>{
  const local=new api.StoryMesh(),wet=[];
  context.drawStoryWheelRut(local,wet);
  const [opening]=wet;
  assert.equal(wet.length,1,'avoid extra coplanar floor strips for the software painter');
  assert.ok(opening.opening);
  assert.ok(opening.y1-opening.y0>9.5&&opening.y1-opening.y0<10.5);
  const points=[];
  for(let i=0;i<local.data.length;i+=9)points.push(local.data.slice(i,i+3));
  assert.ok(points.every(p=>p.every(Number.isFinite)));
  const minZ=Math.min(...points.map(p=>p[2])),depth=opening.z-minZ;
  assert.ok(depth>=.25&&depth<=.35,'measure the bed below the road, not below the water');
  const stop=api.filmFrameAt(26.5).cart;
  const wheelX=stop.x-1.20,wheelY=stop.y+1.15,axle=stop.z+.59-stop.sink;
  const water=points.filter(([x,y,z])=>Math.hypot(x-wheelX,y-wheelY)<.85&&Math.abs(z-.044)<1e-6);
  assert.ok(water.length>=4,'muddy water lies inside the actual wheel rut');
  assert.ok(Math.abs(axle-.044)<.02,'water reaches close to the axle while it is stuck');
  assert.ok(api.filmFrameAt(145.65).cart.sink<.001,'the rescue still raises the wheel fully');
});

test('the chipped bowl has an uneven clay fracture and the rim matches the shared thumb mark',()=>{
  const {bowl,mark}=vm.runInContext('({bowl:FILM_MARKET_BOWL,mark:FILM_BOWL_CHIP})',context);
  const m=new api.StoryMesh();
  context.storyStageBowl(m,bowl.x,bowl.y,bowl.base,bowl.radius,bowl.height,'#317970',true,0);
  const lip=[];
  for(let i=0;i<m.data.length;i+=9){
    const p=m.data.slice(i,i+3), radius=Math.hypot(p[0]-bowl.x,p[1]-bowl.y);
    if(Math.abs(radius-bowl.radius)<1e-7&&p[2]>(bowl.base+bowl.height*.5))lip.push(p);
  }
  assert.ok(lip.some(p=>Math.hypot(...p.map((v,i)=>v-mark[i]))<1e-7));
  const intermediate=new Set(lip.filter(p=>p[2]>mark[2]+.01&&p[2]<bowl.base+bowl.height-.005).map(p=>p[2].toFixed(4)));
  assert.ok(intermediate.size>=4,'the broken lip has several unequal cut heights rather than one triangular notch');
});

test('the apothecary awning and ward wall leave a wide unobstructed cross street',()=>{
  const {shop,ward}=vm.runInContext('({shop:STORY_APOTHECARY,ward:STORY_ROOM_LAYOUTS.find(r=>r.id==="hospital")})',context);
  const wardEdge=ward.bounds[3]+.42/2,awning=shop.y-shop.depth/2-shop.roofOverhang;
  assert.ok(awning-wardEdge>=5.9 && awning>14.85);
  const m=new api.StoryMesh();
  context.storyStageApothecary(m);
  for(let i=0;i<m.data.length;i+=9)
    assert.ok(m.data[i+1]>=15.25,'the pharmacy model and porch never enter the carriage road');
});

test('two distinctive courtyard clusters stay off the cross streets and apart from all named routes',()=>{
  const yards=vm.runInContext('STORY_HOME_YARDS',context);
  assert.equal(new Set(Array.from(yards,y=>y.kind)).size,2);
  for(const y of yards){
    assert.ok((y.y-y.halfY)>14.85||(y.y+y.halfY)<9.15);
    assert.ok((y.y-y.halfY)>-10.20||(y.y+y.halfY)<-15.80);
    assert.ok(Math.abs(y.x)-y.halfX>30);
  }
  let closest=Infinity;
  for(let t=0;t<context.STORY_FILM.duration;t+=.40){
    const f=api.filmFrameAt(t);
    for(const a of f.actors)for(const y of yards){
      if(a.visible===false)continue;
      closest=Math.min(closest,Math.hypot(Math.max(0,Math.abs(a.x-y.x)-y.halfX),
        Math.max(0,Math.abs(a.y-y.y)-y.halfY)));
    }
  }
  assert.ok(closest>.45,'yard decoration must not occupy a walking route');
});

test('the tree beyond the pharmacy no longer grows in the cross street',()=>{
  const trees=vm.runInContext('STORY_NEAR_TREES',context);
  const row=trees.find(([x,y])=>x>32&&x<41&&y>9&&y<20);
  assert.ok(row&&row[1]-.45>14.85,'the complete trunk clears the edge of the paved street');
});

test('the bridge reads as a 7.8 metre wagon lane without erasing the two walked shoulders',()=>{
  const b=vm.runInContext('STORY_BRIDGE_WALK',context),deck=new api.StoryMesh();
  context.storyStageBridgeWalk(deck);
  assert.equal(b.halfLane*2,7.8);assert.equal(b.halfDeck*2,12.1);
  assert.ok(b.halfDeck-b.halfLane>2);
  for(let i=0;i<deck.data.length;i+=9){
    const [x,y,z]=deck.data.slice(i,i+3);
    assert.ok(Math.abs(x)<b.halfDeck&&y>b.south&&y<b.north&&z-b.top<.01);
  }
  let shoulderUsed=false;
  for(let t=0;t<240;t+=.3){
    const f=api.filmFrameAt(t);
    for(const a of f.actors)if(a.visible!==false&&a.y>b.south&&a.y<b.north&&Math.abs(a.x)>b.halfLane&&Math.abs(a.x)<b.halfDeck-.35)shoulderUsed=true;
    if(f.cart&&f.cart.visible!==false&&f.cart.y>b.south&&f.cart.y<b.north)
      assert.ok(Math.abs(f.cart.x)+1.9<b.halfLane);
  }
  assert.ok(shoulderUsed,'removing the shoulders would hide a used route');
});

test('stone dressing at the west recess leaves the shared animation and every route clear',()=>{
  const {recess,winch}=vm.runInContext('({recess:STORY_WEST_RECESS,winch:FILM_WINCH})',context);
  const {back,top}=recess;
  assert.ok(back.x+back.width/2<winch.x-1.75,'stone is behind the shared hand mark');
  assert.ok(top.x+top.width/2<winch.x&&top.z>2.60,'the eave is behind the handwheel and above actors');
  const d=new api.StoryMesh();context.storyStageWestRecess(d);
  assert.ok(d.data.length>0&&d.data.every(Number.isFinite));
  for(let t=0;t<context.STORY_FILM.duration;t+=.32){
    const f=api.filmFrameAt(t);
    for(const a of f.actors){
      if(a.visible===false)continue;
      const gap=Math.hypot(Math.max(0,Math.abs(a.x-back.x)-back.width/2),
        Math.max(0,Math.abs(a.y-back.y)-back.depth/2));
      assert.ok(gap>.30,'a person must not enter the new masonry');
    }
  }
});

test('the added camp canvas and ordinary stores stay on the grass away from scripted routes',()=>{
  const shelter=vm.runInContext('STORY_CAMP_CANVAS',context);
  const mesh=new api.StoryMesh();
  context.storyStageCampCanvas(mesh);
  assert.equal(shelter.length,2);
  assert.ok(mesh.data.length>0);
  for(let i=0;i<mesh.data.length;i+=9){
    const [x,y,z]=mesh.data.slice(i,i+3);
    assert.ok(x<-6.7&&y>-82&&y<-74&&z>=-.01,'no scenic mesh reaches the road');
  }
  for(let i=0;i<=670;i++){
    const frame=api.filmFrameAt(i*.5);
    for(const a of frame.actors){
      if(a.visible===false||a.y>-73||a.y<-83||a.x>-7)continue;
      for(const t of shelter){
        const d=Math.hypot(Math.max(0,Math.abs(a.x-t.x)-t.w/2),Math.max(0,Math.abs(a.y-t.y)-t.d/2));
        assert.ok(d>.55,'no character walks into a new scenic object: '+a.id+' at '+frame.time);
      }
    }
  }
});

test('aerial opener reduces tiny cast geometry without dropping people or affecting close shots',()=>{
  for(const [w,h] of [[960,540],[540,960]])for(const time of [0,.5,1.5,2.5,3.5,4.9,5,7,14]){
    const frame=api.filmFrameAt(time),cam=frame.camera,raw=cam.fov;
    const fov=w<h?Math.min(102,2*Math.atan(Math.tan(raw*Math.PI/360)*1.35/(w/h))*180/Math.PI):raw;
    const vp=api.storyStageMultiply(api.storyStagePerspective(w/h,fov,api.storyStageNear(cam)),api.storyStageLookAt(cam.eye,cam.target));
    const baseline=context.storyVisibleActors(frame.actors,vp,w,h,fov,cam.foregroundCast);
    const revised=context.storyVisibleActors(frame.actors,vp,w,h,fov,cam.foregroundCast,cam.distantCast);
    assert.deepEqual(revised.map(a=>[a.id,a.x,a.y,a.heading,a.action]),baseline.map(a=>[a.id,a.x,a.y,a.heading,a.action]));
    if(time>=5){
      assert.equal(cam.distantCast,undefined);
      assert.deepEqual(revised,baseline);
      continue;
    }
    assert.ok(revised.length>20);
    assert.equal(revised.filter(a=>a.distantSilhouette).length,revised.length,'no silhouette should pop during the authored aerial sweep');
    const source=new api.StoryMesh(),lighter=new api.StoryMesh();
    context.drawStoryActors(source,baseline,time,frame.actors);context.drawStoryActors(lighter,revised,time,frame.actors);
    assert.ok(lighter.data.length>0&&lighter.data.length<source.data.length*.35,'tiny cast stays visible with at least 65 percent less mesh');
    assert.ok(lighter.data.every(Number.isFinite));
  }
});

test('software raster preserves depth order, clips the screen and reuses an emptied transparent layer',()=>{
  let uploads=0,buffer;
  const target={save(){},restore(){},drawImage(){assert.ok(buffer);}};
  const context2d={createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},
    putImageData(image){uploads++;buffer=image.data;}};
  context.document={createElement(){return {getContext(){return context2d;}};}};
  const temporary={};
  const layer=geometry=>context.storySoftwareRasterLayer(temporary,target,5,4,geometry);
  const colour=(x,y)=>Array.from(buffer.subarray((y*10+x)*4,(y*10+x)*4+4));
  try{
    assert.equal(layer([{points:[-3,1,4,1,4,8,-3,8],colour:[40,50,60]},
      {points:[1,2,3,2,3,3.5,1,3.5],colour:[190,80,10]}]),true);
    assert.deepEqual(colour(0,0),[0,0,0,0]);
    assert.deepEqual(colour(0,3),[40,50,60,255]);
    assert.deepEqual(colour(3,5),[190,80,10,255]);
    assert.deepEqual(colour(8,6),[0,0,0,0]);
    const reused=buffer;
    assert.equal(layer([]),true);
    assert.equal(buffer,reused);
    assert.ok(buffer.every(v=>v===0));
    assert.equal(uploads,2);
    context.document={createElement(){return {getContext(){return null;}};}};
    assert.equal(context.storySoftwareRasterLayer({},target,5,4,[]),false);
  } finally{delete context.document;}
});
