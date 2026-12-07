import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const context=vm.createContext({});
for(const file of ['story-gait','story-props','story-film','story-stage'])
  vm.runInContext(readFileSync(new URL('../game/js/'+file+'.js',import.meta.url),'utf8'),context);
const api=vm.runInContext('({buildStorySet,filmFrameAt,STORY_ROOM_LAYOUTS,storyStageWallParts})',context);

// Record the exact boxes supplied to the mesh builder. This catches a house or
// palace wing put over a route even if a separate navigation map is unchanged.
const buildings=[];
api.buildStorySet({
  box(x,y,z,width,depth,height,colour,rotation=0){
    if(z<.6&&height>2&&width>3&&depth>3)buildings.push({x,y,z,width,depth,height,rotation});
  },quad(){},tri(){},cylinder(){},ellipsoid(){}
});
const walls=api.STORY_ROOM_LAYOUTS.flatMap(room=>room.walls.flatMap(wall=>
  api.storyStageWallParts(wall).map(part=>({...part,rotation:0,room:room.id}))));
const frames=Array.from({length:context.STORY_FILM.duration*5+1},(_,i)=>api.filmFrameAt(i/5));
function actorHits(actor,solid,clearance){
  const bottom=actor.z||0,top=bottom+2.05*(actor.scale||1);
  if(top<=solid.z||bottom>=solid.z+solid.height)return false;
  const c=Math.cos(solid.rotation),s=Math.sin(solid.rotation),dx=actor.x-solid.x,dy=actor.y-solid.y;
  const x=Math.max(0,Math.abs(dx*c+dy*s)-solid.width/2);
  const y=Math.max(0,Math.abs(-dx*s+dy*c)-solid.depth/2);
  return x*x+y*y<clearance*clearance-1e-9;
}
function axes(rect){const c=Math.cos(rect.rotation),s=Math.sin(rect.rotation);return [[c,s],[-s,c]];}
function projectionRadius(rect,axis){
  const basis=axes(rect),dot=(a,b)=>a[0]*b[0]+a[1]*b[1];
  return Math.abs(dot(basis[0],axis))*rect.width/2+Math.abs(dot(basis[1],axis))*rect.depth/2;
}
function rectanglesOverlap(a,b){
  return [...axes(a),...axes(b)].every(axis=>
    Math.abs((a.x-b.x)*axis[0]+(a.y-b.y)*axis[1])<projectionRadius(a,axis)+projectionRadius(b,axis)-1e-8);
}

test('every actor route clears the expanded residential buildings and palace wings',()=>{
  assert.ok(buildings.length>=40,'the routing check must include all expanded districts');
  for(const frame of frames)for(const actor of frame.actors){
    if(actor.visible===false)continue;
    for(const solid of buildings)assert.equal(actorHits(actor,solid,.2),false,
      `${actor.id} at ${frame.time.toFixed(1)} enters the building at ${solid.x},${solid.y}`);
  }
});

test('actors enter and leave enclosed rooms through real doors with body clearance',()=>{
  for(const frame of frames)for(const actor of frame.actors){
    if(actor.visible===false)continue;
    for(const wall of walls)assert.equal(actorHits(actor,wall,.22*(actor.scale||1)),false,
      `${actor.id} at ${frame.time.toFixed(1)} intersects the ${wall.room} wall at ${wall.x},${wall.y}`);
  }
});

test('both wagons keep their wheels and forward shafts clear of buildings and room walls',()=>{
  // Use the two physical envelopes from drawStoryCart: broad chassis/wheels
  // and narrow forward shafts. A single rectangle incorrectly gives the shaft
  // tips the wheel hub width, reporting collisions in empty space at corners.
  for(const frame of frames)for(const name of ['cart','supplyCart']){
    const cart=frame[name];if(!cart||cart.visible===false)continue;
    const rotation=cart.rotation||0,c=Math.cos(rotation),s=Math.sin(rotation);
    for(const part of [{forward:0,width:3.5,depth:3.04},{forward:2.3,width:1.95,depth:1.31}]){
      const footprint={x:cart.x+part.forward*c,y:cart.y+part.forward*s,width:part.width,depth:part.depth,rotation};
      for(const solid of [...buildings,...walls]){
        if(solid.z>2||(cart.z||0)>=solid.z+solid.height)continue;
        assert.equal(rectanglesOverlap(footprint,solid),false,
          `${name} at ${frame.time.toFixed(1)} intersects architecture at ${solid.x},${solid.y}`);
      }
    }
  }
});

