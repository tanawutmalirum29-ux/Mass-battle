import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-stage','story-season-stage'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context,{filename:file+'.js'});
const api=vm.runInContext('({StoryMesh,GATE_SEASON_SET_TYPES,buildGateSeasonSet,drawGateSeasonProps,drawGateSeasonProp,storySoftwareRasterLayer,storyDramaSetBuilder})',context);

test('all nine continuation sets and every practical prop produce finite bounded meshes',()=>{
  for(const type of api.GATE_SEASON_SET_TYPES){
    const mesh=new api.StoryMesh();
    const builder=api.storyDramaSetBuilder('gate-season-'+type);assert.equal(typeof builder,'function');builder(mesh);
    assert.ok(mesh.data.length>270&&mesh.data.length<2_000_000,'bounded set geometry: '+type);
    assert.ok(mesh.data.every(Number.isFinite),'finite mesh: '+type);
    for(const z of mesh.data.filter((_,i)=>i%9===2))assert.ok(z>-3&&z<15,'human scale geometry: '+type);
  }
  for(const type of ['table','bowl','meal','paddle','cloth','map','ledger','grain','lantern','loom','stretcher','sign','bell','basket','bench']){
    const mesh=new api.StoryMesh();api.drawGateSeasonProp(mesh,{type,x:.3,y:3.1,z:0,rotation:.4,state:0},2.1);
    assert.ok(mesh.data.length>0&&mesh.data.every(Number.isFinite),'prop has real geometry: '+type);
  }
});

test('boat keel is submerged, tidal water stays below deck, and seats clear the standing lane',()=>{
  const mesh=new api.StoryMesh();api.buildGateSeasonSet(mesh,'ferry');
  assert.ok(mesh.data.filter((_,i)=>i%9===2).some(z=>z<-.3),'a submerged hull, not a boat suspended above water');
  const waters=[];
  for(const waterLevel of [-.2,0,.2]){
    const water=new api.StoryMesh();api.drawGateSeasonProps(water,{time:5,season:{set:'ferry',props:[],waterLevel}});
    const elevations=water.data.filter((_,i)=>i%9===2);waters.push(Math.min(...elevations));
    assert.ok(Math.max(...elevations)<.10,'water cannot flood the .18m deck');
  }
  assert.ok(waters[0]<waters[1]&&waters[1]<waters[2],'authored water levels affect the surface');
  const boxes=[];
  api.buildGateSeasonSet({box(...args){boxes.push(args);},quad(){},tri(){},cylinder(){},ellipsoid(){}},'ferry');
  for(const [x,y,z,w,d,h] of boxes.filter(b=>b[2]===.52)){
    for(const [px,py]of [[-1.1,2.1],[1.05,4.8],[1.1,2.85],[-1.05,4.8]]){
      const gap=Math.hypot(Math.max(0,Math.abs(px-x)-w/2),Math.max(0,Math.abs(py-y)-d/2));
      assert.ok(gap>.29,'a side seat must not cut through a standing leg');
    }
  }
});

test('smooth primitives retain unit normals aligned with outward triangle winding',()=>{
  const mesh=new api.StoryMesh();mesh.ellipsoid(0,0,1,.3,.4,.5,'#ffffff',12);
  mesh.cylinder([1,0,0],[1.3,.2,1.5],.2,'#ffffff',12,.1);
  for(let i=0;i<mesh.data.length;i+=27){
    const a=mesh.data.slice(i,i+3),b=mesh.data.slice(i+9,i+12),c=mesh.data.slice(i+18,i+21);
    const u=b.map((v,k)=>v-a[k]),v=c.map((v,k)=>v-a[k]);
    const cross=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];
    for(let j=0;j<3;j++){
      const n=mesh.data.slice(i+j*9+3,i+j*9+6);
      assert.ok(Math.abs(Math.hypot(...n)-1)<1e-6);
      assert.ok(n.reduce((sum,x,k)=>sum+x*cross[k],0)>0,'smooth normal must agree with geometric front face');
    }
  }
});

test('software depth resolves intersecting surfaces independently of draw order and interpolates smooth lighting',()=>{
  let pixels;
  const g={createImageData(w,h){return {data:new Uint8ClampedArray(w*h*4)};},putImageData(image){pixels=image.data;}};
  context.document={createElement(){return {getContext(){return g;}};}};
  const target={save(){},restore(){},drawImage(){}},cache={};
  const near={points:[0,0,4,0,4,4,0,4],inverse:[.5,.1,.1,.5],colour:[240,40,20]};
  const far={points:[0,0,4,0,4,4,0,4],inverse:[.3,.3,.3,.3],colour:[20,50,240]};
  const draw=triangles=>{assert.equal(api.storySoftwareRasterLayer(cache,target,4,4,triangles),true);return Array.from(pixels);};
  const first=draw([near,far]);assert.deepEqual(draw([far,near]),first,'crossing polygons cannot use average depth sorting');
  const rgb=(x,y)=>Array.from(pixels.slice((y*8+x)*4,(y*8+x)*4+3));
  assert.deepEqual(rgb(1,4),[240,40,20]);assert.deepEqual(rgb(6,4),[20,50,240]);
  draw([{points:[0,0,4,0,0,4],inverse:[1,1,1],colour:[255,0,0],shades:[[255,0,0],[0,255,0],[0,0,255]]}]);
  assert.ok(rgb(2,2).every(x=>x>20),'smooth vertices must produce mixed interior shading');
  draw([]);assert.ok(pixels.every(x=>x===0),'reused depth/colour buffers must not retain a previous frame');
  delete context.document;
});
