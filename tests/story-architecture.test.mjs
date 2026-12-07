import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({window:{addEventListener(){}},document:{createElement:()=>({}),addEventListener(){}}});
for(const file of ['story-gait','story-props','story-film','story-villagers','story-actors','story-stage','story-player'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const api=vm.runInContext('({StoryMesh,buildStorySet,filmFrameAt,storyActorPose,storyPlayer,storyDirectionFrame,storyStageLookAt,storyStagePerspective,storyStageMultiply})',context);
const mesh=new api.StoryMesh();api.buildStorySet(mesh);
// Inspect the triangles actually sent to the renderer, including furniture,
// columns, roofs and window frames. A second simplified collision map could
// otherwise say a camera is clear while the film shows a wall across a face.
function meshTriangles(mesh){
  const triangles=[];
  for(let n=0;n<mesh.data.length;n+=27){
    const a=mesh.data.slice(n,n+3),b=mesh.data.slice(n+9,n+12),c=mesh.data.slice(n+18,n+21);
    const sub=(p,q)=>p.map((v,i)=>v-q[i]);
    triangles.push({a,ab:sub(b,a),ac:sub(c,a),min:a.map((v,i)=>Math.min(v,b[i],c[i])),max:a.map((v,i)=>Math.max(v,b[i],c[i]))});
  }
  return triangles;
}
const triangles=meshTriangles(mesh);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
function firstSurface(from,to,surfaces=triangles){
  const d=to.map((v,i)=>v-from[i]),lo=from.map((v,i)=>Math.min(v,to[i])),hi=from.map((v,i)=>Math.max(v,to[i]));
  let closest=Infinity;
  for(const tri of surfaces){
    if(tri.min.some((v,i)=>v>hi[i])||tri.max.some((v,i)=>v<lo[i]))continue;
    const h=cross(d,tri.ac),det=dot(tri.ab,h);
    if(Math.abs(det)<1e-8)continue;
    const s=from.map((v,i)=>v-tri.a[i]),u=dot(s,h)/det;
    if(u<0||u>1)continue;
    const q=cross(s,tri.ab),v=dot(d,q)/det;
    if(v<0||u+v>1)continue;
    const t=dot(tri.ac,q)/det;
    if(t>1e-5&&t<1-1e-5)closest=Math.min(closest,t);
  }
  return closest<Infinity?from.map((v,i)=>v+d[i]*closest):null;
}
function bodyMarks(frame,actor){
  const pose=api.storyActorPose({...actor,handTarget:frame.actors.find(a=>a.id===actor.handWith)},frame.time);
  const c=Math.cos(actor.heading),s=Math.sin(actor.heading),scale=actor.scale||1;
  return [[pose.lean,pose.hip[1]*.7,pose.shoulderZ+.55],[pose.lean,pose.hip[1]*.7,pose.shoulderZ-.12]].map(p=>
    [actor.x+(p[0]*c-p[1]*s)*scale,actor.y+(p[0]*s+p[1]*c)*scale,(actor.z||0)+p[2]*scale]);
}
function assertSeen(frame,id){
  const actor=frame.actors.find(a=>a.id===id);assert.ok(actor,id);
  for(const point of bodyMarks(frame,actor)){
    const hit=firstSurface(frame.camera.eye,point);
    assert.equal(hit,null,`${id} at ${frame.time.toFixed(2)} is hidden by set geometry at ${JSON.stringify(hit)}`);
  }
}

test('the enlarged city has physical curtain walls beyond the original neighbourhood',()=>{
  for(const [from,to]of [
    [[-70,50,4],[-82,50,4]],[[70,50,4],[82,50,4]],
    [[38,90,4],[38,102,4]],[[-38,90,4],[-38,102,4]]
  ])assert.ok(firstSurface(from,to),'the expanded districts must remain enclosed by real walls');
  assert.ok(mesh.data.every(Number.isFinite),'all baked city geometry must be finite');
  assert.ok(mesh.data.length/27<115000,'the static city must stay within its geometry budget');
});

test('the palace audience hall and patient ward have enclosing walls and roofs with traversable doors',()=>{
  for(const [from,to]of [
    [[6,26,1],[13,26,1]],[[-6,26,1],[-13,26,1]],
    [[6,26,2],[6,26,12]],[[6,29,1],[6,37,1]],
    [[24,6,.85],[32,6,.85]],[[18,6,.85],[12,6,.85]],
    [[25,6,2],[25,6,7]]
  ])assert.ok(firstSurface(from,to),'a room must have a real enclosing surface, including its ceiling');
  assert.equal(firstSurface([0,16,1.5],[0,21,1.5]),null,'the palace front entrance stays open');
  assert.equal(firstSurface([20,1,1.5],[20,5,1.5]),null,'the ward south entrance stays open');
  assert.equal(firstSurface([20,9,1.5],[20,12,1.5]),null,'the ward service entrance stays open');
});

test('room dialogue and the patient exit remain visible through physical architecture',()=>{
  const cases=[
    {start:35,end:40,ids:['scout']},
    {start:40,end:46,ids:['king','commander','scout']},
    {start:46,end:49.25,ids:['queen','granary-keeper']},
    {start:61,end:66,ids:['medic','ward-orderly']},
    {start:66,end:70,ids:['queen']},
    {start:109,end:120,ids:['scout']},
    {start:228,end:243,ids:['woundedEnemy','medic','queen']}
  ];
  for(const {start,end,ids}of cases)for(let t=start+.1;t<end;t+=.5){
    const frame=api.filmFrameAt(t);
    for(const id of ids)assertSeen(frame,id);
  }
});

test('treatment leaves room between the medic and patient faces before they stand for the escort',()=>{
  for(let time=228;time<237;time+=.2){
    const frame=api.filmFrameAt(time);
    const heads=['medic','woundedEnemy'].map(id=>bodyMarks(frame,frame.actors.find(a=>a.id===id))[0]);
    assert.ok(Math.hypot(...heads[0].map((v,i)=>v-heads[1][i]))>.55,
      `the medic and patient lean into one another at ${time.toFixed(1)}`);
  }
});

test('manual follow cameras enter rooms and the overview includes the expanded city',()=>{
  for(const [time,id]of [[32,'queen'],[32,'king'],[61,'medic'],[231,'woundedEnemy']]){
    api.storyPlayer.film.seek(time);api.storyPlayer.camera='follow';api.storyPlayer.actor=id;
    assertSeen(api.storyDirectionFrame(),id);
  }
  api.storyPlayer.camera='overview';
  const camera=api.storyDirectionFrame().camera;
  for(const aspect of [16/9,9/16]){
    const fov=aspect<1?Math.min(102,2*Math.atan(Math.tan(camera.fov*Math.PI/360)*1.35/aspect)*180/Math.PI):camera.fov;
    const p=api.storyStageMultiply(api.storyStagePerspective(aspect,fov),api.storyStageLookAt(camera.eye,camera.target));
    for(const [x,y,z]of [[-76,-28,11],[76,-28,11],[-76,96,11],[76,96,11],[0,49,27]]){
      const w=p[3]*x+p[7]*y+p[11]*z+p[15],px=.5+.5*(p[0]*x+p[4]*y+p[8]*z+p[12])/w,py=.5-.5*(p[1]*x+p[5]*y+p[9]*z+p[13])/w;
      assert.ok(w>.12&&px>.02&&px<.98&&py>.05&&py<.82,`city point ${[x,y,z]} clipped at ${aspect}: ${px}, ${py}`);
    }
  }
  api.storyPlayer.camera='scripted';
});

test('the opening ward bed is beside the entrance and a wide stretcher path stays clear',()=>{
  // The closer bed now begins about a meter inside the entrance, to the east.
  assert.ok(firstSurface([24,3.2,.70],[24,4.4,.70]),'the bed footboard is near the threshold');
  for(const x of [18,19,20,21,22])for(const z of [.24,.65,1.42])
    assert.equal(firstSurface([x,2.4,z],[x,7.25,z]),null,'the bed and jug stand are outside the entrance lane');
  const start=api.filmFrameAt(61.01);
  assert.ok(start.camera.eye[1]<3,'start outside the threshold');
  assertSeen(start,'medic');
});

test('market stock on the west edge leaves the travel aisle, pottery stall and named cast clear',()=>{
  const result=vm.runInContext(`(()=>{
    const edge=STORY_MARKET_EDGE,goods=new StoryMesh();storyStageMarketEdge(goods);
    const safe=edge.every(e=>e.x+e.w*.5<=-24.1&&e.y-e.d*.5>-8.5&&e.y+e.d*.5<8.5);
    const noIntersections=edge.every(e=>STORY_MARKET_STALLS.every(([x,y])=>
      Math.abs(x-e.x)>1.91+e.w*.5 || Math.abs(y-e.y)>.99+e.d*.5));
    const tracked=['child','mother','town-0','town-1','town-2','scout'];
    let near=Infinity;
    for(const [lo,hi] of [[5,23],[89,96],[257,302]])for(let t=lo;t<=hi;t+=.26)
      for(const a of filmFrameAt(t).actors.filter(x=>tracked.includes(x.id)))
        for(const e of edge){
          const dx=Math.max(0,Math.abs(a.x-e.x)-e.w*.5),dy=Math.max(0,Math.abs(a.y-e.y)-e.d*.5);
          near=Math.min(near,Math.hypot(dx,dy));
        }
    return {safe,noIntersections,near,faces:goods.data.length/27,finite:goods.data.every(Number.isFinite)};
  })()`,context);
  assert.ok(result.safe&&result.noIntersections&&result.near>.44,JSON.stringify(result));
  assert.ok(result.finite&&result.faces<850,'the market edge stays cheap: '+JSON.stringify(result));
});

test('the granary walkway links the loading patch to the kitchen approach without a raised threshold',()=>{
  const a=vm.runInContext(`(()=>{
    const mesh=new StoryMesh();storyStageStockLink(mesh);
    const base=STOCK_LINK_MAIN[0],end=STOCK_LINK_MAIN.at(-1),pad=STOCK_LINK_MAIN[3];
    let top=-Infinity,bottom=Infinity;
    mesh.data.forEach((x,i)=>{if(i%9===2){top=Math.max(top,x);bottom=Math.min(bottom,x);}});
    const guard=filmFrameAt(52.1).actors.find(x=>x.id==='store-guard');
    return {base,end,top,bottom,count:mesh.data.length/27,
      padGap:Math.hypot(pad[0]-guard.x,pad[1]-guard.y),threshold:Math.abs(end[1]-14.85)};
  })()`,context);
  assert.ok(Math.hypot(a.base[0]+22.55,a.base[1]-20.08)<.34);
  assert.ok(a.padGap<.30 && a.threshold<.15);
  assert.ok(a.bottom>=.02&&a.top<.038&&a.count<120,JSON.stringify(a));
});


test('the dyehouse route has a clear sightline through the actual city and district meshes',()=>{
  for(const name of ['story-season','story-season-stage'])
    vm.runInContext(readFileSync(new URL('../game/js/'+name+'.js',import.meta.url),'utf8'),context);
  const {story,sample,buildDistrict}=vm.runInContext('({story:PLANNED_EPISODES[0],sample:plannedEpisodeFrame,buildDistrict:storyDramaSetBuilder("city")})',context);
  const extension=new api.StoryMesh();buildDistrict(extension);
  const geometry=triangles.concat(meshTriangles(extension));
  for(const scene of story.scenes){
    const checks=[[scene.start+2,scene.staging.cast[0]]];
    for(const {subtitle} of scene.moments)if(subtitle){
      const actor=story.cast.find(a=>a.name===subtitle.speaker);
      checks.push([(subtitle.start+subtitle.end)/2,actor.id]);
    }
    for(const [time,id] of checks){
      const frame=sample(time,story),actor=frame.actors.find(a=>a.id===id);
      assert.equal(frame.setId,'city');
      const [face]=bodyMarks(frame,actor);
      assert.equal(firstSurface(frame.camera.eye,face,geometry),null,scene.title+' / '+id);
    }
  }
  const first=sample(9,story),last=sample(story.duration-1,story);
  assert.equal(first.props[0].kind,'bowl');
  assert.deepEqual(Array.from(first.props[0].point),Array.from(vm.runInContext('FILM_BOWL_HOME',context)));
  assert.equal(last.season.props.find(prop=>prop.type==='map').unfold,1);
});