test('all actors stay clear of the actual kitchen bench, cooking pedestal and reserve platform',()=>{
  const furniture=[],kitchen=vm.runInContext('FILM_KITCHEN',context);
  const layout=[kitchen.bench,kitchen.pot,kitchen.reserve];
  api.buildStorySet({box(x,y,z,width,depth,height,colour,rotation=0){
    if(['#987550','#8d7962','#886d47'].includes(colour)&&layout.some(p=>p.x===x&&p.y===y))
      furniture.push({x,y,z,width,depth,height,rotation});
  },quad(){},tri(){},cylinder(){},ellipsoid(){}});
  assert.equal(furniture.length,3,'test the actual three mesh footprints');
  // These are solid walking footprints even when the bench legs leave a gap.
  for(const frame of frames)for(const person of frame.actors){
    if(person.visible===false)continue;
    for(const solid of furniture)assert.equal(actorHits(person,{...solid,z:0,height:2},.30*(person.scale||1)),false,
      `${person.id} at ${frame.time} crosses kitchen furniture ${solid.x},${solid.y}`);
  }
});

test('ration tub, lid support and every actor route remain physically separated',()=>{
  const layout=vm.runInContext('FILM_CAMP_RATION',context),{tub,crate,lidRadius}=layout;
  const actual=[];
  api.buildStorySet({box(x,y,z,width,depth,height,colour,rotation=0){
    if(colour==='#8e7350'&&Math.hypot(x-tub.x,y-tub.y)<3)actual.push({x,y,z,width,depth,height,rotation});
  },quad(){},tri(){},cylinder(){},ellipsoid(){}});
  assert.equal(actual.length,1,'capture the crate actually drawn in the set');
  const support=actual[0];
  assert.equal(support.x,crate.x);assert.equal(support.y,crate.y);
  assert.equal(support.width,crate.width);assert.equal(support.depth,crate.depth);
  const gap=(x,y)=>Math.hypot(Math.max(0,Math.abs(x-support.x)-support.width/2),
    Math.max(0,Math.abs(y-support.y)-support.depth/2));
  assert.ok(gap(tub.x,tub.y)>tub.radius+.10,'the crate does not overlap the tub');
  for(const frame of frames)for(const person of frame.actors){
    if(person.visible===false)continue;
    const clearance=.30*(person.scale||1);
    assert.ok(Math.hypot(person.x-tub.x,person.y-tub.y)>=tub.radius+clearance,
      `${person.id} at ${frame.time} crosses the ration tub`);
    assert.ok(gap(person.x,person.y)>=clearance,`${person.id} at ${frame.time} crosses the lid crate`);
  }
  const lid=t=>api.filmFrameAt(t).props.find(p=>p.id==='tub-lid').point;
  const before=lid(70.5),raised=lid(71.72),rest=lid(72.05);
  assert.ok(Math.hypot(before[0]-tub.x,before[1]-tub.y)<.001);
  assert.ok(raised[2]>tub.height+.25,'lift clear of the rim before lowering onto the crate');
  assert.equal(rest[0],support.x);assert.equal(rest[1],support.y);
  assert.ok(Math.abs(rest[2]-support.z-support.height-.025)<1e-8);
  assert.ok(Math.hypot(rest[0]-tub.x,rest[1]-tub.y)>tub.radius+lidRadius);
  assert.deepEqual(Array.from(lid(146)),Array.from(rest));
});
